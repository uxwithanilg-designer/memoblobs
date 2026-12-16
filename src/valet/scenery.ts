// Valet Vendetta: the world beyond the streets, the backdrop of every district. A painted sky dome (zenith to horizon),
// stars that slowly turn, the moon or a low sun with a wide glow, soft clouds lit from below, three rings of distant
// scenery that always sit on the horizon (the city carrying on, then the district's own skyline — towers, rolling hills
// with lit houses, desert mesas, snowy peaks, harbour cranes, pagodas and casino spires, a runway's hangars, smoking
// stacks — then a far ridge), the sea with a moonlit path at the bay and the docks, the city glittering far below the
// roof decks, northern lights over Frostpeak and the runway's chasing approach lights at the jetport.
import * as THREE from "three";
import type { CityMap } from "./city";
import type { Far, Land } from "./data";
import { glowTex, prng, puffTex, skyTex, starsGeo } from "./kit";

export interface Scenery { group: THREE.Group; keyDir: THREE.Vector3; update(dt: number, t: number, cam: THREE.Camera): void; dispose(): void }

const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** a ring of distant scenery (1024 × 256, tiles sideways): silhouettes in `col`, lit windows in `wins` */
function farTex(kind: Far | "city" | "ridge", col: string, wins: string[], neon: string[], seed: number, tall: number, snow: string): THREE.CanvasTexture {
  const W = 1024, H = 256, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!, r = prng(seed);
  g.clearRect(0, 0, W, H);
  const win = (x: number, y: number, w: number, h: number, p: number) => { for (let wy = y + 5; wy < y + h - 3; wy += 8) for (let wx = x + 3; wx < x + w - 4; wx += 6) if (r() < p) { g.fillStyle = wins[Math.floor(r() * wins.length)]; g.globalAlpha = 0.5 + r() * 0.5; g.fillRect(wx, wy, 2.5, 3.5); g.globalAlpha = 1; } };
  const ridge = (base: number, amp: number, f1: number, f2: number, fill: string) => {
    g.fillStyle = fill; g.beginPath(); g.moveTo(0, H);
    const p1 = r() * 6, p2 = r() * 6;
    for (let x = 0; x <= W; x += 4) { const t = (x / W) * Math.PI * 2; g.lineTo(x, base - amp * (0.55 * Math.sin(t * f1 + p1) + 0.35 * Math.sin(t * f2 + p2) + 0.1 * Math.sin(t * 23 + p1))); }
    g.lineTo(W, H); g.closePath(); g.fill();
  };
  switch (kind) {
    case "city": case "skyline": case "towers": {
      let x = 0;
      while (x < W) {
        const w = 22 + r() * 56, h = 30 + r() * 190 * tall, y = H - h;
        g.fillStyle = col;
        if (kind === "towers" && r() < 0.4) {
          // a pagoda: stacked tiers with upturned eaves / or a spire with a neon crown
          const tiers = 3 + Math.floor(r() * 4), tw = w * 0.9;
          for (let k = 0; k < tiers; k++) { const yy = H - (k + 1) * (h / tiers), ww = tw * (1 - k * 0.12); g.fillRect(x + (w - ww) / 2, yy, ww, h / tiers); g.beginPath(); g.moveTo(x + (w - ww) / 2 - 6, yy + 4); g.quadraticCurveTo(x + w / 2, yy - 8, x + (w + ww) / 2 + 6, yy + 4); g.fill(); }
          g.fillStyle = neon[Math.floor(r() * neon.length)]; g.globalAlpha = 0.8; g.fillRect(x + w / 2 - 1, H - h - 14, 2, 14); g.globalAlpha = 1;
        } else {
          g.fillRect(x, y, w, h);
          if (r() < 0.35) { g.fillRect(x + w * 0.2, y - h * 0.12, w * 0.6, h * 0.12); }
          if (r() < 0.3) { g.fillRect(x + w / 2 - 1.5, y - 24, 3, 24); g.fillStyle = "#FF3A3A"; g.fillRect(x + w / 2 - 2, y - 27, 4, 4); }
          if (kind !== "city" && r() < 0.25) { g.fillStyle = neon[Math.floor(r() * neon.length)]; g.globalAlpha = 0.75; g.fillRect(x + 2, y + 6, w - 4, 3); g.globalAlpha = 1; }
          win(x, y, w, h, 0.3);
        }
        x += w + r() * 5;
      }
      break;
    }
    case "hills": case "pines": {
      ridge(170, 60, 2, 5, col);
      // little houses with lit windows and round trees along the slopes
      for (let k = 0; k < 70; k++) {
        const x = r() * W, t = (x / W) * Math.PI * 2, y = 200 + Math.sin(t * 3 + 1) * 10 + r() * 30;
        g.fillStyle = col;
        if (kind === "pines" || r() < 0.5) { const s = 8 + r() * 14; g.beginPath(); g.moveTo(x, y - s * 2.2); g.lineTo(x + s * 0.6, y); g.lineTo(x - s * 0.6, y); g.fill(); }
        else { g.fillRect(x, y - 10, 16, 10); g.beginPath(); g.moveTo(x - 2, y - 10); g.lineTo(x + 8, y - 17); g.lineTo(x + 18, y - 10); g.fill(); g.fillStyle = wins[k % wins.length]; g.fillRect(x + 4, y - 7, 3, 3); if (r() < 0.6) g.fillRect(x + 10, y - 7, 3, 3); }
      }
      break;
    }
    case "mesas": {
      g.fillStyle = col;
      let x = -40;
      while (x < W) { const w = 60 + r() * 160, h = 40 + r() * 90, sl = 10 + r() * 20; g.beginPath(); g.moveTo(x, H); g.lineTo(x + sl, H - h); g.lineTo(x + w - sl, H - h); g.lineTo(x + w, H); g.fill(); x += w + r() * 80; }
      for (let k = 0; k < 24; k++) { const cx = r() * W, h = 20 + r() * 30, y = H - 4; g.fillRect(cx - 2, y - h, 4, h); g.fillRect(cx - 9, y - h * 0.65, 3, h * 0.3); g.fillRect(cx - 9, y - h * 0.65, 8, 3); g.fillRect(cx + 6, y - h * 0.8, 3, h * 0.35); g.fillRect(cx + 2, y - h * 0.5, 7, 3); }
      break;
    }
    case "peaks": case "ridge": {
      // jagged mountains; the nearer ridge gets snow caps
      g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
      let x = 0, y = 150; const pts: [number, number][] = [];
      while (x <= W) { y = Math.max(40, Math.min(220, y + (r() - 0.5) * 70)); pts.push([x, y]); x += 18 + r() * 30; }
      for (const [px, py] of pts) g.lineTo(px, py); g.lineTo(W, pts[pts.length - 1][1]); g.lineTo(W, H); g.closePath(); g.fill();
      if (kind === "peaks") { g.fillStyle = snow; for (let k = 1; k < pts.length - 1; k++) { const [px, py] = pts[k]; if (py < pts[k - 1][1] && py < pts[k + 1][1] && py < 140) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + 18, py + 26); g.lineTo(px + 6, py + 20); g.lineTo(px - 4, py + 28); g.lineTo(px - 16, py + 24); g.closePath(); g.fill(); } } }
      break;
    }
    case "cranes": case "sea": {
      // a far shore: warehouse roofs, harbour cranes and a moored ship (or islands and a lighthouse at the bay)
      g.fillStyle = col;
      if (kind === "sea") { ridge(225, 25, 3, 7, col); g.fillRect(700, 150, 10, 80); g.fillStyle = "#FFF2C0"; g.fillRect(698, 144, 14, 8); }
      else {
        let x = 0; while (x < W) { const w = 40 + r() * 80, h = 18 + r() * 30; g.fillRect(x, H - h, w, h); x += w + 4; }
        for (let k = 0; k < 7; k++) { const cx = 60 + k * 140 + r() * 40, h = 110 + r() * 50; g.fillRect(cx, H - h, 5, h); g.fillRect(cx + 26, H - h, 5, h); g.fillRect(cx - 40, H - h - 6, 120, 6); g.fillRect(cx - 4, H - h + 20, 40, 4); g.fillStyle = "#FF3A3A"; g.fillRect(cx + 78, H - h - 9, 4, 4); g.fillStyle = col; }
        g.fillRect(380, H - 46, 240, 24); g.fillRect(560, H - 70, 40, 26); for (let k = 0; k < 8; k++) { g.fillStyle = ["#C83A2A", "#3A7AC8", "#E8A83A", "#3AA85A"][k % 4]; g.globalAlpha = 0.5; g.fillRect(400 + k * 18, H - 56, 16, 10); g.globalAlpha = 1; } g.fillStyle = col;
      }
      win(380, H - 70, 240, 50, 0.15);
      break;
    }
    case "runway": {
      g.fillStyle = col;
      for (let k = 0; k < 6; k++) { const x = k * 175 + r() * 40, w = 110, h = 34; g.beginPath(); g.moveTo(x, H); g.lineTo(x, H - h); g.quadraticCurveTo(x + w / 2, H - h - 22, x + w, H - h); g.lineTo(x + w, H); g.fill(); }
      g.fillRect(500, H - 120, 14, 120); g.fillRect(488, H - 138, 38, 20); g.fillStyle = "#9AE8FF"; g.globalAlpha = 0.7; g.fillRect(490, H - 134, 34, 8); g.globalAlpha = 1;
      g.fillStyle = col; g.beginPath(); g.moveTo(760, H - 90); g.lineTo(840, H - 96); g.lineTo(860, H - 104); g.lineTo(840, H - 90); g.lineTo(790, H - 84); g.closePath(); g.fill(); g.fillRect(800, H - 100, 10, 16);
      break;
    }
    case "stacks": {
      g.fillStyle = col;
      let x = 0; while (x < W) { const w = 50 + r() * 90, h = 24 + r() * 50; g.fillRect(x, H - h, w, h); for (let k = 0; k < w / 14; k++) { g.beginPath(); g.moveTo(x + k * 14, H - h); g.lineTo(x + k * 14 + 7, H - h - 8); g.lineTo(x + k * 14 + 14, H - h); g.fill(); } x += w + 6; }
      for (let k = 0; k < 10; k++) { const cx = r() * W, h = 90 + r() * 120, w = 8 + r() * 8; g.fillStyle = col; g.fillRect(cx, H - h, w, h); g.fillStyle = "#FF6A2A"; g.globalAlpha = 0.6; g.fillRect(cx, H - h, w, 3); g.globalAlpha = 1; }
      win(0, H - 60, W, 50, 0.08);
      break;
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function buildScenery(land: Land, map: CityMap, lite: boolean): Scenery {
  const group = new THREE.Group(), disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  // ---------------------------------------------------------------- the sky dome
  const skyG = keep(new THREE.SphereGeometry(900, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const sky = new THREE.Mesh(skyG, keep(new THREE.MeshBasicMaterial({ map: skyTex(land.sky[0], land.sky[1], land.sky[2]), side: THREE.BackSide, fog: false, depthWrite: false })));
  sky.renderOrder = -10; group.add(sky);
  // ---------------------------------------------------------------- moon or sun
  const az = 0.9 + (land.id.length % 3) * 0.6, el = Math.max(0.035, land.discY) * Math.PI * 0.55;
  const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const keyDir = new THREE.Vector3(dir.x, Math.max(0.55, dir.y + 0.4), dir.z).normalize();
  const discC = document.createElement("canvas"); discC.width = discC.height = 128;
  { const g = discC.getContext("2d")!, sun = land.disc === "sun"; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62); gr.addColorStop(0, "#FFFFFF"); gr.addColorStop(sun ? 0.7 : 0.85, land.discCol); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); if (!sun) { const r = prng(9); for (let k = 0; k < 9; k++) { g.fillStyle = "rgba(120,120,150,.18)"; g.beginPath(); g.arc(30 + r() * 68, 30 + r() * 68, 4 + r() * 10, 0, 7); g.fill(); } } }
  const discT = keep(new THREE.CanvasTexture(discC)); discT.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: discT, fog: false, depthWrite: false, transparent: true })));
  const sunny = land.disc === "sun", dsz = sunny ? 120 : 64; disc.scale.set(dsz, dsz, 1); disc.renderOrder = -8;
  const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex(), color: land.discCol, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: sunny ? 0.85 : 0.45 })));
  const hsz = sunny ? 620 : 300; halo.scale.set(hsz, hsz * (sunny ? 0.6 : 1), 1); halo.renderOrder = -8;
  group.add(halo, disc);
  // ---------------------------------------------------------------- stars
  let stars: THREE.Points | null = null;
  if (land.stars > 0.04) {
    stars = new THREE.Points(keep(starsGeo(lite ? 700 : 1500, 31)), keep(new THREE.PointsMaterial({ size: lite ? 1.6 : 2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: Math.min(1, land.stars * 1.1), fog: false, depthWrite: false })));
    stars.renderOrder = -9; group.add(stars);
  }
  // ---------------------------------------------------------------- clouds lit from below (dusk and dawn districts glow, night ones are faint)
  const clouds: THREE.Sprite[] = [];
  { const r = prng(land.id.length * 7 + 3), n = lite ? 8 : 16, col = land.night ? mix(land.sky[1], land.fog, 0.4) : mix(land.sky[2], "#FFFFFF", 0.25);
    const cm = keep(new THREE.SpriteMaterial({ map: puffTex(), color: col, fog: false, depthWrite: false, transparent: true, opacity: land.night ? 0.22 : 0.5 }));
    for (let k = 0; k < n; k++) { const s = new THREE.Sprite(cm), a = r() * Math.PI * 2, e = 0.12 + r() * 0.3; s.position.set(Math.cos(a) * 700 * Math.cos(e), Math.sin(e) * 700, Math.sin(a) * 700 * Math.cos(e)); const w = 160 + r() * 220; s.scale.set(w, w * 0.32, 1); s.renderOrder = -8; clouds.push(s); group.add(s); } }
  // ---------------------------------------------------------------- the rings of distant scenery
  const rings: THREE.Mesh[] = [];
  const darkWall = mix(land.walls[0], "#0A0A14", land.night ? 0.75 : 0.45);
  const layers: { kind: Far | "city" | "ridge"; r: number; h: number; t: number; rep: number; y: number }[] = [
    { kind: "ridge", r: 820, h: 240, t: 0.82, rep: 3, y: -10 },
    { kind: land.far, r: 680, h: land.far === "skyline" || land.far === "towers" ? 300 : 200, t: 0.62, rep: 4, y: -6 },
    { kind: "city", r: 540, h: 70 + land.tall[1] * 2.6, t: 0.4, rep: 6, y: -4 },
  ];
  if (land.id === "roof") layers.pop();
  layers.forEach((L, k) => {
    const col = mix(darkWall, land.fog, L.t), snow = mix("#FFFFFF", land.fog, 0.35);
    const tex = keep(farTex(L.kind, col, land.wins, land.neon, 100 + k * 17 + land.id.length, Math.min(1, land.tall[1] / 40 + 0.25), snow)); tex.repeat.set(L.rep, 1);
    const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(L.r, L.r, L.h, 64, 1, true)), keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })));
    m.position.y = L.h / 2 + L.y; m.renderOrder = -7 + k; rings.push(m); group.add(m);
  });
  // a soft haze band where the land meets the sky
  { const c = document.createElement("canvas"); c.width = 4; c.height = 64; const g = c.getContext("2d")!; const gr = g.createLinearGradient(0, 0, 0, 64); const fc = new THREE.Color(land.fog); const rgb = `${Math.round(fc.r * 255)},${Math.round(fc.g * 255)},${Math.round(fc.b * 255)}`; gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.7, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},.9)`); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    const t = keep(new THREE.CanvasTexture(c)); const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(500, 500, 90, 48, 1, true)), keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }))); m.position.y = 40; m.renderOrder = -4; rings.push(m); group.add(m); }
  // ---------------------------------------------------------------- the sea (bay, docks)
  const cx = (map.x0 + map.x1) / 2, cz = (map.z0 + map.z1) / 2;
  let water: THREE.Mesh | null = null, waterTex: THREE.CanvasTexture | null = null, moonPath: THREE.Mesh | null = null;
  if (map.openSide === 2) {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!; const base = new THREE.Color(land.fog).multiplyScalar(0.45);
    g.fillStyle = `#${base.getHexString()}`; g.fillRect(0, 0, 256, 256); const r = prng(4);
    for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.08})`; g.fillRect(r() * 256, r() * 256, 8 + r() * 30, 1.5); }
    waterTex = keep(new THREE.CanvasTexture(c)); waterTex.colorSpace = THREE.SRGBColorSpace; waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping; waterTex.repeat.set(40, 20);
    water = new THREE.Mesh(keep(new THREE.PlaneGeometry(2400, 1200)), keep(new THREE.MeshStandardMaterial({ map: waterTex, roughness: 0.2, metalness: 0.5, color: "#FFFFFF" })));
    water.rotation.x = -Math.PI / 2; water.position.set(cx, -1.4, map.z1 + 600 + 2); group.add(water);
    const quay = new THREE.Mesh(keep(new THREE.BoxGeometry(map.x1 - map.x0 + 2 * 44, 2, 1)), keep(new THREE.MeshStandardMaterial({ color: land.curb, roughness: 0.9 }))); quay.position.set(cx, -0.9, map.z1 + 2.5); group.add(quay);
    // the moon (or sun) path glittering on the water
    const pc = document.createElement("canvas"); pc.width = 64; pc.height = 256; const pg = pc.getContext("2d")!; const pr = prng(8);
    for (let k = 0; k < 220; k++) { const y = pr() * 256, w = (8 + pr() * 40) * (0.3 + y / 256); pg.fillStyle = `rgba(255,255,255,${0.1 + pr() * 0.5})`; pg.fillRect(32 - w / 2 + (pr() - 0.5) * 20 * (y / 256), y, w, 1.5); }
    const pt = keep(new THREE.CanvasTexture(pc));
    moonPath = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 700)), keep(new THREE.MeshBasicMaterial({ map: pt, color: land.discCol, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.7 })));
    moonPath.rotation.x = -Math.PI / 2; moonPath.position.set(cx, -1.3, map.z1 + 380); group.add(moonPath);
  }
  // ---------------------------------------------------------------- the roof decks: the tower under the deck, the city far below and its neighbours
  let below: THREE.Mesh | null = null;
  if (map.openSide === 4) {
    const w = map.x1 - map.x0 + 6, d = map.z1 - map.z0 + 6;
    const base = new THREE.Mesh(keep(new THREE.BoxGeometry(w, 120, d)), keep(new THREE.MeshStandardMaterial({ color: mix(land.walls[0], "#000000", 0.4), roughness: 0.8 }))); base.position.set(cx, -60.2, cz); group.add(base);
    const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d")!; const r = prng(12);
    g.fillStyle = "#05060E"; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = "rgba(255,190,110,.55)"; g.lineWidth = 2; for (let k = 0; k < 512; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); }
    for (let k = 0; k < 2600; k++) { g.fillStyle = land.wins[k % land.wins.length]; g.globalAlpha = 0.3 + r() * 0.7; g.fillRect(r() * 512, r() * 512, 1.5, 1.5); } g.globalAlpha = 1;
    for (let k = 0; k < 40; k++) { g.fillStyle = land.neon[k % land.neon.length]; g.globalAlpha = 0.6; g.fillRect(r() * 512, r() * 512, 3, 3); } g.globalAlpha = 1;
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 8);
    below = new THREE.Mesh(keep(new THREE.PlaneGeometry(3000, 3000)), keep(new THREE.MeshBasicMaterial({ map: t, fog: false })));
    below.rotation.x = -Math.PI / 2; below.position.set(cx, -140, cz); group.add(below);
    // neighbouring towers rising out of the glow, some taller than the deck
    const r2 = prng(77), n = lite ? 30 : 60, geo = keep(new THREE.BoxGeometry(1, 1, 1));
    const mat = keep(new THREE.MeshStandardMaterial({ color: mix(land.walls[1], "#000000", 0.5), roughness: 0.6, emissive: new THREE.Color(land.wins[0]), emissiveIntensity: 0.06 }));
    const im = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4();
    for (let k = 0; k < n; k++) {
      const a = r2() * Math.PI * 2, rad = Math.max(w, d) * 0.7 + 30 + r2() * 260, tw = 14 + r2() * 26, h = 90 + r2() * 190;
      M.compose(new THREE.Vector3(cx + Math.cos(a) * rad, -140 + h / 2, cz + Math.sin(a) * rad), new THREE.Quaternion(), new THREE.Vector3(tw, h, tw)); im.setMatrixAt(k, M);
    }
    group.add(im); disposables.push(im);
  }
  // ---------------------------------------------------------------- northern lights over the snow
  let aurora: THREE.Mesh | null = null; const auroraU = { uT: { value: 0 } };
  if (land.id === "snow") {
    const geo = keep(new THREE.PlaneGeometry(1, 1, 60, 1));
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, a = -0.9 + u * 1.8; p.setXYZ(i, Math.sin(a) * 640, 150 + v * 170 + Math.sin(u * 9) * 18, Math.cos(a) * 640); }
    const mat = keep(new THREE.ShaderMaterial({ uniforms: auroraU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }", fragmentShader: "uniform float uT; varying vec2 vU; void main(){ float w = sin(vU.x*24.0 + uT*0.7)*0.5+0.5; float b = sin(vU.x*61.0 - uT*1.3)*0.5+0.5; float a = smoothstep(0.0,0.25,vU.y)*(1.0-vU.y)*(0.35+0.65*w)*(0.6+0.4*b); vec3 c = mix(vec3(0.2,1.0,0.6), vec3(0.6,0.3,1.0), vU.y); gl_FragColor = vec4(c*a*0.55, 1.0); }" }));
    aurora = new THREE.Mesh(geo, mat); aurora.renderOrder = -8; aurora.frustumCulled = false; group.add(aurora);
  }
  // ---------------------------------------------------------------- the runway's chasing approach lights
  let runway: THREE.Points | null = null; let runCol: Float32Array | null = null;
  if (land.id === "jet") {
    const n = 2 * 60, p = new Float32Array(n * 3); runCol = new Float32Array(n * 3);
    for (let k = 0; k < 60; k++) for (let s = 0; s < 2; s++) { const i = k * 2 + s; p[i * 3] = cx + (s ? 22 : -22); p[i * 3 + 1] = 0.4; p[i * 3 + 2] = map.oz0 - 30 - k * 12; }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(runCol, 3));
    runway = new THREE.Points(g, keep(new THREE.PointsMaterial({ size: 9, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: glowTex(), fog: false })));
    runway.frustumCulled = false; group.add(runway);
  }

  const tmp = new THREE.Vector3();
  return {
    group, keyDir,
    update(dt, t, cam) {
      const p = cam.position;
      sky.position.set(p.x, 0, p.z);
      tmp.copy(dir).multiplyScalar(820).add(sky.position); disc.position.copy(tmp); halo.position.copy(tmp);
      if (stars) { stars.position.set(p.x, 0, p.z); stars.rotation.y = t * 0.004; }
      for (const r of rings) { r.position.x = p.x; r.position.z = p.z; }
      for (let k = 0; k < clouds.length; k++) { const c = clouds[k]; const a = Math.atan2(c.position.z - p.z, c.position.x - p.x) + dt * 0.004; const rr = Math.hypot(c.position.x - p.x, c.position.z - p.z) || 700; c.position.x = p.x + Math.cos(a) * rr; c.position.z = p.z + Math.sin(a) * rr; }
      if (water && waterTex) { waterTex.offset.x = t * 0.004; waterTex.offset.y = t * 0.01; }
      if (moonPath) moonPath.position.x = p.x + dir.x * 120;
      if (aurora) { aurora.position.set(p.x, 0, p.z); auroraU.uT.value = t; }
      if (below) { below.position.x = p.x * 0.7 + cx * 0.3; below.position.z = p.z * 0.7 + cz * 0.3; }
      if (runway && runCol) { const head = (t * 30) % 60; for (let k = 0; k < 60; k++) { const on = Math.abs(k - head) < 1.5 ? 1 : 0.2; for (let s = 0; s < 2; s++) { const i = (k * 2 + s) * 3; runCol[i] = on; runCol[i + 1] = on * 0.95; runCol[i + 2] = on * (on > 0.5 ? 1 : 0.6); } } runway.geometry.attributes.color.needsUpdate = true; }
    },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
