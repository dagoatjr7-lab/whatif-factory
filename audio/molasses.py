# Soundtrack of "The Great Molasses Flood": voice (gain untouched) + an original barn-dance score (G major, 126 bpm,
# composed here, ducked under speech) + synthesized SFX (farmyard clucks, feather poofs, the axe thunk, chalk, a
# carnival crowd, flash bulbs, coins, a CRT powering down, the bonk, desert crickets, the festival).
# Standard mix: music +3 dB (bed -10 LU under the voice), SFX -6 dB. Master -15 LUFS, <= -1.6 dBTP.
#   python audio/mike.py   -> stories/mike/audio/mix.wav (+ stems, cues.md)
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
STORY = os.path.join(ROOT, "stories", "molasses")
OUT = os.path.join(STORY, "audio")
FPS = 30
TOTAL = 2560
DUR = TOTAL / FPS
N = ns(DUR)
fr = lambda f: f / FPS
SFX_DB, MUSIC_LU = -6.0, -10.0
SHOTS = [(0, 1657, "street"), (1657, 1721, "street"), (1721, 1841, "kitchen"), (1841, 1965, "street"), (1965, 2035, "harbor"), (2035, 2285, "office"), (2285, 2560, "dusk")]
CUTS = [105, 146, 175, 220, 343, 411, 531, 608, 654, 723, 895, 953, 991, 1031, 1050, 1069, 1102, 1206, 1238, 1273, 1413, 1449, 1511, 1550, 1601,
        1721, 1775, 1930, 2071, 2117, 2285, 2371, 2425, 2510] + [259, 473, 749, 1159, 1334, 1657, 1841, 1965, 2035, 2182]
WORDS = json.load(open(os.path.join(STORY, "words.json"), encoding="utf8"))
CUES = []


# ================================================================ sounds
def cluck(r, n=None):
    """a hen's 'buk buk bu-kaw': short nasal pitched bursts"""
    n = n or r.integers(2, 5)
    out = np.zeros(ns(0.25 * n + 0.6))
    tm = 0.0
    for k in range(n):
        last = k == n - 1 and r.uniform() < 0.5
        d = 0.32 if last else 0.07
        t = tt(d)
        f0 = r.uniform(650, 900) * (np.interp(t, [0, d], [1.0, 1.35]) if last else 1.0)
        y = np.sin(phase(f0)) + 0.5 * np.sin(phase(2 * f0)) + 0.3 * np.sin(phase(3 * f0))
        y = bp(y + 0.4 * r.standard_normal(len(t)), 500, 3500, 1) * np.exp(-t / (0.12 if last else 0.03)) * (1 - np.exp(-t / 0.004))
        a = ns(tm)
        out[a:a + len(y)] += y[: len(out) - a]
        tm += d + r.uniform(0.08, 0.16)
    return fades(out, 0.001, 0.05)


def clucks_bed(dur, r, rate=0.9):
    n = ns(dur)
    out = np.zeros((2, n))
    tm = r.uniform(0, 1)
    while tm < dur - 2:
        c = pan(cluck(r), r.uniform(-0.8, 0.8)) * r.uniform(0.3, 1.0)
        place(out, c, tm)
        tm += r.exponential(1 / rate) + 0.3
    return out


def poof(r):
    d = 0.5
    t = tt(d)
    return fades(bp(r.standard_normal(len(t)), 300, 3000, 1) * np.exp(-t / 0.09) * (1 - np.exp(-t / 0.01)) + lp(r.standard_normal(len(t)), 200, 2) * np.exp(-t / 0.05) * 0.8, 0.001, 0.05)


def flutter(r, dur=0.5):
    t = tt(dur)
    am = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 22 * t))
    return fades(bp(r.standard_normal(len(t)), 800, 5000, 1) * am * np.exp(-t / 0.25), 0.005, 0.08)


def chalk(r, dur=0.5):
    t = tt(dur)
    f = 2400 + 900 * np.sin(2 * np.pi * 7 * t)
    y = bp(r.standard_normal(len(t)), 1800, 7000, 1) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t)) + 0.15 * np.sin(phase(f))
    return fades(y, 0.01, 0.06)


def flashbulb(r):
    d = 0.6
    t = tt(d)
    pop = lp(r.standard_normal(len(t)), 2500, 2) * np.exp(-t / 0.006)
    whine = np.sin(phase(np.interp(t, [0, d], [3200, 5200]))) * np.exp(-t / 0.3) * 0.12
    return fades(pop + whine, 0.0005, 0.05)


def crt_off(r):
    d = 0.9
    t = tt(d)
    f = 900 * np.exp(-t / 0.18) + 60
    y = np.sin(phase(f)) * np.exp(-t / 0.35) * 0.7 + hp(r.standard_normal(len(t)), 3000) * np.exp(-t / 0.05) * 0.4
    return fades(y, 0.001, 0.1)


def fan_hum(dur, r):
    t = tt(dur)
    y = lp(r.standard_normal(len(t)), 900, 2) * 0.4 + 0.2 * np.sin(2 * np.pi * 120 * t) + 0.1 * np.sin(2 * np.pi * 240 * t)
    for tm in np.cumsum(r.exponential(0.25, 20)):
        if tm < dur - 0.05:
            a = ns(tm)
            k = modal(0.03, [(2600, 1.0, 0.004)])
            y[a:a + len(k)] += 0.8 * k[: len(y) - a]
    return fades(y, 0.2, 0.3)


def snore(dur, r):
    t = tt(dur)
    br = np.maximum(0, np.sin(2 * np.pi * t / 2.4)) ** 2
    y = lp(r.standard_normal(len(t)) * (1 + 0.8 * np.sin(2 * np.pi * 38 * t)), 500, 2) * br
    return fades(y, 0.3, 0.3)


def chug_bed(dur, r, rate=4.2):
    """a steam train: puffs of noise at a steady rate with clacking rail joints"""
    n = ns(dur)
    y = np.zeros(n)
    tm = 0.0
    k = 0
    while tm < dur - 0.3:
        d = 0.22; t = tt(d)
        p = bp(r.standard_normal(len(t)), 200, 2500, 1) * np.exp(-t / 0.07) * (1.0 if k % 2 == 0 else 0.6)
        a = ns(tm); y[a:a + len(p)] += p[: n - a]
        if k % 4 == 0:
            c = modal(0.08, [(900, 1.0, 0.02), (1700, 0.5, 0.01)])
            y[a:a + len(c)] += 0.5 * c[: n - a]
        tm += 1 / rate; k += 1
    y += 0.25 * lp(r.standard_normal(n), 300, 2)
    return st(fades(y, 0.3, 0.3))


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

    wind = G.breeze(DUR + 1, R(1), 1.0, 0.2, 800)
    wind = st(wind) if wind.ndim == 1 else wind
    wind *= dbg(vI - 20 + SFX_DB - integrated(wind))
    birds = np.stack([G.bird_chirps(DUR + 1, R(3), 0.5, "sparrow"), G.bird_chirps(DUR + 1, R(4), 0.3, "black")])
    birds *= dbg(vI - 20 + SFX_DB - momentary_max(birds))
    surf = Wh.surf(DUR + 1, R(5))
    surf = st(surf) if surf.ndim == 1 else surf
    surf *= dbg(vI - 18 + SFX_DB - integrated(surf))
    crick = G.crickets(DUR + 1, R(6), 4)
    crick = st(crick) if crick.ndim == 1 else crick
    crick *= dbg(vI - 18 + SFX_DB - integrated(crick))
    chug = Wh.murmur(DUR + 1, R(7), 18)
    chug *= dbg(vI - 18 + SFX_DB - integrated(chug))
    lvl = {"street": (0.3, 0.2, 0.1, 0.0, 0.5), "kitchen": (0.0, 0.0, 0.0, 0.0, 0.05), "harbor": (0.6, 0.0, 1.0, 0.0, 0.0), "office": (0.0, 0.0, 0.0, 0.0, 0.1),
           "dusk": (0.2, 0.3, 0.2, 0.6, 0.3)}
    env = np.zeros((5, N))
    for a, b, pl in SHOTS:
        env[:, ns(fr(a)):ns(fr(b))] = np.array(lvl[pl])[:, None]
    env = ndimage.uniform_filter1d(env, ns(0.2), axis=1)
    out += wind[:, :N] * env[0] + birds[:, :N] * env[1] + surf[:, :N] * env[2] + crick[:, :N] * env[3] + chug[:, :N] * env[4]
    CUES.append((0, "ambience: Boston street murmur, harbor surf, crickets at dusk", -17))

    def hoof(r, hard=1.0):
        d = 0.16; t = tt(d)
        return fades(bp(r.standard_normal(len(t)), 1500, 6000, 1) * np.exp(-t / 0.008) * 1.4 + np.sin(phase(np.interp(t, [0, d], [230, 120]))) * np.exp(-t / 0.035) * hard, 0.0005, 0.03)

    def whinny(r, d=1.1):
        t = tt(d)
        f0 = 520 + 180 * np.sin(2 * np.pi * 9 * t) * np.exp(-t / 0.5) + np.interp(t, [0, 0.2, d], [300, 700, 380])
        y = (np.sin(phase(f0)) + 0.5 * np.sin(phase(2 * f0)) + 0.25 * np.sin(phase(3 * f0))) * (1 + 0.4 * np.sin(2 * np.pi * 24 * t))
        return fades(bp(y + 0.2 * r.standard_normal(len(t)), 300, 4500, 1) * np.sin(np.pi * t / d) ** 0.6, 0.02, 0.15)

    def snort(r):
        d = 0.35; t = tt(d)
        return fades(bp(r.standard_normal(len(t)), 300, 2500, 1) * np.exp(-t / 0.09) * (1 + 0.6 * np.sin(2 * np.pi * 40 * t)), 0.005, 0.05)

    def tick(r):
        d = 0.05; t = tt(d)
        return fades(hp(r.standard_normal(len(t)), 3000) * np.exp(-t / 0.004) + np.sin(phase(np.full(len(t), 2800.0))) * np.exp(-t / 0.01) * 0.5, 0.0002, 0.01)

    def buzzer(r, d=0.45):
        t = tt(d)
        return fades(lp(np.sign(np.sin(phase(np.full(len(t), 110.0)))) + 0.6 * np.sign(np.sin(phase(np.full(len(t), 116.0)))), 2500, 2), 0.01, 0.05)

    def coo(r, d=0.9):
        t = tt(d)
        f0 = 330 + 60 * np.sin(np.pi * t / d) + 12 * np.sin(2 * np.pi * 7 * t)
        y = np.sin(phase(f0)) + 0.35 * np.sin(phase(2 * f0)) + 0.1 * np.sin(phase(3 * f0))
        am = (0.55 + 0.45 * np.sin(2 * np.pi * 3.2 * t - 1.5)) * np.sin(np.pi * t / d) ** 0.5
        return fades(lp(y * am + 0.05 * r.standard_normal(len(t)), 1500, 2), 0.02, 0.15)

    def peck(r):
        d = 0.06; t = tt(d)
        return fades(bp(r.standard_normal(len(t)), 2000, 7000, 1) * np.exp(-t / 0.006) + np.sin(phase(np.full(len(t), 1900.0))) * np.exp(-t / 0.012) * 0.6, 0.0002, 0.01)

    def bark(r):
        d = 0.32; t = tt(d)
        f0 = np.interp(t, [0, 0.06, d], [380, 620, 300])
        y = sum(np.sin(phase(f0 * k)) / k for k in range(1, 6))
        return fades(bp(y + 0.6 * r.standard_normal(len(t)), 250, 3500, 1) * np.exp(-t / 0.09) * (1 - np.exp(-t / 0.006)), 0.002, 0.05)

    def steam_whistle(r, d=1.3):
        t = tt(d)
        y = np.sin(phase(np.full(len(t), 620.0))) + 0.8 * np.sin(phase(np.full(len(t), 745.0))) + 0.5 * np.sin(phase(np.full(len(t), 930.0)))
        return fades(y * (0.85 + 0.15 * np.sin(2 * np.pi * 6 * t)) + 0.3 * bp(r.standard_normal(len(t)), 1500, 5000, 1), 0.08, 0.25)

    def laugh(r, n=6, base=150):
        out2 = np.zeros(ns(0.2 * n + 0.4))
        for k in range(n):
            d = 0.13; t = tt(d)
            f0 = base * (1.25 - 0.04 * k) * (1 + 0.05 * r.standard_normal())
            y = sum(np.sin(phase(np.full(len(t), f0 * h))) / h for h in range(1, 8))
            y = bp(y + 0.5 * r.standard_normal(len(t)), 300, 3000, 1) * np.sin(np.pi * t / d)
            a = ns(0.19 * k)
            out2[a:a + len(y)] += y
        return fades(out2, 0.005, 0.08)

    def steps(n, t0, gap, rr, rel=-15, p=0.0, name="steps"):
        for k in range(n):
            ev(t0 + gap * k, G.stroll_step(R(rr + k), 0.4), rel, p, name)

    def police_whistle(r, d=1.0):
        t = tt(d)
        f0 = 2900 + 250 * np.sign(np.sin(2 * np.pi * 22 * t))
        return fades((np.sin(phase(f0)) + 0.4 * bp(r.standard_normal(len(t)), 2000, 6000, 1)) * (0.8 + 0.2 * np.sin(2 * np.pi * 3 * t)), 0.02, 0.1)

    def tune_whistle(r):
        notes = [(0.0, 0.22, 79), (0.25, 0.22, 83), (0.5, 0.4, 81), (1.0, 0.22, 76), (1.25, 0.5, 79)]
        out2 = np.zeros(ns(2.0))
        for a0, d, m in notes:
            t = tt(d); f0 = I.m2f(m) * (1 + 0.01 * np.sin(2 * np.pi * 6 * t))
            y = np.sin(phase(f0)) * np.sin(np.pi * t / d) ** 0.4 + 0.05 * r.standard_normal(len(t))
            a1 = ns(a0); out2[a1:a1 + len(y)] += y
        return fades(lp(out2, 4000, 2), 0.01, 0.05)

    def crackle(r, d=1.5):
        t = tt(d); y = 0.25 * bp(r.standard_normal(len(t)), 300, 1500, 1) * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t))
        for k in range(int(30 * d)):
            i = ns(r.random() * d); n = ns(0.004)
            if i + n < len(y): y[i:i + n] += (r.random() * 2 - 1) * np.exp(-np.arange(n) / ns(0.001))
        return fades(y, 0.05, 0.3)

    def flaps(n, t0, rr, rel=-14, p=0.0, name="wing flaps"):
        for k in range(n):
            ev(t0 + 0.22 * k, G.whoosh(0.2, R(rr + k), 0.05, 200, 1200, 0.7, 0.05, 0.1), rel, p, name)

    def rumble(r, d=3.0, f0=50):
        t = tt(d); y = lp(r.standard_normal(len(t)), 120, 2) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * t)) + 0.4 * np.sin(phase(f0 + 6 * np.sin(2 * np.pi * 0.3 * t)))
        return fades(y, 0.3, 0.8)

    def glug(r, f0=180):
        t = tt(0.18); return fades(np.sin(phase(f0 * (1 + 1.5 * t))) * np.exp(-t * 18), 0.005, 0.05)

    ev(fr(259) - 0.55, G.whoosh(0.65, R(10), 0.55, 300, 2500, 0.9, 0.1, 0.2), -6, 0, "flash swell into the white flash (f259)")
    for k, c in enumerate(sorted(set(CUTS))):
        ev(fr(c) - 0.12, G.whoosh(0.45, R(20 + k), 0.12, 400, 2200, 0.8, 0.15, 0.12), -17, (k % 3 - 1) * 0.3, f"cut whoosh f{c}")
    ev(0.0, rumble(R(60), 7.4), -6, 0, "the hook wave rumbles")
    ev(fr(10), Wh.murmur(2.4, R(61), 14), -10, 0, "people shout")
    ev(fr(146), G.oof(R(62), "ah", 260, 1.2), -9, 0.2, "run!")
    ev(fr(222), G.push_thump(R(63)), -7, 0, "MOLASSES: hit")
    ev(fr(345), E.metal_clank(R(64), 110, 1.6), -12, 0, "five stories of steel")
    for k in range(6):
        ev(fr(476 + 9 * k), glug(R(70 + k), 160 + 30 * (k % 3)), -11, 0.2 * (k % 3 - 1), "drip")
    for k in range(3):
        ev(fr(548 + 14 * k), G.clink(R(80 + k), 900 + 120 * k, 0.2, 0.6), -14, 0.3 * (k - 1), "drip in a pail")
    ev(fr(560), G.oof(R(84), "mm", 300, 1.4), -12, 0.2, "the kid: mmm")
    ev(fr(612), blip(R(85), 500, 1100, 0.25), -11, 0, "the fix? boop")
    for k in range(6):
        ev(fr(656 + 9 * k), G.breeze(0.25, R(86 + k), 0.5, 0.02, 3000), -16, 0.3 * ((k % 3) - 1), "brush strokes")
    ev(fr(677), I.glock(I.m2f(79), 0.5, R(93), 0.8), -12, 0, "brown! ding")
    ev(fr(751), G.breeze(2.4, R(94), 0.8, 0.1, 2500), -13, 0, "freezing wind")
    ev(fr(849), I.glock(I.m2f(84), 0.5, R(95), 0.8), -12, 0.2, "warm: ding")
    ev(fr(897), laugh(R(96), 5, 170), -14, 0.2, "lunch chatter")
    ev(fr(955), G.breeze(1.2, R(140), 0.4, 0.05, 1500), -12, 0, "then they heard it: hush")
    ev(fr(993), rumble(R(141), 1.4, 40), -7, 0, "a deep rumble")
    ev(fr(995), G.creak(1.2, R(97), 40, 70), -9, 0, "the tank groans")
    for k in range(8):
        ev(fr(1031 + 5 * k), E.metal_clank(R(98 + k), 400 + 60 * (k % 4), 0.5), -9, 0.3 * ((k % 3) - 1), "rivet pops")
    for k in range(4):
        ev(fr(1069 + 4 * k), G.push_thump(R(150 + k)), -9, 0.2 * (k - 1.5), "like gunshots")
    for k in range(4):
        ev(fr(1102) + 0.05 * k, E.metal_clank(R(160 + k), 140 + 90 * k, 1.2), -6, 0.3 * (k - 1.5), "the tank rips open")
    ev(fr(1103), G.push_thump(R(103)), -4, 0, "boom")
    ev(fr(1105), rumble(R(104), 7.6), -6, 0, "the wave rumbles")
    ev(fr(1208), Wh.murmur(2.2, R(105), 20), -9, 0, "people scream and run")
    ev(fr(1336), I.glock(I.m2f(76), 0.4, R(106), 0.4), -14, 0, "luckily: a calm note")
    ev(fr(1415), rumble(R(107), 3.2, 60), -6, 0, "unluckily: the wave arrives")
    ev(fr(1451), G.oof(R(108), "oh", 170, 1.2), -9, 0, "whoa")
    for k in range(5):
        ev(fr(1513 + 6 * k), Wh.wood_thunk(R(110 + k), 0.8), -8, 0.3 * ((k % 3) - 1), "buildings crunch")
    ev(fr(1552), G.creak(1.6, R(116), 30, 50), -7, 0.2, "the railway bends")
    ev(fr(1553), E.metal_clank(R(117), 90, 1.6), -8, 0.2, "steel groans")
    ev(fr(1603), G.breeze(1.6, R(170), 0.5, 0.05, 1500), -14, 0, "21 died: quiet")
    ev(fr(1723), G.clink(R(118), 1400, 0.2, 0.6), -14, 0, "jar lid")
    ev(fr(1777), glug(R(119), 120), -12, 0, "honey: a slow drop")
    ev(fr(1843), G.breeze(2.4, R(120), 0.8, 0.1, 2000), -13, 0, "cold evening wind")
    for k in range(4):
        ev(fr(1912 + 9 * k), glug(R(121 + k), 90 + 20 * k), -10, 0.2 * (k - 1.5), "stuck: squelch")
    ev(fr(1967), Wh.gulls(1.6, R(131), 2.0), -12, 0.2, "gulls over the brown harbor")
    ev(fr(2037), G.push_thump(R(134)), -10, 0, "the gavel")
    ev(fr(2085), blip(R(171), 300, 500, 0.3), -11, 0, "anarchists!")
    ev(fr(2120), G.push_thump(R(172)), -8, 0, "blown up: boom")
    ev(fr(2184), G.whoosh(1.0, R(173), 0.8, 200, 2000, 1.0, 0.3, 0.3), -10, 0, "here's the twist: swell")
    ev(fr(2373), glug(R(174), 260), -12, 0, "six inches of water")
    ev(fr(2427), rumble(R(175), 1.6, 50), -10, 0, "filled with molasses")
    for k in range(6):
        ev(fr(2512 + 7 * k), G.breeze(0.25, R(176 + k), 0.5, 0.02, 3000), -16, 0.3 * ((k % 3) - 1), "brush strokes: painted over")

    return out


def oar(r):
    d = 0.35; t = tt(d)
    return fades(lp(r.standard_normal(len(t)), 1800, 2) * np.exp(-t / 0.08) + 0.3 * bp(r.standard_normal(len(t)), 2000, 6000, 1) * np.exp(-t / 0.15), 0.005, 0.05)


# ================================================================ score (own composition): barn dance in G
MEL = [(0, .5, 67), (.5, .5, 67), (1, .5, 71), (1.5, .5, 74), (2, 1, 79), (3, 1, 74), (4, .5, 76), (4.5, .5, 74), (5, .5, 72), (5.5, .5, 71),
       (6, 2, 69), (8, .5, 66), (8.5, .5, 69), (9, .5, 72), (9.5, .5, 74), (10, 1, 72), (11, 1, 69), (12, .5, 71), (12.5, .5, 72), (13, 1, 74),
       (14, 2, 67), (16, .5, 67), (16.5, .5, 71), (17, .5, 74), (17.5, .5, 79), (18, 1, 78), (19, 1, 76), (20, .5, 74), (20.5, .5, 76),
       (21, .5, 74), (21.5, .5, 72), (22, 2, 71), (24, 1, 69), (25, .5, 72), (25.5, .5, 71), (26, 1, 69), (27, 1, 66), (28, 3, 67)]
PROG = ["G", "G", "C", "G", "D7", "D7", "G", "G"]
CHD = {"G": (43, [67, 71, 74]), "C": (36, [64, 67, 72]), "D7": (38, [66, 69, 72])}
B = 60 / 116
SEC = [(0.0, fr(259) - 0.05, "tphsg"), (fr(259), fr(749), "pg"), (fr(749), fr(953), "ps"), (fr(953), fr(1102), "d"), (fr(1102), fr(1334), "tphsg"),
       (fr(1334), fr(1413), "p"), (fr(1413), fr(1601), "tphs"), (fr(1601), fr(1657), "d"), (fr(1657), fr(1841), "pg"), (fr(1841), fr(2035), "pd"),
       (fr(2035), fr(2182), "pg"), (fr(2182), fr(2285), "d"), (fr(2285), fr(2530), "tpsg")]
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
    for k, m in enumerate([58, 57, 56, 55]):
        put(fr(1415) + 0.4 * k, I.brass(I.m2f(m), 0.36 if k < 3 else 1.0, 0.7, r, "horn", fall=-2 if k == 3 else 0), 0, 0.8)
    for m in [41, 53, 57, 60, 65, 69]:
        put(fr(2530), I.brass(I.m2f(m), 0.9, 0.9, r, "stab" if m > 50 else "tuba"), 0, 0.5)
    put(fr(2530), I.cymbal(0.6, r, 2.0), 0.2, 0.45)
    put(fr(2530), I.timpani(I.m2f(41), 0.9, r, 2.0), -0.2, 0.6)
    for m in [58, 62, 65, 70]:
        put(fr(1102) + 0.03 * (m - 63), I.brass(I.m2f(m), 0.5, 0.8, r, "stab"), 0, 0.4)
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
        f.write("# The Great Molasses Flood - sound cues\n\n" + rep + "\n\n| time | frame | rel LU | cue |\n|---|---|---|---|\n")
        for t, nm, rel in sorted(CUES):
            f.write(f"| {t:6.2f} | {t * FPS:6.0f} | {rel:+.0f} | {nm} |\n")


if __name__ == "__main__":
    main()
