// Wobble Wheels physics: a jelly car on a 2D track. Fixed steps of 1/120 s, so the game, the stage checker and the bot
// all drive exactly the same car.
//
//   • THE BODY is a ring of point masses held to its rest shape by shape matching (each step the best-fit position and
//     rotation of the rest shape is found and every point is pulled toward its place in it): it squishes on landings
//     and wobbles back like jelly.
//   • TWO WHEELS (circles with spin) hang from the body on springy suspension; the motor spins them, and friction where
//     they touch the track turns spin into speed (ice has almost none).
//   • In the air the car can be tipped forward or back (a torque on the body).
//   • THE TRACK is a set of segments with a surface type: ground, ice, bounce pads, boost pads and RED zones (touching red
//     ends the run). Falling below the world ends it too, and so does landing on the roof.
export const DT = 1 / 120;
export const G = 22;
export type Surface = "ground" | "ice" | "bounce" | "boost" | "red";
export interface Seg { ax: number; ay: number; bx: number; by: number; nx: number; ny: number; s: Surface }
export interface Track { segs: Seg[]; start: number; startY: number; finish: number; checkpoints: number[]; coins: { x: number; y: number }[]; killY: number; minX: number; maxX: number }

export const BODY_N = 14, BODY_W = 2.3, BODY_H = 0.95, WHEEL_R = 0.46;
const PM = 0.12, WM = 0.45, WI = 0.5 * WM * WHEEL_R * WHEEL_R;
const K_SHAPE = 380, D_SHAPE = 9;               // shape matching (jelly stiffness and damping)
const K_SUSP = 520, D_SUSP = 18;                // wheel suspension
const MOTOR = 44, MAX_SPIN = 44, BRAKE = 66;    // wheel torque / top spin (rad/s) / brake — a fast car
const TILT = 52;                                 // air tilt torque (per body point)
const PR = 0.1;                                  // body point collision radius
export const WHEEL_OFF: [number, number][] = [[-0.74, -0.5], [0.74, -0.5]];

export interface Car {
  px: Float64Array; py: Float64Array; vx: Float64Array; vy: Float64Array;   // body points
  rx: Float64Array; ry: Float64Array;                                         // rest shape (centred)
  w: { x: number; y: number; vx: number; vy: number; a: number; om: number; ground: number; s: Surface }[];
  cx: number; cy: number; ang: number; t: number;
  dead: "" | "red" | "fall" | "flip"; done: boolean; boosted: number; bounced: number; bnx: number; bny: number; airT: number; landed: number;
}
export interface Input { gas: number; tilt: number }   // gas −1…1 (reverse/brake … forward), tilt −1…1 (back … forward)

/** the car's outline (anticlockwise from the front bumper): a low hood and trunk, a raised cabin — 14 points */
export const OUTLINE: [number, number][] = [
  [1.2, -0.3], [1.22, 0.04], [0.62, 0.14], [0.36, 0.18], [0.1, 0.66], [-0.56, 0.66], [-0.82, 0.22],
  [-1.16, 0.14], [-1.22, 0.0], [-1.2, -0.3], [-0.62, -0.34], [-0.2, -0.34], [0.2, -0.34], [0.62, -0.34],
];
export function restShape() {
  const rx = new Float64Array(BODY_N), ry = new Float64Array(BODY_N);
  for (let i = 0; i < BODY_N; i++) { rx[i] = OUTLINE[i][0]; ry[i] = OUTLINE[i][1]; }
  // centred on its own middle (shape matching pulls toward the centre of mass: an off-centre shape would push itself)
  let mx = 0, my = 0; for (let i = 0; i < BODY_N; i++) { mx += rx[i]; my += ry[i]; } mx /= BODY_N; my /= BODY_N;
  for (let i = 0; i < BODY_N; i++) { rx[i] -= mx; ry[i] -= my; }
  return { rx, ry };
}
export function newCar(x: number, y: number): Car {
  const { rx, ry } = restShape();
  const px = new Float64Array(BODY_N), py = new Float64Array(BODY_N);
  for (let i = 0; i < BODY_N; i++) { px[i] = x + rx[i]; py[i] = y + ry[i]; }
  return {
    px, py, vx: new Float64Array(BODY_N), vy: new Float64Array(BODY_N), rx, ry,
    w: WHEEL_OFF.map(([ox, oy]) => ({ x: x + ox, y: y + oy, vx: 0, vy: 0, a: 0, om: 0, ground: 0, s: "ground" as Surface })),
    cx: x, cy: y, ang: 0, t: 0, dead: "", done: false, boosted: 0, bounced: 0, bnx: 0, bny: 1, airT: 0, landed: 0,
  };
}
export function cloneCar(c: Car): Car { return { ...c, px: new Float64Array(c.px), py: new Float64Array(c.py), vx: new Float64Array(c.vx), vy: new Float64Array(c.vy), w: c.w.map((w) => ({ ...w })) }; }

// ---------------------------------------------------------------- the track lookup (segments by x cell)
export class TrackIndex {
  cells: Seg[][] = []; x0: number; size = 3;
  constructor(public tr: Track) {
    this.x0 = Math.floor(tr.minX) - 10;
    const n = Math.ceil((tr.maxX - this.x0 + 20) / this.size);
    for (let i = 0; i < n; i++) this.cells.push([]);
    for (const s of tr.segs) {
      const a = Math.floor((Math.min(s.ax, s.bx) - 1 - this.x0) / this.size), b = Math.floor((Math.max(s.ax, s.bx) + 1 - this.x0) / this.size);
      for (let i = Math.max(0, a); i <= Math.min(n - 1, b); i++) this.cells[i].push(s);
    }
  }
  near(x: number) { const i = Math.floor((x - this.x0) / this.size); return i >= 0 && i < this.cells.length ? this.cells[i] : EMPTY; }
}
const EMPTY: Seg[] = [];
export function seg(ax: number, ay: number, bx: number, by: number, s: Surface): Seg {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
  // the solid side is to the right of a→b (walk the outline clockwise); the normal points out to the left
  return { ax, ay, bx, by, nx: -dy / L, ny: dx / L, s };
}
/** the closest point on a segment */
function closest(s: Seg, x: number, y: number, out: { x: number; y: number; d: number }) {
  const dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / L2));
  out.x = s.ax + dx * t; out.y = s.ay + dy * t; out.d = Math.hypot(x - out.x, y - out.y);
  return out;
}
const tmp = { x: 0, y: 0, d: 0 };

export type CarEvent = "land" | "bounce" | "boost" | "red" | "fall" | "flip";
/** one physics step */
export function step(c: Car, ix: TrackIndex, inp: Input, ev?: (e: CarEvent, x: number, y: number, n: number) => void) {
  c.t += DT;
  if (c.dead || c.done) return;
  const n = BODY_N;
  // ---- shape matching: centre, best-fit rotation, targets
  let cx = 0, cy = 0; for (let i = 0; i < n; i++) { cx += c.px[i]; cy += c.py[i]; } cx /= n; cy /= n;
  let sa = 0, sb = 0; for (let i = 0; i < n; i++) { const qx = c.px[i] - cx, qy = c.py[i] - cy; sa += c.rx[i] * qy - c.ry[i] * qx; sb += c.rx[i] * qx + c.ry[i] * qy; }
  const ang = Math.atan2(sa, sb), ca = Math.cos(ang), snA = Math.sin(ang);
  c.cx = cx; c.cy = cy; c.ang = ang;
  let mvx = 0, mvy = 0; for (let i = 0; i < n; i++) { mvx += c.vx[i]; mvy += c.vy[i]; } mvx /= n; mvy /= n;
  const airborne = c.w[0].ground <= 0 && c.w[1].ground <= 0;
  for (let i = 0; i < n; i++) {
    const tx = cx + c.rx[i] * ca - c.ry[i] * snA, ty = cy + c.rx[i] * snA + c.ry[i] * ca;
    let fx = K_SHAPE * (tx - c.px[i]) - D_SHAPE * (c.vx[i] - mvx), fy = K_SHAPE * (ty - c.py[i]) - D_SHAPE * (c.vy[i] - mvy);
    // tilt: a torque about the centre (strong in the air, weak on the ground)
    if (inp.tilt) { const k = (airborne ? TILT : TILT * 0.25) * -inp.tilt; fx += -(c.py[i] - cy) * k; fy += (c.px[i] - cx) * k; }
    c.vx[i] += (fx / PM) * DT; c.vy[i] += (fy / PM - G) * DT;
  }
  // ---- wheels: suspension springs to their mount points, motor
  for (let k = 0; k < 2; k++) {
    const w = c.w[k], [ox, oy] = WHEEL_OFF[k];
    const mx = cx + ox * ca - oy * snA, my = cy + ox * snA + oy * ca;
    const fx = K_SUSP * (mx - w.x) - D_SUSP * (w.vx - mvx), fy = K_SUSP * (my - w.y) - D_SUSP * (w.vy - mvy);
    w.vx += (fx / WM) * DT; w.vy += (fy / WM - G) * DT;
    // the reaction acts on the body at the mount: a push on all points plus a turn about the centre
    const tq = (mx - cx) * -fy - (my - cy) * -fx;
    let I = 0; for (let i = 0; i < n; i++) I += (c.px[i] - cx) ** 2 + (c.py[i] - cy) ** 2;
    for (let i = 0; i < n; i++) {
      const rx = c.px[i] - cx, ry = c.py[i] - cy;
      c.vx[i] += ((-fx / n + (-ry * tq) / I) / PM) * DT; c.vy[i] += ((-fy / n + (rx * tq) / I) / PM) * DT;
    }
    // motor: gas spins the wheel forward (clockwise = negative), braking when the spin is the other way
    const want = -inp.gas * MAX_SPIN;
    if (inp.gas) { const brake = Math.sign(w.om) !== Math.sign(want) && Math.abs(w.om) > 1; w.om += Math.sign(want - w.om) * Math.min(Math.abs(want - w.om), ((brake ? BRAKE : MOTOR) / WI) * DT * 0.12); }
    else w.om *= 1 - 0.6 * DT;
  }
  // ---- move
  for (let i = 0; i < n; i++) { c.px[i] += c.vx[i] * DT; c.py[i] += c.vy[i] * DT; }
  for (const w of c.w) { w.x += w.vx * DT; w.y += w.vy * DT; w.a += w.om * DT; }
  // ---- collisions: wheels (with friction and spin), body points (sliding)
  for (const w of c.w) {
    const wasGround = w.ground > 0; w.ground = Math.max(0, w.ground - DT);
    for (const s of ix.near(w.x)) {
      closest(s, w.x, w.y, tmp);
      if (tmp.d >= WHEEL_R || tmp.d < 1e-6) continue;
      let nx = (w.x - tmp.x) / tmp.d, ny = (w.y - tmp.y) / tmp.d;
      if (nx * s.nx + ny * s.ny < -0.2) { nx = s.nx; ny = s.ny; }   // inside a corner: use the face normal
      if (s.s === "red") { c.dead = "red"; ev?.("red", tmp.x, tmp.y, 0); return; }
      w.x += nx * (WHEEL_R - tmp.d); w.y += ny * (WHEEL_R - tmp.d);
      const vn = w.vx * nx + w.vy * ny;
      if (vn < 0) {
        const rest = s.s === "bounce" ? 1.05 : 0.08;
        if (!wasGround && vn < -6) ev?.("land", tmp.x, tmp.y, -vn);
        w.vx -= (1 + rest) * vn * nx; w.vy -= (1 + rest) * vn * ny;
        if (s.s === "bounce" && c.bounced <= 0) { c.bounced = 0.35; c.bnx = nx; c.bny = ny; ev?.("bounce", tmp.x, tmp.y, 0); }
        // friction: the contact point's tangential speed is pushed toward zero (that's how spin drives the car)
        const tx = -ny, ty = nx;
        // the contact point moves with v + ω×r (r = −n·R): its speed along the surface is v·t − ω·R
        const vt = w.vx * tx + w.vy * ty - w.om * WHEEL_R;
        const mu = s.s === "ice" ? 0.04 : 1.1;
        const jn = -(1 + rest) * vn * WM;
        let jt = -vt / (1 / WM + (WHEEL_R * WHEEL_R) / WI);
        jt = Math.max(-mu * jn - 0.02, Math.min(mu * jn + 0.02, jt));
        w.vx += (jt / WM) * tx; w.vy += (jt / WM) * ty; w.om -= (jt * WHEEL_R) / WI;
      }
      if (s.s === "boost" && c.boosted <= 0) { c.boosted = 0.6; const tx = -ny, ty = nx; w.vx += tx * 10; w.vy += ty * 10; ev?.("boost", tmp.x, tmp.y, 0); }
      w.ground = 0.08; w.s = s.s;
    }
  }
  // a bounce pad launches the whole car (body and wheels) along the pad's normal, tipped forward
  if (c.bounced > 0) {
    if (c.bounced === 0.35) {
      const lx = c.bnx * 0.8 + 0.35, ly = c.bny * 1.0, L = Math.hypot(lx, ly), kick = 13.5;
      for (let i = 0; i < n; i++) { c.vy[i] = Math.max(c.vy[i], 0) + (ly / L) * kick; c.vx[i] += (lx / L) * kick * 0.25; }
      for (const w of c.w) { w.vy = Math.max(w.vy, 0) + (ly / L) * kick; w.vx += (lx / L) * kick * 0.25; }
    }
    c.bounced = Math.max(0, c.bounced - DT);
  }
  c.boosted = Math.max(0, c.boosted - DT);
  for (let i = 0; i < n; i++) {
    for (const s of ix.near(c.px[i])) {
      closest(s, c.px[i], c.py[i], tmp);
      if (tmp.d >= PR || tmp.d < 1e-6) continue;
      let nx = (c.px[i] - tmp.x) / tmp.d, ny = (c.py[i] - tmp.y) / tmp.d;
      if (nx * s.nx + ny * s.ny < -0.2) { nx = s.nx; ny = s.ny; }
      if (s.s === "red") { c.dead = "red"; ev?.("red", tmp.x, tmp.y, 0); return; }
      // the roof on the ground (landed upside down) ends the run
      if ((i === 4 || i === 5) && ny > 0.4 && c.ang * c.ang > 1.3) { c.dead = "flip"; ev?.("flip", tmp.x, tmp.y, 0); return; }
      c.px[i] += nx * (PR - tmp.d); c.py[i] += ny * (PR - tmp.d);
      const vn = c.vx[i] * nx + c.vy[i] * ny;
      if (vn < 0) {
        c.vx[i] -= vn * nx * (s.s === "bounce" ? 2 : 1.05); c.vy[i] -= vn * ny * (s.s === "bounce" ? 2 : 1.05);
        const tx = -ny, ty = nx, vt = c.vx[i] * tx + c.vy[i] * ty, mu = s.s === "ice" ? 0.02 : 0.5;
        const dv = Math.max(-mu * -vn, Math.min(mu * -vn, vt));
        c.vx[i] -= dv * tx; c.vy[i] -= dv * ty;
      }
    }
  }
  const air = c.w[0].ground <= 0 && c.w[1].ground <= 0;
  if (air) c.airT += DT; else { if (c.airT > 0.6) c.landed = 1; c.airT = 0; }
  if (cy < ix.tr.killY) { c.dead = "fall"; ev?.("fall", cx, cy, 0); }
  if (cx > ix.tr.finish) c.done = true;
}
export const speedOf = (c: Car) => { let vx = 0; for (let i = 0; i < BODY_N; i++) vx += c.vx[i]; return vx / BODY_N; };
