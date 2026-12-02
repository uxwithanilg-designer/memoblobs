// Sugarfall planner worker: replays upcoming rounds with the auto-player off the main thread and sends back their
// move counts (see sim.ts). It never imports the planner that starts it.
import { stagePlan, roundPlan } from "./stages";
import { calibrate } from "./sim";

type Msg = { id: number; n: number; r: number };

self.onmessage = (m: MessageEvent<Msg>) => {
  const d = m.data;
  try {
    const c = calibrate(roundPlan(stagePlan(d.n), d.r));
    (self as unknown as Worker).postMessage({ id: d.id, n: d.n, r: d.r, moves: c.moves, needs: c.needs });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id: d.id, n: d.n, r: d.r, error: String(e) });
  }
};
