// Sugarfall — the planner: asks the worker for each round's calibrated move count a round ahead, and keeps the
// answers. If workers aren't available it calibrates on the main thread (one quick run) when the round starts.
import { stagePlan, roundPlan, type RoundPlan } from "./stages";
import { calibrate, type Calibrated } from "./sim";

export class Planner {
  private worker: Worker | null = null;
  private cache = new Map<string, Calibrated>();
  private waiting = new Map<string, ((c: Calibrated) => void)[]>();
  private asked = new Set<string>();
  private id = 1;
  constructor() {
    try {
      this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent<{ n: number; r: number; moves?: number; needs?: number[]; error?: string }>) => {
        const d = e.data, key = `${d.n}:${d.r}`;
        if (d.error || d.moves === undefined || !d.needs) { this.asked.delete(key); return; }
        this.done(key, { moves: d.moves, needs: d.needs });
      };
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; };
    } catch { this.worker = null; }
  }
  private done(key: string, c: Calibrated) {
    this.cache.set(key, c);
    const w = this.waiting.get(key); this.waiting.delete(key);
    w?.forEach((f) => f(c));
    if (this.cache.size > 40) { const first = this.cache.keys().next().value; if (first) this.cache.delete(first); }
  }
  /** start working on a round (no waiting) */
  ask(n: number, r: number) {
    const key = `${n}:${r}`;
    if (this.cache.has(key) || this.asked.has(key) || !this.worker) return;
    this.asked.add(key);
    this.worker.postMessage({ id: this.id++, n, r });
  }
  /** the round's plan with its calibrated moves (waits for the worker up to `wait` ms, then works it out here) */
  async plan(n: number, r: number, wait = 2600): Promise<RoundPlan> {
    const rp = roundPlan(stagePlan(n), r);
    const key = `${n}:${r}`;
    let c = this.cache.get(key);
    if (!c && this.worker) {
      this.ask(n, r);
      c = await new Promise<Calibrated | undefined>((res) => {
        const t = setTimeout(() => res(undefined), wait);
        const list = this.waiting.get(key) ?? [];
        list.push((v) => { clearTimeout(t); res(v); });
        this.waiting.set(key, list);
      });
    }
    if (!c) { c = calibrate(rp, 1); this.cache.set(key, c); }
    rp.moves = c.moves;
    rp.goals.forEach((g, i) => { if (c.needs[i] !== undefined) g.need = c.needs[i]; });
    return rp;
  }
  dispose() { this.worker?.terminate(); this.worker = null; this.waiting.clear(); }
}
