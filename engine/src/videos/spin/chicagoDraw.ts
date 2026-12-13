// Effect cards of "The Great Chicago Fire" (our own drawings, no lettering).
import { Pen, INK } from "./toon";

/** a tongue of fire; ph 0..1 animates the flicker; 300 x 400 (soft edges look best) */
export const fxFlame = (p: Pen, ph: number) => {
  const w = (k: number) => 14 * Math.sin(ph * Math.PI * 2 + k);
  p.poly([[40, 390], [260, 390], [270 + w(1), 250], [215 + w(2), 150], [190 + w(3), 40], [150 + w(4), 120], [110 + w(5), 30], [80 + w(6), 170], [30 + w(7), 260]], "#e8542a", 0);
  p.poly([[80, 390], [220, 390], [225 + w(2), 280], [185 + w(4), 190], [160 + w(1), 110], [130 + w(3), 200], [90 + w(5), 250]], "#f39a2a", 0);
  p.poly([[115, 390], [185, 390], [190 + w(3), 320], [160 + w(5), 240], [140 + w(2), 300], [110 + w(4), 330]], "#ffe07a", 0);
};
/** a glowing ember, 120 x 120 */
export const fxEmber = (p: Pen) => { p.ell(60, 60, 42, 30, "#f39a2a", 6); p.ell(60, 60, 22, 15, "#ffe07a", 0); };
/** a black-and-white cow seen from the side, facing right; kick 0..1 lifts the back leg; 520 x 380 */
export const fxCow = (p: Pen, kick: number, shock = false) => {
  const leg = (x: number, a: number) => p.stroke([[x, 250], [x + 70 * Math.sin(a), 250 + 100 * Math.cos(a)]], 22, "#f4f1ea");
  leg(150, 0); leg(330, 0); leg(370, 0); leg(110, -1.6 * kick);
  p.stroke([[90, 170], [55, 200], [45, 260]], 10, "#f4f1ea");
  p.ell(240, 190, 160, 85, "#f4f1ea", 10);
  p.ell(200, 160, 40, 30, "#2a2a33", 0); p.ell(300, 220, 35, 26, "#2a2a33", 0); p.ell(150, 220, 25, 20, "#2a2a33", 0);
  p.ell(420, 130, 60, 52, "#f4f1ea", 10);
  p.ell(460, 150, 34, 26, "#f0b8c0", 7); p.dot(452, 150, 5, INK); p.dot(470, 150, 5, INK);
  p.stroke([[395, 85], [380, 55]], 10, "#e8d8b0"); p.stroke([[430, 82], [440, 52]], 10, "#e8d8b0");
  p.ell(412, 115, shock ? 11 : 8, shock ? 13 : 8, "#ffffff", 4); p.dot(412, 116, 5, INK);
  if (kick > 0.5) for (let k = 0; k < 3; k++) p.stroke([[20 + 14 * k, 210 - 30 * k], [0 + 14 * k, 190 - 30 * k]], 6, INK);
};
/** an oil lantern; lit glow; tip rotates it (0 upright, 1 lying on its side); 240 x 300 */
export const fxLantern = (p: Pen, tip: number) => {
  p.g.save(); p.g.translate(120, 250); p.g.rotate(tip * Math.PI / 2); p.g.translate(-120, -250);
  p.ell(120, 150, 70, 70, "rgba(255,210,90,0.45)", 0);
  p.arc(120, 70, 40, 40, 180, 360, 8);
  p.poly([[80, 90], [160, 90], [170, 240], [70, 240]], "#f4e8b0", 8);
  p.ell(120, 175, 16, 28, "#f39a2a", 0); p.ell(120, 182, 8, 14, "#ffe07a", 0);
  p.poly([[70, 240], [170, 240], [170, 262], [70, 262]], "#5a5a64", 6);
  p.poly([[78, 80], [162, 80], [162, 96], [78, 96]], "#5a5a64", 6);
  p.g.restore();
};
/** a cartoon "boom" starburst (no letters), 400 x 400 */
export const fxBoom = (p: Pen) => {
  const pts: [number, number][] = []; for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, r = k % 2 ? 110 : 185; pts.push([200 + r * Math.cos(a), 200 + r * Math.sin(a)]); }
  p.poly(pts, "#f39a2a", 10);
  const p2 = pts.map(([x, y]) => [200 + (x - 200) * 0.55, 200 + (y - 200) * 0.55] as [number, number]); p.poly(p2, "#ffe07a", 0);
};
/** a newspaper front page with a big cow picture (columns of grey lines, no words); 420 x 520 */
export const fxPaper = (p: Pen) => {
  p.poly([[20, 20], [400, 20], [400, 500], [20, 500]], "#f4ecdc", 10);
  p.poly([[40, 40], [380, 40], [380, 100], [40, 100]], "#2a2a33", 0);
  p.poly([[50, 120], [370, 120], [370, 300], [50, 300]], "#e0d6c2", 5);
  p.g.save(); p.g.translate(70, 140); p.g.scale(0.55, 0.42); fxCow(p, 1); p.g.restore();
  for (let r = 0; r < 8; r++) for (const x0 of [50, 220]) p.stroke([[x0, 330 + 20 * r], [x0 + 150, 330 + 20 * r]], 7, "#9a9488");
};
/** a cartoon on an easel: a cow with a lantern and a woman with a pail (simple sketch); 380 x 420 */
export const fxCartoon = (p: Pen, done: number) => {
  p.stroke([[80, 410], [190, 40], [300, 410]], 14, "#7a4a2a");
  p.poly([[40, 40], [340, 40], [340, 300], [40, 300]], "#fbf6ea", 9);
  if (done > 0.2) { p.g.save(); p.g.translate(60, 110); p.g.scale(0.4, 0.4); fxCow(p, 1); p.g.restore(); }
  if (done > 0.5) { p.g.save(); p.g.translate(90, 140); p.g.scale(0.4, 0.4); fxLantern(p, 1); p.g.restore(); }
  if (done > 0.8) { p.ell(280, 140, 26, 26, "#f0c8a0", 6); p.poly([[255, 170], [305, 170], [320, 270], [240, 270]], "#3a3a44", 6); p.stroke([[262, 132], [276, 140]], 5, INK); p.stroke([[290, 132], [282, 140]], 5, INK); }
};
/** rain streaks; ph animates; 400 x 400 (soft) */
export const fxRain = (p: Pen, ph: number) => { for (let k = 0; k < 26; k++) { const x = (k * 53) % 400, y = ((k * 97) % 400 + ph * 400) % 420 - 20; p.stroke([[x, y], [x - 12, y + 46]], 6, "rgba(200,225,250,0.85)"); } };
/** a pointing laugh mark (three arcs), from the pigeon short's laugh; ph animates; 300 x 300 */
export const fxHaha = (p: Pen, ph: number) => { for (let k = 0; k < 3; k++) { const y = 70 + 75 * k + 8 * Math.sin(ph * 6 + k); p.arc(150, y, 70, 26, 20, 160, 12, "#f3c64a"); p.arc(150, y, 70, 26, 20, 160, 4, INK); } };
/** a coin, 200 x 200 */
export const fxCoin = (p: Pen) => { p.ell(100, 100, 80, 80, "#f3c64a", 10); p.ell(100, 100, 50, 50, null, 6); };
/** a big green check, 300 x 300 */
export const fxCheck = (p: Pen) => { p.stroke([[40, 160], [120, 250], [270, 50]], 54, INK); p.stroke([[40, 160], [120, 250], [270, 50]], 36, "#3aa84a"); };
/** a red X, 300 x 300 */
export const fxX = (p: Pen) => { p.stroke([[40, 40], [260, 260]], 46, INK); p.stroke([[260, 40], [40, 260]], 46, INK); p.stroke([[40, 40], [260, 260]], 30, "#d9342b"); p.stroke([[260, 40], [40, 260]], 30, "#d9342b"); };
/** a grave stone with a flower, 300 x 340 */
export const fxGrave = (p: Pen) => { p.poly([[70, 330], [70, 120], [100, 70], [200, 70], [230, 120], [230, 330]], "#a8a49c", 9); p.stroke([[150, 120], [150, 220]], 14, "#7a7670"); p.stroke([[115, 155], [185, 155]], 14, "#7a7670"); p.ell(260, 300, 16, 16, "#d9342b", 5); p.stroke([[260, 316], [260, 336]], 5, "#3a8a3a"); };
/** a street house address sign shape: a big question mark is lettering, so instead a fire wagon bell; 220 x 220 */
export const fxBell = (p: Pen, ph: number) => { p.g.save(); p.g.translate(110, 40); p.g.rotate(0.4 * Math.sin(ph * Math.PI * 2)); p.g.translate(-110, -40); p.poly([[50, 170], [70, 60], [110, 40], [150, 60], [170, 170]], "#d8b44a", 9); p.ell(110, 180, 18, 18, "#8a6a2a", 6); p.g.restore(); };
