// Emus as lit character cards (600 x 1000 design canvas, feet on y = 975, same as people): side view facing right
// (stand / walk / run / eat) and front view (close-ups: smug, chewing, shocked, wearing a slouch hat). Shaggy brown
// body with a ragged fringe, blue-grey bare neck, small dark head, long grey legs that bend backward.
import { Pen, INK, mul } from "./toon";

type P2 = [number, number];
const TAU = Math.PI * 2;
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const FEATHER = "#6b5441", FEATHER_D = "#4b3a2d", FEATHER_L = "#8f7458", NECK = "#7d97b8", NECK_D = "#5d7699", HEAD = "#3f3a46";
const LEG = "#8d8f96", BEAK = "#c9b28c", EYE = "#e0a640", HAT = "#8a7a56";

export type EmuMode = "stand" | "walk" | "run" | "eat";
export type EmuOpts = { mode: EmuMode; phase?: number; blink?: number; seed?: number; light?: number; hat?: boolean };
export type EmuFace = "smug" | "neutral" | "shock" | "chew" | "wink";

/** shaggy body outline: smooth back, ragged drooping fringe underneath */
const bodyPts = (cx: number, cy: number, rx: number, ry: number, seed: number, front = false): P2[] => {
  const pts: P2[] = [];
  const n = 64;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU, s = Math.sin(a);
    let r = 1;
    if (s > -0.1) { // lower half: fringe spikes that hang down
      const spike = k % 2 ? 0.16 + 0.1 * hh(k, seed) : -0.02;
      r += spike * Math.max(0, s + 0.1);
    } else r += 0.03 * (hh(k, seed + 1) - 0.5);
    let x = cx + rx * r * Math.cos(a), y = cy + ry * r * s;
    if (!front && Math.cos(a) < -0.6 && s < 0.3) { x -= 18 * (Math.cos(a) + 0.6) * -1; y -= 25 * (-Math.cos(a) - 0.6); } // fluffy rump tilts up
    pts.push([x, y]);
  }
  return pts;
};
const feathers = (p: Pen, cx: number, cy: number, rx: number, ry: number, seed: number) => {
  for (let k = 0; k < 22; k++) {
    const x = cx + (hh(k, seed + 2) - 0.5) * rx * 1.5, y = cy + (hh(k, seed + 3) - 0.35) * ry * 1.3, l = 26 + 30 * hh(k, seed + 4);
    p.stroke([[x, y], [x - 6, y + l * 0.5], [x - 2, y + l]], 6, k % 3 ? FEATHER_D : FEATHER_L);
  }
};
const legPath = (hip: P2, foot: P2, bend: number): P2[] => {
  // knee (really the ankle) bends BACKWARD (toward -x)
  const mx = (hip[0] + foot[0]) / 2, my = (hip[1] + foot[1]) / 2;
  return [hip, [mx - bend, my], foot];
};
const toes = (p: Pen, x: number, y: number, dir: number) => {
  p.stroke([[x - 10 * dir, y], [x + 42 * dir, y + 2]], 12, LEG);
  p.stroke([[x, y], [x + 30 * dir, y - 8]], 10, LEG);
};

/** side view, facing right */
export const emuSide = (p: Pen, o: EmuOpts, face: EmuFace = "neutral") => {
  const ph = (o.phase ?? 0) * TAU, seed = o.seed ?? 1;
  const run = o.mode === "run", walk = o.mode === "walk", eat = o.mode === "eat";
  const bob = run ? 18 * Math.abs(Math.sin(ph)) : walk ? 8 * Math.abs(Math.sin(ph)) : 0;
  const bx = 270, by = (run ? 560 : 545) - bob, rx = 170, ry = 112;
  const tilt = run ? -0.1 : 0;
  const hip: P2 = [bx + 40, by + 70];
  // legs: far leg first (darker), then near leg after the body
  const stride = run ? 190 : walk ? 90 : 0, lift = run ? 120 : walk ? 50 : 0;
  const legAt = (off: number): { foot: P2; bend: number } => {
    const a = ph + off, fx = hip[0] + stride * Math.sin(a), fy = 975 - lift * Math.max(0, Math.cos(a));
    return { foot: [fx, fy], bend: 34 + (run ? 30 : 10) * Math.max(0, Math.cos(a)) };
  };
  const L1 = legAt(Math.PI), L2 = legAt(0);
  const leg = (L: { foot: P2; bend: number }, col: string) => {
    const pts = legPath(hip, L.foot, L.bend);
    p.line(pts, col, 20); toes(p, L.foot[0], L.foot[1], 1);
  };
  leg(L1, mul(LEG, [0.78, 0.78, 0.82]));
  // neck + head positions
  let neck: P2[], head: P2;
  if (eat) { head = [bx + 230, 925]; neck = [[bx + 120, by - 10], [bx + 210, by + 140], head]; }
  else if (run) { head = [bx + 260, 330 - bob]; neck = [[bx + 120, by - 40], [bx + 200, by - 160], head]; }
  else { const sw = walk ? 12 * Math.sin(ph * 2) : 0; head = [bx + 180 + sw, 245 - bob * 0.5]; neck = [[bx + 110, by - 50], [bx + 165 + sw * 0.5, by - 190], head]; }
  // body
  const bp = bodyPts(bx, by, rx, ry, seed).map(([x, y]) => [bx + (x - bx) * Math.cos(tilt) - (y - by) * Math.sin(tilt), by + (x - bx) * Math.sin(tilt) + (y - by) * Math.cos(tilt)] as P2);
  p.shadedFill(bp, FEATHER, FEATHER_D, o.light ?? -2.4, rx, 0.35);
  feathers(p, bx, by, rx, ry, seed);
  p.poly(bp, null, 11);
  // neck: feathered base, bare blue-grey upper neck
  p.line(neck, NECK, 40);
  p.stroke([neck[0], [(neck[0][0] + neck[1][0]) / 2, (neck[0][1] + neck[1][1]) / 2]], 62, FEATHER);
  p.stroke([[neck[0][0] + 10, neck[0][1] - 10], [neck[0][0] - 20, neck[0][1] + 30]], 40, FEATHER);
  leg(L2, LEG);
  // head
  const [hx, hy] = head, dirX = eat ? 0.25 : 1;
  p.ell(hx, hy, 40, 32, HEAD, 9);
  p.poly([[hx + 30 * dirX, hy - 6], [hx + 84 * dirX, hy + (eat ? 40 : 2)], [hx + 30 * dirX, hy + 12]], BEAK, 8);
  if (face === "chew") p.stroke([[hx + 60, hy + 4], [hx + 120, hy - 50]], 7, "#e0b84a");
  const lid = o.blink ?? 0, ex = hx + 6, ey = hy - 6;
  if (lid > 0.9) p.stroke([[ex - 11, ey], [ex + 11, ey]], 6);
  else {
    p.ell(ex, ey, 12, 12, EYE, 5);
    p.dot(ex + 3, ey, 5.5);
    if (face === "smug" || lid > 0.3) p.poly([[ex - 13, ey - 13], [ex + 13, ey - 13], [ex + 13, ey - 1], [ex - 13, ey - 1]], HEAD, 0);
    if (face === "smug") p.stroke([[ex - 13, ey - 1], [ex + 13, ey - 3]], 5);
  }
  if (o.hat) slouchHat(p, hx - 4, hy - 26, 0.8);
};

/** front view (close-ups) */
export const emuFront = (p: Pen, face: EmuFace, o: { blink?: number; hat?: boolean; seed?: number; light?: number; chew?: number; tilt?: number } = {}) => {
  const seed = o.seed ?? 3, bx = 300, by = 600, rx = 175, ry = 120;
  for (const s of [-1, 1]) { p.line([[bx + s * 40, by + 80], [bx + s * 56, 800], [bx + s * 44, 968]], LEG, 22); toes(p, bx + s * 44, 968, s); }
  const bp = bodyPts(bx, by, rx, ry, seed, true);
  p.shadedFill(bp, FEATHER, FEATHER_D, o.light ?? -2.4, rx, 0.35);
  feathers(p, bx, by, rx, ry, seed);
  p.poly(bp, null, 11);
  const t = o.tilt ?? 0, hx = bx + 18 * t, hy = 230;
  p.line([[bx, by - 70], [bx + 8 * t, 380], [hx, hy + 30]], NECK, 50);
  p.stroke([[bx, by - 90], [bx, by - 20]], 80, FEATHER);
  p.stroke([[bx - 30, by - 70], [bx + 30, by - 70]], 40, FEATHER);
  p.stroke([[bx + 6, 420], [bx + 10, 360]], 6, NECK_D);
  // head: wide, flat-topped
  p.ell(hx, hy, 58, 50, HEAD, 10);
  for (let k = 0; k < 6; k++) p.stroke([[hx - 30 + k * 12, hy - 44], [hx - 34 + k * 12, hy - 62 - 6 * hh(k, seed)]], 6, HEAD); // scruffy crown
  // beak: broad, toward the camera
  const ch = o.chew ?? 0;
  p.poly([[hx - 26, hy + 18], [hx + 26, hy + 18], [hx + 12, hy + 56 + 4 * ch], [hx - 12, hy + 56 + 4 * ch]], BEAK, 8);
  p.stroke([[hx - 20, hy + 34], [hx + 20, hy + 34 + 3 * ch]], 4, mul(BEAK, [0.6, 0.55, 0.5]));
  if (face === "chew") { p.stroke([[hx + 10, hy + 40], [hx + 96, hy + 6 - 10 * ch]], 7, "#e0b84a"); p.ell(hx + 100, hy + 2 - 10 * ch, 12, 22, "#e8c45a", 5, 0, 360, 40); }
  const lid = o.blink ?? 0;
  for (const s of [-1, 1]) {
    const ex = hx + s * 30, ey = hy - 4, r = face === "shock" ? 17 : 13;
    if (lid > 0.9 || (face === "wink" && s > 0)) { p.arc(ex, ey + 2, 12, 6, 200, 340, 6); continue; }
    p.ell(ex, ey, r, r, EYE, 5);
    p.dot(ex + (face === "smug" ? 4 * s * 0 + 3 : 0), ey + (face === "shock" ? 0 : 2), face === "shock" ? 5 : 6.5);
    if (face === "smug" || face === "chew" || lid > 0.3) {
      p.poly([[ex - r - 2, ey - r - 3], [ex + r + 2, ey - r - 3], [ex + r + 2, ey - 2 + s * 2], [ex - r - 2, ey - 2 - s * 2]], HEAD, 0);
      p.stroke([[ex - r, ey - 2 - s * 2], [ex + r, ey - 2 + s * 2]], 5);
    }
  }
  if (o.hat) slouchHat(p, hx, hy - 40, 1.25);
};

/** Australian slouch hat sitting on an emu head (khaki felt, wide brim, left side pinned up, band) */
export const slouchHat = (p: Pen, x: number, y: number, s: number) => {
  p.ell(x, y + 6 * s, 92 * s, 16 * s, mul(HAT, [0.85, 0.85, 0.85]), 7);
  p.poly([[x - 46 * s, y + 6 * s], [x - 40 * s, y - 34 * s], [x - 10 * s, y - 48 * s], [x + 30 * s, y - 44 * s], [x + 46 * s, y - 30 * s], [x + 46 * s, y + 6 * s]], HAT, 7);
  p.poly([[x - 46 * s, y - 8 * s], [x + 46 * s, y - 8 * s], [x + 46 * s, y + 4 * s], [x - 46 * s, y + 4 * s]], "#5a4a30", 0);
  p.poly([[x - 70 * s, y + 4 * s], [x - 96 * s, y - 40 * s], [x - 80 * s, y - 50 * s], [x - 50 * s, y - 6 * s]], mul(HAT, [0.8, 0.8, 0.8]), 7);
  p.dot(x - 66 * s, y - 14 * s, 6 * s, "#d9c06a");
};

// ---------------- 2D effect drawings for this short ----------------
/** wall-mounted crank telephone on a 300 x 500 canvas */
export const fxPhone = (p: Pen) => {
  p.poly([[70, 60], [230, 60], [230, 420], [70, 420]], "#8a5a34", 10);
  p.ell(110, 120, 22, 22, "#d9dde3", 7); p.ell(190, 120, 22, 22, "#d9dde3", 7); // bells
  p.poly([[110, 190], [190, 190], [190, 250], [110, 250]], "#2e2630", 8); // mouthpiece horn
  p.stroke([[150, 250], [150, 280]], 10, "#2e2630");
  p.stroke([[230, 300], [270, 300], [270, 340]], 10, "#2e2630"); p.ell(270, 352, 14, 14, "#2e2630", 0); // crank
  p.poly([[90, 420], [210, 420], [200, 470], [100, 470]], "#6e4528", 8);
};
/** sound lines / ring jolt next to a phone, 200 x 200 */
export const fxRing = (p: Pen, t: number) => {
  const s = 0.6 + 0.4 * Math.sin(t * TAU);
  for (let k = 0; k < 3; k++) p.arc(40, 100, 50 + k * 34, 50 + k * 34, -40 * s, 40 * s, 10);
};
/** gun-jam puff + spring, 400 x 400; t 0..1 */
export const fxJam = (p: Pen, t: number) => {
  const r = 60 + 120 * Math.sqrt(t);
  const pts: P2[] = [];
  for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, rr = r * (k % 2 ? 0.8 : 1); pts.push([200 + rr * Math.cos(a), 200 + rr * Math.sin(a)]); }
  p.poly(pts, "#cfc8bc", 10);
  const sp: P2[] = [];
  for (let i = 0; i <= 30; i++) { const y = 200 - i * 6 - 160 * t, x = 200 + 22 * Math.sin(i * 1.2); sp.push([x, y]); }
  p.stroke(sp, 8, "#9aa0aa");
};
/** speed lines behind a runner, 600 x 300 */
export const fxSpeed = (p: Pen) => {
  for (let k = 0; k < 6; k++) { const y = 40 + k * 44, l = 300 + 200 * hh(k, 5); p.stroke([[580 - l, y], [580, y]], 10, "rgba(255,255,255,0.85)"); }
};
/** dust cloud kicked up by running feet, 400 x 300 */
export const fxDust = (p: Pen, seed: number) => {
  const pts: P2[] = [];
  for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU, rr = (k % 4 < 2 ? 1 : 0.85) * (1 + 0.15 * hh(k, seed)); pts.push([200 + 170 * rr * Math.cos(a), 170 + 110 * rr * Math.sin(a) * (Math.sin(a) > 0 ? 0.6 : 1)]); }
  p.poly(pts, "#d9b48a", 8);
};
/** a hand (open / grabbing) from above, 500 x 600 */
export const fxHand = (p: Pen, close: number, skin = "#f5c9a0") => {
  p.poly([[180, 600], [320, 600], [330, 360], [170, 360]], "#8f7f55", 10); // khaki sleeve
  const palm: P2[] = [[150, 380], [350, 380], [360, 250], [140, 250]];
  p.poly(palm, skin, 10);
  for (let k = 0; k < 4; k++) {
    const x = 165 + k * 55, len = 150 * (1 - 0.55 * close), bend = 60 * close;
    p.line([[x, 255], [x + (k - 1.5) * 10, 255 - len], [x + (k - 1.5) * 10 + 4, 255 - len + bend]], skin, 40);
  }
  p.line([[140, 320], [70 + 60 * close, 230 + 30 * close]], skin, 44);
};
/** the coat of arms on a 1000 x 800 canvas: gold shield, kangaroo left, emu right, gold star above. Emu can wink. */
export const fxArms = (p: Pen, wink: boolean) => {
  // star
  const st: P2[] = [];
  for (let k = 0; k < 14; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 7, r = k % 2 ? 34 : 80; st.push([500 + r * Math.cos(a), 110 + r * Math.sin(a)]); }
  p.poly(st, "#f2c43a", 9);
  // wattle sprigs
  for (let k = 0; k < 14; k++) { const a = Math.PI * (0.15 + 0.7 * (k / 13)), x = 500 + 380 * Math.cos(a), y = 760 - 120 * Math.sin(a); p.ell(x, y, 26, 26, "#f2d33a", 6); }
  // shield
  p.poly([[340, 210], [660, 210], [660, 470], [500, 640], [340, 470]], "#e8c45a", 12);
  p.poly([[360, 230], [500, 230], [500, 420], [360, 420]], "#c9443a", 0);
  p.poly([[500, 420], [640, 420], [640, 470], [500, 620]], "#2f5f9a", 0);
  p.poly([[340, 210], [660, 210], [660, 470], [500, 640], [340, 470]], null, 12);
  // kangaroo (left, facing right)
  p.poly([[150, 720], [210, 600], [200, 460], [240, 380], [300, 340], [330, 300], [360, 300], [350, 340], [310, 400], [300, 470], [330, 560], [320, 720], [280, 720], [270, 600], [230, 640], [210, 720]], "#c98a4a", 11);
  p.poly([[150, 720], [60, 760], [80, 780], [180, 735]], "#c98a4a", 10); // tail
  p.poly([[330, 300], [320, 250], [345, 290]], "#c98a4a", 8); p.dot(345, 318, 6);
  // emu (right, facing left)
  p.poly([[700, 720], [720, 560], [690, 470], [700, 400], [760, 380], [840, 420], [860, 500], [820, 560], [800, 720], [780, 720], [770, 580], [740, 580], [730, 720]], "#6b5441", 11);
  p.line([[700, 410], [680, 300], [670, 240]], "#7d97b8", 26);
  p.ell(665, 230, 26, 22, "#3f3a46", 8); p.poly([[645, 226], [610, 236], [645, 242]], "#c9b28c", 6);
  if (wink) p.arc(668, 226, 9, 5, 200, 340, 5); else { p.ell(668, 224, 8, 8, "#e0a640", 4); p.dot(666, 224, 4); }
};
