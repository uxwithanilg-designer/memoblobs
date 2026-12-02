// Finley's Reef Rescue worker: builds the next rooms' pin tanks off the main thread (a hard tank can take a second
// of solving), so the swim to the next room never stutters.
import { makeTank, type GenOpt } from "./pins";

type Msg = { id: number; o: GenOpt };

self.onmessage = (m: MessageEvent<Msg>) => {
  const d = m.data;
  try {
    (self as unknown as Worker).postMessage({ id: d.id, tank: makeTank(d.o) });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id: d.id, error: String(e) });
  }
};
