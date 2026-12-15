// Timeline of "What If the Sun Rose in the West?": eight shots timed to words.json (spoken-word timings straight
// from the voice), story state as pure functions of the frame, and the same camera grammar as the first film
// (cuts on beats, glides, creeping push-ins, flip kicks).
export const FPS = 30;
export const TOTAL = 1860;
export const D0 = 0;
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const T = (f: number) => f / FPS;
export const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------------- places (world metres) ----------------
// Same seaside town as the first film: street along x, houses behind at z -18, the promenade wall at z 0, the ocean
// beyond z 6 (the sea side reads as west in this episode: the Sun comes up out of it). The planet floats far east at
// GLOBE (anything seen past x 4000 is "space"); the snowy pole stays far west at POLE.
export const SHORE = 6;
export const HERO: V3 = [0, 0, -6]; // where our man stands / walks
export const LAMP: V3 = [14, 0, -4];
export const CAR: V3 = [-6, 0, -2.6];
export const HOUSE: V3 = [10, 0, -18];
export const GLOBE: V3 = [5000, 0, 0];
export const GR = 13;
export const MOON: V3 = [GLOBE[0] + 24, 5, 20];
export const MR = 3.6;
export const POLE: V3 = [-3000, 0, 0];
export const SPACE_X = 4000;

// ---------------- story events (frames, from words.json) ----------------
export const F = {
  tomorrow: 3, west: 67, notMoved: 91, moved: 109, groundDid: 138, spinBack: 189, other: 200, sunMoon: 223, horizon: 284,
  winds: 313, north: 387, hurricanes: 405, clockwise: 439, current: 473, warm: 493, stall: 520, pacific: 574,
  amazon: 603, savanna: 644, brazil: 672, desert: 749, sahara: 798, green: 826, model: 1024, planck: 932,
  backwards: 990, deserts: 1057, quarter: 1087, ourWorld: 1112, reverse: 1162, shows: 1200, fact: 1278, turns: 1322,
  // window used by the world for racing clouds / storm motion
  windEnd: 473,
};
export type Word = { w: string; s: number; e: number };
// (kept in sync with voice/words.json by scripts/make_voice.py; only the frame cut points above are hand-set)

// ---------------- the planet's spin ----------------
/** Absolute spin angle (radians, retrograde = negative). The globe shots pin the angle so continents land where
 *  the narration needs them: Africa in the close-up and in the model, the Americas during the drying beat. */
const SPIN_KEYS: [number, number][] = [
  [0, -0.35], [84, -0.35], [189, -1.92], [603, 0.677], [672, 0.677], [790, -0.37], [848, -0.40], [1112, -0.75], [TOTAL + 10, -0.80],
];
export const spinAt = (f: number) => {
  let i = 0;
  while (i + 1 < SPIN_KEYS.length && f >= SPIN_KEYS[i + 1][0]) i++;
  const [f0, a0] = SPIN_KEYS[i], [f1, a1] = SPIN_KEYS[Math.min(SPIN_KEYS.length - 1, i + 1)];
  return f1 === f0 ? a1 : a0 + (a1 - a0) * ((f - f0) / (f1 - f0));
};
/** this world has no ring of land */
export const ringAt = (_f: number) => 0;
/** sea level (m) in the town: a calm sunrise sea throughout */
export const seaAt = (_f: number) => -0.3;
/** 0 normal planet .. 1 the Americas dried: the Amazon is savanna and Brazil and Argentina are desert */
export const retroAt = (f: number) => smooth((f - (F.amazon + 6)) / 62);
/** 0 normal .. 1 the Sahara and Arabia green: the model's other half, on the Africa-facing turn */
export const greenAt = (f: number) => smooth((f - (F.sahara - 8)) / 30);

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type ShotDef = { id: number; a: number; b: number; light: Light };
const S = (id: number, a: number, b: number, light: Light = "day"): ShotDef => ({ id, a, b, light });
export const SHOTS: ShotDef[] = [
  S(1, 0, 84, "golden"), // tomorrow morning, the Sun rises in the west (over the sea)
  S(2, 84, 189, "day"), // not because it moved: the ground did (the planet turning backwards)
  S(3, 189, 310, "golden"), // the Sun and the Moon climb out of the wrong horizon
  S(4, 310, 473, "day"), // trade winds reverse; in the north, hurricanes spin clockwise
  S(5, 473, 603, "golden"), // the warm current stalls; a new one wakes in the Pacific
  S(6, 603, 848, "day"), // the Amazon dries, Brazil and Argentina burn, the Sahara turns green
  S(7, 848, 1112, "day"), // 2018: the whole planet run backwards; deserts shrink by a quarter
  S(8, 1112, 1400, "golden"), // it will never reverse: which way the ground turns
  S(9, 1400, TOTAL, "golden"), // tomorrow morning, look west: the world we almost had
];
export const XFADE: Record<number, number> = {};
export const FLASHES = [310, 473];
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- moving things ----------------
/** our man stays put in this film; kept as functions so the cast and world code keep one shape */
export const heroX = (_f: number) => HERO[0];
export const heroY = (_f: number) => 0;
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
const G = GLOBE, H = HERO, M = MOON;
const CAMS: Record<number, Key[]> = {
  1: [
    // a wide from the promenade: our man silhouetted on the sun, the sea on fire, a slow push
    { f: 0, s: (f) => dolly([0.9, 1.55, -17], [-0.25, 2.15, 24], pushK(f, 0, 0.0018, 0.003, 40), { fov: 48, roll: 0.012 }) },
  ],
  2: [
    // the planet close, turning backwards; the arrow card floats over it
    { f: 84, s: (f) => dolly(orbit(G, 65, 2.5, -0.6), add(G, 0, 0.8, 0), pushK(f, 84, 0.0022, 0.006, 26), { fov: 42, roll: -0.02 }) },
  ],
  3: [
    // from the sand, pitched up: the Moon high and wrong, the Sun low over the water
    { f: 189, s: (f) => dolly([1.4, 1.15, 3.0], [-1.6, 6.8, 62], pushK(f, 189, 0.0016, 0.003, 44), { fov: 56, roll: -0.012 }) },
  ],
  4: [
    // reverse angle from over the water: gusts sweep the promenade the wrong way, the spiral sits over the town
    { f: 310, s: (f) => dolly([26, 4.6, 30], [-4, 2.4, -18], pushK(f, 310, 0.0016, 0.005, 40), { fov: 50, roll: 0.03 }) },
    { f: 408, cut: true, s: (f) => dolly([20, 3.4, 24], [2, 2.0, -12], pushK(f, 408, 0.002, 0.004, 30), { fov: 52, roll: -0.025 }) },
  ],
  5: [
    // above the sea: the warm current stalls, then a new arrow grows in from the far side
    { f: 473, s: (f) => dolly([0, 33, 74], [0, 0, 16], pushK(f, 473, 0.0016, 0.004, 44), { fov: 54, roll: -0.015 }) },
    { f: 520, cut: true, s: (f) => dolly([16, 10, 48], [1, 0, 10], pushK(f, 520, 0.0018, 0.004, 30), { fov: 50, roll: 0.02 }) }, // the current stalls
  ],
  6: [
    // over the Americas and on to Africa while the retrograde skin fades in: one framing per beat
    { f: 603, s: (f) => dolly(orbit(G, 45, 7.5, 1.02 + 0.24 * glide((f - 603) / 69)), add(G, 0, 0.6, 0), pushK(f, 603, 0.0016, 0.004, 30), { fov: 42, roll: 0.02 }) }, // the Amazon dries
    { f: 672, cut: true, s: (f) => dolly(orbit(G, 58, 11, 1.30 + 0.30 * glide((f - 672) / 126)), add(G, 0, 0.9, 0), pushK(f, 672, 0.0014, 0.003, 34), { fov: 40, roll: -0.02 }) }, // Brazil and Argentina burn
    { f: 798, cut: true, s: (f) => dolly(orbit(G, 40, 5.5, 1.70 + 0.16 * glide((f - 798) / 50)), add(G, 0, 0.4, 0), pushK(f, 798, 0.002, 0.004, 26), { fov: 44, roll: 0.025 }) }, // the Sahara turns green
  ],
  7: [
    // the whole planet run backwards in a model: wide space, then a turn on the model, then the plaque
    { f: 848, s: (f) => dolly([G[0] - 48, 20, 72], [G[0] - 2, 2, 0], pushK(f, 848, 0.0018, 0.004, 40), { fov: 40, roll: -0.015 }) },
    { f: 932, cut: true, s: (f) => dolly([G[0] + 30, 26, -78], [G[0] - 1, 3, 0], pushK(f, 932, 0.0016, 0.004, 40), { fov: 40, roll: 0.02 }) }, // the Max Planck model
    { f: 1049, cut: true, s: (f) => dolly([G[0] - 40, 14, 90], [G[0] - 2, 4.5, 0], pushK(f, 1049, 0.0014, 0.003, 40), { fov: 42, roll: -0.01 }) }, // the plaque
  ],
  8: [
    // back on the promenade, closer each time, the sun still coming up out of the wrong sea
    { f: 1112, s: (f) => dolly([0.7, 1.5, -15], [-0.15, 1.95, 22], pushK(f, 1112, 0.0012, 0.002, 44), { fov: 46, roll: 0.01 }) },
    { f: 1200, cut: true, s: (f) => dolly([0.4, 1.5, -17], [-0.3, 1.7, 20], pushK(f, 1200, 0.0014, 0.003, 36), { fov: 44, roll: -0.015 }) },
    { f: 1278, cut: true, s: (f) => dolly([1.4, 1.75, -22], [-0.2, 2.3, 30], pushK(f, 1278, 0.0016, 0.003, 40), { fov: 50, roll: 0.02 }) },
  ],
  9: [
    // the coda: closer still, then let the film open back out onto the sea it started on
    { f: 1400, s: (f) => dolly([0.3, 1.55, -14], [-0.1, 1.75, 14], pushK(f, 1400, 0.0005, 0.0015, 30), { fov: 44, roll: -0.008 }) },
    { f: 1690, cut: true, s: (f) => dolly([0.1, 1.75, -11.5], [0.1, 1.5, 14], pushK(f, 1690, -0.0006, 0.001, 30), { fov: 50, roll: 0.01 }) },
  ],
};

const KICKS: [number, number][] = [[T(F.notMoved), 0.5], [T(F.spinBack), 0.6], [T(F.winds), 0.55], [T(F.hurricanes), 0.5], [T(F.stall), 0.4],
  [T(F.pacific), 0.5], [T(F.amazon), 0.5], [T(F.sahara), 0.4], [T(F.deserts), 0.6], [T(F.reverse), 0.5], [T(F.turns), 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
/** wind shake in the storm shot (flip-sign jitter, small) */
const windShake = (f: number) => (f >= F.winds && f < F.windEnd ? 0.16 * (f % 2 ? -1 : 1) : 0);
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
  { f: 0, cInf: 9, focus: () => add(HERO, 0, 1.1, 0) },
  { f: 84, cInf: 0 },
  { f: 189, cInf: 0 },
  { f: 310, cInf: 0 },
  { f: 473, cInf: 0 },
  { f: 603, cInf: 0 },
  { f: 848, cInf: 0 },
  { f: 1112, cInf: 9, focus: () => add(HERO, 0, 1.1, 0) },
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
