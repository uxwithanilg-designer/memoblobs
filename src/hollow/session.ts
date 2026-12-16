// Hollowmere Grand — the session: the loop, the stage flow, the cinematic camera and the sound.
// A floor opens on a slow shot from high in a corner of the first room down to Ivy, a cut to something waiting in the
// dark (its eyes light up), a low shot of Ivy's face and a swing round behind her — then you play, over her shoulder.
// The camera works like a film: in the big rooms it sits high in a corner like a security camera and turns to watch
// her (cutting to a new corner as she walks into each room), in the corridors and small rooms it follows behind her,
// kept out of the walls; a drag swings it round. The stick is read in the camera's frame and that frame is held while
// you keep pushing, so a cut never turns your run round. It snaps over her shoulder to the haunt's face when one
// catches her, punches in the first time one sees her, and when the lift wakes and she steps in, it watches from the
// corridor as the brass doors close on her. Then the next floor starts by itself with a "STAGE N STARTED" banner — no
// menus between stages. Lose your last heart and the same floor starts over after a moment, a little easier after a
// few tries. Every sound is placed round you: steps and doors where they happen, haunts breathing left or right and
// muffled behind walls.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import * as THREE from "three";
import { HmCam, type Shot } from "./camera";
import { Rng, angDiff, clamp, hash } from "./core";
import { HmEngine } from "./engine";
import { PROP } from "./house";
import { DIRS } from "./path";
import { lightById } from "./lights";
import { HmMusic } from "./music";
import { CEIL, EYE, HM3D } from "./render3d";
import { type Ev, Sim } from "./sim";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, bossLabel, goalText, stageDef, worldLabel, type StageDef, type StageType } from "./stages";
import { SYMBOLS } from "./symbols";
import { WORLDS, type Band } from "./worlds";

export const HM_SFX = [
  "tap", "select", "buy", "start", "next", "count",
  "step_wood", "step_stone", "step_soft", "door_open", "door_close", "door_bang", "door_locked", "unlock", "sealed",
  "key", "note", "fuse", "fuse_in", "power", "candle", "mask", "mask_in", "musicbox", "battery", "heart", "shard",
  "search", "found", "empty", "hide", "unhide", "seen", "heard", "lost", "glimpse", "growl", "shriek", "whisper",
  "doll_clack", "doll_giggle", "crawler_skitter", "crawler_shriek", "caught", "sting", "lights_out", "lights_on",
  "thunder", "clock", "drip", "creak", "dawn", "escape", "win", "fail", "code_ok", "code_bad", "keypad",
  "sense", "tired", "battery_low", "light_on", "light_off", "seal_open", "boss", "wake",
  "flash", "flash_ready", "stun", "photo", "lift_ding", "lift_doors",
] as const;
export type HmSfx = (typeof HM_SFX)[number];
export const hmSound = (k: HmSfx) => `a:hollow_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "fail"; dur: number; id: number }
export interface Pop { text: string; color: string; big: boolean; id: number }
export type Phase = "title" | "intro" | "play" | "caught" | "escape" | "clear" | "fail";
export interface Hud {
  n: number; title: string; world: string; type: StageType; typeName: string; typeIcon: string; goal: string; remix: boolean;
  hearts: number; flash: number; flashMax: number; stamina: number; tired: boolean;
  got: number; need: number; dawn: number;
  keys: number; keysNeed: number; notes: { sym: number; dig: number; got: boolean }[]; fuses: number; masks: number; music: boolean; shards: number;
  sense: number; action: string; actionKind: string; hidden: string; open: boolean; threat: number; lightsOut: boolean;
  boss: string; phase: Phase; auto: boolean;
}
export interface KeypadInfo { syms: { name: string; d: string; col: string; evenodd?: boolean }[]; known: number[] }
export interface MapData { W: number; H: number; t: Uint8Array; room: Int16Array; visited: boolean[]; px: number; py: number; yaw: number; exit: { x: number; y: number } | null; open: boolean; doors: { x: number; y: number; lock: boolean; barred: boolean }[] }
export interface SessionOpts {
  stage: number; title: boolean; light: () => string; hearts: () => number; assist: (n: number) => number;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onPop?: (p: Pop) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, shards: number, hearts: number, caught: number) => void;
  onFail?: (def: StageDef, shards: number, caught: number) => void;
  /** screen effects: hurt (red), caught (dark), sense (a ripple), escape (white), lightning */
  onFlash?: (kind: "hurt" | "caught" | "sense" | "escape" | "lightning" | "seen" | "flash") => void;
  onTip?: (key: string) => void;
  onKeypad?: (open: boolean) => void;
}
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class HmSession {
  private host: HTMLElement;
  readonly r: HM3D;
  readonly cam = new HmCam();
  private music = new HmMusic();
  private engine = new HmEngine();
  s!: Sim;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0;
  private hudT = 0; private hudKey = "";
  private ro: ResizeObserver;
  private paused = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  private bannerT = 0; private bannerDur = 0; private bannerId = 0; private popId = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false;
  private ambT = 5; private boltT = 9;
  private song = -1;
  private bob = 0; private bobAmp = 0; private lastX = 0; private lastY = 0;
  private wasSeen = false; private calmT = 0;
  private escT = 0; private escStep = 0;
  private hideYaw = 0;
  // the third-person camera: following behind (camYaw, swung by drags) or fixed high in a big room's corner
  private camYaw = 0; private ctrlYaw = 0; private roomCam = -1; private manualRoom = -1;
  private roomPos = new THREE.Vector3(); private tpPos = new THREE.Vector3(); private tpLook = new THREE.Vector3(); private tpFov = 70; private tpInit = false;
  private flashWas = 0;
  // input: the left stick moves you, a drag looks around, keys do both
  private stickX = 0; private stickY = 0; private keyX = 0; private keyY = 0; private keyRun = false; private keySneak = false;
  private lookX = 0; private lookY = 0;
  private titleT = 0;
  private keypadOpen = false;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new HM3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __hollow?: HmSession }).__hollow = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- framing
  private vfov() {
    const a = this.r.aspect;
    return a >= 1 ? 64 : clamp((2 * Math.atan(Math.tan((31 * Math.PI) / 180) / a) * 180) / Math.PI, 64, 100);
  }
  /** your eyes this frame */
  private eyes(): Shot {
    const s = this.s, p = s.p, h = s.h;
    if (p.hidden >= 0) {
      const pr = h.props[p.hidden], fr = s.frontOf(pr);
      const y = pr.kind === "wardrobe" ? 1.5 : pr.kind === "coffin" ? 0.5 : 0.32;
      const k = pr.kind === "wardrobe" ? 0.1 : 0.25;
      const pos = V(fr.cx + (fr.x - fr.cx) * k, y, fr.cy + (fr.y - fr.cy) * k);
      return { pos, look: pos.clone().add(V(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch))), fov: this.vfov() * 0.92, roll: 0 };
    }
    const run = p.mode === "run", y = (p.mode === "sneak" ? 1.28 : EYE) + Math.sin(this.bob * 2) * 0.03 * this.bobAmp * (run ? 1.8 : 1) + (p.mode === "still" ? Math.sin(performance.now() / 900) * 0.006 : 0);
    const pos = V(p.x, y, p.y);
    const look = pos.clone().add(V(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)));
    return { pos, look, fov: this.vfov() + (run ? 5 : 0), roll: run ? Math.sin(this.bob) * 0.012 * this.bobAmp : 0 };
  }
  /** the camera's heading (it looks along -sin, -cos) */
  private yawOf(from: THREE.Vector3, to: THREE.Vector3) { return Math.atan2(-(to.x - from.x), -(to.z - from.z)); }
  /** a big room gets its own fixed corner camera */
  private wantT = 0;
  private bigRoom(ri: number) { const rm = this.s.h.rooms[ri]; return !!rm && rm.kind !== "hall" && Math.min(rm.w, rm.h) >= 4 && rm.w * rm.h >= 20; }
  /** over the shoulder: where the camera wants to be this frame (snap: no easing) */
  private tp(dt: number, snap = false): Shot {
    const s = this.s, p = s.p, h = s.h;
    const ti = s.tileAt(p.x, p.y), ri = ti >= 0 ? h.room[ti] : -1;
    if (ri !== this.manualRoom && this.manualRoom >= 0 && ri >= 0 && h.rooms[ri].kind !== "hall") this.manualRoom = -1;
    let want = ri >= 0 && ri !== this.manualRoom && this.bigRoom(ri) ? ri : -1;
    // in a doorway: keep the room's camera only while she's still at its edge, so it never films an empty room
    if (ri < 0 && this.roomCam >= 0) {
      const rm = h.rooms[this.roomCam], m = 0.12;
      want = p.x > rm.x - m && p.x < rm.x + rm.w + m && p.y > rm.y - m && p.y < rm.y + rm.h + m ? this.roomCam : -1;
    }
    // a corner camera only once she's really in the room (no flicker when she cuts across a corner of one)
    if (want >= 0 && want !== this.roomCam && !snap) { this.wantT += dt; if (this.wantT < 0.35) want = this.roomCam; } else this.wantT = 0;
    if (want !== this.roomCam && (want >= 0 || ri >= 0 || this.roomCam >= 0)) {
      this.roomCam = want;
      if (want >= 0) {
        // the corner behind her as she comes in, not right on top of her
        const rm = h.rooms[want], ins = 0.42;
        const fx = -Math.sin(p.yaw), fy = -Math.cos(p.yaw);
        let best = -1e9;
        for (const [cx, cy] of [[rm.x + ins, rm.y + ins], [rm.x + rm.w - ins, rm.y + ins], [rm.x + ins, rm.y + rm.h - ins], [rm.x + rm.w - ins, rm.y + rm.h - ins]]) {
          const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) || 1;
          // never a corner over a wardrobe or a clock (its top would fill the shot), nor one that can't see her
          const tx = Math.floor(cx), ty = Math.floor(cy);
          let block = 0;
          for (const pr of h.props) {
            if (!PROP[pr.kind].tall) continue;
            for (let k = 0; k < pr.len; k++) { const px = pr.x + (pr.face % 2 === 0 ? k : 0), py = pr.y + (pr.face % 2 === 1 ? k : 0); if (Math.abs(px - tx) <= 1 && Math.abs(py - ty) <= 1) block = 1; }
          }
          for (let k = 0.6; k < d - 0.4; k += 0.25) { const i = s.tileAt(cx - dx / d * k, cy - dy / d * k); if (i < 0 || s.sightSolid(i % h.W, (i / h.W) | 0)) { block += 2; break; } }
          const sc = (-(dx * fx + dy * fy) / d) * 2 - Math.abs(d - 5) * 0.35 - (d < 2.2 ? 3 : 0) - block * 4;
          if (sc > best) { best = sc; this.roomPos.set(cx, CEIL - 0.32, cy); }
        }
        snap = true;
      } else {
        // out of a room into a corridor: pick up behind her
        this.camYaw = p.yaw; snap = true;
      }
    }
    let pos: THREE.Vector3, look: THREE.Vector3, fov: number;
    const base = this.vfov();
    if (this.roomCam >= 0) {
      pos = this.roomPos.clone();
      look = V(p.x, 1.0, p.y);
      const d = Math.hypot(pos.x - p.x, pos.z - p.y);
      fov = clamp(base * Math.pow(5.2 / Math.max(5.2, d), 0.55), 40, base);
    } else {
      // behind her: the camera drifts round behind where she's heading when she walks forwards
      const mv = Math.hypot(p.vx, p.vy);
      if (mv > 0.4 && !snap) this.camYaw += angDiff(this.camYaw, p.yaw) * Math.min(1, dt * (s.auto ? 2.2 : 1.5 * Math.max(0.15, this.stickY + this.keyY)));
      const fx = -Math.sin(this.camYaw), fy = -Math.cos(this.camYaw);
      const back = 3.1;
      let d = back;
      for (let k = 0.2; k <= back; k += 0.1) {
        const x = p.x - fx * k, y = p.y - fy * k, i = s.tileAt(x, y);
        // walls, and door frames she has already passed (an open leaf would fill the shot)
        if (i < 0 || h.t[i] === 0 || s.sightSolid(i % h.W, (i / h.W) | 0) || (i !== ti && s.doorOf(i))) { d = Math.max(0.6, k - 0.35); break; }
      }
      const tight = clamp(1 - (d - 0.6) / 2.0, 0, 1);
      pos = V(p.x - fx * d, 2.15 + tight * 0.5, p.y - fy * d);
      look = V(p.x + fx * (1.4 - tight * 0.8), 1.05 - tight * 0.25, p.y + fy * (1.4 - tight * 0.8));
      fov = base;
    }
    if (snap || !this.tpInit) { this.tpPos.copy(pos); this.tpLook.copy(look); this.tpFov = fov; this.tpInit = true; }
    else {
      this.tpPos.lerp(pos, Math.min(1, dt * (this.roomCam >= 0 ? 12 : 7)));
      this.tpLook.lerp(look, Math.min(1, dt * 8));
      this.tpFov += (fov - this.tpFov) * Math.min(1, dt * 4);
    }
    const run = p.mode === "run";
    return { pos: this.tpPos.clone(), look: this.tpLook.clone(), fov: this.tpFov + (run ? 4 : 0), roll: 0 };
  }
  /** what the camera shows in play: over the shoulder, or out of the wardrobe when she hides */
  private view(dt: number): Shot { return this.s.p.hidden >= 0 ? this.eyes() : this.tp(dt); }
  /** the title screen: the same film camera on the autopilot */
  private titleShot(dt = 0): Shot { return this.tp(dt); }
  private get firstPerson() { return this.s.p.hidden >= 0 && this.phase === "play" && !this.cam.busy; }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    const free = title || this.autoAll;
    const L = lightById(this.o.light());
    this.s = new Sim(d, { hearts: free ? 3 : this.o.hearts(), assist: free ? 0 : this.o.assist(n), charges: L.charges, recharge: L.recharge, reach: L.reach });
    const s = this.s;
    s.auto = free; s.immortal = free; s.autoSkill = title ? 0.85 : 1;
    this.r.beamK = 1; this.r.beamCol.set(L.col);
    this.tpInit = false; this.roomCam = -1; this.manualRoom = -1; this.camYaw = s.p.yaw; this.ctrlYaw = s.p.yaw; this.flashWas = s.p.flash;
    this.r.setSim(s);
    this.r.showOutside(false);
    this.wasSeen = false; this.escT = 0; this.escStep = 0; this.titleT = 0; this.calmT = 0;
    this.lastX = s.p.x; this.lastY = s.p.y;
    this.song = -1;
    this.cam.clearShots();
    this.setKeypad(false);
    this.playSong(title ? "title" : d.type === "boss" ? "boss" : "explore");
    if (title) { this.phase = "title"; this.cam.cut(this.tp(0, true)); this.setBanner(null); this.barsTo = 0; return; }
    // the opening: high in a corner of the first room, looking down at you
    const h = s.h, rm = h.rooms[h.startRoom], p = s.p;
    const ix = Math.min(0.75, rm.w / 3), iy = Math.min(0.75, rm.h / 3);
    const corners = [[rm.x + ix, rm.y + iy], [rm.x + rm.w - ix, rm.y + iy], [rm.x + ix, rm.y + rm.h - iy], [rm.x + rm.w - ix, rm.y + rm.h - iy]];
    corners.sort((a, b) => Math.hypot(b[0] - p.x, b[1] - p.y) - Math.hypot(a[0] - p.x, a[1] - p.y));
    const [cx, cz] = corners[0];
    this.cam.cut({ pos: V(cx, CEIL - 0.55, cz), look: V(p.x, 0.9, p.y), fov: 66, roll: 0.03 });
    this.cam.shot({ pos: V(cx + (p.x - cx) * 0.35, CEIL - 0.8, cz + (p.y - cz) * 0.35), look: V(p.x, 1.2, p.y), fov: 60, roll: 0 }, 2.0, 0.1);
    // something waits in the dark: its eyes light up
    const c = s.cs.find((x) => x.kind !== "mannequin") ?? s.cs[0];
    if (c) {
      // its eyes sit a little below the middle of the frame (the stage banner covers the top)
      const fx = -Math.sin(c.yaw), fy = -Math.cos(c.yaw), ey = c.kind === "drowned" ? 0.62 : c.kind === "mannequin" ? 1.05 : 2.36;
      this.cam.shot({ pos: V(c.x + fx * 1.9, ey - 0.3, c.y + fy * 1.9), look: V(c.x, ey + 0.32, c.y), fov: 48, roll: -0.05 }, 0.0, 0);
      this.cam.shot({ pos: V(c.x + fx * 1.4, ey - 0.22, c.y + fy * 1.4), look: V(c.x, ey + 0.26, c.y), fov: 42, roll: -0.03 }, 1.5, 0.15);
    }
    // back to Ivy: low in front of her, looking up at her face, then swinging round behind her
    const fx = -Math.sin(p.yaw), fy = -Math.cos(p.yaw), sx = -fy, sy = fx;
    this.cam.shot({ pos: V(p.x + fx * 1.25 + sx * 0.35, 1.05, p.y + fy * 1.25 + sy * 0.35), look: V(p.x, 1.55, p.y), fov: 50, roll: 0.02 }, 0.0, 0);
    this.cam.shot({ pos: V(p.x + fx * 0.95 + sx * 0.25, 1.25, p.y + fy * 0.95 + sy * 0.25), look: V(p.x, 1.58, p.y), fov: 46, roll: 0 }, 0.9, 0.15);
    this.cam.shot({ pos: V(p.x + sx * 1.8, 1.7, p.y + sy * 1.8), look: V(p.x, 1.25, p.y), fov: 56, roll: 0 }, 0.55, 0, "lin");
    const v0 = this.tp(0, true);
    this.cam.shot(v0, 0.55, 0, "out");
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  private playSong(mood: "title" | "explore" | "boss") {
    const d = this.def, k = mood === "title" ? 0 : mood === "boss" ? 2 : 1;
    if (k === this.song) return;
    this.song = k;
    const W = WORLDS[d.w], rr = new Rng(hash(d.n, k, 0x9e3));
    // a remix stage takes its partner wing's instrument half the time
    const band: Band = mood === "boss" ? rr.pick(["organ", "choir"] as Band[]) : d.remix && rr.chance(0.5) ? WORLDS[d.w2].band : W.band;
    this.music.play({ seed: hash(d.n, k, 0xbeef), band, root: W.root + rr.pick([0, 2, -2, 3, -3, 5]), mode: mood === "boss" ? "phr" : W.mode, bpm: W.bpm + rr.int(-6, 8), mood });
    this.music.intensity(mood === "boss" ? 0.6 : 0.25);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${TYPE_ICON[d.type]} ${TYPE_NAME[d.type]}`; }
  private color(d: StageDef) { return d.type === "boss" ? "#ff4a5a" : WORLDS[d.w].lamp; }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? "HAUNTING" : `STAGE ${n} STARTED`, sub2: d.type === "boss" ? `${bossLabel(d.bossName)} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 4.2 });
    this.sfx(d.type === "boss" ? "boss" : "next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? "HAUNTING" : `STAGE ${n}`, sub2: d.type === "boss" ? `${bossLabel(d.bossName)} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 4.2 });
    this.sfx(d.type === "boss" ? "boss" : "start", 0.7);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }
  private pop(text: string, color = "#ffffff", big = false) {
    if (this.phase === "title" || (this.autoAll && !big)) return;
    this.o.onPop?.({ text, color, big, id: ++this.popId });
  }
  private tip(k: string) { if (this.phase !== "title" && !this.autoAll) this.o.onTip?.(k); }

  // ---------------------------------------------------------------- input
  /** the move stick: x right, y forward (-1..1); pushed all the way you run, a little you sneak */
  stick(x: number, y: number) { this.stickX = clamp(x, -1, 1); this.stickY = clamp(y, -1, 1); }
  /** a drag on the right of the screen (pixels): swing the camera round (or look round, hiding) */
  look(dx: number, dy: number, mouse = false) {
    if (this.phase !== "play" || this.s.auto) return;
    if (this.s.p.hidden < 0 && this.roomCam >= 0 && Math.abs(dx) > 2) {
      // a drag in a corner-camera room: take the camera behind her for this room
      this.manualRoom = this.roomCam; this.roomCam = -1; this.camYaw = this.yawOf(this.tpPos, V(this.s.p.x, 0, this.s.p.y)); this.tpInit = false;
    }
    const k = mouse ? 0.0042 : clamp(2.6 / Math.max(320, Math.min(window.innerWidth, 1200)), 0.0035, 0.0085);
    this.lookX += dx * k; this.lookY += dy * k;
  }
  keys(x: number, y: number, run: boolean, sneak: boolean) { this.keyX = x; this.keyY = y; this.keyRun = run; this.keySneak = sneak; }
  /** the action button (hide, leave, search, close a door, open the cipher lock) */
  act() {
    if (this.phase !== "play" || this.s.auto) return;
    const r = this.s.act();
    if (r === "code") { this.setKeypad(true); this.sfx("keypad", 0.5); }
    this.events();
  }
  toggleLight() { if (this.phase === "play" && !this.s.auto) { this.s.toggleLight(); this.events(); } }
  /** the FLASH: turns her to the nearest haunt (or anomaly) in front of her, then fires */
  flash() {
    if (this.phase !== "play" || this.s.auto) return;
    const s = this.s, p = s.p, h = s.h;
    if (p.flash < 1) { this.sfx("tap", 0.25); this.pop("Flash recharging…", "#a8c8ff"); return; }
    const fx = -Math.sin(p.yaw), fy = -Math.cos(p.yaw), R = 7.5 * s.flashReach;
    let best: { x: number; y: number; sc: number } | null = null;
    const consider = (x: number, y: number, k: number) => {
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
      if (d > R || d < 0.2) return;
      const a = Math.acos(clamp((dx * fx + dy * fy) / d, -1, 1));
      if (a > 1.9 || !clearLineSafe(s, p.x, p.y, x, y)) return;
      const sc = k - a * 1.2 - d * 0.12;
      if (!best || sc > best.sc) best = { x, y, sc };
    };
    for (const c of s.cs) if (c.state !== "wait" && c.state !== "sleep") consider(c.x, c.y, c.state === "chase" ? 3 : 2);
    if (s.def.candles > 0) for (const pr of h.props) if (pr.kind === "candelabra" && pr.lamp >= 0 && h.lamps[pr.lamp].ritual && !h.lamps[pr.lamp].on) consider(pr.x + 0.5, pr.y + 0.5, 1.5);
    const b = best as { x: number; y: number; sc: number } | null;
    if (b) p.yaw = Math.atan2(-(b.x - p.x), -(b.y - p.y));
    s.flashNow();
    this.events();
  }
  sense() {
    if (this.phase !== "play" || this.s.auto) return;
    if (this.s.sense()) { this.o.onFlash?.("sense"); this.events(); } else this.sfx("tap", 0.25);
  }
  /** the cipher lock: what you typed */
  code(digits: number[]) {
    const ok = this.s.enterCode(digits);
    if (ok) this.setKeypad(false);
    this.events();
    return ok;
  }
  closeKeypad() { this.setKeypad(false); }
  private setKeypad(on: boolean) { if (on === this.keypadOpen) return; this.keypadOpen = on; this.o.onKeypad?.(on); }
  pause(on: boolean) { this.paused = on; this.music.pause(on); this.engine.pause(on); if (!on) this.last = performance.now(); }
  /** what's on the map */
  map(): MapData {
    const s = this.s, h = s.h, ed = h.doors[h.exitDoor];
    const exitSeen = s.visited[h.exitRoom] || s.senseT > 0;
    return {
      W: h.W, H: h.H, t: h.t, room: h.room, visited: s.visited, px: s.p.x, py: s.p.y, yaw: s.p.yaw,
      exit: exitSeen && ed ? { x: ed.x, y: ed.y } : null, open: s.sealOpen,
      doors: h.doors.filter((d) => !d.exit && (s.visited[d.a] || (d.b >= 0 && s.visited[d.b]))).map((d) => ({ x: d.x, y: d.y, lock: d.lock >= 0, barred: d.barred })),
    };
  }
  keypad(): KeypadInfo { const h = this.s.h; return { syms: h.code.sym.map((i) => SYMBOLS[i]), known: this.s.p.notes.map((g, i) => (g ? h.code.dig[i] : -1)) }; }

  private controls(dt: number) {
    const s = this.s, p = s.p;
    if (s.auto) return;
    if (this.phase !== "play") { s.mx = 0; s.my = 0; s.runOn = false; s.sneakOn = false; this.lookX = this.lookY = 0; return; }
    let mx = this.stickX + this.keyX, my = this.stickY + this.keyY;
    const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    const keyed = this.keyX !== 0 || this.keyY !== 0;
    // keys walk at full pace (Shift runs, C / Ctrl sneaks)
    if (keyed) { const k = this.keySneak ? 0.45 : this.keyRun ? 1 : 0.9; mx *= k; my *= k; }
    s.mx = mx; s.my = my; s.runOn = keyed && this.keyRun; s.sneakOn = keyed && this.keySneak;
    // the camera's frame for the stick: held while you keep pushing, so a camera cut never turns your run round
    const camY = this.yawOf(this.cam.cur.pos, this.cam.cur.look);
    if (Math.hypot(mx, my) < 0.15 || this.cam.busy) this.ctrlYaw = camY;
    else this.ctrlYaw += angDiff(this.ctrlYaw, camY) * Math.min(1, dt * 0.7);
    s.camYaw = p.hidden >= 0 ? null : this.ctrlYaw;
    // a drag swings the camera round (or, hiding, looks round)
    if (p.hidden >= 0) { p.yaw -= this.lookX; p.pitch = clamp(p.pitch - this.lookY, -1.15, 1.15); }
    else { this.camYaw -= this.lookX * 1.2; p.pitch = 0; }
    this.lookX = 0; this.lookY = 0;
    if (p.hidden >= 0) {
      // in hiding you can look round a little
      const d = angDiff(this.hideYaw, p.yaw);
      if (Math.abs(d) > 0.95) p.yaw = this.hideYaw + Math.sign(d) * 0.95;
      p.pitch = clamp(p.pitch, -0.5, 0.45);
    }
    void dt;
  }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.paused) dt = 0;
    this.update(dt * this.cam.slow, dt);
    if (this.disposed) return;
    this.r.introEyes = this.phase === "intro";
    const s = this.s;
    // how much the mannequins count as "seen": Ivy's gaze (or, hiding, what the view shows)
    s.viewHalf = s.p.hidden >= 0 ? Math.atan(Math.tan((this.vfov() * Math.PI) / 360) * this.r.aspect) * 0.92 : 0.8;
    this.r.render(s, this.cam, dt * this.cam.slow, this.phase === "title" ? this.titleShot(dt) : this.escShot() ?? this.view(dt), this.firstPerson);
    this.engine.update(s, this.r.camera, dt, !this.paused && this.phase !== "title");
  };

  private update(dt: number, realDt: number) {
    const s = this.s;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy || this.phaseT > 5.5) {
          this.cam.release(0.3);
          this.phase = "play"; this.phaseT = 0; this.barsTo = 0;
          if (s.def.type === "chase") { this.sfx("shriek", 0.8); this.cam.kick(0.6); this.o.onFlash?.("seen"); }
          this.tip("move");
          this.tip(`type_${s.def.type}`);
        }
        break;
      case "escape": this.escape(realDt); break;
      case "clear": this.escape(realDt); if (this.phaseT > 2.6) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 3.2) {
          this.o.onFail?.(this.def, s.p.shards, s.catches);
          const n = this.def.n;
          this.load(n);
          const a = this.o.assist(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "The house is a little kinder this time. You've got this!" : goalText(this.def), color: "#ffb02e", kind: "start", dur: 3.6 });
          this.sfx("start", 0.6);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title") {
      this.titleT += realDt;
      if (s.over || this.titleT > 75 || s.escaping) { this.load(this.def.n + 1, true); return; }
    }
    this.controls(dt);
    // the sim runs in play (and on the title / while caught, so the creatures keep moving)
    if (this.phase === "play" || this.phase === "title" || this.phase === "caught" || this.phase === "intro") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) {
        if (this.phase !== "intro") s.step(1 / 60);
        this.acc -= 1 / 60; steps++;
        this.events();
        if (this.disposed || this.s !== s) return;
        if (this.phase === "play" && s.over === "fail") { this.failStage(); break; }
      }
      if (steps === 4) this.acc = 0;
    }
    // the bob of your steps
    const p = s.p, mv = Math.hypot(p.x - this.lastX, p.y - this.lastY);
    this.lastX = p.x; this.lastY = p.y;
    this.bob += mv * (p.mode === "run" ? 3.6 : 4.4);
    this.bobAmp += ((mv / Math.max(1e-4, dt) > 0.5 ? 1 : 0) - this.bobAmp) * Math.min(1, dt * 6);
    if (this.phase === "caught" && s.caughtT <= 0) { this.phase = "play"; this.cam.clearShots(); this.afterCaught(); }
    if (this.phase === "play") this.watch(realDt);
    // a flash charged up again
    if (this.phase === "play" && Math.floor(p.flash) > Math.floor(this.flashWas) && !s.auto) { this.sfx("flash_ready", 0.45); }
    this.flashWas = p.flash;
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    this.ambience(realDt);
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.1;
      const hd = this.hud(), key = JSON.stringify(hd);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(hd); }
    }
  }
  /** the world around you: rain, thunder, creaks, drips, a clock; lightning in the stormy wings */
  private ambience(dt: number) {
    if (this.phase === "title") return;
    const W = WORLDS[this.def.w];
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 4 + Math.random() * 7;
      const k: HmSfx = W.motes === "drips" && Math.random() < 0.6 ? "drip" : Math.random() < 0.3 ? "clock" : Math.random() < 0.5 ? "whisper" : "creak";
      audio.play(hmSound(k), { gain: k === "whisper" ? 0.08 : 0.12 + Math.random() * 0.08, pan: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.55), rate: 0.85 + Math.random() * 0.3 });
    }
    if ((W.weather === "storm" || W.weather === "rain") && this.phase !== "intro") {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = (W.weather === "storm" ? 7 : 14) + Math.random() * 10;
        this.r.flashSky(); this.o.onFlash?.("lightning");
        window.setTimeout(() => { if (!this.disposed) audio.play(hmSound("thunder"), { gain: 0.32, pan: Math.random() * 1.6 - 0.8 }); }, 250 + Math.random() * 900);
      }
    }
  }
  /** the danger: the music, the stinger the first time one sees you */
  private watch(dt: number) {
    const s = this.s, p = s.p;
    let threat = 0;
    for (const c of s.cs) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (c.state === "chase") threat = Math.max(threat, 0.92);
      else if ((c.state === "hunt" || c.state === "search") && d < 12) threat = Math.max(threat, 0.6);
      else if (c.kind === "mannequin" && c.state === "stalk") threat = Math.max(threat, d < 6 ? 0.65 : 0.5);
      else if (c.state !== "wait" && d < 8) threat = Math.max(threat, 0.45);
    }
    if (s.lightsOutT > 0) threat = Math.max(threat, 0.7);
    if (s.def.type === "survive" && !s.sealOpen) threat = Math.max(threat, 0.25 + 0.3 * clamp(s.time / s.def.dawn, 0, 1));
    const chasing = threat > 0.9;
    if (chasing) this.calmT = 0; else this.calmT += dt;
    if (!chasing && this.wasSeen && this.calmT > 3) this.wasSeen = false;
    this.music.intensity(this.def.type === "boss" ? Math.max(0.6, threat) : Math.max(0.22, threat));
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const s = this.s;
    if (!s.events.length) return;
    const list = s.events.splice(0);
    for (const e of list) { this.onEvent(e, s); if (this.s !== s) return; }
  }
  private buzz(ms: number | number[]) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private onEvent(e: Ev, s: Sim) {
    const h = s.h, p = s.p, d = this.def;
    const floorK = WORLDS[d.w].floor;
    switch (e.t) {
      case "step": this.sfx(floorK === "carpet" || floorK === "moss" ? "step_soft" : floorK === "stone" || floorK === "tiles" || floorK === "checker" ? "step_stone" : "step_wood", (e.run ? 0.32 : 0.18) * Math.min(1, e.loud / 4 + 0.35), 0.9 + Math.random() * 0.2); break;
      case "door": {
        const dr = h.doors[e.id], at = _p.set(dr.x + 0.5, 1.2, dr.y + 0.5);
        if (e.k === "open") this.sfxPos("door_open", 0.5, at, 0.9 + Math.random() * 0.2);
        else if (e.k === "close") this.sfxPos("door_close", 0.55, at);
        else if (e.k === "bang") { this.sfxPos("door_bang", 0.8, at); }
        else if (e.k === "locked") { this.sfxPos("door_locked", 0.55, at); this.pop(dr.barred ? "Boarded up" : "Locked — find its key 🗝️", "#ffb060"); this.tip("locked"); }
        else if (e.k === "unlock") { this.sfxPos("unlock", 0.7, at); this.pop("Unlocked!", "#ffd23a"); }
        else if (e.k === "sealed") { this.sfx("sealed", 0.6); this.pop(dr.lock >= 0 && !p.keys[dr.lock] ? "The lift needs the master key 🗝️" : `The lift is dead: ${goalText(d)}`, "#ff6a5a"); }
        break;
      }
      case "pick": {
        const it = h.items[e.id];
        const at = _p.set(it.x, it.z, it.y);
        switch (e.kind) {
          case "key": { this.sfx("key", 0.75); const got = p.keys.filter(Boolean).length; this.pop(h.keys > 1 ? `KEY ${got}/${h.keys}` : "THE KEY!", "#ffd23a", true); this.buzz(30); break; }
          case "note": { this.sfx("note", 0.6); const sym = SYMBOLS[h.code.sym[e.idx]]; this.pop(`PAGE: ${sym.name} = ${h.code.dig[e.idx]}`, sym.col, true); this.tip("note"); break; }
          case "fuse": this.sfx("fuse", 0.6); this.pop(`FUSE ${p.fuses + p.fusesIn}/${d.fuses}`, "#8ad8ff", true); break;
          case "mask": this.sfx("mask", 0.6); this.pop(`TAG ${p.masks + p.masksIn}/${d.masks}`, "#f0ece4", true); break;
          case "musicbox": this.sfx("musicbox", 0.8); this.pop("THE GRAMOPHONE!", "#ffc8e8", true); break;
          case "battery": this.sfx("battery", 0.6); this.pop("+1 flash bulb 📸", "#cfe6ff"); break;
          case "heart": this.sfx("heart", 0.7); this.pop("+1 ❤", "#ff4a6a", true); break;
          case "shard": this.sfx("shard", 0.4, 1 + Math.random() * 0.15); this.pop("+1 silver", "#d8e0f0"); break;
        }
        void at;
        break;
      }
      case "search": this.sfx("search", 0.5); break;
      case "found": this.sfx("found", 0.6); break;
      case "empty": this.sfx("empty", 0.35); this.pop("Empty", "#a8a8a8"); break;
      case "hide": { this.sfx("hide", 0.55); this.hideYaw = p.yaw; this.tip("hide"); break; }
      case "unhide": this.sfx("unhide", 0.5); break;
      case "glimpse": { const c = s.cs[e.i]; this.sfxPos("glimpse", 0.45, _p.set(c.x, 1.6, c.y)); this.pop("👁 It noticed something…", "#ffb060"); break; }
      case "seen": {
        const c = s.cs[e.i];
        this.sfxPos(c.kind === "drowned" ? "crawler_shriek" : "shriek", 0.8, _p.set(c.x, 1.6, c.y));
        if (!this.wasSeen) {
          this.wasSeen = true;
          this.sfx("sting", 0.75); this.music.duck(0.5);
          this.cam.punchIn(1); this.cam.kick(0.5); this.o.onFlash?.("seen"); this.buzz([40, 30, 60]);
          this.pop("IT SEES YOU — RUN or FLASH!", "#ff3a2a", true);
          this.tip("chase");
        }
        break;
      }
      case "heard": { const c = s.cs[e.i]; this.sfxPos("heard", 0.4, _p.set(c.x, 1.6, c.y)); this.tip("sneak"); break; }
      case "screech": { const c = s.cs[e.i]; this.sfxPos("crawler_shriek", 0.55, _p.set(c.x, 0.6, c.y)); this.tip("drowned"); break; }
      case "lost": { const c = s.cs[e.i]; this.sfxPos("lost", 0.35, _p.set(c.x, 1.6, c.y)); break; }
      case "growl": { const c = s.cs[e.i]; this.sfxPos(c.kind === "drowned" ? "crawler_skitter" : "growl", 0.5, _p.set(c.x, 1.6, c.y)); break; }
      case "mannequin": { const c = s.cs[e.i]; this.sfxPos(Math.random() < 0.15 ? "doll_giggle" : "doll_clack", 0.4, _p.set(c.x, 0.8, c.y)); this.tip("mannequin"); break; }
      case "caught": this.caught(e.i); break;
      case "seal": {
        this.sfx("seal_open", 0.75);
        if (d.type !== "chase" && d.type !== "keys") {
          this.setBanner({ title: "THE LIFT IS AWAKE", sub: "Find the brass doors with the golden light ✦", color: "#ffd23a", kind: "info", dur: 2.6 });
        }
        break;
      }
      case "power": this.sfx("power", 0.8); this.pop("The lights are back!", "#ffe080", true); break;
      case "candle": { const pr = h.props[e.id]; this.sfxPos("photo", 0.7, _p.set(pr.x + 0.5, 1.5, pr.y + 0.5)); this.pop(e.left > 0 ? `📸 Captured! ${e.left} anomal${e.left > 1 ? "ies" : "y"} left` : "ALL CAPTURED!", "#cfe6ff", e.left === 0); break; }
      case "fuseIn": this.sfx("fuse_in", 0.7); if (e.left > 0) this.pop(`${e.left} more fuse${e.left > 1 ? "s" : ""}`, "#8ad8ff"); break;
      case "maskIn": this.sfx("mask_in", 0.7); this.cam.kick(0.2); if (e.left > 0) this.pop(`${e.left} more tag${e.left > 1 ? "s" : ""}`, "#f0ece4"); break;
      case "code": if (e.ok) { this.sfx("code_ok", 0.75); this.pop("THE LOCK OPENS", "#7aff9a", true); } else { this.sfx("code_bad", 0.7); this.pop("Wrong code — it heard that!", "#ff6a5a", true); this.cam.kick(0.25); this.buzz(80); } break;
      case "dawn": this.sfx("dawn", 0.8); this.music.resolve(); this.setBanner({ title: "DAWN!", sub: "The lift is awake. Go!", color: "#ffd890", kind: "info", dur: 2.6 }); break;
      case "escape": this.beginEscape(); break;
      case "flash": {
        this.sfx("flash", 0.8); this.o.onFlash?.("flash"); this.buzz(25);
        if (e.hits > 0) { this.cam.kick(0.25); this.pop(e.hits > 1 ? `STUNNED ×${e.hits}!` : "STUNNED!", "#cfe6ff", true); }
        this.tip("flash");
        break;
      }
      case "stun": { const c = s.cs[e.i]; this.sfxPos("stun", 0.75, _p.set(c.x, 1.4, c.y)); break; }
      case "battery": if (e.k === "low") { this.sfx("battery_low", 0.5); this.pop("Battery low 🔋", "#ffb060"); this.tip("battery"); } else { this.sfx("light_off", 0.6); this.pop("Your light died. Find a battery!", "#ff6a5a", true); } break;
      case "light": this.sfx(e.on ? "light_on" : "light_off", 0.45); break;
      case "wake": if (d.n > 1) break; this.sfx("wake", 0.6); this.pop("Something is awake…", "#ff6a5a", true); break;
      case "sense": this.sfx("sense", 0.65); this.tip("sense"); break;
      case "tired": this.sfx("tired", 0.5); this.pop("Out of breath!", "#a8c8ff"); break;
      case "lightsOut": this.sfx("lights_out", 0.85); this.r.blowOut(); this.cam.kick(0.3); this.pop("THE LIGHTS ARE OUT", "#ff3a2a", true); break;
      case "lightsOn": this.sfx("lights_on", 0.6); break;
    }
  }
  private caught(i: number) {
    const s = this.s, c = s.cs[i], p = s.p;
    this.phase = "caught"; this.phaseT = 0;
    this.sfx("caught", 0.95); this.music.duck(1.6);
    this.o.onFlash?.("caught"); this.buzz([60, 40, 140]);
    // the camera snaps round to its face
    const face = this.r.facePos(i, _q);
    const dx = face.x - p.x, dz = face.z - p.y, dl = Math.hypot(dx, dz) || 1;
    const ux = dx / dl, uz = dz / dl;
    const hid = p.hidden >= 0;
    // over her shoulder (or out of the hiding place), right at its face
    const pos = hid ? V(p.x - ux * 0.1, 1.0, p.y - uz * 0.1) : V(p.x - ux * 1.1 - uz * 0.45, 1.75, p.y - uz * 1.1 + ux * 0.45);
    this.cam.clearShots();
    this.cam.shot({ pos, look: face.clone(), fov: 50, roll: 0.06 }, 0.18, 0, "out");
    this.cam.shot({ pos: pos.clone().lerp(face, 0.4), look: face.clone(), fov: 38, roll: -0.1 }, 0.5, 1.0);
    this.cam.kick(1);
    const left = p.hearts;
    if (!s.over) this.pop(left > 0 ? `CAUGHT! ${left} ❤ left` : "", "#ff3a2a", true);
    void c;
  }
  private afterCaught() {
    const s = this.s;
    this.o.onFlash?.("hurt");
    this.sfx("wake", 0.4);
    this.wasSeen = false;
    if (s.p.hearts === 1) this.pop("LAST HEART — be careful!", "#ff4a6a", true);
  }
  private failStage() {
    if (this.phase === "fail") return;
    this.phase = "fail"; this.phaseT = 0;
    this.sfx("fail", 0.85);
    this.setBanner({ title: "OUT OF HEARTS", sub: this.s.failWhy, sub2: `Restarting floor ${this.def.n}…`, color: "#ff4a3a", kind: "fail", dur: 3.1 });
  }
  /** the lift: the brass doors slide open, she steps in and turns round, the camera watches from the corridor as the
   *  doors close on her */
  private beginEscape() {
    this.phase = "escape"; this.phaseT = 0; this.escT = 0; this.escStep = 0;
    this.sfx("lift_ding", 0.8); this.sfx("escape", 0.6); this.music.resolve();
    this.setKeypad(false);
  }
  private escShot(): Shot | null {
    if (!((this.phase === "escape" && this.escStep >= 1) || this.phase === "clear")) return null;
    const s = this.s, h = s.h, dr = h.doors[h.exitDoor], [ox, oy] = DIRS[h.exitIn.dir];
    const ax = h.exitIn.dir % 2 === 0 ? 1 : 0, ay = 1 - ax;
    // back across the room from the lift doors (not into the far wall)
    let back = 3.2;
    for (let k = 0.6; k <= 3.2; k += 0.1) { const i = s.tileAt(dr.x + 0.5 - ox * k, dr.y + 0.5 - oy * k); if (i < 0 || h.t[i] === 0) { back = Math.max(1.3, k - 0.4); break; } }
    const k = clamp(this.escT - 1.6, 0, 2.5);
    const cx = dr.x + 0.5 - ox * (back - k * 0.25) + ax * 0.35, cz = dr.y + 0.5 - oy * (back - k * 0.25) + ay * 0.35;
    return { pos: V(cx, 1.55 - k * 0.06, cz), look: V(dr.x + 0.5 + ox * 1.3, 1.2, dr.y + 0.5 + oy * 1.3), fov: this.cam.wide(52 - k * 3), roll: 0 };
  }
  private escape(dt: number) {
    const s = this.s, p = s.p, h = s.h, dr = h.doors[h.exitDoor], [ox, oy] = DIRS[h.exitIn.dir];
    this.escT += dt;
    // walk in: to the doorway, into the car, then turn round to face the doors
    const inside = { x: dr.x + 0.5 + ox * 1.55, y: dr.y + 0.5 + oy * 1.55 };
    const tx = this.escT < 1.0 ? dr.x + 0.5 : inside.x, ty = this.escT < 1.0 ? dr.y + 0.5 : inside.y;
    const dx = tx - p.x, dy = ty - p.y, dl = Math.hypot(dx, dy);
    if (dl > 0.06 && this.escT < 2.4) {
      p.yaw += angDiff(p.yaw, Math.atan2(-dx, -dy)) * Math.min(1, dt * 6);
      const v = Math.min(dl, 2.0 * dt); p.x += (dx / dl) * v; p.y += (dy / dl) * v; p.vx = (dx / dl) * 2.0; p.vy = (dy / dl) * 2.0; p.mode = "walk";
    } else {
      p.vx = 0; p.vy = 0; p.mode = "still";
      p.yaw += angDiff(p.yaw, Math.atan2(ox, oy)) * Math.min(1, dt * 5);
    }
    p.pitch += (0 - p.pitch) * Math.min(1, dt * 4);
    // the doors: open, then close on her
    if (this.escT > 2.5 && dr.want !== 0) { dr.want = 0; this.sfx("lift_doors", 0.7); }
    for (const d of h.doors) if (d.open !== d.want) d.open = d.want > d.open ? Math.min(d.want, d.open + dt * 0.9) : Math.max(d.want, d.open - dt * 0.75);
    if (this.escStep === 0 && this.escT > 1.0) { this.escStep = 1; this.r.showOutside(true); }
    if (this.escStep === 1 && this.escT > 3.9) {
      this.escStep = 2;
      this.sfx("lift_ding", 0.7);
      s.win();
      this.clearStage();
    }
  }
  private clearStage() {
    const s = this.s, d = this.def;
    this.phase = "clear"; this.phaseT = 0;
    this.sfx("win", 0.85);
    const shards = s.p.shards + (d.type === "boss" ? 15 : 5);
    this.setBanner({ title: d.type === "boss" ? "HAUNTING SURVIVED!" : "FLOOR CLEARED!", sub: `+${shards} silver  ·  ${"❤".repeat(Math.max(0, s.p.hearts))}`, sub2: s.catches === 0 ? "Not caught once!" : `Caught ${s.catches}×`, color: "#ffd890", kind: "clear", dur: 2.5 });
    this.o.onClear?.(d, shards, s.p.hearts, s.catches);
  }

  /** a sound from you (centre) */
  private sfx(k: HmSfx, gain: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 55) return;
    this.sndT[k] = now;
    audio.play(hmSound(k), { gain, rate, duck: k === "caught" || k === "win" || k === "fail" || k === "sting" });
  }
  /** a sound somewhere in the house: panned round your head, quieter far away and behind walls */
  private sfxPos(k: HmSfx, gain: number, pos: THREE.Vector3, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 45) return;
    this.sndT[k] = now;
    const s = this.s, p = s.p;
    const R = new THREE.Vector3().setFromMatrixColumn(this.r.camera.matrixWorld, 0);
    const dx = pos.x - p.x, dz = pos.z - p.y, d = Math.hypot(dx, dz);
    const pan = d < 0.5 ? 0 : clamp(((dx * R.x + dz * R.z) / d) * Math.min(1, d / 3), -1, 1) * 0.9;
    const far = clamp(1 - d / 26, 0.08, 1);
    const wall = d < 1.5 || (s.tileAt(pos.x, pos.z) >= 0 && clearLineSafe(s, p.x, p.y, pos.x, pos.z)) ? 1 : 0.45;
    audio.play(hmSound(k), { gain: gain * far * wall, pan, rate });
  }

  hud(): Hud {
    const s = this.s, d = this.def, p = s.p, h = s.h, pr = s.progress();
    const ctx = s.context();
    let threat = 0;
    for (const c of s.cs) { const dd = Math.hypot(c.x - p.x, c.y - p.y); if (c.state === "chase") threat = Math.max(threat, clamp(1 - dd / 12, 0.4, 1)); else if (c.state !== "wait" && c.state !== "sleep") threat = Math.max(threat, clamp(1 - dd / 7, 0, 0.5)); }
    const ed = h.doors[h.exitDoor];
    return {
      n: d.n, title: d.title, world: worldLabel(d), type: d.type, typeName: TYPE_NAME[d.type], typeIcon: TYPE_ICON[d.type], goal: goalText(d), remix: d.remix,
      hearts: p.hearts, flash: Math.round(p.flash * 20) / 20, flashMax: p.flashMax, stamina: Math.round(p.stamina * 25) / 25, tired: p.tired,
      got: pr.got, need: pr.need, dawn: d.type === "survive" ? Math.max(0, Math.ceil(d.dawn - s.time)) : -1,
      keys: p.keys.filter(Boolean).length, keysNeed: h.keys, notes: h.code.sym.map((sym, i) => ({ sym, dig: h.code.dig[i], got: p.notes[i] })),
      fuses: p.fuses, masks: p.masks, music: p.music, shards: p.shards,
      sense: s.senseCd > 0 ? Math.round((1 - s.senseCd / s.senseMax) * 20) / 20 : 1,
      action: ctx?.label ?? "", actionKind: ctx?.k ?? "", hidden: p.hidden >= 0 ? h.props[p.hidden].kind : "",
      open: s.sealOpen && !!ed && (ed.lock < 0 || p.keys[ed.lock]), threat: Math.round(threat * 10) / 10, lightsOut: s.lightsOutT > 0,
      boss: d.type === "boss" ? bossLabel(d.bossName) : "", phase: this.phase, auto: this.autoAll,
    };
  }
  /** the autopilot is playing (preview clips): no tips */
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.s.auto = on; this.s.immortal = on; }
  tipText(t: StageType) { return TYPE_TIP[t]; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.engine.dispose();
    this.r.dispose();
    const g = window as unknown as { __hollow?: HmSession };
    if (g.__hollow === this) delete g.__hollow;
  }
}
function clearLineSafe(s: Sim, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) * 3);
  for (let i = 1; i < n; i++) { const t = s.tileAt(x0 + (dx * i) / n, y0 + (dy * i) / n); if (t < 0) return false; if (s.sightSolid(t % s.h.W, (t / s.h.W) | 0)) return false; }
  return true;
}
