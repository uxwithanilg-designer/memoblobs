// Valet Vendetta: everything that moves, as 3D rigs over the simulation. The player's car (a body that rolls in the
// corners and pitches under the brakes, wheels that spin and steer, head, brake and reverse lights, headlight beams
// on the road at night, a roof turret that turns to its target, nitro flames, a soft underglow and a blob shadow);
// traffic; the Crusher rides (spiked bumpers, roof guns, red underglow); the Crusher Watch patrols with flashing light
// bars and sweeping searchlights; Rook and the guards on foot with their walk cycles and torches; the boss machines;
// and the job markers — the key beacon over the car to take, the glowing bay with its chevrons and light pillar, the
// GPS chevrons on the road and the arrow over the car.
import * as THREE from "three";
import { carOf, gunOf, type Body, type BossKind, type GunId } from "./data";
import type { Car } from "./drive";
import { bayTex, beamTex, box, cone, cyl, glowTex, merge, sphere } from "./kit";
import { bossModel, carGeo, parkedGeo, person, rideExtras, wheelGeo, type BossModel, type Person } from "./models";

let shadowT: THREE.Texture | null = null;
function shadowTex() {
  if (shadowT) return shadowT;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,.7)"); gr.addColorStop(0.6, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  shadowT = new THREE.CanvasTexture(c); return shadowT;
}
const flat = (w: number, l: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat); m.rotation.x = -Math.PI / 2; return m; };

export type RigKind = "player" | "traffic" | "gang" | "watch" | "job";
/** a full car rig: the player's car, the job car waiting, the Crusher rides and the patrols */
export class CarRig {
  group = new THREE.Group(); body = new THREE.Group();
  wheels: THREE.Object3D[] = []; steer: THREE.Object3D[] = [];
  paintMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; trimMat: THREE.Material;
  tailMat = new THREE.MeshBasicMaterial({ color: "#8A1018", toneMapped: false }); revMat = new THREE.MeshBasicMaterial({ color: "#000000", toneMapped: false });
  headMat = new THREE.MeshBasicMaterial({ color: "#FFF8E0", toneMapped: false });
  turret: THREE.Group | null = null; flames: THREE.Mesh[] = []; beams: THREE.Mesh | null = null; spot: THREE.SpotLight | null = null;
  bar: THREE.MeshBasicMaterial[] = []; search: THREE.Group | null = null; under: THREE.Mesh | null = null; shadow: THREE.Mesh;
  roof: number; len: number; wid: number; wr: number; kind: RigKind;
  private spin = 0; private geos: THREE.BufferGeometry[] = []; private mats: THREE.Material[] = [];
  constructor(bodyId: Body, paint: string, kind: RigKind, lite: boolean, night: boolean, gun: GunId | null = null) {
    this.kind = kind;
    const g = carGeo(bodyId, lite ? 0 : 1); this.roof = g.roof; this.len = g.len; this.wid = g.wid; this.wr = g.wr;
    this.paintMat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true, color: paint }) : new THREE.MeshStandardMaterial({ vertexColors: true, color: paint, metalness: 0.16, roughness: 0.3 });
    this.trimMat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.42 });
    this.mats.push(this.paintMat, this.trimMat, this.tailMat, this.revMat, this.headMat);
    const pm = new THREE.Mesh(g.paint, this.paintMat), tm = new THREE.Mesh(g.trim, this.trimMat);
    pm.castShadow = tm.castShadow = !lite;
    this.body.add(pm, tm); this.group.add(this.body);
    // wheels: the front pair turns with the steering
    const wg = wheelGeo(g.wr, 0.26, lite ? 0 : 1, bodyId === "retro"); this.geos.push(wg);
    g.wheels.forEach(([x, y, z], i) => {
      const w = new THREE.Mesh(wg, this.trimMat); w.castShadow = !lite;
      if (i < 2) { const piv = new THREE.Group(); piv.position.set(x, y, z); piv.add(w); this.group.add(piv); this.steer.push(piv); }
      else { w.position.set(x, y, z); this.group.add(w); }
      this.wheels.push(w);
    });
    // lights
    const lg = (w: number, h: number) => { const q = new THREE.BoxGeometry(w, h, 0.06); this.geos.push(q); return q; };
    for (const [x, y, z] of g.head) { const m = new THREE.Mesh(lg(0.36, 0.13), this.headMat); m.position.set(x, y, z + 0.02); this.body.add(m); }
    for (const [x, y, z] of g.tail) { const m = new THREE.Mesh(lg(0.32, 0.12), this.tailMat); m.position.set(x, y, z - 0.02); this.body.add(m); const rv = new THREE.Mesh(lg(0.12, 0.08), this.revMat); rv.position.set(x * 0.55, y - 0.12, z - 0.03); this.body.add(rv); }
    // headlight beams and a real spot for the player at night
    if ((kind === "player" || kind === "watch" || kind === "gang") && night) {
      const bm = new THREE.MeshBasicMaterial({ map: beamTex(), color: kind === "watch" ? "#C8E0FF" : "#FFF0C8", transparent: true, opacity: kind === "player" ? 0.55 : 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      this.mats.push(bm); const b = flat(5.5, 14, bm); this.geos.push(b.geometry); b.position.set(0, 0.06, g.len / 2 + 7); b.renderOrder = 4; this.group.add(b); this.beams = b;
      if (kind === "player" && !lite) { const s = new THREE.SpotLight("#FFF2D8", 40, 34, 0.55, 0.6, 1.4); s.position.set(0, 1, g.len / 2 - 0.2); s.target.position.set(0, 0, g.len / 2 + 12); this.group.add(s, s.target); this.spot = s; }
    }
    // the roof turret
    if (gun) this.setGun(gun);
    // nitro flames
    if (kind === "player" || kind === "gang") {
      const fm = new THREE.MeshBasicMaterial({ color: "#5AC8FF", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); this.mats.push(fm);
      const fg = new THREE.ConeGeometry(0.16, 1.1, 8); fg.rotateX(-Math.PI / 2); fg.translate(0, 0, -0.55); this.geos.push(fg);
      for (const sx of [-0.35, 0.35]) { const f = new THREE.Mesh(fg, fm); f.position.set(sx, 0.38, -g.len / 2 - 0.05); f.visible = false; this.body.add(f); this.flames.push(f); }
    }
    // the Crusher rides' extras and the patrols' light bar
    if (kind === "gang" || kind === "watch") {
      const ex = rideExtras(kind, g); this.geos.push(ex); const em = new THREE.Mesh(ex, this.trimMat); em.castShadow = !lite; this.body.add(em);
    }
    if (kind === "watch") {
      for (const [x, c] of [[-0.42, "#FFB03A"], [0.42, "#3A8AFF"]] as const) { const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); this.mats.push(m); const q = new THREE.BoxGeometry(0.5, 0.16, 0.3); this.geos.push(q); const b = new THREE.Mesh(q, m); b.position.set(x * g.wid * 0.5, g.roof + 0.17, 0.1); this.body.add(b); this.bar.push(m); }
      // the searchlight: a cone of light and a bright spot on the ground, swept by the game
      const s = new THREE.Group(); s.position.set(0, g.roof + 0.32, 0.5); this.body.add(s); this.search = s;
      const cm = new THREE.MeshBasicMaterial({ color: "#FFF2B0", transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); this.mats.push(cm);
      const cg = new THREE.ConeGeometry(5.2, 22, 20, 1, true); cg.rotateX(Math.PI / 2); cg.translate(0, 0, 11); this.geos.push(cg);
      const c = new THREE.Mesh(cg, cm); c.rotation.x = 0.1; c.renderOrder = 5; s.add(c);
      const sm = new THREE.MeshBasicMaterial({ map: glowTex(), color: "#FFF2B0", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); this.mats.push(sm);
      const spotQ = flat(9, 13, sm); this.geos.push(spotQ.geometry); spotQ.position.set(0, -g.roof - 0.2, 16); spotQ.renderOrder = 4; s.add(spotQ);
    }
    if (kind === "gang" || kind === "player" || kind === "job") {
      const um = new THREE.MeshBasicMaterial({ map: glowTex(), color: kind === "gang" ? "#FF2A1A" : kind === "job" ? "#3AE8C8" : paint, transparent: true, opacity: kind === "player" ? 0.35 : 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); this.mats.push(um);
      const u = flat(g.wid * 2.2, g.len * 1.5, um); this.geos.push(u.geometry); u.position.y = 0.05; u.renderOrder = 3; this.group.add(u); this.under = u;
    }
    const sm2 = new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.85 }); this.mats.push(sm2);
    this.shadow = flat(g.wid * 1.5, g.len * 1.25, sm2); this.geos.push(this.shadow.geometry); this.shadow.position.y = 0.04; this.shadow.renderOrder = 2; this.group.add(this.shadow);
  }
  setGun(id: GunId) {
    if (this.turret) { this.body.remove(this.turret); this.turret.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
    const gd = gunOf(id), t = new THREE.Group(); t.position.set(0, this.roof + 0.02, -0.15);
    const twin = id === "twin" || id === "minigun", big = id === "rocket" || id === "plasma";
    const parts = [cyl(0.32, 0.38, 0.18, 10, "#2A2C34", 0, 0.09, 0), box(0.46, 0.26, 0.6, "#3A3C46", 0, 0.3, 0.05)];
    if (id === "rocket") for (const x of [-0.14, 0.14]) for (const y of [0.28, 0.48]) parts.push(cyl(0.09, 0.09, 0.8, 8, "#5A5C66", x, y, 0.3, Math.PI / 2, 0, 0));
    else if (id === "tesla") parts.push(cyl(0.06, 0.06, 0.7, 6, "#C8C8D0", 0, 0.62, 0), sphere(0.16, gd.col, 0, 1.0, 0, 1, 1, 1, 8), cyl(0.12, 0.12, 0.08, 10, "#B87A3A", 0, 0.7, 0), cyl(0.12, 0.12, 0.08, 10, "#B87A3A", 0, 0.82, 0));
    else if (id === "plasma") parts.push(cyl(0.2, 0.26, 1.0, 12, "#2A3A6A", 0, 0.36, 0.5, Math.PI / 2, 0, 0), sphere(0.2, gd.col, 0, 0.36, 1.0, 1, 1, 1, 8));
    else if (id === "laser") parts.push(cyl(0.07, 0.1, 1.1, 8, "#E8E8F0", 0, 0.34, 0.55, Math.PI / 2, 0, 0), sphere(0.08, gd.col, 0, 0.34, 1.12, 1, 1, 1, 6));
    else if (id === "scatter") parts.push(cyl(0.11, 0.11, 0.9, 8, "#2A2A2A", 0, 0.34, 0.45, Math.PI / 2, 0, 0));
    else for (const x of twin ? [-0.12, 0.12] : [0]) parts.push(cyl(0.05, 0.05, id === "minigun" ? 0.9 : 0.75, 6, "#1A1A1E", x, 0.34, 0.45, Math.PI / 2, 0, 0));
    if (big) parts.push(box(0.5, 0.06, 0.5, gd.col, 0, 0.44, -0.1));
    const g = merge(parts); const m = new THREE.Mesh(g, this.trimMat); m.castShadow = true; t.add(m);
    this.body.add(t); this.turret = t;
  }
  setPaint(c: string) { (this.paintMat as THREE.MeshStandardMaterial).color.set(c); }
  /** follow the simulated car: position, heading, body roll and pitch, wheels, lights */
  sync(car: Car, dt: number, y: number, nitro = false, aim = NaN) {
    this.group.position.set(car.x, y, car.z); this.group.rotation.y = car.a;
    const sp = car.speed, roll = THREE.MathUtils.clamp(-car.yaw * Math.abs(sp) * 0.006, -0.09, 0.09), pitch = THREE.MathUtils.clamp(-car.accel * 0.006, -0.06, 0.06);
    this.body.rotation.z += (roll - this.body.rotation.z) * Math.min(1, 8 * dt); this.body.rotation.x += (pitch - this.body.rotation.x) * Math.min(1, 8 * dt);
    this.spin += (sp / Math.max(0.2, this.wr)) * dt;
    for (const w of this.wheels) w.rotation.x = this.spin;
    for (const s of this.steer) s.rotation.y = car.wheel;
    const braking = car.input.gas < -0.05 && sp > 0.5, rev = sp < -0.3;
    this.tailMat.color.set(braking ? "#FF2A3A" : "#8A1018"); this.revMat.color.set(rev ? "#F2F2F2" : "#000000");
    for (const f of this.flames) { f.visible = nitro; if (nitro) f.scale.set(1, 1, 0.7 + Math.random() * 0.6); }
    if (this.turret && !Number.isNaN(aim)) { const want = aim - car.a; let d = Math.atan2(Math.sin(want - this.turret.rotation.y), Math.cos(want - this.turret.rotation.y)); this.turret.rotation.y += d * Math.min(1, 12 * dt); d = 0; void d; }
  }
  /** the patrol's flashing bar and the sweep of its searchlight (angle relative to the car) */
  patrol(t: number, sweep: number, blind: boolean) {
    if (this.bar.length) { const on = Math.floor(t * 6) % 2 === 0; this.bar[0].color.set(on ? "#FFB03A" : "#3A2A10"); this.bar[1].color.set(on ? "#102A5A" : "#3A8AFF"); }
    if (this.search) { this.search.rotation.y = sweep; this.search.visible = !blind; }
  }
  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); if (this.turret) this.turret.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
}

/** a cheap traffic car: one painted mesh and one trim mesh (wheels baked in), plus a blob shadow */
export class TrafficRig {
  group = new THREE.Group(); private paint: THREE.Material; private shadowM: THREE.Material; private sh: THREE.Mesh; tail: THREE.MeshBasicMaterial;
  constructor(bodyId: Body, paint: string, lite: boolean, trim: THREE.Material) {
    const g = parkedGeo(bodyId, lite ? 0 : 1);
    this.paint = lite ? new THREE.MeshLambertMaterial({ vertexColors: true, color: paint }) : new THREE.MeshStandardMaterial({ vertexColors: true, color: paint, metalness: 0.16, roughness: 0.34 });
    const a = new THREE.Mesh(g.paint, this.paint), b = new THREE.Mesh(g.trim, trim); a.castShadow = b.castShadow = !lite;
    this.group.add(a, b);
    const d = carOf(bodyId);
    this.shadowM = new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.8 });
    this.sh = flat(d.wid * 1.5, d.len * 1.25, this.shadowM); this.sh.position.y = 0.04; this.sh.renderOrder = 2; this.group.add(this.sh);
    this.tail = new THREE.MeshBasicMaterial({ color: "#FF2A3A", toneMapped: false });
  }
  dispose() { this.group.removeFromParent(); this.paint.dispose(); this.shadowM.dispose(); this.sh.geometry.dispose(); this.tail.dispose(); }
}

/** someone on foot: Rook or a guard, with a walk cycle, a torch beam for guards and a blob shadow */
export class PersonRig {
  p: Person; group: THREE.Group; private phase = 0; torch: THREE.Mesh | null = null; private mats: THREE.Material[] = []; private geos: THREE.BufferGeometry[] = []; dive = 0;
  constructor(kind: "rook" | "guard") {
    this.p = person(kind); this.group = this.p.group;
    this.p.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; this.geos.push(o.geometry); } });
    const sm = new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.8 }); this.mats.push(sm);
    const sh = flat(1.1, 1.1, sm); this.geos.push(sh.geometry); sh.position.y = 0.03; this.group.add(sh);
    if (kind === "guard") {
      const cm = new THREE.MeshBasicMaterial({ color: "#FFF4C0", transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); this.mats.push(cm);
      const cg = new THREE.ConeGeometry(3.6, 11, 16, 1, true); cg.rotateX(Math.PI / 2); cg.translate(0, 0, 5.5); this.geos.push(cg);
      const c = new THREE.Mesh(cg, cm); c.position.set(0.3, 1.1, 0.2); c.rotation.x = 0.12; c.renderOrder = 5; this.group.add(c); this.torch = c;
      const gm = new THREE.MeshBasicMaterial({ map: glowTex(), color: "#FFF4C0", transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); this.mats.push(gm);
      const g = flat(5, 7, gm); this.geos.push(g.geometry); g.position.set(0.3, 0.05, 8.5); g.renderOrder = 4; this.group.add(g);
    }
  }
  /** speed in m/s drives the swing of arms and legs */
  animate(dt: number, speed: number) {
    const p = this.p;
    if (this.dive > 0) { this.dive -= dt; p.body.rotation.x = -1.2; p.legL.rotation.x = p.legR.rotation.x = -1; return; }
    p.body.rotation.x *= 0.8;
    this.phase += dt * (3 + speed * 2.2);
    const sw = Math.min(1, speed / 4) * 0.75, s = Math.sin(this.phase) * sw;
    p.legL.rotation.x = s; p.legR.rotation.x = -s; p.armL.rotation.x = -s * 0.8; p.armR.rotation.x = s * 0.8;
    p.body.position.y = Math.abs(Math.cos(this.phase)) * 0.06 * sw;
  }
  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); }
}

/** a boss machine's rig */
export class BossRig {
  m: BossModel; group: THREE.Group; private shadow: THREE.Mesh; private sm: THREE.Material;
  constructor(kind: BossKind, len: number, wid: number) {
    this.m = bossModel(kind); this.group = new THREE.Group(); this.group.add(this.m.group);
    this.m.group.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
    this.sm = new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.9 });
    this.shadow = flat(wid * 1.8, len * 1.4, this.sm); this.shadow.position.y = 0.05; this.group.add(this.shadow);
  }
  sync(x: number, z: number, a: number, t: number, dt: number, aim: number, hurt: number) {
    const fly = this.m.fly;
    this.group.position.set(x, 0, z); this.group.rotation.y = a;
    this.m.group.position.y = fly ? 10 + Math.sin(t * 1.3) * 0.8 : 0;
    this.m.group.rotation.z = fly ? Math.sin(t * 0.9) * 0.08 : 0;
    this.shadow.scale.setScalar(fly ? 0.7 : 1);
    for (const s of this.m.spin) s.rotation.y += dt * (fly ? 30 : 14);
    if (this.m.swing) this.m.swing.rotation.x = Math.sin(t * 2.2) * 0.9;
    for (const g of this.m.guns) g.rotation.y = aim - a;
    (this.m.core.material as THREE.MeshBasicMaterial).color.setHSL(0.13, 1, 0.5 + 0.25 * Math.sin(t * 8) + hurt * 0.3);
  }
  dispose() { this.group.removeFromParent(); this.m.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); this.shadow.geometry.dispose(); this.sm.dispose(); }
}

/** the job markers: the key beacon over the car to take, the glowing bay, the GPS chevrons and the arrow over the car */
export class Markers {
  group = new THREE.Group();
  key = new THREE.Group(); bay = new THREE.Group(); arrow: THREE.Mesh;
  private keyIcon: THREE.Mesh; private keyRing: THREE.Mesh; private bayQuad: THREE.Mesh; private bayMat: THREE.MeshBasicMaterial; private pillar: THREE.Mesh; private pillarMat: THREE.MeshBasicMaterial; private dirArrow: THREE.Mesh;
  private gps: THREE.InstancedMesh; private gpsN = 0; private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);
  private stuff: { dispose(): void }[] = [];
  constructor() {
    const keep = <T extends { dispose(): void }>(x: T) => { this.stuff.push(x); return x; };
    // key beacon: a spinning key over the car, a ring on the ground and a light pillar
    const km = keep(new THREE.MeshBasicMaterial({ color: "#3AE8C8", toneMapped: false }));
    const kg = keep(merge([sphere(0.36, "#FFFFFF", 0, 0.5, 0, 1, 1, 0.35, 10), box(0.16, 0.8, 0.12, "#FFFFFF", 0, -0.1, 0), box(0.28, 0.1, 0.12, "#FFFFFF", 0.12, -0.3, 0), box(0.22, 0.1, 0.12, "#FFFFFF", 0.1, -0.12, 0)]));
    this.keyIcon = new THREE.Mesh(kg, km); this.keyIcon.position.y = 3.6; this.key.add(this.keyIcon);
    const rm = keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(ringCanvas())), color: "#3AE8C8", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.keyRing = flat(5, 5, rm); keep(this.keyRing.geometry); this.keyRing.position.y = 0.2; this.key.add(this.keyRing);
    const pm = keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(pillarCanvas())), color: "#3AE8C8", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0.6 }));
    const kp = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.7, 0.7, 30, 12, 1, true)), pm); kp.position.y = 15; kp.renderOrder = 6; this.key.add(kp);
    // the bay: the animated outline with chevrons, a light pillar and an arrow for reverse jobs
    this.bayMat = keep(new THREE.MeshBasicMaterial({ map: bayTex(), color: "#3AE8C8", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.bayQuad = flat(1, 1, this.bayMat); keep(this.bayQuad.geometry); this.bayQuad.position.y = 0.2; this.bayQuad.renderOrder = 4; this.bay.add(this.bayQuad);
    this.pillarMat = keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(pillarCanvas())), color: "#3AE8C8", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0.75 }));
    this.pillar = new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 1, 40, 16, 1, true)), this.pillarMat); this.pillar.position.y = 20; this.pillar.renderOrder = 6; this.bay.add(this.pillar);
    const am = keep(new THREE.MeshBasicMaterial({ color: "#FFE03A", toneMapped: false, transparent: true, opacity: 0.9 }));
    const ag = keep(new THREE.ShapeGeometry(arrowShape())); ag.rotateX(-Math.PI / 2);
    this.dirArrow = new THREE.Mesh(ag, am); this.dirArrow.position.y = 0.25; this.dirArrow.visible = false; this.bay.add(this.dirArrow);
    // the arrow floating over the car toward the goal
    const fm = keep(new THREE.MeshBasicMaterial({ color: "#3AE8C8", toneMapped: false, transparent: true, opacity: 0.92, depthTest: false }));
    const fg = keep(new THREE.ShapeGeometry(arrowShape())); fg.rotateX(-Math.PI / 2); fg.scale(0.9, 1, 0.9);
    this.arrow = new THREE.Mesh(fg, fm); this.arrow.renderOrder = 10; this.group.add(this.arrow);
    // GPS chevrons along the route
    const gm = keep(new THREE.MeshBasicMaterial({ color: "#3AE8C8", transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const cg = keep(new THREE.ShapeGeometry(chevronShape())); cg.rotateX(-Math.PI / 2);
    this.gps = new THREE.InstancedMesh(cg, gm, 120); this.gps.count = 0; this.gps.frustumCulled = false; this.gps.renderOrder = 4; this.group.add(this.gps);
    this.group.add(this.key, this.bay);
    this.key.visible = false; this.bay.visible = false;
  }
  setColor(c: string) { this.bayMat.color.set(c); this.pillarMat.color.set(c); (this.arrow.material as THREE.MeshBasicMaterial).color.set(c); (this.gps.material as THREE.MeshBasicMaterial).color.set(c); }
  showKey(x: number, z: number, y: number) { this.key.visible = true; this.key.position.set(x, y, z); }
  hideKey() { this.key.visible = false; }
  showBay(x: number, z: number, a: number, hw: number, hl: number, y: number, reverse: boolean) {
    this.bay.visible = true; this.bay.position.set(x, y, z); this.bay.rotation.y = a;
    this.bayQuad.scale.set(hw * 2, hl * 2, 1); this.pillar.scale.set(Math.max(hw, 1.2), 1, Math.max(hw, 1.2));
    this.dirArrow.visible = reverse; this.dirArrow.rotation.y = Math.PI; this.dirArrow.scale.setScalar(Math.min(hw, 1.4));
  }
  hideBay() { this.bay.visible = false; }
  /** state: 0 idle, 0..1 parking progress, 2 locked in */
  update(t: number, progress: number) {
    this.keyIcon.rotation.y = t * 2.5; this.keyIcon.position.y = 3.6 + Math.sin(t * 3) * 0.25;
    const s = 1 + 0.15 * Math.sin(t * 4); this.keyRing.scale.set(s, s, 1);
    const p = Math.max(0, Math.min(1, progress));
    this.bayMat.opacity = 0.55 + 0.35 * Math.sin(t * 5) * (1 - p) + p * 0.4;
    this.pillarMat.opacity = 0.75 * (1 - p * 0.7);
    if (this.bayMat.map) this.bayMat.map.offset.y = 0;
  }
  /** the GPS path as a list of points (x, z) */
  setRoute(pts: number[], y: (x: number, z: number) => number) {
    let n = 0;
    for (let i = 0; i + 3 < pts.length && n < 120; i += 2) {
      const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], d = Math.hypot(bx - ax, bz - az); if (d < 0.5) continue;
      const a = Math.atan2(bx - ax, bz - az);
      for (let s = 2; s < d && n < 120; s += 4) { const x = ax + ((bx - ax) * s) / d, z = az + ((bz - az) * s) / d; this.q.setFromAxisAngle(Y, a); this.m4.compose(this.v.set(x, y(x, z) + 0.08, z), this.q, this.s); this.gps.setMatrixAt(n++, this.m4); }
    }
    this.gps.count = n; this.gpsN = n; this.gps.instanceMatrix.needsUpdate = true;
  }
  clearRoute() { this.gps.count = 0; this.gpsN = 0; }
  dispose() { this.group.removeFromParent(); for (const s of this.stuff) s.dispose(); this.gps.dispose(); }
}
const Y = new THREE.Vector3(0, 1, 0);
function ringCanvas() { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; g.strokeStyle = "#fff"; g.lineWidth = 8; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.lineWidth = 3; g.setLineDash([10, 8]); g.beginPath(); g.arc(64, 64, 40, 0, 7); g.stroke(); return c; }
function pillarCanvas() { const c = document.createElement("canvas"); c.width = 8; c.height = 128; const g = c.getContext("2d")!; const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.6, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,.9)"); g.fillStyle = gr; g.fillRect(0, 0, 8, 128); return c; }
function arrowShape() { const s = new THREE.Shape(); s.moveTo(0, 1.4); s.lineTo(1, 0.2); s.lineTo(0.38, 0.2); s.lineTo(0.38, -1.1); s.lineTo(-0.38, -1.1); s.lineTo(-0.38, 0.2); s.lineTo(-1, 0.2); s.closePath(); return s; }
function chevronShape() { const s = new THREE.Shape(); s.moveTo(0, 0.7); s.lineTo(0.8, -0.1); s.lineTo(0.5, -0.4); s.lineTo(0, 0.1); s.lineTo(-0.5, -0.4); s.lineTo(-0.8, -0.1); s.closePath(); return s; }
export { cone };
