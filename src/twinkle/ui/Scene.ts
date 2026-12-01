// The Twinkle Tap scene in 3D (three.js). A nebula sky with a field of tiny stars; the home moon (with a little
// astronaut) floats behind the play area. Puffy smiling stars wander about — tap one: it squishes, squints happily,
// throws a burst of stardust that streams up to the counter, and zips off to a new spot (a tapped star needs a moment
// before it can be tapped again). Golden stars dash through now and then; alien saucers along the bottom zap stars
// with lasers; planets drift and bounce off the edges and burst with a big bonus when tapped; meteors streak across in
// meteor sectors; the giant boss star sits in the middle in boss sectors. Powers: Star Rain, Star Chain, Overdrive and
// Meteor Storm. The camera sways gently, punches in on big combos and the boss, and the warp to the next sector is a
// hyperspace jump (the sky's stars stretch into streaks). The economy lives in the app; the scene only says what was
// tapped and where. A bot (card clip, QA) taps like a quick player.
import * as THREE from "three";
import { antialiasFor, autoQuality, FrameGovernor, pixelRatioFor } from "@/lib/perf";
import type { Galaxy, Kind } from "../stage";
import { makeBoss, makeHome, makeMeteor, makePlanet, makeSaucer, makeStar, nebulaTex, sparkTex, type StarModel } from "./models";

export type TapWhat = "star" | "gold" | "planet" | "meteor" | "rain" | "chain" | "boss";
export type SceneEvent = { e: "tap"; what: TapWhat; x: number; y: number; idx: number } | { e: "laser"; x: number; y: number } | { e: "warped" };
export type SceneSound = "tap" | "gold" | "planet" | "meteor" | "laser" | "boss" | "zip" | "warp" | "rain" | "chain";
export interface SceneHooks { canPlay: () => boolean; event: (e: SceneEvent) => void; sound: (s: SceneSound, pan: number, n?: number) => void }

interface Star { m: StarModel; p: THREE.Vector3; home: THREE.Vector3; to: THREE.Vector3; from: THREE.Vector3; zip: number; cool: number; t: number; squish: number; blink: number; kind: "star" | "gold" | "rain"; life: number; on: boolean; seed: number; chained: boolean; base: number; grow: number }
interface Planet { g: THREE.Group; v: THREE.Vector3; cool: number; squish: number; on: boolean }
interface Meteor { g: THREE.Group; p: THREE.Vector3; v: THREE.Vector3; on: boolean; spin: number }
interface Dust { s: THREE.Sprite; p0: THREE.Vector3; c: THREE.Vector3; t: number; dur: number; on: boolean }
interface Beam { m: THREE.Mesh; t: number; on: boolean }
const MAXSTARS = 12, MAXRAIN = 26, MAXSHIPS = 8, MAXPLANETS = 6, MAXMET = 10, MAXDUST = 180, NFIELD = 900;

export class TwinkleScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
  private sky: THREE.Mesh; private skyMat: THREE.MeshBasicMaterial;
  private field: THREE.Points; private streaks: THREE.LineSegments; private fieldPos: Float32Array; private streakPos: Float32Array;
  private home = makeHome();
  private stars: Star[] = []; private rain: Star[] = []; private gold: Star;
  private boss: ReturnType<typeof makeBoss>; private bossRing: THREE.Mesh; private ringGeos: THREE.RingGeometry[] = []; private bossOn = false; private bossShake = 0; private bossFrac = 1; private bossBurst = 0;
  private ships: { g: THREE.Group; x: number; v: number; next: number; on: boolean }[] = [];
  private planets: Planet[] = [];
  private meteors: Meteor[] = [];
  private dust: Dust[] = [];
  private beams: Beam[] = [];
  private chainLine: THREE.Mesh;
  // layout (world units at z = 0)
  private rect = { x0: -4, x1: 4, y0: -2, y1: 3 };
  private hud = new THREE.Vector3(-3, 4, 0);
  private w = 1; private h = 1;
  // state
  private nStars = 2; private nShips = 0; private nPlanets = 0; private kind: Kind = "dust";
  private goldNext = 6; private meteorNext = 3; private rainLeft = 0; private rainNext = 0; private chainT = 0; private overT = 0; private stormT = 0; private stormNext = 0;
  private punch = 0; private warpT = -1; private warpFired = false; private shake = 0;
  bot = false; private botNext = 0;
  private raf = 0; private last = 0; private disposed = false; private visible = true;
  private ro: ResizeObserver; private io: IntersectionObserver; private gov: FrameGovernor;
  private v3 = new THREE.Vector3(); private v3b = new THREE.Vector3(); private col = new THREE.Color();

  constructor(private el: HTMLElement, private hooks: SceneHooks) {
    const q = autoQuality();
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(q), powerPreference: "high-performance", stencil: false });
    const pr = pixelRatioFor(q);
    this.renderer.setPixelRatio(pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { display: "block", touchAction: "none", width: "100%", height: "100%" });
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x5a4a8a, 1.4));
    const key = new THREE.DirectionalLight(0xfff4e8, 1.4); key.position.set(-3, 5, 8); this.scene.add(key);
    // the sky: a nebula sphere and a field of tiny stars (which stretch into streaks in a warp)
    this.skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), this.skyMat); this.scene.add(this.sky);
    this.fieldPos = new Float32Array(NFIELD * 3); this.streakPos = new Float32Array(NFIELD * 6);
    for (let i = 0; i < NFIELD; i++) { this.fieldPos[i * 3] = (Math.random() - 0.5) * 120; this.fieldPos[i * 3 + 1] = (Math.random() - 0.5) * 80; this.fieldPos[i * 3 + 2] = -10 - Math.random() * 100; }
    const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.BufferAttribute(this.fieldPos, 3));
    this.field = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.35, map: sparkTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffffff" }));
    this.scene.add(this.field);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(this.streakPos, 3));
    this.streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: "#e8f0ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.streaks.frustumCulled = false; this.scene.add(this.streaks);
    this.home.g.position.set(0, -0.6, -4.5); this.home.g.scale.setScalar(1.1); this.scene.add(this.home.g);
    // stars, the golden star, rain stars
    for (let i = 0; i < MAXSTARS; i++) this.stars.push(this.newStar("#ffe45a", "star"));
    for (let i = 0; i < MAXRAIN; i++) this.rain.push(this.newStar("#ffffff", "rain"));
    this.gold = this.newStar("#ffc83a", "gold", true);
    this.boss = makeBoss("#ffd23a"); this.boss.g.visible = false; this.boss.g.scale.setScalar(3.2); this.scene.add(this.boss.g);
    for (let k = 0; k <= 40; k++) this.ringGeos.push(new THREE.RingGeometry(0.62, 0.68, 48, 1, Math.PI / 2, Math.max(0.001, (Math.PI * 2 * k) / 40)));
    this.bossRing = new THREE.Mesh(this.ringGeos[40], new THREE.MeshBasicMaterial({ color: "#ff4a7a", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    this.bossRing.position.z = -0.1; this.boss.g.add(this.bossRing);
    for (let i = 0; i < MAXSHIPS; i++) { const g = makeSaucer(["#5ad0ff", "#ff5aa0", "#ffd23a", "#7af07a"][i % 4]); g.visible = false; g.scale.setScalar(0.85); this.scene.add(g); this.ships.push({ g, x: 0, v: (i % 2 ? 1 : -1) * (0.6 + i * 0.07), next: 0.5 + i * 0.3, on: false }); }
    for (let i = 0; i < MAXMET; i++) { const m = makeMeteor(); m.g.visible = false; this.scene.add(m.g); this.meteors.push({ g: m.g, p: new THREE.Vector3(), v: new THREE.Vector3(), on: false, spin: 0 }); }
    const dmat = new THREE.SpriteMaterial({ map: sparkTex(), color: "#ffe680", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < MAXDUST; i++) { const s = new THREE.Sprite(dmat); s.visible = false; s.scale.setScalar(0.28); this.scene.add(s); this.dust.push({ s, p0: new THREE.Vector3(), c: new THREE.Vector3(), t: 0, dur: 0.6, on: false }); }
    for (let i = 0; i < MAXSHIPS; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: "#ff5a7a", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; this.scene.add(m); this.beams.push({ m, t: 0, on: false }); }
    this.chainLine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: "#8affff", transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.chainLine.visible = false; this.scene.add(this.chainLine);
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(pr * k); this.resize(); });
    const cv = this.renderer.domElement;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); this.tapAt(e.clientX - r.left, e.clientY - r.top); });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); }); this.io.observe(el);
    document.addEventListener("visibilitychange", this.kick);
    this.resize();
    for (const s of this.stars) this.place(s, true);
    this.kick();
  }
  private newStar(color: string, kind: Star["kind"], gold = false): Star {
    const m = makeStar(color, gold); m.g.visible = false; this.scene.add(m.g);
    const p = new THREE.Vector3();
    return { m, p, home: new THREE.Vector3(), to: new THREE.Vector3(), from: new THREE.Vector3(), zip: 1, cool: 0, t: Math.random() * 10, squish: 0, blink: 2 + Math.random() * 3, kind, life: 0, on: false, seed: Math.random() * 100, chained: false, base: kind === "rain" ? 0.6 : gold ? 1.2 : 1, grow: 1 };
  }

  // ------------------------------------------------------------ layout
  private resize() {
    this.w = this.el.clientWidth || 360; this.h = this.el.clientHeight || 640;
    this.renderer.setSize(this.w, this.h, false);
    const a = this.w / this.h;
    this.camera.aspect = a; this.camera.fov = a < 0.8 ? 62 : 50; this.camera.updateProjectionMatrix();
    const dist = 12, hh = Math.tan((this.camera.fov * Math.PI) / 360) * dist, hw = hh * a;
    // keep the stars between the HUD (top) and the upgrade bar (bottom)
    const top = a < 0.8 ? 0.24 : 0.2, bot = a < 0.8 ? 0.34 : 0.28;
    this.rect = { x0: -hw + 0.9, x1: hw - 0.9, y0: -hh + bot * 2 * hh + 0.6, y1: hh - top * 2 * hh - 0.4 };
    this.kick();
  }
  /** where the stardust counter is on screen (the stardust flies there) */
  setHud(sx: number, sy: number) { this.toWorld(sx, sy, this.hud); }
  private toWorld(sx: number, sy: number, out: THREE.Vector3) {
    this.v3.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const t = -this.camera.position.z / this.v3.z; out.copy(this.camera.position).addScaledVector(this.v3, t); return out;
  }
  screenOf(p: THREE.Vector3) { this.v3b.copy(p).project(this.camera); return { x: (this.v3b.x * 0.5 + 0.5) * this.w, y: (-this.v3b.y * 0.5 + 0.5) * this.h }; }
  private rnd(out: THREE.Vector3, margin = 0) { const r = this.rect; return out.set(r.x0 + margin + Math.random() * (r.x1 - r.x0 - 2 * margin), r.y0 + margin + Math.random() * (r.y1 - r.y0 - 2 * margin), (Math.random() - 0.5) * 1.2); }
  private place(s: Star, now = false) {
    this.rnd(s.to, 0.2);
    // not right on top of the boss
    if (this.bossOn && Math.abs(s.to.x) < 2.2 && Math.abs(s.to.y - this.bossY()) < 2.2) s.to.x = (s.to.x < 0 ? -1 : 1) * (2.4 + Math.random() * Math.max(0.1, this.rect.x1 - 2.6));
    if (now) { s.p.copy(s.to); s.home.copy(s.to); s.zip = 1; } else { s.from.copy(s.p); s.zip = 0; }
  }
  private bossY() { return (this.rect.y0 + this.rect.y1) / 2 + 0.3; }

  // ------------------------------------------------------------ what the app sets
  setGalaxy(g: Galaxy, seed: number) {
    this.skyMat.map?.dispose(); this.skyMat.map = nebulaTex(g.sky, seed); this.skyMat.needsUpdate = true;
    for (const s of this.stars) { s.m.mat.color.set(g.star); s.m.mat.emissive.set(g.star); (s.m.glow.material as THREE.SpriteMaterial).color.set(g.star); }
    for (const s of this.rain) { s.m.mat.color.set(g.star2); s.m.mat.emissive.set(g.star2); (s.m.glow.material as THREE.SpriteMaterial).color.set(g.star2); }
    this.boss.mat.color.set(g.star2); this.boss.mat.emissive.set(g.star2); (this.boss.glow.material as THREE.SpriteMaterial).color.set(g.star2);
    for (const p of this.planets) this.scene.remove(p.g);
    this.planets = [];
    for (let i = 0; i < MAXPLANETS; i++) {
      const col = this.col.set(g.planet).offsetHSL((i * 0.11) % 1, 0, (i % 3) * 0.05 - 0.04).getStyle();
      const pl = makePlanet(col, g.ring, i + seed); pl.g.visible = false; pl.g.scale.setScalar(0.62 + (i % 3) * 0.08); this.scene.add(pl.g);
      const a = Math.random() * Math.PI * 2;
      this.planets.push({ g: pl.g, v: new THREE.Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.7, 0), cool: 0, squish: 0, on: false });
    }
    this.setLoadout(this.nStars, this.nShips, this.nPlanets, true);
    this.kick();
  }
  setLoadout(stars: number, ships: number, planets: number, force = false) {
    if (!force && stars === this.nStars && ships === this.nShips && planets === this.nPlanets) return;
    this.nStars = stars; this.nShips = ships; this.nPlanets = planets;
    this.stars.forEach((s, i) => { const on = i < stars; if (on && !s.on) { this.place(s, true); s.grow = 0; } s.on = on; s.m.g.visible = on; });
    this.ships.forEach((s, i) => { const on = i < ships; if (on && !s.on) s.x = this.rect.x0 + Math.random() * (this.rect.x1 - this.rect.x0); s.on = on; s.g.visible = on; });
    this.planets.forEach((p, i) => { const on = i < planets; if (on && !p.on) this.rnd(p.g.position, 1).setZ(-0.8 - (i % 2) * 0.6); p.on = on; p.g.visible = on; });
    this.kick();
  }
  setKind(kind: Kind) {
    this.kind = kind;
    this.goldNext = kind === "gold" ? 1.5 : 5 + Math.random() * 4; this.meteorNext = 1.5;
    this.bossOn = kind === "boss"; this.boss.g.visible = this.bossOn; this.bossFrac = 1; this.bossBurst = 0;
    if (this.bossOn) { this.boss.g.position.set(0, this.bossY(), -0.6); this.boss.g.scale.setScalar(0.1); this.punch = 1; for (const s of this.stars) if (s.on) this.place(s); }
    this.kick();
  }
  setBoss(frac: number) { this.bossFrac = Math.max(0, frac); }
  bossBreak() {
    if (!this.bossOn) return;
    this.bossOn = false; this.bossBurst = 1; this.shake = 0.9; this.punch = 1;
    const p = this.boss.g.position;
    for (let k = 0; k < 40; k++) this.spawnDust(this.v3.set(p.x + (Math.random() - 0.5) * 3, p.y + (Math.random() - 0.5) * 3, 0), k * 0.008);
    this.hooks.sound("boss", 0, 1);
    this.kick();
  }
  power(name: "rain" | "chain" | "over" | "storm") {
    if (name === "rain") { this.rainLeft = MAXRAIN; this.hooks.sound("rain", 0); }
    if (name === "chain") {
      let best: Star | null = null;
      for (const s of this.stars) if (s.on && (!best || s.p.length() < best.p.length())) best = s;
      if (best) { best.chained = true; best.zip = 1; best.to.set(0, (this.rect.y0 + this.rect.y1) / 2, 0.4); best.from.copy(best.p); best.zip = 0; this.chainT = 10; this.hooks.sound("chain", 0); }
    }
    if (name === "over") this.overT = 10;
    if (name === "storm") { this.stormT = 4; this.stormNext = 0; }
    this.kick();
  }
  /** the hyperspace jump to the next sector; `mid` runs at the flash */
  warp() { this.warpT = 0; this.warpFired = false; this.hooks.sound("warp", 0); this.kick(); }

  // ------------------------------------------------------------ tapping
  private tapAt(sx: number, sy: number) {
    if (!this.hooks.canPlay() || this.warpT >= 0) return;
    // the nearest thing under the finger (generous on phones)
    const slop = Math.max(26, Math.min(this.w, this.h) * 0.045);
    let best: { d: number; fn: () => void } | null = null;
    const consider = (p: THREE.Vector3, r: number, fn: () => void) => {
      const s = this.screenOf(p), d = Math.hypot(s.x - sx, s.y - sy) - r;
      if (d < slop && (!best || d < best.d)) best = { d, fn };
    };
    const px = (worldR: number, z: number) => (worldR / (Math.tan((this.camera.fov * Math.PI) / 360) * (this.camera.position.z - z))) * this.h * 0.5;
    if (this.gold.on && this.gold.cool <= 0) consider(this.gold.p, px(0.6, this.gold.p.z), () => this.hitStar(this.gold, "gold", -1));
    this.stars.forEach((s, i) => { if (s.on && (s.cool <= 0 || s.chained)) consider(s.p, px(0.55, s.p.z), () => this.hitStar(s, s.chained ? "chain" : "star", i)); });
    this.rain.forEach((s, i) => { if (s.on && s.cool <= 0) consider(s.p, px(0.4, s.p.z), () => this.hitStar(s, "rain", i)); });
    this.meteors.forEach((m, i) => { if (m.on) consider(m.p, px(0.5, m.p.z), () => this.hitMeteor(m, i)); });
    this.planets.forEach((p, i) => { if (p.on && p.cool <= 0) consider(p.g.position, px(0.75 * p.g.scale.x, p.g.position.z), () => this.hitPlanet(p, i)); });
    if (this.bossOn) consider(this.boss.g.position, px(1.4, this.boss.g.position.z), () => this.hitBoss());
    const b = best as { d: number; fn: () => void } | null;
    if (b) b.fn();
    this.kick();
  }
  private emit(what: TapWhat, p: THREE.Vector3, idx: number) { const s = this.screenOf(p); this.hooks.event({ e: "tap", what, x: s.x, y: s.y, idx }); }
  private hitStar(s: Star, what: TapWhat, idx: number) {
    s.squish = 1; s.blink = -0.25;
    const n = what === "gold" ? 16 : what === "rain" ? 3 : this.overT > 0 ? 9 : 6;
    for (let k = 0; k < n; k++) this.spawnDust(s.p, k * 0.012);
    this.emit(what, s.p, idx);
    this.hooks.sound(what === "gold" ? "gold" : "tap", this.pan(s.p.x));
    if (what === "chain") return;            // a chained star stays put
    if (what === "rain") { s.on = false; s.m.g.visible = false; return; }
    if (what === "gold") { s.cool = 99; s.from.copy(s.p); this.v3.set(s.p.x < 0 ? this.rect.x1 + 3 : this.rect.x0 - 3, s.p.y + 2, 0); s.to.copy(this.v3); s.zip = 0; s.life = 0.6; return; }
    s.cool = 0.38; this.place(s); this.hooks.sound("zip", this.pan(s.p.x));
  }
  private hitPlanet(p: Planet, idx: number) {
    p.cool = 2.5; p.squish = 1;
    for (let k = 0; k < 14; k++) this.spawnDust(p.g.position, k * 0.015);
    this.emit("planet", p.g.position, idx); this.hooks.sound("planet", this.pan(p.g.position.x));
  }
  private hitMeteor(m: Meteor, idx: number) {
    m.on = false; m.g.visible = false; this.shake = Math.max(this.shake, 0.25);
    for (let k = 0; k < 10; k++) this.spawnDust(m.p, k * 0.01);
    this.emit("meteor", m.p, idx); this.hooks.sound("meteor", this.pan(m.p.x));
  }
  private hitBoss() {
    this.bossShake = 1;
    for (let k = 0; k < 3; k++) this.spawnDust(this.v3.copy(this.boss.g.position).add(this.v3b.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 0.5)), k * 0.01);
    this.emit("boss", this.boss.g.position, 0); this.hooks.sound("boss", this.pan(0), 0);
  }
  private pan(x: number) { return Math.max(-0.8, Math.min(0.8, x / Math.max(1, this.rect.x1))); }
  private spawnDust(from: THREE.Vector3, delay: number) {
    let d: Dust | null = null; for (const x of this.dust) if (!x.on) { d = x; break; }
    if (!d) return;
    d.on = true; d.t = -delay; d.dur = 0.55 + Math.random() * 0.25;
    d.p0.copy(from).add(this.v3b.set((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, 0));
    d.c.copy(d.p0).add(this.v3b.set((Math.random() - 0.5) * 3, 1 + Math.random() * 2, 1));
    d.s.position.copy(d.p0); d.s.visible = false;
  }
  /** a quick player's tap, for the bot: golden star, meteor, chained star, boss, then the nearest ready star */
  private botTap() {
    let target: THREE.Vector3 | null = null;
    if (this.gold.on && this.gold.cool <= 0) target = this.gold.p;
    if (!target) for (const m of this.meteors) if (m.on && m.p.x > this.rect.x0 && m.p.x < this.rect.x1 && m.p.y < this.rect.y1) { target = m.p; break; }
    if (!target) for (const s of this.stars) if (s.on && s.chained) { target = s.p; break; }
    if (!target && this.bossOn && Math.random() < 0.6) target = this.boss.g.position;
    if (!target) for (const s of this.rain) if (s.on && s.cool <= 0) { target = s.p; break; }
    if (!target) for (const p of this.planets) if (p.on && p.cool <= 0 && Math.random() < 0.3) { target = p.g.position; break; }
    if (!target) { let bd = Infinity; for (const s of this.stars) { if (!s.on || s.cool > 0 || s.zip < 1) continue; const d = s.p.length(); if (d < bd) { bd = d; target = s.p; } } }
    if (target) { const s = this.screenOf(target); this.tapAt(s.x, s.y); }
  }

  // ------------------------------------------------------------ loop
  private inFrame = false; private again = false;
  private kick = () => { if (this.inFrame) { this.again = true; return; } if (!this.raf && !this.disposed && this.visible && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } };
  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    this.inFrame = true; this.again = false;
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
    const live = this.hooks.canPlay();
    const T = now / 1000;
    // stars wander; tapped ones zip to a new spot
    for (const s of this.stars) {
      if (!s.on) continue;
      this.moveStar(s, dt, T);
      if (s.chained && this.chainT <= 0) { s.chained = false; this.place(s); }
    }
    // the golden star
    if (live && !this.bossOn) {
      this.goldNext -= dt;
      if (this.goldNext <= 0 && !this.gold.on) {
        this.gold.on = true; this.gold.m.g.visible = true; this.gold.cool = 0; this.gold.life = this.kind === "gold" ? 4.5 : 3.6;
        this.gold.p.set(Math.random() < 0.5 ? this.rect.x0 - 1 : this.rect.x1 + 1, this.rect.y0 + Math.random() * (this.rect.y1 - this.rect.y0), 0.4);
        this.gold.home.copy(this.gold.p); this.place(this.gold); this.goldNext = this.kind === "gold" ? 2.6 + Math.random() * 1.4 : 7 + Math.random() * 6;
      }
    }
    if (this.gold.on) {
      this.gold.life -= dt;
      this.moveStar(this.gold, dt, T, 2.2);
      if (this.gold.zip >= 1 && this.gold.cool <= 0 && Math.random() < dt * 1.6) this.place(this.gold);
      this.gold.m.g.rotation.z += dt * 3;
      if (this.gold.life <= 0) { this.gold.on = false; this.gold.m.g.visible = false; }
    }
    // star rain
    if (this.rainLeft > 0) {
      // one at a time, from random heights above the top, so they fall as a shower, not a row
      this.rainNext -= dt;
      if (this.rainNext <= 0) for (const s of this.rain) if (!s.on) { s.on = true; s.m.g.visible = true; s.cool = 0; s.p.set(this.rect.x0 + Math.random() * (this.rect.x1 - this.rect.x0), this.rect.y1 + 0.8 + Math.random() * 1.5, (Math.random() - 0.5) * 1.5); s.life = 99; this.rainLeft--; this.rainNext = 0.11 + Math.random() * 0.1; break; }
    }
    for (const s of this.rain) {
      if (!s.on) continue;
      s.p.y -= dt * 1.6; s.p.x += Math.sin(T * 2 + s.seed) * dt * 0.6; s.m.g.rotation.z += dt * 2;
      s.m.g.position.copy(s.p);
      if (s.p.y < this.rect.y0 - 1.5) { s.on = false; s.m.g.visible = false; }
    }
    // meteors: in meteor sectors, and in a Meteor Storm (which smashes stars on its way)
    if (live && (this.kind === "meteor" || this.stormT > 0)) {
      this.meteorNext -= dt; this.stormT = Math.max(0, this.stormT - dt);
      if (this.meteorNext <= 0) { this.launchMeteor(this.stormT > 0); this.meteorNext = this.stormT > 0 ? 0.3 : 1.9 + Math.random() * 1.2; }
    }
    for (const m of this.meteors) {
      if (!m.on) continue;
      m.p.addScaledVector(m.v, dt); m.g.position.copy(m.p); m.g.children[0].rotation.x += m.spin * dt;
      m.g.rotation.z = Math.atan2(m.v.y, m.v.x) + Math.PI / 2 + Math.PI;
      if (m.spin > 5) { for (let i = 0; i < this.stars.length; i++) { const s = this.stars[i]; if (s.on && s.cool <= 0 && s.p.distanceTo(m.p) < 0.8) this.hitStar(s, "star", i); } }
      if (m.p.y < this.rect.y0 - 4 || Math.abs(m.p.x) > this.rect.x1 + 6) { m.on = false; m.g.visible = false; }
    }
    // alien saucers zap stars
    for (const sh of this.ships) {
      if (!sh.on) continue;
      sh.x += sh.v * dt; if (sh.x < this.rect.x0 || sh.x > this.rect.x1) sh.v = -sh.v;
      sh.g.position.set(sh.x, this.rect.y0 - 1.0 + Math.sin(T * 2 + sh.v * 5) * 0.12, 0.6); sh.g.rotation.y += dt * 1.5;
      if (live) {
        sh.next -= dt;
        if (sh.next <= 0) {
          sh.next = 1.1 + Math.random() * 0.6;
          let t: Star | null = null; for (let k = 0; k < 4 && !t; k++) { const c = this.stars[(Math.random() * this.nStars) | 0]; if (c && c.on && c.zip >= 1) t = c; }
          const target = this.bossOn && Math.random() < 0.5 ? this.boss.g.position : t?.p;
          if (target) this.fire(sh.g.position, target);
        }
      }
    }
    for (const b of this.beams) { if (!b.on) continue; b.t -= dt; (b.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.t / 0.16); if (b.t <= 0) { b.on = false; b.m.visible = false; } }
    // planets drift and bounce off the edges
    for (const p of this.planets) {
      if (!p.on) continue;
      const g = p.g; g.position.addScaledVector(p.v, dt);
      const r = 0.75 * g.scale.x;
      if (g.position.x < this.rect.x0 + r || g.position.x > this.rect.x1 - r) { p.v.x = -p.v.x; g.position.x = Math.max(this.rect.x0 + r, Math.min(this.rect.x1 - r, g.position.x)); }
      if (g.position.y < this.rect.y0 + r || g.position.y > this.rect.y1 - r) { p.v.y = -p.v.y; g.position.y = Math.max(this.rect.y0 + r, Math.min(this.rect.y1 - r, g.position.y)); }
      g.rotation.y += dt * 0.4; p.cool -= dt; p.squish = Math.max(0, p.squish - dt * 3);
      const sq = 1 + Math.sin(p.squish * Math.PI * 3) * p.squish * 0.15; g.children[0].scale.set(sq, 2 - sq, sq);
    }
    // the boss
    if (this.bossOn || this.bossBurst > 0) {
      const b = this.boss.g;
      if (this.bossOn) {
        const target = 3.2 * (0.75 + 0.25 * this.bossFrac);
        b.scale.setScalar(b.scale.x + (target - b.scale.x) * Math.min(1, dt * 4));
        this.bossShake = Math.max(0, this.bossShake - dt * 5);
        b.position.x = Math.sin(T * 0.7) * 0.4 + (Math.random() - 0.5) * this.bossShake * 0.25;
        b.position.y = this.bossY() + Math.sin(T * 1.3) * 0.15;
        b.rotation.z = Math.sin(T * 1.1) * 0.12;
        this.boss.brows.position.y = 0.13 + Math.sin(T * 6) * 0.006;
        this.bossRing.geometry = this.ringGeos[Math.round(this.bossFrac * 40)];
      } else {
        this.bossBurst = Math.max(0, this.bossBurst - dt * 2.5);
        b.scale.setScalar(3.2 * (1 + (1 - this.bossBurst) * 0.6)); b.rotation.z += dt * 8;
        this.boss.mat.opacity = this.bossBurst; this.boss.mat.transparent = true;
        if (this.bossBurst <= 0) { b.visible = false; this.boss.mat.opacity = 1; this.boss.mat.transparent = false; }
      }
    }
    // the chain power: a glowing tether from the moon to the chained star
    this.chainT = Math.max(0, this.chainT - dt);
    let chained: Star | null = null; for (const s of this.stars) if (s.chained) chained = s;
    this.chainLine.visible = !!chained && this.chainT > 0;
    if (chained && this.chainLine.visible) this.beamBetween(this.chainLine, this.home.g.position, chained.p);
    this.overT = Math.max(0, this.overT - dt);
    // stardust streams up to the counter
    for (const d of this.dust) {
      if (!d.on) continue;
      d.t += dt; if (d.t < 0) continue;
      const u = Math.min(1, d.t / d.dur), e = u * u;
      d.s.visible = true;
      d.s.position.set((1 - u) * (1 - u) * d.p0.x + 2 * (1 - u) * u * d.c.x + e * this.hud.x, (1 - u) * (1 - u) * d.p0.y + 2 * (1 - u) * u * d.c.y + e * this.hud.y, (1 - u) * d.p0.z + u * 2);
      d.s.scale.setScalar(0.32 * (1 - u * 0.6));
      if (u >= 1) { d.on = false; d.s.visible = false; }
    }
    if (this.bot && live && this.warpT < 0) { this.botNext -= dt; if (this.botNext <= 0) { this.botNext = 0.17 + Math.random() * 0.08; this.botTap(); } }
    // the home moon turns; the astronaut waves
    this.home.g.rotation.y += dt * 0.15;
    const arm = this.home.bot.getObjectByName("armR"); if (arm) arm.rotation.z = 0.5 + Math.sin(T * 4) * 0.35;
    this.updateSky(dt);
    this.updateCamera(T, dt);
    this.renderer.render(this.scene, this.camera);
    this.inFrame = false;
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  };
  private moveStar(s: Star, dt: number, T: number, speed = 1) {
    s.t += dt; s.cool -= dt;
    if (s.zip < 1) {
      s.zip = Math.min(1, s.zip + dt * (s.kind === "gold" ? 2.8 : 3.2) * speed);
      const e = 1 - Math.pow(1 - s.zip, 3);
      s.p.lerpVectors(s.from, s.to, e); s.p.y += Math.sin(e * Math.PI) * 0.5;
      if (s.zip >= 1) s.home.copy(s.to);
    } else if (!s.chained) {
      s.p.set(s.home.x + Math.sin(s.t * 0.9 + s.seed) * 0.35, s.home.y + Math.cos(s.t * 1.1 + s.seed * 2) * 0.25, s.home.z);
    } else s.p.copy(s.to);
    const g = s.m.g; g.position.copy(s.p);
    // pop in, squash and stretch on a tap, a gentle tilt, blinking eyes (a happy squint right after a tap)
    s.grow = Math.min(1, s.grow + dt * 3);
    const sc = s.base * (1 - Math.pow(1 - s.grow, 3));
    s.squish = Math.max(0, s.squish - dt * 4);
    const sq = Math.sin(s.squish * Math.PI) * 0.35;
    g.scale.set(sc * (1 + sq), sc * (1 - sq * 0.7), sc);
    g.rotation.z = Math.sin(T * 1.4 + s.seed) * 0.18 + (s.zip < 1 ? (1 - s.zip) * 6 : 0);
    g.rotation.y = Math.sin(T * 0.8 + s.seed) * 0.35;
    s.blink -= dt; if (s.blink < -0.12) s.blink = 2 + Math.random() * 3;
    s.m.eyes.scale.y = s.blink < 0 ? 0.18 : 1;
    const glow = s.m.glow.material as THREE.SpriteMaterial; glow.opacity = (s.kind === "gold" ? 0.85 : 0.55) + Math.sin(T * 3 + s.seed) * 0.12 + (this.overT > 0 ? 0.3 : 0);
    if (s.chained) glow.opacity = 1;
  }
  private fire(from: THREE.Vector3, to: THREE.Vector3) {
    let b: Beam | null = null; for (const x of this.beams) if (!x.on) { b = x; break; }
    if (!b) return;
    b.on = true; b.t = 0.16; b.m.visible = true;
    this.beamBetween(b.m, from, to);
    for (let k = 0; k < 2; k++) this.spawnDust(to, k * 0.02);
    const s = this.screenOf(to); this.hooks.event({ e: "laser", x: s.x, y: s.y });
    this.hooks.sound("laser", this.pan(to.x));
  }
  private beamBetween(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    this.v3.subVectors(b, a); const L = this.v3.length();
    m.position.copy(a).addScaledVector(this.v3, 0.5); m.scale.set(1, L, 1);
    m.quaternion.setFromUnitVectors(this.v3b.set(0, 1, 0), this.v3.normalize());
  }
  private launchMeteor(storm: boolean) {
    let m: Meteor | null = null; for (const x of this.meteors) if (!x.on) { m = x; break; }
    if (!m) return;
    const fromLeft = Math.random() < 0.5;
    m.p.set(fromLeft ? this.rect.x0 - 2 + Math.random() * 3 : this.rect.x1 + 2 - Math.random() * 3, this.rect.y1 + 3, 0.2);
    const tx = fromLeft ? this.rect.x1 * (0.3 + Math.random() * 0.6) : this.rect.x0 * (0.3 + Math.random() * 0.6);
    m.v.set(tx - m.p.x, this.rect.y0 - 2 - m.p.y, 0).normalize().multiplyScalar(storm ? 9 : 3.2 + Math.random() * 1.2);
    m.on = true; m.g.visible = true; m.spin = storm ? 8 : 3; m.g.position.copy(m.p);
    this.hooks.sound("meteor", this.pan(m.p.x), 1);
  }
  private updateSky(dt: number) {
    // the warp: the sky's stars rush past as streaks, a flash at the peak
    if (this.warpT >= 0) {
      this.warpT += dt;
      const u = this.warpT / 1.6, spd = Math.sin(Math.min(1, u) * Math.PI) * 120;
      for (let i = 0; i < NFIELD; i++) {
        let z = this.fieldPos[i * 3 + 2] + spd * dt; if (z > 8) z -= 110;
        this.fieldPos[i * 3 + 2] = z;
        const j = i * 6; this.streakPos[j] = this.fieldPos[i * 3]; this.streakPos[j + 1] = this.fieldPos[i * 3 + 1]; this.streakPos[j + 2] = z;
        this.streakPos[j + 3] = this.fieldPos[i * 3]; this.streakPos[j + 4] = this.fieldPos[i * 3 + 1]; this.streakPos[j + 5] = z - spd * 0.06;
      }
      this.field.geometry.attributes.position.needsUpdate = true; this.streaks.geometry.attributes.position.needsUpdate = true;
      (this.streaks.material as THREE.LineBasicMaterial).opacity = Math.min(1, spd / 60);
      if (!this.warpFired && u >= 0.5) { this.warpFired = true; this.hooks.event({ e: "warped" }); }
      if (u >= 1) { this.warpT = -1; (this.streaks.material as THREE.LineBasicMaterial).opacity = 0; }
    }
    this.field.rotation.z += dt * 0.004;
  }
  private updateCamera(T: number, dt: number) {
    const cam = this.camera;
    this.punch = Math.max(0, this.punch - dt * 0.8);
    this.shake = Math.max(0, this.shake - dt * 2);
    const w = this.warpT >= 0 ? Math.sin(Math.min(1, this.warpT / 1.6) * Math.PI) : 0;
    const z = 12 - Math.sin(this.punch * Math.PI) * 1.2 - w * 4;
    cam.position.set(Math.sin(T * 0.21) * 0.45 + (Math.random() - 0.5) * this.shake * 0.3, Math.sin(T * 0.17) * 0.3 + (Math.random() - 0.5) * this.shake * 0.3, z);
    const base = cam.aspect < 0.8 ? 62 : 50;
    const fov = base + w * 38;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.lookAt(0, 0.2, 0);
    cam.rotation.z += w * Math.sin(T * 3) * 0.04;
  }
  /** a combo milestone: a small camera punch */
  pulse() { this.punch = Math.max(this.punch, 0.6); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.gov.dispose();
    this.ro.disconnect(); this.io.disconnect();
    document.removeEventListener("visibilitychange", this.kick);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
