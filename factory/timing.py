"""Find exactly when each word is spoken, and when each scene starts/ends."""
from pathlib import Path


def word_timings(audio: Path) -> list[dict]:
    from faster_whisper import WhisperModel

    import subprocess
    import numpy as np

    # decode with ffmpeg ourselves (avoids PyAV version problems)
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(audio), "-f", "f32le", "-ac", "1",
                          "-ar", "16000", "-"], capture_output=True, check=True).stdout
    samples = np.frombuffer(raw, dtype=np.float32)
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    segments, _ = model.transcribe(samples, word_timestamps=True, vad_filter=False)
    words = []
    for seg in segments:
        for w in seg.words or []:
            words.append({"word": w.word.strip(), "start": float(w.start), "end": float(w.end)})
    return words


def scene_ranges(scenes: list[dict], words: list[dict], total: float) -> list[tuple[float, float]]:
    """Split the narration time between scenes in proportion to their text.

    Each boundary snaps to the start of the spoken word nearest that point,
    so cuts land on word starts instead of mid-word.
    """
    lengths = [max(1, len(s["text"])) for s in scenes]
    total_chars = sum(lengths)
    bounds = [0.0]
    acc = 0
    for n in lengths[:-1]:
        acc += n
        if words:
            idx = min(len(words) - 1, round(acc / total_chars * len(words)))
            t = words[idx]["start"]
        else:
            t = acc / total_chars * total
        bounds.append(max(bounds[-1] + 0.6, t))
    bounds.append(total)
    return [(bounds[i], bounds[i + 1]) for i in range(len(scenes))]
