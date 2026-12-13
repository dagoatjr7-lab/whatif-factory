"""Narrate an episode and write word-level timings straight from the voice.

Edge neural voices emit a WordBoundary event per spoken word (offset and
duration in 100 ns ticks), so we get exact word timings without running a
speech recogniser. Outputs, next to each other:

    <name>.mp3    the narration
    <name>.wav    48 kHz mono (for the factory's assembler)
    words.json    [{"w": "Tomorrow", "s": 0.05, "e": 0.42}, ...]

Usage:
    python engine/scripts/make_voice.py script.txt out/episode [--voice en-US-AndrewNeural]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import subprocess
from pathlib import Path

import edge_tts

TICKS = 10_000_000  # 100 ns per tick


async def speak(text: str, voice: str, rate: str, out_mp3: Path) -> list[dict]:
    com = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    chunks: list[bytes] = []
    words: list[dict] = []
    async for ev in com.stream():
        if ev["type"] == "audio":
            chunks.append(ev["data"])
        elif ev["type"] == "WordBoundary":
            start = ev["offset"] / TICKS
            end = (ev["offset"] + ev["duration"]) / TICKS
            words.append({"w": ev["text"], "s": round(start, 4), "e": round(end, 4)})
    if not chunks:
        raise RuntimeError("voice service returned no audio")
    out_mp3.write_bytes(b"".join(chunks))
    return words


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("script", type=Path)
    ap.add_argument("out", type=Path, help="path without extension, e.g. out/sunwest")
    ap.add_argument("--voice", default="en-US-AndrewNeural")
    ap.add_argument("--rate", default="+0%")
    args = ap.parse_args()

    text = " ".join(args.script.read_text(encoding="utf-8").split())
    args.out.parent.mkdir(parents=True, exist_ok=True)
    mp3 = args.out.with_suffix(".mp3")
    wav = args.out.with_suffix(".wav")

    words = asyncio.run(speak(text, args.voice, args.rate, mp3))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3),
                    "-ar", "48000", "-ac", "1", str(wav)], check=True)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                "-of", "csv=p=0", str(wav)], capture_output=True, text=True).stdout.strip())
    (args.out.parent / "words.json").write_text(json.dumps(words, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"{dur:.2f}s, {len(words)} words, {len(text.split())} in script -> {wav}")


if __name__ == "__main__":
    main()
