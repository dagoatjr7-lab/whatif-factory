// Drawings for "What If the Sun Rose in the West?": the retrograde arrow, a hurricane spiral seen from above, the
// pale Moon on the wrong horizon, an ocean current and the desert-area plaque. Same Pen house style as the rest.
import { Pen } from "./toon";

type P2 = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;

/** curved arrow turning the other way (east to west) on a 760 x 380 canvas */
export const fxArrowBack = (p: Pen) => {
  // mirrored copy of the spin arrow: the hook opens left, the head points down-left
  p.arc(380, 150, 300, 110, 20, 160, 34, "#2a1f2c");
  p.arc(380, 150, 300, 110, 20, 160, 22, "#ffd84a");
  const a = rad(160), x = 380 + 300 * Math.cos(a), y = 150 + 110 * Math.sin(a);
  p.poly([[x - 52, y - 30], [x + 30, y + 46], [x + 26, y - 44]], "#ffd84a", 9);
};

/** the Moon low over the sea: pale disc, soft halo, ink rim, a few craters (400 x 400) */
export const fxMoonDisc = (p: Pen) => {
  const g = p.g;
  const halo = g.createRadialGradient(200, 200, 120, 200, 200, 200);
  halo.addColorStop(0, "rgba(255,248,220,0.45)");
  halo.addColorStop(1, "rgba(255,248,220,0)");
  g.fillStyle = halo; g.beginPath(); g.arc(200, 200, 200, 0, 7); g.fill();
  p.ell(200, 200, 150, 150, "#f2eee2", 11);
  p.ell(196, 194, 150, 150, null, 0);
  // shade the lower-left limb a touch
  g.save(); g.beginPath(); g.arc(200, 200, 150, 0, 7); g.clip();
  const sh = g.createLinearGradient(80, 80, 320, 330);
  sh.addColorStop(0, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(168,164,182,0.45)");
  g.fillStyle = sh; g.fillRect(50, 50, 300, 300); g.restore();
  const craters: [number, number, number][] = [[160, 150, 26], [240, 190, 18], [205, 250, 30], [145, 230, 15], [258, 128, 12]];
  for (const [x, y, r] of craters) { p.ell(x, y, r, r * 0.92, "#d8d3d2", 0); p.arc(x - 2, y - 2, r * 0.9, r * 0.9, 200, 330, 5, "rgba(255,255,255,0.8)"); }
  p.ell(200, 200, 150, 150, null, 11);
};

/** a hurricane seen from above (600 x 600); `turn` is the clockwise rotation in radians */
export const fxSpiral = (p: Pen, turn: number) => {
  const cx = 300, cy = 300;
  for (let arm = 0; arm < 3; arm++) {
    const pts: P2[] = [];
    for (let i = 0; i <= 26; i++) {
      const u = i / 26, a = turn + (arm / 3) * Math.PI * 2 + u * Math.PI * 2.4, r = 26 + 250 * u;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    p.line(pts, "#f7f4ea", 26);
    // a smaller inner streak so the spiral reads even at thumbnail size
    const inner: P2[] = pts.slice(4).map(([x, y]) => [cx + (x - cx) * 0.7, cy + (y - cy) * 0.7] as P2);
    p.line(inner, "#d7d2c6", 10);
  }
  p.ell(cx, cy, 34, 34, "#ffffff", 9);
  p.ell(cx, cy, 12, 12, "#2a1f2c", 0);
};

/** an ocean current: a long S-curved band with a big arrowhead, 900 x 300; dir 1 points right, -1 left */
export const fxCurrent = (p: Pen, col: string, dir: 1 | -1) => {
  const pts: P2[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20, x = 80 + 690 * u, y = 150 + 58 * Math.sin(u * Math.PI * 2 + 0.6);
    pts.push([x, y]);
  }
  const path = dir === 1 ? pts : pts.map(([x, y]) => [980 - x, y] as P2);
  p.line(path, col, 46);
  const [hx, hy] = path[path.length - 1], [px, py] = path[path.length - 4];
  const a = Math.atan2(hy - py, hx - px);
  const head: P2[] = [
    [hx + 46 * Math.cos(a), hy + 46 * Math.sin(a)],
    [hx - 44 * Math.cos(a) + 52 * Math.cos(a + Math.PI / 2), hy - 44 * Math.sin(a) + 52 * Math.sin(a + Math.PI / 2)],
    [hx - 44 * Math.cos(a) - 52 * Math.cos(a + Math.PI / 2), hy - 44 * Math.sin(a) - 52 * Math.sin(a + Math.PI / 2)],
  ];
  p.poly(head, col, 9);
};

/** the desert-area card: 42 -> 31 million square kilometres (760 x 480, plum card, yellow rim) */
export const fxPlaque = (p: Pen, t: number) => {
  const g = p.g;
  const w = 700, h = 420, x = 30, y = 30, r = 38;
  const rr = (x0: number, y0: number, w0: number, h0: number, k: number) => {
    g.beginPath();
    g.moveTo(x0 + k, y0); g.lineTo(x0 + w0 - k, y0); g.quadraticCurveTo(x0 + w0, y0, x0 + w0, y0 + k);
    g.lineTo(x0 + w0, y0 + h0 - k); g.quadraticCurveTo(x0 + w0, y0 + h0, x0 + w0 - k, y0 + h0);
    g.lineTo(x0 + k, y0 + h0); g.quadraticCurveTo(x0, y0 + h0, x0, y0 + h0 - k);
    g.lineTo(x0, y0 + k); g.quadraticCurveTo(x0, y0, x0 + k, y0); g.closePath();
  };
  g.save();
  rr(x, y, w, h, r);
  g.fillStyle = "#2a2233"; g.fill();
  g.lineWidth = 10; g.strokeStyle = "#ffd84a"; g.stroke();
  g.restore();
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '900 52px "Arial Black", "Segoe UI Black", sans-serif';
  g.fillStyle = "#ffd84a"; g.fillText("DESERTS", 380, 108);
  const face = "#ffffff";
  g.font = '900 132px "Arial Black", "Segoe UI Black", sans-serif';
  g.lineWidth = 16; g.strokeStyle = "#241726";
  g.strokeText("42", 190, 250); g.fillStyle = face; g.fillText("42", 190, 250);
  g.strokeText("31", 570, 250); g.fillText("31", 570, 250);
  g.font = '900 90px "Arial Black", "Segoe UI Black", sans-serif';
  g.strokeStyle = "#241726"; g.lineWidth = 12; g.strokeText(">", 380, 240); g.fillStyle = "#ffd84a"; g.fillText(">", 380, 240);
  g.font = '900 40px "Arial Black", "Segoe UI Black", sans-serif';
  g.fillStyle = "#cfc6e0"; g.fillText("MILLION KM²", 380, 356);
  // a little growth pop on the number pair
  if (t < 1) { g.strokeStyle = "rgba(255,216,74,0.8)"; g.lineWidth = 6; g.strokeRect(60, 300, 640, 6); }
};
