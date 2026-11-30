// Blade Harvest rules. Fruits and vegetables are tossed up from below the screen; swipe to slice them before they fall
// back down. Every stage is a WAVE SCRIPT (which item, when, from where, how fast) built from the stage number, and a
// goal: slice N items, slice N of one kind, or reach a score. Slicing a thorn bomb ends the try, and so does letting so
// many fall that the goal can't be reached any more (`misses` = how many the goal can spare). Specials: FROST (slows time), GOLD pumpkin (several slices),
// FRENZY basket (a burst of fruit).
//
// The world: x across (about −5…5 on a phone), y up, items fly in the z = 0 plane under gravity G. Positions are exact
// functions of time (no physics drift), so the scene, the fairness check and the test bot agree.

export const ITEMS = [
  // fruits
  { id: "apple", r: 0.42, pts: 10 }, { id: "orange", r: 0.44, pts: 10 }, { id: "lemon", r: 0.38, pts: 10 }, { id: "watermelon", r: 0.62, pts: 15 },
  { id: "banana", r: 0.46, pts: 10 }, { id: "strawberry", r: 0.36, pts: 10 }, { id: "pineapple", r: 0.55, pts: 15 }, { id: "kiwi", r: 0.36, pts: 10 },
  { id: "peach", r: 0.42, pts: 10 }, { id: "plum", r: 0.36, pts: 10 }, { id: "mango", r: 0.44, pts: 12 }, { id: "coconut", r: 0.48, pts: 12 },
  // vegetables
  { id: "carrot", r: 0.42, pts: 10 }, { id: "tomato", r: 0.4, pts: 10 }, { id: "eggplant", r: 0.48, pts: 12 }, { id: "cucumber", r: 0.46, pts: 10 },
  { id: "corn", r: 0.48, pts: 12 }, { id: "pepper", r: 0.42, pts: 10 }, { id: "broccoli", r: 0.46, pts: 12 }, { id: "onion", r: 0.4, pts: 10 },
  { id: "pumpkin", r: 0.6, pts: 15 }, { id: "beet", r: 0.4, pts: 10 },
] as const;
export type ItemId = (typeof ITEMS)[number]["id"];
export type Kind = ItemId | "bomb" | "frost" | "gold" | "frenzy";
/** everything is drawn (and hit) this much bigger than the base sizes above: big, juicy produce */
export const SCALE = 1.4;
export const BOMB_R = 0.42 * SCALE;
export const radiusOf = (k: Kind) => SCALE * (k === "bomb" ? 0.42 : k === "frost" ? 0.42 : k === "gold" ? 0.66 : k === "frenzy" ? 0.55 : ITEMS.find((i) => i.id === k)!.r);
export const pointsOf = (k: Kind) => (k === "bomb" ? 0 : k === "frost" || k === "frenzy" ? 25 : k === "gold" ? 10 : ITEMS.find((i) => i.id === k)!.pts);
export const isFood = (k: Kind) => k !== "bomb";

export interface Throw { t: number; kind: Kind; x: number; vx: number; vy: number; spin: number; y0: number }
export type Goal = { k: "slice"; n: number } | { k: "kind"; kind: ItemId; n: number } | { k: "score"; n: number };
export interface Wave { throws: Throw[]; g: number; misses: number; goal: Goal; length: number; halfW: number }

/** where a throw is at time t (null before launch) */
export function posAt(th: Throw, g: number, t: number, out = { x: 0, y: 0 }) {
  const d = t - th.t;
  out.x = th.x + th.vx * d; out.y = th.y0 + th.vy * d - 0.5 * g * d * d;
  return out;
}
/** when the throw falls back below y */
export function fallTime(th: Throw, g: number, y: number) {
  // y0 + vy d − ½ g d² = y → d = (vy + √(vy² + 2 g (y0 − y))) / g
  return th.t + (th.vy + Math.sqrt(th.vy * th.vy + 2 * g * (th.y0 - y))) / g;
}
/** distance from point p to segment a–b */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const u = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return Math.hypot(px - (ax + dx * u), py - (ay + dy * u));
}

/**
 * The fairness check: every food item must have a moment (≥ 0.22 s, while it's in the upper part of the screen) when
 * no bomb is within reach of a short swipe through it. Returns the foods that fail (the builder drops the bombs that
 * crowd them).
 */
export function crowded(w: Wave, screenTop: number): { food: number; bombs: number[] }[] {
  const out: { food: number; bombs: number[] }[] = [];
  const p = { x: 0, y: 0 }, q = { x: 0, y: 0 };
  w.throws.forEach((f, fi) => {
    if (!isFood(f.kind)) return;
    const end = fallTime(f, w.g, -screenTop * 0.6);
    let clear = 0, best = 0;
    const near = new Set<number>();
    for (let t = f.t + 0.15; t < end; t += 0.05) {
      posAt(f, w.g, t, p);
      if (p.y < -screenTop * 0.55) { clear = 0; continue; }
      let ok = true;
      w.throws.forEach((b, bi) => {
        if (b.kind !== "bomb" || t < b.t) return;
        posAt(b, w.g, t, q);
        if (Math.hypot(p.x - q.x, p.y - q.y) < radiusOf(f.kind) + BOMB_R + 0.55) { ok = false; near.add(bi); }
      });
      clear = ok ? clear + 0.05 : 0;
      best = Math.max(best, clear);
    }
    if (best < 0.22) out.push({ food: fi, bombs: [...near] });
  });
  return out;
}
