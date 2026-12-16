// Lanternlost — grid helpers: breadth-first distance fields over the floor's tiles (the things in the halls walk them,
// the floor builder checks that nothing it places ever cuts the floor in two, the autopilot plans with them) and line
// of sight through the tiles (walls, tall shelves and locked doors block it).

export const DIRS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** distances (in steps) from `from` over the tiles `pass` lets through; -1 where it can't reach */
export function bfs(W: number, H: number, pass: (i: number) => boolean, from: number | number[], out: Int32Array, q: Int32Array, maxD = 1e9): Int32Array {
  out.fill(-1);
  let head = 0, tail = 0;
  for (const f of Array.isArray(from) ? from : [from]) { if (f < 0 || out[f] === 0) continue; out[f] = 0; q[tail++] = f; }
  while (head < tail) {
    const i = q[head++], d = out[i];
    if (d >= maxD) continue;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) { const j = i - 1; if (out[j] < 0 && pass(j)) { out[j] = d + 1; q[tail++] = j; } }
    if (x < W - 1) { const j = i + 1; if (out[j] < 0 && pass(j)) { out[j] = d + 1; q[tail++] = j; } }
    if (y > 0) { const j = i - W; if (out[j] < 0 && pass(j)) { out[j] = d + 1; q[tail++] = j; } }
    if (y < H - 1) { const j = i + W; if (out[j] < 0 && pass(j)) { out[j] = d + 1; q[tail++] = j; } }
  }
  return out;
}

/** is the straight line between two points (in tiles) free of tiles `solid` calls solid? (a DDA walk through the grid) */
export function clearLine(x0: number, y0: number, x1: number, y1: number, solid: (tx: number, ty: number) => boolean): boolean {
  let tx = Math.floor(x0), ty = Math.floor(y0);
  const dx = x1 - x0, dy = y1 - y0;
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const ddx = dx === 0 ? Infinity : Math.abs(1 / dx), ddy = dy === 0 ? Infinity : Math.abs(1 / dy);
  let mx = dx === 0 ? Infinity : (dx > 0 ? tx + 1 - x0 : x0 - tx) * ddx;
  let my = dy === 0 ? Infinity : (dy > 0 ? ty + 1 - y0 : y0 - ty) * ddy;
  for (let n = 0; n < 512; n++) {
    if (mx >= 1 && my >= 1) return true;
    if (mx < my) { tx += sx; mx += ddx; } else { ty += sy; my += ddy; }
    if (solid(tx, ty)) return false;
  }
  return true;
}

/** how far a ray goes from (x0, y0) along angle a before it hits a solid tile (at most maxD) */
export function castRay(x0: number, y0: number, a: number, maxD: number, solid: (tx: number, ty: number) => boolean): number {
  const dx = Math.cos(a), dy = Math.sin(a);
  let tx = Math.floor(x0), ty = Math.floor(y0);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const ddx = dx === 0 ? Infinity : Math.abs(1 / dx), ddy = dy === 0 ? Infinity : Math.abs(1 / dy);
  let mx = dx === 0 ? Infinity : (dx > 0 ? tx + 1 - x0 : x0 - tx) * ddx;
  let my = dy === 0 ? Infinity : (dy > 0 ? ty + 1 - y0 : y0 - ty) * ddy;
  for (let n = 0; n < 256; n++) {
    let d: number;
    if (mx < my) { d = mx; tx += sx; mx += ddx; } else { d = my; ty += sy; my += ddy; }
    if (d >= maxD) return maxD;
    if (solid(tx, ty)) return d;
  }
  return maxD;
}
