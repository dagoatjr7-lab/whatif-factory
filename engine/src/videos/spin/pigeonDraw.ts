// "Project Pigeon" drawings: the pigeon and the dog as lit character cards (600 x 1000 design canvas, feet on y = 975),
// plus the effect cards. All text-free: the screens show a ship silhouette, the money is plain sacks, files carry
// sketches and a red stamp ring, no words or numerals anywhere.
import { Pen, INK, mul } from "./toon";

type P2 = [number, number];
const TAU = Math.PI * 2;
const GREY = "#9aa3b4", GREY_D = "#5f6676", WING = "#868fa0", NECK_G = "#5fa07a", NECK_P = "#8a6aa8", BEAK = "#e8b04a", LEG = "#e2737a";
const ellPts = (cx: number, cy: number, rx: number, ry: number, rot = 0, n = 48): P2[] => {
  const pts: P2[] = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a); pts.push([cx + x * c - y * s, cy + x * s + y * c]); }
  return pts;
};
const fillInk = (p: Pen, pts: P2[], light: number, R: number, base: string, dark: string, ol = 9) => { p.shadedFill(pts, base, dark, light, R, 0.32); p.poly(pts, null, ol); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type BirdFace = "neutral" | "happy" | "proud" | "dumb" | "look" | "shock" | "wink" | "focus";
export type PigeonOpts = { peck?: number; wing?: number; blink?: number; light?: number; face?: BirdFace; helmet?: boolean; salute?: boolean };

/** eye + expression for a bird/dog head at (ex, ey), size s */
const birdEye = (p: Pen, ex: number, ey: number, face: BirdFace, lid: number, s = 1) => {
  if (face === "happy" || face === "proud" || lid > 0.7 || face === "wink") p.arc(ex, ey + 4 * s, 14 * s, 10 * s, 200, 340, 7 * s);
  else if (face === "shock") { p.ell(ex, ey, 17 * s, 20 * s, "#ffffff", 5 * s); p.dot(ex, ey + 2 * s, 6 * s); }
  else if (face === "dumb") { p.ell(ex, ey, 15 * s, 17 * s, "#ffffff", 5 * s); p.dot(ex - 5 * s, ey - 5 * s, 5 * s); }
  else if (face === "look") { p.ell(ex, ey, 15 * s, 17 * s, "#ffffff", 5 * s); p.dot(ex + 6 * s, ey, 6 * s); }
  else if (face === "focus") { p.ell(ex, ey, 15 * s, 12 * s, "#ffffff", 5 * s); p.dot(ex + 5 * s, ey + 1 * s, 6 * s); p.stroke([[ex - 16 * s, ey - 18 * s], [ex + 14 * s, ey - 12 * s]], 6 * s); }
  else { p.ell(ex, ey, 14 * s, 16 * s, "#f3a43a", 4 * s); p.dot(ex + 2 * s, ey, 6 * s); }
};
const helmetOn = (p: Pen, hx: number, hy: number, r: number) => {
  p.ell(hx, hy - r * 0.35, r * 1.05, r * 0.75, "#5d6a3a", 7, 180, 360);
  p.stroke([[hx - r * 1.15, hy - r * 0.35], [hx + r * 1.15, hy - r * 0.35]], 12, "#4a5530");
  p.stroke([[hx - r * 1.15, hy - r * 0.35], [hx + r * 1.15, hy - r * 0.35]], 4, INK);
};

/** a pigeon standing, side view facing right; peck 0 (head up) .. 1 (beak forward-down); wing 0 folded .. 1 raised */
export const pigeonSide = (p: Pen, o: PigeonOpts = {}) => {
  const L = o.light ?? -2.4, pk = o.peck ?? 0, wg = o.salute ? 1 : (o.wing ?? 0), face = o.face ?? "neutral";
  // legs
  for (const x of [270, 320]) { p.line([[x, 880], [x - 4, 962]], LEG, 12); p.stroke([[x - 30, 968], [x + 26, 968]], 9, LEG); p.stroke([[x - 30, 968], [x + 26, 968]], 3, INK); }
  // tail
  p.poly([[160, 770], [40, 815], [48, 860], [170, 845]], GREY_D, 8);
  p.stroke([[52, 828], [60, 852]], 8, "#2f3440");
  // body
  fillInk(p, ellPts(290, 810, 165, 100, -0.08), L, 170, GREY, GREY_D);
  // head position: up and back (0) .. forward and down (1)
  const hx = lerp(420, 505, pk), hy = lerp(640, 770, pk);
  // neck with the green / purple sheen
  const neck: P2[] = [[350, 760], [hx - 50, hy + 30], [hx + 20, hy + 40], [440, 820]];
  p.shadedFill(neck, NECK_G, NECK_P, L, 120, 0.3); p.poly(neck, null, 8);
  // head
  fillInk(p, ellPts(hx, hy, 62, 56), L, 62, GREY, GREY_D, 8);
  const ang = lerp(0.1, 0.6, pk), c = Math.cos(ang), s = Math.sin(ang);
  const bp = (x: number, y: number): P2 => [hx + x * c - y * s, hy + x * s + y * c];
  p.poly([bp(48, -8), bp(108, 10), bp(50, 22)], BEAK, 6);
  p.ell(bp(55, -6)[0], bp(55, -6)[1], 12, 8, "#f4f1ea", 4);
  const lid = o.blink ?? 0;
  birdEye(p, hx + 12, hy - 12, face, lid);
  if (face === "happy" || face === "proud" || face === "wink") p.arc(bp(70, 18)[0] - 4, bp(70, 18)[1] + 6, 16, 8, 20, 150, 5);
  if (o.helmet) helmetOn(p, hx - 4, hy - 30, 58);
  // wing: folded along the body, or raised (a vote / a salute up to the brow)
  const wx = lerp(255, o.salute ? 360 : 300, wg), wy = lerp(800, o.salute ? 640 : 610, wg), wr = lerp(-0.12, o.salute ? -0.9 : -1.35, wg);
  const wpts = ellPts(wx, wy, 130, 62, wr);
  fillInk(p, wpts, L, 130, WING, GREY_D, 8);
  for (const k of [-1, 1]) { const ox = 30 * k; p.stroke([[wx + ox * Math.cos(wr) - 30 * Math.sin(wr), wy + ox * Math.sin(wr) + 30 * Math.cos(wr)], [wx + ox * Math.cos(wr) + 18 * Math.sin(wr), wy + ox * Math.sin(wr) - 18 * Math.cos(wr)]], 10, "#2f3440"); }
};

export type DogOpts = { sit?: number; wag?: number; blink?: number; light?: number; face?: BirdFace; mouth?: boolean };
const DOG = "#d9a05a", DOG_D = "#a8703a", EAR = "#7a4a2a";
/** a dog, side view facing right; sit 0 standing .. 1 sitting */
export const dogSide = (p: Pen, o: DogOpts = {}) => {
  const L = o.light ?? -2.4, st = o.sit ?? 0, face = o.face ?? "happy", wag = o.wag ?? 0;
  const hy = lerp(620, 560, st), hx = lerp(470, 440, st);
  // tail
  const tb: P2 = [lerp(140, 170, st), lerp(720, 900, st)];
  p.line([tb, [tb[0] - 70, tb[1] - 90 + 30 * wag], [tb[0] - 60 - 30 * wag, tb[1] - 150]], DOG_D, 26);
  // far legs
  if (st < 0.5) for (const x of [190, 400]) p.line([[x, 780], [x + 4, 960]], DOG_D, 34);
  // body
  const bodyRot = lerp(0, -0.55, st), bx = lerp(300, 290, st), by = lerp(760, 820, st);
  fillInk(p, ellPts(bx, by, 175, 82, bodyRot), L, 175, DOG, DOG_D);
  // near legs
  if (st < 0.5) { p.line([[220, 800], [214, 962]], DOG, 38); p.line([[410, 800], [416, 962]], DOG, 38); }
  else { fillInk(p, ellPts(200, 905, 95, 60), L, 95, DOG, DOG_D, 8); p.line([[180, 950], [270, 962]], DOG, 34); p.line([[400, 790], [404, 962]], DOG, 38); }
  for (const x of st < 0.5 ? [214, 416] : [270, 404]) p.ell(x + 6, 962, 26, 12, DOG_D, 6);
  // collar + head
  p.stroke([[hx - 50, hy + 70], [hx + 10, hy + 95]], 20, "#d9342b");
  fillInk(p, ellPts(hx, hy, 78, 72), L, 78, DOG, DOG_D, 9);
  fillInk(p, ellPts(hx + 70, hy + 30, 55, 36), L, 55, "#ecc28a", DOG_D, 8);
  p.dot(hx + 120, hy + 16, 14);
  p.ell(hx - 30, hy + 10, 30, 62, EAR, 8, 0, 360, 0.25);
  birdEye(p, hx + 26, hy - 20, face, o.blink ?? 0, 1.1);
  if (o.mouth) { p.ell(hx + 92, hy + 58, 26, 16, "#6a2a3a", 5); p.ell(hx + 92, hy + 66, 14, 8, "#e2737a", 0); }
  else p.arc(hx + 85, hy + 50, 24, 10, 20, 160, 6);
};

// ---------------- effect cards ----------------
const bubbleBase = (p: Pen) => { p.ell(250, 190, 220, 165, "#ffffff", 9); p.ell(120, 380, 26, 20, "#ffffff", 7); p.ell(80, 420, 14, 11, "#ffffff", 6); };
const shipShape = (p: Pen, cx: number, cy: number, s: number, col = "#2f3440") => {
  p.poly([[cx - 90 * s, cy], [cx + 90 * s, cy], [cx + 70 * s, cy + 30 * s], [cx - 75 * s, cy + 30 * s]], col, 0);
  p.poly([[cx - 30 * s, cy - 34 * s], [cx + 30 * s, cy - 34 * s], [cx + 30 * s, cy], [cx - 30 * s, cy]], col, 0);
  p.poly([[cx - 10 * s, cy - 62 * s], [cx + 6 * s, cy - 62 * s], [cx + 6 * s, cy - 34 * s], [cx - 10 * s, cy - 34 * s]], col, 0);
};
/** the guidance screen: green glow, a ship silhouette offset by dx (-1..1), cross-hair in the middle; 300 x 260 */
export const fxScreen = (p: Pen, dx: number, pecks = 0) => {
  p.poly([[8, 8], [292, 8], [292, 252], [8, 252]], "#3a3f4a", 10);
  p.poly([[30, 30], [270, 30], [270, 230], [30, 230]], "#9fd8a8", 6);
  shipShape(p, 150 + 95 * dx, 150, 0.8, "#2f5a3a");
  p.arc(150, 130, 34, 34, 0, 360, 5, "#2f5a3a"); p.stroke([[150, 86], [150, 174]], 4, "#2f5a3a"); p.stroke([[106, 130], [194, 130]], 4, "#2f5a3a");
  for (let k = 0; k < pecks; k++) p.dot(150 + 95 * dx + 18 * Math.sin(k * 2.3), 140 + 10 * Math.cos(k * 1.7), 6, "#f4f1ea");
};
/** a picture of a ship on a little stand, for the lab table; 400 x 300 */
export const fxShipPic = (p: Pen, pecks = 0) => {
  p.poly([[20, 20], [380, 20], [380, 280], [20, 280]], "#fbf7ee", 10);
  p.poly([[40, 190], [360, 190], [360, 260], [40, 260]], "#7ab8d8", 0);
  shipShape(p, 200, 170, 1.2, "#5a6070");
  for (let k = 0; k < pecks; k++) p.dot(200 + 30 * Math.sin(k * 2.3), 140 + 18 * Math.cos(k * 1.7), 9, "#d9342b");
};
/** three pigeon heads looking out of a round nose window; 400 x 400 */
export const fxPorthole = (p: Pen, t: number, cheer = false) => {
  p.ell(200, 200, 190, 190, "#7a8490", 12);
  p.ell(200, 200, 150, 150, "#cfe6f0", 9);
  for (let k = 0; k < 3; k++) {
    const x = 110 + 90 * k, y = 230 + (cheer ? -22 * Math.abs(Math.sin(t * 0.5 + k)) : 8 * Math.sin(t * 0.4 + k * 2));
    p.ell(x, y, 40, 38, GREY, 7);
    p.poly([[x + 30, y], [x + 64, y + 10], [x + 30, y + 18]], BEAK, 5);
    if (cheer) p.arc(x + 4, y - 8, 10, 8, 200, 340, 5); else { p.ell(x + 6, y - 8, 10, 12, "#ffffff", 4); p.dot(x + 10, y - 7, 4); }
    p.stroke([[x - 36, y + 36], [x + 36, y + 36]], 14, NECK_G);
  }
  p.arc(200, 200, 150, 150, 200, 260, 10, "#ffffff");
};
/** a light-bulb idea with rays; 300 x 400 */
export const fxBulb = (p: Pen, t: number) => {
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, r0 = 115, r1 = 140 + 10 * Math.sin(t * 0.6 + k); p.stroke([[150 + r0 * Math.cos(a), 150 + r0 * Math.sin(a)], [150 + r1 * Math.cos(a), 150 + r1 * Math.sin(a)]], 10, "#f3c64a"); }
  p.ell(150, 150, 85, 90, "#fff2a0", 9);
  p.poly([[110, 225], [190, 225], [180, 290], [120, 290]], "#9aa0aa", 8);
  p.stroke([[120, 255], [180, 255]], 6);
  p.arc(130, 130, 40, 44, 200, 260, 10, "#ffffff");
};
/** a pinch of seed grains (a reward), 200 x 140 */
export const fxSeed = (p: Pen) => { for (let k = 0; k < 9; k++) { const x = 40 + 120 * ((k * 0.37) % 1), y = 50 + 60 * ((k * 0.61) % 1); p.ell(x, y, 14, 9, "#e8c26a", 4, 0, 360, k); } };
/** a money sack tied at the neck, with a coin; 300 x 340 */
export const fxBag = (p: Pen) => {
  p.ell(150, 220, 120, 110, "#c9a86a", 9);
  p.poly([[110, 120], [190, 120], [205, 70], [95, 70]], "#c9a86a", 8);
  p.stroke([[100, 120], [200, 120]], 14, "#6a4a2a");
  p.ell(150, 230, 46, 46, "#f3c64a", 7); p.ell(150, 230, 30, 30, null, 5);
};
/** a project file with a sketch of the bomb and a pigeon; stamped = big red cancel ring; 500 x 380 */
export const fxFile = (p: Pen, stamped: number) => {
  p.poly([[20, 40], [200, 40], [220, 20], [480, 20], [480, 360], [20, 360]], "#e8c87a", 9);
  p.poly([[50, 70], [450, 70], [450, 330], [50, 330]], "#fbf7ee", 5);
  p.ell(200, 200, 130, 40, "#cfd8dc", 6); p.poly([[70, 200], [100, 170], [100, 230]], "#cfd8dc", 6);
  p.ell(170, 200, 22, 20, GREY, 5); p.poly([[188, 198], [206, 204], [188, 208]], BEAK, 3);
  for (let k = 0; k < 5; k++) p.stroke([[350, 110 + 40 * k], [430 - (k % 2) * 30, 110 + 40 * k]], 6, "#8a8a90");
  if (stamped > 0) {
    const s = 0.6 + 0.4 * Math.min(1, stamped);
    p.arc(250, 195, 150 * s, 120 * s, 0, 360, 18, "#d9342b");
    p.stroke([[250 - 95 * s, 195 - 75 * s], [250 + 95 * s, 195 + 75 * s]], 20, "#d9342b");
    p.stroke([[250 + 95 * s, 195 - 75 * s], [250 - 95 * s, 195 + 75 * s]], 20, "#d9342b");
  }
};
/** a flying bird silhouette (the flock beside the train); flap 0..1; 200 x 120 */
export const fxBird = (p: Pen, flap: number) => {
  const w = lerp(-50, 40, flap);
  p.ell(100, 70, 34, 16, "#4a5060", 5);
  p.poly([[80, 66], [30, 66 + w], [70, 76]], "#4a5060", 5);
  p.poly([[120, 66], [170, 66 + w], [130, 76]], "#4a5060", 5);
  p.ell(132, 62, 12, 11, "#4a5060", 4);
};
/** a dog biscuit, 200 x 100 */
export const fxTreat = (p: Pen) => {
  for (const x of [40, 160]) for (const y of [30, 70]) p.ell(x, y, 26, 24, "#d9a05a", 6);
  p.poly([[40, 34], [160, 34], [160, 66], [40, 66]], "#d9a05a", 0); p.stroke([[40, 34], [160, 34]], 6); p.stroke([[40, 66], [160, 66]], 6);
};
/** laughter marks beside a face, 300 x 300 */
export const fxHaha = (p: Pen, t: number) => { for (let k = 0; k < 3; k++) { const y = 70 + 75 * k + 8 * Math.sin(t * 0.8 + k); p.arc(150, y, 70, 26, 20, 160, 12, "#f3c64a"); p.arc(150, y, 70, 26, 20, 160, 4, INK); } };
/** a cage of a pigeon loft, 500 x 400 (front grid) */
export const fxThought = (p: Pen) => { bubbleBase(p); shipShape(p, 250, 210, 1.2, "#3f6fb5"); };
export { mul };
