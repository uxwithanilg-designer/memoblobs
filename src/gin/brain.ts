// The computer player's thinking runs in a Web Worker (a Hard turn weighs every discard against dozens of possible
// hands), with the same code on the main thread as a fallback, so the table never stutters while it thinks.
import { chooseDraw, chooseOffer, choosePlay, hintFor, type Hint, type Level, type Play } from "./ai";
import { rng, type Side } from "./cards";
import type { HandState, Rules } from "./rules";

export type Ask =
  | { kind: "offer" | "draw"; rules: Rules; hand: HandState; me: Side; level: Level; seed: number }
  | { kind: "play"; rules: Rules; hand: HandState; me: Side; level: Level; seed: number }
  | { kind: "hint"; rules: Rules; hand: HandState; me: Side; level: Level; seed: number };
export type Answer = { take?: boolean; draw?: "pile" | "stock"; play?: Play; hint?: Hint | null };

export function run(a: Ask): Answer {
  const rand = rng(a.seed);
  if (a.kind === "offer") return { take: chooseOffer(a.hand, a.me, a.level, rand) };
  if (a.kind === "draw") return { draw: chooseDraw(a.hand, a.me, a.level, rand) };
  if (a.kind === "play") return { play: choosePlay(a.rules, a.hand, a.me, a.level, rand) };
  return { hint: hintFor(a.rules, a.hand, a.me) };
}

let worker: Worker | null = null, broken = false, nextId = 0;
const waits = new Map<number, { ok: (r: Answer) => void; fail: (e: Error) => void }>();

function viaWorker(a: Ask): Promise<Answer> {
  return new Promise((ok, fail) => {
    try {
      if (!worker) {
        worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = (m: MessageEvent<{ id: number; res?: Answer; error?: string }>) => {
          const w = waits.get(m.data.id);
          if (!w) return;
          waits.delete(m.data.id);
          if (m.data.error || !m.data.res) w.fail(new Error(m.data.error ?? "worker")); else w.ok(m.data.res);
        };
        worker.onerror = () => { broken = true; for (const w of waits.values()) w.fail(new Error("worker")); waits.clear(); worker = null; };
      }
      const id = ++nextId;
      waits.set(id, { ok, fail });
      worker.postMessage({ id, ask: a });
    } catch (e) { broken = true; fail(e as Error); }
  });
}

const onMain = async (a: Ask) => { await new Promise((r) => setTimeout(r, 0)); return run(a); };

/** ask the computer (or the hint helper) what to do */
export function think(a: Ask): Promise<Answer> {
  if (broken) return onMain(a);
  // a worker that is slow to start (or stuck) never holds the table up: after a few seconds, think here instead
  let timer: ReturnType<typeof setTimeout> | null = null;
  const late = new Promise<Answer>((ok) => { timer = setTimeout(() => ok(onMain(a)), 4500); });
  return Promise.race([viaWorker(a).catch(() => onMain(a)), late]).finally(() => { if (timer) clearTimeout(timer); });
}
export function stopThinking() { try { worker?.terminate(); } catch { /* gone */ } worker = null; for (const w of waits.values()) w.fail(new Error("stopped")); waits.clear(); }
