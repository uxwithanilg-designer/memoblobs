// Pin tanks for the rooms ahead: a worker builds them while you solve the room you're in, and they're remembered (a
// retried room reuses its tank). If one isn't ready in time — or workers aren't available — it's built right here.
import { makeTank, type GenOpt, type Tank } from "./pins";

let worker: Worker | null = null, broken = false, nextId = 0;
const ready = new Map<string, Tank>();
const asked = new Map<number, string>();
const key = (o: GenOpt) => `${o.seed}:${o.d.toFixed(4)}:${o.goal}`;
function keep(k: string, t: Tank) { ready.delete(k); ready.set(k, t); if (ready.size > 24) ready.delete(ready.keys().next().value as string); }

export function prefetchTank(o: GenOpt) {
  const k = key(o);
  if (broken || ready.has(k) || [...asked.values()].includes(k)) return;
  try {
    if (!worker) {
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (m: MessageEvent<{ id: number; tank?: Tank; error?: string }>) => {
        const k2 = asked.get(m.data.id);
        if (!k2) return;
        asked.delete(m.data.id);
        if (m.data.tank) keep(k2, m.data.tank);
      };
      worker.onerror = () => { broken = true; worker?.terminate(); worker = null; asked.clear(); };
    }
    const id = ++nextId;
    asked.set(id, k);
    worker.postMessage({ id, o });
  } catch { broken = true; }
}

/** is this tank already built (so making its room now costs no solving)? */
export const hasTank = (o: GenOpt) => ready.has(key(o));

export function takeTank(o: GenOpt): Tank {
  const k = key(o);
  const t = ready.get(k) ?? makeTank(o);
  keep(k, t);
  return t;
}
