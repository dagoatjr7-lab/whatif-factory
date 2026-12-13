// Props of "It Rained Whale", all built in code: the sperm whale (intact / blown), whale chunks, Walter's car (and
// the dealer's cars), the highway truck, dynamite crates, the plunger, a boulder, a ketchup packet, the park sign and
// the dealer's billboard. Two-tone Lambert materials (shade.ts via build.ts lam) so the world ink outlines them.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lam, boxGeo, V } from "./build";
import { ctex } from "./paint";
import { Pen, INK } from "./toon";

const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------------- the whale ----------------
// 13.7 m sperm whale lying on its side along x (head at +x): square block head ~1/3 of the length, wrinkled slate
// skin, narrow lower jaw on the land side (-z), cartoon X eye on the upper flank, vertical flukes (it lies on its side).
export const WHALE_LEN = 14;
const PROFILE: [number, number][] = [[0, 0.05], [0.04, 0.22], [0.14, 0.38], [0.28, 0.7], [0.42, 1.12], [0.56, 1.3], [0.66, 1.36], [0.8, 1.36], [0.92, 1.32], [0.975, 1.2], [1, 0.9]];
const skinTex = () => ctex("whaleSkin", 2048, 512, (g, r) => {
  const W = 2048, H = 512;
  g.fillStyle = "#5d6473"; g.fillRect(0, 0, W, H);
  // ventral side (theta ~ pi = facing -z, the land) a little lighter
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.36, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(190,196,206,0.2)"); gr.addColorStop(0.64, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // prune wrinkles: short wavy strokes, dark and light
  for (let i = 0; i < 900; i++) {
    const x = r() * W, y = r() * H, l = 18 + r() * 40, dark = r() < 0.6;
    g.strokeStyle = dark ? "rgba(30,32,44,0.32)" : "rgba(200,206,222,0.18)"; g.lineWidth = 2 + r() * 2.5; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, y);
    for (let k = 1; k <= 4; k++) g.lineTo(x + (k * l) / 4, y + Math.sin(k * 1.7 + x) * 4);
    g.stroke();
  }
  // scars (pale) on the flanks
  for (let i = 0; i < 18; i++) { const x = 500 + r() * 1400, y = 60 + r() * 120; g.strokeStyle = "rgba(225,228,236,0.35)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + r() * 60, y + (r() - 0.5) * 30); g.stroke(); }
  // jaw on the land side: a narrow dark line with a white lip, from u .72 to .985 at theta ~ pi (+ a little down)
  const jy = 0.5 * H + 28;
  g.strokeStyle = "#f1ede4"; g.lineWidth = 16; g.lineCap = "round";
  g.beginPath(); g.moveTo(0.7 * W, jy + 6); g.quadraticCurveTo(0.86 * W, jy + 20, 0.985 * W, jy - 4); g.stroke();
  g.strokeStyle = "#241726"; g.lineWidth = 8;
  g.beginPath(); g.moveTo(0.7 * W, jy); g.quadraticCurveTo(0.86 * W, jy + 14, 0.985 * W, jy - 10); g.stroke();
  // X eye on the upper flank (theta ~ pi/2 + .35 rad toward the land), near the corner of the mouth
  const ex = 0.73 * W, ey = 0.68 * H;
  g.strokeStyle = "#241726"; g.lineWidth = 9;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(ex - 16, ey - 16 * s); g.lineTo(ex + 16, ey + 16 * s); g.stroke(); }
});
const fleshTex = () => ctex("whaleFlesh", 512, 512, (g, r) => {
  g.fillStyle = "#c2675b"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) { const x = r() * 512, y = r() * 512, s = 6 + r() * 22; g.fillStyle = r() < 0.5 ? "rgba(120,40,40,0.35)" : "rgba(255,210,190,0.35)"; g.beginPath(); g.ellipse(x, y, s, s * 0.6, r() * 3, 0, 7); g.fill(); }
  g.fillStyle = "rgba(245,225,200,0.6)"; g.fillRect(0, 0, 512, 40); // blubber layer at the rim
});
export const whaleMats = () => ({
  skin: lam("whaleSkin", () => ({ map: skinTex() })),
  flesh: lam("whaleFlesh", () => ({ map: fleshTex() })),
});
/** whale body, centred at the origin on the ground, along x. blown: a ragged crater torn out of the upper flank */
export const whaleGeo = (blown: boolean) => {
  const N = 72, M = 40, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const x0 = -WHALE_LEN / 2;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), r = lin(PROFILE, u), ex = 2 + 1.6 * Math.max(0, (u - 0.6) / 0.4); // squarer towards the head
    const ry = 0.86 * r, rz = r, cy = 0.78 * ry;
    for (let j = 0; j < M; j++) {
      const th = (j / M) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      let k = 1;
      if (blown) {
        const bump = Math.max(0, 1 - ((u - 0.47) / 0.17) ** 2);
        k = 1 - (0.5 + 0.12 * Math.sin(th * 7 + u * 40)) * bump * Math.max(0, s) ** 1.3;
      }
      const sc = Math.sign(c) * Math.abs(c) ** (2 / ex), ss = Math.sign(s) * Math.abs(s) ** (2 / ex);
      pos.push(x0 + u * WHALE_LEN, cy + ry * ss * k, rz * sc * (1 - 0.15 * (1 - k)));
      uv.push(u, j / M);
    }
  }
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + ((j + 1) % M), c = (i + 1) * M + ((j + 1) % M), d = (i + 1) * M + j;
    idx.push(a, d, c, a, c, b);
  }
  // caps: blunt head, pointed tail
  for (const [ring, sign] of [[N - 1, 1], [0, -1]] as const) {
    const ci = pos.length / 3, u = ring / (N - 1), r = lin(PROFILE, u);
    pos.push(x0 + u * WHALE_LEN + sign * 0.18 * r, 0.78 * 0.86 * r, 0); uv.push(u, 0.5);
    for (let j = 0; j < M; j++) { const a = ring * M + j, b = ring * M + ((j + 1) % M); if (sign > 0) idx.push(a, b, ci); else idx.push(b, a, ci); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
/** vertical flukes + one pectoral fin (the whale lies on its side) */
export const finsGeo = () => {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.bezierCurveTo(-0.6, 0.5, -1.7, 1.2, -2.0, 2.2); sh.bezierCurveTo(-1.3, 1.9, -0.9, 1.0, -0.55, 0.05);
  sh.bezierCurveTo(-0.9, -0.95, -1.3, -1.6, -1.95, -1.9); sh.bezierCurveTo(-1.6, -1.0, -0.6, -0.45, 0, 0);
  const fl = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 14 });
  fl.translate(-WHALE_LEN / 2 + 0.2, 0.7, -0.07);
  const pf = new THREE.SphereGeometry(1, 16, 10); pf.scale(0.75, 0.1, 0.3); pf.rotateZ(-0.5); pf.rotateY(0.4);
  pf.translate(2.6, 2.05, -0.7);
  return mergeGeometries([fl.toNonIndexed(), pf.toNonIndexed()].map((g) => { g.deleteAttribute("uv"); return g; }), false);
};
/** exposed flesh in the crater (a flattened lump that shows through the torn flank) */
export const craterGeo = () => {
  const g = new THREE.SphereGeometry(1, 28, 16);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const n = 1 + 0.12 * Math.sin(p.getX(i) * 9 + p.getZ(i) * 7); p.setXYZ(i, p.getX(i) * n, p.getY(i), p.getZ(i) * n); }
  g.scale(2.0, 0.5, 0.95); g.translate(-0.35, 1.25, 0);
  g.computeVertexNormals();
  return g;
};

// ---------------- chunks ----------------
export const chunkGeo = () => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 0.78 + 0.35 * hh(Math.round((x + 2) * 50 + (y + 2) * 7 + (z + 2) * 3), 4);
    p.setXYZ(i, x * n * 1.15, y * n * 0.75, z * n);
  }
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  const m = mergeVertices(g, 1e-4); m.computeVertexNormals();
  const q = m.attributes.position as THREE.BufferAttribute, col: number[] = [];
  const skin = new THREE.Color("#5d6473"), fat = new THREE.Color("#e58b7a"), c = new THREE.Color();
  for (let i = 0; i < q.count; i++) { const k = THREE.MathUtils.smoothstep(q.getY(i), -0.05, 0.25); c.copy(fat).lerp(skin, k); col.push(c.r, c.g, c.b); }
  m.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return m;
};
export const chunkMat = () => lam("chunkVC", () => ({ color: "#ffffff", vertexColors: true }));
export const finMat = () => lam("whaleFin", () => ({ color: "#5d6473" }));

// ---------------- cars ----------------
export type CarParts = { root: THREE.Group; cabin: THREE.Group; body: THREE.Group };
const glassTex = () => ctex("carGlass", 256, 128, (g) => {
  const gr = g.createLinearGradient(0, 0, 256, 128); gr.addColorStop(0, "#5b7aa6"); gr.addColorStop(0.5, "#33456a"); gr.addColorStop(1, "#2a3858");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "rgba(235,245,255,0.55)"; g.lineWidth = 14; g.beginPath(); g.moveTo(40, 128); g.lineTo(120, 0); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(80, 128); g.lineTo(150, 10); g.stroke();
});
/** 1970 full-size sedan, 5.6 m, along local x (front at +x), wheels on y = 0. body / cabin colours */
export const makeCar = (key: string, body: string, roof: string): CarParts => {
  const root = new THREE.Group(), bodyG = new THREE.Group(), cabin = new THREE.Group();
  const paint = lam("carPaint" + body, () => ({ color: body })), top = lam("carRoof" + roof, () => ({ color: roof }));
  const chrome = lam("chrome", () => ({ color: "#d9dde3" })), tyre = lam("tyre", () => ({ color: "#23222a" }));
  const glass = lam("carGlassM", () => ({ map: glassTex() })), red = lam("tailLight", () => ({ color: "#d8343a" })), lamp = lam("headLamp", () => ({ color: "#fff4c8" }));
  const add = (grp: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; grp.add(mesh); return mesh; };
  add(bodyG, boxGeo(V(-2.8, 0.34, -0.99), V(2.8, 0.92, 0.99)), paint); // body
  add(bodyG, boxGeo(V(1.1, 0.92, -0.97), V(2.78, 0.98, 0.97)), paint); // hood crease
  add(bodyG, boxGeo(V(-2.78, 0.92, -0.97), V(-1.55, 0.97, 0.97)), paint); // trunk lid
  add(bodyG, boxGeo(V(-2.82, 0.6, -1.0), V(2.82, 0.66, 1.0)), chrome); // side trim
  add(bodyG, boxGeo(V(2.8, 0.3, -1.0), V(2.94, 0.5, 1.0)), chrome); // bumpers
  add(bodyG, boxGeo(V(-2.94, 0.3, -1.0), V(-2.8, 0.5, 1.0)), chrome);
  add(bodyG, boxGeo(V(2.8, 0.54, -0.72), V(2.84, 0.86, 0.72)), lam("grille", () => ({ color: "#3a3a44" })));
  for (const s of [-1, 1]) {
    const hl = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16); hl.rotateZ(Math.PI / 2); hl.translate(2.83, 0.72, s * 0.8); add(bodyG, hl, lamp);
    add(bodyG, boxGeo(V(-2.86, 0.62, s * 0.92 - 0.12), V(-2.8, 0.86, s * 0.92 + 0.12)), red);
    for (const x of [-1.75, 1.75]) {
      const w = new THREE.CylinderGeometry(0.37, 0.37, 0.26, 22); w.rotateX(Math.PI / 2); w.translate(x, 0.37, s * 0.9); add(bodyG, w, tyre);
      const hc = new THREE.CylinderGeometry(0.2, 0.2, 0.28, 18); hc.rotateX(Math.PI / 2); hc.translate(x, 0.37, s * 0.9); add(bodyG, hc, chrome);
    }
  }
  // cabin: tinted glass block, roof slab and pillars; scaled down in y about the belt line when the chunk lands
  const gl = new THREE.BoxGeometry(2.3, 0.5, 1.7, 1, 1, 1);
  const p = gl.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 0.72 - 0.15);
  gl.computeVertexNormals(); gl.translate(-0.2, 0.25, 0);
  add(cabin, gl, glass);
  add(cabin, boxGeo(V(-1.18, 0.48, -0.88), V(0.5, 0.58, 0.88), 0, true), top);
  for (const s of [-1, 1]) add(cabin, boxGeo(V(-1.2, 0, s * 0.86 - 0.05), V(-1.02, 0.5, s * 0.86 + 0.05)), top);
  cabin.position.y = 0.97;
  bodyG.add(cabin);
  root.add(bodyG);
  root.name = key;
  return { root, cabin, body: bodyG };
};
/** the 300-pound chunk sits on the roof: cabin squashed, body sagging in the middle */
export const crushCar = (c: CarParts, k: number) => {
  c.cabin.scale.set(1 + 0.1 * k, 1 - 0.8 * k, 1 + 0.1 * k);
  c.body.scale.set(1, 1 - 0.22 * k, 1 + 0.05 * k);
  c.body.rotation.z = 0;
};

// ---------------- the highway department's dump truck ----------------
export const makeTruck = () => {
  const root = new THREE.Group();
  const orange = lam("truckOrange", () => ({ color: "#ee8a2a" })), dark = lam("truckDark", () => ({ color: "#2e2c34" }));
  const glass = lam("carGlassM", () => ({ map: glassTex() })), bed = lam("truckBed", () => ({ color: "#c86f2a" })), white = lam("truckWhite", () => ({ color: "#f3efe6" }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); };
  add(boxGeo(V(-3.2, 0.55, -1.1), V(3.4, 0.85, 1.1)), dark); // chassis
  add(boxGeo(V(1.5, 0.85, -1.15), V(3.45, 2.7, 1.15)), orange); // cab
  add(boxGeo(V(2.4, 1.75, -1.17), V(3.47, 2.45, 1.17)), glass); // windows
  add(boxGeo(V(1.5, 1.05, -1.17), V(3.45, 1.18, 1.17)), white); // stripe
  add(boxGeo(V(-3.2, 0.85, -1.2), V(1.3, 1.05, 1.2)), bed);
  for (const s of [-1, 1]) add(boxGeo(V(-3.2, 1.05, s * 1.2 - (s > 0 ? 0.12 : 0)), V(1.3, 2.1, s * 1.2 + (s < 0 ? 0.12 : 0))), bed);
  add(boxGeo(V(1.18, 1.05, -1.2), V(1.3, 2.4, 1.2)), bed);
  add(boxGeo(V(-3.2, 1.05, -1.2), V(-3.08, 2.1, 1.2)), bed);
  for (const s of [-1, 1]) for (const x of [-2.2, -1.1, 2.5]) {
    const w = new THREE.CylinderGeometry(0.52, 0.52, 0.34, 22); w.rotateX(Math.PI / 2); w.translate(x, 0.52, s * 1.0); add(w, lam("tyre", () => ({ color: "#23222a" })));
    const hc = new THREE.CylinderGeometry(0.22, 0.22, 0.36, 16); hc.rotateX(Math.PI / 2); hc.translate(x, 0.52, s * 1.0); add(hc, lam("hubYellow", () => ({ color: "#e8c53a" })));
  }
  add(boxGeo(V(3.45, 0.5, -1.15), V(3.6, 0.75, 1.15)), lam("chrome", () => ({ color: "#d9dde3" })));
  return root;
};

// ---------------- small props ----------------
const crateTex = () => ctex("crate", 512, 352, (g, r) => {
  g.fillStyle = "#c79a5e"; g.fillRect(0, 0, 512, 352);
  for (let y = 0; y < 352; y += 88) { g.fillStyle = `rgba(90,55,25,${0.12 + r() * 0.1})`; g.fillRect(0, y, 512, 6); }
  g.strokeStyle = "#5a3a22"; g.lineWidth = 18; g.strokeRect(9, 9, 494, 334);
  // pictogram: a bundle of red sticks with a fuse
  for (let i = 0; i < 4; i++) { g.fillStyle = "#d23a32"; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.roundRect(150 + i * 54, 108, 44, 150, 12); g.fill(); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(258, 108); g.quadraticCurveTo(280, 60, 330, 66); g.stroke();
  g.fillStyle = "#ffd84a"; g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5, rr = k % 2 ? 9 : 22; g.lineTo(336 + rr * Math.cos(a), 62 + rr * Math.sin(a)); } g.closePath(); g.fill();
  g.fillStyle = "#f3eee2"; g.fillRect(140, 180, 230, 16);
});
export const crateGeo = () => new THREE.BoxGeometry(0.62, 0.42, 0.42);
export const crateMat = () => lam("crateM", () => ({ map: crateTex() }));
/** crate k of the stack beside the whale (3 rows of up to 7, against the land-side flank) */
export const crateSpot = (k: number): [number, number, number, number] => {
  const row = Math.floor(k / 8), i = k % 8, layer = row;
  return [-2.6 + i * 0.68 + layer * 0.3 + (hh(k, 2) - 0.5) * 0.06, 0.21 + layer * 0.42, 10.45 - 0.02 * layer - (hh(k, 3) - 0.5) * 0.04 - 0.55 * (row === 0 ? 0 : 0), (hh(k, 4) - 0.5) * 0.12];
};

export const makePlunger = () => {
  const root = new THREE.Group(), handle = new THREE.Group();
  const wood = lam("plungerBox", () => ({ color: "#a2643a" })), metal = lam("plungerMetal", () => ({ color: "#3e4250" }));
  const m = (g: THREE.BufferGeometry, mat: THREE.Material, grp = root) => { const x = new THREE.Mesh(g, mat); x.castShadow = x.receiveShadow = true; grp.add(x); };
  m(boxGeo(V(-0.24, 0, -0.18), V(0.24, 0.36, 0.18), 0, true), wood);
  m(boxGeo(V(-0.25, 0.34, -0.19), V(0.25, 0.38, 0.19)), metal);
  m(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8).translate(0, -0.05, 0), metal, handle);
  const bar = new THREE.CylinderGeometry(0.035, 0.035, 0.46, 10); bar.rotateZ(Math.PI / 2); bar.translate(0, 0.2, 0);
  m(bar, metal, handle);
  handle.position.y = 0.55;
  root.add(handle);
  return { root, handle };
};
export const boulderGeo = () => {
  const g = new THREE.IcosahedronGeometry(1.35, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.1 * Math.sin(x * 3.1 + z * 2.3) + 0.06 * Math.sin(y * 5 + x * 4);
    p.setXYZ(i, x * n * 1.15, Math.max(-0.2, y * n * 0.82), z * n);
  }
  g.computeVertexNormals(); g.translate(0, 1.05, 0);
  return g;
};
const packetTex = () => ctex("packet", 512, 352, (g) => {
  g.fillStyle = "#d8322e"; g.fillRect(0, 0, 512, 352);
  g.fillStyle = "#f6f0e4"; g.beginPath(); g.roundRect(30, 30, 452, 292, 30); g.fill();
  g.fillStyle = "#d8322e"; g.strokeStyle = INK; g.lineWidth = 9;
  g.beginPath(); g.ellipse(256, 186, 98, 84, 0, 0, 7); g.fill(); g.stroke(); // tomato
  g.fillStyle = "#3f9a45"; g.beginPath();
  for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, rr = k % 2 ? 14 : 44; g.lineTo(256 + rr * Math.cos(a), 108 + rr * 0.55 * Math.sin(a)); }
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "rgba(255,255,255,0.55)"; g.beginPath(); g.ellipse(218, 160, 22, 14, -0.5, 0, 7); g.fill();
  // crimped ends
  g.strokeStyle = "rgba(90,10,10,0.45)"; g.lineWidth = 4;
  for (let y = 6; y < 352; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(22, y + 7); g.stroke(); g.beginPath(); g.moveTo(512, y); g.lineTo(490, y + 7); g.stroke(); }
});
export const packetGeo = () => {
  const g = new THREE.BoxGeometry(0.9, 0.14, 0.62, 8, 2, 6);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { // pillow: thinner at the edges
    const x = p.getX(i) / 0.45, z = p.getZ(i) / 0.31, k = Math.max(0.25, 1 - Math.max(Math.abs(x), Math.abs(z)) ** 4);
    p.setY(i, p.getY(i) * k);
  }
  g.computeVertexNormals(); g.translate(0, 0.07, 0);
  return g;
};
export const packetMat = () => lam("packetM", () => ({ map: packetTex() }));

// ---------------- signs (unlit painted faces, so a side sun cannot grey them) ----------------
const signBoard = (p: Pen, W: number, H: number, bg: string) => {
  const g = p.g;
  g.fillStyle = bg; g.beginPath(); g.roundRect(14, 14, W - 28, H - 28, 34); g.fill();
  g.strokeStyle = INK; g.lineWidth = 16; g.stroke();
};
/** cartoon whale for the signs (side view, facing right) */
const toonWhale = (p: Pen, cx: number, cy: number, s: number, happy: boolean, col = "#5d7fb8") => {
  const g = p.g;
  g.save(); g.translate(cx, cy); g.scale(s, s);
  g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 12; g.lineJoin = "round";
  g.beginPath(); g.moveTo(-230, 10); g.bezierCurveTo(-200, -90, 30, -120, 150, -100); g.lineTo(220, -96); g.bezierCurveTo(250, -60, 250, 40, 220, 70);
  g.bezierCurveTo(100, 100, -120, 90, -200, 40); g.lineTo(-300, -40); g.lineTo(-310, 70); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#e9eef6"; g.beginPath(); g.moveTo(-120, 60); g.bezierCurveTo(0, 90, 160, 80, 222, 60); g.bezierCurveTo(150, 40, 0, 40, -120, 60); g.fill();
  if (happy) {
    g.fillStyle = INK; g.beginPath(); g.ellipse(150, -30, 13, 17, 0, 0, 7); g.fill();
    g.lineWidth = 10; g.beginPath(); g.arc(160, 10, 46, 0.25, 1.35); g.stroke();
  } else {
    g.lineWidth = 9; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(138, -42 * 1 + k * 12); g.lineTo(162, -18 - k * 12); g.stroke(); }
  }
  g.restore();
};
const burst = (p: Pen, cx: number, cy: number, r: number, col: string, n = 12) => {
  const g = p.g;
  g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 10; g.beginPath();
  for (let k = 0; k < n * 2; k++) { const a = (k * Math.PI) / n, rr = k % 2 ? r * 0.55 : r; g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
  g.closePath(); g.fill(); g.stroke();
};
/** park sign: a whale over a cartoon blast, flowers along the bottom (text-free) */
export const parkSignTex = () => ctex("parkSign", 1024, 600, (g) => {
  const p = new Pen(g);
  signBoard(p, 1024, 600, "#f3e6c4");
  burst(p, 512, 270, 210, "#ffcf4a", 14);
  burst(p, 512, 270, 120, "#ff8a3a", 10);
  toonWhale(p, 512, 280, 0.95, false);
  for (let x = 90; x < 960; x += 85) { g.fillStyle = ["#e2453c", "#f3c64a", "#7b5ac9"][(x / 85) % 3 | 0]; g.beginPath(); g.arc(x, 520, 18, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); }
});
/** the dealer's billboard: a grinning whale giving a fin's thumbs-up beside a shiny car, stars (text-free) */
export const billboardTex = () => ctex("billboard", 1600, 800, (g) => {
  const p = new Pen(g);
  signBoard(p, 1600, 800, "#8fd0f0");
  g.fillStyle = "#fbe28a"; g.beginPath(); g.ellipse(800, 760, 820, 170, 0, 0, 7); g.fill();
  toonWhale(p, 560, 400, 1.35, true, "#4a78c4");
  // flipper thumbs-up
  g.fillStyle = "#4a78c4"; g.strokeStyle = INK; g.lineWidth = 12;
  g.beginPath(); g.moveTo(620, 470); g.bezierCurveTo(700, 420, 760, 360, 770, 300); g.bezierCurveTo(800, 300, 810, 340, 790, 380); g.lineTo(850, 390);
  g.bezierCurveTo(880, 420, 860, 470, 830, 480); g.bezierCurveTo(760, 520, 680, 520, 620, 470); g.closePath(); g.fill(); g.stroke();
  // car
  g.fillStyle = "#2f9a8a"; g.beginPath(); g.roundRect(1000, 470, 470, 120, 30); g.fill(); g.stroke();
  g.fillStyle = "#f3f0e8"; g.beginPath(); g.moveTo(1090, 470); g.lineTo(1140, 400); g.lineTo(1330, 400); g.lineTo(1380, 470); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#3b4a6a"; g.beginPath(); g.moveTo(1120, 466); g.lineTo(1155, 418); g.lineTo(1225, 418); g.lineTo(1225, 466); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(1245, 466); g.lineTo(1245, 418); g.lineTo(1320, 418); g.lineTo(1350, 466); g.closePath(); g.fill();
  for (const x of [1100, 1370]) { g.fillStyle = "#23222a"; g.beginPath(); g.arc(x, 595, 48, 0, 7); g.fill(); g.fillStyle = "#d9dde3"; g.beginPath(); g.arc(x, 595, 20, 0, 7); g.fill(); }
  for (const [x, y, r] of [[1060, 170, 50], [1330, 250, 36], [250, 160, 40], [1460, 120, 30]]) burst(p, x, y, r, "#fff3a0", 5);
});
