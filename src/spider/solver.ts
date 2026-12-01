// A Spider solver: best-first search over positions, scored by what a good player values — completed runs, cards
// turned up, cards joined in same-suit order, empty columns — with a small cost per move so it prefers short
// solutions, never visiting a position twice. It knows the whole deal (it checks that a deal CAN be won), so the game
// only offers deals it has solved: every level and every "winnable deal" is proven winnable.
import { canDeal, dealRow, isWon, move, moves, rankOf, suitOf, type Game } from "./rules";

export type Step = { kind: "move"; from: number; idx: number; to: number } | { kind: "deal" };
export interface Solution { steps: Step[]; nodes: number }

export function key(g: Game): string {
  const parts: string[] = [];
  // cards by suit and rank only (the two decks' copies are alike); hidden cards count too, in order
  for (const c of g.cols) {
    let s = "";
    for (const x of c.down) s += String.fromCharCode(48 + (x & 63));
    s += "|";
    for (const x of c.up) s += String.fromCharCode(48 + (x & 63));
    parts.push(s);
  }
  if (!g.stock.length) parts.sort(); // with the stock gone the columns are interchangeable
  return g.stock.length + "|" + parts.join(",");
}

/** how promising a position is (higher is better) */
export const W = { down: 32, same: 14, off: 4, brk: 6, king: 8, empty: 45, stock: 7, cost: 0, run: 0 };
export function evaluate(g: Game): number {
  let v = g.done.length * 1000 - g.stock.length * W.stock;
  let empties = 0;
  for (const c of g.cols) {
    v -= c.down.length * W.down;
    if (!c.up.length && !c.down.length) { empties++; continue; }
    const up = c.up;
    if (W.run) {
      // long same-suit runs are worth more than the sum of their links
      let len = 1;
      for (let i = 1; i <= up.length; i++) {
        if (i < up.length && suitOf(up[i - 1]) === suitOf(up[i]) && rankOf(up[i - 1]) === rankOf(up[i]) + 1) len++;
        else { if (len > 1) v += W.run * len * len; len = 1; }
      }
    }
    for (let i = 1; i < up.length; i++) {
      const a = up[i - 1], b = up[i];
      if (rankOf(a) === rankOf(b) + 1) v += suitOf(a) === suitOf(b) ? W.same : W.off;
      else v -= W.brk; // a break inside the face-up cards
    }
    // a King at the bottom of a column (on the table) is ideal
    if (!c.down.length && up.length && rankOf(up[0]) === 13) v += W.king;
  }
  v += empties * W.empty;
  return v;
}

class Heap {
  private a: number[] = [];
  constructor(private pri: Float64Array) {}
  get size() { return this.a.length; }
  push(i: number) {
    const a = this.a, p = this.pri;
    a.push(i);
    let k = a.length - 1;
    while (k > 0) { const up = (k - 1) >> 1; if (p[a[up]] >= p[a[k]]) break; [a[up], a[k]] = [a[k], a[up]]; k = up; }
  }
  pop(): number {
    const a = this.a, p = this.pri;
    const top = a[0], last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < a.length && p[a[l]] > p[a[m]]) m = l;
        if (r < a.length && p[a[r]] > p[a[m]]) m = r;
        if (m === k) break;
        [a[m], a[k]] = [a[k], a[m]]; k = m;
      }
    }
    return top;
  }
}

/** solve from this position, looking at most at `limit` positions */
export function solve(g0: Game, limit = 60000, moveCost = W.cost): Solution | null {
  const games: Game[] = [g0];
  const parent: number[] = [-1];
  const via: (Step | null)[] = [null];
  const depth: number[] = [0];
  const pri = new Float64Array(limit + 64);
  pri[0] = evaluate(g0);
  const heap = new Heap(pri);
  heap.push(0);
  const seen = new Set<string>([key(g0)]);
  while (heap.size) {
    const i = heap.pop();
    const g = games[i];
    const steps: Step[] = moves(g).map((m) => ({ kind: "move" as const, from: m.from, idx: m.idx, to: m.to }));
    if (canDeal(g)) steps.push({ kind: "deal" });
    for (const st of steps) {
      const next = st.kind === "deal" ? dealRow(g).game : move(g, st.from, st.idx, st.to).game;
      if (isWon(next)) {
        const path: Step[] = [st];
        for (let k = i; k > 0; k = parent[k]) path.push(via[k]!);
        path.reverse();
        return { steps: path, nodes: games.length };
      }
      const k = key(next);
      if (seen.has(k)) continue;
      seen.add(k);
      if (games.length >= limit) return null;
      const n = games.length;
      games.push(next); parent.push(i); via.push(st); depth.push(depth[i] + 1);
      pri[n] = evaluate(next) - moveCost * depth[n] + n * 1e-7;
      heap.push(n);
    }
    games[i] = g; // (kept for the path's sake: positions are small)
  }
  return null;
}

/** replay a solution from the deal and check every step is legal and it ends in a win */
export function verify(g0: Game, steps: readonly Step[]): boolean {
  let g = g0;
  try {
    for (const st of steps) g = st.kind === "deal" ? dealRow(g).game : move(g, st.from, st.idx, st.to).game;
  } catch { return false; }
  return isWon(g);
}

/** a solution as a short string: "D" for a deal, three characters (from, start index, to) for a move */
export function encodeSteps(steps: readonly Step[]): string {
  return steps.map((s) => (s.kind === "deal" ? "D" : `${s.from}${String.fromCharCode(48 + s.idx)}${s.to}`)).join("");
}
export function decodeSteps(p: string): Step[] {
  const out: Step[] = [];
  for (let i = 0; i < p.length;) {
    if (p[i] === "D") { out.push({ kind: "deal" }); i++; continue; }
    out.push({ kind: "move", from: Number(p[i]), idx: p.charCodeAt(i + 1) - 48, to: Number(p[i + 2]) });
    i += 3;
  }
  return out;
}
