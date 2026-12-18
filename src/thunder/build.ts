// Thunderback city view: turns the city layout into a few big instanced meshes — every building's floor bands and roof
// (office grids, glass curtain walls, balconied apartments, shopfronts, pitched-roof houses, sawtooth factories,
// curved temple roofs), the region's landmark towers with golden crowns, robot shield towers, rubble, the street props,
// the traffic — plus the ground: blocks and sidewalks, the boulevard with lane lines, avenues, cross streets and
// crosswalks. Windows come from one painted atlas per region and light up at night. Buildings lose floors, shake and
// collapse by moving their instances, so a whole city costs a few draw calls.
import * as THREE from "three";
import { blob, box, cone, cyl, merge, rbox, shade, sphere, torus } from "@/fang/kit";
import { AVE, BLOCK_L, BLOCK_W, BLVD, CROSS, EDGE, SEG, STEP, WALK, type Building, type City, type Prop, type PropKind } from "./city";
import type { RegionDef, Style } from "./data";
import { CAR_KINDS, carGeo, genGeo, propGeo, type CarKind } from "./models";

const tmpC = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
const STYLES: Style[] = ["tower", "office", "apart", "house", "shop", "factory", "glass", "temple"];
const QUAD: Record<Style, [number, number]> = { office: [0, 0], tower: [0, 0], factory: [0, 0], glass: [0.5, 0], apart: [0, 0.5], temple: [0.5, 0.5], house: [0.5, 0.5], shop: [0.5, 0.5] };

function canv(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** the window atlas: four 256px quadrants (office grid, glass curtain, apartments with balconies, houses and shops). Walls
 * are opaque white (tinted per building); windows carry alpha .4 so the shader keeps their own colour and lights them at night */
function windowAtlas(reg: RegionDef, night: boolean, seed: number) {
  let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const glassA = reg.glass, lit = ["#FFE7A0", "#FFD27A", "#FFF4D0", reg.glow];
  const win = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    const on = night ? r() < 0.55 : false;
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    if (on) { const c = lit[Math.floor(r() * lit.length)]; gr.addColorStop(0, c); gr.addColorStop(1, shade(c, 0.8)); }
    else if (night) { gr.addColorStop(0, "#1A2030"); gr.addColorStop(1, "#0E1420"); }
    else { gr.addColorStop(0, shade(glassA, 1.25)); gr.addColorStop(0.5, glassA); gr.addColorStop(1, shade(glassA, 0.7)); }
    g.globalAlpha = 0.4; g.fillStyle = gr; g.clearRect(x, y, w, h); g.fillRect(x, y, w, h); g.globalAlpha = 1;
  };
  return canv(512, 512, (g) => {
    g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, 512, 512);
    // subtle wall grain
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,.035)" : "rgba(255,255,255,.05)"; g.fillRect(r() * 512, r() * 512, 2, 2); }
    // Q0 office: 4 x 2 windows with sills and a band
    for (let row = 0; row < 2; row++) { g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(0, row * 128 + 118, 256, 10); for (let col = 0; col < 4; col++) win(g, col * 64 + 9, row * 128 + 22, 46, 80); }
    // Q1 glass curtain: full-height panes with thin mullions
    for (let col = 0; col < 6; col++) for (let row = 0; row < 4; row++) win(g, 256 + col * 42.6 + 2, row * 64 + 2, 38.6, 60);
    // Q2 apartments: windows with balcony rails
    for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) { const x = col * 85 + 12, y = 256 + row * 128 + 18; win(g, x, y, 60, 70); g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(x - 6, y + 74, 72, 6); for (let k = 0; k < 7; k++) g.fillRect(x - 4 + k * 11, y + 58, 3, 18); }
    // Q3 houses and shops: two big windows and a door band at the bottom of the segment
    for (let col = 0; col < 3; col++) win(g, 256 + col * 85 + 14, 256 + 40, 56, 62);
    win(g, 256 + 20, 256 + 150, 96, 90); g.fillStyle = "rgba(60,40,30,.5)"; g.fillRect(256 + 150, 256 + 160, 50, 96); win(g, 256 + 214, 256 + 150, 36, 70);
  });
}
/** a building segment (1 x SEG x 1, base at y=0) whose side faces map into the style's atlas quadrant */
function segGeo(style: Style) {
  const g = new THREE.BoxGeometry(1, SEG, 1).toNonIndexed(); g.translate(0, SEG / 2, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute, [u0, v0] = QUAD[style];
  // the atlas has v=0 at the bottom; quadrants are counted from the top in the canvas
  const vq = 1 - v0 - 0.5;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 6; k++) {
    const i = f * 6 + k;
    if (f === 2 || f === 3) { uv.setXY(i, u0 + 0.49, vq + 0.49); continue; }
    uv.setXY(i, u0 + uv.getX(i) * 0.5, vq + uv.getY(i) * 0.5);
  }
  return g;
}
/** what crowns each style (unit footprint, tinted per building) */
function topGeo(style: Style, reg: RegionDef) {
  const W = "#FFFFFF", G1 = "#C8C8CC", G2 = "#8A8A90", D = "#4A4A52";
  switch (style) {
    case "office": return merge([box(1.04, 0.45, 1.04, G1, 0, 0.22, 0), box(0.24, 0.7, 0.24, G2, -0.25, 0.8, 0.2), box(0.2, 0.5, 0.3, G2, 0.2, 0.7, -0.2), cyl(0.12, 0.12, 0.8, 8, D, 0.28, 0.85, 0.28)]);
    case "tower": return merge([box(1.02, 0.4, 1.02, G1, 0, 0.2, 0), box(0.6, 2.4, 0.6, W, 0, 1.6, 0), box(0.64, 0.2, 0.64, G2, 0, 2.9, 0), cyl(0.04, 0.05, 4, 4, D, 0, 5, 0), sphere(0.08, "#FF3A3A", 0, 7, 0, 1, 1, 1, 6)]);
    case "glass": return merge([box(1.02, 0.6, 1.02, G1, 0, 0.3, 0), box(0.86, 2, 0.86, W, 0, 1.6, 0), cone(0.5, 3, 4, G1, 0, 4.1, 0, 0, Math.PI / 4, 0), box(0.9, 0.18, 0.9, reg.glow, 0, 2.7, 0)]);
    case "apart": return merge([box(1.04, 0.3, 1.04, G1, 0, 0.15, 0), box(0.3, 1.4, 0.3, W, 0.25, 0.9, 0.25), box(1.04, 0.5, 0.04, G2, 0, 0.5, -0.5), box(1.04, 0.5, 0.04, G2, 0, 0.5, 0.5)]);
    case "house": { const g = new THREE.CylinderGeometry(0.01, 0.72, 2.6, 4, 1); g.rotateY(Math.PI / 4); const p = g.toNonIndexed(); g.dispose(); p.scale(1, 1, 1); p.translate(0, 1.3, 0); p.deleteAttribute("uv"); const c = new Float32Array(p.attributes.position.count * 3).fill(1); p.setAttribute("color", new THREE.BufferAttribute(c, 3)); return merge([p, box(0.16, 1.2, 0.16, "#8A5A4A", 0.25, 1.5, 0.2)]); }
    case "shop": return merge([box(1.04, 0.5, 1.04, G1, 0, 0.25, 0), box(0.9, 1.1, 0.06, W, 0, 1.0, -0.46), box(1.06, 0.12, 0.3, reg.trim, 0, -2.2, -0.62)]);
    case "factory": return merge([...[-0.33, 0, 0.33].map((z) => box(1.02, 1.4, 0.32, W, 0, 0.5, z, -0.5, 0, 0)), cyl(0.1, 0.13, 5, 8, G2, 0.3, 2.5, 0.3), cyl(0.1, 0.13, 4, 8, G2, -0.3, 2, 0.3), torus(0.12, 0.03, "#E83A2A", 0.3, 4.6, 0.3, Math.PI / 2, 0, 0, 8)]);
    case "temple": return merge([box(1.25, 0.2, 1.25, W, 0, 0.1, 0), cone(0.95, 1.4, 4, W, 0, 0.9, 0, 0, Math.PI / 4, 0), box(0.5, 0.8, 0.5, G1, 0, 1.9, 0), cone(0.55, 1.1, 4, W, 0, 2.7, 0, 0, Math.PI / 4, 0), cyl(0.03, 0.03, 1.4, 4, reg.trim, 0, 3.6, 0)]);
  }
}
/** the region's landmark, about `h` tall, with the golden crown on top (one mesh; the crown is separate so it can glint) */
export function landmarkGeo(reg: RegionDef, h: number): THREE.BufferGeometry {
  const w = reg.walls[0], t = reg.trim, gl = reg.glow, d = "#3A3E48";
  switch (reg.landmark) {
    case "lighthouse": return merge([cyl(4, 5.5, h * 0.85, 14, "#F4F4F4", 0, h * 0.425, 0), ...[0.2, 0.45, 0.7].map((k) => cyl(4.6 - k * 1.2, 4.8 - k * 1.2, h * 0.08, 14, "#E83A2A", 0, h * k, 0)), cyl(3.6, 3.6, h * 0.08, 14, "#FFF4C8", 0, h * 0.89, 0), cone(4.4, h * 0.1, 14, "#E83A2A", 0, h * 0.98, 0)]);
    case "spire": return merge([box(14, h * 0.6, 14, "#2A2A44", 0, h * 0.3, 0), box(10, h * 0.25, 10, "#3A2A5A", 0, h * 0.72, 0), cone(5, h * 0.2, 4, "#5A3A8A", 0, h * 0.94, 0, 0, Math.PI / 4, 0), ...[0.2, 0.4, 0.6].map((k) => box(14.3, 0.6, 14.3, gl, 0, h * k, 0))]);
    case "clocktower": return merge([box(12, h * 0.7, 12, "#B8784A", 0, h * 0.35, 0), box(13, 1, 13, "#F2E8D8", 0, h * 0.7, 0), box(10, h * 0.16, 10, "#F2E8D8", 0, h * 0.79, 0), cyl(3.2, 3.2, 0.5, 20, "#FFFFFF", 0, h * 0.8, -5.1, Math.PI / 2, 0, 0), cone(7.6, h * 0.16, 4, "#3A5A8A", 0, h * 0.95, 0, 0, Math.PI / 4, 0)]);
    case "dome": return merge([box(16, h * 0.5, 16, w, 0, h * 0.25, 0), cyl(6, 7, h * 0.12, 16, shade(w, 0.9), 0, h * 0.56, 0), sphere(7, "#2CA8C8", 0, h * 0.66, 0, 1, 1.2, 1, 16), ...[-7, 7].flatMap((x) => [cyl(1.2, 1.4, h * 0.85, 8, w, x, h * 0.425, x), cone(1.6, 4, 8, "#2CA8C8", x, h * 0.88, x)])]);
    case "skijump": return merge([box(14, h * 0.55, 14, "#E8F2FA", 0, h * 0.275, 0), box(12, 2, 12, "#3A6A9A", 0, h * 0.56, 0), box(4, h * 0.42, 4, "#C8D8E8", 0, h * 0.78, 0), box(8, 1.2, 24, "#F4FAFF", 0, h * 0.85, 8, 0.6, 0, 0)]);
    case "pagoda": return merge([...[0, 1, 2, 3, 4].flatMap((k) => { const s = 16 - k * 2.4, y = k * h * 0.17; return [box(s * 0.7, h * 0.13, s * 0.7, "#C83A3A", 0, y + h * 0.065, 0), cone(s * 0.82, h * 0.06, 4, "#2A2A34", 0, y + h * 0.15, 0, 0, Math.PI / 4, 0)]; }), cyl(0.3, 0.4, h * 0.15, 6, "#D8B04A", 0, h * 0.93, 0)]);
    case "ziggurat": return merge([...[0, 1, 2, 3, 4, 5].map((k) => box(20 - k * 3, h * 0.15, 20 - k * 3, k % 2 ? "#8A9A6A" : "#A8A88A", 0, k * h * 0.15 + h * 0.075, 0)), box(4, h * 0.1, 4, "#5A7A3A", 0, h * 0.95, 0)]);
    case "watertower": return merge([...[-4, 4].flatMap((x) => [-4, 4].map((z) => cyl(0.5, 0.6, h * 0.6, 6, "#6A4A3A", x, h * 0.3, z))), cyl(7, 7, h * 0.3, 16, "#C8C0B0", 0, h * 0.75, 0), cone(7.4, h * 0.12, 16, "#5A3A2A", 0, h * 0.96, 0), box(12, 0.6, 12, "#6A4A3A", 0, h * 0.4, 0)]);
    case "wheel": return merge([torus(h * 0.42, 0.6, "#FFFFFF", 0, h * 0.5, 0, 0, 0, 0, 32), ...Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return box(0.4, h * 0.84, 0.4, "#E8E8EC", 0, h * 0.5, 0, 0, 0, a); }), ...Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return rbox(2.6, 2.2, 2.4, 0.3, ["#FF7A5A", "#2CA8C8", "#FFE07A"][k % 3], Math.cos(a) * h * 0.42, h * 0.5 + Math.sin(a) * h * 0.42, 0); }), box(2, h * 0.5, 2, "#C8C8CC", -4, h * 0.25, 0, 0, 0, 0.3), box(2, h * 0.5, 2, "#C8C8CC", 4, h * 0.25, 0, 0, 0, -0.3)]);
    case "smelter": return merge([box(18, h * 0.4, 16, "#4A4448", 0, h * 0.2, 0), cyl(4, 5, h * 0.9, 12, "#6A4A3A", -4, h * 0.45, 0), cyl(2, 2.4, h * 0.95, 10, "#3A3A44", 5, h * 0.475, 3), torus(4.2, 0.4, gl, -4, h * 0.6, 0, Math.PI / 2, 0, 0, 16)]);
    case "needle": return merge([cyl(1.6, 2.4, h * 0.8, 10, "#D8E0EA", 0, h * 0.4, 0), cyl(9, 6, h * 0.08, 20, "#F2F4F8", 0, h * 0.78, 0), cyl(9.2, 9.2, 1, 20, gl, 0, h * 0.82, 0), cyl(0.4, 0.8, h * 0.2, 8, "#C8D0DC", 0, h * 0.92, 0)]);
    case "vextower": return merge([box(16, h * 0.75, 16, "#1A1A20", 0, h * 0.375, 0), ...[0.15, 0.35, 0.55, 0.75].map((k) => box(16.4, 0.7, 16.4, gl, 0, h * k, 0)), cone(9, h * 0.25, 4, "#22242A", 0, h * 0.875, 0, 0, Math.PI / 4, 0), sphere(2, gl, 0, h * 0.95, 0, 1, 1, 1, 10)]);
  }
  return box(10, h, 10, w ?? t ?? d, 0, h / 2, 0);
}
export function crownGeo() {
  return merge([cyl(3, 3.4, 1.6, 12, "#FFD23A", 0, 0.8, 0), ...Array.from({ length: 6 }, (_, k) => { const a = (k / 6) * Math.PI * 2; return cone(0.7, 2.2, 5, "#FFD23A", Math.cos(a) * 2.8, 2.6, Math.sin(a) * 2.8); }), ...Array.from({ length: 6 }, (_, k) => { const a = (k / 6 + 1 / 12) * Math.PI * 2; return sphere(0.45, ["#E83A5A", "#2CA8FF", "#2AE85A"][k % 3], Math.cos(a) * 3.2, 0.9, Math.sin(a) * 3.2, 1, 1, 1, 6); })]);
}
function rubbleGeo() {
  return merge([blob(0.42, "#FFFFFF", 0, 0.12, 0, 1.2, 0.5, 1.1, 1), blob(0.2, "#DADADA", 0.25, 0.25, 0.15, 1, 0.8, 1, 0), blob(0.18, "#B8B8B8", -0.25, 0.2, -0.1, 1, 0.7, 1, 0), box(0.5, 0.06, 0.1, "#8A8A8A", 0.05, 0.36, -0.2, 0.3, 0.5, 0.2), box(0.06, 0.5, 0.06, "#7A5A4A", -0.15, 0.3, 0.25, 0.5, 0, 0.4)]);
}
function roadTex(kind: "blvd" | "street", reg: RegionDef, seed: number) {
  let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return canv(256, 512, (g) => {
    g.fillStyle = reg.road; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 2400; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,.08)" : "rgba(255,255,255,.05)"; g.fillRect(r() * 256, r() * 512, 2, 2); }
    for (let i = 0; i < 6; i++) { g.fillStyle = "rgba(0,0,0,.08)"; g.beginPath(); g.ellipse(r() * 256, r() * 512, 10 + r() * 20, 30 + r() * 40, 0, 0, 7); g.fill(); }
    g.fillStyle = "#E8E8E8"; g.fillRect(4, 0, 4, 512); g.fillRect(248, 0, 4, 512);
    if (kind === "blvd") {
      g.fillStyle = reg.line; g.fillRect(122, 0, 4, 512); g.fillRect(130, 0, 4, 512);
      g.fillStyle = "#E8E8E8"; for (let y = 0; y < 512; y += 128) { g.fillRect(62, y + 20, 4, 70); g.fillRect(190, y + 20, 4, 70); }
    } else { g.fillStyle = reg.line; for (let y = 0; y < 512; y += 128) g.fillRect(126, y + 20, 4, 70); }
  }, true);
}

/** the whole city's meshes */
export class CityView {
  group = new THREE.Group();
  private segs = new Map<Style, THREE.InstancedMesh>(); private tops = new Map<Style, THREE.InstancedMesh>();
  private segStart: number[] = []; private topIdx: number[] = []; private rubIdx: number[] = [];
  private rubble: THREE.InstancedMesh; private landmarks = new Map<number, THREE.Group>(); private gens = new Map<number, { g: THREE.Group; dome: THREE.Mesh }>();
  private propMeshes = new Map<PropKind, THREE.InstancedMesh>(); private propIdx: number[] = [];
  cars = new Map<CarKind, THREE.InstancedMesh>();
  crowns: THREE.Mesh[] = [];
  private disposables: { dispose(): void }[] = [];
  private city: City; private reg: RegionDef; private night: boolean;
  segMat: THREE.MeshLambertMaterial; litMat: THREE.MeshLambertMaterial;
  glowPts: THREE.Points | null = null;
  constructor(city: City, reg: RegionDef, night: boolean, seed: number, lite: boolean) {
    this.city = city; this.reg = reg; this.night = night;
    const keep = <T extends { dispose(): void }>(x: T) => { this.disposables.push(x); return x; };
    // materials: the window shader keeps window colours untinted and lights them at night
    const atlas = keep(windowAtlas(reg, night, seed));
    this.segMat = keep(new THREE.MeshLambertMaterial({ map: atlas }));
    const nightK = night ? 1.0 : 0.0;
    this.segMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `
        float wallK = step(0.7, sampledDiffuseColor.a);
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          diffuseColor.rgb *= mix(vec3(1.0), vColor, wallK);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb / max(sampledDiffuseColor.a, 0.01) * 1.0, diffuseColor.rgb, wallK);
        diffuseColor.a = 1.0;
        totalEmissiveRadiance += (1.0 - wallK) * diffuseColor.rgb * ${nightK.toFixed(2)} * 0.9;`);
    };
    this.litMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    // building instances
    const count = new Map<Style, number>(), tcount = new Map<Style, number>();
    for (const b of city.buildings) if (b.style !== "landmark" && b.style !== "gen") { count.set(b.style, (count.get(b.style) ?? 0) + b.max); tcount.set(b.style, (tcount.get(b.style) ?? 0) + 1); }
    for (const st of STYLES) {
      const n = count.get(st) ?? 0; if (!n) continue;
      const im = new THREE.InstancedMesh(keep(segGeo(st)), this.segMat, n); im.castShadow = !lite; im.receiveShadow = !lite; this.segs.set(st, im); this.group.add(im);
      const tm = new THREE.InstancedMesh(keep(topGeo(st, reg)), this.litMat, tcount.get(st)!); tm.castShadow = !lite; this.tops.set(st, tm); this.group.add(tm);
    }
    const used = new Map<Style, number>(), tused = new Map<Style, number>();
    this.rubble = new THREE.InstancedMesh(keep(rubbleGeo()), this.litMat, Math.max(1, city.buildings.length)); this.group.add(this.rubble);
    for (const b of city.buildings) {
      this.rubIdx[b.i] = b.i; this.rubble.setMatrixAt(b.i, M.makeScale(0, 0, 0)); this.rubble.setColorAt(b.i, tmpC.set(reg.walls[b.color % reg.walls.length] ?? "#CCCCCC").multiplyScalar(0.8));
      if (b.style === "landmark") {
        const g = new THREE.Group(); const h = b.max * SEG;
        const m = new THREE.Mesh(keep(landmarkGeo(reg, h)), this.litMat); m.castShadow = !lite; g.add(m);
        const cr = new THREE.Mesh(keep(crownGeo()), keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#8A5A00", emissiveIntensity: 0.6 }))); cr.position.y = h + 0.5; cr.scale.setScalar(Math.max(1, b.w / 12)); g.add(cr); this.crowns.push(cr);
        g.position.set(b.x, 0, b.z); this.group.add(g); this.landmarks.set(b.i, g);
        continue;
      }
      if (b.style === "gen") {
        const g = new THREE.Group(); const m = new THREE.Mesh(keep(genGeo()), this.litMat); m.castShadow = !lite; g.add(m);
        const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(9, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: "#5AE8FF", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
        g.add(dome); g.position.set(b.x, 0, b.z); this.group.add(g); this.gens.set(b.i, { g, dome });
        continue;
      }
      const st = b.style as Style, start = used.get(st) ?? 0, ti = tused.get(st) ?? 0;
      this.segStart[b.i] = start; this.topIdx[b.i] = ti; used.set(st, start + b.max); tused.set(st, ti + 1);
      const wall = tmpC.set(st === "glass" ? shade(reg.glass, 1.15) : reg.walls[b.color % reg.walls.length]);
      const im = this.segs.get(st)!, tm = this.tops.get(st)!;
      for (let k = 0; k < b.max; k++) im.setColorAt(start + k, wall);
      tm.setColorAt(ti, tmpC.set(st === "house" || st === "temple" ? reg.roofs[b.roof % reg.roofs.length] : st === "glass" || st === "tower" ? "#D8DCE4" : shade(reg.walls[b.color % reg.walls.length], 0.85)));
      this.place(b);
    }
    for (const im of this.segs.values()) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    for (const tm of this.tops.values()) { tm.instanceMatrix.needsUpdate = true; if (tm.instanceColor) tm.instanceColor.needsUpdate = true; }
    if (this.rubble.instanceColor) this.rubble.instanceColor.needsUpdate = true;
    // props
    const byKind = new Map<PropKind, Prop[]>();
    city.props.forEach((p, i) => { const l = byKind.get(p.kind) ?? []; l.push(p); byKind.set(p.kind, l); this.propIdx[i] = l.length - 1; });
    for (const [k, list] of byKind) {
      const im = new THREE.InstancedMesh(keep(propGeo(k, reg)), this.litMat, list.length); im.castShadow = !lite && (k === "tree" || k === "palm" || k === "pine");
      list.forEach((p, j) => { E.set(0, p.rot, 0); Q.setFromEuler(E); M.compose(V.set(p.x, 0.25, p.z), Q, S.set(1, 1, 1)); im.setMatrixAt(j, M); });
      im.instanceMatrix.needsUpdate = true; this.propMeshes.set(k, im); this.group.add(im);
    }
    // traffic meshes (sized by the game)
    for (const k of CAR_KINDS) { const im = new THREE.InstancedMesh(keep(carGeo(k)), this.litMat, 48); im.castShadow = !lite; im.count = 0; im.frustumCulled = false; this.cars.set(k, im); this.group.add(im); }
    this.ground(seed, keep);
    // street lights glow at night
    if (night) {
      const lamps = city.props.filter((p) => p.kind === "lamp" || p.kind === "lantern"), pos = new Float32Array(lamps.length * 3);
      lamps.forEach((p, i) => { const s = Math.sign(p.x) || 1; pos.set([p.x - s * (p.kind === "lamp" ? 1.4 : 0), p.kind === "lamp" ? 6.1 : 4.6, p.z], i * 3); });
      const pg = keep(new THREE.BufferGeometry()); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const gt = keep(canv(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,240,200,1)"); gr.addColorStop(0.3, "rgba(255,200,120,.5)"); gr.addColorStop(1, "rgba(255,200,120,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }));
      this.glowPts = new THREE.Points(pg, keep(new THREE.PointsMaterial({ map: gt, size: 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: reg.id === "citadel" ? "#FF8A7A" : "#FFE7B0" })));
      this.group.add(this.glowPts);
    }
  }
  private ground(seed: number, keep: <T extends { dispose(): void }>(x: T) => T) {
    const reg = this.reg, L = this.city.length, z0 = 52, zEnd = -L - 10, len = z0 - zEnd;
    const flat = (w: number, d: number, x: number, z: number, y: number, mat: THREE.Material) => { const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d)), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; this.group.add(m); return m; };
    // the land all around
    flat(EDGE * 2 + 900, len + 900, 0, (z0 + zEnd) / 2, -0.02, keep(new THREE.MeshLambertMaterial({ color: reg.grass })));
    // the boulevard and avenues (along z) and the cross streets (along x)
    const bt = keep(roadTex("blvd", reg, seed + 1)); bt.repeat.set(1, len / 24);
    flat(BLVD * 2, len, 0, (z0 + zEnd) / 2, 0.01, keep(new THREE.MeshLambertMaterial({ map: bt })));
    const st = keep(roadTex("street", reg, seed + 2)); st.repeat.set(1, len / 16);
    const innerX1 = BLVD + WALK + BLOCK_W;
    for (const s of [-1, 1]) flat(AVE * 2, len, s * (innerX1 + AVE), (z0 + zEnd) / 2, 0.012, keep(new THREE.MeshLambertMaterial({ map: st })));
    const ct = keep(roadTex("street", reg, seed + 3)); ct.repeat.set(1, (EDGE * 2) / 16); ct.rotation = Math.PI / 2; ct.center.set(0.5, 0.5);
    const cmat = keep(new THREE.MeshLambertMaterial({ map: ct }));
    const walk = keep(new THREE.MeshLambertMaterial({ color: reg.walk })), lot = keep(new THREE.MeshLambertMaterial({ color: shade(reg.walk, 0.86) }));
    const stripes: THREE.BufferGeometry[] = [], curbs: THREE.BufferGeometry[] = [];
    for (let k = 0; ; k++) {
      const cz = -k * STEP - CROSS / 2; if (cz < -L - 2) break;
      flat(EDGE * 2, CROSS, 0, cz, 0.014, cmat);
      // crosswalks on the boulevard either side of the junction
      for (const dz of [-CROSS / 2 - 1.8, CROSS / 2 + 1.8]) for (let x = -BLVD + 1; x < BLVD; x += 1.6) stripes.push(box(0.8, 0.02, 2.6, "#F2F2F2", x, 0.03, cz + dz));
      // the blocks: raised lots with sidewalks, both sides, both rows
      const bz0 = cz - CROSS / 2, bz1 = bz0 - BLOCK_L, bc = (bz0 + bz1) / 2;
      if (bz1 < -L - 1) break;
      for (const s of [-1, 1]) {
        curbs.push(box(WALK + BLOCK_W, 0.25, BLOCK_L, "#FFFFFF", s * (BLVD + (WALK + BLOCK_W) / 2), 0.125, bc));
        curbs.push(box(BLOCK_W + WALK, 0.25, BLOCK_L, "#FFFFFF", s * (innerX1 + AVE * 2 + (BLOCK_W + WALK) / 2), 0.125, bc));
      }
    }
    // the start plaza
    curbs.push(box(BLVD * 2 + 40, 0.12, 40, "#E8E8E8", 0, 0.06, 30));
    if (stripes.length) this.group.add(new THREE.Mesh(keep(merge(stripes)), keep(new THREE.MeshLambertMaterial({ vertexColors: true }))));
    const cm = new THREE.Mesh(keep(merge(curbs)), walk); cm.receiveShadow = true; this.group.add(cm);
    void lot;
  }
  /** set a building's instances from its state: floors left, collapse sink, tilt and shake */
  place(b: Building) {
    if (b.style === "landmark") {
      const g = this.landmarks.get(b.i); if (!g) return;
      const h = b.max * SEG, k = b.segs / b.max;
      g.position.set(b.x + (Math.random() - 0.5) * b.shake, -(1 - k) * h * 0.35 - b.collapse * h, b.z + (Math.random() - 0.5) * b.shake);
      g.rotation.set(b.tilt * 0.6, 0, b.tilt);
      g.visible = b.collapse < 1;
      return;
    }
    if (b.style === "gen") {
      const o = this.gens.get(b.i); if (!o) return;
      o.g.position.set(b.x + (Math.random() - 0.5) * b.shake, -b.collapse * 16, b.z); o.g.rotation.z = b.tilt; o.g.visible = b.collapse < 1;
      return;
    }
    const st = b.style as Style, im = this.segs.get(st)!, tm = this.tops.get(st)!, start = this.segStart[b.i];
    const sx = (Math.random() - 0.5) * b.shake, sz = (Math.random() - 0.5) * b.shake, sink = b.collapse * (b.segs * SEG + 4);
    E.set(b.tilt * 0.5, 0, b.tilt); Q.setFromEuler(E);
    for (let k = 0; k < b.max; k++) {
      if (k < b.segs && b.collapse < 1) {
        // tilt pivots around the base: offset each floor sideways by its height
        const y = k * SEG - sink, off = Math.sin(b.tilt) * k * SEG;
        M.compose(V.set(b.x + sx + off, y, b.z + sz + off * 0.5), Q, S.set(b.w, 1, b.d));
      } else M.makeScale(0, 0, 0);
      im.setMatrixAt(start + k, M);
    }
    if (b.segs > 0 && b.collapse < 1) { const off = Math.sin(b.tilt) * b.segs * SEG; M.compose(V.set(b.x + sx + off, b.segs * SEG - sink, b.z + sz + off * 0.5), Q, S.set(b.w, 1, b.d)); }
    else M.makeScale(0, 0, 0);
    tm.setMatrixAt(this.topIdx[b.i], M);
    im.instanceMatrix.needsUpdate = true; tm.instanceMatrix.needsUpdate = true;
  }
  /** rubble where a building stood */
  rubbleAt(b: Building) {
    E.set(0, b.i * 1.7, 0); Q.setFromEuler(E);
    this.rubble.setMatrixAt(b.i, M.compose(V.set(b.x, 0.2, b.z), Q, S.set(b.w * 1.1, Math.min(6, 1.5 + b.max * 0.5), b.d * 1.1)));
    this.rubble.instanceMatrix.needsUpdate = true;
  }
  setShield(i: number, on: boolean, t: number) { const o = this.gens.get(i); if (!o) return; o.dome.visible = on; if (on) { const s = 1 + Math.sin(t * 3) * 0.02; o.dome.scale.set(s, s, s); (o.dome.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(t * 5) * 0.04; } }
  hideProp(i: number) {
    const p = this.city.props[i], im = this.propMeshes.get(p.kind); if (!im) return;
    im.setMatrixAt(this.propIdx[i], M.makeScale(0, 0, 0)); im.instanceMatrix.needsUpdate = true;
  }
  update(t: number) { for (const c of this.crowns) { c.rotation.y = t * 0.8; } }
  dispose() { for (const d of this.disposables) d.dispose(); for (const im of [...this.segs.values(), ...this.tops.values(), ...this.propMeshes.values(), ...this.cars.values(), this.rubble]) im.dispose(); }
}
export { CROSS, STEP };
