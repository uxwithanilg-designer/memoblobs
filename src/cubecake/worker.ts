// Cubecake Merge planner worker: replays upcoming stages with the auto-player off the main thread and sends back their
// calibrated sugar budgets (see sim.ts). It never imports the planner that starts it.
import { stagePlan } from "./stages";
import { calibrate } from "./sim";

type Msg = { id: number; n: number };

self.onmessage = (m: MessageEvent<Msg>) => {
  const d = m.data;
  try {
    const c = calibrate(stagePlan(d.n));
    (self as unknown as Worker).postMessage({ id: d.id, n: d.n, c });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id: d.id, n: d.n, error: String(e) });
  }
};
