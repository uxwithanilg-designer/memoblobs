// What the computer (or the hint helper) does now — pure code, shared by the Web Worker (worker.ts) and the
// main-thread fallback in brain.ts. It must never import brain.ts: the worker would then bundle the code that
// creates it (a worker that references itself hangs the production build).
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
