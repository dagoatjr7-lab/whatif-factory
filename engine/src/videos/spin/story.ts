// Timeline of "What If the Earth Stopped Spinning?": shots timed to words.json, story state as pure functions of the
// frame, and the bridge short's camera grammar (cuts on big jumps, glides, creeping push-ins, flip kicks).
export const FPS = 30;
export const TOTAL = 2130;
export const D0 = 0;
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const T = (f: number) => f / FPS;
export const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------------- places (world metres) ----------------
// A seaside town: the street runs along x (east = +x), houses behind it at z -18, the promenade wall at z 0, the
// ocean beyond z 6. The planet floats far east at GLOBE (anything seen past x 4000 is "space"); the snowy pole is
// far west at POLE.
export const SHORE = 6;
export const HERO: V3 = [0, 0, -6]; // where our man stands / walks
export const LAMP: V3 = [14, 0, -4];
export const CAR: V3 = [-6, 0, -2.6];
export const HOUSE: V3 = [10, 0, -18]; // the house that takes off
export const GLOBE: V3 = [5000, 0, 0];
export const GR = 13; // planet radius (m)
export const MOON: V3 = [GLOBE[0] + 24, 5, 20];
export const MR = 3.6;
export const POLE: V3 = [-3000, 0, 0];
export const SPACE_X = 4000;

// ---------------- story events (frames, from words.json) ----------------
export const F = {
  stopped: 17, spinning: 26, just: 55, second: 70, right: 100, moving: 119, equator: 154, thousand: 200, dont: 256,
  ground: 342, air: 365, ocean: 384, now: 421, stop: 427, ground2: 468, stops: 478, you: 519, dont2: 525,
  you2: 571, dog: 592, car: 607, house: 623, everything: 639, flying: 686, east: 698, faster: 718, sound: 746,
  air2: 813, hits: 818, winds: 849, four: 865, hurricane: 912, measured: 931, oceans: 977, whole: 1008, leave: 1033,
  crash: 1061, land: 1080, luckily: 1110, poles: 1130, slower: 1170, unluckily: 1202, penguins: 1258, never: 1298,
  day: 1347, year: 1374, six: 1394, sunshine: 1412, night: 1471, without: 1490, slide: 1545, poles2: 1565,
  middle: 1594, ring: 1656, land2: 1666, twist: 1714, already: 1740, slowly: 1789, century: 1824, longer: 1889,
  billion: 1915, ago: 1940, lasted: 1955, eighteen: 1971, hours: 1984, brakes: 2034, moon: 2064,
};

// ---------------- the planet's spin ----------------
/** spin speed (rad/s, cartoon) by frame: fast in the hook, halts on "stopped"; spinning again for the equator,
 *  halts on "stop"; still while it "never started again"; slow again from "already happening", faster for the
 *  ancient Earth, slow at the end */
const spinRate = (f: number) => {
  if (f < F.stopped + 3) return 1.6;
  if (f < F.right) return 0;
  if (f < F.stop) return 0.9;
  if (f < F.already) return 0;
  if (f >= F.billion && f < F.brakes - 20) return 1.6;
  return 0.35;
};
const SPIN: number[] = (() => { const a = [0]; for (let f = 1; f <= TOTAL + 10; f++) a.push(a[f - 1] + spinRate(f) / FPS); return a; })();
export const spinAt = (f: number) => SPIN[Math.max(0, Math.min(SPIN.length - 1, Math.round(f)))];
/** 0 normal oceans .. 1 the oceans have slid to the poles (a ring of land round the middle) */
export const ringAt = (f: number) => (f < 1660 ? smooth((f - 1505) / 110) : 0);
/** sea level (m) in the town: rises before the wave */
export const seaAt = (f: number) => (f >= F.oceans - 6 && f < F.luckily ? -0.3 + 1.4 * smooth((f - F.oceans + 6) / 50) : -0.3);

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type ShotDef = { id: number; a: number; b: number; light: Light };
const S = (id: number, a: number, b: number, light: Light = "day"): ShotDef => ({ id, a, b, light });
export const SHOTS: ShotDef[] = [
  S(1, 0, 112), // hook: what if the Earth stopped spinning? just for one second
  S(2, 112, 424), // you're moving; the equator spins at a thousand mph; the ground, the air, the ocean
  S(3, 424, 794), // now... stop. you, your dog, your car, your house fly east, faster than sound
  S(4, 794, 1078), // the wind; the oceans crash into the land
  S(5, 1078, 1263), // the poles: only penguins
  S(6, 1263, 1668), // a day lasts a year; the oceans slide to the poles; a ring of land
  S(7, 1668, TOTAL, "golden"), // the twist: it's already happening; the Moon is the brake
];
export const XFADE: Record<number, number> = {};
export const FLASHES = [112];
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- moving things ----------------
/** our man's x while he strolls east (shots 2 and 3); he launches east on "you don't" */
export const heroX = (f: number) => {
  if (f < 167) return HERO[0] - 3 + 0.04 * Math.max(0, f - 112);
  if (f < 482) return HERO[0];
  if (f < F.dont2) return HERO[0] - 2 + 0.04 * (f - 482);
  return HERO[0] - 2 + 0.04 * (F.dont2 - 482) + 0.55 * (f - F.dont2);
};
/** his height once he is airborne */
export const heroY = (f: number) => (f < F.dont2 || f >= F.air2 ? 0 : Math.min(6, 0.08 * (f - F.dont2)));
/** a thing launched east at frame f0 from x0 (speed m/f, rise m/f) */
export const launch = (f: number, f0: number, x0: number, speed: number, rise = 0.02): [number, number] =>
  f < f0 ? [x0, 0] : [x0 + speed * (f - f0), rise * (f - f0)];

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
/** orbit around c at radius r, height y, angle a (0 = +z side) */
const orbit = (c: V3, r: number, y: number, a: number): V3 => [c[0] + r * Math.sin(a), c[1] + y, c[2] + r * Math.cos(a)];

export const add = (a: V3, x: number, y: number, z: number): V3 => [a[0] + x, a[1] + y, a[2] + z];
const G = GLOBE, H = HERO, Po = POLE, M = MOON;
const hero = (f: number): V3 => [heroX(f), 0, H[2]];
const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: (f) => dolly(add(G, 0, 8, 98), add(G, 0, 2, 0), pushK(f, 0, 0.003, 0.008, 40), { fov: 40 }) }, // what if the Earth stopped spinning?
    { f: F.just, cut: true, s: (f) => dolly(add(H, -1.2, 1.5, 4.4), add(H, -2.6, 1.1, 0), pushK(f, F.just, 0.003, 0.007, 24), { fov: 44, roll: 0.03 }) }, // just for one second
  ],
  2: [
    { f: 112, s: (f) => dolly(add(hero(f), 1.4, 1.5, 5.2), add(hero(f), 0.6, 1.0, 0), pushK(f, 112, 0.0015), { fov: 46 }) }, // right now, you're moving
    { f: 167, cut: true, s: (f) => dolly(add(G, 0, 30, 84), add(G, 0, -3, 0), pushK(f, 167, 0.0025), { fov: 40, roll: -0.03 }) }, // at the equator, the ground spins
    { f: 222, cut: true, s: (f) => dolly(add(G, 8, 6, 60), add(G, 0, 0, 0), pushK(f, 222, 0.003, 0.009, 20), { fov: 38, roll: 0.04 }) }, // over a thousand miles an hour
    { f: 270, cut: true, s: (f) => dolly(add(H, 0.6, 1.6, 4.0), add(H, 0, 1.15, 0), pushK(f, 270, 0.0028), { fov: 44, roll: -0.03 }) }, // you don't feel it
    { f: 345, cut: true, s: (f) => dolly(add(H, 1.2, 0.32, 2.2), add(H, 0, 0.2, 0), pushK(f, 345, 0.004, 0.008, 16), { fov: 46, roll: 0.04 }) }, // the ground
    { f: 370, cut: true, s: (f) => dolly(add(H, -1.5, 1.3, 2.4), add(H, -3.2, 6.5, -8), pushK(f, 370, 0.004, 0.008, 16), { fov: 52, roll: -0.04 }) }, // the air
    { f: 391, cut: true, s: (f) => dolly([4, 2.2, -1.5], [8, 0.6, 28], pushK(f, 391, 0.004, 0.008, 16), { fov: 50, roll: 0.03 }) }, // the ocean
  ],
  3: [
    { f: 424, s: (f) => dolly(add(G, 0, 10, 76), add(G, 0, 0, 0), pushK(f, 424, 0.003, 0.012, 22), { fov: 40 }) }, // now... stop.
    { f: 482, cut: true, s: (f) => dolly([heroX(Math.min(f, F.dont2)) + 0.5, 1.6, H[2] + 7.5], [heroX(Math.min(f, F.dont2)) + 0.5, 1.1, H[2]], pushK(f, 482, 0.002), { fov: 44 }) }, // the ground stops. you don't.
    { f: 552, cut: true, s: (f) => ({ pos: [heroX(f) - 1.6, heroY(f) + 1.6, H[2] + 4.6], look: [heroX(f) + 0.3, heroY(f) + 1.1, H[2]], fov: 46, roll: -0.05 }) }, // you
    { f: 578, cut: true, s: (f) => { const [x, y] = launch(f, F.dog - 6, 4, 0.5, 0.03); return { pos: [x - 1.2, 1.4 + y, H[2] + 3.4], look: [x + 0.2, 0.9 + y, H[2] - 0.2], fov: 44, roll: 0.05 }; } }, // your dog
    { f: 600, cut: true, s: (f) => dolly(add(CAR, -4, 2.2, 9.5), add(CAR, 3, 1.0, 0), pushK(f, 600, 0.002), { fov: 48, roll: -0.04 }) }, // your car
    { f: 621, cut: true, s: (f) => dolly(add(HOUSE, -9, 3.0, 19), add(HOUSE, 3, 4.5, 0), pushK(f, 621, 0.002), { fov: 52, roll: 0.03 }) }, // your house
    { f: 648, cut: true, s: (f) => dolly([-15, 6, 11], [4, 2.5, -3], pushK(f, 648, 0.0018), { fov: 54, roll: -0.02 }) }, // everything that isn't bolted down keeps flying east
    { f: 741, cut: true, s: (f) => ({ pos: [heroX(f) - 3.2, heroY(f) + 1.8, H[2] + 6.4], look: [heroX(f) + 0.6, heroY(f) + 1.1, H[2]], fov: 46, roll: 0.06 }) }, // faster than the speed of sound
  ],
  4: [
    { f: 794, s: (f) => dolly(add(LAMP, -4.2, 2.4, 5.4), add(LAMP, 0.8, 2.2, 0), pushK(f, 794, 0.0025, 0.006, 24), { fov: 46, roll: -0.04 }) }, // then the air hits
    { f: 838, cut: true, s: (f) => dolly([-28, 9, 12], [2, 3, -12], pushK(f, 838, 0.002, 0.008, 24), { fov: 54, roll: 0.04 }) }, // winds four times stronger than the worst hurricane
    { f: 946, cut: true, s: (f) => dolly([-6, 3.2, -1.2], [2, 1.0, 30], pushK(f, 946, 0.0025), { fov: 50, roll: -0.03 }) }, // then the oceans
    { f: 980, cut: true, s: (f) => dolly([0.5, 1.9, -12], [1, 3.4, 20], pushK(f, 980, 0.003, 0.007, 24), { fov: 52, roll: 0.03 }) }, // whole seas leave their beds
    { f: 1022, cut: true, s: (f) => dolly([-46, 4.5, -7], [0, 5, 0], pushK(f, 1022, 0.003, 0.01, 18), { fov: 50, roll: -0.05 }) }, // and crash into the land
  ],
  5: [
    { f: 1078, s: (f) => dolly(add(Po, 2, 3.2, 17), add(Po, 0, 1.0, 0), pushK(f, 1078, 0.002), { fov: 44 }) }, // luckily, near the poles, the ground spins much slower
    { f: 1172, cut: true, s: (f) => dolly(add(Po, 0.5, 1.0, 4.4), add(Po, 0, 0.7, 0), pushK(f, 1172, 0.003, 0.009, 20), { fov: 42, roll: 0.04 }) }, // unluckily, the only ones living there
    { f: 1226, cut: true, s: (f) => dolly(add(Po, 0.1, 0.8, 2.4), add(Po, 0, 0.72, 0), pushK(f, 1226, 0.004, 0.01, 16), { fov: 40, roll: -0.04 }) }, // are penguins
  ],
  6: [
    { f: 1263, s: (f) => dolly(orbit(G, 92, 12, 0.35), add(G, 0, 0, 0), pushK(f, 1263, 0.002), { fov: 40 }) }, // and if it never started again
    { f: 1310, cut: true, s: (f) => dolly(add(H, 0.4, 1.6, 4.2), add(H, 0, 1.4, 0), pushK(f, 1310, 0.0028, 0.007, 30), { fov: 44, roll: 0.03 }) }, // one day would last a whole year
    { f: 1382, cut: true, s: (f) => dolly(add(H, -0.6, 1.5, 3.0), add(H, 0, 1.25, 0), pushK(f, 1382, 0.003, 0.007, 22), { fov: 44, roll: -0.04 }) }, // six months of sunshine
    { f: 1425, cut: true, s: (f) => ({ pos: orbit(G, 90, 10, 0.5 + 3.4 * glide((f - 1425) / 44)), look: G, fov: 40, roll: 0.02 }) }, // then six months of night
    { f: 1476, cut: true, s: (f) => dolly(orbit(G, 80, 52, 0.3), add(G, 0, 0, 0), pushK(f, 1476, 0.0018), { fov: 40, roll: -0.02 }) }, // the oceans would slide to the poles
    { f: 1564, cut: true, s: (f) => dolly(orbit(G, 84, 4, 0.2), add(G, 0, 0, 0), pushK(f, 1564, 0.002, 0.008, 30), { fov: 40, roll: 0.03 }) }, // and the middle of the world: a giant ring of land
  ],
  7: [
    { f: 1668, s: (f) => dolly(add(H, 0.5, 1.6, 3.6), add(H, 0, 1.3, 0), pushK(f, 1668, 0.003, 0.007, 24), { fov: 44 }) }, // but here's the twist
    { f: 1703, cut: true, s: (f) => dolly(orbit(G, 96, 14, 0.4), add(G, 0, 0, 0), pushK(f, 1703, 0.0022), { fov: 40, roll: -0.03 }) }, // it's already happening, very slowly
    { f: 1790, cut: true, s: (f) => dolly(add(H, 0.5, 1.5, 3.8), add(H, 0.35, 1.45, 0), pushK(f, 1790, 0.0025, 0.006, 26), { fov: 44, roll: 0.03 }) }, // every century, our day gets longer
    { f: 1904, cut: true, s: (f) => dolly(orbit(G, 90, 8, -0.4), add(G, 0, 0, 0), pushK(f, 1904, 0.0025), { fov: 40, roll: 0.03 }) }, // a billion and a half years ago
    { f: 1950, cut: true, s: (f) => dolly(add(H, 0.2, 1.55, 3.2), add(H, 0.3, 1.5, 0), pushK(f, 1950, 0.003, 0.008, 30), { fov: 42, roll: -0.03 }) }, // a day lasted only eighteen hours
    { f: 2023, cut: true, s: (f) => dolly(add(G, 12, 8, 95), add(G, 12, 2.5, 10), pushK(f, 2023, 0.0025), { fov: 48, roll: -0.02 }) }, // and the thing hitting the brakes?
    { f: 2069, cut: true, s: (f) => dolly(add(M, -2, 1.2, 24), add(M, 0, 0.3, 0), pushK(f, 2069, 0.003, 0.012, 24), { fov: 40, roll: 0.04 }) }, // the Moon
  ],
};

const KICKS: [number, number][] = [[T(F.stopped + 3), 0.5], [T(F.stop), 0.7], [T(F.dont2), 0.6], [T(F.car + 2), 0.4], [T(F.house + 2), 0.5], [T(F.sound), 0.6],
  [T(F.hits), 0.5], [T(F.hurricane), 0.5], [T(F.crash), 0.8], [T(F.penguins), 0.4], [T(F.ring), 0.4], [T(F.moon), 0.6]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
/** wind shake in the storm shots (flip-sign jitter, small) */
const windShake = (f: number) => (f >= F.hits && f < F.oceans - 8 ? 0.18 * (f % 2 ? -1 : 1) : 0);
export const camAt = (id: number, f: number): Cam => {
  const c0 = run(CAMS[id], f);
  // Reference look (owner, 2026-12-15): a tighter lens on town shots crops the
  // empty foreground and puts the cast big in frame, like the reference video.
  // Space shots keep their framing; zooming (not dollying) cannot clip geometry.
  const c = c0.pos[0] > SPACE_X ? c0 : { ...c0, fov: c0.fov * 0.72 };
  const a = kickAt(T(f)) + windShake(f);
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const isSpace = (c: Cam) => c.pos[0] > SPACE_X;

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 },
  { f: F.just, cInf: 12, focus: () => add(HERO, -2.6, 1.1, 0) },
  { f: 112, cInf: 8, focus: (f) => add(hero(f), 0.6, 1.1, 0) },
  { f: 167, cInf: 0 },
  { f: 270, cInf: 12, focus: () => add(HERO, 0, 1.4, 0) },
  { f: 345, cInf: 14, focus: () => add(HERO, 0, 0.2, 0) },
  { f: 370, cInf: 0 },
  { f: 424, cInf: 0 },
  { f: 482, cInf: 6, focus: (f) => [heroX(Math.min(f, F.dont2)), 1.1, HERO[2]] as V3 },
  { f: 552, cInf: 10, focus: (f) => [heroX(f), heroY(f) + 1.1, HERO[2]] as V3 },
  { f: 578, cInf: 10 },
  { f: 600, cInf: 0 },
  { f: 794, cInf: 8, focus: () => add(LAMP, 0, 2.2, 0) },
  { f: 838, cInf: 0 },
  { f: 1078, cInf: 0 },
  { f: 1172, cInf: 12, focus: () => add(POLE, 0, 0.7, 0) },
  { f: 1226, cInf: 15, focus: () => add(POLE, 0, 0.72, 0) },
  { f: 1263, cInf: 0 },
  { f: 1310, cInf: 12, focus: () => add(HERO, 0, 1.4, 0) },
  { f: 1382, cInf: 13, focus: () => add(HERO, 0, 1.3, 0) },
  { f: 1425, cInf: 0 },
  { f: 1668, cInf: 12, focus: () => add(HERO, 0, 1.3, 0) },
  { f: 1703, cInf: 0 },
  { f: 1790, cInf: 13, focus: () => add(HERO, 0.4, 1.6, 0.4) },
  { f: 1904, cInf: 0 },
  { f: 1950, cInf: 14, focus: () => add(HERO, 0.3, 1.7, 0.4) },
  { f: 2023, cInf: 0 },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => { const d = dofAt(f); return d.focus ? d.focus(f) : camAt(id, f).look; };

export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
