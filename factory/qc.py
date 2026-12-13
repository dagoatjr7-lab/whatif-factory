"""Automatic quality check of a finished video. Returns a list of problems
(empty = pass).

Phase 0 of the 2026-12-13 audit: the old check only looked at length,
resolution and average volume. This one reuses the approach proven in
`whale-short/scripts/short_qa.py`: black / pure-white / frozen frames, long
silences and audio clipping, on top of the basic specs. Frames are analysed
at 90x160 so a 60 s video takes a few seconds rather than minutes.
"""
import json
import re
import subprocess

import numpy as np

from . import config

SAMPLE_W, SAMPLE_H = 90, 160
FROZEN_MIN_FRAMES = 12      # 0.4 s at 30 fps
BLACK, WHITE = 0.04, 0.93   # mean luma thresholds
FROZEN_DIFF = 0.02


def _run(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(args, capture_output=True, text=True)


def _frames(video) -> "np.ndarray | None":
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(video),
         "-vf", f"scale={SAMPLE_W}:{SAMPLE_H}:flags=area",
         "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True).stdout
    size = SAMPLE_W * SAMPLE_H * 3
    n = len(raw) // size
    if n == 0:
        return None
    return np.frombuffer(raw[: n * size], np.uint8).reshape(n, SAMPLE_H, SAMPLE_W, 3)


def _frame_problems(F: np.ndarray) -> list[str]:
    problems: list[str] = []
    f32 = F.astype(np.float32) / 255
    luma = f32 @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    L = luma.reshape(len(F), -1)
    mean = L.mean(1)
    diff = np.abs(np.diff(F.astype(np.int16), axis=0)).mean(axis=(1, 2, 3))

    # Ignore the first/last 0.1 s so a fade-in/out is not called a black frame.
    head, tail = 3, 3
    core = slice(head, max(head, len(mean) - tail))
    black = np.where(mean[core] < BLACK)[0] + head
    white = np.where(mean[core] > WHITE)[0] + head
    if len(black):
        problems.append(f"{len(black)} black frames (first at frame {int(black[0])})")
    if len(white):
        problems.append(f"{len(white)} pure-white frames (first at frame {int(white[0])})")

    frozen, start = [], None
    for i, d in enumerate(diff):
        if d < FROZEN_DIFF:
            start = i if start is None else start
        else:
            if start is not None and i - start >= FROZEN_MIN_FRAMES:
                frozen.append((start, i))
            start = None
    if start is not None and len(diff) - start >= FROZEN_MIN_FRAMES:
        frozen.append((start, len(diff)))
    if frozen:
        problems.append(f"{len(frozen)} frozen spans >=0.4 s (first frames {frozen[0][0]}-{frozen[0][1]})")
    return problems


def check(video) -> list[str]:
    problems: list[str] = []
    probe = _run("ffprobe", "-v", "error", "-show_entries",
                 "format=duration:stream=codec_type,width,height",
                 "-of", "json", str(video))
    try:
        info = json.loads(probe.stdout or "{}")
    except json.JSONDecodeError:
        return ["could not read the video file"]

    dur = float(info.get("format", {}).get("duration", 0))
    if not config.MIN_SECONDS <= dur <= config.MAX_SECONDS:
        problems.append(f"length {dur:.1f}s outside {config.MIN_SECONDS}-{config.MAX_SECONDS}s")

    streams = info.get("streams", [])
    video_streams = [s for s in streams if s.get("codec_type") == "video"]
    if not video_streams or (video_streams[0].get("width"), video_streams[0].get("height")) != (config.WIDTH, config.HEIGHT):
        problems.append("wrong resolution")
    if not any(s.get("codec_type") == "audio" for s in streams):
        problems.append("no audio")
    else:
        vol = _run("ffmpeg", "-i", str(video), "-af", "volumedetect", "-vn", "-f", "null", "-").stderr
        m = re.search(r"mean_volume: (-?[\d.]+) dB", vol)
        if not m or float(m.group(1)) < -35:
            problems.append("audio too quiet / silent")

        loud = _run("ffmpeg", "-i", str(video), "-map", "0:a:0",
                    "-af", "ebur128=peak=true", "-f", "null", "-").stderr
        peak = re.search(r"Peak:\s*(-?[\d.]+) dBFS", loud)
        if peak and float(peak.group(1)) > -0.1:
            problems.append(f"audio clips (true peak {peak.group(1)} dBFS)")

        sil = _run("ffmpeg", "-i", str(video), "-map", "0:a:0",
                   "-af", "silencedetect=n=-45dB:d=2.0", "-f", "null", "-").stderr
        if "silence_start" in sil:
            n = sil.count("silence_start")
            problems.append(f"{n} silence(s) longer than 2 s")

    F = _frames(video)
    if F is None:
        problems.append("could not decode frames")
    else:
        problems.extend(_frame_problems(F))
    return problems
