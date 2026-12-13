"""Automatic quality check of a finished video. Returns a list of problems (empty = pass)."""
import json
import re
import subprocess
from pathlib import Path

from . import config


def check(video: Path) -> list[str]:
    problems = []
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height",
         "-of", "json", str(video)], capture_output=True, text=True)
    info = json.loads(probe.stdout or "{}")
    dur = float(info.get("format", {}).get("duration", 0))
    if not config.MIN_SECONDS <= dur <= config.MAX_SECONDS:
        problems.append(f"length {dur:.1f}s outside {config.MIN_SECONDS}-{config.MAX_SECONDS}s")
    streams = info.get("streams", [])
    v = [s for s in streams if s.get("codec_type") == "video"]
    if not v or (v[0].get("width"), v[0].get("height")) != (config.WIDTH, config.HEIGHT):
        problems.append("wrong resolution")
    if not any(s.get("codec_type") == "audio" for s in streams):
        problems.append("no audio")
    vol = subprocess.run(["ffmpeg", "-i", str(video), "-af", "volumedetect", "-vn", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    m = re.search(r"mean_volume: (-?[\d.]+) dB", vol)
    if not m or float(m.group(1)) < -35:
        problems.append("audio too quiet / silent")
    return problems
