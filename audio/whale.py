# Soundtrack of "It Rained Whale": voice (gain untouched) + an original bouncy oom-pah score (F major, 120 bpm,
# composed here, ducked under speech) + synthesized SFX (surf, gulls, breeze, truck, crates, crowd, sparkle, plunger,
# BOOM, cheer, falling chunks + thuds, screams, car crunch + glass, boot stomp + ketchup splats, park birds, bunting,
# ka-ching). Standard mix: music +3 dB (bed -10 LU under the voice), SFX -6 dB. Master -15 LUFS, <= -1.2 dBTP.
# Writes mix.wav (exactly TOTAL frames long, 48 kHz stereo 24-bit), stems and cues.md.
#   python audio/whale.py
import os
import json
import numpy as np
from scipy import ndimage, signal
from dsp import (SR, ns, tt, dbg, rng, lp, hp, bp, reson, resbank, colored, smooth_noise, fades, shape, phase, modal,
                 pan, st, place, widen, make_ir, convolve_st, read_wav, write_wav, integrated, momentary_max, true_peak)
import sfx_gen as G
import instruments as I

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FPS = 30
TOTAL = 2300
DUR = TOTAL / FPS
N = ns(DUR)
fr = lambda f: f / FPS
SFX_DB, MUSIC_LU = -6.0, -10.0           # standard mix: SFX -6 dB, music bed +3 dB (from -13 to -10 LU under the voice)

# shots (from story.ts) and where they are: beach / road / park / dealer
SHOTS = [(0, 147, "beach"), (147, 290, "beach"), (290, 395, "beach"), (395, 476, "beach"), (476, 522, "road"),
         (522, 569, "beach"), (569, 607, "road"), (607, 729, "beach"), (729, 849, "beach"), (849, 1070, "beach"),
         (1070, 1106, "beach"), (1106, 1218, "road"), (1218, 1317, "beach"), (1317, 1394, "beach"), (1394, 1467, "beach"),
         (1467, 1591, "road"), (1591, 1696, "beach"), (1696, 1898, "road"), (1898, 1989, "beach"), (1989, 2116, "park"),
         (2116, 2170, "road"), (2170, 2300, "dealer")]
CUTS = [82, 262, 331, 633, 688, 789, 905, 1138, 1179, 1242, 1355, 1561, 1752, 1800, 2040, 2219, 2244] + [a for a, _, _ in SHOTS[1:]]
# carried over from whale-short: only that project's story module reads these timings, so a project
# without its own words.json can still import this module
try:
    WORDS = json.load(open(os.path.join(ROOT, "voice", "words.json"), encoding="utf8"))
except OSError:
    WORDS = []
CUES = []


def log(*a):
    print(*a, flush=True)


# ================================================================ synthesized sounds
def surf(dur, r):
    """ocean on the beach: slow wave swells (~9 s), each breaking into a hiss, under a constant wash"""
    n = ns(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for ch in range(2):
        wash = lp(colored(n, r, 1.0), 900, 2) * 0.35
        env = np.zeros(n)
        tm = r.uniform(0, 3)
        while tm < dur:
            u = t - tm
            env += np.where(u > 0, (1 - np.exp(-u / 1.2)) * np.exp(-np.maximum(u - 1.4, 0) / 1.8), 0) * r.uniform(0.7, 1.0)
            tm += r.uniform(6.5, 9.5)
        brk = bp(colored(n, r, 0.5), 300, 5000, 1) * env * 0.9
        boom = lp(colored(n, r, 2.0), 140, 2) * env * 0.6
        out[ch] = wash + brk + boom
    return out


def gull(r):
    """one gull cry 'kee-ow' (or a short 'kek' chain)"""
    if r.uniform() < 0.6:
        d = r.uniform(0.45, 0.7)
        t = tt(d)
        f0 = r.uniform(1100, 1500) * np.interp(t, [0, 0.12 * d / 0.5, d], [0.75, 1.25, 0.65])
    else:
        d = r.uniform(0.18, 0.25)
        t = tt(d)
        f0 = r.uniform(1400, 1800) * np.interp(t, [0, d], [1.05, 0.9])
    ph = phase(f0 * (1 + 0.02 * np.sin(2 * np.pi * 34 * t)))
    y = sum(np.sin(k * ph) / k ** 1.2 for k in range(1, 6))
    y = reson(y, 2600, 1.2) * 2 + y * 0.4
    y *= np.clip(t / 0.03, 0, 1) * np.clip((d - t) / 0.08, 0, 1)
    return fades(y, 0.003, 0.02)


def gulls(dur, r, rate):
    n = ns(dur)
    out = np.zeros((2, n))
    tm = r.uniform(0, 1)
    while tm < dur - 0.8:
        g = gull(r) * r.uniform(0.4, 1.0)
        for k in range(r.integers(1, 4)):
            place(out, pan(g, r.uniform(-0.8, 0.8)), tm + k * r.uniform(0.25, 0.4))
        tm += r.exponential(1 / rate) + 0.3
    return out


def engine(dur, r, rpm=None):
    """old diesel dump truck idling / pulling in (rpm curve in Hz of firing)"""
    n = ns(dur)
    t = np.arange(n) / SR
    rpm = rpm if rpm is not None else np.full(n, 28.0)
    ph = phase(rpm)
    pulse = (0.5 + 0.5 * np.cos(ph)) ** 6
    y = lp(pulse * (1 + 0.6 * r.standard_normal(n)), 380, 2) * 1.2 + lp(colored(n, r, 1.5), 220, 2) * 0.3
    return fades(y, 0.2, 0.3)


def air_brake(r):
    d = 0.7
    t = tt(d)
    y = hp(colored(ns(d), r, 0.0), 2500) * np.exp(-t / 0.25) * np.clip(t / 0.01, 0, 1)
    return fades(y, 0.002, 0.05)


def wood_thunk(r, size=1.0):
    """crate of dynamite set down on sand"""
    d = 0.25
    m = [(f * r.uniform(0.93, 1.07) / size, a, tau) for f, a, tau in [(150, 1.0, 0.05), (290, 0.6, 0.03), (520, 0.35, 0.02), (980, 0.2, 0.012)]]
    y = modal(d, m)
    nz = lp(r.standard_normal(ns(d)), 1800, 2) * np.exp(-tt(d) / 0.015) * 0.6
    sand = bp(r.standard_normal(ns(d)), 1500, 6000, 1) * np.exp(-tt(d) / 0.05) * 0.25
    return fades(y + nz + sand, 0.0005, 0.03)


def murmur(dur, r, voices=16):
    n = ns(dur)
    out = np.zeros((2, n))
    for v in range(voices):
        kid = r.uniform() < 0.15
        base, sc = (r.uniform(220, 280), 1.25) if kid else ((r.uniform(95, 135), 1.0) if r.uniform() < 0.55 else (r.uniform(180, 230), 1.15))
        b = G.babble(dur, r, base, sc, rate=r.uniform(3.6, 4.8), active=r.uniform(0.5, 0.8))
        out += pan(lp(b, 3000, 1), r.uniform(-0.85, 0.85)) * r.uniform(0.4, 1.0)
    return out


def cheer(dur, r, people=22):
    n = ns(dur)
    out = np.zeros((2, n))
    for p in range(people):
        kid = r.uniform() < 0.15
        base, sc = (r.uniform(230, 290), 1.25) if kid else ((r.uniform(100, 140), 1.0) if r.uniform() < 0.55 else (r.uniform(190, 240), 1.15))
        place(out, pan(G.hurrah(r, base, sc, kid), r.uniform(-0.9, 0.9)) * r.uniform(0.5, 1.0), r.uniform(0.0, 0.35) + (r.uniform(0.6, 1.1) if r.uniform() < 0.3 else 0))
    env = np.interp(np.arange(n) / SR, [0, 0.08, dur * 0.6, dur], [0, 1, 0.8, 0])
    out += G.applause(dur, r, 26, env) * 0.5
    return out


def screams(dur, r, people=12):
    n = ns(dur)
    out = np.zeros((2, n))
    for p in range(people):
        tm = r.uniform(0, dur - 0.6)
        place(out, pan(G.whoa(r, r.uniform(110, 260), r.uniform(0.4, 0.7)), r.uniform(-0.9, 0.9)) * r.uniform(0.4, 1.0), tm)
        if r.uniform() < 0.5:
            place(out, pan(G.oof(r, "oh"), r.uniform(-0.9, 0.9)) * 0.6, r.uniform(0, dur - 0.4))
    return out


def sparkle(r):
    """'brand new car' glint: quick rising glock arpeggio + triangle shimmer"""
    out = np.zeros(ns(1.6))
    for k, m in enumerate([84, 88, 91, 96]):
        y = I.glock(I.m2f(m), 0.6, r, 1.2)
        out[ns(0.05 * k): ns(0.05 * k) + len(y)] += y[: len(out) - ns(0.05 * k)]
    tri = I.triangle(0.5, r, 1.4, 2400)
    out[: len(tri)] += tri[: len(out)] * 0.6
    return out


def plunger(r):
    """T-handle pushed down: wooden slide + ratchet + click"""
    d = 0.3
    t = tt(d)
    slide = bp(r.standard_normal(ns(d)), 800, 4000, 1) * np.interp(t, [0, 0.12, 0.16, d], [0.2, 0.6, 0, 0]) * 0.5
    rat = np.zeros(ns(d))
    for k in range(6):
        c = G.clink(r, r.uniform(2500, 3500), 0.02, 0.8)
        i = ns(0.02 * k)
        rat[i:i + len(c)] += c[: len(rat) - i] * 0.4
    clk = G.clink(r, 1800, 0.08, 1.0)
    rat[ns(0.16):ns(0.16) + len(clk)] += clk[: len(rat) - ns(0.16)] * 1.2
    return slide + rat


def explosion(r, dur=6.0):
    """the dynamite: crack, sub thump, fireball roar, long rumble, sand + debris crackle"""
    n = ns(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for ch in range(2):
        nz = r.standard_normal(n)
        crack = hp(nz, 1200) * np.exp(-t / 0.012) * 3.0
        sub = np.sin(phase(38 * (1 + 2.2 * np.exp(-t / 0.04)))) * np.exp(-t / 0.7) * 3.2
        roar = lp(colored(n, r, 1.6), 900, 2) * (1 - np.exp(-t / 0.006)) * (0.7 * np.exp(-t / 0.35) + 0.3 * np.exp(-t / 1.6)) * 3.0
        rumble = lp(colored(n, r, 2.0), 160, 2) * np.exp(-t / 2.4) * 2.5
        crackle = np.zeros(n)
        k = r.poisson(500 * np.exp(-t / 0.8) / SR * 8)
        for i in np.flatnonzero(k)[::8]:
            crackle[i] = r.uniform(-1, 1)
        crackle = bp(crackle, 1500, 7000, 1) * 6
        out[ch] = crack + sub + roar + rumble + crackle
    return fades(out, 0.0, 0.4)


def fall_whistle(r, dur, f0=2200, f1=500):
    """falling object whistle (cartoon bomb-drop glide)"""
    t = tt(dur)
    f = f0 * (f1 / f0) ** (t / dur)
    y = np.sin(phase(f)) + 0.12 * np.sin(2 * phase(f))
    y *= np.clip(t / (dur * 0.3), 0, 1) ** 1.5 * (0.6 + 0.4 * t / dur)
    y += bp(r.standard_normal(len(t)), 1500, 5000, 1) * 0.08 * (t / dur)
    return fades(y, 0.01, 0.01)


def splat(r, size=1.0):
    """wet heavy chunk landing: thud + slap + squelch"""
    d = 0.6
    t = tt(d)
    n = ns(d)
    thud = np.sin(phase(70 / size * (1 + 0.8 * np.exp(-t / 0.02)))) * np.exp(-t / 0.08) * 1.6
    slap = bp(r.standard_normal(n), 400, 4500, 1) * np.exp(-t / 0.03) * 1.2
    sq = G.bubbles(d, r, 300 * np.exp(-t / 0.12) + 5, 400, 2200, (0.004, 0.02), np.exp(-t / 0.18)) * 0.8
    return fades(thud + slap + sq, 0.0, 0.08)


def car_crunch(r):
    """300 lb of whale onto a 1970 sedan: big metal crumple + thump + rattle; glass shatter separately"""
    d = 2.2
    n = ns(d)
    t = np.arange(n) / SR
    ex = np.zeros(n)
    for k, (tm, a) in enumerate([(0, 1.0), (0.03, 0.8), (0.07, 0.9), (0.12, 0.6), (0.2, 0.5), (0.31, 0.35), (0.45, 0.25)]):
        ex[ns(tm)] += a
        ex[ns(tm) + 40: ns(tm) + 400] += r.standard_normal(360) * a * 0.15
    modes = [(f * r.uniform(0.97, 1.03), 18, g) for f, g in [(210, 1.0), (430, 0.8), (690, 0.7), (1130, 0.6), (1720, 0.5), (2480, 0.4), (3600, 0.25)]]
    metal = resbank(ex + 0.02 * r.standard_normal(n) * np.exp(-t / 0.4), modes) * 1.4
    thump = np.sin(phase(55 * (1 + np.exp(-t / 0.03)))) * np.exp(-t / 0.18) * 2.0
    springs = sum(np.sin(phase(f)) * np.exp(-t / 0.5) * 0.1 for f in (95, 143))
    return fades(metal + thump + springs, 0.0, 0.3)


def glass(r):
    d = 1.4
    n = ns(d)
    y = np.zeros(n)
    hit = bp(r.standard_normal(ns(0.05)), 2000, 9000, 1) * np.exp(-tt(0.05) / 0.01) * 1.5
    y[: len(hit)] += hit
    for k in range(70):
        tm = r.exponential(0.18)
        if tm > d - 0.2:
            continue
        c = G.clink(r, r.uniform(2500, 8000), r.uniform(0.04, 0.12), 1.0) * r.uniform(0.2, 0.8) * np.exp(-tm / 0.35)
        i = ns(tm)
        y[i:i + len(c)] += c[: n - i]
    return y


def stomp(r):
    """boot heel slam on asphalt"""
    d = 0.4
    t = tt(d)
    y = np.sin(phase(80 * (1 + 0.6 * np.exp(-t / 0.015)))) * np.exp(-t / 0.06) * 1.6
    y += bp(r.standard_normal(len(t)), 500, 5000, 1) * np.exp(-t / 0.02)
    return fades(y, 0.0, 0.05)


def ketchup(r, big=1.0):
    """packet bursting: pop + wet splurt"""
    d = 0.7
    t = tt(d)
    n = ns(d)
    pop = bp(r.standard_normal(n), 300, 3000, 1) * np.exp(-t / 0.015) * 1.2
    splurt = shape(colored(n, r, 0.6), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (900 + 700 * np.exp(-T[None, :] / 0.1))) / 0.9) ** 2))
    splurt *= np.exp(-t / (0.12 * big)) * (1 - np.exp(-t / 0.01)) * 1.5
    gl = G.bubbles(d, r, 250 * np.exp(-t / 0.15) + 3, 500, 2500, (0.004, 0.015), np.exp(-t / 0.2)) * 0.6
    return fades(pop + splurt + gl, 0.0, 0.08)


def lens_splat(r):
    """ketchup hitting the camera: close wet slap, low and big"""
    d = 1.0
    t = tt(d)
    n = ns(d)
    slap = lp(r.standard_normal(n), 2500, 2) * np.exp(-t / 0.03) * 1.8
    body = np.sin(phase(90 * (1 + np.exp(-t / 0.02)))) * np.exp(-t / 0.09) * 1.2
    drip = G.bubbles(d, r, 40 * np.exp(-t / 0.4) + 2, 300, 1200, (0.008, 0.03), np.exp(-t / 0.5)) * 0.5
    return fades(slap + body + drip, 0.0, 0.1)


def kaching(r):
    """old cash register on 'deal': bell ding + drawer rattle"""
    d = 1.6
    bell = modal(d, [(2093, 1.0, 0.6), (2637, 0.5, 0.45), (4186, 0.3, 0.3), (5280, 0.15, 0.2)])
    y = np.zeros(ns(d))
    y += bell
    dr = G.rattle(0.25, r, 50, None, heavy=False) * 0.6
    y[ns(0.05):ns(0.05) + len(dr)] += dr[: len(y) - ns(0.05)]
    return y


# ================================================================ SFX stem
def sfx_stem(vI):
    out = np.zeros((2, N))
    R = lambda s: rng(1000 + s)

    def ev(t, x, rel, p=0.0, name="", mode="momentary"):
        x = x if x.ndim == 2 else pan(x, p)
        cur = momentary_max(x) if mode == "momentary" else integrated(x)
        g = dbg(vI + rel + SFX_DB - cur) if np.isfinite(cur) else 0.0
        place(out, x * g, t)
        CUES.append((t, name, rel))

    # ---- ambience per shot (beds with 6-frame crossfades) ----
    surf_b = surf(DUR + 1, R(1))
    surf_b *= dbg(vI - 14 + SFX_DB - integrated(surf_b))
    gull_b = gulls(DUR + 1, R(2), 0.35)
    gull_b *= dbg(vI - 12 + SFX_DB - momentary_max(gull_b))
    breeze_b = G.breeze(DUR + 1, R(3), 1.0, 0.15, 700)
    breeze_b *= dbg(vI - 22 + SFX_DB - integrated(breeze_b))
    birds = np.stack([G.bird_chirps(DUR + 1, R(4), 0.7, "sparrow"), G.bird_chirps(DUR + 1, R(5), 0.4, "black")])
    birds *= dbg(vI - 18 + SFX_DB - momentary_max(birds))
    flags = G.flag_flutter(DUR + 1, R(6))
    flags = st(flags) * dbg(vI - 22 + SFX_DB - integrated(st(flags)))
    lvl = {"beach": (1.0, 1.0, 1.0, 0.0, 0.0), "road": (0.3, 0.25, 0.8, 0.0, 0.0), "park": (0.12, 0.0, 0.7, 1.0, 0.0),
           "dealer": (0.12, 0.1, 0.8, 0.5, 1.0)}
    env = np.zeros((5, N))
    for a, b, place_ in SHOTS:
        env[:, ns(fr(a)):ns(fr(b))] = np.array(lvl[place_])[:, None]
    env = ndimage.uniform_filter1d(env, ns(0.2), axis=1)
    # gull swarm during "let the seagulls eat" (633-729) and around the whale at the end
    gsw = np.zeros(N)
    gsw[ns(fr(633)):ns(fr(729))] = 1.0
    gsw[ns(fr(1898)):ns(fr(1989))] = 0.6
    gsw = ndimage.uniform_filter1d(gsw, ns(0.3))
    swarm = gulls(DUR + 1, R(7), 2.2)
    swarm *= dbg(vI - 9 + SFX_DB - momentary_max(swarm))
    # everything goes quiet around the blast (the boom owns 1218-1240) and under the deadpan ending lines
    out += surf_b[:, :N] * env[0] + gull_b[:, :N] * env[1] + breeze_b[:, :N] * env[2] + birds[:, :N] * env[3] + flags[:, :N] * env[4]
    out += swarm[:, :N] * gsw
    CUES.append((0, "ambience: surf + gulls + breeze (beach), road / park (birds) / dealer (bunting) beds per shot", -14))

    # ---- transitions ----
    ev(fr(147) - 0.55, G.whoosh(0.65, R(10), 0.55, 300, 2500, 0.9, 0.1, 0.2), -6, 0, "flash: reverse swell into the white flash (f147)")
    for k, c in enumerate(sorted(set(CUTS))):
        if c in (147, 1218, 1541, 1853):
            continue
        ev(fr(c) - 0.12, G.whoosh(0.45, R(20 + k), 0.12, 400, 2200, 0.8, 0.15, 0.12), -16, (k % 3 - 1) * 0.3, f"cut whoosh f{c}")
    # ---- the plan ----
    rpm = np.interp(tt(2.6), [0, 0.9, 1.0, 2.6], [40, 32, 22, 22])
    ev(fr(476), engine(2.6, R(30), rpm), -8, 0.3, "dump truck pulls in (f476-505)")
    ev(fr(503), air_brake(R(31)), -10, 0.3, "air brake hiss as the truck stops")
    ev(fr(569) + 0.05, wood_thunk(R(32), 3.0), -12, 0, "boulder thump on the cut (match cut)")
    for k in range(20):
        ev(fr(733 + 3 * k + 2), wood_thunk(R(40 + k)), -11, ((k * 7) % 11 / 10 - 0.5) * 0.8, f"crate {k + 1} set down")
    ev(fr(808), modal(1.5, [(98, 1.0, 0.6), (147, 0.5, 0.4)]), -12, 0, "'half a ton' low thud accent")
    m = murmur(fr(1218 - 849) + 0.5, R(60), 18)
    m *= np.interp(np.arange(m.shape[1]) / SR, [0, 1.5, m.shape[1] / SR - 0.6, m.shape[1] / SR], [0, 1, 1, 0])[None, :]
    ev(fr(849), m, -16, 0, "crowd of ~40 murmuring on the dunes (f849-1218)", "integrated")
    ev(fr(1112) - 0.03, sparkle(R(61)), -10, 0.2, "brand-new-car sparkle (f1112)")
    ev(fr(1213), plunger(R(62)), -8, -0.2, "plunger pushed down (f1213)")
    # ---- BOOM ----
    ev(fr(1218), explosion(R(70)), 6, 0, "BOOM: 20 cases of dynamite (f1218)")
    ev(fr(1288) - 0.1, cheer(2.0, R(71)), -6, 0, "crowd cheers (f1288)")
    # ---- raining whale: whistles + splats, screams ----
    rr = R(72)
    lands = [1341, 1349, 1362, 1375] + sorted(rr.integers(1330, 1392, 10).tolist())
    for k, f in enumerate(lands):
        big = f in (1341, 1349, 1362, 1375)
        dur = rr.uniform(0.6, 1.1)
        ev(fr(f) - dur, fall_whistle(rr, dur, rr.uniform(1800, 2600), rr.uniform(400, 700)), -12 if big else -18, rr.uniform(-0.7, 0.7), f"chunk whistle -> f{f}")
        ev(fr(f), splat(rr, 1.3 if big else 0.8), -2 if big else -9, rr.uniform(-0.7, 0.7), f"whale chunk lands (f{f})")
    ev(fr(1340), screams(2.0, R(73)), -9, 0, "crowd screams and scatters (f1340-1400)")
    # ---- Walter's car ----
    ev(fr(1541) - 1.3, fall_whistle(R(74), 1.3, 1600, 300), -10, 0, "big chunk falling toward the car")
    ev(fr(1541), car_crunch(R(75)), 3, 0, "CRUNCH: chunk flattens Walter's new car (f1541)")
    ev(fr(1541) + 0.02, glass(R(76)), -4, 0.2, "windshield shatters")
    ev(fr(1561), G.oof(R(77), "oh"), -6, -0.3, "Walter: tiny 'oh'")
    # ---- ketchup ----
    ev(fr(1707) - 0.02, stomp(R(80)), -2, 0, "boot stomps the packet (f1707)")
    ev(fr(1707), ketchup(R(81), 1.4), -3, 0, "packet bursts (f1707)")
    for k, f in enumerate([1712, 1720, 1731, 1809, 1817, 1838, 1845]):
        ev(fr(f), ketchup(R(82 + k), 0.6), -12, (k % 3 - 1) * 0.6, f"ketchup splats f{f}")
    ev(fr(1853), lens_splat(R(90)), 0, 0, "SPLAT on the lens (f1853)")
    # ---- ending ----
    ev(fr(2263), kaching(R(91)), -6, 0.15, "ka-ching on 'deal' (f2263)")
    return out


# ================================================================ score (own composition)
MEL = [(0, 1, 72), (1, 1, 69), (2, 1, 72), (3, 1, 77), (4, 1.5, 76), (5.5, .5, 74), (6, 2, 72),
       (8, 1, 70), (9, 1, 74), (10, 1, 70), (11, 1, 67), (12, 1, 69), (13, 1, 72), (14, 2, 65),
       (16, 1, 72), (17, 1, 69), (18, 1, 72), (19, 1, 77), (20, 1, 79), (21, 1, 77), (22, 1, 76), (23, 1, 74),
       (24, 1, 72), (25, 1, 70), (26, 1, 69), (27, 1, 67), (28, 3, 65)]
PROG = ["F", "C7", "Bb", "F", "F", "C7", "Bb", "F"]
CHD = {"F": (41, [65, 69, 72]), "C7": (36, [64, 67, 70]), "Bb": (34, [62, 65, 70])}
B = 0.5  # beat (s)
# sections: (t0, t1, parts) parts: t=tuba oom, p=pluck after-beats, g=glock melody, s=snare, h=horn after-beats, d=pad
SEC = [(0.0, fr(147) - 0.05, "pg"), (fr(147), fr(729), "tpg"), (fr(729), fr(1170), "tphs"), (fr(1394), fr(1541) - 0.05, "pg"),
       (fr(1591), fr(1898), "tpg"), (fr(1898), fr(1989), "d"), (fr(1989), fr(2116), "dg"), (fr(2116), fr(2255), "tphgs")]


def score():
    r = rng(5)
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
                put(t, I.brass(I.m2f(root + (7 if beat == 2 else 0)), 0.38, 0.7, r, "tuba"), -0.1, 1.0)
            if "p" in parts and beat in (1, 3):
                for m in ch:
                    put(t, I.pluck(I.m2f(m), 0.5, r, 0.4, 0.45), 0.25, 0.35)
            if "h" in parts and beat in (1, 3):
                for m in ch:
                    put(t, I.brass(I.m2f(m - 12), 0.18, 0.5, r, "horn"), -0.3, 0.18)
            if "s" in parts:
                put(t + 0.0, I.snare(0.25 if beat % 2 else 0.12, r, 0.2, 1.0, 0.8), 0.1, 0.6)
                if beat == 3:
                    put(t + 0.25, I.snare(0.12, r, 0.18), 0.1, 0.5)
            if "g" in parts:
                for (bb, L, m) in MEL:
                    if int(bb) == (k % 32) and bb - int(bb) < 1e-6:
                        put(t, I.glock(I.m2f(m), 0.45, r, 1.0), 0.35, 0.5)
                    elif int(bb) == (k % 32):
                        put(t + (bb - int(bb)) * B, I.glock(I.m2f(m), 0.4, r, 0.8), 0.35, 0.5)
            if "d" in parts and beat == 0 and bar % 2 == 0:
                put(t, I.pad([I.m2f(m) for m in [53] + ch], 4.2, 0.5, r, 0.8, 1.2), 0, 1.1)
    # tension: snare roll + timpani from "safe distance" into the boom, dead stop on f1218
    for (tm, v) in I.snare_roll(fr(1170), fr(1216), 0.15, 0.9, r):
        put(tm, I.snare(v, r, 0.15, buzz=True), 0.1, 0.5)
    for k, tm in enumerate(np.arange(fr(1170), fr(1215), 0.125)):
        put(tm, I.timpani(I.m2f(36), 0.3 + 0.5 * k / 12, r, 0.6), -0.2, 0.5)
    # "cheered": tutti stab; "raining whale": tuba slides down, uh-oh
    for m in [53, 57, 60, 65]:
        put(fr(1288), I.brass(I.m2f(m), 0.5, 0.9, r, "stab"), 0, 0.5)
    put(fr(1288), I.cymbal(0.5, r, 1.6), 0.2, 0.4)
    for k, m in enumerate([41, 40, 39, 38]):
        put(fr(1317) + 0.45 * k, I.brass(I.m2f(m), 0.42 if k < 3 else 0.9, 0.7, r, "tuba", fall=-3 if k == 3 else 0), 0, 1.1)
    # ending sting on "deal" (f2263): F chord tutti + cymbal + timpani
    for m in [41, 53, 57, 60, 65, 69]:
        put(fr(2263), I.brass(I.m2f(m), 0.9, 0.9, r, "stab" if m > 50 else "tuba"), 0, 0.5)
    put(fr(2263), I.glock(I.m2f(77), 0.6, r, 1.5), 0.3, 0.5)
    put(fr(2263), I.cymbal(0.7, r, 2.2), 0.2, 0.5)
    put(fr(2263), I.timpani(I.m2f(41), 0.9, r, 2.0), -0.2, 0.6)
    out = out[:, :N]
    wet = convolve_st(out, make_ir(1.1, 11, pre=0.015, hf=1.3))
    return out + 0.18 * wet


def duck(spans, depth=-4.0, pre=0.08, post=0.12, ramp_s=0.07):
    g = np.zeros(N)
    for a, b in spans:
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


def limiter(x, ceil_db=-1.6, look=0.003, rel=0.08):
    c = dbg(ceil_db)
    n = x.shape[1]
    up = np.abs(signal.resample_poly(x, 4, 1, axis=-1)).max(0)
    pk = np.pad(up, (0, max(0, 4 * n - len(up))))[: 4 * n].reshape(n, 4).max(1)
    gr = np.minimum(1.0, c / np.maximum(pk, 1e-12))
    La = max(1, ns(look))
    g1 = ndimage.minimum_filter1d(gr, 2 * La + 1, mode="nearest")
    # release: running max of reduced gain recovering with a one-pole (vectorised via a decaying minimum filter chain)
    kr = 1 - np.exp(-1 / (rel * SR))
    g2 = g1.copy()
    idx = np.flatnonzero(g1 < 1.0)
    if len(idx):
        gap = ns(rel * 8)
        brk = np.flatnonzero(np.diff(idx) > gap)
        starts = np.concatenate([[idx[0]], idx[brk + 1]])
        ends = np.concatenate([idx[brk], [idx[-1]]])
        for a, b_ in zip(starts, ends):
            e = min(n, b_ + gap)
            seg = g1[a:e]
            o = np.empty(len(seg))
            g = 1.0
            for k in range(len(seg)):
                g = min(seg[k], g + (1 - g) * kr)
                o[k] = g
            g2[a:e] = o
    g3 = np.minimum(ndimage.uniform_filter1d(g2, 2 * La + 1, mode="nearest"), 1.0)
    return x * g3[None, :], g3


def main():
    v, sr = read_wav(os.path.join(ROOT, "voice", "voice.wav"))
    assert sr == SR
    v = st(v)[:, :N]
    v = np.pad(v, ((0, 0), (0, N - v.shape[1])))
    vI = integrated(v)
    # the TTS voice is very peaky (PLR 24.6 dB): a fast transparent peak limiter on the voice alone (level unchanged)
    # so the master limiter never has to pump on plosives
    v, gv = limiter(v, -3.0 - (-15.0 - vI), look=0.0015, rel=0.025)
    log(f"voice {vI:.1f} LUFS, voice peak control max {20 * np.log10(gv.min()):.1f} dB, now {integrated(v):.1f} LUFS")
    s = sfx_stem(vI)
    log("sfx done")
    m = score()
    playing = np.abs(m).max(0) > 1e-4
    mI = integrated(m[:, ndimage.binary_dilation(playing, iterations=ns(0.2))])
    m *= dbg(vI + MUSIC_LU - mI)
    m *= duck(spans())[None, :]
    log("music done")
    mix = v + m + s
    gI = -15.0 - integrated(mix)
    mix *= dbg(gI)
    mix, g = limiter(mix)
    tail = ns(0.4)
    mix[:, -tail:] *= np.linspace(1, 0, tail)[None, :]
    write_wav(os.path.join(HERE, "mix.wav"), mix)
    for nm, x in [("voice", v), ("music", m), ("sfx", s)]:
        write_wav(os.path.join(HERE, f"stem_{nm}.wav"), x * dbg(gI))
    rep = (f"mix: {integrated(mix):.2f} LUFS, true peak {true_peak(mix):.2f} dBTP, max limiter GR {20 * np.log10(g.min()):.1f} dB, "
           f"{mix.shape[1] / SR:.3f} s; voice {integrated(v * dbg(gI)):.1f}, music {integrated(m * dbg(gI)):.1f}, sfx {integrated(s * dbg(gI)):.1f} LUFS")
    log(rep)
    with open(os.path.join(HERE, "cues.md"), "w", encoding="utf8") as f:
        f.write("# It Rained Whale - sound cues\n\n" + rep + "\n\n| time | frame | rel LU (pre -6) | cue |\n|---|---|---|---|\n")
        for t, nm, rel in sorted(CUES):
            f.write(f"| {t:6.2f} | {t * FPS:6.0f} | {rel:+.0f} | {nm} |\n")


if __name__ == "__main__":
    main()
