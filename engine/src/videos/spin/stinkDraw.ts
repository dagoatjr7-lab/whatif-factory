// Effect cards of "The Great Stink" (our own drawings, no lettering).
import { Pen, INK } from "./toon";

const R = (d: number) => (d * Math.PI) / 180;
/** thermometer, t 0 cool .. 1 boiling hot, 160 x 460 */
export const fxThermo = (p: Pen, t: number) => {
  p.poly([[40, 20], [120, 20], [120, 380], [40, 380]], "#f4f1ea", 9);
  p.poly([[66, 50], [94, 50], [94, 360], [66, 360]], "#ffffff", 6);
  const col = t < 0.5 ? "#3f8fd6" : "#e2453c", top = 340 - 290 * t;
  p.poly([[70, top], [90, top], [90, 380], [70, 380]], col, 0);
  p.ell(80, 400, 40, 40, col, 8);
  for (let k = 0; k < 6; k++) p.stroke([[100, 80 + 50 * k], [114, 80 + 50 * k]], 5);
};
/** a green stink cloud with wavy smell lines; ph wobbles it; skull adds a skull face (cholera); 520 x 360 */
export const fxStink = (p: Pen, ph: number, skull = false) => {
  const w = Math.sin(ph * Math.PI * 2);
  for (const [x, y, r] of [[260, 200, 120], [150, 220, 85], [370, 215, 90], [200, 140, 80], [320, 135, 85]] as const)
    p.ell(x + 6 * w, y, r, r * 0.8, "#9ab83a", 10);
  for (const [x, y, r] of [[260, 200, 110], [150, 220, 76], [370, 215, 80], [200, 140, 70], [320, 135, 76]] as const)
    p.ell(x + 6 * w, y - 6, r, r * 0.78, "#b6cf54", 0);
  for (let k = 0; k < 3; k++) { const x0 = 175 + 85 * k, pts: [number, number][] = []; for (let j = 0; j <= 10; j++) pts.push([x0 + 13 * Math.sin(j * 0.9 + ph * 6 + k), 70 - 7 * j]); p.stroke(pts, 9, "#6a8a2a"); }
  if (skull) {
    p.ell(260, 195, 62, 56, "#f4f1ea", 8);
    p.poly([[228, 240], [292, 240], [286, 275], [234, 275]], "#f4f1ea", 8);
    p.ell(237, 190, 17, 19, INK, 0); p.ell(283, 190, 17, 19, INK, 0);
    p.poly([[260, 212], [252, 228], [268, 228]], INK, 0);
    for (let k = 0; k < 3; k++) p.stroke([[245 + 15 * k, 250], [245 + 15 * k, 272]], 5);
  }
};
/** flies buzzing in a little loop, 300 x 200 */
export const fxFlies = (p: Pen, ph: number) => {
  for (let k = 0; k < 4; k++) {
    const a = ph * Math.PI * 2 * (k % 2 ? 1 : -1) + k * 1.6, x = 150 + 100 * Math.cos(a), y = 100 + 50 * Math.sin(a * 1.3);
    p.ell(x - 9, y - 10, 10, 7, "rgba(230,240,255,0.9)", 4); p.ell(x + 9, y - 10, 10, 7, "rgba(230,240,255,0.9)", 4);
    p.ell(x, y, 11, 9, "#2a2a33", 4);
  }
};
/** a blue water swirl (flush), ph spins it, 300 x 300 */
export const fxSwirl = (p: Pen, ph: number) => {
  for (let k = 0; k < 3; k++) { const pts: [number, number][] = []; for (let j = 0; j <= 30; j++) { const a = R(j * 22) + ph * 8 + k * 2.1, r = 20 + 4 * j; pts.push([150 + r * Math.cos(a), 150 + 0.55 * r * Math.sin(a)]); } p.stroke(pts, 12, k ? "#7ec8ef" : "#3f8fd6"); }
};
/** a brown sewage gush arcing out of a pipe (to the right and down), t animates the drops, 420 x 300 */
export const fxGush = (p: Pen, t: number) => {
  const pts: [number, number][] = []; for (let j = 0; j <= 12; j++) { const u = j / 12; pts.push([20 + 360 * u, 60 + 220 * u * u]); }
  p.stroke(pts, 46, INK); p.stroke(pts, 34, "#7a5a2a");
  for (let k = 0; k < 4; k++) { const u = (t + k / 4) % 1; p.ell(60 + 320 * u, 90 + 200 * u * u - 26, 9, 7, "#9a7a3a", 4); }
};
/** a red velvet curtain, wet: drips run off its hem, t animates them, 300 x 460 */
export const fxCurtain = (p: Pen, t: number) => {
  p.poly([[20, 20], [280, 20], [280, 40], [20, 40]], "#d8b44a", 7);
  p.poly([[30, 40], [270, 40], [285, 400], [15, 400]], "#a8283a", 10);
  for (let k = 0; k < 4; k++) p.stroke([[70 + 55 * k, 60], [66 + 58 * k, 390]], 6, "#7a1a2a");
  for (let k = 0; k < 5; k++) { const u = (t + k * 0.23) % 1; p.ell(40 + 55 * k, 410 + 45 * u, 7, 10, "#b6cf54", 4); }
};
/** a white handkerchief, 260 x 220 */
export const fxHanky = (p: Pen) => { p.poly([[20, 40], [230, 20], [245, 190], [30, 205]], "#fbf6ea", 8); p.stroke([[40, 60], [220, 45]], 5, "#7ec8ef"); p.stroke([[45, 185], [225, 172]], 5, "#7ec8ef"); };
/** a wall calendar; pages fly off as t goes 0..1, 300 x 360 */
export const fxCalendar = (p: Pen, t: number) => {
  p.poly([[30, 40], [270, 40], [270, 340], [30, 340]], "#fbf6ea", 10);
  p.poly([[30, 40], [270, 40], [270, 110], [30, 110]], "#d9342b", 10);
  for (const x of [90, 210]) p.ell(x, 40, 14, 14, "#8a929c", 6);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) p.poly([[50 + 44 * c, 130 + 50 * r], [80 + 44 * c, 130 + 50 * r], [80 + 44 * c, 160 + 50 * r], [50 + 44 * c, 160 + 50 * r]], (r * 5 + c) < Math.round(18 * t) ? "#7ec8ef" : "#e8e2d4", 3);
};
/** an engineer's plan: a blue sheet with a tunnel cross-section and pipe lines, 420 x 300 */
export const fxPlan = (p: Pen, wide = 1) => {
  p.poly([[10, 10], [410, 10], [410, 290], [10, 290]], "#3f6fb5", 9);
  p.arc(210, 200, 70 * wide, 70, 180, 360, 7, "#e8f2ff");
  p.stroke([[210 - 70 * wide, 200], [210 - 70 * wide, 250], [210 + 70 * wide, 250], [210 + 70 * wide, 200]], 7, "#e8f2ff");
  p.stroke([[40, 60], [380, 60]], 5, "#bcd4f2"); p.stroke([[40, 90], [300, 90]], 5, "#bcd4f2");
};
/** London from above: the river curving across, the tunnels either side running off east; red = one corner not connected; 520 x 420 */
export const fxLondon = (p: Pen, tunnels: number, red = false) => {
  p.poly([[10, 10], [510, 10], [510, 410], [10, 410]], "#e8dcbc", 10);
  for (let k = 0; k < 14; k++) p.poly([[40 + (k % 7) * 66, 40 + Math.floor(k / 7) * 290], [90 + (k % 7) * 66, 40 + Math.floor(k / 7) * 290], [90 + (k % 7) * 66, 90 + Math.floor(k / 7) * 290], [40 + (k % 7) * 66, 90 + Math.floor(k / 7) * 290]], "#c8b48a", 4);
  const river: [number, number][] = []; for (let j = 0; j <= 20; j++) { const u = j / 20; river.push([10 + 500 * u, 210 + 50 * Math.sin(u * 6)]); }
  p.stroke(river, 46, INK); p.stroke(river, 34, "#5a9ac8");
  if (tunnels > 0) for (const d of [-1, 1]) {
    const pts: [number, number][] = []; for (let j = 0; j <= 20 * tunnels; j++) { const u = j / 20; pts.push([10 + 500 * u, 210 + 50 * Math.sin(u * 6) + d * 62]); }
    if (pts.length > 1) { p.stroke(pts, 16, INK); p.stroke(pts, 9, "#8a5a32"); }
  }
  if (red) { p.ell(440, 110, 55, 45, "rgba(217,52,43,0.55)", 8); }
};
/** a glass of water; dirty = brown with wriggly germs, else clear blue, 240 x 340 */
export const fxGlass = (p: Pen, dirty: boolean, ph = 0) => {
  p.poly([[40, 30], [200, 30], [180, 320], [60, 320]], "rgba(235,245,255,0.6)", 9);
  p.poly([[48, 90], [192, 90], [180, 312], [60, 312]], dirty ? "#8a7a3a" : "#8fd0f4", 0);
  if (dirty) for (let k = 0; k < 4; k++) {
    const x = 90 + 30 * (k % 2) + 18 * Math.sin(ph * 6 + k), y = 140 + 45 * k;
    p.ell(x, y, 16, 11, "#6a9a2a", 5); p.dot(x - 5, y - 2, 4); p.dot(x + 5, y - 2, 4);
    p.stroke([[x + 14, y], [x + 26, y + 8 * Math.sin(ph * 10 + k)]], 4, "#6a9a2a");
  }
};
/** a tin cup of river water, 200 x 160 */
export const fxCup = (p: Pen) => { p.poly([[30, 30], [150, 30], [140, 140], [40, 140]], "#a8b0b8", 8); p.arc(160, 85, 30, 35, -90, 90, 9, INK); p.ell(90, 34, 58, 10, "#8a7a3a", 4); };
/** a gold coin, 200 x 200 */
export const fxCoin = (p: Pen) => { p.ell(100, 100, 80, 80, "#f3c64a", 10); p.ell(100, 100, 50, 50, null, 6); };
/** a red X, 300 x 300 */
export const fxX = (p: Pen) => { p.stroke([[40, 40], [260, 260]], 46, INK); p.stroke([[260, 40], [40, 260]], 46, INK); p.stroke([[40, 40], [260, 260]], 30, "#d9342b"); p.stroke([[260, 40], [40, 260]], 30, "#d9342b"); };
/** a green check, 300 x 300 */
export const fxCheck = (p: Pen) => { p.stroke([[40, 160], [120, 240], [270, 60]], 46, INK); p.stroke([[40, 160], [120, 240], [270, 60]], 30, "#4aae4a"); };
/** heat shimmer lines rising, ph animates, 400 x 300 */
export const fxHeat = (p: Pen, ph: number) => {
  for (let k = 0; k < 4; k++) { const pts: [number, number][] = []; for (let j = 0; j <= 10; j++) pts.push([60 + 95 * k + 14 * Math.sin(j * 0.9 + ph * 7 + k), 280 - 25 * j]); p.stroke(pts, 9, "rgba(255,170,90,0.9)"); }
};
