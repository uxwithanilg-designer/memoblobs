// Cubecake Merge — the game. A voxel candy shop drawn in 3D at a low resolution and scaled up crisp, so it reads as
// pixel art: the shop diorama, the tray on the counter with its candies (one instanced mesh per tier), gift boxes,
// ice shells and sour blobs, the customers at the counter and the shop's sour gremlin, voxel crumbs, sparkles, light
// rays and confetti. Drag a candy onto an equal one to merge it (the two fly together, squash and pop into the next
// tier with a burst — a brand-new tier gets the camera pushed in and a ray burst), onto an empty cell to move it, or
// past the tray's far edge onto a customer to hand it over. Tap the gumball machine (or DROP) to drop a candy: the
// crank turns, the globe bounces and the candy arcs onto the tray. A cinematic camera flies in through the shop when
// a stage starts, swings to the boss, pushes in on new tiers and circles the tray when a stage is cleared; then the
// next stage starts by itself. The stage is saved after every move, so leaving and coming back resumes it.
import * as THREE from "three";
import { Board, bestAction, apply, CANDY, BOX, ICE, SOUR, MAX_TIER, type Action, type Ev } from "./logic";
import { stagePlan, type StagePlan, TIER_NAME } from "./stages";
import { candyGeo, boxGeo, iceGeo, sourGeo, starGeo, coinGeo } from "./candies";
import { buildShop, type ShopScene } from "./shop";
import { makePerson, makeGremlin, type Person } from "./chars";
import { Planner } from "./planner";
import { CubeMusic } from "./music";
import { sfx, Ambience } from "./sound";
import { autoQuality, FrameGovernor, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";

export type Mode = "attract" | "loading" | "intro" | "play" | "clear" | "fail";
export interface HudOrder { id: number; items: number[]; got: boolean[]; patience: number; left: number }
export interface Hud {
  stage: number; sugar: number; maxSugar: number; coins: number; goals: { kind: string; need: number; left: number; tier: number }[];
  boss: { name: string; title: string; hp: number; max: number; next: number } | null; orders: HudOrder[];
  lost: number; lostAllowed: number; armed: string | null; maxTier: number;
}
export type GameEvent =
  | { k: "stage"; n: number; title: string; shop: string; brief: string; concept: string; next: boolean; resume: boolean; mods: string[] }
  | { k: "go" } | { k: "newTier"; t: number; name: string } | { k: "served"; coins: number } | { k: "angry" }
  | { k: "goal"; text: string } | { k: "clear"; n: number; coins: number; boss: boolean } | { k: "fail"; why: string }
  | { k: "boss"; name: string; title: string } | { k: "bossDown"; name: string } | { k: "save"; n: number; snap: unknown; sugarMax: number }
  | { k: "combo"; n: number } | { k: "toast"; text: string } | { k: "retry" } | { k: "icons"; icons: Record<string, string> };
export interface GameOpts {
  touch: boolean; cine: boolean; coins: number; bubbles: HTMLElement | null;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; useBooster: (b: string) => boolean; refund: (b: string) => void;
}

interface Piece {
  on: boolean; id: number; tier: number; x: number; y: number; z: number; tx: number; ty: number; tz: number;
  mode: number; t: number; dur: number; x0: number; y0: number; z0: number; arc: number; s: number; sq: number; spin: number; kill: boolean;
}
const M_REST = 0, M_TWEEN = 1, M_DRAG = 2, M_POP = 3;
const MAXP = 90;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class Game {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  private gov: FrameGovernor; private q: Quality; private fullPr = 1; private w = 1; private h = 1;
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private tiers: THREE.InstancedMesh[] = []; private boxes: THREE.InstancedMesh[] = []; private ices: THREE.InstancedMesh[] = []; private sours: THREE.InstancedMesh[] = [];
  private iceMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false });
  private parts!: THREE.InstancedMesh; private pPos = new Float32Array(400 * 3); private pVel = new Float32Array(400 * 3); private pLife = new Float32Array(400); private pMax = new Float32Array(400); private pSize = new Float32Array(400); private pNext = 0;
  private flyers!: THREE.InstancedMesh; private flyStar!: THREE.InstancedMesh; private fly: { on: boolean; star: boolean; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; dur: number }[] = [];
  private rays: THREE.Group; private raysT = 0;
  private hemi = new THREE.HemisphereLight("#ffffff", "#806070", 1.1); private sun = new THREE.DirectionalLight("#ffffff", 1.4);
  private shop: ShopScene | null = null;
  plan!: StagePlan; board = new Board(); mode: Mode = "attract"; private modeT = 0; private time = 0;
  private pieces: Piece[] = []; private byId = new Map<number, Piece>();
  private hitT = new Float32Array(64);
  private people = new Map<number, { p: Person; x: number; tx: number; state: number; t: number; happy: number; angry: number; who: number }>();
  private boss: ReturnType<typeof makeGremlin> | null = null; private bossHurt = 0; private bossThrow = 0;
  private camPos = new THREE.Vector3(0, 12, 10); private camLook = new THREE.Vector3(0, 0, -1); private fitPos = new THREE.Vector3(); private fitLook = new THREE.Vector3(); private shakeK = 0;
  private cine: { kind: string; t: number; dur: number; from: THREE.Vector3; fromLook: THREE.Vector3; at?: THREE.Vector3 } | null = null;
  private raf = 0; private last = 0; private running = false; private hudT = 0; private sugarMax = 0; private stageCoins = 0; coins = 0;
  private drag: Piece | null = null; private dragFrom = -1; private ray = new THREE.Raycaster(); private hits: THREE.Intersection[] = []; private ndc = new THREE.Vector2(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35);
  private combo = 0; private comboT = 0; private armed: string | null = null; private crankT = 0; private globeT = 0;
  private music = new CubeMusic(); private amb = new Ambience(); private planner = new Planner(); private attempt = 0; private loadId = 0; private fever = false;
  bot = false; botGap = 0.32; private botT = 0; private opts: GameOpts; private iconsDone = false;
  constructor(private el: HTMLElement, opts: GameOpts) {
    this.opts = opts; this.coins = opts.coins;
    this.q = (window as unknown as { __cubeQ?: Quality }).__cubeQ ?? autoQuality();
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false, preserveDrawingBuffer: false });
    this.fullPr = pixelRatioFor(this.q);
    this.renderer.setPixelRatio(this.fullPr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = shadowsFor(this.q);
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    const cv = this.renderer.domElement;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated;touch-action:none";
    el.appendChild(cv);
    this.gov = new FrameGovernor(() => this.resize(this.w, this.h));
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.position.set(4, 10, 6);
    if (this.renderer.shadowMap.enabled) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); const sc = this.sun.shadow.camera; sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 1; sc.far = 30; this.sun.shadow.bias = -0.002; }
    for (let t = 1; t <= MAX_TIER; t++) { const im = new THREE.InstancedMesh(candyGeo(t), this.mat, MAXP); im.count = 0; im.castShadow = this.renderer.shadowMap.enabled; im.frustumCulled = false; this.tiers[t] = im; this.scene.add(im); }
    for (let k = 1; k <= 3; k++) { const im = new THREE.InstancedMesh(boxGeo(k), this.mat, 60); im.count = 0; im.frustumCulled = false; this.boxes[k] = im; this.scene.add(im); }
    for (let k = 1; k <= 2; k++) { const im = new THREE.InstancedMesh(iceGeo(k), this.iceMat, 60); im.count = 0; im.frustumCulled = false; im.renderOrder = 2; this.ices[k] = im; this.scene.add(im); }
    for (let k = 1; k <= 2; k++) { const im = new THREE.InstancedMesh(sourGeo(k), this.mat, 60); im.count = 0; im.frustumCulled = false; this.sours[k] = im; this.scene.add(im); }
    const pn = this.q === "low" ? 220 : 400;
    this.parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), pn);
    this.parts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pn * 3), 3);
    this.parts.count = 0; this.parts.frustumCulled = false; this.scene.add(this.parts);
    this.flyers = new THREE.InstancedMesh(coinGeo(), this.mat, 30); this.flyers.count = 0; this.flyers.frustumCulled = false; this.scene.add(this.flyers);
    this.flyStar = new THREE.InstancedMesh(starGeo(), this.mat, 10); this.flyStar.count = 0; this.flyStar.frustumCulled = false; this.scene.add(this.flyStar);
    for (let i = 0; i < 40; i++) this.fly.push({ on: false, star: false, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, t: 0, dur: 1 });
    for (let i = 0; i < MAXP; i++) this.pieces.push({ on: false, id: 0, tier: 1, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, mode: 0, t: 0, dur: 1, x0: 0, y0: 0, z0: 0, arc: 0, s: 1, sq: 1, spin: 0, kill: false });
    // reveal rays behind a new tier
    this.rays = new THREE.Group();
    const rm = new THREE.MeshBasicMaterial({ color: "#ffd86a", transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
    const rg = new THREE.PlaneGeometry(0.12, 1.1); rg.translate(0, 0.75, 0);
    for (let k = 0; k < 12; k++) { const r = new THREE.Mesh(rg, rm); const piv = new THREE.Group(); piv.rotation.z = (k / 12) * Math.PI * 2; piv.add(r); this.rays.add(piv); }
    this.rays.visible = false; this.rays.renderOrder = 3; this.scene.add(this.rays);
    cv.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    (window as unknown as { __cube: Game }).__cube = this;
  }
  setCine(on: boolean) { this.opts.cine = on; }
  setCoins(n: number) { this.coins = n; }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    // a pixel picture: about 380 lines tall (the governor lowers it further on slow devices)
    const lines = (window as unknown as { __cubePx?: number }).__cubePx ?? 380;
    const pr = Math.min(this.fullPr, Math.max(0.28, Math.min(1, lines / this.h))) * this.gov.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.w, this.h, false);
    if (this.shop) this.frame(); else { this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); this.music.resume(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.music.pause(); }
  dispose() {
    this.stop(); this.gov.dispose(); this.music.dispose(); this.planner.dispose();
    const cv = this.renderer.domElement;
    cv.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); window.removeEventListener("pointercancel", this.onUp);
    this.shop?.dispose(); this.renderer.dispose(); cv.remove();
  }
  private loop = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.frameStep(dt);
    this.raf = requestAnimationFrame(this.loop);
  };
  /** one step and a draw (also used by the tests and the clip recorder) */
  frameStep(dt: number) {
    this.time += dt; this.modeT += dt;
    if (this.mode === "intro" && (!this.cine || this.cine.kind !== "intro") && this.modeT > 0.4) { this.mode = "play"; this.modeT = 0; this.opts.onEvent({ k: "go" }); }
    if (this.mode === "play" && this.bot && !this.drag) { this.botT += dt; if (this.botT > this.botGap && this.idle()) { this.botT = 0; this.botAct(); } }
    if (this.mode === "clear" && this.modeT > 3.4) this.next();
    if (this.mode === "fail" && this.modeT > (this.rescuable ? 6.5 : 4.2) && !this.armed) this.retry();
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    this.updatePieces(dt); this.updatePeople(dt); this.updateFx(dt); this.updateCamera(dt);
    if (this.mode !== "attract") this.amb.update(dt);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.12; this.pushHud(); }
    if (this.noDraw) return;
    this.syncInstances();
    this.renderer.render(this.scene, this.camera);
    this.placeBubbles();
    if (!this.iconsDone) this.makeIcons();
  }
  private idle() { for (const p of this.pieces) if (p.on && p.mode !== M_REST) return false; return true; }

  // ---------------------------------------------------------------- stages
  attract(n: number) {
    this.loadId++;
    this.plan = stagePlan(n);
    this.buildScene(this.plan);
    this.board.load(this.plan.def);
    this.syncPieces(true);
    this.mode = "attract"; this.modeT = 0; this.cine = null;
    this.frame(); this.camPos.copy(this.fitPos).add(new THREE.Vector3(0, 1.5, 3)); this.camLook.copy(this.fitLook);
    this.music.title(this.plan.shop, n);
    this.planner.ask(n);
  }
  async play(n: number, o: { resume?: unknown; next?: boolean; sugarMax?: number } = {}) {
    const id = ++this.loadId;
    this.mode = "loading"; this.modeT = 0;
    const cal = await this.planner.plan(n);
    if (id !== this.loadId) return;
    this.plan = stagePlan(n);
    const def = { ...cal.def, sugar: cal.sugar, seed: cal.def.seed + this.attempt * 101 };
    this.buildScene(this.plan);
    this.board.load(def);
    this.sugarMax = cal.sugar;
    let resumed = false;
    if (o.resume) { try { this.board.restore(o.resume as ReturnType<Board["snapshot"]>); this.sugarMax = o.sugarMax ?? cal.sugar; resumed = true; } catch { /* a stale save: start fresh */ } }
    this.stageCoins = 0; this.combo = 0;
    this.syncPieces(true);
    this.syncPeople(true);
    this.frame();
    const p = this.plan;
    this.opts.onEvent({ k: "stage", n, title: p.title, shop: p.shop.name, brief: p.brief, concept: p.concept, next: !!o.next, resume: resumed, mods: p.mods });
    if (this.board.boss) this.opts.onEvent({ k: "boss", name: p.shop.boss.name, title: p.shop.boss.title });
    // fly in through the shop
    if (this.opts.cine) {
      const side = n % 2 ? 1 : -1;
      this.cine = { kind: "intro", t: 0, dur: this.board.boss ? 3.6 : 2.8, from: new THREE.Vector3(side * (this.board.w / 2 + 3.5), 1.6, this.board.h / 2 + 4.5), fromLook: new THREE.Vector3(-side * 0.8, 0.6, -this.board.h / 2 - 0.5) };
      this.camPos.copy(this.cine.from); this.camLook.copy(this.cine.fromLook);
    } else { this.camPos.copy(this.fitPos); this.camLook.copy(this.fitLook); }
    this.mode = "intro"; this.modeT = 0;
    this.music.stage(p, this.board.boss ? "boss" : p.concept === "rush" ? "rush" : "stage");
    this.amb.set(p.shop.amb);
    sfx(o.next ? "nextStage" : "stageStart");
    if (this.board.boss) { sfx("bossIntro", { delay: 1.2 }); sfx("bossLaugh", { delay: 2.2 }); }
    this.planner.ask(n + 1);
    this.save();
  }
  private buildScene(p: StagePlan) {
    if (this.shop) { this.scene.remove(this.shop.group); this.shop.dispose(); }
    for (const [, c] of this.people) this.scene.remove(c.p.group);
    this.people.clear();
    if (this.boss) { this.scene.remove(this.boss.group); this.boss.body.geometry.dispose(); this.boss.armL.geometry.dispose(); this.boss = null; }
    const s = p.shop, w = p.def.w, h = p.def.h;
    this.shop = buildShop(s, w, h, p.hour);
    this.scene.add(this.shop.group);
    const night = s.night || p.hour === 2;
    const hourTint = ["#ffffff", "#ffb88a", "#8a9aff", "#ffb0d8"][p.hour];
    this.hemi.color.set(s.light).lerp(_c.set(hourTint), p.hour ? 0.35 : 0); this.hemi.groundColor.set(s.ambient);
    this.hemi.intensity = night ? 0.85 : 1.15; this.sun.intensity = night ? 0.7 : 1.35;
    this.sun.color.set(s.light).lerp(_c.set(hourTint), p.hour ? 0.4 : 0);
    this.scene.background = new THREE.Color(s.fog);
    this.scene.fog = new THREE.Fog(new THREE.Color(s.fog).getHex(), 22, 46);
    if (p.def.boss) {
      this.boss = makeGremlin(s.boss.body, s.boss.accent, this.mat);
      this.boss.group.position.copy(this.shop.bossPos);
      this.boss.group.scale.setScalar(1.1);
      this.boss.group.rotation.y = 0.5;
      this.scene.add(this.boss.group);
    }
  }
  /** the screen's edges the HTML covers (HUD on top, the button bar below or at the right), in CSS pixels */
  private ins = { t: 0, b: 0, l: 0, r: 0 };
  setInsets(t: number, b: number, l: number, r: number) {
    const i = this.ins;
    if (i.t === t && i.b === b && i.l === l && i.r === r) return;
    i.t = t; i.b = b; i.l = l; i.r = r;
    if (this.shop) this.frame();
  }
  /** fit the camera so the tray, the customers (and their order bubbles), the machine and the boss fill the part of
   *  the screen the HUD leaves free: a camera for that rectangle, then a view offset so it lands there on screen */
  private frame() {
    if (!this.shop) return;
    const cam = this.camera, l = this.ins;
    const rw = Math.max(80, this.w - l.l - l.r), rh = Math.max(80, this.h - l.t - l.b);
    cam.clearViewOffset(); cam.aspect = rw / rh; cam.updateProjectionMatrix();
    const w = this.board.w || this.plan.def.w, h = this.board.h || this.plan.def.h;
    const portrait = rh > rw * 1.05;
    const pitch = portrait ? 0.92 : 0.86;
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const cz = this.shop.custZ, cx = Math.min(w / 2, 2.6);
    const pts = [
      new THREE.Vector3(-w / 2 - 0.3, 0, h / 2 + 0.3), new THREE.Vector3(w / 2 + 0.3, 0, h / 2 + 0.3),
      new THREE.Vector3(-w / 2 - 0.3, 0, -h / 2 - 0.3), new THREE.Vector3(w / 2 + 0.3, 0, -h / 2 - 0.3),
      new THREE.Vector3(-cx, 2.6, cz), new THREE.Vector3(cx, 2.6, cz),
    ];
    if (!portrait) pts.push(new THREE.Vector3(w / 2 + 2.1, 1.75, h / 2 - 0.5), new THREE.Vector3(w / 2 + 1.5, -0.1, h / 2 + 0.3));
    if (this.boss && !portrait) { const bp = this.shop.bossPos; pts.push(bp.clone().add(new THREE.Vector3(-0.6, 2.3, 0)), bp.clone().add(new THREE.Vector3(-0.6, 0, 0.5))); }
    const look = new THREE.Vector3(portrait ? 0 : 0.5, 0, (cz + h / 2) / 2 + 0.4);
    const m = 0.95, half = Math.tan((cam.fov * Math.PI) / 360);
    const fit = () => {
      let lo = 3, hi = 70;
      for (let it = 0; it < 22; it++) {
        const d = (lo + hi) / 2;
        cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld();
        let fits = true;
        for (const p of pts) { _v.copy(p).project(cam); if (_v.x < -m || _v.x > m || _v.y > m || _v.y < -m) { fits = false; break; } }
        if (fits) hi = d; else lo = d;
      }
      cam.position.copy(look).addScaledVector(dir, hi); cam.lookAt(look); cam.updateMatrixWorld();
      return hi;
    };
    for (let pass = 0; pass < 3; pass++) {
      const d = fit();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { _v.copy(p).project(cam); x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); }
      look.x += ((x0 + x1) / 2) * half * d * cam.aspect;
      look.z -= (((y0 + y1) / 2) * half * d) / Math.sin(pitch);
    }
    const d = fit();
    this.fitPos.copy(look).addScaledVector(dir, d); this.fitLook.copy(look);
    cam.setViewOffset(rw, rh, -l.l, -l.t, this.w, this.h); cam.updateProjectionMatrix();
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
  }
  private next() {
    this.attempt = 0;
    void this.play(this.plan.n + 1, { next: true });
  }
  retry() {
    this.attempt++;
    this.opts.onEvent({ k: "retry" });
    void this.play(this.plan.n);
  }
  restart() { this.attempt = 0; void this.play(this.plan.n); }

  // ---------------------------------------------------------------- actions
  /** the player (or the auto-player) does something; returns false if it isn't allowed */
  act(a: Action) {
    if (this.mode !== "play") return false;
    const ev = apply(this.board, a);
    if (!ev.length) return false;
    this.handle(ev);
    this.afterAction();
    return true;
  }
  drop() {
    if (this.mode === "intro") { this.skipIntro(); return false; }
    if (this.mode !== "play") return false;
    if (this.board.sugar <= 0) { sfx("nope"); this.opts.onEvent({ k: "toast", text: "Out of sugar!" }); return false; }
    if (this.board.freeCells() === 0) { sfx("nope"); this.opts.onEvent({ k: "toast", text: "The tray is full — merge first!" }); return false; }
    this.crankT = 0.5; this.globeT = 0.35; sfx("crank");
    return this.act({ k: "spawn" });
  }
  private afterAction() {
    const b = this.board;
    this.save();
    if (b.done()) { this.win(); return; }
    const f = b.failed();
    if (f) { this.lose(f); return; }
    const low = b.sugar <= Math.max(5, this.sugarMax * 0.12);
    if (low !== this.fever) { this.fever = low; this.music.fever(low); if (low) sfx("sugarLow"); }
  }
  private save() { this.opts.onEvent({ k: "save", n: this.plan.n, snap: this.board.snapshot(), sugarMax: this.sugarMax }); }
  private win() {
    this.mode = "clear"; this.modeT = 0;
    const coins = 15 + Math.floor(this.plan.n / 8) + (this.board.boss ? 60 : 0) + this.board.sugar;
    this.stageCoins = coins + this.board.coins;
    this.opts.onEvent({ k: "clear", n: this.plan.n, coins: coins + this.board.coins, boss: !!this.board.boss });
    sfx("stageClear");
    if (this.board.boss) { sfx("bossDown"); this.opts.onEvent({ k: "bossDown", name: this.plan.shop.boss.name }); this.bossHurt = 3; }
    this.confetti(120);
    for (const [, c] of this.people) c.happy = 2.5;
    if (this.opts.cine) this.cine = { kind: "orbit", t: 0, dur: 3.3, from: this.camPos.clone(), fromLook: this.camLook.clone() };
  }
  rescuable = false;
  private lose(why: string) {
    this.mode = "fail"; this.modeT = 0; this.rescuable = why !== "lost";
    sfx("fail");
    this.opts.onEvent({ k: "fail", why });
  }
  /** a booster: +10 sugar (also offered when the sugar runs out) */
  moreSugar() {
    if (!this.opts.useBooster("sugar")) return false;
    this.board.sugar += 10; this.sugarMax += 10;
    if (this.mode === "fail") { this.mode = "play"; this.modeT = 0; }
    sfx("buy"); this.save(); return true;
  }
  /** out of moves with a jammed tray: the spoon gets one more go */
  rescueSpoon() { if (this.mode !== "fail") return; this.mode = "play"; this.modeT = 0; this.armed = "spoon"; sfx("tap"); }
  arm(b: string | null) { this.armed = this.armed === b ? null : b; sfx("tap"); }

  // ---------------------------------------------------------------- events → animation, sound and effects
  private cellPos(i: number, out: THREE.Vector3) { const b = this.board; return out.set(-b.w / 2 + (i % b.w) + 0.5, 0.06, -b.h / 2 + Math.floor(i / b.w) + 0.5); }
  private pan(x: number) { return Math.max(-0.85, Math.min(0.85, x / 5)); }
  private handle(ev: Ev[]) {
    const p = new THREE.Vector3();
    for (const e of ev) {
      switch (e.e) {
        case "spawn": {
          const pc = this.newPiece(e.id, e.t);
          const m = this.shop!.mouth;
          pc.x = m.x; pc.y = m.y; pc.z = m.z; this.cellPos(e.i, p);
          this.tween(pc, p.x, p.y, p.z, 0.42, 1.6);
          sfx("drop", { pan: this.pan(p.x), delay: 0.05 });
          break;
        }
        case "move": { const pc = this.byId.get(e.id); this.cellPos(e.b, p); if (pc) this.tween(pc, p.x, p.y, p.z, 0.16, 0.3); sfx("place", { pan: this.pan(p.x) }); break; }
        case "merge": {
          this.cellPos(e.b, p);
          const a = this.byId.get(e.idA);
          if (a) { a.kill = true; this.tween(a, p.x, p.y, p.z, 0.14, 0.35); }
          const old = this.findPieceAt(p, e.idA);
          if (old) { this.byId.delete(old.id); old.id = e.id; old.tier = e.t; this.byId.set(e.id, old); old.s = 1.45; old.sq = 0.6; }
          else { const n = this.newPiece(e.id, e.t, p); n.s = 1.45; n.sq = 0.6; }
          this.burst(p.x, 0.45, p.z, TIER_COL[e.t], 16 + e.t * 2, 2.4);
          this.combo++; this.comboT = 1.6;
          sfx("merge", { pan: this.pan(p.x), rate: 0.85 + e.t * 0.06 });
          if (this.combo >= 3) { this.opts.onEvent({ k: "combo", n: this.combo }); sfx(`combo${Math.min(4, this.combo - 2)}`, { delay: 0.08 }); }
          if (e.first && e.t >= 3) {
            this.opts.onEvent({ k: "newTier", t: e.t, name: TIER_NAME[e.t] });
            sfx("newTier", { delay: 0.1 });
            this.rays.visible = true; this.raysT = 1.6; this.rays.position.set(p.x, 0.7, p.z + 0.1);
            if (this.opts.cine && e.t >= 4 && !this.bot) this.cine = { kind: "push", t: 0, dur: 1.4, from: this.camPos.clone(), fromLook: this.camLook.clone(), at: p.clone() };
          }
          if (e.t >= 8) this.shake(0.18);
          break;
        }
        case "royal": { this.cellPos(e.b, p); for (const id of [e.idA, e.idB]) { const pc = this.byId.get(id); if (pc) { pc.kill = true; pc.mode = M_POP; pc.t = 0; } } this.burst(p.x, 0.6, p.z, "#ffd21f", 60, 4); sfx("royal"); this.shake(0.3); break; }
        case "box": {
          this.cellPos(e.i, p); this.hitT[e.i] = 0.35;
          if (e.t === -1) { this.burst(p.x, 0.5, p.z, "#c8ecff", 10, 1.6); sfx("ice", { pan: this.pan(p.x) }); break; }
          if (e.hp > 0) { this.burst(p.x, 0.5, p.z, "#ffd21f", 8, 1.4); sfx("ribbon", { pan: this.pan(p.x) }); break; }
          this.burst(p.x, 0.5, p.z, "#ff5d8f", 22, 2.6); sfx("unwrap", { pan: this.pan(p.x) });
          if (e.reveal === "candy" && e.id) { const n = this.newPiece(e.id, e.t, p); n.y = 0.9; this.tween(n, p.x, p.y, p.z, 0.3, 0.5); }
          break;
        }
        case "star": { this.cellPos(e.i, p); this.flyTo(p.x, 0.6, p.z, true); sfx("star", { pan: this.pan(p.x) }); this.opts.onEvent({ k: "goal", text: `⭐ ${this.board.stars} found` }); break; }
        case "thaw": { this.cellPos(e.i, p); this.burst(p.x, 0.5, p.z, "#dff4ff", 18, 2.2); sfx("thaw", { pan: this.pan(p.x) }); break; }
        case "sour": { this.cellPos(e.i, p); this.hitT[e.i] = 0.35; this.burst(p.x, 0.4, p.z, "#a0e83a", e.hp ? 8 : 18, 2); sfx(e.hp ? "splat" : "sourPop", { pan: this.pan(p.x) }); break; }
        case "sourDrop": { this.cellPos(e.i, p); this.hitT[e.i] = 0.6; this.bossThrow = 0.6; this.burst(p.x, 0.6, p.z, "#a0e83a", 14, 2.4); sfx("sourThrow"); sfx("splat", { delay: 0.35, pan: this.pan(p.x) }); break; }
        case "serve": {
          const pc = this.byId.get(e.id); const c = this.people.get(e.order);
          if (pc && c) { pc.kill = true; this.tween(pc, c.x, 1.05, this.shop!.custZ + 0.3, 0.38, 1.4); }
          sfx("serve", { pan: this.pan(c?.x ?? 0) });
          break;
        }
        case "orderOut": {
          const c = this.people.get(e.id);
          if (c) { if (e.happy) { c.happy = 1.2; this.flyTo(c.x, 1.2, this.shop!.custZ, false); this.flyTo(c.x + 0.2, 1.3, this.shop!.custZ, false); sfx("pay", { delay: 0.2 }); sfx("cheer", { delay: 0.1, pan: this.pan(c.x) }); this.opts.onEvent({ k: "served", coins: 0 }); } else { c.angry = 1.2; sfx("huff", { pan: this.pan(c.x) }); this.opts.onEvent({ k: "angry" }); } c.state = 2; c.t = e.happy ? 0.9 : 0.5; }
          break;
        }
        case "orderIn": this.syncPeople(false); break;
        case "boss": { this.bossHurt = 0.4; if (this.boss) { _v.copy(this.boss.group.position).add(new THREE.Vector3(0, 1.4, 0)); this.burst(_v.x, _v.y, _v.z, "#ffe45f", 6, 1.8); } sfx("bossHit", { delay: 0.12 }); break; }
      }
    }
    this.syncPeople(false);
    this.reconcile();
  }
  /** after every action: a candy the board no longer has pops away, one it has but isn't drawn pops in */
  private live = new Set<number>();
  private reconcile() {
    const b = this.board, live = this.live; live.clear();
    for (let i = 0; i < b.n; i++) {
      if (b.kind[i] !== CANDY && b.kind[i] !== ICE) continue;
      live.add(b.id[i]);
      const pc = this.byId.get(b.id[i]);
      if (!pc || !pc.on) { const n = this.newPiece(b.id[i], b.tier[i], this.cellPos(i, _s)); n.s = 0.2; }
      else if (pc.tier !== b.tier[i]) pc.tier = b.tier[i];
    }
    for (const pc of this.pieces) if (pc.on && !pc.kill && pc.mode !== M_DRAG && !live.has(pc.id)) { pc.kill = true; pc.mode = M_POP; pc.t = 0; }
  }

  // ---------------------------------------------------------------- pieces (candies on the tray)
  private newPiece(id: number, tier: number, at?: THREE.Vector3): Piece {
    let pc = this.pieces.find((x) => !x.on);
    if (!pc) { pc = { on: false, id: 0, tier: 1, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, mode: 0, t: 0, dur: 1, x0: 0, y0: 0, z0: 0, arc: 0, s: 1, sq: 1, spin: 0, kill: false }; this.pieces.push(pc); }
    pc.on = true; pc.id = id; pc.tier = tier; pc.mode = M_REST; pc.s = 1; pc.sq = 1; pc.kill = false; pc.spin = 0;
    if (at) { pc.x = pc.tx = at.x; pc.y = pc.ty = at.y; pc.z = pc.tz = at.z; }
    this.byId.set(id, pc);
    return pc;
  }
  private findPieceAt(p: THREE.Vector3, not: number) {
    for (const pc of this.pieces) if (pc.on && !pc.kill && pc.id !== not && Math.abs(pc.tx - p.x) < 0.05 && Math.abs(pc.tz - p.z) < 0.05 && pc.mode !== M_DRAG) return pc;
    return null;
  }
  private tween(pc: Piece, x: number, y: number, z: number, dur: number, arc: number) {
    pc.x0 = pc.x; pc.y0 = pc.y; pc.z0 = pc.z; pc.tx = x; pc.ty = y; pc.tz = z; pc.t = 0; pc.dur = dur; pc.arc = arc; pc.mode = M_TWEEN;
  }
  /** rebuild every candy from the board (stage start, resume) */
  private syncPieces(snap: boolean) {
    for (const pc of this.pieces) pc.on = false;
    this.byId.clear();
    const p = new THREE.Vector3();
    for (let i = 0; i < this.board.n; i++) {
      const k = this.board.kind[i];
      if (k !== CANDY && k !== ICE) continue;
      const pc = this.newPiece(this.board.id[i], this.board.tier[i]);
      this.cellPos(i, p);
      pc.tx = p.x; pc.ty = p.y; pc.tz = p.z;
      if (snap) { pc.x = p.x; pc.y = p.y + 2.5 + Math.random() * 2; pc.z = p.z; this.tween(pc, p.x, p.y, p.z, 0.5 + Math.random() * 0.4, 0); }
    }
  }
  private updatePieces(dt: number) {
    for (const pc of this.pieces) {
      if (!pc.on) continue;
      if (pc.mode === M_TWEEN) {
        pc.t += dt / pc.dur;
        const t = Math.min(1, pc.t), e = t * t * (3 - 2 * t);
        pc.x = pc.x0 + (pc.tx - pc.x0) * e; pc.z = pc.z0 + (pc.tz - pc.z0) * e;
        pc.y = pc.y0 + (pc.ty - pc.y0) * (pc.arc ? t : e) + Math.sin(t * Math.PI) * pc.arc;
        if (t >= 1) {
          pc.mode = M_REST; pc.x = pc.tx; pc.y = pc.ty; pc.z = pc.tz;
          if (pc.kill) { pc.on = false; if (this.byId.get(pc.id) === pc) this.byId.delete(pc.id); continue; }
          pc.sq = 0.7;
        }
      } else if (pc.mode === M_POP) { pc.t += dt * 3; pc.s = Math.max(0, 1.3 - pc.t); if (pc.t >= 1.3) { pc.on = false; if (this.byId.get(pc.id) === pc) this.byId.delete(pc.id); continue; } }
      pc.s += (1 - pc.s) * Math.min(1, dt * 10); pc.sq += (1 - pc.sq) * Math.min(1, dt * 12);
    }
  }
  private syncInstances() {
    for (let t = 1; t <= MAX_TIER; t++) this.tiers[t].count = 0;
    for (const pc of this.pieces) {
      if (!pc.on) continue;
      const im = this.tiers[pc.tier]; if (!im || im.count >= MAXP) continue;
      const bob = pc.mode === M_DRAG ? Math.sin(this.time * 10) * 0.04 : 0;
      _e.set(0, pc.mode === M_DRAG ? Math.sin(this.time * 6) * 0.3 : 0, 0); _q.setFromEuler(_e);
      _s.set(pc.s * (2 - pc.sq) * 0.5 + pc.s * 0.5, pc.s * pc.sq, pc.s * (2 - pc.sq) * 0.5 + pc.s * 0.5);
      _m.compose(_v.set(pc.x, pc.y + bob, pc.z), _q, _s);
      im.setMatrixAt(im.count++, _m);
    }
    for (let t = 1; t <= MAX_TIER; t++) this.tiers[t].instanceMatrix.needsUpdate = true;
    // obstacles straight from the board, wobbling when hit
    for (let k = 1; k <= 3; k++) this.boxes[k].count = 0;
    for (let k = 1; k <= 2; k++) { this.ices[k].count = 0; this.sours[k].count = 0; }
    const b = this.board, p = _v;
    for (let i = 0; i < b.n; i++) {
      const k = b.kind[i];
      if (k !== BOX && k !== ICE && k !== SOUR) continue;
      this.cellPos(i, p);
      const hit = this.hitT[i] > 0 ? Math.sin(this.hitT[i] * 40) * this.hitT[i] * 0.5 : 0;
      _e.set(0, hit, hit * 0.5); _q.setFromEuler(_e);
      const sc = 1 + (this.hitT[i] > 0 ? this.hitT[i] * 0.4 : 0) + (k === SOUR ? Math.sin(this.time * 3 + i) * 0.04 : 0);
      _s.set(sc, k === SOUR ? sc * (1 + Math.sin(this.time * 4 + i) * 0.06) : sc, sc);
      _m.compose(p, _q, _s);
      const im = k === BOX ? this.boxes[Math.min(3, Math.max(1, b.hp[i]))] : k === ICE ? this.ices[Math.min(2, Math.max(1, b.hp[i]))] : this.sours[Math.min(2, Math.max(1, b.hp[i]))];
      im.setMatrixAt(im.count++, _m);
    }
    for (let k = 1; k <= 3; k++) this.boxes[k].instanceMatrix.needsUpdate = true;
    for (let k = 1; k <= 2; k++) { this.ices[k].instanceMatrix.needsUpdate = true; this.sours[k].instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- customers and the boss
  private syncPeople(snap: boolean) {
    if (!this.shop) return;
    const ords = this.board.orders;
    // new orders get a customer who walks in from the side
    ords.forEach((o, k) => {
      const tx = this.shop!.slotX(k, Math.max(ords.length, this.board.slots));
      let c = this.people.get(o.id);
      if (!c) {
        const p = makePerson(o.who, this.mat);
        p.group.scale.setScalar(1.3);
        p.group.position.set(snap ? tx : (k % 2 ? 8 : -8), this.shop!.floorY, this.shop!.custZ);
        this.scene.add(p.group);
        c = { p, x: p.group.position.x, tx, state: snap ? 1 : 0, t: 0, happy: 0, angry: 0, who: o.who };
        this.people.set(o.id, c);
        if (!snap) sfx("doorbell", { delay: 0.1 });
      }
      c.tx = tx;
    });
  }
  private updatePeople(dt: number) {
    for (const [id, c] of this.people) {
      const g = c.p.group;
      if (c.state === 2) { // leaving
        c.t -= dt;
        if (c.t <= 0) { c.tx = c.x > 0 ? 9 : -9; }
        if (Math.abs(c.x) > 8.5) { this.scene.remove(g); this.people.delete(id); continue; }
      }
      const dx = c.tx - c.x;
      c.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 4.2);
      const walking = Math.abs(dx) > 0.02;
      g.position.x = c.x;
      g.position.y = this.shop!.floorY + (walking ? Math.abs(Math.sin(this.time * 12)) * 0.08 : 0) + (c.happy > 0 ? Math.abs(Math.sin(c.happy * 9)) * 0.35 : 0);
      g.rotation.y = walking ? Math.sign(dx) * 0.9 : Math.sin(this.time * 0.8 + id) * 0.12;
      c.happy = Math.max(0, c.happy - dt); c.angry = Math.max(0, c.angry - dt);
      c.p.armL.rotation.z = c.happy > 0 ? -2.6 + Math.sin(this.time * 18) * 0.3 : walking ? Math.sin(this.time * 12) * 0.5 : 0.1;
      c.p.armR.rotation.z = c.happy > 0 ? 2.6 - Math.sin(this.time * 18) * 0.3 : walking ? -Math.sin(this.time * 12) * 0.5 : -0.1;
      if (c.angry > 0) g.rotation.z = Math.sin(this.time * 30) * 0.08; else g.rotation.z = 0;
    }
    if (this.boss) {
      const g = this.boss.group;
      this.bossHurt = Math.max(0, this.bossHurt - dt); this.bossThrow = Math.max(0, this.bossThrow - dt);
      const dead = this.board.boss && this.board.boss.hp <= 0;
      g.position.y = this.shop!.bossPos.y + (dead ? -Math.min(2.5, this.modeT * 1.5) : Math.abs(Math.sin(this.time * 2.2)) * 0.12);
      g.rotation.z = this.bossHurt > 0 ? Math.sin(this.bossHurt * 40) * 0.12 : 0;
      g.scale.setScalar(1.1 * (1 + (this.bossHurt > 0 ? this.bossHurt * 0.2 : 0)));
      this.boss.armR.rotation.x = this.bossThrow > 0 ? -2.4 * Math.sin((this.bossThrow / 0.6) * Math.PI) : Math.sin(this.time * 2) * 0.2;
      this.boss.armL.rotation.z = Math.sin(this.time * 2.4) * 0.25;
    }
  }

  // ---------------------------------------------------------------- effects
  private burst(x: number, y: number, z: number, col: string, n: number, sp: number) {
    const pn = this.pPos.length / 3, cnt = this.q === "low" ? Math.ceil(n / 2) : n;
    _c.set(col);
    for (let k = 0; k < cnt; k++) {
      const i = this.pNext; this.pNext = (this.pNext + 1) % Math.min(pn, this.parts.instanceMatrix.count);
      const a = Math.random() * Math.PI * 2, u = Math.random();
      this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
      this.pVel[i * 3] = Math.cos(a) * sp * (0.3 + u); this.pVel[i * 3 + 1] = 1.5 + Math.random() * sp; this.pVel[i * 3 + 2] = Math.sin(a) * sp * (0.3 + u);
      this.pLife[i] = this.pMax[i] = 0.5 + Math.random() * 0.5; this.pSize[i] = 0.05 + Math.random() * 0.07;
      const white = k % 4 === 0;
      this.parts.instanceColor!.setXYZ(i, white ? 1 : _c.r, white ? 1 : _c.g, white ? 1 : _c.b);
    }
    this.parts.instanceColor!.needsUpdate = true;
  }
  private confetti(n: number) {
    const cols = ["#ff5d8f", "#ffd21f", "#5ec8ff", "#7ae08a", "#a04bff", "#ff8a3a"];
    for (let k = 0; k < n; k += 6) this.burst((Math.random() - 0.5) * this.board.w, 2.5 + Math.random(), (Math.random() - 0.5) * this.board.h, cols[(k / 6) % 6], 6, 2.5);
  }
  private flyTo(x: number, y: number, z: number, star: boolean) {
    const f = this.fly.find((q) => !q.on); if (!f) return;
    f.on = true; f.star = star; f.x0 = x; f.y0 = y; f.z0 = z;
    // up toward the HUD (top of the screen), at about half the camera's distance from the tray
    const cam = this.camera.position;
    _v.set(star ? -0.6 : 0.6, 0.85, 0.5).unproject(this.camera).sub(cam).normalize().multiplyScalar(cam.distanceTo(this.fitLook) * 0.5).add(cam);
    f.x1 = _v.x; f.y1 = _v.y; f.z1 = _v.z; f.t = 0; f.dur = 0.8 + Math.random() * 0.2;
  }
  private shake(k: number) { this.shakeK = Math.max(this.shakeK, k); }
  private updateFx(dt: number) {
    const n = this.parts.instanceMatrix.count;
    let live = 0;
    for (let i = 0; i < n; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      this.pVel[i * 3 + 1] -= 9 * dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt; this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt; this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      if (this.pPos[i * 3 + 1] < 0.08 && this.pVel[i * 3 + 1] < 0) { this.pPos[i * 3 + 1] = 0.08; this.pVel[i * 3 + 1] *= -0.4; this.pVel[i * 3] *= 0.6; this.pVel[i * 3 + 2] *= 0.6; }
      live = i + 1;
    }
    this.parts.count = live;
    for (let i = 0; i < live; i++) {
      const s = this.pLife[i] > 0 ? this.pSize[i] * Math.min(1, (this.pLife[i] / this.pMax[i]) * 2) : 0;
      _m.makeScale(s, s, s); _m.setPosition(this.pPos[i * 3], this.pPos[i * 3 + 1], this.pPos[i * 3 + 2]);
      this.parts.setMatrixAt(i, _m);
    }
    this.parts.instanceMatrix.needsUpdate = true;
    // coins and stars flying up
    this.flyers.count = 0; this.flyStar.count = 0;
    for (const f of this.fly) {
      if (!f.on) continue;
      f.t += dt / f.dur;
      if (f.t >= 1) { f.on = false; sfx(f.star ? "starIn" : "coin", { rate: 0.95 + Math.random() * 0.1 }); continue; }
      const t = f.t, e = t * t * (3 - 2 * t);
      _v.set(f.x0 + (f.x1 - f.x0) * e, f.y0 + (f.y1 - f.y0) * e + Math.sin(t * Math.PI) * 1.2, f.z0 + (f.z1 - f.z0) * e);
      _e.set(0, this.time * 8, 0); _q.setFromEuler(_e); const s = (f.star ? 0.7 : 1.2) * (1 - t * 0.5); _s.set(s, s, s);
      _m.compose(_v, _q, _s);
      const im = f.star ? this.flyStar : this.flyers;
      im.setMatrixAt(im.count++, _m);
    }
    this.flyers.instanceMatrix.needsUpdate = true; this.flyStar.instanceMatrix.needsUpdate = true;
    // rays
    if (this.raysT > 0) {
      this.raysT -= dt;
      this.rays.rotation.z += dt * 1.4;
      this.rays.quaternion.copy(this.camera.quaternion);
      const k = Math.min(1, this.raysT / 0.4) * Math.min(1, (1.6 - this.raysT) / 0.2);
      this.rays.scale.setScalar(0.45 + k * 0.6);
      ((this.rays.children[0] as THREE.Group).children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.42 * k;
      if (this.raysT <= 0) this.rays.visible = false;
    }
    for (let i = 0; i < this.hitT.length; i++) if (this.hitT[i] > 0) this.hitT[i] = Math.max(0, this.hitT[i] - dt);
    // the machine
    if (this.shop) {
      this.crankT = Math.max(0, this.crankT - dt); this.globeT = Math.max(0, this.globeT - dt);
      this.shop.crank.rotation.z = -(0.5 - this.crankT) * Math.PI * 4 * (this.crankT > 0 ? 1 : 0);
      this.shop.globe.scale.set(1 + this.globeT * 0.3, 1 - this.globeT * 0.25, 1 + this.globeT * 0.3);
      const pulse = 0.85 + Math.sin(this.time * 3) * 0.15;
      for (const g of this.shop.glows) g.scale.setScalar(pulse);
    }
  }

  // ---------------------------------------------------------------- camera
  private updateCamera(dt: number) {
    const c = this.cine;
    let pos = this.fitPos; const look = this.fitLook;
    if (c) {
      c.t += dt;
      const k = Math.min(1, c.t / c.dur), e = k * k * (3 - 2 * k);
      if (c.kind === "intro") {
        _v.copy(c.from).lerp(this.fitPos, e); this.camPos.copy(_v);
        _s.copy(c.fromLook).lerp(this.fitLook, e); this.camLook.copy(_s);
        if (this.boss && k > 0.35 && k < 0.75) { const bk = Math.sin(((k - 0.35) / 0.4) * Math.PI); _v.copy(this.boss.group.position).add(new THREE.Vector3(0, 1.4, 0)); this.camLook.lerp(_v, bk * 0.7); }
      } else if (c.kind === "push" && c.at) {
        const pk = Math.sin(k * Math.PI);
        _v.copy(this.fitPos).lerp(_s.copy(c.at).add(new THREE.Vector3(0, 3.2, 3.2)), pk * 0.55);
        this.camPos.lerp(_v, Math.min(1, dt * 8));
        _v.copy(this.fitLook).lerp(c.at, pk * 0.8); this.camLook.lerp(_v, Math.min(1, dt * 8));
      } else if (c.kind === "orbit") {
        const a = e * Math.PI * 0.55, r = Math.hypot(this.fitPos.x - this.fitLook.x, this.fitPos.z - this.fitLook.z) * 1.05;
        _v.set(this.fitLook.x + Math.sin(a) * r, this.fitPos.y * (1 + 0.1 * Math.sin(k * Math.PI)), this.fitLook.z + Math.cos(a) * r);
        this.camPos.lerp(_v, Math.min(1, dt * 5)); this.camLook.lerp(this.fitLook, Math.min(1, dt * 5));
      }
      if (c.t >= c.dur) { this.cine = null; if (this.mode === "intro") { this.mode = "play"; this.modeT = 0; this.opts.onEvent({ k: "go" }); } }
    } else {
      if (this.mode === "attract") { const a = Math.sin(this.time * 0.25) * 0.35; _v.set(this.fitPos.x + Math.sin(a) * 4, this.fitPos.y + 1, this.fitPos.z + 2); pos = _v; }
      this.camPos.lerp(pos, Math.min(1, dt * 3)); this.camLook.lerp(look, Math.min(1, dt * 3));
    }
    this.shakeK = Math.max(0, this.shakeK - dt * 0.8);
    this.camera.position.copy(this.camPos);
    if (this.shakeK > 0) this.camera.position.add(_s.set((Math.random() - 0.5) * this.shakeK, (Math.random() - 0.5) * this.shakeK, 0));
    this.camera.lookAt(this.camLook);
  }

  // ---------------------------------------------------------------- input
  private pick(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray.intersectPlane(this.plane, _v) ? _v : null;
  }
  private cellAt(p: THREE.Vector3) {
    const b = this.board, x = Math.floor(p.x + b.w / 2), z = Math.floor(p.z + b.h / 2);
    return x < 0 || z < 0 || x >= b.w || z >= b.h ? -1 : z * b.w + x;
  }
  private onDown = (e: PointerEvent) => {
    if (this.mode === "intro" && !this.bot) { this.skipIntro(); return; }
    if (this.mode !== "play" || this.bot) return;
    const p = this.pick(e); if (!p) return;
    const i = this.cellAt(p);
    // the gumball machine
    this.hits.length = 0;
    if (i < 0 && this.ray.intersectObject(this.shop!.machine, true, this.hits).length) { this.drop(); return; }
    const m = this.shop!.machine.position;
    if (Math.hypot(p.x - m.x, p.z - m.z) < 0.9) { this.drop(); return; }
    if (i < 0) return;
    if (this.armed) { this.useBooster(i); return; }
    if (this.board.kind[i] !== CANDY) { if (this.board.kind[i] === ICE) { sfx("nope"); this.hitT[i] = 0.3; } return; }
    const pc = this.byId.get(this.board.id[i]); if (!pc) return;
    this.drag = pc; this.dragFrom = i; pc.mode = M_DRAG; pc.y = 0.55; pc.s = 1.15;
    sfx("pick", { pan: this.pan(pc.x) });
    try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* fine */ }
  };
  private onMove = (e: PointerEvent) => {
    if (!this.drag) return;
    const p = this.pick(e); if (!p) return;
    this.drag.x = p.x; this.drag.z = p.z; this.drag.y = 0.55;
  };
  private onUp = (e: PointerEvent) => {
    const pc = this.drag; if (!pc) return;
    this.drag = null;
    const from = this.dragFrom; this.dragFrom = -1;
    const p = this.pick(e);
    const back = () => { const q = new THREE.Vector3(); this.cellPos(from, q); this.tween(pc, q.x, q.y, q.z, 0.18, 0.2); };
    if (!p || this.mode !== "play") { back(); return; }
    const b = this.board;
    // past the tray's far edge: hand it to the nearest customer who wants it
    if (p.z < -b.h / 2 - 0.25) {
      let best = -1, bd = 1e9;
      b.orders.forEach((o, k) => { const c = this.people.get(o.id); if (!c) return; const d = Math.abs(c.x - p.x); if (d < bd && o.items.some((t, q) => t === b.tier[from] && !o.got[q])) { bd = d; best = k; } });
      if (best >= 0) { pc.mode = M_REST; const ev = b.serve(from, best); if (ev.length) { this.handle(ev); this.afterAction(); return; } }
      sfx("nope"); back(); return;
    }
    const to = this.cellAt(p);
    if (to < 0 || to === from) { back(); return; }
    pc.mode = M_REST;
    if (b.canMerge(from, to)) { this.act({ k: "merge", a: from, b: to }); return; }
    if (b.kind[to] === 0) { this.act({ k: "move", a: from, b: to }); return; }
    sfx("nope"); back();
  };
  private useBooster(i: number) {
    const b = this.armed; this.armed = null;
    if (!b || !this.opts.useBooster(b)) return;
    if (this.mode === "fail") { this.mode = "play"; this.modeT = 0; }
    const ev = b === "whisk" ? this.board.upgrade(i) : this.board.scoop(i);
    if (!ev.length) { sfx("nope"); this.opts.refund(b); return; }
    sfx(b === "whisk" ? "whisk" : "spoon");
    this.handle(ev); this.afterAction();
  }
  /** keyboard: Space / Enter drops a candy */
  key(k: string) { if (k === " " || k === "enter") { this.drop(); return true; } return false; }

  // ---------------------------------------------------------------- HUD and order bubbles
  private pushHud() {
    const b = this.board, p = this.plan;
    if (!p) return;
    this.opts.onHud({
      stage: p.n, sugar: b.sugar, maxSugar: this.sugarMax, coins: this.coins + (this.mode === "clear" ? 0 : b.coins),
      goals: b.goals.map((g) => ({ kind: g.kind, need: g.need, left: b.goalLeft(g), tier: g.tier })),
      boss: b.boss ? { name: p.shop.boss.name, title: p.shop.boss.title, hp: b.boss.hp, max: b.boss.max, next: b.boss.every - (b.spawns % b.boss.every) } : null,
      orders: b.orders.map((o) => ({ id: o.id, items: o.items, got: o.got, patience: o.patience, left: o.left })),
      lost: b.lost, lostAllowed: b.lostAllowed, armed: this.armed, maxTier: b.maxTier,
    });
  }
  private placeBubbles() {
    const layer = this.opts.bubbles; if (!layer) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const kids = layer.children;
    for (let k = 0; k < kids.length; k++) {
      const el = kids[k] as HTMLElement;
      const id = Number(el.dataset.oid);
      const c = this.people.get(id);
      if (!c) { el.style.opacity = "0"; continue; }
      _v.set(c.x, (this.shop?.floorY ?? 0) + 2.4, this.shop?.custZ ?? 0).project(this.camera);
      el.style.opacity = "1";
      el.style.transform = `translate(${Math.round((_v.x * 0.5 + 0.5) * r.width)}px, ${Math.round((-_v.y * 0.5 + 0.5) * r.height)}px) translate(-50%, -100%)`;
    }
  }
  /** pictures of every tier for the HTML (drawn once with this renderer) */
  private makeIcons() {
    this.iconsDone = true;
    try {
      const S = 64, rt = new THREE.WebGLRenderTarget(S, S);
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight("#ffffff", "#806070", 1.3)); const dl = new THREE.DirectionalLight("#ffffff", 1.2); dl.position.set(2, 4, 3); sc.add(dl);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 1.5, 2.4); cam.lookAt(0, 0.42, 0);
      const buf = new Uint8Array(S * S * 4), cv = document.createElement("canvas"); cv.width = S; cv.height = S; const x = cv.getContext("2d")!;
      const icons: Record<string, string> = {};
      const shoot = (geo: THREE.BufferGeometry, key: string) => {
        const m = new THREE.Mesh(geo, this.mat); sc.add(m);
        this.renderer.setRenderTarget(rt); this.renderer.setClearColor(0x000000, 0); this.renderer.clear(); this.renderer.render(sc, cam);
        this.renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
        const img = x.createImageData(S, S);
        for (let y = 0; y < S; y++) img.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
        x.putImageData(img, 0, 0); icons[key] = cv.toDataURL(); sc.remove(m);
      };
      for (let t = 1; t <= MAX_TIER; t++) shoot(candyGeo(t), `t${t}`);
      shoot(boxGeo(2), "box"); shoot(iceGeo(1), "ice"); shoot(starGeo(), "star"); shoot(sourGeo(2), "sour");
      this.renderer.setRenderTarget(null); this.renderer.setClearColor(0x000000, 1); rt.dispose();
      this.opts.onEvent({ k: "icons", icons });
    } catch { /* icons are a nicety */ }
  }

  // ---------------------------------------------------------------- tests, the store art and the clip
  busy() { return this.mode !== "play" || !this.idle(); }
  noDraw = false;
  private botAct() {
    const a = bestAction(this.board);
    if (a) { if (a.k === "spawn") this.drop(); else this.act(a); }
  }
  /** the store art and the clip: fill some empty cells with a spread of candies (a staged tray, never used in play) */
  showcase(fill = 0.55, top = 10) {
    const b = this.board;
    for (let i = 0; i < b.n; i++) {
      if (b.kind[i] === 0 && Math.random() < fill) { b.kind[i] = CANDY; b.id[i] = b.nextId++; }
      if (b.kind[i] === CANDY && Math.random() < 0.6) b.tier[i] = 1 + Math.floor(Math.pow(Math.random(), 1.1) * top);
    }
    this.reconcile();
  }
  /** run the game for a while without drawing (the clip recorder warms a stage up with the auto-player) */
  warm(seconds: number, dt = 1 / 30) { this.noDraw = true; for (let t = 0; t < seconds; t += dt) this.frameStep(dt); this.noDraw = false; }
  skipIntro() { if (this.cine) this.cine.t = this.cine.dur; }
  /** pose the camera for the store art: zoom toward the tray (0–1), lower the camera, slide it sideways */
  pose(zoom: number, lower = 0, side = 0) {
    this.cine = null; this.frame();
    this.camPos.copy(this.fitPos).lerp(this.fitLook, zoom); this.camPos.y -= lower; this.camPos.x += side;
    this.camLook.copy(this.fitLook); this.camLook.x += side * 0.3;
    this.fitPos.copy(this.camPos); this.fitLook.copy(this.camLook);
  }
}

const TIER_COL = ["#ffffff", "#ff3b5c", "#ff5fa0", "#3fd27a", "#ffd21f", "#ff8fc0", "#ff7ac8", "#7ae0c0", "#e8203c", "#c8a0ff", "#8a4a2a", "#2f9bff", "#ffd21f"];
