// "Clever Hans" drawings: the horse as a lit character card (600 x 1000 design canvas, hooves on y = 975, placed at
// ~1.9 scale), side (standing, tapping the right fore hoof) and front (faces), plus the effect cards. All text-free:
// sums are dots, the clock has no numerals, letters are blank tiles.
import { Pen, INK, mul } from "./toon";

type P2 = [number, number];
const TAU = Math.PI * 2;
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const COAT = "#c07a42", COAT_D = "#86502a", MANE = "#3a2418", MUZ = "#e2b48a", HOOF = "#3a2a22";
const ellPts = (cx: number, cy: number, rx: number, ry: number, rot = 0, n = 56): P2[] => {
  const pts: P2[] = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a); pts.push([cx + x * c - y * s, cy + x * s + y * c]); }
  return pts;
};
const fillInk = (p: Pen, pts: P2[], light: number, R: number, base = COAT, dark = COAT_D, ol = 9) => { p.shadedFill(pts, base, dark, light, R, 0.32); p.poly(pts, null, ol); };
const halo = (p: Pen, x: number, y: number, r = 90) => { p.arc(x, y, r, r * 0.24, 0, 360, 18, "#ffd84a"); p.arc(x, y, r, r * 0.24, 0, 360, 5, INK); };
const gradCap = (p: Pen, x: number, y: number, s = 1) => {
  p.poly([[x - 90 * s, y], [x, y - 40 * s], [x + 90 * s, y], [x, y + 40 * s]], "#1f1f28", 7);
  p.poly([[x - 45 * s, y + 18 * s], [x + 45 * s, y + 18 * s], [x + 40 * s, y + 60 * s], [x - 40 * s, y + 60 * s]], "#1f1f28", 7);
  p.stroke([[x, y], [x + 70 * s, y + 20 * s], [x + 74 * s, y + 70 * s]], 6, "#f3c64a");
};

export type HorseFace = "happy" | "proud" | "dumb" | "angel" | "wink" | "look" | "shock" | "neutral";
export type HorseOpts = { tap?: number; blink?: number; light?: number; face?: HorseFace; cap?: boolean };

/** side view facing right; tap 0 (hoof down) .. 1 (right fore hoof raised) */
export const horseSide = (p: Pen, o: HorseOpts = {}) => {
  const L = o.light ?? -2.4, tap = o.tap ?? 0, face = o.face ?? "neutral";
  // tail
  p.line([[118, 640], [80, 720], [74, 830]], MANE, 34);
  // far legs (darker)
  const dk = mul(COAT_D, [0.85, 0.85, 0.85]);
  for (const x of [170, 420]) { p.line([[x, 720], [x - 6, 940]], dk, 40); p.ell(x - 6, 952, 26, 16, HOOF, 6); }
  // body
  fillInk(p, ellPts(290, 680, 200, 100), L, 200);
  // near legs; the right fore taps
  p.line([[200, 730], [196, 940]], COAT_D, 44); p.ell(196, 953, 28, 16, HOOF, 6);
  const knee: P2 = [462 + 20 * tap, 850 - 70 * tap], hoof: P2 = [470 + 60 * tap, 948 - 110 * tap];
  p.line([[448, 730], knee, hoof], COAT_D, 44); p.ell(hoof[0], hoof[1] + 5, 28, 16, HOOF, 6);
  // neck + head
  const neck: P2[] = [[390, 640], [440, 520], [470, 430], [540, 420], [530, 520], [480, 660]];
  p.shadedFill(neck, COAT, COAT_D, L, 150, 0.3); p.poly(neck, null, 9);
  const head = ellPts(545, 470, 95, 46, 0.95);
  fillInk(p, head, L, 100);
  p.ell(585, 535, 36, 30, MUZ, 7); p.dot(596, 528, 5);
  p.poly([[470, 425], [476, 360], [508, 418]], COAT_D, 7); // ear
  p.poly([[440, 470], [455, 420], [500, 400], [520, 425], [470, 520], [430, 620], [400, 640]], MANE, 0); // mane
  // eye + mouth
  const lid = o.blink ?? 0, ex = 530, ey = 445;
  if (face === "angel" || face === "happy" || face === "proud" || lid > 0.7 || face === "wink") p.arc(ex, ey + 4, 13, 10, 200, 340, 7);
  else if (face === "shock") { p.ell(ex, ey, 16, 19, "#ffffff", 5); p.dot(ex, ey + 2, 6); }
  else if (face === "dumb") { p.ell(ex, ey, 13, 15, "#ffffff", 5); p.dot(ex + 4, ey - 4, 5); }
  else if (face === "look") { p.ell(ex, ey, 14, 16, "#ffffff", 5); p.dot(ex + 6, ey, 6); }
  else p.ell(ex, ey, 9, 12, INK, 0);
  if (face === "happy" || face === "proud" || face === "wink" || face === "angel") p.arc(578, 556, 22, 10, 10, 150, 6);
  else if (face === "dumb") { p.stroke([[560, 560], [600, 558]], 6); p.line([[590, 560], [598, 585]], "#e2737a", 10, false); }
  if (face === "angel") halo(p, 520, 360, 70);
  if (o.cap) gradCap(p, 505, 360, 0.8);
};

/** front view (head and chest), for close-ups */
export const horseFront = (p: Pen, face: HorseFace, o: { blink?: number; light?: number; cap?: boolean; glasses?: boolean } = {}) => {
  const L = o.light ?? -2.4, cx = 300;
  for (const d of [-1, 1]) { p.line([[cx + 80 * d, 860], [cx + 86 * d, 945]], COAT_D, 50); p.ell(cx + 86 * d, 955, 34, 18, HOOF, 6); }
  fillInk(p, ellPts(cx, 790, 175, 140), L, 175);
  for (const d of [-1, 1]) p.poly([[cx + 60 * d, 250], [cx + 110 * d, 140], [cx + 120 * d, 260]], COAT_D, 8);
  const head = ellPts(cx, 440, 120, 200);
  fillInk(p, head, L, 200);
  p.poly([[cx - 50, 250], [cx - 10, 215], [cx + 40, 230], [cx + 30, 300], [cx - 20, 290]], MANE, 0);
  p.ell(cx, 575, 95, 70, MUZ, 8);
  for (const d of [-1, 1]) p.ell(cx + 36 * d, 570, 11, 16, "#8a4a3a", 0);
  const lid = o.blink ?? 0, ey = 380;
  for (const d of [-1, 1]) {
    const ex = cx + 72 * d;
    if (face === "angel" || face === "happy" || face === "proud" || lid > 0.7 || (face === "wink" && d > 0)) p.arc(ex, ey + 6, 18, 13, 200, 340, 8);
    else if (face === "shock") { p.ell(ex, ey, 24, 28, "#ffffff", 6); p.dot(ex, ey + 2, 9); }
    else if (face === "dumb") { p.ell(ex, ey, 22, 26, "#ffffff", 6); p.dot(ex + 10 * d, ey - 6, 8); }
    else if (face === "look") { p.ell(ex, ey, 22, 26, "#ffffff", 6); p.dot(ex + 8, ey + 4, 9); }
    else p.ell(ex, ey, 12, 16, INK, 0);
  }
  if (face === "dumb") { p.arc(cx, 618, 40, 14, 20, 160, 7); p.line([[cx + 20, 628], [cx + 28, 670]], "#e2737a", 16, false); }
  else if (face === "shock") p.ell(cx, 625, 22, 18, "#6a2a3a", 6);
  else if (face === "neutral" || face === "look") p.stroke([[cx - 30, 620], [cx + 30, 620]], 7);
  else p.arc(cx, 612, 46, 18, 20, 160, 8);
  if (o.glasses) for (const d of [-1, 1]) { p.arc(cx + 72 * d, ey, 40, 36, 0, 360, 7); p.stroke([[cx - 32, ey - 4], [cx + 32, ey - 4]], 6); }
  if (face === "angel") halo(p, cx, 150, 110);
  if (o.cap) gradCap(p, cx, 210, 1.3);
};

// ---------------- effect cards ----------------
/** chalkboard slate: n1 dots, a plus, n2 dots (a sum without numerals); 500 x 340 */
export const fxSum = (p: Pen, n1: number, n2: number) => {
  p.poly([[10, 10], [490, 10], [490, 330], [10, 330]], "#2f4a3a", 12);
  const dots = (x0: number, n: number) => { for (let k = 0; k < n; k++) p.dot(x0 + (k % 2) * 46, 120 + Math.floor(k / 2) * 46, 17, "#f4f1ea"); };
  dots(70, n1); p.stroke([[220, 170], [280, 170]], 12, "#f4f1ea"); p.stroke([[250, 140], [250, 200]], 12, "#f4f1ea"); dots(340, n2);
};
/** a hoof-count tally: n chalk strokes; 400 x 200 */
export const fxTally = (p: Pen, n: number) => { for (let k = 0; k < n; k++) p.stroke([[50 + 62 * k, 40], [40 + 62 * k, 160]], 16, "#f4f1ea"); };
/** a clock face (ticks, two hands, no numerals) in a bubble; 500 x 440 */
export const fxClock = (p: Pen, t: number) => {
  bubbleBase(p);
  p.ell(250, 190, 120, 120, "#fbf7ee", 8);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; p.stroke([[250 + 100 * Math.cos(a), 190 + 100 * Math.sin(a)], [250 + 112 * Math.cos(a), 190 + 112 * Math.sin(a)]], 6); }
  p.stroke([[250, 190], [250 + 60 * Math.cos(t * 0.3 - 1.57), 190 + 60 * Math.sin(t * 0.3 - 1.57)]], 12);
  p.stroke([[250, 190], [250 + 90 * Math.cos(t * 3.6 - 1.57), 190 + 90 * Math.sin(t * 3.6 - 1.57)]], 7);
};
const bubbleBase = (p: Pen) => { p.ell(250, 190, 220, 165, "#ffffff", 9); p.ell(120, 380, 26, 20, "#ffffff", 7); p.ell(80, 420, 14, 11, "#ffffff", 6); };
/** blank letter tiles being arranged (spelling, no letters); 500 x 440 */
export const fxTiles = (p: Pen, k: number) => {
  bubbleBase(p);
  for (let i = 0; i < 5; i++) { const x = 95 + 64 * i, y = 190 + (i === k % 5 ? -24 : 0); p.poly([[x - 28, y - 30], [x + 28, y - 30], [x + 28, y + 30], [x - 28, y + 30]], ["#e2453c", "#f3c64a", "#3f6fb5", "#3fae6a", "#e88a3a"][i], 6); p.ell(x, y, 12, 14, "#ffffff", 0); }
};
/** a newspaper with a horse picture and grey lines (no words); 500 x 360 */
export const fxPaper = (p: Pen) => {
  p.poly([[20, 20], [480, 20], [480, 340], [20, 340]], "#f1ebdc", 9);
  p.poly([[40, 40], [460, 40], [460, 80], [40, 80]], "#3a3a44", 0);
  p.poly([[40, 100], [240, 100], [240, 300], [40, 300]], "#cfd8dc", 6);
  p.ell(150, 210, 70, 36, COAT, 5); p.ell(205, 168, 30, 18, COAT, 5); for (const x of [105, 125, 170, 190]) p.stroke([[x, 240], [x, 285]], 9, COAT_D);
  for (let k = 0; k < 8; k++) p.stroke([[265, 110 + 25 * k], [450 - (k % 3) * 30, 110 + 25 * k]], 7, "#8a8a90");
};
/** a question bubble (a drawn question-mark hook), 500 x 440 */
export const fxQuestion = (p: Pen) => {
  bubbleBase(p);
  p.arc(250, 140, 55, 50, 180, 400, 26, "#3f6fb5"); p.stroke([[285, 180], [250, 215], [250, 240]], 26, "#3f6fb5"); p.dot(250, 290, 18, "#3f6fb5");
};
/** a big red cross, 300 x 300 */
export const fxX = (p: Pen) => { p.stroke([[40, 40], [260, 260]], 46, INK); p.stroke([[260, 40], [40, 260]], 46, INK); p.stroke([[40, 40], [260, 260]], 30, "#d9342b"); p.stroke([[260, 40], [40, 260]], 30, "#d9342b"); };
/** a green tick, 300 x 300 */
export const fxTick = (p: Pen) => { p.stroke([[40, 160], [120, 240], [260, 60]], 46, INK); p.stroke([[40, 160], [120, 240], [260, 60]], 30, "#3fae4a"); };
/** a thought bubble with a carrot and hay (what Hans was really thinking about), 500 x 440 */
export const fxCarrot = (p: Pen) => {
  bubbleBase(p);
  p.poly([[170, 120], [340, 200], [190, 160]], "#f08a2c", 7);
  for (let k = 0; k < 3; k++) p.line([[175, 135], [130 - 10 * k, 90 + 20 * k]], "#4fae4a", 12);
  for (let k = 0; k < 9; k++) p.stroke([[180 + 18 * k, 300], [200 + 14 * k + 10 * hh(k, 2), 230]], 7, "#d9b84a");
};
/** tension squiggles (person asking gets tense), 400 x 300 */
export const fxTense = (p: Pen, t: number) => { for (let k = 0; k < 3; k++) { const y = 70 + 70 * k, a = 10 + 6 * Math.sin(t * 9 + k); p.stroke([[40, y], [100, y - a], [160, y + a], [220, y - a], [280, y + a], [340, y]], 10, "#d9342b"); } };
/** relief sparkle (relaxed), 300 x 300 */
export const fxSigh = (p: Pen, t: number) => { for (let k = 0; k < 3; k++) { const r = 30 + 40 * k + 30 * t; p.arc(150, 150, r, r * 0.6, 200, 340, 8, "#8ac9e8"); } };
/** eyebrows-up marks for the teacher, 300 x 200 */
export const fxBrows = (p: Pen) => { for (const d of [-1, 1]) p.stroke([[150 + 40 * d, 120], [150 + 90 * d, 70]], 12); };
/** a lab clipboard, 240 x 320 */
export const fxClip = (p: Pen) => { p.poly([[20, 30], [220, 30], [220, 310], [20, 310]], "#b5895a", 8); p.poly([[40, 60], [200, 60], [200, 290], [40, 290]], "#fbf7ee", 5); p.poly([[85, 15], [155, 15], [155, 50], [85, 50]], "#9aa0aa", 5); for (let k = 0; k < 6; k++) p.stroke([[60, 95 + 32 * k], [180 - (k % 2) * 30, 95 + 32 * k]], 6, "#8a8a90"); };
