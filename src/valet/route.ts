// Valet Vendetta: the street route between two places, along the road grid (a node at every crossing). The GPS
// chevrons on the road, the arrow over the car, the chasers' long-range driving and the test autopilot all use it.
// Pure (no three.js); reuses its arrays so it can run every half second without making garbage.
import { P } from "./city";

const N = 64;
const dist = new Float64Array(N + 2), prev = new Int16Array(N + 2), done = new Uint8Array(N + 2);
const nodes: number[] = [];

/** the nearest point on the road grid to (x, z), and the two crossings at the ends of that stretch of road */
function proj(x: number, z: number, nx: number, nz: number, o: { x: number; z: number; a: number; b: number }) {
  const W = nx * P, H = nz * P;
  const cx = Math.max(0, Math.min(W, x)), cz = Math.max(0, Math.min(H, z));
  const vi = Math.round(cx / P), hj = Math.round(cz / P);
  const dv = Math.abs(cx - vi * P), dh = Math.abs(cz - hj * P);
  if (dv <= dh) { // on the vertical road x = vi * P
    o.x = vi * P; o.z = cz; const j0 = Math.min(nz - 1, Math.floor(cz / P)); o.a = j0 * (nx + 1) + vi; o.b = (j0 + 1) * (nx + 1) + vi;
  } else {
    o.x = cx; o.z = hj * P; const i0 = Math.min(nx - 1, Math.floor(cx / P)); o.a = hj * (nx + 1) + i0; o.b = hj * (nx + 1) + i0 + 1;
  }
}
const PA = { x: 0, z: 0, a: 0, b: 0 }, PB = { x: 0, z: 0, a: 0, b: 0 };
const nxOf = (k: number, nx: number) => (k % (nx + 1)) * P, nzOf = (k: number, nx: number) => Math.floor(k / (nx + 1)) * P;

/**
 * writes the route as x, z pairs into `out` (start, onto the road, every crossing, off the road, the end) and returns
 * its length in metres
 */
export function route(ax: number, az: number, bx: number, bz: number, nx: number, nz: number, out: number[]): number {
  out.length = 0;
  proj(ax, az, nx, nz, PA); proj(bx, bz, nx, nz, PB);
  const n = (nx + 1) * (nz + 1), A = n, B = n + 1;
  for (let i = 0; i < n + 2; i++) { dist[i] = 1e9; prev[i] = -1; done[i] = 0; }
  dist[A] = 0;
  const px = (k: number) => (k === A ? PA.x : k === B ? PB.x : nxOf(k, nx)), pz = (k: number) => (k === A ? PA.z : k === B ? PB.z : nzOf(k, nx));
  const sameEdge = (PA.a === PB.a && PA.b === PB.b);
  for (let it = 0; it < n + 2; it++) {
    let u = -1, best = 1e9;
    for (let k = 0; k < n + 2; k++) if (!done[k] && dist[k] < best) { best = dist[k]; u = k; }
    if (u < 0 || u === B) break;
    done[u] = 1;
    const relax = (v: number) => { if (v < 0 || done[v]) return; const d = dist[u] + Math.abs(px(u) - px(v)) + Math.abs(pz(u) - pz(v)); if (d < dist[v]) { dist[v] = d; prev[v] = u; } };
    if (u === A) { relax(PA.a); relax(PA.b); if (sameEdge) relax(B); continue; }
    const i = u % (nx + 1), j = Math.floor(u / (nx + 1));
    if (i > 0) relax(u - 1); if (i < nx) relax(u + 1); if (j > 0) relax(u - (nx + 1)); if (j < nz) relax(u + (nx + 1));
    if (u === PB.a || u === PB.b) relax(B);
  }
  nodes.length = 0;
  for (let k = B; k >= 0 && nodes.length < 80; k = prev[k]) { nodes.push(k); if (k === A) break; }
  out.push(ax, az);
  for (let q = nodes.length - 1; q >= 0; q--) out.push(px(nodes[q]), pz(nodes[q]));
  out.push(bx, bz);
  let len = 0; for (let q = 0; q + 3 < out.length; q += 2) len += Math.hypot(out[q + 2] - out[q], out[q + 3] - out[q + 1]);
  return len;
}

/** the point `ahead` metres along the route from the point on it nearest (x, z); writes o.x, o.z; returns the remaining length */
export function along(pts: number[], x: number, z: number, ahead: number, o: { x: number; z: number }): number {
  if (pts.length < 4) { o.x = x; o.z = z; return 0; }
  // nearest segment
  let bi = 0, bt = 0, bd = 1e18;
  for (let q = 0; q + 3 < pts.length; q += 2) {
    const ax = pts[q], az = pts[q + 1], dx = pts[q + 2] - ax, dz = pts[q + 3] - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
    if (d < bd) { bd = d; bi = q; bt = t; }
  }
  let left = ahead, q = bi, t = bt, rest = 0;
  for (; q + 3 < pts.length; q += 2, t = 0) {
    const ax = pts[q], az = pts[q + 1], dx = pts[q + 2] - ax, dz = pts[q + 3] - az, l = Math.hypot(dx, dz), avail = l * (1 - t);
    if (left <= avail) { const tt = t + left / Math.max(1e-6, l); o.x = ax + dx * tt; o.z = az + dz * tt; left = 0; rest += avail - (left); q += 2; break; }
    left -= avail;
  }
  if (left > 0) { o.x = pts[pts.length - 2]; o.z = pts[pts.length - 1]; }
  // remaining length from the projection to the end
  rest = 0; { const ax = pts[bi], az = pts[bi + 1], dx = pts[bi + 2] - ax, dz = pts[bi + 3] - az; rest += Math.hypot(dx, dz) * (1 - bt); }
  for (let k = bi + 2; k + 3 < pts.length; k += 2) rest += Math.hypot(pts[k + 2] - pts[k], pts[k + 3] - pts[k + 1]);
  return rest;
}
