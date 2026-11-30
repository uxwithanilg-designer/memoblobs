// Web Worker: the computer player's decisions (see brain.ts).
import { run, type Ask } from "./brain";

self.onmessage = (m: MessageEvent<{ id: number; ask: Ask }>) => {
  try { postMessage({ id: m.data.id, res: run(m.data.ask) }); }
  catch (e) { postMessage({ id: m.data.id, error: String(e) }); }
};
