// Drawings for "What If the Earth Stopped Spinning?": penguin (body card), the giant wave, the spin arrow, the sonic
// boom ring and the Moon's face. All our own, drawn with the Pen API in the house style (plum-black ink, flat fills).
import { Pen } from "./toon";

type P2 = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;

export type PenguinOpts = { blink?: number; shrug?: number; look?: number; tilt?: number };
/** emperor-style penguin, front view, on the 600 x 1000 body design canvas (soles at y = 975), about 1.1 m tall */
export const penguinFront = (p: Pen, o: PenguinOpts = {}) => {
  const sh = o.shrug ?? 0, lk = o.look ?? 0, bl = o.blink ?? 0;
  const NAVY = "#262a3c", BELLY = "#f6f3ea", GOLD = "#f2b93a", ORANGE = "#ef8a2c";
  // feet
  for (const x of [250, 350]) p.ell(x, 962, 46, 16, ORANGE, 8);
  // flippers (behind the body; a shrug lifts them out to the sides)
  for (const s of [-1, 1]) {
    const cx = 300 + s * (118 + 40 * sh), cy = 740 - 70 * sh, rot = s * (12 + 55 * sh);
    p.ell(cx, cy, 30, 120, NAVY, 10, 0, 360, rot);
  }
  // body + belly
  p.ell(300, 770, 128, 205, NAVY, 12);
  p.ell(300, 805, 92, 160, BELLY, 0);
  p.ell(300, 805, 92, 160, null, 6);
  // head
  p.ell(300, 552, 96, 92, NAVY, 12);
  for (const s of [-1, 1]) p.ell(300 + s * 78, 600, 22, 34, GOLD, 0, 0, 360, s * -20);
  p.ell(300, 585, 62, 52, BELLY, 0);
  // eyes
  for (const s of [-1, 1]) {
    const ex = 300 + s * 30 + lk * 10, ey = 560;
    if (bl >= 0.9) p.stroke([[ex - 13, ey], [ex + 13, ey]], 7);
    else { p.ell(ex, ey, 15, 17 * (1 - bl * 0.6), "#ffffff", 6); p.dot(ex + lk * 5, ey + 2, 7); }
  }
  // beak
  p.poly([[284, 582], [316, 582], [300, 612]], ORANGE, 7);
};

/** a giant curling ocean wave on a 1000 x 800 canvas; t 0..1 grows it from a swell to a full curl */
export const fxWave = (p: Pen, t: number) => {
  const h = 160 + 560 * t, b = 800;
  const pts: P2[] = [
    [0, b], [0, b - 0.32 * h], [260, b - 0.55 * h], [500, b - 0.86 * h], [660, b - h], [800, b - h + 50],
    [880, b - h + 150], [840, b - h + 210], [770, b - h + 150], [720, b - h + 170], [740, b - 0.5 * h], [1000, b - 0.28 * h], [1000, b],
  ];
  p.poly(pts, "#3f8fd0", 12);
  p.poly([[0, b], [0, b - 0.2 * h], [300, b - 0.35 * h], [560, b - 0.55 * h], [700, b - 0.45 * h], [1000, b - 0.16 * h], [1000, b]], "#2f72b4", 0);
  // foam along the crest and the curl
  p.line([[420, b - 0.78 * h], [560, b - 0.93 * h], [660, b - h + 4], [790, b - h + 56], [868, b - h + 150]], "#ffffff", 22, false);
  for (let i = 0; i < 14; i++) {
    const a = rad(200 + i * 11), d = 90 + 40 * ((i * 37) % 5), r = 10 + (i % 3) * 7;
    p.ell(720 + d * Math.cos(a), b - h + 40 + d * Math.sin(a) * 0.6, r, r, "#ffffff", 5);
  }
  for (let k = 0; k < 4; k++) p.stroke([[80 + 220 * k, b - 0.18 * h - 30 * k], [180 + 220 * k, b - 0.24 * h - 30 * k]], 7, "rgba(255,255,255,0.8)");
};

/** a curved spin arrow (the Earth's turning, west to east) on a 600 x 300 canvas */
export const fxArrow = (p: Pen) => {
  p.arc(300, 120, 250, 95, 20, 160, 34, "#2a1f2c");
  p.arc(300, 120, 250, 95, 20, 160, 22, "#ffd84a");
  const a = rad(20), x = 300 + 250 * Math.cos(a), y = 120 + 95 * Math.sin(a);
  p.poly([[x + 52, y - 30], [x - 30, y + 46], [x - 26, y - 44]], "#ffd84a", 9);
};

/** the sonic boom: a white cone of rings opening backwards, on a 600 x 600 canvas; t 0..1 */
export const fxBoomRing = (p: Pen, t: number) => {
  for (let k = 0; k < 3; k++) {
    const u = Math.min(1, t + k * 0.18), r = 60 + 230 * u, a = Math.max(0, 1 - u) * 0.95;
    p.arc(300 + 120 * u, 300, r * 0.55, r, 0, 360, 18 - 4 * k, `rgba(255,255,255,${a.toFixed(3)})`);
  }
};

/** the Moon's face (eyes and mouth only, drawn over the grey sphere) on a 400 x 400 canvas; smug 0..1 */
export const fxMoonFace = (p: Pen, smug: number, blink = 0) => {
  for (const s of [-1, 1]) {
    const ex = 200 + s * 62, ey = 170;
    if (blink >= 0.9) p.stroke([[ex - 22, ey], [ex + 22, ey]], 10);
    else {
      const ry = 30 * (1 - 0.5 * smug), cy = ey + 12 * smug;
      p.ell(ex, cy, 26, ry, "#ffffff", 9);
      p.dot(ex + 6, cy + 4 * (1 - smug) + 3, 12);
      p.stroke([[ex - 30, cy - ry], [ex + 30, cy - ry]], 9);
    }
    p.stroke([[ex - 30, ey - 58 + 10 * smug * s], [ex + 30, ey - 58 - 10 * smug * s]], 10);
  }
  // mouth: flat line to a lopsided smirk
  const m = smug;
  p.stroke([[130, 275 - 4 * m], [200, 282 + 6 * m], [270, 262 - 24 * m]], 11);
};

/** a strong gust: long wavy white streaks with curls, on a 900 x 300 canvas; ph animates */
export const fxGust = (p: Pen, ph: number) => {
  for (let k = 0; k < 4; k++) {
    const y = 50 + 62 * k, o = ((ph + k * 0.27) % 1) * 120, pts: P2[] = [];
    for (let i = 0; i <= 12; i++) { const x = 40 + o + i * 60; pts.push([x, y + 12 * Math.sin(i * 0.9 + ph * 6 + k)]); }
    p.stroke(pts, 9, "rgba(255,255,255,0.9)");
    if (k % 2 === 0) p.arc(pts[12][0] - 10, y - 22, 24, 24, 90, 360, 8, "rgba(255,255,255,0.9)");
  }
};
