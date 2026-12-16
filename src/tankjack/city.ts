// Tankjack City's city: a 10 x 10 grid of blocks between four-lane roads, built fresh for every stage from its seed in
// the style of its city. Downtown towers rise in the middle and fall away to the edges; blocks become parks (trees,
// ponds), plazas (fountains), parking lots, container yards or the city's landmark (cranes, giant screens, a ferris
// wheel, an ice dome, a clock tower, smokestacks, a supertall spire, a pagoda, a lighthouse, a floating holo ring).
// Sidewalks carry lamps, signals, trees, benches, hydrants, bins and bus stops; rooftops carry AC units, water tanks,
// antennas and neon signs; jump ramps sit on some roads. Around the city lies its land: the sea with a sea wall, red
// mesas, snowy peaks, green hills or a far skyline. The city also answers the game's questions: what does a car hit,
// which props did it smash, where are the roads, junctions and districts.
import * as THREE from "three";
import { Pool } from "./pool";
import { buildingMat, groundMat, vehicleMat, waterMat, type GroundU, type Shared } from "./mat";
import { acModel, antennaModel, benchModel, binModel, containerModel, fenceModel, flagModel, garageModel, hangarModel, hydrantModel, lampModel, paintModel, rampModel, sandbagModel, signalModel, signModel, stopModel, treeModel, waterTankModel, watchtowerModel } from "./models";
import { T, at, box, cone, cyl, merge, part, rbox, sph, torus, type G } from "./kit";
import type { City as CityDef, Light } from "./cities";
import type { StagePlan } from "./stages";
import { Sprites } from "./fx";
import { rng, pick } from "./rng";

export const N = 10, S = 64, RW = 8, HALF = (N * S) / 2, EDGE = HALF + RW + 2.5;
export const roadX = (i: number) => -HALF + i * S;
export interface Rect { x0: number; z0: number; x1: number; z1: number; h: number }
export interface Prop { x: number; z: number; r: number; pool: Pool; slot: number; alive: boolean; kind: string; ry: number; y: number; s: number }
export interface Ramp { x: number; z: number; ax: number; az: number; slot: number }
export type Block = "build" | "park" | "plaza" | "lot" | "yard" | "landmark" | "depot" | "garage" | "paint";
/** the elevated rail loop runs on top of the city wall; trains ride it at RAIL_Y */
export const RAIL = HALF + RW + 1, RAIL_R = 26, RAIL_Y = 9.5;
const RS = RAIL - RAIL_R, RSTR = RS * 2, RARC = (Math.PI / 2) * RAIL_R;
export const RAIL_LEN = 4 * (RSTR + RARC);
/** a point on the rail loop by distance along it (anticlockwise seen from above), with its heading */
export function railAt(s: number, o: { x: number; z: number; yaw: number }) {
  s = ((s % RAIL_LEN) + RAIL_LEN) % RAIL_LEN;
  const side = Math.floor(s / (RSTR + RARC)), u = s - side * (RSTR + RARC);
  // side 0 runs +x along z = -RAIL, then turns up to x = +RAIL, and so on round
  let x: number, z: number, yaw: number;
  if (u < RSTR) { const a = -RS + u; x = a; z = -RAIL; yaw = Math.PI / 2; }
  else { const t = (u - RSTR) / RAIL_R; x = RS + Math.sin(t) * RAIL_R; z = -RS - Math.cos(t) * RAIL_R; yaw = Math.PI / 2 - t; }
  // rotate by side * 90° (anticlockwise as seen from +y means x → z, z → -x for each quarter)
  for (let q = 0; q < side; q++) { const nx = -z, nz = x; x = nx; z = nz; yaw -= Math.PI / 2; }
  o.x = x; o.z = z; o.yaw = yaw; return o;
}
const CELL = 16;
const cellKey = (cx: number, cz: number) => (cx + 200) * 1000 + (cz + 200);

export class City {
  readonly group = new THREE.Group();
  rects: Rect[] = []; props: Prop[] = []; ramps: Ramp[] = []; parked: { x: number; z: number; ry: number; kind: string }[] = [];
  blocks: Block[][] = []; districts: { name: string; x: number; z: number; i: number; j: number }[] = [];
  private grid = new Map<number, number[]>(); private pgrid = new Map<number, number[]>();
  private pools: Pool[] = []; private meshes: THREE.Object3D[] = []; private bldGeo: THREE.BufferGeometry | null = null;
  readonly ground: THREE.Mesh; readonly gu: GroundU; private bMat: THREE.Material; readonly vmat: THREE.MeshStandardMaterial;
  private slabMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  private capMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
  private water: THREE.Mesh | null = null; private waterM: THREE.Material | null = null;
  glows: Sprites; private glowBase: number[] = [];
  spin: { obj: THREE.Object3D; axis: "x" | "y" | "z"; speed: number }[] = [];
  beacon: THREE.Object3D | null = null; stackTops: THREE.Vector3[] = []; seaSide = 0; hasSea = false;
  /** the army depot (tanks), the chop shop (where stolen cars go) and the paint shop (it clears your wanted stars) */
  depot = { x: 0, z: 0, i: 0, j: 0 }; garage = { x: 0, z: 0, rx: 0, rz: 0 }; paintShop = { x: 0, z: 0, rx: 0, rz: 0 };
  def!: CityDef;
  constructor(private scene: THREE.Scene, private S: Shared, private low: boolean, private shadows: boolean, glowTex: THREE.Texture) {
    scene.add(this.group);
    const gm = groundMat(S); this.gu = gm.u;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600, 1, 1).rotateX(-Math.PI / 2), gm.mat);
    this.ground.receiveShadow = shadows; scene.add(this.ground);
    this.bMat = buildingMat(S);
    this.vmat = vehicleMat(S, true).mat;
    this.glows = new Sprites(scene, glowTex, low ? 900 : 1800, true);
  }

  // ---------------------------------------------------------------- building a stage's city
  build(plan: StagePlan, light: Light) {
    this.clear();
    const c = plan.city, R = rng(plan.seed ^ 0x51ab), low = this.low;
    this.def = c;
    this.gu.uRoad.value.set(c.road);
    this.gu.uOut.value.set(c.edge === "mesa" ? "#c89a6a" : c.edge === "peaks" ? "#e8eef6" : c.weather === "snow" ? "#e8eef6" : c.edge === "sea" ? c.grass : c.grass);
    this.gu.uLine.value.set(c.style === "neon" || c.style === "future" ? "#e8f4ff" : "#f2f2ea");
    this.S.uGlass.value.set(c.glass); this.S.uWin.value.set(c.win); this.S.uRoof.value.set(c.roof);
    this.S.uNeon.value = c.neon; this.S.uNeonA.value.set(c.style === "future" ? "#00e8ff" : c.trim.startsWith("#ff") ? c.trim : "#ff3ab0"); this.S.uNeonB.value.set(c.style === "future" ? "#ff2a8a" : "#2af0ff");
    this.S.uSnow.value = c.weather === "snow" || plan.weather === "snow" ? 1 : 0;
    // ---- blocks
    const lmI = c.landmark === "cranes" || c.landmark === "wheel" || c.landmark === "lighthouse" ? -1 : 4 + Math.floor(R() * 2), lmJ = 4 + Math.floor(R() * 2);
    this.blocks = [];
    for (let i = 0; i < N; i++) {
      const col: Block[] = [];
      for (let j = 0; j < N; j++) {
        let b: Block = "build";
        if (i === lmI && j === lmJ) b = "landmark";
        else { const r = R(); if (r < c.parks) b = "park"; else if (r < c.parks + 0.05) b = "plaza"; else if (r < c.parks + 0.11) b = "lot"; else if (c.style === "dock" && r < c.parks + 0.36) b = "yard"; }
        col.push(b);
      }
      this.blocks.push(col);
    }
    // the army depot sits on the edge of town; the chop shop and the paint shop downtown-ish (never on the landmark)
    const free = (i: number, j: number) => this.blocks[i][j] !== "landmark";
    const pickBlock = (ok: (i: number, j: number) => boolean) => { for (let t = 0; t < 200; t++) { const i = Math.floor(R() * N), j = Math.floor(R() * N); if (free(i, j) && ok(i, j)) return [i, j]; } return [1, 1]; };
    const [di, dj] = pickBlock((i, j) => (i === 0 || i === N - 1 || j === 0) && j !== N - 1);
    this.blocks[di][dj] = "depot";
    const [gi, gj] = pickBlock((i, j) => this.blocks[i][j] !== "depot" && Math.abs(i - di) + Math.abs(j - dj) > 4 && i > 0 && i < N - 1 && j > 0 && j < N - 1);
    this.blocks[gi][gj] = "garage";
    const [pi2, pj2] = pickBlock((i, j) => this.blocks[i][j] !== "depot" && this.blocks[i][j] !== "garage" && Math.abs(i - gi) + Math.abs(j - gj) > 3 && Math.abs(i - di) + Math.abs(j - dj) > 2);
    this.blocks[pi2][pj2] = "paint";
    // the sea side (south) keeps a waterfront row of low blocks
    this.hasSea = c.edge === "sea"; this.seaSide = this.hasSea ? 1 : 0;
    // ---- districts: six zones around junctions
    const cols = [2, 5, 8], rows = [3, 7];
    this.districts = c.districts.map((name, d) => { const i = cols[d % 3], j = rows[Math.floor(d / 3)]; return { name, i, j, x: roadX(i), z: roadX(j) }; });
    // ---- pools of painted things
    const P = (g: G, cap: number, sh = false) => { const p = new Pool(g, this.vmat, Math.max(1, cap), sh && this.shadows); this.group.add(p.mesh); this.pools.push(p); return p; };
    const lampP = P(lampModel(c.style === "neon"), low ? 260 : 520, true), sigP = P(signalModel(), 260);
    const treeP = P(treeModel(c.tree, low), low ? 260 : 420, true);
    const benchP = P(benchModel(), 120), hydP = P(hydrantModel(), 140), binP = P(binModel(), 140), stopP = P(stopModel(), 60);
    const acP = P(acModel(), 420), tankP = P(waterTankModel(), 140), antP = P(antennaModel(), 200), signP = P(signModel(), 700);
    const rampP = P(rampModel(), 30, true), contP = c.style === "dock" ? P(containerModel(), 520, true) : null;
    // ---- slabs (sidewalks and lots) and buildings
    const slabs: { x: number; z: number; w: number; d: number; h: number; col: string }[] = [];
    const towers: { x: number; z: number; w: number; d: number; y: number; h: number; wall: string; st: number; seed: number; cw: number; fh: number }[] = [];
    const caps: { x: number; z: number; w: number; d: number; y: number; h: number; col: string; kind: number }[] = [];
    const glows: { x: number; y: number; z: number; s: number; c: THREE.Color; a: number }[] = [];
    const lampC = new THREE.Color(c.style === "neon" ? "#ff8ae0" : "#ffd89a"), sigC = new THREE.Color("#ff6a4a");
    const neonCols = ["#ff3ab0", "#2af0ff", "#ffd23a", "#7aff6a", "#b06aff", "#ff7a2a"];
    const styleOf = (r: number): number => {
      switch (c.style) {
        case "glass": return r < 0.7 ? 0 : 1; case "neon": return r < 0.55 ? 1 : 2; case "deco": return 1; case "adobe": return 3; case "snow": return r < 0.2 ? 0 : 1; case "brick": return 1;
        case "dock": return r < 0.65 ? 4 : 1; case "mega": return r < 0.6 ? 0 : 2; case "blossom": return r < 0.75 ? 1 : 0; case "tropic": return 1; case "storm": return r < 0.45 ? 0 : 1; case "future": return r < 0.6 ? 2 : 0;
      }
    };
    const addProp = (pool: Pool, kind: string, x: number, z: number, ry: number, r: number, body: string, trim = "#000000", s = 1, y = 0) => {
      const slot = pool.take(); if (slot < 0) return null;
      pool.place(slot, x, y, z, ry, 0, 0, s); pool.paint(slot, body, trim);
      const p: Prop = { x, z, r, pool, slot, alive: true, kind, ry, y, s }; this.props.push(p);
      const k = cellKey(Math.floor(x / CELL), Math.floor(z / CELL)); let l = this.pgrid.get(k); if (!l) this.pgrid.set(k, (l = [])); l.push(this.props.length - 1);
      return p;
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const bx0 = roadX(i) + RW, bz0 = roadX(j) + RW, bw = S - RW * 2, cx = bx0 + bw / 2, cz = bz0 + bw / 2;
      const type = this.blocks[i][j];
      slabs.push({ x: cx, z: cz, w: bw, d: bw, h: 0.22, col: c.walk });
      const lx0 = bx0 + 4, lz0 = bz0 + 4, lw = bw - 8;
      const dc = Math.max(Math.abs(i - 4.5), Math.abs(j - 4.5)) / 4.5;
      if (type === "build") {
        // split the lot into 1–4 sites
        const sites: [number, number, number, number][] = [];
        const split = R();
        if (split < 0.3 || (c.style === "mega" && dc < 0.5 && split < 0.6)) sites.push([lx0, lz0, lw, lw]);
        else if (split < 0.62) { const k = 0.4 + R() * 0.2; if (R() < 0.5) sites.push([lx0, lz0, lw * k, lw], [lx0 + lw * k, lz0, lw * (1 - k), lw]); else sites.push([lx0, lz0, lw, lw * k], [lx0, lz0 + lw * k, lw, lw * (1 - k)]); }
        else { const kx = 0.42 + R() * 0.16, kz = 0.42 + R() * 0.16; sites.push([lx0, lz0, lw * kx, lw * kz], [lx0 + lw * kx, lz0, lw * (1 - kx), lw * kz], [lx0, lz0 + lw * kz, lw * kx, lw * (1 - kz)], [lx0 + lw * kx, lz0 + lw * kz, lw * (1 - kx), lw * (1 - kz)]); }
        for (const [sx, sz, sw, sd] of sites) {
          const pad = 0.8 + R() * 1.2, w = sw - pad * 2, d = sd - pad * 2, x = sx + sw / 2, z = sz + sd / 2;
          if (w < 6 || d < 6) continue;
          const [h0, h1] = c.height; let h = (h1 - (h1 - h0) * Math.pow(dc, 0.75)) * (0.55 + R() * 0.75); h = Math.max(h0 * 0.7, h);
          const st = styleOf(R()), seed = Math.floor(R() * 97), wall = pick(R, c.walls), cw = st === 0 ? 3.2 : st === 2 ? 4.2 : st === 4 ? 6 : 2.9, fh = st === 2 ? 3.7 : 3.4;
          towers.push({ x, z, w, d, y: 0, h, wall, st, seed, cw, fh });
          this.addRect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h);
          let top = h, tw = w, td = d;
          // setbacks: a second (and third) tier
          if (h > 34 && R() < 0.75) { const k = 0.62 + R() * 0.22, h2 = h * (0.2 + R() * 0.35); tw = w * k; td = d * k; towers.push({ x, z, w: tw, d: td, y: top, h: h2, wall, st, seed: seed + 3, cw, fh }); top += h2; if (h > 80 && R() < 0.7) { const h3 = h * (0.12 + R() * 0.2); tw *= 0.66; td *= 0.66; towers.push({ x, z, w: tw, d: td, y: top, h: h3, wall, st, seed: seed + 7, cw, fh }); top += h3; } }
          // roofs: pagoda eaves, deco crowns, pointed spires, or rooftop clutter
          if (c.style === "blossom" && R() < 0.75) { caps.push({ x, z, w: tw * 1.25, d: td * 1.25, y: top, h: Math.min(6, tw * 0.3), col: c.roof, kind: 1 }); }
          else if ((c.style === "deco" || c.style === "future") && R() < 0.45) caps.push({ x, z, w: tw * 0.7, d: td * 0.7, y: top, h: 3 + R() * 4, col: c.style === "future" ? "#e8f4ff" : c.trim, kind: 0 });
          else if ((c.style === "mega" || c.style === "glass") && top > 70 && R() < 0.5) { caps.push({ x, z, w: tw * 0.45, d: td * 0.45, y: top, h: 8 + R() * 18, col: "#c8d0dc", kind: 2 }); addProp(antP, "ant", x, z, 0, 0, "#c8ccd4", "#000", 1.6, top + 8); }
          else {
            const n = Math.floor(R() * 3.5);
            for (let k = 0; k < n; k++) { const ax = x + (R() - 0.5) * tw * 0.6, az = z + (R() - 0.5) * td * 0.6, r = R(); if (r < 0.55) addProp(acP, "ac", ax, az, R() * 3, 0, "#fff", "#000", 1, top); else if (r < 0.8 && (c.style === "brick" || c.style === "snow" || c.style === "dock" || c.style === "storm")) addProp(tankP, "tank", ax, az, 0, 0, "#fff", "#000", 1, top); else addProp(antP, "ant", ax, az, 0, 0, "#c8ccd4", "#000", 1, top); }
          }
          // facade neon signs facing the streets
          if (R() < c.neon * 1.2) {
            const n = 1 + Math.floor(R() * 3);
            for (let k = 0; k < n; k++) {
              const side = Math.floor(R() * 4), vert = R() < 0.6, sw2 = vert ? 1.6 + R() * 1.4 : 4 + R() * 6, sh = vert ? 5 + R() * 9 : 1.6 + R() * 1.8, sy = 6 + R() * Math.max(2, Math.min(h, 40) - 14), col = pick(R, neonCols);
              const off = (R() - 0.5) * (side % 2 ? d : w) * 0.6;
              let px = x, pz = z, ry = 0;
              if (side === 0) { pz = z + d / 2 + 0.3; px = x + off; ry = 0; } else if (side === 1) { px = x + w / 2 + 0.3; pz = z + off; ry = Math.PI / 2; } else if (side === 2) { pz = z - d / 2 - 0.3; px = x + off; ry = Math.PI; } else { px = x - w / 2 - 0.3; pz = z + off; ry = -Math.PI / 2; }
              const sl = signP.take(); if (sl >= 0) { signP.place(sl, px, sy + sh / 2, pz, ry, 0, 0, sw2, sh, 1); signP.paint(sl, "#fff", col); glows.push({ x: px + Math.sin(ry) * 1.2, y: sy + sh / 2, z: pz + Math.cos(ry) * 1.2, s: Math.max(sw2, sh) * 1.6, c: new THREE.Color(col), a: 0.5 }); }
            }
          }
        }
      } else if (type === "park" || type === "plaza") {
        slabs.push({ x: cx, z: cz, w: lw, d: lw, h: 0.32, col: type === "park" ? (c.weather === "snow" ? "#eef4fa" : c.grass) : c.plaza });
        if (type === "park") {
          const nt = low ? 6 : 11;
          for (let k = 0; k < nt; k++) addProp(treeP, "tree", lx0 + 2 + R() * (lw - 4), lz0 + 2 + R() * (lw - 4), R() * 6, 1.1, "#fff", "#000", 0.85 + R() * 0.5, 0.3);
          if (R() < 0.5) { const pond = new THREE.Mesh(new THREE.CircleGeometry(8 + R() * 4, 28).rotateX(-Math.PI / 2), this.waterMesh(c.water)); pond.position.set(cx + (R() - 0.5) * 8, 0.36, cz + (R() - 0.5) * 8); this.add(pond); }
          for (let k = 0; k < 4; k++) addProp(benchP, "bench", lx0 + 4 + R() * (lw - 8), lz0 + 4 + R() * (lw - 8), R() * 6, 0.9, "#fff", "#000", 1, 0.3);
        } else {
          const fountain = merge([at(part(cyl(5, 5.4, 0.9, 28), "#d8d4cc"), 0, 0.45, 0), at(part(cyl(4.4, 4.4, 0.2, 28), c.water, T.glass), 0, 0.82, 0), at(part(cyl(0.6, 0.9, 3, 12), "#d8d4cc"), 0, 2, 0), at(part(sph(0.8, 12, 8), "#bfe8ff", T.neon), 0, 3.6, 0)]);
          const f = new THREE.Mesh(fountain, vehicleMat(this.S, false, "#fff", "#fff").mat); f.position.set(cx, 0.3, cz); f.castShadow = this.shadows; this.add(f);
          this.addRect(cx - 5, cz - 5, cx + 5, cz + 5, 3);
          glows.push({ x: cx, y: 3.9, z: cz, s: 5, c: new THREE.Color("#9ad8ff"), a: 0.6 });
        }
      } else if (type === "lot") {
        slabs.push({ x: cx, z: cz, w: lw, d: lw, h: 0.26, col: "#4a4e56" });
        for (let k = 0; k < 10; k++) if (R() < 0.7) this.parked.push({ x: lx0 + 5 + (k % 5) * 7.2, z: lz0 + 8 + Math.floor(k / 5) * 22, ry: Math.floor(k / 5) ? Math.PI : 0, kind: pick(R, c.traffic) });
      } else if (type === "yard" && contP) {
        slabs.push({ x: cx, z: cz, w: lw, d: lw, h: 0.24, col: "#6a645a" });
        const cols = ["#c83a2a", "#2a6ac8", "#e8a02a", "#3a8a4a", "#8a8a8a", "#e8e4dc"];
        for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const stack = 1 + Math.floor(R() * 3); for (let k = 0; k < stack; k++) { if (R() < 0.15) break; const sl = contP.take(); if (sl < 0) break; const x = lx0 + 5 + a * 9.5, z = lz0 + 6 + b * 8.5; contP.place(sl, x, k * 2.62, z, Math.PI / 2); const col = new THREE.Color(pick(R, cols)); contP.paint(sl, col, col.clone().multiplyScalar(0.7)); if (k === 0) this.addRect(x - 3.1, z - 1.3, x + 3.1, z + 1.3, stack * 2.6); } }
      } else if (type === "landmark") {
        slabs.push({ x: cx, z: cz, w: lw, d: lw, h: 0.3, col: c.plaza });
        this.landmark(c, cx, cz, lw, glows);
      } else if (type === "depot") {
        // the army depot: concrete, a fence with the gate on the south side, two hangars, sandbags, a watchtower, a
        // flag, and tanks and jeeps parked in front of the hangars
        slabs.push({ x: cx, z: cz, w: lw, d: lw, h: 0.26, col: "#8a8c84" });
        this.depot = { x: cx, z: cz, i, j };
        const army = "#5a6a3a", fence: G[] = [];
        for (const [fx, fz, ry] of [[-16, -lw / 2, 0], [0, -lw / 2, 0], [16, -lw / 2, 0], [-lw / 2, -16, Math.PI / 2], [-lw / 2, 0, Math.PI / 2], [-lw / 2, 16, Math.PI / 2], [lw / 2, -16, Math.PI / 2], [lw / 2, 0, Math.PI / 2], [lw / 2, 16, Math.PI / 2], [-16, lw / 2, 0], [16, lw / 2, 0]] as [number, number, number][]) {
          fence.push(at(fenceModel(), fx, 0, fz, 0, ry, 0));
          if (ry === 0) this.addRect(cx + fx - 4, cz + fz - 0.2, cx + fx + 4, cz + fz + 0.2, 2.8); else this.addRect(cx + fx - 0.2, cz + fz - 4, cx + fx + 0.2, cz + fz + 4, 2.8);
        }
        this.lm(fence, cx, 0.26, cz);
        for (const hx of [-11, 11]) { this.lm([hangarModel()], cx + hx, 0.26, cz - 9, army, "#ffd23a"); this.addRect(cx + hx - 9, cz - 20, cx + hx + 9, cz + 2, 7.5); glows.push({ x: cx + hx, y: 0.6, z: cz + 2.2, s: 14, c: new THREE.Color("#ffe8a0"), a: 0.45 }); }
        this.lm([watchtowerModel()], cx + lw / 2 - 4, 0.26, cz + lw / 2 - 4, "#fff", "#000"); this.addRect(cx + lw / 2 - 6, cz + lw / 2 - 6, cx + lw / 2 - 2, cz + lw / 2 - 2, 9);
        this.lm([flagModel()], cx - lw / 2 + 5, 0.26, cz + lw / 2 - 5, army, "#ffd23a");
        for (const [sx, sz, ry] of [[-6, 16, 0], [6, 16, 0], [-17, 12, Math.PI / 2]] as [number, number, number][]) { this.lm([sandbagModel()], cx + sx, 0.26, cz + sz, "#fff", "#000", ry); if (ry === 0) this.addRect(cx + sx - 2.8, cz + sz - 0.4, cx + sx + 2.8, cz + sz + 0.4, 1.1); else this.addRect(cx + sx - 0.4, cz + sz - 2.8, cx + sx + 0.4, cz + sz + 2.8, 1.1); }
        for (const [tx, tz, kind] of [[-13, 6, "tank"], [-6.5, 6, "tank"], [6.5, 6, "heavy"], [13, 6, "tank"], [0, 10, "jeep"], [-20, 18, "jeep"]] as [number, number, string][]) this.parked.push({ x: cx + tx, z: cz + tz, ry: Math.PI, kind });
      } else if (type === "garage" || type === "paint") {
        // the chop shop (stolen cars are driven in here) and the paint shop (a fresh coat loses the police)
        slabs.push({ x: cx, z: cz, w: lw, d: lw, h: 0.26, col: type === "garage" ? "#5a5650" : "#4e5258" });
        const gz = cz + 6, col = type === "garage" ? "#e8a02a" : "#2ae0ff";
        this.lm([type === "garage" ? garageModel() : paintModel()], cx, 0.26, gz, type === "garage" ? "#c8bca8" : "#e8eef4", col);
        if (type === "garage") this.addRect(cx - 7, gz - 5, cx + 7, gz + 5, 6.5); else this.addRect(cx - 6, gz - 4.5, cx + 6, gz + 4.5, 6);
        const rz = cz + lw / 2 - 4;
        if (type === "garage") { this.garage = { x: cx, z: gz, rx: cx, rz }; for (let k = 0; k < 4; k++) this.parked.push({ x: cx - 18 + (k % 2) * 6, z: cz - 14 + Math.floor(k / 2) * 9, ry: 0, kind: pick(R, ["muscle", "racer", "convert", "pickup", "suv"]) }); }
        else { this.paintShop = { x: cx, z: gz, rx: cx, rz }; }
        glows.push({ x: cx, y: 5.2, z: gz + 5.6, s: 10, c: new THREE.Color(col), a: 0.6 });
      }
    }
    // ---- the land around: the sea (south), sea wall, mesas, peaks, hills, a far skyline
    this.edge(c, R, towers, glows);
    this.rail(c, glows);
    // ---- street furniture along every road segment
    for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const vert of [true, false]) {
      // segment between junctions (i, j) and (i, j+1) on a vertical road (x fixed), or the same turned
      const a = roadX(j) + RW + 2, b = roadX(j + 1) - RW - 2, fixed = roadX(i);
      for (const side of [-1, 1]) {
        const off = fixed + side * (RW + 1.3);
        if ((side === 1 && i === N) || (side === -1 && i === 0)) continue;
        const nl = low ? 1 : 2;
        for (let k = 0; k < nl; k++) {
          if (low && (i + j) % 2 === (side > 0 ? 0 : 1)) continue;
          const t = a + ((k + 0.5) / nl) * (b - a);
          const [x, z] = vert ? [off, t] : [t, off];
          const ry = vert ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI / 2 : Math.PI / 2;
          addProp(lampP, "lamp", x, z, ry - Math.PI / 2, 0.45, "#fff", "#000", 1, 0.22);
          const hx = x + (vert ? -side * 1.9 : 0), hz = z + (vert ? 0 : -side * 1.9);
          glows.push({ x: hx, y: 7.1, z: hz, s: 5.5, c: lampC, a: 0.55 });
        }
        // a tree, a bench, a hydrant, a bin or a bus stop between the lamps
        const r = R(), t = a + (0.15 + R() * 0.7) * (b - a), [x, z] = vert ? [off + side * 0.3, t] : [t, off + side * 0.3];
        if (r < (c.tree === "cactus" ? 0.25 : 0.55)) addProp(treeP, "tree", x, z, R() * 6, 0.8, "#fff", "#000", 0.75 + R() * 0.35, 0.22);
        else if (r < 0.66) addProp(hydP, "hydrant", x, z, 0, 0.35, "#fff", "#000", 1, 0.22);
        else if (r < 0.78) addProp(binP, "bin", x, z, 0, 0.45, "#fff", "#000", 1, 0.22);
        else if (r < 0.88) addProp(benchP, "bench", x, z, vert ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : side > 0 ? Math.PI : 0, 0.9, "#fff", "#000", 1, 0.22);
        else if (r < 0.95) addProp(stopP, "stop", x + (vert ? side * 0.6 : 0), z + (vert ? 0 : side * 0.6), vert ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : side > 0 ? Math.PI : 0, 1.6, "#fff", "#000", 1, 0.22);
      }
    }
    // signals at junctions (two corners)
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      for (const [sx, sz, ry] of [[1, 1, Math.PI], [-1, -1, 0]] as [number, number, number][]) {
        const x = roadX(i) + sx * (RW + 1.0), z = roadX(j) + sz * (RW + 1.0);
        if (Math.abs(x) > HALF + 1 || Math.abs(z) > HALF + 1) continue;
        addProp(sigP, "signal", x, z, ry, 0.4, "#fff", "#000", 1, 0.22);
        glows.push({ x, y: 7.6, z, s: 2.2, c: sigC, a: 0.4 });
      }
    }
    // jump ramps on some roads (mid-block, outer lane)
    const nr = 10 + Math.floor(R() * 6);
    for (let k = 0; k < nr; k++) {
      const vert = R() < 0.5, i = 1 + Math.floor(R() * (N - 1)), j = Math.floor(R() * N), side = R() < 0.5 ? -1 : 1, dir = R() < 0.5 ? 1 : -1;
      const along = roadX(j) + S / 2 + (R() - 0.5) * 10, x = vert ? roadX(i) + side * 4.2 : along, z = vert ? along : roadX(i) + side * 4.2;
      const ax = vert ? 0 : dir, az = vert ? dir : 0;
      const sl = rampP.take(); if (sl < 0) break;
      rampP.place(sl, x, 0, z, Math.atan2(ax, az)); rampP.paint(sl, "#fff");
      this.ramps.push({ x, z, ax, az, slot: sl });
    }
    // ---- draw the slabs, the towers and their caps
    const slab = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.slabMat, slabs.length);
    const tm = new THREE.Matrix4(), tc = new THREE.Color();
    slabs.forEach((s, k) => { tm.makeScale(s.w, s.h, s.d).setPosition(s.x, 0, s.z); slab.setMatrixAt(k, tm); slab.setColorAt(k, tc.set(s.col)); });
    slab.receiveShadow = this.shadows; this.add(slab);
    const bg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const wallA = new Float32Array(towers.length * 3), styA = new Float32Array(towers.length * 4);
    towers.forEach((t, k) => { tc.set(t.wall); wallA.set([tc.r, tc.g, tc.b], k * 3); styA.set([t.st, t.seed, t.cw, t.fh], k * 4); });
    bg.setAttribute("aWall", new THREE.InstancedBufferAttribute(wallA, 3)); bg.setAttribute("aStyle", new THREE.InstancedBufferAttribute(styA, 4));
    this.bldGeo = bg;
    const bld = new THREE.InstancedMesh(bg, this.bMat, towers.length);
    towers.forEach((t, k) => { tm.makeScale(t.w, t.h, t.d).setPosition(t.x, t.y, t.z); bld.setMatrixAt(k, tm); });
    bld.castShadow = this.shadows; bld.receiveShadow = this.shadows; bld.computeBoundingSphere(); this.add(bld);
    if (caps.length) {
      const kinds = [new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.ConeGeometry(0.75, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.ConeGeometry(0.6, 1, 12, 1).translate(0, 0.5, 0)];
      for (let kd = 0; kd < 3; kd++) {
        const list = caps.filter((q) => q.kind === kd); if (!list.length) continue;
        const m = new THREE.InstancedMesh(kinds[kd], this.capMat, list.length);
        list.forEach((q, k) => { tm.makeScale(q.w, q.h, q.d).setPosition(q.x, q.y, q.z); m.setMatrixAt(k, tm); m.setColorAt(k, tc.set(q.col)); });
        m.castShadow = this.shadows; this.add(m);
      }
    }
    for (const p of this.pools) p.commit();
    // ---- night glows
    this.glowBase = glows.map((g) => g.a);
    this.glows.setStatic(glows);
    this.setNight(light.night);
  }
  setNight(n: number) { this.glows.staticAlpha(Math.max(0, n - 0.1) * 1.1, this.glowBase); }

  private waterMesh(color: string) { if (!this.waterM) this.waterM = waterMat(this.S, color); else (this.waterM as THREE.MeshStandardMaterial).color.set(color); return this.waterM; }
  private add(o: THREE.Object3D) { this.group.add(o); this.meshes.push(o); }
  private addRect(x0: number, z0: number, x1: number, z1: number, h: number) {
    const k = this.rects.length; this.rects.push({ x0, z0, x1, z1, h });
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) { const key = cellKey(cx, cz); let l = this.grid.get(key); if (!l) this.grid.set(key, (l = [])); l.push(k); }
  }
  /** the elevated rail loop on top of the city wall: pillars, a deck, two rails and lamps along it */
  private rail(c: CityDef, glows: { x: number; y: number; z: number; s: number; c: THREE.Color; a: number }[]) {
    const o = { x: 0, z: 0, yaw: 0 }, n = Math.ceil(RAIL_LEN / 6), tm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const deckM = new THREE.MeshStandardMaterial({ color: c.style === "future" || c.style === "neon" ? "#3a4256" : "#8a8e96", roughness: 0.7, metalness: 0.2 });
    const railM = new THREE.MeshStandardMaterial({ color: "#c8ccd4", roughness: 0.3, metalness: 0.9 });
    const deck = new THREE.InstancedMesh(new THREE.BoxGeometry(5.2, 0.9, 6.3), deckM, n), rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.18, 6.3), railM, n * 2);
    const pil: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      railAt(k * 6 + 3, o); q.setFromEuler(e.set(0, o.yaw, 0));
      tm.compose(v.set(o.x, RAIL_Y - 0.45, o.z), q, sc.set(1, 1, 1)); deck.setMatrixAt(k, tm);
      for (const s2 of [-1, 1]) { tm.compose(v.set(o.x + Math.cos(o.yaw) * 0.75 * s2, RAIL_Y + 0.09, o.z - Math.sin(o.yaw) * 0.75 * s2), q, sc.set(1, 1, 1)); rails.setMatrixAt(k * 2 + (s2 > 0 ? 1 : 0), tm); }
      if (k % 4 === 0 && (Math.abs(Math.abs(o.x) - RAIL) < 0.5 || Math.abs(Math.abs(o.z) - RAIL) < 0.5)) pil.push([o.x, o.z]);
      if (k % 8 === 4) glows.push({ x: o.x, y: RAIL_Y + 2.6, z: o.z, s: 4, c: new THREE.Color(c.style === "neon" || c.style === "future" ? "#ff4ab0" : "#ffd89a"), a: 0.5 });
    }
    const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, RAIL_Y - 0.9, 1.6).translate(0, (RAIL_Y - 0.9) / 2, 0), deckM, pil.length);
    pil.forEach(([x, z], k) => { tm.makeTranslation(x, 0, z); pillars.setMatrixAt(k, tm); });
    deck.castShadow = this.shadows; deck.receiveShadow = this.shadows; pillars.castShadow = this.shadows;
    this.add(deck); this.add(rails); this.add(pillars);
  }
  /** a landmark mesh made of painted parts */
  private lm(parts: G[], x: number, y: number, z: number, body = "#ffffff", trim = "#000000", ry = 0) {
    const mm = vehicleMat(this.S, false, body, trim);
    const m = new THREE.Mesh(merge(parts), mm.mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = this.shadows; m.receiveShadow = this.shadows; this.add(m); return m;
  }
  private landmark(c: CityDef, x: number, z: number, lw: number, glows: { x: number; y: number; z: number; s: number; c: THREE.Color; a: number }[]) {
    switch (c.landmark) {
      case "dome": {
        this.lm([at(part(sph(17, 32, 16, ), "#bfe8ff", T.glass), 0, 0, 0, 0, 0, 0, 1, 0.75, 1), at(part(cyl(17.4, 17.4, 2, 32), "#e8eef4"), 0, 1, 0), at(part(torus(17, 0.4, 6, 40), "#fff", T.neon), 0, 2, 0, Math.PI / 2)], x, 0.3, z);
        this.addRect(x - 15, z - 15, x + 15, z + 15, 12); glows.push({ x, y: 14, z, s: 30, c: new THREE.Color("#9ad8ff"), a: 0.5 }); break;
      }
      case "clock": {
        const m = this.lm([at(part(box(9, 46, 9), c.walls[0]), 0, 23, 0), at(part(box(10.4, 1.2, 10.4), c.trim), 0, 34, 0), at(part(box(10, 9, 10), c.walls[3]), 0, 39, 0), at(part(cone(7.6, 12, 4), c.roof), 0, 49.5, 0, 0, Math.PI / 4), ...[0, 1, 2, 3].map((k) => at(part(cyl(3.2, 3.2, 0.4, 24), "#fff6dc", T.neon), Math.sin(k * Math.PI / 2) * 5.1, 39, Math.cos(k * Math.PI / 2) * 5.1, k % 2 ? 0 : Math.PI / 2, 0, k % 2 ? Math.PI / 2 : 0))], x, 0.3, z);
        m.castShadow = this.shadows; this.addRect(x - 4.5, z - 4.5, x + 4.5, z + 4.5, 50); glows.push({ x, y: 39, z, s: 16, c: new THREE.Color("#fff0c0"), a: 0.6 }); break;
      }
      case "spire": {
        this.lm([at(part(box(22, 160, 22), "#8fa0b8", T.glass), 0, 80, 0), at(part(box(16, 60, 16), "#a8b8d0", T.glass), 0, 190, 0), at(part(cone(8, 60, 8), "#d8e0ec", T.chrome), 0, 250, 0), at(part(box(23, 1.5, 23), "#fff", T.neon), 0, 160, 0), at(part(sph(1.4, 8, 6), "#ff2a3a", T.neon), 0, 281, 0)], x, 0, z);
        this.addRect(x - 11, z - 11, x + 11, z + 11, 280); glows.push({ x, y: 281, z, s: 14, c: new THREE.Color("#ff4a4a"), a: 0.9 }); break;
      }
      case "pagoda": {
        const P: G[] = [];
        for (let k = 0; k < 5; k++) { const w = 18 - k * 2.8; P.push(at(part(box(w * 0.7, 6, w * 0.7), k % 2 ? "#f4e8dc" : "#c84a3a"), 0, 3 + k * 7.5, 0), at(part(cone(w * 0.78, 3.4, 4), c.roof), 0, 7.6 + k * 7.5, 0, 0, Math.PI / 4), at(part(torus(w * 0.5, 0.15, 4, 16), "#ffd23a", T.neon), 0, 6.1 + k * 7.5, 0, Math.PI / 2)); }
        P.push(at(part(cyl(0.3, 0.5, 8, 8), "#ffd23a", T.chrome), 0, 42, 0));
        this.lm(P, x, 0.3, z); this.addRect(x - 7, z - 7, x + 7, z + 7, 45); glows.push({ x, y: 22, z, s: 34, c: new THREE.Color("#ffc080"), a: 0.4 }); break;
      }
      case "ring": {
        const ring = this.lm([at(part(torus(30, 1.6, 10, 64), "#7af0ff", T.neon), 0, 0, 0), at(part(torus(26, 0.5, 6, 64), "#ff2a8a", T.neon), 0, 0, 0)], x, 70, z);
        this.spin.push({ obj: ring, axis: "y", speed: 0.25 });
        this.lm([at(part(cyl(3, 4, 40, 16), "#e8eef8"), 0, 20, 0), at(part(sph(5, 16, 12), "#2a4a8a", T.glass), 0, 42, 0)], x, 0.3, z);
        this.addRect(x - 4, z - 4, x + 4, z + 4, 45); glows.push({ x, y: 70, z, s: 70, c: new THREE.Color("#7af0ff"), a: 0.35 }); break;
      }
      case "billboards": {
        for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; const px = x + Math.sin(a) * 10, pz = z + Math.cos(a) * 10; this.lm([at(part(box(5, 30, 5), "#2a2440"), 0, 15, 0), at(part(box(16, 9, 0.6), "#fff", T.glow), 0, 34, 0), at(part(box(17, 10, 0.4), "#16141e"), 0, 34, -0.4)], px, 0.3, pz, "#fff", k % 2 ? "#ff3ab0" : "#2af0ff", a); glows.push({ x: px + Math.sin(a) * 2, y: 34, z: pz + Math.cos(a) * 2, s: 24, c: new THREE.Color(k % 2 ? "#ff3ab0" : "#2af0ff"), a: 0.5 }); this.addRect(px - 2.5, pz - 2.5, px + 2.5, pz + 2.5, 40); }
        break;
      }
      case "falls": case "mesas": case "stacks": case "cranes": case "wheel": case "lighthouse": default: {
        // edge landmarks are placed by edge(); a central plaza statue here
        this.lm([at(part(cyl(4, 4.6, 1.2, 20), "#d8d4cc"), 0, 0.6, 0), at(part(box(2.2, 8, 2.2), "#c8b890"), 0, 5, 0), at(part(sph(1.8, 12, 10), "#ffd23a", T.chrome), 0, 10.4, 0)], x, 0.3, z);
        this.addRect(x - 4, z - 4, x + 4, z + 4, 10);
      }
    }
  }
  private edge(c: CityDef, R: () => number, towers: { x: number; z: number; w: number; d: number; y: number; h: number; wall: string; st: number; seed: number; cw: number; fh: number }[], glows: { x: number; y: number; z: number; s: number; c: THREE.Color; a: number }[]) {
    const far = HALF + RW;
    // a low wall / guard rail all round so cars stay in the city
    const railC = c.edge === "sea" ? "#c8ccd4" : "#8a8e96";
    for (const [x0, z0, x1, z1] of [[-far - 2, -far - 2, far + 2, -far], [-far - 2, far, far + 2, far + 2], [-far - 2, -far, -far, far], [far, -far, far + 2, far]] as [number, number, number, number][]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 1.2, z1 - z0).translate(0, 0.6, 0), new THREE.MeshStandardMaterial({ color: railC, roughness: 0.6 }));
      m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); this.add(m);
      this.addRect(x0, z0, x1, z1, 1.2);
    }
    if (c.edge === "sea") {
      // the sea to the south (+z) beyond the wall, with a beach or a quay
      const w = new THREE.Mesh(new THREE.PlaneGeometry(3600, 1700).rotateX(-Math.PI / 2), this.waterMesh(c.water));
      w.position.set(0, -0.6, far + 2 + 850); this.add(w); this.water = w;
      const sand = new THREE.Mesh(new THREE.BoxGeometry(3600, 1, c.style === "deco" ? 26 : 6).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: c.style === "deco" ? "#f0dcb0" : "#9a9890", roughness: 0.9 }));
      sand.position.set(0, 0.0, far + 2 + (c.style === "deco" ? 13 : 3)); this.add(sand);
      if (c.landmark === "cranes") for (let k = 0; k < 4; k++) { const px = -240 + k * 160; this.lm([...[-1, 1].flatMap((s) => [at(part(box(1.4, 34, 1.4), "#fff", T.body), s * 7, 17, -6), at(part(box(1.4, 34, 1.4), "#fff", T.body), s * 7, 17, 6)]), at(part(box(16, 3, 60), "#fff", T.body), 0, 35, 8), at(part(box(4, 6, 6), "#2a2e36"), 0, 31, 16), at(part(sph(0.5, 8, 6), "#ff2a2a", T.neon), 0, 37, 38)], px, 0, far + 12, k % 2 ? "#e8402a" : "#2a6ae8"); glows.push({ x: px, y: 37, z: far + 50, s: 4, c: new THREE.Color("#ff3a3a"), a: 0.9 }); }
      if (c.landmark === "wheel") { const hub = new THREE.Group(); hub.position.set(120, 34, far + 18); const wheelM = this.lm([at(part(torus(30, 0.7, 8, 64), "#fff", T.neon), 0, 0, 0), ...Array.from({ length: 12 }, (_, k) => at(part(box(0.5, 60, 0.5), "#e8eef4"), 0, 0, 0, 0, 0, (k * Math.PI) / 12)), ...Array.from({ length: 16 }, (_, k) => at(part(rbox(3, 3, 3, 0.6, 1), k % 2 ? "#ff8ab8" : "#7ae0ff"), Math.cos((k * Math.PI) / 8) * 30, Math.sin((k * Math.PI) / 8) * 30, 0))], 0, 0, 0, "#fff", "#ff3ab0"); hub.add(wheelM); this.group.add(hub); this.meshes.push(hub); this.spin.push({ obj: wheelM, axis: "z", speed: 0.12 }); this.lm([at(part(box(1.6, 36, 1.6), "#e8eef4"), -8, 17, 0, 0, 0, 0.25), at(part(box(1.6, 36, 1.6), "#e8eef4"), 8, 17, 0, 0, 0, -0.25)], 120, 0, far + 18); glows.push({ x: 120, y: 34, z: far + 18, s: 70, c: new THREE.Color("#ff8ad8"), a: 0.3 }); }
      if (c.landmark === "lighthouse") { this.lm([at(part(cyl(5, 7, 3, 20), "#6a6e76"), 0, 1.5, 0), at(part(cyl(3, 4.2, 30, 20), "#f4f4f4"), 0, 18, 0), ...[0, 1, 2].map((k) => at(part(cyl(3.4 - k * 0.3, 3.6 - k * 0.3, 3, 20), "#e83a2a"), 0, 8 + k * 9, 0)), at(part(cyl(2.4, 2.4, 3, 12), "#fff6c0", T.neon), 0, 34.5, 0), at(part(cone(3.2, 3, 12), "#2a2e36"), 0, 37.5, 0)], -180, 0, far + 40); const beam = this.lm([at(part(cone(5, 70, 16, ), "#fff6c0", T.neon), 0, -35, 0, 0, 0, 0)], -180, 34.5, far + 40); beam.rotation.z = Math.PI / 2; (beam.material as THREE.MeshStandardMaterial).transparent = true; (beam.material as THREE.MeshStandardMaterial).opacity = 0.25; (beam.material as THREE.MeshStandardMaterial).depthWrite = false; const g = new THREE.Group(); g.position.set(-180, 34.5, far + 40); beam.position.set(0, 0, 0); g.add(beam); this.group.add(g); this.meshes.push(g); this.spin.push({ obj: g, axis: "y", speed: 0.9 }); this.beacon = g; glows.push({ x: -180, y: 34.5, z: far + 40, s: 16, c: new THREE.Color("#fff0b0"), a: 0.9 }); }
    }
    // the far horizon: hills, peaks, mesas or a skyline, all round (behind the sea too, far off)
    const ringN = this.low ? 26 : 44;
    for (let k = 0; k < ringN; k++) {
      const a = (k / ringN) * Math.PI * 2 + R() * 0.1, rr = 620 + R() * 380, x = Math.sin(a) * rr, z = Math.cos(a) * rr;
      if (c.edge === "mesa") this.lm([at(part(cyl(30 + R() * 40, 45 + R() * 50, 50 + R() * 70, 7), "#b8603a"), 0, 30, 0), at(part(cyl(28, 34, 6, 7), "#d88a5a"), 0, 64, 0)], x, 0, z);
      else if (c.edge === "peaks") this.lm([at(part(cone(110 + R() * 80, 150 + R() * 120, 7), "#7a8aa0"), 0, 80, 0), at(part(cone(52, 70, 7), "#f4f8ff"), 0, 160 + R() * 20, 0)], x, -40, z);
      else if (c.edge === "hills") this.lm([at(part(sph(1, 12, 8), c.tree === "jungle" ? "#2a7a3a" : c.tree === "blossom" ? "#6aa860" : "#6a9a50"), 0, 0, 0, 0, 0, 0, 110 + R() * 90, 60 + R() * 70, 110 + R() * 90)], x, -20, z);
      else if (c.edge === "skyline" || c.edge === "sea") {
        if (c.edge === "sea" && z > far) continue;
        const n = 3 + Math.floor(R() * 4);
        for (let q = 0; q < n; q++) { const h = (c.height[1] * 0.6) * (0.4 + R() * 1.1), w = 14 + R() * 22; towers.push({ x: x + (R() - 0.5) * 70, z: z + (R() - 0.5) * 70, w, d: w, y: 0, h, wall: pick(R, c.walls), st: c.style === "future" || c.style === "neon" ? 2 : 0, seed: R() * 100, cw: 3.4, fh: 3.6 }); }
      }
    }
    if (c.landmark === "mesas") for (let k = 0; k < 6; k++) { const a = -0.6 + k * 0.25, x = Math.sin(a) * 430, z = -Math.cos(a) * 430; this.lm([at(part(cyl(26, 34, 120, 8), "#c0643a"), 0, 60, 0), at(part(cyl(28, 28, 4, 8), "#d88a5a"), 0, 120, 0)], x, 0, z); }
    if (c.landmark === "stacks") for (let k = 0; k < 4; k++) { const x = -260 + k * 40, z = -far - 30; this.lm([at(part(cyl(4, 6, 70, 16), "#8a6a5a"), 0, 35, 0), ...[0, 1].map((q) => at(part(cyl(4.2, 4.2, 3, 16), "#fff", T.body), 0, 50 + q * 12, 0))], x, 0, z, "#e8e4dc"); this.stackTops.push(new THREE.Vector3(x, 72, z)); glows.push({ x, y: 72, z, s: 6, c: new THREE.Color("#ff4a2a"), a: 0.8 }); }
    if (c.landmark === "falls") { this.lm([at(part(sph(1, 14, 10), "#2a7a3a"), 0, 0, 0, 0, 0, 0, 160, 110, 90), at(part(box(30, 150, 1), "#e8f8ff", T.neon), 0, 40, 88)], 0, -20, -far - 120); }

    // ---- the outskirts: low blocks on the street grid just past the wall (the ground shader runs the roads on under
    // them), so the land beyond the city is a town rather than an empty field; never on the sea side or on a landmark
    const ring = this.low ? 2 : 3, lot = S - RW * 2 - 2;
    const clear: [number, number, number][] = [];
    if (c.landmark === "stacks") clear.push([-200, -far - 30, 90]);
    if (c.landmark === "falls") clear.push([0, -far - 120, 170]);
    if (c.landmark === "mesas") for (let k = 0; k < 6; k++) { const a = -0.6 + k * 0.25; clear.push([Math.sin(a) * 430, -Math.cos(a) * 430, 70]); }
    this.gu.uRing.value = ring; this.gu.uSeaS.value = c.edge === "sea" ? 1 : 0;
    for (let i = -ring; i < N + ring; i++) for (let j = -ring; j < N + ring; j++) {
      if (i >= 0 && i < N && j >= 0 && j < N) continue;
      const cx = -HALF + (i + 0.5) * S, cz = -HALF + (j + 0.5) * S;
      if (c.edge === "sea" && cz > far) continue;
      if (clear.some(([x, z, r]) => Math.hypot(cx - x, cz - z) < r)) continue;
      if (R() < 0.2) continue; // a field between the blocks
      const k = Math.max(i < 0 ? -i : i >= N ? i - N + 1 : 0, j < 0 ? -j : j >= N ? j - N + 1 : 0); // 1 = next to the wall
      const sub = R() < 0.55 ? 2 : 1, cell = lot / sub;
      for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) {
        if (sub === 2 && R() < 0.22) continue;
        const w = cell * (0.6 + R() * 0.32), d = cell * (0.6 + R() * 0.32), h = 5 + R() * (k === 1 ? 24 : k === 2 ? 15 : 9);
        const x = cx - lot / 2 + (a + 0.5) * cell, z = cz - lot / 2 + (b + 0.5) * cell;
        towers.push({ x, z, w, d, y: 0, h, wall: pick(R, c.walls), st: c.style === "future" || c.style === "neon" ? 2 : 0, seed: Math.floor(R() * 97), cw: 3.4, fh: 3.4 });
        this.addRect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h);
      }
    }
  }

  // ---------------------------------------------------------------- questions from the game
  /** the tallest roof within r of a point (cinematic cameras stay above it) */
  roofAt(x: number, z: number, r: number) {
    let m = 0;
    const cx0 = Math.floor((x - r) / CELL), cx1 = Math.floor((x + r) / CELL), cz0 = Math.floor((z - r) / CELL), cz1 = Math.floor((z + r) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const l = this.grid.get(cellKey(cx, cz)); if (!l) continue;
      for (const k of l) { const b = this.rects[k]; if (b.h > m && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) m = b.h; }
    }
    return m;
  }
  /** push a circle (a car) out of the buildings: returns the strength of the hit (0 = none) and the wall normal in out */
  collide(x: number, z: number, r: number, out: { x: number; z: number; nx: number; nz: number }, y = 0): number {
    out.x = x; out.z = z; out.nx = 0; out.nz = 0;
    let hit = 0;
    const cx0 = Math.floor((x - r) / CELL), cx1 = Math.floor((x + r) / CELL), cz0 = Math.floor((z - r) / CELL), cz1 = Math.floor((z + r) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const l = this.grid.get(cellKey(cx, cz)); if (!l) continue;
      for (const k of l) {
        const b = this.rects[k]; if (y > b.h) continue;
        const px = Math.max(b.x0, Math.min(out.x, b.x1)), pz = Math.max(b.z0, Math.min(out.z, b.z1));
        let dx = out.x - px, dz = out.z - pz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 < 1e-6) { // centre inside: push out along the shortest side
          const l0 = out.x - b.x0, l1 = b.x1 - out.x, l2 = out.z - b.z0, l3 = b.z1 - out.z, m = Math.min(l0, l1, l2, l3);
          if (m === l0) { dx = -1; dz = 0; out.x = b.x0 - r; } else if (m === l1) { dx = 1; dz = 0; out.x = b.x1 + r; } else if (m === l2) { dx = 0; dz = -1; out.z = b.z0 - r; } else { dx = 0; dz = 1; out.z = b.z1 + r; }
          out.nx = dx; out.nz = dz; hit = Math.max(hit, r); continue;
        }
        const d = Math.sqrt(d2), pen = r - d;
        dx /= d; dz /= d; out.x += dx * pen; out.z += dz * pen; out.nx = dx; out.nz = dz; hit = Math.max(hit, pen);
      }
    }
    return hit;
  }
  /** is there a building between two points (a line of sight check, sampled) */
  blocked(x0: number, z0: number, x1: number, z1: number, y = 2): boolean {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.min(24, Math.ceil(d / 8));
    for (let k = 1; k < n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const l = this.grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) continue;
      for (const q of l) { const b = this.rects[q]; if (b.h > y && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true; }
    }
    return false;
  }
  /** props within r of a point that are still standing */
  propsNear(x: number, z: number, r: number, cb: (p: Prop) => void) {
    const cx0 = Math.floor((x - r - 2) / CELL), cx1 = Math.floor((x + r + 2) / CELL), cz0 = Math.floor((z - r - 2) / CELL), cz1 = Math.floor((z + r + 2) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const l = this.pgrid.get(cellKey(cx, cz)); if (!l) continue;
      for (const k of l) { const p = this.props[k]; if (!p.alive || p.r <= 0) continue; const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < (r + p.r) * (r + p.r)) cb(p); }
    }
  }
  smash(p: Prop) { if (!p.alive) return; p.alive = false; p.pool.put(p.slot); }
  /** bring every smashed prop back (a new phase) */
  restoreProps() { for (const p of this.props) if (!p.alive) { const s = p.pool.take(); if (s < 0) continue; p.slot = s; p.alive = true; p.pool.place(s, p.x, p.y, p.z, p.ry, 0, 0, p.s); p.pool.paint(s, "#fff", "#000"); } for (const q of this.pools) q.commit(); }
  /** is this point on a road (not on a block) */
  onRoad(x: number, z: number) { const ox = Math.abs((((x + HALF) % S) + S) % S - S / 2), oz = Math.abs((((z + HALF) % S) + S) % S - S / 2); return (ox > S / 2 - RW || oz > S / 2 - RW) && Math.abs(x) < HALF + RW && Math.abs(z) < HALF + RW; }
  /** the nearest junction (grid indices) */
  nearNode(x: number, z: number): [number, number] { return [Math.max(0, Math.min(N, Math.round((x + HALF) / S))), Math.max(0, Math.min(N, Math.round((z + HALF) / S)))]; }
  update(dt: number, t: number) {
    for (const s of this.spin) s.obj.rotation[s.axis] += s.speed * dt;
    void t;
  }
  commit() { for (const p of this.pools) p.commit(); }
  clear() {
    for (const o of this.meshes) { o.removeFromParent(); o.traverse((q) => { const m = q as THREE.Mesh; if (m.geometry && m.geometry !== this.bldGeo) m.geometry.dispose(); if (m.material && m.material !== this.bMat && m.material !== this.slabMat && m.material !== this.capMat && m.material !== this.vmat && m.material !== this.waterM) (m.material as THREE.Material).dispose(); }); }
    this.meshes = []; this.spin = []; this.beacon = null; this.stackTops = [];
    for (const p of this.pools) p.dispose(); this.pools = [];
    this.bldGeo?.dispose(); this.bldGeo = null;
    this.rects = []; this.props = []; this.ramps = []; this.parked = []; this.grid.clear(); this.pgrid.clear(); this.water = null;
    this.glows.clearAll();
  }
  dispose() { this.clear(); this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose(); this.bMat.dispose(); this.slabMat.dispose(); this.capMat.dispose(); this.vmat.dispose(); this.waterM?.dispose(); this.glows.dispose(); this.group.removeFromParent(); }
}
