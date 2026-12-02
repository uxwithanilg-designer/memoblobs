// Blockshot Rivals — the venue round every arena. A wall of LED boards runs round the battlefield (a scrolling band of
// crew tags and League ads), and behind it the stands climb in tiers on all four sides, packed with a pixel crowd in
// the arena's colours. The crowd is one merged mesh that bounces in a vertex shader (each fan has a phase; a single
// "cheer" uniform makes the whole stadium jump on a big kill, a round win or a champion's entrance). A canopy roof with
// light strips tops the stands, floodlight towers stand in the four corners, tunnels open behind each team's base, and
// two giant screens over the ends show the score live. Nothing here is allocated per frame.
import * as THREE from "three";
import { Vox } from "./vox";
import { makeRng, shade } from "./util";
import type { Arena } from "./arenas";
import type { Quality } from "@/lib/perf";

const WALL = 42.6, TIER0 = 45, TIERS = 7, TD = 2.1, TH = 1.55;

export class Venue {
  readonly group = new THREE.Group();
  private crowdU: { t: THREE.IUniform; cheer: THREE.IUniform };
  private band: THREE.CanvasTexture; private screens: { tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D }[] = [];
  private disposables: { dispose(): void }[] = [];
  private cheerK = 0.25; private cheerT = 0;
  private lastScreen = "";

  constructor(a: Arena, mats: { lit: THREE.Material; glow: THREE.Material }, q: Quality, night: boolean, seed: number, tags: string[]) {
    const r = makeRng(seed ^ 0x51ab);
    // ---------------- the stands, the wall, the canopy, the towers (static, merged)
    const v = new Vox(), g = new Vox();
    const B = a.build, concrete = shade(B.wall2, -0.25), seat = shade(B.wall, -0.1);
    for (let s = 0; s < 4; s++) {
      const rot = (s * Math.PI) / 2;
      const m = new THREE.Matrix4().makeRotationY(rot); v.m = m; g.m = m;
      // the wall with its LED band (the band is its own scrolling mesh below)
      v.box(-WALL - 1, 0, -WALL - 1, WALL + 1, 1.1, -WALL, shade(B.trim, -0.35), { ao: 0.1 });
      v.box(-WALL - 1, 2.7, -WALL - 1, WALL + 1, 3.1, -WALL, shade(B.trim, -0.45), { ao: 0 });
      // the walkway and the tiers
      v.box(-TIER0, 0, -TIER0, TIER0, 0.4, -WALL - 1, concrete, { ao: 0 });
      for (let k = 0; k < TIERS; k++) {
        const d0 = TIER0 + k * TD, d1 = d0 + TD, h = (k + 1) * TH, half = d1;
        const tunnel = s % 2 === 0; // north and south: a tunnel behind each team's base
        if (tunnel) { v.box(-half, 0, -d1, -5, h, -d0, k % 2 ? seat : shade(seat, -0.08), { ao: 0.12 }); v.box(5, 0, -d1, half, h, -d0, k % 2 ? seat : shade(seat, -0.08), { ao: 0.12 }); v.box(-5, Math.max(h, 4.6), -d1, 5, Math.max(h, 4.6) + 0.01, -d0, seat); }
        else v.box(-half, 0, -d1, half, h, -d0, k % 2 ? seat : shade(seat, -0.08), { ao: 0.12 });
        if (k % 2 === 1) g.box(-half + 0.5, h - 0.06, -d0 - 0.04, half - 0.5, h - 0.02, -d0 + 0.04, a.accent);
      }
      // the tunnel mouth: a glowing gate in the team's colour
      if (s % 2 === 0) { v.box(-5.4, 0, -TIER0 - 0.4, -4.6, 4.8, -TIER0 + 0.4, B.trim); v.box(4.6, 0, -TIER0 - 0.4, 5.4, 4.8, -TIER0 + 0.4, B.trim); v.box(-5.4, 4.4, -TIER0 - 0.4, 5.4, 5.2, -TIER0 + 0.4, B.trim); g.box(-4.6, 0, -TIER0 - 3, 4.6, 4.4, -TIER0 - 2.9, s === 0 ? "#FF4A4A" : "#2E8CF0"); }
      // the back wall and the canopy with its lights
      const back = TIER0 + TIERS * TD, top = TIERS * TH;
      v.box(-back - 0.6, 0, -back - 0.6, back + 0.6, top + 6.5, -back, concrete, { ao: 0.06 });
      v.box(-back - 0.6, top + 6.5, -back - 0.6, back + 0.6, top + 7.2, -back + 9, shade(B.roof, -0.1), { ao: 0 });
      g.box(-back + 1, top + 6.4, -back + 8.4, back - 1, top + 6.5, -back + 8.8, night ? "#FFF4D8" : "#F4F8FF");
      for (let x = -back + 6; x < back - 4; x += 14) v.box(x - 0.4, 0, -back - 0.4, x + 0.4, top + 6.5, -back + 0.4, shade(B.trim, -0.3));
    }
    v.m = null; g.m = null;
    // floodlight towers in the corners
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = sx * 61, z = sz * 61;
      v.box(x - 0.8, 0, z - 0.8, x + 0.8, 34, z + 0.8, "#5A5E66", { ao: 0.04 });
      for (let y = 4; y < 34; y += 6) v.box(x - 1.2, y, z - 1.2, x + 1.2, y + 0.4, z + 1.2, "#4A4E56");
      const fx = -sx, fz = -sz, rot = Math.atan2(fx, fz), m = new THREE.Matrix4().makeRotationY(rot); m.setPosition(x, 34, z); v.m = m; g.m = m;
      v.box(-4, 0, -0.6, 4, 5, 0.4, "#3A3E46");
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.box(-3.6 + i * 1.85, 0.4 + j * 1.55, 0.4, -2.2 + i * 1.85, 1.6 + j * 1.55, 0.6, "#FFF8E0");
      v.m = null; g.m = null;
    }
    const lm = new THREE.Mesh(v.geometry(), mats.lit), gm = new THREE.Mesh(g.geometry(), mats.glow);
    lm.frustumCulled = false; gm.frustumCulled = false; lm.receiveShadow = q === "high";
    this.group.add(lm, gm); this.disposables.push(lm.geometry, gm.geometry);

    // ---------------- the crowd: one mesh, bouncing in the vertex shader
    const cv = new Vox(), ph: number[] = [], up: number[] = [];
    const spacing = q === "low" ? 2.0 : q === "medium" ? 1.55 : 1.25;
    const skins = ["#F2C9A0", "#E8B48A", "#C88A5A", "#8A5A3A", "#FFD8B8", "#6A4028"];
    for (let s = 0; s < 4; s++) {
      const m = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2); cv.m = m;
      for (let k = 0; k < TIERS; k++) {
        const d = TIER0 + k * TD + TD * 0.55, y = (k + 1) * TH, half = d - 1;
        for (let t = -half; t <= half; t += spacing) {
          if (s % 2 === 0 && Math.abs(t) < 6) continue;
          if (r() < 0.1) continue;
          const c0 = cv.count, jx = (r() - 0.5) * 0.3, shirt = a.crowd[Math.floor(r() * a.crowd.length)], skin = skins[Math.floor(r() * skins.length)];
          cv.box(t + jx - 0.34, y, -d - 0.22, t + jx + 0.34, y + 0.85, -d + 0.22, shirt, { ao: 0.1, skip: "ny" });
          cv.box(t + jx - 0.24, y + 0.85, -d - 0.2, t + jx + 0.24, y + 1.3, -d + 0.2, skin, { ao: 0, skip: "ny" });
          const arms = r() < 0.3;
          if (arms) { cv.box(t + jx - 0.46, y + 0.6, -d - 0.08, t + jx - 0.32, y + 1.5, -d + 0.08, skin, { ao: 0, skip: "ny" }); cv.box(t + jx + 0.32, y + 0.6, -d - 0.08, t + jx + 0.46, y + 1.5, -d + 0.08, skin, { ao: 0, skip: "ny" }); }
          if (r() < 0.08) { cv.box(t + jx - 0.05, y + 1.2, -d - 0.04, t + jx + 0.05, y + 2.3, -d + 0.04, "#6A6A72", { ao: 0, skip: "ny" }); cv.box(t + jx + 0.05, y + 1.7, -d - 0.03, t + jx + 0.95, y + 2.3, -d + 0.03, a.crowd[Math.floor(r() * a.crowd.length)], { ao: 0 }); }
          const p0 = r() * 6.283, u = arms ? 1.3 : 1;
          for (let i = c0; i < cv.count; i++) { ph.push(p0); up.push(u); }
        }
      }
    }
    cv.m = null;
    const cg = cv.geometry();
    cg.setAttribute("aPh", new THREE.Float32BufferAttribute(ph, 1)); cg.setAttribute("aUp", new THREE.Float32BufferAttribute(up, 1));
    const cm = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.crowdU = { t: { value: 0 }, cheer: { value: 0.25 } };
    const U = this.crowdU;
    cm.onBeforeCompile = (sh) => {
      sh.uniforms.uT = U.t; sh.uniforms.uCheer = U.cheer;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT; uniform float uCheer; attribute float aPh; attribute float aUp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat hop = max(0.0, sin(uT * (5.0 + aPh * 0.6) + aPh)) * (0.08 + uCheer * 0.42) * aUp;\ntransformed.y += hop;");
    };
    const crowd = new THREE.Mesh(cg, cm); crowd.frustumCulled = false;
    this.group.add(crowd); this.disposables.push(cg, cm);

    // ---------------- the LED band round the wall (a scrolling texture)
    const bc = document.createElement("canvas"); bc.width = 1024; bc.height = 32;
    const bx = bc.getContext("2d")!;
    bx.fillStyle = "#0A0A12"; bx.fillRect(0, 0, 1024, 32);
    const words = ["BLOCKSHOT LEAGUE", ...tags, a.name.toUpperCase(), "MOMOBLOBS"];
    bx.font = "900 20px monospace"; bx.textBaseline = "middle";
    let x = 8;
    for (let i = 0; x < 1024; i++) { const w = words[i % words.length], c = i % 2 ? a.accent : "#F4F4F4"; bx.fillStyle = c; bx.fillText(w, x, 17); x += bx.measureText(w).width + 28; bx.fillStyle = B.neon[i % B.neon.length]; bx.fillRect(x - 18, 12, 8, 8); }
    this.band = new THREE.CanvasTexture(bc); this.band.wrapS = THREE.RepeatWrapping; this.band.colorSpace = THREE.SRGBColorSpace; this.band.magFilter = THREE.NearestFilter;
    this.band.repeat.set(4, 1);
    const bm = new THREE.MeshBasicMaterial({ map: this.band, toneMapped: false });
    for (let s = 0; s < 4; s++) {
      const pg = new THREE.PlaneGeometry(WALL * 2 + 2, 1.55); const pm = new THREE.Mesh(pg, bm);
      const a2 = (s * Math.PI) / 2; pm.position.set(-Math.sin(a2) * (WALL - 0.02), 1.9, -Math.cos(a2) * (WALL - 0.02)); pm.rotation.y = a2;
      this.group.add(pm); this.disposables.push(pg);
    }
    this.disposables.push(bm, this.band);

    // ---------------- two giant screens over the ends
    for (const sz of [-1, 1]) {
      const c = document.createElement("canvas"); c.width = 256; c.height = 128;
      const ctx = c.getContext("2d")!;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
      const sm = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const sg = new THREE.PlaneGeometry(26, 13); const screen = new THREE.Mesh(sg, sm);
      const back = TIER0 + TIERS * TD, top = TIERS * TH;
      screen.position.set(0, top + 16, sz * (back - 1)); screen.rotation.y = sz > 0 ? Math.PI : 0;
      const fr = new Vox(); fr.box(-14, -7.4, -0.6, 14, 7.4, -0.1, "#1A1A22"); fr.box(-1, -16, -0.8, 1, -7.4, -0.2, "#3A3E46");
      const fm = new THREE.Mesh(fr.geometry(), mats.lit); fm.position.copy(screen.position); fm.rotation.y = screen.rotation.y;
      this.group.add(screen, fm); this.disposables.push(sg, sm, tex, fm.geometry);
      this.screens.push({ tex, ctx });
    }
    this.showScreen(["BLOCKSHOT", "LEAGUE"], [a.accent, "#F4F4F4"]);
  }

  /** the crowd erupts (k 0..1) for a moment */
  cheer(k: number, secs = 2.5) { this.cheerK = Math.max(this.cheerK, Math.min(1, k)); this.cheerT = Math.max(this.cheerT, secs); }
  /** write lines on the big screens (only redrawn when the text changes) */
  showScreen(lines: string[], colors: string[]) {
    const key = lines.join("|");
    if (key === this.lastScreen) return;
    this.lastScreen = key;
    for (const s of this.screens) {
      const c = s.ctx;
      c.fillStyle = "#06060C"; c.fillRect(0, 0, 256, 128);
      c.fillStyle = "rgba(255,255,255,0.04)"; for (let y = 0; y < 128; y += 4) c.fillRect(0, y, 256, 2);
      c.textAlign = "center"; c.textBaseline = "middle";
      const n = lines.length;
      lines.forEach((ln, i) => { c.font = `900 ${i === 0 && n > 1 ? 30 : n > 2 ? 22 : 34}px monospace`; c.fillStyle = colors[i % colors.length]; c.fillText(ln, 128, (128 / (n + 1)) * (i + 1)); });
      s.tex.needsUpdate = true;
    }
  }
  update(dt: number, t: number) {
    this.crowdU.t.value = t;
    if (this.cheerT > 0) this.cheerT -= dt; else this.cheerK += (0.22 - this.cheerK) * Math.min(1, dt * 0.8);
    this.crowdU.cheer.value = this.cheerK;
    this.band.offset.x = (t * 0.035) % 1;
  }
  dispose() { for (const d of this.disposables) d.dispose(); this.group.removeFromParent(); }
}
