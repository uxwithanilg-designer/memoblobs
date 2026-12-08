"use client";
// Starjewel Blocks board: one canvas for the 8×8 board and the tray of three pieces. Blocks are bevelled jewels (a
// bright top-left bevel, a dark bottom-right bevel, a glossy face) pre-drawn once per colour and size so phones stay
// smooth. On top: gold stars, ice (one or two layers, cracked), stones with cracks for every hit, and bombs with their
// countdown. Drag a piece up from the tray (on touch it floats above your finger); a ghost shows where it lands and
// lights up the lines it would clear.
//   Camera: each stage opens with the board easing in from a little further away while the jewels drop into place
// row by row; big clears punch the camera in; a bomb going off shakes it hard. The loop only runs while something moves.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { canPlace, N, shapeOf, STONE, wouldClear, type Board, type PlaceResult } from "../board";
import { JEWELS, type Piece } from "../stage";

export interface BoardHandle {
  burst: (r: PlaceResult, points: number, praise: string, combo: number) => void;
  shake: (power?: number) => void;
  boom: (i: number) => void;
  intro: () => void;
  sparkle: (slot: number, text: string) => void;
  cellCenter: (i: number) => { x: number; y: number };
}
export interface BoardProps {
  board: Board;
  tray: (Piece | null)[];
  accent: string;
  /** the display font family (canvas fonts cannot read CSS variables) */
  font: string;
  locked: boolean;
  fits: boolean[];
  hint?: { slot: number; r: number; c: number } | null;
  /** hammer mode: a tap on the board picks a cell */
  tapMode?: boolean;
  onTap?: (i: number) => void;
  onPlace: (slot: number, r: number, c: number) => void;
  onPick?: (slot: number) => void;
  onDrop?: (ok: boolean) => void;
}

interface Particle { x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; life: number; max: number; color: number; kind: "shard" | "spark" | "star" | "ice" | "smoke" }
interface Floater { x: number; y: number; text: string; life: number; max: number; big: boolean; color: string }
interface Flash { rows: number[]; cols: number[]; life: number }

const sprites = new Map<string, HTMLCanvasElement>();
/** a bevelled jewel block (or a stone) */
function sprite(color: number, size: number, dpr: number): HTMLCanvasElement {
  const px = Math.max(4, Math.round(size * dpr));
  const key = `${color}:${px}`;
  let cv = sprites.get(key);
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = cv.height = px;
  const g = cv.getContext("2d")!;
  const [main, light, dark] = JEWELS[color];
  const m = px * 0.035, b = px * 0.17, r = px * 0.1;
  // body
  g.beginPath(); g.roundRect(m, m, px - 2 * m, px - 2 * m, r); g.fillStyle = dark; g.fill();
  g.save(); g.beginPath(); g.roundRect(m, m, px - 2 * m, px - 2 * m, r); g.clip();
  const x0 = m, y0 = m, x1 = px - m, y1 = px - m;
  const quad = (pts: number[], fill: string | CanvasGradient) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]); g.closePath(); g.fillStyle = fill; g.fill(); };
  // the four bevels: top bright, left light, right dark, bottom darkest
  quad([x0, y0, x1, y0, x1 - b, y0 + b, x0 + b, y0 + b], light);
  quad([x0, y0, x0 + b, y0 + b, x0 + b, y1 - b, x0, y1], mix(light, main, 0.45));
  quad([x1, y0, x1, y1, x1 - b, y1 - b, x1 - b, y0 + b], mix(main, dark, 0.5));
  quad([x0, y1, x0 + b, y1 - b, x1 - b, y1 - b, x1, y1], dark);
  // the face
  const face = g.createLinearGradient(0, y0 + b, 0, y1 - b);
  face.addColorStop(0, mix(main, light, 0.25)); face.addColorStop(1, main);
  g.fillStyle = face; g.fillRect(x0 + b, y0 + b, x1 - x0 - 2 * b, y1 - y0 - 2 * b);
  if (color === STONE) {
    // speckles for stone
    g.fillStyle = "rgba(40,44,60,.35)";
    for (let k = 0; k < 7; k++) { const sx = x0 + b + ((k * 37) % 61) / 61 * (x1 - x0 - 2 * b), sy = y0 + b + ((k * 53) % 47) / 47 * (y1 - y0 - 2 * b); g.beginPath(); g.arc(sx, sy, px * 0.03, 0, Math.PI * 2); g.fill(); }
  } else {
    // a glint
    const gl = g.createLinearGradient(x0 + b, y0 + b, x0 + px * 0.55, y0 + px * 0.55);
    gl.addColorStop(0, "rgba(255,255,255,.55)"); gl.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gl; g.beginPath(); g.moveTo(x0 + b, y0 + b); g.lineTo(x0 + px * 0.5, y0 + b); g.lineTo(x0 + b, y0 + px * 0.5); g.closePath(); g.fill();
  }
  g.restore();
  g.beginPath(); g.roundRect(m, m, px - 2 * m, px - 2 * m, r); g.strokeStyle = "rgba(0,0,0,.28)"; g.lineWidth = Math.max(1, px * 0.025); g.stroke();
  sprites.set(key, cv);
  if (sprites.size > 240) sprites.delete(sprites.keys().next().value as string);
  return cv;
}
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const A = p(a), B = p(b);
  return `rgb(${A.map((v, k) => Math.round(v + (B[k] - v) * t)).join(",")})`;
}

export const JewelBoard = forwardRef<BoardHandle, BoardProps>(function JewelBoard({ board, tray, accent, font, locked, fits, hint, tapMode, onTap, onPlace, onPick, onDrop }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const size = useRef({ w: 360, h: 560, dpr: 1 });
  const props = useRef({ board, tray, accent, font, locked, fits, hint });
  const parts = useRef<Particle[]>([]);
  const floats = useRef<Floater[]>([]);
  const flashes = useRef<Flash[]>([]);
  const pops = useRef<Map<number, number>>(new Map());
  const shakeT = useRef({ t: 0, p: 0 });
  const cam = useRef({ s: 1, punch: 0, intro: -1 });
  const red = useRef(0);
  const drag = useRef<{ slot: number; x: number; y: number; touch: boolean; target: { r: number; c: number } | null; back?: { x: number; y: number; t: number } } | null>(null);
  const raf = useRef(0);
  const last = useRef(0);
  const loopRef = useRef<(t: number) => void>(() => undefined);
  const kick = useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame((t) => loopRef.current(t)); }, []);
  useEffect(() => { props.current = { board, tray, accent, font, locked, fits, hint }; kick(); });

  const layout = useCallback(() => {
    const { w, h } = size.current;
    const trayH = Math.min(h * 0.27, w * 0.4);
    const bs = Math.floor(Math.min(w - 24, h - trayH - 20, 560));
    const cs = bs / N;
    const x0 = (w - bs) / 2, y0 = Math.max(10, (h - trayH - bs) / 2);
    const ty = y0 + bs + 12, th = h - ty - 4;
    const tcs = Math.min(cs * 0.6, w / 3 / 5.4, th / 5);
    return { cs, bs, x0, y0, ty, th, tcs, w, h };
  }, []);
  const slotCenter = useCallback((k: number) => { const L = layout(); const sw = Math.min(L.w / 3, L.bs / 3 + 30); const left = L.w / 2 - sw * 1.5; return { x: left + sw * (k + 0.5), y: L.ty + L.th / 2 }; }, [layout]);
  const piecePos = useCallback((d: NonNullable<typeof drag.current>, s: { h: number }) => {
    const L = layout();
    const lift = d.touch ? s.h * L.cs * 0.5 + L.cs * 1.2 : 0;
    return { x: d.x, y: d.y - lift };
  }, [layout]);

  // ------------------------------------------------------------ draw
  const draw = useCallback((now: number) => {
    const c = cv.current;
    if (!c) return false;
    const g = c.getContext("2d")!;
    const { dpr } = size.current;
    const L = layout();
    const { board: b, tray: tr, accent: ac, fits: ft, hint: hn, font: ff } = props.current;
    const dt = Math.min(0.05, (now - (last.current || now)) / 1000);
    last.current = now;
    let busy = false;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, L.w, L.h);
    // camera: intro ease-in, punch on big clears, shake
    const C = cam.current;
    let introK = 1;
    if (C.intro >= 0) { const t = (now - C.intro) / 1000; introK = Math.min(1, t / 1.1); if (introK >= 1) C.intro = -1; busy = true; }
    const ez = 1 - Math.pow(1 - introK, 3);
    if (C.punch > 0) { C.punch = Math.max(0, C.punch - dt * 2.5); busy = true; }
    const scale = (0.86 + 0.14 * ez) * (1 + Math.sin(C.punch * Math.PI) * 0.035);
    let sx = 0, sy = 0;
    if (shakeT.current.t > 0) { shakeT.current.t -= dt; busy = true; const k = shakeT.current.t * shakeT.current.p; sx = Math.sin(now / 22) * k; sy = Math.cos(now / 27) * k; }
    const cx = L.x0 + L.bs / 2, cy = L.y0 + L.bs / 2;
    g.save();
    g.translate(cx + sx, cy + sy); g.scale(scale, scale); g.translate(-cx, -cy);
    // the board panel
    g.save(); g.shadowColor = ac; g.shadowBlur = 34; g.globalAlpha = 0.55 + 0.45 * ez;
    g.beginPath(); g.roundRect(L.x0 - 9, L.y0 - 9, L.bs + 18, L.bs + 18, 16); g.fillStyle = "rgba(14,20,52,0.86)"; g.fill(); g.restore();
    g.beginPath(); g.roundRect(L.x0 - 9, L.y0 - 9, L.bs + 18, L.bs + 18, 16); g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 2; g.stroke();
    // ghost
    const d = drag.current;
    let ghost: { cells: Set<number>; lines: Set<number>; color: number } | null = null;
    if (d && d.target && tr[d.slot]) {
      const p = tr[d.slot]!, s = shapeOf(p.shape);
      const w = wouldClear(b, s, d.target.r, d.target.c);
      const lines = new Set<number>();
      for (const r of w.rows) for (let j = 0; j < N; j++) lines.add(r * N + j);
      for (const cc of w.cols) for (let j = 0; j < N; j++) lines.add(j * N + cc);
      ghost = { cells: new Set(s.cells.map(([dr, dc]) => (d.target!.r + dr) * N + d.target!.c + dc)), lines, color: p.color };
    }
    const cs = L.cs;
    for (let i = 0; i < N * N; i++) {
      const r = Math.floor(i / N), col = i % N;
      const x = L.x0 + col * cs;
      let y = L.y0 + r * cs;
      const color = b.color[i];
      g.beginPath(); g.roundRect(x + cs * 0.04, y + cs * 0.04, cs * 0.92, cs * 0.92, cs * 0.1); g.fillStyle = (r + col) % 2 ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.075)"; g.fill();
      if (ghost && ghost.cells.has(i)) { g.globalAlpha = 0.45; g.drawImage(sprite(ghost.color, cs, dpr), x, y, cs, cs); g.globalAlpha = 1; }
      if (!color) continue;
      // intro: the jewels drop in row by row from above
      let a = 1;
      if (introK < 1) { const delay = (N - 1 - r) * 0.06 + col * 0.012, k = Math.max(0, Math.min(1, (introK * 1.1 - delay) / 0.45)); const e = 1 - Math.pow(1 - k, 3); y -= (1 - e) * cs * 3.5; a = k; }
      const lit = ghost && ghost.lines.has(i);
      const pop = pops.current.get(i);
      let sc = 1;
      if (pop !== undefined) { const t = (now - pop) / 240; if (t >= 1) pops.current.delete(i); else { sc = 1 + Math.sin(t * Math.PI) * 0.15; busy = true; } }
      const sz = cs * sc, o = (cs - sz) / 2;
      g.globalAlpha = a;
      g.drawImage(sprite(lit && color !== STONE ? ghost!.color : color, cs, dpr), x + o, y + o, sz, sz);
      if (lit) { g.fillStyle = `rgba(255,255,255,${0.2 + 0.14 * Math.sin(now / 90)})`; g.beginPath(); g.roundRect(x + cs * 0.05, y + cs * 0.05, cs * 0.9, cs * 0.9, cs * 0.1); g.fill(); busy = true; }
      if (color === STONE) drawStone(g, x, y, cs, b.hp[i]);
      if (b.star[i]) { drawStar(g, x + cs / 2, y + cs / 2, cs * 0.3, now); busy = true; }
      if (b.ice[i]) drawIce(g, x, y, cs, b.ice[i]);
      if (b.bomb[i]) { drawBomb(g, x + cs / 2, y + cs / 2, cs * 0.34, b.bomb[i], now, ff); busy = busy || b.bomb[i] <= 3; }
      g.globalAlpha = 1;
    }
    // a hint (the bot's suggestion) glows softly
    if (hn && tr[hn.slot] && !d) {
      const s = shapeOf(tr[hn.slot]!.shape), a = 0.25 + 0.2 * Math.sin(now / 160);
      g.strokeStyle = `rgba(255,240,150,${a + 0.3})`; g.lineWidth = 3;
      for (const [dr, dc] of s.cells) { g.beginPath(); g.roundRect(L.x0 + (hn.c + dc) * cs + 3, L.y0 + (hn.r + dr) * cs + 3, cs - 6, cs - 6, cs * 0.12); g.stroke(); }
      busy = true;
    }
    // line flashes
    flashes.current = flashes.current.filter((f) => f.life > 0);
    for (const f of flashes.current) {
      f.life -= dt; busy = true;
      const a = Math.max(0, f.life / 0.5);
      g.fillStyle = `rgba(255,255,255,${a * 0.75})`;
      for (const r of f.rows) { g.beginPath(); g.roundRect(L.x0 - 4 * a, L.y0 + r * cs + cs * 0.12, L.bs + 8 * a, cs * 0.76, cs * 0.2); g.fill(); }
      for (const c2 of f.cols) { g.beginPath(); g.roundRect(L.x0 + c2 * cs + cs * 0.12, L.y0 - 4 * a, cs * 0.76, L.bs + 8 * a, cs * 0.2); g.fill(); }
    }
    g.restore();
    // the bomb's red flash over everything
    if (red.current > 0) { red.current = Math.max(0, red.current - dt * 1.4); g.fillStyle = `rgba(255,40,40,${red.current * 0.45})`; g.fillRect(0, 0, L.w, L.h); busy = true; }
    // the tray
    for (let k = 0; k < 3; k++) {
      const p = tr[k];
      if (!p || (d && d.slot === k)) continue;
      const s = shapeOf(p.shape), ctr = slotCenter(k), t = L.tcs;
      const bob = introK < 1 ? (1 - ez) * 60 : 0;
      const ox = ctr.x - (s.w * t) / 2, oy = ctr.y - (s.h * t) / 2 + bob;
      g.globalAlpha = ft[k] === false ? 0.28 : 1;
      s.cells.forEach(([dr, dc]) => g.drawImage(sprite(p.color, t, dpr), ox + dc * t, oy + dr * t, t, t));
      g.globalAlpha = 1;
    }
    // particles
    parts.current = parts.current.filter((q) => q.life > 0);
    for (const q of parts.current) {
      q.life -= dt; busy = true;
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      const a = Math.max(0, q.life / q.max);
      g.save(); g.globalAlpha = a;
      if (q.kind === "shard") {
        q.vy += 1100 * dt;
        g.translate(q.x, q.y); g.rotate(q.rot);
        const sz = q.size * (0.35 + 0.65 * a);
        g.drawImage(sprite(q.color, q.size, dpr), -sz / 2, -sz / 2, sz, sz);
      } else if (q.kind === "ice") {
        q.vy += 900 * dt;
        g.translate(q.x, q.y); g.rotate(q.rot);
        g.fillStyle = "rgba(220,245,255,.9)"; g.beginPath(); g.moveTo(0, -q.size); g.lineTo(q.size * 0.6, q.size * 0.6); g.lineTo(-q.size * 0.6, q.size * 0.4); g.closePath(); g.fill();
      } else if (q.kind === "star") {
        q.vy -= 80 * dt;
        drawStar(g, q.x, q.y, q.size * (0.6 + 0.4 * a), now);
      } else if (q.kind === "smoke") {
        q.vy -= 30 * dt;
        g.fillStyle = "rgba(60,50,70,.6)"; g.beginPath(); g.arc(q.x, q.y, q.size * (1.6 - a), 0, Math.PI * 2); g.fill();
      } else {
        g.fillStyle = q.color ? JEWELS[q.color][1] : "#fff7c0";
        g.translate(q.x, q.y); g.rotate(q.rot);
        const s2 = q.size * a; g.beginPath(); g.moveTo(0, -s2 * 2); g.lineTo(s2 * 0.5, 0); g.lineTo(0, s2 * 2); g.lineTo(-s2 * 0.5, 0); g.closePath(); g.fill();
      }
      g.restore();
    }
    // the dragged piece (or one flying back to the tray)
    if (d && tr[d.slot]) {
      const p = tr[d.slot]!, s = shapeOf(p.shape);
      let x: number, y: number, t = cs * 0.96;
      if (d.back) {
        const k2 = Math.min(1, (now - d.back.t) / 170), ctr = slotCenter(d.slot), e = 1 - Math.pow(1 - k2, 3);
        t = cs * 0.96 + (L.tcs - cs * 0.96) * e;
        x = d.back.x + (ctr.x - d.back.x) * e; y = d.back.y + (ctr.y - d.back.y) * e;
        if (k2 >= 1) drag.current = null;
        busy = true;
      } else { const pos = piecePos(d, s); x = pos.x; y = pos.y; }
      const ox = x - (s.w * t) / 2, oy = y - (s.h * t) / 2;
      g.save(); g.shadowColor = "rgba(0,0,0,0.5)"; g.shadowBlur = 20; g.shadowOffsetY = 12;
      s.cells.forEach(([dr, dc]) => g.drawImage(sprite(p.color, t, dpr), ox + dc * t, oy + dr * t, t, t));
      g.restore();
    }
    // floating texts
    floats.current = floats.current.filter((f) => f.life > 0);
    for (const f of floats.current) {
      f.life -= dt; busy = true;
      const k = 1 - f.life / f.max;
      const sc = f.big ? (k < 0.15 ? 0.4 + (k / 0.15) * 0.8 : 1.2 - Math.min(0.2, (k - 0.15) * 0.5)) : 1;
      const a = f.life < 0.35 ? f.life / 0.35 : 1;
      const fs = (f.big ? L.cs * 0.95 : L.cs * 0.52) * sc;
      g.save(); g.globalAlpha = a; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `${fs}px ${ff}`;
      const y = f.y - (f.big ? 0 : k * L.cs * 1.3);
      g.lineWidth = fs * 0.2; g.strokeStyle = "rgba(20,14,60,0.9)"; g.lineJoin = "round"; g.strokeText(f.text, f.x, y);
      const grad = g.createLinearGradient(0, y - fs / 2, 0, y + fs / 2); grad.addColorStop(0, "#ffffff"); grad.addColorStop(1, f.color);
      g.fillStyle = grad; g.fillText(f.text, f.x, y);
      g.restore();
    }
    if (d && !d.back) busy = true;
    return busy;
  }, [layout, slotCenter, piecePos]);

  useEffect(() => {
    loopRef.current = (t: number) => { const busy = draw(t); raf.current = busy ? requestAnimationFrame((tt) => loopRef.current(tt)) : 0; if (!busy) last.current = 0; };
  }, [draw]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); raf.current = 0; }, []);

  // ------------------------------------------------------------ size
  useLayoutEffect(() => {
    const el = host.current, c = cv.current;
    if (!el || !c) return;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = el.clientWidth, h = el.clientHeight;
      size.current = { w, h, dpr };
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      c.style.width = `${w}px`; c.style.height = `${h}px`;
      kick();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el); fit();
    return () => ro.disconnect();
  }, [kick]);

  // ------------------------------------------------------------ effects
  const cellXY = useCallback((i: number) => { const L = layout(); return { x: L.x0 + (i % N + 0.5) * L.cs, y: L.y0 + (Math.floor(i / N) + 0.5) * L.cs }; }, [layout]);
  useImperativeHandle(ref, () => ({
    burst: (res, points, praise, combo) => {
      const L = layout(), now = performance.now();
      for (const i of res.placed) pops.current.set(i, now);
      for (const i of [...res.iceCracked, ...res.stoneHit]) pops.current.set(i, now);
      if (res.rows.length || res.cols.length) flashes.current.push({ rows: res.rows, cols: res.cols, life: 0.5 });
      for (const { i, color } of res.cleared) {
        const { x, y } = cellXY(i);
        for (let k = 0; k < 2; k++) { const a = Math.random() * Math.PI * 2, sp = 140 + Math.random() * 280; parts.current.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 320, rot: 0, vr: (Math.random() - 0.5) * 16, size: L.cs * (k ? 0.42 : 0.62), life: 0.8, max: 0.8, color, kind: "shard" }); }
        for (let k = 0; k < 2; k++) { const a = Math.random() * Math.PI * 2; parts.current.push({ x, y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, rot: a, vr: 0, size: 2 + L.cs * 0.06, life: 0.55, max: 0.55, color, kind: "spark" }); }
      }
      for (const i of res.stoneBroken) { const { x, y } = cellXY(i); for (let k = 0; k < 5; k++) { const a = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 200; parts.current.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 260, rot: 0, vr: (Math.random() - 0.5) * 12, size: L.cs * 0.38, life: 0.8, max: 0.8, color: STONE, kind: "shard" }); } }
      for (const i of res.iceCracked) { const { x, y } = cellXY(i); for (let k = 0; k < 5; k++) { const a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 180; parts.current.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, rot: a, vr: 8, size: L.cs * 0.12, life: 0.7, max: 0.7, color: 0, kind: "ice" }); } }
      for (const i of res.stars) { const { x, y } = cellXY(i); parts.current.push({ x, y, vx: 0, vy: -260, rot: 0, vr: 0, size: L.cs * 0.36, life: 0.9, max: 0.9, color: 0, kind: "star" }); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; parts.current.push({ x, y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, rot: a, vr: 0, size: L.cs * 0.07, life: 0.6, max: 0.6, color: 3, kind: "spark" }); } }
      for (const i of res.bombsDefused) { const { x, y } = cellXY(i); for (let k = 0; k < 8; k++) parts.current.push({ x: x + (Math.random() - 0.5) * L.cs, y, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 60, rot: 0, vr: 0, size: L.cs * 0.18, life: 1, max: 1, color: 0, kind: "smoke" }); }
      if (points > 0) {
        const cx = res.placed.reduce((s, i) => s + (i % N), 0) / res.placed.length, cy = res.placed.reduce((s, i) => s + Math.floor(i / N), 0) / res.placed.length;
        floats.current.push({ x: L.x0 + (cx + 0.5) * L.cs, y: L.y0 + (cy + 0.5) * L.cs, text: `+${points}`, life: 0.9, max: 0.9, big: false, color: "#FFE08A" });
      }
      if (praise) floats.current.push({ x: L.x0 + L.bs / 2, y: L.y0 + L.bs * 0.42, text: praise, life: 1.2, max: 1.2, big: true, color: "#9AF0FF" });
      if (combo > 1) floats.current.push({ x: L.x0 + L.bs / 2, y: L.y0 + L.bs * 0.6, text: `Combo ×${combo}`, life: 1.0, max: 1.0, big: false, color: "#FFB8F0" });
      const lines = res.rows.length + res.cols.length;
      if (lines >= 2 || res.allClear) { shakeT.current = { t: 0.3, p: 14 + lines * 5 }; cam.current.punch = 1; }
      kick();
    },
    shake: (p = 20) => { shakeT.current = { t: 0.35, p }; kick(); },
    boom: (i) => {
      const L = layout(), { x, y } = cellXY(i);
      for (let k = 0; k < 24; k++) { const a = Math.random() * Math.PI * 2, sp = 200 + Math.random() * 380; parts.current.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: a, vr: 0, size: L.cs * 0.1, life: 0.7, max: 0.7, color: 2, kind: "spark" }); }
      for (let k = 0; k < 12; k++) parts.current.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, rot: 0, vr: 0, size: L.cs * 0.3, life: 1.3, max: 1.3, color: 0, kind: "smoke" });
      shakeT.current = { t: 0.6, p: 40 }; red.current = 1; kick();
    },
    intro: () => { cam.current.intro = performance.now(); parts.current = []; floats.current = []; flashes.current = []; kick(); },
    sparkle: (slot, text) => {
      const ctr = slotCenter(slot), L = layout();
      for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; parts.current.push({ x: ctr.x, y: ctr.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240 - 80, rot: a, vr: 0, size: L.cs * 0.09, life: 0.7, max: 0.7, color: 1 + (k % 7), kind: "spark" }); }
      parts.current.push({ x: ctr.x, y: ctr.y, vx: 0, vy: -300, rot: 0, vr: 0, size: L.cs * 0.4, life: 0.9, max: 0.9, color: 0, kind: "star" });
      floats.current.push({ x: ctr.x, y: ctr.y - L.cs, text, life: 0.9, max: 0.9, big: false, color: "#FFE08A" });
      kick();
    },
    cellCenter: (i) => { const p = cellXY(i), r = cv.current?.getBoundingClientRect(); return { x: p.x + (r?.left ?? 0), y: p.y + (r?.top ?? 0) }; },
  }), [layout, kick, cellXY, slotCenter]);

  // ------------------------------------------------------------ input
  const toCanvas = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const targetFor = (d: NonNullable<typeof drag.current>) => {
    const { tray: tr, board: b } = props.current;
    const p = tr[d.slot];
    if (!p) return null;
    const s = shapeOf(p.shape), L = layout(), pos = piecePos(d, s);
    const c = Math.round((pos.x - (s.w * L.cs) / 2 - L.x0) / L.cs), r = Math.round((pos.y - (s.h * L.cs) / 2 - L.y0) / L.cs);
    return canPlace(b, s, r, c) ? { r, c } : null;
  };
  const down = (e: React.PointerEvent) => {
    const { x, y } = toCanvas(e), L = layout();
    if (tapMode) {
      const c = Math.floor((x - L.x0) / L.cs), r = Math.floor((y - L.y0) / L.cs);
      if (r >= 0 && r < N && c >= 0 && c < N) onTap?.(r * N + c);
      return;
    }
    if (props.current.locked || (drag.current && !drag.current.back)) return;
    if (y < L.ty - 10) return;
    let slot = 0, bestD = Infinity;
    for (let k = 0; k < 3; k++) { const ctr = slotCenter(k), dd = Math.abs(ctr.x - x); if (dd < bestD) { bestD = dd; slot = k; } }
    if (!props.current.tray[slot]) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { slot, x, y, touch: e.pointerType !== "mouse", target: null };
    drag.current.target = targetFor(drag.current);
    onPick?.(slot);
    kick();
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.back) return;
    const { x, y } = toCanvas(e);
    d.x = x; d.y = y;
    d.target = targetFor(d);
    kick();
  };
  const up = () => {
    const d = drag.current;
    if (!d || d.back) return;
    if (d.target && !props.current.locked) { drag.current = null; onDrop?.(true); onPlace(d.slot, d.target.r, d.target.c); }
    else { const p = props.current.tray[d.slot]; const pos = p ? piecePos(d, shapeOf(p.shape)) : { x: d.x, y: d.y }; d.back = { x: pos.x, y: pos.y, t: performance.now() }; onDrop?.(false); }
    kick();
  };

  return (
    <div ref={host} className="sjw-board">
      <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
    </div>
  );
});

export function drawStar(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number) {
  g.save();
  g.translate(x, y); g.rotate(Math.sin(now / 600) * 0.15);
  const s = 1 + Math.sin(now / 280) * 0.06;
  g.scale(s, s);
  g.shadowColor = "rgba(255,230,120,.9)"; g.shadowBlur = r * 0.8;
  g.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath();
  const gr = g.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, "#fff8c0"); gr.addColorStop(0.5, "#ffd23a"); gr.addColorStop(1, "#f08a00");
  g.fillStyle = gr; g.fill();
  g.shadowBlur = 0; g.lineWidth = Math.max(1, r * 0.12); g.strokeStyle = "#a05a00"; g.stroke();
  g.restore();
}
function drawIce(g: CanvasRenderingContext2D, x: number, y: number, cs: number, layers: number) {
  g.save();
  g.beginPath(); g.roundRect(x + cs * 0.03, y + cs * 0.03, cs * 0.94, cs * 0.94, cs * 0.12);
  g.fillStyle = layers > 1 ? "rgba(215,242,255,0.72)" : "rgba(225,248,255,0.48)"; g.fill();
  g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = Math.max(1.5, cs * (layers > 1 ? 0.08 : 0.05)); g.stroke();
  g.beginPath();
  g.moveTo(x + cs * 0.2, y + cs * 0.18); g.lineTo(x + cs * 0.45, y + cs * 0.42); g.lineTo(x + cs * 0.36, y + cs * 0.74);
  g.moveTo(x + cs * 0.45, y + cs * 0.42); g.lineTo(x + cs * 0.8, y + cs * 0.55);
  g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = Math.max(1, cs * 0.03); g.stroke();
  g.fillStyle = "rgba(255,255,255,.8)"; g.beginPath(); g.ellipse(x + cs * 0.28, y + cs * 0.22, cs * 0.12, cs * 0.05, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
}
function drawStone(g: CanvasRenderingContext2D, x: number, y: number, cs: number, hp: number) {
  g.save();
  g.strokeStyle = "rgba(30,30,45,.7)"; g.lineWidth = Math.max(1, cs * 0.035);
  // fewer hit points left, more cracks
  const cracks = 3 - Math.min(3, hp);
  if (cracks >= 1) { g.beginPath(); g.moveTo(x + cs * 0.3, y + cs * 0.2); g.lineTo(x + cs * 0.45, y + cs * 0.45); g.lineTo(x + cs * 0.35, y + cs * 0.7); g.stroke(); }
  if (cracks >= 2) { g.beginPath(); g.moveTo(x + cs * 0.75, y + cs * 0.3); g.lineTo(x + cs * 0.55, y + cs * 0.5); g.lineTo(x + cs * 0.7, y + cs * 0.8); g.stroke(); }
  // strength pips
  for (let k = 0; k < hp; k++) { g.beginPath(); g.arc(x + cs * (0.5 + (k - (hp - 1) / 2) * 0.18), y + cs * 0.78, cs * 0.06, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = "rgba(30,30,45,.6)"; g.lineWidth = 1; g.stroke(); }
  g.restore();
}
function drawBomb(g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, now: number, font: string) {
  const hot = n <= 3, pulse = hot ? 1 + Math.sin(now / 90) * 0.08 : 1;
  g.save(); g.translate(x, y); g.scale(pulse, pulse);
  g.beginPath(); g.arc(0, r * 0.1, r, 0, Math.PI * 2);
  const gr = g.createRadialGradient(-r * 0.35, -r * 0.25, r * 0.1, 0, 0, r);
  gr.addColorStop(0, hot ? "#ff7a7a" : "#6a6a8a"); gr.addColorStop(1, hot ? "#8a0a1a" : "#14142a");
  g.fillStyle = gr; g.fill(); g.lineWidth = Math.max(1, r * 0.1); g.strokeStyle = "#0a0a18"; g.stroke();
  // fuse and spark
  g.strokeStyle = "#c8a060"; g.lineWidth = Math.max(1, r * 0.14); g.beginPath(); g.moveTo(r * 0.45, -r * 0.65); g.quadraticCurveTo(r * 0.8, -r * 1.1, r * 1.0, -r * 0.95); g.stroke();
  g.fillStyle = `rgba(255,${180 + Math.round(Math.sin(now / 50) * 60)},60,1)`; g.beginPath(); g.arc(r * 1.0, -r * 0.95, r * 0.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `${r * 1.05}px ${font}`;
  g.fillText(String(n), 0, r * 0.15);
  g.restore();
}
