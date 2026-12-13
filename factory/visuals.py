"""Get one visual per scene.

Order of preference per scene:
  scene type "stock" -> Pixabay/Pexels video -> AI image -> generated art
  scene type "ai"    -> AI image (Cloudflare FLUX) -> Pixabay/Pexels photo -> generated art
Generated art (gradient + glow) means a video is never blocked by a
missing image.
"""
import base64
import random
from pathlib import Path

import requests
from PIL import Image, ImageDraw, ImageFilter

from . import config

STYLE = (
    "vertical cinematic digital illustration, dramatic lighting, rich saturated colours, "
    "highly detailed, epic scale, no text, no letters, no watermark"
)


def cloudflare_image(prompt: str, out: Path) -> bool:
    acct, token = config.env("CF_ACCOUNT_ID"), config.env("CF_API_TOKEN")
    if not (acct and token):
        return False
    try:
        r = requests.post(
            f"https://api.cloudflare.com/client/v4/accounts/{acct}/ai/run/{config.CF_IMAGE_MODEL}",
            headers={"Authorization": f"Bearer {token}"},
            json={"prompt": f"{prompt}, {STYLE}", "steps": 4},
            timeout=120,
        )
        if r.status_code != 200:
            return False
        img = r.json().get("result", {}).get("image")
        if not img:
            return False
        out.write_bytes(base64.b64decode(img))
        return True
    except Exception:
        return False


def _pexels(path: str, params: dict) -> dict | None:
    key = config.env("PEXELS_API_KEY")
    if not key:
        return None
    try:
        r = requests.get(f"https://api.pexels.com/{path}", headers={"Authorization": key}, params=params, timeout=30)
        return r.json() if r.status_code == 200 else None
    except Exception:
        return None


def _download(url: str, out: Path) -> bool:
    try:
        with requests.get(url, stream=True, timeout=120) as r:
            r.raise_for_status()
            with open(out, "wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        return True
    except Exception:
        return False


def pexels_video(query: str, out: Path, used: set) -> bool:
    data = _pexels("videos/search", {"query": query, "orientation": "portrait", "per_page": 10, "size": "medium"})
    for v in (data or {}).get("videos", []):
        if v["id"] in used or v.get("duration", 0) < 4:
            continue
        files = [f for f in v["video_files"] if f.get("height") and f["height"] >= 1280 and f.get("file_type") == "video/mp4"]
        if not files:
            continue
        best = min(files, key=lambda f: abs(f["height"] - 1920))
        if _download(best["link"], out):
            used.add(v["id"])
            return True
    return False


def pexels_photo(query: str, out: Path, used: set) -> bool:
    data = _pexels("v1/search", {"query": query, "orientation": "portrait", "per_page": 10})
    for p in (data or {}).get("photos", []):
        if p["id"] in used:
            continue
        if _download(p["src"]["large2x"], out):
            used.add(p["id"])
            return True
    return False


def generated_art(seed: str, out: Path) -> None:
    rnd = random.Random(seed)
    w, h = 1200, 2133
    c1 = [rnd.randint(0, 80) for _ in range(3)]
    c2 = [rnd.randint(60, 255) for _ in range(3)]
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        d.line([(0, y), (w, y)], fill=tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)))
    glow = Image.new("RGB", (w, h))
    g = ImageDraw.Draw(glow)
    for _ in range(14):
        x, y, r = rnd.randint(0, w), rnd.randint(0, h), rnd.randint(60, 380)
        g.ellipse([x - r, y - r, x + r, y + r], fill=tuple(rnd.randint(120, 255) for _ in range(3)))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(120)), 0.45)
    img.save(out, quality=95)


def _pixabay(kind: str, query: str) -> list:
    key = config.env("PIXABAY_API_KEY")
    if not key:
        return []
    url = "https://pixabay.com/api/videos/" if kind == "video" else "https://pixabay.com/api/"
    params = {"key": key, "q": query[:100], "per_page": 15, "safesearch": "true"}
    if kind == "photo":
        params.update(image_type="photo", orientation="vertical")
    try:
        r = requests.get(url, params=params, timeout=30)
        return r.json().get("hits", []) if r.status_code == 200 else []
    except Exception:
        return []


def pixabay_video(query: str, out: Path, used: set) -> bool:
    for v in _pixabay("video", query):
        pid = f"pxb{v['id']}"
        if pid in used or v.get("duration", 0) < 4:
            continue
        files = [f for f in v.get("videos", {}).values() if f.get("url") and f.get("height", 0) >= 720]
        if not files:
            continue
        best = max(files, key=lambda f: min(f["height"], 1920))
        if _download(best["url"], out):
            used.add(pid)
            return True
    return False


def pixabay_photo(query: str, out: Path, used: set) -> bool:
    for p in _pixabay("photo", query):
        pid = f"pxb{p['id']}"
        if pid in used:
            continue
        if _download(p.get("largeImageURL", ""), out):
            used.add(pid)
            return True
    return False


def get_visual(scene: dict, idx: int, workdir: Path, used: set, log: list) -> Path:
    base = workdir / f"scene_{idx:02d}"
    prompt = scene.get("visual", "")
    query = scene.get("stock_query") or prompt[:60]
    if scene.get("type") == "stock":
        for name, fn in (("pixabay-video", pixabay_video), ("pexels-video", pexels_video)):
            if fn(query, base.with_suffix(".mp4"), used):
                log.append(name)
                return base.with_suffix(".mp4")
    img = base.with_suffix(".jpg")
    if cloudflare_image(prompt, img):
        log.append("flux")
        return img
    for name, fn in (("pixabay-photo", pixabay_photo), ("pexels-photo", pexels_photo)):
        if fn(query, img, used):
            log.append(name)
            return img
    generated_art(prompt + str(idx), img)
    log.append("generated-art")
    return img
