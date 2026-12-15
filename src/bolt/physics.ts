// Featherbolt Wars physics: the forts, the birds and the Snatchers live on one upright plane (x along the valley, y
// up), so towers stack, topple and tumble like real ones while the game draws them in full 3D.
//  - bodies are boxes (blocks, planks, pillars, crates, the boss's hulls) or circles (birds, Snatchers, boulders,
//    balloons, wheels); static (the ground, rock ledges), dynamic, or kinematic (balloons, airships and bosses that
//    move on their own and push everything in their way);
//  - contacts: box–box by reference-face clipping (two points with feature ids, so each point's force carries over
//    from step to step and stacks stand still), circle–box and circle–circle with one point. Contacts are found a
//    little before bodies touch (more for fast bodies), so a bird can't pass through a plank between two steps;
//  - the solver is the "soft step" of modern Box2D: each step is cut into sub-steps; every sub-step adds gravity,
//    re-applies last sub-step's forces (warm start), solves the contacts as soft springs that push overlaps apart,
//    moves the bodies, then a "relax" pass takes the extra push speed back out. Heavy loads on light planks stay
//    steady and a fort stands still until something hits it;
//  - every new hard contact reports its impact (the impulse needed to stop the two bodies coming together) to both
//    bodies, which the game turns into damage: glass shatters, wood splinters, stone cracks, metal dents;
//  - explosions push and damage everything in their radius, falling off with distance;
//  - a body that has rested for a moment sleeps (costs nothing) until something moving touches it or a neighbour
//    breaks; a sorted sweep along x finds the pairs that might touch.
// Units: metres, seconds; the plane's "depth" is 1 m, so a body's mass is its area times its density.
// Nothing is allocated while stepping: bodies, contacts and pair records come from pools built once.

export const BOX = 0, CIRCLE = 1;
export const DYNAMIC = 0, STATIC = 1, KINEMATIC = 2;
export const GRAVITY = -10;
/** solver settings: sub-steps per step, relax passes, contact stiffness (Hz) and damping, the fastest an overlap is
 *  pushed out, the look-ahead distance for contacts (resting and the most for fast bodies), and sleeping */
export const TUNE = { sub: 3, relax: 1, hertz: 40, zeta: 10, push: 3, margin: 0.02, ahead: 0.35, sleep: true };
const SLEEP_V = 0.05, SLEEP_W = 0.06, SLEEP_T = 0.5;
/** an approach slower than this (m/s) hurts nothing: resting, rolling and settling */
const HURT_V = 1.8;
/** bounce only above this approach speed */
const BOUNCE_V = 1.2;
const MAX_BODIES = 600, MAX_ARB = 3000;

export class Body {
  id = 0; on = false; shape = BOX; type = DYNAMIC;
  hw = 0.5; hh = 0.5; r = 0.5; bound = 0.7;
  x = 0; y = 0; a = 0; c = 1; s = 0; vx = 0; vy = 0; w = 0;
  m = 1; invM = 1; I = 1; invI = 1; fric = 0.6; rest = 0.1;
  /** angular and linear damping per second (circles roll to a stop) */
  adamp = 0.05; ldamp = 0.02;
  asleep = false; sleepT = 0;
  minx = 0; maxx = 0; miny = 0; maxy = 0;
  /** collision group: bodies in the same non-zero group never touch (a bird and its split twins) */
  group = 0;
  /** ignore this body entirely (pickups that only the game tests against) */
  ghost = false;
  /** game data: material, role, hit points, an index into the game's own arrays */
  mat = 0; role = 0; hp = 1; maxHp = 1; ref = -1;
  /** the hardest impact since the game last cleared it and the body that dealt it (−1: none) */
  hit = 0; hitBy = -1; hitV = 0;
  /** kinematic bodies: where they should be at the end of the step (the game moves the target) */
  kx = 0; ky = 0; ka = 0;
  /** touched by an awake dynamic body this step (balloons, triggers) */
  touched = false;
  /** gravity scale (0 for floaty things) */
  grav = 1;
  /** solver scratch: movement and turn since the step began */
  dpx = 0; dpy = 0; dc = 1; ds = 0;
  /** solver scratch: the inverse masses the solver uses this step (0 for static, kinematic and sleeping bodies) */
  sm = 0; si = 0;
}

class Contact {
  x = 0; y = 0; nx = 0; ny = 0; sep = 0;
  r1x = 0; r1y = 0; r2x = 0; r2y = 0;
  pn = 0; pt = 0; maxPn = 0; mn = 0; mt = 0; adj = 0; vrel = 0; feat = 0;
}
class Arbiter {
  a = 0; b = 0; n = 0; stamp = 0; fric = 0.5; rest = 0; stiff = false;
  c0 = new Contact(); c1 = new Contact();
}

// box-box clipping scratch (two incident points and two clip outputs, feature ids packed as 4 small numbers)
const cvX = [0.5, 0.5], cvY = [0.5, 0.5], cvF = [0, 0];
const o1X = [0.5, 0.5], o1Y = [0.5, 0.5], o1F = [0, 0];
const o2X = [0.5, 0.5], o2Y = [0.5, 0.5], o2F = [0, 0];
const NC = { n: 0 };
const outX = [0.5, 0.5], outY = [0.5, 0.5], outS = [0.5, 0.5], outF = [0, 0];
let outNx = 0, outNy = 0;
/** the look-ahead distance for the pair being tested */
let MG = 0;
// feature id: inEdge1 | outEdge1 << 4 | inEdge2 << 8 | outEdge2 << 12
const F_IN1 = 0, F_OUT1 = 4, F_IN2 = 8, F_OUT2 = 12;
const setF = (f: number, sh: number, e: number) => (f & ~(15 << sh)) | (e << sh);
const flipF = (f: number) => (((f >> F_IN2) & 15) << F_IN1) | (((f >> F_OUT2) & 15) << F_OUT1) | (((f >> F_IN1) & 15) << F_IN2) | (((f >> F_OUT1) & 15) << F_OUT2);

function clip(inX: number[], inY: number[], inF: number[], oX: number[], oY: number[], oF: number[], nx: number, ny: number, off: number, edge: number) {
  let n = 0;
  const d0 = nx * inX[0] + ny * inY[0] - off, d1 = nx * inX[1] + ny * inY[1] - off;
  if (d0 <= 0) { oX[n] = inX[0]; oY[n] = inY[0]; oF[n] = inF[0]; n++; }
  if (d1 <= 0) { oX[n] = inX[1]; oY[n] = inY[1]; oF[n] = inF[1]; n++; }
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    oX[n] = inX[0] + t * (inX[1] - inX[0]); oY[n] = inY[0] + t * (inY[1] - inY[0]);
    if (d0 > 0) { let f = inF[0]; f = setF(f, F_IN1, edge); f = setF(f, F_IN2, 0); oF[n] = f; }
    else { let f = inF[1]; f = setF(f, F_OUT1, edge); f = setF(f, F_OUT2, 0); oF[n] = f; }
    n++;
  }
  return n;
}
/** the incident box's edge most anti-parallel to the reference normal (world space) */
function incident(hx: number, hy: number, px: number, py: number, c: number, s: number, nx: number, ny: number) {
  const lx = -(c * nx + s * ny), ly = -(-s * nx + c * ny);
  if (Math.abs(lx) > Math.abs(ly)) {
    if (lx > 0) { cvX[0] = hx; cvY[0] = -hy; cvF[0] = (3 << F_IN2) | (4 << F_OUT2); cvX[1] = hx; cvY[1] = hy; cvF[1] = (4 << F_IN2) | (1 << F_OUT2); }
    else { cvX[0] = -hx; cvY[0] = hy; cvF[0] = (1 << F_IN2) | (2 << F_OUT2); cvX[1] = -hx; cvY[1] = -hy; cvF[1] = (2 << F_IN2) | (3 << F_OUT2); }
  } else {
    if (ly > 0) { cvX[0] = hx; cvY[0] = hy; cvF[0] = (4 << F_IN2) | (1 << F_OUT2); cvX[1] = -hx; cvY[1] = hy; cvF[1] = (1 << F_IN2) | (2 << F_OUT2); }
    else { cvX[0] = -hx; cvY[0] = -hy; cvF[0] = (2 << F_IN2) | (3 << F_OUT2); cvX[1] = hx; cvY[1] = -hy; cvF[1] = (3 << F_IN2) | (4 << F_OUT2); }
  }
  for (let i = 0; i < 2; i++) { const x = cvX[i], y = cvY[i]; cvX[i] = px + c * x - s * y; cvY[i] = py + s * x + c * y; }
}
/** box A against box B: fills out* with up to two contacts, the normal points from A to B */
function boxBox(A: Body, B: Body) {
  NC.n = 0;
  const hax = A.hw, hay = A.hh, hbx = B.hw, hby = B.hh;
  const dpx = B.x - A.x, dpy = B.y - A.y;
  const dax = A.c * dpx + A.s * dpy, day = -A.s * dpx + A.c * dpy;
  const dbx = B.c * dpx + B.s * dpy, dby = -B.s * dpx + B.c * dpy;
  // C = RotA^T RotB: col1 = (c11, c21), col2 = (-c21, c11)
  const c11 = A.c * B.c + A.s * B.s, c21 = -A.s * B.c + A.c * B.s;
  const a11 = Math.abs(c11), a12 = Math.abs(c21), a21 = Math.abs(c21), a22 = Math.abs(c11);
  const faX = Math.abs(dax) - hax - (a11 * hbx + a12 * hby), faY = Math.abs(day) - hay - (a21 * hbx + a22 * hby);
  if (faX > MG || faY > MG) return;
  const fbX = Math.abs(dbx) - (a11 * hax + a21 * hay) - hbx, fbY = Math.abs(dby) - (a12 * hax + a22 * hay) - hby;
  if (fbX > MG || fbY > MG) return;
  let axis = 0, sep = faX, nx = dax > 0 ? A.c : -A.c, ny = dax > 0 ? A.s : -A.s;
  const rt = 0.95, at = 0.01;
  if (faY > rt * sep + at * hay) { axis = 1; sep = faY; nx = day > 0 ? -A.s : A.s; ny = day > 0 ? A.c : -A.c; }
  if (fbX > rt * sep + at * hbx) { axis = 2; sep = fbX; nx = dbx > 0 ? B.c : -B.c; ny = dbx > 0 ? B.s : -B.s; }
  if (fbY > rt * sep + at * hby) { axis = 3; sep = fbY; nx = dby > 0 ? -B.s : B.s; ny = dby > 0 ? B.c : -B.c; }
  let fnx: number, fny: number, front: number, snx: number, sny: number, neg: number, pos: number, negE: number, posE: number;
  if (axis === 0) {
    fnx = nx; fny = ny; front = A.x * fnx + A.y * fny + hax; snx = -A.s; sny = A.c; const side = A.x * snx + A.y * sny;
    neg = -side + hay; pos = side + hay; negE = 3; posE = 1; incident(hbx, hby, B.x, B.y, B.c, B.s, fnx, fny);
  } else if (axis === 1) {
    fnx = nx; fny = ny; front = A.x * fnx + A.y * fny + hay; snx = A.c; sny = A.s; const side = A.x * snx + A.y * sny;
    neg = -side + hax; pos = side + hax; negE = 2; posE = 4; incident(hbx, hby, B.x, B.y, B.c, B.s, fnx, fny);
  } else if (axis === 2) {
    fnx = -nx; fny = -ny; front = B.x * fnx + B.y * fny + hbx; snx = -B.s; sny = B.c; const side = B.x * snx + B.y * sny;
    neg = -side + hby; pos = side + hby; negE = 3; posE = 1; incident(hax, hay, A.x, A.y, A.c, A.s, fnx, fny);
  } else {
    fnx = -nx; fny = -ny; front = B.x * fnx + B.y * fny + hby; snx = B.c; sny = B.s; const side = B.x * snx + B.y * sny;
    neg = -side + hbx; pos = side + hbx; negE = 2; posE = 4; incident(hax, hay, A.x, A.y, A.c, A.s, fnx, fny);
  }
  if (clip(cvX, cvY, cvF, o1X, o1Y, o1F, -snx, -sny, neg, negE) < 2) return;
  if (clip(o1X, o1Y, o1F, o2X, o2Y, o2F, snx, sny, pos, posE) < 2) return;
  outNx = nx; outNy = ny;
  for (let i = 0; i < 2; i++) {
    const s = fnx * o2X[i] + fny * o2Y[i] - front;
    if (s <= MG) {
      const k = NC.n++;
      outS[k] = s; outX[k] = o2X[i] - s * fnx; outY[k] = o2Y[i] - s * fny;
      outF[k] = axis >= 2 ? flipF(o2F[i]) : o2F[i];
    }
  }
}
/** circle B against box A (normal from A to B) */
function boxCircle(A: Body, B: Body) {
  NC.n = 0;
  const dx = B.x - A.x, dy = B.y - A.y;
  const lx = A.c * dx + A.s * dy, ly = -A.s * dx + A.c * dy;
  const cx = Math.max(-A.hw, Math.min(A.hw, lx)), cy = Math.max(-A.hh, Math.min(A.hh, ly));
  let nlx: number, nly: number, sep: number, px: number, py: number;
  if (cx !== lx || cy !== ly) {
    const ex = lx - cx, ey = ly - cy, d2 = ex * ex + ey * ey, R = B.r + MG;
    if (d2 > R * R) return;
    const d = Math.sqrt(d2) || 1e-6; nlx = ex / d; nly = ey / d; sep = d - B.r; px = cx; py = cy;
  } else {
    // the centre is inside the box: push out through the nearest face
    const fx = A.hw - Math.abs(lx), fy = A.hh - Math.abs(ly);
    if (fx < fy) { nlx = lx > 0 ? 1 : -1; nly = 0; sep = -fx - B.r; px = nlx * A.hw; py = ly; }
    else { nlx = 0; nly = ly > 0 ? 1 : -1; sep = -fy - B.r; px = lx; py = nly * A.hh; }
  }
  const nx = A.c * nlx - A.s * nly, ny = A.s * nlx + A.c * nly;
  NC.n = 1; outNx = nx; outNy = ny; outS[0] = sep; outF[0] = 1;
  outX[0] = A.x + A.c * px - A.s * py; outY[0] = A.y + A.s * px + A.c * py;
}
function circleCircle(A: Body, B: Body) {
  NC.n = 0;
  const dx = B.x - A.x, dy = B.y - A.y, d2 = dx * dx + dy * dy, R = A.r + B.r;
  if (d2 > (R + MG) * (R + MG)) return;
  const d = Math.sqrt(d2), nx = d > 1e-9 ? dx / d : 0, ny = d > 1e-9 ? dy / d : 1;
  NC.n = 1; outNx = nx; outNy = ny; outS[0] = d - R; outF[0] = 2;
  outX[0] = A.x + nx * A.r; outY[0] = A.y + ny * A.r;
}

export type ImpactSink = (a: Body, b: Body, impulse: number, x: number, y: number, speed: number) => void;

export class World {
  bodies: Body[] = [];
  private order: number[] = [];
  private arbs: Arbiter[] = []; private next: Arbiter[] = []; private pool: Arbiter[] = [];
  private map = new Map<number, Arbiter>();
  private stamp = 0;
  /** called once per hard new contact (the game turns it into damage, sparks and sounds) */
  onImpact: ImpactSink | null = null;
  /** dynamic bodies awake in the last step (for tests and "has everything settled?") */
  awake = 0;
  // soft contact constants for this step (bias rate, mass scale, impulse scale): between two movers / against a wall
  private sRate = 0; private sMass = 1; private sImp = 0;
  private wRate = 0; private wMass = 1; private wImp = 0;
  constructor() {
    for (let i = 0; i < MAX_BODIES; i++) { const b = new Body(); b.id = i; this.bodies.push(b); }
    for (let i = 0; i < MAX_ARB; i++) this.pool.push(new Arbiter());
  }
  /** a free body slot, reset (the caller sets its shape, size and mass with box() / circle()) */
  add(): Body {
    for (const b of this.bodies) if (!b.on) { this.reset(b); b.on = true; this.order.push(b.id); return b; }
    throw new Error("physics: out of bodies");
  }
  private reset(b: Body) {
    b.shape = BOX; b.type = DYNAMIC; b.hw = b.hh = b.r = 0.5; b.x = b.y = b.a = 0; b.c = 1; b.s = 0; b.vx = b.vy = b.w = 0;
    b.fric = 0.6; b.rest = 0.1; b.adamp = 0.05; b.ldamp = 0.02; b.asleep = false; b.sleepT = 0; b.group = 0; b.ghost = false;
    b.mat = 0; b.role = 0; b.hp = b.maxHp = 1; b.ref = -1; b.hit = 0; b.hitBy = -1; b.hitV = 0; b.touched = false; b.grav = 1;
    b.dpx = b.dpy = 0; b.dc = 1; b.ds = 0;
  }
  box(b: Body, hw: number, hh: number, density: number) {
    b.shape = BOX; b.hw = hw; b.hh = hh; b.bound = Math.hypot(hw, hh); b.r = Math.min(hw, hh);
    const m = density * 4 * hw * hh;
    this.mass(b, m, (m * (4 * hw * hw + 4 * hh * hh)) / 12);
  }
  circle(b: Body, r: number, density: number) {
    b.shape = CIRCLE; b.r = r; b.hw = b.hh = r; b.bound = r;
    const m = density * Math.PI * r * r; this.mass(b, m, 0.5 * m * r * r);
  }
  private mass(b: Body, m: number, I: number) {
    b.m = m; b.I = I;
    if (b.type === DYNAMIC) { b.invM = 1 / m; b.invI = 1 / I; } else { b.invM = 0; b.invI = 0; }
  }
  setType(b: Body, t: number) {
    b.type = t;
    if (t === DYNAMIC) { b.invM = 1 / b.m; b.invI = 1 / b.I; } else { b.invM = 0; b.invI = 0; b.vx = b.vy = b.w = 0; }
    if (t === KINEMATIC) { b.kx = b.x; b.ky = b.y; b.ka = b.a; }
    this.wake(b);
  }
  place(b: Body, x: number, y: number, a = 0) { b.x = x; b.y = y; b.a = a; b.c = Math.cos(a); b.s = Math.sin(a); b.kx = x; b.ky = y; b.ka = a; this.aabb(b, 0); }
  remove(b: Body) {
    if (!b.on) return;
    this.wakeAround(b.minx - 0.4, b.miny - 0.4, b.maxx + 0.4, b.maxy + 0.6);
    b.on = false;
    const i = this.order.indexOf(b.id); if (i >= 0) this.order.splice(i, 1);
  }
  clear() {
    for (const b of this.bodies) b.on = false;
    this.order.length = 0;
    for (const a of this.arbs) { a.stamp = -1; this.pool.push(a); }
    this.arbs.length = 0; this.map.clear();
  }
  wake(b: Body) { if (b.asleep) { b.asleep = false; b.sleepT = 0; } }
  wakeAround(x0: number, y0: number, x1: number, y1: number) {
    for (const i of this.order) { const b = this.bodies[i]; if (b.asleep && b.maxx > x0 && b.minx < x1 && b.maxy > y0 && b.miny < y1) this.wake(b); }
  }
  /** push and hurt everything around (x, y): strength is the push speed at the centre, damage the hurt there */
  explode(x: number, y: number, radius: number, strength: number, damage: number, by = -1) {
    for (const i of this.order) {
      const b = this.bodies[i]; if (b.ghost) continue;
      const dx = b.x - x, dy = b.y - y, dd = Math.hypot(dx, dy) || 1, d = dd - b.bound * 0.5;
      if (d > radius) continue;
      const k = 1 - Math.max(0, d) / radius, nx = dx / dd, ny = dy / dd;
      if (b.type === DYNAMIC) {
        this.wake(b);
        // heavy pieces move less, but not in proportion (a stone block still flies a little)
        const v = (strength * k) / Math.max(1, Math.sqrt(b.m) * 0.7);
        b.vx += nx * v; b.vy += (ny * 0.8 + 0.35) * v;
        b.w += ((Math.random() - 0.5) * v * 2.2) / Math.max(0.4, b.bound);
      }
      const h = damage * k * k;
      if (h > b.hit) { b.hit = h; b.hitBy = by; b.hitV = strength * k; }
    }
  }
  private key(a: number, b: number) { return a < b ? a * 4096 + b : b * 4096 + a; }
  /** the bounding box, grown by e (look-ahead for moving bodies) */
  private aabb(b: Body, e: number) {
    let ex: number, ey: number;
    if (b.shape === CIRCLE) { ex = ey = b.r; }
    else { ex = Math.abs(b.c) * b.hw + Math.abs(b.s) * b.hh; ey = Math.abs(b.s) * b.hw + Math.abs(b.c) * b.hh; }
    b.minx = b.x - ex - e; b.maxx = b.x + ex + e; b.miny = b.y - ey - e; b.maxy = b.y + ey + e;
  }

  /** one step of dt seconds (call at a fixed rate, e.g. 1/120); the solver cuts it into TUNE.sub sub-steps */
  step(dt: number) {
    const B = this.bodies, order = this.order, inv = 1 / dt;
    this.stamp++;
    const sub = TUNE.sub, h = dt / sub, ih = 1 / h;
    this.soft(TUNE.hertz, h, false); this.soft(TUNE.hertz * 2, h, true);
    // kinematic targets become velocities; grow each box by how far it may move this step
    let awake = 0;
    for (const i of order) {
      const b = B[i]; b.touched = false; b.dpx = b.dpy = 0; b.dc = 1; b.ds = 0;
      if (b.type === KINEMATIC) {
        b.vx = (b.kx - b.x) * inv; b.vy = (b.ky - b.y) * inv;
        let da = b.ka - b.a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2; b.w = da * inv;
      }
      const live = b.type === DYNAMIC && !b.asleep;
      if (live) awake++;
      b.sm = live ? b.invM : 0; b.si = live ? b.invI : 0;
      const moving = live || b.type === KINEMATIC;
      this.aabb(b, moving ? TUNE.margin + Math.min(TUNE.ahead, (Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.w) * b.bound) * dt) : TUNE.margin);
    }
    this.awake = awake;
    // broad phase: keep the order sorted by min x (insertion sort: it barely changes between steps)
    for (let k = 1; k < order.length; k++) {
      const id = order[k], mx = B[id].minx; let j = k - 1;
      while (j >= 0 && B[order[j]].minx > mx) { order[j + 1] = order[j]; j--; }
      order[j + 1] = id;
    }
    const next = this.next; next.length = 0;
    for (let k = 0; k < order.length; k++) {
      const a = B[order[k]]; if (a.ghost) continue;
      const aStill = a.type !== DYNAMIC || a.asleep;
      for (let j = k + 1; j < order.length; j++) {
        const b = B[order[j]];
        if (b.minx > a.maxx) break;
        if (b.ghost || b.maxy < a.miny || b.miny > a.maxy) continue;
        const bStill = b.type !== DYNAMIC || b.asleep;
        if (aStill && bStill) continue;
        if (a.group !== 0 && a.group === b.group) continue;
        // order the pair: the box first for box–circle, the lower id first otherwise
        let A = a, Bb = b;
        if (A.shape === CIRCLE && Bb.shape === BOX) { A = b; Bb = a; }
        else if (A.shape === Bb.shape && A.id > Bb.id) { A = b; Bb = a; }
        // look ahead as far as the two may close in this step
        const sA = A.type === STATIC || A.asleep ? 0 : Math.abs(A.vx) + Math.abs(A.vy) + Math.abs(A.w) * A.bound;
        const sB = Bb.type === STATIC || Bb.asleep ? 0 : Math.abs(Bb.vx) + Math.abs(Bb.vy) + Math.abs(Bb.w) * Bb.bound;
        MG = TUNE.margin + Math.min(TUNE.ahead, (sA + sB) * dt);
        if (A.shape === BOX && Bb.shape === BOX) boxBox(A, Bb);
        else if (A.shape === BOX) boxCircle(A, Bb);
        else circleCircle(A, Bb);
        if (NC.n === 0) continue;
        // something moving touched a sleeper: wake it if the touch is more than a rest
        if (A.asleep || Bb.asleep) {
          const mover = A.asleep ? Bb : A, sl = A.asleep ? A : Bb;
          if (mover.type === KINEMATIC || mover.vx * mover.vx + mover.vy * mover.vy + mover.w * mover.w * 0.5 > 0.04 || outS[0] < -0.02) { this.wake(sl); sl.sm = sl.invM; sl.si = sl.invI; }
        }
        if (A.type === DYNAMIC && !A.asleep && outS[0] < 0.01) Bb.touched = true;
        if (Bb.type === DYNAMIC && !Bb.asleep && outS[0] < 0.01) A.touched = true;
        const key = this.key(A.id, Bb.id);
        let arb = this.map.get(key);
        if (arb && (arb.a !== A.id || arb.b !== Bb.id)) { this.map.delete(key); arb.stamp = -1; this.pool.push(arb); arb = undefined; }
        if (!arb) {
          arb = this.pool.pop(); if (!arb) continue;
          arb.a = A.id; arb.b = Bb.id; arb.n = 0; arb.stamp = 0; this.map.set(key, arb);
        }
        if (arb.stamp === this.stamp) continue;
        arb.stamp = this.stamp; arb.fric = Math.sqrt(A.fric * Bb.fric); arb.rest = Math.max(A.rest, Bb.rest);
        this.update(arb);
        next.push(arb);
      }
    }
    // retire pairs that stopped touching
    for (const a of this.arbs) if (a.stamp !== this.stamp && a.stamp !== -1) { const k = this.key(a.a, a.b); if (this.map.get(k) === a) this.map.delete(k); a.stamp = -1; this.pool.push(a); }
    this.next = this.arbs; this.arbs = next;
    const arbs = this.arbs;
    for (const arb of arbs) this.prepare(arb, dt);
    // the sub-steps
    for (let s = 0; s < sub; s++) {
      for (const i of order) {
        const b = B[i];
        if (b.sm === 0) continue;
        b.vy += GRAVITY * b.grav * h;
        const ld = 1 - b.ldamp * h, ad = 1 - b.adamp * h; b.vx *= ld; b.vy *= ld; b.w *= ad;
      }
      for (const arb of arbs) this.warm(arb);
      for (const arb of arbs) this.solve(arb, true, ih);
      for (const i of order) {
        const b = B[i];
        if (b.type === STATIC || (b.type === DYNAMIC && b.sm === 0)) continue;
        const mx = b.vx * h, my = b.vy * h, ma = b.w * h;
        b.x += mx; b.y += my; b.dpx += mx; b.dpy += my; b.a += ma;
        // turn the rotation and the step's turn by ma without trig (a normalised first-order turn)
        let c = b.c - ma * b.s, sn = b.s + ma * b.c, l = 1 / Math.sqrt(c * c + sn * sn); b.c = c * l; b.s = sn * l;
        c = b.dc - ma * b.ds; sn = b.ds + ma * b.dc; l = 1 / Math.sqrt(c * c + sn * sn); b.dc = c * l; b.ds = sn * l;
      }
      for (let r = 0; r < TUNE.relax; r++) for (const arb of arbs) this.solve(arb, false, ih);
    }
    for (const arb of arbs) this.bounce(arb);
    // kinematic bodies land exactly on their targets; angles stay exact; sleep
    for (const i of order) {
      const b = B[i];
      if (b.type === KINEMATIC) { b.x = b.kx; b.y = b.ky; b.a = b.ka; b.c = Math.cos(b.a); b.s = Math.sin(b.a); continue; }
      if (b.type !== DYNAMIC || b.sm === 0) continue;
      b.c = Math.cos(b.a); b.s = Math.sin(b.a);
      if (TUNE.sleep && b.vx * b.vx + b.vy * b.vy < SLEEP_V * SLEEP_V && b.w * b.w < SLEEP_W * SLEEP_W) { b.sleepT += dt; if (b.sleepT > SLEEP_T) { b.asleep = true; b.vx = b.vy = b.w = 0; } }
      else b.sleepT = 0;
    }
  }
  /** soft contact constants for a spring of `hz` over a sub-step of h (Box2D's b2MakeSoft) */
  private soft(hz: number, h: number, wall: boolean) {
    const omega = 2 * Math.PI * hz, a1 = 2 * TUNE.zeta + h * omega, a2 = h * omega * a1, a3 = 1 / (1 + a2);
    if (wall) { this.wRate = omega / a1; this.wMass = a2 * a3; this.wImp = a3; } else { this.sRate = omega / a1; this.sMass = a2 * a3; this.sImp = a3; }
  }
  private update(arb: Arbiter) {
    // merge the new contacts with the old ones by feature, keeping their impulses (warm start)
    const n = NC.n, old0 = arb.c0, old1 = arb.c1, on = arb.n;
    let p0n = 0, p0t = 0, p1n = 0, p1t = 0;
    for (let i = 0; i < n; i++) {
      const f = outF[i]; let pn = 0, pt = 0;
      if (on > 0 && old0.feat === f) { pn = old0.pn; pt = old0.pt; } else if (on > 1 && old1.feat === f) { pn = old1.pn; pt = old1.pt; }
      if (i === 0) { p0n = pn; p0t = pt; } else { p1n = pn; p1t = pt; }
    }
    for (let i = 0; i < n; i++) {
      const c = i === 0 ? arb.c0 : arb.c1;
      c.x = outX[i]; c.y = outY[i]; c.nx = outNx; c.ny = outNy; c.sep = outS[i]; c.feat = outF[i];
      c.pn = i === 0 ? p0n : p1n; c.pt = i === 0 ? p0t : p1t;
    }
    arb.n = n;
  }
  private prepare(arb: Arbiter, dt: number) {
    const A = this.bodies[arb.a], B = this.bodies[arb.b];
    const ima = A.sm, iia = A.si, imb = B.sm, iib = B.si;
    arb.stiff = (ima === 0 && iia === 0) || (imb === 0 && iib === 0);
    let hard = 0, hx = 0, hy = 0, hv = 0;
    for (let i = 0; i < arb.n; i++) {
      const c = i === 0 ? arb.c0 : arb.c1;
      const r1x = c.x - A.x, r1y = c.y - A.y, r2x = c.x - B.x, r2y = c.y - B.y;
      c.r1x = r1x; c.r1y = r1y; c.r2x = r2x; c.r2y = r2y;
      const rn1 = r1x * c.ny - r1y * c.nx, rn2 = r2x * c.ny - r2y * c.nx;
      let k = ima + imb + iia * rn1 * rn1 + iib * rn2 * rn2;
      c.mn = k > 0 ? 1 / k : 0;
      // tangent (ny, -nx): r × t = -(r · n)
      const rt1 = r1x * c.nx + r1y * c.ny, rt2 = r2x * c.nx + r2y * c.ny;
      k = ima + imb + iia * rt1 * rt1 + iib * rt2 * rt2;
      c.mt = k > 0 ? 1 / k : 0;
      c.adj = c.sep - ((r2x - r1x) * c.nx + (r2y - r1y) * c.ny);
      c.maxPn = 0;
      const dvx = B.vx - B.w * r2y - A.vx + A.w * r1y, dvy = B.vy + B.w * r2x - A.vy - A.w * r1x;
      const vn = dvx * c.nx + dvy * c.ny;
      c.vrel = vn;
      // a new hard contact that closes this step: an impact (against a wall the mover's own mass takes it all)
      if (vn < -HURT_V && c.pn === 0 && c.sep + vn * dt <= 0) {
        const imp = c.mn * (-vn - HURT_V);
        if (imp > hard) { hard = imp; hx = c.x; hy = c.y; hv = -vn; }
      }
    }
    if (hard > 0) {
      if (hard > A.hit) { A.hit = hard; A.hitBy = B.id; A.hitV = hv; }
      if (hard > B.hit) { B.hit = hard; B.hitBy = A.id; B.hitV = hv; }
      this.onImpact?.(A, B, hard, hx, hy, hv);
    }
  }
  private warm(arb: Arbiter) {
    const A = this.bodies[arb.a], B = this.bodies[arb.b];
    const ima = A.sm, iia = A.si, imb = B.sm, iib = B.si;
    for (let i = 0; i < arb.n; i++) {
      const c = i === 0 ? arb.c0 : arb.c1;
      const Px = c.pn * c.nx + c.pt * c.ny, Py = c.pn * c.ny - c.pt * c.nx;
      A.vx -= ima * Px; A.vy -= ima * Py; A.w -= iia * (c.r1x * Py - c.r1y * Px);
      B.vx += imb * Px; B.vy += imb * Py; B.w += iib * (c.r2x * Py - c.r2y * Px);
    }
  }
  private solve(arb: Arbiter, bias: boolean, ih: number) {
    const A = this.bodies[arb.a], B = this.bodies[arb.b];
    const ima = A.sm, iia = A.si, imb = B.sm, iib = B.si;
    const rate = arb.stiff ? this.wRate : this.sRate, mScale = arb.stiff ? this.wMass : this.sMass, iScale = arb.stiff ? this.wImp : this.sImp;
    const push = TUNE.push;
    for (let i = 0; i < arb.n; i++) {
      const c = i === 0 ? arb.c0 : arb.c1;
      const r1x = c.r1x, r1y = c.r1y, r2x = c.r2x, r2y = c.r2y;
      // the separation now: the step's start plus how both bodies moved and turned since
      const p1x = A.dc * r1x - A.ds * r1y, p1y = A.ds * r1x + A.dc * r1y, p2x = B.dc * r2x - B.ds * r2y, p2y = B.ds * r2x + B.dc * r2y;
      const s = (B.dpx - A.dpx + p2x - p1x) * c.nx + (B.dpy - A.dpy + p2y - p1y) * c.ny + c.adj;
      let vb = 0, ms = 1, is = 0;
      if (s > 0) vb = s * ih; // not touching yet: they may close the gap this sub-step, no faster
      else if (bias) { vb = Math.max(rate * s, -push); ms = mScale; is = iScale; }
      const dvx = B.vx - B.w * r2y - A.vx + A.w * r1y, dvy = B.vy + B.w * r2x - A.vy - A.w * r1x;
      const vn = dvx * c.nx + dvy * c.ny;
      let imp = -c.mn * ms * (vn + vb) - is * c.pn;
      const np = Math.max(c.pn + imp, 0); imp = np - c.pn; c.pn = np; if (np > c.maxPn) c.maxPn = np;
      const Px = imp * c.nx, Py = imp * c.ny;
      A.vx -= ima * Px; A.vy -= ima * Py; A.w -= iia * (r1x * Py - r1y * Px);
      B.vx += imb * Px; B.vy += imb * Py; B.w += iib * (r2x * Py - r2y * Px);
    }
    for (let i = 0; i < arb.n; i++) {
      const c = i === 0 ? arb.c0 : arb.c1;
      const r1x = c.r1x, r1y = c.r1y, r2x = c.r2x, r2y = c.r2y;
      const tx = c.ny, ty = -c.nx;
      const dvx = B.vx - B.w * r2y - A.vx + A.w * r1y, dvy = B.vy + B.w * r2x - A.vy - A.w * r1x;
      const vt = dvx * tx + dvy * ty;
      let imp = -c.mt * vt;
      const maxT = arb.fric * c.pn, nt = Math.max(-maxT, Math.min(maxT, c.pt + imp)); imp = nt - c.pt; c.pt = nt;
      const Px = imp * tx, Py = imp * ty;
      A.vx -= ima * Px; A.vy -= ima * Py; A.w -= iia * (r1x * Py - r1y * Px);
      B.vx += imb * Px; B.vy += imb * Py; B.w += iib * (r2x * Py - r2y * Px);
    }
  }
  /** a bit of bounce for hard hits (after the sub-steps, like Box2D) */
  private bounce(arb: Arbiter) {
    if (arb.rest === 0) return;
    const A = this.bodies[arb.a], B = this.bodies[arb.b];
    const ima = A.sm, iia = A.si, imb = B.sm, iib = B.si;
    for (let i = 0; i < arb.n; i++) {
      const c = i === 0 ? arb.c0 : arb.c1;
      if (c.vrel > -BOUNCE_V || c.maxPn === 0) continue;
      const r1x = c.r1x, r1y = c.r1y, r2x = c.r2x, r2y = c.r2y;
      const dvx = B.vx - B.w * r2y - A.vx + A.w * r1y, dvy = B.vy + B.w * r2x - A.vy - A.w * r1x;
      const vn = dvx * c.nx + dvy * c.ny;
      let imp = -c.mn * (vn + arb.rest * c.vrel);
      const np = Math.max(c.pn + imp, 0); imp = np - c.pn; c.pn = np;
      const Px = imp * c.nx, Py = imp * c.ny;
      A.vx -= ima * Px; A.vy -= ima * Py; A.w -= iia * (r1x * Py - r1y * Px);
      B.vx += imb * Px; B.vy += imb * Py; B.w += iib * (r2x * Py - r2y * Px);
    }
  }
  /** for tests and the bot: the body under a point (first match) */
  at(x: number, y: number): Body | null {
    for (const i of this.order) {
      const b = this.bodies[i]; if (!b.on || b.ghost) continue;
      if (b.shape === CIRCLE) { if ((x - b.x) ** 2 + (y - b.y) ** 2 <= b.r * b.r) return b; continue; }
      const dx = x - b.x, dy = y - b.y, lx = b.c * dx + b.s * dy, ly = -b.s * dx + b.c * dy;
      if (Math.abs(lx) <= b.hw && Math.abs(ly) <= b.hh) return b;
    }
    return null;
  }
  get count() { return this.order.length; }
  get list(): readonly number[] { return this.order; }
}
