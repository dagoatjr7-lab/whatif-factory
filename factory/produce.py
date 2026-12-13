"""Make ONE finished video from ONE script file.

    python -m factory.produce queue/2026-12-14/what-if-the-moon-vanished.json
"""
import json
import subprocess
import sys
import time
import traceback
from pathlib import Path

from . import budget, config, notify, qc, render, timing, visuals, voice

AI_NOTE = "Made with AI-generated visuals and voice."


def duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True).stdout
    return float(out.strip())


def package(script: dict, credit: str) -> dict:
    tags = " ".join("#" + t.lstrip("#") for t in script.get("hashtags", []))
    caps = script.get("captions", {})
    tail = f"\n\n{AI_NOTE}" + (f"\nMusic: {credit}" if credit else "")
    return {
        "youtube_title": caps.get("youtube_title", script["title"])[:100],
        "youtube_description": caps.get("youtube_description", script["title"]) + tail + f"\n\n{tags}",
        "tiktok_caption": (caps.get("tiktok", script["title"]) + f" {tags}")[:2200],
        "instagram_caption": caps.get("instagram", script["title"]) + tail + f"\n\n{tags}",
        "ai_disclosure": True,
    }


def produce(script_path: Path, notify_owner: bool = True) -> Path | None:
    """Render one script. Returns None (without failing the job) when stopped."""
    why = budget.stopped()
    if why:
        print(f"SKIP {script_path.stem}: STOP file present ({why})")
        return None
    script = json.loads(script_path.read_text(encoding="utf-8"))
    vid = script_path.stem
    work = config.OUT_DIR / "work" / vid
    work.mkdir(parents=True, exist_ok=True)
    out = config.OUT_DIR / f"{vid}.mp4"
    log = {"id": vid, "started": time.strftime("%Y-%m-%d %H:%M:%S")}
    scenes = script["scenes"]

    # 1. voice
    text = " ".join(s["text"].strip() for s in scenes)
    test_voice = script.get("_test_voice_file")       # only used for offline tests
    if test_voice:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", test_voice, "-ar", "48000", "-ac", "1",
                        str(work / "voice.wav")], check=True)
        wav, log["voice"] = work / "voice.wav", "test-file"
    else:
        siblings = sorted(x.name for x in script_path.parent.glob("*.json"))
        slot = siblings.index(script_path.name) if script_path.name in siblings else 0
        wav = voice.narrate(text, work, log, slot)
    total = duration(wav) + 0.8

    # 2. timing
    words = timing.word_timings(wav)
    ranges = timing.scene_ranges(scenes, words, total)

    # 3. visuals -> moving clips
    used, vlog, clips = set(), [], []
    for i, (sc, (a, b)) in enumerate(zip(scenes, ranges)):
        src = visuals.get_visual(sc, i, work, used, vlog)
        clip = work / f"clip_{i:02d}.mp4"
        render.scene_clip(src, b - a, i, bool(sc.get("emphasis")), clip)
        clips.append(clip)
    log["visuals"] = vlog

    # 4. captions + final mix
    hook = script.get("on_screen_hook") or script["title"]
    render.write_ass(words, hook, min(3.0, ranges[0][1]), work / "captions.ass")
    credit = render.assemble(work, clips, wav, total, scenes, ranges, script.get("mood", "epic"), out)

    # 5. check + package
    log["qc_problems"] = qc.check(out)
    log["status"] = "NEEDS_FIX" if log["qc_problems"] or script.get("needs_review") else "PENDING_APPROVAL"
    log["eleven_credits"] = int(len(text) * config.ELEVEN_CREDITS_PER_CHAR) if log.get("voice") == "elevenlabs" else 0
    seconds = round(duration(out), 1)
    meta = {**log, "title": script["title"], "duration": seconds,
            "sources": script.get("claims", []), "review_notes": script.get("review_notes", []),
            "costs": {"eleven_credits": log["eleven_credits"], "ai_calls": 0},
            "posts": package(script, credit)}
    out.with_suffix(".json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    # Credits are already recorded by the voice step ("eleven"). The video line
    # keeps the number for the log but adds no credits, so a local run cannot
    # count the same spend twice against the daily cap.
    budget.record("video", credits=0, eleven_credits=log["eleven_credits"], id=vid,
                  voice=log.get("voice"), duration=seconds)

    print(json.dumps({k: v for k, v in log.items()}, ensure_ascii=False))
    if notify_owner:
        warn = ""
        voice_used = log.get("voice", "")
        if voice_used.startswith("edge"):
            why = (log.get("eleven_error") or log.get("eleven_check") or "budget")[:120]
            warn += f"\nℹ️ Free Edge voice (ElevenLabs not used: {why})"
        elif voice_used == "kokoro":
            why = (log.get("edge_error") or log.get("eleven_error") or log.get("eleven_check")
                   or "no free voice available")
            warn += f"\n⚠️ Fell back to Kokoro: {why}"[:300]
        if log["qc_problems"]:
            warn += "\n⚠️ QC: " + "; ".join(log["qc_problems"])
        if script.get("review_notes"):
            warn += "\n⚠️ Fact-check: " + "; ".join(script["review_notes"])[:400]
        src = "\n".join(c.get("source", "") for c in script.get("claims", [])[:4])
        notify.send_video(out, vid, f"🎬 {script['title']}\n{meta['duration']}s · voice: {log['voice']}{warn}\n\nSources:\n{src}")
    return out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    failures = 0
    for arg in sys.argv[1:]:
        try:
            done = produce(Path(arg))
            print("done:", done if done else "skipped (STOP)")
        except Exception:
            failures += 1
            err = traceback.format_exc()
            print(err)
            notify.alert(f"❗ Video failed: {Path(arg).stem}\n{err[-1500:]}")
    sys.exit(1 if failures else 0)
