"""Narration: ElevenLabs (inside a strict budget) or free Kokoro voice.

The budget guard asks ElevenLabs how many credits are used, and refuses if
this video would push usage past either:
  * 90% of the monthly allowance (hard stop), or
  * today's fair share of that 90% (so credits last the whole month).
If refused, the free Kokoro voice is used instead. ElevenLabs is never
allowed to go into paid overage.
"""
import json
import subprocess
import time
from pathlib import Path

import requests

from . import config

API = "https://api.elevenlabs.io/v1"
PERIOD_SECONDS = 30 * 24 * 3600


def eleven_budget_ok(text: str) -> tuple[bool, str]:
    key = config.env("ELEVENLABS_API_KEY")
    if not key:
        return False, "no ElevenLabs key"
    try:
        r = requests.get(f"{API}/user/subscription", headers={"xi-api-key": key}, timeout=30)
        r.raise_for_status()
        sub = r.json()
    except Exception as e:  # can't verify budget -> don't spend
        return False, f"could not read ElevenLabs usage ({e})"
    used = sub["character_count"]
    limit = sub["character_limit"]
    reset = sub.get("next_character_count_reset_unix") or (time.time() + PERIOD_SECONDS)
    cost = len(text) * config.ELEVEN_CREDITS_PER_CHAR
    cap = limit * config.ELEVEN_MAX_FRACTION
    elapsed = 1 - max(0.0, reset - time.time()) / PERIOD_SECONDS
    pace_cap = cap * min(1.0, max(0.0, elapsed) + 1 / 30)   # up to and including today's share
    if used + cost > cap:
        return False, f"monthly cap reached ({used}/{limit})"
    if used + cost > pace_cap:
        return False, f"today's share used ({used:.0f} > pace {pace_cap:.0f})"
    return True, f"ok ({used}+{cost:.0f} of {limit})"


def eleven_tts(text: str, out_mp3: Path) -> None:
    r = requests.post(
        f"{API}/text-to-speech/{config.ELEVEN_VOICE_ID}?output_format=mp3_44100_128",
        headers={"xi-api-key": config.env("ELEVENLABS_API_KEY"), "Content-Type": "application/json"},
        json={
            "text": text,
            "model_id": config.ELEVEN_MODEL,
            "voice_settings": {"stability": 0.4, "similarity_boost": 0.8, "style": 0.3},
        },
        timeout=180,
    )
    r.raise_for_status()
    out_mp3.write_bytes(r.content)


def kokoro_tts(text: str, out_wav: Path) -> None:
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline

    pipe = KPipeline(lang_code="a")
    parts = [np.asarray(audio) for _, _, audio in pipe(text, voice=config.KOKORO_VOICE, speed=1.05)]
    sf.write(out_wav, np.concatenate(parts), 24000)


def narrate(text: str, workdir: Path, log: dict) -> Path:
    """Make narration audio and return a WAV path (48 kHz)."""
    raw = None
    ok, why = eleven_budget_ok(text)
    log["eleven_check"] = why
    if ok:
        try:
            raw = workdir / "voice_raw.mp3"
            eleven_tts(text, raw)
            log["voice"] = "elevenlabs"
        except Exception as e:
            log["eleven_error"] = str(e)
            raw = None
    if raw is None:
        raw = workdir / "voice_raw.wav"
        kokoro_tts(text, raw)
        log["voice"] = "kokoro"
    out = workdir / "voice.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-ar", "48000", "-ac", "1", str(out)], check=True)
    return out
