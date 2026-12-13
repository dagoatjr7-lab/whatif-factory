// Props of "The Emu War", built in code: the army truck (1930s, olive, gun mount on the tray), the Lewis gun on its
// tripod, ammunition boxes, wheat tufts, the veranda table, brass shells, marbles + their bag, fence posts.
import * as THREE from "three";
import { lam, boxGeo, V } from "./build";
import { ctex } from "./paint";
import { INK } from "./toon";

const add = (grp: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; grp.add(x); return x; };
const cyl = (r0: number, r1: number, h: number, n = 16) => new THREE.CylinderGeometry(r0, r1, h, n);

/** Lewis gun: fat finned barrel shroud, pan magazine on top, butt stock, on a short tripod. Muzzle along local +z. */
export const makeLewis = () => {
  const root = new THREE.Group(), gun = new THREE.Group();
  const steel = lam("lewisSteel", () => ({ color: "#3b3f47" })), wood = lam("lewisWood", () => ({ color: "#8a5a34" })), pan = lam("lewisPan", () => ({ color: "#2f3238" }));
  const shroud = cyl(0.07, 0.07, 0.75, 18); shroud.rotateX(Math.PI / 2); shroud.translate(0, 0, 0.42); add(gun, shroud, steel);
  const muzzle = cyl(0.025, 0.025, 0.2, 10); muzzle.rotateX(Math.PI / 2); muzzle.translate(0, 0, 0.88); add(gun, muzzle, steel);
  add(gun, boxGeo(V(-0.06, -0.07, -0.3), V(0.06, 0.07, 0.06)), steel); // receiver
  const p = cyl(0.17, 0.17, 0.06, 28); p.translate(0, 0.1, -0.05); add(gun, p, pan);
  const hub = cyl(0.04, 0.04, 0.08, 12); hub.translate(0, 0.12, -0.05); add(gun, hub, steel);
  add(gun, boxGeo(V(-0.045, -0.12, -0.75), V(0.045, 0.03, -0.3)), wood); // stock
  add(gun, boxGeo(V(-0.03, -0.2, -0.24), V(0.03, -0.06, -0.18)), wood); // grip
  gun.position.y = 0.82;
  root.add(gun);
  const leg = lam("tripod", () => ({ color: "#4a4e46" }));
  for (const a of [0, 2.1, 4.2]) {
    const l = cyl(0.025, 0.025, 0.95, 8); l.translate(0, -0.47, 0); l.rotateZ(0.42);
    const m = add(root, l, leg); m.rotation.y = a; m.position.y = 0.8;
  }
  return { root, gun };
};

const glassTex = () => ctex("truckGlass", 256, 128, (g) => {
  const gr = g.createLinearGradient(0, 0, 256, 128); gr.addColorStop(0, "#6f8aa8"); gr.addColorStop(1, "#33455e");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "rgba(235,245,255,0.5)"; g.lineWidth = 12; g.beginPath(); g.moveTo(40, 128); g.lineTo(120, 0); g.stroke();
});
/** 1930s army lorry, olive drab, canvas-less tray (front at local +x). withGun puts a Lewis gun on a post in the tray. */
export const makeArmyTruck = (withGun: boolean) => {
  const root = new THREE.Group(), body = new THREE.Group();
  const olive = lam("armyOlive", () => ({ color: "#6f7a4a" })), dark = lam("armyDark", () => ({ color: "#2e2f2a" })), tray = lam("armyTray", () => ({ color: "#7d6a46" }));
  const glass = lam("truckGlassM", () => ({ map: glassTex() })), tyre = lam("tyre", () => ({ color: "#23222a" })), hubM = lam("armyHub", () => ({ color: "#55603a" }));
  add(body, boxGeo(V(-2.8, 0.55, -0.9), V(2.9, 0.8, 0.9)), dark); // chassis
  // bonnet (rounded-ish) + mudguards
  add(body, boxGeo(V(1.7, 0.8, -0.55), V(2.95, 1.45, 0.55)), olive);
  add(body, boxGeo(V(2.9, 0.85, -0.45), V(3.0, 1.4, 0.45)), lam("radiator", () => ({ color: "#3a3d36" })));
  for (const s of [-1, 1]) add(body, boxGeo(V(1.9, 0.95, s * 0.95 - 0.18), V(2.95, 1.05, s * 0.95 + 0.18)), olive);
  // open cab: floor, seat back, windscreen frame + glass, roof
  add(body, boxGeo(V(0.6, 0.8, -0.95), V(1.7, 1.2, 0.95)), olive);
  add(body, boxGeo(V(0.55, 1.2, -0.95), V(0.75, 2.1, 0.95)), olive);
  add(body, boxGeo(V(1.66, 1.45, -0.85), V(1.72, 2.05, 0.85)), glass);
  add(body, boxGeo(V(0.55, 2.05, -1.0), V(1.8, 2.15, 1.0)), olive);
  for (const s of [-1, 1]) add(body, boxGeo(V(1.68, 1.45, s * 0.9 - 0.04), V(1.76, 2.1, s * 0.9 + 0.04)), olive);
  // tray: plank floor and low sides
  add(body, boxGeo(V(-2.85, 0.8, -1.05), V(0.5, 0.95, 1.05)), tray);
  for (const s of [-1, 1]) add(body, boxGeo(V(-2.85, 0.95, s * 1.05 - (s > 0 ? 0.08 : 0)), V(0.5, 1.45, s * 1.05 + (s < 0 ? 0.08 : 0))), tray);
  add(body, boxGeo(V(-2.85, 0.95, -1.05), V(-2.77, 1.45, 1.05)), tray);
  // white star / unit square on the door
  for (const s of [-1, 1]) add(body, boxGeo(V(0.9, 1.25, s * 0.96 - 0.01), V(1.3, 1.5, s * 0.96 + 0.01)), lam("armyBadge", () => ({ color: "#e8dfc8" })));
  // headlamps
  for (const s of [-1, 1]) { const h = cyl(0.13, 0.13, 0.1, 16); h.rotateZ(Math.PI / 2); h.translate(3.0, 1.55, s * 0.5); add(body, h, lam("headLamp", () => ({ color: "#fff4c8" }))); }
  // wheels (spoked look: dark tyre + olive hub)
  for (const s of [-1, 1]) for (const x of [-1.9, 2.2]) {
    const w = cyl(0.5, 0.5, 0.26, 22); w.rotateX(Math.PI / 2); w.translate(x, 0.5, s * 0.95); add(body, w, tyre);
    const hc = cyl(0.28, 0.28, 0.28, 16); hc.rotateX(Math.PI / 2); hc.translate(x, 0.5, s * 0.95); add(body, hc, hubM);
  }
  let gun: THREE.Group | null = null;
  if (withGun) {
    const post = cyl(0.06, 0.06, 0.8, 10); post.translate(-1.2, 1.35, 0); add(body, post, dark);
    const L = makeLewis(); L.root.children.slice(1).forEach((c) => (c.visible = false)); // no tripod legs on the truck
    L.root.position.set(-1.2, 0.95, 0); L.root.rotation.y = Math.PI / 2 + 0.15; // muzzle toward +x
    body.add(L.root); gun = L.gun;
  }
  root.add(body);
  return { root, body, gun };
};

// ---------------- ammunition boxes ----------------
const ammoTex = () => ctex("ammoBox", 512, 352, (g, r) => {
  g.fillStyle = "#6f7a4a"; g.fillRect(0, 0, 512, 352);
  for (let i = 0; i < 300; i++) { g.fillStyle = r() < 0.5 ? "rgba(40,40,30,0.15)" : "rgba(255,255,230,0.12)"; g.fillRect(r() * 512, r() * 352, 3, 3); }
  g.strokeStyle = "#3a3f28"; g.lineWidth = 16; g.strokeRect(8, 8, 496, 336);
  // pictogram: three brass cartridges
  for (let i = 0; i < 3; i++) {
    const x = 180 + i * 60;
    g.fillStyle = "#d9a83a"; g.strokeStyle = INK; g.lineWidth = 7;
    g.beginPath(); g.roundRect(x, 140, 40, 120, 6); g.fill(); g.stroke();
    g.fillStyle = "#b8743a"; g.beginPath(); g.moveTo(x, 140); g.quadraticCurveTo(x + 20, 70, x + 40, 140); g.closePath(); g.fill(); g.stroke();
  }
  g.fillStyle = "#e8dfc8"; g.fillRect(150, 290, 210, 14);
});
export const ammoGeo = () => new THREE.BoxGeometry(0.6, 0.36, 0.38);
export const ammoMat = () => lam("ammoM", () => ({ map: ammoTex() }));

// ---------------- wheat ----------------
const wheatTex = () => ctex("wheatTuft", 256, 256, (g, r) => {
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) {
    const x = 128 + (r() - 0.5) * 170, h = 170 + r() * 70, lean = (r() - 0.5) * 50, col = r() < 0.5 ? "#d8b04e" : "#e6c463";
    g.strokeStyle = r() < 0.5 ? "#b8913a" : "#c9a24a"; g.lineWidth = 4; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.3, 256 - h * 0.6, x + lean, 256 - h); g.stroke();
    // ear of wheat
    g.fillStyle = col; g.strokeStyle = "#7a5a22"; g.lineWidth = 2.5;
    g.beginPath(); g.ellipse(x + lean, 256 - h - 16, 7, 22, lean * 0.006, 0, 7); g.fill(); g.stroke();
  }
});
/** two crossed quads, 1 m wide x 1.15 m tall, base on y = 0 */
export const wheatGeo = () => {
  const a = new THREE.PlaneGeometry(1.0, 1.15).translate(0, 0.575, 0), b = a.clone().rotateY(Math.PI / 2);
  const pos: number[] = [], uv: number[] = [], nor: number[] = [];
  for (const g0 of [a, b, a.clone().rotateY(Math.PI), b.clone().rotateY(Math.PI)]) { // both windings: FrontSide only, so no flipped (dark) normals
    const g = g0.toNonIndexed();
    pos.push(...(g.attributes.position.array as Float32Array)); uv.push(...(g.attributes.uv.array as Float32Array));
    for (let i = 0; i < g.attributes.position.count; i++) nor.push(0, 1, 0); // up normals: lit like the ground
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return out;
};
export const wheatMat = () => new THREE.MeshLambertMaterial({ map: wheatTex(), alphaTest: 0.5, side: THREE.FrontSide });
export const dryGrassTex = () => ctex("dryTuft", 256, 256, (g, r) => {
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    const x = 128 + (r() - 0.5) * 150, h = 60 + r() * 120, lean = (r() - 0.5) * 80;
    g.strokeStyle = r() < 0.5 ? "#b9a05a" : "#a08a4a"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.3, 256 - h * 0.6, x + lean, 256 - h); g.stroke();
  }
});

// ---------------- veranda things ----------------
export const makeTable = () => {
  const root = new THREE.Group(), wood = lam("tableWood", () => ({ color: "#9a6a3e" }));
  add(root, boxGeo(V(-0.8, 0.72, -0.5), V(0.8, 0.78, 0.5)), wood);
  for (const [x, z] of [[-0.72, -0.42], [0.72, -0.42], [-0.72, 0.42], [0.72, 0.42]]) add(root, boxGeo(V(x - 0.04, 0, z - 0.04), V(x + 0.04, 0.72, z + 0.04)), wood);
  return root;
};
export const shellGeo = () => { const g = cyl(0.012, 0.012, 0.075, 8); g.translate(0, 0.0375, 0); return g; };
export const shellMat = () => lam("brass", () => ({ color: "#e0b040" }));
export const marbleGeo = () => new THREE.SphereGeometry(0.03, 14, 10);
export const MARBLE_COLS = ["#e2453c", "#2f8fd6", "#f3c64a", "#3fae6a", "#f08a2c", "#9a5ac9", "#f2efe6"];
export const bagGeo = () => {
  const g = new THREE.SphereGeometry(0.1, 16, 12);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y * 1.2 + (y > 0.05 ? 0.04 : 0)); if (y > 0.07) { p.setX(i, p.getX(i) * 0.35); p.setZ(i, p.getZ(i) * 0.35); } }
  g.computeVertexNormals(); g.translate(0, 0.12, 0);
  return g;
};
export const bagMat = () => lam("bagCloth", () => ({ color: "#b8955f" }));
