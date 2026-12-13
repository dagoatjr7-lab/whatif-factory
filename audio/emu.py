# Soundtrack of "The Emu War": voice (gain untouched) + an original comic military march (Bb major, 116 bpm, composed
# here, ducked under speech) + synthesized SFX (outback wind, insects, birds, wheat rustle, emu drumming, running feet,
# crank-telephone bell, army truck, Lewis-gun bursts, the jam, hammer clangs, marbles, brass shells, sad trombone,
# fanfare). Standard mix: music +3 dB (bed -10 LU under the voice), SFX -6 dB. Master -15 LUFS, <= -1.2 dBTP.
#   python audio/emu.py   -> stories/emu/audio/mix.wav (+ stems, cues.md)
import os
import json
import numpy as np
from scipy import ndimage
from dsp import (SR, ns, tt, dbg, rng, lp, hp, bp, colored, fades, phase, modal, pan, st, place, make_ir, convolve_st,
                 read_wav, write_wav, integrated, momentary_max, true_peak)
import sfx_gen as G
import instruments as I
import whale as Wh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STORY = os.path.join(ROOT, "stories", "emu")
OUT = os.path.join(STORY, "audio")
FPS = 30
TOTAL = 2270
DUR = TOTAL / FPS
N = ns(DUR)
fr = lambda f: f / FPS
SFX_DB, MUSIC_LU = -6.0, -10.0
SHOTS = [(0, 173, "field"), (173, 283, "farm"), (283, 320, "field"), (320, 440, "field"), (440, 497, "farm"), (497, 674, "farm"),
         (674, 766, "plain"), (766, 904, "plain"), (904, 943, "plain"), (943, 1087, "plain"), (1087, 1144, "plain"),
         (1144, 1294, "plain"), (1294, 1473, "plain"), (1473, 1641, "farm"), (1641, 1792, "farm"), (1792, 1983, "plain"),
         (1983, 2071, "dusk"), (2071, 2270, "dusk")]
CUTS = [97, 240, 404, 517, 581, 616, 712, 838, 1027, 1202, 1384, 1571, 1725, 1905, 2026, 2175] + [a for a, _, _ in SHOTS[1:]]
# carried over from whale-short: only that project's story module reads these timings, so a project
# without its own words.json can still import this module
try:
    WORDS = json.load(open(os.path.join(STORY, "words.json"), encoding="utf8"))
except OSError:
    WORDS = []
CUES = []


# ================================================================ sounds
def insects(dur, r):
    """outback cicada shimmer: a few voices of 4-6 kHz pulse trains with slow swells"""
    n = ns(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for v in range(4):
        f = r.uniform(4200, 6200)
        car = np.sin(2 * np.pi * f * t + r.uniform(0, 6))
        am = (0.5 + 0.5 * np.sin(2 * np.pi * r.uniform(38, 60) * t)) ** 3
        sw = 0.4 + 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * r.uniform(0.05, 0.12) * t + r.uniform(0, 6)))
        out += pan(car * am * sw * 0.2, r.uniform(-0.8, 0.8))
    return out


def rustle(dur, r):
    n = ns(dur)
    t = np.arange(n) / SR
    sw = 0.5 + 0.5 * np.sin(2 * np.pi * 0.13 * t) * np.sin(2 * np.pi * 0.07 * t + 1)
    return np.stack([bp(r.standard_normal(n), 2500, 9000, 1) * 0.3 * sw, bp(r.standard_normal(n), 2500, 9000, 1) * 0.3 * sw[::-1]])


def emu_drum(r, dur=1.6):
    """emu 'drumming': a deep thrumming boom-boom-boom (~70 Hz pulses)"""
    t = tt(dur)
    pulses = np.zeros(len(t))
    for k, t0 in enumerate(np.arange(0, dur - 0.2, 0.22)):
        u = t - t0
        pulses += np.where(u > 0, np.exp(-u / 0.09) * (1 - np.exp(-u / 0.01)), 0) * (0.7 + 0.3 * r.uniform())
    y = np.sin(2 * np.pi * 68 * t + 0.3 * np.sin(2 * np.pi * 34 * t)) * pulses + lp(r.standard_normal(len(t)), 300, 2) * pulses * 0.3
    return fades(y, 0.005, 0.1)


def patter(dur, r, rate=9.0, hard=0.6):
    """running bird feet on dry dirt: soft thuds + grit"""
    n = ns(dur)
    y = np.zeros(n)
    tm = 0.0
    while tm < dur - 0.05:
        k = ns(tm)
        d = 0.06
        hit = lp(r.standard_normal(ns(d)), 900, 2) * np.exp(-tt(d) / 0.012) * r.uniform(0.6, 1.0)
        grit = bp(r.standard_normal(ns(d)), 2000, 7000, 1) * np.exp(-tt(d) / 0.02) * hard * 0.4
        e = min(n, k + ns(d))
        y[k:e] += (hit + grit)[: e - k]
        tm += r.exponential(1 / rate) + 0.02
    return y


def bell_ring(r, dur=1.4):
    """crank telephone: two bells hammered alternately ~18 Hz"""
    t = tt(dur)
    y = np.zeros(len(t))
    for k, t0 in enumerate(np.arange(0, dur - 0.1, 1 / 18)):
        f0 = 2300 if k % 2 else 2650
        m = modal(0.25, [(f0, 1.0, 0.12), (f0 * 2.76, 0.4, 0.05), (f0 * 5.4, 0.2, 0.02)])
        a = ns(t0)
        e = min(len(y), a + len(m))
        y[a:e] += m[: e - a] * 0.5
    return fades(y, 0.002, 0.08)


def gun_shot(r):
    d = 0.18
    t = tt(d)
    crack = hp(r.standard_normal(ns(d)), 900) * np.exp(-t / 0.018)
    body = lp(r.standard_normal(ns(d)), 600, 2) * np.exp(-t / 0.05) * 1.4
    thump = np.sin(2 * np.pi * 70 * t) * np.exp(-t / 0.04) * 0.9
    mech = modal(d, [(1900 * r.uniform(0.95, 1.05), 0.2, 0.02), (3100, 0.12, 0.015)])
    return fades(crack + body + thump + mech, 0.0005, 0.03)


def burst(r, n_shots, rate=9.5):
    d = n_shots / rate + 0.25
    y = np.zeros(ns(d))
    for k in range(n_shots):
        s = gun_shot(r) * r.uniform(0.8, 1.0)
        a = max(0, ns(k / rate + r.uniform(-0.004, 0.004)))
        e = min(len(y), a + len(s))
        y[a:e] += s[: e - a]
    return y


def metal_clank(r, f0=420, dur=0.6):
    return fades(modal(dur, [(f0, 1.0, 0.25), (f0 * 2.3, 0.6, 0.15), (f0 * 4.1, 0.4, 0.08), (f0 * 6.7, 0.2, 0.04)]) +
                 lp(r.standard_normal(ns(dur)), 3000, 2) * np.exp(-tt(dur) / 0.01) * 0.5, 0.0005, 0.05)


def boing(r, dur=0.8):
    t = tt(dur)
    f = 220 * (1 + 0.6 * np.exp(-t / 0.2) * np.sin(2 * np.pi * 14 * t))
    return fades(np.sin(phase(f)) * np.exp(-t / 0.3) * 0.8, 0.002, 0.05)


def marbles(r, dur=2.6):
    """bag thud, then many glass marbles clicking and rolling away"""
    n = ns(dur)
    y = np.zeros(n)
    th = lp(r.standard_normal(ns(0.2)), 400, 2) * np.exp(-tt(0.2) / 0.04) * 1.2
    y[: len(th)] += th
    for k in range(70):
        tm = 0.02 + r.exponential(0.35) * (1 if k < 50 else 2)
        if tm > dur - 0.2:
            continue
        f0 = r.uniform(2600, 5200)
        m = modal(0.08, [(f0, 1.0, 0.02), (f0 * 2.3, 0.5, 0.01)]) * r.uniform(0.2, 0.7) * np.exp(-tm / 1.2)
        a = ns(tm)
        e = min(n, a + len(m))
        y[a:e] += m[: e - a]
    roll = bp(r.standard_normal(n), 1500, 6000, 1) * np.exp(-tt(dur) / 0.8) * 0.12
    return fades(y + roll, 0.001, 0.2)


def shells(r, dur=2.2, rate=7):
    """brass shells being counted onto a table"""
    n = ns(dur)
    y = np.zeros(n)
    tm = 0.05
    while tm < dur - 0.15:
        c = G.clink(r, r.uniform(3800, 6000), 0.12, 1.2) * r.uniform(0.4, 0.8)
        a = ns(tm)
        e = min(n, a + len(c))
        y[a:e] += c[: e - a]
        tm += r.exponential(1 / rate) + 0.03
    return y


# ================================================================ SFX stem
def sfx_stem(vI):
    out = np.zeros((2, N))
    R = lambda s: rng(2000 + s)

    def ev(t, x, rel, p=0.0, name="", mode="momentary"):
        x = x if x.ndim == 2 else pan(x, p)
        cur = momentary_max(x) if mode == "momentary" else integrated(x)
        g = dbg(vI + rel + SFX_DB - cur) if np.isfinite(cur) else 0.0
        place(out, x * g, t)
        CUES.append((t, name, rel))

    wind = G.breeze(DUR + 1, R(1), 1.0, 0.25, 800)
    wind = st(wind) if wind.ndim == 1 else wind
    wind *= dbg(vI - 17 + SFX_DB - integrated(wind))
    bugs = insects(DUR + 1, R(2))
    bugs *= dbg(vI - 22 + SFX_DB - integrated(bugs))
    birds = np.stack([G.bird_chirps(DUR + 1, R(3), 0.5, "sparrow"), G.bird_chirps(DUR + 1, R(4), 0.3, "black")])
    birds *= dbg(vI - 20 + SFX_DB - momentary_max(birds))
    wheat = rustle(DUR + 1, R(5))
    wheat *= dbg(vI - 21 + SFX_DB - integrated(wheat))
    crick = G.crickets(DUR + 1, R(6), 4)
    crick = st(crick) if crick.ndim == 1 else crick
    crick *= dbg(vI - 18 + SFX_DB - integrated(crick))
    lvl = {"field": (1.0, 0.8, 0.6, 1.0, 0.0), "farm": (0.7, 0.6, 1.0, 0.2, 0.0), "plain": (1.0, 1.0, 0.4, 0.0, 0.0), "dusk": (0.8, 0.2, 0.2, 0.0, 1.0)}
    env = np.zeros((5, N))
    for a, b, pl in SHOTS:
        env[:, ns(fr(a)):ns(fr(b))] = np.array(lvl[pl])[:, None]
    env = ndimage.uniform_filter1d(env, ns(0.2), axis=1)
    out += wind[:, :N] * env[0] + bugs[:, :N] * env[1] + birds[:, :N] * env[2] + wheat[:, :N] * env[3] + crick[:, :N] * env[4]
    CUES.append((0, "ambience: outback wind, cicadas, birds, wheat rustle; crickets at dusk", -17))

    ev(fr(173) - 0.55, G.whoosh(0.65, R(10), 0.55, 300, 2500, 0.9, 0.1, 0.2), -6, 0, "flash swell into the white flash (f173)")
    for k, c in enumerate(sorted(set(CUTS))):
        ev(fr(c) - 0.12, G.whoosh(0.45, R(20 + k), 0.12, 400, 2200, 0.8, 0.15, 0.12), -17, (k % 3 - 1) * 0.3, f"cut whoosh f{c}")
    # hook: emus pecking, a smug drum
    ev(fr(20), emu_drum(R(40), 2.0), -12, -0.3, "emu drumming in the wheat")
    ev(fr(125), emu_drum(R(41), 0.9), -8, 0, "'and lost': smug emu boom")
    ev(fr(290), G.whoosh(0.8, R(42), 0.6, 200, 1400, 0.8, 0.2, 0.3), -12, 0, "wheat shoots up")
    # the emus arrive and eat
    ev(fr(325), st(patter(3.8, R(43), 40, 0.8)), -9, 0, "thousands of feet over the ridge (f325-440)")
    ev(fr(330), emu_drum(R(44), 2.4), -11, 0.3, "drumming mob")
    for k in range(10):
        ev(fr(404 + 3 * k), bp(R(45 + k).standard_normal(ns(0.08)), 1200, 4000, 1) * np.exp(-tt(0.08) / 0.02), -14, (k % 3 - 1) * 0.5, f"peck-crunch {k}")
    # phone
    ev(fr(445), bell_ring(R(60), 1.2), -6, -0.4, "crank telephone rings (f445)")
    # the army arrives
    rpm = np.interp(tt(3.2), [0, 0.6, 0.9, 3.2], [40, 30, 20, 20])
    ev(fr(489), Wh.engine(3.2, R(61), rpm), -8, -0.3, "army truck pulls in (f489-520)")
    ev(fr(520), G.boot(R(62), 1.0), -10, 0.1, "Major steps down")
    for k in range(4):
        ev(fr(552 + 6 * k), G.stroll_step(R(63 + k), 0.6), -14, 0.2, "soldiers' steps")
    ev(fr(583), metal_clank(R(70), 360), -8, -0.2, "machine gun 1 set down (f583)")
    ev(fr(592), metal_clank(R(71), 400), -8, 0.3, "machine gun 2 set down (f592)")
    for k in range(12):
        ev(fr(616 + 2 * k + 1), Wh.wood_thunk(R(72 + k), 1.3), -12, (k % 5 - 2) * 0.3, f"ammo box {k + 1}")
    # day one
    ev(fr(690), burst(R(90), 7), -4, 0, "first burst (f690)")
    ev(fr(714), st(patter(2.0, R(91), 30, 0.7)), -9, 0, "emus split and run")
    ev(fr(735), burst(R(92), 5), -8, 0.2, "burst at nothing")
    # day three
    ev(fr(800), st(patter(3.0, R(93), 18, 0.4)), -14, 0, "a thousand emus walking")
    ev(fr(884), burst(R(94), 4), -3, 0, "burst... (f884)")
    ev(fr(912), metal_clank(R(95), 700, 0.5), 0, 0, "CLUNK: the gun jams (f912)")
    ev(fr(913), boing(R(96)), -6, 0.2, "spring boing")
    # bolt onto the truck
    for k, f in enumerate([950, 958, 966, 980, 990]):
        ev(fr(f), G.hammer_hit(R(100 + k), 1.0), -8, 0.1, f"hammer clang f{f}")
    rpm = np.interp(tt(4.0), [0, 0.4, 4.0], [22, 46, 52])
    ev(fr(1020), Wh.engine(4.0, R(110), rpm), -6, 0, "truck guns it (f1020)")
    ev(fr(1030), st(patter(3.5, R(111), 26, 0.8)), -8, 0.2, "emus outrun the truck")
    for k, f in enumerate([1092, 1112, 1128]):
        ev(fr(f), burst(R(112 + k), 3), -6, (k - 1) * 0.6, f"bouncing burst f{f}")
        ev(fr(f + 2), G.whoosh(0.3, R(120 + k), 0.1, 1500, 5000, 0.5, 0.1, 0.1), -16, 0.8, "ricochet / miss")
    for k in range(6):
        ev(fr(1090 + 9 * k), lp(R(130 + k).standard_normal(ns(0.15)), 300, 2) * np.exp(-tt(0.15) / 0.03), -10, 0, "truck bump")
    # luckily / unluckily
    ev(fr(1205), emu_drum(R(140), 1.2), -10, 0, "smug emu boom")
    # 50 km/h
    ev(fr(1300), G.whoosh(1.4, R(141), 0.5, 300, 3000, 0.9, 0.3, 0.4), -6, 0, "emu tears past (whoosh)")
    ev(fr(1296), st(patter(2.8, R(142), 16, 0.9)), -9, 0.2, "galloping feet")
    ev(fr(1441), st(patter(1.0, R(143), 60, 0.9)), -8, 0, "the flock scatters")
    # marbles
    ev(fr(1505), marbles(R(150), 3.2), -3, 0, "bag of marbles hits the floor (f1505)")
    ev(fr(1550), G.whoosh(0.25, R(151), 0.1, 800, 3000, 0.5, 0.05, 0.05), -12, 0, "hand grabs: whiff")
    # counting
    ev(fr(1650), shells(R(160), 2.4, 6), -10, -0.2, "shells counted onto the table")
    ev(fr(1731), G.clink(R(161), 4400, 0.3, 1.2), -8, 0, "'ten': a single shell ting")
    # leaving
    rpm = np.interp(tt(3.0), [0, 0.6, 3.0], [20, 34, 30])
    ev(fr(1990), Wh.engine(3.0, R(170), rpm), -10, 0.3, "army truck drives off")
    ev(fr(2030), emu_drum(R(171), 1.4), -9, 0, "the emus stay: drumming")
    return out


# ================================================================ score (own composition): a comic march in Bb
MEL = [(0, 1, 70), (1, .5, 70), (1.5, .5, 72), (2, 1, 74), (3, 1, 70), (4, 1, 77), (5, 1, 75), (6, 2, 74),
       (8, 1, 72), (9, .5, 72), (9.5, .5, 74), (10, 1, 75), (11, 1, 72), (12, 1, 74), (13, 1, 72), (14, 2, 70),
       (16, 1, 70), (17, .5, 70), (17.5, .5, 72), (18, 1, 74), (19, 1, 77), (20, 1, 79), (21, 1, 77), (22, 1, 75), (23, 1, 74),
       (24, 1, 72), (25, 1, 74), (26, 1, 72), (27, 1, 69), (28, 3, 70)]
PROG = ["Bb", "Bb", "Eb", "Bb", "F7", "F7", "Bb", "Bb"]
CHD = {"Bb": (34, [62, 65, 70]), "Eb": (39, [63, 67, 70]), "F7": (41, [63, 65, 69])}
B = 60 / 116
SEC = [(0.0, fr(173) - 0.05, "sg"), (fr(173), fr(440), "tpg"), (fr(440), fr(674), "tphsg"), (fr(674), fr(904), "tps"),
       (fr(943), fr(1144), "tphs"), (fr(1294), fr(1473), "tpg"), (fr(1473), fr(1641), "pg"), (fr(1641), fr(1792), "tp"),
       (fr(1792), fr(1983), "tphsg")]


def score():
    r = rng(9)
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
                put(t, I.brass(I.m2f(root + (7 if beat == 2 else 0)), 0.36, 0.7, r, "tuba"), -0.1, 1.0)
            if "p" in parts and beat in (1, 3):
                for m in ch:
                    put(t, I.pluck(I.m2f(m), 0.5, r, 0.4, 0.45), 0.25, 0.3)
            if "h" in parts and beat in (1, 3):
                for m in ch:
                    put(t, I.brass(I.m2f(m - 12), 0.18, 0.5, r, "horn"), -0.3, 0.18)
            if "s" in parts:
                put(t, I.snare(0.28 if beat in (0, 2) else 0.14, r, 0.2, 1.0, 0.9), 0.1, 0.6)
                put(t + B / 2, I.snare(0.1, r, 0.15), 0.1, 0.45)
            if "g" in parts:
                for (bb, L, m) in MEL:
                    if int(bb) == (k % 32):
                        put(t + (bb - int(bb)) * B, I.fife(I.m2f(m), L * B * 0.9, 0.6, r), 0.35, 0.45)
    # day three: march stops dead on the jam, tuba "uh-oh"
    for k, m in enumerate([46, 45]):
        put(fr(920) + 0.4 * k, I.brass(I.m2f(m), 0.4, 0.7, r, "tuba"), 0, 1.0)
    # "nobody got hurt" / "most of the emus": deadpan glock, then tuba laugh
    for k, m in enumerate([77, 74, 70]):
        put(fr(1150) + 0.3 * k, I.glock(I.m2f(m), 0.5, r, 1.0), 0.3, 0.5)
    for k, m in enumerate([46, 46, 46]):
        put(fr(1266) + 0.18 * k, I.brass(I.m2f(m), 0.14, 0.6, r, "tuba"), 0, 0.9)
    # "face any army in the world": bugle-ish fanfare on the emu army
    for k, m in enumerate([70, 74, 77, 82]):
        put(fr(1905) + 0.22 * k, I.brass(I.m2f(m), 0.2 if k < 3 else 0.7, 0.8, r, "stab"), 0, 0.45)
    put(fr(1954), I.cymbal(0.5, r, 1.6), 0.2, 0.4)
    # the army went home: sad trombone wah-wah-wah-waaah
    for k, m in enumerate([58, 57, 56, 55]):
        put(fr(2001) + 0.42 * k, I.brass(I.m2f(m), 0.38 if k < 3 else 1.1, 0.7, r, "horn", fall=-2 if k == 3 else 0), 0, 0.8)
    # today / coat of arms: warm pad, then fanfare + ding on the wink
    for t0 in [fr(2071), fr(2071) + 4 * B]:
        put(t0, I.pad([I.m2f(m) for m in [46, 58, 62, 65, 70]], 4 * B + 0.4, 0.5, r, 0.6, 1.0), 0, 1.0)
    for m in [46, 58, 62, 65, 70, 74]:
        put(fr(2175), I.brass(I.m2f(m), 1.1, 0.85, r, "stab" if m > 50 else "tuba"), 0, 0.45)
    put(fr(2175), I.timpani(I.m2f(46), 0.9, r, 2.0), -0.2, 0.6)
    put(fr(2175), I.cymbal(0.6, r, 2.2), 0.2, 0.45)
    put(fr(2222), I.glock(I.m2f(82), 0.7, r, 1.6), 0.3, 0.6)
    out = out[:, :N]
    wet = convolve_st(out, make_ir(1.1, 13, pre=0.015, hf=1.3))
    return out + 0.18 * wet


def duck(spans_, depth=-4.0, pre=0.08, post=0.12, ramp_s=0.07):
    g = np.zeros(N)
    for a, b in spans_:
        g[max(0, ns(a - pre)):min(N, ns(b + post))] = 1
    g = ndimage.uniform_filter1d(g, ns(ramp_s * 2))
    return dbg(depth * g)


def spans(merge=0.3):
    out = []
    for w in WORDS:
        if out and w["s"] - out[-1][1] < merge:
            out[-1][1] = w["e"]
        else:
            out.append([w["s"], w["e"]])
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    v, sr = read_wav(os.path.join(STORY, "voice.wav"))
    assert sr == SR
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
        f.write("# The Emu War - sound cues\n\n" + rep + "\n\n| time | frame | rel LU | cue |\n|---|---|---|---|\n")
        for t, nm, rel in sorted(CUES):
            f.write(f"| {t:6.2f} | {t * FPS:6.0f} | {rel:+.0f} | {nm} |\n")


if __name__ == "__main__":
    main()
