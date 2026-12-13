// 2D effect cards of "It Rained Whale" (Canvas2D with the toon Pen and plum ink): the cartoon blast, smoke puffs,
// stink lines, seagulls, splats (ketchup / whale), the stomping boot, the new-car sparkle, window shards.
import { Pen, INK } from "./toon";

const rad = (d: number) => (d * Math.PI) / 180;
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
type P2 = [number, number];
const lobes = (cx: number, cy: number, r: number, n: number, seed: number, wob = 0.22): P2[] => {
  const pts: P2[] = [];
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, rr = r * (1 + wob * (hh(k, seed) - 0.5));
    for (let i = 0; i <= 6; i++) {
      const a = a0 + ((a1 - a0) * i) / 6, bump = Math.sin((i / 6) * Math.PI) * 0.18 * r;
      pts.push([cx + (rr + bump) * Math.cos(a), cy + (rr + bump) * Math.sin(a)]);
    }
  }
  return pts;
};

/** the blast on a 1000 x 1000 canvas, t 0..1 over ~0.8 s: white core, yellow-orange spiky fireball, then smoke lobes */
export const fxBoom = (p: Pen, t: number) => {
  const c = 500, e = 1 - (1 - Math.min(1, t * 1.6)) ** 3, fade = Math.max(0, (t - 0.45) / 0.55);
  if (fade < 1) {
    const n = 14, pts: P2[] = [];
    for (let k = 0; k < n * 2; k++) { const a = (k * Math.PI) / n + 0.1, rr = (k % 2 ? 0.55 : 1) * (150 + 330 * e) * (0.85 + 0.3 * hh(k, 3)) * (1 - 0.35 * fade); pts.push([c + rr * Math.cos(a), c + 40 + rr * Math.sin(a) * 0.9]); }
    p.poly(pts, fade < 0.5 ? "#ffd23f" : "#ffb03a", 14);
    p.poly(lobes(c, c + 40, (110 + 200 * e) * (1 - 0.5 * fade), 9, 4), "#ff7a2e", 12);
    if (t < 0.4) p.poly(lobes(c, c + 40, (70 + 120 * e) * (1 - t * 2), 7, 5), "#fffbe8", 10);
  }
  if (t > 0.35) p.poly(lobes(c, c - 40 - 120 * fade, 140 + 230 * fade, 10, 6, 0.3), "#8d8a8e", 12);
};
/** one smoke puff on a 400 x 400 canvas, tinted sand-grey; t 0..1 ages it (no fade: the card shrinks / sinks) */
export const fxSmoke = (p: Pen, seed: number, dark: boolean) => {
  p.poly(lobes(200, 200, 140, 7, seed, 0.3), dark ? "#7f7b80" : "#c9b99a", 10);
  p.poly(lobes(170, 170, 70, 5, seed + 3, 0.3), dark ? "#9a969b" : "#ddd0b2", 0);
};
/** three wavy stink lines on a 300 x 500 canvas; t 0..1 loops (they wriggle upward) */
export const fxStink = (p: Pen, t: number) => {
  for (let k = 0; k < 3; k++) {
    const x0 = 70 + k * 80, pts: P2[] = [];
    for (let i = 0; i <= 16; i++) { const y = 470 - i * 26; pts.push([x0 + 24 * Math.sin(i * 0.8 + t * 6.28 + k * 1.7), y]); }
    p.stroke(pts, 26, INK); p.stroke(pts, 14, k === 1 ? "#a9c94a" : "#c7d86a");
  }
};
/** seagull, side view facing right, on a 500 x 360 canvas: flap 0..1 (wing up .. down), standing gulls fold their wings */
export const fxGull = (p: Pen, flap: number, stand = false, fork = false, scrap = false) => {
  const g = p.g;
  if (stand) { p.stroke([[230, 250], [222, 330]], 8, "#e8a33a"); p.stroke([[270, 250], [276, 330]], 8, "#e8a33a"); }
  // far wing
  if (!stand) { const a = rad(-60 + 110 * flap); p.poly([[250, 170], [250 + 170 * Math.cos(a) - 30, 170 + 170 * Math.sin(a)], [290, 180]], "#b9c0cc", 9); }
  // body
  p.poly([[110, 190], [170, 150], [300, 140], [350, 150], [390, 120], [430, 128], [440, 160], [400, 185], [320, 230], [200, 235], [140, 215]], "#f8f8f6", 11);
  p.poly([[110, 190], [60, 170], [70, 205], [140, 215]], "#cfd4dc", 9); // tail
  p.poly([[438, 140], [490, 150], [438, 162]], "#f0b43c", 7); // beak
  p.dot(415, 138, 7, INK);
  g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(402, 124); g.lineTo(428, 130); g.stroke(); // hungry brow
  // near wing
  if (stand) p.poly([[200, 175], [330, 165], [300, 205], [210, 210]], "#aab2c0", 9);
  else { const a = rad(-75 + 120 * flap); p.poly([[230, 175], [230 + 200 * Math.cos(a) - 40, 175 + 190 * Math.sin(a)], [320, 182]], "#aab2c0", 10); }
  if (scrap) { p.poly([[452, 150], [500, 142], [522, 162], [506, 196], [470, 200], [448, 178]], "#e58b7a", 7); p.poly([[452, 150], [500, 142], [522, 162], [470, 160]], "#5d6473", 6); }
  if (fork) { p.stroke([[468, 168], [470, 240]], 8, "#c9ccd2"); for (const dx of [-8, 0, 8]) p.stroke([[470 + dx, 168], [470 + dx, 146]], 5, "#c9ccd2"); }
};
/** messy splat on a 400 x 400 canvas (top-down or on a surface); col = ketchup red or whale pink */
export const fxSplat = (p: Pen, seed: number, col: string) => {
  const pts: P2[] = [];
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2, spike = k % 3 === 0 ? 1.55 + 0.6 * hh(k, seed) : 0.8 + 0.25 * hh(k, seed + 1);
    pts.push([200 + 120 * spike * Math.cos(a), 200 + 120 * spike * Math.sin(a)]);
  }
  p.poly(pts, col, 9);
  for (let k = 0; k < 5; k++) { const a = hh(k, seed + 2) * 6.28, d = 175 + 15 * hh(k, seed + 3), r = 10 + 12 * hh(k, seed + 4); p.ell(200 + d * Math.cos(a), 200 + d * Math.sin(a), r, r, col, 7); }
  p.ell(160, 165, 34, 18, "rgba(255,255,255,0.45)", 0, 0, 360, -30);
};
/** a flying splat (side view, streaking) on a 500 x 300 canvas */
export const fxFlySplat = (p: Pen, seed: number, col: string) => {
  p.poly([[40, 150], [250, 110], [330, 95], [420, 120], [460, 160], [420, 200], [330, 210], [250, 190]], col, 9);
  for (let k = 0; k < 3; k++) p.ell(110 - k * 35, 150 + (k - 1) * 18 + 6 * hh(k, seed), 16 - k * 4, 12 - k * 3, col, 6);
};
/** cartoon work boot (sole down) with a leg, on a 500 x 700 canvas */
export const fxBoot = (p: Pen) => {
  p.poly([[170, 0], [330, 0], [330, 430], [170, 430]], "#3b5b9a", 12); // jeans
  p.poly([[140, 400], [350, 400], [360, 520], [470, 560], [480, 640], [120, 640], [130, 520]], "#7a4b2a", 13);
  p.poly([[110, 630], [490, 630], [490, 690], [110, 690]], "#2e2630", 12); // sole
  for (let y = 430; y < 520; y += 28) p.stroke([[190, y], [310, y + 6]], 8, "#e9d9b4");
};
/** 4-point sparkle on a 200 x 200 canvas; t 0..1 */
export const fxSparkle = (p: Pen, t: number) => {
  const s = Math.sin(Math.min(1, t) * Math.PI), r = 90 * s, w = 18 * s;
  if (s < 0.02) return;
  p.poly([[100, 100 - r], [100 + w, 100 - w], [100 + r, 100], [100 + w, 100 + w], [100, 100 + r], [100 - w, 100 + w], [100 - r, 100], [100 - w, 100 - w]], "#fffbe0", 7);
};
/** window shards flying out, on a 600 x 600 canvas; t 0..1 */
export const fxGlass = (p: Pen, t: number) => {
  for (let k = 0; k < 12; k++) {
    const a = rad(190 + k * 14 + 10 * hh(k)), d = 60 + 250 * t * (0.6 + 0.6 * hh(k, 2)), x = 300 + d * Math.cos(a), y = 330 + d * Math.sin(a) + 300 * t * t, s = 26 * (1 - 0.5 * t);
    p.poly([[x, y - s], [x + s * 0.7, y + s * 0.4], [x - s * 0.5, y + s * 0.6]], "#cfe8ff", 6);
  }
};
/** sand spray lumps (ground burst) on an 800 x 500 canvas; t 0..1 */
export const fxSand = (p: Pen, t: number) => {
  const rise = Math.sin(Math.min(1, t * 1.2) * Math.PI);
  if (rise < 0.03) return;
  const pts: P2[] = [];
  for (let i = 0; i <= 18; i++) { const h = (i % 2 ? 300 : 170) * rise * (0.7 + 0.3 * Math.sin(i * 2.1)); pts.push([60 + (680 * i) / 18, 470 - h]); }
  p.poly([...pts, [740, 480], [60, 480]], "#e3c98f", 11);
};
