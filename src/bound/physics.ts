// Blockbound — how Kubo moves, in one place: the game, the bots and the course builder all read these numbers, so a
// course is only ever built from jumps the real physics can make. Units are blocks (1 block = 1 m) and seconds.
// Kubo runs at 6 m/s, jumps 1.48 blocks high (one block up with room to spare, never two), falls a little faster than
// he rises (it feels snappier) and gets a small push in the stick's direction when he leaves the ground, so a jump from
// standing still still carries. `canJump()` works out that jump along the line between two platforms and says if it
// lands; the builder asks it with a safety margin that shrinks as the stages get harder.

export const STEP = 1 / 120;
export const RUN = 6.0;
export const ACC_G = 48, DEC_G = 60, ACC_A = 34;
export const ACC_ICE = 7, DEC_ICE = 2.2;
export const JUMP_V = 8.6, G_UP = 25, G_DOWN = 32, MAX_FALL = 28;
export const BOUNCE_V = 14.2;
export const COYOTE = 0.11, BUFFER = 0.14;
/** Kubo's half-width and height (an axis-aligned box) */
export const R = 0.3, HGT = 0.86;
export const BELT = 2.2;
/** how high a jump goes, and how long it takes to come back down to `dh` (relative to the take-off height) */
export const APEX = (JUMP_V * JUMP_V) / (2 * G_UP);
export const BOUNCE_APEX = (BOUNCE_V * BOUNCE_V) / (2 * G_UP);

/** time in the air until the feet come back down to `dh` (descending), for a launch speed `v`; -1 if it never gets that high */
export function airTime(dh: number, v = JUMP_V): number {
  const up = v / G_UP, apex = (v * v) / (2 * G_UP);
  if (dh > apex - 0.04) return -1;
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
 * Can Kubo jump a gap? He takes off with his centre `lead` past the near edge (R − lead is how far inside the edge he
 * jumps from; R − 0.02 = right at the edge) and the far platform starts `gap` blocks away, `dh` higher. His box first
 * overlaps it after his centre has travelled `edge`; he must get there before his feet come back down through its top
 * (on the way up he must already be above it, or he bumps its side). With air control he can always slow down, so
 * flying too far is never the problem: it lands iff `edge` ≤ speed × airTime(dh).
 */
export function canJump(gap: number, dh: number, speed = RUN, lead = R - 0.02, v = JUMP_V): boolean {
  const t = airTime(dh, v);
  if (t < 0) return false;
  const edge = gap - lead - R;
  if (edge <= 0) return dh <= (v * v) / (2 * G_UP) - 0.25;
  return edge <= speed * t;
}
/** the longest gap to a platform `dh` higher that canJump() allows */
export function maxGap(dh: number, speed = RUN, lead = R - 0.02, v = JUMP_V): number {
  const t = airTime(dh, v);
  return t < 0 ? -1 : speed * t + lead + R;
}

/** the design margin for a stage difficulty d (0..1): how much of Kubo's real speed a jump may need, and how far inside
 *  the edge he may jump from. Early stages ask for ~78% of a perfect jump, the hardest ~93%. */
export function designSpeed(d: number) { return RUN * (0.78 + 0.15 * Math.min(1, Math.max(0, d))); }
export function designLead(d: number) { return R - 0.02 - 0.32 * (1 - Math.min(1, Math.max(0, d))); }
