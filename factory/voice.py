"""Narration, best available voice first, and never a silent video.

The chain is:
  1. ElevenLabs, inside a strict budget (paid plan, best quality).
  2. The free fallback chosen by config.FREE_VOICE:
       "edge"   = Microsoft Edge neural voices (no key, best free quality,
                  but Microsoft publishes no commercial-use rights for this
                  route; set FREE_VOICE=kokoro before monetising);
       "kokoro" = on-machine open voice (Apache 2.0), unlimited, licence-clean.
  3. Kokoro, always, as the floor: a free fallback that fails can still not
     leave a video without narration, so 10 videos a day always render.

The ElevenLabs budget guard asks how many credits are used and refuses if
this video would push usage past either:
  * 90% of the monthly allowance (hard stop), or
  * today's share of what's left (remaining credits / days to reset).
ElevenLabs is never allowed to go into paid overage.
"""
import json
import subprocess
import time
from pathlib import Path

import requests

from . import budget, config

API = "https://api.elevenlabs.io/v1"
PERIOD_SECONDS = 30 * 24 * 3600
EDGE_TRIES = 3


def eleven_budget_ok(text: str, slot: int) -> tuple[bool, str]:
    """slot = this video's position (0, 1, 2...) among today's scripts.

    Remaining credits (up to the 90% cap) are spread evenly over the days
    left until the monthly reset. That gives a daily allowance, which covers
    the first N videos of each day; later slots use the free voice. Because
    the slot number decides, parallel renders can't overspend together.
    """
    key = config.env("ELEVENLABS_API_KEY")
    if not key:
        return False, "no ElevenLabs key"
    try:
        r = requests.get(f"{API}/user/subscription", headers={"xi-api-key": key}, timeout=30)
        if r.status_code != 200:
            return False, f"ElevenLabs usage check refused: HTTP {r.status_code} {r.text[:200]}"
        sub = r.json()
    except Exception as e:  # can't verify budget -> don't spend
        return False, f"could not read ElevenLabs usage ({e})"
    used = sub["character_count"]
    limit = sub["character_limit"]
    reset = sub.get("next_character_count_reset_unix") or (time.time() + PERIOD_SECONDS)
    cost = len(text) * config.ELEVEN_CREDITS_PER_CHAR
    cap = limit * config.ELEVEN_MAX_FRACTION
    if used + cost > cap:
        return False, f"monthly cap reached ({used}/{limit})"
    days_left = max(1.0, (reset - time.time()) / 86400)
    per_day = (cap - used) / days_left
    per_video = max(cost, config.ELEVEN_EST_COST_PER_VIDEO)
    allowed = int(per_day // per_video)
    if slot >= allowed:
        return False, f"slot {slot} >= {allowed} ElevenLabs videos/day affordable"
    return True, f"ok slot {slot}/{allowed} ({used}+{cost:.0f} of {limit})"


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


def edge_tts_speak(text: str, out_mp3: Path, voice: str, rate: str, tries: int = EDGE_TRIES) -> None:
    """Microsoft Edge neural voice. Free and keyless, but the service
    sometimes drops the connection before sending audio, so retry."""
    import asyncio

    import edge_tts

    async def speak() -> None:
        await edge_tts.Communicate(text, voice, rate=rate).save(str(out_mp3))

    last: Exception | None = None
    for attempt in range(1, tries + 1):
        try:
            asyncio.run(speak())
            if out_mp3.exists() and out_mp3.stat().st_size > 1000:
                return
            raise RuntimeError("service returned no audio")
        except Exception as e:
            last = e
            if out_mp3.exists():
                out_mp3.unlink()
            time.sleep(1.5 * attempt)
    raise RuntimeError(f"Edge voice failed after {tries} tries: {last}")


def fit_duration(wav: Path, log: dict) -> Path:
    """Nudge the narration into the length spec with ffmpeg `atempo`.

    Voices differ in pace: the same 120-word script is ~40 s with Edge and
    ~45 s with Kokoro, and ElevenLabs sits between them. A small speed
    change (at most 12%, pitch preserved) keeps every voice inside
    MIN/MAX_SECONDS instead of failing QC on a video that is otherwise good.
    Scripts far outside the spec are left alone for QC to report.
    """
    d = _duration(wav)
    target_low = config.MIN_SECONDS - 0.7     # assemble adds ~0.8 s of outro
    target_high = config.MAX_SECONDS - 1.0
    if d <= 0 or target_low <= d <= target_high:
        return wav
    target = target_low if d < target_low else target_high
    ratio = min(max(d / target, 0.88), 1.12)
    if abs(ratio - 1) < 0.005:
        return wav
    fitted = wav.with_name("voice_fit.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav),
                    "-filter:a", f"atempo={ratio:.4f}", "-ar", "48000", "-ac", "1", str(fitted)], check=True)
    log["voice_speed"] = round(ratio, 3)
    return fitted


def _duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True).stdout
    try:
        return float(out.strip())
    except ValueError:
        return 0.0


def narrate(text: str, workdir: Path, log: dict, slot: int = 0) -> Path:
    """Make narration audio and return a WAV path (48 kHz)."""
    budget.require_running()
    raw = None
    ok, why = eleven_budget_ok(text, slot)
    credit_cost = len(text) * config.ELEVEN_CREDITS_PER_CHAR
    if ok:
        ok, why = budget.can_use_eleven(credit_cost)
        log["budget_check"] = why
    log["eleven_check"] = why
    if ok:
        try:
            raw = workdir / "voice_raw.mp3"
            eleven_tts(text, raw)
            log["voice"] = "elevenlabs"
            budget.record("eleven", credits=credit_cost, voice="elevenlabs", chars=len(text))
        except Exception as e:
            log["eleven_error"] = str(e)
            raw = None
    if raw is None and config.FREE_VOICE == "edge":
        try:
            raw = workdir / "voice_raw_edge.mp3"
            edge_tts_speak(text, raw, config.EDGE_VOICE, config.EDGE_RATE)
            log["voice"] = f"edge:{config.EDGE_VOICE}"
        except Exception as e:
            log["edge_error"] = str(e)[:300]
            raw = None
    if raw is None:
        raw = workdir / "voice_raw.wav"
        kokoro_tts(text, raw)
        log["voice"] = "kokoro"
    out = workdir / "voice.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-ar", "48000", "-ac", "1", str(out)], check=True)
    return fit_duration(out, log)
