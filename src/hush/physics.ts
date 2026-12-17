// Hushwater — how you move, in one place: the game, the bots and the level builder all read these numbers, so a level
// is only ever built from jumps the real physics can make. Units are metres and seconds; the still water is at y = 0
// (a flood raises it), the pool floor 2.4 m under it. You walk at 4.4 m/s and sprint at 6.4 (while your stamina
// lasts); a jump rises 1.1 m and falls a little faster than it rises. In the water you swim slowly with your eyes
// just over the surface, and climb out onto anything whose top is low enough (or up a pool ladder).

export const STEP = 1 / 120;
export const WALK = 4.4, SPRINT = 6.4, SWIM = 1.9, SWIM_FAST = 2.6;
export const ACC_G = 40, DEC_G = 52, ACC_A = 16;
export const JUMP_V = 6.0, G_UP = 16, G_DOWN = 21, MAX_FALL = 22;
export const BOARD_V = 7.6;
export const COYOTE = 0.12, BUFFER = 0.15;
/** your radius and height, eye height over your feet */
export const R = 0.3, HGT = 1.75, EYE = 1.6;
/** the pool floor (under still water), and where your feet hang while you swim (eyes just over the surface) */
export const FLOOR = -2.4, SWIM_FEET = -1.42;
/** the highest platform top (over the water) you can climb onto straight from the water, and how close you must be */
export const CLIMB_H = 0.95, CLIMB_R = 0.8, CLIMB_T = 0.55, LADDER_T = 1.1;
/** stamina: seconds of sprint, regen per second after a short rest */
export const STAMINA = 3.2, STAM_REGEN = 0.9, STAM_WAIT = 0.6;

/** how high a jump goes */
export const APEX = (JUMP_V * JUMP_V) / (2 * G_UP);

/** time in the air until the feet come back down to `dh` (relative to the take-off), for a launch speed `v`; -1 if it never gets that high */
export function airTime(dh: number, v = JUMP_V): number {
  const up = v / G_UP, apex = (v * v) / (2 * G_UP);
  if (dh > apex - 0.05) return -1;
  return up + Math.sqrt((2 * (apex - dh)) / G_DOWN);
}
/** where the feet are `t` seconds after a jump (launch speed v) */
export function jumpY(t: number, v = JUMP_V): number {
  const up = v / G_UP;
  if (t <= up) return v * t - 0.5 * G_UP * t * t;
  const apex = (v * v) / (2 * G_UP), f = t - up;
  return apex - 0.5 * G_DOWN * f * f;
}
/**
 * Can you jump a gap (edge to edge) to a platform `dh` higher, running at `speed`, taking off `lead` past the near edge
 * (R − lead = how far inside the edge you jump from)? You land iff your body reaches the far edge before your feet
 * come back down through its top.
 */
export function canJump(gap: number, dh: number, speed = WALK, lead = R - 0.02, v = JUMP_V): boolean {
  const t = airTime(dh, v);
  if (t < 0) return false;
  const edge = gap - lead - R;
  if (edge <= 0) return dh <= (v * v) / (2 * G_UP) - 0.3;
  return edge <= speed * t;
}
/** the longest gap to a platform `dh` higher that canJump() allows */
export function maxGap(dh: number, speed = WALK, lead = R - 0.02, v = JUMP_V): number {
  const t = airTime(dh, v);
  return t < 0 ? -1 : speed * t + lead + R;
}
/** the design margin for a stage difficulty d (0..1): how much of your real speed a jump may need, and how far inside
 *  the edge you may jump from. Early stages ask for ~70% of a perfect walking jump, the hardest ~90% of a sprint. */
export function designSpeed(d: number, sprint: boolean) { const k = 0.7 + 0.2 * Math.min(1, Math.max(0, d)); return (sprint ? SPRINT : WALK) * k; }
export function designLead(d: number) { return R - 0.02 - 0.34 * (1 - Math.min(1, Math.max(0, d))); }
