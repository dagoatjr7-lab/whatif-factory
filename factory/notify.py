"""Telegram messages to the owner (alerts and video previews).

Approve / Reject buttons are attached to every video. Until the approval
desk (Phase 4) is connected, tapping them does nothing harmful.
"""
import subprocess
from pathlib import Path

import requests

from . import config


def _api(method: str, **kw):
    token, chat = config.env("TELEGRAM_BOT_TOKEN"), config.env("TELEGRAM_CHAT_ID")
    if not (token and chat):
        print(f"[telegram not configured] {method}: {kw.get('data', {}).get('text') or kw.get('data', {}).get('caption')}")
        return None
    import time
    data = kw.pop("data", {})
    data["chat_id"] = chat
    files = kw.pop("files", None)
    for attempt in range(4):
        try:
            if files:
                for f in files.values():
                    f.seek(0)
            r = requests.post(f"https://api.telegram.org/bot{token}/{method}", data=data, files=files, timeout=300, **kw)
            if r.status_code == 200:
                return r
            print("telegram error:", r.text[:500])
            if r.status_code < 500 and r.status_code != 429:
                return r
        except requests.RequestException as e:
            print(f"telegram network error (try {attempt + 1}/4): {e}")
        time.sleep(10 * (attempt + 1))
    return None


def alert(text: str) -> None:
    _api("sendMessage", data={"text": text[:4000]})


def preview_copy(video: Path) -> Path:
    """Telegram bots can upload max 50 MB, so send a lighter copy if needed."""
    if video.stat().st_size < 45e6:
        return video
    small = video.with_name(video.stem + "_preview.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-vf", "scale=720:1280",
                    "-c:v", "libx264", "-crf", "26", "-preset", "fast", "-c:a", "aac", "-b:a", "128k", str(small)], check=True)
    return small


def send_video(video: Path, vid_id: str, caption: str):
    """Returns the Telegram response (or None); callers must check it."""
    import json
    buttons = {"inline_keyboard": [[
        {"text": "✅ Approve", "callback_data": f"approve:{vid_id}"},
        {"text": "❌ Reject", "callback_data": f"reject:{vid_id}"},
        {"text": "🔁 Redo", "callback_data": f"redo:{vid_id}"},
    ]]}
    with open(preview_copy(video), "rb") as f:
        return _api("sendVideo", data={"caption": caption[:1000], "supports_streaming": "true",
                                "reply_markup": json.dumps(buttons)}, files={"video": f})
