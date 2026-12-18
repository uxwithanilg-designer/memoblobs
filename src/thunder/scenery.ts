// Thunderback backgrounds — the world around each city, alive and different in every region: a gradient sky dome, the
// sun with its halo or a moon over the night cities, stars, a far horizon band (harbor hills, neon spires, autumn hills,
// dunes, ice peaks, pagodas, jungle, red mesas, island hills, a volcano, cloud-top towers, black citadel spires), a ring
// of far skyscrapers hazed by distance with lit windows at night, drifting cloud banks, and the region's own set pieces:
// a golden bay with cranes and ships, a turquoise sea with sailboats, snowy mountains, sand mesas and derricks, a smoking
// volcano with lava glow, sky bridges and blimps, and a lightning storm over the robot capital.
import * as THREE from "three";
import { box, cloudTex, cone, cyl, glowTex, horizonTex, merge, prng, shade, skyTex, sphere, starsGeo } from "@/fang/kit";
import { EDGE } from "./city";
import type { RegionDef } from "./data";

type Anim = (t: number, dt: number) => void;
const tmpC = new THREE.Color(), hazeC = new THREE.Color();
const HOR: Record<string, string> = { harbor: "peaks", spires: "spires", hills: "hills", dunes: "dunes", icepeaks: "icepeaks", fuji: "pagodas", jungle: "jungle", mesas: "mesas", sea: "jungle", volcano: "volcano", clouds: "spires", citadel: "citadel" };
const canv = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

function farWindows(glow: string, night: boolean) {
  return canv(64, 128, (g) => {
    const r = prng(77); g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) {
      if (night) { if (r() < 0.5) continue; g.fillStyle = r() < 0.15 ? glow : "#FFE8A0"; g.globalAlpha = 0.6 + r() * 0.4; }
      else { g.fillStyle = "#000000"; g.globalAlpha = 0.18; }
      g.fillRect(x, y, 4, 5);
    }
    g.globalAlpha = 1;
  });
}

export class Scenery {
  group = new THREE.Group(); private follow = new THREE.Group(); private anims: Anim[] = []; private disp: { dispose(): void }[] = [];
  private bolt: THREE.Mesh | null = null; private boltT = 0; private flash = 0; private storm: boolean; private sky: THREE.Mesh;
  flashOut = 0;
  constructor(reg: RegionDef, cityLen: number, night: boolean, storm: boolean, seed: number, lite: boolean) {
    const keep = <T extends { dispose(): void }>(x: T) => { this.disp.push(x); return x; };
    const r = prng(seed + 13);
    this.storm = storm || reg.id === "citadel";
    this.group.add(this.follow);
    const sky = night && !reg.night ? ["#0A0E24", "#1E2A5A", shade(reg.sky[2], 0.45)] : reg.sky;
    hazeC.set(night && !reg.night ? "#1A2040" : reg.fog);
    // the sky dome follows the camera
    this.sky = new THREE.Mesh(keep(new THREE.SphereGeometry(1500, 24, 16)), keep(new THREE.MeshBasicMaterial({ map: skyTex(sky[0], sky[1], sky[2]), side: THREE.BackSide, fog: false, depthWrite: false })));
    this.sky.renderOrder = -10; this.follow.add(this.sky);
    // sun or moon
    const sd = new THREE.Vector3(...reg.sunDir).normalize();
    const sunM = new THREE.SpriteMaterial({ map: glowTex(), color: night ? "#DDE6FF" : reg.sun, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
    keep(sunM);
    const sun = new THREE.Sprite(sunM); sun.position.copy(sd).multiplyScalar(1200); sun.scale.setScalar(night ? 170 : 420); this.follow.add(sun);
    const core = new THREE.Mesh(keep(new THREE.CircleGeometry(night ? 34 : 44, 32)), keep(new THREE.MeshBasicMaterial({ color: night ? "#F4F6FF" : "#FFFDF2", fog: false, depthWrite: false })));
    core.position.copy(sd).multiplyScalar(1180); core.lookAt(0, 0, 0); this.follow.add(core);
    if (night) { const st = new THREE.Points(keep(starsGeo(lite ? 500 : 1100, seed)), keep(new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, opacity: 0.9 }))); this.follow.add(st); }
    // horizon band
    const hk = HOR[reg.horizon] ?? "hills";
    const hcol = night ? shade(reg.walls[0] ?? "#333", 0.35) : shade(reg.fog, 0.78), hcol2 = night ? "#0A0A14" : shade(reg.fog, 0.92);
    const hor = new THREE.Mesh(keep(new THREE.CylinderGeometry(1250, 1250, 300, 48, 1, true)), keep(new THREE.MeshBasicMaterial({ map: horizonTex(hk, hcol, hcol2, seed % 97), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })));
    hor.position.y = 70; hor.renderOrder = -9; this.follow.add(hor);
    // the far city: a ring of skyscrapers either side of the map, hazed by distance (they skip the fog)
    const fw = keep(farWindows(reg.glow, night));
    const nFar = lite ? 70 : 150, farG = keep(new THREE.BoxGeometry(1, 1, 1)); farG.translate(0, 0.5, 0);
    const farM = keep(new THREE.MeshBasicMaterial({ map: fw, fog: false }));
    const far = new THREE.InstancedMesh(farG, farM, nFar);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
    const span = cityLen + 700;
    for (let i = 0; i < nFar; i++) {
      const side = i % 2 ? 1 : -1, d = EDGE + 70 + r() * 380, z = 200 - r() * span, h = (30 + r() * 110) * (0.5 + reg.tall * 0.6) * (d < EDGE + 200 ? 0.7 : 1);
      const w = 14 + r() * 26;
      M.compose(V.set(side * d, 0, z), Q, S.set(w, h, w)); far.setMatrixAt(i, M);
      const k = Math.min(1, (d - EDGE) / 520) * 0.75 + 0.15;
      tmpC.set(reg.walls[i % reg.walls.length]).lerp(hazeC, night ? k * 0.5 : k); if (night) tmpC.multiplyScalar(0.55);
      far.setColorAt(i, tmpC);
    }
    far.instanceMatrix.needsUpdate = true; if (far.instanceColor) far.instanceColor.needsUpdate = true;
    this.group.add(far); this.disp.push(far);
    // clouds
    if (!reg.night) {
      const ct = keep(cloudTex()), nC = lite ? 10 : 22;
      for (let i = 0; i < nC; i++) {
        const m = keep(new THREE.SpriteMaterial({ map: ct, color: night ? "#5A6A9A" : "#FFFFFF", fog: false, depthWrite: false, transparent: true, opacity: 0.85 }));
        const s = new THREE.Sprite(m); const a = r() * Math.PI * 2, d = 500 + r() * 600;
        s.position.set(Math.cos(a) * d, 160 + r() * 200, Math.sin(a) * d); s.scale.set(260 + r() * 200, 90 + r() * 60, 1); this.follow.add(s);
        const sp = 2 + r() * 3; this.anims.push((t) => { s.position.x = Math.cos(a + t * 0.004 * sp) * d; s.position.z = Math.sin(a + t * 0.004 * sp) * d; });
      }
    }
    const lit = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, s = 1) => { const m = new THREE.Mesh(keep(g), lit); m.position.set(x, y, z); m.scale.setScalar(s); this.group.add(m); return m; };
    // set pieces per region
    const seaSide = r() < 0.5 ? -1 : 1;
    if (reg.id === "harbor" || reg.id === "tropic" || reg.id === "canopy") {
      const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(900, span)), keep(new THREE.MeshLambertMaterial({ color: reg.id === "harbor" ? "#3A7AB8" : reg.id === "tropic" ? "#2CC8D8" : "#4A8A6A", emissive: reg.id === "harbor" ? "#5A2A10" : "#003040", emissiveIntensity: 0.25 })));
      sea.rotation.x = -Math.PI / 2; sea.position.set(seaSide * (EDGE + 40 + 450), 0.05, 200 - span / 2); this.group.add(sea);
      for (let k = 0; k < (lite ? 4 : 8); k++) {
        const z = 100 - r() * (span - 200), x = seaSide * (EDGE + 120 + r() * 300);
        const boat = add(reg.id === "harbor" ? merge([box(10, 3, 40, "#C83A2A", 0, 1.5, 0), box(9, 6, 8, "#F2F2F2", 0, 6, 14), ...[0, 1, 2, 3].map((j) => box(8, 4, 6, ["#2C6AE8", "#E8A02A", "#2AA86A", "#C83A3A"][j], 0, 5, -12 + j * 6.5))]) : merge([box(4, 1.6, 12, "#FFFFFF", 0, 0.8, 0), cyl(0.15, 0.15, 12, 4, "#8A6A4A", 0, 7, 0), cone(3.5, 10, 3, "#FFF4E0", 0, 7, 1.6, 0, 0, 0)]), x, 0, z);
        const ph = r() * 6; this.anims.push((t) => { boat.rotation.z = Math.sin(t * 0.8 + ph) * 0.03; boat.position.y = Math.sin(t * 0.6 + ph) * 0.3; });
      }
      if (reg.id === "harbor") for (let k = 0; k < (lite ? 3 : 6); k++) add(merge([box(1.4, 40, 1.4, "#E8A02A", -6, 20, 0), box(1.4, 40, 1.4, "#E8A02A", 6, 20, 0), box(1.2, 1.2, 46, "#E8A02A", 0, 40, -10), box(4, 4, 4, "#3A3E48", 0, 37, -24)]), seaSide * (EDGE + 30), 0, 40 - k * (span / 6));
    }
    if (reg.id === "frost" || reg.id === "canyon" || reg.id === "dunes") {
      const n = lite ? 8 : 16;
      for (let k = 0; k < n; k++) {
        const side = k % 2 ? 1 : -1, d = EDGE + 180 + r() * 340, z = 150 - r() * span, h = 80 + r() * 160;
        const c1 = reg.id === "frost" ? "#7A8AA0" : reg.id === "canyon" ? "#A8502A" : "#D8B078", c2 = reg.id === "frost" ? "#F8FCFF" : shade(c1, 1.2);
        const g = reg.id === "frost" ? merge([cone(h * 0.8, h, 7, c1, 0, h / 2, 0), cone(h * 0.36, h * 0.45, 7, c2, 0, h * 0.78, 0)]) : merge([cyl(h * 0.45, h * 0.55, h * 0.4, 7, c1, 0, h * 0.2, 0), cyl(h * 0.38, h * 0.45, h * 0.12, 7, c2, 0, h * 0.46, 0)]);
        add(g, side * d, 0, z);
      }
    }
    if (reg.id === "foundry" || reg.id === "citadel") {
      const vx = -seaSide * (EDGE + 420), vz = -cityLen * 0.6;
      const vol = add(merge([cone(260, 260, 12, reg.id === "foundry" ? "#2A1A16" : "#14141A", 0, 130, 0), cyl(40, 70, 30, 12, "#3A1A12", 0, 250, 0)]), vx, 0, vz);
      void vol;
      const glowM = keep(new THREE.SpriteMaterial({ map: glowTex(), color: reg.id === "foundry" ? "#FF6A1A" : "#FF2E3A", fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
      const gl = new THREE.Sprite(glowM); gl.position.set(vx, 270, vz); gl.scale.setScalar(240); this.group.add(gl);
      this.anims.push((t) => { glowM.opacity = 0.7 + Math.sin(t * 1.7) * 0.2; });
    }
    if (reg.id === "skyline" || reg.id === "neon" || reg.id === "maple") {
      // a blimp drifting over the city with a sign
      const bl = add(merge([sphere(10, reg.id === "neon" ? "#2A2A44" : "#F2F2F2", 0, 0, 0, 1, 1, 3.2, 14), box(8, 4, 12, "#3A3E48", 0, -10, 0), box(0.6, 8, 6, reg.trim, 0, 6, 28), box(12, 0.6, 6, reg.trim, 0, 0, 28)]), 0, 160, -200);
      const bs = new THREE.Mesh(keep(new THREE.PlaneGeometry(40, 9)), keep(new THREE.MeshBasicMaterial({ color: reg.glow, side: THREE.DoubleSide }))); bs.position.set(10.3, 0, 0); bs.rotation.y = Math.PI / 2; bl.add(bs);
      this.anims.push((t) => { bl.position.x = Math.sin(t * 0.03) * 160; bl.position.z = -200 - (t * 3) % Math.max(400, cityLen); bl.rotation.y = Math.cos(t * 0.03) * 0.3; });
    }
    if (this.storm) {
      const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
      this.bolt = new THREE.Line(bg, keep(new THREE.LineBasicMaterial({ color: "#E8F0FF", fog: false, transparent: true }))) as unknown as THREE.Mesh;
      this.bolt.visible = false; this.bolt.frustumCulled = false; this.follow.add(this.bolt); this.disp.push(bg);
    }
  }
  update(t: number, dt: number, cam: THREE.Vector3) {
    this.follow.position.set(cam.x, 0, cam.z);
    for (const a of this.anims) a(t, dt);
    if (this.bolt) {
      this.boltT -= dt; this.flash = Math.max(0, this.flash - dt * 4);
      if (this.boltT <= 0) {
        this.boltT = 3 + Math.random() * 6; this.flash = 1;
        const p = (this.bolt as unknown as THREE.Line).geometry.attributes.position as THREE.BufferAttribute, a = Math.random() * Math.PI * 2, d = 600 + Math.random() * 400;
        let x = Math.cos(a) * d, y = 520, z = Math.sin(a) * d;
        for (let i = 0; i < 16; i++) { p.setXYZ(i, x, y, z); x += (Math.random() - 0.5) * 50; z += (Math.random() - 0.5) * 50; y -= 34; }
        p.needsUpdate = true;
      }
      this.bolt.visible = this.flash > 0.5;
      this.flashOut = this.flash;
    }
  }
  dispose() { for (const d of this.disp) d.dispose(); }
}
