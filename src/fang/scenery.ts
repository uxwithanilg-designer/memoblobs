// Sunfang Run: the world around the path — the part you look at most. A painted sky dome; the sun with a wide warm halo
// (or a giant cratered moon over the necropolis); stars, a rippling aurora over the frost and lightning forks with a
// sky flash in the storm; three rings of horizon silhouettes (peaks, jungle hills, ice peaks, pyramids, volcanoes,
// pagodas, crypt spires, crystal cliffs, a sky citadel, cherry hills, sunken ruins, ziggurats) fading into the haze;
// the world far below the cliff path (a sunrise sea of clouds with billowing puffs, a jungle canopy of 3D tree crowns,
// dunes, a lava lake, a pink lagoon, an icy chasm, a crystal glow, storm clouds, valley meadows, a deep ocean, a sea of
// light); rock spires rising out of the void beside the path, crowned with ruins, forests, snow, ember cracks, crypts,
// crystals, towers or coral, some pouring waterfalls; floating islands drifting in the sky; light shafts underwater and
// in the jungle; clouds drifting overhead. Everything is world-anchored or rides with the camera, made once, pooled.
import * as THREE from "three";
import type { WorldDef } from "./data";
import type { Course } from "./track";
import { belowTex, blob, box, cloudTex, cone, cyl, glowTex, horizonTex, merge, prng, rbox, shade, skyTex, sphere, starsGeo } from "./kit";

export interface Scenery {
  group: THREE.Group; keyDir: THREE.Vector3; flash: number;
  update(dt: number, t: number, cam: THREE.Camera, floorY: number): void; setNight(k: number): void; dispose(): void;
}
const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
const hash = (i: number, j: number, k: number) => { let h = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

type CapKind = "ruin" | "forest" | "snow" | "ember" | "crypt" | "crystal" | "tower" | "coral" | "gold";
const CAP: Record<string, CapKind> = { summit: "ruin", jungle: "forest", frost: "snow", dunes: "ruin", caldera: "ember", lagoon: "ruin", necro: "crypt", crystal: "crystal", storm: "tower", blossom: "forest", atlantis: "coral", sun: "gold" };

/** a rock spire whose top sits at y = 0 and goes down `h` metres, crowned for its world; glowing bits apart */
function spireGeo(w: WorldDef, h: number, seed: number, lite: boolean): { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const r = prng(seed), P = w.path, rock = shade(P.trim, 1.0), rock2 = shade(P.trim, 0.78), seg = lite ? 6 : 8;
  const S: THREE.BufferGeometry[] = [], G: THREE.BufferGeometry[] = [];
  // the column: three kinked, tapering sections and a few ledges
  const R = 7 + r() * 4;
  S.push(cyl(R, R * 0.92, 4, seg, P.base, 0, -2, 0), cyl(R * 0.98, R * 0.75, h * 0.3, seg, rock, r() - 0.5, -4 - h * 0.15, r() - 0.5), cyl(R * 0.75, R * 0.55, h * 0.35, seg, rock2, (r() - 0.5) * 2, -4 - h * 0.475, (r() - 0.5) * 2), cyl(R * 0.55, R * 0.3, h * 0.35, seg, shade(rock2, 0.85), (r() - 0.5) * 3, -4 - h * 0.825, (r() - 0.5) * 3));
  for (let k = 0; k < 4; k++) { const a = r() * 6.28, y = -8 - r() * h * 0.5; S.push(rbox(4 + r() * 3, 1.4, 3 + r() * 2, 0.4, rock, Math.cos(a) * R * 0.85, y, Math.sin(a) * R * 0.85, 0, a, 0)); }
  const cap = CAP[w.id] ?? "ruin", leaf = w.id === "blossom" ? "#FFB8D2" : w.id === "jungle" ? "#3E8E3A" : "#5E8E3E";
  switch (cap) {
    case "ruin": case "gold": {
      const c = cap === "gold" ? "#E8C26A" : P.base;
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, hh = 4 + r() * 5; S.push(cyl(0.7, 0.8, hh, seg, c, Math.cos(a) * R * 0.6, hh / 2, Math.sin(a) * R * 0.6)); }
      S.push(rbox(R * 1.1, 1.0, 2, 0.2, P.trim, 0, 8, 0), cone(R * 0.45, 4, 4, cap === "gold" ? "#FFD23A" : P.accent, 0, 3, 0, 0, Math.PI / 4, 0));
      if (w.id === "summit") S.push(blob(2.4, P.moss, R * 0.5, 0.6, R * 0.3, 1.3, 0.4, 1, 0));
      G.push(sphere(0.6, P.accent, 0, 5.4, 0));
      break;
    }
    case "forest": for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = r() * R * 0.7, hh = 3 + r() * 4; S.push(cyl(0.3, 0.45, hh, 5, "#5A3A2A", Math.cos(a) * d, hh / 2, Math.sin(a) * d), blob(2 + r() * 1.5, k % 2 ? leaf : shade(leaf, 1.15), Math.cos(a) * d, hh + 1, Math.sin(a) * d, 1, 0.8, 1, 1)); } break;
    case "snow": S.push(cone(R * 0.9, 3.5, seg, "#F4F8FF", 0, 1.2, 0)); for (let k = 0; k < 4; k++) { const a = r() * 6.28; S.push(cone(1.6, 6 + r() * 4, 6, "#2E5E4A", Math.cos(a) * R * 0.5, 4, Math.sin(a) * R * 0.5), cone(1.0, 2.5, 6, "#F4F8FF", Math.cos(a) * R * 0.5, 6.5, Math.sin(a) * R * 0.5)); } G.push(cone(0.8, 5, 6, "#9AE8FF", R * 0.3, 2.5, -R * 0.3)); break;
    case "ember": for (let k = 0; k < 6; k++) { const a = r() * 6.28; S.push(cone(1.2, 4 + r() * 5, 5, "#2A2228", Math.cos(a) * R * 0.6, 2.5, Math.sin(a) * R * 0.6)); } for (let k = 0; k < 5; k++) { const a = r() * 6.28; G.push(box(0.4, h * 0.4, 0.2, "#FF6A1A", Math.cos(a) * R * 0.8, -h * 0.2, Math.sin(a) * R * 0.8, 0, -a, 0)); } break;
    case "crypt": S.push(rbox(5, 4, 4, 0.1, shade(P.base, 0.9), 0, 2, 0), cone(3.6, 2.4, 4, P.trim, 0, 5.2, 0, 0, Math.PI / 4, 0), cyl(0.3, 0.5, 6, 5, "#3A2E2A", R * 0.5, 3, R * 0.3)); G.push(box(1.2, 1.6, 0.1, P.accent, 0, 1.6, 2.06)); break;
    case "crystal": for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = r() * R * 0.6, hh = 4 + r() * 9; G.push(cyl(0.9, 1.1, hh, 6, k % 2 ? P.accent : P.moss, Math.cos(a) * d, hh / 2, Math.sin(a) * d, (r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5), cone(0.9, 2, 6, "#FFFFFF", Math.cos(a) * d, hh + 1, Math.sin(a) * d)); } break;
    case "tower": S.push(cyl(2.4, 2.8, 14, seg, P.base, 0, 7, 0), cone(3.2, 5, seg, P.trim, 0, 16.5, 0), rbox(R * 1.2, 1.2, 1.2, 0.1, P.trim, 0, 1, R * 0.4)); G.push(box(0.8, 1.4, 0.1, "#FFD27A", 0, 10, 2.5), box(0.8, 1.4, 0.1, "#FFD27A", 0, 5, 2.62)); break;
    case "coral": for (let k = 0; k < 6; k++) { const a = r() * 6.28, d = r() * R * 0.6, hh = 2 + r() * 5, c = ["#FF7A8A", "#FFB03A", "#B07AFF"][k % 3]; S.push(cyl(0.5, 0.8, hh, 6, c, Math.cos(a) * d, hh / 2, Math.sin(a) * d)); G.push(sphere(0.8, shade(c, 1.3), Math.cos(a) * d, hh, Math.sin(a) * d)); } break;
  }
  return { solid: merge(S), glow: G.length ? merge(G) : merge([box(0.01, 0.01, 0.01, "#000", 0, -999, 0)]) };
}
/** a floating island: an upside-down cone of rock with grass, a tree and a ruin on top */
function islandGeo(w: WorldDef, lite: boolean) {
  const P = w.path, leaf = w.id === "blossom" ? "#FFB8D2" : w.id === "sun" || w.id === "dunes" ? P.base : "#5E9E3E", seg = lite ? 7 : 10;
  return merge([
    cone(9, 18, seg, shade(P.trim, 0.9), 0, -9, 0, Math.PI, 0, 0), cone(5, 10, seg, shade(P.trim, 0.7), 1, -18, 0.5, Math.PI, 0, 0),
    cyl(9.4, 9, 1.4, seg, leaf, 0, 0.2, 0), cyl(0.5, 0.7, 5, 6, "#5A3A2A", 3, 2.5, 1), blob(3, leaf === P.base ? "#7AAE4A" : leaf, 3, 6, 1, 1, 0.8, 1, 1),
    rbox(3, 4, 3, 0.2, P.base, -3, 2, -2), cone(2.4, 2.5, 4, P.trim, -3, 5.2, -2, 0, Math.PI / 4, 0),
  ]);
}
/** a rippling aurora curtain (frost) */
function auroraMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: "uniform float uT; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; p.z += sin(p.x*0.004+uT*0.3)*120.0 + sin(p.x*0.011-uT*0.5)*40.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }",
    fragmentShader: "uniform float uT; uniform float uK; varying vec2 vUv; void main(){ float band = smoothstep(0.0,0.25,vUv.y)*smoothstep(1.0,0.35,vUv.y); float rip = 0.55+0.45*sin(vUv.x*60.0+uT*1.7)*sin(vUv.x*23.0-uT*0.9); vec3 c = mix(vec3(0.2,1.0,0.6), vec3(0.7,0.3,1.0), vUv.y); gl_FragColor = vec4(c, band*rip*0.55*uK); }",
  });
}

export function buildScenery(w: WorldDef, course: Course, lite: boolean, onThunder: () => void): Scenery {
  const group = new THREE.Group(), kept: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { kept.push(x); return x; };
  const sky0 = new THREE.Color(1, 1, 1);
  // ---------------------------------------------------------------- sky
  const skyMat = keep(new THREE.MeshBasicMaterial({ map: skyTex(w.sky[0], w.sky[1], w.sky[2]), side: THREE.BackSide, fog: false, depthWrite: false }));
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(1600, 32, 16)), skyMat); sky.renderOrder = -20; group.add(sky);
  // sun / moon
  const az = 0.6 + (w.id.length % 4) * 0.5, el = Math.max(0.05, w.sun.elev) * Math.PI * 0.5;
  const sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const keyDir = new THREE.Vector3(sunDir.x, Math.max(0.5, sunDir.y + 0.35), sunDir.z).normalize();
  const discC = document.createElement("canvas"); discC.width = discC.height = 256;
  {
    const g = discC.getContext("2d")!, moon = !!w.sun.moon, gr = g.createRadialGradient(128, 128, 0, 128, 128, 126);
    gr.addColorStop(0, "#FFFFFF"); gr.addColorStop(moon ? 0.86 : 0.55, w.sun.col); gr.addColorStop(moon ? 0.9 : 0.62, `${w.sun.col}99`); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    if (moon) { const r = prng(9); for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(110,110,150,${0.12 + r() * 0.12})`; g.beginPath(); g.arc(50 + r() * 156, 50 + r() * 156, 6 + r() * 20, 0, 7); g.fill(); } }
  }
  const discT = keep(new THREE.CanvasTexture(discC)); discT.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: discT, fog: false, depthWrite: false, toneMapped: false }))); disc.scale.setScalar(w.sun.size * (w.sun.moon ? 210 : 150)); disc.renderOrder = -18; group.add(disc);
  const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex(), color: w.sun.col, fog: false, depthWrite: false, transparent: true, opacity: w.sun.moon ? 0.35 : 0.6, blending: THREE.AdditiveBlending, toneMapped: false })));
  halo.scale.setScalar(w.sun.size * 900); halo.renderOrder = -19; group.add(halo);
  // stars, aurora
  const starMat = keep(new THREE.PointsMaterial({ size: lite ? 1.6 : 2.1, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, opacity: w.stars ? 0.95 : 0, depthWrite: false }));
  const stars = new THREE.Points(keep(starsGeo(lite ? 900 : 1800, w.id.length * 31)), starMat); stars.renderOrder = -17; group.add(stars);
  let aurora: THREE.Mesh | null = null; let aurM: THREE.ShaderMaterial | null = null;
  if (w.aurora) { aurM = keep(auroraMat()); aurora = new THREE.Mesh(keep(new THREE.PlaneGeometry(2400, 360, lite ? 48 : 96, 1)), aurM); aurora.renderOrder = -16; group.add(aurora); }
  // lightning: a jagged bolt far away + a flash
  let bolt: THREE.LineSegments | null = null, boltT = 0, nextBolt = 3;
  const boltPos = new Float32Array(40 * 6);
  if (w.bolts) { const bg = keep(new THREE.BufferGeometry()); bg.setAttribute("position", new THREE.BufferAttribute(boltPos, 3)); bolt = new THREE.LineSegments(bg, keep(new THREE.LineBasicMaterial({ color: "#E8F2FF", fog: false, transparent: true, opacity: 0 }))); bolt.frustumCulled = false; group.add(bolt); }
  // ---------------------------------------------------------------- horizon rings
  const rings: THREE.Mesh[] = [];
  const hor = w.sky[2];
  const ringDefs: [number, number, number, number, string, string][] = [
    [1350, 420, 2, 0.75, mix(w.far.a, hor, 0.62), mix(w.far.b, hor, 0.72)],
    [1080, 360, 3, 0.9, mix(w.far.a, hor, 0.36), mix(w.far.b, hor, 0.46)],
    [820, 300, 4, 1, shade(w.far.a, 0.92), shade(mix(w.far.b, w.fog, 0.2), 0.92)],
  ];
  ringDefs.forEach(([R, H, rep, op, a, b], i) => {
    const t = horizonTex(w.far.kind, a, b, 101 + i * 37); const tt = t.clone(); tt.needsUpdate = true; tt.repeat.set(rep, 1); keep(tt);
    const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(R, R, H, 64, 1, true)), keep(new THREE.MeshBasicMaterial({ map: tt, transparent: true, opacity: op, side: THREE.BackSide, fog: false, depthWrite: false })));
    m.renderOrder = -15 + i; m.userData.h = H; m.rotation.y = i * 1.3; rings.push(m); group.add(m);
  });
  // ---------------------------------------------------------------- the world far below
  const B = w.below, belowY = B.kind === "chasm" ? -110 : B.kind === "lava" || B.kind === "glow" ? -70 : B.kind === "canopy" || B.kind === "valley" ? -62 : -58;
  const bt = belowTex(B.kind, B.a, B.b).clone(); bt.needsUpdate = true; keep(bt);
  const tile = 140; bt.repeat.set(3200 / tile, 3200 / tile);
  const hotBelow = B.kind === "lava" || B.kind === "glow" || B.kind === "light";
  const belowMat = keep(new THREE.MeshBasicMaterial({ map: bt, fog: true, color: hotBelow ? "#FFFFFF" : "#F2F2F2" }));
  const below = new THREE.Mesh(keep(new THREE.PlaneGeometry(3200, 3200)), belowMat); below.rotation.x = -Math.PI / 2; below.renderOrder = -12; group.add(below);
  // a glow over hot ground
  const glowMat = hotBelow ? keep(new THREE.SpriteMaterial({ map: glowTex(), color: B.a, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })) : null;
  // cloud puffs (cloud seas, mist, storm, light) as big world-anchored billboards around the camera
  const puffy = B.kind === "clouds" || B.kind === "mist" || B.kind === "storm" || B.kind === "light" || B.kind === "chasm" || B.kind === "glow";
  const cloudN = puffy ? (lite ? 26 : 54) : 0;
  const cloudMat = keep(new THREE.SpriteMaterial({ map: cloudTex(), color: B.kind === "storm" ? "#8A92A2" : B.kind === "mist" ? mix(B.a, B.b, 0.5) : B.kind === "glow" ? B.a : B.kind === "chasm" ? "#E8F4FF" : mix("#FFFFFF", B.b, 0.25), transparent: true, opacity: B.kind === "mist" || B.kind === "glow" ? 0.4 : 0.92, depthWrite: false, fog: true }));
  const clouds: THREE.Sprite[] = [];
  for (let i = 0; i < cloudN; i++) { const s = new THREE.Sprite(cloudMat); s.renderOrder = -11; clouds.push(s); group.add(s); }
  // 3D tree crowns over a canopy or valley
  let crowns: THREE.InstancedMesh | null = null;
  if (B.kind === "canopy" || B.kind === "valley") {
    const cg = keep(merge([blob(1, "#FFFFFF", 0, 0, 0, 1, 0.75, 1, 1)]));
    crowns = new THREE.InstancedMesh(cg, keep(lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })), lite ? 140 : 300);
    crowns.frustumCulled = false; crowns.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(crowns);
    const cols = B.kind === "valley" ? ["#9AD87A", "#FFB8D2", "#7AC85A", "#FF9AC0", "#B8E88A"] : ["#2E6E2E", "#3E8E3A", "#56A83E", "#2A5E2A", "#62AE3E"];
    const c = new THREE.Color(); for (let i = 0; i < crowns.count; i++) { c.set(cols[i % cols.length]); crowns.setColorAt(i, c); }
  }
  // ---------------------------------------------------------------- rock spires out of the void
  const spireProtos = [0, 1, 2].map((k) => spireGeo(w, 70 + k * 35, w.id.length * 13 + k * 101, lite));
  const SPN = lite ? 10 : 18;
  const sMat = keep(lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const gMat = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const spires = spireProtos.map((p) => { keep(p.solid); keep(p.glow); const a = new THREE.InstancedMesh(p.solid, sMat, SPN), b = new THREE.InstancedMesh(p.glow, gMat, SPN); for (const m of [a, b]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); } a.castShadow = false; a.receiveShadow = true; return { a, b }; });
  // waterfalls pouring off some spires (jungle, summit, lagoon, frost icefalls, caldera lava)
  const fallsOn = w.id === "jungle" || w.id === "summit" || w.id === "lagoon" || w.id === "frost" || w.id === "caldera" || w.id === "blossom";
  let falls: THREE.InstancedMesh | null = null, fallTex: THREE.CanvasTexture | null = null;
  if (fallsOn) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 256; const g = c.getContext("2d")!, r = prng(4), lava = w.id === "caldera";
    g.fillStyle = lava ? "#FF6A1A" : "#BFEFFF"; g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 60; i++) { g.fillStyle = lava ? `rgba(255,220,120,${0.3 + r() * 0.5})` : `rgba(255,255,255,${0.3 + r() * 0.6})`; g.fillRect(r() * 64, r() * 256, 2 + r() * 4, 20 + r() * 60); }
    fallTex = keep(new THREE.CanvasTexture(c)); fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.colorSpace = THREE.SRGBColorSpace; fallTex.repeat.set(1, 4);
    falls = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(5, 90)), keep(new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: true, depthWrite: false, toneMapped: lava ? false : true })), 3 * SPN);
    falls.frustumCulled = false; falls.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(falls);
  }
  // floating islands in the sky
  const islandsOn = w.id === "summit" || w.id === "sun" || w.id === "storm" || w.id === "blossom" || w.id === "lagoon" || w.id === "jungle";
  let islands: THREE.InstancedMesh | null = null;
  if (islandsOn) { islands = new THREE.InstancedMesh(keep(islandGeo(w, lite)), sMat, lite ? 6 : 12); islands.frustumCulled = false; islands.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(islands); }
  // drifting sky clouds
  const skyClouds: THREE.Sprite[] = [];
  const skyCloudsOn = !(w.id === "crystal" || w.id === "atlantis" || w.id === "necro" || w.id === "caldera");
  if (skyCloudsOn) { const m = keep(new THREE.SpriteMaterial({ map: cloudTex(), color: w.id === "storm" ? "#6A7282" : mix("#FFFFFF", w.sky[2], 0.3), transparent: true, opacity: w.id === "storm" ? 0.85 : 0.75, depthWrite: false, fog: false })); for (let i = 0; i < (lite ? 8 : 16); i++) { const s = new THREE.Sprite(m); s.renderOrder = -14; skyClouds.push(s); group.add(s); } }
  // light shafts (underwater, jungle, crystal caves)
  const shaftsOn = w.id === "atlantis" || w.id === "jungle" || w.id === "crystal";
  let shafts: THREE.InstancedMesh | null = null;
  if (shaftsOn && !lite) {
    const sg = keep(new THREE.CylinderGeometry(3, 9, 90, 10, 1, true)); sg.translate(0, -45, 0);
    shafts = new THREE.InstancedMesh(sg, keep(new THREE.MeshBasicMaterial({ color: w.id === "crystal" ? "#C89AFF" : w.id === "atlantis" ? "#9AF2FF" : "#FFF2C8", transparent: true, opacity: w.id === "summit" ? 0.035 : 0.065, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })), 10);
    shafts.frustumCulled = false; shafts.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(shafts);
  }
  const glowSprites: THREE.Sprite[] = [];
  if (glowMat) for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(glowMat); s.scale.setScalar(260); glowSprites.push(s); group.add(s); }

  // ---------------------------------------------------------------- update
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const spireCache = new Map<string, number>(); // cell → 0 none, 1 ok
  let lastSpireX = 1e9, lastSpireZ = 1e9, spireT = 0;
  const night = { k: 0 };
  const sc: Scenery = {
    group, keyDir, flash: 0,
    setNight(k: number) {
      night.k = k; const c = sky0.clone().lerp(new THREE.Color("#2A3060"), k * 0.8);
      skyMat.color.copy(c); for (const r of rings) (r.material as THREE.MeshBasicMaterial).color.copy(c);
      starMat.opacity = Math.max(w.stars ? 0.95 : 0, k * 0.95); belowMat.color.set(hotBelow ? "#FFFFFF" : "#F2F2F2").lerp(new THREE.Color("#3A4070"), k * 0.7);
    },
    update(dt, t, cam, floorY) {
      C.copy(cam.position);
      sky.position.copy(C);
      disc.position.copy(C).addScaledVector(sunDir, 1200); halo.position.copy(disc.position);
      stars.position.copy(C); stars.rotation.y = t * 0.004;
      if (aurora && aurM) { aurora.position.set(C.x + sunDir.x * -700, C.y + 380, C.z + sunDir.z * -700); aurora.lookAt(C.x, C.y + 380, C.z); aurM.uniforms.uT.value = t; }
      for (const r of rings) r.position.set(C.x, C.y - 125 + (r.userData.h as number) / 2 - 10, C.z);
      // below: follows the camera in whole texture tiles so the ground doesn't swim
      below.position.set(Math.round(C.x / tile) * tile, Math.min(belowY, floorY - 40), Math.round(C.z / tile) * tile);
      if (B.kind === "lava" || B.kind === "water" || B.kind === "ocean" || B.kind === "light") { bt.offset.x = t * 0.004; bt.offset.y = t * 0.0025; }
      const by = below.position.y;
      // cloud puffs: a 9×6 grid of 60 m cells around the camera, each with a puff at a hashed spot
      if (cloudN) {
        const cs = 58, ci = Math.floor(C.x / cs), cj = Math.floor(C.z / cs), side = Math.ceil(Math.sqrt(cloudN));
        let k = 0;
        for (let i = 0; i < side && k < cloudN; i++) for (let j = 0; j < side && k < cloudN; j++) {
          const gi = ci + i - (side >> 1), gj = cj + j - (side >> 1), h1 = hash(gi, gj, 1), h2 = hash(gi, gj, 2), h3 = hash(gi, gj, 3), s = clouds[k++];
          s.position.set((gi + h1) * cs + Math.sin(t * 0.05 + h3 * 6) * 6, by + 6 + h2 * (B.kind === "chasm" ? 40 : 18), (gj + h2) * cs);
          s.scale.set(70 + h3 * 70, 32 + h3 * 30, 1);
        }
      }
      if (crowns) {
        const cs = 15, side = Math.floor(Math.sqrt(crowns.count)), ci = Math.floor(C.x / cs), cj = Math.floor(C.z / cs);
        let k = 0;
        for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
          const gi = ci + i - (side >> 1), gj = cj + j - (side >> 1), h1 = hash(gi, gj, 4), h2 = hash(gi, gj, 5), s = 5 + h1 * 6;
          V.set((gi + h2) * cs, by + 1.5 + h1 * 3, (gj + h1) * cs); Sc.set(s, s * (0.7 + h2 * 0.4), s); E.set(0, h1 * 6, 0); Q.setFromEuler(E); M.compose(V, Q, Sc); crowns.setMatrixAt(k++, M);
        }
        crowns.instanceMatrix.needsUpdate = true;
      }
      // spires: a 9×9 grid of 72 m cells; reposition only when the camera crossed into a new cell, and every half second
      // check that no path has come through one (then it hides)
      spireT -= dt;
      const scs = 72, si = Math.floor(C.x / scs), sj = Math.floor(C.z / scs);
      if (si !== lastSpireX || sj !== lastSpireZ || spireT <= 0) {
        spireT = 0.5; lastSpireX = si; lastSpireZ = sj;
        const cnt = [0, 0, 0]; let fk = 0;
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
          const gi = si + i, gj = sj + j, h1 = hash(gi, gj, 7), h2 = hash(gi, gj, 8), h3 = hash(gi, gj, 9);
          if (h1 > 0.5 || (i === 0 && j === 0)) continue;
          const x = (gi + 0.2 + h2 * 0.6) * scs, z = (gj + 0.2 + h3 * 0.6) * scs, kind = Math.floor(h3 * 3) % 3;
          if (cnt[kind] >= SPN) continue;
          const key = `${gi},${gj}`; let ok = spireCache.get(key);
          const rad = 13;
          if (ok === undefined) { ok = course.nearPath(x, z, rad + 10) ? 0 : 1; if (ok && Math.hypot(x - C.x, z - C.z) > 70) course.reserve(x, z, rad); spireCache.set(key, ok); }
          else if (ok && course.nearPath(x, z, rad)) { ok = 0; spireCache.set(key, 0); }
          if (!ok) continue;
          const top = -34 + h1 * 2 * 56, s = 0.8 + h2 * 0.5;
          V.set(x, top, z); Sc.set(s, s, s); E.set(0, h2 * 6.28, 0); Q.setFromEuler(E); M.compose(V, Q, Sc);
          const sp = spires[kind], n = cnt[kind]++;
          sp.a.setMatrixAt(n, M); sp.b.setMatrixAt(n, M);
          if (falls && fk < falls.count && h2 > 0.55) {
            const a = h1 * 50, R = (7 + 2) * s;
            V.set(x + Math.cos(a) * R, top - 46, z + Math.sin(a) * R); E.set(0, -a + Math.PI / 2, 0); Q.setFromEuler(E); Sc.set(s, 1, 1); M.compose(V, Q, Sc); falls.setMatrixAt(fk++, M);
          }
        }
        for (let k = 0; k < 3; k++) { const sp = spires[k]; for (let n = cnt[k]; n < SPN; n++) { sp.a.setMatrixAt(n, zero); sp.b.setMatrixAt(n, zero); } sp.a.instanceMatrix.needsUpdate = true; sp.b.instanceMatrix.needsUpdate = true; }
        if (falls) { for (let n = fk; n < falls.count; n++) falls.setMatrixAt(n, zero); falls.instanceMatrix.needsUpdate = true; }
      }
      if (fallTex) fallTex.offset.y = -t * 0.6;
      if (islands) {
        const cs = 180, ci = Math.floor(C.x / cs), cj = Math.floor(C.z / cs); let k = 0;
        for (let i = -2; i <= 2 && k < islands.count; i++) for (let j = -2; j <= 2 && k < islands.count; j++) {
          const gi = ci + i, gj = cj + j, h1 = hash(gi, gj, 11), h2 = hash(gi, gj, 12);
          if (h1 > 0.5 || (Math.abs(i) < 1 && Math.abs(j) < 1)) continue;
          const s = 0.6 + h2 * 0.9; V.set((gi + h2) * cs, C.y + 40 + h1 * 160 + Math.sin(t * 0.4 + h1 * 9) * 2, (gj + h1) * cs); E.set(0, h2 * 6 + t * 0.01, 0); Q.setFromEuler(E); Sc.set(s, s, s); M.compose(V, Q, Sc); islands.setMatrixAt(k++, M);
        }
        for (; k < islands.count; k++) islands.setMatrixAt(k, zero);
        islands.instanceMatrix.needsUpdate = true;
      }
      if (skyClouds.length) {
        const cs = 260, ci = Math.floor(C.x / cs), cj = Math.floor(C.z / cs), side = Math.ceil(Math.sqrt(skyClouds.length)); let k = 0;
        for (let i = 0; i < side && k < skyClouds.length; i++) for (let j = 0; j < side && k < skyClouds.length; j++) {
          const gi = ci + i - (side >> 1), gj = cj + j - (side >> 1), h1 = hash(gi, gj, 21), h2 = hash(gi, gj, 22), s = skyClouds[k++];
          s.position.set((gi + h1) * cs + t * 1.2, C.y + 90 + h2 * 110, (gj + h2) * cs); s.scale.set(180 + h1 * 160, 70 + h1 * 60, 1);
        }
      }
      if (shafts) {
        for (let k = 0; k < shafts.count; k++) {
          const a = k * 2.39 + t * 0.02, d = 75 + (k % 5) * 30;
          V.set(C.x + Math.cos(a) * d, C.y + 50, C.z + Math.sin(a) * d); E.set(Math.sin(t * 0.3 + k) * 0.08 + (w.id === "atlantis" ? 0 : 0.25), 0, Math.cos(t * 0.25 + k) * 0.08); Q.setFromEuler(E); Sc.set(1, 1, 1); M.compose(V, Q, Sc); shafts.setMatrixAt(k, M);
        }
        shafts.instanceMatrix.needsUpdate = true;
      }
      for (let k = 0; k < glowSprites.length; k++) { const a = k * 1.05; glowSprites[k].position.set(C.x + Math.cos(a) * 180, by + 8, C.z + Math.sin(a) * 180); }
      // storms: lightning far away, and the flash it throws on everything
      sc.flash = Math.max(0, sc.flash - dt * 3);
      if (bolt) {
        nextBolt -= dt; boltT -= dt;
        const bm = bolt.material as THREE.LineBasicMaterial;
        if (nextBolt <= 0) {
          nextBolt = 3 + Math.random() * 6; boltT = 0.25; sc.flash = 1; onThunder();
          const a = Math.random() * 6.28, d = 500 + Math.random() * 300; let x = C.x + Math.cos(a) * d, y = C.y + 260, z = C.z + Math.sin(a) * d;
          for (let i = 0; i < 40; i++) { const nx = x + (Math.random() - 0.5) * 40, ny = y - 9, nz = z + (Math.random() - 0.5) * 40; boltPos.set([x, y, z, nx, ny, nz], i * 6); x = nx; y = ny; z = nz; }
          bolt.geometry.attributes.position.needsUpdate = true;
        }
        bm.opacity = boltT > 0 ? (Math.random() < 0.7 ? 1 : 0.2) : 0;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const k of kept) k.dispose();
      for (const sp of spires) { sp.a.dispose(); sp.b.dispose(); }
      crowns?.dispose(); falls?.dispose(); islands?.dispose(); shafts?.dispose();
    },
  };
  sc.setNight(0);
  return sc;
}
