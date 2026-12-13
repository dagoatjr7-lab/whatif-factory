// "The Man Who Sold the Eiffel Tower" effect cards. All text-free: the newspaper carries a tower sketch and grey
// lines, letters carry a red wax seal, tags carry a coin, the certificate carries lines, a seal and a little handshake.
import { Pen, INK } from "./toon";

type P2 = [number, number];
const TAU = Math.PI * 2;
const bubbleBase = (p: Pen) => { p.ell(250, 190, 220, 165, "#ffffff", 9); p.ell(120, 380, 26, 20, "#ffffff", 7); p.ell(80, 420, 14, 11, "#ffffff", 6); };
/** a little Eiffel tower silhouette, base centre (x, y), height h */
export const towerIcon = (p: Pen, x: number, y: number, h: number, col = "#7a4a3a", ol = 5) => {
  const w = h * 0.42;
  p.poly([[x - w / 2, y], [x - w * 0.18, y - h * 0.32], [x - w * 0.08, y - h * 0.62], [x, y - h], [x + w * 0.08, y - h * 0.62], [x + w * 0.18, y - h * 0.32], [x + w / 2, y],
    [x + w * 0.26, y], [x, y - h * 0.18], [x - w * 0.26, y]], col, ol);
  p.stroke([[x - w * 0.24, y - h * 0.32], [x + w * 0.24, y - h * 0.32]], ol * 1.6, col);
};
/** a newspaper with a tower sketch (rust spots) and grey lines; 500 x 360 */
export const fxPaperT = (p: Pen) => {
  p.poly([[20, 20], [480, 20], [480, 340], [20, 340]], "#f1ebdc", 9);
  p.poly([[40, 40], [460, 40], [460, 80], [40, 80]], "#3a3a44", 0);
  p.poly([[40, 100], [240, 100], [240, 310], [40, 310]], "#cfd8dc", 6);
  towerIcon(p, 140, 300, 190);
  for (const [x, y] of [[125, 200], [150, 240], [135, 160]]) p.dot(x, y, 9, "#d9742b");
  for (let k = 0; k < 8; k++) p.stroke([[265, 110 + 25 * k], [450 - (k % 3) * 30, 110 + 25 * k]], 7, "#8a8a90");
};
/** a thought bubble: the tower, an arrow, a pile of girders (sold for scrap); 500 x 440 */
export const fxScrap = (p: Pen, t: number) => {
  bubbleBase(p);
  towerIcon(p, 140, 300, 220);
  p.stroke([[215, 200], [285, 200]], 14, "#3f6fb5"); p.poly([[285, 180], [315, 200], [285, 220]], "#3f6fb5", 0);
  for (let k = 0; k < 6; k++) { const y = 300 - 22 * Math.floor(k / 2), x = 330 + 40 * (k % 2) + 10 * Math.floor(k / 2); p.poly([[x, y], [x + 80, y - 10 + 8 * Math.sin(t + k)], [x + 80, y + 6], [x, y + 16]], "#7a4a3a", 5); }
};
/** a paint bucket raining coins (repainting costs a fortune); 500 x 440 */
export const fxPaint = (p: Pen, t: number) => {
  bubbleBase(p);
  p.poly([[150, 140], [260, 140], [245, 290], [165, 290]], "#9aa0aa", 7);
  p.ell(205, 140, 55, 16, "#7a4a3a", 6);
  p.arc(205, 140, 60, 70, 200, 340, 6);
  for (let k = 0; k < 5; k++) { const y = 120 + ((t * 9 + k * 38) % 190); p.ell(330 + 26 * (k % 2), y, 22, 22, "#f3c64a", 6); }
};
/** a sealed envelope; 300 x 200 (brown = the bribe) */
export const fxLetter = (p: Pen, col = "#f4ecd8") => {
  p.poly([[10, 10], [290, 10], [290, 190], [10, 190]], col, 8);
  p.stroke([[10, 10], [150, 110], [290, 10]], 7);
  p.ell(150, 110, 28, 28, "#c0353a", 6);
};
/** a heart (Poisson falls for the tower); 260 x 240 */
export const fxHeart = (p: Pen, s = 1) => {
  const pts: P2[] = [];
  for (let k = 0; k < 60; k++) { const a = (k / 60) * TAU, x = 16 * Math.sin(a) ** 3, y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)); pts.push([130 + 7 * s * x, 120 + 7 * s * y]); }
  p.poly(pts, "#e2453c", 8);
};
/** a price tag on a string with a coin; 300 x 220 */
export const fxTag = (p: Pen) => {
  p.poly([[60, 30], [270, 30], [270, 190], [60, 190], [10, 110]], "#e2453c", 8);
  p.ell(55, 110, 12, 12, "#ffffff", 5);
  p.ell(170, 110, 46, 46, "#f3c64a", 7); p.ell(170, 110, 28, 28, null, 5);
};
/** embarrassed: sweat drops and blush lines; 300 x 240 */
export const fxBlush = (p: Pen, t: number) => {
  for (let k = 0; k < 4; k++) p.stroke([[60 + 50 * k, 150], [80 + 50 * k, 110]], 10, "#e2453c");
  for (let k = 0; k < 2; k++) { const y = 40 + ((t * 4 + k * 50) % 90); p.poly([[250 + 20 * k, y - 26], [266 + 20 * k, y + 6], [234 + 20 * k, y + 6]], "#9fd4ff", 5); p.ell(250 + 20 * k, y + 8, 16, 14, "#9fd4ff", 5); }
};
/** prison bars across a window; 400 x 500 */
export const fxBars = (p: Pen) => {
  p.poly([[10, 10], [390, 10], [390, 40], [10, 40]], "#5a5a62", 7);
  p.poly([[10, 460], [390, 460], [390, 490], [10, 490]], "#5a5a62", 7);
  for (let k = 0; k < 5; k++) p.poly([[50 + 75 * k, 40], [72 + 75 * k, 40], [72 + 75 * k, 460], [50 + 75 * k, 460]], "#6a6a74", 6);
};
/** a certificate: lines, a red seal, a small handshake sketch where the job goes; 500 x 380 */
export const fxCert = (p: Pen, ring = 0) => {
  p.poly([[20, 20], [480, 20], [480, 360], [20, 360]], "#f6efd9", 9);
  p.poly([[40, 40], [460, 40], [460, 340], [40, 340]], null, 4);
  p.poly([[160, 60], [340, 60], [340, 80], [160, 80]], "#5a5a62", 0);
  for (let k = 0; k < 4; k++) p.stroke([[70, 120 + 34 * k], [420 - (k % 2) * 60, 120 + 34 * k]], 6, "#9a9aa0");
  // the job line: a handshake sketch
  p.stroke([[150, 280], [230, 270]], 20, "#ffe2c2"); p.stroke([[330, 280], [250, 270]], 20, "#f5c9a0");
  p.stroke([[150, 280], [230, 270]], 4); p.stroke([[330, 280], [250, 270]], 4);
  p.ell(240, 272, 22, 16, "#ffe2c2", 5);
  if (ring > 0) p.arc(240, 275, 120 * ring, 50 * ring, 0, 360, 10, "#e2453c");
  p.ell(410, 300, 34, 34, "#c0353a", 6);
};
/** a green banknote (no numerals); 300 x 150 */
export const fxBill = (p: Pen) => {
  p.poly([[10, 10], [290, 10], [290, 140], [10, 140]], "#8fc08a", 7);
  p.poly([[28, 26], [272, 26], [272, 124], [28, 124]], null, 4);
  p.ell(150, 75, 34, 40, "#cfe6c8", 5);
};
/** police whistle blast lines; 300 x 200 */
export const fxWhistle = (p: Pen, t: number) => {
  for (let k = 0; k < 3; k++) { const r = 40 + 30 * k + 12 * ((t * 0.5) % 1); p.arc(60, 100, r, r, -40, 40, 10, "#3f6fb5"); }
  p.ell(60, 100, 40, 26, "#c9c4bd", 6);
};
/** a paper lunch bag; 200 x 260 */
export const fxLunch = (p: Pen) => { p.poly([[30, 60], [170, 60], [180, 250], [20, 250]], "#c9a86a", 7); p.poly([[30, 60], [60, 20], [140, 20], [170, 60]], "#b5925a", 6); };
/** a single gold coin, 120 x 120 */
export const fxCoin = (p: Pen) => { p.ell(60, 60, 50, 50, "#f3c64a", 7); p.ell(60, 60, 32, 32, null, 5); };
export { INK };
