// Valet Vendetta: the district drawn in 3D from its plan. Asphalt streets with dashed lane paint, crosswalks, stop
// lines, drains and (on rain nights) neon reflections; raised sidewalks with curbs; parking lots and garage courts with
// painted bays; lawns, sand, snow, plazas and roof decks; buildings with facades of lit and dark windows (glass towers,
// office bands, brick, siding, timber, stucco, panels), shop fronts glowing at street level, neon billboards with
// words, pitched roofs, chimneys, water tanks, AC units and blinking antennas; garages with roofs and ceiling lights;
// hedges, picket fences, walls, railings, glass and chain-link; and every street prop of the district, from lamps,
// trees and palms to harbour cranes, cargo jets, a turning big wheel, furnaces and paper lanterns. Lamps and signs
// pool their light on the ground. Everything static is merged into a handful of meshes (one per material), parked
// cars are instanced per body, and pickups spin in instanced batches.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BLK, P, R, WALK, type Building, type CityMap, type Prop } from "./city";
import { CARS, type Body } from "./data";
import { asphaltTex, blob, box, cone, cyl, extrude, facadeTex, glowTex, groundTex, merge, place, prng, shopTex, signTex, sphere, torus, type Facade } from "./kit";
import { parkedGeo } from "./models";

export interface CityView {
  group: THREE.Group;
  /** turn a parked car off / on (when it becomes the job car, or is put back) */
  setParked(i: number, on: boolean): void;
  setPickup(i: number, on: boolean): void;
  update(t: number, dt: number): void;
  dispose(): void;
}
export const SLAB = 0.12;

const FACADE: Record<Building["kind"], Facade> = { tower: "glass", office: "office", brick: "brick", house: "siding", cabin: "wood", shophouse: "stucco", warehouse: "panel", motel: "stucco", hangar: "panel", casino: "glass", beachshop: "stucco", hut: "panel", garage: "panel" };
const GABLE = new Set<Building["kind"]>(["house", "cabin", "shophouse", "motel", "beachshop"]);

/** textured quads gathered into one geometry (position, normal, uv, colour) */
class Quads {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = [];
  /** a vertical face: centre (cx, cz) on the ground, outward normal (nx, nz), half width, from y0 to y1 */
  wall(cx: number, cz: number, nx: number, nz: number, half: number, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number, col: THREE.Color, off = 0) {
    const rx = nz, rz = -nx, x = cx + nx * off, z = cz + nz * off;
    const A = [x - rx * half, y0, z - rz * half], B = [x + rx * half, y0, z + rz * half], C = [x + rx * half, y1, z + rz * half], D = [x - rx * half, y1, z - rz * half];
    this.tri(A, B, C, [u0, v0], [u1, v0], [u1, v1], nx, 0, nz, col); this.tri(A, C, D, [u0, v0], [u1, v1], [u0, v1], nx, 0, nz, col);
  }
  /** a flat quad facing up: centre, half sizes along x and z, turned by a */
  flat(cx: number, cz: number, y: number, hx: number, hz: number, a: number, u0: number, v0: number, u1: number, v1: number, col: THREE.Color) {
    const c = Math.cos(a), s = Math.sin(a);
    const pt = (lx: number, lz: number) => [cx + lx * c + lz * s, y, cz - lx * s + lz * c];
    const A = pt(-hx, hz), B = pt(hx, hz), C = pt(hx, -hz), D = pt(-hx, -hz);
    this.tri(A, B, C, [u0, v1], [u1, v1], [u1, v0], 0, 1, 0, col); this.tri(A, C, D, [u0, v1], [u1, v0], [u0, v0], 0, 1, 0, col);
  }
  private tri(a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[], nx: number, ny: number, nz: number, col: THREE.Color) {
    this.p.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) { this.n.push(nx, ny, nz); this.c.push(col.r, col.g, col.b); } this.uv.push(...ua, ...ub, ...uc);
  }
  geo(): THREE.BufferGeometry | null {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}

/** see-through: props and walls between the camera and the player dither away (the game sets the two points each frame) */
export const SEE = { cam: { value: new THREE.Vector3() }, focus: { value: new THREE.Vector3() } };
export function seeThrough<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSeeCam = SEE.cam; sh.uniforms.uSeeFocus = SEE.focus;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeeW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSeeW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeeW;\nuniform vec3 uSeeCam;\nuniform vec3 uSeeFocus;").replace("void main() {", `void main() {
  {
    vec3 ab = uSeeFocus - uSeeCam; float sl = length(ab);
    if (sl > 1.0) {
      vec3 sd = ab / sl; float st = dot(vSeeW - uSeeCam, sd);
      if (st > 0.3 && st < sl - 1.0 && vSeeW.y > 1.3) {
        float sk = 1.0 - smoothstep(1.8, 4.2, length(vSeeW - (uSeeCam + sd * st)));
        vec2 sp = mod(floor(gl_FragCoord.xy), 4.0);
        float sb = mod(sp.x + sp.y * 4.0, 16.0);
        float bay = sb < 1.0 ? 0.0 : sb < 2.0 ? 8.0 : sb < 3.0 ? 2.0 : sb < 4.0 ? 10.0 : sb < 5.0 ? 12.0 : sb < 6.0 ? 4.0 : sb < 7.0 ? 14.0 : sb < 8.0 ? 6.0 : sb < 9.0 ? 3.0 : sb < 10.0 ? 11.0 : sb < 11.0 ? 1.0 : sb < 12.0 ? 9.0 : sb < 13.0 ? 15.0 : sb < 14.0 ? 7.0 : sb < 15.0 ? 13.0 : 5.0;
        if ((bay + 0.5) / 16.0 < sk * 0.94) discard;
      }
    }
  }`);
  };
  m.customProgramCacheKey = () => "vv-see";
  return m;
}
export function buildCityView(map: CityMap, lite: boolean, wet: boolean): CityView {
  const L = map.land, st = L.id, group = new THREE.Group(), r = prng(map.nx * 131 + map.nz * 17 + st.length);
  const dispose: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { dispose.push(x); return x; };
  const col = (h: string) => new THREE.Color(h);
  const W = new THREE.Color(1, 1, 1);
  const detail = lite ? 0 : 1;
  const night = L.night;
  // buckets of plain coloured pieces: solid (lit), glow (self-lit), clear (glass, chain-link), pools (additive light)
  const solid: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], clear: THREE.BufferGeometry[] = [], paintB: THREE.BufferGeometry[] = [];
  const pools = new Quads(), refl = new Quads(), signs = new Quads(), shops = new Quads();
  const facades = new Map<string, Quads>();
  const surfaces = new Map<string, Quads>();
  const pool = (x: number, z: number, rad: number, c: string, k = 1, y = SLAB + 0.02, stretch = 1, a = 0) => pools.flat(x, z, y, rad, rad * stretch, a, 0, 0, 1, 1, col(c).multiplyScalar((night ? 0.55 : 0.22) * k));
  const matV = keep(seeThrough(lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 })));

  // ---------------------------------------------------------------- ground: asphalt, slabs and curbs
  const gw = map.ox1 - map.ox0, gd = map.oz1 - map.oz0, gcx = (map.ox0 + map.ox1) / 2, gcz = (map.oz0 + map.oz1) / 2;
  const asph = asphaltTex(L.road, wet).clone(); asph.needsUpdate = true; asph.repeat.set(gw / 9, gd / 9); keep(asph);
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(gw + 60, gd + 60)), keep(new THREE.MeshStandardMaterial({ map: asph, roughness: wet ? 0.38 : 0.9, metalness: wet ? 0.18 : 0 })));
  ground.rotation.x = -Math.PI / 2; ground.position.set(gcx, 0, gcz); ground.receiveShadow = true; group.add(ground);
  const walkQ = new Quads();
  for (const b of map.blocks) {
    // the slab top (sidewalk texture) and its curb sides
    walkQ.flat(b.cx, b.cz, SLAB, BLK / 2, BLK / 2, 0, b.x0 / 6, b.z0 / 6, b.x1 / 6, b.z1 / 6, W);
    const cc = L.curb;
    solid.push(box(BLK + 0.3, SLAB + 0.04, 0.3, cc, b.cx, (SLAB + 0.04) / 2, b.z0), box(BLK + 0.3, SLAB + 0.04, 0.3, cc, b.cx, (SLAB + 0.04) / 2, b.z1), box(0.3, SLAB + 0.04, BLK, cc, b.x0, (SLAB + 0.04) / 2, b.cz), box(0.3, SLAB + 0.04, BLK, cc, b.x1, (SLAB + 0.04) / 2, b.cz));
  }
  const walkM = keep(new THREE.MeshStandardMaterial({ map: groundTex("walk", L.walk), roughness: 0.9 }));
  { const g = walkQ.geo(); if (g) { keep(g); const m = new THREE.Mesh(g, walkM); m.receiveShadow = true; group.add(m); } }
  // inner surfaces: lots, lawns, sand, snow, plazas, decks, courts
  for (const s of map.surfaces) {
    const k = s.kind, q = surfaces.get(k) ?? new Quads(); surfaces.set(k, q);
    const sc = k === "lot" || k === "court" ? 9 : k === "deck" ? 10 : 7;
    q.flat(s.x, s.z, SLAB + 0.01, s.hw, s.hl, s.a, (s.x - s.hw) / sc, (s.z - s.hl) / sc, (s.x + s.hw) / sc, (s.z + s.hl) / sc, W);
  }
  for (const [k, q] of surfaces) {
    const g = q.geo(); if (!g) continue; keep(g);
    const tex = k === "lot" ? asphaltTex(L.road === "#26242E" ? "#302E38" : L.road, wet) : k === "court" ? groundTex("court", L.walk) : k === "grass" ? groundTex("grass", L.grass) : k === "sand" ? groundTex("sand", "#E8D4A0") : k === "snow" ? groundTex("snow", "#EEF4FA") : k === "plaza" ? groundTex("plaza", L.walk) : k === "deck" ? groundTex("deck", "#4A4C58") : groundTex("dirt", "#6A5A48");
    const m = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ map: tex, roughness: k === "lot" && wet ? 0.4 : 0.9 }))); m.receiveShadow = true; group.add(m);
  }

  // ---------------------------------------------------------------- lane paint, crosswalks, stop lines, drains
  const pc = L.paint, line = (x: number, z: number, w: number, l: number, a: number, c = pc, y = 0.015) => paintB.push(place(box(w, 0.01, l, c), x, y, z, 0, a, 0));
  for (let i = 0; i <= map.nx; i++) for (let j = 0; j < map.nz; j++) {
    const x = i * P, za = j * P + R / 2 + 2, zb = (j + 1) * P - R / 2 - 2;
    for (let z = za; z < zb; z += 6) line(x, z + 1.5, 0.18, 3, 0);
  }
  for (let j = 0; j <= map.nz; j++) for (let i = 0; i < map.nx; i++) {
    const z = j * P, xa = i * P + R / 2 + 2, xb = (i + 1) * P - R / 2 - 2;
    for (let x = xa; x < xb; x += 6) line(x + 1.5, z, 0.18, 3, Math.PI / 2);
  }
  for (let j = 0; j <= map.nz; j++) for (let i = 0; i <= map.nx; i++) {
    const cx = i * P, cz = j * P, e = R / 2 + 1.4;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ii = i + dx, jj = j + dz; if (ii < 0 || jj < 0 || ii > map.nx || jj > map.nz) continue;
      for (let k = -2; k <= 2; k++) { const o = k * 2.2; if (dx) line(cx + dx * e, cz + o, 2.6, 1.0, 0, "#F2F2F2"); else line(cx + o, cz + dz * e, 1.0, 2.6, 0, "#F2F2F2"); }
      if (dx) line(cx + dx * (e + 2.2), cz - dx * 3, 0.4, 5.6, 0, "#F2F2F2"); else line(cx + dz * 3, cz + dz * (e + 2.2), 5.6, 0.4, 0, "#F2F2F2");
    }
    if (r() < 0.5) solid.push(cyl(0.45, 0.45, 0.02, 10, "#1A1A1E", cx + (r() - 0.5) * 6, 0.012, cz + (r() - 0.5) * 6));
  }
  // bay lines: lots and garages get U lines, curb bays get corner ticks
  for (const b of map.bays) {
    const c = Math.cos(b.a), s = Math.sin(b.a), at = (lx: number, lz: number) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
    const y = SLAB + 0.025, lc = st === "roof" ? L.paint : "#F2F2F2";
    if (b.kind === "lot" || b.kind === "garage") {
      for (const sx of [-1, 1]) { const [x, z] = at(sx * b.hw, 0); line(x, z, 0.14, b.hl * 2, b.a, lc, y); }
      const [x, z] = at(0, b.hl - 0.07); line(x, z, b.hw * 2, 0.14, b.a, lc, y);
    } else if (b.kind === "curb") {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [x, z] = at(sx * b.hw, sz * (b.hl - 0.5)); line(x, z, 0.12, 1, b.a, lc, y); }
      // an asphalt pad cut into the sidewalk
      paintB.push(place(box(b.hw * 2 + 0.2, 0.01, b.hl * 2, L.road), b.x, SLAB + 0.012, b.z, 0, b.a, 0));
    } else if (b.kind === "drive") {
      paintB.push(place(box(b.hw * 2 + 0.3, 0.01, b.hl * 2 + 2, "#9A9A98"), b.x, SLAB + 0.013, b.z, 0, b.a, 0));
    }
  }
  // neon reflections on wet streets and soft light under the traffic lights
  if (wet && night) for (let k = 0; k < (lite ? 30 : 60); k++) {
    const vert = r() < 0.5, ri = Math.floor(r() * (map.nx + 1)), t = map.z0 + r() * (map.z1 - map.z0);
    const x = vert ? ri * P + (r() - 0.5) * 8 : t, z = vert ? t : Math.floor(r() * (map.nz + 1)) * P + (r() - 0.5) * 8;
    refl.flat(x, z, 0.02, 0.5 + r() * 0.8, 2.5 + r() * 4, vert ? 0 : Math.PI / 2, 0, 0, 1, 1, col(L.neon[k % L.neon.length]).multiplyScalar(0.35));
  }

  // ---------------------------------------------------------------- buildings
  const wins = L.wins;
  const roofDetail = (b: Building, top: number) => {
    const n = b.kind === "house" || b.kind === "cabin" ? 0 : Math.min(4, Math.floor((b.hw * b.hl) / 60) + 1);
    for (let k = 0; k < n; k++) { const x = b.x + (r() - 0.5) * b.hw * 1.2, z = b.z + (r() - 0.5) * b.hl * 1.2; solid.push(box(1.6 + r(), 1 + r() * 0.6, 1.4 + r(), "#8A8E96", x, top + 0.6, z)); }
    if ((b.kind === "brick" || b.kind === "office") && r() < 0.45) { const x = b.x + b.hw * 0.4, z = b.z - b.hl * 0.3; solid.push(cyl(1.4, 1.4, 2.6, 10, "#7A5A3A", x, top + 3.2, z), cone(1.6, 1, 10, "#5A4030", x, top + 5, z)); for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid.push(cyl(0.08, 0.08, 2, 4, "#3A3A3A", x + ox, top + 1, z + oz)); }
    if ((b.kind === "tower" || b.kind === "casino") && r() < 0.7) { solid.push(cyl(0.12, 0.2, 9, 5, "#5A5A62", b.x, top + 4.5, b.z)); glow.push(sphere(0.35, "#FF3A3A", b.x, top + 9.2, b.z, 1, 1, 1, 6)); }
    if (b.kind === "tower" && r() < 0.5) solid.push(box(b.hw * 1.2, 3, b.hl * 1.2, b.roof, b.x, top + 1.5, b.z));
  };
  for (const b of map.buildings) {
    const kind = FACADE[b.kind], variant = b.seed % 2, key = `${kind}-${variant}`;
    const q = facades.get(key) ?? new Quads(); facades.set(key, q);
    const tint = col(b.wall), y0 = SLAB, h = b.h, top = y0 + h;
    const ox = (b.seed % 97) / 12.0;
    const sides: [number, number, number, number, number][] = [[b.x, b.z + b.hl, 0, 1, b.hw], [b.x + b.hw, b.z, 1, 0, b.hl], [b.x, b.z - b.hl, 0, -1, b.hw], [b.x - b.hw, b.z, -1, 0, b.hl]];
    const shop = (b.kind === "brick" || b.kind === "shophouse" || b.kind === "beachshop" || b.kind === "office" || (b.kind === "tower" && st !== "downtown") || b.kind === "casino") && h > 6;
    for (const [cx, cz, nx, nz, half] of sides) {
      const v1 = h / (kind === "siding" || kind === "wood" ? 12.5 : 25), u1 = (half * 2) / (kind === "siding" || kind === "wood" ? 9 : 12);
      q.wall(cx, cz, nx, nz, half, y0, top, ox, ox + u1, 0, v1, tint);
      if (shop) {
        shops.wall(cx, cz, nx, nz, half, y0, y0 + 4, 0, (half * 2) / 16, 0, 1, W, 0.05);
        // an awning over the shops
        const ac = L.neon[(b.seed >> 3) % L.neon.length];
        solid.push(place(box(half * 2 - 0.4, 0.12, 1.4, ac), cx + nx * 0.7, y0 + 4.1, cz + nz * 0.7, nx ? 0 : 0, Math.atan2(nx, nz), 0));
        pool(cx + nx * 2.2, cz + nz * 2.2, 2.4, "#FFD8A0", 0.8, SLAB + 0.02, Math.max(1, half / 2.4), Math.atan2(nx, nz) + Math.PI / 2);
      }
    }
    // roof
    if (GABLE.has(b.kind) && b.kind !== "shophouse" || b.kind === "hut") {
      const along = b.hl >= b.hw, w = along ? b.hw * 2 : b.hl * 2, len = (along ? b.hl : b.hw) * 2 + 0.6, rh = b.kind === "cabin" ? w * 0.55 : w * 0.32;
      const g = extrude([[-w / 2 - 0.5, 0], [w / 2 + 0.5, 0], [0, rh]], len, b.kind === "cabin" ? "#F2F6FC" : b.roof, 0.04, 1);
      solid.push(place(g, b.x, top, b.z, 0, along ? 0 : Math.PI / 2, 0));
      if (b.kind === "house" || b.kind === "cabin") { const cx2 = b.x + (along ? b.hw * 0.4 : b.hw * 0.5), cz2 = b.z + (along ? b.hl * 0.5 : b.hl * 0.4); solid.push(box(0.9, rh + 1.4, 0.9, "#8A4A3A", cx2, top + rh * 0.5 + 0.4, cz2)); }
    } else if (b.kind === "shophouse") {
      // curved eaves in two tiers
      solid.push(box(b.hw * 2 + 1.6, 0.3, b.hl * 2 + 1.6, b.roof, b.x, top + 0.15, b.z), box(b.hw * 1.4, 1.6, b.hl * 1.4, b.wall, b.x, top + 1.1, b.z), box(b.hw * 1.6 + 1, 0.3, b.hl * 1.6 + 1, b.roof, b.x, top + 2, b.z));
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid.push(cone(0.25, 0.9, 4, b.roof, b.x + sx * (b.hw + 0.8), top + 0.5, b.z + sz * (b.hl + 0.8), sz * 0.6, 0, -sx * 0.6));
      for (let k = 0; k < 4; k++) glow.push(sphere(0.35, L.neon[k % L.neon.length], b.x + (k % 2 ? 1 : -1) * b.hw * 0.7, top - 0.6, b.z + (k < 2 ? 1 : -1) * (b.hl + 0.4), 1, 1.3, 1, 6));
    } else if (b.kind === "hangar") {
      const along = b.hl >= b.hw, w = along ? b.hw : b.hl, len = (along ? b.hl : b.hw) * 2;
      const pts: [number, number][] = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; pts.push([Math.cos(a) * w, Math.sin(a) * w * 0.45]); }
      solid.push(place(extrude(pts, len, b.roof, 0.05, 1), b.x, top, b.z, 0, along ? 0 : Math.PI / 2, 0));
      glow.push(place(box(along ? w * 1.6 : 0.2, 0.3, along ? 0.2 : w * 1.6, "#FFE8A0"), b.x, y0 + h * 0.75, b.z + (along ? b.hl + 0.05 : 0), 0, 0, 0));
    } else {
      solid.push(box(b.hw * 2, 0.3, b.hl * 2, b.roof, b.x, top + 0.15, b.z));
      for (const [cx, cz, nx, nz, half] of sides) solid.push(place(box(half * 2 + 0.3, 0.6, 0.3, b.roof), cx, top + 0.6, cz, 0, Math.atan2(nx, nz), 0));
      roofDetail(b, top + 0.3);
      if (b.kind === "casino") for (const [cx, cz, nx, nz, half] of sides) glow.push(place(box(half * 2, 0.25, 0.1, L.neon[(b.seed + nx + nz * 2 + 4) % L.neon.length]), cx + nx * 0.2, top - 0.6, cz + nz * 0.2, 0, Math.atan2(nx, nz), 0));
    }
    // a garage door and porch light on houses
    if (b.door) {
      const dx = b.door[0] - b.x, dz = b.door[1] - b.z, ax = Math.abs(dx) / (b.hw || 1) > Math.abs(dz) / (b.hl || 1);
      const nx = ax ? Math.sign(dx) : 0, nz = ax ? 0 : Math.sign(dz);
      solid.push(place(box(3, 2.4, 0.1, "#E8E8E4"), b.door[0] + nx * 0.06, y0 + 1.2, b.door[1] + nz * 0.06, 0, Math.atan2(nx, nz), 0));
      for (let k = 0; k < 4; k++) solid.push(place(box(2.9, 0.04, 0.12, "#B8B8B4"), b.door[0] + nx * 0.07, y0 + 0.5 + k * 0.55, b.door[1] + nz * 0.07, 0, Math.atan2(nx, nz), 0));
      glow.push(sphere(0.18, "#FFD890", b.door[0] + nx * 0.3 + nz * 2, y0 + 2.7, b.door[1] + nz * 0.3 - nx * 2, 1, 1, 1, 6));
      pool(b.door[0] + nx * 1.8, b.door[1] + nz * 1.8, 2.6, "#FFD890", 0.8);
    }
    // a neon sign: a blade sign at the corner, or a billboard with a word on the roof
    if (b.sign) {
      const frontN = sides[(b.seed >> 5) % 4], [cx, cz, nx, nz, half] = frontN;
      const big = (b.kind === "tower" || b.kind === "office" || b.kind === "casino" || b.kind === "motel" || b.kind === "warehouse" || b.kind === "hangar") && h > 7;
      const qi = (b.seed >> 7) % 4, u0 = qi / 4, u1 = (qi + 1) / 4;
      if (big) {
        const bw = Math.min(half * 1.6, 9), by = top + (GABLE.has(b.kind) ? 2.5 : 0.6);
        signs.wall(cx - nx * 0.5, cz - nz * 0.5, nx, nz, bw / 2, by + 0.4, by + 0.4 + bw * 0.45, u0, u1, 0, 1, W);
        solid.push(place(box(bw + 0.3, 0.2, 0.25, "#2A2A30"), cx - nx * 0.6, by + 0.35, cz - nz * 0.6, 0, Math.atan2(nx, nz), 0));
        for (const s2 of [-1, 1]) solid.push(cyl(0.1, 0.1, 0.8, 4, "#2A2A30", cx - nx * 0.6 + nz * s2 * bw * 0.35, by, cz - nz * 0.6 - nx * s2 * bw * 0.35));
        pool(cx + nx * 4, cz + nz * 4, 4.5, b.sign, 0.6);
      } else {
        const ex = cx + nz * (half - 0.8) + nx * 0.8, ez = cz - nx * (half - 0.8) + nz * 0.8, sy = y0 + Math.min(h * 0.6, 7);
        const tnx = nz, tnz = -nx; // the blade faces along the street
        signs.wall(ex, ez, tnx, tnz, 0.7, sy, sy + 2.8, u0, u1, 0, 1, W, 0.08);
        signs.wall(ex, ez, -tnx, -tnz, 0.7, sy, sy + 2.8, u0, u1, 0, 1, W, 0.08);
        glow.push(place(box(0.1, 3, 1.6, b.sign), ex, sy + 1.4, ez, 0, Math.atan2(tnx, tnz) + Math.PI / 2, 0));
        pool(ex + nx * 2, ez + nz * 2, 3, b.sign, 0.7);
        if (wet && night) refl.flat(ex + nx * 6, ez + nz * 6, 0.02, 0.8, 3.5, Math.atan2(nx, nz), 0, 0, 1, 1, col(b.sign).multiplyScalar(0.4));
      }
    }
  }
  // ---------------------------------------------------------------- garages: roofs over the stalls, dividers, back walls, ceiling lights
  for (const g of map.garages) {
    const c = Math.cos(g.a), s = Math.sin(g.a), fx = s, fz = c, rx = c, rz = -s, len = g.n * g.w;
    solid.push(place(box(g.d + 0.8, 0.3, len + 0.6, g.roof), g.x, SLAB + 3.3, g.z, 0, g.a + Math.PI / 2, 0));
    solid.push(place(box(0.25, 3.2, len, g.wall), g.x + fx * (g.d / 2 + 0.1), SLAB + 1.6, g.z + fz * (g.d / 2 + 0.1), 0, g.a + Math.PI / 2, 0));
    for (let k = 0; k <= g.n; k++) {
      const u = -len / 2 + k * g.w, px = g.x + rx * u, pz = g.z + rz * u;
      solid.push(place(box(0.28, 3.2, g.d, g.wall), px, SLAB + 1.6, pz, 0, g.a, 0));
      if (k < g.n) { const mu = u + g.w / 2; glow.push(place(box(0.3, 0.06, 1.8, "#E8F4FF"), g.x + rx * mu, SLAB + 3.12, g.z + rz * mu, 0, g.a, 0)); pool(g.x + rx * mu, g.z + rz * mu, 2.2, "#E8F4FF", 0.9); }
    }
    glow.push(place(box(1.2, 1.2, 0.1, "#3A8AFF"), g.x - fx * (g.d / 2 + 0.2) + rx * (len / 2 - 1), SLAB + 4.2, g.z - fz * (g.d / 2 + 0.2) + rz * (len / 2 - 1), 0, g.a, 0));
  }
  // ---------------------------------------------------------------- fences
  for (const f of map.fences) {
    const dx = f.x1 - f.x0, dz = f.z1 - f.z0, len = Math.hypot(dx, dz); if (len < 0.2) continue;
    const a = Math.atan2(dx, dz), mx = (f.x0 + f.x1) / 2, mz = (f.z0 + f.z1) / 2, y = SLAB;
    const seg = (w: number, h: number, c: string, yy = y + h / 2, into = solid) => into.push(place(box(w, h, len, c), mx, yy, mz, 0, a, 0));
    const posts = (h: number, c: string, step: number, wd = 0.1) => { const n = Math.max(1, Math.round(len / step)); for (let k = 0; k <= n; k++) { const t = k / n; solid.push(box(wd, h, wd, c, f.x0 + dx * t, y + h / 2, f.z0 + dz * t)); } };
    switch (f.kind) {
      case "hedge": { const gc = `#${col(L.grass === "#E8F0FA" ? "#3A6A3A" : L.grass).multiplyScalar(0.7).getHexString()}`; seg(0.9, 1.1, gc); break; }
      case "fence": seg(0.06, 0.08, "#F2F2EE", y + 0.8); seg(0.06, 0.08, "#F2F2EE", y + 0.35); posts(1.0, "#F2F2EE", 0.5, 0.08); break;
      case "wall": seg(0.3, 1.2, L.curb); seg(0.36, 0.1, `#${col(L.curb).multiplyScalar(0.8).getHexString()}`, y + 1.25); break;
      case "rail": seg(0.08, 0.08, "#8A9098", y + 1.05); seg(0.05, 0.05, "#8A9098", y + 0.6); posts(1.1, "#5A6068", 2); break;
      case "glass": seg(0.06, 1.15, "#9AD8FF", y + 0.6, clear); seg(0.1, 0.08, "#C8D0D8", y + 1.2); posts(1.2, "#C8D0D8", 2.4, 0.08); break;
      case "snow": solid.push(place(blob(1, "#F4F8FF", 0, 0, 0, 1, 1, 1, 1), mx, y + 0.2, mz, 0, a, 0, 0.7, 0.7, len / 2)); break;
      case "chain": seg(0.04, 1.6, "#9AA0A8", y + 0.85, clear); seg(0.06, 0.06, "#7A8088", y + 1.65); posts(1.7, "#6A7078", 2.5, 0.07); break;
    }
  }

  // ---------------------------------------------------------------- props
  const treeCols = st === "suburb" ? ["#D8742A", "#C8502A", "#E8A83A", "#7A9A3A", "#A8402A"] : st === "lantern" ? ["#3A7A4A", "#E87AA8", "#4A8A4A"] : ["#3A7A3A", "#2E6A34", "#4A8A3A", "#3A6A2E"];
  const propGeo = (p: Prop): THREE.BufferGeometry[] => {
    const out: THREE.BufferGeometry[] = [], G: THREE.BufferGeometry[] = [];
    switch (p.kind) {
      case "lamp": {
        out.push(cyl(0.09, 0.12, 5.6, 6, "#2A2C34", 0, 2.8, 0), cyl(0.18, 0.22, 0.4, 6, "#2A2C34", 0, 0.2, 0), box(1.4, 0.08, 0.08, "#2A2C34", 0.65, 5.55, 0), box(0.6, 0.14, 0.32, "#2A2C34", 1.25, 5.5, 0));
        G.push(box(0.5, 0.05, 0.26, L.lamp, 1.25, 5.42, 0)); break;
      }
      case "tree": { out.push(cyl(0.14, 0.2, 2.4, 6, "#5A3E2A", 0, 1.2, 0)); const c1 = treeCols[Math.floor(r() * treeCols.length)], c2 = treeCols[Math.floor(r() * treeCols.length)]; out.push(blob(1.6, c1, 0, 3.2, 0, 1, 0.9, 1, detail), blob(1.15, c2, 0.8, 2.7, 0.4, 1, 0.9, 1, detail), blob(1.0, c1, -0.6, 3.9, -0.3, 1, 0.9, 1, detail)); break; }
      case "pine": { out.push(cyl(0.14, 0.2, 1.6, 6, "#4A3424", 0, 0.8, 0)); const pc2 = st === "snow" ? "#2A5A4A" : "#2A5A34"; for (let k = 0; k < 3; k++) out.push(cone(1.7 - k * 0.45, 1.9, 7, pc2, 0, 1.8 + k * 1.15, 0)); if (st === "snow") for (let k = 0; k < 3; k++) out.push(cone(1.0 - k * 0.3, 0.7, 7, "#F2F6FC", 0, 2.45 + k * 1.15, 0)); break; }
      case "palm": {
        let x = 0, y = 0; for (let k = 0; k < 6; k++) { out.push(cyl(0.16 - k * 0.012, 0.18 - k * 0.012, 1.2, 6, k % 2 ? "#8A6A4A" : "#7A5A3A", x, y + 0.6, 0, 0, 0, -0.08 * k)); x += Math.sin(0.08 * k) * 1.2; y += Math.cos(0.08 * k) * 1.15; }
        for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; out.push(place(sphere(1, "#3A8A3A", 0, 0, 0, 0.22, 0.06, 1.6, 6), x + Math.sin(a) * 1.3, y - 0.2, Math.cos(a) * 1.3, -0.45, a, 0)); }
        out.push(sphere(0.18, "#6A4A2A", x + 0.2, y - 0.25, 0.1, 1, 1, 1, 6), sphere(0.18, "#6A4A2A", x - 0.15, y - 0.3, 0.15, 1, 1, 1, 6)); break;
      }
      case "bush": out.push(blob(0.8, treeCols[2] ?? "#4A8A3A", 0, 0.5, 0, 1.2, 0.8, 1, detail), blob(0.6, treeCols[0], 0.5, 0.45, 0.2, 1, 0.8, 1, 0)); break;
      case "hydrant": out.push(cyl(0.16, 0.18, 0.7, 8, "#D83A2A", 0, 0.35, 0), sphere(0.17, "#D83A2A", 0, 0.72, 0, 1, 0.8, 1, 6), cyl(0.06, 0.06, 0.4, 6, "#D83A2A", 0, 0.45, 0, 0, 0, Math.PI / 2)); break;
      case "bench": for (let k = 0; k < 3; k++) out.push(box(1.6, 0.05, 0.14, "#8A5A3A", 0, 0.45, -0.2 + k * 0.18)); out.push(box(1.6, 0.36, 0.05, "#8A5A3A", 0, 0.75, -0.3), box(0.06, 0.45, 0.5, "#2A2A30", -0.7, 0.22, -0.05), box(0.06, 0.45, 0.5, "#2A2A30", 0.7, 0.22, -0.05)); break;
      case "bin": out.push(cyl(0.3, 0.26, 0.9, 8, st === "downtown" ? "#3A3A44" : "#3A6A4A", 0, 0.45, 0), cyl(0.33, 0.33, 0.06, 8, "#2A2A30", 0, 0.92, 0)); break;
      case "cone": out.push(cone(0.25, 0.7, 8, "#FF6A1A", 0, 0.35, 0), cyl(0.17, 0.2, 0.1, 8, "#F2F2F2", 0, 0.35, 0), box(0.5, 0.04, 0.5, "#FF6A1A", 0, 0.02, 0)); break;
      case "bollard": out.push(cyl(0.12, 0.12, 0.9, 8, "#3A3A40", 0, 0.45, 0), cyl(0.125, 0.125, 0.12, 8, "#F2C83A", 0, 0.82, 0)); break;
      case "tlight": {
        out.push(cyl(0.1, 0.12, 4.6, 6, "#2A2C34", 0, 2.3, 0), box(3.4, 0.12, 0.12, "#2A2C34", 1.6, 4.5, 0), box(0.42, 1.2, 0.36, "#1A1A20", 3.1, 4, 0));
        const on = (Math.floor(p.x + p.z) % 2 + 2) % 2; G.push(sphere(0.12, on ? "#FF2A2A" : "#3A1010", 3.1, 4.35, 0.18, 1, 1, 0.5, 6), sphere(0.12, "#3A2A10", 3.1, 4.0, 0.18, 1, 1, 0.5, 6), sphere(0.12, on ? "#103A10" : "#2AFF5A", 3.1, 3.65, 0.18, 1, 1, 0.5, 6)); break;
      }
      case "container": { const n = Math.max(1, p.h | 0); for (let k = 0; k < n; k++) { const c = k === 0 ? p.c : ["#C83A2A", "#3A7AC8", "#E8A83A", "#3AA85A", "#E8E8E8"][(k + Math.floor(p.x)) % 5]; out.push(box(2.5, 2.55, 6.1, c, 0, 1.3 + k * 2.6, 0)); for (let q = 0; q < 7; q++) out.push(box(2.56, 2.3, 0.08, `#${col(c).multiplyScalar(0.75).getHexString()}`, 0, 1.3 + k * 2.6, -2.7 + q * 0.9)); } break; }
      case "wagon": { const len = p.h || 8; out.push(box(2.7, 2.6, len, p.c, 0, 2.2, 0), box(2.8, 0.15, len + 0.2, "#2A2A2A", 0, 3.55, 0), box(2.2, 0.5, len - 1, "#2A2A2A", 0, 0.75, 0)); for (const z of [-len / 2 + 1.2, len / 2 - 1.2]) for (const x of [-0.75, 0.75]) out.push(cyl(0.42, 0.42, 0.2, 8, "#3A3A3A", x, 0.45, z, 0, 0, Math.PI / 2)); for (let q = 0; q < Math.floor(len / 1.4); q++) out.push(box(2.74, 2.4, 0.07, `#${col(p.c).multiplyScalar(0.7).getHexString()}`, 0, 2.2, -len / 2 + 0.7 + q * 1.4)); break; }
      case "barrel": out.push(cyl(0.4, 0.4, 1.1, 10, ["#3A6AC8", "#C83A2A", "#E8A83A"][Math.floor(Math.abs(p.x * 3)) % 3], 0, 0.55, 0), torus(0.4, 0.03, "#2A2A2A", 0, 0.3, 0, Math.PI / 2, 0, 0, 10), torus(0.4, 0.03, "#2A2A2A", 0, 0.8, 0, Math.PI / 2, 0, 0, 10)); break;
      case "crate": out.push(box(1.1, 1.1, 1.1, "#B8864A", 0, 0.55, 0), box(1.14, 0.12, 1.14, "#7A5A32", 0, 0.2, 0), box(1.14, 0.12, 1.14, "#7A5A32", 0, 0.9, 0)); break;
      case "cactus": out.push(cyl(0.28, 0.32, 3, 8, "#4A8A4A", 0, 1.5, 0), cyl(0.18, 0.18, 1.2, 8, "#4A8A4A", 0.55, 1.6, 0), cyl(0.18, 0.18, 0.7, 8, "#4A8A4A", 0.3, 1.2, 0, 0, 0, Math.PI / 2), cyl(0.16, 0.16, 1, 8, "#4A8A4A", -0.5, 2, 0), cyl(0.16, 0.16, 0.6, 8, "#4A8A4A", -0.28, 1.7, 0, 0, 0, Math.PI / 2), sphere(0.28, "#4A8A4A", 0, 3, 0, 1, 0.8, 1, 8)); break;
      case "snowbank": out.push(blob(1, "#F4F8FF", 0, 0.2, 0, 1.4, 0.6, 1, 1)); break;
      case "fountain": {
        out.push(cyl(4, 4.2, 0.7, 24, L.curb, 0, 0.35, 0), cyl(3.6, 3.6, 0.72, 24, "#3A6A8A", 0, 0.37, 0), cyl(0.5, 0.7, 1.8, 10, L.curb, 0, 1.2, 0), cyl(1.8, 1.6, 0.3, 16, L.curb, 0, 2.1, 0), cyl(0.3, 0.4, 1.2, 8, L.curb, 0, 2.8, 0), cyl(0.9, 0.8, 0.2, 12, L.curb, 0, 3.4, 0));
        G.push(cyl(3.5, 3.5, 0.02, 24, "#5AC8FF", 0, 0.74, 0), cyl(1.6, 1.6, 0.02, 16, "#8AE8FF", 0, 2.26, 0), cone(0.4, 1.6, 8, "#C8F2FF", 0, 4.3, 0));
        break;
      }
      case "statue": out.push(box(1.6, 1.6, 1.6, L.curb, 0, 0.8, 0), box(1.9, 0.2, 1.9, L.curb, 0, 1.7, 0), cyl(0.3, 0.35, 1.4, 8, "#8A6A3A", 0, 2.5, 0), sphere(0.32, "#8A6A3A", 0, 3.45, 0, 1, 1, 1, 8), cyl(0.09, 0.09, 1.1, 6, "#8A6A3A", 0.35, 3.3, 0, 0, 0, -0.6)); break;
      case "vending": out.push(box(1, 2, 0.8, ["#D83A2A", "#3A6AD8", "#2AB89A"][Math.floor(Math.abs(p.z)) % 3], 0, 1, 0)); G.push(box(0.75, 1.3, 0.04, "#E8F8FF", 0, 1.2, 0.41)); break;
      case "mailbox": out.push(cyl(0.05, 0.05, 1.1, 6, "#3A3A3A", 0, 0.55, 0), place(extrude([[-0.22, 0], [0.22, 0], [0.22, 0.3], [0, 0.42], [-0.22, 0.3]], 0.6, "#3A5AA8", 0.02, 1), 0, 1.05, 0, 0, 0, 0), box(0.04, 0.2, 0.06, "#E83A3A", 0.25, 1.35, 0.1)); break;
      case "phone": out.push(box(0.9, 2.3, 0.9, "#C82A2A", 0, 1.15, 0)); G.push(box(0.92, 0.2, 0.92, "#FFE8A0", 0, 2.2, 0)); break;
      case "billboard": out.push(cyl(0.2, 0.2, 6, 6, "#3A3A40", -2, 3, 0), cyl(0.2, 0.2, 6, 6, "#3A3A40", 2, 3, 0)); break;
      case "crane": {
        const cc = p.c || "#FFB03A";
        for (const [x, z] of [[-6, -4], [6, -4], [-6, 4], [6, 4]]) out.push(box(0.7, 22, 0.7, cc, x, 11, z));
        out.push(box(13, 1.2, 1.2, cc, 0, 22.5, -4), box(13, 1.2, 1.2, cc, 0, 22.5, 4), box(1.4, 1.4, 34, cc, 0, 24, 6), box(4, 3, 3.5, "#E8E8E8", 0, 21, 0), box(0.1, 14, 0.1, "#2A2A2A", 0, 16, 16), box(2.6, 0.6, 3, "#3A3A3A", 0, 9, 16));
        for (let k = 0; k < 5; k++) out.push(box(12.4, 0.3, 0.3, cc, 0, 4 + k * 4, -4, 0, 0, k % 2 ? 0.5 : -0.5), box(12.4, 0.3, 0.3, cc, 0, 4 + k * 4, 4, 0, 0, k % 2 ? 0.5 : -0.5));
        G.push(sphere(0.3, "#FF3A3A", 0, 25.2, 22, 1, 1, 1, 6), sphere(0.3, "#FF3A3A", 0, 25.2, -10, 1, 1, 1, 6), box(2, 0.3, 2.6, "#FFE8A0", 0, 19.4, 0)); break;
      }
      case "chimney": { const h = 22 * (p.s || 1); out.push(cyl(1.1, 1.6, h, 12, "#8A4A3A", 0, h / 2, 0)); for (let k = 1; k < 4; k++) out.push(cyl(1.62 - k * 0.12, 1.62 - k * 0.12, 0.4, 12, "#5A3A2A", 0, (h * k) / 4, 0)); G.push(cyl(1.0, 1.0, 0.3, 12, "#FF6A2A", 0, h + 0.1, 0)); break; }
      case "plane": {
        const pc3 = p.c || "#E8E8F0";
        out.push(cyl(1.7, 1.7, 22, 14, pc3, 0, 3, 0, Math.PI / 2, 0, 0), sphere(1.7, pc3, 0, 3, 11, 1, 1, 1.4, 12), cone(1.7, 4, 14, pc3, 0, 3.4, -13, -Math.PI / 2 - 0.1, 0, 0));
        out.push(place(extrude([[0, 0], [12, -3], [12, -4.5], [0, -2.5]], 0.4, pc3, 0.05, 1), 1.2, 2.4, 1.5, -Math.PI / 2, 0, 0), place(extrude([[0, 0], [-12, -3], [-12, -4.5], [0, -2.5]], 0.4, pc3, 0.05, 1), -1.2, 2.4, 1.5, -Math.PI / 2, 0, 0));
        out.push(place(extrude([[0, 0], [0, 5], [-2.2, 5], [-4.5, 0]], 0.35, pc3, 0.05, 1), 0, 4.2, -9.5, 0, -Math.PI / 2, 0), box(9, 0.3, 2, pc3, 0, 4.4, -12));
        for (const x of [-6, 6]) out.push(cyl(0.9, 0.8, 3.2, 12, "#9AA0AA", x, 1.6, 1.5, Math.PI / 2, 0, 0));
        out.push(cyl(0.2, 0.2, 1.6, 6, "#3A3A3A", 0, 0.8, 8), cyl(0.5, 0.5, 0.4, 10, "#1A1A1A", 0, 0.4, 8, 0, 0, Math.PI / 2), cyl(0.5, 0.5, 1, 10, "#1A1A1A", -2.2, 0.5, 0, 0, 0, Math.PI / 2), cyl(0.5, 0.5, 1, 10, "#1A1A1A", 2.2, 0.5, 0, 0, 0, Math.PI / 2));
        for (let k = 0; k < 8; k++) G.push(box(0.05, 0.35, 0.5, "#FFE8A0", 1.72, 3.6, 8 - k * 2), box(0.05, 0.35, 0.5, "#FFE8A0", -1.72, 3.6, 8 - k * 2));
        G.push(sphere(0.22, "#FF2A2A", -13.2, 2.5, -2, 1, 1, 1, 6), sphere(0.22, "#2AFF5A", 13.2, 2.5, -2, 1, 1, 1, 6)); break;
      }
      case "stall": { const sc = p.c || L.neon[0]; out.push(box(2.6, 0.9, 1.2, "#8A5A3A", 0, 0.45, 0)); for (const x of [-1.2, 1.2]) for (const z of [-0.5, 0.5]) out.push(cyl(0.05, 0.05, 2.4, 4, "#5A3A2A", x, 1.2, z)); for (let k = 0; k < 5; k++) out.push(place(box(0.55, 0.05, 1.7, k % 2 ? sc : "#F2F2F2"), -1.1 + k * 0.55, 2.45, 0, 0.18, 0, 0)); for (let k = 0; k < 4; k++) G.push(sphere(0.1, "#FFE8A0", -1.1 + k * 0.73, 2.25, 0.75, 1, 1, 1, 5)); out.push(box(2.2, 0.25, 0.8, ["#E8443A", "#F2D23A", "#7AC85A"][Math.floor(Math.abs(p.x)) % 3], 0, 1.0, 0)); break; }
      case "umbrella": out.push(cyl(0.05, 0.05, 2.4, 4, "#E8E8E8", 0, 1.2, 0), cone(1.4, 0.7, 10, p.c || "#FF5AC8", 0, 2.55, 0), place(box(1.8, 0.1, 0.7, "#F2E8C8"), 0.6, 0.3, 0.8, 0, 0.6, 0)); break;
      case "snowman": out.push(sphere(0.6, "#F6FAFF", 0, 0.55, 0, 1, 1, 1, 10), sphere(0.42, "#F6FAFF", 0, 1.35, 0, 1, 1, 1, 10), sphere(0.3, "#F6FAFF", 0, 1.95, 0, 1, 1, 1, 10), cone(0.06, 0.35, 6, "#FF8A2A", 0, 1.95, 0.42, Math.PI / 2, 0, 0), cyl(0.22, 0.22, 0.32, 10, "#1A1A1A", 0, 2.35, 0), cyl(0.34, 0.34, 0.04, 10, "#1A1A1A", 0, 2.2, 0), torus(0.33, 0.06, "#E83A3A", 0, 1.65, 0, Math.PI / 2, 0, 0, 10)); break;
      case "rock": out.push(place(blob(1, st === "motel" ? "#B8784A" : "#7A7A80", 0, 0, 0, 1, 1, 1, 0), 0, 0.4, 0, 0, r() * 3, 0, 1.2, 0.8, 1)); break;
      case "furnace": { out.push(box(5, 5, 4.5, "#4A3A34", 0, 2.5, 0), cyl(0.8, 1, 6, 10, "#3A2A24", 1.2, 7, -1), cone(2.6, 2, 4, "#3A2A24", 0, 6, 0, 0, Math.PI / 4, 0)); G.push(box(2.6, 1.8, 0.1, "#FF7A2A", 0, 1.4, 2.26), cyl(0.7, 0.7, 0.2, 10, "#FF5A1A", 1.2, 10.05, -1)); break; }
      case "press": out.push(box(0.8, 7, 0.8, "#5A5A62", -2.6, 3.5, 0), box(0.8, 7, 0.8, "#5A5A62", 2.6, 3.5, 0), box(6.4, 1.2, 2, "#C83A2A", 0, 7.2, 0), box(5, 1.5, 4.4, "#3A3A40", 0, 0.75, 0), box(4, 1.2, 3, "#8A8A92", 0, 4.6, 0), cyl(0.3, 0.3, 2, 8, "#C8C8D0", 0, 6, 0)); break;
      case "helipad": { out.push(cyl(9, 9, 0.04, 32, "#3A3C46", 0, 0.03, 0)); paintB.push(place(merge([torus(8, 0.25, "#F2D23A", 0, 0.06, 0, Math.PI / 2, 0, 0, 32), box(0.8, 0.02, 6, "#F2F2F2", -2, 0.07, 0), box(0.8, 0.02, 6, "#F2F2F2", 2, 0.07, 0), box(4, 0.02, 0.8, "#F2F2F2", 0, 0.07, 0)]), p.x, SLAB, p.z, 0, p.a, 0)); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; G.push(sphere(0.18, "#3AE87A", Math.cos(a) * 8.8, 0.15, Math.sin(a) * 8.8, 1, 1, 1, 5)); } break; }
      case "gate": { const gc = p.c || "#C82A2A"; for (const x of [-5.5, 5.5]) out.push(cyl(0.45, 0.5, 7, 10, gc, x, 3.5, 0), cyl(0.6, 0.6, 0.6, 10, "#2A2A2A", x, 0.3, 0)); out.push(box(14, 0.7, 0.8, gc, 0, 6.4, 0), place(extrude([[-8, 0], [8, 0], [8.4, 0.9], [0, 0.5], [-8.4, 0.9]], 1, "#2A2A2A", 0.05, 1), 0, 7.2, 0, 0, 0, 0), box(2.4, 1.3, 0.3, "#FFD23A", 0, 5.4, 0)); for (const x of [-3, 3]) G.push(sphere(0.55, "#FF5A3A", x, 5.2, 0.5, 1, 1.25, 1, 8)); break; }
      case "rails": { const len = BLK - 4; out.push(box(0.12, 0.15, len, "#8A8A92", -0.75, 0.08, 0), box(0.12, 0.15, len, "#8A8A92", 0.75, 0.08, 0)); for (let k = 0; k < len / 0.9; k++) out.push(box(2.3, 0.1, 0.25, "#5A4030", 0, 0.03, -len / 2 + k * 0.9)); break; }
      case "pool": { out.push(box(10, 0.3, 6, "#E8F0F2", 0, 0.15, 0)); G.push(box(9, 0.02, 5, "#3AC8E8", 0, 0.29, 0)); out.push(cyl(0.04, 0.04, 1.1, 4, "#C8D0D8", 4.3, 0.7, 2), cyl(0.04, 0.04, 1.1, 4, "#C8D0D8", 4.3, 0.7, 2.5)); for (let k = 0; k < 3; k++) out.push(place(box(0.7, 0.12, 1.9, ["#FF5A8A", "#F2D23A", "#3AE8D8"][k]), -3 + k * 1.4, 0.3, -4.2, 0, 0, 0)); pool(p.x, p.z, 6, "#3AE8FF", 0.7); break; }
      case "swing": { for (const x of [-2, 2]) out.push(cyl(0.06, 0.06, 3, 5, "#C83A3A", x, 1.4, -0.8, 0.3, 0, 0), cyl(0.06, 0.06, 3, 5, "#C83A3A", x, 1.4, 0.8, -0.3, 0, 0)); out.push(cyl(0.07, 0.07, 4.2, 5, "#C83A3A", 0, 2.8, 0, 0, 0, Math.PI / 2)); for (const x of [-1, 1]) out.push(box(0.6, 0.06, 0.3, "#3A3A3A", x, 0.6, 0), box(0.02, 2.2, 0.02, "#8A8A8A", x - 0.25, 1.7, 0), box(0.02, 2.2, 0.02, "#8A8A8A", x + 0.25, 1.7, 0)); break; }
      case "kiosk": { out.push(box(1.6, 2.4, 1.6, "#E8E8E8", 0, 1.2, 0), box(1.9, 0.2, 1.9, "#C83A3A", 0, 2.5, 0), cyl(0.08, 0.08, 1, 5, "#3A3A3A", 1.3, 0.5, 0), box(3.4, 0.1, 0.1, "#F2D23A", 3, 1, 0)); G.push(box(1.62, 0.8, 1.62, "#FFE8B0", 0, 1.6, 0)); break; }
      case "lanterns": { const len = p.h || 30, lc = p.c || "#FF5A3A"; out.push(box(0.03, 0.03, len, "#2A2A2A", 0, 6.2, len / 2)); for (let k = 0; k < len / 2.2; k++) { const z = 1 + k * 2.2, sag = Math.sin((z / len) * Math.PI) * 0.8; G.push(sphere(0.38, k % 3 === 0 ? "#FFD23A" : lc, 0, 5.6 - sag, z, 1, 1.3, 1, 6)); } break; }
      case "vent": out.push(box(2.4, 1.6, 2.4, "#8A8E96", 0, 0.8, 0), cyl(0.9, 0.9, 0.2, 12, "#5A5E66", 0, 1.65, 0)); break;
      case "sign": { const sc = p.c || L.neon[0]; out.push(cyl(0.18, 0.2, 7, 6, "#3A3A40", 0, 3.5, 0)); G.push(box(0.3, 2.4, 3.2, sc, 0, 7.4, 0), place(extrude([[0, 0], [1.6, 0.8], [0, 1.6]], 0.3, "#FFE03A", 0.02, 1), 0, 5.2, 1.6, 0, Math.PI / 2, 0)); pool(p.x, p.z, 4, sc, 0.8); break; }
      case "wheel": case "tower": case "tank": break;
    }
    const s = p.s || 1, y = SLAB;
    const pl = (g: THREE.BufferGeometry) => place(g, p.x, y, p.z, 0, p.a, 0, s, s, s);
    if (out.length) solid.push(pl(merge(out)));
    if (G.length) glow.push(pl(merge(G)));
    if (p.kind === "lamp") { const ax = Math.cos(p.a) * 1.25 * s, az = -Math.sin(p.a) * 1.25 * s; pool(p.x + ax, p.z + az, 6.5, L.lamp, 1); }
    if (p.kind === "billboard") { const q0 = Math.floor(Math.abs(p.x * 7)) % 4; signs.wall(p.x, p.z, Math.sin(p.a), Math.cos(p.a), 2.6, y + 5, y + 7.6, q0 / 4, (q0 + 1) / 4, 0, 1, W, 0.25); }
    if (p.kind === "sign") { signs.wall(p.x, p.z, Math.cos(p.a), -Math.sin(p.a), 1.5, y + 6.3, y + 8.5, 0.25, 0.5, 0, 1, W, 0.2); signs.wall(p.x, p.z, -Math.cos(p.a), Math.sin(p.a), 1.5, y + 6.3, y + 8.5, 0.5, 0.75, 0, 1, W, 0.2); }
    if (p.kind === "furnace") pool(p.x + Math.sin(p.a) * 3, p.z + Math.cos(p.a) * 3, 4, "#FF7A2A", 1.2);
    if (p.kind === "lanterns") { const len = p.h || 30; for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4; pool(p.x + Math.sin(p.a) * len * t, p.z + Math.cos(p.a) * len * t, 3, p.c || "#FF5A3A", 0.7); } }
    return out;
  };
  // the big wheel turns, so it's its own object
  const spinners: THREE.Object3D[] = [];
  for (const p of map.props) {
    propGeo(p);
    if (p.kind === "wheel") {
      const o = new THREE.Group(); o.position.set(p.x, SLAB, p.z); o.rotation.y = p.a; group.add(o);
      const legs = merge([box(0.5, 16, 0.5, "#E8E8F0", -3, 7.5, -1.6, 0, 0, 0.18), box(0.5, 16, 0.5, "#E8E8F0", 3, 7.5, -1.6, 0, 0, -0.18), box(0.5, 16, 0.5, "#E8E8F0", -3, 7.5, 1.6, 0, 0, 0.18), box(0.5, 16, 0.5, "#E8E8F0", 3, 7.5, 1.6, 0, 0, -0.18)]);
      o.add(new THREE.Mesh(keep(legs), matV));
      const wheel = new THREE.Group(); wheel.position.set(0, 15, 0); o.add(wheel);
      const parts = [torus(12, 0.25, "#E8E8F0", 0, 0, 0, 0, Math.PI / 2, 0, 48), torus(11.4, 0.15, "#E8E8F0", 0, 0, 0, 0, Math.PI / 2, 0, 48), cyl(0.8, 0.8, 3.4, 12, "#C8C8D0", 0, 0, 0, Math.PI / 2, 0, 0)];
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; parts.push(place(box(0.12, 12, 0.12, "#E8E8F0"), Math.sin(a) * 6, Math.cos(a) * 6, 0, 0, 0, -a)); }
      wheel.add(new THREE.Mesh(keep(merge(parts)), matV));
      const bulbs: THREE.BufferGeometry[] = []; for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2; bulbs.push(sphere(0.22, L.neon[k % L.neon.length], Math.sin(a) * 12.2, Math.cos(a) * 12.2, 0, 1, 1, 1, 5)); }
      wheel.add(new THREE.Mesh(keep(merge(bulbs)), keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))));
      const cabs: THREE.Object3D[] = [];
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, c = new THREE.Mesh(keep(merge([box(1.6, 1.4, 1.6, L.neon[k % L.neon.length], 0, -1, 0), box(1.8, 0.15, 1.8, "#F2F2F2", 0, -0.25, 0)])), matV); c.position.set(Math.sin(a) * 12, Math.cos(a) * 12, 0); wheel.add(c); cabs.push(c); }
      spinners.push(wheel); wheel.userData.cabs = cabs;
      pool(p.x, p.z, 14, L.neon[0], 0.5);
    }
  }

  // ---------------------------------------------------------------- meshes from the buckets
  const addMesh = (parts: THREE.BufferGeometry[], mat: THREE.Material, shadow = true, order = 0) => {
    if (!parts.length) return null;
    const g = keep(mergeGeometries(parts, false)!); parts.forEach((p) => p.dispose());
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = shadow; m.renderOrder = order; group.add(m); return m;
  };
  addMesh(solid, matV, !lite);
  addMesh(paintB, keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 })), false);
  addMesh(glow, keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), false);
  addMesh(clear, keep(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.3, depthWrite: false })), false, 2);
  const nightK = night ? 1 : 0.28;
  for (const [key, q] of facades) {
    const g = q.geo(); if (!g) continue; keep(g);
    const [kind, variant] = key.split("-") as [Facade, string];
    const { map: fm, glow: fg } = facadeTex(kind, "#E4E2DE", wins, 11 + Number(variant) * 7 + st.length, night);
    const m = new THREE.Mesh(g, keep(seeThrough(new THREE.MeshStandardMaterial({ map: fm, vertexColors: true, emissiveMap: fg, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: nightK, roughness: kind === "glass" ? 0.25 : 0.85, metalness: kind === "glass" ? 0.35 : 0 }))));
    m.castShadow = !lite; m.receiveShadow = !lite; group.add(m);
  }
  { const g = shops.geo(); if (g) { keep(g); const t = shopTex(L.neon, 3 + st.length); const m = new THREE.Mesh(g, keep(new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.glow, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: night ? 1 : 0.5, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }))); group.add(m); } }
  { const g = signs.geo(); if (g) { keep(g); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ map: signTex(L.neon, 5 + st.length), toneMapped: false, side: THREE.DoubleSide }))); group.add(m); } }
  { const g = pools.geo(); if (g) { keep(g); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }))); m.renderOrder = 3; group.add(m); } }
  { const g = refl.geo(); if (g) { keep(g); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))); m.renderOrder = 3; group.add(m); } }

  // ---------------------------------------------------------------- parked cars: one instanced pair per body
  const byBody = new Map<Body, number[]>();
  map.parked.forEach((c, i) => { const l = byBody.get(c.body) ?? []; l.push(i); byBody.set(c.body, l); });
  const where: [THREE.InstancedMesh, THREE.InstancedMesh, number][] = [];
  const carMat = keep(lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.16, roughness: 0.34 }));
  const trimMat = keep(lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.5 }));
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), Z0 = new THREE.Matrix4().makeScale(0, 0, 0);
  const mats: Record<number, THREE.Matrix4> = {};
  for (const [body, list] of byBody) {
    if (!CARS.some((c) => c.id === body)) continue;
    const g = parkedGeo(body, detail);
    const pm = new THREE.InstancedMesh(g.paint, carMat, list.length), tm = new THREE.InstancedMesh(g.trim, trimMat, list.length);
    pm.castShadow = tm.castShadow = !lite; pm.receiveShadow = !lite;
    list.forEach((pi, k) => {
      const c = map.parked[pi]; M4.compose(V.set(c.x, SLAB, c.z), Q.setFromAxisAngle(Y, c.a), S1);
      mats[pi] = M4.clone(); pm.setMatrixAt(k, M4); tm.setMatrixAt(k, M4); pm.setColorAt(k, col(c.paint)); tm.setColorAt(k, W);
      where[pi] = [pm, tm, k];
    });
    group.add(pm, tm); dispose.push(pm, tm);
  }
  // ---------------------------------------------------------------- pickups
  const kinds = ["coin", "crate", "heart", "nitro", "wrench"] as const;
  const pickGeo: Record<(typeof kinds)[number], THREE.BufferGeometry> = {
    coin: keep(merge([cyl(0.34, 0.34, 0.08, 18, "#FFC81A", 0, 0, 0, Math.PI / 2, 0, 0), cyl(0.36, 0.36, 0.05, 18, "#E89A0A", 0, 0, 0, Math.PI / 2, 0, 0), cyl(0.2, 0.2, 0.1, 12, "#FFE45A", 0, 0, 0, Math.PI / 2, 0, 0)])),
    crate: keep(merge([box(1, 1, 1, "#C8964A"), box(1.04, 0.14, 1.04, "#7A5A32", 0, 0.3, 0), box(1.04, 0.14, 1.04, "#7A5A32", 0, -0.3, 0), box(0.5, 0.5, 1.06, "#FFD23A")])),
    heart: keep(merge([sphere(0.32, "#FF3A5A", -0.22, 0.12, 0, 1, 1, 0.7, 10), sphere(0.32, "#FF3A5A", 0.22, 0.12, 0, 1, 1, 0.7, 10), place(cone(0.5, 0.62, 4, "#FF3A5A"), 0, -0.28, 0, Math.PI, Math.PI / 4, 0, 1.05, 1, 0.55)])),
    nitro: keep(merge([cyl(0.3, 0.3, 0.9, 12, "#3A8AFF"), cyl(0.18, 0.18, 0.2, 8, "#C8C8D0", 0, 0.55, 0), box(0.32, 0.3, 0.62, "#FFE03A", 0, 0, 0)])),
    wrench: keep(merge([box(0.18, 1.0, 0.1, "#C8CCD4"), torus(0.2, 0.07, "#C8CCD4", 0, 0.55, 0, 0, 0, 0, 10), torus(0.2, 0.07, "#C8CCD4", 0, -0.55, 0, 0, 0, 0, 10)])),
  };
  const pickMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: new THREE.Color(0.12, 0.1, 0.06), roughness: 0.4, metalness: 0.2 }));
  const coinMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: new THREE.Color("#C87A00"), emissiveIntensity: 0.55, roughness: 0.28, metalness: 0.65 }));
  const pickMesh: Record<string, THREE.InstancedMesh> = {}, pickIdx: [string, number][] = [], pickBase: { x: number; y: number; z: number; on: boolean }[] = [];
  const inBlock = (x: number, z: number) => map.blocks.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
  for (const k of kinds) {
    const list = map.pickups.map((p, i) => [p, i] as const).filter(([p]) => p.kind === k);
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(pickGeo[k], k === "coin" ? coinMat : pickMat, list.length); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false;
    list.forEach(([p, i], n) => { pickIdx[i] = [k, n]; pickBase[i] = { x: p.x, y: (inBlock(p.x, p.z) ? SLAB : 0) + (k === "coin" ? 1.0 : 0.85), z: p.z, on: p.on }; im.setColorAt(n, W); });
    pickMesh[k] = im; group.add(im); dispose.push(im);
  }

  return {
    group,
    setParked(i, on) { const w = where[i]; if (!w) return; const m = on ? mats[i] : Z0; w[0].setMatrixAt(w[2], m); w[1].setMatrixAt(w[2], m); w[0].instanceMatrix.needsUpdate = true; w[1].instanceMatrix.needsUpdate = true; },
    setPickup(i, on) { if (pickBase[i]) pickBase[i].on = on; },
    update(t) {
      for (const s of spinners) { s.rotation.z = t * 0.12; for (const c of s.userData.cabs as THREE.Object3D[]) c.rotation.z = -t * 0.12; }
      // pickups bob and spin (every other frame on phones is plenty, but they're cheap)
      for (let i = 0; i < pickBase.length; i++) {
        const b = pickBase[i], idx = pickIdx[i]; if (!b || !idx) continue;
        const im = pickMesh[idx[0]];
        if (!b.on) { im.setMatrixAt(idx[1], Z0); continue; }
        Q.setFromAxisAngle(Y, t * (idx[0] === "coin" ? 3 : 1.4) + i);
        M4.compose(V.set(b.x, b.y + Math.sin(t * 2.4 + i) * 0.15, b.z), Q, S1); im.setMatrixAt(idx[1], M4);
      }
      for (const k in pickMesh) pickMesh[k].instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const d of dispose) d.dispose(); },
  };
}
export { WALK };
