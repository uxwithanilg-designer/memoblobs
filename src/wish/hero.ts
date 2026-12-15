// Your islander: a hand-animated rig of soft rounded parts (hips, legs, torso, backpack, arms, hands, head, blinking
// eyes, cheeks, hat) dressed from the wardrobe — skin tone, outfit and hat — holding the blaster you own. It runs with a
// bouncy stride, leans into turns, tucks into a jump and flips on the double and triple jump, aims and kicks back when
// it fires, flinches when hit, casts and reels a fishing rod, digs with a spade, carries stacks over its head and
// dances when a phase is won.
import * as THREE from "three";
import { box, cap, cone, cyl, lathe, merge, mirror, plate, rbox, sph, star, tor, type G } from "./kit";
import { rigMat, type WorldUniforms } from "./mat";
import { gunOf, hatOf, outfitOf, skinOf, type GunId, type HatId, type OutfitId, type SkinId } from "./gear";

export interface Look { skin: SkinId; outfit: OutfitId; hat: HatId; gun: GunId }
export interface Pose { speed: number; air: boolean; vy: number; flip: number; aim: boolean; kick: number; hurt: number; cheer: boolean; carry: boolean; tool: "gun" | "rod" | "spade"; reel: number; dig: number; t: number }
const INK = "#1E1A28";

function gunMesh(id: GunId): G {
  const g = gunOf(id), c = g.color, c2 = g.color2, p: G[] = [];
  switch (id) {
    case "seed": p.push(rbox(0.2, 0.22, 0.42, 0.06, c, 0, 0, 0.1), ...[0, 1, 2, 3, 4, 5].map((i) => cyl(0.025, 0.025, 0.5, c2, Math.cos(i * 1.05) * 0.07, Math.sin(i * 1.05) * 0.07, 0.5, Math.PI / 2, 0, 0, 5)), tor(0.1, 0.025, "#FFFFFF", 0, 0, 0.62, 0, 0, 0, 10, 4)); break;
    case "coconut": p.push(cyl(0.14, 0.18, 0.7, c, 0, 0.02, 0.3, Math.PI / 2, 0, 0, 12), tor(0.17, 0.035, c2, 0, 0.02, 0.62, 0, 0, 0, 12, 4), sph(0.16, "#7A5030", 0, 0.16, 0.0)); break;
    case "firework": p.push(rbox(0.22, 0.26, 0.5, 0.08, c, 0, 0, 0.15), ...[-0.07, 0.07].map((x) => cyl(0.06, 0.06, 0.55, c2, x, 0.12, 0.3, Math.PI / 2, 0, 0, 8)), cone(0.06, 0.12, "#E83A4A", 0, 0.12, 0.62, Math.PI / 2, 0, 0, 8)); break;
    case "zap": p.push(lathe([[0.02, 0], [0.16, 0.12], [0.12, 0.38], [0.05, 0.6], [0.01, 0.66]], c, 0, 0, 0, 10).rotateX(Math.PI / 2), sph(0.07, "!#E8E0FF", 0, 0, 0.66)); break;
    case "beam": p.push(rbox(0.18, 0.2, 0.5, 0.06, c, 0, 0, 0.18), cyl(0.05, 0.07, 0.4, c2, 0, 0.03, 0.55, Math.PI / 2, 0, 0, 8), ...["#FF5A6A", "#FFE07A", "#7AE07A", "#5AB0FF"].map((cc, i) => box(0.2, 0.025, 0.06, cc, 0, 0.11 - i * 0.03, 0.1))); break;
    case "mortar": p.push(cyl(0.18, 0.14, 0.55, c, 0, 0.08, 0.22, Math.PI / 2 - 0.35, 0, 0, 12), tor(0.18, 0.04, c2, 0, 0.17, 0.48, 0.35, 0, 0, 12, 4)); break;
    case "comet": p.push(rbox(0.2, 0.22, 0.42, 0.08, c, 0, 0, 0.12), sph(0.1, "!#FFF6B0", 0, 0.02, 0.45), star(0.12, 0.03, c2, 0, 0.16, 0.05, 0, Math.PI / 2)); break;
    case "starfish": p.push(rbox(0.2, 0.22, 0.45, 0.08, c, 0, 0, 0.12), cone(0.16, 0.25, c2, 0, 0.02, 0.48, -Math.PI / 2, 0, 0, 10), star(0.1, 0.03, "#FFFFFF", 0.11, 0.02, 0.1, 0, Math.PI / 2)); break;
    default: p.push(rbox(0.18, 0.22, 0.42, 0.08, c, 0, 0, 0.12), sph(0.14, c2, 0, 0.17, -0.02), cyl(0.045, 0.05, 0.3, c2, 0, 0.03, 0.45, Math.PI / 2, 0, 0, 8));
      if (id === "twin") p.push(cyl(0.045, 0.05, 0.3, c2, 0.1, 0.03, 0.45, Math.PI / 2, 0, 0, 8));
  }
  p.push(rbox(0.1, 0.22, 0.12, 0.04, "#3A3A4A", 0, -0.16, -0.02, 0.2));
  return merge(p);
}
function hatMesh(id: HatId): G | null {
  const h = hatOf(id), c = h.color, p: G[] = [];
  switch (id) {
    case "sprout": p.push(cyl(0.025, 0.03, 0.22, "#4A9A3A", 0, 0.5, 0, 0, 0, 0, 6), plate([[0, 0], [0.18, 0.06], [0.24, 0.12], [0.12, 0.16]], 0.03, c, 0.01, 0.58, 0, 0, 0.3, 0.3), plate([[0, 0], [-0.16, 0.06], [-0.2, 0.13], [-0.1, 0.15]], 0.03, c, -0.01, 0.56, 0, 0, -0.3, -0.3)); break;
    case "straw": p.push(cyl(0.72, 0.74, 0.05, c, 0, 0.32, 0, 0.1, 0, 0, 22), cyl(0.36, 0.42, 0.28, c, 0, 0.46, 0, 0.1, 0, 0, 18), cyl(0.43, 0.43, 0.08, "#E83A4A", 0, 0.38, 0, 0.1, 0, 0, 18)); break;
    case "cap": p.push(sph(0.47, c, 0, 0.18, 0, 1.02, 0.68, 1.02, 18), cyl(0.3, 0.3, 0.04, c, 0, 0.18, 0.42, 0.15, 0, 0, 14).scale(1, 1, 1.2), sph(0.06, "#FFFFFF", 0, 0.5, 0)); break;
    case "bandana": p.push(sph(0.47, c, 0, 0.16, 0, 1.03, 0.65, 1.03, 18), cone(0.12, 0.28, c, 0, 0.12, -0.5, -1.0, 0, 0, 8), ...[0, 1, 2, 3, 4].map((i) => sph(0.04, "#FFFFFF", Math.cos(i * 1.26) * 0.36, 0.3, Math.sin(i * 1.26) * 0.36, 1, 0.6, 1, 5))); break;
    case "flowers": p.push(tor(0.4, 0.05, "#5AA84A", 0, 0.32, 0, Math.PI / 2, 0, 0, 20, 5), ...Array.from({ length: 8 }, (_, i) => sph(0.09, i % 2 ? c : "#FFE07A", Math.cos(i * 0.785) * 0.4, 0.36, Math.sin(i * 0.785) * 0.4, 1, 0.7, 1, 8))); break;
    case "pirate": p.push(plate([[-0.6, 0], [0.6, 0], [0.45, 0.32], [0, 0.42], [-0.45, 0.32]], 0.42, c, 0, 0.3, 0, -0.1), star(0.08, 0.02, "#FFFFFF", 0, 0.48, 0.22), tor(0.42, 0.03, "#FFD23A", 0, 0.32, 0, Math.PI / 2, 0, 0, 20, 4)); break;
    case "viking": p.push(sph(0.48, c, 0, 0.2, 0, 1.03, 0.75, 1.03, 18), tor(0.48, 0.05, "#C8A040", 0, 0.12, 0, Math.PI / 2, 0, 0, 20, 5), ...mirror([cone(0.09, 0.4, "#FFF4E0", 0.48, 0.45, 0, 0, 0, -0.9, 8)])); break;
    case "bunny": p.push(...mirror([cap(0.09, 0.42, c, 0.17, 0.72, 0, 0, 0, -0.12, 10), cap(0.05, 0.3, "#FFB0C8", 0.17, 0.72, 0.05, 0, 0, -0.12, 8)])); break;
    case "propeller": p.push(sph(0.47, c, 0, 0.18, 0, 1.02, 0.66, 1.02, 18), cyl(0.03, 0.03, 0.18, "#5A5A62", 0, 0.55, 0), box(0.8, 0.02, 0.1, "#FFD23A", 0, 0.65, 0), box(0.1, 0.02, 0.8, "#5AB0FF", 0, 0.66, 0)); break;
    case "chef": p.push(cyl(0.36, 0.38, 0.3, c, 0, 0.42, 0, 0, 0, 0, 16), sph(0.42, c, 0, 0.7, 0, 1, 0.65, 1, 16), ...[0, 1, 2].map((i) => sph(0.22, c, Math.cos(i * 2.1) * 0.22, 0.78, Math.sin(i * 2.1) * 0.22, 1, 0.8, 1, 10))); break;
    case "crown": p.push(cyl(0.34, 0.32, 0.2, c, 0, 0.42, 0, 0, 0, 0, 16), ...Array.from({ length: 6 }, (_, i) => cone(0.08, 0.2, c, Math.cos(i * 1.05) * 0.3, 0.6, Math.sin(i * 1.05) * 0.3, 0, 0, 0, 6)), ...[0, 2, 4].map((i) => sph(0.05, i ? "#5AD8FF" : "#E83A4A", Math.cos(i * 1.05) * 0.34, 0.44, Math.sin(i * 1.05) * 0.34, 1, 1, 0.6, 6))); break;
    case "astro": p.push(sph(0.62, "#E8F0FF", 0, 0.02, 0, 1, 1, 1, 22), sph(0.5, "#5AB0FF", 0, 0.02, 0.18, 1.0, 0.8, 0.72, 18), sph(0.08, "#FFFFFF", -0.2, 0.18, 0.5, 1, 1, 0.5, 6), cyl(0.04, 0.04, 0.3, "#C8D0E8", 0.35, 0.6, 0), sph(0.07, "!#FF5A5A", 0.35, 0.78, 0)); break;
    default: return null;
  }
  return merge(p);
}

export class HeroRig {
  readonly root = new THREE.Group(); private body = new THREE.Group(); private hip = new THREE.Group();
  private legL = new THREE.Group(); private legR = new THREE.Group(); private shL = new THREE.Group(); private shR = new THREE.Group();
  private head = new THREE.Group(); private eyes = new THREE.Group(); private handR = new THREE.Group(); readonly muzzle = new THREE.Object3D();
  private meshes: THREE.Mesh[] = []; private gun: THREE.Mesh | null = null; private rod: THREE.Mesh | null = null; private spade: THREE.Mesh | null = null; private pack: THREE.Group = new THREE.Group();
  readonly mat: THREE.MeshPhongMaterial; private phase = 0; private blink = 0; private blinkT = 2; private look: Look | null = null; private flipR = 0; private propeller: THREE.Mesh | null = null;
  readonly line: THREE.Line; readonly bob = new THREE.Vector3(); private lineGeo: THREE.BufferGeometry;
  constructor(u: WorldUniforms) {
    this.mat = rigMat(u, true);
    this.root.add(this.body); this.body.add(this.hip, this.head, this.shL, this.shR, this.pack);
    this.hip.position.y = 0.62; this.hip.add(this.legL, this.legR); this.legL.position.x = 0.18; this.legR.position.x = -0.18;
    this.shL.position.set(0.4, 1.06, 0); this.shR.position.set(-0.4, 1.06, 0);
    this.head.position.y = 1.2; this.head.add(this.eyes);
    this.shR.add(this.handR); this.handR.position.set(-0.02, -0.5, 0.06); this.handR.add(this.muzzle);
    this.lineGeo = new THREE.BufferGeometry(); this.lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    this.line = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    this.line.frustumCulled = false; this.line.visible = false;
  }
  private add(parent: THREE.Object3D, g: G) { const m = new THREE.Mesh(g, this.mat); m.castShadow = true; parent.add(m); this.meshes.push(m); return m; }
  dress(look: Look) {
    if (this.look && this.look.skin === look.skin && this.look.outfit === look.outfit && this.look.hat === look.hat && this.look.gun === look.gun) return;
    this.look = { ...look };
    for (const m of this.meshes) { m.parent?.remove(m); m.geometry.dispose(); }
    this.meshes = []; this.propeller = null;
    const skin = skinOf(look.skin).color, o = outfitOf(look.outfit);
    // legs and shoes
    for (const [leg, s] of [[this.legL, 1], [this.legR, -1]] as [THREE.Group, number][]) this.add(leg, merge([cap(0.13, 0.24, o.bottom, 0, -0.16, 0), cap(0.11, 0.18, skin, 0, -0.38, 0), rbox(0.26, 0.16, 0.38, 0.07, "#FFFFFF", 0.0 * s, -0.56, 0.06), rbox(0.27, 0.06, 0.4, 0.03, o.trim, 0, -0.62, 0.06)]));
    // torso: shirt, shorts, belt, collar details by outfit
    const tp: G[] = [lathe([[0.01, 0.44], [0.32, 0.46], [0.4, 0.66], [0.38, 0.9], [0.3, 1.08], [0.15, 1.17], [0.01, 1.18]], o.top, 0, 0, 0, 18), lathe([[0.01, 0.42], [0.34, 0.43], [0.38, 0.6], [0.01, 0.62]], o.bottom, 0, 0, 0, 18), tor(0.39, 0.035, o.trim, 0, 0.64, 0, Math.PI / 2, 0, 0, 20, 5)];
    if (o.id === "sailor") tp.push(...[0.76, 0.86, 0.96].map((y) => tor(0.39 - (y - 0.76) * 0.3, 0.025, o.trim, 0, y, 0, Math.PI / 2, 0, 0, 20, 4)), plate([[-0.25, 0], [0.25, 0], [0, -0.22]], 0.03, "#2A4A8A", 0, 1.1, 0.24, 0.3));
    if (o.id === "explorer" || o.id === "pirate") tp.push(box(0.06, 0.62, 0.05, o.trim, 0.12, 0.86, 0.34, -0.15, 0, 0.35), ...[0.8, 0.95].map((y) => sph(0.035, "#FFD23A", -0.12, y, 0.36, 1, 1, 0.5, 6)));
    if (o.id === "lifeguard") tp.push(plate([[-0.08, -0.08], [0.08, -0.08], [0.08, 0.08], [-0.08, 0.08]], 0.02, "#FFFFFF", 0, 0.92, 0.38), box(0.05, 0.16, 0.03, "#E83A3A", 0, 0.92, 0.4), box(0.16, 0.05, 0.03, "#E83A3A", 0, 0.92, 0.4));
    if (o.id === "astro") tp.push(rbox(0.3, 0.2, 0.06, 0.04, "#3A4A6A", 0, 0.88, 0.36), ...[0, 1, 2].map((i) => sph(0.025, ["!#FF5A5A", "!#5AFF8A", "!#FFE07A"][i], -0.08 + i * 0.08, 0.88, 0.4, 1, 1, 0.5, 5)));
    if (o.id === "royal") tp.push(tor(0.3, 0.06, "#FFFFFF", 0, 1.1, 0, Math.PI / 2, 0, 0, 18, 6), ...[0.75, 0.9].map((y) => sph(0.04, o.trim, 0, y, 0.38, 1, 1, 0.5, 6)));
    if (o.id === "hoodie") tp.push(tor(0.28, 0.08, o.top, 0, 1.12, -0.06, Math.PI / 2 + 0.4, 0, 0, 16, 6), ...mirror([cyl(0.015, 0.015, 0.2, o.trim, 0.08, 1.0, 0.34)]));
    if (o.id === "ninja") tp.push(box(0.8, 0.08, 0.05, o.trim, 0, 0.64, 0.37));
    if (o.id === "raincoat") tp.push(...[0.72, 0.88, 1.0].map((y) => sph(0.035, o.trim, 0, y, 0.38, 1, 1, 0.5, 6)));
    this.add(this.body, merge(tp));
    // backpack
    this.pack.clear();
    const pk: G[] = [];
    if (o.pack === "bag") pk.push(rbox(0.5, 0.5, 0.26, 0.12, "#E8703A", 0, 0.86, -0.38), rbox(0.36, 0.2, 0.08, 0.06, "#FFD23A", 0, 0.76, -0.52), ...mirror([box(0.05, 0.5, 0.04, "#C85A2A", 0.18, 0.9, -0.26, 0.15)]));
    if (o.pack === "tank") pk.push(cap(0.15, 0.4, "#E83A3A", 0, 0.9, -0.42), cyl(0.05, 0.05, 0.1, "#FFFFFF", 0, 1.22, -0.42));
    if (o.pack === "jet") pk.push(...mirror([cap(0.12, 0.36, "#C8D0E8", 0.14, 0.88, -0.42), cone(0.1, 0.16, "#5A5A6A", 0.14, 0.56, -0.42, Math.PI, 0, 0, 8), sph(0.07, "!#5AB0FF", 0.14, 0.48, -0.42, 1, 1, 1, 6)]));
    if (o.pack === "cape") pk.push(plate([[-0.34, 0], [0.34, 0], [0.46, -0.9], [-0.46, -0.9]], 0.04, o.trim === "#FFD23A" ? "#C83A4A" : o.trim, 0, 1.12, -0.36, 0.12));
    if (pk.length) this.add(this.pack, merge(pk));
    // arms, hands
    this.add(this.shL, merge([cap(0.105, 0.3, o.top, 0, -0.16, 0), cap(0.09, 0.14, skin, 0, -0.36, 0), sph(0.12, skin, 0, -0.5, 0.02)]));
    this.add(this.shR, merge([cap(0.105, 0.3, o.top, 0, -0.16, 0), cap(0.09, 0.14, skin, 0, -0.36, 0), sph(0.12, skin, 0, -0.5, 0.02)]));
    // head: face, cheeks, mouth, ears, hair tuft
    this.add(this.head, merge([sph(0.5, skin, 0, 0.36, 0, 1.06, 0.98, 1.0, 22), ...mirror([sph(0.08, "#FF8A9A", 0.3, 0.24, 0.38, 1, 0.6, 0.5, 8), sph(0.12, skin, 0.5, 0.34, 0, 0.6, 1, 0.8, 8)]), tor(0.07, 0.022, INK, 0, 0.2, 0.47, 0.3, 0, Math.PI, 10, 4), sph(0.11, look.skin === "cocoa" ? "#2A1A14" : "#5A3A2A", 0.12, 0.8, 0.08, 1.4, 0.6, 1.2, 10)]));
    this.eyes.position.set(0, 0.42, 0.42);
    this.add(this.eyes, merge([...mirror([sph(0.1, INK, 0.17, 0, 0, 0.85, 1.15, 0.55, 12), sph(0.035, "#FFFFFF", 0.14, 0.05, 0.05, 1, 1, 0.5, 6), sph(0.016, "#FFFFFF", 0.2, -0.04, 0.05, 1, 1, 0.5, 5)])]));
    const hm = hatMesh(look.hat); if (hm) { const m = this.add(this.head, hm); if (look.hat === "propeller") this.propeller = m; }
    // tools
    this.gun = this.add(this.handR, gunMesh(look.gun)); this.gun.rotation.x = Math.PI / 2; this.gun.add(this.muzzle);
    this.rod = this.add(this.handR, merge([cyl(0.035, 0.025, 2.2, "#8A5A3A", 0, -0.33, 1.05, Math.PI / 2 + 0.3, 0, 0, 6), cyl(0.07, 0.07, 0.1, "#3A3A4A", 0.08, -0.05, 0.12, 0, 0, Math.PI / 2, 8)])); this.rod.visible = false;
    this.spade = this.add(this.handR, merge([cyl(0.03, 0.03, 1.0, "#8A5A3A", 0, -0.48, 0.15, 2.85, 0, 0, 6), rbox(0.26, 0.3, 0.04, 0.04, "#A8B0B8", 0, -1.0, 0.3, 0.29)])); this.spade.visible = false;
    this.muzzle.position.set(0, 0.03, 0.66);
  }
  /** the tip of the fishing rod in world space */
  rodTip(out: THREE.Vector3) { return out.set(0, -0.66, 2.1).applyMatrix4(this.handR.matrixWorld); }
  update(dt: number, p: Pose) {
    const k = Math.min(1, p.speed / 7);
    this.phase += dt * (3 + p.speed * 1.35);
    const s = Math.sin(this.phase), c = Math.cos(this.phase);
    // blinking
    this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 0.14; this.blinkT = 2 + Math.random() * 3; }
    if (this.blink > 0) this.blink -= dt;
    this.eyes.scale.y = this.blink > 0 ? 0.12 : 1;
    if (this.propeller) this.propeller.rotation.y += dt * (p.air ? 30 : 8);
    // flips on double / triple jumps
    if (p.flip > 0) this.flipR = (1 - p.flip) * Math.PI * 2; else this.flipR *= Math.max(0, 1 - dt * 14);
    this.body.rotation.x = p.air ? -this.flipR : 0;
    this.body.position.y = p.air ? 0.15 : Math.abs(s) * 0.09 * k + (p.cheer ? Math.abs(Math.sin(p.t * 7)) * 0.35 : 0);
    const lean = p.air ? 0 : k * 0.14 - p.kick * 0.15 - p.hurt * 0.4;
    this.body.rotation.x += lean;
    const breathe = 1 + Math.sin(p.t * 2.6) * 0.018 * (1 - k);
    this.body.scale.set(1, breathe, 1);
    // legs
    if (p.air) { this.legL.rotation.x = -0.7 - Math.min(0.4, Math.max(-0.4, p.vy * 0.04)); this.legR.rotation.x = 0.35; }
    else { this.legL.rotation.x = s * 0.95 * k; this.legR.rotation.x = -s * 0.95 * k; }
    // arms by what you're doing
    let lx = -s * 0.8 * k, lz = 0.12, rx = s * 0.8 * k, rz = -0.12;
    if (p.air) { lx = -0.4; lz = 1.1; rx = -0.4; rz = -1.1; }
    if (p.aim && p.tool === "gun") { rx = -1.5 + p.kick * 0.45; rz = 0.05; lx = -1.25; lz = -0.45; }
    if (p.carry) { lx = -2.9; lz = 0.3; rx = -2.9; rz = -0.3; }
    if (p.tool === "rod") { rx = -0.9 - p.reel * 0.5 + Math.sin(p.t * 20) * 0.04 * p.reel; rz = 0.1; lx = -0.9; lz = -0.5; }
    if (p.tool === "spade") { rx = -0.4 - Math.abs(Math.sin(p.dig * 8)) * 1.1; lx = rx; lz = -0.5; rz = 0.1; }
    if (p.cheer) { const w = Math.sin(p.t * 9); lx = -2.8; lz = 0.4 + w * 0.3; rx = -2.8; rz = -0.4 - w * 0.3; }
    this.shL.rotation.set(lx, 0, lz); this.shR.rotation.set(rx, 0, rz);
    this.head.rotation.x = p.air ? 0.15 : -k * 0.08 + Math.sin(p.t * 1.8) * 0.03;
    this.head.rotation.z = p.cheer ? Math.sin(p.t * 7) * 0.15 : 0;
    this.pack.rotation.x = -c * 0.04 * k;
    if (this.gun) this.gun.visible = p.tool === "gun" && !p.carry;
    if (this.rod) this.rod.visible = p.tool === "rod";
    if (this.spade) this.spade.visible = p.tool === "spade";
    this.mat.userData.flash.value = Math.max(0, p.hurt);
  }
  dispose() { for (const m of this.meshes) m.geometry.dispose(); this.mat.dispose(); this.lineGeo.dispose(); (this.line.material as THREE.Material).dispose(); }
}
