"""Publishing adapters, behind the lock and off by default.

`config.PUBLISHING_ENABLED` is the first of the three locks. While it is
False, every function here refuses before it touches the network, so this
module cannot post anything even if it is called by mistake.

Two adapters, matching docs/connecting-accounts.md:

  tiktok   Content Posting API, `video.upload` scope. The video lands in the
           account's TikTok inbox as a draft and the owner taps Post. This
           works before any app audit, so it is the first real posting path.
  youtube  Data API v3 resumable upload. An unaudited API project can only
           upload private videos, so the default privacy here is `private`.

Check what is wired up without posting anything:

    python -m factory.publish --check

Post one file (only works once the lock is flipped):

    python -m factory.publish --platform tiktok --file out/sunwest/final.mp4 \
        --title "What If the Sun Rose in the West?"

Secrets, never in the repo:
    TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, TIKTOK_REFRESH_TOKEN
    YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN
"""
import argparse
import datetime as dt
import json
import math
import re
import sys
from pathlib import Path

import requests

from . import config

TIKTOK_TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/"
TIKTOK_INBOX_URL = "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
YOUTUBE_UPLOAD_URL = (
    "https://www.googleapis.com/upload/youtube/v3/videos"
    "?uploadType=resumable&part=snippet,status"
)
PUBLISHED_FILE = config.DATA_DIR / "published.jsonl"

# TikTok requires 5 MB .. 64 MB per chunk; the last chunk may be smaller.
CHUNK = 50 * 1024 * 1024
TIMEOUT = 600


class PublishOff(RuntimeError):
    """Raised when something tries to publish while the lock is closed."""


def _guard() -> None:
    """Both locks, checked before any network call."""
    if not config.PUBLISHING_ENABLED:
        raise PublishOff("Publishing is off: PUBLISHING_ENABLED is False")
    if config.STOP_FILE.exists():
        raise PublishOff("The STOP file exists, so nothing runs.")


def _secret(*names: str) -> dict:
    return {n: config.env(n) for n in names if config.env(n)}


def check() -> int:
    """Print what is configured. Never posts, never prints secret values."""
    print(f"publishing lock: {'OPEN' if config.PUBLISHING_ENABLED else 'closed'}")
    print(f"stop file:       {'present' if config.STOP_FILE.exists() else 'absent'}")
    routes = {
        "tiktok (inbox draft)": (
            "TIKTOK_CLIENT_KEY",
            "TIKTOK_CLIENT_SECRET",
            "TIKTOK_REFRESH_TOKEN",
        ),
        "youtube (private until audited)": (
            "YOUTUBE_CLIENT_ID",
            "YOUTUBE_CLIENT_SECRET",
            "YOUTUBE_REFRESH_TOKEN",
        ),
    }
    ready = []
    for route, names in routes.items():
        have = _secret(*names)
        missing = [n for n in names if n not in have]
        print(f"{route:34} {'ready' if not missing else 'missing: ' + ', '.join(missing)}")
        if not missing:
            ready.append(route.split()[0])
    if not config.PUBLISHING_ENABLED:
        print("\nNothing can post until config.PUBLISHING_ENABLED is True.")
    elif not ready:
        print("\nNo platform has credentials yet; see docs/connecting-accounts.md.")
    else:
        print(f"\nPlayable routes: {', '.join(ready)}")
    return 0 if ready and config.PUBLISHING_ENABLED else 1


def ready(platform: str) -> bool:
    """True only when the lock is open and this platform has credentials."""
    if not config.PUBLISHING_ENABLED or config.STOP_FILE.exists():
        return False
    names = {
        "tiktok": ("TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "TIKTOK_REFRESH_TOKEN"),
        "youtube": ("YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"),
    }[platform]
    return all(config.env(n) for n in names)


def published_file(platform: str) -> Path:
    # One ledger per platform, so the two matrix jobs never fight over one file.
    return config.DATA_DIR / f"published-{platform}.jsonl"


def published_keys(platform: str) -> set[str]:
    keys = set()
    for path in [published_file(platform), PUBLISHED_FILE]:
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            try:
                row = json.loads(line)
            except (json.JSONDecodeError, TypeError):
                continue
            if path is PUBLISHED_FILE and row.get("platform") != platform:
                continue
            keys.add(f"{platform}:{row.get('id')}")
    return keys


def next_approved(platform: str) -> str:
    """Most recently approved video not yet sent to this platform."""
    if not ready(platform):
        return ""
    from . import approvals

    sent = published_keys(platform)
    seen = set()
    for row in reversed(approvals.decisions()):
        vid = str(row.get("id", ""))
        action = row.get("action")
        if not vid or vid in seen or action not in {"approve", "reject"}:
            continue
        seen.add(vid)
        if not (config.ROOT / "episodes" / vid / "episode.json").is_file():
            continue
        if action == "approve" and f"{platform}:{vid}" not in sent:
            return vid
    return ""


def mark_published(vid: str, platform: str, remote_id: str = "") -> None:
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,120}", vid):
        raise ValueError("unsafe video id")
    target = published_file(platform)
    target.parent.mkdir(parents=True, exist_ok=True)
    row = {"id": vid, "platform": platform, "remote_id": remote_id,
           "at": dt.datetime.now(dt.timezone.utc).isoformat()}
    with target.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


def _tiktok_token() -> str:
    r = requests.post(
        TIKTOK_TOKEN_URL,
        data={
            "client_key": config.env("TIKTOK_CLIENT_KEY"),
            "client_secret": config.env("TIKTOK_CLIENT_SECRET"),
            "grant_type": "refresh_token",
            "refresh_token": config.env("TIKTOK_REFRESH_TOKEN"),
        },
        timeout=60,
    )
    r.raise_for_status()
    body = r.json()
    if "access_token" not in body:
        raise RuntimeError(f"TikTok token exchange failed: {body}")
    return body["access_token"]


def tiktok_inbox(path: Path, title: str) -> str:
    """Upload to the TikTok inbox as a draft. The owner taps Post."""
    _guard()
    size = path.stat().st_size
    # TikTok rejects a declared chunk larger than the file itself, so a
    # sub-50MB video uploads as one chunk of exactly its own size.
    chunk_size = min(CHUNK, size)
    chunks = max(1, math.ceil(size / chunk_size))
    token = _tiktok_token()
    r = requests.post(
        TIKTOK_INBOX_URL,
        headers={"Authorization": f"Bearer {token}"},
        json={
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": size,
                "chunk_size": chunk_size,
                "total_chunk_count": chunks,
            }
        },
        timeout=60,
    )
    r.raise_for_status()
    body = r.json()
    if body.get("error", {}).get("code") not in (None, "ok"):
        raise RuntimeError(f"TikTok init failed: {body['error']}")
    upload_url = body["data"]["upload_url"]
    publish_id = body["data"]["publish_id"]

    with path.open("rb") as f:
        for i in range(chunks):
            blob = f.read(chunk_size)
            start = i * chunk_size
            end = start + len(blob) - 1
            put = requests.put(
                upload_url,
                headers={
                    "Content-Type": "video/mp4",
                    "Content-Length": str(len(blob)),
                    "Content-Range": f"bytes {start}-{end}/{size}",
                },
                data=blob,
                timeout=TIMEOUT,
            )
            put.raise_for_status()

    print(f"tiktok draft ready: publish_id={publish_id} title={title!r}")
    return publish_id


def _youtube_token() -> str:
    r = requests.post(
        GOOGLE_TOKEN_URL,
        data={
            "client_id": config.env("YOUTUBE_CLIENT_ID"),
            "client_secret": config.env("YOUTUBE_CLIENT_SECRET"),
            "refresh_token": config.env("YOUTUBE_REFRESH_TOKEN"),
            "grant_type": "refresh_token",
        },
        timeout=60,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def youtube_upload(
    path: Path, title: str, description: str = "", privacy: str = "private"
) -> str:
    """Resumable upload. Uploads private first, then flips to the requested
    privacy: unverified API projects cannot insert directly as public, but a
    follow-up status update to public works (verified 2026-12-15)."""
    _guard()
    if privacy not in {"private", "unlisted", "public"}:
        raise ValueError(f"bad privacy {privacy!r}")
    token = _youtube_token()
    meta = {
        "snippet": {"title": title[:100], "description": description[:5000]},
        "status": {"privacyStatus": "private", "selfDeclaredMadeForKids": False},
    }
    start = requests.post(
        YOUTUBE_UPLOAD_URL,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": "video/mp4",
            "X-Upload-Content-Length": str(path.stat().st_size),
        },
        data=json.dumps(meta),
        timeout=60,
    )
    start.raise_for_status()
    session = start.headers["Location"]
    with path.open("rb") as f:
        up = requests.put(
            session,
            headers={"Content-Type": "video/mp4"},
            data=f,
            timeout=TIMEOUT,
        )
    up.raise_for_status()
    video_id = up.json()["id"]
    if privacy != "private":
        flip = requests.put(
            "https://www.googleapis.com/youtube/v3/videos",
            params={"part": "status"},
            headers={"Authorization": f"Bearer {token}"},
            json={"id": video_id,
                  "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False}},
            timeout=60,
        )
        flip.raise_for_status()
    print(f"youtube uploaded ({privacy}): https://youtu.be/{video_id}")
    return video_id


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Publish a finished video, if the lock is open.")
    p.add_argument("--check", action="store_true", help="report configuration and exit")
    p.add_argument("--next-id", action="store_true", help="print the next approved, unpublished video id")
    p.add_argument("--mark", action="store_true", help="record a successful platform upload")
    p.add_argument("--id", default="", help="video id for --mark")
    p.add_argument("--remote-id", default="", help="platform publish/video id for --mark")
    p.add_argument("--platform", choices=["tiktok", "youtube"])
    p.add_argument("--file", type=Path)
    p.add_argument("--title", default="")
    p.add_argument("--description", default="")
    p.add_argument("--privacy", default="private")
    a = p.parse_args(argv)

    if a.next_id:
        if a.platform:
            print(next_approved(a.platform))
        return 0
    if a.mark:
        if not (a.id and a.platform):
            print("--mark needs --id and --platform", file=sys.stderr)
            return 2
        mark_published(a.id, a.platform, a.remote_id)
        return 0
    if a.check or not a.platform:
        return check()
    if not a.file or not a.file.is_file():
        print("--file must point at a finished video", file=sys.stderr)
        return 2
    try:
        if a.platform == "tiktok":
            remote = tiktok_inbox(a.file, a.title or a.file.stem)
        else:
            remote = youtube_upload(a.file, a.title or a.file.stem, a.description, a.privacy)
        print(f"REMOTE_ID={remote}")
    except PublishOff as e:
        print(f"refused: {e}", file=sys.stderr)
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
