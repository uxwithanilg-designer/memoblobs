// Valet Vendetta: the solid world, flat on the ground (x, z). Everything a car can hit is a box (buildings, walls,
// parked cars, containers, hedges) or a circle (lamp posts, trees, hydrants, bollards), kept in a grid of 8 m cells so
// a car only tests what's near it. Boxes are turned by an angle; cars collide with them as turned boxes too (separating
// axes), and get pushed out along the shallowest side with a contact normal and depth. Tall things also block the
// searchlights' and guards' line of sight. No three.js and no allocation per frame.

export const enum SolidKind { Box = 0, Circle = 1 }
export interface Solid {
  kind: SolidKind; x: number; z: number;
  /** boxes: half width (across), half length (along), and the cos / sin of the turn; circles: radius */
  hw: number; hl: number; c: number; s: number; r: number;
  /** blocks line of sight */
  tall: boolean;
  /** 0 wall / building, 1 parked car, 2 prop (lamp, tree, sign), 3 low fence or hedge, 4 water / drop (no sight block) */
  tag: number;
  /** a pointer back to whatever this is (a parked car index, a prop index), -1 for none */
  ref: number;
  /** solids can be switched off (a smashed cone, a moved car) */
  on: boolean;
}
export interface Contact { nx: number; nz: number; depth: number; solid: number }

/** a turned box's forward (along its length) and right (across) axes for angle a: forward = (sin a, cos a) */
export function boxAxes(a: number) { return { c: Math.cos(a), s: Math.sin(a) }; }

export class World {
  solids: Solid[] = [];
  readonly cell = 8;
  private gx = 0; private gz = 0; private ox = 0; private oz = 0;
  private grid: number[][] = [];
  private stamp: Uint32Array = new Uint32Array(0); private mark = 1;
  private near: number[] = [];

  addBox(x: number, z: number, hw: number, hl: number, a: number, tall: boolean, tag = 0, ref = -1): number {
    this.solids.push({ kind: SolidKind.Box, x, z, hw, hl, c: Math.cos(a), s: Math.sin(a), r: Math.hypot(hw, hl), tall, tag, ref, on: true });
    return this.solids.length - 1;
  }
  addCircle(x: number, z: number, r: number, tall: boolean, tag = 2, ref = -1): number {
    this.solids.push({ kind: SolidKind.Circle, x, z, hw: r, hl: r, c: 1, s: 0, r, tall, tag, ref, on: true });
    return this.solids.length - 1;
  }
  /** call once after adding everything: buckets the solids into the grid */
  build(x0: number, z0: number, x1: number, z1: number) {
    this.ox = x0; this.oz = z0;
    this.gx = Math.ceil((x1 - x0) / this.cell) + 1; this.gz = Math.ceil((z1 - z0) / this.cell) + 1;
    this.grid = Array.from({ length: this.gx * this.gz }, () => []);
    this.solids.forEach((s, i) => this.insert(i, s));
    this.stamp = new Uint32Array(this.solids.length + 64);
  }
  private insert(i: number, s: Solid) {
    const r = s.r, a0 = this.cx(s.x - r), a1 = this.cx(s.x + r), b0 = this.cz(s.z - r), b1 = this.cz(s.z + r);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) this.grid[b * this.gx + a].push(i);
  }
  private cx(x: number) { return Math.max(0, Math.min(this.gx - 1, Math.floor((x - this.ox) / this.cell))); }
  private cz(z: number) { return Math.max(0, Math.min(this.gz - 1, Math.floor((z - this.oz) / this.cell))); }
  /** indices of the solids whose cells touch the square around (x, z); reuses one array */
  query(x: number, z: number, r: number): number[] {
    const out = this.near; out.length = 0;
    if (!this.grid.length) {
      // before build(): look at everything (only used while the city is being laid out)
      for (let i = 0; i < this.solids.length; i++) { const o = this.solids[i], m = r + o.r; if (Math.abs(o.x - x) < m && Math.abs(o.z - z) < m) out.push(i); }
      return out;
    }
    this.mark++; if (this.mark > 4e9) { this.mark = 1; this.stamp.fill(0); }
    const a0 = this.cx(x - r), a1 = this.cx(x + r), b0 = this.cz(z - r), b1 = this.cz(z + r);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const cell = this.grid[b * this.gx + a];
      for (let k = 0; k < cell.length; k++) { const i = cell[k]; if (this.stamp[i] !== this.mark) { this.stamp[i] = this.mark; out.push(i); } }
    }
    return out;
  }

  /**
   * a turned box (a car: centre, cos/sin of its heading, half width, half length) against the world: the deepest
   * contact, or false. `skipTag` ignores one kind (-1 none).
   */
  hitBox(x: number, z: number, c: number, s: number, hw: number, hl: number, out: Contact, skipTag = -1): boolean {
    const ids = this.query(x, z, hl + 1);
    let best = 0, found = false;
    for (let k = 0; k < ids.length; k++) {
      const o = this.solids[ids[k]]; if (!o.on || o.tag === skipTag) continue;
      const dx = x - o.x, dz = z - o.z, reach = hl + hw + o.r;
      if (dx * dx + dz * dz > reach * reach) continue;
      if (o.kind === SolidKind.Box ? boxBox(x, z, c, s, hw, hl, o.x, o.z, o.c, o.s, o.hw, o.hl, TMP) : boxCircle(x, z, c, s, hw, hl, o.x, o.z, o.r, TMP)) {
        if (TMP.depth > best) { best = TMP.depth; out.nx = TMP.nx; out.nz = TMP.nz; out.depth = TMP.depth; out.solid = ids[k]; found = true; }
      }
    }
    return found;
  }
  /** a circle (someone on foot) against the world */
  hitCircle(x: number, z: number, r: number, out: Contact): boolean {
    const ids = this.query(x, z, r + 1);
    let best = 0, found = false;
    for (let k = 0; k < ids.length; k++) {
      const o = this.solids[ids[k]]; if (!o.on) continue;
      let ok = false;
      if (o.kind === SolidKind.Circle) {
        const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = r + o.r;
        if (d < m) { ok = true; TMP.nx = d > 1e-4 ? dx / d : 1; TMP.nz = d > 1e-4 ? dz / d : 0; TMP.depth = m - d; }
      } else ok = boxCircle(o.x, o.z, o.c, o.s, o.hw, o.hl, x, z, r, TMP) && ((TMP.nx = -TMP.nx), (TMP.nz = -TMP.nz), true);
      if (ok && TMP.depth > best) { best = TMP.depth; out.nx = TMP.nx; out.nz = TMP.nz; out.depth = TMP.depth; out.solid = ids[k]; found = true; }
    }
    return found;
  }
  /** is the point inside anything solid (used to place things) */
  blocked(x: number, z: number, r = 0.5): boolean { return this.hitCircle(x, z, r, SCRATCH); }
  /** can a searchlight at A see B? Steps along the line testing tall solids */
  sight(ax: number, az: number, bx: number, bz: number): boolean {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), n = Math.ceil(len / 1.2);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = ax + dx * t, z = az + dz * t;
      const ids = this.query(x, z, 0.1);
      for (let k = 0; k < ids.length; k++) {
        const o = this.solids[ids[k]]; if (!o.on || !o.tall) continue;
        if (o.kind === SolidKind.Circle) { if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r * 0.8) return false; }
        else { const lx = (x - o.x) * o.c - (z - o.z) * o.s, lz = (x - o.x) * o.s + (z - o.z) * o.c; if (Math.abs(lx) < o.hw && Math.abs(lz) < o.hl) return false; }
      }
    }
    return true;
  }
  /** the first solid hit along a ray (for the car AI's feelers): the distance or `max` */
  ray(ax: number, az: number, dx: number, dz: number, max: number, skipTag = -1): number {
    for (let t = 0.8; t < max; t += 0.8) {
      const x = ax + dx * t, z = az + dz * t, ids = this.query(x, z, 0.1);
      for (let k = 0; k < ids.length; k++) {
        const o = this.solids[ids[k]]; if (!o.on || o.tag === skipTag || o.tag === 4) continue;
        if (o.kind === SolidKind.Circle) { if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r) return t; }
        else { const lx = (x - o.x) * o.c - (z - o.z) * o.s, lz = (x - o.x) * o.s + (z - o.z) * o.c; if (Math.abs(lx) < o.hw && Math.abs(lz) < o.hl) return t; }
      }
    }
    return max;
  }
}

const TMP: Contact = { nx: 0, nz: 0, depth: 0, solid: -1 };
const SCRATCH: Contact = { nx: 0, nz: 0, depth: 0, solid: -1 };

/**
 * separating axes for two turned boxes. Box axes for angle a: forward f = (s, c) (sin, cos), right r = (c, -s).
 * The normal returned points from B to A (the way to push A out).
 */
export function boxBox(ax: number, az: number, ac: number, as: number, ahw: number, ahl: number, bx: number, bz: number, bc: number, bs: number, bhw: number, bhl: number, out: Contact): boolean {
  const dx = ax - bx, dz = az - bz;
  // the four axes: A forward, A right, B forward, B right
  let best = 1e9, nx = 0, nz = 0;
  for (let k = 0; k < 4; k++) {
    let ux: number, uz: number;
    if (k === 0) { ux = as; uz = ac; } else if (k === 1) { ux = ac; uz = -as; } else if (k === 2) { ux = bs; uz = bc; } else { ux = bc; uz = -bs; }
    const pa = ahl * Math.abs(as * ux + ac * uz) + ahw * Math.abs(ac * ux - as * uz);
    const pb = bhl * Math.abs(bs * ux + bc * uz) + bhw * Math.abs(bc * ux - bs * uz);
    const d = dx * ux + dz * uz, o = pa + pb - Math.abs(d);
    if (o <= 0) return false;
    if (o < best) { best = o; const sg = d < 0 ? -1 : 1; nx = ux * sg; nz = uz * sg; }
  }
  out.nx = nx; out.nz = nz; out.depth = best; return true;
}
/** a turned box (A) against a circle: the normal points from the circle to the box */
export function boxCircle(ax: number, az: number, ac: number, as: number, ahw: number, ahl: number, cx: number, cz: number, r: number, out: Contact): boolean {
  const dx = cx - ax, dz = cz - az;
  // the circle centre in the box's frame: along = forward (s, c), across = right (c, -s)
  const lf = dx * as + dz * ac, lr = dx * ac - dz * as;
  const qf = Math.max(-ahl, Math.min(ahl, lf)), qr = Math.max(-ahw, Math.min(ahw, lr));
  const ex = lf - qf, er = lr - qr, d2 = ex * ex + er * er;
  if (d2 > r * r) return false;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2), wf = -ex / d, wr = -er / d;
    out.nx = wf * as + wr * ac; out.nz = wf * ac - wr * as; out.depth = r - d; return true;
  }
  // centre inside the box: push out along the nearest side
  const pf = ahl - Math.abs(lf), pr = ahw - Math.abs(lr);
  if (pf < pr) { const sg = lf > 0 ? -1 : 1; out.nx = as * sg; out.nz = ac * sg; out.depth = pf + r; }
  else { const sg = lr > 0 ? -1 : 1; out.nx = ac * sg; out.nz = -as * sg; out.depth = pr + r; }
  return true;
}
/** is point (x, z) inside the turned box? (with a margin, negative to shrink) */
export function inBox(x: number, z: number, bx: number, bz: number, bc: number, bs: number, hw: number, hl: number, m = 0): boolean {
  const dx = x - bx, dz = z - bz, lf = dx * bs + dz * bc, lr = dx * bc - dz * bs;
  return Math.abs(lf) <= hl + m && Math.abs(lr) <= hw + m;
}
