// Mossblade — all the pixel art, drawn in code: Pip the sprout knight (idle, run, jump, fall, wall-slide and dash
// frames, in any cloak colour), the eight forest enemies, the four kinds of boss, lamps, bomb flowers, springs,
// crushers, log platforms, golden seeds, sprite cages, checkpoint flags and the glowing door; the ground tiles (dirt
// with stones and roots, grass caps with blades, plank ledges, thorns) and the four parallax layers of each district's
// forest (hills, far trunks in the fog, the middle wood, the near trees), with light shafts.
import { Rng, canvas, h2, mix, shade, type Px } from "./core";
import type { BossKind, Foe, Land, TreeKind } from "./lands";

type P = (x: number, y: number, c: string) => void;
type R = (x: number, y: number, w: number, h: number, c: string) => void;
/** a small pixel canvas drawn with pixel and rectangle stamps */
export function spr(w: number, h: number, draw: (p: P, r: R) => void): Px {
  const c = canvas(w, h), x = c.getContext("2d")!;
  const r: R = (a, b, ww, hh, col) => { x.fillStyle = col; x.fillRect(a, b, ww, hh); };
  draw((a, b, col) => r(a, b, 1, 1, col), r);
  return c;
}
/** outline every opaque shape with a dark 1-px line (the crisp sprite look) */
function outline(c: Px, col = "#140c1e"): Px {
  const w = c.width, h = c.height, src = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  const o = canvas(w, h), x = o.getContext("2d")!;
  x.fillStyle = col;
  const A = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && src[(j * w + i) * 4 + 3] > 40;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!A(i, j) && (A(i - 1, j) || A(i + 1, j) || A(i, j - 1) || A(i, j + 1))) x.fillRect(i, j, 1, 1);
  x.drawImage(c, 0, 0);
  return o;
}
const pad = (c: Px, n = 1) => { const o = canvas(c.width + n * 2, c.height + n * 2); o.getContext("2d")!.drawImage(c, n, n); return o; };

// ---------------------------------------------------------------- Pip
export type PipFrame = "idle0" | "idle1" | "run0" | "run1" | "run2" | "run3" | "jump" | "fall" | "wall" | "dash";
const SKIN = "#ffd8b0", EYE = "#1a1428";
export function pip(frame: PipFrame, cloak: string): Px {
  const dark = shade(cloak, -0.35), light = shade(cloak, 0.35);
  const c = spr(18, 18, (p, r) => {
    const bob = frame === "idle1" ? 1 : frame.startsWith("run") && (frame === "run1" || frame === "run3") ? -1 : 0;
    const Y = 1 + bob;
    // legs and boots
    const legs: Record<string, [number, number, number, number]> = { idle0: [6, 9, 0, 0], idle1: [6, 9, 0, 0], run0: [5, 10, -1, 1], run1: [6, 9, 0, 0], run2: [7, 8, 1, -1], run3: [6, 9, 0, 0], jump: [6, 9, -2, -2], fall: [6, 10, 0, 0], wall: [7, 9, 0, 0], dash: [4, 7, -1, -1] };
    const [la, lb, sa, sb] = legs[frame];
    r(la, 12 + Y + sa, 2, 3 - Math.max(0, sa), "#3a2a4a"); r(lb, 12 + Y + sb, 2, 3 - Math.max(0, sb), "#3a2a4a");
    r(la - 1, 15 + Y + Math.min(0, sa), 3, 1, "#7a4a2a"); r(lb, 15 + Y + Math.min(0, sb), 3, 1, "#7a4a2a");
    // cape flowing behind
    const capeLen = frame === "jump" ? 3 : frame === "fall" ? 2 : frame === "dash" ? 4 : 5;
    const capeX = frame === "dash" ? 0 : 3;
    r(capeX, 8 + Y, 3, capeLen, dark); r(capeX + 1, 8 + Y, 2, capeLen - 1, cloak);
    if (frame === "jump" || frame === "dash" || frame.startsWith("run")) r(capeX - 1, 9 + Y, 2, 2, dark);
    // tunic and belt
    r(5, 8 + Y, 7, 5, "#8a5a3a"); r(5, 8 + Y, 7, 1, "#a8744a"); r(5, 11 + Y, 7, 1, "#4a2a1a"); p(8, 11 + Y, "#ffd23f");
    // head: the leaf hood
    r(4, 1 + Y, 9, 7, cloak); r(5, 0 + Y, 6, 1, cloak); r(4, 1 + Y, 9, 1, light);
    r(3, 3 + Y, 2, 5, dark); p(2, 0 + Y, light); p(3, 0 + Y, cloak); p(3, 1 + Y, cloak);
    r(7, 3 + Y, 6, 5, SKIN); r(7, 3 + Y, 6, 1, shade(SKIN, -0.15));
    // eyes
    const ex = frame === "wall" ? 7 : 9;
    r(ex, 4 + Y, 1, 2, EYE); r(ex + 2, 4 + Y, 1, 2, EYE); p(ex, 4 + Y, "#ffffff"); p(ex + 2, 4 + Y, "#ffffff");
    p(12, 6 + Y, "#ff9a8a");
    // arm and the leaf blade
    if (frame === "dash") { r(11, 8 + Y, 3, 2, SKIN); r(13, 7 + Y, 5, 2, "#bff0a0"); r(13, 7 + Y, 5, 1, "#ffffff"); p(17, 8 + Y, "#7ad05a"); }
    else if (frame === "wall") { r(4, 9 + Y, 2, 2, SKIN); r(1, 10 + Y, 3, 1, "#bff0a0"); }
    else if (frame === "jump" || frame === "fall") { r(11, 7 + Y, 2, 2, SKIN); r(12, 3 + Y, 2, 4, "#bff0a0"); p(12, 3 + Y, "#ffffff"); p(13, 2 + Y, "#7ad05a"); }
    else { r(11, 9 + Y, 2, 2, SKIN); r(12, 10 + Y, 2, 4, "#bff0a0"); p(12, 10 + Y, "#ffffff"); p(13, 14 + Y, "#7ad05a"); }
  });
  return outline(c);
}

// ---------------------------------------------------------------- enemies
export function foeSprite(k: Foe, f: number, land: Land): Px {
  const acc = land.accent;
  let c: Px;
  switch (k) {
    case "goblin": c = spr(14, 15, (p, r) => {
      const cap = mix("#e83a3a", acc, 0.25);
      r(1, 1, 12, 4, cap); r(3, 0, 8, 1, cap); r(0, 3, 14, 2, shade(cap, -0.2)); p(3, 2, "#ffffff"); p(8, 1, "#ffffff"); p(11, 3, "#ffffff");
      r(3, 5, 8, 5, "#7ac84a"); r(4, 6, 2, 2, "#ffffff"); r(8, 6, 2, 2, "#ffffff"); p(5, 7, EYE); p(9, 7, EYE); r(5, 9, 4, 1, "#3a5a2a");
      r(4, 10, 6, 3, "#6a4a8a"); r(3 + (f ? 1 : 0), 13, 2, 2, "#3a2a1a"); r(8 - (f ? 1 : 0), 13, 2, 2, "#3a2a1a");
    }); break;
    case "frog": c = spr(14, 11, (p, r) => {
      const g = mix("#4ab84a", acc, 0.2);
      if (f) { r(2, 2, 10, 5, g); r(0, 6, 3, 4, g); r(11, 6, 3, 4, g); } else { r(1, 3, 12, 7, g); r(0, 8, 3, 2, g); r(11, 8, 3, 2, g); }
      r(2, 0, 3, 3, g); r(9, 0, 3, 3, g); p(3, 1, "#ffffff"); p(10, 1, "#ffffff"); p(3, 2, EYE); p(10, 2, EYE);
      r(4, 7 - (f ? 2 : 0), 6, 2, "#e8f0a0"); r(4, 5 - (f ? 2 : 0), 6, 1, "#2a5a2a");
    }); break;
    case "drone": c = spr(16, 12, (p, r) => {
      const sh = mix("#5a3a8a", acc, 0.15);
      r(3, 3, 10, 7, sh); r(4, 2, 8, 1, sh); r(4, 4, 3, 2, shade(sh, 0.4)); r(11, 5, 4, 3, "#2a1a3a"); p(13, 6, "#ffe04a");
      r(5, 9, 1, 2, "#2a1a3a"); r(9, 9, 1, 2, "#2a1a3a");
      const wy = f ? 0 : 2; r(3, wy, 5, 2, "rgba(220,240,255,0.85)"); r(8, wy, 4, 2, "rgba(200,230,255,0.85)");
    }); break;
    case "mine": c = spr(14, 14, (p, r) => {
      r(3, 3, 8, 8, "#8a2a3a"); r(2, 4, 10, 6, "#8a2a3a"); r(4, 2, 6, 10, "#8a2a3a");
      for (const [x, y] of [[6, 0], [6, 12], [0, 6], [12, 6], [2, 2], [10, 2], [2, 10], [10, 10]]) r(x, y, 2, 2, "#c8ccd8");
      r(5, 5, 4, 4, f ? "#ffe04a" : "#ff7a3a"); p(5, 5, "#ffffff");
    }); break;
    case "turret": c = spr(14, 14, (p, r) => {
      const g = mix("#3a8a3a", acc, 0.15);
      r(3, 6, 8, 8, g); r(2, 8, 10, 5, g); r(5, 3, 4, 4, shade(g, 0.15)); r(6, 1, 2, 3, "#2a3a2a"); p(6, 1, "#ff5a5a");
      p(1, 7, g); p(12, 7, g); p(0, 6, g); p(13, 6, g); r(5, 9, 1, 2, "#ffffff"); r(8, 9, 1, 2, "#ffffff");
      if (f) r(5, 0, 4, 1, "#ff9a5a");
    }); break;
    case "bat": c = spr(16, 10, (p, r) => {
      const b = "#4a2a5a";
      r(6, 3, 4, 5, b); r(6, 2, 1, 1, b); r(9, 2, 1, 1, b); p(7, 4, "#ff5a5a"); p(8, 4, "#ff5a5a");
      if (f) { r(0, 1, 6, 3, b); r(10, 1, 6, 3, b); } else { r(1, 5, 5, 3, b); r(10, 5, 5, 3, b); r(0, 7, 2, 2, b); r(14, 7, 2, 2, b); }
    }); break;
    case "knight": c = spr(18, 22, (p, r) => {
      const a = mix("#6a5aa8", acc, 0.1), d = shade(a, -0.35);
      r(5, 0, 8, 8, a); r(5, 0, 8, 2, shade(a, 0.3)); r(6, 4, 6, 2, "#140c1e"); p(8, 4, "#ff5a5a"); p(10, 4, "#ff5a5a"); r(12, 0, 2, 3, "#ff5a5a");
      r(4, 8, 10, 8, a); r(4, 8, 10, 2, shade(a, 0.25)); r(7, 10, 4, 4, d);
      r(5 + (f ? 1 : 0), 16, 3, 5, d); r(10 - (f ? 1 : 0), 16, 3, 5, d);
      r(0, 9, 4, 8, "#a8744a"); r(1, 10, 2, 6, "#ffd23f");
      r(14, 6, 2, 12, "#d8dce6"); r(13, 14, 4, 1, "#8a6a3a");
    }); break;
    case "wisp": c = spr(12, 14, (p, r) => {
      const g = mix("#8af0ff", acc, 0.3);
      r(2, 4, 8, 8, g); r(3, 2, 6, 2, g); r(4, 0, 2, 2, g); r(7, f ? 0 : 1, 2, 2, g); r(2, 12, 2, 2, g); r(6, 12, 2, 2, g);
      r(3, 5, 6, 5, "#ffffff"); p(4, 6, EYE); p(7, 6, EYE);
    }); break;
    case "slime": case "minislime": {
      const big = k === "slime", W = big ? 16 : 10, H = big ? 12 : 8, g = mix("#5ad0ff", acc, 0.3);
      c = spr(W, H, (p, r) => {
        const sq = f ? 1 : 0;
        r(1, 2 + sq, W - 2, H - 2 - sq, g); r(2, 1 + sq, W - 4, 1, g); r(0, H - 3, W, 3, g);
        r(2, 3 + sq, 3, 2, shade(g, 0.45)); p(3, 3 + sq, "#ffffff");
        r(Math.floor(W / 2) - 2, H - 5, 1, 2, EYE); r(Math.floor(W / 2) + 1, H - 5, 1, 2, EYE);
        r(0, H - 1, W, 1, shade(g, -0.3));
      });
      break;
    }
    case "hedgehog": c = spr(15, 12, (p, r) => {
      const b = "#8a5a3a", sp = "#d8c8a8";
      if (f) { r(2, 1, 11, 10, b); for (let i = 0; i < 6; i++) { p(1 + i * 2, 0, sp); p(0, 2 + i * 2 > 11 ? 11 : 2 + i * 2, sp); p(14, 2 + i, sp); } r(4, 4, 7, 4, shade(b, -0.25)); }
      else { r(1, 3, 11, 8, b); for (let i = 0; i < 6; i++) { r(1 + i * 2, 1 + (i % 2), 1, 2, sp); } r(10, 6, 4, 4, "#e8c8a0"); p(12, 7, EYE); p(14, 8, "#3a2a2a"); r(3, 10, 2, 2, "#3a2a1a"); r(8, 10, 2, 2, "#3a2a1a"); }
    }); break;
    case "archer": c = spr(14, 17, (p, r) => {
      const hood = mix("#3a7a3a", acc, 0.15);
      r(3, 0, 8, 6, hood); r(2, 2, 2, 4, hood); r(5, 2, 5, 4, "#7ac84a"); p(8, 3, "#ffffff"); p(9, 3, EYE);
      r(4, 6, 6, 6, "#8a6a3a"); r(4, 9, 6, 1, "#4a2a1a"); r(4 + (f ? 1 : 0), 12, 2, 4, "#3a2a1a"); r(8 - (f ? 1 : 0), 12, 2, 4, "#3a2a1a");
      r(11, 2, 1, 12, "#a8743a"); p(12, 1, "#a8743a"); p(12, 14, "#a8743a"); r(10, 7, 3, 1, "#d8dce6");
      r(0, 5, 2, 6, "#6a4a2a"); p(0, 4, "#ffffff"); p(1, 4, "#ffffff");
    }); break;
    case "gunner": c = spr(18, 15, (p, r) => {
      const sh = mix("#8a3a2a", acc, 0.12);
      r(2, 3, 11, 9, sh); r(3, 2, 9, 1, sh); r(4, 4, 3, 2, shade(sh, 0.4));
      r(11, 5, 7, 3, "#5a5a6a"); r(16, 4, 2, 5, "#3a3a4a"); if (f) p(17, 6, "#ffe04a");
      r(9, 4, 3, 3, "#ffe04a"); p(10, 5, EYE);
      for (let i = 0; i < 3; i++) r(3 + i * 4, 12, 2, 3, "#2a1a1a");
    }); break;
    case "hornet": c = spr(15, 12, (p, r) => {
      const y = "#ffc83a";
      r(3, 4, 8, 6, y); r(4, 5, 1, 4, "#2a1a1a"); r(7, 5, 1, 4, "#2a1a1a"); r(10, 5, 3, 4, "#2a1a1a"); p(11, 6, "#ff3a3a");
      r(0, 6, 3, 2, "#2a1a1a"); p(0, 7, "#c8ccd8");
      const wy = f ? 0 : 2; r(4, wy, 4, 3, "rgba(230,245,255,0.9)"); r(8, wy, 3, 3, "rgba(210,235,255,0.9)");
    }); break;
    case "golem": c = spr(24, 28, (p, r) => {
      const st = mix("#7a7a8a", acc, 0.08), d = shade(st, -0.3), l = shade(st, 0.25);
      r(6, 0, 12, 9, st); r(6, 0, 12, 2, l); r(8, 4, 3, 2, "#ff7a3a"); r(13, 4, 3, 2, "#ff7a3a");
      r(3, 9, 18, 11, st); r(3, 9, 18, 2, l); r(8, 12, 8, 5, d); for (const [x, y2] of [[5, 14], [17, 11], [11, 18]]) r(x, y2, 2, 1, "#5ad05a");
      r(0, 10, 4, 10, d); r(20, 10, 4, 10, d); r(0, 19, 5, 3, st); r(19, 19, 5, 3, st);
      r(5 + (f ? 1 : 0), 20, 5, 8, d); r(14 - (f ? 1 : 0), 20, 5, 8, d);
    }); break;
  }
  return outline(pad(c));
}

// ---------------------------------------------------------------- bosses
export function bossSprite(k: BossKind, f: number, land: Land): Px {
  const acc = land.accent;
  let c: Px;
  switch (k) {
    case "knight": c = spr(36, 44, (p, r) => {
      const a = mix("#4a3a7a", acc, 0.12), d = shade(a, -0.4), l = shade(a, 0.3);
      r(10, 0, 16, 14, a); r(10, 0, 16, 3, l); r(12, 7, 12, 3, "#140c1e"); r(14, 8, 2, 1, "#ff3a3a"); r(20, 8, 2, 1, "#ff3a3a");
      r(8, 0, 2, 6, acc); r(26, 0, 2, 6, acc);
      r(6, 14, 24, 16, a); r(6, 14, 24, 3, l); r(13, 18, 10, 8, d); r(16, 20, 4, 4, acc);
      r(9 + f, 30, 7, 13, d); r(20 - f, 30, 7, 13, d); r(8 + f, 41, 9, 3, "#2a2030"); r(19 - f, 41, 9, 3, "#2a2030");
      if (f === 2) { r(28, 0, 4, 28, "#e8ecf4"); r(26, 24, 8, 3, "#8a6a3a"); } else { r(30, 12, 4, 30, "#e8ecf4"); r(28, 26, 8, 3, "#8a6a3a"); }
      r(0, 16, 7, 18, "#8a6a3a"); r(1, 18, 5, 14, acc);
    }); break;
    case "queen": c = spr(46, 34, (p, r) => {
      const a = mix("#7a2a6a", acc, 0.2), l = shade(a, 0.35);
      const wy = f ? 0 : 6; r(2, wy, 16, 10, "rgba(220,240,255,0.8)"); r(28, wy, 16, 10, "rgba(220,240,255,0.8)");
      r(12, 10, 22, 16, a); r(14, 8, 18, 2, a); r(14, 11, 8, 4, l); r(15, 26, 16, 4, shade(a, -0.3));
      r(30, 12, 10, 10, shade(a, -0.15)); r(33, 14, 2, 2, "#ffffff"); r(37, 14, 2, 2, "#ffffff"); p(34, 15, EYE); p(38, 15, EYE);
      r(31, 6, 8, 4, "#ffd23f"); p(31, 5, "#ffd23f"); p(35, 4, "#ffd23f"); p(38, 5, "#ffd23f");
      r(40, 18, 5, 2, "#2a1a2a"); r(16, 30, 2, 4, "#2a1a2a"); r(26, 30, 2, 4, "#2a1a2a");
    }); break;
    case "shroom": c = spr(46, 44, (p, r) => {
      const cap = mix("#d83a4a", acc, 0.2), sq = f ? 3 : 0;
      r(2, 8 + sq, 42, 12 - sq, cap); r(6, 4 + sq, 34, 4, cap); r(12, 2 + sq, 22, 2, cap); r(4, 18, 38, 3, shade(cap, -0.3));
      for (const [x, y] of [[10, 9], [22, 6], [33, 10], [16, 14], [28, 13]]) r(x, y + sq, 4, 3, "#ffffff");
      r(18, 0 + sq, 10, 3, "#ffd23f"); p(18, -1 + sq + 1, "#ffd23f");
      r(10, 21, 26, 16 - sq, "#f0e0c8"); r(15, 24, 4, 4, EYE); r(27, 24, 4, 4, EYE); p(16, 24, "#ffffff"); p(28, 24, "#ffffff"); r(18, 31, 10, 2, "#8a3a3a");
      r(4, 24, 6, 8, "#f0e0c8"); r(36, 24, 6, 8, "#f0e0c8"); r(12, 37 - sq, 8, 7 + sq, "#8a6a4a"); r(26, 37 - sq, 8, 7 + sq, "#8a6a4a");
    }); break;
    case "wyrm": c = spr(38, 38, (p, r) => {
      const a = mix("#3a7a3a", acc, 0.2), l = shade(a, 0.3);
      r(6, 8, 26, 26, a); r(10, 4, 18, 4, a); r(8, 10, 10, 6, l);
      for (let i = 0; i < 6; i++) { r(4 + i * 5, 2 - (i % 2), 3, 4, "#e8d8a0"); }
      r(10, 14, 6, 5, "#ffe04a"); r(22, 14, 6, 5, "#ffe04a"); r(12, 15, 2, 4, EYE); r(24, 15, 2, 4, EYE);
      r(10, 24, 18, f ? 8 : 4, "#2a0a1a"); for (let i = 0; i < 4; i++) r(11 + i * 4, 24, 2, 3, "#ffffff");
    }); break;
  }
  return outline(pad(c));
}

// ---------------------------------------------------------------- things
export const lampSpr = (on: boolean) => outline(pad(spr(10, 22, (p, r) => {
  r(4, 8, 2, 14, "#3a3a4a"); r(2, 20, 6, 2, "#3a3a4a"); r(3, 7, 4, 2, "#5a5a6a");
  r(1, 0, 8, 7, on ? "#bfe8ff" : "#5a6a7a"); r(2, 1, 6, 5, on ? "#ffffff" : "#7a8a9a"); if (on) { p(3, 2, "#e0f8ff"); }
})));
export const bombSpr = (on: boolean) => outline(pad(spr(14, 16, (p, r) => {
  r(6, 9, 2, 7, "#3a8a3a"); r(2, 11, 4, 2, "#4ab04a"); r(8, 12, 4, 2, "#4ab04a");
  if (on) { r(2, 1, 10, 9, "#e83a3a"); r(4, 0, 6, 1, "#e83a3a"); r(1, 3, 12, 5, "#e83a3a"); r(5, 3, 4, 4, "#ffd23f"); r(6, 4, 2, 2, "#ffffff"); p(3, 2, "#ff8a8a"); }
  else r(5, 6, 4, 4, "#8a3a3a");
})));
export const springSpr = (up: boolean) => outline(pad(spr(14, up ? 10 : 6, (p, r) => {
  const h = up ? 10 : 6;
  r(0, h - 2, 14, 2, "#5a5a6a"); for (let y = 2; y < h - 2; y += 2) r(3, y, 8, 1, "#c8ccd8"); r(1, 0, 12, 2, "#e83a3a"); p(2, 0, "#ff8a8a");
})));
export const seedSpr = (f: number) => outline(pad(spr(8, 10, (p, r) => {
  r(1, 3, 6, 6, "#ffc83a"); r(2, 9, 4, 1, "#ffc83a"); r(0, 1, 8, 3, "#a8743a"); r(3, 0, 2, 1, "#6a4a2a"); r(2, 4, 2, 2, f ? "#ffffff" : "#fff0a0");
})));
export const cageSpr = (open: boolean, sprite: string) => outline(pad(spr(14, 16, (p, r) => {
  if (!open) { r(5, 5, 4, 5, sprite); r(6, 6, 2, 2, "#ffffff"); p(4, 6, shade(sprite, 0.4)); p(9, 6, shade(sprite, 0.4)); }
  r(0, 0, 14, 2, "#5a4a3a"); r(0, 14, 14, 2, "#5a4a3a"); r(6, -1, 2, 1, "#5a4a3a");
  if (!open) for (let x = 0; x < 14; x += 3) r(x, 2, 1, 12, "#8a7a6a");
  else { r(0, 2, 1, 4, "#8a7a6a"); r(13, 2, 1, 4, "#8a7a6a"); }
})));
export const flagSpr = (on: boolean, col: string) => outline(pad(spr(12, 26, (p, r) => {
  r(1, 0, 2, 26, "#8a7a6a"); r(0, 24, 5, 2, "#5a4a3a");
  if (on) { r(3, 1, 8, 6, col); r(3, 1, 8, 1, shade(col, 0.4)); p(10, 7, col); } else { r(3, 16, 6, 6, "#6a6a7a"); }
})));
export const doorSpr = (open: boolean) => outline(pad(spr(28, 36, (p, r) => {
  r(0, 6, 28, 30, "#7a7a8a"); r(2, 2, 24, 6, "#7a7a8a"); r(6, 0, 16, 3, "#8a8a9a");
  for (let y = 8; y < 36; y += 6) { r(0, y, 4, 1, "#5a5a6a"); r(24, y + 3, 4, 1, "#5a5a6a"); }
  r(5, 6, 18, 30, open ? "#ffe8a0" : "#2a2a3a"); r(7, 4, 14, 2, open ? "#ffe8a0" : "#2a2a3a");
  if (open) { r(8, 8, 12, 28, "#fff8d8"); r(11, 10, 6, 26, "#ffffff"); } else { r(12, 18, 4, 5, "#ffd23f"); r(13, 15, 2, 3, "#ffd23f"); }
  r(10, 0, 8, 2, "#ffd23f");
})));
export const crusherSpr = () => outline(pad(spr(28, 32, (p, r) => {
  r(0, 0, 28, 26, "#6a6a7a"); r(0, 0, 28, 3, "#8a8a9a"); r(2, 5, 24, 18, "#5a5a6a");
  for (const [x, y] of [[5, 8], [17, 14], [9, 18]]) r(x, y, 4, 3, "#4a4a5a"); r(10, 9, 8, 6, "#ff5a3a"); r(12, 11, 4, 2, "#ffe04a");
  for (let x = 0; x < 28; x += 4) { r(x, 26, 4, 2, "#c8ccd8"); r(x + 1, 28, 2, 2, "#c8ccd8"); r(x + 1, 30, 2, 2, "#e8ecf4"); }
})));
export const logSpr = (plank: string) => outline(spr(48, 7, (p, r) => {
  r(0, 1, 48, 5, plank); r(0, 0, 48, 2, "#5ab84a"); r(0, 5, 48, 1, shade(plank, -0.35));
  for (let x = 6; x < 48; x += 10) r(x, 2, 1, 3, shade(plank, -0.25));
}));
export const spriteCols = ["#ff9ad8", "#8af0ff", "#ffe07a", "#b8ff8a"];

// ---------------------------------------------------------------- tiles
/** a seamless dirt texture (stones, roots, speckles) that the ground tiles sample by world position */
export function dirtTexture(L: Land, seed: number): Px {
  const S = 64, c = canvas(S, S), x = c.getContext("2d")!, r = new Rng(seed);
  x.fillStyle = L.dirt[0]; x.fillRect(0, 0, S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const h = h2(i + seed, j); if (h < 26) { x.fillStyle = L.dirt[1]; x.fillRect(i, j, 1, 1); } else if (h > 236) { x.fillStyle = L.dirt[2]; x.fillRect(i, j, 1, 1); } }
  for (let k = 0; k < 7; k++) { const sx = r.int(0, S - 6), sy = r.int(0, S - 5), w = r.int(3, 6), h = r.int(2, 4); x.fillStyle = shade(L.dirt[2], 0.1); x.fillRect(sx, sy, w, h); x.fillStyle = shade(L.dirt[1], -0.1); x.fillRect(sx, sy + h, w, 1); x.fillStyle = shade(L.dirt[2], 0.35); x.fillRect(sx, sy, w - 1, 1); }
  for (let k = 0; k < 4; k++) { let rx = r.int(0, S), ry = r.int(0, S); x.fillStyle = shade(L.dirt[1], -0.1); for (let s = 0; s < 14; s++) { x.fillRect(((rx % S) + S) % S, ((ry % S) + S) % S, 1, 1); rx += r.int(-1, 1); ry += 1; } }
  return c;
}
/** a 16×16 thorn tile pointing up (rotated for the other sides) */
export function spikeTile(dir: number): Px {
  const c = canvas(16, 16), x = c.getContext("2d")!;
  x.translate(8, 8); x.rotate([0, Math.PI, -Math.PI / 2, Math.PI / 2][dir]); x.translate(-8, -8);
  for (let k = 0; k < 3; k++) {
    const bx = k * 5 + 1;
    for (let j = 0; j < 8; j++) { const w = Math.max(1, Math.round((j + 1) / 2)); x.fillStyle = j < 2 ? "#ffffff" : "#c8ccd8"; x.fillRect(bx + 2 - Math.floor(w / 2), 8 + j, w, 1); x.fillStyle = "#8a8e9a"; x.fillRect(bx + 2 + Math.ceil(w / 2) - 1, 8 + j, 1, 1); }
  }
  x.fillStyle = "#5a5e6a"; x.fillRect(0, 15, 16, 1);
  return c;
}

// ---------------------------------------------------------------- the forest behind
/** one tileable parallax layer of trees, `depth` 0 (far, foggy) .. 3 (near, dark) */
export function forestLayer(L: Land, depth: number, w: number, h: number, seed: number): Px {
  const c = canvas(w, h), x = c.getContext("2d")!, r = new Rng(seed);
  const fogK = [0.72, 0.5, 0.28, 0.1][depth];
  const trunk = mix(L.night ? shade(L.trunk, -0.4) : L.trunk, L.fog, fogK);
  const leaf = L.leaf.map((l) => mix(L.night ? shade(l, -0.35) : l, L.fog, fogK));
  const kind: TreeKind = L.tree;
  const n = [9, 7, 5, 4][depth];
  const R = (a: number, b: number, ww: number, hh: number, col: string) => { x.fillStyle = col; x.fillRect(Math.round(a), Math.round(b), Math.round(ww), Math.round(hh)); };
  const blob = (cx: number, cy: number, rad: number, col: string) => {
    x.fillStyle = col;
    for (let yy = -rad; yy <= rad; yy++) { const ww = Math.round(Math.sqrt(rad * rad - yy * yy) * (1 + 0.15 * Math.sin(yy * 1.7 + cx))); x.fillRect(Math.round(cx - ww), Math.round(cy + yy), ww * 2, 1); }
  };
  const wrap = (f: (ox: number) => void, cx: number, span: number) => { f(0); if (cx - span < 0) f(w); if (cx + span > w) f(-w); };
  // a band of bushes/undergrowth at the bottom
  const baseY = h - [70, 52, 34, 18][depth];
  for (let i = 0; i < n; i++) {
    const tx = (i + r.range(0.1, 0.9)) * (w / n), tw = [7, 10, 14, 20][depth] * r.range(0.8, 1.2);
    wrap((ox) => {
      const X = tx + ox;
      switch (kind) {
        case "pine": {
          R(X - tw * 0.2, 0, tw * 0.4, h, trunk);
          for (let k = 0; k < 6; k++) { const y0 = 20 + k * (baseY / 6), rad = tw * (1.4 + k * 0.35); for (let yy = 0; yy < baseY / 5; yy++) { const ww = rad * (yy / (baseY / 5)); R(X - ww, y0 + yy, ww * 2, 1, k % 2 ? leaf[0] : leaf[1]); } if (L.weather === "snow") R(X - rad * 0.4, y0 + 2, rad * 0.8, 2, mix("#ffffff", L.fog, fogK)); }
          break;
        }
        case "bamboo": {
          for (let s = 0; s < 3; s++) { const bx = X + s * tw * 0.7; R(bx, 0, tw * 0.25, h, s % 2 ? trunk : shade(trunk, 0.1)); for (let y = 10 + s * 7; y < h; y += 26) { R(bx - 1, y, tw * 0.25 + 2, 2, shade(trunk, -0.25)); R(bx + tw * 0.25, y - 6, tw * 0.6, 3, leaf[1]); } }
          break;
        }
        case "palm": {
          for (let y = baseY; y > 50; y -= 4) R(X + Math.sin(y / 40) * 10, y, tw * 0.35, 5, (y / 4) % 2 ? trunk : shade(trunk, 0.15));
          const tx2 = X + Math.sin(50 / 40) * 10; for (let a = 0; a < 7; a++) { const ang = -Math.PI + a * (Math.PI / 6); for (let s = 0; s < tw * 2.4; s++) R(tx2 + Math.cos(ang) * s, 50 + Math.sin(ang) * s * 0.5 + (s * s) / (tw * 6), 3, 2, a % 2 ? leaf[1] : leaf[2]); }
          break;
        }
        case "shroom": {
          R(X - tw * 0.25, 40 + depth * 10, tw * 0.5, h, trunk);
          const cy = 40 + depth * 10; for (let yy = 0; yy < tw; yy++) { const ww = tw * 1.8 * Math.sqrt(1 - ((tw - yy) / tw) ** 2); R(X - ww, cy - tw + yy, ww * 2, 1, leaf[yy < tw / 2 ? 1 : 0]); }
          for (let k = 0; k < 4; k++) blob(X + r.range(-tw, tw), cy - tw * 0.5 + r.range(-3, 3), 2, mix("#ffffff", L.fog, fogK));
          break;
        }
        case "crystal": {
          for (let k = 0; k < 3; k++) { const cx = X + (k - 1) * tw * 0.8, ch = baseY * r.range(0.4, 0.8), cw = tw * r.range(0.4, 0.7); for (let yy = 0; yy < ch; yy++) { const ww = cw * Math.min(1, (yy / (cw * 2))); R(cx - ww, baseY - ch + yy, ww * 2, 1, yy % 9 < 2 ? leaf[2] : leaf[k % 2]); } }
          break;
        }
        case "dead": {
          R(X - tw * 0.2, 30, tw * 0.4, h, trunk);
          for (let k = 0; k < 5; k++) { const by = 40 + k * (baseY / 6), dir = k % 2 ? 1 : -1; for (let s = 0; s < tw * 1.5; s++) R(X + dir * s, by - s * 0.6, 2, 2, trunk); }
          break;
        }
        case "gear": {
          R(X - tw * 0.25, 0, tw * 0.5, h, trunk);
          for (let k = 0; k < 3; k++) { const gy = 30 + k * (baseY / 3.5), gr = tw * 0.9; blob(X + (k % 2 ? tw : -tw) * 0.6, gy, gr, leaf[k % 3]); blob(X + (k % 2 ? tw : -tw) * 0.6, gy, gr * 0.35, trunk); for (let t = 0; t < 8; t++) { const a = t * Math.PI / 4; R(X + (k % 2 ? tw : -tw) * 0.6 + Math.cos(a) * gr - 2, gy + Math.sin(a) * gr - 2, 4, 4, leaf[k % 3]); } }
          break;
        }
        default: {
          // oak, giant, willow, birch, blossom: a straight trunk under a mass of round canopy
          const tk = kind === "giant" ? tw * 0.7 : tw * 0.38;
          R(X - tk / 2, 0, tk, h, kind === "birch" ? mix("#e8e8f0", L.fog, fogK) : trunk);
          if (kind === "birch") for (let y = 8; y < h; y += r.int(8, 16)) R(X - tk / 2, y, tk * r.range(0.3, 0.8), 2, mix("#2a2a3a", L.fog, fogK));
          else R(X - tk / 2, 0, Math.max(1, tk * 0.25), h, shade(trunk, -0.2));
          R(X - tk, baseY - 4, tk * 2, 6, shade(trunk, -0.1));
          const top = [-10, 0, 10, 20][depth];
          for (let k = 0; k < 6; k++) blob(X + r.range(-tw * 1.8, tw * 1.8), top + r.range(0, 36 + depth * 6), tw * r.range(0.9, 1.6), leaf[k % 2]);
          for (let k = 0; k < 3; k++) blob(X + r.range(-tw, tw), top + r.range(0, 20), tw * 0.6, leaf[2]);
          if (kind === "willow") for (let s = 0; s < 14; s++) R(X + r.range(-tw * 2, tw * 2), top + 30, 1, r.range(20, 60), leaf[1]);
          break;
        }
      }
    }, tx, tw * 3);
  }
  // the canopy band at the very top (closes the sky like a forest roof) and the undergrowth
  if (kind !== "palm" && kind !== "crystal" && kind !== "bamboo") for (let X = 0; X < w; X += 6) blob(X, [-6, -2, 2, 6][depth] + Math.sin(X * 0.07 + seed) * 4, 9 + depth * 2, leaf[(X / 6) % 2 ? 0 : 1]);
  for (let X = 0; X < w; X += 5) blob(X, baseY + 10 + Math.sin(X * 0.11 + depth) * 3, 7 + depth, mix(L.night ? shade(L.leaf[0], -0.4) : L.leaf[0], L.fog, fogK * 0.9));
  R(0, baseY + 14, w, h, mix(L.night ? shade(L.leaf[0], -0.5) : shade(L.leaf[0], -0.2), L.fog, fogK * 0.9));
  return c;
}
/** far hills or mountains */
export function hillsLayer(L: Land, w: number, h: number, seed: number): Px {
  const c = canvas(w, h), x = c.getContext("2d")!;
  for (const [k, col] of [[0, mix(L.sky[1], L.fog, 0.4)], [1, mix(L.leaf[0], L.sky[2], 0.65)]] as [number, string][]) {
    x.fillStyle = col;
    for (let X = 0; X < w; X++) { const y = h * (0.45 + k * 0.15) - Math.sin((X / w) * Math.PI * 2 * (2 + k) + seed + k) * h * 0.12 - Math.sin((X / w) * Math.PI * 2 * (5 + k)) * h * 0.05; x.fillRect(X, Math.round(y), 1, h); }
  }
  return c;
}
