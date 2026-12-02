// Cubecake Merge — the planner: asks the worker to calibrate each stage's sugar budget a stage ahead, and keeps the
// answers. If workers aren't available it calibrates on the main thread (one quick run) when the stage starts.
import { stagePlan } from "./stages";
import { calibrate, type Calibrated } from "./sim";

export class Planner {
  private worker: Worker | null = null;
  private cache = new Map<number, Calibrated>();
  private waiting = new Map<number, ((c: Calibrated) => void)[]>();
  private asked = new Set<number>();
  private id = 1;
  constructor() {
    try {
      this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent<{ n: number; c?: Calibrated; error?: string }>) => {
        const d = e.data;
        if (d.error || !d.c) { this.asked.delete(d.n); return; }
        this.done(d.n, d.c);
      };
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; };
    } catch { this.worker = null; }
  }
  private done(n: number, c: Calibrated) {
    this.cache.set(n, c);
    const w = this.waiting.get(n); this.waiting.delete(n);
    w?.forEach((f) => f(c));
    if (this.cache.size > 30) { const first = this.cache.keys().next().value; if (first !== undefined) this.cache.delete(first); }
  }
  /** start working on a stage (no waiting) */
  ask(n: number) {
    if (this.cache.has(n) || this.asked.has(n) || !this.worker) return;
    this.asked.add(n);
    this.worker.postMessage({ id: this.id++, n });
  }
  /** the stage's calibrated budget (waits for the worker up to `wait` ms, then works it out here) */
  async plan(n: number, wait = 2500): Promise<Calibrated> {
    let c = this.cache.get(n);
    if (!c && this.worker) {
      this.ask(n);
      c = await new Promise<Calibrated | undefined>((res) => {
        const t = setTimeout(() => res(undefined), wait);
        const list = this.waiting.get(n) ?? [];
        list.push((v) => { clearTimeout(t); res(v); });
        this.waiting.set(n, list);
      });
    }
    if (!c) { c = calibrate(stagePlan(n), 1); this.cache.set(n, c); }
    return c;
  }
  dispose() { this.worker?.terminate(); this.worker = null; this.waiting.clear(); }
}
