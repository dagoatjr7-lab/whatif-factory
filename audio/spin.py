# Soundtrack of "What If the Earth Stopped Spinning?": the series' barn-dance
# score, cut to seven shots, with synthesized wind, surf, launch, crash and Moon
# cues. Standard mix: music -10 LU under the voice, SFX -6 dB. Master -15 LUFS.
#   python audio/spin.py  -> out/spin/audio/mix.wav (+ stems, cues.md)
import os
import json
import numpy as np
from scipy import ndimage
from dsp import (SR, ns, tt, dbg, rng, lp, bp, fades, phase, pan, st, place,
                 make_ir, convolve_st, read_wav, write_wav, integrated,
                 momentary_max, true_peak)
import sfx_gen as G
import instruments as I
import whale as Wh
import emu as E
from sunwest import space_hum, tanpura, blip, heat, MEL, PROG, CHD, B

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STORY = os.path.join(ROOT, "out", "spin")
OUT = os.path.join(STORY, "audio")
FPS = 30
TOTAL = 2130
DUR = TOTAL / FPS
N = ns(DUR)
fr = lambda f: f / FPS
SFX_DB, MUSIC_LU = -6.0, -10.0

# The seven shots of engine/src/videos/spin/story.ts.
SHOTS = [(0, 112, "promenade"), (112, 424, "town"), (424, 794, "storm"),
         (794, 1078, "storm"), (1078, 1263, "pole"), (1263, 1668, "town"),
         (1668, 2130, "space")]
CUTS = [112, 424, 794, 1078, 1263, 1668]
WORDS = json.load(open(os.path.join(STORY, "words.json"), encoding="utf8"))
CUES = []


def reverse_swell(r, d=0.9):
    t = tt(d)
    f0 = np.interp(t, [0, d * 0.5, d], [180, 2600, 420])
    y = np.sin(phase(np.cumsum(f0) / SR)) * 0.4 + bp(r.standard_normal(len(t)), 400, 5000, 1) * 0.9
    env = np.where(t < d * 0.5, (t / (d * 0.5)) ** 2, (1 - (t - d * 0.5) / (d * 0.5)) ** 1.5)
    return fades(y * env, 0.004, 0.12)


def bark(r):
    d = 0.32
    t = tt(d)
    f0 = np.interp(t, [0, 0.06, d], [380, 620, 300])
    y = sum(np.sin(phase(f0 * k)) / k for k in range(1, 6))
    return fades(bp(y + 0.6 * r.standard_normal(len(t)), 250, 3500, 1) * np.exp(-t / 0.09) * (1 - np.exp(-t / 0.006)), 0.002, 0.05)


def sfx_stem(vI):
    out = np.zeros((2, N))
    R = lambda s: rng(5000 + s)

    def ev(t, x, rel, p=0.0, name="", mode="momentary"):
        x = x if x.ndim == 2 else pan(x, p)
        cur = momentary_max(x) if mode == "momentary" else integrated(x)
        g = dbg(vI + rel + SFX_DB - cur) if np.isfinite(cur) else 0.0
        place(out, x * g, t)
        CUES.append((t, name, rel))

    wind = st(G.breeze(DUR + 1, R(1), 1.0, 0.2, 800))
    wind *= dbg(vI - 20 + SFX_DB - integrated(wind))
    gulls = st(Wh.gulls(DUR + 1, R(3), 0.45))
    gulls *= dbg(vI - 22 + SFX_DB - momentary_max(gulls))
    surf = st(Wh.surf(DUR + 1, R(5)))
    surf *= dbg(vI - 18 + SFX_DB - integrated(surf))
    hum = st(space_hum(DUR + 1, R(6)))
    hum *= dbg(vI - 20 + SFX_DB - integrated(hum))
    crowd = Wh.murmur(DUR + 1, R(7), 18)
    crowd *= dbg(vI - 18 + SFX_DB - integrated(crowd))
    # wind, gulls, surf, space hum, town murmur
    lvl = {"promenade": (0.30, 0.55, 0.75, 0.00, 0.00),
           "town": (0.25, 0.35, 0.40, 0.00, 0.45),
           "space": (0.05, 0.00, 0.00, 0.85, 0.00),
           "storm": (1.00, 0.00, 0.60, 0.00, 0.20),
           "pole": (0.85, 0.00, 0.10, 0.30, 0.00)}
    env = np.zeros((5, N))
    for a, b, pl in SHOTS:
        env[:, ns(fr(a)):ns(fr(b))] = np.array(lvl[pl])[:, None]
    env = ndimage.uniform_filter1d(env, ns(0.2), axis=1)
    out += wind[:, :N] * env[0] + gulls[:, :N] * env[1] + surf[:, :N] * env[2] + hum[:, :N] * env[3] + crowd[:, :N] * env[4]
    CUES.append((0, "promenade, town, storm, pole and space ambience", -20))

    for k, c in enumerate(CUTS):
        ev(fr(c) - 0.10, G.whoosh(0.42, R(20 + k), 0.12, 400, 2200, 0.8, 0.15, 0.12), -17,
           ((k % 3) - 1) * 0.3, f"cut whoosh f{c}")
    ev(fr(21), G.push_thump(R(30)), -10, 0, "the Earth stops")
    ev(fr(167), G.whoosh(1.0, R(31), 0.4, 200, 1800, 1.0, 0.3, 0.3), -12, 0, "the planet turns")
    ev(fr(226), I.glock(I.m2f(84), 0.55, R(32), 1.0), -12, 0.2, "a thousand miles an hour")
    ev(fr(449), reverse_swell(R(33), 1.0), -8, 0, "now, stop")
    ev(fr(496), Wh.wood_thunk(R(34), 1.0), -10, 0, "the ground stops")
    ev(fr(531), G.whoosh(1.4, R(35), 0.5, 150, 2200, 1.0, 0.2, 0.3), -8, 0, "you keep flying east")
    ev(fr(581), bark(R(36)), -13, 0.3, "your dog")
    ev(fr(603), E.metal_clank(R(37), 90, 1.0), -12, -0.2, "your car")
    ev(fr(625), Wh.wood_thunk(R(38), 1.4), -10, 0.1, "your house")
    ev(fr(771), G.push_thump(R(39)), -6, 0, "faster than sound")
    ev(fr(814), G.breeze(2.8, R(40), 1.0, 0.25, 1100), -7, 0, "then the air hits")
    for k in range(5):
        ev(fr(842) + 0.24 * k, G.whoosh(0.7, R(100 + k), 0.5, 300, 2100, 0.9, 0.25, 0.3),
           -12, 0.7 * np.sin(k), "hurricane winds")
    ev(fr(955), G.whoosh(2.2, R(45), 0.6, 80, 1200, 1.0, 0.4, 0.4), -7, 0, "whole seas leave their beds")
    ev(fr(1028), E.metal_clank(R(46), 65, 1.8), -7, 0, "the oceans crash into the land")
    ev(fr(1101), tanpura(R(47), 2.4, 130.8), -12, 0, "slower at the poles")
    ev(fr(1229), I.glock(I.m2f(88), 0.5, R(48), 1.0), -13, 0.2, "only penguins")
    for k in range(4):
        ev(fr(1319) + 0.16 * k, blip(R(110 + k), 1400 + 200 * k, 700, 0.12), -15, 0, "the calendar turns")
    for k in range(3):
        ev(fr(1403) + 0.45 * k, heat(R(120 + k), 1.4), -16, 0.3 * (k - 1), "months of sunshine")
    ev(fr(1458), G.breeze(1.8, R(55), 0.55, 0.1, 900), -13, 0, "months of night")
    ev(fr(1505), G.whoosh(2.0, R(56), 0.6, 100, 1400, 1.0, 0.35, 0.35), -9, 0, "the oceans slide to the poles")
    ev(fr(1684), reverse_swell(R(57), 1.1), -9, 0, "but here is the twist")
    ev(fr(1799), blip(R(58), 1800, 900, 0.3), -13, 0, "two thousandths of a second")
    ev(fr(1910), tanpura(R(59), 2.5, 110.0), -13, 0, "a billion and a half years ago")
    ev(fr(2047), blip(R(60), 1200, 450, 0.5), -10, 0, "the brakes")
    ev(fr(2075), I.glock(I.m2f(91), 0.7, R(61), 1.4), -9, 0.1, "the Moon")
    return out


# The score is the series theme, re-cut to this film's seven shots.
SEC = [(0.0, fr(112), "tphsg"), (fr(112), fr(424), "tpsg"),
       (fr(424), fr(794), "tps"), (fr(794), fr(1078), "tps"),
       (fr(1078), fr(1263), "pd"), (fr(1263), fr(1668), "pg"),
       (fr(1668), fr(2130), "tphsg")]


def score():
    r = rng(21)
    out = np.zeros((2, N + ns(3)))

    def put(t, y, p=0.0, g=1.0):
        place(out, pan(y, p) if y.ndim == 1 else y, t, g)

    for t0, t1, parts in SEC:
        k0 = int(np.ceil(t0 / B - 1e-6))
        for k in range(k0, int(t1 / B)):
            t = k * B
            bar, beat = (k // 4) % 8, k % 4
            root, ch = CHD[PROG[bar]]
            if "t" in parts and beat in (0, 2):
                put(t, I.brass(I.m2f(root + (7 if beat == 2 else 0)), 0.34, 0.7, r, "tuba"), -0.1, 1.0)
            if "p" in parts and beat in (1, 3):
                for m in ch:
                    put(t, I.pluck(I.m2f(m), 0.5, r, 0.35, 0.5), 0.25, 0.32)
            if "h" in parts and beat in (1, 3):
                for m in ch:
                    put(t, I.brass(I.m2f(m - 12), 0.16, 0.5, r, "horn"), -0.3, 0.16)
            if "s" in parts:
                put(t, I.brush(0.4 if beat in (0, 2) else 0.25, r, 0.3, swish=beat % 2 == 1), 0.1, 0.7)
            if "g" in parts:
                for bb, L, m in MEL:
                    if int(bb) == (k % 32):
                        put(t + (bb - int(bb)) * B, I.fife(I.m2f(m), L * B * 0.9, 0.55, r), 0.35, 0.42)
            if "d" in parts and beat == 0 and bar % 2 == 0:
                put(t, I.pad([I.m2f(m) for m in [55] + ch], 4 * B * 2 + 0.3, 0.5, r, 0.8, 1.2), 0, 1.0)
    for m in [41, 53, 57, 60, 65, 69]:
        put(fr(2075), I.brass(I.m2f(m), 0.9, 0.9, r, "stab" if m > 50 else "tuba"), 0, 0.45)
    put(fr(2075), I.cymbal(0.6, r, 2.0), 0.2, 0.4)
    put(fr(2075), I.timpani(I.m2f(41), 0.9, r, 2.0), -0.2, 0.55)
    out = out[:, :N]
    wet = convolve_st(out, make_ir(1.0, 17, pre=0.015, hf=1.3))
    return out + 0.18 * wet


def spans(merge=0.3):
    out = []
    for w in WORDS:
        if out and w["s"] - out[-1][1] < merge:
            out[-1][1] = w["e"]
        else:
            out.append([w["s"], w["e"]])
    return out


def duck(spans_, depth=-4.0, pre=0.08, post=0.12, ramp_s=0.07):
    g = np.zeros(N)
    for a, b in spans_:
        g[max(0, ns(a - pre)):min(N, ns(b + post))] = 1
    g = ndimage.uniform_filter1d(g, ns(ramp_s * 2))
    return dbg(depth * g)


def main():
    os.makedirs(OUT, exist_ok=True)
    v, sr = read_wav(os.path.join(STORY, "voice.wav"))
    assert sr == SR, f"voice is {sr} Hz, the mix runs at {SR}"
    v = st(v)[:, :N]
    v = np.pad(v, ((0, 0), (0, N - v.shape[1])))
    vI = integrated(v)
    v, gv = Wh.limiter(v, -3.0 - (-15.0 - vI), look=0.0015, rel=0.025)
    print(f"voice {vI:.1f} LUFS, peak control {20 * np.log10(gv.min()):.1f} dB")
    s = sfx_stem(vI)
    m = score()
    playing = np.abs(m).max(0) > 1e-4
    mI = integrated(m[:, ndimage.binary_dilation(playing, iterations=ns(0.2))])
    m *= dbg(vI + MUSIC_LU - mI)
    m *= duck(spans())[None, :]
    mix = v + m + s
    gI = -15.0 - integrated(mix)
    mix *= dbg(gI)
    mix, g = Wh.limiter(mix)
    tail = ns(0.4)
    mix[:, -tail:] *= np.linspace(1, 0, tail)[None, :]
    write_wav(os.path.join(OUT, "mix.wav"), mix)
    for nm, x in [("voice", v), ("music", m), ("sfx", s)]:
        write_wav(os.path.join(OUT, f"stem_{nm}.wav"), x * dbg(gI))
    rep = (f"mix: {integrated(mix):.2f} LUFS, true peak {true_peak(mix):.2f} dBTP, "
           f"{mix.shape[1] / SR:.3f} s; voice {integrated(v * dbg(gI)):.1f}, "
           f"music {integrated(m * dbg(gI)):.1f}, sfx {integrated(s * dbg(gI)):.1f}")
    print(rep)
    with open(os.path.join(OUT, "cues.md"), "w", encoding="utf8") as f:
        f.write("# What If the Earth Stopped Spinning? - sound cues\n\n" + rep + "\n\n")
        for t, nm, rel in sorted(CUES):
            f.write(f"| {t:6.2f} | {t * FPS:6.0f} | {rel:+.0f} | {nm} |\n")


if __name__ == "__main__":
    main()
