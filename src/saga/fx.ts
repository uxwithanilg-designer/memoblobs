// Pixel Snake Saga — effects: pixel particles (sparks, crumbs, confetti, embers, the land's weather), floating text,
// and shock rings. One fixed pool each; nothing is allocated while playing.
export interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; size: number; grav: number; drag: number; on: boolean; glow: boolean }
export interface Floater { x: number; y: number; text: string; col: string; t: number; big: boolean; on: boolean }
export interface Shock { x: number; y: number; r: number; max: number; t: number; col: string; on: boolean }

export class Fx {
  parts: Part[] = [];
  floats: Floater[] = [];
  shocks: Shock[] = [];
  private pi = 0; private fi = 0; private si = 0;
  constructor(max = 900) {
    for (let i = 0; i < max; i++) this.parts.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, col: "#fff", size: 1, grav: 0, drag: 0, on: false, glow: false });
    for (let i = 0; i < 24; i++) this.floats.push({ x: 0, y: 0, text: "", col: "#fff", t: 0, big: false, on: false });
    for (let i = 0; i < 16; i++) this.shocks.push({ x: 0, y: 0, r: 0, max: 40, t: 0, col: "#fff", on: false });
  }
  spark(x: number, y: number, vx: number, vy: number, life: number, col: string, size = 1, grav = 0, drag = 0.9, glow = false) {
    const p = this.parts[this.pi]; this.pi = (this.pi + 1) % this.parts.length;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.col = col; p.size = size; p.grav = grav; p.drag = drag; p.on = true; p.glow = glow;
  }
  burst(x: number, y: number, n: number, cols: readonly string[], speed: number, life = 0.6, size = 1, grav = 0, glow = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.75);
      this.spark(x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.6 + Math.random() * 0.6), cols[i % cols.length], size + (Math.random() < 0.3 ? 1 : 0), grav, 0.9, glow);
    }
  }
  text(x: number, y: number, text: string, col: string, big = false) {
    const f = this.floats[this.fi]; this.fi = (this.fi + 1) % this.floats.length;
    f.x = x; f.y = y; f.text = text; f.col = col; f.t = 0; f.big = big; f.on = true;
  }
  ring(x: number, y: number, max: number, col: string) {
    const s = this.shocks[this.si]; this.si = (this.si + 1) % this.shocks.length;
    s.x = x; s.y = y; s.r = 2; s.max = max; s.t = 0; s.col = col; s.on = true;
  }
  update(dt: number) {
    for (const p of this.parts) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      p.vy += p.grav * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (const f of this.floats) { if (!f.on) continue; f.t += dt; f.y -= dt * (f.big ? 22 : 30); if (f.t > (f.big ? 1.6 : 1.0)) f.on = false; }
    for (const s of this.shocks) { if (!s.on) continue; s.t += dt; s.r += (s.max - s.r) * Math.min(1, dt * 7); if (s.t > 0.5) s.on = false; }
  }
  clear() { for (const p of this.parts) p.on = false; for (const f of this.floats) f.on = false; for (const s of this.shocks) s.on = false; }
}
