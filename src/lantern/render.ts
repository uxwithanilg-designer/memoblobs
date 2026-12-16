// Lanternlost — the 2D renderer (Canvas 2D). A top-down view tilted a little towards you: every wall shows its top and,
// where a hall runs below it, its front face (wallpaper, tiles, office panels, lockers, server racks, velvet …), all
// inside its own tile, so anything standing in front of it is simply drawn after it. The floor, walls and furniture
// of a stage are painted once into chunks; hazards, doors, the lift, pickups and everything that walks are drawn each
// frame, sorted by depth. Then the dark: a low-resolution layer of shadow over everything, with the room lamps (some
// flickering, some dead), the lift's glow, the safe lamps and your lantern cut out of it — the lantern as a cone
// traced against the walls (so light stops at corners) plus a small glow round you. Rooms you haven't seen stay
// black. After the dark come the things that glow: pickups, eyes in the dark, sparks, the warm wash of your light.
// What walks is only drawn where you can see it; in the dark you get its eyes, if it has any.
import { pixelRatioFor, type Quality } from "@/lib/perf";
import type { LnCam } from "./camera";
import { clamp, h3, mix, shade } from "./core";
import { DOOR, FLOOR, WALL, WATER, type Haz, type Item, type Prop } from "./level";
import { castRay, clearLine } from "./path";
import type { Mon, Sim } from "./sim";
import { WORLDS, type World } from "./worlds";

const CH = 12;
const TAU = Math.PI * 2;
export const KEY_COL = ["#ff4a5a", "#3ab4ff", "#ffd23a", "#7aff6a", "#d27aff"];
const ITEM_COL: Record<Item["kind"], string> = { glimmer: "#fff2a8", key: "#ffd23a", fuse: "#7ad8ff", battery: "#7affb0", heart: "#ff5a8a", flare: "#ff6a3a", token: "#ffc84a" };
type G = CanvasRenderingContext2D;

export interface RenderOpts { phase: string; reveal: boolean; dim: number; hideFx: number; lift?: number }

export class LnRender {
  readonly canvas: HTMLCanvasElement;
  private g: G;
  private dark: HTMLCanvasElement; private dg: G;
  private vig: HTMLCanvasElement | null = null;
  private w = 1; private h = 1; private dpr = 1; scale = 1;
  private tpx: number;
  private chunks = new Map<number, HTMLCanvasElement>();
  private s: Sim | null = null;
  private Wd: World = WORLDS[0];
  private Wf: World = WORLDS[0];
  private shiftSet = new Set<number>();
  private motes: { x: number; y: number; z: number; v: number; p: number }[] = [];
  private flash = 0;
  /** what the camera centre shows at zoom 1: tiles across the short side */
  readonly q: Quality;
  private visT = 0; private itemVis = new Set<number>();

  constructor(host: HTMLElement, q: Quality) {
    this.q = q;
    this.canvas = document.createElement("canvas");
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
    host.appendChild(this.canvas);
    this.g = this.canvas.getContext("2d", { alpha: false })!;
    this.dark = document.createElement("canvas");
    this.dg = this.dark.getContext("2d")!;
    this.tpx = q === "low" ? 28 : q === "medium" ? 36 : 44;
    this.dpr = pixelRatioFor(q);
    for (let i = 0; i < (q === "low" ? 26 : 46); i++) this.motes.push({ x: Math.random(), y: Math.random(), z: Math.random(), v: 0.3 + Math.random(), p: Math.random() * TAU });
  }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    const k = this.dpr * this.scale;
    this.canvas.width = Math.round(this.w * k); this.canvas.height = Math.round(this.h * k);
    this.dark.width = Math.max(1, Math.round(this.w / 3)); this.dark.height = Math.max(1, Math.round(this.h / 3));
    this.vig = null;
  }
  setScale(s: number) { this.scale = s; this.resize(this.w, this.h); }
  get aspect() { return this.w / this.h; }
  /** screen px per tile at zoom 1 */
  baseZoom() { return Math.min(this.w / 8, this.h / 10.5, 80); }
  setSim(s: Sim) {
    this.s = s;
    this.Wd = WORLDS[s.def.w]; this.Wf = WORLDS[s.def.w2];
    this.chunks.clear();
    this.shiftSet = new Set([...s.L.shiftA, ...s.L.shiftB]);
  }
  hit() { this.flash = 1; }

  // ---------------------------------------------------------------- the baked floor plan
  private chunk(cx: number, cy: number): HTMLCanvasElement {
    const key = cy * 1000 + cx;
    let c = this.chunks.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    const T = this.tpx;
    c.width = CH * T; c.height = CH * T;
    const g = c.getContext("2d")!;
    g.scale(T, T);
    g.translate(-cx * CH, -cy * CH);
    this.bake(g, cx * CH - 1, cy * CH - 1, cx * CH + CH + 1, cy * CH + CH + 1);
    this.chunks.set(key, c);
    return c;
  }
  private bake(g: G, x0: number, y0: number, x1: number, y1: number) {
    const s = this.s!, L = s.L, W = L.W, H = L.H;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
    const isWall = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || (L.t[y * W + x] === WALL && !this.shiftSet.has(y * W + x));
    // floors first (also under walls' tops, so nothing shows through gaps)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * W + x, t = L.t[i];
      if (t === WALL && !this.shiftSet.has(i)) continue;
      if (t === WATER) this.water(g, x, y); else this.floor(g, x, y);
    }
    // decals
    for (const d of L.decals) {
      if (d.x < x0 - 1 || d.x > x1 + 1 || d.y < y0 - 1 || d.y > y1 + 1) continue;
      g.save(); g.translate(d.x, d.y); g.rotate(d.a);
      if (d.k === 0) { g.fillStyle = "rgba(40,30,10,0.16)"; g.beginPath(); g.ellipse(0, 0, 0.42 * d.s, 0.26 * d.s, 0, 0, TAU); g.fill(); }
      else if (d.k === 1) { g.fillStyle = "rgba(240,236,220,0.5)"; g.fillRect(-0.12, -0.16, 0.24, 0.3); g.fillStyle = "rgba(60,60,60,0.35)"; for (let k = 0; k < 4; k++) g.fillRect(-0.08, -0.11 + k * 0.06, 0.16, 0.015); }
      else if (d.k === 2) { g.strokeStyle = "rgba(20,15,5,0.22)"; g.lineWidth = 0.03; g.beginPath(); g.moveTo(-0.4 * d.s, 0); g.lineTo(-0.1, 0.06); g.lineTo(0.1, -0.05); g.lineTo(0.38 * d.s, 0.04); g.stroke(); }
      else { g.fillStyle = "rgba(80,20,10,0.12)"; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(Math.cos(k * 1.7) * 0.18 * d.s, Math.sin(k * 2.3) * 0.12 * d.s, 0.06 + k * 0.02, 0, TAU); g.fill(); } }
      g.restore();
    }
    // static hazard bases and the chase arrows
    for (const hz of L.haz) if (hz.x < x1 + 1 && hz.x + hz.w > x0 - 1 && hz.y < y1 + 1 && hz.y + hz.h > y0 - 1) this.hazBase(g, hz);
    for (const a of L.arrows) {
      if (a.x < x0 - 1 || a.x > x1 + 1 || a.y < y0 - 1 || a.y > y1 + 1) continue;
      g.save(); g.translate(a.x, a.y); g.rotate(a.a); g.fillStyle = "rgba(255,90,60,0.38)";
      g.beginPath(); g.moveTo(0.3, 0); g.lineTo(-0.12, -0.24); g.lineTo(-0.02, 0); g.lineTo(-0.12, 0.24); g.closePath(); g.fill(); g.restore();
    }
    // wall-foot shadows on the floor
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (isWall(x, y)) continue;
      if (isWall(x, y - 1)) { const gr = g.createLinearGradient(0, y, 0, y + 0.35); gr.addColorStop(0, "rgba(0,0,0,0.32)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x, y, 1, 0.35); }
      if (isWall(x - 1, y)) { const gr = g.createLinearGradient(x, 0, x + 0.22, 0); gr.addColorStop(0, "rgba(0,0,0,0.25)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x, y, 0.22, 1); }
      if (isWall(x + 1, y)) { const gr = g.createLinearGradient(x + 1, 0, x + 0.78, 0); gr.addColorStop(0, "rgba(0,0,0,0.25)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x + 0.78, y, 0.22, 1); }
    }
    // furniture (in depth order) and the walls
    const props = L.props.filter((p) => p.x < x1 + 1 && p.x + p.w > x0 - 1 && p.y < y1 + 1 && p.y + p.h > y0 - 2).sort((a, b) => a.y + a.h - (b.y + b.h));
    for (const p of props) this.prop(g, p);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (isWall(x, y)) this.wall(g, x, y, isWall(x, y + 1), isWall(x, y - 1), isWall(x - 1, y), isWall(x + 1, y));
  }
  private floor(g: G, x: number, y: number) {
    const W = this.Wd, [a, b] = W.floorCol, n = h3(x, y, 7);
    switch (W.floor) {
      case "carpet": {
        g.fillStyle = mix(a, b, n * 0.6); g.fillRect(x, y, 1.01, 1.01);
        for (let k = 0; k < 6; k++) { const u = h3(x, y, k + 10), v = h3(x, y, k + 30); g.fillStyle = k % 2 ? shade(a, -0.12) : shade(a, 0.08); g.fillRect(x + u * 0.92, y + v * 0.92, 0.07, 0.07); }
        break;
      }
      case "tile": case "pool": case "lino": case "void": {
        g.fillStyle = (x + y) % 2 && W.floor === "lino" ? b : mix(a, b, n * 0.35); g.fillRect(x, y, 1.01, 1.01);
        const sub = W.floor === "void" ? 1 : W.floor === "lino" ? 1 : 2;
        g.strokeStyle = W.floor === "void" ? "rgba(0,0,0,0.08)" : "rgba(0,0,0,0.13)"; g.lineWidth = 0.025;
        g.beginPath(); for (let k = 0; k <= sub; k++) { g.moveTo(x + k / sub, y); g.lineTo(x + k / sub, y + 1); g.moveTo(x, y + k / sub); g.lineTo(x + 1, y + k / sub); } g.stroke();
        if (W.floor === "pool" && h3(x, y, 3) > 0.8) { g.fillStyle = "rgba(40,120,150,0.25)"; g.fillRect(x + 0.5, y, 0.5, 0.5); }
        break;
      }
      case "checker": g.fillStyle = (x + y) % 2 ? b : a; g.fillRect(x, y, 1.01, 1.01); g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(x, y, 1, 0.08); break;
      case "concrete": {
        g.fillStyle = mix(a, b, n); g.fillRect(x, y, 1.01, 1.01);
        g.fillStyle = "rgba(0,0,0,0.07)"; g.beginPath(); g.arc(x + h3(x, y, 2), y + h3(x, y, 4), 0.2 + h3(x, y, 5) * 0.3, 0, TAU); g.fill();
        if (x % 4 === 0) { g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(x, y, 0.03, 1); }
        if (this.Wd.trim === "#d8b83a" && y % 6 === 3) { g.fillStyle = "rgba(230,200,70,0.4)"; g.fillRect(x + 0.1, y + 0.45, 0.8, 0.1); }
        break;
      }
      case "wood": {
        for (let k = 0; k < 3; k++) { g.fillStyle = mix(a, b, h3(x, y * 3 + k, 9)); g.fillRect(x, y + k / 3, 1.01, 0.34); }
        g.fillStyle = "rgba(0,0,0,0.18)"; for (let k = 0; k < 3; k++) { g.fillRect(x, y + k / 3, 1, 0.02); g.fillRect(x + ((h3(x, y, k) * 3) | 0) / 3, y + k / 3, 0.02, 0.33); }
        break;
      }
      case "moss": {
        g.fillStyle = mix(a, b, n); g.fillRect(x, y, 1.01, 1.01);
        for (let k = 0; k < 3; k++) { g.fillStyle = k ? "rgba(90,140,70,0.35)" : "rgba(20,40,15,0.3)"; g.beginPath(); g.arc(x + h3(x, y, k + 3), y + h3(x, y, k + 9), 0.12 + h3(x, y, k) * 0.2, 0, TAU); g.fill(); }
        break;
      }
      case "grate": {
        g.fillStyle = a; g.fillRect(x, y, 1.01, 1.01);
        g.fillStyle = "rgba(0,0,0,0.35)"; for (let k = 0; k < 5; k++) g.fillRect(x + 0.06 + k * 0.2, y + 0.06, 0.1, 0.88);
        g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(x, y, 1, 0.04);
        break;
      }
      case "neon": {
        g.fillStyle = mix(a, b, n); g.fillRect(x, y, 1.01, 1.01);
        const c = [W.trim, "#3adcff", "#ffe23a"][(h3(x, y, 1) * 3) | 0];
        g.strokeStyle = c + "55"; g.lineWidth = 0.05; g.beginPath(); g.moveTo(x + 0.2, y + 0.3); g.lineTo(x + 0.4, y + 0.15); g.lineTo(x + 0.6, y + 0.3); g.stroke();
        g.beginPath(); g.arc(x + 0.7, y + 0.7, 0.08, 0, TAU); g.stroke();
        break;
      }
    }
  }
  private water(g: G, x: number, y: number) {
    g.fillStyle = "#2a8cb0"; g.fillRect(x, y, 1.01, 1.01);
    g.fillStyle = "rgba(160,230,255,0.25)"; g.fillRect(x + h3(x, y, 1) * 0.6, y + 0.3, 0.35, 0.05); g.fillRect(x + h3(x, y, 2) * 0.6, y + 0.7, 0.3, 0.04);
  }
  private wall(g: G, x: number, y: number, below: boolean, above: boolean, left: boolean, right: boolean) {
    const W = this.Wd, top = W.wallTop, f0 = W.wallFace[0], f1 = W.wallFace[1];
    const split = below ? 1 : 0.42;
    g.fillStyle = top; g.fillRect(x, y, 1.01, split + 0.01);
    // rim: a darker edge where the top meets a hall
    g.fillStyle = shade(top, -0.25);
    if (!above) g.fillRect(x, y, 1, 0.05);
    if (!left) g.fillRect(x, y, 0.05, split);
    if (!right) g.fillRect(x + 0.95, y, 0.05, split);
    if (below) return;
    const fy = y + split, fh = 1 - split;
    g.fillStyle = f0; g.fillRect(x, fy, 1.01, fh);
    switch (W.wall) {
      case "paper": g.fillStyle = f1; for (let k = 0; k < 4; k++) g.fillRect(x + k * 0.25 + 0.08, fy, 0.09, fh); g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(x, fy + fh * 0.35, 1, 0.03); break;
      case "tile": case "void": g.strokeStyle = "rgba(0,0,0,0.14)"; g.lineWidth = 0.02; g.beginPath(); for (let k = 1; k < 4; k++) { g.moveTo(x + k / 4, fy); g.lineTo(x + k / 4, fy + fh); } g.moveTo(x, fy + fh / 2); g.lineTo(x + 1, fy + fh / 2); g.stroke(); break;
      case "panel": g.fillStyle = f1; g.fillRect(x + 0.04, fy + 0.06, 0.44, fh - 0.14); g.fillRect(x + 0.52, fy + 0.06, 0.44, fh - 0.14); break;
      case "concrete": g.fillStyle = f1; g.fillRect(x, fy + fh * 0.55, 1, 0.12); g.fillStyle = W.trim; g.fillRect(x, fy + fh * 0.7, 1, 0.07); break;
      case "lockers": g.fillStyle = f1; g.fillRect(x + 0.03, fy + 0.03, 0.44, fh - 0.06); g.fillRect(x + 0.53, fy + 0.03, 0.44, fh - 0.06); g.fillStyle = "rgba(0,0,0,0.3)"; for (let k = 0; k < 3; k++) { g.fillRect(x + 0.12, fy + 0.08 + k * 0.05, 0.25, 0.02); g.fillRect(x + 0.62, fy + 0.08 + k * 0.05, 0.25, 0.02); } break;
      case "racks": g.fillStyle = "#121816"; g.fillRect(x + 0.05, fy + 0.04, 0.9, fh - 0.08); for (let k = 0; k < 4; k++) { g.fillStyle = h3(x, k, y) > 0.5 ? W.trim : "#ff9a3a"; g.fillRect(x + 0.12 + h3(x, y, k) * 0.7, fy + 0.08 + k * 0.11, 0.05, 0.03); } break;
      case "wood": g.fillStyle = f1; for (let k = 0; k < 3; k++) g.fillRect(x, fy + k * fh / 3, 1, 0.02); g.fillStyle = shade(f0, 0.1); g.fillRect(x, fy, 1, 0.04); break;
      case "glass": g.fillStyle = "rgba(180,230,200,0.25)"; g.fillRect(x + 0.05, fy + 0.04, 0.9, fh - 0.12); g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(x + 0.15, fy + 0.08, 0.06, fh - 0.2); break;
      case "neon": g.fillStyle = W.trim; g.fillRect(x, fy + fh * 0.45, 1.01, 0.04); break;
      case "velvet": g.fillStyle = f1; for (let k = 0; k < 5; k++) g.fillRect(x + k * 0.2, fy, 0.08, fh); break;
      case "metal": g.fillStyle = f1; g.fillRect(x, fy + fh * 0.5, 1, 0.04); g.fillStyle = "rgba(255,255,255,0.18)"; for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(x + 0.25 + k * 0.5, fy + 0.1, 0.025, 0, TAU); g.fill(); } break;
    }
    g.fillStyle = W.trim; g.fillRect(x, y + 0.95, 1.01, 0.05);
    g.fillStyle = "rgba(0,0,0,0.18)"; g.fillRect(x, fy, 1.01, 0.03);
  }
  private box3(g: G, x: number, y: number, w: number, h: number, ht: number, top: string, face: string) {
    g.fillStyle = face; g.fillRect(x, y + h - ht, w, ht);
    g.fillStyle = top; g.fillRect(x, y - ht * 0.0, w, h - ht);
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x, y + h - ht, w, 0.025);
  }
  private prop(g: G, p: Prop) {
    const W = this.Wd, x = p.x, y = p.y, w = p.w, h = p.h;
    // a soft shadow first
    g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(x + 0.06, y + 0.12, w, h);
    const tr = W.trim;
    switch (p.kind) {
      case "nook": {
        const c = shade(W.wallFace[0], -0.15);
        this.box3(g, x + 0.06, y, 0.88, h, 0.62, shade(c, 0.15), c);
        g.fillStyle = shade(c, -0.3); g.fillRect(x + 0.49, y + h - 0.6, 0.02, 0.56);
        g.fillStyle = "#e8d8a0"; g.fillRect(x + 0.42, y + h - 0.32, 0.04, 0.1); g.fillRect(x + 0.54, y + h - 0.32, 0.04, 0.1);
        g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(x + 0.1, y + h - 0.58, 0.36, 0.06);
        break;
      }
      case "pillar": this.box3(g, x + 0.1, y, 0.8, h, 0.6, shade(W.wallTop, -0.05), shade(W.wallFace[0], -0.05)); g.fillStyle = tr; g.fillRect(x + 0.1, y + h - 0.12, 0.8, 0.05); break;
      case "locker": this.box3(g, x + 0.05, y, 0.9, h, 0.66, "#6c8c80", "#4c7064"); g.fillStyle = "rgba(0,0,0,0.3)"; for (let k = 0; k < 3; k++) g.fillRect(x + 0.25, y + 0.42 + k * 0.05, 0.5, 0.02); break;
      case "rack": this.box3(g, x + 0.1, y, 0.8, h, 0.55, "#2a3432", "#161c1b"); for (let k = 0; k < h * 3; k++) { g.fillStyle = h3(x, y, k) > 0.4 ? "#3aff8a" : "#ff9a3a"; g.fillRect(x + 0.2 + h3(k, x, y) * 0.55, y + 0.15 + k * 0.3, 0.06, 0.04); } break;
      case "shelf": {
        this.box3(g, x, y + 0.05, w, h - 0.05, 0.6, "#5c3c22", "#3c2614");
        const cols = ["#a8323a", "#2a6aa8", "#3a8a4a", "#c8a03a", "#6a3a8a", "#d8d0b8"];
        for (let k = 0; k < w * 7; k++) { g.fillStyle = cols[(h3(x, y, k) * cols.length) | 0]; g.fillRect(x + 0.04 + k * 0.14, y + h - 0.52 + h3(k, y, x) * 0.08, 0.1, 0.4 - h3(k, y, x) * 0.08); }
        break;
      }
      case "plant": g.fillStyle = "#6a4a32"; g.fillRect(x + 0.32, y + 0.55, 0.36, 0.38); g.fillStyle = "#2e6a2c"; g.beginPath(); g.arc(x + 0.5, y + 0.4, 0.42, 0, TAU); g.fill(); g.fillStyle = "#4c9a44"; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + 0.5 + Math.cos(k * 1.3) * 0.22, y + 0.35 + Math.sin(k * 1.3) * 0.2, 0.14, 0, TAU); g.fill(); } break;
      case "crate": this.box3(g, x + 0.08, y + 0.05, 0.84, 0.9, p.tall ? 0.55 : 0.3, "#b48a52", "#8c6436"); g.strokeStyle = "rgba(60,30,10,0.5)"; g.lineWidth = 0.04; g.strokeRect(x + 0.14, y + 0.1, 0.72, 0.4); g.beginPath(); g.moveTo(x + 0.14, y + 0.1); g.lineTo(x + 0.86, y + 0.5); g.stroke(); break;
      case "desk": this.box3(g, x + 0.05, y + 0.15, 0.9, 0.75, 0.22, "#8c7458", "#64503a"); g.fillStyle = "#24282c"; g.fillRect(x + 0.3, y + 0.18, 0.4, 0.26); g.fillStyle = "#4a9ad8"; g.fillRect(x + 0.34, y + 0.21, 0.32, 0.18); break;
      case "partition": this.box3(g, x, y + 0.3, w, 0.4, 0.28, "#9aa4b0", "#6c7684"); break;
      case "planter": this.box3(g, x + 0.04, y + 0.12, w - 0.08, 0.8, 0.3, "#8c8478", "#6c645a"); g.fillStyle = "#3c7a3a"; for (let k = 0; k < w * 3; k++) { g.beginPath(); g.arc(x + 0.25 + k * 0.28, y + 0.35 + h3(k, x, y) * 0.15, 0.17, 0, TAU); g.fill(); } break;
      case "bench": case "lounger": this.box3(g, x + 0.04, y + 0.25, w - 0.08, 0.5, 0.18, p.kind === "lounger" ? "#e8e8e0" : "#a87a4a", p.kind === "lounger" ? "#b8b8b0" : "#7a5430"); g.fillStyle = "rgba(0,0,0,0.15)"; for (let k = 1; k < 4; k++) g.fillRect(x + 0.04, y + 0.25 + k * 0.08, w - 0.08, 0.015); break;
      case "pit": {
        this.box3(g, x + 0.05, y + 0.05, w - 0.1, h - 0.1, 0.25, "#3a8ac8", "#2a6a9a");
        const bc = ["#ff5a5a", "#ffd23a", "#3ac8ff", "#7aff6a", "#ff8ad8"];
        for (let k = 0; k < 26; k++) { g.fillStyle = bc[k % 5]; g.beginPath(); g.arc(x + 0.25 + h3(k, 1, x) * (w - 0.5), y + 0.25 + h3(k, 2, y) * (h - 0.6), 0.1, 0, TAU); g.fill(); }
        break;
      }
      case "machine": {
        const arcade = W.floor === "neon";
        this.box3(g, x + 0.06, y, 0.88, 1, 0.55, arcade ? "#2a1a4a" : "#e8ecf0", arcade ? "#1c1034" : "#c4ccd4");
        if (arcade) { g.fillStyle = ["#ff3ada", "#3adcff", "#ffe23a"][p.v % 3]; g.fillRect(x + 0.2, y + 0.52, 0.6, 0.22); }
        else { g.fillStyle = "#4a5a6a"; g.beginPath(); g.arc(x + 0.5, y + 0.7, 0.2, 0, TAU); g.fill(); g.fillStyle = "#9ac8e8"; g.beginPath(); g.arc(x + 0.5, y + 0.7, 0.14, 0, TAU); g.fill(); }
        break;
      }
      case "counter": this.box3(g, x, y + 0.15, w, 0.75, 0.32, "#c8b89a", "#8c7c62"); break;
      case "bed": this.box3(g, x + 0.1, y + 0.05, 0.8, h - 0.1, 0.22, "#e8ecef", "#a8b4bc"); g.fillStyle = "#fafafa"; g.fillRect(x + 0.18, y + 0.12, 0.64, 0.3); g.fillStyle = "#7ab0b8"; g.fillRect(x + 0.12, y + 0.6, 0.76, h - 0.85); break;
      case "cart": this.box3(g, x + 0.1, y + 0.2, w - 0.2, 0.6, 0.25, "#b8c0c8", "#7c848c"); break;
      case "sofa": this.box3(g, x + 0.04, y + 0.1, w - 0.08, 0.8, 0.3, "#8a3a3a", "#5c2424"); g.fillStyle = "#6a2a2a"; g.fillRect(x + 0.04, y + 0.1, w - 0.08, 0.22); break;
      case "table": this.box3(g, x + 0.1, y + 0.15, w - 0.2, 0.7, 0.22, "#8c6440", "#5c4028"); break;
      case "seat": for (let k = 0; k < w * 2; k++) { this.box3(g, x + 0.04 + k * 0.48, y + 0.15, 0.42, 0.72, 0.3, "#a8202c", "#6c1018"); } break;
      case "car": {
        const cc = ["#c83a3a", "#3a6ac8", "#d8d8d0", "#2a2a2a", "#3a8a5a"][p.v % 5];
        g.fillStyle = "#151515"; g.fillRect(x + 0.2, y + 0.08, 0.3, 0.12); g.fillRect(x + w - 0.5, y + 0.08, 0.3, 0.12); g.fillRect(x + 0.2, y + 0.8, 0.3, 0.12); g.fillRect(x + w - 0.5, y + 0.8, 0.3, 0.12);
        this.box3(g, x + 0.06, y + 0.14, w - 0.12, 0.72, 0.28, cc, shade(cc, -0.35));
        g.fillStyle = "rgba(160,200,230,0.6)"; g.fillRect(x + w * 0.3, y + 0.22, w * 0.18, 0.36); g.fillRect(x + w * 0.6, y + 0.22, w * 0.12, 0.36);
        break;
      }
      case "fountain": g.fillStyle = "#a8a49a"; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2 - 0.05, h / 2 - 0.05, 0, 0, TAU); g.fill(); g.fillStyle = "#3a9ac0"; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2 - 0.2, h / 2 - 0.2, 0, 0, TAU); g.fill(); g.fillStyle = "#c8c4ba"; g.beginPath(); g.arc(x + w / 2, y + h / 2, 0.15, 0, TAU); g.fill(); break;
    }
  }
  private hazBase(g: G, hz: Haz) {
    const { x, y, w, h } = hz;
    switch (hz.kind) {
      case "puddle": g.fillStyle = "rgba(90,150,190,0.32)"; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2 - 0.05, h / 2 - 0.08, 0, 0, TAU); g.fill(); g.fillStyle = "rgba(220,240,255,0.25)"; g.fillRect(x + w * 0.3, y + h * 0.35, w * 0.25, 0.04); break;
      case "ice": g.fillStyle = "rgba(200,235,255,0.55)"; g.fillRect(x, y, w, h); g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = 0.025; g.beginPath(); g.moveTo(x + 0.1, y + 0.3); g.lineTo(x + w * 0.5, y + h * 0.5); g.lineTo(x + w - 0.2, y + 0.2); g.moveTo(x + w * 0.5, y + h * 0.5); g.lineTo(x + w * 0.4, y + h - 0.1); g.stroke(); break;
      case "conveyor": g.fillStyle = "#2a2a2c"; g.fillRect(x, y, w, h); g.fillStyle = "#e8b22e"; if (hz.dir % 2) { g.fillRect(x, y, w, 0.06); g.fillRect(x, y + h - 0.06, w, 0.06); } else { g.fillRect(x, y, 0.06, h); g.fillRect(x + w - 0.06, y, 0.06, h); } break;
      case "sparks": {
        g.strokeStyle = "#1a1a1a"; g.lineWidth = 0.08; g.beginPath(); g.moveTo(x + 0.05, y + h / 2);
        for (let k = 1; k <= 4; k++) g.lineTo(x + (w * k) / 4, y + h / 2 + Math.sin(k * 2.1 + x) * 0.25 * h);
        g.stroke(); g.fillStyle = "rgba(255,210,60,0.35)"; g.fillRect(x, y, w, 0.04); g.fillRect(x, y + h - 0.04, w, 0.04);
        break;
      }
      case "steam": g.fillStyle = "#3a3e40"; g.fillRect(x + 0.12, y + 0.12, w - 0.24, h - 0.24); g.fillStyle = "#16181a"; for (let k = 0; k < 4; k++) g.fillRect(x + 0.18, y + 0.2 + k * (h - 0.4) / 4, w - 0.36, 0.05); break;
      case "train": {
        g.fillStyle = "#26221e"; g.fillRect(x, y - 0.1, w, h + 0.2);
        g.fillStyle = "#4a3a2a"; for (let k = 0; k < w * 3; k++) g.fillRect(x + k / 3, y + 0.05, 0.12, h - 0.1);
        g.fillStyle = "#9a9aa0"; g.fillRect(x, y + 0.22, w, 0.05); g.fillRect(x, y + h - 0.27, w, 0.05);
        g.fillStyle = "rgba(230,200,60,0.5)"; g.fillRect(x, y - 0.12, w, 0.04); g.fillRect(x, y + h + 0.08, w, 0.04);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- the frame
  render(s: Sim, cam: LnCam, dt: number, o: RenderOpts) {
    this.liftTo = o.lift ?? -1;
    this.revealK += ((o.reveal ? 1 : 0) - this.revealK) * Math.min(1, dt * (o.reveal ? 8 : 2.2));
    if (s !== this.s) this.setSim(s);
    const g = this.g, L = s.L, Wd = this.Wd;
    const k = this.dpr * this.scale;
    const Z = this.baseZoom() * cam.zoomNow;
    const cx = cam.cur.x + cam.sx, cy = cam.cur.y + cam.sy, rot = cam.cur.rot;
    const now = s.time;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    // the view in tiles
    const hw = this.w / 2 / Z, hh = this.h / 2 / Z, rr = Math.hypot(hw, hh);
    const ext = Math.abs(rot) > 0.01 ? rr : 0;
    const vx0 = Math.floor(cx - (ext || hw)) - 1, vx1 = Math.ceil(cx + (ext || hw)) + 1, vy0 = Math.floor(cy - (ext || hh)) - 2, vy1 = Math.ceil(cy + (ext || hh)) + 2;
    const world = () => { g.setTransform(k, 0, 0, k, 0, 0); g.translate(this.w / 2, this.h / 2); if (rot) g.rotate(rot); g.scale(Z, Z); g.translate(-cx, -cy); };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.fillStyle = "#000"; g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    world();
    g.imageSmoothingEnabled = true;
    // the baked chunks
    for (let ty = Math.max(0, Math.floor(vy0 / CH)); ty <= Math.min(Math.floor((L.H - 1) / CH), Math.floor(vy1 / CH)); ty++)
      for (let tx = Math.max(0, Math.floor(vx0 / CH)); tx <= Math.min(Math.floor((L.W - 1) / CH), Math.floor(vx1 / CH)); tx++)
        g.drawImage(this.chunk(tx, ty), tx * CH - 0.004, ty * CH - 0.004, CH + 0.008, CH + 0.008);
    // shifting walls
    if (this.shiftSet.size) this.drawShift(g, s, vx0, vy0, vx1, vy1);
    // what changes on the floor
    this.drawDyn(g, s, vx0, vy0, vx1, vy1);
    // what stands and walks, back to front
    const vis = this.visibility(s, o.reveal, dt);
    const list: { y: number; f: () => void }[] = [];
    const p = s.p;
    if (p.hidden < 0 && o.phase !== "escaped") list.push({ y: p.y, f: () => this.wren(g, s, p.x, p.y, p.face, now, Math.hypot(p.vx, p.vy), 1, false) });
    for (const m of s.ms) { if (m.kind === "watcher") continue; const v = vis.get(m.i) ?? 0; if (v > 0.02) list.push({ y: m.y, f: () => this.mon(g, s, m, now, v) }); }
    list.sort((a, b) => a.y - b.y);
    for (const e of list) e.f();
    // watchers sit in the walls
    for (const m of s.ms) if (m.kind === "watcher" && s.seen[s.tileAt(m.x, m.y + 0.2)]) this.watcher(g, s, m, now);
    // the warden's charge line
    for (const m of s.ms) if (m.kind === "warden" && (m.state === "wind" || m.state === "charge")) this.chargeLine(g, s, m, now);
    // the dark
    this.drawDark(s, cx, cy, Z, rot, o);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.dark, 0, 0, this.canvas.width, this.canvas.height);
    // what glows
    world();
    g.globalCompositeOperation = "lighter";
    this.glows(g, s, now, vis, vx0, vy0, vx1, vy1);
    g.globalCompositeOperation = "source-over";
    // the hiding place: you peek out between the doors
    if (p.hidden >= 0) this.peek(g, s, now);
    // motes, the vignette, the flash
    g.setTransform(k, 0, 0, k, 0, 0);
    this.drawMotes(g, dt, now);
    if (!this.vig) this.vig = this.makeVig();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.vig, 0, 0, this.canvas.width, this.canvas.height);
    if (o.dim > 0) { g.fillStyle = `rgba(0,0,0,${o.dim})`; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    if (this.flash > 0) { g.fillStyle = `rgba(255,250,235,${this.flash * 0.7})`; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    void Wd;
  }

  /** how visible each thing is (0..1): in your light, under a burning lamp in plain sight, or right next to you */
  private visCache = new Map<number, number>();
  private visibility(s: Sim, reveal: boolean, dt: number) {
    const p = s.p, out = this.visCache;
    for (const m of s.ms) {
      if (m.kind === "watcher") continue;
      let want = 0;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (reveal || s.flareT > 0) want = 1;
      else if (m.kind === "mimic" && m.state === "disguise") want = s.seen[s.tileAt(m.x, m.y)] ? 1 : 0;
      else if (d < 1.9 && p.hidden < 0) want = 1;
      else if (p.hidden >= 0 && d < 5 && clearLine(p.x, p.y, m.x, m.y, s.opaque)) want = 1;
      else if (s.inBeam(m.x, m.y, 0.35)) want = 1;
      else if (s.litAt(m.x, m.y) && clearLine(p.x, p.y, m.x, m.y, s.opaque)) want = 1;
      // something right behind you on the run: you can make it out in the dark
      else if (s.def.type === "chase" && (m.state === "chase" || m.state === "hunt") && d < 10) want = 0.85;
      else if ((m.state === "chase" || m.state === "charge") && d < 7 && clearLine(p.x, p.y, m.x, m.y, s.opaque)) want = 0.75;
      else if (m.kind === "drifter" && d < 7) want = 0.3;
      else if (m.kind === "echo" && d < 9) want = 0.45;
      const cur = out.get(m.i) ?? 0;
      out.set(m.i, cur + (want - cur) * Math.min(1, dt * (want > cur ? 14 : 4)));
    }
    return out;
  }

  private drawShift(g: G, s: Sim, x0: number, y0: number, x1: number, y1: number) {
    const L = s.L, W = L.W, warn = s.def.type === "shift" && s.shiftT < 1.6;
    const wall = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= L.H || L.t[y * W + x] === WALL;
    for (const i of this.shiftSet) {
      const x = i % W, y = (i / W) | 0;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (L.t[i] === WALL) this.wall(g, x, y, wall(x, y + 1), wall(x, y - 1), wall(x - 1, y), wall(x + 1, y));
      if (warn) { g.fillStyle = `rgba(255,80,200,${0.18 + 0.18 * Math.sin(s.time * 18)})`; g.fillRect(x, y, 1, 1); }
    }
  }

  private liftTo = -1;
  private revealK = 0;
  private drawDyn(g: G, s: Sim, x0: number, y0: number, x1: number, y1: number) {
    const L = s.L, t = s.time, inView = (x: number, y: number, pad = 1) => x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad;
    // hazards that move
    for (const hz of L.haz) {
      if (!inView(hz.x, hz.y, hz.w + 2)) continue;
      if (hz.kind === "conveyor") {
        g.save(); g.beginPath(); g.rect(hz.x, hz.y, hz.w, hz.h); g.clip();
        g.strokeStyle = "rgba(255,190,60,0.55)"; g.lineWidth = 0.07;
        const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][hz.dir], off = (t * 1.7) % 0.5;
        const len = hz.dir % 2 ? hz.w : hz.h;
        for (let k = -1; k < len * 2 + 1; k++) {
          const u = k * 0.5 + off;
          const ax = hz.dir % 2 ? hz.x + (dx > 0 ? u : hz.w - u) : hz.x + hz.w / 2, ay = hz.dir % 2 ? hz.y + hz.h / 2 : hz.y + (dy > 0 ? u : hz.h - u);
          g.beginPath(); g.moveTo(ax - dx * 0.12 - dy * 0.25, ay - dy * 0.12 - dx * 0.25); g.lineTo(ax + dx * 0.08, ay + dy * 0.08); g.lineTo(ax - dx * 0.12 + dy * 0.25, ay - dy * 0.12 + dx * 0.25); g.stroke();
        }
        g.restore();
      } else if (hz.kind === "steam" && (hz.on || hz.warn)) {
        const k = hz.on ? 1 : 0.35;
        for (let j = 0; j < 6; j++) { const u = (t * 1.6 + j / 6) % 1; g.fillStyle = `rgba(235,240,245,${(1 - u) * 0.55 * k})`; g.beginPath(); g.arc(hz.x + hz.w / 2 + Math.sin(j * 2.3 + t * 3) * 0.2, hz.y + hz.h / 2 - u * 1.2, (0.25 + u * 0.4) * Math.max(hz.w, hz.h) * 0.6, 0, TAU); g.fill(); }
      } else if (hz.kind === "train" && hz.on) {
        const len = hz.w + 6, u = hz.t, tx = hz.x - 6 + u * (hz.w + 6) * 1;
        g.save(); g.beginPath(); g.rect(hz.x, hz.y - 0.6, hz.w, hz.h + 0.8); g.clip();
        g.fillStyle = "#c8ccd4"; g.fillRect(tx, hz.y - 0.45, 6, hz.h + 0.35);
        g.fillStyle = "#3c6cc8"; g.fillRect(tx, hz.y + hz.h * 0.5 - 0.1, 6, 0.12);
        g.fillStyle = "#1c2430"; for (let k = 0; k < 5; k++) g.fillRect(tx + 0.4 + k * 1.15, hz.y - 0.35, 0.7, 0.3);
        g.restore(); void len;
      } else if (hz.kind === "sparks" && hz.warn && !hz.on) {
        g.fillStyle = `rgba(255,220,90,${0.25 + 0.25 * Math.sin(t * 30)})`; g.fillRect(hz.x, hz.y, hz.w, hz.h);
      } else if (hz.kind === "train" && hz.warn) {
        g.fillStyle = `rgba(255,60,40,${0.12 + 0.12 * Math.sin(t * 14)})`; g.fillRect(hz.x, hz.y - 0.1, hz.w, hz.h + 0.2);
      }
    }
    // keycard doors
    for (const d of L.doors) {
      if (!inView(d.x, d.y)) continue;
      const col = KEY_COL[d.key % KEY_COL.length], k = d.open;
      g.fillStyle = "#2a2c30"; g.fillRect(d.x, d.y, 1, 1);
      g.fillStyle = "#8c9098"; g.fillRect(d.x + 0.02, d.y + 0.05, 0.48 * (1 - k), 0.9); g.fillRect(d.x + 0.5 + 0.48 * k, d.y + 0.05, 0.48 * (1 - k), 0.9);
      g.fillStyle = col; if (k < 0.95) { g.fillRect(d.x + 0.02, d.y + 0.44, 0.48 * (1 - k), 0.12); g.fillRect(d.x + 0.5 + 0.48 * k, d.y + 0.44, 0.48 * (1 - k), 0.12); }
    }
    // the lift
    {
      const lf = L.lift, open = s.open;
      g.fillStyle = "#1c1e22"; g.fillRect(lf.x + 0.08, lf.y + 0.4, 0.84, 0.6);
      const k = this.liftTo >= 0 ? this.liftTo : s.escaping ? 0 : open ? 1 : 0;
      this.liftK += (k - this.liftK) * 0.12;
      const ok = this.liftK;
      if (ok > 0.05) { g.fillStyle = "#ffe8b0"; g.fillRect(lf.x + 0.12, lf.y + 0.44, 0.76, 0.56); }
      g.fillStyle = "#a8adb5"; g.fillRect(lf.x + 0.1, lf.y + 0.42, 0.4 * (1 - ok), 0.58); g.fillRect(lf.x + 0.5 + 0.4 * ok, lf.y + 0.42, 0.4 * (1 - ok), 0.58);
      g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(lf.x + 0.49, lf.y + 0.42, 0.02, 0.58);
      g.fillStyle = open ? "#5aff7a" : "#ff4a3a"; g.fillRect(lf.x + 0.38, lf.y + 0.12, 0.24, 0.12);
      g.strokeStyle = open ? "rgba(90,255,120,0.55)" : "rgba(255,255,255,0.12)"; g.lineWidth = 0.05; g.strokeRect(lf.px + 0.12, lf.py + 0.08, 0.76, 0.76);
    }
    // safe lamps, the fuse box, breakers, beacons
    L.safes.forEach((sf, i) => { if (!inView(sf.x, sf.y)) return; const on = i === s.p.safe; g.fillStyle = "#4a4038"; g.fillRect(sf.x - 0.04, sf.y - 0.5, 0.08, 0.5); g.fillStyle = on ? "#a8ffb0" : "#ffe0a0"; g.beginPath(); g.moveTo(sf.x - 0.2, sf.y - 0.45); g.lineTo(sf.x + 0.2, sf.y - 0.45); g.lineTo(sf.x + 0.12, sf.y - 0.68); g.lineTo(sf.x - 0.12, sf.y - 0.68); g.closePath(); g.fill(); g.fillStyle = "rgba(0,0,0,0.25)"; g.beginPath(); g.ellipse(sf.x, sf.y, 0.18, 0.07, 0, 0, TAU); g.fill(); });
    if (L.box && inView(L.box.x, L.box.y)) { const b = L.box; this.box3(g, b.x - 0.32, b.y - 0.55, 0.64, 0.75, 0.5, "#5a6068", "#3a4048"); g.fillStyle = s.powerOn ? "#5aff7a" : "#ff4a3a"; g.fillRect(b.x - 0.08, b.y - 0.2, 0.16, 0.08); g.fillStyle = "#ffd23a"; g.fillRect(b.x - 0.25, b.y - 0.02, 0.5, 0.06); }
    L.breakers.forEach((b, i) => { if (!inView(b.x, b.y)) return; const done = s.p.breakers[i]; this.box3(g, b.x - 0.3, b.y - 0.5, 0.6, 0.7, 0.45, "#6a5a48", "#4a3e30"); g.fillStyle = done ? "#5aff7a" : "#ff4a3a"; g.fillRect(b.x - 0.05, b.y - (done ? 0.3 : 0.12), 0.1, 0.2); if (s.p.brk === i) { g.strokeStyle = "#ffd23a"; g.lineWidth = 0.06; g.beginPath(); g.arc(b.x, b.y + 0.1, 0.55, -Math.PI / 2, -Math.PI / 2 + TAU * (s.p.brkT / 1.6)); g.stroke(); } });
    L.beacons.forEach((b, i) => { if (!inView(b.x, b.y)) return; const done = i < s.p.beacon, next = i === s.p.beacon; g.fillStyle = "#3a3e44"; g.fillRect(b.x - 0.05, b.y - 0.75, 0.1, 0.75); g.fillStyle = done ? "#5aff7a" : next ? "#ffd23a" : "#8a8a8a"; g.beginPath(); g.arc(b.x, b.y - 0.78, 0.1, 0, TAU); g.fill(); g.fillStyle = "rgba(0,0,0,0.3)"; g.beginPath(); g.ellipse(b.x, b.y, 0.25, 0.09, 0, 0, TAU); g.fill(); g.fillStyle = "#fff"; g.font = "bold 0.3px system-ui,sans-serif"; g.textAlign = "center"; g.fillText(String(i + 1), b.x + 0.28, b.y - 0.4); });
    // pickups
    for (const it of L.items) { if (it.taken || !inView(it.x, it.y)) continue; this.item(g, it, t); }
    // mimics in disguise look like a glimmer (with a faint red pulse that gives them away)
    for (const m of s.ms) if (m.kind === "mimic" && m.state === "disguise" && inView(m.x, m.y) && s.seen[s.tileAt(m.x, m.y)]) this.item(g, { id: -1, kind: "glimmer", x: m.x, y: m.y, idx: 0, taken: false }, t, true);
  }
  private liftK = 0;
  private item(g: G, it: Item, t: number, fake = false) {
    const b = Math.sin(t * 3 + it.x * 2) * 0.05, x = it.x, y = it.y - 0.18 + b;
    g.fillStyle = "rgba(0,0,0,0.25)"; g.beginPath(); g.ellipse(it.x, it.y + 0.12, 0.18, 0.07, 0, 0, TAU); g.fill();
    switch (it.kind) {
      case "glimmer": {
        const c = fake && Math.sin(t * 2.2) > 0.55 ? "#ffb0a0" : "#fff6c0";
        g.fillStyle = c; g.beginPath(); g.moveTo(x, y - 0.24); g.lineTo(x + 0.13, y); g.lineTo(x, y + 0.2); g.lineTo(x - 0.13, y); g.closePath(); g.fill();
        g.fillStyle = "rgba(255,255,255,0.8)"; g.beginPath(); g.moveTo(x, y - 0.24); g.lineTo(x + 0.13, y); g.lineTo(x, y); g.closePath(); g.fill();
        break;
      }
      case "key": { const c = KEY_COL[it.idx % KEY_COL.length]; g.fillStyle = "#f4f4f4"; g.fillRect(x - 0.17, y - 0.11, 0.34, 0.22); g.fillStyle = c; g.fillRect(x - 0.17, y - 0.11, 0.34, 0.08); g.fillStyle = "#d8b030"; g.fillRect(x - 0.12, y + 0.0, 0.08, 0.06); break; }
      case "fuse": g.fillStyle = "#c8ccd4"; g.fillRect(x - 0.15, y - 0.06, 0.06, 0.12); g.fillRect(x + 0.09, y - 0.06, 0.06, 0.12); g.fillStyle = "rgba(140,220,255,0.85)"; g.fillRect(x - 0.09, y - 0.07, 0.18, 0.14); break;
      case "battery": g.fillStyle = "#2a2a2a"; g.fillRect(x - 0.09, y - 0.16, 0.18, 0.3); g.fillStyle = "#5aff8a"; g.fillRect(x - 0.06, y - 0.06, 0.12, 0.17); g.fillStyle = "#d8d8d8"; g.fillRect(x - 0.04, y - 0.2, 0.08, 0.05); break;
      case "heart": g.fillStyle = "#ff4a7a"; g.beginPath(); g.moveTo(x, y + 0.14); g.bezierCurveTo(x - 0.24, y - 0.02, x - 0.12, y - 0.22, x, y - 0.08); g.bezierCurveTo(x + 0.12, y - 0.22, x + 0.24, y - 0.02, x, y + 0.14); g.fill(); break;
      case "flare": g.save(); g.translate(x, y); g.rotate(-0.6); g.fillStyle = "#d83a2a"; g.fillRect(-0.05, -0.18, 0.1, 0.34); g.fillStyle = "#f4e0c0"; g.fillRect(-0.05, -0.22, 0.1, 0.06); g.restore(); break;
      case "token": g.fillStyle = "#ffc84a"; g.beginPath(); g.arc(x, y, 0.11, 0, TAU); g.fill(); g.fillStyle = "#c8902a"; g.beginPath(); g.arc(x, y, 0.06, 0, TAU); g.fill(); break;
    }
  }

  // ---------------------------------------------------------------- Wren and what walks
  /** Wren: an orange raincoat with the hood up, a lantern in one hand */
  wren(g: G, s: Sim | null, x: number, y: number, face: number, t: number, v: number, a: number, echo: boolean) {
    const fx = Math.cos(face), fy = Math.sin(face), ph = t * (v > 3 ? 14 : 10), mv = Math.min(1, v / 2);
    const bob = Math.abs(Math.sin(ph)) * 0.04 * mv;
    g.save(); g.globalAlpha = a;
    const coat = echo ? "#1a2a3a" : "#ff8a1e", coatD = echo ? "#0c1620" : "#d0640e", hood = echo ? "#203448" : "#ff9a30";
    g.fillStyle = "rgba(0,0,0,0.3)"; g.beginPath(); g.ellipse(x, y + 0.02, 0.24, 0.09, 0, 0, TAU); g.fill();
    // boots
    g.fillStyle = echo ? "#0a1018" : "#2a2420";
    const l1 = Math.sin(ph) * 0.08 * mv;
    g.fillRect(x - 0.12, y - 0.1 + l1, 0.09, 0.1); g.fillRect(x + 0.03, y - 0.1 - l1, 0.09, 0.1);
    // coat
    const by = y - 0.12 - bob;
    g.fillStyle = coat; g.beginPath(); g.moveTo(x - 0.2, by); g.lineTo(x + 0.2, by); g.lineTo(x + 0.15, by - 0.36); g.lineTo(x - 0.15, by - 0.36); g.closePath(); g.fill();
    g.fillStyle = coatD; g.beginPath(); g.moveTo(x + 0.05, by); g.lineTo(x + 0.2, by); g.lineTo(x + 0.15, by - 0.36); g.lineTo(x + 0.06, by - 0.36); g.closePath(); g.fill();
    g.fillStyle = echo ? "#0c1620" : "#ffd23a"; g.fillRect(x - 0.015, by - 0.33, 0.03, 0.3);
    // arms; the lantern hand on the side you face
    const side = fx >= 0 ? 1 : -1;
    g.fillStyle = coatD; g.fillRect(x - side * 0.21 - 0.04, by - 0.3, 0.08, 0.22);
    const lx = x + side * 0.22 + fx * 0.05, ly = by - 0.12 + Math.max(0, fy) * 0.05;
    g.fillStyle = coat; g.fillRect(x + side * 0.17 - 0.04, by - 0.3, 0.08, 0.18);
    if (!echo) { g.fillStyle = "#6a4a1e"; g.fillRect(lx - 0.06, ly - 0.02, 0.12, 0.03); g.fillStyle = s && s.p.battery > 0 ? "#fff0b0" : "#5a5040"; g.fillRect(lx - 0.045, ly + 0.01, 0.09, 0.11); g.fillStyle = "#6a4a1e"; g.fillRect(lx - 0.06, ly + 0.11, 0.12, 0.03); }
    // hood and face
    const hy = by - 0.46;
    g.fillStyle = hood; g.beginPath(); g.arc(x, hy, 0.17, 0, TAU); g.fill();
    if (fy > -0.35) {
      g.fillStyle = echo ? "#000" : "#f2cca2"; g.beginPath(); g.ellipse(x + fx * 0.05, hy + 0.03 + fy * 0.02, 0.1, 0.09, 0, 0, TAU); g.fill();
      g.fillStyle = echo ? "#5affff" : "#2a1a12"; g.fillRect(x + fx * 0.07 - 0.05, hy + 0.01, 0.025, 0.035); g.fillRect(x + fx * 0.07 + 0.025, hy + 0.01, 0.025, 0.035);
    } else { g.fillStyle = coatD; g.beginPath(); g.arc(x, hy + 0.02, 0.1, 0, TAU); g.fill(); }
    g.fillStyle = "rgba(255,255,255,0.2)"; g.beginPath(); g.arc(x - 0.06, hy - 0.08, 0.05, 0, TAU); g.fill();
    if (echo) { g.strokeStyle = "rgba(90,255,255,0.6)"; g.lineWidth = 0.025; g.strokeRect(x - 0.2 + Math.sin(t * 40) * 0.03, by - 0.62, 0.4, 0.62); }
    g.restore();
  }
  private mon(g: G, s: Sim, m: Mon, t: number, vis: number) {
    const x = m.x, y = m.y, fx = Math.cos(m.face), ph = m.walkPh * 3.2;
    g.save(); g.globalAlpha = clamp(vis, 0, 1);
    g.fillStyle = "rgba(0,0,0,0.3)"; g.beginPath(); g.ellipse(x, y + 0.02, m.kind === "warden" ? 0.45 : 0.3, m.kind === "warden" ? 0.15 : 0.1, 0, 0, TAU); g.fill();
    switch (m.kind) {
      case "hummer": {
        const j = Math.sin(t * 60) * 0.012;
        const sw = Math.sin(ph) * 0.12;
        g.fillStyle = "#3a3a34";
        g.fillRect(x - 0.1 + j, y - 0.5, 0.07, 0.5); g.fillRect(x + 0.03 + j, y - 0.5, 0.07, 0.5);
        g.fillStyle = "#4a4a42"; g.beginPath(); g.moveTo(x - 0.17 + j, y - 0.45); g.lineTo(x + 0.17 + j, y - 0.45); g.lineTo(x + 0.13 + j, y - 1.2); g.lineTo(x - 0.13 + j, y - 1.2); g.closePath(); g.fill();
        g.strokeStyle = "#3a3a34"; g.lineWidth = 0.06; g.beginPath(); g.moveTo(x - 0.15 + j, y - 1.15); g.lineTo(x - 0.24 + sw, y - 0.42); g.moveTo(x + 0.15 + j, y - 1.15); g.lineTo(x + 0.24 - sw, y - 0.42); g.stroke();
        g.fillStyle = "#2a2a26"; g.fillRect(x - 0.03 + j, y - 1.32, 0.06, 0.14);
        g.fillStyle = "#e8f8c8"; g.fillRect(x - 0.28 + j, y - 1.42, 0.56, 0.1);
        g.fillStyle = "#9aa890"; g.fillRect(x - 0.3 + j, y - 1.43, 0.04, 0.12); g.fillRect(x + 0.26 + j, y - 1.43, 0.04, 0.12);
        break;
      }
      case "grinner": {
        const fr = m.frozen, wob = fr ? 0 : Math.sin(t * 9) * 0.04;
        g.fillStyle = "#0a080c"; g.beginPath(); g.arc(x, y - 0.55 + wob, 0.42, 0, TAU); g.fill();
        if (!fr) for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.sin(t * 3 + k * 1.3) * 0.3, y - 0.2 + Math.cos(t * 2 + k) * 0.08, 0.12, 0, TAU); g.fill(); }
        g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x - 0.14, y - 0.66 + wob, 0.07, 0.05, 0, 0, TAU); g.ellipse(x + 0.14, y - 0.66 + wob, 0.07, 0.05, 0, 0, TAU); g.fill();
        this.grin(g, x, y - 0.47 + wob, 0.26);
        break;
      }
      case "skitter": {
        g.strokeStyle = "#c8beb0"; g.lineWidth = 0.04;
        for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) {
          const a = Math.sin(t * 22 + k * 1.7 + (sd > 0 ? 1.5 : 0)) * 0.12 * Math.min(1, m.v);
          g.beginPath(); g.moveTo(x + sd * 0.12, y - 0.2 + k * 0.06 - 0.06); g.lineTo(x + sd * 0.32, y - 0.32 + k * 0.08 + a); g.lineTo(x + sd * 0.42, y - 0.06 + k * 0.05 + a); g.stroke();
        }
        g.fillStyle = "#e8dfd2"; g.beginPath(); g.ellipse(x, y - 0.18, 0.2, 0.15, 0, 0, TAU); g.fill();
        g.fillStyle = "#d6cbbc"; g.beginPath(); g.ellipse(x + fx * 0.14, y - 0.24, 0.13, 0.1, 0, 0, TAU); g.fill();
        g.strokeStyle = "#5a2a2a"; g.lineWidth = 0.025; g.beginPath(); g.moveTo(x + fx * 0.14 - 0.06, y - 0.2); g.lineTo(x + fx * 0.14 + 0.06, y - 0.2); g.stroke();
        break;
      }
      case "mimic": {
        const b = Math.abs(Math.sin(t * 10)) * 0.08;
        g.fillStyle = "#4a0c14"; g.beginPath(); g.ellipse(x, y - 0.25 - b, 0.32, 0.26 + b * 0.5, 0, 0, TAU); g.fill();
        g.fillStyle = "#1a0306"; g.beginPath(); g.ellipse(x, y - 0.22 - b, 0.22, 0.12 + b, 0, 0, TAU); g.fill();
        g.fillStyle = "#fff4e0"; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(x - 0.2 + k * 0.08, y - 0.3 - b); g.lineTo(x - 0.16 + k * 0.08, y - 0.22 - b); g.lineTo(x - 0.12 + k * 0.08, y - 0.3 - b); g.fill(); }
        g.fillStyle = "#ffd23a"; g.beginPath(); g.arc(x, y - 0.52 - b, 0.06, 0, TAU); g.fill();
        break;
      }
      case "drifter": {
        g.globalAlpha *= 0.65;
        g.fillStyle = "#eef2f8"; g.beginPath(); g.moveTo(x - 0.3, y - 0.1);
        for (let k = 0; k <= 6; k++) g.lineTo(x - 0.3 + k * 0.1, y - 0.1 + Math.sin(t * 6 + k * 1.4) * 0.06);
        g.lineTo(x + 0.26, y - 0.75); g.arc(x, y - 0.75, 0.27, 0, Math.PI, true); g.closePath(); g.fill();
        g.fillStyle = "#1a1c24"; g.beginPath(); g.ellipse(x - 0.1, y - 0.78, 0.05, 0.08, 0, 0, TAU); g.ellipse(x + 0.1, y - 0.78, 0.05, 0.08, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(x, y - 0.58, 0.05, 0.07, 0, 0, TAU); g.fill();
        break;
      }
      case "echo": this.wren(g, null, x, y, m.face, t, m.v, 0.85, true); break;
      case "howler": {
        const rest = m.state === "rest", gal = rest ? 0 : Math.sin(ph * 1.4) * 0.1;
        const dir = fx >= 0 ? 1 : -1;
        g.fillStyle = "#3a3a3e";
        g.fillRect(x - 0.24, y - 0.18, 0.06, 0.18 + gal); g.fillRect(x - 0.1, y - 0.18, 0.06, 0.18 - gal); g.fillRect(x + 0.06, y - 0.18, 0.06, 0.18 + gal); g.fillRect(x + 0.18, y - 0.18, 0.06, 0.18 - gal);
        g.fillStyle = "#4c4c52"; g.beginPath(); g.ellipse(x, y - 0.28 + (rest ? 0.06 : 0), 0.3, 0.13, 0, 0, TAU); g.fill();
        const hx = x + dir * 0.3, hy = y - 0.42 + (rest ? 0.08 : 0);
        g.beginPath(); g.ellipse(hx, hy, 0.13, 0.1, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(hx + dir * 0.08, hy - 0.02); g.lineTo(hx + dir * 0.24, hy + 0.02); g.lineTo(hx + dir * 0.08, hy + 0.07); g.fill();
        g.beginPath(); g.moveTo(hx - dir * 0.04, hy - 0.06); g.lineTo(hx - dir * 0.02, hy - 0.2); g.lineTo(hx + dir * 0.04, hy - 0.07); g.fill();
        g.strokeStyle = "#4c4c52"; g.lineWidth = 0.05; g.beginPath(); g.moveTo(x - dir * 0.28, y - 0.3); g.lineTo(x - dir * 0.42, y - 0.42 + Math.sin(t * 8) * 0.05); g.stroke();
        if (rest) { g.fillStyle = "#e86a7a"; g.fillRect(hx + dir * 0.12, hy + 0.05, 0.04, 0.08); }
        break;
      }
      case "warden": {
        const wind = m.state === "wind", daz = m.state === "dazed", crouch = wind ? 0.12 : 0;
        const sw = Math.sin(ph) * 0.1;
        g.fillStyle = "#1a1e2c"; g.fillRect(x - 0.22, y - 0.55 + crouch, 0.16, 0.55 - crouch); g.fillRect(x + 0.06, y - 0.55 + crouch, 0.16, 0.55 - crouch);
        g.fillStyle = "#2a3248"; g.beginPath(); g.moveTo(x - 0.42, y - 0.5 + crouch); g.lineTo(x + 0.42, y - 0.5 + crouch); g.lineTo(x + 0.48, y - 1.45 + crouch); g.lineTo(x - 0.48, y - 1.45 + crouch); g.closePath(); g.fill();
        g.fillStyle = "#1e2436"; g.fillRect(x - 0.58, y - 1.4 + crouch + sw, 0.14, 0.75); g.fillRect(x + 0.44, y - 1.4 + crouch - sw, 0.14, 0.75);
        g.fillStyle = "#d8c050"; g.fillRect(x - 0.3, y - 1.25 + crouch, 0.14, 0.12);
        g.fillStyle = "#3a3e4a"; g.beginPath(); g.arc(x, y - 1.62 + crouch, 0.22, 0, TAU); g.fill();
        g.fillStyle = "#14182a"; g.fillRect(x - 0.3, y - 1.86 + crouch, 0.6, 0.12); g.fillRect(x - 0.2, y - 1.98 + crouch, 0.4, 0.14);
        g.fillStyle = wind ? "#ff3a2a" : "#ffe8a0"; g.fillRect(x - 0.16, y - 1.66 + crouch, 0.32, 0.07);
        if (daz) { g.fillStyle = "#ffd23a"; for (let k = 0; k < 3; k++) { const a = t * 4 + k * 2.1; g.beginPath(); g.arc(x + Math.cos(a) * 0.32, y - 2.05 + Math.sin(a) * 0.08, 0.05, 0, TAU); g.fill(); } }
        break;
      }
    }
    g.restore();
  }
  private grin(g: G, x: number, y: number, w: number) {
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(x - w, y - 0.03); g.quadraticCurveTo(x, y + w * 0.75, x + w, y - 0.03); g.quadraticCurveTo(x, y + w * 0.25, x - w, y - 0.03); g.fill();
    g.strokeStyle = "#0a080c"; g.lineWidth = 0.015; g.beginPath(); for (let k = 1; k < 7; k++) { const u = -w + (k * 2 * w) / 7; g.moveTo(x + u, y); g.lineTo(x + u, y + w * 0.4 * (1 - Math.abs(u / w))); } g.stroke();
  }
  private watcher(g: G, s: Sim, m: Mon, t: number) {
    const x = m.x, y = m.y - 0.35;
    const shut = m.blindT > 0;
    g.fillStyle = "#2a0a0e"; g.beginPath(); g.ellipse(x, y, 0.3, 0.17, 0, 0, TAU); g.fill();
    if (!shut) {
      g.fillStyle = "#f4ecdc"; g.beginPath(); g.ellipse(x, y, 0.25, 0.13, 0, 0, TAU); g.fill();
      const ix = Math.cos(m.face) * 0.1, iy = Math.max(0, Math.sin(m.face)) * 0.03;
      g.fillStyle = m.sees ? "#ff2a2a" : "#b8322a"; g.beginPath(); g.arc(x + ix, y + iy, 0.09, 0, TAU); g.fill();
      g.fillStyle = "#000"; g.beginPath(); g.arc(x + ix, y + iy, 0.04, 0, TAU); g.fill();
    } else { g.strokeStyle = "#7a2a2a"; g.lineWidth = 0.04; g.beginPath(); g.moveTo(x - 0.25, y); g.quadraticCurveTo(x, y + 0.08, x + 0.25, y); g.stroke(); }
    void t; void s;
  }
  private chargeLine(g: G, s: Sim, m: Mon, t: number) {
    const p = s.p;
    let dx: number, dy: number;
    if (m.state === "wind") { dx = p.x - m.x; dy = p.y - m.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; } else { dx = m.cdx; dy = m.cdy; }
    const L = castRayFn(s, m.x, m.y, dx, dy, 10);
    g.save(); g.strokeStyle = `rgba(255,50,40,${0.35 + 0.25 * Math.sin(t * 20)})`; g.lineWidth = 0.7; g.lineCap = "round";
    g.globalAlpha = m.state === "wind" ? 0.55 : 0.3;
    g.beginPath(); g.moveTo(m.x, m.y - 0.2); g.lineTo(m.x + dx * L, m.y + dy * L - 0.2); g.stroke(); g.restore();
  }
  private peek(g: G, s: Sim, t: number) {
    const pr = s.L.props[s.p.hidden]; if (!pr) return;
    const x = pr.x + 0.5, y = pr.y + pr.h - 0.35;
    g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(x - 0.04, y - 0.18, 0.08, 0.26);
    g.fillStyle = "#fff4d0"; const bl = Math.sin(t * 1.3) > 0.95 ? 0.005 : 0.03;
    g.fillRect(x - 0.03, y - 0.06, 0.022, bl); g.fillRect(x + 0.008, y - 0.06, 0.022, bl);
  }

  // ---------------------------------------------------------------- the dark
  private drawDark(s: Sim, cx: number, cy: number, Z: number, rot: number, o: RenderOpts) {
    const d = this.dg, D = this.dark, p = s.p, L = s.L, Wd = this.Wd;
    const ks = D.width / this.w;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = "source-over";
    d.clearRect(0, 0, D.width, D.height);
    const darkA = o.phase === "title" ? Wd.dark * 0.82 : Wd.dark;
    d.fillStyle = `rgba(2,2,6,${darkA})`; d.fillRect(0, 0, D.width, D.height);
    d.setTransform(ks, 0, 0, ks, 0, 0); d.translate(this.w / 2, this.h / 2); if (rot) d.rotate(rot); d.scale(Z, Z); d.translate(-cx, -cy);
    d.globalCompositeOperation = "destination-out";
    const hw = this.w / 2 / Z + 2, hh = this.h / 2 / Z + 3;
    const view = (x: number, y: number, r: number) => x + r > cx - hw && x - r < cx + hw && y + r > cy - hh && y - r < cy + hh;
    // the lamps
    if (s.powerOn) for (const l of L.lamps) {
      if (!l.on || !view(l.x, l.y, l.r)) continue;
      let k = 0.86;
      if (l.flick > 0 && s.flickOff(l.flick, l.x + l.y)) k = 0.18;
      d.save(); d.beginPath(); d.rect(l.clip[0], l.clip[1], l.clip[2] - l.clip[0], l.clip[3] - l.clip[1]); d.clip();
      const gr = d.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      gr.addColorStop(0, `rgba(0,0,0,${k})`); gr.addColorStop(0.6, `rgba(0,0,0,${k * 0.75})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = gr; d.fillRect(l.clip[0], l.clip[1], l.clip[2] - l.clip[0], l.clip[3] - l.clip[1]);
      d.restore();
    }
    // the lift, safe lamps, sparks, the beacons
    const spot = (x: number, y: number, r: number, k: number) => { if (!view(x, y, r)) return; const gr = d.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${k})`); gr.addColorStop(1, "rgba(0,0,0,0)"); d.fillStyle = gr; d.fillRect(x - r, y - r, r * 2, r * 2); };
    spot(L.lift.px + 0.5, L.lift.py, s.open ? 3 : 1.4, s.open ? 0.85 : 0.5);
    L.safes.forEach((sf, i) => spot(sf.x, sf.y - 0.4, i === p.safe ? 1.9 : 1.3, 0.7));
    for (const hz of L.haz) if ((hz.kind === "sparks" && hz.on) || (hz.kind === "train" && (hz.on || hz.warn))) spot(hz.x + hz.w / 2, hz.y + hz.h / 2, hz.kind === "train" ? Math.max(hz.w, 3) * 0.6 : 1.4, 0.7);
    if (s.def.type === "signal") { const b = L.beacons[p.beacon]; if (b) spot(b.x, b.y - 0.5, 1.3, 0.6); }
    for (const it of L.items) if (!it.taken && (it.kind === "glimmer" || it.kind === "key" || it.kind === "fuse") && this.itemVis.has(it.id)) spot(it.x, it.y, 0.8, 0.45);
    if (s.flareT > 0) spot(p.x, p.y, 8, Math.min(1, s.flareT / 0.35));
    // tiles you haven't seen stay black
    d.globalCompositeOperation = "source-over";
    if (o.phase !== "title" && this.revealK < 0.99) {
      d.fillStyle = `rgba(0,0,0,${1 - this.revealK})`;
      const x0 = Math.max(0, Math.floor(cx - hw)), x1 = Math.min(L.W - 1, Math.ceil(cx + hw)), y0 = Math.max(0, Math.floor(cy - hh)), y1 = Math.min(L.H - 1, Math.ceil(cy + hh));
      d.beginPath();
      for (let y = y0; y <= y1; y++) { let run = -1; for (let x = x0; x <= x1 + 1; x++) { const un = x <= x1 && !s.seen[y * L.W + x]; if (un && run < 0) run = x; if (!un && run >= 0) { d.rect(run - 0.02, y - 0.02, x - run + 0.04, 1.04); run = -1; } } }
      d.fill();
    }
    // your lantern: a glow round you and the cone, traced against the walls
    d.globalCompositeOperation = "destination-out";
    if (p.hidden < 0 && o.phase !== "escaped") {
      const R = s.reach(), on = p.battery > 0, aura = on ? 1.75 : 1.25, n = this.q === "low" ? 28 : 40;
      d.beginPath();
      for (let k = 0; k <= n; k++) { const a = (k / n) * TAU; const r = castRay(p.x, p.y, a, aura, s.opaque); const px = p.x + Math.cos(a) * r, py = p.y + Math.sin(a) * r; if (k) d.lineTo(px, py); else d.moveTo(px, py); }
      const ga = d.createRadialGradient(p.x, p.y, 0, p.x, p.y, aura * 1.05);
      ga.addColorStop(0, "rgba(0,0,0,1)"); ga.addColorStop(0.65, "rgba(0,0,0,0.8)"); ga.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = ga; d.fill();
      if (on) {
        const m = this.q === "low" ? 34 : 56, half = s.coneHalf;
        d.beginPath(); d.moveTo(p.x, p.y);
        for (let k = 0; k <= m; k++) { const a = p.face - half + (2 * half * k) / m; const r = castRay(p.x, p.y, a, R, s.opaque); d.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); }
        d.closePath();
        const flick = p.battery < 0.2 && Math.sin(s.time * 23) * Math.sin(s.time * 7.1) > 0.6 ? 0.55 : 1;
        const gc = d.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
        gc.addColorStop(0, `rgba(0,0,0,${flick})`); gc.addColorStop(0.55, `rgba(0,0,0,${0.9 * flick})`); gc.addColorStop(1, "rgba(0,0,0,0)");
        d.fillStyle = gc; d.fill();
      }
    } else if (p.hidden >= 0) {
      const pr = L.props[p.hidden];
      if (pr) spot(pr.fx, pr.fy - 0.3, 1.6, 0.55);
    }
    d.globalCompositeOperation = "source-over";
  }
  private glows(g: G, s: Sim, t: number, vis: Map<number, number>, x0: number, y0: number, x1: number, y1: number) {
    const p = s.p, L = s.L;
    const glow = (x: number, y: number, r: number, col: string, a: number) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, col + alphaHex(a)); gr.addColorStop(1, col + "00");
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    // the warm wash of your lantern
    if (p.hidden < 0 && p.battery > 0) {
      const R = s.reach(), half = s.coneHalf, n = 20;
      g.beginPath(); g.moveTo(p.x, p.y);
      for (let k = 0; k <= n; k++) { const a = p.face - half + (2 * half * k) / n; const r = castRay(p.x, p.y, a, R, s.opaque); g.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); }
      g.closePath();
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
      gr.addColorStop(0, "rgba(255,190,90,0.22)"); gr.addColorStop(1, "rgba(255,170,70,0)");
      g.fillStyle = gr; g.fill();
      const lx = p.x + Math.cos(p.face) * 0.32, ly = p.y - 0.2 + Math.sin(p.face) * 0.12;
      glow(lx, ly, 0.3, "#ffd890", 0.42);
    }
    // pickups glow (seen from a way off, through the dark)
    this.visT -= 1 / 60;
    if (this.visT <= 0) {
      this.visT = 0.2; this.itemVis.clear();
      for (const it of L.items) if (!it.taken && Math.hypot(it.x - p.x, it.y - p.y) < 10 && (s.seen[s.tileAt(it.x, it.y)] || clearLine(p.x, p.y, it.x, it.y, s.opaque))) this.itemVis.add(it.id);
    }
    for (const it of L.items) {
      if (it.taken || !this.itemVis.has(it.id) || it.x < x0 || it.x > x1 || it.y < y0 || it.y > y1) continue;
      const pulse = 0.7 + 0.3 * Math.sin(t * 4 + it.id);
      glow(it.x, it.y - 0.18, it.kind === "glimmer" ? 0.7 : 0.5, ITEM_COL[it.kind], 0.5 * pulse);
      if (it.kind === "glimmer") { g.fillStyle = `rgba(255,250,220,${0.6 * pulse})`; const sp = (t * 2 + it.id) % 1; g.fillRect(it.x - 0.01 + Math.sin(it.id) * 0.2, it.y - 0.3 - sp * 0.4, 0.04, 0.04); }
    }
    for (const m of s.ms) if (m.kind === "mimic" && m.state === "disguise" && s.seen[s.tileAt(m.x, m.y)]) glow(m.x, m.y - 0.18, 0.7, Math.sin(t * 2.2) > 0.55 ? "#ff8a7a" : "#fff2a8", 0.45);
    // eyes in the dark, and glowing parts of what walks
    for (const m of s.ms) {
      const v = vis.get(m.i) ?? 0;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      const inSight = d < 11 && clearLine(p.x, p.y, m.x, m.y, s.opaque);
      if (m.kind === "watcher") {
        if (!s.seen[s.tileAt(m.x, m.y + 0.2)] || m.blindT > 0) continue;
        // its gaze: a cone you can see
        g.save(); g.globalAlpha = m.sees ? 0.32 : 0.14;
        const half = 0.42, R = 7.5 * s.def.sight + 1;
        g.beginPath(); g.moveTo(m.x, m.y);
        for (let k = 0; k <= 16; k++) { const a = m.face - half + (2 * half * k) / 16; const r = castRay(m.x, m.y + 0.1, a, R, s.opaque); g.lineTo(m.x + Math.cos(a) * r, m.y + 0.1 + Math.sin(a) * r); }
        g.closePath(); const gr = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, R); gr.addColorStop(0, "rgba(255,40,30,0.9)"); gr.addColorStop(1, "rgba(255,40,30,0)"); g.fillStyle = gr; g.fill(); g.restore();
        glow(m.x, m.y - 0.35, 0.45, "#ff3a2a", 0.5);
        continue;
      }
      const dark = 1 - v;
      if (m.kind === "mimic" && m.state === "disguise") continue;
      const eyes = inSight ? dark * 0.9 + v * 0.35 : 0;
      switch (m.kind) {
        case "hummer": if (inSight || v > 0.1) { const f = 0.7 + 0.3 * Math.sin(t * 50); glow(m.x, m.y - 1.37, 0.6, "#e8ffc0", Math.max(eyes, v * 0.5) * f); if (dark > 0.3 && inSight) { g.fillStyle = `rgba(232,248,200,${dark * f})`; g.fillRect(m.x - 0.28, m.y - 1.42, 0.56, 0.1); } } break;
        case "grinner": if (eyes > 0.05 && dark > 0.2) { g.save(); g.globalAlpha = eyes; g.fillStyle = "#fff"; g.beginPath(); g.ellipse(m.x - 0.14, m.y - 0.66, 0.07, 0.05, 0, 0, TAU); g.ellipse(m.x + 0.14, m.y - 0.66, 0.07, 0.05, 0, 0, TAU); g.fill(); this.grin(g, m.x, m.y - 0.47, 0.26); g.restore(); } break;
        case "howler": if (eyes > 0.05) { const dir = Math.cos(m.face) >= 0 ? 1 : -1; glow(m.x + dir * 0.33, m.y - 0.45, 0.22, "#ff2a1a", eyes); } break;
        case "warden": if (inSight || v > 0.1) glow(m.x, m.y - 1.63, 0.6, m.state === "wind" ? "#ff3a2a" : "#ffe8a0", Math.max(eyes, 0.4)); break;
        case "mimic": if (eyes > 0.05) glow(m.x, m.y - 0.52, 0.3, "#ffd23a", eyes); break;
        case "drifter": if (d < 8) glow(m.x, m.y - 0.6, 0.9, "#d8e8ff", 0.18 + 0.1 * Math.sin(t * 3)); break;
        case "echo": if (d < 10) glow(m.x, m.y - 0.4, 0.5, "#5affff", 0.2); break;
        default: break;
      }
    }
    // sparks, the train's lights, the lift
    for (const hz of L.haz) {
      if (hz.kind === "sparks" && hz.on) for (let k = 0; k < 4; k++) { const u = Math.random(); g.strokeStyle = "rgba(170,220,255,0.9)"; g.lineWidth = 0.035; g.beginPath(); g.moveTo(hz.x + u * hz.w, hz.y + hz.h / 2); g.lineTo(hz.x + u * hz.w + (Math.random() - 0.5) * 0.5, hz.y + hz.h / 2 + (Math.random() - 0.5) * 0.6); g.lineTo(hz.x + Math.random() * hz.w, hz.y + Math.random() * hz.h); g.stroke(); }
      if (hz.kind === "sparks" && hz.on) glow(hz.x + hz.w / 2, hz.y + hz.h / 2, 1.0, "#9ad8ff", 0.5);
      if (hz.kind === "train" && hz.warn) { const b = Math.sin(t * 14) > 0 ? 0.8 : 0.2; glow(hz.x, hz.y + hz.h / 2, 0.5, "#ffd23a", b); glow(hz.x + hz.w, hz.y + hz.h / 2, 0.5, "#ffd23a", 1 - b); }
      if (hz.kind === "train" && hz.on) { const tx = hz.x - 6 + hz.t * (hz.w + 6) + 6; glow(tx, hz.y + hz.h / 2, 1.4, "#fff4c0", 0.55); }
    }
    glow(L.lift.x + 0.5, L.lift.y + 0.18, s.open ? 0.6 : 0.35, s.open ? "#5aff7a" : "#ff4a3a", 0.7);
    if (s.open && !s.escaping) glow(L.lift.px + 0.5, L.lift.py + 0.3, 1.2, "#ffe8b0", 0.25 + 0.1 * Math.sin(t * 3));
    if (s.def.type === "signal") { const b = L.beacons[p.beacon]; if (b) { const u = (t % 1.4) / 1.4; g.strokeStyle = `rgba(255,210,60,${1 - u})`; g.lineWidth = 0.06; g.beginPath(); g.arc(b.x, b.y - 0.78, 0.2 + u * 1.2, 0, TAU); g.stroke(); } }
  }
  private drawMotes(g: G, dt: number, t: number) {
    const W = this.Wd, kind = W.motes, w = this.w, h = this.h;
    const col = kind === "snow" ? "255,255,255" : kind === "spores" ? "190,255,150" : kind === "sparks" ? "255,190,90" : kind === "static" ? "200,220,255" : kind === "bubbles" ? "190,240,255" : kind === "steam" ? "235,240,245" : "255,240,200";
    g.globalCompositeOperation = "lighter";
    for (const m of this.motes) {
      const sp = kind === "snow" ? 0.03 : kind === "steam" ? -0.012 : kind === "bubbles" ? -0.02 : 0.004;
      m.y += sp * m.v * dt * 3; m.x += Math.sin(t * 0.6 + m.p) * 0.0008;
      if (m.y > 1.05) m.y = -0.05; if (m.y < -0.05) m.y = 1.05; if (m.x > 1.02) m.x = -0.02; if (m.x < -0.02) m.x = 1.02;
      const a = kind === "static" ? (Math.sin(t * 20 + m.p * 9) > 0.7 ? 0.35 : 0) : kind === "steam" ? 0.05 : 0.12 + 0.1 * m.z;
      if (a <= 0) continue;
      g.fillStyle = `rgba(${col},${a})`;
      const r = kind === "steam" ? 22 + m.z * 30 : kind === "bubbles" ? 2 + m.z * 2 : 1 + m.z * 1.6;
      if (kind === "bubbles") { g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = 1; g.beginPath(); g.arc(m.x * w, m.y * h, r, 0, TAU); g.stroke(); }
      else { g.beginPath(); g.arc(m.x * w, m.y * h, r, 0, TAU); g.fill(); }
    }
    g.globalCompositeOperation = "source-over";
  }
  private makeVig() {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(128, 128, 60, 128, 128, 182);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.6)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return c;
  }
  dispose() { this.canvas.remove(); this.chunks.clear(); }
}

const alphaHex = (a: number) => Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, "0");
function castRayFn(s: Sim, x: number, y: number, dx: number, dy: number, maxD: number) {
  const solid = (tx: number, ty: number) => { const i = ty * s.W + tx; return tx < 0 || ty < 0 || tx >= s.W || ty >= s.H || s.L.t[i] === WALL || s.L.t[i] === WATER || s.L.block[i] > 0 || (s.L.t[i] === DOOR && !s.L.doors.some((d) => d.y * s.W + d.x === i && d.open > 0.6)); };
  return castRay(x, y, Math.atan2(dy, dx), maxD, solid);
}

/** the map: rooms you've seen, you, the lift once you've seen it (or it's open), what the stage wants you to reach */
export function drawMap(g: CanvasRenderingContext2D, s: Sim, w: number, h: number, wantK: { x: number; y: number } | null) {
  const L = s.L, W = L.W, H = L.H, k = Math.min(w / W, h / H), ox = (w - W * k) / 2, oy = (h - H * k) / 2;
  g.clearRect(0, 0, w, h);
  const wc = WORLDS[s.def.w];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!s.seen[i]) continue;
    const t = L.t[i];
    g.fillStyle = t === WALL ? "rgba(255,255,255,0.75)" : t === WATER ? "rgba(70,150,200,0.6)" : t === DOOR ? KEY_COL[(L.doors.find((d) => d.y * W + d.x === i)?.key ?? 0) % KEY_COL.length] : L.block[i] ? "rgba(255,255,255,0.25)" : t === FLOOR ? mix(wc.floorCol[0], "#000000", 0.35) : "#000";
    g.fillRect(ox + x * k, oy + y * k, k + 0.4, k + 0.4);
  }
  const lf = L.lift;
  if (s.seen[lf.y * W + lf.x] || s.seen[lf.py * W + lf.px] || s.open) { g.fillStyle = s.open ? "#5aff7a" : "#ff4a3a"; g.fillRect(ox + lf.x * k - k * 0.5, oy + lf.y * k - k * 0.3, k * 2, k * 1.6); }
  if (wantK) { g.strokeStyle = "#ffd23a"; g.lineWidth = 1.5; g.beginPath(); g.arc(ox + wantK.x * k, oy + wantK.y * k, Math.max(3, k * 1.2), 0, TAU); g.stroke(); }
  for (const it of L.items) if (!it.taken && (it.kind === "glimmer" || it.kind === "key" || it.kind === "fuse") && s.seen[s.tileAt(it.x, it.y)]) { g.fillStyle = ITEM_COL[it.kind]; g.fillRect(ox + it.x * k - 1.5, oy + it.y * k - 1.5, 3, 3); }
  const p = s.p;
  g.save(); g.translate(ox + p.x * k, oy + p.y * k); g.rotate(p.face);
  g.fillStyle = "#ff8a1e"; g.beginPath(); g.moveTo(5, 0); g.lineTo(-3.5, -3.5); g.lineTo(-2, 0); g.lineTo(-3.5, 3.5); g.closePath(); g.fill(); g.restore();
}
