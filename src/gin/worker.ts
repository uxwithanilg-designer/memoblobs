// Web Worker: the computer player's decisions (decide.ts; started by brain.ts, which it must not import).
import { run, type Ask } from "./decide";

self.onmessage = (m: MessageEvent<{ id: number; ask: Ask }>) => {
  try { postMessage({ id: m.data.id, res: run(m.data.ask) }); }
  catch (e) { postMessage({ id: m.data.id, error: String(e) }); }
};
