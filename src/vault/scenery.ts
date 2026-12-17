// Vaultstrike backgrounds — the sky around the floating courses, different in every world and alive: a gradient dome,
// the sun or moon with its halo (a striped synthwave sun over Neon Grid City, a giant moon over the Haunted Hollow), stars,
// a far horizon band, a sea far below that drifts as you move (clouds, a neon grid, candy fluff, ice floes, a lava sea,
// dunes, jungle canopy, ocean, a planet, purple mist, a crystal cave floor, storm clouds), drifting cloud banks, and
// landmarks all around: floating islands with waterfalls, windmills and hot-air balloons; neon skyscrapers with lit
// windows and streams of flying traffic; donut islands, candy-cane spires and cupcake mountains; ice spires, icebergs
// and aurora ribbons; a volcano with lava falls and floating obsidian; voxel pyramids and a sphinx; giant jungle trees
// and a ziggurat; giant corals, jellyfish and light rays; a planet with a ring, satellites and a station; a haunted
// castle, crooked trees and rising lanterns; crystal forests and stalactites; red tech towers, a giant gear and
// lightning. Far things skip the fog and are hazed toward the horizon by distance instead.
import * as THREE from "three";
import { box, cloudTex, cone, cyl, glowTex, horizonTex, merge, prng, shade, skyTex, sphere, starsGeo, torus } from "@/fang/kit";
import type { WorldDef } from "./data";

type Anim = (t: number, dt: number) => void;
const tmpC = new THREE.Color(), hazeC = new THREE.Color();
const canv = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };

function seaTex(w: WorldDef): THREE.Texture {
  const a = w.seaA, b = w.seaB, r = prng(w.id.length * 97 + 3);
  return canv(512, 512, (g) => {
    g.fillStyle = b; g.fillRect(0, 0, 512, 512);
    switch (w.sea) {
      case "clouds": case "candy": case "mist": case "storm":
        for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 512, rr = 20 + r() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, a); gr.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = w.sea === "storm" ? 0.5 : 0.75; g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); }
        g.globalAlpha = 1; break;
      case "grid": g.strokeStyle = a; g.lineWidth = 3; for (let k = 0; k <= 512; k += 32) { g.globalAlpha = k % 128 ? 0.5 : 1; g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); } g.globalAlpha = 1; break;
      case "ice": for (let i = 0; i < 70; i++) { g.fillStyle = r() < 0.5 ? a : shade(a, 0.9); const x = r() * 512, y = r() * 512, s = 14 + r() * 50; g.fillRect(x, y, s, s * (0.5 + r())); } break;
      case "lava": for (let i = 0; i < 160; i++) { g.strokeStyle = r() < 0.5 ? a : "#FFD23A"; g.lineWidth = 2 + r() * 5; g.globalAlpha = 0.7; g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; break;
      case "sand": for (let y = 0; y < 512; y += 6) { g.fillStyle = (y / 6) % 3 ? a : shade(a, 0.88); g.globalAlpha = 0.6; g.fillRect(0, y + Math.sin(y * 0.05) * 6, 512, 3); } g.globalAlpha = 1; break;
      case "canopy": for (let i = 0; i < 420; i++) { const x = r() * 512, y = r() * 512, rr = 8 + r() * 24; g.fillStyle = [a, shade(a, 1.3), shade(a, 0.75), "#5A9A3A"][i % 4]; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); } break;
      case "ocean": for (let i = 0; i < 200; i++) { g.strokeStyle = a; g.globalAlpha = 0.5; g.lineWidth = 2; const x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y - 8, x + 40, y); g.stroke(); } g.globalAlpha = 1; break;
      case "cave": for (let i = 0; i < 90; i++) { const x = r() * 512, y = r() * 512, rr = 4 + r() * 16; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, a); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); } break;
      case "space": break;
    }
  }, true);
}
function windowsTex(glow: string) {
  return canv(64, 128, (g) => {
    const r = prng(41); g.fillStyle = "#0A0A18"; g.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) { if (r() < 0.45) continue; g.fillStyle = r() < 0.15 ? glow : r() < 0.5 ? "#FFE8A0" : "#7AD8FF"; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(x, y, 4, 5); }
    g.globalAlpha = 1;
  }, true);
}
function synthSunTex() {
  return canv(256, 256, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#FFE04A"); gr.addColorStop(0.55, "#FF5A8A"); gr.addColorStop(1, "#C82EC8");
    g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
    g.globalCompositeOperation = "destination-out";
    for (let k = 0; k < 8; k++) { const y = 140 + k * 14, h = 2 + k * 1.4; g.fillRect(0, y, 256, h); }
    g.globalCompositeOperation = "source-over";
  });
}
function moonTex(tint: string) {
  return canv(256, 256, (g) => {
    const r = prng(9); const gr = g.createRadialGradient(110, 100, 10, 128, 128, 120); gr.addColorStop(0, "#FFFFFF"); gr.addColorStop(1, tint);
    g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 118, 0, 7); g.fill();
    for (let i = 0; i < 18; i++) { const x = 40 + r() * 176, y = 40 + r() * 176, rr = 6 + r() * 18; if ((x - 128) ** 2 + (y - 128) ** 2 > 100 ** 2) continue; g.fillStyle = "rgba(90,80,120,.25)"; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); }
  });
}
function planetTex() {
  return canv(512, 256, (g) => {
    const r = prng(12); g.fillStyle = "#1E5AC8"; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.6 ? "#3A9A4A" : "#C8A86A"; const x = r() * 512, y = 40 + r() * 176; g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, rr = 10 + r() * 30; g.lineTo(x + Math.cos(a) * rr * 1.6, y + Math.sin(a) * rr); } g.fill(); }
    for (let i = 0; i < 60; i++) { g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(r() * 512, r() * 256, 30 + r() * 80, 3 + r() * 5); }
    g.fillStyle = "rgba(255,255,255,.8)"; g.fillRect(0, 0, 512, 14); g.fillRect(0, 242, 512, 14);
  });
}
function auroraTex() {
  return canv(256, 64, (g) => {
    for (let x = 0; x < 256; x++) { const h = 0.5 + 0.5 * Math.sin(x * 0.07) * Math.sin(x * 0.023 + 1); const gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, "rgba(120,255,180,0)"); gr.addColorStop(0.2, `rgba(120,255,180,${0.5 * h + 0.2})`); gr.addColorStop(0.7, `rgba(140,120,255,${0.3 * h})`); gr.addColorStop(1, "rgba(140,120,255,0)"); g.fillStyle = gr; g.fillRect(x, 0, 1, 64); }
  }, true);
}

export class Scenery {
  sky = new THREE.Group(); far = new THREE.Group(); private scene: THREE.Scene; private w: WorldDef;
  private sea: THREE.Mesh; private seaTex: THREE.Texture; private clouds: THREE.InstancedMesh; private cloudPos: Float32Array; private cloudN: number;
  private anims: Anim[] = []; private disposables: { dispose(): void }[] = []; private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  baseY: number; flash = 0; lightning = false;
  readonly sunDir = new THREE.Vector3();
  constructor(scene: THREE.Scene, w: WorldDef, baseY: number, lite: boolean) {
    this.scene = scene; this.w = w; this.baseY = baseY;
    scene.add(this.sky, this.far);
    const keep = <T extends { dispose(): void }>(x: T) => { this.disposables.push(x); return x; };
    // the dome
    const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(1500, 24, 16)), keep(new THREE.MeshBasicMaterial({ map: skyTex(w.sky[0], w.sky[1], w.sky[2]), side: THREE.BackSide, fog: false, depthWrite: false })));
    dome.renderOrder = -10; this.sky.add(dome);
    if (w.night) { const st = new THREE.Points(keep(starsGeo(lite ? 500 : 1100, 7)), keep(new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false }))); st.renderOrder = -9; this.sky.add(st); }
    // sun / moon
    this.sunDir.set(...w.sunDir).normalize();
    const sunPos = this.sunDir.clone().multiplyScalar(1100);
    const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex(), color: w.sun, blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true, opacity: w.night ? 0.55 : 0.85 })));
    halo.position.copy(sunPos); halo.scale.setScalar(w.id === "hollow" ? 760 : 520); halo.renderOrder = -8; this.sky.add(halo);
    const discTex = w.id === "neon" ? synthSunTex() : w.id === "hollow" || w.id === "frost" || w.id === "crystal" ? moonTex(w.id === "hollow" ? "#C8B0F0" : "#BFE0F0") : null;
    if (discTex) keep(discTex);
    const disc = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: discTex ?? glowTex(), color: discTex ? "#FFFFFF" : w.sun, fog: false, depthWrite: false, transparent: true })));
    disc.position.copy(sunPos.clone().multiplyScalar(0.98)); disc.scale.setScalar(w.id === "hollow" ? 300 : w.id === "neon" ? 340 : discTex ? 120 : 150); disc.renderOrder = -7; this.sky.add(disc);
    if (w.id === "neon") { disc.position.set(0, 90, -1050); halo.position.set(0, 90, -1060); }
    // far horizon band
    const hk = ({ meadow: "peaks", neon: "spires", candy: "sakura", frost: "icepeaks", forge: "volcano", dunes: "pyramids", jungle: "jungle", coral: "crystals", orbit: "", hollow: "spires", crystal: "crystals", citadel: "citadel" } as Record<string, string>)[w.id];
    if (hk) {
      const ht = horizonTex(hk, shade(w.sky[2], w.night ? 0.55 : 0.82), shade(w.fog, w.night ? 0.6 : 0.9), w.id.length * 13);
      const band = new THREE.Mesh(keep(new THREE.CylinderGeometry(1200, 1200, 340, 48, 1, true)), keep(new THREE.MeshBasicMaterial({ map: ht, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })));
      ht.repeat.set(3, 1); band.position.y = -150; band.renderOrder = -6; this.sky.add(band);
    }
    // the sea far below
    this.seaTex = keep(seaTex(w)); this.seaTex.repeat.set(10, 10);
    const seaMat = keep(new THREE.MeshBasicMaterial({ map: this.seaTex, color: "#FFFFFF", fog: true }));
    this.sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(3000, 3000)), seaMat); this.sea.rotation.x = -Math.PI / 2; this.sea.renderOrder = -5; this.sea.visible = w.sea !== "space";
    scene.add(this.sea);
    // drifting cloud banks
    const ct = cloudTex();
    this.cloudN = lite ? 22 : 44;
    const cm = keep(new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, color: w.night ? shade(w.fog, 1.4) : "#FFFFFF", opacity: w.sea === "space" ? 0 : w.night ? 0.5 : 0.85 }));
    this.clouds = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.5)), cm, this.cloudN); this.clouds.frustumCulled = false; this.clouds.renderOrder = -4;
    this.cloudPos = new Float32Array(this.cloudN * 4);
    const r = prng(w.id.length * 7 + 1);
    for (let i = 0; i < this.cloudN; i++) { const a = r() * Math.PI * 2, d = 160 + r() * 520; this.cloudPos.set([Math.cos(a) * d, -70 + r() * 150 - (i % 3 === 0 ? 60 : 0), Math.sin(a) * d, 60 + r() * 140], i * 4); }
    scene.add(this.clouds);
    if (w.sea === "space") this.clouds.visible = false;
    this.landmarks(lite, keep);
  }

  /** far landmarks for the world, hazed toward the horizon by distance */
  private landmarks(lite: boolean, keep: <T extends { dispose(): void }>(x: T) => T) {
    const w = this.w, r = prng(w.id.length * 131 + 5), lit: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
    const L = (g: THREE.BufferGeometry) => lit.push(g), G = (g: THREE.BufferGeometry) => glow.push(g);
    const ring = (n: number, r0: number, r1: number, fn: (x: number, z: number, i: number) => void) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.4, d = r0 + r() * (r1 - r0); fn(Math.cos(a) * d, Math.sin(a) * d, i); } };
    const islandAt = (x: number, y: number, z: number, s: number, top: string, side: string) => {
      L(box(s, s * 0.18, s * 0.8, top, x, y, z)); let ww = s, yy = y - s * 0.09;
      for (let k = 0; k < 4; k++) { ww *= 0.62; const hh = s * 0.16; L(box(ww, hh, ww * 0.8, k ? shade(side, 0.85) : side, x + (r() - 0.5) * s * 0.1, yy - hh / 2, z)); yy -= hh; }
    };
    const fallAt = (x: number, y: number, z: number, h: number, c: string) => G(box(3, h, 0.3, c, x, y - h / 2, z));
    const anim = (o: THREE.Object3D, fn: Anim) => { this.far.add(o); this.anims.push(fn); };
    switch (w.id) {
      case "meadow":
        ring(lite ? 8 : 13, 260, 560, (x, z, i) => {
          const y = -30 + r() * 90, s = 30 + r() * 40; islandAt(x, y, z, s, w.top[i % 3], w.side[0]);
          for (let k = 0; k < 4; k++) { const tx = x + (r() - 0.5) * s * 0.7, tz = z + (r() - 0.5) * s * 0.5; L(box(1.6, 6, 1.6, "#7A4E2C", tx, y + 3, tz)); L(box(7, 4, 7, shade(w.top[0], 0.85), tx, y + 7.5, tz)); }
          if (i % 2 === 0) fallAt(x + s * 0.45, y, z, 60 + r() * 60, "#E8F6FF");
          if (i % 4 === 1) { L(box(4, 16, 4, "#E8E0D0", x, y + 8, z)); L(cone(3.2, 5, 4, "#C83A2A", x, y + 18, z, 0, Math.PI / 4, 0)); const blades = new THREE.Group(); blades.position.set(x, y + 15, z + 2.3); const bm = new THREE.Mesh(keep(merge([box(1.2, 22, 0.3, "#F4ECD8"), box(22, 1.2, 0.3, "#F4ECD8")])), keep(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }))); blades.add(bm); anim(blades, (t) => { blades.rotation.z = t * 0.6; }); }
        });
        for (let k = 0; k < (lite ? 2 : 4); k++) {
          const b = new THREE.Group(), a = r() * 6, d = 180 + r() * 220, y0 = 20 + r() * 60;
          b.add(new THREE.Mesh(keep(merge([sphere(9, ["#FF5A5A", "#FFD23A", "#5AA8FF", "#5AF29A"][k], 0, 12, 0, 1, 1.15, 1, 10), box(2, 3, 2, "#8A5A30", 0, -1, 0), box(0.2, 6, 0.2, "#5A3A20", 1, 2, 1), box(0.2, 6, 0.2, "#5A3A20", -1, 2, -1)])), keep(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }))));
          anim(b, (t) => { const aa = a + t * 0.01; b.position.set(Math.cos(aa) * d, y0 + Math.sin(t * 0.3 + k) * 4, Math.sin(aa) * d); });
        }
        break;
      case "neon": {
        const wt = keep(windowsTex(w.glow)), wm = keep(new THREE.MeshBasicMaterial({ map: wt, fog: false, color: "#D8C8FF" }));
        const n = lite ? 40 : 80, geos: THREE.BufferGeometry[] = [];
        for (let i = 0; i < n; i++) {
          const a = r() * Math.PI * 2, d = 140 + r() * 520, x = Math.cos(a) * d, z = Math.sin(a) * d, bw = 18 + r() * 30, h = 120 + r() * 200, top = -100 + h;
          const g = new THREE.BoxGeometry(bw, h, bw); g.translate(x, -100 + h / 2, z); const uv = g.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * bw / 12, uv.getY(k) * h / 24); geos.push(g);
          G(box(bw + 0.6, 1.2, bw + 0.6, i % 3 ? w.glow : w.trim, x, top, z));
          if (i % 4 === 0) G(box(1, 20, 1, w.trim, x + bw / 2, top - 10, z + bw / 2));
          if (i % 7 === 0) L(box(2, 24, 2, "#2A2A3A", x, top + 12, z));
        }
        const city = new THREE.Mesh(keep(merge(geos.map((g) => { const ng = g.toNonIndexed(); g.dispose(); return ng; }))), wm); this.far.add(city);
        for (let k = 0; k < 3; k++) { const a = r() * 6, d = 300 + r() * 150; G(box(60, 34, 2, [w.glow, w.trim, "#FFE04A"][k], Math.cos(a) * d, 40 + k * 20, Math.sin(a) * d, 0, -a + Math.PI / 2, 0)); }
        // streams of flying traffic
        const N = lite ? 120 : 260, tp = new Float32Array(N * 3), tc = new Float32Array(N * 3), lane = new Float32Array(N * 3);
        for (let i = 0; i < N; i++) { lane[i * 3] = 180 + (i % 6) * 70; lane[i * 3 + 1] = -20 + (i % 5) * 18; lane[i * 3 + 2] = r() * Math.PI * 2; tmpC.set(i % 2 ? "#FF3A5A" : "#FFF4D8"); tc.set([tmpC.r, tmpC.g, tmpC.b], i * 3); }
        const tg = keep(new THREE.BufferGeometry()); tg.setAttribute("position", new THREE.BufferAttribute(tp, 3)); tg.setAttribute("color", new THREE.BufferAttribute(tc, 3));
        const traffic = new THREE.Points(tg, keep(new THREE.PointsMaterial({ size: 3, vertexColors: true, fog: false, sizeAttenuation: false, transparent: true, depthWrite: false }))); traffic.frustumCulled = false;
        anim(traffic, (t) => { for (let i = 0; i < N; i++) { const a = lane[i * 3 + 2] + t * (i % 2 ? 0.05 : -0.04) * (300 / lane[i * 3]); tp[i * 3] = Math.cos(a) * lane[i * 3]; tp[i * 3 + 1] = lane[i * 3 + 1]; tp[i * 3 + 2] = Math.sin(a) * lane[i * 3]; } tg.attributes.position.needsUpdate = true; });
        break;
      }
      case "candy":
        ring(lite ? 10 : 18, 240, 560, (x, z, i) => {
          const y = -40 + r() * 80;
          if (i % 3 === 0) { L(torus(26, 10, "#E8B070", x, y, z, Math.PI / 2, 0, 0, 20)); L(torus(26, 6, ["#FF8AC8", "#7A4AFF", "#FFE0F4"][i % 3], x, y + 5, z, Math.PI / 2, 0, 0, 20)); }
          else if (i % 3 === 1) { for (let k = 0; k < 10; k++) L(cyl(4, 4, 12, 10, k % 2 ? "#FFFFFF" : "#FF3A5A", x, y - 40 + k * 12, z)); L(sphere(6, "#FFE04A", x, y + 82, z, 1, 1, 1, 10)); }
          else { L(cone(30, 50, 10, "#F6D8B8", x, y - 10, z)); L(sphere(24, "#FF9AD0", x, y + 22, z, 1, 0.6, 1, 10)); L(sphere(5, "#E83A3A", x, y + 38, z, 1, 1, 1, 8)); }
        });
        break;
      case "frost": {
        ring(lite ? 12 : 20, 220, 560, (x, z, i) => {
          if (i % 2) { const h = 120 + r() * 140; G(cone(14 + r() * 10, h, 5, i % 4 === 1 ? "#9AE8FF" : "#CFF8FF", x, -100 + h / 2, z)); }
          else { const y = -40 + r() * 60, s = 20 + r() * 30; L(box(s, s * 0.5, s * 0.8, "#F4FAFF", x, y, z)); L(box(s * 0.7, s * 0.9, s * 0.6, "#9ACCEA", x, y - s * 0.6, z)); }
        });
        const at = keep(auroraTex()), am = keep(new THREE.MeshBasicMaterial({ map: at, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false }));
        for (let k = 0; k < 3; k++) {
          const g = keep(new THREE.PlaneGeometry(900, 160, 40, 1)), p = g.attributes.position as THREE.BufferAttribute, base = Float32Array.from(p.array as Float32Array);
          const m = new THREE.Mesh(g, am); m.position.set(0, 220 + k * 50, -500 + k * 120); m.rotation.y = k * 0.5;
          anim(m, (t) => { for (let i = 0; i < p.count; i++) p.setZ(i, base[i * 3 + 2] + Math.sin(base[i * 3] * 0.01 + t * 0.4 + k) * 60); p.needsUpdate = true; at.offset.x = t * 0.01; });
        }
        break;
      }
      case "forge": {
        const vx = -320, vz = -620;
        L(cone(260, 300, 12, "#2A1A1A", vx, -110, vz)); G(cyl(40, 60, 8, 12, "#FF7A1A", vx, 42, vz));
        for (let k = 0; k < 5; k++) G(box(8, 220, 1, k % 2 ? "#FF5A0A" : "#FFB02A", vx + (k - 2) * 30, -60, vz + 120 - Math.abs(k - 2) * 20, -0.5, (k - 2) * 0.25, 0));
        ring(lite ? 10 : 16, 220, 520, (x, z, i) => { const y = -30 + r() * 80, s = 14 + r() * 26; L(box(s, s * 0.6, s * 0.8, "#1A1216", x, y, z, r() * 0.4, r(), r() * 0.3)); G(box(s * 0.8, 0.8, 1, "#FF7A1A", x, y + s * 0.1, z + s * 0.4)); if (i % 3 === 0) for (let k = 0; k < 8; k++) L(box(2, 5, 2, "#3A3A44", x, y + s * 0.3 + 6 + k * 5, z)); });
        break;
      }
      case "dunes":
        ring(lite ? 5 : 8, 280, 600, (x, z, i) => { const s = 120 + r() * 90; for (let k = 0; k < 7; k++) { const ww = s * (1 - k / 7); L(box(ww, s / 14, ww, k % 2 ? "#E8C478" : "#D8A860", x, -100 + (k + 0.5) * s / 14, z)); } G(box(8, 6, 8, "#FFD23A", x, -100 + s * 0.52, z)); void i; });
        L(box(80, 40, 160, "#E0BC78", 380, -80, -300)); L(box(60, 70, 50, "#E8C478", 380, -45, -400)); G(box(10, 6, 1, "#2CC8FF", 365, -30, -426)); G(box(10, 6, 1, "#2CC8FF", 395, -30, -426));
        ring(lite ? 6 : 10, 200, 420, (x, z) => { const y = -10 + r() * 60; L(box(24, 4, 24, "#F2D08A", x, y, z)); for (let k = 0; k < 4; k++) L(box(2.4, 14, 2.4, "#E8C478", x - 9 + (k % 2) * 18, y + 9, z - 9 + Math.floor(k / 2) * 18)); });
        break;
      case "jungle":
        ring(lite ? 14 : 24, 160, 520, (x, z, i) => { const h = 160 + r() * 120; L(cyl(5 + r() * 4, 8, h, 8, "#5A3A22", x, -100 + h / 2, z)); for (let k = 0; k < 3; k++) L(box(40 - k * 10, 10, 40 - k * 10, k % 2 ? "#4A982E" : "#3A7A24", x, -100 + h + k * 9, z)); if (i % 5 === 0) fallAt(x + 20, -100 + h - 10, z, 90, "#D8F8FF"); });
        for (let k = 0; k < 6; k++) L(box(140 - k * 22, 18, 140 - k * 22, k % 2 ? "#8A8A72" : "#7A7A62", 420, -60 + k * 18, -420));
        G(box(14, 14, 2, "#FFB02A", 420, 60, -480));
        break;
      case "coral": {
        ring(lite ? 14 : 24, 180, 520, (x, z, i) => { const c = ["#F27A6A", "#FF5AA8", "#FFB02A", "#9A5AFF", "#5AF2D8"][i % 5]; const h = 80 + r() * 140; for (let k = 0; k < 4; k++) L(cyl(5 + k, 7 + k, h - k * 20, 8, c, x + (k - 1.5) * 12, -100 + (h - k * 20) / 2, z + (k % 2) * 10)); if (i % 3 === 0) L(box(2, h * 0.8, 60, shade(c, 1.2), x + 20, -100 + h * 0.4, z)); });
        const jm = keep(new THREE.MeshBasicMaterial({ color: "#C8A0FF", transparent: true, opacity: 0.5, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }));
        for (let k = 0; k < (lite ? 4 : 8); k++) { const j = new THREE.Group(), a = r() * 6, d = 120 + r() * 260, y0 = -20 + r() * 80; j.add(new THREE.Mesh(keep(merge([sphere(10, "#FFFFFF", 0, 0, 0, 1, 0.6, 1, 10), ...[0, 1, 2, 3, 4, 5].map((q) => box(0.6, 24, 0.6, "#FFFFFF", Math.cos(q) * 6, -14, Math.sin(q) * 6))])), jm)); anim(j, (t) => { j.position.set(Math.cos(a) * d, y0 + Math.sin(t * 0.6 + k) * 8, Math.sin(a) * d); j.scale.set(1 + Math.sin(t * 2 + k) * 0.08, 1 - Math.sin(t * 2 + k) * 0.08, 1 + Math.sin(t * 2 + k) * 0.08); }); }
        const rm = keep(new THREE.MeshBasicMaterial({ color: "#C8FFF4", transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
        for (let k = 0; k < 8; k++) { const ray = new THREE.Mesh(keep(new THREE.PlaneGeometry(30, 600)), rm); ray.position.set((r() - 0.5) * 500, 120, (r() - 0.5) * 500); ray.rotation.set(0, r() * 3, 0.25); this.far.add(ray); }
        break;
      }
      case "orbit": {
        const pt = keep(planetTex()), pm = keep(new THREE.MeshLambertMaterial({ map: pt, fog: false }));
        const planet = new THREE.Mesh(keep(new THREE.SphereGeometry(900, 40, 28)), pm); planet.position.set(0, -1150, -200); this.sky.add(planet);
        const atm = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex(), color: "#5AA8FF", blending: THREE.AdditiveBlending, fog: false, transparent: true, opacity: 0.7, depthWrite: false }))); atm.position.set(0, -1150, -200); atm.scale.setScalar(2300); atm.renderOrder = -6; this.sky.add(atm);
        const ringM = new THREE.Mesh(keep(new THREE.RingGeometry(1150, 1500, 64)), keep(new THREE.MeshBasicMaterial({ color: "#C8B08A", transparent: true, opacity: 0.35, side: THREE.DoubleSide, fog: false, depthWrite: false }))); ringM.position.copy(planet.position); ringM.rotation.x = -Math.PI / 2 + 0.25; this.sky.add(ringM);
        anim(planet, (t) => { planet.rotation.y = t * 0.004; }); this.sky.add(planet);
        ring(lite ? 6 : 10, 220, 520, (x, z, i) => { const y = -20 + r() * 100; L(cyl(8, 8, 40, 10, "#C8D0DA", x, y, z, Math.PI / 2, i, 0)); L(box(60, 1, 14, "#2A4A8A", x, y, z, 0, i, 0)); G(box(2, 2, 2, "#FF8A1A", x, y + 10, z)); });
        break;
      }
      case "hollow":
        L(box(140, 50, 100, "#1A1222", -380, -40, -520)); for (let k = 0; k < 5; k++) { const x = -440 + k * 30, h = 60 + (k % 2) * 50; L(box(16, h, 16, "#2A1E36", x, -15 + h / 2, -520)); L(cone(12, 26, 4, "#3E2A4E", x, -15 + h + 13, -520, 0, Math.PI / 4, 0)); G(box(4, 5, 1, "#FFB02A", x, -15 + h * 0.7, -527)); }
        ring(lite ? 12 : 20, 180, 520, (x, z) => { const h = 60 + r() * 80, y = -60; L(box(4, h, 4, "#1A1222", x, y + h / 2, z, 0, 0, (r() - 0.5) * 0.3)); for (let k = 0; k < 3; k++) L(box(26, 2.5, 2.5, "#1A1222", x + (r() - 0.5) * 10, y + h * (0.6 + k * 0.12), z, 0, r() * 3, (r() - 0.5) * 0.8)); });
        {
          const N = lite ? 40 : 90, lp = new Float32Array(N * 3), lg = keep(new THREE.BufferGeometry()); lg.setAttribute("position", new THREE.BufferAttribute(lp, 3));
          const seeds = Array.from({ length: N }, () => [r() * Math.PI * 2, 100 + r() * 300, r() * 200]);
          const lanterns = new THREE.Points(lg, keep(new THREE.PointsMaterial({ size: 4, color: "#FFB05A", sizeAttenuation: false, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); lanterns.frustumCulled = false;
          anim(lanterns, (t) => { for (let i = 0; i < N; i++) { const [a, d, h] = seeds[i]; lp[i * 3] = Math.cos(a + t * 0.01) * d; lp[i * 3 + 1] = -60 + ((h + t * 3) % 200); lp[i * 3 + 2] = Math.sin(a + t * 0.01) * d; } lg.attributes.position.needsUpdate = true; });
        }
        break;
      case "crystal":
        ring(lite ? 16 : 28, 150, 520, (x, z, i) => { const h = 80 + r() * 160, c = [w.glow, w.trim, "#7A9AFF"][i % 3]; G(cone(10 + r() * 12, h, 5, c, x, -100 + h / 2, z, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3)); const h2 = 60 + r() * 120; L(cone(8 + r() * 10, h2, 5, "#2A2440", x * 0.9, 260 - h2 / 2, z * 0.9, Math.PI, 0, 0)); });
        {
          const ceil = new THREE.Mesh(keep(new THREE.PlaneGeometry(3000, 3000)), keep(new THREE.MeshBasicMaterial({ color: "#0E0A20", fog: false, side: THREE.DoubleSide }))); ceil.rotation.x = Math.PI / 2; ceil.position.y = 262; this.far.add(ceil);
        }
        break;
      case "citadel": {
        ring(lite ? 14 : 24, 180, 520, (x, z, i) => { const h = 140 + r() * 180, bw = 16 + r() * 20; L(box(bw, h, bw, i % 2 ? "#1A1A20" : "#22242A", x, -100 + h / 2, z)); for (let k = 0; k < 4; k++) G(box(bw + 0.5, 1.2, bw + 0.5, "#FF2E3A", x, -100 + h * (0.3 + k * 0.18), z)); G(box(3, 3, 3, "#FFD23A", x, -100 + h + 2, z)); });
        const gear = new THREE.Mesh(keep(merge([cyl(90, 90, 10, 16, "#2A2C34", 0, 0, 0, Math.PI / 2, 0, 0), ...Array.from({ length: 16 }, (_, k) => box(18, 22, 10, "#2A2C34", Math.cos((k / 16) * Math.PI * 2) * 98, Math.sin((k / 16) * Math.PI * 2) * 98, 0, 0, 0, (k / 16) * Math.PI * 2)), torus(60, 4, "#FF2E3A", 0, 0, 6, 0, 0, 0, 24)])), keep(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })));
        gear.position.set(0, 120, -620); anim(gear, (t) => { gear.rotation.z = t * 0.05; });
        this.lightning = true;
        break;
      }
    }
    const haze = (g: THREE.BufferGeometry, k: number) => {
      const p = g.attributes.position as THREE.BufferAttribute, c = g.attributes.color as THREE.BufferAttribute; if (!c) return g;
      hazeC.set(w.fog);
      for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)), f = Math.min(0.75, Math.max(0, (d - 120) / 700)) * k; tmpC.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(hazeC, f); c.setXYZ(i, tmpC.r, tmpC.g, tmpC.b); }
      return g;
    };
    if (lit.length) { const m = new THREE.Mesh(keep(haze(merge(lit), w.night ? 0.8 : 1)), keep(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }))); this.far.add(m); }
    if (glow.length) { const m = new THREE.Mesh(keep(haze(merge(glow), 0.35)), keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: w.id === "meadow" || w.id === "jungle", opacity: w.id === "meadow" || w.id === "jungle" ? 0.85 : 1 }))); this.far.add(m); }
  }

  update(t: number, dt: number, cam: THREE.Camera, lookY: number) {
    const p = cam.position;
    this.sky.position.set(p.x, lookY, p.z);
    this.far.position.set(p.x * 0.9, this.baseY + (lookY - this.baseY) * 0.15, p.z * 0.9);
    this.sea.position.set(p.x, this.baseY - 95, p.z);
    this.seaTex.offset.set(p.x / 300 + t * 0.002, -p.z / 300 + (this.w.sea === "lava" ? t * 0.01 : 0));
    for (const a of this.anims) a(t, dt);
    // cloud banks face the camera and wrap around it
    const n = this.cloudN, cp = this.cloudPos; this.q.copy(cam.quaternion);
    for (let i = 0; i < n; i++) {
      let x = cp[i * 4] + t * 1.2, z = cp[i * 4 + 2];
      const ox = ((x - p.x * 0.6) % 1200 + 1800) % 1200 - 600, oz = ((z - p.z * 0.6) % 1200 + 1800) % 1200 - 600;
      x = p.x + ox; z = p.z + oz;
      const s = cp[i * 4 + 3]; this.v.set(x, this.baseY + cp[i * 4 + 1], z); this.s.set(s, s, s);
      this.m4.compose(this.v, this.q, this.s); this.clouds.setMatrixAt(i, this.m4);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);
  }
  dispose() {
    this.scene.remove(this.sky, this.far, this.sea, this.clouds);
    for (const d of this.disposables) d.dispose();
    this.clouds.dispose();
    this.anims = [];
  }
}
