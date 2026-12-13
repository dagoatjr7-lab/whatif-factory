"""Sound effects and music.

Sound effects are synthesized here from maths (no licences needed).
Music: if assets/music contains tracks (each with a .json licence note),
one matching the mood is used and its credit line is added to the
captions. If the folder is empty, a simple ambient music bed is
synthesized, which is always copyright-free.
"""
import json
import random
import wave
from pathlib import Path

import numpy as np

from . import config

SR = 48000


def _save(path: Path, sig: np.ndarray) -> Path:
    sig = np.clip(sig, -1, 1)
    if sig.ndim == 1:
        sig = np.stack([sig, sig], axis=1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((sig * 32767).astype("<i2").tobytes())
    return path


def whoosh(path: Path) -> Path:
    n = int(SR * 0.6)
    t = np.linspace(0, 1, n)
    noise = np.random.default_rng(1).standard_normal(n)
    # crude band-pass that sweeps upward: moving average of decreasing width
    out = np.zeros(n)
    for i, k in enumerate(np.linspace(40, 3, 12).astype(int)):
        seg = slice(i * n // 12, (i + 1) * n // 12)
        out[seg] = np.convolve(noise, np.ones(k) / k, mode="same")[seg]
    env = np.sin(np.pi * t) ** 2
    return _save(path, out * env * 0.5)


def boom(path: Path) -> Path:
    n = int(SR * 1.4)
    t = np.arange(n) / SR
    f = 55 * np.exp(-t * 1.5) + 30
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3)
    sig += np.random.default_rng(2).standard_normal(n) * np.exp(-t * 18) * 0.3
    return _save(path, sig * 0.9)


def riser(path: Path) -> Path:
    n = int(SR * 1.5)
    t = np.arange(n) / SR
    f = 200 + 900 * (t / t[-1]) ** 2
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * (t / t[-1]) ** 2 * 0.25
    sig += np.random.default_rng(3).standard_normal(n) * (t / t[-1]) ** 3 * 0.15
    return _save(path, sig)


SFX = {"whoosh": whoosh, "boom": boom, "riser": riser}

MOOD_CHORDS = {   # semitone offsets from A2 (110 Hz)
    "epic": [[0, 7, 12, 15], [-4, 3, 8, 12], [-7, 0, 5, 9], [-2, 5, 10, 14]],
    "eerie": [[0, 3, 6, 10], [1, 4, 8, 11], [0, 3, 7, 10], [-1, 3, 6, 9]],
    "playful": [[0, 4, 7, 12], [5, 9, 12, 16], [7, 11, 14, 19], [0, 4, 7, 11]],
    "hopeful": [[0, 4, 7, 11], [-3, 4, 9, 12], [5, 9, 12, 16], [7, 11, 14, 17]],
}


def synth_music(path: Path, seconds: float, mood: str) -> Path:
    chords = MOOD_CHORDS.get(mood, MOOD_CHORDS["epic"])
    bar = 4.0
    n = int(SR * seconds)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for i in range(int(seconds // bar) + 1):
        a, b = int(i * bar * SR), min(n, int((i + 1) * bar * SR + SR))
        if a >= n:
            break
        tt = t[a:b] - t[a]
        env = np.minimum(1, tt / 1.0) * np.minimum(1, np.maximum(0, (bar + 1 - tt) / 1.0))
        for semi in chords[i % len(chords)]:
            f = 110 * 2 ** (semi / 12)
            out[a:b] += (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * 2 * f * tt + 1)) * env * 0.08
    pulse = (np.sin(2 * np.pi * t * (2 if mood != "eerie" else 1)) > 0.9) * np.sin(2 * np.pi * 55 * t) * 0.12
    return _save(path, out + pulse)


def pick_music(mood: str, seconds: float, workdir: Path) -> tuple[Path, str]:
    """Return (music file, credit line or '')."""
    tracks = []
    for js in (config.ASSETS_DIR / "music").glob("*.json"):
        meta = json.loads(js.read_text(encoding="utf-8"))
        audio = js.with_suffix(meta.get("ext", ".mp3"))
        if audio.exists() and mood in meta.get("moods", [mood]):
            tracks.append((audio, meta.get("credit", "")))
    if tracks:
        return random.choice(tracks)
    return synth_music(workdir / "music.wav", seconds + 2, mood), ""
