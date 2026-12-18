// Brinefire Corsairs' models, all built from code. Ships: a hull lofted from twelve cross-sections (a flared rail with
// a painted wale, planked sides, a red-brown bottom, a raised poop deck and forecastle, gunports, a transom with lit
// stern windows and lanterns), masts with yards and a crow's nest, billowing square sails with a livery stripe, a jib on
// the bowsprit, a fluttering black flag, and figureheads (a dragon on the Wyrm, a lantern on the Phantom). Cannons and
// crew are separate small models drawn at every ship's gunports and decks, so a ship's guns recoil when it fires. The
// sea's monsters (a kraken with eight tentacles, a sea serpent, a volcano turtle, a leviathan) are built of parts the
// game moves every frame. Island props, forts and floating loot finish the set. "@a" / "@b" parts take each instance's
// colours; gl() parts glow; leaf() parts sway in the wind.
import * as THREE from "three";
import { box, cone, cyl, ico, merge, paint, sph, tor, plate, type G } from "./kit";

export const gl = (g: G): G => { const p = g.attributes.paint as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setX(i, 3); return g; };
export const leaf = (g: G): G => { const p = g.attributes.paint as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setX(i, 4); return g; };
const WOOD = "#8a5a34", DARKWOOD = "#5a3a22", DECK = "#b38552", IRON = "#2a2a30", ROPE = "#6a5238", BOTTOM = "#5a2a20", GOLD = "#e8b84a", LAMP = "#ffcf6a";

// ---------------------------------------------------------------- the hull loft
interface Buf { pos: number[]; col: number[]; pnt: number[] }
const tc = new THREE.Color();
function tri(b: Buf, a: number[], c: number[], d: number[], color: string) {
  let ch = 0; if (color.startsWith("@")) { ch = color[1] === "a" ? 1 : 2; tc.setRGB(1, 1, 1); } else tc.set(color);
  for (const p of [a, c, d]) { b.pos.push(p[0], p[1], p[2]); b.col.push(tc.r, tc.g, tc.b); b.pnt.push(ch); }
}
function quad(b: Buf, a: number[], c: number[], d: number[], e: number[], color: string) { tri(b, a, c, d, color); tri(b, a, d, e, color); }
function toGeo(b: Buf): G {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(b.pos), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(b.col), 3));
  g.setAttribute("paint", new THREE.BufferAttribute(new Float32Array(b.pnt), 1));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((b.pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}
export interface HullSpec { len: number; beam: number; depth: number; deck: number; bowRise: number; sternRise: number; transom: number; flat?: boolean }
/** a lofted hull, bow toward +z, the waterline at y = 0 */
export function hullLoft(h: HullSpec): G {
  const b: Buf = { pos: [], col: [], pnt: [] }, N = 13;
  const secs: number[][][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = -h.len / 2 + t * h.len;
    const w = (h.beam / 2) * (h.flat ? (t < 0.9 ? 1 : 1 - (t - 0.9) * 4) : t < 0.42 ? h.transom + (1 - h.transom) * Math.sin((t / 0.42) * Math.PI / 2) : Math.max(0.04, Math.pow(Math.max(0, Math.cos(((t - 0.42) / 0.58) * Math.PI / 2)), 0.75)));
    const sy = h.deck + h.bowRise * Math.pow(t, 3) + h.sternRise * Math.pow(1 - t, 4);
    const D = h.depth * (t > 0.88 ? 1 - ((t - 0.88) / 0.12) * 0.55 : t < 0.06 ? 0.75 + t * 4 : 1);
    const keel = h.flat ? -D * 0.6 : -D;
    // the half section from the rail down to the keel
    secs.push([[w, sy], [w * 1.04, sy - (sy + D) * 0.22], [w * 1.0, sy * 0.32], [w * 0.95, -D * 0.22], [w * 0.66, -D * 0.72], [0.02, keel]].map(([x, y]) => [x, y, z]));
  }
  const band = ["@b", "@a", "@a", BOTTOM, BOTTOM];
  for (let i = 0; i < N; i++) {
    const A = secs[i], B = secs[i + 1];
    for (let k = 0; k < 5; k++) {
      const a0 = A[k], a1 = A[k + 1], b0 = B[k], b1 = B[k + 1];
      quad(b, a0, a1, b1, b0, band[k]);
      quad(b, [-a0[0], a0[1], a0[2]], [-b0[0], b0[1], b0[2]], [-b1[0], b1[1], b1[2]], [-a1[0], a1[1], a1[2]], band[k]);
    }
    // the deck, a little below the rail
    const da = A[0], db = B[0], dy = -0.18;
    quad(b, [-da[0] * 0.96, da[1] + dy, da[2]], [da[0] * 0.96, da[1] + dy, da[2]], [db[0] * 0.96, db[1] + dy, db[2]], [-db[0] * 0.96, db[1] + dy, db[2]], DECK);
    // the inner bulwark
    quad(b, [da[0] * 0.96, da[1], da[2]], [da[0] * 0.96, da[1] + dy, da[2]], [db[0] * 0.96, db[1] + dy, db[2]], [db[0] * 0.96, db[1], db[2]], DARKWOOD);
    quad(b, [-da[0] * 0.96, da[1], da[2]], [-db[0] * 0.96, db[1], db[2]], [-db[0] * 0.96, db[1] + dy, db[2]], [-da[0] * 0.96, da[1] + dy, da[2]], DARKWOOD);
    // the rail cap
    quad(b, [da[0] * 0.96, da[1], da[2]], [db[0] * 0.96, db[1], db[2]], [db[0], db[1], db[2]], [da[0], da[1], da[2]], "@b");
    quad(b, [-da[0], da[1], da[2]], [-db[0], db[1], db[2]], [-db[0] * 0.96, db[1], db[2]], [-da[0] * 0.96, da[1], da[2]], "@b");
  }
  // the transom: a flat stern, dark below
  const S = secs[0];
  for (let k = 0; k < 5; k++) { const a = S[k], c = S[k + 1]; quad(b, [-a[0], a[1], a[2]], [a[0], a[1], a[2]], [c[0], c[1], c[2]], [-c[0], c[1], c[2]], k < 2 ? "@a" : k < 3 ? DARKWOOD : BOTTOM); }
  return toGeo(b);
}

// ---------------------------------------------------------------- sails
/** a square sail facing forward (+z) with billow coordinates (u across, v up); a sub-rectangle u0..u1 / v0..v1 for stripes */
function sailRect(w: number, h: number, x: number, y: number, z: number, c: string, u0 = 0, u1 = 1, v0 = 0, v1 = 1, dz = 0): G {
  const sx = 5, sy = 4;
  const g = new THREE.PlaneGeometry(w * (u1 - u0), h * (v1 - v0), sx, sy);
  const p = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const u = u0 + (p.getX(i) / (w * (u1 - u0)) + 0.5) * (u1 - u0), v = v0 + (p.getY(i) / (h * (v1 - v0)) + 0.5) * (v1 - v0);
    uv[i * 2] = u; uv[i * 2 + 1] = v;
    p.setXYZ(i, x + (u - 0.5) * w * (1 - (1 - v) * 0.12), y + (v - 0.5) * h, z + dz);
  }
  const out = paint(g, c);
  out.setAttribute("sail", new THREE.BufferAttribute(new Float32Array(uv.length), 2));
  // paint() made it non-indexed: recompute the billow coordinates from the positions
  const q = out.attributes.position as THREE.BufferAttribute, s = out.attributes.sail as THREE.BufferAttribute;
  for (let i = 0; i < q.count; i++) { const v = (q.getY(i) - y) / h + 0.5, u = ((q.getX(i) - x) / (w * (1 - (1 - v) * 0.12))) + 0.5; s.setXY(i, Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))); }
  return out;
}
const noBillow = (g: G): G => { g.setAttribute("sail", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
function flag(x: number, y: number, z: number, s: number, c: string, skull: boolean): G[] {
  const P: G[] = [];
  const f = new THREE.PlaneGeometry(1.4 * s, 0.9 * s, 4, 2); f.rotateY(Math.PI / 2); f.translate(x, y, z - 0.7 * s);
  const fg = paint(f, c); leaf(fg);
  // flag flutter: the distance from the mast goes into sail.x
  const sa = new Float32Array(fg.attributes.position.count * 2), p = fg.attributes.position;
  for (let i = 0; i < p.count; i++) sa[i * 2] = Math.min(1, Math.abs(p.getZ(i) - z) / (1.4 * s));
  fg.setAttribute("sail", new THREE.BufferAttribute(sa, 2)); P.push(fg);
  if (skull) {
    const sk = paint(new THREE.CircleGeometry(0.2 * s, 6), "#f4f0e8"); sk.rotateY(Math.PI / 2); sk.translate(x + 0.02, y + 0.06 * s, z - 0.7 * s); leaf(sk);
    const sa2 = new Float32Array(sk.attributes.position.count * 2).fill(0.5); sk.setAttribute("sail", new THREE.BufferAttribute(sa2, 2)); P.push(sk);
  }
  return P;
}

// ---------------------------------------------------------------- ships
export type ShipKind = "skiff" | "sloop" | "cutter" | "brig" | "frigate" | "galleon" | "corvette" | "phantom" | "wyrm" | "fireship" | "gunboat" | "merchant" | "flagship";
export interface ShipModel { body: G; sails: G; len: number; beam: number; deckY: number; guns: number; gunY: number; gunZ0: number; gunZ1: number; crew: [number, number, number][]; masts: number; mastTop: number; sternZ: number }
interface Spec { hull: HullSpec; masts: { z: number; h: number; sails: number; w: number }[]; guns: number; castle: number; fore: number; bowsprit: number; extra?: "dragon" | "lantern" | "barrels" | "mortar" | "gold" | "oars" | "crown" }
const SPECS: Record<ShipKind, Spec> = {
  skiff: { hull: { len: 7, beam: 2.4, depth: 0.9, deck: 0.7, bowRise: 0.5, sternRise: 0.2, transom: 0.6 }, masts: [{ z: 0.6, h: 6, sails: 1, w: 3.2 }], guns: 1, castle: 0, fore: 0, bowsprit: 1.5, extra: "oars" },
  sloop: { hull: { len: 10, beam: 3.4, depth: 1.2, deck: 1.0, bowRise: 0.7, sternRise: 0.4, transom: 0.65 }, masts: [{ z: 0.8, h: 9, sails: 2, w: 4.6 }], guns: 2, castle: 2.6, fore: 0, bowsprit: 3 },
  cutter: { hull: { len: 12, beam: 3.6, depth: 1.3, deck: 1.05, bowRise: 0.8, sternRise: 0.45, transom: 0.6 }, masts: [{ z: 1.2, h: 11, sails: 2, w: 5 }], guns: 3, castle: 2.8, fore: 0, bowsprit: 4 },
  brig: { hull: { len: 14, beam: 4.4, depth: 1.5, deck: 1.2, bowRise: 0.9, sternRise: 0.6, transom: 0.7 }, masts: [{ z: 3, h: 12, sails: 3, w: 5.6 }, { z: -2.6, h: 11, sails: 2, w: 5.2 }], guns: 4, castle: 3.2, fore: 2.2, bowsprit: 4.5 },
  frigate: { hull: { len: 17, beam: 5, depth: 1.7, deck: 1.4, bowRise: 1.0, sternRise: 0.8, transom: 0.72 }, masts: [{ z: 4.5, h: 13, sails: 3, w: 6 }, { z: 0, h: 15, sails: 3, w: 6.8 }, { z: -4.6, h: 11.5, sails: 2, w: 5.4 }], guns: 5, castle: 3.8, fore: 2.6, bowsprit: 5 },
  galleon: { hull: { len: 20, beam: 6, depth: 2.0, deck: 1.6, bowRise: 1.3, sternRise: 1.4, transom: 0.78 }, masts: [{ z: 5.5, h: 14, sails: 3, w: 6.6 }, { z: 0.5, h: 17, sails: 3, w: 7.6 }, { z: -5, h: 13, sails: 2, w: 6 }], guns: 6, castle: 5.2, fore: 3.2, bowsprit: 5.5, extra: "gold" },
  corvette: { hull: { len: 16, beam: 4.4, depth: 1.5, deck: 1.3, bowRise: 0.9, sternRise: 0.6, transom: 0.66 }, masts: [{ z: 3.4, h: 14, sails: 3, w: 6 }, { z: -2.8, h: 13, sails: 3, w: 5.6 }], guns: 5, castle: 3.4, fore: 2.2, bowsprit: 5.5, extra: "lantern" },
  phantom: { hull: { len: 19, beam: 5.4, depth: 1.8, deck: 1.5, bowRise: 1.2, sternRise: 1.2, transom: 0.74 }, masts: [{ z: 5, h: 14, sails: 3, w: 6.4 }, { z: 0, h: 16, sails: 3, w: 7.2 }, { z: -5, h: 12, sails: 2, w: 5.8 }], guns: 7, castle: 4.6, fore: 3, bowsprit: 5.5, extra: "lantern" },
  wyrm: { hull: { len: 22, beam: 6.2, depth: 2.0, deck: 1.7, bowRise: 1.6, sternRise: 1.3, transom: 0.74 }, masts: [{ z: 6, h: 15, sails: 3, w: 7 }, { z: 0.5, h: 18, sails: 3, w: 8 }, { z: -5.5, h: 14, sails: 3, w: 6.6 }], guns: 8, castle: 5, fore: 3.4, bowsprit: 3, extra: "dragon" },
  fireship: { hull: { len: 9, beam: 3.2, depth: 1.1, deck: 0.95, bowRise: 0.6, sternRise: 0.35, transom: 0.65 }, masts: [{ z: 0.6, h: 8, sails: 2, w: 4.2 }], guns: 0, castle: 0, fore: 0, bowsprit: 2.6, extra: "barrels" },
  gunboat: { hull: { len: 9, beam: 4.2, depth: 1.0, deck: 0.9, bowRise: 0.25, sternRise: 0.25, transom: 0.95, flat: true }, masts: [], guns: 0, castle: 0, fore: 0, bowsprit: 0, extra: "mortar" },
  merchant: { hull: { len: 18, beam: 6, depth: 1.9, deck: 1.5, bowRise: 1.0, sternRise: 1.1, transom: 0.8 }, masts: [{ z: 4, h: 14, sails: 3, w: 6.6 }, { z: -3.6, h: 13, sails: 2, w: 6 }], guns: 2, castle: 4, fore: 2.6, bowsprit: 5, extra: "gold" },
  flagship: { hull: { len: 30, beam: 8.6, depth: 2.6, deck: 2.1, bowRise: 1.8, sternRise: 2.2, transom: 0.8 }, masts: [{ z: 8.5, h: 19, sails: 3, w: 9 }, { z: 1, h: 23, sails: 4, w: 10.5 }, { z: -7, h: 18, sails: 3, w: 8.6 }], guns: 9, castle: 7.4, fore: 4.6, bowsprit: 7, extra: "crown" },
};
export function shipModel(kind: ShipKind): ShipModel {
  const S = SPECS[kind], H = S.hull, L = H.len, B: G[] = [], SA: G[] = [];
  B.push(hullLoft(H));
  const deckY = H.deck - 0.18;
  const rail = (t: number) => (H.beam / 2) * (t < 0.42 ? H.transom + (1 - H.transom) * Math.sin((t / 0.42) * Math.PI / 2) : Math.max(0.04, Math.pow(Math.max(0, Math.cos(((t - 0.42) / 0.58) * Math.PI / 2)), 0.75)));
  // the poop deck and its cabin with lit stern windows
  if (S.castle > 0) {
    const cz = -L / 2 + S.castle / 2, w = rail(0.12) * 1.9;
    B.push(box(w, 1.2, S.castle, "@a", 0, deckY + 0.6, cz), box(w + 0.2, 0.12, S.castle + 0.2, "@b", 0, deckY + 1.24, cz), box(w - 0.1, 0.04, S.castle - 0.2, DECK, 0, deckY + 1.31, cz), box(w * 0.95, 0.45, 0.12, "@b", 0, deckY + 1.55, -L / 2 + 0.1));
    for (let k = -1; k <= 1; k++) B.push(gl(box(0.42, 0.5, 0.06, LAMP, k * w * 0.28, deckY + 0.55, -L / 2 - 0.02)));
    B.push(cyl(0.14, 0.14, 1.4, IRON, 0, deckY + 2.1, -L / 2 + 0.3), gl(sph(0.28, LAMP, 0, deckY + 2.95, -L / 2 + 0.3, 1, 1.3, 1, 6)));
    // the wheel
    B.push(tor(0.42, 0.05, DARKWOOD, 0, deckY + 1.95, cz + S.castle * 0.25, 0, 0, 0, 10), box(0.08, 0.6, 0.08, DARKWOOD, 0, deckY + 1.55, cz + S.castle * 0.25));
  }
  if (S.fore > 0) { const fz = L / 2 - S.fore / 2 - 1.2, w = rail(0.78) * 1.85; B.push(box(w, 0.7, S.fore, "@a", 0, deckY + 0.35, fz), box(w + 0.15, 0.12, S.fore + 0.15, "@b", 0, deckY + 0.75, fz), box(w - 0.1, 0.04, S.fore - 0.2, DECK, 0, deckY + 0.82, fz)); }
  // gunports along both sides
  const gz0 = -L / 2 + (S.castle > 0 ? S.castle + 0.6 : 1.4), gz1 = L / 2 - (S.fore > 0 ? S.fore + 1.6 : 2.2), gunY = H.deck * 0.55;
  const ports = Math.max(S.guns + (kind === "skiff" || kind === "fireship" || kind === "gunboat" ? 0 : 3), S.guns);
  for (let i = 0; i < ports; i++) {
    const z = ports === 1 ? (gz0 + gz1) / 2 : gz0 + ((gz1 - gz0) * i) / (ports - 1), t = (z + L / 2) / L, x = rail(t) * 1.03;
    for (const sd of [-1, 1]) B.push(box(0.06, 0.48, 0.56, "#1a1210", sd * (x + 0.01), gunY, z));
  }
  // masts, yards, the crow's nest, sails, a flag
  let top = 0;
  for (const [mi, m] of S.masts.entries()) {
    const mz = m.z, r = 0.13 + L * 0.006;
    B.push(cyl(r * 0.7, r, m.h, WOOD, 0, deckY + m.h / 2, mz, 0, 0, 0, 7));
    top = Math.max(top, deckY + m.h);
    const sh = (m.h * 0.82) / m.sails;
    for (let s = 0; s < m.sails; s++) {
      const w = m.w * (1 - s * 0.16), y0 = deckY + 2.2 + s * sh, h = sh * 0.92;
      B.push(cyl(0.07, 0.07, w * 1.08, DARKWOOD, 0, y0 + h, mz + 0.18, 0, 0, Math.PI / 2, 5));
      SA.push(sailRect(w, h, 0, y0 + h / 2, mz + 0.3, "@a"));
      if (s === 0 || (s === 1 && m.sails === 2)) SA.push(sailRect(w, h, 0, y0 + h / 2, mz + 0.31, "@b", 0, 1, 0.42, 0.62, 0.012));
    }
    if (m.h > 10) B.push(cyl(0.55, 0.45, 0.4, DARKWOOD, 0, deckY + m.h * 0.78, mz, 0, 0, 0, 8));
    // shrouds: rope ladders from the rail to the mast
    for (const sd of [-1, 1]) { const x = rail((mz + L / 2) / L) * 0.95, len = Math.hypot(m.h * 0.75, x); B.push(box(0.05, len, 0.05, ROPE, sd * x / 2, deckY + m.h * 0.37, mz - 0.4, 0, 0, -sd * Math.atan2(x, m.h * 0.75))); }
    if (mi === (S.masts.length > 1 ? 1 : 0)) SA.push(...flag(0, deckY + m.h + 0.55, mz, kind === "flagship" ? 2 : 1, "#141418", kind !== "merchant"));
  }
  // the bowsprit and the jib
  if (S.bowsprit > 0) {
    const by = H.deck + H.bowRise * 0.9, bz = L / 2 - 0.4;
    B.push(cyl(0.09, 0.14, S.bowsprit, WOOD, 0, by + 0.5, bz + S.bowsprit * 0.4, Math.PI / 2 - 0.32, 0, 0, 6));
    const m0 = S.masts.reduce((a, m) => (m.z > a.z ? m : a), S.masts[0] ?? { z: 0, h: 6, sails: 1, w: 3 });
    const tz = bz + S.bowsprit * 0.8, ty = by + 0.5 + S.bowsprit * 0.32;
    SA.push(noBillow(plate([[0, tz - m0.z - 0.5], [0, 0.6], [m0.h * 0.62, 0.6]].map(([a, b2]) => [a, b2]) as [number, number][], 0.04, "@a", 0, 0, 0)));
    // a plate's outline is in x (here: up) and z: turn it upright
    const jib = SA[SA.length - 1]; jib.rotateZ(Math.PI / 2); jib.translate(0, ty - 0.4, m0.z + 0.4);
  }
  // the figureheads and deck extras
  switch (S.extra) {
    case "dragon": {
      const bz = L / 2 + 0.3, by = H.deck + H.bowRise;
      B.push(cyl(0.45, 0.8, 3.2, "@b", 0, by + 0.8, bz + 0.6, 0.6, 0, 0, 7), sph(0.85, "@b", 0, by + 2.2, bz + 1.6, 1, 0.8, 1.5, 7), cone(0.5, 1.6, "@b", 0, by + 2.0, bz + 2.9, Math.PI / 2, 0, 0, 6));
      for (const sd of [-1, 1]) B.push(cone(0.18, 1.3, GOLD, sd * 0.45, by + 2.9, bz + 1.1, -0.6, 0, sd * 0.3, 5), gl(sph(0.16, "#ffd23a", sd * 0.45, by + 2.4, bz + 2.2, 1, 1, 1, 5)));
      for (let k = 0; k < 6; k++) B.push(cone(0.3, 1.1, "@b", 0, H.deck + 0.4, -L / 2 + 2 + k * 3, 0, 0, 0, 4));
      B.push(gl(sph(0.4, "#ff8a2a", 0, by + 1.95, bz + 3.4, 1, 1, 1, 6)));
      break;
    }
    case "lantern": for (const z of [-L * 0.2, L * 0.15, L * 0.38]) B.push(cyl(0.05, 0.05, 1.2, IRON, 0, deckY + 0.6, z), gl(sph(0.26, "#a8ffd8", 0, deckY + 1.35, z, 1, 1.3, 1, 6))); break;
    case "barrels": for (let k = 0; k < 7; k++) { const x = ((k % 3) - 1) * 0.9, z = -2 + Math.floor(k / 3) * 1.2; B.push(cyl(0.38, 0.38, 0.9, "#7a4a2a", x, deckY + 0.45 + (k === 6 ? 0.9 : 0), z, 0, 0, 0, 8), tor(0.39, 0.04, IRON, x, deckY + 0.7 + (k === 6 ? 0.9 : 0), z, Math.PI / 2, 0, 0, 8)); } B.push(gl(sph(0.16, "#ff7a2a", 0, deckY + 2.3, -0.8, 1, 1, 1, 5))); break;
    case "mortar": B.push(cyl(0.9, 1.1, 1.0, IRON, 0, deckY + 0.6, 0.5, -0.5, 0, 0, 10), cyl(0.7, 0.7, 0.3, "#1a1a1e", 0, deckY + 1.15, 0.9, -0.5, 0, 0, 10), box(2.6, 0.5, 2.6, DARKWOOD, 0, deckY + 0.25, 0.5)); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) B.push(box(0.6, 0.4, 0.9, "#a8946a", sd * 1.7, deckY + 0.2, -2.6 + k * 1.1)); break;
    case "gold": B.push(box(1.0, 0.7, 0.7, "#8a5a2a", 0.6, deckY + 0.35, 1.2), box(1.02, 0.12, 0.72, GOLD, 0.6, deckY + 0.66, 1.2), gl(box(0.8, 0.12, 0.5, "#ffe14a", 0.6, deckY + 0.78, 1.2))); break;
    case "crown": B.push(cyl(1.6, 1.2, 1.2, GOLD, 0, deckY + S.castle * 0 + 3.2, -L / 2 + 3, 0, 0, 0, 8)); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; B.push(cone(0.3, 0.9, GOLD, Math.sin(a) * 1.4, deckY + 4.2, -L / 2 + 3 + Math.cos(a) * 1.4, 0, 0, 0, 4)); } B.push(gl(sph(0.4, "#ff3a4a", 0, deckY + 4.4, -L / 2 + 3, 1, 1, 1, 6))); break;
    case "oars": for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) B.push(box(2.4, 0.07, 0.16, DARKWOOD, sd * 1.9, 0.2, -1.6 + k * 1.3, 0, 0, sd * 0.35)); break;
  }
  const crew: [number, number, number][] = [];
  const nCrew = Math.min(8, 2 + Math.floor(L / 3.5));
  for (let i = 0; i < nCrew; i++) { const t = 0.2 + (i / nCrew) * 0.62, z = -L / 2 + t * L, x = (i % 2 ? 1 : -1) * rail(t) * 0.45; crew.push([x, deckY, z]); }
  if (S.castle > 0) crew.push([0, deckY + 1.3, -L / 2 + S.castle * 0.75]);
  const body = merge(B), sails = SA.length ? merge(SA) : noBillow(box(0.01, 0.01, 0.01, "@a", 0, -5, 0));
  return { body, sails, len: L, beam: H.beam, deckY, guns: S.guns, gunY, gunZ0: gz0, gunZ1: gz1, crew, masts: S.masts.length, mastTop: top, sternZ: -L / 2 };
}
/** where gun i of n sits along a ship (z) and how far out (x) */
export function gunAt(m: ShipModel, i: number, n: number) { const z = n <= 1 ? (m.gunZ0 + m.gunZ1) / 2 : m.gunZ0 + ((m.gunZ1 - m.gunZ0) * i) / (n - 1); return z; }

/** a cannon pointing out to starboard (+x), its breech at the origin */
export function cannonModel(): G {
  return merge([cyl(0.13, 0.17, 1.3, IRON, 0.65, 0, 0, 0, 0, Math.PI / 2, 8), cyl(0.18, 0.18, 0.1, "#3a3a42", 1.28, 0, 0, 0, 0, Math.PI / 2, 8), sph(0.18, IRON, 0.02, 0, 0, 1, 1, 1, 6), box(0.8, 0.28, 0.6, DARKWOOD, 0.3, -0.22, 0)]);
}
/** a sailor: shirt "@a", headscarf "@b" */
export function sailorModel(): G {
  return merge([box(0.34, 0.5, 0.22, "#3a2a22", 0, 0.25, 0), cyl(0.21, 0.25, 0.55, "@a", 0, 0.78, 0, 0, 0, 0, 6), sph(0.17, "#e8b48a", 0, 1.2, 0, 1, 1.05, 1, 6), sph(0.18, "@b", 0, 1.27, -0.02, 1, 0.6, 1, 6), box(0.09, 0.45, 0.09, "#e8b48a", 0.27, 0.78, 0.02, 0, 0, 0.25), box(0.09, 0.45, 0.09, "#e8b48a", -0.27, 0.78, 0.02, 0, 0, -0.25)]);
}

// ---------------------------------------------------------------- sea monster parts (bow toward +z; "@a" skin, "@b" belly / plates)
export function krakenHead(): G {
  return merge([sph(4.2, "@a", 0, 2.6, 0, 1, 1.25, 1.1, 10), sph(3.6, "@b", 0, 0.6, 1.4, 1.05, 0.6, 1, 9), sph(2.4, "@a", 0, 6.2, -1.6, 1, 1.4, 1, 8),
    ...[-1, 1].flatMap((sd) => [sph(0.95, "#f4f0d8", sd * 1.9, 3.0, 3.4, 1, 1.1, 0.6, 8), gl(sph(0.5, "#ffd23a", sd * 2.0, 3.0, 3.85, 1, 1.3, 0.5, 7)), sph(0.24, "#140a08", sd * 2.02, 3.0, 4.05, 0.5, 1.4, 0.4, 5)]),
    ...Array.from({ length: 6 }, (_, k) => sph(0.4, "@b", Math.sin(k) * 2.8, 4 + k * 0.5, -2 + Math.cos(k * 2) * 1.5, 1, 1, 1, 5))]);
}
/** one tentacle segment, 1 m long along +y, with suckers */
export function tentacleSeg(): G { return merge([cyl(0.36, 0.5, 1.05, "@a", 0, 0.5, 0, 0, 0, 0, 7), sph(0.13, "@b", 0, 0.3, 0.42, 1, 1, 0.5, 5), sph(0.11, "@b", 0, 0.75, 0.36, 1, 1, 0.5, 5)]); }
export function serpentHead(): G {
  return merge([sph(1.8, "@a", 0, 0, 0, 1, 0.8, 1.6, 9), cone(1.2, 2.8, "@a", 0, -0.1, 3.2, Math.PI / 2, 0, 0, 8), box(2.0, 0.4, 3.0, "@b", 0, -0.95, 1.8, 0.12, 0, 0),
    ...[-1, 1].flatMap((sd) => [gl(sph(0.4, "#ffe14a", sd * 1.05, 0.55, 1.6, 0.7, 1, 1, 6)), cone(0.32, 2.2, "#e8e0c8", sd * 0.9, 1.0, -0.8, -0.9, 0, sd * 0.35, 5), plate([[0, 0], [1.6, -0.6], [1.8, 1.2]], 0.1, "@b", sd * 1.5, 0.3, 0.2, 0, 0, sd * 1.2)]),
    ...Array.from({ length: 4 }, (_, k) => cone(0.14, 0.6, "#f4f0e0", (k % 2 ? 0.5 : -0.5) * (1 - k * 0.15), -0.7, 2.2 + k * 0.6, Math.PI, 0, 0, 4))]);
}
export function serpentSeg(): G { return merge([sph(1.5, "@a", 0, 0, 0, 1, 1, 1.3, 9), sph(1.3, "@b", 0, -0.55, 0, 1, 0.6, 1.25, 8), plate([[0, -1], [1.4, 0.2], [0, 1]], 0.12, "@b", 0, 1.15, 0, 0, 0, Math.PI / 2)]); }
export function turtleModel(): G {
  return merge([ico(7.5, "@a", 0, 1.4, 0, 1, 0.55, 1.15, 1), ico(7.7, "@b", 0, -0.6, 0, 1.02, 0.25, 1.17, 1),
    cone(4.2, 5.5, "#3a2e2e", 0, 6.4, -0.6, 0, 0, 0, 9), gl(cyl(1.9, 2.2, 0.6, "#ff6a1a", 0, 9.0, -0.6, 0, 0, 0, 9)),
    ...Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * Math.PI * 2; return gl(box(0.5, 2.6, 0.12, "#ff8a2a", Math.sin(a) * 2.6, 6.4, -0.6 + Math.cos(a) * 2.6, 0.3 * Math.cos(a), a, 0)); }),
    sph(2.0, "@b", 0, 0.8, 8.8, 1, 0.85, 1.25, 8), ...[-1, 1].flatMap((sd) => [gl(sph(0.35, "#ffd23a", sd * 0.95, 1.4, 10.1, 1, 1, 0.6, 6)), plate([[0, 0], [4.5, -1.2], [4.8, 1.4], [1, 2]], 0.4, "@b", sd * 5.8, -0.4, 4.2, 0, sd * 0.5, sd * -0.15), plate([[0, 0], [3.2, -0.6], [3, 1.4]], 0.4, "@b", sd * 5.6, -0.4, -5.4, 0, sd * 2.4, sd * -0.15)])]);
}
export function leviHead(): G {
  return merge([sph(4.5, "@a", 0, 0, 0, 1.05, 0.9, 1.8, 10), sph(4.1, "@b", 0, -1.4, 1.0, 1.0, 0.5, 1.6, 9), box(6.4, 0.8, 5.2, "@b", 0, -2.3, 4.2, 0.18, 0, 0),
    ...[-1, 1].flatMap((sd) => [gl(sph(0.6, "#7ae8ff", sd * 2.8, 1.0, 4.2, 0.6, 1, 1, 7)), cone(0.5, 3.4, "#e8f0ff", sd * 1.8, 3.0, -2.4, -1.1, 0, sd * 0.3, 5)]),
    ...Array.from({ length: 6 }, (_, k) => cone(0.3, 1.0, "#f4f4e8", (k - 2.5) * 0.85, -1.7, 7.0 - Math.abs(k - 2.5) * 0.4, Math.PI, 0, 0, 4))]);
}
export function leviSeg(): G { return merge([sph(3.4, "@a", 0, 0, 0, 1, 0.85, 1.3, 9), sph(3.1, "@b", 0, -1.1, 0, 1, 0.45, 1.25, 8), cone(0.8, 2.6, "@b", 0, 2.6, 0, -0.4, 0, 0, 5)]); }
export function leviTail(): G { return merge([sph(2.2, "@a", 0, 0, 0, 1, 0.8, 1.6, 8), plate([[-6, -2.4], [0, 1.2], [6, -2.4], [0, -0.6]], 0.5, "@a", 0, 0.2, -3.4, 0, 0, 0)]); }

// ---------------------------------------------------------------- islands and forts
export function palm(h: number, lean: number, leafC: string, trunk: string): G {
  const P: G[] = [];
  let x = 0, y = 0;
  const segs = 5;
  for (let i = 0; i < segs; i++) { const t = i / segs, dx = Math.sin(lean) * (h / segs) * (0.4 + t), dy = h / segs; P.push(cyl(0.26 - t * 0.08, 0.32 - t * 0.08, dy * 1.06, i % 2 ? trunk : new THREE.Color(trunk).multiplyScalar(0.85).getStyle(), x + dx / 2, y + dy / 2, 0, 0, 0, -Math.atan2(dx, dy), 6)); x += dx; y += dy; }
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; P.push(leaf(plate([[0, -0.35], [2.6, -0.15], [3.4, 0.4], [2.4, 0.5], [0, 0.35]], 0.06, k % 2 ? leafC : new THREE.Color(leafC).offsetHSL(0, 0, -0.06).getStyle(), x, y, 0, 0, -a, -0.45))); }
  P.push(sph(0.22, "#6a4a2a", x + 0.25, y - 0.25, 0.1, 1, 1, 1, 5), sph(0.22, "#6a4a2a", x - 0.15, y - 0.3, 0.2, 1, 1, 1, 5));
  return merge(P);
}
export function pine(h: number, c: string): G { return merge([cyl(0.2, 0.3, h * 0.35, "#5a3a22", 0, h * 0.17, 0, 0, 0, 0, 5), ...[0, 1, 2].map((k) => leaf(cone(h * (0.32 - k * 0.07), h * 0.42, k % 2 ? c : new THREE.Color(c).offsetHSL(0, 0, 0.05).getStyle(), 0, h * (0.36 + k * 0.22), 0, 0, k, 0, 7)))]); }
export function broadTree(h: number, c: string): G { return merge([cyl(0.3, 0.45, h * 0.6, "#5a3a22", 0, h * 0.3, 0, 0, 0, 0, 6), leaf(ico(h * 0.34, c, 0, h * 0.72, 0, 1.2, 0.85, 1.2, 0)), leaf(ico(h * 0.24, new THREE.Color(c).offsetHSL(0.02, 0, 0.06).getStyle(), h * 0.22, h * 0.86, 0.3, 1, 0.8, 1, 0))]); }
export function deadTree(h: number): G { return merge([cyl(0.18, 0.35, h, "#3a3430", 0, h / 2, 0, 0.1, 0, 0.12, 5), cyl(0.08, 0.14, h * 0.45, "#3a3430", 0.6, h * 0.75, 0, 0, 0, -0.9, 4), cyl(0.07, 0.12, h * 0.35, "#3a3430", -0.5, h * 0.62, 0.2, 0.3, 0, 0.9, 4), gl(sph(0.22, "#7affc0", 0.95, h * 0.9, 0, 1, 1.3, 1, 5))]); }
export function hut(c: string): G { return merge([box(3, 2, 3, "#c8a878", 0, 1.2, 0), box(0.9, 1.4, 0.06, "#3a2a1a", 0, 0.9, 1.52), cone(2.7, 2.2, c, 0, 3.3, 0, 0, Math.PI / 4, 0, 4), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => cyl(0.12, 0.12, 0.8, "#6a4a2a", a * 1.4, 0.0, b * 1.4, 0, 0, 0, 4)))]); }
export function rockModel(c: string): G { return merge([ico(1.4, c, 0, 0.6, 0, 1.3, 0.9, 1.1, 0), ico(0.9, new THREE.Color(c).offsetHSL(0, 0, 0.06).getStyle(), 1.0, 0.3, 0.5, 1, 0.8, 1, 0)]); }
export function crystalModel(c: string): G { return merge([gl(cone(0.7, 4.2, c, 0, 2.1, 0, 0, 0, 0.12, 5)), gl(cone(0.5, 2.8, c, 0.9, 1.3, 0.3, 0.2, 0, -0.35, 5)), gl(cone(0.4, 2.2, c, -0.8, 1.0, -0.2, -0.2, 0, 0.4, 5)), ico(1, "#2a1a3a", 0, 0.2, 0, 1.4, 0.5, 1.4, 0)]); }
export function pagoda(c: string): G { const P: G[] = [box(3.2, 2.2, 3.2, "#e8d8b8", 0, 1.1, 0)]; for (let k = 0; k < 3; k++) { const s = 1 - k * 0.22; P.push(cone(3.4 * s, 1.1, c, 0, 2.6 + k * 1.9, 0, 0, Math.PI / 4, 0, 4), box(2.4 * s, 1.2, 2.4 * s, "#e8d8b8", 0, 3.4 + k * 1.9, 0)); } P.push(cone(0.3, 1.8, GOLD, 0, 8.8, 0, 0, 0, 0, 5)); return merge(P); }
export function lanternPost(c: string): G { return merge([cyl(0.08, 0.1, 2.4, "#3a3430", 0, 1.2, 0, 0, 0, 0, 5), gl(box(0.4, 0.5, 0.4, c, 0, 2.5, 0)), cone(0.38, 0.3, "#2a2420", 0, 2.9, 0, 0, Math.PI / 4, 0, 4)]); }
export function ruin(c: string): G { return merge([cyl(0.6, 0.7, 4.2, c, 0, 2.1, 0, 0, 0, 0, 7), cyl(0.6, 0.7, 2.2, c, 2.6, 1.1, 0.4, 0, 0, 0.06, 7), box(4.2, 0.6, 1.2, c, 1.3, 4.3, 0), box(1.3, 0.8, 1.3, c, -1.8, 0.4, 1.2, 0, 0.6, 0.2)]); }
export function dock(): G { const P: G[] = [box(2.6, 0.2, 9, "#a8794a", 0, 0.9, 0)]; for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) P.push(cyl(0.16, 0.16, 2.6, "#5a3a22", sd * 1.15, -0.2, -4 + k * 2.7, 0, 0, 0, 5)); return merge(P); }
/** a fort tower: round stone with crenels, a cannon on top and a flag */
export function towerModel(stone: string, flagC: string): G {
  const P: G[] = [cyl(3.0, 3.6, 8, stone, 0, 4, 0, 0, 0, 0, 10), cyl(3.4, 3.4, 0.8, new THREE.Color(stone).offsetHSL(0, 0, -0.06).getStyle(), 0, 8.2, 0, 0, 0, 0, 10)];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; P.push(box(0.9, 1.0, 0.7, stone, Math.sin(a) * 3.1, 9.0, Math.cos(a) * 3.1, 0, a, 0)); }
  P.push(gl(box(0.6, 0.9, 0.1, LAMP, 0, 4.8, 3.42)), box(1.2, 1.8, 0.1, "#2a1a10", 0, 0.9, 3.58));
  P.push(cyl(0.3, 0.38, 2.4, IRON, 0, 9.4, 1.2, Math.PI / 2 - 0.2, 0, 0, 8), box(1.4, 0.6, 1.4, DARKWOOD, 0, 8.9, 0));
  P.push(cyl(0.06, 0.06, 4, "#3a3430", 1.8, 10.6, -1.8, 0, 0, 0, 4), box(0.06, 1.0, 1.6, flagC, 1.8, 12.0, -1.0));
  return merge(P);
}
export function rubbleModel(stone: string): G { return merge([cyl(3.0, 3.6, 2.2, stone, 0, 1.1, 0, 0.1, 0, 0.08, 10), ico(1.2, stone, 2.4, 0.6, 1.2, 1, 0.6, 1, 0), ico(1.0, stone, -2.2, 0.4, -1.4, 1, 0.6, 1, 0), box(1.5, 0.5, 1.0, "#2a2a2a", 0, 2.4, 0.6, 0.4, 0.5, 0.2)]); }
export function lighthouse(): G { return merge([cyl(1.6, 2.4, 14, "#f4f0e8", 0, 7, 0, 0, 0, 0, 10), ...[0, 1, 2].map((k) => cyl(1.75 - k * 0.15, 1.95 - k * 0.15, 1.6, "#d83a3a", 0, 2.5 + k * 4.2, 0, 0, 0, 0, 10)), cyl(2.0, 2.0, 0.4, "#2a2a2a", 0, 14.2, 0, 0, 0, 0, 10), gl(cyl(1.1, 1.1, 1.6, "#fff0a8", 0, 15.2, 0, 0, 0, 0, 10)), cone(1.5, 1.4, "#2a2a2a", 0, 16.7, 0, 0, 0, 0, 10)]); }

// ---------------------------------------------------------------- floating loot and marks
export function barrelModel(): G { return merge([cyl(0.5, 0.5, 1.2, "#8a5a2a", 0, 0, 0, Math.PI / 2, 0, 0, 9), tor(0.52, 0.05, IRON, 0, 0, 0.35, 0, 0, 0, 9), tor(0.52, 0.05, IRON, 0, 0, -0.35, 0, 0, 0, 9), sph(0.42, "#9a6a34", 0, 0, 0, 1.05, 1.05, 1.32, 8)]); }
export function chestModel(): G { return merge([box(1.4, 0.8, 0.9, "#7a4a22", 0, 0.4, 0), cyl(0.45, 0.45, 1.4, "#8a5a2a", 0, 0.8, 0, 0, 0, Math.PI / 2, 8), box(1.45, 0.12, 0.95, GOLD, 0, 0.85, 0), box(0.25, 0.3, 0.06, GOLD, 0, 0.7, 0.48), gl(box(1.1, 0.14, 0.6, "#ffe14a", 0, 1.06, 0))]); }
export function coinModel(): G { return merge([cyl(0.42, 0.42, 0.1, "#ffd23a", 0, 0, 0, Math.PI / 2, 0, 0, 10), cyl(0.3, 0.3, 0.12, "#e8a82a", 0, 0, 0, Math.PI / 2, 0, 0, 8)]); }
export function bottleModel(): G { return merge([gl(sph(0.45, "@a", 0, 0, 0, 1, 1.25, 1, 8)), cyl(0.16, 0.2, 0.5, "@a", 0, 0.62, 0, 0, 0, 0, 6), cyl(0.14, 0.14, 0.2, "#8a5a2a", 0, 0.95, 0, 0, 0, 0, 6), box(0.4, 0.3, 0.05, "#f4e8c8", 0, 0, 0.44)]); }
export function heartBuoy(): G {
  const s = new THREE.Shape(); s.moveTo(0, -0.6); s.bezierCurveTo(-1.2, 0, -0.6, 0.9, 0, 0.35); s.bezierCurveTo(0.6, 0.9, 1.2, 0, 0, -0.6);
  const h = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 1, curveSegments: 6 }); h.translate(0, 0.1, -0.18);
  return merge([gl(paint(h, "#ff4d6d")), tor(0.7, 0.12, "#f4f0e8", 0, -0.4, 0, Math.PI / 2, 0, 0, 10)]);
}
export function markBuoy(): G { return merge([cyl(0.6, 0.9, 1.2, "#d83a3a", 0, 0.2, 0, 0, 0, 0, 8), cyl(0.12, 0.12, 2.4, "#3a3430", 0, 1.6, 0, 0, 0, 0, 5), gl(box(0.9, 0.18, 0.18, "#ffd23a", 0, 2.6, 0, 0, 0, 0.8)), gl(box(0.9, 0.18, 0.18, "#ffd23a", 0, 2.6, 0, 0, 0, -0.8))]); }
export function plankModel(): G { return box(1.6, 0.12, 0.4, "#8a5a34"); }
