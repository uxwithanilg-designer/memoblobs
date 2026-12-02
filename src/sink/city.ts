// Sinkhole Havoc's districts. A district is a grid of city blocks with roads between them (lane lines, crossings,
// pavements), each block one of: downtown towers, a ring of shops, houses with gardens, a park, a plaza, a car park, a
// pond or harbour, the city's special ground (rides, docks, farm fields, an airport apron, a rail yard, moon craters…)
// or the giant landmark. This file lays the district out (where every building, tree, lamp, person, car, boat and
// train goes and how each moves), and draws what isn't an object: the ground (one shader paints roads, pavements,
// grass, tiles, water, fields, rails and the glowing city edge, and cuts the sinkholes out of it), the sky (gradient,
// sun or moon, stars, clouds), the backdrop beyond the edge (a hazy skyline, sea, hills, dunes, peaks, jungle, farmland
// or the Moon's horizon with the Earth up in the sky) and the weather.
import * as THREE from "three";
import { rng, type PhasePlan, type StagePlan } from "./stages";
import { MODELS } from "./models";
import type { MoodLight, Realm, BlockKind } from "./realms";

export type Move = "none" | "walk" | "wander" | "car" | "train" | "boat" | "spin";
export interface Spawn { id: string; x: number; z: number; ry: number; sc: number; mv: Move; rect?: [number, number, number, number]; dir?: number; speed?: number; t?: number; park?: boolean; group?: number }

export const BLOCK = 34, ROAD = 10, PITCH = BLOCK + ROAD, RAIL = 9;
const KIND_GROUND: Record<BlockKind, number> = { down: 0, shops: 2, res: 1, park: 1, plaza: 2, parking: 4, water: 3, special: 0, landmark: 2 };
const SPECIAL_GROUND: Record<string, number> = { brightport: 2, gullwater: 0, maplegrove: 1, funfair: 2, dune: 6, frostpeak: 1, neon: 2, haystack: 5, emerald: 1, skyport: 0, ironworks: 0, lunar: 1 };
export const MAX_HOLES = 16;

export interface Layout { n: number; half: number; edge: number; spawns: Spawn[]; roadsX: number[]; roadsZ: number[]; kinds: BlockKind[]; trains: boolean; railHalf: number; landmark: { x: number; z: number } | null }

/** lay out a district: blocks, roads, everything on them and how it moves */
export function layout(plan: StagePlan, ph: PhasePlan): Layout {
  const R = rng(ph.seed), realm = plan.realm, mix = plan.mix;
  const n = ph.size, half = (n * PITCH + ROAD) / 2, railHalf = half + RAIL / 2 + 1, edge = ph.trains ? half + RAIL + 2 : half;
  const pick = <T,>(a: T[]): T => a[Math.floor(R() * a.length) % a.length];
  const listOf = (k: keyof Realm) => { const a = realm[k] as string[]; const b = mix ? (mix[k] as string[]) : []; return mix && b.length && R() < 0.35 ? b : a; };
  // the block types: weighted by the city, the landmark near the middle, no water at the very centre
  const weights = Object.entries({ ...realm.blocks, ...(mix ? { special: (realm.blocks.special ?? 0) + 2 } : {}) }).filter(([k]) => k !== "landmark") as [BlockKind, number][];
  const tot = weights.reduce((a, [, w]) => a + w, 0);
  const kinds: BlockKind[] = [];
  for (let i = 0; i < n * n; i++) { let r = R() * tot, k: BlockKind = "park"; for (const [kk, w] of weights) { r -= w; if (r <= 0) { k = kk; break; } } kinds.push(k); }
  const mid = Math.floor(n / 2), lmI = (mid + (R() < 0.5 ? 0 : 1) * (n > 5 ? 1 : 0)) * n + mid - (R() < 0.5 ? 1 : 0);
  kinds[Math.max(0, Math.min(n * n - 1, lmI))] = "landmark";
  if (ph.kind === "demolish") for (let i = 0; i < n * n; i++) if (kinds[i] === "water" || kinds[i] === "park") kinds[i] = R() < 0.6 ? "down" : kinds[i];
  const spawns: Spawn[] = [];
  const S = (id: string, x: number, z: number, ry = R() * Math.PI * 2, sc = 1, mv: Move = "none", extra: Partial<Spawn> = {}) => { if (MODELS[id]) spawns.push({ id, x, z, ry, sc, mv, ...extra }); };
  const roadsX: number[] = [], roadsZ: number[] = [];
  for (let i = 0; i <= n; i++) { roadsX.push(-half + ROAD / 2 + i * PITCH); roadsZ.push(-half + ROAD / 2 + i * PITCH); }
  let landmark: { x: number; z: number } | null = null;
  const facing = (side: number) => [Math.PI, 0, -Math.PI / 2, Math.PI / 2][side]; // a thing on side 0 (north edge, -z) faces -z…
  for (let bi = 0; bi < n; bi++) for (let bj = 0; bj < n; bj++) {
    const kind = kinds[bj * n + bi];
    const x0 = -half + ROAD + bi * PITCH, z0 = -half + ROAD + bj * PITCH, cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2, x1 = x0 + BLOCK, z1 = z0 + BLOCK;
    const people = (k: number, wander = false) => { for (let i = 0; i < k; i++) { const id = pick(listOf("people")); if (wander) S(id, x0 + 5 + R() * (BLOCK - 10), z0 + 5 + R() * (BLOCK - 10), R() * 6.28, 0.95 + R() * 0.12, "wander", { rect: [x0 + 4, z0 + 4, x1 - 4, z1 - 4], speed: 1.1 + R() * 0.5 }); else S(id, 0, 0, 0, 0.95 + R() * 0.12, "walk", { rect: [x0 + 1.4, z0 + 1.4, x1 - 1.4, z1 - 1.4], dir: R() < 0.5 ? 1 : -1, t: R(), speed: 1.2 + R() * 0.5 }); } };
    // street things along the pavement edge (lamps at the corners, the rest spread out)
    if (kind !== "water") {
      const street = listOf("street");
      for (let side = 0; side < 4; side++) for (let k = 0; k < 4; k++) {
        if (R() < 0.3) continue;
        const u = 3 + (k + 0.3 + R() * 0.4) * ((BLOCK - 6) / 4), id = k === 0 && R() < 0.6 ? "lamp" : pick(street);
        const [x, z] = side === 0 ? [x0 + u, z0 + 1.0] : side === 1 ? [x0 + u, z1 - 1.0] : side === 2 ? [x0 + 1.0, z0 + u] : [x1 - 1.0, z0 + u];
        S(id, x, z, facing(side) + (id === "bench" || id === "busstop" ? Math.PI : 0), 1);
      }
      people(3 + Math.floor(R() * 4));
    }
    const lot = (cx2: number, cz2: number, w: number, ids: string[], side?: number) => { const id = pick(ids); S(id, cx2, cz2, side !== undefined ? facing(side) : Math.floor(R() * 4) * (Math.PI / 2), 0.9 + R() * 0.15); return id; };
    switch (kind) {
      case "down": {
        if (R() < 0.45) { lot(cx, cz, 18, listOf("big")); for (let k = 0; k < 4; k++) S(pick(["tree", "bush", "flowers", "bench", "bike", "vending"]), cx + (k % 2 ? 1 : -1) * 13, cz + (k < 2 ? 1 : -1) * 13); }
        else for (let k = 0; k < 4; k++) lot(cx + (k % 2 ? 1 : -1) * 7.5, cz + (k < 2 ? 1 : -1) * 7.5, 13, R() < 0.55 ? listOf("big") : listOf("mid"));
        people(2, true);
        break;
      }
      case "shops": {
        for (let side = 0; side < 4; side++) for (let k = 0; k < 3; k++) {
          if (R() < 0.18) continue;
          const u = 7 + k * 10, [x, z] = side === 0 ? [x0 + u, z0 + 7] : side === 1 ? [x0 + u, z1 - 7] : side === 2 ? [x0 + 7, z0 + u] : [x1 - 7, z0 + u];
          if (Math.abs(x - cx) < 4 && Math.abs(z - cz) < 4) continue;
          if ((side >= 2) && (k === 0 || k === 2)) continue;
          S(R() < 0.75 ? pick(listOf("small")) : pick(listOf("mid")), x, z, facing(side), 0.85 + R() * 0.15);
        }
        for (let k = 0; k < 4; k++) S(pick(listOf("plaza")), cx + (R() - 0.5) * 8, cz + (R() - 0.5) * 8);
        people(6, true);
        break;
      }
      case "res": {
        for (let k = 0; k < 4; k++) {
          const lx = cx + (k % 2 ? 1 : -1) * 8, lz = cz + (k < 2 ? 1 : -1) * 8, side = k < 2 ? 1 : 0;
          S(pick(listOf("mid").concat(listOf("small"))), lx, lz + (side === 1 ? 1 : -1), facing(side), 0.85 + R() * 0.12);
          S(pick(["tree", "bush", "oak", "hedge", "flowers"].filter((x) => MODELS[x])), lx + (k % 2 ? 6 : -6), lz + (R() - 0.5) * 6);
          if (R() < 0.6) S(pick(listOf("cars")), lx + (k % 2 ? -5.5 : 5.5), lz + (side === 1 ? 4 : -4), Math.PI / 2 + (R() < 0.5 ? Math.PI : 0), 1, "none", { park: true });
        }
        if (realm.animals.length && R() < 0.7) S(pick(realm.animals), cx, cz, 0, 1, "wander", { rect: [x0 + 4, z0 + 4, x1 - 4, z1 - 4], speed: 1.3 });
        people(2, true);
        break;
      }
      case "park": {
        const center = R() < 0.6 ? "fountain" : "statue";
        S(MODELS[center] ? center : "fountain", cx, cz, 0, 1.1);
        const plants = listOf("park");
        for (let k = 0; k < 12; k++) { const a = R() * Math.PI * 2, d = 7 + R() * 9; S(pick(plants), cx + Math.cos(a) * d, cz + Math.sin(a) * d, R() * 6.28, 0.85 + R() * 0.35); }
        for (let k = 0; k < 4; k++) S("bench", cx + Math.cos((k * Math.PI) / 2) * 4.2, cz + Math.sin((k * Math.PI) / 2) * 4.2, -(k * Math.PI) / 2 - Math.PI / 2);
        people(7, true);
        for (let k = 0; k < Math.min(2, realm.animals.length); k++) S(pick(realm.animals), cx + 6, cz, 0, 1, "wander", { rect: [x0 + 4, z0 + 4, x1 - 4, z1 - 4], speed: 1.4 });
        break;
      }
      case "plaza": {
        S(R() < 0.5 ? "statue" : "fountain", cx, cz, R() * 6.28, 1.2);
        const pl = listOf("plaza");
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + R() * 0.3, d = 9 + R() * 3; S(pick(pl), cx + Math.cos(a) * d, cz + Math.sin(a) * d, -a + Math.PI / 2); }
        people(12, true);
        break;
      }
      case "parking": {
        const cars = listOf("cars").filter((c) => c !== "citybus" && c !== "bus" && c !== "truck" && c !== "firetruck");
        for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) if (R() < 0.75) S(pick(cars.length ? cars : ["car"]), x0 + 5 + k * 6, z0 + 7 + r * 10, (r % 2 ? 0 : Math.PI) + (R() - 0.5) * 0.1, 1, "none", { park: true });
        people(2, true);
        break;
      }
      case "water": {
        const boats = listOf("water");
        for (let k = 0; k < (boats.length ? 3 : 0); k++) S(pick(boats), cx + (R() - 0.5) * 10, cz + (R() - 0.5) * 10, R() * 6.28, 1, "boat", { rect: [x0 + 6, z0 + 6, x1 - 6, z1 - 6], speed: 1.2 + R(), t: R() * 6.28 });
        for (let k = 0; k < 4; k++) S(R() < 0.5 ? "bench" : "lamp", x0 + 2 + (k % 2) * (BLOCK - 4), z0 + 6 + Math.floor(k / 2) * (BLOCK - 12), k % 2 ? -Math.PI / 2 : Math.PI / 2);
        break;
      }
      case "special": {
        const sp = (mix && R() < 0.5 && mix.special.length ? mix.special : realm.special.length ? realm.special : realm.park);
        for (let gx = 0; gx < 4; gx++) for (let gz = 0; gz < 4; gz++) {
          if (R() < 0.3) continue;
          const id = pick(sp), x = x0 + 5 + gx * 8 + (R() - 0.5) * 2, z = z0 + 5 + gz * 8 + (R() - 0.5) * 2, m = MODELS[id];
          if (!m) continue;
          if (m.cat === "animal" || m.cat === "person") S(id, x, z, R() * 6.28, 1, "wander", { rect: [x0 + 3, z0 + 3, x1 - 3, z1 - 3], speed: 1.2 + R() * 0.4 });
          else S(id, x, z, m.cat === "vehicle" || id === "container" ? Math.floor(R() * 2) * (Math.PI / 2) : R() * 6.28, 1, "none", { park: m.cat === "vehicle" });
        }
        people(3, true);
        break;
      }
      case "landmark": {
        landmark = { x: cx, z: cz };
        S(realm.landmark, cx, cz, Math.floor(R() * 4) * (Math.PI / 2), 1);
        for (let k = 0; k < 4; k++) S(pick(listOf("plaza")), cx + (k % 2 ? 1 : -1) * 14, cz + (k < 2 ? 1 : -1) * 14);
        people(5, true);
        break;
      }
    }
  }
  // traffic: rectangles round groups of blocks, driven on the right-hand lane
  const cars = listOf("cars"), nCars = Math.round(n * n * 1.0 + 4);
  for (let k = 0; k < nCars; k++) {
    const i1 = Math.floor(R() * n), j1 = Math.floor(R() * n), i2 = Math.min(n, i1 + 1 + Math.floor(R() * Math.min(3, n - i1))), j2 = Math.min(n, j1 + 1 + Math.floor(R() * Math.min(3, n - j1)));
    const dir = R() < 0.5 ? 1 : -1, lane = 2.4 * (dir > 0 ? -1 : 1);
    S(pick(cars), 0, 0, 0, 1, "car", { rect: [roadsX[i1] - lane, roadsZ[j1] - lane, roadsX[i2] + lane, roadsZ[j2] + lane], dir, t: R(), speed: 6.5 + R() * 4.5 });
  }
  // a train round the city on the rail loop
  if (ph.trains) {
    const [lo, wa] = realm.trains, len = 4 + Math.floor(R() * 3);
    for (let g = 0; g < (n >= 6 ? 2 : 1); g++) for (let k = 0; k <= len; k++) S(k === 0 ? lo : wa, 0, 0, 0, 1, "train", { rect: [-railHalf, -railHalf, railHalf, railHalf], dir: 1, t: g * 0.5 - k * (9.2 / (8 * railHalf)), speed: 7 + n * 0.2, group: g });
  }
  return { n, half, edge, spawns, roadsX, roadsZ, kinds, trains: ph.trains, railHalf, landmark };
}

/** a point on a rectangle loop (rounded corners of radius rad) at parameter t (0..1); writes x, z and heading */
export function loopAt(rect: [number, number, number, number], t: number, dir: number, out: { x: number; z: number; a: number }, rad = 0) {
  const [x1, z1, x2, z2] = rect, w = x2 - x1, h = z2 - z1, P = 2 * (w + h);
  let u = (((dir > 0 ? t : 1 - t) % 1) + 1) % 1 * P;
  let x: number, z: number, fx: number, fz: number;
  if (u < w) { x = x1 + u; z = z1; fx = 1; fz = 0; }
  else if ((u -= w) < h) { x = x2; z = z1 + u; fx = 0; fz = 1; }
  else if ((u -= h) < w) { x = x2 - u; z = z2; fx = -1; fz = 0; }
  else { u -= w; x = x1; z = z2 - u; fx = 0; fz = -1; }
  if (rad > 0) {
    // cut the corners: pull the point toward the inside near a corner
    const cxp = Math.min(x - x1, x2 - x), czp = Math.min(z - z1, z2 - z);
    if (cxp < rad && czp < rad) { const k = (rad - Math.max(cxp, czp)) / rad; const ix = x - x1 < x2 - x ? 1 : -1, iz = z - z1 < z2 - z ? 1 : -1; x += ix * k * rad * 0.3; z += iz * k * rad * 0.3; }
  }
  if (dir < 0) { fx = -fx; fz = -fz; }
  out.x = x; out.z = z; out.a = Math.atan2(fx, fz);
}

// ---------------------------------------------------------------- the ground

export interface GroundUniforms {
  uHoles: { value: THREE.Vector4[] }; uRims: { value: THREE.Vector3[] }; uMap: { value: THREE.DataTexture | null }; uN: { value: number }; uHalf: { value: number }; uEdge: { value: number }; uRail: { value: number }; uTime: { value: number };
  uRoad: { value: THREE.Color }; uLine: { value: THREE.Color }; uWalk: { value: THREE.Color }; uGrass: { value: THREE.Color }; uPlaza: { value: THREE.Color }; uLot: { value: THREE.Color }; uWater: { value: THREE.Color }; uOut: { value: THREE.Color }; uNight: { value: number }; uCrater: { value: number };
}

export class City {
  readonly group = new THREE.Group();
  readonly u: GroundUniforms;
  private ground: THREE.Mesh; private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private backdrop: THREE.Group = new THREE.Group(); private weather: THREE.Points | null = null; private wPos: Float32Array | null = null; private wVel: Float32Array | null = null; private wKind = "none";
  private map: THREE.DataTexture | null = null;
  half = 100; edge = 100;
  constructor(private scene: THREE.Scene, private lite: boolean) {
    this.u = {
      uHoles: { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) }, uRims: { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector3(1, 1, 1)) },
      uMap: { value: null }, uN: { value: 5 }, uHalf: { value: 100 }, uEdge: { value: 100 }, uRail: { value: 0 }, uTime: { value: 0 },
      uRoad: { value: new THREE.Color() }, uLine: { value: new THREE.Color() }, uWalk: { value: new THREE.Color() }, uGrass: { value: new THREE.Color() }, uPlaza: { value: new THREE.Color() }, uLot: { value: new THREE.Color() }, uWater: { value: new THREE.Color() }, uOut: { value: new THREE.Color() }, uNight: { value: 0 }, uCrater: { value: 0 },
    };
    const gm = new THREE.MeshLambertMaterial({ color: 0xffffff });
    gm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <project_vertex>", "#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", GROUND_FS_HEAD).replace("#include <color_fragment>", GROUND_FS_BODY).replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += gGlow;");
    };
    gm.customProgramCacheKey = () => "sink-ground";
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), gm);
    this.ground.receiveShadow = true; this.ground.renderOrder = -1;
    this.group.add(this.ground);
    // the sky: a gradient dome with the sun (or the moon), stars at night and soft cloud bands
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() }, sunCol: { value: new THREE.Color() }, night: { value: 0 }, time: { value: 0 }, clouds: { value: 1 }, earth: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: SKY_FS,
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.group.add(this.sky, this.backdrop);
    scene.add(this.group);
  }

  /** set up the ground for a laid-out district, with the city's colours and light */
  build(L: Layout, plan: StagePlan, light: MoodLight) {
    const realm = plan.realm, g = realm.ground, u = this.u;
    this.half = L.half; this.edge = L.edge;
    const size = L.edge * 2 + 1800;
    this.ground.scale.set(size, 1, size);
    u.uN.value = L.n; u.uHalf.value = L.half; u.uEdge.value = L.edge; u.uRail.value = L.trains ? L.railHalf : 0; u.uCrater.value = realm.id === "lunar" ? 1 : 0;
    u.uRoad.value.set(g.road); u.uLine.value.set(g.line); u.uWalk.value.set(g.walk); u.uGrass.value.set(g.grass); u.uPlaza.value.set(g.plaza); u.uLot.value.set(g.lot); u.uWater.value.set(g.water); u.uOut.value.set(g.out);
    u.uNight.value = light.night;
    // the block map: ground kind per block
    this.map?.dispose();
    const data = new Uint8Array(L.n * L.n * 4);
    for (let i = 0; i < L.n * L.n; i++) { const k = L.kinds[i]; data[i * 4] = (k === "special" ? SPECIAL_GROUND[realm.id] ?? 0 : KIND_GROUND[k]) * 30; data[i * 4 + 3] = 255; }
    this.map = new THREE.DataTexture(data, L.n, L.n, THREE.RGBAFormat); this.map.magFilter = THREE.NearestFilter; this.map.minFilter = THREE.NearestFilter; this.map.needsUpdate = true;
    u.uMap.value = this.map;
    // sky
    const s = this.skyU;
    (s.top.value as THREE.Color).set(light.sky[0]); (s.mid.value as THREE.Color).set(light.sky[1]); (s.hor.value as THREE.Color).set(light.sky[2]); (s.sunCol.value as THREE.Color).set(light.sun);
    s.night.value = light.night; s.clouds.value = realm.id === "lunar" ? 0 : light.night > 0.9 ? 0.35 : 1; s.earth.value = realm.id === "lunar" ? 1 : 0;
    this.buildBackdrop(L, realm, light);
    this.setWeather(realm.weather === "rain" || (light.night > 0.9 && realm.weather === "none" && false) ? "rain" : realm.weather);
  }

  private buildBackdrop(L: Layout, realm: Realm, light: MoodLight) {
    for (const c of [...this.backdrop.children]) { c.removeFromParent(); const m = c as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material)?.dispose(); }
    const R = rng(L.n * 17 + realm.id.length * 31);
    const fog = new THREE.Color(light.fog), haze = light.night > 0.6 ? 0.55 : 0.62;
    // far shapes, coloured toward the fog (they sit past the fog's end, so they paint their own haze)
    const shape = (geo: THREE.BufferGeometry, n: number, place: (i: number, m: THREE.Matrix4, c: THREE.Color) => void, glow = 0) => {
      const mat = new THREE.MeshBasicMaterial({ fog: false, vertexColors: false });
      const im = new THREE.InstancedMesh(geo, mat, n); const m = new THREE.Matrix4(), c = new THREE.Color();
      for (let i = 0; i < n; i++) { place(i, m, c); c.lerp(fog, haze); im.setMatrixAt(i, m); im.setColorAt(i, c); }
      im.frustumCulled = false; im.renderOrder = -5;
      if (glow) { const mm = mat as THREE.MeshBasicMaterial; mm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n float wy = fract(gl_FragCoord.y * 0.13) ; float wx = fract(gl_FragCoord.x * 0.21); diffuseColor.rgb += step(0.6, wy) * step(0.55, wx) * ${glow.toFixed(2)} * vec3(1.0, 0.85, 0.5);`); }; mm.customProgramCacheKey = () => "sink-skyline-lit"; }
      this.backdrop.add(im);
    };
    const ring = (i: number, n: number, r0: number, r1: number) => { const a = (i / n) * Math.PI * 2 + R() * 0.05; const r = r0 + R() * (r1 - r0); return [Math.cos(a) * r, Math.sin(a) * r, a] as const; };
    const base = L.edge;
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), cone = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), sph = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    switch (realm.backdrop) {
      case "skyline": shape(box, 90, (i, m, c) => { const [x, z] = ring(i, 90, base + 160, base + 420); const h = 30 + R() * R() * 150, w = 16 + R() * 26; m.compose(new THREE.Vector3(x, -2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 3, 0)), new THREE.Vector3(w, h, w)); c.set(realm.walls[i % realm.walls.length]).multiplyScalar(0.7); }, light.night > 0.5 ? 0.9 : 0); break;
      case "sea": shape(box, 26, (i, m, c) => { const [x, z] = ring(i, 26, base + 300, base + 600); m.compose(new THREE.Vector3(x, -1, z), new THREE.Quaternion(), new THREE.Vector3(30 + R() * 30, 6 + R() * 10, 8)); c.set(i % 3 ? "#5a6a7a" : "#c84a3a"); }); shape(sph, 14, (i, m, c) => { const [x, z] = ring(i, 14, base + 500, base + 800); m.compose(new THREE.Vector3(x, -10, z), new THREE.Quaternion(), new THREE.Vector3(120 + R() * 120, 40 + R() * 50, 90)); c.set("#5a8a5a"); }); break;
      case "hills": case "farm": shape(sph, 30, (i, m, c) => { const [x, z] = ring(i, 30, base + 200, base + 520); m.compose(new THREE.Vector3(x, -8, z), new THREE.Quaternion(), new THREE.Vector3(110 + R() * 140, 30 + R() * 60, 90 + R() * 80)); c.set(realm.backdrop === "farm" ? (i % 2 ? "#9ac850" : "#d8c060") : i % 2 ? "#5a9a4a" : "#7ab85a"); }); if (realm.backdrop === "farm") shape(cone, 40, (i, m, c) => { const [x, z] = ring(i, 40, base + 100, base + 180); m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(5, 12 + R() * 6, 5)); c.set("#3a8a3a"); }); break;
      case "dunes": shape(sph, 34, (i, m, c) => { const [x, z] = ring(i, 34, base + 150, base + 520); m.compose(new THREE.Vector3(x, -6, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 3, 0)), new THREE.Vector3(120 + R() * 100, 20 + R() * 40, 50 + R() * 40)); c.set(i % 2 ? "#e8c080" : "#d8a868"); }); break;
      case "peaks": shape(cone, 28, (i, m, c) => { const [x, z] = ring(i, 28, base + 260, base + 620); const h = 120 + R() * 220; m.compose(new THREE.Vector3(x, -4, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 3, 0)), new THREE.Vector3(h * 0.7, h, h * 0.7)); c.set(i % 2 ? "#8a9ab0" : "#a8b8c8"); }); shape(cone, 28, (i, m, c) => { const [x, z] = ring(i, 28, base + 260, base + 620); const h = 120 + R() * 220; m.compose(new THREE.Vector3(x * 1.01, h * 0.55, z * 1.01), new THREE.Quaternion(), new THREE.Vector3(h * 0.33, h * 0.48, h * 0.33)); c.set("#f2f6fa"); }); break;
      case "jungle": shape(sph, 60, (i, m, c) => { const [x, z] = ring(i, 60, base + 80, base + 300); const s = 30 + R() * 50; m.compose(new THREE.Vector3(x, 8 + R() * 20, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.8, s)); c.set(i % 3 ? "#2a7a3a" : "#3a9a4a"); }); break;
      case "moon": shape(sph, 24, (i, m, c) => { const [x, z] = ring(i, 24, base + 200, base + 600); m.compose(new THREE.Vector3(x, -14, z), new THREE.Quaternion(), new THREE.Vector3(140 + R() * 160, 26 + R() * 40, 100)); c.set(i % 2 ? "#6a6a74" : "#8a8a92"); }); break;
    }
    // near outskirts: trees and rocks just beyond the edge, real models' colours
    const nearC = realm.backdrop === "moon" ? "#7a7a82" : realm.backdrop === "dunes" ? "#c8a060" : realm.backdrop === "peaks" ? "#2a6a4a" : realm.backdrop === "sea" ? "#4a8a4a" : "#3a8a3a";
    shape(realm.backdrop === "peaks" ? cone : realm.backdrop === "dunes" || realm.backdrop === "moon" ? sph : new THREE.IcosahedronGeometry(1, 0), 70, (i, m, c) => { const [x, z] = ring(i, 70, base + 24, base + 110); const s = 4 + R() * 6; m.compose(new THREE.Vector3(x, realm.backdrop === "peaks" ? 0 : s * 0.6, z), new THREE.Quaternion(), new THREE.Vector3(s, s * (realm.backdrop === "peaks" ? 2.4 : 1), s)); c.set(nearC); });
    for (const c of this.backdrop.children) { const im = c as THREE.InstancedMesh; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }

  private setWeather(kind: string) {
    if (this.weather) { this.weather.removeFromParent(); this.weather.geometry.dispose(); (this.weather.material as THREE.Material).dispose(); this.weather = null; }
    this.wKind = kind;
    if (kind === "none") return;
    const n = this.lite ? 260 : 600, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 120; pos[i * 3 + 1] = Math.random() * 60; pos[i * 3 + 2] = (Math.random() - 0.5) * 120; vel[i * 3] = (Math.random() - 0.5) * 2; vel[i * 3 + 1] = -1; vel[i * 3 + 2] = (Math.random() - 0.5) * 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const col = { snow: 0xffffff, rain: 0x9ab8e8, sand: 0xe8c890, leaves: 0xe8902a, petals: 0xffa8d8, fireflies: 0xd8ff6a, stars: 0xbfe8ff }[kind] ?? 0xffffff;
    const size = { snow: 0.45, rain: 0.22, sand: 0.22, leaves: 0.55, petals: 0.45, fireflies: 0.4, stars: 0.3 }[kind] ?? 0.3;
    const mat = new THREE.PointsMaterial({ color: col, size, sizeAttenuation: true, transparent: true, opacity: kind === "rain" ? 0.55 : 0.9, depthWrite: false, blending: kind === "fireflies" || kind === "stars" ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false });
    this.weather = new THREE.Points(g, mat); this.weather.frustumCulled = false; this.wPos = pos; this.wVel = vel;
    this.scene.add(this.weather);
  }

  /** the sinkholes cut out of the ground: x, z, radius (0 = none) and rim colour */
  setHole(i: number, x: number, z: number, r: number, col?: THREE.Color) { this.u.uHoles.value[i].set(x, z, r, r > 0 ? 1 : 0); if (col) this.u.uRims.value[i].set(col.r, col.g, col.b); }

  update(dt: number, t: number, cam: THREE.Camera, fx: number, fz: number) {
    this.u.uTime.value = t; this.skyU.time.value = t;
    this.sky.position.copy(cam.position); this.ground.position.set(fx, 0, fz);
    this.ground.position.x = Math.round(fx / 50) * 50; this.ground.position.z = Math.round(fz / 50) * 50;
    if (this.weather && this.wPos && this.wVel) {
      const P = this.wPos, V = this.wVel, n = P.length / 3, k = this.wKind;
      const fall = k === "rain" ? 34 : k === "snow" ? 3.2 : k === "sand" ? 1 : k === "leaves" || k === "petals" ? 2.2 : 0.3, side = k === "sand" ? 14 : k === "leaves" || k === "petals" ? 2.5 : 0.6;
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        P[j] += (V[j] * side + (k === "sand" ? 10 : 0) + Math.sin(t * 1.3 + i) * (k === "fireflies" ? 0.8 : 0.3)) * dt; P[j + 1] -= fall * dt * (k === "fireflies" || k === "stars" ? Math.sin(t + i) : 1); P[j + 2] += V[j + 2] * side * dt;
        const dx = P[j] - fx, dz = P[j + 2] - fz;
        if (P[j + 1] < 0 || P[j + 1] > 70 || Math.abs(dx) > 70 || Math.abs(dz) > 70) { P[j] = fx + (Math.random() - 0.5) * 120; P[j + 1] = k === "fireflies" ? 1 + Math.random() * 8 : k === "stars" ? 20 + Math.random() * 40 : 30 + Math.random() * 35; P[j + 2] = fz + (Math.random() - 0.5) * 120; }
      }
      (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
  dispose() {
    this.group.removeFromParent(); this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose(); this.sky.geometry.dispose(); (this.sky.material as THREE.Material).dispose();
    for (const c of this.backdrop.children) { const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.map?.dispose(); this.setWeather("none");
  }
}

const GROUND_FS_HEAD = `#include <common>
varying vec3 vW;
uniform vec4 uHoles[${MAX_HOLES}]; uniform vec3 uRims[${MAX_HOLES}];
uniform sampler2D uMap; uniform float uN; uniform float uHalf; uniform float uEdge; uniform float uRail; uniform float uTime; uniform float uNight; uniform float uCrater;
uniform vec3 uRoad; uniform vec3 uLine; uniform vec3 uWalk; uniform vec3 uGrass; uniform vec3 uPlaza; uniform vec3 uLot; uniform vec3 uWater; uniform vec3 uOut;
float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
vec3 gGlow = vec3(0.0);`;
const GROUND_FS_BODY = `#include <color_fragment>
{
  vec2 p = vW.xz;
  // the sinkholes: nothing is drawn inside; the ground darkens toward the rim (the lip) and glows faintly in the hole's colour
  float shade = 1.0;
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    vec4 h = uHoles[i];
    if (h.w < 0.5) continue;
    float d = length(p - h.xy);
    if (d < h.z) discard;
    float lip = 1.0 - smoothstep(h.z, h.z * 1.18 + 0.25, d);
    shade *= 1.0 - lip * 0.55;
    gGlow += uRims[i] * lip * lip * 0.35;
  }
  float n1 = gn(p * 0.35), n2 = gn(p * 2.1);
  vec3 col;
  vec2 q = p + vec2(uHalf);
  float inside = step(abs(p.x), uHalf) * step(abs(p.y), uHalf);
  if (inside > 0.5) {
    vec2 cell = floor(q / ${PITCH.toFixed(1)}), m = q - cell * ${PITCH.toFixed(1)};
    bool rx = m.x < ${ROAD.toFixed(1)}, rz = m.y < ${ROAD.toFixed(1)};
    if (rx || rz) {
      col = uRoad * (0.9 + n2 * 0.12 + n1 * 0.06);
      // lane lines (dashed) down the middle; crossings at the block corners
      if (rx && !rz) { float c = abs(m.x - ${(ROAD / 2).toFixed(1)}); if (c < 0.12 && fract(q.y * 0.12) < 0.55) col = uLine; if (m.y > ${ROAD.toFixed(1)} && (m.y < ${(ROAD + 3.5).toFixed(1)} || m.y > ${(PITCH - 3.5).toFixed(1)}) && fract(m.x * 0.6) < 0.5 && c < 4.2) col = mix(col, vec3(0.92), 0.85); }
      if (rz && !rx) { float c = abs(m.y - ${(ROAD / 2).toFixed(1)}); if (c < 0.12 && fract(q.x * 0.12) < 0.55) col = uLine; if (m.x > ${ROAD.toFixed(1)} && (m.x < ${(ROAD + 3.5).toFixed(1)} || m.x > ${(PITCH - 3.5).toFixed(1)}) && fract(m.y * 0.6) < 0.5 && c < 4.2) col = mix(col, vec3(0.92), 0.85); }
      float edgeD = min(rx ? min(m.x, ${ROAD.toFixed(1)} - m.x) : 99.0, rz ? min(m.y, ${ROAD.toFixed(1)} - m.y) : 99.0);
      if (!(rx && rz) && edgeD < 0.35) col *= 0.82;
    } else {
      vec2 b = m - vec2(${ROAD.toFixed(1)});
      float kind = floor(texture2D(uMap, (cell + 0.5) / uN).r * 255.0 / 30.0 + 0.5);
      float walk = min(min(b.x, b.y), min(${BLOCK.toFixed(1)} - b.x, ${BLOCK.toFixed(1)} - b.y));
      if (walk < 3.0 && kind != 3.0) {
        vec2 t = fract(p * 0.8); col = uWalk * (0.92 + 0.08 * step(0.06, t.x) * step(0.06, t.y)) * (0.95 + n2 * 0.08);
        if (walk < 0.35) col = uWalk * 1.12;
      } else if (kind == 1.0) {
        col = uGrass * (0.82 + n1 * 0.22 + n2 * 0.1);
        if (uCrater > 0.5) { vec2 cc = fract(p * 0.06) - 0.5; float cr = length(cc); col *= 1.0 - 0.18 * smoothstep(0.28, 0.2, cr) + 0.12 * smoothstep(0.3, 0.26, cr) * smoothstep(0.2, 0.26, cr); }
      } else if (kind == 2.0) {
        vec2 t = fract(p * 0.5); float tile = step(0.05, t.x) * step(0.05, t.y);
        col = uPlaza * (0.86 + 0.14 * tile) * (0.96 + gh(floor(p * 0.5)) * 0.08);
        float r = length(b - vec2(${(BLOCK / 2).toFixed(1)})); if (abs(r - 11.0) < 0.6) col *= 0.85;
      } else if (kind == 3.0) {
        float w = sin(p.x * 0.9 + uTime * 1.6) * sin(p.y * 0.7 - uTime * 1.1) + gn(p * 0.6 + uTime * 0.3);
        col = uWater * (0.85 + w * 0.1);
        float sp = step(0.92, gn(p * 3.0 + vec2(uTime * 0.7, -uTime * 0.5))); col += sp * 0.25;
        if (walk < 2.2) col = uWalk * 0.85;
        gGlow += uWater * uNight * 0.08;
      } else if (kind == 4.0) {
        col = uRoad * (1.05 + n2 * 0.1);
        if (fract(b.x / 6.0) < 0.03 && fract(b.y / 10.0) > 0.25 && fract(b.y / 10.0) < 0.75) col = vec3(0.9);
      } else if (kind == 5.0) {
        col = mix(uLot, uGrass, 0.35) * (0.85 + 0.15 * step(0.5, fract(b.x * 0.5)) + n1 * 0.1);
      } else if (kind == 6.0) {
        col = mix(uLot, uOut, 0.5) * (0.88 + n1 * 0.16 + n2 * 0.06);
      } else {
        vec2 t = fract(p * 0.25); col = uLot * (0.9 + 0.08 * step(0.03, t.x) * step(0.03, t.y) + n2 * 0.06);
      }
    }
  } else {
    // outside the blocks: the rail loop (if any), then the outskirts fading off; the glowing city edge
    col = uOut * (0.8 + n1 * 0.25 + n2 * 0.08);
    if (uRail > 0.0) {
      float dr = abs(max(abs(p.x), abs(p.y)) - uRail);
      if (dr < 2.6) { col = mix(uLot, vec3(0.45, 0.42, 0.4), 0.6) * (0.85 + n2 * 0.2); float along = abs(p.x) > abs(p.y) ? p.y : p.x; if (fract(along * 1.4) < 0.3 && dr < 1.7) col = vec3(0.36, 0.26, 0.18); if (abs(dr - 0.75) < 0.12) col = vec3(0.72, 0.74, 0.78); }
    }
  }
  float e = max(abs(p.x), abs(p.y)) - uEdge;
  if (abs(e) < 0.5) { float dash = step(0.5, fract((abs(p.x) > abs(p.y) ? p.y : p.x) * 0.25 + uTime * 0.4)); col = mix(col, vec3(0.4, 1.0, 0.95), 0.6 * dash + 0.25); gGlow += vec3(0.1, 0.45, 0.4) * (0.5 + dash); }
  else if (e > 0.0 && e < 3.0) gGlow += vec3(0.05, 0.22, 0.2) * (1.0 - e / 3.0);
  diffuseColor.rgb = col * shade;
}`;

const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night; uniform float time; uniform float clouds; uniform float earth;
varying vec3 vD;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 d = normalize(vD); float y = d.y;
  vec3 c = y > 0.18 ? mix(mid, top, smoothstep(0.18, 0.75, y)) : mix(hor, mid, smoothstep(-0.02, 0.18, y));
  float s = max(0.0, dot(d, sunDir));
  c += sunCol * (pow(s, 600.0) * 2.5 + pow(s, 12.0) * 0.25 * (1.0 - night * 0.6));
  if (night > 0.6 || earth > 0.5) {
    vec2 g = vec2(atan(d.z, d.x) * 240.0, y * 320.0), cell = floor(g);
    float hs = h1(cell), pt = smoothstep(0.32, 0.0, length(fract(g) - 0.5));
    float st = step(0.975, hs) * pt * smoothstep(0.05, 0.3, y) * (0.6 + 0.4 * sin(time * 2.0 + hs * 30.0));
    c += vec3(st) * max(night, earth) * 1.4;
  }
  if (earth > 0.5) { vec3 ed = normalize(vec3(-0.5, 0.42, -0.75)); float e = dot(d, ed); if (e > 0.9988) { float k = smoothstep(0.9988, 0.9992, e); vec3 ec = mix(vec3(0.2, 0.45, 0.9), vec3(0.3, 0.7, 0.35), step(0.55, n1(d.xy * 400.0))); ec = mix(ec, vec3(1.0), step(0.7, n1(d.zy * 300.0 + 3.0)) * 0.8); c = mix(c, ec, k); } c += vec3(0.3, 0.5, 1.0) * pow(max(0.0, e), 900.0) * 0.6; }
  if (clouds > 0.0 && y > 0.02) {
    vec2 uv = d.xz / (y + 0.12) * 1.4 + vec2(time * 0.01, 0.0);
    float cl = smoothstep(0.55, 0.85, n1(uv) * 0.65 + n1(uv * 2.3) * 0.35);
    c = mix(c, mix(vec3(1.0), hor, 0.25 + night * 0.6), cl * clouds * smoothstep(0.02, 0.2, y) * 0.75);
  }
  gl_FragColor = vec4(c, 1.0);
}`;
