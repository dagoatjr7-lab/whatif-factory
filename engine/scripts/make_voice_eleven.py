"""Narrate an episode with ElevenLabs and write word timings in one call.

The /with-timestamps endpoint returns character-level alignment beside the
audio, so no speech recogniser or local voice model is needed. This is the
cloud counterpart of make_voice.py (which uses Edge WordBoundary events).

    python engine/scripts/make_voice_eleven.py episodes/spin/script.txt episodes/spin/narration

Writes narration.mp3, narration.wav (48 kHz mono) and words.json. The secret
comes only from ELEVENLABS_API_KEY in the environment.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import subprocess
from pathlib import Path

import requests

API = "https://api.elevenlabs.io/v1"


def words_from_alignment(alignment: dict) -> list[dict]:
    chars = alignment["characters"]
    starts = alignment["character_start_times_seconds"]
    ends = alignment["character_end_times_seconds"]
    if not (len(chars) == len(starts) == len(ends)):
        raise RuntimeError("ElevenLabs returned misaligned character timing arrays")
    words: list[dict] = []
    current = ""
    start = 0.0
    end = 0.0
    for char, s, e in zip(chars, starts, ends):
        if char.isspace():
            if current:
                words.append({"w": current, "s": round(start, 4), "e": round(end, 4)})
                current = ""
            continue
        if not current:
            start = float(s)
        current += char
        end = float(e)
    if current:
        words.append({"w": current, "s": round(start, 4), "e": round(end, 4)})
    if not words:
        raise RuntimeError("ElevenLabs returned no word timings")
    return words


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("script", type=Path)
    ap.add_argument("out", type=Path, help="path without extension, e.g. episodes/spin/narration")
    ap.add_argument("--voice", default=os.getenv("ELEVEN_VOICE_ID", "pNInz6obpgDQGcFmaJgB"))
    ap.add_argument("--model", default=os.getenv("ELEVEN_MODEL", "eleven_flash_v2_5"))
    args = ap.parse_args()

    key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    if not key:
        raise SystemExit("ELEVENLABS_API_KEY is not set")
    text = " ".join(args.script.read_text(encoding="utf-8").split())
    r = requests.post(
        f"{API}/text-to-speech/{args.voice}/with-timestamps",
        params={"output_format": "mp3_44100_128"},
        headers={"xi-api-key": key, "Content-Type": "application/json"},
        json={"text": text, "model_id": args.model},
        timeout=180,
    )
    if r.status_code != 200:
        # Do not print the request headers or any credential.
        raise RuntimeError(f"ElevenLabs failed ({r.status_code}): {r.text[:500]}")
    body = r.json()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    mp3 = args.out.with_suffix(".mp3")
    wav = args.out.with_suffix(".wav")
    mp3.write_bytes(base64.b64decode(body["audio_base64"]))

    alignment = body.get("alignment") or body.get("normalized_alignment")
    if not alignment:
        raise RuntimeError("ElevenLabs response did not contain alignment data")
    words = words_from_alignment(alignment)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3),
                    "-ar", "48000", "-ac", "1", str(wav)], check=True)
    duration = float(subprocess.run([
        "ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)
    ], capture_output=True, text=True, check=True).stdout.strip())
    (args.out.parent / "words.json").write_text(
        json.dumps(words, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"{duration:.2f}s, {len(words)} timed words, {len(text.split())} script words -> {wav}")


if __name__ == "__main__":
    main()
