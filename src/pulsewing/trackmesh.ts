// Pulsewing GP — the circuit's static meshes, built once per stage from the track's frames every 4 m: the surface
// (dark panels, the half-pipe curl, the kicker ramps; holes where the lava gaps are), its dark underside and keel,
// the neon edges (bright cores plus soft additive halos), red/white kerbs on the inside of tight corners, glowing
// glass rails (hazard stripes and red light where an edge is open), the centre divider, the support pylons down to
// the ground, tunnel ribs and shells, the start/finish gantry and checkpoint gates, the boost pad chevrons, the
// energy strip, the slick patches and the glowing pools under the gaps. A handful of meshes for the whole lap (few
// draw calls on phones).
import * as THREE from "three";
import type { Quality } from "@/lib/perf";
import { bannerTex, checkerTex, chevronTex, energyTex, glowTex, kerbTex, nearFade, stripTex, stripeTex, trackGlowTex, trackTex } from "./art";
import { mix } from "./core";
import { groundY, type Floor } from "./scenery";
import { DS, frameAt, gapAt, newFrame, rampAt, section, type Track } from "./track";
import type { World } from "./worlds";

class Geo {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; idx: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, col: THREE.Color): number {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); this.c.push(col.r, col.g, col.b);
    return this.p.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

export interface TrackMeshes {
  group: THREE.Group;
  /** scroll the pads and the strip, pulse the glows */
  tick: (t: number) => void;
  dispose: () => void;
}

export function buildTrackMeshes(T: Track, W: World, q: Quality, floor: Floor, seed: number): TrackMeshes {
  const group = new THREE.Group();
  const disp: { dispose: () => void }[] = [];
  const F = newFrame();
  const STEP = 4;
  const R = Math.floor(T.L / STEP);
  const sAt = (r: number) => (r * T.L) / R;
  const surf = new Geo(), under = new Geo(), core = new Geo(), halo = new Geo(), rail = new Geo(), kerb = new Geo(), stripe = new Geo();
  const white = new THREE.Color(1, 1, 1), dark = new THREE.Color("#0a0a10"), cEdge = new THREE.Color(W.edge), cEdge2 = new THREE.Color(W.edge2);
  const cDanger = new THREE.Color("#ff2a3a");
  const sec = { lat: 0, up: 0, phi: 0 };
  const COLS = 8;
  /** a point on the cross-section at offset u, lifted h along the surface normal; n receives that normal */
  const P = (u: number, h: number, W0: number, curl: number, lift: number, out: THREE.Vector3, n?: THREE.Vector3) => {
    section(W0, curl, u, sec);
    const c = Math.cos(sec.phi), s = Math.sin(sec.phi);
    const nx = F.ux * c - F.rx * s, ny = F.uy * c - F.ry * s, nz = F.uz * c - F.rz * s;
    out.set(F.px + F.rx * sec.lat + F.ux * (sec.up + lift) + nx * h, F.py + F.ry * sec.lat + F.uy * (sec.up + lift) + ny * h, F.pz + F.rz * sec.lat + F.uz * (sec.up + lift) + nz * h);
    if (n) n.set(nx, ny, nz);
    return out;
  };
  const v = new THREE.Vector3(), nrm = new THREE.Vector3(), v2 = new THREE.Vector3();
  // per row: the surface, the underside, the edges
  const rowKOn: boolean[][] = [], rowSOn: boolean[][] = [];
  const rowSurf: number[] = [], rowUnder: number[] = [], rowCore: number[][] = [], rowHalo: number[][] = [], rowRail: number[][] = [], rowKerb: number[][] = [], rowStripe: number[][] = [];
  const wAt = (s: number) => { const i = Math.floor((((s % T.L) + T.L) % T.L) / DS) % T.M; return T.W[i]; };
  const curlAt = (s: number) => { const i = Math.floor((((s % T.L) + T.L) % T.L) / DS) % T.M; return T.pipe[i]; };
  const kAt = (s: number) => { const i = Math.floor((((s % T.L) + T.L) % T.L) / DS) % T.M; return T.k[i]; };
  const railOn = (s: number, side: number) => { const i = Math.floor((((s % T.L) + T.L) % T.L) / DS) % T.M; return (side < 0 ? T.railL : T.railR)[i] === 1; };
  for (let r = 0; r < R; r++) {
    const s = sAt(r);
    frameAt(T, s, F);
    const W0 = wAt(s), curl = curlAt(s), lift = rampAt(T, s);
    const vv = s / 16;
    // surface
    rowSurf.push(surf.p.length / 3);
    for (let c = 0; c <= COLS; c++) {
      const u = -W0 + (2 * W0 * c) / COLS;
      P(u, 0, W0, curl, lift, v, nrm);
      surf.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, c / COLS, vv, white);
    }
    // underside: the two bottom edges and the keel
    rowUnder.push(under.p.length / 3);
    for (const [u, d] of [[-W0, 0], [-W0 * 0.92, 1.0], [0, 1.7], [W0 * 0.92, 1.0], [W0, 0]] as [number, number][]) {
      P(u, 0, W0, curl, lift, v);
      v.addScaledVector(v2.set(F.ux, F.uy, F.uz), -d - 0.05);
      under.v(v.x, v.y, v.z, -F.ux, -F.uy, -F.uz, 0, 0, dark);
    }
    // the neon edge cores and their halos (lying on the track, inward), the rails or the open-edge stripes
    const cores: number[] = [], halos: number[] = [], rails: number[] = [], kerbs: number[] = [], stripes: number[] = [], kOn: boolean[] = [], sOn: boolean[] = [];
    const kk = kAt(s);
    for (const side of [-1, 1]) {
      const open = !railOn(s, side);
      const ec = open ? cDanger : (Math.floor(s / 24) % 2 ? cEdge : cEdge2);
      P(side * W0, 0.04, W0, curl, lift, v, nrm); cores.push(core.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, 0, ec));
      P(side * (W0 - 0.32), 0.04, W0, curl, lift, v, nrm); cores.push(core.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, 0, ec));
      P(side * (W0 + 0.05), 0.06, W0, curl, lift, v, nrm); halos.push(halo.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, 0.5, ec));
      P(side * (W0 - 1.7), 0.06, W0, curl, lift, v, nrm); halos.push(halo.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, 0, ec));
      // rail: a glowing glass wall standing on the edge
      P(side * W0, 0, W0, curl, lift, v, nrm); rails.push(rail.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, 0.5, open ? dark : ec));
      P(side * W0, open ? 0 : 1.35, W0, curl, lift, v, nrm); rails.push(rail.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, 0.02, open ? dark : ec));
      // kerbs on the inside of tight corners (+k turns right: the inside is +u)
      const inside = Math.sign(kk) === side && Math.abs(kk) > 1 / 420;
      kOn.push(inside); sOn.push(open);
      P(side * (W0 - 0.35), 0.03, W0, curl, lift, v, nrm); kerbs.push(kerb.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, s / 8, white));
      P(side * (W0 - 1.25), 0.03, W0, curl, lift, v, nrm); kerbs.push(kerb.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 1, s / 8, white));
      // hazard stripes along an open edge
      P(side * (W0 - 0.3), 0.035, W0, curl, lift, v, nrm); stripes.push(stripe.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 0, vv * 4, open ? white : dark));
      P(side * (W0 - 1.1), 0.035, W0, curl, lift, v, nrm); stripes.push(stripe.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, 1, vv * 4, open ? white : dark));
    }
    rowCore.push(cores); rowHalo.push(halos); rowRail.push(rails); rowKerb.push(kerbs); rowStripe.push(stripes); rowKOn.push(kOn); rowSOn.push(sOn);
  }
  // join the rows (the last one joins the first: it's a loop)
  for (let r = 0; r < R; r++) {
    const n = (r + 1) % R;
    const sm = sAt(r) + STEP / 2;
    if (gapAt(T, sm) || gapAt(T, sAt(r)) || gapAt(T, sAt(n))) continue;
    for (let c = 0; c < COLS; c++) surf.quad(rowSurf[r] + c, rowSurf[r] + c + 1, rowSurf[n] + c + 1, rowSurf[n] + c);
    for (let c = 0; c < 4; c++) under.quad(rowUnder[r] + c + 1, rowUnder[n] + c + 1, rowUnder[n] + c, rowUnder[r] + c);
    for (let k = 0; k < 2; k++) {
      const a = k * 2;
      core.quad(rowCore[r][a], rowCore[n][a], rowCore[n][a + 1], rowCore[r][a + 1]);
      halo.quad(rowHalo[r][a], rowHalo[n][a], rowHalo[n][a + 1], rowHalo[r][a + 1]);
      rail.quad(rowRail[r][a], rowRail[n][a], rowRail[n][a + 1], rowRail[r][a + 1]);
      // kerbs and hazard stripes only where they are (no dark strips elsewhere)
      if (rowKOn[r][k] && rowKOn[n][k]) kerb.quad(rowKerb[r][a], rowKerb[n][a], rowKerb[n][a + 1], rowKerb[r][a + 1]);
      if (rowSOn[r][k] && rowSOn[n][k]) stripe.quad(rowStripe[r][a], rowStripe[n][a], rowStripe[n][a + 1], rowStripe[r][a + 1]);
    }
  }
  const lit = q !== "low";
  const tt = trackTex(W.track, W.mark), tg = trackGlowTex(W.mark);
  const surfMat = lit
    ? new THREE.MeshStandardMaterial({ map: tt, emissiveMap: tg, emissive: "#ffffff", emissiveIntensity: 0.9, roughness: 0.62, metalness: 0.3, envMapIntensity: 0.4 })
    : new THREE.MeshLambertMaterial({ map: tt, emissiveMap: tg, emissive: "#ffffff", emissiveIntensity: 0.9 });
  const underMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const coreMat = nearFade(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), 3, 14, 0.4);
  const haloMat = nearFade(new THREE.MeshBasicMaterial({ map: stripTex(), vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 3, 16);
  const railMat = nearFade(new THREE.MeshBasicMaterial({ map: stripTex(), vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 4, 20);
  const kerbMat = new THREE.MeshLambertMaterial({ map: kerbTex(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
  const stripeMat = nearFade(new THREE.MeshBasicMaterial({ map: stripeTex(), vertexColors: true, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, blending: THREE.AdditiveBlending, depthWrite: false }), 3, 14);
  const meshes: [Geo, THREE.Material][] = [[surf, surfMat], [under, underMat], [kerb, kerbMat], [stripe, stripeMat], [core, coreMat], [halo, haloMat], [rail, railMat]];
  for (const [g, m] of meshes) { const geo = g.build(); const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; group.add(mesh); disp.push(geo, m); }
  // ---- supports down to the ground (not out in space or over a cloud sea)
  const hasGround = floor !== "void" && floor !== "clouds";
  {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const pm = new THREE.MeshLambertMaterial({ color: mix(W.hills, "#202028", 0.5) });
    const gm = new THREE.MeshBasicMaterial({ color: W.edge2 });
    const list: THREE.Matrix4[] = [], glows: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let s = 20; s < T.L; s += 64) {
      frameAt(T, s, F);
      const i = Math.floor(s / DS) % T.M;
      if (F.uy < 0.75 || T.tun[i] || gapAt(T, s)) continue;
      const W0 = wAt(s);
      for (const side of hasGround ? [-0.55, 0.55] : [0]) {
        const x = F.px + F.rx * side * W0, z = F.pz + F.rz * side * W0, top = F.py + F.ry * side * W0 - 1.2;
        const gy = hasGround ? Math.max(groundY(T, x, z, seed), floor === "water" ? -24 : -60) : top - 6;
        const h = top - gy; if (h < 2) continue;
        p.set(x, (top + gy) / 2, z); qq.setFromAxisAngle(v.set(0, 1, 0), Math.atan2(F.tx, F.tz)); sc.set(hasGround ? 1.3 : 2.2, h, hasGround ? 1.3 : 2.2);
        list.push(m.compose(p, qq, sc).clone());
        p.set(x, top - 1.6, z); sc.set(1.6, 0.35, 1.6);
        glows.push(m.compose(p, qq, sc).clone());
      }
    }
    const im = new THREE.InstancedMesh(box, pm, Math.max(1, list.length)); list.forEach((mm, k) => im.setMatrixAt(k, mm)); im.count = list.length;
    const ig = new THREE.InstancedMesh(box, gm, Math.max(1, glows.length)); glows.forEach((mm, k) => ig.setMatrixAt(k, mm)); ig.count = glows.length;
    im.frustumCulled = false; ig.frustumCulled = false;
    group.add(im, ig); disp.push(box, pm, gm);
  }
  // ---- tunnels: ribs every 10 m and a dark shell
  {
    const rib = new THREE.TorusGeometry(1, 0.045, 4, 20, Math.PI);
    const rm = new THREE.MeshBasicMaterial({ color: W.edge2 });
    const shell = new Geo();
    const mats: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4(), basis = new THREE.Matrix4(), p = new THREE.Vector3(), sc = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    for (const f of T.feats) {
      if (f.k !== "tunnel") continue;
      const rows: number[] = [];
      for (let s = f.s0; s <= f.s1; s += 4) {
        frameAt(T, s, F);
        const W0 = wAt(s) + 1.2;
        if (Math.round(s) % 10 < 4) {
          X.set(F.rx, F.ry, F.rz); Y.set(F.ux, F.uy, F.uz); Z.set(-F.tx, -F.ty, -F.tz);
          basis.makeBasis(X, Y, Z);
          p.set(F.px, F.py, F.pz); sc.set(W0, W0 * 0.75, W0);
          m.copy(basis).scale(sc).setPosition(p); mats.push(m.clone());
        }
        rows.push(shell.p.length / 3);
        for (let k = 0; k <= 10; k++) {
          const a = (k / 10) * Math.PI;
          const lat = Math.cos(a) * W0, up = Math.sin(a) * W0 * 0.75;
          shell.v(F.px + F.rx * lat + F.ux * up, F.py + F.ry * lat + F.uy * up, F.pz + F.rz * lat + F.uz * up, -Math.cos(a), -Math.sin(a), 0, 0, 0, k % 5 === 0 ? new THREE.Color(W.edge).multiplyScalar(0.5) : new THREE.Color("#101018"));
        }
      }
      for (let k = 0; k + 1 < rows.length; k++) for (let c = 0; c < 10; c++) shell.quad(rows[k] + c, rows[k + 1] + c, rows[k + 1] + c + 1, rows[k] + c + 1);
    }
    if (mats.length) {
      const im = new THREE.InstancedMesh(rib, rm, mats.length); mats.forEach((mm, k) => im.setMatrixAt(k, mm)); im.frustumCulled = false; group.add(im);
      const sg = shell.build(); const sm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
      const sh = new THREE.Mesh(sg, sm); sh.frustumCulled = false; group.add(sh); disp.push(sg, sm);
    }
    disp.push(rib, rm);
  }
  // ---- gantries: the start/finish line and the checkpoints
  const gantry = (s: number, text: string, col: string, checker: boolean) => {
    frameAt(T, s, F);
    const W0 = wAt(s) + 1.6, H = 9;
    const g = new THREE.Group();
    const X = new THREE.Vector3(F.rx, F.ry, F.rz), Y = new THREE.Vector3(F.ux, F.uy, F.uz), Z = new THREE.Vector3(-F.tx, -F.ty, -F.tz);
    g.matrixAutoUpdate = false;
    g.matrix.makeBasis(X, Y, Z).setPosition(F.px, F.py, F.pz);
    const pm = new THREE.MeshLambertMaterial({ color: "#1a1a22", emissive: new THREE.Color(col), emissiveIntensity: 0.15 });
    const lm = new THREE.MeshBasicMaterial({ color: col });
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (const sd of [-1, 1]) {
      const post = new THREE.Mesh(box, pm); post.scale.set(1.1, H, 1.1); post.position.set(sd * W0, H / 2, 0); g.add(post);
      const strip = new THREE.Mesh(box, lm); strip.scale.set(0.2, H - 1, 0.2); strip.position.set(sd * (W0 - 0.6), H / 2, -0.6); g.add(strip);
    }
    const bar = new THREE.Mesh(box, pm); bar.scale.set(W0 * 2 + 1.1, 1.8, 1.2); bar.position.set(0, H, 0); g.add(bar);
    const bt = bannerTex(text, col);
    const bm = new THREE.MeshBasicMaterial({ map: bt, transparent: false });
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(W0 * 1.7, W0 * 1.7 / 8), bm); ban.position.set(0, H, -0.62); g.add(ban);
    const back = new THREE.Mesh(ban.geometry, bm); back.position.set(0, H, 0.62); back.rotation.y = Math.PI; g.add(back);
    if (checker) {
      const ct = checkerTex().clone(); ct.needsUpdate = true; ct.repeat.set(W0 / 2, 1);
      const cm = new THREE.MeshBasicMaterial({ map: ct, polygonOffset: true, polygonOffsetFactor: -3 });
      const cq = new THREE.Mesh(new THREE.PlaneGeometry(W0 * 2 - 3.2, 2.6).rotateX(-Math.PI / 2), cm); cq.position.set(0, 0.05, 0); g.add(cq);
      disp.push(ct, cm, cq.geometry);
    }
    group.add(g); disp.push(pm, lm, box, bm, ban.geometry);
  };
  gantry(0, T.checks.length ? "CHECKPOINT · START" : "PULSEWING GP", W.accent, true);
  for (const c of T.checks) if (c > 0) gantry(c, "CHECKPOINT", "#3ad8ff", false);
  // ---- pads, the energy strip, slick patches (static quads that follow the surface)
  const pads = new Geo(), strip = new Geo(), slick = new Geo();
  const band = (G: Geo, s0: number, s1: number, u0: number, u1: number, h: number, vScale: number, col: THREE.Color) => {
    const rows: number[] = [];
    const n = Math.max(1, Math.ceil((s1 - s0) / 3));
    for (let k = 0; k <= n; k++) {
      const s = s0 + ((s1 - s0) * k) / n;
      frameAt(T, s, F);
      const W0 = wAt(s), curl = curlAt(s), lift = rampAt(T, s);
      rows.push(G.p.length / 3);
      for (const [u, uu] of [[u0, 0], [(u0 + u1) / 2, 0.5], [u1, 1]] as [number, number][]) { P(u, h, W0, curl, lift, v, nrm); G.v(v.x, v.y, v.z, nrm.x, nrm.y, nrm.z, uu, ((s - s0) / vScale), col); }
    }
    for (let k = 0; k < n; k++) for (let c = 0; c < 2; c++) G.quad(rows[k] + c, rows[k] + c + 1, rows[k + 1] + c + 1, rows[k + 1] + c);
  };
  const cPad = new THREE.Color("#ffd23a"), cStrip = new THREE.Color(W.strip), cSlick = new THREE.Color(mix(W.spray, "#ffffff", 0.3));
  for (const o of T.objs) {
    if (o.k === "pad") band(pads, o.s + o.l, o.s - o.l, o.u - o.w, o.u + o.w, 0.06, -o.l * 2, cPad);
    else if (o.k === "strip") band(strip, o.s - o.l, o.s + o.l, o.u - o.w, o.u + o.w, 0.05, 6, cStrip);
    else if (o.k === "slick") band(slick, o.s - o.l, o.s + o.l, o.u - o.w, o.u + o.w, 0.04, 8, cSlick);
  }
  const chev = chevronTex(), en = energyTex().clone(); en.needsUpdate = true;
  const padMat = new THREE.MeshBasicMaterial({ map: chev, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const stripMat = new THREE.MeshBasicMaterial({ map: en, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const slickMat = new THREE.MeshBasicMaterial({ map: glowTex(), vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const [G, m] of [[pads, padMat], [strip, stripMat], [slick, slickMat]] as [Geo, THREE.Material][]) {
    if (!G.idx.length) { disp.push(m); continue; }
    const geo = G.build(); const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 2; group.add(mesh); disp.push(geo, m);
  }
  disp.push(en);
  // ---- the glowing pools under the lava gaps, and warning chevrons before the ramps
  const pools: THREE.Mesh[] = [];
  {
    const pm = new THREE.MeshBasicMaterial({ map: glowTex(), color: W.spray, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const lm = new THREE.MeshBasicMaterial({ color: mix(W.spray, "#000000", 0.25), side: THREE.DoubleSide });
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (const f of T.feats) {
      if (f.k !== "jump") continue;
      let g0 = f.s0; while (!gapAt(T, g0) && g0 < f.s1) g0 += 2;
      const mid = (g0 + f.s1) / 2, len = f.s1 - g0;
      frameAt(T, mid, F);
      const W0 = wAt(mid);
      const yaw = Math.atan2(F.tx, F.tz);
      const pool = new THREE.Mesh(pg, lm); pool.position.set(F.px, F.py - 18, F.pz); pool.rotation.y = yaw; pool.scale.set(W0 * 4, 1, len + 30); group.add(pool);
      const glow = new THREE.Mesh(pg, pm); glow.position.set(F.px, F.py - 17.5, F.pz); glow.rotation.y = yaw; glow.scale.set(W0 * 7, 1, len + 70); group.add(glow); pools.push(glow);
    }
    disp.push(pm, lm, pg);
  }
  return {
    group,
    tick: (t) => {
      chev.offset.y = (t * 2.2) % 1; en.offset.x = (-t * 1.6) % 1;
      haloMat.opacity = 0.5 + Math.sin(t * 3) * 0.06;
      for (const p of pools) (p.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 2.4) * 0.2;
    },
    dispose: () => { for (const d of disp) d.dispose(); },
  };
}
