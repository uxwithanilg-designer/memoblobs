// Cubecake Merge — each shop as a voxel diorama, built when a stage loads: the checkered floor, the back wall with its
// big window (and the world outside it: a pastel street, a beach, factory chimneys, market stalls, a neon skyline,
// snowy pines, clouds and balloons, glowing lab tanks, a sea with ships, dunes and palms, a blossom garden or space
// with donut planets), a striped awning, shelves of candy jars, hanging lamps, the counter the tray sits on, a cake
// stand, a till and the gumball machine you tap to drop candies (its crank and globe are separate so they can turn
// and bounce). Static parts are merged into one vertex-coloured mesh; the bulbs and neon glow on their own.
import * as THREE from "three";
import { Vox } from "./vox";
import type { Shop } from "./worlds";

const hashN = (a: number, b: number) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
const lighten = (hex: string, k: number) => "#" + new THREE.Color(hex).lerp(new THREE.Color(k >= 0 ? "#ffffff" : "#000000"), Math.abs(k)).getHexString();
const mixHex = (a: string, b: string, k: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const JAR = ["#ff5d8f", "#ffd21f", "#5ec8ff", "#7ae08a", "#a04bff", "#ff8a3a"];

export interface ShopScene {
  group: THREE.Group; machine: THREE.Group; globe: THREE.Mesh; crank: THREE.Mesh; mouth: THREE.Vector3;
  glows: THREE.Mesh[]; tray: THREE.Mesh; dispose: () => void;
  /** where customers stand (x per slot) and the counter's far edge */
  slotX: (k: number, of: number) => number; custZ: number; floorY: number; bossPos: THREE.Vector3;
}

export function buildShop(s: Shop, w: number, h: number, hour: number): ShopScene {
  const group = new THREE.Group();
  const v = new Vox();
  const night = s.night || hour === 2;
  const W2 = w / 2, H2 = h / 2;
  const floorY = -0.7, back = -(H2 + 3.8), side = Math.max(9, W2 + 6);
  // floor: big checker tiles
  for (let z = back; z < H2 + 6; z += 1.2) for (let x = -side; x < side; x += 1.2) {
    const k = (Math.round(x / 1.2) + Math.round(z / 1.2)) & 1;
    v.box(x, floorY - 0.2, z, x + 1.2, floorY, z + 1.2, k ? s.floor : s.floor2, { ao: 0, skip: "ny px nx pz nz" });
  }
  // back wall with a window (left, right, below, above), a skirting board and a trim line
  const winW = Math.min(7, w + 1), winY0 = 0.9, winY1 = 4.2, wallTop = 7;
  v.box(-side, floorY, back - 0.4, -winW / 2, wallTop, back, s.wall, { skip: "nz" });
  v.box(winW / 2, floorY, back - 0.4, side, wallTop, back, s.wall, { skip: "nz" });
  v.box(-winW / 2, floorY, back - 0.4, winW / 2, winY0, back, s.wall2, { skip: "nz" });
  v.box(-winW / 2, winY1, back - 0.4, winW / 2, wallTop, back, s.wall, { skip: "nz" });
  v.box(-side, floorY, back, side, floorY + 0.35, back + 0.08, s.trim, { ao: 0 });
  for (let x = -side; x < side; x += 0.8) v.box(x, 2.3, back, x + 0.4, 2.38, back + 0.05, s.trim, { ao: 0 });
  // window frame and sill
  v.box(-winW / 2 - 0.2, winY0 - 0.2, back - 0.1, winW / 2 + 0.2, winY0, back + 0.25, s.trim);
  v.box(-winW / 2 - 0.2, winY1, back - 0.1, winW / 2 + 0.2, winY1 + 0.2, back + 0.15, s.trim);
  v.box(-winW / 2 - 0.2, winY0, back - 0.1, -winW / 2, winY1, back + 0.15, s.trim);
  v.box(winW / 2, winY0, back - 0.1, winW / 2 + 0.2, winY1, back + 0.15, s.trim);
  v.box(-0.06, winY0, back - 0.1, 0.06, winY1, back + 0.05, s.trim);
  // a striped awning over the window
  for (let k = 0; k < 10; k++) {
    const x0 = -winW / 2 - 0.4 + (k * (winW + 0.8)) / 10, x1 = x0 + (winW + 0.8) / 10;
    v.rotated(0, winY1 + 0.6, back + 0.2, 0, 0.5, 0, () => v.box(x0, winY1 + 0.35, back + 0.1, x1, winY1 + 0.5, back + 1.3, s.awning[k & 1], { ao: 0 }));
  }
  // shelves with jars on both sides of the window
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -winW / 2 - 4.2 : winW / 2 + 0.8, x1 = x0 + 3.4;
    for (const y of [1.2, 2.6, 4.0]) {
      v.box(x0, y - 0.1, back, x1, y, back + 0.7, lighten(s.counter, -0.2));
      for (let j = 0; j < 4; j++) {
        const jx = x0 + 0.3 + j * 0.8, col = JAR[Math.floor(hashN(jx, y) * JAR.length)];
        v.box(jx, y, back + 0.15, jx + 0.55, y + 0.62, back + 0.6, "#dff4ff", { ao: 0.05 });
        v.box(jx + 0.05, y + 0.02, back + 0.2, jx + 0.5, y + 0.4, back + 0.55, col, { ao: 0.1 });
        v.box(jx + 0.03, y + 0.62, back + 0.13, jx + 0.52, y + 0.72, back + 0.62, s.awning[0]);
      }
    }
  }
  // side walls
  v.box(-side - 0.4, floorY, back, -side, wallTop, H2 + 6, s.wall2, { skip: "nx" });
  v.box(side, floorY, back, side + 0.4, wallTop, H2 + 6, s.wall2, { skip: "px" });
  // the counter (the tray sits on it) and its trim
  const cx0 = -W2 - 3.2, cx1 = W2 + 3.2, cz0 = -H2 - 0.8, cz1 = H2 + 0.7;
  v.box(cx0, floorY, cz0, cx1, -0.08, cz1, s.counter, { ao: 0.15 });
  v.box(cx0 - 0.12, -0.08, cz0 - 0.12, cx1 + 0.12, 0, cz1 + 0.12, s.counterTop, { ao: 0 });
  for (let x = cx0; x < cx1; x += 0.7) v.box(x + 0.1, floorY + 0.12, cz1, x + 0.45, -0.25, cz1 + 0.04, lighten(s.counter, 0.18), { ao: 0 });
  // a cake stand on the left of the tray, a till on the right behind the machine
  const lx = -W2 - 1.6;
  v.box(lx - 0.15, 0, -0.4, lx + 0.15, 0.6, -0.1, "#f4f4f4"); v.box(lx - 0.75, 0.6, -0.95, lx + 0.75, 0.7, 0.45, "#ffffff");
  v.box(lx - 0.55, 0.7, -0.75, lx + 0.55, 1.15, 0.25, s.awning[0]); v.box(lx - 0.55, 1.15, -0.75, lx + 0.55, 1.25, 0.25, "#ffffff");
  v.box(lx - 0.38, 1.25, -0.58, lx + 0.38, 1.6, 0.08, lighten(s.awning[0], 0.3)); v.box(lx - 0.08, 1.6, -0.3, lx + 0.08, 1.75, -0.18, "#e8203c");
  const tx = W2 + 1.6;
  v.box(tx - 0.5, 0, -H2 + 0.2, tx + 0.5, 0.55, -H2 + 1.0, "#5a5a6a"); v.box(tx - 0.45, 0.55, -H2 + 0.3, tx + 0.45, 0.85, -H2 + 0.7, "#8a8a9a");
  v.box(tx - 0.3, 0.6, -H2 + 0.7, tx + 0.3, 0.8, -H2 + 0.72, "#7aff9a");
  // the view outside the window
  viewProps(v, s, back, winW, night);
  // the tray: a raised frame and checker cells
  const tv = new Vox();
  tv.box(-W2 - 0.3, -0.12, -H2 - 0.3, W2 + 0.3, 0.02, H2 + 0.3, lighten(s.counter, -0.3), { ao: 0.1 });
  for (const [x0, z0, x1, z1] of [[-W2 - 0.3, -H2 - 0.3, W2 + 0.3, -H2], [-W2 - 0.3, H2, W2 + 0.3, H2 + 0.3], [-W2 - 0.3, -H2, -W2, H2], [W2, -H2, W2 + 0.3, H2]]) tv.box(x0, 0.02, z0, x1, 0.18, z1, s.trim, { ao: 0.05 });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (i + j) & 1;
    tv.box(-W2 + i + 0.03, 0.02, -H2 + j + 0.03, -W2 + i + 0.97, 0.06, -H2 + j + 0.97, k ? s.counterTop : mixHex(s.counterTop, s.awning[0], 0.22), { ao: 0, skip: "ny" });
  }
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shopMesh = new THREE.Mesh(v.geometry(), m);
  shopMesh.receiveShadow = true;
  const tray = new THREE.Mesh(tv.geometry(), m);
  tray.receiveShadow = true;
  group.add(shopMesh, tray);
  // the sky through the window
  const skyTex = gradient(s.sky[0], s.sky[1], night);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 18), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  sky.position.set(0, 3, back - 9);
  group.add(sky);
  // hanging lamps (bulbs glow)
  const glows: THREE.Mesh[] = [];
  const bulbMat = new THREE.MeshBasicMaterial({ color: night ? "#ffe8a0" : "#fff8e0" });
  for (const lxp of [-W2 - 0.5, 0, W2 + 0.5]) {
    const lv = new Vox();
    const lz = back + 1.4;
    lv.box(lxp - 0.02, 4.6, lz - 0.02, lxp + 0.02, wallTop, lz + 0.02, "#3a3a4a", { ao: 0 });
    lv.box(lxp - 0.45, 4.3, lz - 0.42, lxp + 0.45, 4.6, lz + 0.42, s.awning[0], { ao: 0.1 });
    group.add(new THREE.Mesh(lv.geometry(), m));
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), bulbMat);
    b.position.set(lxp, 4.24, lz);
    group.add(b); glows.push(b);
  }
  // the gumball machine (globe and crank turn; candies pop out of its mouth)
  const machine = new THREE.Group();
  const mv = new Vox();
  mv.box(-0.55, 0, -0.45, 0.55, 0.2, 0.45, "#3a3a4a");
  mv.box(-0.42, 0.2, -0.36, 0.42, 1.05, 0.36, "#e8455d", { ao: 0.12 });
  mv.box(-0.18, 0.4, 0.36, 0.18, 0.62, 0.42, "#3a3a4a"); // mouth
  mv.box(-0.3, 0.75, 0.36, 0.3, 0.95, 0.4, "#ffd21f"); // coin plate
  mv.box(-0.48, 1.05, -0.42, 0.48, 1.16, 0.42, "#c8c8d8");
  mv.box(-0.12, 2.06, -0.12, 0.12, 2.22, 0.12, "#e8455d");
  machine.add(new THREE.Mesh(mv.geometry(), m));
  const gv = new Vox();
  gv.box(-0.46, 1.16, -0.46, 0.46, 2.06, 0.46, "#dff4ff", { ao: 0.02 });
  for (let k = 0; k < 18; k++) { const x = (hashN(k, 1) - 0.5) * 0.7, y = 1.22 + hashN(k, 2) * 0.62, z = (hashN(k, 3) - 0.5) * 0.7; gv.box(x - 0.09, y, z - 0.09, x + 0.09, y + 0.18, z + 0.09, JAR[k % JAR.length], { ao: 0 }); }
  const globe = new THREE.Mesh(gv.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.92 }));
  machine.add(globe);
  const cv = new Vox(); cv.box(-0.05, -0.05, 0, 0.05, 0.05, 0.22, "#c8c8d8"); cv.box(-0.05, -0.05, 0.16, 0.05, 0.3, 0.22, "#c8c8d8"); cv.box(-0.08, 0.26, 0.14, 0.08, 0.38, 0.26, "#e8455d");
  const crank = new THREE.Mesh(cv.geometry(), m);
  crank.position.set(0.42, 0.65, 0.05); crank.rotation.y = Math.PI / 2;
  machine.add(crank);
  machine.position.set(W2 + 1.5, 0, H2 - 0.5);
  machine.rotation.y = -0.45;
  group.add(machine);
  const mouth = new THREE.Vector3(0, 0.5, 0.45).applyMatrix4(new THREE.Matrix4().makeRotationY(-0.45)).add(machine.position);
  const custZ = -H2 - 1.5;
  return {
    group, machine, globe, crank, mouth, glows, tray, custZ, floorY,
    slotX: (k, of) => (of <= 1 ? 0 : (k - (of - 1) / 2) * Math.min(1.9, (w + 1.2) / Math.max(1, of - 1))),
    bossPos: new THREE.Vector3(-W2 - 1.7, 0, -H2 + 0.2),
    dispose: () => { group.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh) { mm.geometry.dispose(); } }); m.dispose(); skyTex.dispose(); bulbMat.dispose(); },
  };
}

function gradient(top: string, bottom: string, night: boolean) {
  const c = document.createElement("canvas"); c.width = 4; c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, top); g.addColorStop(1, bottom);
  x.fillStyle = g; x.fillRect(0, 0, 4, 64);
  if (night) { x.fillStyle = "#ffffff"; for (let k = 0; k < 10; k++) x.fillRect(Math.floor(hashN(k, 9) * 4), Math.floor(hashN(k, 7) * 40), 1, 1); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** the world outside the window, a few metres back */
function viewProps(v: Vox, s: Shop, back: number, winW: number, night: boolean) {
  const z0 = back - 1.5, z1 = back - 6, base = 0.4;
  const span = winW + 4;
  const lit = night ? "#ffe08a" : "#bfe8ff";
  const rnd = (k: number) => hashN(k, s.id.length * 13 + 1);
  switch (s.view) {
    case "street": case "market": case "desert": case "garden": {
      // houses / stalls / dunes / blossom trees in two rows
      for (let k = 0; k < 7; k++) {
        const x = -span / 2 + (k + 0.5) * (span / 7), hh = 1.2 + rnd(k) * 2, z = z0 - (k & 1) * 1.2;
        if (s.view === "desert") { v.box(x - 1.2, base - 1, z - 0.6, x + 1.2, base + hh * 0.5, z + 0.6, k & 1 ? "#f4c080" : "#e8a860", { ao: 0.1 }); if (k % 3 === 0) { v.box(x - 0.08, base, z, x + 0.08, base + 2.2, z + 0.16, "#8a5a3a"); v.box(x - 0.7, base + 2.1, z - 0.2, x + 0.7, base + 2.3, z + 0.4, "#3a9a4a"); } continue; }
        if (s.view === "garden") { v.box(x - 0.1, base - 0.5, z, x + 0.1, base + 1.4, z + 0.2, "#6a3a2a"); v.box(x - 0.9, base + 1.2, z - 0.4, x + 0.9, base + 2.4, z + 0.6, k & 1 ? "#ffb3c8" : "#ff8fb0", { ao: 0.1 }); continue; }
        const col = ["#ffb3d1", "#bfe8ff", "#fff0a0", "#c8f4d8", "#e0c8ff"][k % 5];
        v.box(x - 0.8, base - 1, z - 0.5, x + 0.8, base + hh, z + 0.5, col, { ao: 0.1 });
        v.box(x - 0.95, base + hh, z - 0.6, x + 0.95, base + hh + 0.3, z + 0.6, s.awning[k & 1]);
        for (let wy = 0; wy < hh - 0.6; wy += 0.8) { v.box(x - 0.5, base + 0.3 + wy, z + 0.5, x - 0.15, base + 0.65 + wy, z + 0.52, lit, { ao: 0 }); v.box(x + 0.15, base + 0.3 + wy, z + 0.5, x + 0.5, base + 0.65 + wy, z + 0.52, lit, { ao: 0 }); }
      }
      break;
    }
    case "beach": case "sea": {
      v.box(-span, base - 1, z1, span, base + 0.4, z0 + 1, "#3ab8e8", { ao: 0 });
      v.box(-span, base + 0.4, z1, span, base + 0.45, z0 + 1, "#bff0ff", { ao: 0, skip: "ny" });
      if (s.view === "beach") { v.box(-span, base - 1, z0, span, base + 0.6, z0 + 1, "#ffe8b0", { ao: 0 }); for (const x of [-2.5, 2.8]) { v.box(x - 0.08, base + 0.6, z0, x + 0.08, base + 2.6, z0 + 0.16, "#a0603a"); v.box(x - 0.8, base + 2.5, z0 - 0.3, x + 0.8, base + 2.7, z0 + 0.5, "#3aae5a"); } }
      else for (const x of [-2, 2.2]) { v.box(x - 0.9, base + 0.4, z1 + 1, x + 0.9, base + 0.8, z1 + 1.6, "#6a3a2a"); v.box(x - 0.05, base + 0.8, z1 + 1.2, x + 0.05, base + 2.4, z1 + 1.3, "#5a3a2a"); v.box(x - 0.6, base + 1.2, z1 + 1.25, x + 0.6, base + 2.2, z1 + 1.3, "#fff4dc"); }
      break;
    }
    case "factory": case "lab": {
      for (let k = 0; k < 5; k++) {
        const x = -span / 2 + (k + 0.5) * (span / 5), hh = 1.5 + rnd(k) * 2.5, z = z0 - (k & 1) * 1.4;
        const col = s.view === "lab" ? "#2a4a5a" : "#8a5a3e";
        v.box(x - 0.6, base - 1, z - 0.6, x + 0.6, base + hh, z + 0.6, col, { ao: 0.1 });
        if (s.view === "lab") v.box(x - 0.4, base + 0.3, z + 0.6, x + 0.4, base + hh - 0.3, z + 0.62, ["#4ad8a0", "#7af0ff", "#ff7ad0"][k % 3], { ao: 0 });
        else { v.box(x - 0.2, base + hh, z - 0.2, x + 0.2, base + hh + 1.2, z + 0.2, "#6a4a3a"); v.box(x - 0.28, base + hh + 1.2, z - 0.28, x + 0.28, base + hh + 1.35, z + 0.28, "#ffd36f"); }
      }
      break;
    }
    case "neon": {
      for (let k = 0; k < 8; k++) {
        const x = -span / 2 + (k + 0.5) * (span / 8), hh = 2 + rnd(k) * 3.5, z = z0 - (k % 3) * 1.1;
        v.box(x - 0.55, base - 1, z - 0.5, x + 0.55, base + hh, z + 0.5, k & 1 ? "#2a1a5a" : "#1e1240", { ao: 0.05 });
        for (let wy = 0.3; wy < hh - 0.3; wy += 0.5) if (rnd(k * 10 + wy * 7) > 0.4) v.box(x - 0.35, base + wy, z + 0.5, x + 0.35, base + wy + 0.22, z + 0.52, ["#ff5fb0", "#7af6ff", "#ffe45f"][(k + Math.round(wy * 2)) % 3], { ao: 0 });
      }
      break;
    }
    case "snow": {
      v.box(-span, base - 1, z1, span, base, z0 + 1, "#ffffff", { ao: 0 });
      for (let k = 0; k < 7; k++) {
        const x = -span / 2 + (k + 0.5) * (span / 7), z = z0 - (k & 1) * 1.3, hh = 1.6 + rnd(k) * 1.6;
        for (let t = 0; t < 3; t++) { const ww = (3 - t) * 0.42; v.box(x - ww, base + t * hh * 0.3, z - ww * 0.6, x + ww, base + (t + 1) * hh * 0.3, z + ww * 0.6, t === 2 ? "#ffffff" : "#2f8f6b", { ao: 0.1 }); }
      }
      break;
    }
    case "clouds": {
      for (let k = 0; k < 9; k++) { const x = -span / 2 + rnd(k) * span, y = base + rnd(k + 30) * 2.6, z = z0 - rnd(k + 60) * 3; v.box(x - 0.9, y, z - 0.4, x + 0.9, y + 0.5, z + 0.4, "#ffffff", { ao: 0 }); v.box(x - 0.5, y + 0.4, z - 0.3, x + 0.6, y + 0.8, z + 0.3, "#ffffff", { ao: 0 }); }
      for (let k = 0; k < 3; k++) { const x = -2.5 + k * 2.4, y = base + 1.6 + k * 0.4; v.box(x - 0.4, y, z1 + 2, x + 0.4, y + 0.8, z1 + 2.6, JAR[k], { ao: 0.1 }); v.box(x - 0.15, y - 0.4, z1 + 2.2, x + 0.15, y - 0.2, z1 + 2.4, "#a0603a"); }
      break;
    }
    case "space": {
      for (let k = 0; k < 3; k++) { const x = -3 + k * 3, y = base + 1 + rnd(k) * 2, r = 0.6 + rnd(k + 5) * 0.8; v.box(x - r, y - r, z1 - r, x + r, y + r, z1 + r, ["#ff8fd0", "#7ad0ff", "#ffd36f"][k], { ao: 0.2 }); }
      v.box(-span, base - 1, z0 - 0.5, span, base + 0.3, z0 + 0.5, "#8a7ab0", { ao: 0.1 });
      break;
    }
  }
}
