// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import { Pen, bodyFront, bodySide, fxShadow, fxContact, fxNote, KID, SKINS, Outfit, FrontOpts, SideOpts, townsfolk } from "./toon";
import { FPS, SHOTS, V3, smooth, clamp01, F, HERO, LAMP, CAR, HOUSE, GLOBE, GR, MOON, MR, POLE, heroX, heroY, launch, spinAt } from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";
import { penguinFront, fxWave, fxArrow, fxBoomRing, fxMoonFace, fxGust } from "./spinDraw";
import { dogSide, BirdFace } from "./pigeonDraw";
import { fxSpeed } from "./emuDraw";
import { fxClock, fxQuestion, fxPaper } from "./hansDraw";
import { fxCalendar, fxSleep } from "./mikeDraw";
import { fxHeat } from "./stinkDraw";
import { fxGull } from "./fx";
import { fxPuff, fxSplash, fxCloud } from "./toon";
import { fxArrowBack, fxSpiral, fxMoonDisc, fxCurrent, fxPlaque } from "./sunwestDraw";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = {};
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- the cast of "What If the Earth Stopped Spinning?" (our own characters) ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };
const MAN: Outfit = { jacket: "#3f6fb5", pants: "#2a2a33", boots: "#f4f1ea", hat: "hair", hair: "#3a2a1f", skin: SKINS[1] };
const FOLK = (v: number): Outfit => ({ ...townsfolk(v), hat: v % 3 === 0 ? "bonnet" : v % 3 === 1 ? "cap" : "hair", cap: ["#3a3a44", "#7a3a3a", "#c8a86a"][v % 3], hair: ["#1f1a1a", "#8a5a32", "#d8b060"][v % 3], skin: SKINS[v % 4] });
const front = (): { side: boolean; mirror: boolean } => ({ side: false, mirror: false });
const T0 = (f: number) => f / FPS;
const human = (out: Stage, cam: CamInfo, i: number, o: Outfit, x: number, y: number, z: number, fo: FrontOpts, f: number, sc = 1, shadow = true) => {
  out.places.push(person(cam, { i, o, okey: `h${i}${o.jacket}${o.hat}` }, x, y, z, front(), { blink: lidAt(T0(f), i), ...fo }, {}, sc));
  if (shadow) blob(out, x, y, z, sc);
};
/** someone blown sideways / tumbling: a standing card rolled by `roll` radians */
const blown = (out: Stage, cam: CamInfo, i: number, o: Outfit, x: number, y: number, z: number, roll: number, f: number, fo: Partial<FrontOpts> = {}) => {
  human(out, cam, i, o, x, y, z, { mode: "fall", expr: "shock", arm: "up", ...fo }, f, 1, false);
  out.places[out.places.length - 1].roll = roll;
};
const fxp = (out: Stage, key: string, cw: number, ch: number, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, extra: Partial<FxPlace> = {}) =>
  out.fx.push({ key, cw, ch, draw, x, y, z, w, h, ...extra });
const walker = (out: Stage, cam: CamInfo, i: number, o: Outfit, x: number, z: number, dx: number, dz: number, f: number, o2: { expr?: FrontOpts["expr"]; speed?: number; sc?: number } = {}) => {
  const v = viewOf(cam, x, z, dx, dz), sp = o2.speed ?? 1, ph = ((f * 0.066 * sp) % 1 + 1) % 1;
  out.places.push(person(cam, { i, o, okey: `w${i}${o.jacket}${o.hat}` }, x, 0, z, v, { mode: "march", phase: ph, expr: o2.expr ?? "neutral", blink: lidAt(T0(f), i) }, { mode: "march", phase: ph, expr: o2.expr ?? "neutral", blink: lidAt(T0(f), i), stride: v.fs * (sp > 1.5 ? 1.5 : 1) }, o2.sc ?? 1));
  blob(out, x, 0, z, o2.sc ?? 1);
};
const dog = (out: Stage, cam: CamInfo, x: number, y: number, z: number, o: { dir?: number; sit?: number; wag?: number; face?: BirdFace; mouth?: boolean; f: number; roll?: number; shadow?: boolean }) => {
  const sc = 0.55, d = cam.pos.distanceTo(tmp.set(x, y + 0.3, z)) / sc, [w, h, k] = tier(d);
  const mirror = (o.dir ?? 1) * cam.right.x < 0, light = light2D(cam, mirror), blink = lidAt(T0(o.f), 800);
  const sit = q(o.sit ?? 0, 10), wag = q(o.wag ?? 0, 6);
  out.places.push({ key: `dog|${sit}|${wag}|${blink}|${o.face}|${o.mouth ? 1 : 0}|${light}`, draw: (p) => dogSide(p, { sit, wag, blink, light, face: o.face, mouth: o.mouth }), x, y, z, scale: sc, mirror, size: [w, h, k], roll: o.roll });
  if (o.shadow !== false) blob(out, x, y, z, sc * 1.1);
};
const penguin = (out: Stage, cam: CamInfo, i: number, x: number, z: number, f: number, o: { shrug?: number; look?: number } = {}) => {
  const d = cam.pos.distanceTo(tmp.set(x, 0.6, z)), [w, h, k] = tier(d), bl = lidAt(T0(f), 900 + i);
  const sh = q(o.shrug ?? 0, 10), lk = q(o.look ?? 0, 4);
  out.places.push({ key: `peng|${bl}|${sh}|${lk}`, draw: (p) => penguinFront(p, { blink: bl, shrug: sh, look: lk }), x, y: 0, z, size: [w, h, k] });
  blob(out, x, 0, z, 0.7);
};
const pop = (f: number, f0: number, n = 6) => smooth((f - f0) / n);

export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1], f = Math.round(t * FPS);
  LNAME = s.light;
  findSun(cam, SUN);
  const H = HERO, G = GLOBE;
  const card = (key: string, cw: number, ch: number, draw: (p: Pen) => void, f0: number, x: number, y: number, z: number, w: number, extra = {}) => { const u = pop(f, f0, 5); if (u > 0) fxp(out, key, cw, ch, draw, x, y, z, w * u, (Math.abs(w) * ch / cw) * u, extra); };
  const inSpace = cam.pos.x > 4000;
  const gull = (x: number, y: number, z: number, sc = 1.2) => fxp(out, `gull${Math.floor((f / 5) % 4)}`, 500, 360, (p) => fxGull(p, ((f / 5) % 4) / 4), x, y, z, sc, sc * 0.72);
  if (inSpace) {
    // shot 2: the planet turning the other way
    if (id === 2) fxp(out, "backarrow", 760, 380, fxArrowBack, G[0], G[1] + 15.5, G[2], 9, 4.5);
    return out;
  }
  switch (id) {
    case 1: {
      // the man and the dog on the promenade, watching the Sun come up out of the sea
      human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "smile_closed", arm: "cross" }, f);
      dog(out, cam, H[0] + 0.85, 0, H[2] + 0.55, { f, sit: 1, wag: (f % 9) / 9 });
      gull(-16, 9.5, 48); gull(9, 12, 58, 1.0); gull(-4, 15, 76, 0.8);
      break;
    }
    case 3: {
      // no one on screen: just the Moon high and wrong, the Sun low, gulls over the water
      fxp(out, "moon", 400, 400, fxMoonDisc, -18, 24, 80, 12, 12);
      gull(-10, 7.5, 55); gull(14, 10, 70, 1.0); gull(-24, 13, 90, 0.8);
      break;
    }
    case 4: {
      // the wind the wrong way: papers and people swept west, the spiral over the town
      human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "nervous", arm: "up" }, f);
      const ph = (f / 16) % 1;
      fxp(out, `spiral${Math.round(ph * 10) / 10}`, 600, 600, (p) => fxSpiral(p, ph * Math.PI * 2), -3, 15, -8, 19, 19);
      for (let k = 0; k < 7; k++) {
        const x = 34 - ((0.6 * (f - F.winds) + 13 * k) % 74), y = 1.2 + 3.4 * ((k * 0.47) % 1);
        if (k % 2) fxp(out, "paper", 500, 360, fxPaper, x, y, -2 - 1.8 * k, 0.9, 0.65, { rot: f * 0.3 + k });
        else blown(out, cam, 10 + k, FOLK(k), x, y, -3 - 1.4 * k, -1.1 + 0.08 * Math.sin(f * 0.5 + k), f);
      }
      for (let k = 0; k < 4; k++) fxp(out, `gust${Math.round(ph * 6) / 6}`, 900, 300, (p) => fxGust(p, (ph + k * 0.22) % 1), 24 - 15 * k, 2.2 + 2.6 * (k % 2), 4 - 2 * k, 6, 2.0, { soft: true });
      gull(18, 8, 18, 1.4); gull(-6, 12, 26, 1.1);
      break;
    }
    case 5: {
      // the Atlantic current runs out of road; a new one wakes in the Pacific
      const grow = smooth((f - F.current - 4) / 34), stop = smooth((f - F.stall) / 10);
      const wake = smooth((f - F.pacific + 2) / 26);
      const w1 = 30 * grow * (1 - 0.35 * stop * smooth((f - F.pacific) / 30));
      if (w1 > 0.2) fxp(out, "warmCurrent", 900, 300, (p) => fxCurrent(p, "#ff9d4a", 1), -16, 0.06, 40, w1, w1 * (300 / 900), { flat: true, rot: 0.4 });
      if (wake > 0) fxp(out, "coolCurrent", 900, 300, (p) => fxCurrent(p, "#8fdcff", -1), 14, 0.06, 52, 26 * wake, 26 * wake * (300 / 900), { flat: true, rot: -0.5 });
      gull(4, 9, 44, 1.2);
      break;
    }
    case 9:
    case 8: {
      human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "neutral", arm: "cross" }, f);
      dog(out, cam, H[0] + 0.85, 0, H[2] + 0.55, { f, sit: 1, wag: (f % 9) / 9 });
      human(out, cam, 30, FOLK(0), -4.2, 0, -8.6, { mode: "stand", expr: "smile" }, f);
      human(out, cam, 31, FOLK(1), 5.4, 0, -7.8, { mode: "stand", expr: "smile", arm: "cross" }, f);
      gull(-12, 8, 42); gull(8, 11, 52, 1.0);
      break;
    }
    default: break;
  }
  return out;
};
export { FPS };
