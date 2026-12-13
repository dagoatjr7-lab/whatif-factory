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
  const H = HERO, G = GLOBE, Po = POLE;
  const card = (key: string, cw: number, ch: number, draw: (p: Pen) => void, f0: number, x: number, y: number, z: number, w: number, extra = {}) => { const u = pop(f, f0, 5); if (u > 0) fxp(out, key, cw, ch, draw, x, y, z, w * u, (Math.abs(w) * ch / cw) * u, extra); };
  const inSpace = cam.pos.x > 4000;
  const speed = (x: number, y: number, z: number, w = 2.4, n = 1) => { for (let k = 0; k < n; k++) fxp(out, "speed", 600, 300, fxSpeed, x - 0.4 * k, y + 0.5 * k, z + 0.1 * k, -w, w / 2); };
  const street = (n: number, fx0: number, expr: FrontOpts["expr"] = "smile") => { for (let k = 0; k < n; k++) human(out, cam, 30 + k, FOLK(k), fx0 + 3.1 * k, 0, H[2] - 2.2 - 1.4 * (k % 2), { mode: "stand", expr, arm: k % 3 === 2 ? "cross" : undefined }, f); };
  if (inSpace) {
    // the spin arrow while the planet turns; the Moon's face at the end
    if ((f >= 167 && f < 268) || (f >= F.already - 4 && f < 1790)) card("arrow", 600, 300, fxArrow, f >= 167 && f < 268 ? 172 : F.already, G[0], G[1] - GR * 0.62, G[2] + GR * 1.05, GR * 1.35);
    if (f >= F.brakes - 26) {
      const sm = smooth((f - F.moon) / 10), bl = lidAt(T0(f), 990);
      const k = Math.round(sm * 4) / 4;
      fxp(out, `moonface${k}${bl}`, 400, 400, (p) => fxMoonFace(p, k, bl), MOON[0], MOON[1] + 0.4, MOON[2] + MR + 0.3, MR * 1.3, MR * 1.3);
    }
    return out;
  }
  switch (id) {
    case 1: {
      // frozen mid-stride for "one second": the clock ticks once
      human(out, cam, 1, MAN, H[0] - 2.6, 0, H[2], { mode: "stand", expr: "neutral" }, F.just);
      dog(out, cam, H[0] - 1.6, 0, H[2] + 0.4, { f: F.just, wag: 0 });
      card("clock", 500, 440, (p) => fxClock(p, f >= F.second ? 5.2 : 3.6), F.just + 4, H[0] - 2.0, 2.35, H[2] + 0.3, 0.9);
      break;
    }
    case 2: {
      if (f < 270) {
        walker(out, cam, 1, MAN, heroX(f), H[2], 1, 0, f, { expr: "smile" });
        dog(out, cam, heroX(f) + 0.9, 0, H[2] + 0.5, { f, wag: (f % 8) / 8, face: "happy" });
        street(4, -6, "smile");
      } else if (f < 345) {
        human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "smile_closed", arm: "cross" }, f);
        dog(out, cam, H[0] + 0.8, 0, H[2] + 0.5, { f, sit: 1, wag: (f % 10) / 10 });
      } else if (f < 370) {
        human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "smile" }, f);
      } else if (f < 391) {
        for (let k = 0; k < 6; k++) { const u = ((f - 370) * 0.02 + k * 0.17) % 1; fxp(out, `leaf${k % 3}`, 600, 300, (p) => fxCloud(p, k % 3), H[0] - 6 + 6 * u, 4 + 2.5 * Math.sin(k + u * 4), H[2] - 6 - k, 0.6, 0.3); }
        human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "smile_closed" }, f);
      } else {
        for (let k = 0; k < 3; k++) fxp(out, `gull${Math.floor((f / 5 + k) % 4)}`, 500, 360, (p) => fxGull(p, ((f / 5 + k) % 4) / 4), 4 + 4 * k + 0.05 * (f - 391), 5 + k, 18 + 5 * k, 1.2, 0.86);
      }
      break;
    }
    case 3: {
      if (f < 552) {
        if (f < F.dont2) {
          walker(out, cam, 1, MAN, heroX(f), H[2], 1, 0, f, { expr: f < F.stops ? "smile" : "shock" });
          dog(out, cam, heroX(f) + 0.9, 0, H[2] + 0.5, { f, wag: (f % 8) / 8, face: f < F.stops ? "happy" : "shock" });
          if (f >= F.stops) card("puff", 300, 300, (p) => fxPuff(p, clamp01((f - F.stops) / 20)), F.stops, heroX(f) + 0.3, 0.3, H[2] + 0.5, 1.4);
        } else {
          const x = heroX(f);
          blown(out, cam, 1, MAN, x, heroY(f), H[2], -0.5 - 0.06 * (f - F.dont2), f);
          speed(x - 1.6, heroY(f) + 1, H[2]);
          dog(out, cam, heroX(F.dont2) + 0.9 + 0.5 * (f - F.dont2), 0.03 * (f - F.dont2), H[2] + 0.5, { f, face: "shock", roll: -0.2, shadow: false });
        }
      } else if (f < 578) {
        blown(out, cam, 1, MAN, heroX(f), heroY(f), H[2], -0.6 + 0.08 * Math.sin(f * 0.6), f);
        speed(heroX(f) - 1.4, heroY(f) + 0.8, H[2] - 0.2, 2.4, 2);
      } else if (f < 600) {
        const [x, y] = launch(f, F.dog - 6, 4, 0.5, 0.03);
        dog(out, cam, x, y + 0.4, H[2] - 0.2, { f, face: "shock", mouth: true, roll: -0.25 + 0.05 * Math.sin(f), shadow: false });
        speed(x - 1.0, y + 0.8, H[2] - 0.3, 1.8, 2);
      } else if (f < 648) {
        if (f >= F.car) speed(CAR[0] + 0.7 * (f - F.car + 2) - 3, 1.5 + 0.05 * (f - F.car), CAR[2], 3.5, 2);
        if (f >= F.house) for (let k = 0; k < 4; k++) card(`puffH${k}`, 300, 300, (p) => fxPuff(p, clamp01((f - F.house - 3 * k) / 18)), F.house + 3 * k, HOUSE[0] - 4 + 2.6 * k, 0.6, HOUSE[2] + 4.8, 2.4);
      } else if (f < 741) {
        // everything that isn't bolted down: people, a dog, crates and papers streaming east
        for (let k = 0; k < 16; k++) {
          const x = -16 + ((0.45 * (f - 648) + 2.1 * k) % 34), y = 1.5 + 2.5 * ((k * 0.37) % 1) + 0.02 * (f - 648);
          const z = 2 - 1.6 * (k % 5);
          if (k % 3 === 0) fxp(out, "paper", 500, 360, fxPaper, x, y + 1, z, 1.2, 0.86, { rot: f * 0.2 + k });
          else if (k % 5 === 1) dog(out, cam, x, y, z, { f, face: "shock", roll: -0.3, shadow: false });
          else blown(out, cam, 40 + k, FOLK(k), x, y, z, -0.7 - 0.1 * k + 0.05 * Math.sin(f * 0.4 + k), f);
          speed(x - 1.4, y + 0.9, z, 2.2);
        }
      } else {
        blown(out, cam, 1, MAN, heroX(f), heroY(f), H[2], -1.1 + 0.05 * Math.sin(f * 0.7), f);
        speed(heroX(f) - 1.6, heroY(f) + 0.9, H[2] - 0.2, 2.8, 3);
        if (f >= F.sound - 3) { const u = clamp01((f - F.sound + 3) / 16), k = Math.round(u * 12) / 12; fxp(out, `boom${k}`, 600, 600, (p) => fxBoomRing(p, k), heroX(f) - 0.4, heroY(f) + 0.9, H[2] + 0.2, 4.4, 4.4, { soft: true }); }
      }
      break;
    }
    case 4: {
      const ph = (f / 12) % 1, gk = Math.round(ph * 8) / 8;
      if (f < 946) {
        if (f < 838) {
          // two people hang on to the lamppost, blown flat like flags
          for (let k = 0; k < 2; k++) {
            const flap = 0.08 * Math.sin(f * 0.9 + k * 2);
            blown(out, cam, 2 + k, k ? FOLK(2) : MAN, LAMP[0] + 1.05, 3.4 - 1.2 * k, LAMP[2] + 0.12, -Math.PI / 2 + flap, f, { expr: "pained", arm: "up" });
          }
          if (f >= F.hits) for (let k = 0; k < 3; k++) fxp(out, `gust${gk}`, 900, 300, (p) => fxGust(p, gk), LAMP[0] - 1 + 1.5 * k, 1.4 + 1.3 * k, LAMP[2] + 1, 3.0, 1.0, { soft: true });
        } else {
          for (let k = 0; k < 8; k++) {
            const x = -30 + ((0.9 * (f - 838) + 11 * k) % 60), y = 1 + 4 * ((k * 0.61) % 1);
            if (k % 2) fxp(out, "paper", 500, 360, fxPaper, x, y, -8 - k, 0.9, 0.65, { rot: f * 0.3 + k });
            else blown(out, cam, 50 + k, FOLK(k), x, y, -4 - 1.5 * k, -1.2 + 0.1 * Math.sin(f * 0.5 + k), f);
          }
          for (let k = 0; k < 6; k++) fxp(out, `gust${gk}`, 900, 300, (p) => fxGust(p, (gk + k * 0.125) % 1), -22 + 7 * k, 2 + 2.2 * (k % 3), -4 - 2 * k, 5, 1.7, { soft: true });
        }
      } else if (f < 1022) {
        if (f < 980) human(out, cam, 1, MAN, 0.8, 0, -1.6, { mode: "stand", expr: "nervous" }, f);
        if (f >= F.whole) { const u = clamp01((f - F.whole + 4) / 36), k = Math.round(u * 16) / 16; fxp(out, `wave${k}`, 1000, 800, (p) => fxWave(p, k), 0, -1 - 10 * (1 - u) + 9.6, 44 - 6 * u, -24, 19.2); }
        if (f >= 980) human(out, cam, 1, MAN, 0.8, 0, -8.6, { mode: "stand", expr: "shock", arm: "up" }, f);
      } else {
        const u = clamp01((f - 1022) / 24), z = 16 - 20 * u;
        fxp(out, "wave1", 1000, 800, (p) => fxWave(p, 1), 2, 11 - 1, z, -28, 22.4);
        if (f >= F.crash) for (let k = 0; k < 3; k++) { const v = clamp01((f - F.crash - 4 * k) / 24), kk = Math.round(v * 12) / 12; fxp(out, `spl${kk}`, 800, 800, (p) => fxSplash(p, kk), -14 + 6 * k, 3, -3 - 1.5 * k, 11, 11); }
        for (let k = 0; k < 3; k++) human(out, cam, 30 + k, FOLK(k), -8 + 3.5 * k, 0, -3.5 - 1.2 * k, { mode: "stand", expr: "shock", arm: "up" }, f);
      }
      break;
    }
    case 5: {
      if (f < 1172) { penguin(out, cam, 1, Po[0], Po[2], f); penguin(out, cam, 2, Po[0] - 3.2, Po[2] - 2.4, f, { look: 1 }); }
      else {
        for (let k = 0; k < 5; k++) penguin(out, cam, k, Po[0] - 1.2 + 0.6 * k, Po[2] - 0.6 * Math.abs(k - 2), f, { look: k < 2 ? 1 : k > 2 ? -1 : 0, shrug: k === 2 && f >= F.penguins ? smooth((f - F.penguins) / 8) : 0 });
      }
      break;
    }
    case 6: {
      if (f < 1382) {
        human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: f < F.year ? "neutral" : "dazed", arm: f < F.year ? "cross" : "shrug" }, f);
        const pg = Math.floor(Math.max(0, f - 1316) / 4);
        card(`cal${pg % 4}`, 400, 460, (p) => fxCalendar(p, pg % 4), 1316, H[0] + 0.7, 2.25, H[2] + 0.3, 0.7);
      } else {
        human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "pained" }, f);
        const hk = Math.round(((f / 20) % 1) * 8) / 8;
        fxp(out, `heat${hk}`, 400, 300, (p) => fxHeat(p, hk), H[0], 2.2, H[2] + 0.2, 1.1, 0.82);
      }
      break;
    }
    case 7: {
      if (f < 1790) {
        human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: "nervous", arm: "shrug" }, f);
        card("q", 500, 440, fxQuestion, F.twist - 2, H[0] + 0.55, 2.2, H[2] + 0.3, 0.75);
      } else {
        const fast = f >= 1950;
        human(out, cam, 1, MAN, H[0], 0, H[2], { mode: "stand", expr: fast ? "shock" : "neutral" }, f);
        const ct = fast ? 4 + (f - 1950) * 0.9 : 3.6 + (f - 1790) * 0.004;
        const ck = Math.round(ct * 20) / 20;
        card(`clock${ck}`, 500, 440, (p) => fxClock(p, ck), fast ? 1952 : 1794, H[0] + 0.5, 2.15, H[2] + 0.45, 0.8);
      }
      break;
    }
  }
  return out;
};
export { FPS };
