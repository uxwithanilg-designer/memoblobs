// Finley's Reef Rescue — the game. A three.js voxel world drawn at a deliberately low resolution and scaled up crisp,
// so the whole sea reads as 3D pixel art (and stays light on phones). Each stage is a long dive: the rooms stand one
// after another along the sea floor and the camera swims from one to the next with Finley. A room is a pull-the-pin
// tank, a pipe board or a riddle scene; every rule the puzzle applies is played out on screen (pours, splashes, steam
// and stone, burning, poison, explosions, sharks lunging, pearls tumbling), then the room is won (the camera pushes in
// on the happy fish, confetti, the next room) or lost (a shake, "Oops!", the room resets). Boss stages end with the
// sea's boss looming behind three tanks. The camera sweeps in over the sea at every start and circles the reef when a
// stage is cleared; the next stage starts by itself.
import * as THREE from "three";
import { autoQuality, FrameGovernor, pixelRatioFor, type Quality } from "@/lib/perf";
import { Ocean, ROOM_GAP } from "./scene";
import { Fx, type Burst } from "./fx";
import { pull, solve, start, type Tank, type State, type Ev, type Liquid, type Actor } from "./pins";
import { hasTank, prefetchTank, takeTank } from "./tanks";
import { makeBoard, flow, mask, pearlsOn, type Board } from "./pipes";
import { SCENARIOS, ITEM_NAME, type Scenario, type Item, type Outcome } from "./choices";
import { stagePlan, MISSION_LABEL, type StagePlan, type RoomPlan, type RoomKind, type Mission } from "./stages";
import { BOSS_NAME, type Sea, type BossId } from "./worlds";
import { fish, LOOKS, BOSS_LOOK, crab, jelly, eelSeg, gull, kraken, eelKing, pearl, coin, bomb, pipeTile, item, hazard, VoxGrid, MAT, type FishLook } from "./models";
import { outfitOf, type Outfit } from "./save";
import { sfx, sfxX, Ambience } from "./sound";
import { clamp, damp, easeInOut, lerp, rng, shuffle } from "./util";

export type Mode = "attract" | "intro" | "play" | "busy" | "won" | "failed" | "move" | "clear";
export interface Hud { stage: number; room: number; rooms: number; mission: Mission; label: string; done: number; coins: number; kind: RoomKind; moves: number | null; prompt: string; boss: { name: string; title: string; hp: number } | null }
export type GameEvent =
  | { k: "intro"; n: number; title: string; sea: string; brief: string; mission: Mission; rooms: number; resume: boolean; next: boolean; hour: number }
  | { k: "go" } | { k: "room"; i: number; of: number; kind: RoomKind } | { k: "roomWin"; i: number; of: number; coins: number }
  | { k: "fail"; why: string } | { k: "clear"; n: number; title: string; rooms: number; coins: number; boss: boolean }
  | { k: "save"; stage: number; room: number; coins: number } | { k: "boss"; name: string; title: string } | { k: "bossHit"; hp: number } | { k: "toast"; text: string; color: string };
export interface GameOpts { outfit: string; coins: number; cine: boolean; onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void }

const BASE_Y = -1.2;
const geoCache = new Map<string, THREE.BufferGeometry>();
const cached = (k: string, f: () => THREE.BufferGeometry) => { let g = geoCache.get(k); if (!g) { g = f(); geoCache.set(k, g); } return g; };
/** free a room's own geometries and materials (the cached models and the shared voxel material stay) */
function freeGroup(g: THREE.Object3D, shared: THREE.Material) {
  const keep = new Set<THREE.BufferGeometry>(geoCache.values());
  g.traverse((o) => {
    const sp = o as THREE.Sprite;
    if (sp.isSprite) { sp.material.map?.dispose(); sp.material.dispose(); return; }
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (!keep.has(m.geometry)) m.geometry.dispose();
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt !== shared) mt.dispose();
  });
}

/** a fish you can animate: body, tail and fin meshes in a group, facing +x */
function fishObj(L: FishLook, key: string, mat: THREE.Material) {
  const parts = cached(key + ":b", () => { const p = fish(L); geoCache.set(key + ":t", p.tail); geoCache.set(key + ":f", p.fin); return p.body; });
  const g = new THREE.Group();
  const body = new THREE.Mesh(parts, mat); g.add(body);
  const tail = new THREE.Mesh(geoCache.get(key + ":t")!, mat); tail.position.x = -6.6 * 0.085 * L.scale * (L.long ?? 1); g.add(tail);
  const fin = new THREE.Mesh(geoCache.get(key + ":f")!, mat); fin.position.set(0, -0.1 * L.scale, 0.28 * L.scale); g.add(fin);
  g.userData.tail = tail; g.userData.fin = fin;
  return g;
}
function wagFish(g: THREE.Object3D, t: number, speed = 1) { const tail = g.userData.tail as THREE.Object3D | undefined, fin = g.userData.fin as THREE.Object3D | undefined; if (tail) tail.rotation.y = Math.sin(t * 9 * speed) * 0.45; if (fin) fin.rotation.x = Math.sin(t * 7 * speed) * 0.5; }

interface Ctx { fx: Fx; sea: Sea; mat: THREE.Material; t: () => number; outfit: Outfit; fryMission: boolean; win: (focus: THREE.Vector3, coins: number) => void; fail: (why: string, focus: THREE.Vector3) => void; shake: (k: number) => void }
interface Room { kind: RoomKind; group: THREE.Group; cx: number; cy: number; w: number; h: number; focus: THREE.Vector3; prompt: string; moves: number | null; pick(o: THREE.Object3D): void; update(dt: number, t: number): void; hint(): void; auto(): boolean; busy: boolean; dispose(): void }

// a tiny timeline: steps that run one after another
interface Step { d: number; start?: () => void; tick?: (k: number) => void; end?: () => void }
class Timeline {
  private q: Step[] = []; private t = 0; private cur: Step | null = null;
  /** play speed (long chains of events play faster) */
  rate = 1;
  add(s: Step) { this.q.push(s); }
  get busy() { return !!this.cur || this.q.length > 0; }
  update(dt: number) {
    if (!this.cur) { this.cur = this.q.shift() ?? null; this.t = 0; this.cur?.start?.(); }
    if (!this.cur) return;
    this.t += dt * this.rate;
    const k = Math.min(1, this.t / Math.max(1e-4, this.cur.d));
    this.cur.tick?.(k);
    if (k >= 1) { this.cur.end?.(); this.cur = null; }
  }
}

const LIQ: Record<string, () => THREE.Material> = {
  water: () => new THREE.MeshLambertMaterial({ color: "#3ab0e8", transparent: true, opacity: 0.72, emissive: "#0a3050" }),
  lava: () => new THREE.MeshLambertMaterial({ color: "#ff6a1a", emissive: "#ff3a0a", emissiveIntensity: 0.85 }),
  ooze: () => new THREE.MeshLambertMaterial({ color: "#7cd83a", transparent: true, opacity: 0.88, emissive: "#2a6a0a" }),
};
const BURST_OF: Record<string, Burst> = { water: "splash", lava: "lava", ooze: "ooze" };

// ---------------------------------------------------------------- the pull-the-pin room
class PinRoom implements Room {
  kind: RoomKind = "pin"; group = new THREE.Group(); cx: number; cy: number; w: number; h: number; focus = new THREE.Vector3(); prompt: string; moves = null; busy = false;
  private tank: Tank; private s: State; private tl = new Timeline(); private pulled: number[] = [];
  private pins: { g: THREE.Group; out: number; glow: THREE.Mesh }[] = [];
  private vis: { liq: THREE.Mesh; surf: THREE.Mesh; level: number; type: Liquid; stone: THREE.Mesh; actors: THREE.Object3D[]; gold: THREE.Object3D[] }[] = [];
  private bubbleT = 0;
  private mats: Record<string, THREE.Material> = {};
  private ox: number;
  constructor(private c: Ctx, p: RoomPlan, x: number) {
    this.tank = takeTank({ seed: p.seed, d: p.d, goal: p.goal });
    this.s = start(this.tank);
    const T = this.tank;
    this.ox = x - T.w / 2;
    this.group.position.set(this.ox, BASE_Y, 0);
    this.cx = x; this.cy = BASE_Y + T.h / 2; this.w = T.w + 1.2; this.h = T.h + 1.2;
    this.prompt = p.goal === "gold" ? "Pull the pins — every pearl must reach the fish" : p.goal === "sharks" ? "Pull the pins — no shark may survive" : p.goal === "lava" ? "Pull the pins — cool every lava pool" : p.goal === "boss" ? "Pull the pins — finish the boss's minion" : "Pull the pins in the right order";
    for (const k of Object.keys(LIQ)) this.mats[k] = LIQ[k]();
    this.mats.stone = new THREE.MeshLambertMaterial({ color: "#5a5a66" });
    // the bright skin on top of each liquid
    this.mats.waterTop = new THREE.MeshBasicMaterial({ color: "#bff4ff", transparent: true, opacity: 0.85 });
    this.mats.lavaTop = new THREE.MeshBasicMaterial({ color: "#ffe27a" });
    this.mats.oozeTop = new THREE.MeshBasicMaterial({ color: "#d8ff8a", transparent: true, opacity: 0.9 });
    this.mats.gold = new THREE.MeshLambertMaterial({ color: "#ffc23a", emissive: "#7a5200" });
    this.mats.ring = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#8a6200" });
    this.mats.glow = new THREE.MeshBasicMaterial({ color: "#fff6a0", transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.buildTank();
    this.syncAll();
  }
  private buildTank() {
    const T = this.tank, sea = this.c.sea, v = new VoxGrid(0.25), th = 2;
    const W = Math.round(T.w * 4), H = Math.round(T.h * 4);
    const stone = (x: number, y: number) => ((x >> 1) + (y >> 1)) % 2 ? sea.tank : this.shadeTank(x, y);
    // outer frame and the back wall
    for (let x = -th; x < W + th; x++) for (let y = -th; y < H + th; y++) {
      const inner = x >= 0 && x < W && y >= 0 && y < H;
      if (!inner) for (let z = -4; z <= 3; z++) v.set(x, y, z, stone(x, y));
      else v.set(x, y, -4, (x * 3 + y * 5) % 11 === 0 ? "#2a3a4a" : "#1e2a36");
    }
    // floors between rows (open where a floor pin sits) and dividers in rows (open where a wall pin sits)
    const rows = new Map<number, { y: number; h: number }>();
    for (const cp of T.comps) rows.set(cp.row, { y: cp.y, h: cp.h });
    for (const [row, rr] of rows) {
      if (row === 0) continue;
      const y = Math.round(rr.y * 4);
      for (let x = 0; x < W; x++) {
        const wx = (x + 0.5) / 4;
        const open = T.pins.some((p) => p.kind === "floor" && Math.abs(p.y - rr.y) < 0.01 && Math.abs(wx - p.x) < p.len / 2 + 0.05);
        if (!open) for (let z = -3; z <= 3; z++) { v.set(x, y, z, stone(x, y)); v.set(x, y - 1, z, stone(x, y - 1)); }
      }
    }
    for (const cp of T.comps) {
      if (cp.x < 0.01) continue;
      const x = Math.round(cp.x * 4);
      for (let y = Math.round(cp.y * 4); y < Math.round((cp.y + cp.h) * 4); y++) {
        const wy = (y + 0.5) / 4;
        const open = T.pins.some((p) => p.kind === "wall" && Math.abs(p.x - cp.x) < 0.01 && Math.abs(wy - p.y) < p.len / 2 + 0.05);
        if (!open) for (let z = -3; z <= 3; z++) { v.set(x, y, z, stone(x, y)); v.set(x - 1, y, z, stone(x - 1, y)); }
      }
    }
    // a little reef on the frame: shells and weed
    const r = rng(T.seed + 5);
    for (let k = 0; k < 10; k++) { const x = Math.floor(r() * W); v.set(x, H + th, 1, ["#ff8ad8", "#ffd04a", "#8ad84a"][k % 3]); if (r() < 0.5) v.set(x, H + th + 1, 1, "#8ad84a"); }
    const mesh = new THREE.Mesh(v.geometry(0, 0, 0), this.c.mat);
    this.group.add(mesh);
    // glass
    const glass = new THREE.Mesh(new THREE.BoxGeometry(T.w, T.h, 0.04), new THREE.MeshBasicMaterial({ color: "#d8f4ff", transparent: true, opacity: 0.07, depthWrite: false }));
    glass.position.set(T.w / 2, T.h / 2, 0.98); this.group.add(glass);
    const streak = new THREE.Mesh(new THREE.BoxGeometry(0.18, T.h * 0.8, 0.02), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.12, depthWrite: false }));
    streak.position.set(T.w * 0.2, T.h * 0.5, 1.0); streak.rotation.z = -0.35; this.group.add(streak);
    // the pins: a golden bar along the opening, a ring to pull it by, and a big invisible target for thumbs
    const ringGeo = cached("ring", () => { const g = new VoxGrid(0.08); for (let a = 0; a < 40; a++) { const t = (a / 40) * Math.PI * 2; g.blob(Math.cos(t) * 4, Math.sin(t) * 4, 0, 1.1, 1.1, 1.1, a % 5 ? "#ffc23a" : "#fff0a0"); } return g.geometry(); });
    const hitGeo = new THREE.BoxGeometry(1.4, 1.4, 0.4), hitMat = new THREE.MeshBasicMaterial({ visible: false });
    for (const p of T.pins) {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(p.kind === "floor" ? p.len : 0.26, p.kind === "floor" ? 0.26 : p.len, 1.7), this.mats.gold);
      const ring = new THREE.Mesh(ringGeo, this.mats.ring); ring.position.set(0, 0, 1.15);
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.4), this.mats.gold); stem.position.set(0, 0, 0.95);
      const hit = new THREE.Mesh(hitGeo, hitMat); hit.position.set(0, 0, 1.15);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.7, 12), this.mats.glow.clone()); glow.position.set(0, 0, 1.2);
      for (const o of [bar, ring, stem, hit]) o.userData.pin = p.id;
      g.add(bar, stem, ring, hit, glow);
      g.position.set(p.x, p.y, 0);
      this.group.add(g);
      this.pins.push({ g, out: 0, glow });
    }
    // contents
    for (const cp of T.comps) {
      const liq = new THREE.Mesh(cached("unit", () => new THREE.BoxGeometry(1, 1, 1)), this.mats.water);
      liq.visible = false; this.group.add(liq);
      const surf = new THREE.Mesh(cached("unit", () => new THREE.BoxGeometry(1, 1, 1)), this.mats.waterTop);
      surf.visible = false; this.group.add(surf);
      const st = new THREE.Mesh(cached("unit", () => new THREE.BoxGeometry(1, 1, 1)), this.mats.stone);
      st.visible = false; st.scale.set(cp.w - 0.1, 0.45, 1.7); st.position.set(cp.x + cp.w / 2, cp.y + 0.225, 0); this.group.add(st);
      this.vis.push({ liq, surf, level: 0, type: "", stone: st, actors: [], gold: [] });
    }
  }
  private shadeTank(x: number, y: number) { return (x * 7 + y * 3) % 5 === 0 ? this.c.sea.tank2 : this.c.sea.tank; }
  private levelOf(i: number) { const cp = this.s.comps[i]; if (!cp.liquid) return 0; return clamp(cp.vol / (cp.w * cp.h), 0.35, 0.92); }
  private actorObj(a: Actor): THREE.Object3D {
    const m = this.c.mat;
    switch (a) {
      case "fish": { const o = this.c.outfit; const L: FishLook = this.c.fryMission ? LOOKS.fry(["#ff8ad8", "#ffd04a", "#c8a8ff", "#8af0c8"][this.tank.seed % 4]) : { ...LOOKS.finley, body: o.body, stripe: o.stripe, fin: o.fin, band: o.band }; const g = fishObj(L, this.c.fryMission ? "fry" + (this.tank.seed % 4) : "finley:" + o.id, m); g.userData.kind = "fish"; return g; }
      case "shark": { const g = fishObj(LOOKS.shark, "shark", m); g.userData.kind = "shark"; return g; }
      case "piranha": { const g = fishObj(LOOKS.piranha, "piranha", m); g.userData.kind = "piranha"; return g; }
      case "bomb": { const g = new THREE.Mesh(cached("bomb", bomb), m); g.userData.kind = "bomb"; return g; }
      case "boss": { const g = new THREE.Mesh(cached("minion", () => kraken(0.22)), m); g.userData.kind = "boss"; return g; }
    }
  }
  /** rebuild every compartment's look from the puzzle's state */
  private syncAll() { for (let i = 0; i < this.s.comps.length; i++) this.sync(i); }
  private sync(i: number) {
    const cp = this.s.comps[i], v = this.vis[i];
    v.type = cp.liquid; v.level = this.levelOf(i);
    this.placeLiquid(i);
    v.stone.visible = cp.stone;
    for (const o of v.actors) this.group.remove(o); v.actors = [];
    for (const o of v.gold) this.group.remove(o); v.gold = [];
    cp.actors.forEach((a, k) => { const o = this.actorObj(a); this.group.add(o); v.actors.push(o); this.home(i, o, k, cp.actors.length); });
    for (let g = 0; g < cp.gold; g++) { const o = new THREE.Mesh(cached(g % 2 ? "coin" : "pearl", g % 2 ? coin : pearl), this.c.mat); o.position.set(cp.x + 0.6 + (g % 5) * 0.42, cp.y + (cp.stone ? 0.6 : 0.2) + Math.floor(g / 5) * 0.3, 0.3 - (g % 2) * 0.4); this.group.add(o); v.gold.push(o); }
  }
  private placeLiquid(i: number) {
    const cp = this.s.comps[i], v = this.vis[i];
    v.liq.visible = v.surf.visible = !!v.type && v.level > 0.01;
    if (!v.liq.visible) return;
    v.liq.material = this.mats[v.type];
    v.surf.material = this.mats[v.type + "Top"];
    const hh = v.level * cp.h, base = cp.stone ? 0.45 : 0;
    v.liq.scale.set(cp.w - 0.08, Math.max(0.01, hh - base), 1.72);
    v.liq.position.set(cp.x + cp.w / 2, cp.y + base + (hh - base) / 2, 0);
    v.surf.scale.set(cp.w - 0.08, 0.07, 1.74);
    v.surf.position.set(cp.x + cp.w / 2, cp.y + hh - 0.02, 0);
  }
  private home(i: number, o: THREE.Object3D, k: number, n: number) {
    const cp = this.s.comps[i];
    const kind = o.userData.kind as string;
    o.position.set(cp.x + (cp.w * (k + 1)) / (n + 1), cp.y + (kind === "bomb" ? 0.35 : kind === "boss" ? 0.9 : 0.75) + (cp.stone ? 0.45 : 0), 0.1);
    o.rotation.set(0, kind === "fish" ? 0 : Math.PI, 0);
    o.userData.hx = o.position.x; o.userData.hy = o.position.y;
  }
  pick(o: THREE.Object3D) {
    const id = o.userData.pin as number | undefined;
    if (id === undefined || this.busy || this.s.open[id]) return;
    this.pullPin(id);
  }
  private pullPin(id: number) {
    const T = this.tank, p = T.pins[id];
    this.busy = true;
    this.pulled.push(id);
    const ev = pull(T, this.s, id);
    this.tl.rate = Math.max(1, ev.length / 5);
    const pin = this.pins[id];
    sfxX("pin", (p.x - T.w / 2) / (T.w / 2));
    this.tl.add({ d: 0.34, tick: (k) => { pin.out = k; pin.g.position.z = easeInOut(k) * 3.2; pin.g.scale.setScalar(1 - k * 0.3); }, end: () => { pin.g.visible = false; } });
    this.play(ev);
    this.tl.add({ d: 0.05, end: () => { this.syncAll(); this.busy = false; if (this.s.won) this.won(); else if (this.s.dead) this.lost(); } });
  }
  private play(ev: Ev[]) {
    const T = this.tank, fx = this.c.fx, gx = this.ox, gy = BASE_Y;
    for (const e of ev) {
      if (e.t === "fall") {
        const A = T.comps[e.from], B = T.comps[e.to], va = this.vis[e.from], vb = this.vis[e.to];
        const pin = T.pins.find((p) => (p.a === e.from && p.b === e.to) || (p.a === e.to && p.b === e.from) );
        const px = pin ? pin.x : A.x + A.w / 2;
        const movers = [...va.actors], gold = [...va.gold];
        const lv0 = va.level, lb0 = vb.level, type = e.liquid;
        this.tl.add({
          d: e.liquid ? 0.75 : 0.45,
          start: () => { if (type) sfxX(type === "lava" ? "lavaPour" : type === "ooze" ? "oozePour" : "pour", (px - T.w / 2) / (T.w / 2)); va.actors = []; vb.actors.push(...movers); va.gold = []; vb.gold.push(...gold); if (type && !vb.type) vb.type = type; },
          tick: (k) => {
            if (type) { fx.pour(BURST_OF[type], gx + px, gy + A.y + 0.2, gy + B.y + lb0 * B.h, Math.min(2.4, pin?.len ?? 2)); va.level = lv0 * (1 - k); vb.level = Math.min(0.92, lb0 + (lv0 * A.w * A.h) / (B.w * B.h) * k); this.placeLiquidV(e.from); this.placeLiquidV(e.to); }
            movers.forEach((o, n) => { const y0 = o.userData.hy as number, y1 = B.y + 0.75; o.position.y = lerp(y0, y1, k * k); o.position.x = lerp(o.userData.hx as number, B.x + (B.w * (n + 1)) / (movers.length + 1), k); o.rotation.z = Math.sin(k * 9) * 0.2; });
            gold.forEach((o, n) => { o.position.y = lerp(o.position.y, B.y + 0.3 + (n % 3) * 0.2, k * 0.3); o.rotation.y += 0.2; });
          },
          end: () => { movers.forEach((o) => { o.userData.hy = o.position.y; o.userData.hx = o.position.x; }); if (type) { fx.burst(BURST_OF[type], gx + B.x + B.w / 2, gy + B.y + vb.level * B.h, 0.5, 14, 2.5); sfxX(type === "water" ? "splash" : "bubble", 0); } else if (movers.length) sfx("bubble"); },
        });
      } else if (e.t === "spread") {
        const A = T.comps[e.from], B = T.comps[e.to], va = this.vis[e.from], vb = this.vis[e.to], type = e.liquid;
        const lv = va.level;
        this.tl.add({ d: 0.6, start: () => { vb.type = type; sfx(type === "lava" ? "lavaPour" : "pour", { gain: 0.6 }); },
          tick: (k) => { const share = (lv * A.w * A.h) / (A.w * A.h + B.w * B.h); va.level = lerp(lv, share * (A.w * A.h + B.w * B.h) / (A.w * A.h) * 0.5 + share * 0.5, k); vb.level = lerp(0, Math.max(0.35, share), k); this.placeLiquidV(e.from); this.placeLiquidV(e.to); fx.one(BURST_OF[type], gx + Math.max(A.x, B.x), gy + A.y + 0.4, 0.4, (B.x > A.x ? 1 : -1) * 2, 0.3, 0, 0.4, 0.14); } });
      } else if (e.t === "react") {
        const C = T.comps[e.comp], v = this.vis[e.comp], cx = gx + C.x + C.w / 2, cy = gy + C.y + Math.max(0.6, v.level * C.h * 0.6);
        const target = e.who ? v.actors.find((o) => o.userData.kind === e.who) : undefined;
        switch (e.kind) {
          case "stone": this.tl.add({ d: 0.7, start: () => { sfx("hiss"); fx.burst("steam", cx, cy, 0.4, 26, 2); fx.burst("lava", cx, cy, 0.4, 8, 2.5); }, tick: (k) => { v.level = (1 - k) * 0.6; this.placeLiquidV(e.comp); v.stone.visible = k > 0.4; }, end: () => { v.type = ""; sfx("stone"); this.c.shake(0.2); } }); break;
          case "burn": this.tl.add({ d: 0.55, start: () => { sfx("burn"); if (target) fx.burst("fire", target.position.x + gx, target.position.y + gy, 0.3, 18, 2); }, tick: (k) => { if (target) { target.position.y += 0.02; target.rotation.z = k * 2; target.scale.setScalar(1 - k * 0.9); } }, end: () => { if (target) { this.group.remove(target); v.actors = v.actors.filter((o) => o !== target); } } }); break;
          case "poison": this.tl.add({ d: 0.55, start: () => { sfx("poison"); if (target) fx.burst("ooze", target.position.x + gx, target.position.y + gy, 0.3, 14, 1.6); }, tick: (k) => { if (target) { target.rotation.z = Math.PI * k; target.position.y += 0.015; target.scale.setScalar(1 - k * 0.8); } }, end: () => { if (target) { this.group.remove(target); v.actors = v.actors.filter((o) => o !== target); } } }); break;
          case "melt": this.tl.add({ d: 0.4, start: () => { sfx("sizzle"); fx.burst("gold", cx, cy, 0.3, 12, 1.5); }, tick: (k) => v.gold.forEach((o) => o.scale.setScalar(1 - k)), end: () => { v.gold.forEach((o) => this.group.remove(o)); v.gold = []; } }); break;
          case "boom": if (!e.who) this.tl.add({ d: 0.5, start: () => { sfx("boom"); fx.burst("fire", cx, cy, 0.4, 40, 5, 0.2); fx.burst("smoke", cx, cy, 0.4, 18, 2.5, 0.3); fx.burst("debris", cx, cy, 0.4, 16, 5); this.c.shake(0.9); }, end: () => { v.actors.forEach((o) => this.group.remove(o)); v.actors = []; v.level = 0; this.placeLiquidV(e.comp); } }); break;
          case "spoil": this.tl.add({ d: 0.4, start: () => { sfx("spoil"); fx.burst("ooze", cx, cy, 0.4, 14, 1.5); v.type = "ooze"; this.placeLiquidV(e.comp); } }); break;
          case "fizz": this.tl.add({ d: 0.45, start: () => { sfx("fizz"); fx.burst("smoke", cx, cy, 0.4, 20, 2); }, tick: (k) => { v.level = (1 - k) * v.level; this.placeLiquidV(e.comp); } }); break;
          case "strand": this.tl.add({ d: 0.5, start: () => sfx("strand"), tick: (k) => { if (target) { target.rotation.x = Math.sin(k * 20) * 0.6; target.position.y = (target.userData.hy as number) - 0.3; } }, end: () => { if (target) { this.c.fx.burst("bubbles", target.position.x + gx, target.position.y + gy, 0.3, 8, 1); } } }); break;
          case "eat": {
            const fishO = v.actors.find((o) => o.userData.kind === "fish");
            this.tl.add({ d: 0.6, start: () => sfx("chomp"), tick: (k) => { const pred = this.vis.flatMap((q) => q.actors).find((o) => o.userData.kind === e.who); if (pred && fishO) { pred.position.lerp(fishO.position, k * 0.25); pred.rotation.y = pred.position.x < fishO.position.x ? 0 : Math.PI; } }, end: () => { if (fishO) { fx.burst("ink", fishO.position.x + gx, fishO.position.y + gy, 0.4, 16, 2); fishO.visible = false; } this.c.shake(0.5); } });
            break;
          }
        }
      }
    }
  }
  private placeLiquidV(i: number) { this.placeLiquid(i); }
  private won() {
    const fishO = this.vis.flatMap((v) => v.actors).find((o) => o.userData.kind === "fish");
    if (fishO) this.focus.set(fishO.position.x + this.ox, fishO.position.y + BASE_Y, 0);
    const pearls = this.s.comps.reduce((n, c) => n + (c.actors.includes("fish") ? c.gold : 0), 0);
    this.c.win(this.focus, 8 + pearls * 2);
  }
  private lost() {
    const fishO = this.vis.flatMap((v) => v.actors).find((o) => o.userData.kind === "fish");
    if (fishO) this.focus.set(fishO.position.x + this.ox, fishO.position.y + BASE_Y, 0); else this.focus.set(this.cx, this.cy, 0);
    this.c.fail(this.s.why, this.focus);
  }
  update(dt: number, t: number) {
    this.tl.update(dt);
    for (const v of this.vis) for (const o of v.actors) {
      const k = o.userData.kind as string;
      if (k === "fish" || k === "shark" || k === "piranha") { wagFish(o, t + o.position.x, k === "fish" ? 1 : 0.7); if (!this.tl.busy) { o.position.y = (o.userData.hy as number) + Math.sin(t * 2 + o.position.x) * 0.06; o.rotation.z = Math.sin(t * 1.5 + o.position.x) * 0.06; } }
      if (k === "boss") o.rotation.y = Math.sin(t) * 0.4;
    }
    for (const v of this.vis) if (v.liq.visible && v.type === "lava") (v.liq.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.75 + Math.sin(t * 4) * 0.15;
    // the liquids live: bubbles rise in water, lava spits sparks, ooze blurps
    this.bubbleT -= dt;
    if (this.bubbleT <= 0) {
      this.bubbleT = 0.12;
      const i = Math.floor(Math.random() * this.vis.length), v = this.vis[i], cp = this.s.comps[i];
      if (v.liq.visible && !this.tl.busy) {
        const x = this.ox + cp.x + 0.3 + Math.random() * (cp.w - 0.6), top = BASE_Y + cp.y + v.level * cp.h;
        if (v.type === "water") this.c.fx.one("bubbles", x, top - v.level * cp.h * 0.8, 0.5 + Math.random() * 0.4, 0, 0.6, 0, 0.9, 0.07);
        else if (v.type === "lava") this.c.fx.one("lava", x, top, 0.5, (Math.random() - 0.5) * 0.6, 1.4 + Math.random(), 0, 0.5, 0.09);
        else this.c.fx.one("ooze", x, top, 0.5, 0, 0.5, 0, 0.4, 0.1);
      }
    }
    for (const v of this.vis) if (v.surf.visible) v.surf.scale.y = 0.07 + Math.sin(t * 3 + v.surf.position.x) * 0.02;
    // the hint: a glowing halo behind one ring
    this.pins.forEach((p) => { const m = p.glow.material as THREE.MeshBasicMaterial; m.opacity = Math.max(0, m.opacity - dt * 0.4); });
  }
  /** the next pin of a winning order from here: the stored solution while the player follows it, else solve again */
  private nextPin(): number | undefined {
    const sol = this.tank.solution;
    if (this.pulled.every((p, i) => sol[i] === p) && this.pulled.length < sol.length) return sol[this.pulled.length];
    return solve(this.tank, { comps: this.s.comps.map((c) => ({ ...c, actors: [...c.actors] })), open: [...this.s.open], dead: false, won: false, why: "" }).shortest[0];
  }
  hint() {
    if (this.busy) return;
    const id = this.nextPin();
    if (id === undefined) return;
    (this.pins[id].glow.material as THREE.MeshBasicMaterial).opacity = 1.2;
    sfx("hint");
  }
  /** the auto-player: pull the next pin of a winning order */
  auto() { if (this.busy || this.s.won || this.s.dead) return false; const id = this.nextPin(); if (id === undefined) return false; this.pullPin(id); return true; }
  dispose() { freeGroup(this.group, this.c.mat); for (const m of Object.values(this.mats)) m.dispose(); }
}

// ---------------------------------------------------------------- the pipe room
class PipeRoom implements Room {
  kind: RoomKind = "pipe"; group = new THREE.Group(); cx: number; cy: number; w: number; h: number; focus = new THREE.Vector3(); prompt: string; moves: number; busy = false;
  private b: Board; private meshes: THREE.Mesh[] = []; private turning: { i: number; from: number; t: number } | null = null;
  private dry: THREE.Material; private wet: THREE.Material; private pool: THREE.Mesh; private poolLevel = 0; private fishO: THREE.Object3D; private eels: THREE.Object3D[] = []; private pearls: THREE.Object3D[] = [];
  private finished = false; private reached = new Set<number>();
  constructor(private c: Ctx, p: RoomPlan, x: number) {
    this.b = makeBoard(p.seed, p.d);
    const B = this.b;
    this.moves = B.moves;
    this.prompt = `Turn the pipes: water from the valve to the pool${pearlsOn(B) ? " — through every pearl" : ""}`;
    this.cx = x; this.cy = BASE_Y + B.h / 2 + 0.6; this.w = B.w + 4.6; this.h = B.h + 1.8;
    this.group.position.set(x - B.w / 2, BASE_Y + 0.6, 0);
    this.dry = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.wet = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#0a3a6a" });
    // the board's back plate and frame
    const v = new VoxGrid(0.25);
    for (let gx = -2; gx < B.w * 4 + 2; gx++) for (let gy = -2; gy < B.h * 4 + 2; gy++) { const edge = gx < 0 || gy < 0 || gx >= B.w * 4 || gy >= B.h * 4; v.set(gx, gy, edge ? 0 : -2, edge ? (((gx + gy) >> 1) % 2 ? c.sea.tank : c.sea.tank2) : (gx + gy) % 2 ? "#22303c" : "#263644"); if (edge) v.set(gx, gy, -1, c.sea.tank); }
    this.group.add(new THREE.Mesh(v.geometry(0, 0, 0), c.mat));
    B.tiles.forEach((t, i) => {
      const gx = i % B.w, gy = (i / B.w) | 0;
      const m = new THREE.Mesh(cached("pipe:" + t.kind, () => pipeTile(KIND_MASK[t.kind], PLATE, BRASS)), this.dry);
      m.userData.kind = t.kind;
      m.position.set(gx + 0.5, B.h - gy - 0.5, 0); m.rotation.z = -t.r * Math.PI / 2; m.userData.tile = i;
      this.group.add(m); this.meshes.push(m);
      if (t.pearl) { const o = new THREE.Mesh(cached("pearl", pearl), c.mat); o.position.set(gx + 0.5, B.h - gy - 0.5, 0.45); this.group.add(o); this.pearls[i] = o; }
      if (t.eel) { const o = new THREE.Mesh(cached("eelhead", () => eelSeg(true)), c.mat); o.position.set(gx + 0.5, B.h - gy - 0.5, 0.5); o.scale.setScalar(0.8); this.group.add(o); this.eels[i] = o; }
      if (t.bolt) for (const [bx, by] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) { const o = new THREE.Mesh(cached("bolt", () => new THREE.BoxGeometry(0.12, 0.12, 0.3)), new THREE.MeshLambertMaterial({ color: "#8a8a96" })); o.position.set(gx + bx, B.h - gy - 1 + by, 0.3); this.group.add(o); }
    });
    // the valve on the left and the pool on the right
    const valve = new VoxGrid(0.1);
    valve.box(-14, -3, -3, -1, 3, 3, "#8a98a8"); valve.blob(-8, 0, 5, 4, 4, 1, "#e8323e"); valve.box(-9, -1, 5, -7, 1, 6, "#ffd23f");
    const vm = new THREE.Mesh(valve.geometry(), c.mat); vm.position.set(0, B.h - B.src - 0.5, 0); this.group.add(vm);
    const poolX = B.w + 1.6, poolY = B.h - B.dst - 0.5;
    const pf = new VoxGrid(0.25);
    for (let gx = -6; gx <= 6; gx++) for (let gy = -6; gy <= 3; gy++) { const wall = Math.abs(gx) === 6 || gy === -6; if (wall) for (let z = -3; z <= 3; z++) pf.set(gx, gy, z, (gx + gy) % 2 ? c.sea.tank : c.sea.tank2); else pf.set(gx, gy, -3, "#1e2a36"); }
    const pm = new THREE.Mesh(pf.geometry(), c.mat); pm.position.set(poolX, poolY, 0); this.group.add(pm);
    const inlet = new THREE.Mesh(cached("pipe:straight", () => pipeTile(5, PLATE, BRASS)), this.dry); inlet.rotation.z = Math.PI / 2; inlet.position.set(B.w + 0.1, poolY, 0); inlet.scale.set(1, 0.6, 1); this.group.add(inlet);
    this.pool = new THREE.Mesh(cached("unit", () => new THREE.BoxGeometry(1, 1, 1)), LIQ.water()); this.pool.visible = false; this.group.add(this.pool);
    this.pool.userData.base = new THREE.Vector3(poolX, poolY - 1.25, 0);
    const o = c.outfit;
    const L: FishLook = c.fryMission ? LOOKS.fry("#ffd04a") : { ...LOOKS.finley, body: o.body, stripe: o.stripe, fin: o.fin, band: o.band };
    this.fishO = fishObj(L, c.fryMission ? "fry1" : "finley:" + o.id, c.mat); this.fishO.position.set(poolX, poolY - 1.1, 0.2); this.fishO.rotation.z = 0.6; this.group.add(this.fishO);
    this.focus.set(x - B.w / 2 + poolX, BASE_Y + 0.6 + poolY, 0);
    this.refresh(false);
  }
  pick(o: THREE.Object3D) {
    const i = o.userData.tile as number | undefined;
    if (i === undefined || this.busy || this.finished || this.turning) return;
    const t = this.b.tiles[i];
    if (t.bolt) { sfx("rotateBolt"); this.c.shake(0.1); return; }
    if (this.moves <= 0) return;
    this.moves--; sfxX("rotate", (i % this.b.w) / this.b.w * 2 - 1);
    this.turning = { i, from: t.r, t: 0 };
    t.r = (t.r + 1) % 4;
  }
  private refresh(sound: boolean) {
    const f = flow(this.b);
    const before = this.reached.size;
    this.reached = f.reached;
    this.meshes.forEach((m, i) => { const k = m.userData.kind as string, wet = f.reached.has(i); m.geometry = wet ? cached("pipeW:" + k, () => pipeTile(KIND_MASK[k], PLATE, "#5ad0ff")) : cached("pipe:" + k, () => pipeTile(KIND_MASK[k], PLATE, BRASS)); m.material = wet ? this.wet : this.dry; });
    this.pearls.forEach((p, i) => { if (p) p.scale.setScalar(f.reached.has(i) ? 1.35 : 1); });
    if (sound && f.reached.size > before) sfx("flow", { gain: 0.5 });
    return f;
  }
  update(dt: number, t: number) {
    if (this.turning) {
      const tr = this.turning; tr.t += dt / 0.16;
      const m = this.meshes[tr.i];
      m.rotation.z = -(tr.from + easeInOut(Math.min(1, tr.t))) * Math.PI / 2;
      if (tr.t >= 1) {
        this.turning = null;
        const f = this.refresh(true);
        const B = this.b;
        if (f.eel) { this.finished = true; sfx("eelWake"); const k = [...f.reached].find((j) => B.tiles[j].eel); const e = k !== undefined ? this.eels[k] : undefined; if (e) this.c.fx.burst("zap", e.position.x + this.group.position.x, e.position.y + this.group.position.y, 0.6, 30, 3); this.c.shake(0.6); setTimeoutGame(this, 0.5, () => this.c.fail("eel", this.focus)); }
        else if (f.done && f.pearls >= pearlsOn(B)) { this.finished = true; this.busy = true; sfx("flowDone"); this.poolLevel = 0.001; }
        else if (this.moves <= 0) { this.finished = true; sfx("noMoves"); setTimeoutGame(this, 0.4, () => this.c.fail("moves", this.focus)); }
      }
    }
    if (this.poolLevel > 0) {
      this.poolLevel = Math.min(1, this.poolLevel + dt * 0.8);
      const b = this.pool.userData.base as THREE.Vector3;
      this.pool.visible = true; this.pool.scale.set(2.8, Math.max(0.05, this.poolLevel * 2.1), 1.6); this.pool.position.set(b.x, b.y + this.poolLevel * 1.05 - 0.2, 0);
      this.fishO.rotation.z = (1 - this.poolLevel) * 0.6; this.fishO.position.y = b.y + 0.15 + this.poolLevel * 1.2;
      if (Math.random() < 0.4) this.c.fx.one("splash", b.x + this.group.position.x - 1.4, b.y + this.group.position.y + this.poolLevel * 2, 0.3, 1 + Math.random(), 1, 0, 0.4, 0.12);
      if (this.poolLevel >= 1) { this.poolLevel = -1; this.c.win(this.focus, 10 + pearlsOn(this.b) * 3); }
    }
    wagFish(this.fishO, t, this.poolLevel !== 0 ? 1.4 : 0.4);
    for (const e of this.eels) if (e) e.rotation.z = Math.sin(t * 2 + e.position.x) * 0.15;
    tickTimers(this, dt);
  }
  hint() {
    const B = this.b;
    const k = B.tiles.findIndex((t) => t.path && !t.bolt && mask(t) !== maskWant(t));
    if (k < 0) return;
    const m = this.meshes[k]; m.scale.setScalar(1.25); setTimeoutGame(this, 0.8, () => m.scale.setScalar(1));
    sfx("hint");
  }
  auto() {
    if (this.busy || this.finished || this.turning) return false;
    const k = this.b.tiles.findIndex((t) => t.path && !t.bolt && mask(t) !== maskWant(t));
    if (k < 0) return false;
    if (this.moves <= 0) this.moves = 1;
    this.pick(this.meshes[k]);
    return true;
  }
  dispose() { freeGroup(this.group, this.c.mat); }
}
/** a crisp pixel name label that always faces the camera */
function nameTag(text: string) {
  const cv = document.createElement("canvas"), x = cv.getContext("2d")!;
  x.font = "bold 22px monospace"; const w = Math.ceil(x.measureText(text).width) + 22;
  cv.width = w; cv.height = 34;
  x.fillStyle = "rgba(2,18,32,0.82)"; x.fillRect(2, 2, w - 4, 30); x.strokeStyle = "#8af0ff"; x.lineWidth = 2; x.strokeRect(3, 3, w - 6, 28);
  x.font = "bold 22px monospace"; x.fillStyle = "#ffffff"; x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(text, w / 2, 18);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(w / 34 * 0.5, 0.5, 1); sp.renderOrder = 8;
  return sp;
}
function mixHex(a: string, b: string, k: number) { const A = new THREE.Color(a), B = new THREE.Color(b); return "#" + A.lerp(B, k).getHexString(); }
const KIND_MASK: Record<string, number> = { straight: 5, bend: 3, tee: 7, cross: 15 };
const PLATE = "#22323f", BRASS = "#e0a83a";
const maskWant = (t: { kind: string; want: number }) => mask({ kind: t.kind as "bend", r: t.want, want: 0, path: false, pearl: false, eel: false, bolt: false });

// game-clock timers for a room (they pause with the game)
type Timed = { timers?: { t: number; f: () => void }[] };
function setTimeoutGame(o: object, t: number, f: () => void) { const x = o as Timed; (x.timers ??= []).push({ t, f }); }
function tickTimers(o: object, dt: number) { const x = o as Timed; if (!x.timers?.length) return; for (const tm of x.timers) tm.t -= dt; const due = x.timers.filter((tm) => tm.t <= 0); x.timers = x.timers.filter((tm) => tm.t > 0); due.forEach((tm) => tm.f()); }

// ---------------------------------------------------------------- the riddle room
class ChoiceRoom implements Room {
  kind: RoomKind = "choice"; group = new THREE.Group(); cx: number; cy: number; w = 12; h = 11; focus = new THREE.Vector3(); prompt: string; moves = null; busy = false;
  private sc: Scenario; private items: THREE.Object3D[] = []; private hz: THREE.Object3D; private extra: THREE.Object3D[] = []; private fin: THREE.Object3D;
  private anim: { o: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; item: Item } | null = null;
  private result: { out: Outcome; right: boolean; t: number } | null = null;
  constructor(private c: Ctx, p: RoomPlan, x: number) {
    this.sc = SCENARIOS[p.scenario % SCENARIOS.length];
    const sc = this.sc;
    this.prompt = sc.line;
    this.cx = x; this.cy = BASE_Y + 4.2;
    this.group.position.set(x, BASE_Y, 0);
    // a little stage: sand, a back rock and an arch
    const v = new VoxGrid(0.25);
    for (let gx = -22; gx <= 22; gx++) for (let gz = -10; gz <= 4; gz++) v.set(gx, 0, gz, (gx * 3 + gz * 5) % 7 === 0 ? c.sea.sand2 : c.sea.sand);
    // the reef behind: a rocky ridge in three shades with an arch, coral and weed on top
    const rr0 = rng(p.seed + 3), cols = c.sea.colors;
    const rockA = c.sea.rockC, rockB = mixHex(c.sea.rockC, "#000000", 0.22), rockC2 = mixHex(c.sea.rockC, "#ffffff", 0.14);
    for (let gx = -24; gx <= 24; gx++) {
      const hh = 16 + Math.round(Math.sin(gx * 0.27 + p.seed) * 5 + Math.sin(gx * 0.11) * 4 + Math.abs(gx) * 0.18);
      for (let gz = -12; gz <= -8; gz++) {
        const top = hh - (gz === -8 ? 3 : gz === -9 ? 1 : 0);
        for (let gy = 1; gy < top; gy++) {
          if (Math.abs(gx) < 4 && gy < 9 && Math.hypot(gx * 0.9, gy - 1) < 6.5) continue; // the arch
          const n = (gx * 7 + gy * 13 + gz * 5) % 11;
          v.set(gx, gy, gz, gy === top - 1 ? rockC2 : n < 3 ? rockB : n === 7 ? rockC2 : rockA);
        }
        if (gz === -9 && rr0() < 0.35) { const cc = cols[Math.floor(rr0() * cols.length)], tall = 1 + Math.floor(rr0() * 3); for (let k = 0; k < tall; k++) v.set(gx, top + k, gz, cc); }
      }
    }
    this.group.add(new THREE.Mesh(v.geometry(0, 0, 0), c.mat));
    const o = c.outfit;
    this.fin = fishObj({ ...LOOKS.finley, body: o.body, stripe: o.stripe, fin: o.fin, band: o.band }, "finley:" + o.id, c.mat);
    this.hz = new THREE.Mesh(cached("hz:" + sc.hazard, () => hazard(sc.hazard)), c.mat);
    this.setup();
    // the choices float at the front
    const rr = rng(p.seed);
    const n = p.d > 0.4 ? 3 : 2;
    const opts: Item[] = shuffle([sc.right, ...sc.wrong.slice(0, n - 1)], rr);
    opts.forEach((it, k) => {
      const g = new THREE.Group();
      const m = new THREE.Mesh(cached("item:" + it, () => item(it)), c.mat); m.userData.item = it; m.scale.setScalar(1.7); g.add(m);
      const tag = nameTag(ITEM_NAME[it]); tag.position.set(0, -1.75, 0.2); g.add(tag);
      const ped = new THREE.Mesh(cached("ped", () => { const q = new VoxGrid(0.12); q.blob(0, 0, 0, 7, 1.2, 7, "#ffffff"); return q.geometry(); }), new THREE.MeshBasicMaterial({ color: "#fff6c8", transparent: true, opacity: 0.35 })); ped.position.y = -1.0; ped.userData.item = it; g.add(ped);
      const hit = new THREE.Mesh(cached("hitItem", () => new THREE.BoxGeometry(2.8, 3.4, 1.2)), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.item = it; g.add(hit);
      g.position.set((k - (n - 1) / 2) * 3.6, 2.1, 2.4); g.userData.item = it; g.userData.home = g.position.clone();
      this.group.add(g); this.items.push(g);
    });
  }
  private setup() {
    const g = this.group, sc = this.sc.hazard, hz = this.hz, fin = this.fin, m = this.c.mat;
    g.add(hz, fin);
    fin.position.set(-2, 5.6, 0); hz.position.set(2.6, 5.6, -0.5);
    switch (sc) {
      case "fan": hz.position.set(3, 5.6, 0); fin.position.set(-0.5, 5.6, 0); break;
      case "dry": hz.position.set(0, 0.3, 0); fin.position.set(0, 0.7, 0.4); fin.rotation.z = Math.PI / 2; break;
      case "jellies": hz.visible = false; for (let k = 0; k < 3; k++) { const j = new THREE.Mesh(cached("jelly", () => jelly()), m); j.position.set(-2 + k * 2, 9, 0); g.add(j); this.extra.push(j); } fin.position.set(0, 4, 0); break;
      case "net": hz.position.set(0, 5.2, 0.6); fin.position.set(0, 5.2, 0); break;
      case "shark": { hz.visible = false; const s = fishObj(LOOKS.shark, "shark", m); s.position.set(2.5, 4, 0); s.rotation.y = Math.PI; s.rotation.z = 0.15; g.add(s); this.extra.push(s); fin.position.set(-3.6, 4.4, 0); break; }
      case "crab": { hz.visible = false; const cb = new THREE.Mesh(cached("crab", () => crab(1.6)), m); cb.position.set(2.6, 1.2, 0); cb.rotation.y = -0.4; g.add(cb); this.extra.push(cb); fin.position.set(-3, 2.6, 0); break; }
      case "cannon": hz.position.set(3.2, 2.4, 0); hz.rotation.y = Math.PI; fin.position.set(-3.6, 3.2, 0); break;
      case "drain": hz.position.set(0, 0.4, 0); fin.position.set(0, 3.4, 0); break;
      case "eel": { hz.visible = false; for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(cached("eel" + (k === 5 ? "h" : "s"), () => eelSeg(k === 5)), m); s.position.set(0.6 + k * 0.5, 3.6 + Math.sin(k) * 0.3, 0); g.add(s); this.extra.push(s); } fin.position.set(-3.4, 3.8, 0); break; }
      case "piranhas": hz.visible = false; for (let k = 0; k < 4; k++) { const pr = fishObj(LOOKS.piranha, "piranha", m); g.add(pr); this.extra.push(pr); } fin.position.set(0, 4.4, 0); break;
      case "chest": { hz.position.set(1.8, 1.4, 0); const fry = fishObj(LOOKS.fry("#ff8ad8"), "fry0", m); fry.position.set(1.8, 1.6, 0); fry.visible = false; g.add(fry); this.extra.push(fry); fin.position.set(-2.8, 3, 0); break; }
      case "bowl": hz.position.set(0, 3.2, 0); fin.position.set(0, 3, 0); break;
      case "gull": { hz.visible = false; const gu = new THREE.Mesh(cached("gull", gull), m); gu.position.set(2.6, 8.6, 0); gu.rotation.y = Math.PI; g.add(gu); this.extra.push(gu); fin.position.set(-1, 6.4, 0); break; }
      case "ice": hz.position.set(0, 3.6, 0); fin.position.set(0, 3.6, 0); break;
      case "oil": hz.position.set(0, 8.4, 0); fin.position.set(0, 5, 0); break;
      case "dark": { hz.visible = false; const dk = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), new THREE.MeshBasicMaterial({ color: "#04020a", transparent: true, opacity: 0.82, depthWrite: false })); dk.position.set(2.6, 5.4, 1.2); g.add(dk); this.extra.push(dk); fin.position.set(-3.4, 4, 0); break; }
    }
    this.focus.set(this.group.position.x + fin.position.x, this.group.position.y + fin.position.y, 0);
  }
  pick(o: THREE.Object3D) {
    let p: THREE.Object3D | null = o; while (p && !this.items.includes(p)) p = p.parent;
    if (!p || this.busy) return;
    const it = p.userData.item as Item;
    this.busy = true; sfx("whoosh");
    const target = this.hz.visible ? this.hz.position.clone() : this.extra[0]?.position.clone() ?? this.fin.position.clone();
    this.anim = { o: p, from: p.position.clone(), to: target.add(new THREE.Vector3(0, 0.4, 1.2)), t: 0, item: it };
    for (const q of this.items) if (q !== p) q.visible = false;
  }
  update(dt: number, t: number) {
    const sc = this.sc.hazard;
    if (sc === "fan" && !(this.result?.right)) this.hz.rotation.z += dt * (this.result ? 0.5 : 9);
    if (sc === "drain" && !(this.result?.right)) this.hz.rotation.y += dt * 3;
    if (sc === "jellies") this.extra.forEach((j, k) => { j.position.y = 8.4 + Math.sin(t * 1.4 + k) * 0.4 - (this.result && !this.result.right ? this.result.t * 3 : 0); });
    if (sc === "piranhas") this.extra.forEach((pr, k) => { const a = t * 1.3 + (k / 4) * Math.PI * 2, rad = this.result?.right ? 3 + this.result.t * 8 : 2.6; pr.position.set(Math.cos(a) * rad, 4.4 + Math.sin(a * 2) * 0.4, Math.sin(a) * 1.2); pr.rotation.y = -a - Math.PI / 2; wagFish(pr, t + k); });
    if (sc === "gull") this.extra[0].position.y = 8.6 + Math.sin(t * 2) * 0.3;
    if (sc === "shark" && this.extra[0]) wagFish(this.extra[0], t * 0.2);
    for (const it of this.items) if (it !== this.anim?.o && it.visible) { const h = it.userData.home as THREE.Vector3; it.position.y = h.y + Math.sin(t * 2 + h.x) * 0.15; it.rotation.y = Math.sin(t + h.x) * 0.5; }
    wagFish(this.fin, t, 0.6);
    if (!this.result) this.fin.position.y += Math.sin(t * 2) * 0.002;
    if (this.anim) {
      const a = this.anim; a.t += dt / 0.55;
      const k = Math.min(1, a.t);
      a.o.position.lerpVectors(a.from, a.to, easeInOut(k)); a.o.position.y += Math.sin(k * Math.PI) * 1.5; a.o.rotation.y += dt * 8;
      if (k >= 1) { this.anim = null; this.resolve(a.item); }
    }
    if (this.result) this.playOut(dt);
    tickTimers(this, dt);
  }
  private resolve(it: Item) {
    const right = it === this.sc.right;
    const out = right ? this.sc.win : this.sc.fail[it] ?? this.sc.fail.other;
    this.result = { out, right, t: 0 };
    const p = this.group.position, hp = this.hz.visible ? this.hz.position : this.extra[0]?.position ?? this.fin.position;
    this.c.fx.burst(out.fx === "water" ? "splash" : out.fx === "feathers" ? "feathers" : out.fx === "fire" ? "fire" : out.fx === "steam" ? "steam" : out.fx === "ice" ? "ice" : out.fx === "zap" ? "zap" : out.fx === "light" ? "light" : out.fx === "ink" ? "ink" : out.fx === "confetti" ? "confetti" : out.fx === "sparks" ? "sparks" : out.fx === "smoke" ? "smoke" : "debris", p.x + hp.x, p.y + hp.y + 0.5, 0.6, 34, 4, 0.18);
    sfx(right ? ({ break: "smash", leave: "cheer", sleep: "lullaby", open: "unlock", melt: "sizzle", stop: "plug", none: out.fx === "water" ? "splash" : out.fx === "light" ? "glow" : "pop", angry: "snap", grow: "pop" } as Record<string, string>)[out.hazard] : out.fx === "fire" ? "cannon" : out.fx === "zap" ? "zap" : out.fx === "feathers" ? "feathers" : out.hazard === "angry" ? "chomp" : "stuck");
    this.c.fx.burst("bubbles", p.x, p.y + 4, 0.6, 10, 1.5);
    this.anim = null;
    for (const it2 of this.items) it2.visible = false;
  }
  private playOut(dt: number) {
    const r = this.result!; r.t += dt;
    const out = r.out, hz = this.hz.visible ? this.hz : this.extra[0] ?? this.hz;
    const k = Math.min(1, r.t / 1.2);
    switch (out.hazard) {
      case "break": hz.scale.setScalar(Math.max(0.001, 1 - k * 1.5)); break;
      case "leave": hz.position.x += dt * 6; for (const e of this.extra) e.position.x += dt * 5; break;
      case "melt": hz.scale.set(1, Math.max(0.01, 1 - k), 1); break;
      case "open": hz.rotation.x = -k * 0.8; if (this.extra[0] && this.sc.hazard === "chest") { this.extra[0].visible = true; this.extra[0].position.y = 1.6 + k * 2; } if (this.sc.hazard === "eel") for (const e of this.extra) e.position.y -= dt * 2; break;
      case "angry": hz.position.x = (hz.userData.hx ??= hz.position.x) + Math.sin(r.t * 30) * 0.15 * (1 - k); if (this.sc.hazard === "shark" && this.extra[0]) this.extra[0].position.x -= dt * 4; break;
      case "grow": hz.scale.setScalar(1 + k * 0.3); break;
      default: break;
    }
    if (r.right) { this.fin.position.y += dt * 1.2 * (1 - k); this.fin.rotation.z = Math.sin(r.t * 12) * 0.2; if (this.sc.hazard === "dry" || this.sc.hazard === "drain") this.fin.rotation.z *= 0.9; if (this.sc.hazard === "dark" && this.extra[0]) (this.extra[0] as THREE.Mesh).visible = false; }
    else { this.fin.position.x += Math.sin(r.t * 40) * 0.01; }
    if (r.t > 1.25 && !(r as { done?: boolean }).done) {
      (r as { done?: boolean }).done = true;
      this.focus.set(this.group.position.x + this.fin.position.x, this.group.position.y + this.fin.position.y, 0);
      if (r.right) this.c.win(this.focus, 10); else this.c.fail(out.say, this.focus);
    }
  }
  hint() { const k = this.items.find((o) => o.userData.item === this.sc.right); if (k) { k.scale.setScalar(1.35); setTimeoutGame(this, 0.9, () => k.scale.setScalar(1)); sfx("hint"); } }
  auto() { if (this.busy) return false; const k = this.items.find((o) => o.userData.item === this.sc.right); if (!k) return false; this.pick(k); return true; }
  dispose() { freeGroup(this.group, this.c.mat); }
}

// ---------------------------------------------------------------- the boss behind the tanks
class BossVis {
  readonly group = new THREE.Group(); hp = 3; private hit = 0; private gone = 0; private obj: THREE.Object3D;
  constructor(readonly id: BossId, mat: THREE.Material) {
    if (id === "kraken") this.obj = new THREE.Mesh(kraken(1.6), mat);
    else if (id === "eelking") this.obj = new THREE.Mesh(eelKing(), mat);
    else if (id === "crabking") this.obj = new THREE.Mesh(crab(4.2, true), mat);
    else this.obj = fishObj(BOSS_LOOK[id], "boss:" + id, mat);
    this.group.add(this.obj); this.group.scale.setScalar(1.5);
  }
  strike() { this.hp--; this.hit = 1; sfx(this.hp > 0 ? "bossHit" : "bossDown"); }
  update(dt: number, t: number, x: number, y: number) {
    this.hit = Math.max(0, this.hit - dt * 1.5);
    if (this.hp <= 0) this.gone = Math.min(1, this.gone + dt * 0.5);
    this.group.position.set(x + Math.sin(t * 0.4) * 2.5, y + 3.4 + Math.sin(t * 0.7) * 0.6 - this.gone * 16, -8);
    this.group.rotation.set(Math.sin(t * 30) * 0.08 * this.hit, Math.sin(t * 0.3) * 0.35 + (this.id === "kraken" || this.id === "crabking" ? 0 : -Math.PI / 2 + 1.2), this.gone * 1.4);
    wagFish(this.obj, t, 0.4);
  }
}

// ---------------------------------------------------------------- the game
export class Game {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  private gov: FrameGovernor; private q: Quality; private ocean: Ocean; private fx = new Fx(); private mat = MAT();
  plan!: StagePlan; roomI = 0; room: Room | null = null; private prev: Room | null = null; private boss: BossVis | null = null;
  mode: Mode = "attract"; private modeT = 0; private time = 0; private raf = 0; private last = 0; private running = false;
  private camPos = new THREE.Vector3(0, 6, 30); private camLook = new THREE.Vector3(0, 4, 0); private shakeK = 0;
  private cine: { kind: string; t: number; dur: number; from: THREE.Vector3; fromLook: THREE.Vector3; to?: THREE.Vector3; look?: THREE.Vector3 } | null = null;
  private swimmer: THREE.Object3D | null = null; private w = 1; private h = 1; private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2();
  private done = 0; private coinsStage = 0; coins = 0; private outfit: Outfit; private amb = new Ambience(); private hudT = 0; private fullPr = 1;
  bot = false; private botT = 0; private next = 0; private opts: GameOpts;
  /** the next room, built during a quiet moment of this one */
  private nextRoom: Room | null = null; private prepT = 0;
  constructor(private el: HTMLElement, opts: GameOpts) {
    this.opts = opts; this.coins = opts.coins; this.outfit = outfitOf(opts.outfit);
    this.q = (window as unknown as { __finleyQ?: Quality }).__finleyQ ?? autoQuality();
    // no antialiasing: the picture is drawn at a low resolution and scaled up crisp, as pixel art
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false });
    this.fullPr = pixelRatioFor(this.q);
    this.renderer.setPixelRatio(this.fullPr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const cv = this.renderer.domElement;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated;touch-action:none";
    el.appendChild(cv);
    this.gov = new FrameGovernor(() => this.resize(this.w, this.h));
    this.ocean = new Ocean(this.scene, this.q === "low");
    this.scene.add(this.fx.group);
    cv.addEventListener("pointerdown", this.onDown);
    (window as unknown as { __finley: Game }).__finley = this;
  }
  setOutfit(id: string) { this.outfit = outfitOf(id); if (this.nextRoom) { this.nextRoom.dispose(); this.nextRoom = null; } }
  setCoins(n: number) { this.coins = n; }
  setCine(on: boolean) { this.opts.cine = on; }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    // a pixel picture: about 360 pixels tall (the governor lowers it further on slow devices)
    const lines = (window as unknown as { __finleyPx?: number }).__finleyPx ?? 360;
    const pr = Math.min(this.fullPr, clamp(lines / this.h, 0.28, 1)) * this.gov.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- stages and rooms
  load(n: number, mode: "attract" | "intro", room = 0, next = false) {
    this.plan = stagePlan(n);
    const p = this.plan;
    this.ocean.setSea(p.sea, p.hour, p.seed);
    this.clearRooms();
    this.roomI = clamp(room, 0, p.rooms.length - 1);
    this.done = this.roomI; this.coinsStage = 0;
    this.boss = null;
    if (p.boss && this.roomI >= p.rooms.length - 3) this.spawnBoss();
    this.room = this.makeRoom(this.roomI);
    this.scene.add(this.room.group);
    this.ocean.around(this.roomI);
    this.amb.set(p.sea.amb);
    this.mode = mode; this.modeT = 0;
    const r = this.room;
    const [pos, look] = this.frame(r);
    if (mode === "intro" && this.opts.cine) {
      this.cine = { kind: "intro", t: 0, dur: 3.2, from: new THREE.Vector3(r.cx - 16, r.cy + 18, pos.z * 1.9), fromLook: new THREE.Vector3(r.cx + 4, r.cy - 4, -10), to: pos, look };
      this.camPos.copy(this.cine.from); this.camLook.copy(this.cine.fromLook);
    } else { this.camPos.copy(pos); this.camLook.copy(look); this.cine = null; }
    if (mode === "intro") {
      this.opts.onEvent({ k: "intro", n: p.n, title: p.title, sea: p.sea.name, brief: p.brief, mission: p.mission, rooms: p.rooms.length, resume: room > 0, next, hour: p.hour });
      sfx(next ? "nextStage" : "stageStart");
      if (!this.opts.cine) this.go();
    }
    this.pushHud();
  }
  private go() { this.mode = "play"; this.modeT = 0; this.cine = null; this.opts.onEvent({ k: "go" }); this.roomStart(); }
  private roomStart() {
    const p = this.plan;
    this.prefetch(); this.prepT = 0;
    this.opts.onEvent({ k: "room", i: this.roomI, of: p.rooms.length, kind: this.room!.kind });
    this.opts.onEvent({ k: "save", stage: p.n, room: this.roomI, coins: this.coins });
    if (p.boss && this.roomI === p.rooms.length - 3 && this.boss) { this.opts.onEvent({ k: "boss", name: BOSS_NAME[p.boss][0], title: BOSS_NAME[p.boss][1] }); sfx("bossIntro"); if (this.opts.cine) this.cine = { kind: "boss", t: 0, dur: 2.4, from: this.camPos.clone(), fromLook: this.camLook.clone() }; }
    this.pushHud();
  }
  /** have the worker build the next pin tanks while this room is played (and the next stage's first ones near the end) */
  private prefetch() {
    const p = this.plan, ahead: RoomPlan[] = [];
    for (let i = this.roomI + 1; i < p.rooms.length && ahead.length < 3; i++) if (p.rooms[i].kind === "pin") ahead.push(p.rooms[i]);
    if (this.roomI >= p.rooms.length - 3) { const q = stagePlan(p.n + 1); for (const r of q.rooms.slice(0, 3)) if (r.kind === "pin") ahead.push(r); }
    for (const r of ahead) prefetchTank({ seed: r.seed, d: r.d, goal: r.goal });
  }
  /** in a quiet moment of play: build the sea ahead, then the next room (if its tank is ready) */
  private prepare(dt: number) {
    this.prepT += dt;
    if (this.prepT < 1) return;
    this.prepT = 0.6;
    if (this.ocean.ahead(this.roomI)) return;
    const i = this.roomI + 1, rp = this.plan.rooms[i];
    if (this.nextRoom || !rp) return;
    if (rp.kind === "pin" && !hasTank({ seed: rp.seed, d: rp.d, goal: rp.goal })) return;
    this.nextRoom = this.makeRoom(i);
  }
  private spawnBoss() { if (!this.plan.boss) return; this.boss = new BossVis(this.plan.boss, this.mat); this.scene.add(this.boss.group); const bossRooms = this.plan.rooms.length - 3; this.boss.hp = 3 - Math.max(0, this.roomI - bossRooms); }
  private makeRoom(i: number): Room {
    const p = this.plan, rp = p.rooms[i], x = i * ROOM_GAP;
    const ctx: Ctx = {
      fx: this.fx, sea: p.sea, mat: this.mat, t: () => this.time, outfit: this.outfit, fryMission: p.mission === "fry",
      win: (focus, coins) => this.roomWon(focus, coins), fail: (why, focus) => this.roomLost(why, focus), shake: (k) => this.shake(k),
    };
    return rp.kind === "pin" ? new PinRoom(ctx, rp, x) : rp.kind === "pipe" ? new PipeRoom(ctx, rp, x) : new ChoiceRoom(ctx, rp, x);
  }
  private clearRooms() {
    for (const r of [this.room, this.prev, this.nextRoom]) if (r) { this.scene.remove(r.group); r.dispose(); }
    this.room = this.prev = this.nextRoom = null;
    if (this.boss) { this.scene.remove(this.boss.group); freeGroup(this.boss.group, this.mat); this.boss = null; }
    if (this.swimmer) { this.scene.remove(this.swimmer); this.swimmer = null; }
  }
  private roomWon(focus: THREE.Vector3, coins: number) {
    if (this.mode !== "play") return;
    this.mode = "won"; this.modeT = 0;
    this.done++; this.coins += coins; this.coinsStage += coins;
    sfx("happy"); sfx("roomClear", { delay: 0.15 });
    this.fx.burst("confetti", focus.x, focus.y + 0.5, 1, 40, 4.5, 0.16); this.fx.burst("bubbles", focus.x, focus.y, 0.6, 16, 2);
    if (this.opts.cine) this.cine = { kind: "win", t: 0, dur: 1.7, from: this.camPos.clone(), fromLook: this.camLook.clone(), to: new THREE.Vector3(focus.x + 1.2, focus.y + 1.6, focus.z + 12), look: focus.clone() };
    this.opts.onEvent({ k: "roomWin", i: this.roomI, of: this.plan.rooms.length, coins });
    // each boss room won is a hit on the boss
    if (this.boss && this.plan.boss && this.roomI >= this.plan.rooms.length - 3) { this.boss.strike(); this.opts.onEvent({ k: "bossHit", hp: this.boss.hp }); }
    this.pushHud();
  }
  private roomLost(why: string, focus: THREE.Vector3) {
    if (this.mode !== "play") return;
    this.mode = "failed"; this.modeT = 0;
    sfx("scared"); sfx("oops", { delay: 0.25 }); this.shake(0.6);
    if (this.opts.cine) this.cine = { kind: "fail", t: 0, dur: 1.4, from: this.camPos.clone(), fromLook: this.camLook.clone(), to: new THREE.Vector3(focus.x - 1, focus.y + 0.6, focus.z + 10), look: focus.clone() };
    this.opts.onEvent({ k: "fail", why });
  }
  private afterWin() {
    const p = this.plan;
    if (this.roomI + 1 >= p.rooms.length) { this.stageClear(); return; }
    // swim on to the next room
    this.prev = this.room; this.roomI++;
    this.room = this.nextRoom ?? this.makeRoom(this.roomI); this.nextRoom = null; this.scene.add(this.room.group);
    this.ocean.around(this.roomI);
    if (p.boss && this.roomI === p.rooms.length - 3) this.spawnBoss();
    const o = this.outfit;
    if (!this.swimmer) { this.swimmer = fishObj({ ...LOOKS.finley, body: o.body, stripe: o.stripe, fin: o.fin, band: o.band, scale: 1.6 }, "finleyBig:" + o.id, this.mat); this.scene.add(this.swimmer); }
    this.swimmer.visible = true;
    const [pos, look] = this.frame(this.room);
    this.mode = "move"; this.modeT = 0;
    this.cine = { kind: "move", t: 0, dur: this.opts.cine ? 2.3 : 1.2, from: this.camPos.clone(), fromLook: this.camLook.clone(), to: pos, look };
    sfx("swim");
  }
  private stageClear() {
    const p = this.plan;
    this.mode = "clear"; this.modeT = 0;
    const bonus = 40 + Math.floor(p.n / 5);
    this.coins += bonus; this.coinsStage += bonus;
    sfx("stageClear");
    const r = this.room!;
    this.cine = { kind: "clear", t: 0, dur: 3.4, from: this.camPos.clone(), fromLook: this.camLook.clone(), look: new THREE.Vector3(r.cx, r.cy, 0) };
    for (let k = 0; k < 4; k++) this.fx.burst("confetti", r.cx + (k - 1.5) * 3, r.cy + 4, 1, 30, 5, 0.18);
    this.opts.onEvent({ k: "clear", n: p.n, title: p.title, rooms: p.rooms.length, coins: this.coinsStage, boss: !!p.boss });
  }
  /** where the camera sits to see a room whole, for this screen's shape */
  private frame(r: Room): [THREE.Vector3, THREE.Vector3] {
    const fov = (this.camera.fov * Math.PI) / 180, aspect = this.w / this.h;
    const portrait = aspect < 0.9;
    // the HUD covers the top of the screen: frame the room in the part below it
    const hud = clamp((portrait ? 124 : 84) / this.h, 0.07, 0.26);
    const bossUp = this.boss && this.plan && this.roomI >= this.plan.rooms.length - 3 && r === this.room ? 5 : 0;
    const needH = (r.h + bossUp + (portrait ? 2.6 : 1.4)) / (1 - hud), needW = r.w + 1.6;
    const tan = Math.tan(fov / 2);
    const dist = Math.max(needH / 2 / tan, needW / 2 / (tan * aspect));
    const look = new THREE.Vector3(r.cx, r.cy + bossUp / 2 + (hud * 2 * dist * tan) / 2, 0);
    return [new THREE.Vector3(r.cx, look.y + 1.4, dist + 1), look];
  }
  shake(k: number) { this.shakeK = Math.min(1.2, this.shakeK + k); }
  /** store art: show the big swimming Finley at a spot (the same model that swims between rooms) */
  showHero(x: number, y: number, z: number, ry = 0, scale = 1) {
    const o = this.outfit;
    if (!this.swimmer) { this.swimmer = fishObj({ ...LOOKS.finley, body: o.body, stripe: o.stripe, fin: o.fin, band: o.band, scale: 1.6 }, "finleyBig:" + o.id, this.mat); this.scene.add(this.swimmer); }
    this.swimmer.visible = true; this.swimmer.position.set(x, y, z); this.swimmer.rotation.set(0, ry, 0.08); this.swimmer.scale.setScalar(scale); wagFish(this.swimmer, 0.3, 1);
  }
  hint() { if (this.mode === "play") this.room?.hint(); }
  restartRoom() { if (this.mode !== "play" && this.mode !== "failed") return; this.rebuildRoom(); }
  private rebuildRoom() {
    if (!this.room) return;
    this.scene.remove(this.room.group); this.room.dispose();
    this.room = this.makeRoom(this.roomI); this.scene.add(this.room.group);
    this.mode = "play"; this.modeT = 0; this.cine = null;
    const [pos, look] = this.frame(this.room); this.camPos.copy(pos); this.camLook.copy(look);
    this.pushHud();
  }

  // ---------------------------------------------------------------- input
  private onDown = (e: PointerEvent) => {
    if (this.mode !== "play" || !this.room) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hits = this.ray.intersectObject(this.room.group, true);
    for (const h of hits) { const u = h.object.userData; if (u.pin !== undefined || u.tile !== undefined || u.item !== undefined) { this.room.pick(h.object); break; } }
    this.pushHud();
  };

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  dispose() { this.stop(); this.gov.dispose(); this.renderer.domElement.removeEventListener("pointerdown", this.onDown); this.clearRooms(); this.renderer.dispose(); this.renderer.domElement.remove(); }
  private loop = (now: number) => {
    if (!this.running) return;
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = Math.max(this.last, now);
    this.frameStep(dt);
    this.raf = requestAnimationFrame(this.loop);
  };
  /** one step and a draw (also used by the tests and the clip recorder) */
  frameStep(dt: number) {
    this.time += dt; this.modeT += dt;
    const r = this.room;
    if (r) r.update(dt, this.time);
    if (this.prev) this.prev.update(dt, this.time);
    this.fx.update(dt);
    if (this.boss && r) this.boss.update(dt, this.time, r.cx, r.cy + r.h / 2);
    this.flow(dt);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    if (this.shakeK > 0) { this.shakeK = Math.max(0, this.shakeK - dt * 2); const s = this.shakeK * this.shakeK * 0.35; this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s; }
    this.ocean.update(dt, this.time, this.camLook.x, this.camLook.y);
    this.ocean.view(this.camPos.distanceTo(this.camLook));
    if (this.mode !== "attract") this.amb.update(dt);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.25; this.pushHud(); }
    if (this.mode === "play" && r && !r.busy) this.prepare(dt);
    if (this.bot && this.mode === "play" && r) { this.botT -= dt; if (this.botT <= 0 && !r.busy) { this.botT = r.kind === "pipe" ? 0.25 : 0.9; r.auto(); } }
    this.renderer.render(this.scene, this.camera);
  }
  private flow(dt: number) {
    const c = this.cine;
    if (this.mode === "attract" && this.room) {
      const r = this.room, [pos, look] = this.frame(r), a = this.time * 0.12;
      this.camPos.set(r.cx + Math.sin(a) * 6, pos.y + 2 + Math.sin(a * 0.7) * 1.5, pos.z + 4 + Math.cos(a) * 3); this.camLook.copy(look);
      return;
    }
    if (c) {
      c.t += dt;
      const k = Math.min(1, c.t / c.dur), e = easeInOut(k);
      if (c.kind === "intro" || c.kind === "move") {
        const arc = c.kind === "move" ? Math.sin(k * Math.PI) * 5 : 0;
        this.camPos.lerpVectors(c.from, c.to!, e); this.camPos.z += arc; this.camPos.y += arc * 0.4;
        this.camLook.lerpVectors(c.fromLook, c.look!, e);
        if (c.kind === "move" && this.swimmer && this.prev && this.room) {
          const x0 = this.prev.cx + 4, x1 = this.room.cx - 2;
          this.swimmer.position.set(lerp(x0, x1, e), lerp(this.prev.cy, this.room.cy, e) + Math.sin(k * 12) * 0.4, 3 + Math.sin(k * Math.PI) * 2);
          this.swimmer.rotation.set(0, -0.2, Math.sin(k * 10) * 0.1); wagFish(this.swimmer, this.time, 1.6);
          if (Math.random() < 0.3) this.fx.one("bubbles", this.swimmer.position.x - 1, this.swimmer.position.y, this.swimmer.position.z, -0.5, 0.6, 0, 0.8, 0.1);
        }
        if (k >= 1) {
          this.cine = null;
          if (c.kind === "intro") this.go();
          else { if (this.prev) { this.scene.remove(this.prev.group); this.prev.dispose(); this.prev = null; } if (this.swimmer) this.swimmer.visible = false; this.mode = "play"; this.modeT = 0; this.roomStart(); }
        }
        return;
      }
      if (c.kind === "win" || c.kind === "fail") {
        const t2 = k < 0.5 ? e * 2 : 1;
        this.camPos.lerpVectors(c.from, c.to!, Math.min(1, t2)); this.camLook.lerpVectors(c.fromLook, c.look!, Math.min(1, t2));
        if (c.kind === "fail") this.camera.rotation.z = 0;
        if (k >= 1) this.cine = null;
      }
      if (c.kind === "boss" && this.boss) {
        const up = Math.sin(k * Math.PI);
        this.camLook.set(c.fromLook.x, c.fromLook.y + up * 6, c.fromLook.z - up * 4); this.camPos.copy(c.from);
        if (k >= 1) { this.cine = null; this.camLook.copy(c.fromLook); }
      }
      if (c.kind === "clear") {
        const a = k * Math.PI * 0.6;
        this.camPos.set(c.look!.x + Math.sin(a) * 18, c.look!.y + 6 + k * 4, c.look!.z + Math.cos(a) * 18 + 6); this.camLook.copy(c.look!);
        if (k >= 1 && this.next === 0) { this.next = 1; }
      }
    }
    // the sequence after a win, a fail and a cleared stage
    if (this.mode === "won" && this.modeT > (this.opts.cine ? 1.8 : 0.9)) this.afterWin();
    if (this.mode === "failed" && this.modeT > (this.opts.cine ? 1.6 : 1)) this.rebuildRoom();
    if (this.mode === "clear" && this.modeT > (this.opts.cine ? 3.6 : 1.5)) { this.next = 0; this.load(this.plan.n + 1, "intro", 0, true); }
    if (this.mode === "play" && !this.cine && this.room) {
      const [pos, look] = this.frame(this.room), s = this.time;
      this.camPos.x = damp(this.camPos.x, pos.x + Math.sin(s * 0.25) * 0.5, 2, dt); this.camPos.y = damp(this.camPos.y, pos.y + Math.sin(s * 0.2) * 0.3, 2, dt); this.camPos.z = damp(this.camPos.z, pos.z, 2, dt);
      this.camLook.x = damp(this.camLook.x, look.x, 3, dt); this.camLook.y = damp(this.camLook.y, look.y, 3, dt); this.camLook.z = damp(this.camLook.z, look.z, 3, dt);
    }
  }
  private pushHud() {
    if (!this.plan || !this.room) return;
    const p = this.plan;
    this.opts.onHud({
      stage: p.n, room: this.roomI, rooms: p.rooms.length, mission: p.mission, label: MISSION_LABEL[p.mission], done: this.done, coins: this.coins, kind: this.room.kind,
      moves: this.room.moves, prompt: this.room.prompt, boss: this.boss && p.boss ? { name: BOSS_NAME[p.boss][0], title: BOSS_NAME[p.boss][1], hp: Math.max(0, this.boss.hp) / 3 } : null,
    });
  }
}
