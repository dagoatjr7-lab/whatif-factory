// Effect cards of "The Great Hanoi Rat Hunt" (our own drawings, no lettering).
import { Pen, INK } from "./toon";

/** a grey rat seen from the side, facing right; step 0..1 animates the legs; tail = has its tail; 320 x 170 */
export const fxRat = (p: Pen, step: number, tail = true, happy = false) => {
  const a = Math.sin(step * Math.PI * 2) * 0.5;
  if (tail) p.stroke([[70, 120], [40, 110], [18, 125], [6, 150]], 9, "#e8a0a8");
  for (const [x, s] of [[100, 1], [130, -1], [200, -1], [228, 1]] as [number, number][]) p.stroke([[x, 125], [x + 22 * Math.sin(a * s), 160]], 8, "#e8a0a8");
  p.ell(150, 105, 90, 48, "#8a8a94", 8);
  p.ell(240, 92, 48, 36, "#8a8a94", 8);
  p.ell(232, 58, 18, 22, "#e8a0a8", 6);
  p.dot(285, 95, 9, "#e8a0a8"); p.dot(252, 84, 6, INK);
  if (happy) p.arc(262, 104, 14, 8, 20, 160, 5, INK);
  p.stroke([[285, 100], [312, 92]], 3, INK); p.stroke([[285, 102], [312, 110]], 3, INK);
};
/** a mound of rats; n 0..1 grows it; 500 x 320 */
export const fxPile = (p: Pen, n: number) => {
  const R = 1 + Math.round(4 * n);
  for (let r = 0; r < R; r++) { const cnt = R - r + 1; for (let j = 0; j < cnt; j++) { const x = 250 + (j - (cnt - 1) / 2) * 70 + (r % 2) * 8, y = 285 - 45 * r;
    p.stroke([[x - 50, y + 4], [x - 78, y + 20]], 6, "#e8a0a8"); p.ell(x, y, 46, 26, "#8a8a94", 7); p.ell(x + 36, y - 6, 22, 18, "#8a8a94", 6); p.dot(x + 44, y - 10, 4, INK); } }
};
/** a bundle of rat tails tied with string; 260 x 260 */
export const fxTails = (p: Pen, n = 5) => { for (let k = 0; k < n; k++) p.stroke([[130, 140], [60 + 35 * k, 30 + 10 * (k % 2)], [70 + 35 * k, 10]], 9, "#e8a0a8"); for (let k = 0; k < n; k++) p.stroke([[130, 140], [120 + 8 * k - 16, 250]], 9, "#e8a0a8"); p.stroke([[105, 140], [155, 140]], 14, "#c8a86a"); };
/** scissors snipping; cut 0..1 closes the blades; 300 x 200 */
export const fxScissors = (p: Pen, cut: number) => {
  const a = 0.45 * (1 - cut);
  for (const s of [1, -1]) { p.g.save(); p.g.translate(150, 100); p.g.rotate(s * a); p.poly([[0, -8], [140, -3], [140, 3], [0, 8]], "#c8ccd4", 6); p.ell(-60, 22 * s, 30, 20, "#d9342b", 7); p.stroke([[-32, 14 * s], [0, 0]], 10, "#d9342b"); p.g.restore(); }
  p.dot(150, 100, 6, INK);
};
/** green germ blobs, ph animates; 300 x 300 */
export const fxGerms = (p: Pen, ph: number) => { for (let k = 0; k < 6; k++) { const a = k * 1.05 + ph * 6.28, x = 150 + 90 * Math.cos(a), y = 150 + 90 * Math.sin(a * 1.3); p.ell(x, y, 22, 20, "#7ac84a", 6); for (let j = 0; j < 5; j++) { const b = j * 1.26; p.stroke([[x + 22 * Math.cos(b), y + 20 * Math.sin(b)], [x + 32 * Math.cos(b), y + 30 * Math.sin(b)]], 5, "#4a8a2a"); } p.dot(x - 6, y - 4, 3, INK); p.dot(x + 6, y - 4, 3, INK); } };
/** a sparkle star (clean), 200 x 200 */
export const fxSparkle = (p: Pen) => { p.poly([[100, 10], [118, 82], [190, 100], [118, 118], [100, 190], [82, 118], [10, 100], [82, 82]], "#fff6c0", 7); };
/** a pink heart, 200 x 180 */
export const fxHeart = (p: Pen) => { p.poly([[100, 170], [20, 90], [20, 45], [55, 15], [100, 45], [145, 15], [180, 45], [180, 90]], "#f07a9a", 9); };
/** a magnifying glass, 260 x 260 */
export const fxLens = (p: Pen) => { p.stroke([[170, 170], [245, 245]], 26, "#6a4a2a"); p.ell(110, 110, 85, 85, "rgba(200,230,250,0.55)", 12); p.arc(90, 90, 50, 50, 200, 260, 10, "#ffffff"); };
/** an oil lamp held up underground (glow), 200 x 260 */
export const fxLamp = (p: Pen) => { p.ell(100, 130, 95, 95, "rgba(255,220,120,0.35)", 0); p.poly([[70, 90], [130, 90], [140, 200], [60, 200]], "#f4e8b0", 7); p.ell(100, 150, 12, 22, "#f39a2a", 0); p.arc(100, 70, 30, 30, 180, 360, 7); };
