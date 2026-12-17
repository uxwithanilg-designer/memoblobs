// Ribbon Rush: turns a track into meshes — the racing surface with raised kerbs (painted by the track shader), the
// chamfered slab under it with a glowing edge strip, walls with a glowing top along loops, wall rides, helixes and
// the outsides of tight bends, solid end caps where the road breaks off at a jump, and the spots for pillars,
// checkpoint gates, light tunnels and trackside posts. Samples are 2 m apart (1 m in loops and tight bends; 3 m on
// low-end phones) and every flag change starts a fresh row, so each boost pad and checkpoint band has clean edges.
import * as THREE from "three";
import { F_BOOST, F_CP, F_FINISH, F_HELIX, F_LIP, F_LOOP, F_START, F_SURF, F_TUNNEL, F_WALL_L, F_WALL_R, F_WALLRIDE, type Track } from "./track";

export const GLOW_KEY = "#ffff00";
export interface Spot { i: number; side: number }
export interface TrackMeshes { top: THREE.BufferGeometry; body: THREE.BufferGeometry; pillars: number[]; arches: number[]; posts: Spot[] }

const EDGE_FLAGS = F_SURF | F_BOOST | F_START | F_FINISH | F_CP | F_LIP | F_TUNNEL | F_WALL_L | F_WALL_R;

class Acc {
  pos: number[] = []; nor: number[] = []; col: number[] = []; road: number[] = []; flag: number[] = [];
  constructor(private road2 = false) {}
  /** a triangle; normal from the winding unless given (the materials are double-sided) */
  tri(a: number[], b: number[], c: number[], color: THREE.Color | null, na?: number[], nb?: number[], nc?: number[], ra?: number[], rb?: number[], rc?: number[], f = 0) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    if (na && nb && nc) this.nor.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    else {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      this.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    if (color) for (let k = 0; k < 3; k++) this.col.push(color.r, color.g, color.b);
    if (this.road2 && ra && rb && rc) { this.road.push(ra[0], ra[1], rb[0], rb[1], rc[0], rc[1]); this.flag.push(f, f, f); }
  }
  quad(a0: number[], a1: number[], b0: number[], b1: number[], color: THREE.Color) { this.tri(a0, a1, b0, color); this.tri(a1, b1, b0, color); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    if (this.col.length) g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (this.road2) { g.setAttribute("aRoad", new THREE.Float32BufferAttribute(this.road, 2)); g.setAttribute("aFlag", new THREE.Float32BufferAttribute(this.flag, 1)); }
    g.computeBoundingSphere();
    return g;
  }
}

export function buildTrackMeshes(tr: Track, colors: { under: string; wall: string }, low: boolean): TrackMeshes {
  const { n, P, N, B, flags, half: H } = tr;
  const pt = (i: number, u: number, h: number) => [P[i * 3] + B[i * 3] * u + N[i * 3] * h, P[i * 3 + 1] + B[i * 3 + 1] * u + N[i * 3 + 1] * h, P[i * 3 + 2] + B[i * 3 + 2] * u + N[i * 3 + 2] * h];
  const nrm = (i: number) => [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
  // which samples become rows
  const sel: number[] = [], far = low ? 3 : 2;
  let last = -99;
  for (let i = 0; i < n; i++) {
    const f = flags[i], edge = i === 0 || i === n - 1 || (f & EDGE_FLAGS) !== (flags[i - 1] & EDGE_FLAGS) || (i + 1 < n && (flags[i + 1] & EDGE_FLAGS) !== (f & EDGE_FLAGS));
    const fine = (f & (F_LOOP | F_WALLRIDE | F_HELIX)) !== 0 || Math.abs(tr.kLat[i]) > 1 / 38 || Math.abs(tr.kNor[i]) > 1 / 45;
    if (edge || i - last >= (fine ? 1 : far)) { sel.push(i); last = i; }
  }
  const top = new Acc(true), body = new Acc(false);
  const under = new THREE.Color(colors.under), wall = new THREE.Color(colors.wall), glow = new THREE.Color(GLOW_KEY), dark = new THREE.Color(colors.under).multiplyScalar(0.62);
  const wallTop = wall.clone().lerp(new THREE.Color("#ffffff"), 0.12);
  // the cross-section, left to right: kerb lip, kerb inner, road, kerb inner, kerb lip, then down the right side, under, up the left
  const KH = 0.1, SIDE = -0.32, BOT = -1.5, IN = 0.7, WH = 1.25, WT = 0.45;
  const sec = [[-H, KH], [-H + 1.3, 0], [H - 1.3, 0], [H, KH], [H, SIDE], [H - IN, BOT], [-H + IN, BOT], [-H, SIDE]];
  const cap = (i: number, dir: number) => {
    const ps = sec.map(([u, h]) => pt(i, u, h));
    for (let k = 1; k < ps.length - 1; k++) { if (dir > 0) body.tri(ps[0], ps[k], ps[k + 1], dark); else body.tri(ps[0], ps[k + 1], ps[k], dark); }
  };
  for (let k = 0; k < sel.length - 1; k++) {
    const a = sel[k], b = sel[k + 1], fa = flags[a];
    if (!(fa & F_SURF) || !(flags[b] & F_SURF)) continue;
    const fv = fa & (F_START | F_FINISH) ? 3 : fa & F_CP ? 2 : fa & F_BOOST ? 1 : fa & F_LIP ? 4 : fa & F_TUNNEL ? 5 : 0;
    // the surface: three strips (kerb, road, kerb) with smooth up-normals
    for (let s = 0; s < 3; s++) {
      const [u0, h0] = sec[s], [u1, h1] = sec[s + 1];
      const A0 = pt(a, u0, h0), A1 = pt(a, u1, h1), B0 = pt(b, u0, h0), B1 = pt(b, u1, h1), na = nrm(a), nb = nrm(b);
      top.tri(A0, A1, B0, null, na, na, nb, [u0, a], [u1, a], [u0, b], fv);
      top.tri(A1, B1, B0, null, na, nb, nb, [u1, a], [u1, b], [u0, b], fv);
    }
    // the slab: glowing edge strips, chamfered sides and the underside
    for (let s = 3; s < sec.length; s++) {
      const [u0, h0] = sec[s], [u1, h1] = sec[(s + 1) % sec.length];
      if (s === 3 || s === 7) body.quad(pt(a, u0, h0), pt(a, u1, h1), pt(b, u0, h0), pt(b, u1, h1), glow);
      else body.quad(pt(a, u0, h0), pt(a, u1, h1), pt(b, u0, h0), pt(b, u1, h1), s === 5 ? dark : under);
    }
    // walls
    for (const side of [-1, 1]) {
      if (!(fa & (side < 0 ? F_WALL_L : F_WALL_R))) continue;
      const ui = side * H, uo = side * (H + WT);
      body.quad(pt(a, ui, KH), pt(a, ui, WH), pt(b, ui, KH), pt(b, ui, WH), wall);
      body.quad(pt(a, ui, WH), pt(a, ui + side * 0.08, WH + 0.06), pt(b, ui, WH), pt(b, ui + side * 0.08, WH + 0.06), wallTop);
      body.quad(pt(a, ui + side * 0.08, WH + 0.06), pt(a, uo, WH + 0.06), pt(b, ui + side * 0.08, WH + 0.06), pt(b, uo, WH + 0.06), glow);
      body.quad(pt(a, uo, WH + 0.06), pt(a, uo, SIDE), pt(b, uo, WH + 0.06), pt(b, uo, SIDE), wall);
      body.quad(pt(a, uo, SIDE), pt(a, ui, SIDE), pt(b, uo, SIDE), pt(b, ui, SIDE), dark);
    }
  }
  // solid ends where the road breaks off (jumps) and at both ends of the course
  for (let i = 0; i < n; i++) {
    if (!(flags[i] & F_SURF)) continue;
    if (i === 0 || !(flags[i - 1] & F_SURF)) cap(i, -1);
    if (i === n - 1 || !(flags[i + 1] & F_SURF)) cap(i, 1);
  }
  // spots: pillars, tunnel arches and trackside posts
  const pillars: number[] = [], arches: number[] = [], posts: Spot[] = [];
  for (let i = tr.gridS - 20; i < n; i += 18) {
    if (i < 0) continue;
    const f = flags[i];
    if (f & F_SURF && !(f & (F_LOOP | F_WALLRIDE)) && N[i * 3 + 1] > 0.78) pillars.push(i);
  }
  for (let i = 0; i < n; i += 6) if (flags[i] & F_TUNNEL && flags[i] & F_SURF) arches.push(i);
  let side = 1;
  for (let i = tr.gridS + 30; i < tr.finishS - 10; i += 44) {
    const f = flags[i];
    if (!(f & F_SURF) || f & (F_LOOP | F_WALLRIDE | F_TUNNEL | F_HELIX) || N[i * 3 + 1] < 0.9 || Math.abs(tr.kLat[i]) > 1 / 60) continue;
    posts.push({ i, side }); side = -side;
  }
  return { top: top.build(), body: body.build(), pillars, arches, posts };
}
