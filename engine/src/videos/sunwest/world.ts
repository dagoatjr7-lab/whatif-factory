// The whole place of "What If the Earth Stopped Spinning?" as one three.js scene: a seaside town street on the
// ocean, a car and one house that can take off, a lamppost, the snowy pole far west, and out east, in space, the
// planet (painted continents, a second "ring of land" skin), its glowing equator, a tidal bulge, the Moon and stars.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, Ray, house, prop, withSight } from "./build";
import { ctex, rng, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { makeCar, CarParts } from "./props";
import {
  FPS, SHOTS, camAt, ShotDef, F, SHORE, HOUSE, CAR, LAMP, GLOBE, GR, MOON, MR, POLE, isSpace, spinAt, ringAt, seaAt, retroAt, greenAt, launch,
} from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "plant_bushLarge", "plant_bushDetailed", "plant_bush"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

// ---------------- painted ground ----------------
const speckle = (key: string, base: string, a: string, b: string, blobs: string[]) => ctex(key, 1024, 1024, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 80; i++) { const x = r() * 1024, y = r() * 1024, s = 40 + r() * 160; g.fillStyle = blobs[i % blobs.length]; g.beginPath(); g.ellipse(x, y, s, s * 0.6, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 3000; i++) { g.fillStyle = r() < 0.5 ? a : b; g.fillRect(r() * 1024, r() * 1024, 2, 2); }
});
const paveTex = () => ctex("paveSP", 1024, 1024, (g, r) => {
  g.fillStyle = "#c9b89a"; g.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y += 64) for (let x = (y / 64) % 2 ? 0 : 64; x < 1024; x += 128) { g.fillStyle = `rgba(${150 + r() * 40},${130 + r() * 30},${100 + r() * 30},0.35)`; g.fillRect(x + 3, y + 3, 122, 58); }
  g.strokeStyle = "rgba(70,55,45,0.55)"; g.lineWidth = 4;
  for (let y = 0; y <= 1024; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  for (let y = 0; y < 1024; y += 64) for (let x = (y / 64) % 2 ? 0 : 64; x <= 1024; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); }
});
const sandTex = () => speckle("sandSP", "#e6cf9c", "rgba(140,110,70,0.3)", "rgba(255,245,220,0.35)", ["rgba(200,170,120,0.18)", "rgba(250,230,190,0.16)"]);
const snowTex = () => speckle("snowSP", "#eef4fa", "rgba(150,175,210,0.35)", "rgba(255,255,255,0.6)", ["rgba(190,210,235,0.25)", "rgba(220,232,246,0.3)"]);
const moonTex = () => ctex("moonSP", 1024, 512, (g, r) => {
  g.fillStyle = "#c4c0c8"; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 9; i++) { g.fillStyle = "rgba(120,118,134,0.45)"; g.beginPath(); g.ellipse(r() * 1024, 100 + r() * 300, 60 + r() * 90, 40 + r() * 60, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 70; i++) {
    const x = r() * 1024, y = r() * 512, s = 6 + r() * 26;
    g.fillStyle = "rgba(100,96,112,0.55)"; g.beginPath(); g.ellipse(x, y, s, s, 0, 0, 7); g.fill();
    g.strokeStyle = "rgba(235,232,240,0.7)"; g.lineWidth = 2; g.beginPath(); g.arc(x - 1, y - 1, s, 3.6, 5.6); g.stroke();
  }
});
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});

// ---------------- the planet: cartoon continents (rough lon/lat outlines) ----------------
type LL = [number, number];
const LANDS: LL[][] = [
  // North America
  [[-168, 65], [-140, 70], [-95, 72], [-80, 63], [-62, 56], [-55, 48], [-70, 43], [-76, 35], [-81, 25], [-90, 29], [-97, 26], [-105, 20], [-95, 16], [-85, 10], [-78, 8], [-84, 14], [-105, 22], [-112, 30], [-118, 34], [-124, 40], [-124, 48], [-135, 58], [-150, 60], [-165, 55]],
  // Greenland
  [[-50, 60], [-40, 65], [-22, 70], [-20, 82], [-45, 83], [-62, 78], [-55, 70]],
  // South America
  [[-78, 8], [-60, 10], [-50, 0], [-35, -6], [-40, -22], [-48, -28], [-58, -38], [-65, -42], [-68, -55], [-74, -50], [-72, -30], [-70, -18], [-80, -5]],
  // Africa
  [[-17, 21], [-10, 30], [-5, 36], [10, 37], [20, 32], [32, 31], [35, 25], [43, 12], [51, 11], [40, -3], [40, -15], [35, -25], [20, -35], [15, -28], [12, -15], [9, -1], [5, 5], [-8, 5], [-15, 10]],
  // Eurasia
  [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [5, 53], [10, 58], [5, 62], [15, 69], [30, 71], [60, 70], [80, 73], [110, 76], [140, 72], [170, 70], [180, 66], [160, 60], [143, 52], [135, 43], [127, 35], [122, 30], [120, 23], [108, 21], [105, 10], [100, 13], [98, 8], [93, 20], [88, 22], [80, 15], [77, 8], [72, 20], [66, 25], [57, 26], [50, 30], [56, 24], [59, 22], [52, 16], [43, 13], [35, 28], [32, 31], [35, 36], [27, 37], [20, 40], [15, 41], [18, 45], [12, 44], [8, 44], [3, 43], [-1, 37]],
  // Britain, Japan, Madagascar, Borneo, Sumatra, New Guinea
  [[-5, 50], [2, 52], [-2, 57], [-6, 58], [-5, 54]],
  [[130, 31], [136, 34], [141, 36], [142, 44], [139, 40], [133, 35]],
  [[44, -25], [50, -15], [48, -13], [43, -22]],
  [[109, 1], [118, 7], [119, 0], [116, -4], [110, -3]],
  [[95, 5], [106, -6], [104, -5], [98, 2]],
  [[131, -1], [141, -3], [150, -10], [141, -9], [134, -4]],
  // Australia
  [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -26], [150, -37], [140, -38], [130, -32], [115, -34]],
];
const DESERTS: [number, number, number, number][] = [[10, 23, 24, 9], [45, 24, 10, 6], [133, -25, 11, 6], [100, 42, 14, 5]]; // lon, lat, rx, ry (degrees)
const W2 = 2048, H2 = 1024;
const px = (l: LL): [number, number] => [((l[0] + 180) / 360) * W2, ((90 - l[1]) / 180) * H2];
/** "dry": the Americas after the trade winds flip; "green": the Sahara after the monsoon moves; they fade in
 *  separately so the narration's two beats land on two different turns of the globe. */
type EarthMode = "normal" | "dry" | "green";
const earthTex = (ring: boolean, mode: EarthMode = "normal") => ctex(ring ? "earthRingSP" : mode === "dry" ? "earthDrySP" : mode === "green" ? "earthGreenSP" : "earthSP", W2, H2, (g, r) => {
  const ocean = (top: number, bot: number) => { const gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, "#2a6fc2"); gr.addColorStop(0.5, "#2f86d6"); gr.addColorStop(1, "#2a6fc2"); g.fillStyle = gr; g.fillRect(0, top, W2, bot - top); };
  ocean(0, H2);
  for (let i = 0; i < 140; i++) { g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 3; const x = r() * W2, y = r() * H2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 4, x + 44, y); g.stroke(); }
  const land = (pts: [number, number][]) => {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.fillStyle = "#6fae4c"; g.fill(); g.lineJoin = "round"; g.lineWidth = 5; g.strokeStyle = "#1f3a24"; g.stroke();
  };
  if (!ring) {
    for (const L of LANDS) land(L.map(px));
    for (const [lo, la, rx, ry] of DESERTS) { const [x, y] = px([lo, la]); g.fillStyle = "rgba(226,190,112,0.85)"; g.beginPath(); g.ellipse(x, y, (rx / 360) * W2, (ry / 180) * H2, 0, 0, 7); g.fill(); }
    if (mode !== "normal") {
      const patch = (lo: number, la: number, rx: number, ry: number, fill: string) => {
        const [x, y] = px([lo, la]);
        g.beginPath(); g.ellipse(x, y, (rx / 360) * W2, (ry / 180) * H2, 0, 0, 7);
        g.fillStyle = fill; g.fill(); g.lineWidth = 5; g.strokeStyle = "#1f3a24"; g.stroke();
      };
      if (mode === "dry") {
        // the Amazon dries to savanna and Brazil and Argentina become the biggest desert on Earth
        patch(-60, -6, 18, 12, "#b9a05a"); // the Amazon: savanna
        patch(-62, -30, 12, 13, "#e2be70"); // Brazil and Argentina: desert
        patch(108, 34, 18, 12, "#dcb96e"); // East Asia dries as the monsoon moves
      } else {
        // the Sahara and the Sahel come back to life and the green runs on into Arabia
        patch(8, 22, 44, 18, "#5aa64d");
        patch(34, 16, 18, 12, "#65b057");
      }
    }
    // ice: Antarctica, the Arctic cap, Greenland's ice
    g.fillStyle = "#f4f8fc"; g.fillRect(0, ((90 + 72) / 180) * H2, W2, H2);
    g.strokeStyle = "#1f3a24"; g.lineWidth = 5; g.beginPath();
    for (let x = 0; x <= W2; x += 16) g.lineTo(x, ((90 + 72) / 180) * H2 + 14 * Math.sin(x * 0.02)); g.stroke();
    g.fillStyle = "rgba(244,248,252,0.92)"; g.fillRect(0, 0, W2, ((90 - 82) / 180) * H2);
    const gl = LANDS[1].map(px); g.beginPath(); gl.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = "#eef4fa"; g.fill(); g.stroke();
  } else {
    // the oceans have run to the poles: one wavy belt of land round the middle (Fraczek, Esri 2010)
    const band: [number, number][] = [];
    for (let x = 0; x <= W2; x += 16) band.push([x, ((90 - (40 + 8 * Math.sin(x * 0.006) + 4 * Math.sin(x * 0.021))) / 180) * H2]);
    for (let x = W2; x >= 0; x -= 16) band.push([x, ((90 + (38 + 9 * Math.sin(x * 0.005 + 2) + 4 * Math.sin(x * 0.017))) / 180) * H2]);
    land(band);
    for (let i = 0; i < 10; i++) { g.fillStyle = "rgba(226,190,112,0.8)"; g.beginPath(); g.ellipse(r() * W2, H2 / 2 + (r() - 0.5) * 200, 60 + r() * 90, 26 + r() * 30, 0, 0, 7); g.fill(); }
    g.fillStyle = "#f4f8fc"; g.fillRect(0, 0, W2, ((90 - 84) / 180) * H2); g.fillRect(0, ((90 + 84) / 180) * H2, W2, H2);
  }
});

/** horizontal quad at height y covering x0..x1, z0..z1, uv tiled every `tile` metres */
const flat = (x0: number, x1: number, z0: number, z1: number, y: number, tile: number) => {
  const g = new THREE.BufferGeometry(), u = (x1 - x0) / tile, v = (z1 - z0) / tile;
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
};

/** frame aspect (width / height): 9/16 for the Short, 16/9 for the widescreen YouTube cut; set before the World is built */
export const VIEW = { aspect: 9 / 16 };
/** every lens position of the film looking at its subject (houses / plants there are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 2) {
    const c = camAt(s.id, Math.max(0, f));
    if (isSpace(c)) continue;
    const o = V(...c.pos), look = V(...c.look);
    const fw = look.clone().sub(o), len = fw.length();
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * VIEW.aspect;
    for (const [sx, sy] of [[0, 0], [-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.4]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
  }
  return out;
};

const SPACE_SUN = new THREE.Vector3(0.75, 0.3, 0.6).normalize();
const SPACE_SKY = ["#05081a", "#070b22", "#080d28", "#070b22", "#05071a"];

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 70, 950);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private stars: THREE.Points;
  private sea: THREE.Mesh;
  private earth: THREE.Mesh; private ring: THREE.Mesh; private retro: THREE.Mesh; private green: THREE.Mesh; private equator: THREE.Mesh; private bulge: THREE.Mesh;
  private car: CarParts; private flyHouse = new THREE.Group();

  private seaMat = lam("oceanSP", () => ({ color: "#3a9ad6", map: ctex("ripplesSP", 512, 512, (g, r) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512, l = 30 + r() * 70; g.strokeStyle = r() < 0.5 ? "rgba(255,255,255,1)" : "rgba(150,150,150,0.55)"; g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 6, x + l, y); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = "rgba(190,190,190,0.35)"; g.beginPath(); g.ellipse(r() * 512, r() * 512, 40 + r() * 60, 10 + r() * 14, 0, 0, 7); g.fill(); }
  }) }));
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    // ---- sky + light (bridge short) ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 110 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.userData.a = a; m.userData.d = d;
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }
    // ---- stars (space only), on a shell that follows the camera ----
    {
      const r = rng(5), pos: number[] = [];
      for (let i = 0; i < 1600; i++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); pos.push(900 * s * Math.cos(a), 900 * u, 900 * s * Math.sin(a)); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(1.6, 1.6, 1.7), size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
      this.stars.frustumCulled = false; this.stars.layers.set(NOINK); this.stars.renderOrder = -0.8; R.add(this.stars);
    }

    // ---- the town: paved street, sand, the promenade wall, the ocean ----
    const b = new Batch(); const r = rng(37);
    const pave = lam("paveSP", () => ({ map: paveTex() })), sand = lam("sandSP", () => ({ map: sandTex() }));
    b.add(flat(-1000, 1000, -1000, 0, 0, 8), pave);
    b.add(flat(-1000, 1000, 0, SHORE + 3, -0.02, 8), sand);
    this.sea = new THREE.Mesh(flat(-1000, 1000, SHORE, 1000, -0.3, 40), this.seaMat);
    this.sea.receiveShadow = true; R.add(this.sea);
    b.add(boxGeo(V(-1000, 0, -0.5), V(1000, 0.9, 0)), lam("promWall", () => ({ color: "#b8ad98" })));
    for (let k = 0; k < 21; k++) { const x = -90 + 12.5 * k; if (Math.abs(x - HOUSE[0]) > 1) house(b, x, HOUSE[2], 0, 11, 9, 8 + 2 * (k % 3), (k + 1) % 4); }
    // the flying house's foundation slab stays behind
    b.add(boxGeo(V(HOUSE[0] - 5.8, 0, HOUSE[2] - 4.8), V(HOUSE[0] + 5.8, 0.25, HOUSE[2] + 4.8)), lam("slab", () => ({ color: "#9a9088" })));
    // the lamppost
    const iron = lam("lampIron", () => ({ color: "#2f4a3a" }));
    b.add(new THREE.CylinderGeometry(0.11, 0.16, 4.6, 12).translate(LAMP[0], 2.3, LAMP[2]), iron);
    b.add(boxGeo(V(LAMP[0] - 0.3, 4.6, LAMP[2] - 0.3), V(LAMP[0] + 0.3, 5.2, LAMP[2] + 0.3)), lam("lampGlass", () => ({ color: "#fff2c0" })));
    b.add(new THREE.ConeGeometry(0.45, 0.4, 4).rotateY(Math.PI / 4).translate(LAMP[0], 5.4, LAMP[2]), iron);
    // ---- the pole: a snow field, ice ridges, far bergs ----
    const snow = lam("snowSP", () => ({ map: snowTex() })), ice = lam("iceSP", () => ({ color: "#cfe4f4" }));
    b.add(flat(POLE[0] - 700, POLE[0] + 700, POLE[2] - 700, POLE[2] + 700, 0.01, 14), snow);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, d = 26 + 30 * r();
      b.add(new THREE.ConeGeometry(4 + 5 * r(), 3 + 6 * r(), 5).translate(POLE[0] + d * Math.sin(a), 1.5, POLE[2] - Math.abs(d * Math.cos(a)) - 8), ice);
    }
    for (let k = 0; k < 6; k++) b.add(boxGeo(V(POLE[0] - 9 + 3.2 * k, 0, POLE[2] - 6 - 2 * (k % 2)), V(POLE[0] - 7.4 + 3.2 * k, 0.6 + 0.5 * (k % 3), POLE[2] - 4.6 - 2 * (k % 2))), ice);
    withSight(sightLines(), () => {
      for (let i = 0; i < 26; i++) prop(b, kit, ["tree_default", "tree_oak", "tree_fat"][i % 3], -84 + 9.5 * i + r() * 2, 0, -12.5 - r() * 1.2, 5 + r() * 2, r() * 6);
    });
    b.build(R);

    // ---- the house that takes off, and the car ----
    const hb = new Batch(); house(hb, 0, 0, 0, 11, 9, 10, 2); hb.build(this.flyHouse);
    this.flyHouse.position.set(HOUSE[0], 0.25, HOUSE[2]); R.add(this.flyHouse);
    this.car = makeCar("heroCar", "#d8343a", "#f4f1ea"); this.car.root.position.set(...CAR); R.add(this.car.root);

    // ---- space: the planet (tilted), its ring-of-land skin, glowing equator, tidal bulge, the Moon ----
    const tilt = new THREE.Group(); tilt.position.set(...GLOBE); tilt.rotation.z = -0.41; R.add(tilt);
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(GR, 128, 64), lam("earthSP", () => ({ map: earthTex(false) })));
    const ringMat = lam("earthRingSP", () => ({ map: earthTex(true), transparent: true, opacity: 0 }));
    this.ring = new THREE.Mesh(new THREE.SphereGeometry(GR * 1.003, 128, 64), ringMat);
    this.retro = new THREE.Mesh(new THREE.SphereGeometry(GR * 1.006, 128, 64), lam("earthDrySP", () => ({ map: earthTex(false, "dry"), transparent: true, opacity: 0 })));
    this.green = new THREE.Mesh(new THREE.SphereGeometry(GR * 1.009, 128, 64), lam("earthGreenSP", () => ({ map: earthTex(false, "green"), transparent: true, opacity: 0 })));
    this.equator = new THREE.Mesh(new THREE.TorusGeometry(GR * 1.012, 0.32, 8, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.35), fog: false }));
    this.equator.layers.set(NOINK);
    for (const m of [this.earth, this.ring, this.retro, this.green]) { m.castShadow = false; m.receiveShadow = true; tilt.add(m); }
    tilt.add(this.equator);
    this.bulge = new THREE.Mesh(new THREE.SphereGeometry(GR, 64, 32).scale(1, 1, 1.09), new THREE.MeshBasicMaterial({ color: "#7cc4ff", transparent: true, opacity: 0.32, depthWrite: false, fog: false }));
    this.bulge.position.set(...GLOBE); this.bulge.lookAt(...MOON); this.bulge.layers.set(NOINK); R.add(this.bulge);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(MR, 64, 32), lam("moonSP", () => ({ map: moonTex() })));
    moon.position.set(...MOON); moon.rotation.y = 2.2; R.add(moon);
  }

  /** camera-relative sun, frozen per shot */
  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f);
      if (isSpace(c)) continue;
      const x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1];
    const c = camAt(id, f), space = isSpace(c);
    const lightName = space ? "day" : s.light, L = LIGHTS[lightName];
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.08; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[lightName], sunDir = space ? SPACE_SUN : this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (lightName === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    if (space) { TONE.uShadeCol.value.set(0.07, 0.08, 0.16); TONE.uShadeLift.value.set(0.012, 0.016, 0.045); TONE.uBounce.value.set(0, 0, 0); }
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    if (space) SPACE_SKY.forEach((h, i) => su["c" + i].value.set(h));
    else K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    this.stars.visible = space; this.stars.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = space ? null : this.fog; scene.background = null;
    const showSun = lightName === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    // clouds race west in the storm
    const race = f >= F.winds && f < F.windEnd ? -(f - F.winds) * 4 : 0;
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.visible = !space;
      m.position.x = Math.cos(m.userData.a) * m.userData.d + race;
      m.lookAt(cam.position.x, m.position.y, cam.position.z); mat.map = this.cloudMaps[lightName][i % 4];
    }
    // ---- the planet ----
    const spin = spinAt(f), ring = ringAt(f);
    this.earth.rotation.y = spin; this.ring.rotation.y = spin; this.retro.rotation.y = spin; this.green.rotation.y = spin;
    (this.ring.material as THREE.MeshLambertMaterial).opacity = ring; this.ring.visible = ring > 0.005;
    const ra = retroAt(f);
    (this.retro.material as THREE.MeshLambertMaterial).opacity = ra; this.retro.visible = ra > 0.002;
    const ga = greenAt(f);
    (this.green.material as THREE.MeshLambertMaterial).opacity = ga; this.green.visible = ga > 0.002;
    this.equator.visible = false;
    this.bulge.visible = false;
    // ---- the ocean, the car, the house ----
    this.sea.position.y = seaAt(f) + 0.3;
    this.car.root.visible = false;
    this.flyHouse.visible = false;
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      const hd = Math.hypot(cam.position.x - p.x, cam.position.z - p.z), pitch = -0.6 * Math.max(0, Math.atan2(cam.position.y - p.y - 1, hd) - 0.25);
      a.mesh.rotation.set(pitch, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(Math.abs(p.w), p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e3 of fused) e3.bind();
    return focus;
  }
}
