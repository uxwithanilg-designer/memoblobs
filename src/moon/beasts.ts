// Moonblade Ninja — the yokai that aren't people: the Karasu crow that swoops, the Chochin lantern ghost with its one
// eye and lolling tongue, the shadow hound, the crystal spider on its thread, and the parts of two bosses that are drawn
// live (the Mist Serpent's head and scales, the Spider Queen). Each is painted pixel by pixel in a few frames and baked
// into sheets with the same rim light and outline as the fighters.
import { Pix, C, sheetOf, type Sheet } from "./pix";
import { finish } from "./rig";
import { shade } from "./util";

export interface BeastFig { sheets: Record<string, Sheet>; scale: number }
type Draw = (px: Pix, f: number, n: number, ox: number, oy: number, S: number) => void;
function bakeBeast(w: number, h: number, S: number, anims: Record<string, [number, Draw]>): BeastFig {
  const W = Math.ceil(w * S) & ~1, H = Math.ceil(h * S), ox = W / 2, oy = H - Math.ceil(2 * S);
  const sheets: Record<string, Sheet> = {};
  for (const [name, [n, draw]] of Object.entries(anims)) {
    const frames: Pix[] = [];
    for (let f = 0; f < n; f++) { const px = new Pix(W, H); draw(px, f, n, ox, oy, S); finish(px); frames.push(px); }
    sheets[name] = sheetOf(frames, ox, oy);
  }
  return { sheets, scale: S };
}

// ---------------------------------------------------------------- Karasu crow
function crowDraw(col: string, eye: string, mode: "flap" | "dive" | "hurt"): Draw {
  return (px, f, n, ox, oy, S) => {
    const cy = oy - 10 * S, body = C(col), dark = C(shade(col, -0.35)), lite = C(shade(col, 0.25));
    const ph = mode === "flap" ? Math.sin((f / n) * Math.PI * 2) : mode === "dive" ? -0.6 : 0.8;
    const tilt = mode === "dive" ? 4 * S : 0;
    // back wing
    px.poly([ox - 1 * S, cy - 1 * S, ox - 6 * S, cy - 9 * S * ph - 2 * S, ox - 11 * S, cy - 6 * S * ph, ox - 4 * S, cy + 2 * S], dark);
    px.ell(ox, cy + tilt * 0.3, 5.5 * S, 3.6 * S, body);
    px.poly([ox - 5 * S, cy, ox - 10 * S, cy + 2 * S + tilt, ox - 9 * S, cy + 4 * S + tilt, ox - 4 * S, cy + 2.5 * S], dark); // tail
    px.disc(ox + 5 * S, cy - 2 * S + tilt, 2.6 * S, body);
    px.poly([ox + 7 * S, cy - 2.6 * S + tilt, ox + 11 * S, cy - 1.4 * S + tilt, ox + 7 * S, cy - 0.6 * S + tilt], C("#ffc23a"));
    px.set(ox + 6 * S, cy - 3 * S + tilt, C(eye)); px.set(ox + 6 * S + 1, cy - 3 * S + tilt, C(eye));
    // front wing
    px.poly([ox + 1 * S, cy - 1 * S, ox - 2 * S, cy - 10 * S * ph - 3 * S, ox - 8 * S, cy - 7 * S * ph - 1 * S, ox - 3 * S, cy + 2 * S], lite);
    for (let i = 0; i < 3; i++) px.seg(ox - (2 + i * 2) * S, cy - (8 - i * 2) * S * ph - 2 * S, ox - (3 + i * 2) * S, cy - (4 - i) * S * ph, 0.5 * S, body);
    px.seg(ox + 1 * S, cy + 3 * S, ox + 2 * S, cy + 6 * S, 0.5 * S, C("#ffc23a")); px.seg(ox - 1 * S, cy + 3 * S, ox, cy + 6 * S, 0.5 * S, C("#ffc23a"));
  };
}

// ---------------------------------------------------------------- Chochin lantern ghost
function wispDraw(paper: string, mode: "float" | "spit" | "hurt"): Draw {
  return (px, f, n, ox, oy, S) => {
    const bob = Math.sin((f / n) * Math.PI * 2) * 1.2 * S, cy = oy - 11 * S + bob;
    const pc = C(paper), pd = C(shade(paper, -0.3));
    px.ell(ox, cy, 6 * S, 7.5 * S, pc);
    for (let i = -2; i <= 2; i++) px.seg(ox - 6 * S, cy + i * 2.6 * S, ox + 6 * S, cy + i * 2.6 * S, 0.35 * S, pd);
    px.rect(ox - 4 * S, cy - 8.5 * S, 8 * S, 1.6 * S, C("#2a1a14")); px.rect(ox - 4 * S, cy + 7 * S, 8 * S, 1.6 * S, C("#2a1a14"));
    // the rip that is its mouth, the tongue, the eye
    const open = mode === "spit" ? 2.2 : mode === "hurt" ? 1.6 : 1;
    px.ell(ox + 1.5 * S, cy + 2.5 * S, 3.6 * S, 1.3 * S * open, C("#3a0a14"));
    px.taper(ox + 2 * S, cy + 3 * S, ox + 3 * S + Math.sin(f * 1.7) * 1.5 * S, cy + 9 * S, 1.3 * S, 0.8 * S, C("#ff5a7a"));
    px.disc(ox + 1 * S, cy - 2.6 * S, 2.4 * S, C("#fff6e0"));
    px.disc(ox + 1.6 * S, cy - 2.4 * S, 1.1 * S, C(mode === "hurt" ? "#ffffff" : "#1a1010"));
    // the flame on top
    px.taper(ox, cy - 9 * S, ox + Math.sin(f * 2.1) * 1.2 * S, cy - 13 * S, 1.6 * S, 0.3 * S, C("#ffb03a"));
  };
}

// ---------------------------------------------------------------- shadow hound
function houndDraw(col: string, eye: string, mode: "run" | "idle" | "leap" | "hurt"): Draw {
  return (px, f, n, ox, oy, S) => {
    const body = C(col), dark = C(shade(col, -0.35)), ph = (f / n) * Math.PI * 2;
    const by = oy - 7 * S + (mode === "run" ? Math.abs(Math.sin(ph)) * -1.2 * S : 0) + (mode === "leap" ? -2 * S : 0);
    const legs = (x: number, a: number, c: number) => { const kx = x + Math.sin(a) * 3 * S, ky = by + 2 * S + Math.cos(a) * 3 * S; px.seg(x, by + 1 * S, kx, ky, 0.9 * S, c); px.seg(kx, ky, kx + Math.sin(a * 0.5) * 2 * S, ky + 2.6 * S, 0.8 * S, c); };
    const sw = mode === "run" ? 0.9 : mode === "leap" ? 1.2 : 0.15;
    legs(ox - 4 * S, Math.sin(ph) * sw - (mode === "leap" ? 1 : 0), dark); legs(ox + 4 * S, Math.sin(ph + 1.2) * sw + (mode === "leap" ? 1 : 0), dark);
    px.ell(ox, by, 7 * S, 3.4 * S, body);
    px.taper(ox - 6 * S, by - 1 * S, ox - 11 * S, by - 4 * S + Math.sin(ph) * S, 1.6 * S, 0.5 * S, body); // tail
    px.disc(ox + 7 * S, by - 2.5 * S, 2.8 * S, body);
    px.poly([ox + 8 * S, by - 3.5 * S, ox + 12.5 * S, by - 1.8 * S, ox + 8.5 * S, by - 0.6 * S], body);
    px.poly([ox + 6 * S, by - 4.5 * S, ox + 6.8 * S, by - 8 * S, ox + 8.2 * S, by - 4.8 * S], dark);
    px.set(ox + 8.5 * S, by - 3.4 * S, C(eye)); px.set(ox + 8.5 * S + 1, by - 3.4 * S, C(eye));
    if (mode === "leap" || mode === "hurt") px.seg(ox + 9 * S, by - 0.6 * S, ox + 12 * S, by - 0.2 * S, 0.4 * S, C("#fff2f2"));
    legs(ox - 3 * S, Math.sin(ph + 2.4) * sw - (mode === "leap" ? 1 : 0), body); legs(ox + 5 * S, Math.sin(ph + 3.4) * sw + (mode === "leap" ? 1 : 0), body);
  };
}

// ---------------------------------------------------------------- crystal spider
function spiderDraw(col: string, eye: string, mode: "walk" | "hang" | "hurt", big = false): Draw {
  return (px, f, n, ox, oy, S) => {
    const body = C(col), dark = C(shade(col, -0.4)), lite = C(shade(col, 0.4)), ph = (f / n) * Math.PI * 2;
    const by = oy - 6 * S;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const a = ph + i * 0.8 + (s > 0 ? Math.PI : 0), lift = mode === "walk" ? Math.max(0, Math.sin(a)) * 2 * S : 0;
      const kx = ox + s * (3 + i * 1.2) * S, ky = by - (4 + (i % 2)) * S - lift;
      const fx = ox + s * (6 + i * 1.6) * S, fy = by + 6 * S - lift * 0.5;
      px.seg(ox + s * 1.5 * S, by, kx, ky, 0.6 * S, dark); px.seg(kx, ky, fx, fy, 0.5 * S, i % 2 ? body : dark);
    }
    px.ell(ox - 1 * S, by - 1 * S, 5 * S, 4 * S, body);
    px.poly([ox - 3 * S, by - 4 * S, ox - 1 * S, by - 8 * S, ox + 1 * S, by - 4 * S], lite);
    px.ell(ox + 4 * S, by + 0.5 * S, 2.6 * S, 2.2 * S, dark);
    for (let i = 0; i < 3; i++) px.set(ox + (3.6 + i) * S, by - 0.4 * S, C(eye));
    if (big) { px.poly([ox - 6 * S, by - 4 * S, ox - 4 * S, by - 11 * S, ox - 2 * S, by - 6 * S, ox, by - 12 * S, ox + 1 * S, by - 5 * S], C("#ffd84a")); for (let i = 0; i < 4; i++) px.disc(ox - 3 * S + i * 1.8 * S, by + 1 * S, 0.7 * S, C(eye)); }
    if (mode === "hurt") px.ell(ox - 1 * S, by - 1 * S, 2 * S, 1.5 * S, C("#ffffff"));
  };
}

// ---------------------------------------------------------------- serpent parts (drawn along a chain in the game)
function serpentHead(col: string, open: number): Draw {
  return (px, _f, _n, ox, oy, S) => {
    const c = C(col), d = C(shade(col, -0.35)), l = C(shade(col, 0.3)), cy = oy - 10 * S;
    px.ell(ox - 2 * S, cy, 7 * S, 5.5 * S, c);
    px.poly([ox + 2 * S, cy - 4 * S, ox + 12 * S, cy - 3 * S - open * 2 * S, ox + 13 * S, cy - 1 * S - open * 2 * S, ox + 3 * S, cy + 0.5 * S], c);
    px.poly([ox + 2 * S, cy + 1 * S, ox + 11 * S, cy + 1.5 * S + open * 4 * S, ox + 10 * S, cy + 3.5 * S + open * 4 * S, ox, cy + 4 * S], d);
    if (open > 0.2) { px.poly([ox + 3 * S, cy - 0.5 * S, ox + 11 * S, cy - 1.2 * S - open * 2 * S, ox + 10 * S, cy + 1.2 * S + open * 4 * S, ox + 3 * S, cy + 1.2 * S], C("#5a0a1a")); for (let i = 0; i < 3; i++) px.poly([ox + (5 + i * 2) * S, cy - 1 * S - open * S, ox + (5.6 + i * 2) * S, cy + 0.6 * S, ox + (6.2 + i * 2) * S, cy - 1 * S - open * S], C("#fff4e0")); }
    px.disc(ox + 3 * S, cy - 3 * S, 1.6 * S, C("#ffe04a")); px.rect(ox + 3 * S, cy - 4.2 * S, 0.8 * S, 2.4 * S, C("#1a0a0a"));
    for (let i = 0; i < 4; i++) px.poly([ox - (4 + i * 2) * S, cy - 4.5 * S, ox - (3 + i * 2) * S, cy - 8 * S - (i % 2) * S, ox - (2 + i * 2) * S, cy - 4.5 * S], l);
    px.taper(ox - 3 * S, cy - 4 * S, ox - 10 * S, cy - 9 * S, 1.2 * S, 0.3 * S, C("#e8dcc0"));
  };
}
function serpentScale(col: string): Draw {
  return (px, f, _n, ox, oy, S) => {
    const c = C(f ? shade(col, -0.1) : col), cy = oy - 6 * S;
    px.disc(ox, cy, 5.5 * S, c);
    px.ell(ox, cy + 2.5 * S, 4 * S, 2.4 * S, C("#e8d8a8"));
    px.poly([ox - 2 * S, cy - 4.5 * S, ox, cy - 8.5 * S, ox + 2 * S, cy - 4.5 * S], C(shade(col, 0.3)));
  };
}

export const beastFigs = {
  crow: (col = "#2a2a3e", eye = "#ff4a4a") => bakeBeast(30, 24, 1, { fly: [4, crowDraw(col, eye, "flap")], dive: [1, crowDraw(col, eye, "dive")], hurt: [1, crowDraw(col, eye, "hurt")] }),
  wisp: (paper = "#f2dcae") => bakeBeast(24, 30, 1, { fly: [4, wispDraw(paper, "float")], strike: [2, wispDraw(paper, "spit")], hurt: [1, wispDraw(paper, "hurt")] }),
  hound: (col = "#2e2440", eye = "#ff5a3a") => bakeBeast(32, 20, 1, { run: [6, houndDraw(col, eye, "run")], idle: [2, houndDraw(col, eye, "idle")], strike: [1, houndDraw(col, eye, "leap")], hurt: [1, houndDraw(col, eye, "hurt")] }),
  spider: (col = "#3ac8c0", eye = "#ff3a6a") => bakeBeast(30, 20, 1, { walk: [4, spiderDraw(col, eye, "walk")], idle: [1, spiderDraw(col, eye, "hang")], hurt: [1, spiderDraw(col, eye, "hurt")] }),
  queen: (col = "#7a3ac8", eye = "#ff3a3a") => bakeBeast(34, 24, 3.2, { walk: [4, spiderDraw(col, eye, "walk", true)], idle: [1, spiderDraw(col, eye, "hang", true)], hurt: [1, spiderDraw(col, eye, "hurt", true)] }),
  serpent: (col = "#2a8a6a") => bakeBeast(34, 26, 2.4, { head: [1, serpentHead(col, 0)], bite: [1, serpentHead(col, 1)], scale: [2, serpentScale(col)] }),
};
