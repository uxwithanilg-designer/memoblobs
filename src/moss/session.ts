// Mossblade — the session: the loop, input, the stage flow, the camera's big moments and every sound.
// A stage opens with the camera swooping in on Pip and a banner naming the stage and its goal. Big air combos get a
// beat of slow motion and a punch-in; a boss is revealed with a pan and its name; walking into the door zooms in on it,
// STAGE CLEAR — and the next stage starts by itself with a "Stage N started" banner. No menus between stages. Losing
// the last heart starts the stage over. Sounds are panned by where they happen; the forest murmurs around you.
import { audio, type Sound } from "@/lib/audio";
import { Camera } from "./camera";
import { clamp, hash } from "./core";
import { LANDS } from "./lands";
import { ROWS, TS } from "./level";
import { MossMusic } from "./music";
import { Fx, Renderer } from "./render";
import { CLOAKS, useMoss } from "./save";
import { GOAL_INFO, goalLine, stageDef, type StageDef } from "./stages";
import { PH, World, type WEvent } from "./world";

export const MOSS_SFX = ["gun", "airjump", "pop", "heal", "jump", "walljump", "land", "dash", "hit", "kill", "lamp", "bomb", "spring", "seed", "cage", "flag", "hurt", "respawn", "door", "locked", "shoot", "slam", "crumble", "boss", "boss_hit", "boss_stun", "boss_down", "boss_attack", "gate", "combo", "clear", "next", "start", "fail", "select", "tap", "restart", "whoosh", "tick", "amb_birds", "amb_wind", "amb_night", "amb_water"] as const;
export type MossSfx = (typeof MOSS_SFX)[number];
export const mossSound = (k: MossSfx) => `a:moss_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info"; dur: number; id: number }
export interface Hud {
  n: number; title: string; land: string; goalIcon: string; goalText: string; progress: number; target: number; showProgress: boolean;
  hearts: number; maxHearts: number; time: number; combo: number; dashes: number; boss: { name: string; hp: number; max: number } | null; phase: Phase;
}
export type Phase = "title" | "intro" | "play" | "dead" | "clear" | "warp";
export interface SessionOpts {
  stage: number; title: boolean; cloak: number;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onBars?: (k: number) => void;
  onClear?: (def: StageDef, coins: number, kills: number, seeds: number) => void;
  onStageStart?: (def: StageDef) => void;
}

export class MossSession {
  private host: HTMLElement;
  readonly cv: HTMLCanvasElement;
  readonly r: Renderer;
  readonly cam = new Camera();
  readonly fx = new Fx();
  private music = new MossMusic();
  world!: World;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0;
  private hudT = 0; private hudKey = "";
  private ro: ResizeObserver;
  private salt = 0; private paused = false; private disposed = false;
  private sndT: Record<string, number> = {};
  private bannerT = 0; private bannerDur = 0; private bannerId = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false; private ambT = 4; private tickS = -1;
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private hitStop = 0;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.cv = document.createElement("canvas");
    Object.assign(this.cv.style, { position: "absolute", inset: "0", width: "100%", height: "100%", imageRendering: "pixelated", touchAction: "none" });
    host.appendChild(this.cv);
    this.r = new Renderer(this.cv);
    this.r.cloak = CLOAKS[o.cloak]?.col ?? CLOAKS[0].col;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __moss?: MossSession }).__moss = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }
  setCloak(i: number) { this.r.cloak = CLOAKS[i]?.col ?? CLOAKS[0].col; }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    this.world = new World(d, this.salt);
    this.world.auto = title || this.autoAll; this.world.immortal = title || this.autoAll;
    this.r.setWorld(this.world);
    this.fx.parts.length = 0; this.fx.texts.length = 0; this.fx.arcs.length = 0;
    this.cam.bounds = { x0: 0, x1: this.world.w * TS, y0: -400, y1: ROWS * TS };
    const L = LANDS[d.land];
    this.music.play({ seed: hash(d.n, this.salt, 3), band: L.music.band, root: L.music.root, mode: L.music.mode, bpm: L.music.bpm, mood: title ? "title" : d.boss ? "boss" : "play" });
    this.cam.clearShots();
    const P = this.world.P;
    // a long stage you left part-way: back at the last flag you touched
    if (!title) { const sv = useMoss.getState(); if (sv.cpStage === n && sv.cp >= 0) this.world.restoreFlag(sv.cp); }
    if (title) { this.phase = "title"; this.cam.cut(P.x, P.y - 30, 1); this.setBanner(null); this.barsTo = 0; return; }
    // the swoop: from up ahead in the trees, down onto Pip
    this.cam.cut(P.x + 160, P.y - 110, 0.82);
    this.cam.shot(P.x + 40, P.y - 40, 0.92, 1.1, 0.1);
    this.cam.shot(P.x, P.y - 20, 1, 0.8, 0);
    this.world.active = false;
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  private label(d: StageDef) { return d.boss ? d.title : `${LANDS[d.sky].name} · ${d.title}`; }
  start(n: number) {
    this.salt = 0; this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n}`, sub2: this.label(d), sub: goalLine(d), color: d.boss ? "#ff6a7a" : "#ffd84a", kind: "start", dur: 3.4 });
    this.sfx("start", 0.7);
  }
  private nextStage() {
    this.salt = 0;
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.boss ? "BOSS STAGE!" : `STAGE ${n} STARTED`, sub2: this.label(d), sub: goalLine(d), color: d.boss ? "#ff6a7a" : "#8aff9a", kind: "start", dur: 3.4 });
    this.sfx("next", 0.8);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }

  // ---------------------------------------------------------------- input
  /** the touch stick (−1..1) */
  setStick(x: number, y: number) { this.stick.x = x; this.stick.y = y; }
  press(k: "jump" | "dash" | "shoot", down: boolean) {
    const I = this.world.input;
    if (k === "jump") { if (down && !I.jump) I.jumpPress = true; I.jump = down; }
    else if (k === "shoot") I.shoot = down;
    else if (down) I.dashPress = true;
  }
  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (this.phase === "title") return;
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s", " ", "z", "x", "k", "j", "shift", "c"].includes(k)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(k);
    if (k === " " || k === "z" || k === "j" || k === "w" || k === "arrowup") this.press("jump", true);
    if (k === "x" || k === "k" || k === "shift") this.press("dash", true);
    if (k === "c" || k === "l" || k === "f") this.press("shoot", true);
  };
  private onKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.delete(k);
    if (k === " " || k === "z" || k === "j" || k === "w" || k === "arrowup") { if (!["z", "j", "w", "arrowup", " "].some((q) => this.keys.has(q))) this.press("jump", false); }
    if ((k === "c" || k === "l" || k === "f") && !["c", "l", "f"].some((q) => this.keys.has(q))) this.press("shoot", false);
  };
  pause(on: boolean) { this.paused = on; if (!on) this.last = performance.now(); }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.paused) dt = 0;
    this.update(dt);
    this.r.render(this.world, this.cam, this.fx, this.paused ? 0 : dt);
  };
  private update(realDt: number) {
    const w = this.world, P = w.P;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro": if (!this.cam.busy) { this.phase = "play"; this.barsTo = 0; w.active = true; } break;
      case "clear": if (this.phaseT > 2.8) { this.phase = "warp"; this.phaseT = 0; this.sfx("whoosh", 0.6); } break;
      case "warp": if (this.phaseT > 0.3) { this.nextStage(); return; } break;
    }
    if (this.paused) return;
    // input: keys or the stick
    const I = w.input;
    if (!w.auto) {
      let x = this.stick.x, y = this.stick.y;
      if (this.keys.has("arrowleft") || this.keys.has("a")) x = -1; if (this.keys.has("arrowright") || this.keys.has("d")) x = 1;
      if (this.keys.has("arrowup") || this.keys.has("w")) y = -1; if (this.keys.has("arrowdown") || this.keys.has("s")) y = 1;
      I.x = this.phase === "play" ? x : 0; I.y = this.phase === "play" ? y : 0;
      if (this.phase !== "play") { I.jumpPress = false; I.dashPress = false; I.shoot = false; }
    }
    // the world: fixed steps, with a tiny hit-stop on big hits
    let dt = realDt * this.cam.slow;
    if (this.hitStop > 0) { this.hitStop -= realDt; dt *= 0.08; }
    if (this.phase !== "warp" && (this.phase === "play" || this.phase === "title" || this.phase === "clear" || this.phase === "intro" || this.phase === "dead")) {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 120 && steps < 8) { w.step(1 / 120); this.acc -= 1 / 120; steps++; this.events(); }
      if (steps === 8) this.acc = 0;
    }
    this.fx.step(dt);
    // camera
    const vw = this.r.bw, vh = this.r.bh;
    // the preview clips (autopilot) get a closer camera so Pip reads well on a small card
    this.cam.update(realDt, P.x, P.y - PH / 2, P.vx, P.face, vw, vh, this.autoAll && vw > vh ? 1.55 : 1);
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // the forest around you
    this.ambT -= realDt;
    if (this.ambT <= 0 && this.phase !== "title") {
      this.ambT = 4 + Math.random() * 6;
      const night = w.sky.night;
      const k: MossSfx = night ? (Math.random() < 0.7 ? "amb_night" : "amb_wind") : (["amb_birds", "amb_birds", "amb_wind", "amb_water"] as const)[Math.floor(Math.random() * 4)];
      audio.play(mossSound(k), { gain: 0.14 + Math.random() * 0.1, pan: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.5), rate: 0.9 + Math.random() * 0.2 });
    }
    if (w.def.time && this.phase === "play") { const s = Math.ceil(w.time); if (s <= 10 && s > 0 && s !== this.tickS) { this.tickS = s; this.sfx("tick", 0.4, undefined, undefined, s <= 5 ? 1.2 : 1); } }
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) { this.hudT = 0.1; const h = this.hud(), key = JSON.stringify(h); if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); } }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() { const w = this.world; for (const e of w.events) this.onEvent(e, w); w.events.length = 0; }
  private onEvent(e: WEvent, w: World) {
    const fx = this.fx, cam = this.cam, P = w.P, d = this.def, title = this.phase === "title";
    const L = w.land;
    switch (e.t) {
      case "jump": this.sfx("jump", 0.35, P.x, P.y); fx.dust(P.x, P.y, 3); break;
      case "walljump": this.sfx("walljump", 0.4, P.x, P.y); fx.dust(P.x - P.face * 6, P.y - 6, 4); break;
      case "land": if (e.v > 260) { this.sfx("land", clamp(e.v / 900, 0.15, 0.45), P.x, P.y); fx.dust(P.x, P.y, 5, L.grass[1]); } break;
      case "dash": this.sfx("dash", 0.45, P.x, P.y, 0.95 + Math.random() * 0.1); fx.slash(P.x + e.dx * 8, P.y - PH / 2 + e.dy * 8, Math.atan2(e.dy, e.dx), "#e8ffd8", 13); break;
      case "hit": {
        const big = e.combo >= 5;
        this.sfx(e.kill ? "kill" : "hit", 0.55, e.x, e.y, 1 + Math.min(0.6, e.combo * 0.07));
        fx.burst(e.x, e.y, e.foe === "shot" ? "#ffb0c0" : "#ffffff", e.kill ? 12 : 6, 110, 2); if (e.kill) fx.burst(e.x, e.y, L.accent, 8, 90, 2);
        fx.slash(e.x, e.y, Math.atan2(e.y - P.y, e.x - P.x), "#ffffff", 16);
        if (e.combo >= 2) fx.text(e.x, e.y - 12, `${e.combo}`, e.combo >= 5 ? "#ff7af0" : "#ffe07a", big);
        if (!title) { this.hitStop = e.kill ? 0.06 : 0.035; cam.kick(e.kill ? 0.35 : 0.2); if (big) { cam.slowMo(0.45, 0.28); cam.punchIn(0.5); } }
        break;
      }
      case "lamp": this.sfx("lamp", 0.45, e.x, e.y, 1 + Math.min(0.6, e.combo * 0.06)); fx.burst(e.x, e.y - 4, "#bfe8ff", 8, 70, 2, 0); if (e.combo >= 2) fx.text(e.x, e.y - 16, `${e.combo}`, "#bfe8ff"); break;
      case "bomb": this.sfx("bomb", 0.7, e.x, e.y); fx.burst(e.x, e.y, "#ff7a3a", 18, 140, 3); fx.burst(e.x, e.y, "#ffe04a", 10, 100, 2); if (!title) cam.kick(0.5); break;
      case "spring": this.sfx("spring", 0.5, e.x, e.y); break;
      case "seed": this.sfx("seed", 0.4, e.x, e.y, 1 + (w.seeds % 5) * 0.05); fx.burst(e.x, e.y, "#ffe07a", 8, 60, 2, 0); fx.text(e.x, e.y - 10, d.goal === "seeds" ? `${Math.min(w.seeds, d.target)}/${d.target}` : "+1", "#ffe07a"); break;
      case "cage": this.sfx("cage", 0.6, e.x, e.y); fx.burst(e.x, e.y, "#ff9ad8", 16, 90, 2, -40); fx.text(e.x, e.y - 12, d.goal === "rescue" ? `FREED ${Math.min(w.rescued, d.target)}/${d.target}` : "FREED!", "#ff9ad8"); break;
      case "flag": if (!title) useMoss.getState().setCheckpoint(d.n, w.cp); this.sfx("flag", 0.5, e.x, e.y); fx.text(e.x, e.y - 18, "CHECKPOINT", L.accent); fx.burst(e.x, e.y - 8, L.accent, 10, 70, 2); break;
      case "hurt": this.sfx("hurt", 0.7, e.x, e.y); fx.burst(P.x, P.y - 8, "#ff5a6a", 12, 100, 2); if (!title) { cam.kick(0.6); this.hitStop = 0.08; } if (w.hearts > 0 && !title) fx.text(P.x, P.y - 22, w.hearts === 1 ? "LAST HEART!" : "-1", "#ff6a7a"); break;
      case "respawn": this.sfx("respawn", 0.5); fx.burst(P.x, P.y - 8, "#bff0a0", 12, 60, 2, -30); break;
      case "dead": if (title) return; this.sfx("fail", 0.8); this.music.duck(2); this.setBanner({ title: "OUT OF HEARTS", sub: "Back to the last flag with full hearts", color: "#ff6a7a", kind: "info", dur: 2.2 }); break;
      case "airjump": this.sfx("airjump", 0.4, P.x, P.y); fx.burst(P.x, P.y, "#e8ffd8", 8, 60, 2, 0); break;
      case "gun": this.sfx("gun", 0.28, e.x, e.y, 0.95 + Math.random() * 0.1); fx.burst(e.x, e.y, "#fff4a0", 2, 40, 1, 0); break;
      case "pop": fx.burst(e.x, e.y, "#fff4a0", 3, 50, 1); break;
      case "heal": this.sfx("heal", 0.5); fx.text(P.x, P.y - 30, "+1 HEART", "#ff9aaa"); break;
      case "door": this.clearStage(); break;
      case "locked": {
        this.sfx("locked", 0.6);
        const need = d.goal === "seeds" ? `${d.target - w.seeds} more seeds` : d.goal === "rescue" ? `${d.target - w.rescued} more sprites` : d.goal === "combo" ? `a ${d.target}-hit combo` : d.goal === "hunt" ? `${d.target - w.kills} more enemies` : "the boss defeated";
        this.setBanner({ title: "THE DOOR IS SEALED", sub: `It needs ${need}`, color: "#ffd84a", kind: "info", dur: 2.2 });
        break;
      }
      case "shoot": this.sfx("shoot", 0.25, e.x, e.y); break;
      case "slam": { this.sfx("slam", 0.55, e.x, e.y); fx.dust(e.x, e.y, 8, "#c8b898"); if (!title && Math.abs(e.x - P.x) < 200) cam.kick(0.4); break; }
      case "crumble": this.sfx("crumble", 0.35, e.x, e.y); fx.dust(e.x, e.y, 3, L.dirt[2]); break;
      case "bossWake": {
        const B = w.boss!;
        this.sfx("boss", 0.9); this.music.duck(1.6);
        cam.shot(B.x, B.y - 20, 1.3, 0.8, 1.1); cam.shot(P.x, P.y - 20, 1, 0.6, 0);
        this.barsTo = 1; window.setTimeout(() => { this.barsTo = 0; }, 2300);
        this.setBanner({ title: B.name.toUpperCase(), sub: d.boss!.tier === 2 ? `Lord of ${LANDS[d.land].name}` : `Guardian of ${LANDS[d.land].name}`, color: "#ff6a7a", kind: "info", dur: 2.4 });
        break;
      }
      case "bossHit": this.sfx("boss_hit", 0.8, e.x, e.y); fx.burst(e.x, e.y, "#ffffff", 14, 140, 2); fx.burst(e.x, e.y, L.accent, 10, 110, 3); cam.kick(0.5); cam.punchIn(0.35); this.hitStop = 0.08; break;
      case "bossStun": this.sfx("boss_stun", 0.7, e.x, e.y); fx.text(e.x, e.y - 30, "STUNNED!", "#ffe04a", true); break;
      case "bossDown": this.sfx("boss_down", 1); cam.slowMo(0.25, 1.2); cam.kick(1); for (let k = 0; k < 5; k++) fx.burst(e.x + (Math.random() - 0.5) * 30, e.y + (Math.random() - 0.5) * 30, ["#ffffff", "#ffe04a", L.accent, "#ff7a3a", "#8aff9a"][k], 20, 160, 3); this.setBanner({ title: "BOSS DEFEATED!", sub: "The way is open - to the door!", color: "#ffd84a", kind: "info", dur: 2.4 }); break;
      case "bossAttack": this.sfx("boss_attack", 0.6, e.x, e.y); break;
      case "gate": this.sfx("gate", 0.7); break;
      case "timeUp": this.sfx("fail", 0.5); this.setBanner({ title: "TIME UP!", sub: "-1 heart · +15 seconds", color: "#ff8a5a", kind: "info", dur: 2 }); break;
      case "combo": if (e.n >= 3) { this.sfx("combo", 0.6, P.x, P.y, 1 + Math.min(0.5, e.n * 0.05)); fx.text(P.x, P.y - 26, `COMBO x${e.n}`, e.n >= 6 ? "#ff7af0" : "#ffe07a", e.n >= 5); } break;
    }
  }
  private clearStage() {
    if (this.phase === "clear" || this.phase === "title") { if (this.phase === "title") this.load(this.def.n, true); return; }
    const d = this.def, w = this.world;
    this.phase = "clear"; this.phaseT = 0;
    const door = w.things.find((k) => k.k === "door")!;
    this.cam.shot(door.x, door.y - 8, 1.55, 0.9, 1.6);
    this.barsTo = 1; this.music.duck(2.4);
    this.sfx("door", 0.8); window.setTimeout(() => { if (!this.disposed) this.sfx("clear", 1); }, 250);
    const coins = 5 + Math.round(d.d * 10) + w.seeds + (d.boss ? 25 : 0) + w.hearts * 2;
    this.setBanner({ title: "STAGE CLEAR!", sub: `+${coins} coins · ${w.kills} foes · ${w.seeds} seeds`, color: "#ffd84a", kind: "clear", dur: 2.7 });
    for (let k = 0; k < 4; k++) this.fx.burst(door.x + (Math.random() - 0.5) * 30, door.y - 10, ["#ffe07a", "#ffffff", w.land.accent, "#8aff9a"][k], 16, 120, 2, 60);
    this.o.onClear?.(d, coins, w.kills, w.seeds);
  }

  private sfx(k: MossSfx, gain: number, x?: number, y?: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 40) return;
    this.sndT[k] = now;
    let pan = 0, g = gain;
    if (x !== undefined) {
      const dx = x - this.cam.x, half = this.r.bw / 2;
      pan = clamp(dx / Math.max(1, half), -1, 1) * 0.85;
      g *= clamp(1 - Math.hypot(dx, (y ?? this.cam.y) - this.cam.y) / 500, 0.2, 1);
    }
    audio.play(mossSound(k), { gain: g, pan, rate, duck: k === "clear" || k === "boss_down" || k === "fail" });
  }

  hud(): Hud {
    const w = this.world, d = this.def, P = w.P;
    const showProgress = ["seeds", "rescue", "combo", "hunt"].includes(d.goal);
    return {
      n: d.n, title: d.title, land: LANDS[d.sky].name, goalIcon: GOAL_INFO[d.goal].icon, goalText: goalLine(d),
      progress: Math.min(d.target, w.progress()), target: d.target, showProgress,
      hearts: Math.max(0, w.hearts), maxHearts: w.maxHearts, time: d.time ? Math.max(0, Math.ceil(w.time)) : -1,
      combo: P.combo, dashes: P.dashes, boss: w.boss && w.boss.awake && w.boss.alive ? { name: w.boss.name, hp: Math.max(0, w.boss.hp), max: w.boss.max } : null, phase: this.phase,
    };
  }
  autopilot(on: boolean) { this.autoAll = on; this.world.auto = on; this.world.immortal = on; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    this.music.dispose();
    this.cv.remove();
    const g = window as unknown as { __moss?: MossSession };
    if (g.__moss === this) delete g.__moss;
  }
}
