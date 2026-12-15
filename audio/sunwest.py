# Soundtrack of "What If the Sun Rose in the West?": voice (gain untouched) + the series' own barn-dance score in F
# (116 bpm, composed in molasses.py, sections re-cut here to this film's beats) + synthesized SFX: a sunrise swell over
# the sea, gulls, the planet's spin reversing, a hurricane winding the wrong way, the warm current stalling and a new
# one waking in the Pacific, the Amazon drying out, a green Sahara, computer blips for the climate model, the fact-card
# stab, and the shore again at the end.
# Standard mix: music +3 dB (bed -10 LU under the voice), SFX -6 dB. Master -15 LUFS, <= -1.6 dBTP.
#   python audio/sunwest.py   -> out/sunwest/audio/mix.wav (+ stems, cues.md)
import os
import json
import numpy as np
from scipy import ndimage
from dsp import (SR, ns, tt, dbg, rng, lp, hp, bp, colored, fades, phase, modal, pan, st, place, make_ir, convolve_st,
                 read_wav, write_wav, integrated, momentary_max, true_peak)
import sfx_gen as G
import instruments as I
import whale as Wh
import emu as E

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STORY = os.path.join(ROOT, "out", "sunwest")
OUT = os.path.join(STORY, "audio")
FPS = 30
TOTAL = 1860
DUR = TOTAL / FPS
N = ns(DUR)
fr = lambda f: f / FPS
SFX_DB, MUSIC_LU = -6.0, -10.0

# (frame a, frame b, place) - the nine shots of story.ts
SHOTS = [(0, 84, "promenade"), (84, 189, "space"), (189, 310, "promenade"), (310, 473, "storm"),
         (473, 603, "sea"), (603, 848, "space"), (848, 1112, "space"), (1112, 1400, "promenade"),
         (1400, 1860, "promenade")]
CUTS = [84, 189, 310, 473, 603, 848, 1112, 1400]
try:
    WORDS = json.load(open(os.path.join(STORY, "words.json"), encoding="utf8"))
except OSError:
    # Other episodes import this module for the score; never crash them.
    try:
        WORDS = json.load(open(os.path.join(ROOT, "episodes", "sunwest", "words.json"), encoding="utf8"))
    except OSError:
        WORDS = []
CUES = []


# ================================================================ sounds
def space_hum(dur, r):
    """the planet as a body in space: a 55 Hz drone with its fifth and a slow beat, plus a soft noise floor"""
    t = tt(dur)
    y = (np.sin(phase(np.full(len(t), 55.0))) * 0.6 + np.sin(phase(np.full(len(t), 82.5))) * 0.33
         + np.sin(phase(np.full(len(t), 110.0))) * 0.16)
    y = y * (0.78 + 0.22 * np.sin(2 * np.pi * 0.061 * t))
    y = y + 0.45 * lp(r.standard_normal(len(t)), 90, 2)
    return fades(lp(y, 240, 2), 0.8, 0.8)


def heat(r, dur=1.6):
    """a dry, hot shimmer: high band-limited noise breathing slowly"""
    t = tt(dur)
    y = bp(r.standard_normal(len(t)), 2600, 8000, 1) * (0.55 + 0.45 * np.sin(2 * np.pi * 0.8 * t)) * 0.5
    y = y + bp(r.standard_normal(len(t)), 900, 2400, 1) * 0.25
    return fades(y, 0.25, 0.5)


def reverse_swell(r, d=0.9):
    """the spin reversing: a swell that rises and then falls through the middle"""
    t = tt(d)
    f0 = np.interp(t, [0, d * 0.5, d], [180, 2600, 420])
    y = np.sin(phase(np.cumsum(f0) / SR)) * 0.4 + bp(r.standard_normal(len(t)), 400, 5000, 1) * 0.9
    env = np.where(t < d * 0.5, (t / (d * 0.5)) ** 2, (1 - (t - d * 0.5) / (d * 0.5)) ** 1.5)
    return fades(y * env, 0.004, 0.12)


def tanpura(r, d=2.4, f=196.0):
    """a warm held chord for the green beat: root, fifth, octave, slowly detuned"""
    t = tt(d)
    y = np.zeros(len(t))
    for k, m in enumerate([1.0, 1.5, 2.0, 3.0]):
        y += np.sin(phase(np.full(len(t), f * m * (1 + 0.002 * (k - 1))))) / (k + 1.4)
    y *= 0.9 + 0.1 * np.sin(2 * np.pi * 0.7 * t)
    return fades(lp(y, 3000, 2), 0.5, 0.8)


def blip(r, f0=1800, f1=700, d=0.15):
    t = tt(d)
    return fades(np.sin(phase(np.interp(t, [0, d], [f0, f1]))) * np.exp(-t / 0.05), 0.002, 0.03)


# ================================================================ SFX stem
def sfx_stem(vI):
    out = np.zeros((2, N))
    R = lambda s: rng(3000 + s)

    def ev(t, x, rel, p=0.0, name="", mode="momentary"):
        x = x if x.ndim == 2 else pan(x, p)
        cur = momentary_max(x) if mode == "momentary" else integrated(x)
        g = dbg(vI + rel + SFX_DB - cur) if np.isfinite(cur) else 0.0
        place(out, x * g, t)
        CUES.append((t, name, rel))

    # ---------------- ambience beds ----------------
    wind = G.breeze(DUR + 1, R(1), 1.0, 0.2, 800)
    wind = st(wind) if wind.ndim == 1 else wind
    wind *= dbg(vI - 20 + SFX_DB - integrated(wind))
    gulls = Wh.gulls(DUR + 1, R(3), 0.45)
    gulls = st(gulls) if gulls.ndim == 1 else gulls
    gulls *= dbg(vI - 22 + SFX_DB - momentary_max(gulls))
    surf = Wh.surf(DUR + 1, R(5))
    surf = st(surf) if surf.ndim == 1 else surf
    surf *= dbg(vI - 18 + SFX_DB - integrated(surf))
    hum = space_hum(DUR + 1, R(6))
    hum = st(hum) if hum.ndim == 1 else hum
    hum *= dbg(vI - 20 + SFX_DB - integrated(hum))
    crowd = Wh.murmur(DUR + 1, R(7), 18)
    crowd *= dbg(vI - 18 + SFX_DB - integrated(crowd))

    # wind, gulls, surf, space hum, town murmur
    lvl = {"promenade": (0.30, 0.55, 0.75, 0.00, 0.00), "sea": (0.45, 0.30, 0.95, 0.00, 0.00),
           "space": (0.05, 0.00, 0.00, 0.85, 0.00), "storm": (1.00, 0.00, 0.45, 0.00, 0.30),
           "town": (0.25, 0.40, 0.35, 0.00, 0.55)}
    env = np.zeros((5, N))
    for a, b, pl in SHOTS:
        env[:, ns(fr(a)):ns(fr(b))] = np.array(lvl[pl])[:, None]
    env = ndimage.uniform_filter1d(env, ns(0.2), axis=1)
    out += wind[:, :N] * env[0] + gulls[:, :N] * env[1] + surf[:, :N] * env[2] + hum[:, :N] * env[3] + crowd[:, :N] * env[4]
    CUES.append((0, "ambience: promenade surf and gulls, space drone, storm wind, town murmur", -20))

    # ---------------- one-off events ----------------
    def bark(r):
        d = 0.32
        t = tt(d)
        f0 = np.interp(t, [0, 0.06, d], [380, 620, 300])
        y = sum(np.sin(phase(f0 * k)) / k for k in range(1, 6))
        return fades(bp(y + 0.6 * r.standard_normal(len(t)), 250, 3500, 1) * np.exp(-t / 0.09) * (1 - np.exp(-t / 0.006)), 0.002, 0.05)

    def rise_swell(r, d=1.5):
        """the Sun coming up out of the sea: a washed, rising air"""
        t = tt(d)
        f0 = np.interp(t, [0, d], [200, 900])
        y = np.sin(phase(np.cumsum(f0) / SR)) * 0.5 + bp(r.standard_normal(len(t)), 500, 4000, 1)
        return fades(y * (t / d) ** 2, 0.01, 0.25)

    ev(0.0, rise_swell(R(10), 2.2), -9, 0, "the Sun rises in the west: swell")
    for k, c in enumerate(sorted(set(CUTS))):
        ev(fr(c) - 0.10, G.whoosh(0.42, R(20 + k), 0.12, 400, 2200, 0.8, 0.15, 0.12), -17, ((k % 3) - 1) * 0.3, f"cut whoosh f{c}")
    ev(fr(58), bark(R(30)), -15, 0.3, "the dog says good morning")
    ev(fr(68), I.glock(I.m2f(84), 0.5, R(31), 1.2), -12, 0.1, "in the west: a bright bell")
    ev(fr(88), blip(R(32), 2600, 850, 0.5), -11, 0, "the ground screeches: descending blip")
    ev(fr(107), Wh.wood_thunk(R(33), 1.0), -11, 0, "because the ground did: thunk")
    ev(fr(112), G.whoosh(1.1, R(34), 0.5, 200, 1600, 1.0, 0.3, 0.3), -13, 0, "turn it around: air")
    ev(fr(190), reverse_swell(R(35), 1.0), -8, 0, "the spin reverses")
    ev(fr(192), E.metal_clank(R(36), 80, 1.4), -13, 0, "the planet's gears? a low clank")
    ev(fr(224), I.glock(I.m2f(91), 0.6, R(37), 1.0), -12, 0.3, "the Sun and the Moon: a high bell")
    ev(fr(286), G.breeze(1.6, R(38), 0.6, 0.12, 1200), -15, -0.2, "wrong horizon: air")

    # shot 4: the wind the wrong way, a hurricane spinning clockwise
    ev(fr(311), G.breeze(2.6, R(39), 1.0, 0.3, 900), -11, 0, "the trade winds turn around")
    for k in range(6):
        ev(fr(405) + 0.26 * k, G.whoosh(0.75, R(200 + k), 0.55, 300, 1900, 0.9, 0.25, 0.3), -13, 0.75 * np.sin(2 * np.pi * k / 6), "hurricane spiral")
    ev(fr(441), G.whoosh(0.6, R(40), 0.4, 2500, 500, 0.8, 0.2, 0.2), -15, 0.2, "clockwise: a reversed hiss")
    ev(fr(330), Wh.wood_thunk(R(41), 0.5), -16, -0.4, "a shutter bangs")

    # shot 5: the warm current stalls, a new one wakes in the Pacific
    ev(fr(474), G.whoosh(1.6, R(42), 0.5, 150, 1200, 1.0, 0.35, 0.35), -10, 0, "over the sea: a broad wash")
    ev(fr(493), tanpura(R(43), 1.6, 130.8), -13, -0.3, "the warm current: a low chord")
    ev(fr(521), Wh.wood_thunk(R(44), 1.3), -11, 0, "the current stalls: a heavy knock")
    ev(fr(523), G.creak(1.2, R(45), 60, 90), -14, 0, "the current groans")
    ev(fr(576), G.whoosh(1.2, R(46), 0.55, 300, 2600, 1.0, 0.3, 0.25), -11, -0.45, "a new one wakes in the Pacific")

    # shot 6: the Amazon dries, Brazil burns, the Sahara greens
    ev(fr(606), G.breeze(2.2, R(47), 0.8, 0.25, 2200), -12, 0.2, "the Amazon dries")
    for k in range(4):
        ev(fr(646) + 0.42 * k, heat(R(210 + k), 1.4), -16, ((k % 3) - 1) * 0.5, "dry heat shimmer")
    ev(fr(674), E.metal_clank(R(48), 120, 0.8), -15, -0.4, "cracked earth: a dry tick")
    for k in range(3):
        ev(fr(751) + 0.5 * k, heat(R(220 + k), 1.8), -15, ((k % 3) - 1) * 0.6, "the biggest desert: heat")
    ev(fr(798), G.breeze(1.4, R(49), 0.55, 0.1, 1600), -14, 0, "the Sahara turns")
    ev(fr(824), tanpura(R(50), 2.6, 174.6), -10, 0, "green: a warm chord")
    for k, m in enumerate([72, 76, 79, 84]):
        ev(fr(826) + 0.13 * k, I.glock(I.m2f(m), 0.45, R(230 + k), 0.9), -14, 0.35 * k - 0.5, "green: rising bells")

    # shot 7: the 2018 model, the deserts shrink by a quarter
    for k in range(7):
        ev(fr(930) + 0.11 * k, blip(R(240 + k), 1400 + 130 * (k % 4), 900, 0.09), -17, 0.4 * ((k % 3) - 1), "model computing")
    ev(fr(1024), G.breeze(1.3, R(51), 0.5, 0.05, 3000), -14, 0, "the whole planet, run backwards")
    ev(fr(1057), G.push_thump(R(52)), -12, 0, "the fact card lands")
    ev(fr(1059), I.glock(I.m2f(88), 0.5, R(53), 0.9), -13, 0.2, "shrank by a quarter: ding")

    # shot 8: back on the promenade, the sun still out of the wrong sea
    ev(fr(1113), G.whoosh(1.5, R(54), 0.45, 200, 1500, 1.0, 0.3, 0.3), -11, 0, "home to the shore")
    ev(fr(1164), blip(R(55), 900, 2100, 0.4), -15, 0.1, "it will never reverse: a rise")
    ev(fr(1280), G.breeze(1.1, R(56), 0.4, 0.06, 1400), -15, -0.2, "one simple fact: a hush")
    ev(fr(1323), I.glock(I.m2f(79), 0.7, R(57), 1.0), -11, 0, "which way the ground turns: the bell")
    ev(fr(1352), bark(R(58)), -17, 0.3, "the dog, again")
    # shot 9: tomorrow morning, look west
    ev(fr(1406), rise_swell(R(59), 2.4), -13, -0.1, "look west: the swell returns")
    ev(fr(1560), tanpura(R(60), 2.4, 174.6), -14, 0, "the world we almost had: the warm chord")
    ev(fr(1690), G.breeze(1.6, R(61), 0.5, 0.12, 1500), -15, 0.2, "held back by one turn: air")
    ev(fr(1804), I.glock(I.m2f(84), 0.7, R(62), 1.2), -12, 0.1, "how little it took: the bell")
    ev(fr(1836), bark(R(63)), -19, 0.3, "the dog, one last time")

    return out


def oar(r):
    d = 0.35
    t = tt(d)
    return fades(lp(r.standard_normal(len(t)), 1800, 2) * np.exp(-t / 0.08) + 0.3 * bp(r.standard_normal(len(t)), 2000, 6000, 1) * np.exp(-t / 0.15), 0.005, 0.05)


# ================================================================ score (own composition): barn dance in F
MEL = [(0, .5, 67), (.5, .5, 67), (1, .5, 71), (1.5, .5, 74), (2, 1, 79), (3, 1, 74), (4, .5, 76), (4.5, .5, 74), (5, .5, 72), (5.5, .5, 71),
       (6, 2, 69), (8, .5, 66), (8.5, .5, 69), (9, .5, 72), (9.5, .5, 74), (10, 1, 72), (11, 1, 69), (12, .5, 71), (12.5, .5, 72), (13, 1, 74),
       (14, 2, 67), (16, .5, 67), (16.5, .5, 71), (17, .5, 74), (17.5, .5, 79), (18, 1, 78), (19, 1, 76), (20, .5, 74), (20.5, .5, 76),
       (21, .5, 74), (21.5, .5, 72), (22, 2, 71), (24, 1, 69), (25, .5, 72), (25.5, .5, 71), (26, 1, 69), (27, 1, 66), (28, 3, 67)]
PROG = ["G", "G", "C", "G", "D7", "D7", "G", "G"]
CHD = {"G": (43, [67, 71, 74]), "C": (36, [64, 67, 72]), "D7": (38, [66, 69, 72])}
B = 60 / 116
# sections: (frame a, frame b, parts) - t tuba, p pluck, h horn, s brush, g fife melody, d pad
SEC = [(0.0, fr(84), "tphsg"), (fr(84), fr(189), "tpsg"), (fr(189), fr(310), "tphsg"), (fr(310), fr(473), "tps"),
       (fr(473), fr(603), "pg"), (fr(603), fr(848), "pd"), (fr(848), fr(1112), "pg"), (fr(1112), fr(1290), "tphsg"),
       (fr(1290), fr(1860), "tphsg")]
MEL = [(a, b, m - 2) for a, b, m in MEL]
CHD = {k: (r - 2, [m - 2 for m in ms]) for k, (r, ms) in CHD.items()}


def score():
    r = rng(11)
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
                for (bb, L, m) in MEL:
                    if int(bb) == (k % 32):
                        put(t + (bb - int(bb)) * B, I.fife(I.m2f(m), L * B * 0.9, 0.55, r), 0.35, 0.42)
            if "d" in parts and beat == 0 and bar % 2 == 0:
                put(t, I.pad([I.m2f(m) for m in [55] + ch], 4 * B * 2 + 0.3, 0.5, r, 0.8, 1.2), 0, 1.0)
    # Brazil and Argentina become the biggest desert: a falling horn line
    for k, m in enumerate([58, 57, 56, 55]):
        put(fr(674) + 0.4 * k, I.brass(I.m2f(m), 0.36 if k < 3 else 1.0, 0.7, r, "horn", fall=-2 if k == 3 else 0), 0, 0.8)
    # the fact card lands: a stab
    for m in [58, 62, 65, 70]:
        put(fr(1059) + 0.03 * (m - 63), I.brass(I.m2f(m), 0.5, 0.8, r, "stab"), 0, 0.4)
    # the last line: a warm final chord
    for m in [41, 53, 57, 60, 65, 69]:
        put(fr(1820), I.brass(I.m2f(m), 0.9, 0.9, r, "stab" if m > 50 else "tuba"), 0, 0.5)
    put(fr(1820), I.cymbal(0.6, r, 2.0), 0.2, 0.45)
    put(fr(1820), I.timpani(I.m2f(41), 0.9, r, 2.0), -0.2, 0.6)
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
    rep = (f"mix: {integrated(mix):.2f} LUFS, true peak {true_peak(mix):.2f} dBTP, max GR {20 * np.log10(g.min()):.1f} dB, "
           f"{mix.shape[1] / SR:.3f} s; voice {integrated(v * dbg(gI)):.1f}, music {integrated(m * dbg(gI)):.1f}, sfx {integrated(s * dbg(gI)):.1f}")
    print(rep)
    with open(os.path.join(OUT, "cues.md"), "w", encoding="utf8") as f:
        f.write("# What If the Sun Rose in the West? - sound cues\n\n" + rep + "\n\n| time | frame | rel LU | cue |\n|---|---|---|---|\n")
        for t, nm, rel in sorted(CUES):
            f.write(f"| {t:6.2f} | {t * FPS:6.0f} | {rel:+.0f} | {nm} |\n")


if __name__ == "__main__":
    main()
