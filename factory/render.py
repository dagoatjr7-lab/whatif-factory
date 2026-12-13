"""Turn scene visuals + narration + timings into the final 9:16 MP4 with FFmpeg."""
import shutil
import subprocess
from pathlib import Path

from . import config, sound

W, H, FPS = config.WIDTH, config.HEIGHT, config.FPS
GRADE = "eq=saturation=1.15:contrast=1.05,vignette=PI/5"


def run(cmd: list, cwd: Path | None = None) -> None:
    res = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed:\n{' '.join(map(str, cmd))}\n{res.stderr[-3000:]}")


def scene_clip(src: Path, dur: float, idx: int, emphasis: bool, out: Path) -> None:
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-r", str(FPS), "-an"]
    if src.suffix == ".mp4":
        vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},setsar=1,{GRADE}"
        run(["ffmpeg", "-y", "-stream_loop", "-1", "-t", f"{dur:.3f}", "-i", str(src), "-vf", vf, "-t", f"{dur:.3f}", *enc, str(out)])
        return
    cw, ch = int(W * 1.12) // 2 * 2, int(H * 1.12) // 2 * 2
    cover = f"scale={cw}:{ch}:force_original_aspect_ratio=increase,crop={cw}:{ch},setsar=1"
    if emphasis or idx % 3 == 2:
        # slow push-in (zoom) for dramatic moments
        move = f"scale=w='{W}*(1.0+0.12*t/{dur:.3f})':h=-2:eval=frame,crop={W}:{H}"
        cover = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
    else:
        # gentle pan, alternating direction each scene
        sign = 1 if idx % 2 == 0 else -1
        move = f"crop={W}:{H}:x='(iw-{W})/2+{sign}*(iw-{W})/2*(2*t/{dur:.3f}-1)':y='(ih-{H})/2'"
    vf = f"{cover},{move},fps={FPS},{GRADE},format=yuv420p"
    run(["ffmpeg", "-y", "-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", str(src), "-vf", vf, "-t", f"{dur:.3f}", *enc, str(out)])


def _ass_escape(s: str) -> str:
    return s.replace("\\", "").replace("{", "(").replace("}", ")")


def _ts(t: float) -> str:
    t = max(0.0, t)
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def write_ass(words: list[dict], title: str, title_end: float, path: Path) -> None:
    f, size = config.FONT_NAME, config.FONT_SIZE
    lines = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {W}", f"PlayResY: {H}", "WrapStyle: 0", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, "
        "Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Cap,{f},{size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,2,0,1,7,3,2,80,80,560,1",
        f"Style: Title,{f},84,&H00FFFFFF,&H00FFFFFF,&H00000000,&HC0000000,0,0,0,0,100,100,1,0,3,18,0,8,70,70,230,1",
        "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    if title:
        lines.append(f"Dialogue: 1,{_ts(0)},{_ts(title_end)},Title,,0,0,0,,{{\\fad(150,250)}}{_ass_escape(title.upper())}")
    n = config.WORDS_PER_CHUNK
    for c in range(0, len(words), n):
        chunk = words[c:c + n]
        for j, w in enumerate(chunk):
            start = w["start"]
            end = chunk[j + 1]["start"] if j + 1 < len(chunk) else w["end"] + 0.15
            if c + n < len(words):
                end = min(end, words[c + n]["start"])
            parts = []
            for k, x in enumerate(chunk):
                txt = _ass_escape(x["word"].upper())
                if k == j:
                    txt = f"{{\\c{config.HIGHLIGHT}\\fscx112\\fscy112}}{txt}{{\\c&H00FFFFFF&\\fscx100\\fscy100}}"
                parts.append(txt)
            lines.append(f"Dialogue: 0,{_ts(start)},{_ts(max(end, start + 0.05))},Cap,,0,0,0,,{' '.join(parts)}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def assemble(workdir: Path, clips: list[Path], voice: Path, total: float, scenes: list[dict],
             ranges: list[tuple[float, float]], mood: str, out: Path) -> str:
    """Join clips, burn captions, mix voice + music + SFX. Returns music credit ('' if none)."""
    concat = workdir / "concat.txt"
    concat.write_text("".join(f"file '{c.name}'\n" for c in clips), encoding="utf-8")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", "concat.txt", "-c", "copy", "video.mp4"], cwd=workdir)

    music, credit = sound.pick_music(mood, total, workdir)
    inputs = ["-i", "video.mp4", "-i", voice.name, "-stream_loop", "-1", "-i", str(music.resolve())]
    sfx_cache: dict[str, Path] = {}
    cues = []
    for i, (sc, (start, _)) in enumerate(zip(scenes, ranges)):
        name = sc.get("sfx") or ("whoosh" if i > 0 else "none")
        if name not in sound.SFX:
            continue
        if name not in sfx_cache:
            sfx_cache[name] = sound.SFX[name](workdir / f"sfx_{name}.wav")
        at = start - (1.4 if name == "riser" else 0.15)
        vol = 0.35 if name == "whoosh" else 0.8
        cues.append((sfx_cache[name], max(0.0, at), vol))
    for p, _, _ in cues:
        inputs += ["-i", p.name]

    fonts = workdir / "fonts"
    fonts.mkdir(exist_ok=True)
    for ttf in (config.ASSETS_DIR / "fonts").glob("*.ttf"):
        shutil.copy(ttf, fonts / ttf.name)

    fc = [
        "[0:v]subtitles=captions.ass:fontsdir=fonts[v]",
        "[1:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[voice][key]",
        f"[2:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.30,atrim=0:{total:.3f}[mus]",
        "[mus][key]sidechaincompress=threshold=0.04:ratio=6:attack=20:release=400[duck]",
    ]
    mix = ["[voice]", "[duck]"]
    for k, (_, at, vol) in enumerate(cues):
        ms = int(at * 1000)
        fc.append(f"[{3 + k}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[s{k}]")
        mix.append(f"[s{k}]")
    fc.append(f"{''.join(mix)}amix=inputs={len(mix)}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[a]")

    run(["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(fc), "-map", "[v]", "-map", "[a]",
         "-t", f"{total:.3f}", "-c:v", "libx264", "-preset", "medium", "-crf", str(config.CRF),
         "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", str(FPS),
         "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(out.resolve())], cwd=workdir)
    return credit
