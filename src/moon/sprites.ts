// Moonblade Ninja — every sprite that isn't a fighter, painted once at load: spinning mon coins, hearts, shuriken packs,
// moon orbs, scrolls, silver moon coins, cages with a villager inside, spirit lanterns dark and lit, checkpoint shrines,
// the Moon Gate (sealed and open), clay pots, bamboo springs, swing hooks, rafts, saw blades, fire jets, swinging blades,
// crumbling stone, the defended shrine; every projectile (arrows, teppo shot, kunai, shuriken, bombs, fireballs, tengu
// feathers, rocks, ice, rockets, foxfire, webs, water, crescent waves, dark orbs); the blade smears of each slash; and
// soft glow sprites for the lighting.
import { Pix, C } from "./pix";
import { finish } from "./rig";
import { canvas, ctx2d, shade, TAU } from "./util";

export interface Spr { img: HTMLCanvasElement; ox: number; oy: number; w: number; h: number }
function make(w: number, h: number, ox: number, oy: number, draw: (p: Pix) => void, outline = true): Spr {
  const p = new Pix(w, h); draw(p); if (outline) finish(p); return { img: p.toCanvas(), ox, oy, w, h };
}
const gold = C("#ffd23f"), goldD = C("#c88a10"), goldL = C("#fff4b0");

export function buildSprites() {
  const coin = [8, 6, 3, 6].map((w) => make(10, 10, 5, 5, (p) => { p.ell(5, 5, w / 2, 4, goldD); p.ell(5, 5, Math.max(0.6, w / 2 - 1), 3.2, gold); if (w > 4) { p.rect(4, 4, 2, 2, goldD); p.set(3, 3, goldL); } }));
  const heart = make(11, 10, 5, 5, (p) => { const r = C("#ff3a5a"); p.disc(3.5, 3.5, 2.6, r); p.disc(7.5, 3.5, 2.6, r); p.poly([1, 4, 10, 4, 5.5, 9.5], r); p.set(3, 2, C("#ffc8d0")); });
  const stars = make(11, 11, 5, 5, (p) => { const s = C("#c8d4e0"); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; p.taper(5.5, 5.5, 5.5 + Math.cos(a) * 5, 5.5 + Math.sin(a) * 5, 1.6, 0.3, s); } p.disc(5.5, 5.5, 1.2, C("#3a3a46")); });
  const orb = make(8, 8, 4, 4, (p) => { p.disc(4, 4, 3, C("#5ac8ff")); p.disc(3.5, 3.5, 1.5, C("#e8f8ff")); }, false);
  const scroll = make(14, 12, 7, 6, (p) => { p.rect(2, 3, 10, 6, C("#f2e2b8")); p.rect(1, 2, 2, 8, C("#a8783a")); p.rect(11, 2, 2, 8, C("#a8783a")); p.rect(6, 3, 2, 6, C("#d8303a")); p.rect(4, 5, 1, 2, C("#3a2a1a")); p.rect(9, 5, 1, 2, C("#3a2a1a")); });
  const moon = make(14, 14, 7, 7, (p) => { p.disc(7, 7, 6, C("#c8d4e8")); p.disc(7, 7, 5, C("#eef4ff")); p.disc(9, 6, 3.6, C("#c8d4e8")); p.set(5, 4, C("#ffffff")); });
  const cage = [0, 1].map((broken) => make(28, 30, 14, 29, (p) => {
    const wood = C("#6a4428"), d = C("#3a2414");
    if (!broken) { p.rect(3, 2, 22, 3, wood); p.rect(3, 26, 22, 3, wood); }
    // the villager inside
    p.disc(14, 13, 3, C("#f0c8a0")); p.rect(11, 16, 6, 7, C(broken ? "#5a8ac8" : "#4a6a9a")); p.rect(12, 23, 2, 3, C("#3a2a2a")); p.rect(15, 23, 2, 3, C("#3a2a2a")); p.rect(11, 10, 6, 2, C("#2a1a1a"));
    if (broken) { p.rect(9, 12, 2, 6, C("#f0c8a0")); p.rect(17, 12, 2, 6, C("#f0c8a0")); p.rect(2, 26, 9, 3, wood); p.rect(18, 27, 8, 2, wood); }
    else for (let i = 0; i < 5; i++) p.rect(4 + i * 5, 5, 2, 21, i % 2 ? d : wood);
  }));
  const lanterns = [0, 1].map((lit) => make(16, 22, 8, 21, (p) => { p.rect(7, 0, 2, 3, C("#3a2a1a")); p.ell(8, 11, 6, 7, C(lit ? "#ffb04a" : "#8a8070")); p.rect(2, 4, 12, 2, C("#2a1a14")); p.rect(2, 16, 12, 2, C("#2a1a14")); for (let i = 0; i < 3; i++) p.rect(3, 7 + i * 3, 10, 1, C(lit ? "#ffd890" : "#6a6458")); if (lit) p.rect(6, 9, 4, 4, C("#fff4d0")); p.rect(7, 18, 2, 4, C("#3a2a1a")); }));
  const shrines = [0, 1].map((lit) => make(30, 34, 15, 33, (p) => { const st = C("#8a8478"); p.rect(4, 29, 22, 4, st); p.rect(8, 15, 14, 14, C("#5a3e2a")); p.rect(11, 18, 8, 8, C(lit ? "#ffe2a0" : "#2a2018")); if (lit) p.rect(14, 20, 2, 4, C("#ffffff")); p.poly([3, 15, 27, 15, 22, 8, 8, 8], C("#2a2a34")); p.rect(14, 4, 2, 4, C("#d8a838")); p.rect(2, 15, 26, 1, C("#4a4a5a")); p.rect(6, 31, 3, 2, C("#c8302a")); p.rect(21, 31, 3, 2, C("#c8302a")); }));
  const gates = [0, 1].map((open) => make(84, 90, 42, 89, (p) => {
    const red = C(open ? "#e83a2a" : "#8a2a22"), dk = C("#1a1010");
    if (open) { for (let y = 26; y < 89; y++) for (let x = 16; x < 68; x++) if (((x * 7 + y * 3) % 11) < 6) p.set(x, y, C(y % 6 < 3 ? "#bfe8ff" : "#8ac8ff")); p.disc(42, 52, 14, C("#eaf6ff")); }
    else for (let y = 26; y < 89; y++) for (let x = 16; x < 68; x++) if ((x + y) % 5 === 0) p.set(x, y, C("#3a2a4a"));
    p.rect(12, 18, 5, 71, red); p.rect(67, 18, 5, 71, red);
    p.poly([2, 14, 82, 14, 78, 20, 6, 20], dk); p.poly([2, 14, 0, 8, 8, 14], dk); p.poly([82, 14, 84, 8, 76, 14], dk);
    p.rect(8, 26, 68, 4, red); p.rect(38, 18, 8, 9, red); p.rect(39, 19, 6, 6, C("#f2e2b8"));
    p.disc(42, 22, 2, C(open ? "#bfe8ff" : "#5a4a3a"));
  }));
  const pot = make(14, 14, 7, 13, (p) => { p.ell(7, 8, 5.5, 5, C("#a8603a")); p.rect(4, 2, 6, 3, C("#8a4a2a")); p.rect(3, 7, 8, 1, C("#d8a070")); });
  const spring = [0, 1].map((up) => make(18, 14, 9, 13, (p) => { p.rect(1, 11, 16, 3, C("#5a4a3a")); for (let i = 0; i < 3; i++) p.rect(4 + i * 4, up ? 3 : 7, 2, up ? 8 : 4, C("#8ab84a")); p.rect(1, up ? 1 : 5, 16, 3, C("#c8a040")); }));
  const hook = make(12, 12, 6, 6, (p) => { p.disc(6, 6, 4.6, C("#c8c8d8")); p.disc(6, 6, 2.6, 0); p.disc(6, 6, 1.2, C("#5af0ff")); });
  const mover = make(52, 10, 26, 0, (p) => { p.rect(1, 0, 50, 6, C("#8a5a34")); for (let x = 6; x < 50; x += 8) p.rect(x, 0, 1, 6, C("#4a2e18")); p.rect(1, 0, 50, 1, C("#c8946a")); p.rect(10, 6, 2, 3, C("#3a2a1a")); p.rect(40, 6, 2, 3, C("#3a2a1a")); });
  const saw = make(26, 26, 13, 13, (p) => { const s = C("#b8c0cc"); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; p.poly([13 + Math.cos(a) * 9, 13 + Math.sin(a) * 9, 13 + Math.cos(a + 0.2) * 12.5, 13 + Math.sin(a + 0.2) * 12.5, 13 + Math.cos(a + 0.5) * 9, 13 + Math.sin(a + 0.5) * 9], s); } p.disc(13, 13, 9, s); p.disc(13, 13, 5, C("#7a8290")); p.disc(13, 13, 2, C("#2a2a34")); p.disc(10, 9, 1.5, C("#ffffff")); });
  const pendulum = make(30, 14, 15, 2, (p) => { p.poly([2, 4, 28, 4, 22, 12, 8, 12], C("#c8ccd8")); p.rect(2, 4, 26, 1, C("#ffffff")); p.rect(12, 0, 6, 5, C("#3a3a46")); });
  const nozzle = make(16, 8, 8, 7, (p) => { p.rect(2, 2, 12, 6, C("#4a4a54")); p.rect(5, 0, 6, 3, C("#2a2a34")); p.rect(2, 2, 12, 1, C("#7a7a86")); });
  const crumble = make(16, 8, 0, 0, (p) => { p.rect(0, 0, 16, 6, C("#8a7a6a")); p.rect(0, 0, 16, 1, C("#c8b8a8")); p.set(5, 2, C("#3a2a2a")); p.set(6, 3, C("#3a2a2a")); p.set(11, 1, C("#3a2a2a")); p.set(10, 2, C("#3a2a2a")); }, false);
  const defend = make(48, 52, 24, 51, (p) => { const st = C("#8a8478"); p.rect(4, 46, 40, 5, st); p.rect(10, 22, 28, 24, C("#6a3e2a")); p.rect(14, 26, 20, 16, C("#ffe2a0")); p.rect(22, 28, 4, 10, C("#ffffff")); p.poly([2, 22, 46, 22, 38, 10, 10, 10], C("#2a2a34")); p.rect(22, 4, 4, 7, C("#d8a838")); p.rect(1, 22, 46, 2, C("#c8302a")); });
  // projectiles
  const P = {
    arrow: make(16, 5, 8, 2, (p) => { p.rect(1, 2, 12, 1, C("#c8a070")); p.poly([12, 0, 15, 2, 12, 4], C("#d8dce4")); p.rect(0, 1, 3, 3, C("#e8e2d0")); }),
    bullet: make(6, 4, 3, 2, (p) => { p.rect(1, 1, 4, 2, C("#ffe08a")); p.set(4, 1, C("#ffffff")); }, false),
    kunai: make(11, 5, 5, 2, (p) => { p.rect(0, 2, 4, 1, C("#2a1d24")); p.poly([3, 0, 10, 2, 3, 4], C("#d8dce4")); p.disc(1, 2, 1, C("#ff5ab8")); }),
    star: make(9, 9, 4, 4, (p) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; p.taper(4.5, 4.5, 4.5 + Math.cos(a) * 4, 4.5 + Math.sin(a) * 4, 1.4, 0.2, C("#d8dce4")); } p.disc(4.5, 4.5, 1, C("#3a3a46")); }),
    bomb: make(9, 10, 4, 5, (p) => { p.disc(4.5, 6, 3.5, C("#24222c")); p.set(3, 4, C("#6a6a7a")); p.rect(4, 0, 1, 3, C("#c8a070")); p.set(5, 0, C("#ffd25a")); }),
    fireball: make(10, 10, 5, 5, (p) => { p.disc(5, 5, 4, C("#ff6a1a")); p.disc(5, 5, 2.6, C("#ffb03a")); p.disc(5, 5, 1.2, C("#fff2c0")); }, false),
    feather: make(13, 6, 6, 3, (p) => { p.taper(1, 3, 12, 3, 0.6, 2, C("#2a2a3a")); p.seg(1, 3, 12, 3, 0.3, C("#8a8aa8")); }),
    rock: make(12, 12, 6, 6, (p) => { p.disc(6, 6, 5, C("#6a5a4a")); p.disc(4.5, 4.5, 2, C("#8a7a6a")); }),
    ice: make(12, 6, 6, 3, (p) => { p.taper(0, 3, 11, 3, 0.4, 2.4, C("#bfe8ff")); p.seg(2, 2, 10, 2, 0.3, C("#ffffff")); }),
    rocket: make(14, 6, 7, 3, (p) => { p.rect(2, 1, 9, 4, C("#8a8a9a")); p.poly([11, 1, 14, 3, 11, 5], C("#c83a2a")); p.rect(0, 0, 3, 6, C("#5a5a6a")); }),
    foxfire: make(9, 9, 4, 4, (p) => { p.disc(4.5, 4.5, 3.6, C("#5ac8ff")); p.disc(4.5, 4.5, 2, C("#e8f8ff")); }, false),
    web: make(12, 12, 6, 6, (p) => { const w = C("#e8e8f0"); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; p.seg(6 - Math.cos(a) * 5, 6 - Math.sin(a) * 5, 6 + Math.cos(a) * 5, 6 + Math.sin(a) * 5, 0.4, w); } p.ell(6, 6, 3, 3, 0); p.ell(6, 6, 3.4, 3.4, w); p.ell(6, 6, 2.6, 2.6, 0); }, false),
    water: make(8, 8, 4, 4, (p) => { p.disc(4, 4, 3, C("#5ab8e8")); p.set(3, 2, C("#e8f8ff")); }),
    spark: make(8, 8, 4, 4, (p) => { p.disc(4, 4, 3, C("#ffe85a")); p.disc(4, 4, 1.5, C("#ffffff")); }, false),
    bolt: make(8, 18, 4, 9, (p) => { p.seg(4, 0, 2, 7, 1, C("#fff6a0")); p.seg(2, 7, 6, 10, 1, C("#fff6a0")); p.seg(6, 10, 3, 18, 1, C("#ffffff")); }, false),
    crescent: make(18, 34, 9, 17, (p) => { p.ell(9, 17, 8, 16, C("#ff8a5a")); p.ell(5, 17, 7, 14, 0); p.ell(9, 17, 6, 13, C("#ffe0c8")); p.ell(4, 17, 6, 12, 0); }, false),
    orb: make(12, 12, 6, 6, (p) => { p.disc(6, 6, 5, C("#6a2aa8")); p.disc(6, 6, 3, C("#1a0a2a")); p.disc(5, 5, 1, C("#e8a8ff")); }, false),
    shuriken: make(9, 9, 4, 4, (p) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3; p.taper(4.5, 4.5, 4.5 + Math.cos(a) * 4.2, 4.5 + Math.sin(a) * 4.2, 1.5, 0.2, C("#e8eef8")); } p.disc(4.5, 4.5, 1, C("#2a2a34")); }),
    moonwave: make(22, 44, 11, 22, (p) => { p.ell(11, 22, 10, 21, C("#9fe8ff")); p.ell(6, 22, 9, 19, 0); p.ell(11, 22, 7, 18, C("#eaffff")); p.ell(5, 22, 7, 17, 0); }, false),
    icekunai: make(12, 5, 6, 2, (p) => { p.taper(0, 2.5, 11, 2.5, 0.5, 2, C("#a8f0ff")); p.seg(3, 2, 10, 2, 0.3, C("#ffffff")); }, false),
    wave: make(16, 14, 8, 13, (p) => { p.poly([0, 14, 4, 4, 8, 0, 12, 4, 16, 14], C("#e8d8c0")); p.poly([3, 14, 6, 6, 8, 3, 10, 6, 13, 14], C("#fff8e8")); }, false),
  };
  return { coin, heart, stars, orb, scroll, moon, cage, lanterns, shrines, gates, pot, spring, hook, mover, saw, pendulum, nozzle, crumble, defend, P };
}
export type Sprites = ReturnType<typeof buildSprites>;

/** blade smears: crescent arcs (the three combo cuts, the air cut and the down stab) in a colour, 4 frames each */
export function smears(color: string) {
  const out: Record<string, Spr[]> = {};
  const arcs: Record<string, [number, number, number, number]> = { slash1: [-110, 40, 26, 14], slash2: [70, -100, 26, 14], slash3: [-10, 10, 40, 6], air: [-120, 60, 26, 14], dstab: [60, 120, 22, 10], spin: [0, 360, 30, 10] };
  for (const [k, [a0, a1, R, th]] of Object.entries(arcs)) {
    out[k] = [0, 1, 2, 3].map((f) => {
      const W = R * 2 + 12, p = new Pix(W, W), c = W / 2, t = (f + 1) / 4;
      const end = a0 + (a1 - a0) * Math.min(1, t * 1.4), start = a0 + (a1 - a0) * Math.max(0, t * 1.4 - 0.75);
      const lo = Math.min(start, end), hi = Math.max(start, end);
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - c, dy = y + 0.5 - c, r = Math.hypot(dx, dy);
        let a = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (k === "spin") a = (a + 360) % 360;
        if (a < lo || a > hi) continue;
        const u = (a - lo) / Math.max(1, hi - lo), inner = R - th * u * (k === "slash3" ? 0.2 : 1);
        if (k === "slash3") { if (Math.abs(dy) < th * 0.5 * (1 - Math.abs(dx) / R) && dx > -6 && dx < R) p.set(x, y, C(u > 0.6 ? "#ffffff" : color, Math.round(255 * (1 - f * 0.2)))); continue; }
        if (r <= R && r >= inner) p.set(x, y, C(r > R - 2 ? "#ffffff" : u > 0.55 ? shade(color, 0.4) : color, Math.round(255 * (0.55 + u * 0.45) * (1 - f * 0.18))));
      }
      return { img: p.toCanvas(), ox: c, oy: c, w: W, h: W };
    });
  }
  return out;
}

const glows = new Map<string, HTMLCanvasElement>();
/** a soft round light (cached by colour and size) for additive drawing */
export function glow(color: string, r: number) {
  const key = color + r;
  let c = glows.get(key);
  if (!c) {
    c = canvas(r * 2, r * 2); const x = ctx2d(c);
    const g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, color); g.addColorStop(0.35, color + "88"); g.addColorStop(1, color + "00");
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    glows.set(key, c);
  }
  return c;
}
