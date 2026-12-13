// "Mike the Headless Chicken" drawings: the rooster as a lit character card (600 x 1000 design canvas, feet on y = 975,
// drawn big and placed at ~0.3 scale), with or without his head (a neat feathered neck stump, never gory), plus the
// effect cards and painted boards of this short. Everything is text-free.
import { Pen, INK, mul } from "./toon";

type P2 = [number, number];
const TAU = Math.PI * 2;
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
// golden-laced Wyandotte rooster
const BODY = "#d9923f", BODY_D = "#9a5526", LACE = "#6a3418", HACKLE = "#f0b456", TAIL = "#27343a", TAIL_HI = "#3f5a5a";
const COMB = "#d9342b", LEG = "#e8b830", BEAK = "#f0c040", STUMP = "#f2c2b0";
export type ChickMode = "stand" | "walk" | "peck" | "crow" | "sleep" | "flap";
export type ChickOpts = { mode: ChickMode; phase?: number; blink?: number; headless?: boolean; light?: number; statue?: boolean; seed?: number };

const recolor = (c: string, statue?: boolean) => (statue ? mul(c, [0.45, 0.47, 0.5]) : c);

/** side view, facing right */
export const chickenSide = (p: Pen, o: ChickOpts) => {
  const S = (c: string) => recolor(c, o.statue);
  const ph = (o.phase ?? 0) * TAU, m = o.mode;
  const walk = m === "walk", peck = m === "peck", crow = m === "crow", sleep = m === "sleep", flap = m === "flap";
  const bob = walk ? 14 * Math.abs(Math.sin(ph)) : 0;
  const cx = 290, cy = (sleep ? 800 : 640) - bob, rx = 200, ry = sleep ? 140 : 150;
  const tilt = peck ? 0.35 : crow ? -0.25 : walk ? 0.05 * Math.sin(ph * 2) : 0;
  const R = (x: number, y: number): P2 => [cx + (x - cx) * Math.cos(tilt) - (y - cy) * Math.sin(tilt), cy + (x - cx) * Math.sin(tilt) + (y - cy) * Math.cos(tilt)];
  // legs (behind the body fluff)
  if (!sleep) {
    for (const k of [1, 0]) {
      const a = ph + k * Math.PI, step = walk ? 70 * Math.sin(a) : 0, lift = walk ? 40 * Math.max(0, Math.cos(a)) : 0;
      const hip: P2 = [cx + 20 + (k ? -30 : 20), cy + 110], foot: P2 = [hip[0] + step, 960 - lift];
      const col = S(k ? mul(LEG, [0.8, 0.78, 0.75]) : LEG);
      p.line([hip, [hip[0] + step * 0.5 - 12, (hip[1] + foot[1]) / 2], foot], col, 22);
      for (const d of [-1, 0.2, 1]) p.stroke([foot, [foot[0] + 46 * d + 20, foot[1] + 12 * Math.abs(d) - (d > 0.5 ? 4 : 0)]], 10, col);
    }
  }
  // tail sickles (rooster)
  const tb = R(cx - rx + 30, cy - 60);
  for (let k = 0; k < 5; k++) {
    const a = -2.0 - k * 0.18, l = 210 + 30 * hh(k, 3);
    const tip: P2 = [tb[0] + l * Math.cos(a) * 0.6 - 40, tb[1] + l * Math.sin(a)];
    p.line([tb, [tb[0] - 70 - 10 * k, tb[1] - 120 - 10 * k], tip], S(k % 2 ? TAIL : TAIL_HI), 34 - 3 * k);
  }
  // body
  const pts: P2[] = [];
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * TAU; let r = 1;
    if (Math.cos(a) > 0.3 && Math.sin(a) < 0) r += 0.08; // breast
    pts.push(R(cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a) * (Math.cos(a) < -0.5 ? 0.9 : 1)));
  }
  p.shadedFill(pts, S(BODY), S(BODY_D), o.light ?? -2.4, rx, 0.35);
  // lacing
  p.clip(pts, () => { for (let k = 0; k < 26; k++) { const x = cx - 150 + 300 * hh(k, 7), y = cy - 100 + 220 * hh(k, 8); p.arc(...R(x, y), 26, 18, 20, 160, 6, S(LACE)); } });
  // wing
  const wingUp = flap ? Math.abs(Math.sin(ph * 2)) : 0;
  const w0 = R(cx - 20, cy - 30);
  const wing: P2[] = sleep
    ? [R(cx - 120, cy - 70), R(cx + 150, cy - 110), R(cx + 170, cy - 20), R(cx + 30, cy + 70), R(cx - 140, cy + 40)]
    : [w0, [w0[0] + 160, w0[1] - 20 - 200 * wingUp], [w0[0] + 90, w0[1] + 80 - 100 * wingUp], [w0[0] - 120, w0[1] + 70]];
  p.poly(wing, S(BODY_D), 9);
  for (let k = 0; k < 3; k++) p.stroke([[wing[3][0] + 40 + 30 * k, wing[3][1] - 10], [wing[2][0] - 10 - 20 * k, wing[2][1] - 6]], 6, S(LACE));
  p.poly(pts, null, 11);
  if (sleep) {
    // neck curls back and tucks under the wing: only a hackle collar shows
    p.ell(...R(cx + 150, cy - 110), 60, 50, S(HACKLE), 9);
    return;
  }
  // neck + head
  const base = R(cx + 130, cy - 90);
  let head: P2;
  if (peck) head = [base[0] + 160, 900 - 60 * Math.max(0, Math.sin(ph * 2))];
  else if (crow) head = [base[0] + 90, base[1] - 330];
  else head = [base[0] + 50 + (walk ? 18 * Math.sin(ph * 2) : 0), base[1] - 250];
  const top: P2 = o.headless ? [base[0] + (head[0] - base[0]) * 0.62, base[1] + (head[1] - base[1]) * 0.62] : head;
  const mid: P2 = [(base[0] + top[0]) / 2 - 10, (base[1] + top[1]) / 2];
  p.line([base, mid, top], S(HACKLE), o.headless ? 78 : 66);
  p.stroke([[base[0] - 34, base[1] + 30], [base[0] + 30, base[1] - 10]], 90, S(HACKLE));
  for (let k = 0; k < 7; k++) { const u = 0.15 + 0.12 * k; p.stroke([[base[0] + (top[0] - base[0]) * u - 30, base[1] + (top[1] - base[1]) * u], [base[0] + (top[0] - base[0]) * u - 44, base[1] + (top[1] - base[1]) * u + 50]], 7, S(BODY_D)); }
  if (o.headless) {
    // the famous stump: a rounded pinkish top, a tuft of hackle, one tiny ear tuft (Mike kept one ear)
    const ang = Math.atan2(top[1] - mid[1], top[0] - mid[0]);
    p.ell(top[0], top[1], 34, 20, S(STUMP), 7, 0, 360, (ang * 180) / Math.PI + 90);
    for (let k = -2; k <= 2; k++) p.stroke([[top[0] + 14 * k, top[1] + 18], [top[0] + 20 * k, top[1] - 4 - 6 * Math.abs(k)]], 7, S(HACKLE));
    p.dot(top[0] - 24, top[1] + 30, 9, S(LACE));
    return;
  }
  const [hx, hy] = head;
  for (let k = 0; k < 5; k++) p.ell(hx - 30 + 16 * k, hy - 52 - 10 * Math.sin((k / 4) * Math.PI), 18, 26, S(COMB), 6);
  p.ell(hx, hy, 58, 50, S(HACKLE), 9);
  p.poly([[hx + 46, hy - 10], [hx + 100, hy + 6], [hx + 46, hy + 20]], S(BEAK), 7);
  p.ell(hx + 40, hy + 46, 16, 26, S(COMB), 6);
  const lid = o.blink ?? 0;
  if (lid > 0.9) p.stroke([[hx + 4, hy - 8], [hx + 28, hy - 8]], 6);
  else { p.ell(hx + 16, hy - 8, 13, 13, "#f3c25a", 5); p.dot(hx + 19, hy - 8, 6); }
};

/** front view for close-ups */
export const chickenFront = (p: Pen, o: { headless?: boolean; blink?: number; puff?: number; light?: number; look?: number; statue?: boolean }) => {
  const S = (c: string) => recolor(c, o.statue);
  const cx = 300, cy = 640, rx = 190 + 15 * (o.puff ?? 0), ry = 170;
  for (const s of [-1, 1]) {
    p.line([[cx + s * 50, cy + 120], [cx + s * 58, 880], [cx + s * 52, 960]], S(LEG), 22);
    for (const d of [-1, 0, 1]) p.stroke([[cx + s * 52, 960], [cx + s * 52 + 40 * d, 972]], 10, S(LEG));
  }
  for (let k = 0; k < 4; k++) { const a = -1.9 - 0.15 * k; p.line([[cx - 60, cy - 60], [cx - 120 - 10 * k, cy - 170], [cx - 100 + 260 * Math.cos(a), cy - 40 + 260 * Math.sin(a)]], S(k % 2 ? TAIL : TAIL_HI), 30); }
  const pts: P2[] = [];
  for (let k = 0; k < 64; k++) { const a = (k / 64) * TAU; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a) * (Math.sin(a) > 0 ? 1 : 0.85)]); }
  p.shadedFill(pts, S(BODY), S(BODY_D), o.light ?? -2.4, rx, 0.35);
  p.clip(pts, () => { for (let k = 0; k < 30; k++) { const x = cx - 160 + 320 * hh(k, 9), y = cy - 120 + 260 * hh(k, 10); p.arc(x, y, 24, 16, 20, 160, 6, S(LACE)); } });
  for (const s of [-1, 1]) p.poly([[cx + s * 120, cy - 60], [cx + s * 200, cy + 20], [cx + s * 150, cy + 110], [cx + s * 90, cy + 40]], S(BODY_D), 8);
  p.poly(pts, null, 11);
  const lk = (o.look ?? 0) * 30, top: P2 = o.headless ? [cx + lk * 0.5, cy - 300] : [cx + lk, cy - 390];
  p.line([[cx, cy - 110], [cx + lk * 0.3, cy - 230], top], S(HACKLE), o.headless ? 96 : 84);
  p.ell(cx, cy - 130, 90, 50, S(HACKLE), 0);
  for (let k = 0; k < 6; k++) p.stroke([[cx - 50 + 20 * k, cy - 230 + 8 * (k % 2)], [cx - 54 + 20 * k, cy - 170]], 6, S(BODY_D));
  if (o.headless) {
    p.ell(top[0], top[1], 40, 20, S(STUMP), 7);
    for (let k = -3; k <= 3; k++) p.stroke([[top[0] + 16 * k, top[1] + 22], [top[0] + 20 * k, top[1] - 2 - 4 * Math.abs(k)]], 7, S(HACKLE));
    p.dot(top[0] - 50, top[1] + 30, 10, S(LACE));
    return;
  }
  const [hx, hy] = top;
  for (let k = 0; k < 5; k++) p.ell(hx - 40 + 20 * k, hy - 60 - 12 * Math.sin((k / 4) * Math.PI), 20, 28, S(COMB), 6);
  p.ell(hx, hy, 66, 58, S(HACKLE), 9);
  p.poly([[hx - 16, hy + 8], [hx + 16, hy + 8], [hx, hy + 44]], S(BEAK), 7);
  for (const s of [-1, 1]) p.ell(hx + s * 10, hy + 62, 13, 22, S(COMB), 6);
  const lid = o.blink ?? 0;
  for (const s of [-1, 1]) {
    const ex = hx + s * 30, ey = hy - 12;
    if (lid > 0.9) p.stroke([[ex - 11, ey], [ex + 11, ey]], 6);
    else { p.ell(ex, ey, 13, 13, "#f3c25a", 5); p.dot(ex, ey + 1, 6); }
  }
};

// ---------------- effect cards ----------------
/** feathers bursting off the chopping block (no blood), 600 x 600; t 0..1 */
export const fxFeathers = (p: Pen, t: number) => {
  for (let k = 0; k < 14; k++) {
    const a = hh(k, 1) * TAU, d = 60 + 220 * Math.sqrt(t) * (0.6 + 0.4 * hh(k, 2)), x = 300 + d * Math.cos(a), y = 300 + d * Math.sin(a) + 120 * t * t;
    const r = (hh(k, 3) * 360 + 200 * t) * (Math.PI / 180), l = 46, wv = 16;
    const pts: P2[] = [[x + l * Math.cos(r), y + l * Math.sin(r)], [x + wv * Math.cos(r + 1.6), y + wv * Math.sin(r + 1.6)], [x - l * Math.cos(r), y - l * Math.sin(r)], [x + wv * Math.cos(r - 1.6), y + wv * Math.sin(r - 1.6)]];
    p.poly(pts, k % 3 ? BODY : HACKLE, 5);
  }
  if (t < 0.4) { const R0 = 80 + 260 * t; const st: P2[] = []; for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU, r = k % 2 ? R0 * 0.55 : R0; st.push([300 + r * Math.cos(a), 300 + r * Math.sin(a)]); } p.poly(st, "#fff3c0", 8); }
};
/** calendar page (text-free grid, one day circled), 400 x 460; k picks the tint */
export const fxCalendar = (p: Pen, k: number) => {
  const tint = ["#e2453c", "#2f8fd6", "#3f9a5a", "#e8a33a"][k % 4];
  p.poly([[20, 20], [380, 20], [380, 440], [20, 440]], "#fbf7ee", 10);
  p.poly([[20, 20], [380, 20], [380, 110], [20, 110]], tint, 0);
  p.poly([[20, 20], [380, 20], [380, 440], [20, 440]], null, 10);
  for (const x of [110, 290]) p.ell(x, 20, 14, 22, "#9aa0aa", 6);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) p.poly([[42 + c * 48, 130 + r * 58], [76 + c * 48, 130 + r * 58], [76 + c * 48, 168 + r * 58], [42 + c * 48, 168 + r * 58]], "#e9e2d2", 3);
  const c = (k * 3) % 7, r = (k * 2) % 5; p.arc(59 + c * 48, 149 + r * 58, 30, 26, 0, 360, 7, tint);
};
export const fxHeart = (p: Pen) => {
  const pts: P2[] = [];
  for (let k = 0; k < 48; k++) { const a = (k / 48) * TAU, x = 16 * Math.sin(a) ** 3, y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)); pts.push([100 + 5.5 * x, 100 + 5.5 * y]); }
  p.poly(pts, "#e2453c", 8);
};
/** eyedropper, 300 x 700: glass tube, red rubber bulb (squeeze 0..1), a drop falling (drop 0..1, <0 none) */
export const fxDropper = (p: Pen, squeeze: number, drop: number) => {
  p.poly([[130, 200], [170, 200], [162, 560], [150, 600], [138, 560]], "rgba(220,235,245,0.95)", 7);
  p.poly([[136, 420], [164, 420], [161, 558], [150, 592], [139, 558]], "#f1d59a", 0);
  p.ell(150, 150 + 10 * squeeze, 52 - 10 * squeeze, 80 - 12 * squeeze, "#d9453a", 8);
  if (drop >= 0) p.ell(150, 615 + 80 * drop, 11, 15, "#f1d59a", 4);
};
/** a coin spinning (u 0..1 = width factor), 200 x 200 */
export const fxCoin = (p: Pen, u: number) => {
  const w = 80 * Math.max(0.15, Math.abs(Math.cos(u * Math.PI)));
  p.ell(100, 100, w, 80, "#c9ced6", 8);
  if (w > 40) { p.ell(100, 100, w * 0.75, 60, null, 4); p.ell(100 - 6, 92, w * 0.3, 26, "#a9aeb6", 0); }
};
/** money bag, 400 x 460 */
export const fxBag = (p: Pen) => {
  p.poly([[110, 160], [290, 160], [370, 330], [330, 440], [70, 440], [30, 330]], "#c9b07a", 10);
  p.poly([[150, 90], [250, 90], [290, 160], [110, 160]], "#c9b07a", 9);
  p.stroke([[120, 160], [280, 160]], 12, "#7a5a34");
  p.ell(200, 320, 54, 54, "#3f7a3a", 7); p.stroke([[200, 285], [200, 355]], 8, "#e9f2df");
};
/** magazine on a stand, 600 x 800: a famous photo of the headless rooster (text-free cover) */
export const fxMagazine = (p: Pen) => {
  p.poly([[30, 30], [570, 30], [570, 770], [30, 770]], "#fbf7ee", 10);
  p.poly([[60, 60], [540, 60], [540, 150], [60, 150]], "#2c4f8a", 0);
  p.poly([[60, 180], [540, 180], [540, 740], [60, 740]], "#8fc0e0", 0);
  p.poly([[60, 600], [540, 600], [540, 740], [60, 740]], "#d9c27a", 0);
  p.g.save(); p.g.translate(150, 210); p.g.scale(0.52, 0.52); chickenSide(p, { mode: "stand", headless: true }); p.g.restore();
  p.poly([[30, 30], [570, 30], [570, 770], [30, 770]], null, 10);
};
/** camera flash burst, 300 x 300 */
export const fxFlash = (p: Pen, t: number) => {
  const st: P2[] = [];
  const R0 = 60 + 90 * t;
  for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, r = k % 2 ? R0 * 0.45 : R0; st.push([150 + r * Math.cos(a), 150 + r * Math.sin(a)]); }
  p.poly(st, "#fffbe0", 6);
};
/** sleep bubbles, 300 x 300 */
export const fxSleep = (p: Pen, t: number) => {
  for (let k = 0; k < 3; k++) { const u = (t + k / 3) % 1, r = 16 + 26 * u; p.ell(80 + 140 * u, 250 - 200 * u, r, r, "rgba(235,245,255,0.9)", 5); }
};
/** wall plug + cord, 400 x 300; out 0..1 pulls the plug from the socket */
export const fxPlug = (p: Pen, out: number) => {
  p.poly([[30, 60], [170, 60], [170, 240], [30, 240]], "#efe9dc", 8);
  for (const y of [120, 180]) p.poly([[85, y - 14], [115, y - 14], [115, y + 14], [85, y + 14]], "#3a3238", 0);
  const x = 150 + 120 * out;
  p.poly([[x, 110], [x + 70, 110], [x + 70, 190], [x, 190]], "#2e2a30", 6);
  p.stroke([[x + 70, 150], [x + 140, 160], [400, 210]], 12, "#2e2a30");
};
/** saguaro cactus, 600 x 1000 card (lit) */
export const cactus = (p: Pen, seed: number) => {
  const G = "#5f9a4a", GD = "#3f6f34";
  p.poly([[250, 975], [250, 200], [270, 150], [330, 150], [350, 200], [350, 975]], G, 10);
  const armL = 400 + 120 * hh(seed, 1), armR = 330 + 140 * hh(seed, 2);
  p.poly([[250, armL + 60], [150, armL + 60], [120, armL], [120, armL - 200], [140, armL - 230], [180, armL - 230], [190, armL - 200], [190, armL], [250, armL]], G, 10);
  p.poly([[350, armR + 60], [450, armR + 60], [480, armR], [480, armR - 160], [460, armR - 190], [420, armR - 190], [410, armR - 160], [410, armR], [350, armR]], G, 10);
  for (const x of [280, 300, 320]) p.stroke([[x, 220], [x, 960]], 5, GD);
};

// ---------------- painted boards (chalkboard on an easel), 1000 x 800 ----------------
const chalk = "#f4f1e6", board = "#2f4a3c";
const boardBase = (p: Pen) => {
  p.poly([[0, 0], [1000, 0], [1000, 800], [0, 800]], "#8a5a34", 0);
  p.poly([[40, 40], [960, 40], [960, 760], [40, 760]], board, 8);
  for (let k = 0; k < 30; k++) p.stroke([[60 + 880 * hh(k, 1), 60 + 680 * hh(k, 2)], [100 + 880 * hh(k, 1), 70 + 680 * hh(k, 2)]], 3, "rgba(255,255,255,0.06)");
};
/** neck diagram: s 0 outline, 1 axe swing line, 2 the big vein (missed), 3 clot plug */
export const boardNeck = (p: Pen, s: number) => {
  boardBase(p);
  p.stroke([[420, 740], [400, 520], [440, 280]], 8, chalk); p.stroke([[600, 740], [580, 520], [610, 280]], 8, chalk);
  p.arc(525, 280, 86, 30, 180, 360, 8, chalk);
  if (s >= 1) { p.stroke([[200, 220], [840, 300]], 8, "#f2d36a"); p.poly([[840, 300], [800, 270], [806, 320]], "#f2d36a", 0); }
  if (s >= 2) { p.stroke([[560, 740], [545, 520], [580, 330]], 18, "#e0574a"); }
  if (s >= 3) { p.ell(580, 330, 30, 22, "#f08a7a", 6); for (let k = 0; k < 3; k++) p.arc(580, 330, 50 + 18 * k, 40 + 14 * k, 200, 340, 5, chalk); }
};
/** brain diagram: s 0 head outline, 1 brain in, 2 lower part glows, 3 arrow to the bottom, 4 cut line above it */
export const boardBrain = (p: Pen, s: number) => {
  boardBase(p);
  // head + neck outline, side view
  p.arc(470, 330, 210, 180, 150, 400, 8, chalk);
  p.stroke([[300, 430], [340, 760]], 8, chalk); p.stroke([[600, 460], [580, 760]], 8, chalk);
  p.poly([[670, 320], [800, 350], [670, 380]], null, 8);
  for (let k = 0; k < 5; k++) p.arc(380 + 40 * k, 150 - 16 * Math.sin((k / 4) * Math.PI), 22, 30, 180, 360, 7, "#e0574a");
  p.ell(610, 290, 16, 16, null, 6);
  if (s >= 1) {
    p.ell(450, 320, 130, 90, s >= 2 ? "rgba(240,170,190,0.45)" : "#f0aac0", 7);
    for (let k = 0; k < 4; k++) p.arc(420 + 30 * k, 310 + 14 * (k % 2), 34, 22, 200, 340, 5, "#b0607a");
    p.poly([[400, 400], [480, 400], [470, 520], [440, 560], [410, 520]], s >= 2 ? "#ffd04a" : "#f0aac0", 7);
  }
  if (s >= 2) for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; p.stroke([[440 + 90 * Math.cos(a), 480 + 70 * Math.sin(a)], [440 + 120 * Math.cos(a), 480 + 95 * Math.sin(a)]], 6, "#ffd04a"); }
  if (s >= 3) { p.stroke([[760, 640], [520, 540]], 10, chalk); p.poly([[505, 532], [560, 530], [535, 570]], chalk, 0); }
  if (s >= 4) {
    for (let k = 0; k < 9; k++) p.stroke([[220 + 70 * k, 380 - 4 * k], [260 + 70 * k, 378 - 4 * k]], 9, "#f2d36a");
    p.dot(400, 560, 0);
  }
};

// ---------------- screens ----------------
/** CRT screen picture (on) or dark glass (off), 640 x 480 */
export const screenTex = (p: Pen, on: boolean) => {
  if (!on) { p.poly([[0, 0], [640, 0], [640, 480], [0, 480]], "#1c2228", 0); p.ell(200, 140, 90, 50, "rgba(255,255,255,0.07)", 0); return; }
  p.poly([[0, 0], [640, 0], [640, 480], [0, 480]], "#7fc0ee", 0);
  p.ell(500, 120, 60, 60, "#ffe066", 0);
  p.poly([[0, 330], [180, 220], [380, 320], [520, 250], [640, 300], [640, 480], [0, 480]], "#5fa94a", 0);
  p.g.save(); p.g.translate(250, 260); p.g.scale(0.2, 0.2); chickenSide(p, { mode: "stand" }); p.g.restore();
};
export const INKC = INK;
