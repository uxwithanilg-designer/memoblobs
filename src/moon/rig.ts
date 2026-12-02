// Moonblade Ninja — the pixel rig. Every fighter is a little skeleton (lean, hips and knees, shoulders and elbows, head,
// body bob and the weapon's angle) drawn pixel by pixel from its Look: a hooded ninja, a kunoichi with a ponytail, a
// straw-hat ronin, ashigaru in lacquered jingasa, samurai in horned kabuto, oni with horns and tusks, tengu with long
// noses and wings, a fox-masked spirit, a clockwork samurai… each with its own weapon (katana, nodachi, kama, yari,
// naginata, kanabo, bow, teppo, kunai, bombs, a paper lantern, a shield). Animations are key poses eased into 4–8
// frames and baked once into sprite sheets with a moonlit rim and a dark outline, so the game only copies pixels.
import { Pix, C, sheetOf, type Sheet } from "./pix";
import { DEG, shade, smooth } from "./util";

export type Head = "hood" | "pony" | "kasa" | "jingasa" | "kabuto" | "oni" | "fox" | "bald" | "tengu" | "helm" | "band";
export type Body = "slim" | "armor" | "robe" | "bulky";
export type Weapon = "katana" | "nodachi" | "kama" | "spear" | "naginata" | "club" | "bow" | "gun" | "kunai" | "bomb" | "lantern" | "none" | "staff";
export interface Look {
  scale: number;
  skin: string; suit: string; suit2: string; accent: string; trim: string; eye: string;
  head: Head; body: Body; weapon: Weapon;
  blade?: string; metal?: string; shield?: string; wings?: string; horns?: string; crest?: string; hair?: string;
  /** a second weapon in the back hand (twin blades) */
  twin?: boolean;
}
/** [lean, hipF, kneeF, hipB, kneeB, shF, elF, shB, elB, head, bob, weapon] — degrees (0 = down, 90 = forward, 180 = up) */
export type Pose = number[];
export interface AnimDef { n: number; loop: boolean; keys: [number, Pose][] }
export type AnimSet = Record<string, AnimDef>;

const OUT = C("#0b0912"), RIM = C("#d6e6ff"), DARK = C("#05040a");

function pose(keys: [number, Pose][], t: number): Pose {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, p1] = keys[i];
    if (t <= t1) {
      const [t0, p0] = keys[i - 1];
      const k = smooth((t - t0) / Math.max(1e-6, t1 - t0));
      return p0.map((v, j) => v + (p1[j] - v) * k);
    }
  }
  return keys[keys.length - 1][1];
}

// ---------------------------------------------------------------- drawing one figure
export function figure(px: Pix, k: Look, p: Pose, ox: number, oy: number) {
  const S = k.scale, R = DEG;
  const [lean0, hF, kF, hB, kB, sF, eF, sB, eB, hd, bob, w] = p;
  const lean = lean0 * R;
  const hipX = ox, hipY = oy - 13 * S + bob * S;
  const tl = 9 * S;
  const neckX = hipX + Math.sin(lean) * tl, neckY = hipY - Math.cos(lean) * tl;
  const suit = k.suit, back = shade(suit, -0.3), boots = shade(k.suit2, -0.35);
  const bulk = k.body === "bulky" ? 1.35 : k.body === "armor" ? 1.12 : 1;
  const limb = 1.45 * S * bulk, legR = 1.7 * S * bulk;

  // wings behind everything
  if (k.wings) {
    const wc = C(k.wings), wd = C(shade(k.wings, -0.3));
    const flap = Math.sin((hd + bob * 30) * R) * 3 * S;
    px.poly([neckX - 1 * S, neckY + 2 * S, neckX - 13 * S, neckY - 7 * S + flap, neckX - 16 * S, neckY + 1 * S + flap, neckX - 12 * S, neckY + 8 * S, neckX - 3 * S, neckY + 7 * S], wd);
    for (let i = 0; i < 4; i++) px.seg(neckX - (6 + i * 2.5) * S, neckY + (3 + i) * S, neckX - (9 + i * 2.5) * S, neckY + (9 + i * 0.6) * S + flap * 0.3, 1.1 * S, wc);
  }

  const arm = (sa: number, ea: number, front: boolean) => {
    const shX = neckX - Math.sin(lean) * 1.6 * S + (front ? 0.6 : -0.6) * S, shY = neckY + Math.cos(lean) * 1.6 * S;
    const a = sa * R, ex = shX + Math.sin(a) * 5 * S, ey = shY + Math.cos(a) * 5 * S;
    const b = (sa + ea) * R, hx = ex + Math.sin(b) * 5 * S, hy = ey + Math.cos(b) * 5 * S;
    const col = front ? C(suit) : C(back);
    px.seg(shX, shY, ex, ey, limb, col);
    px.seg(ex, ey, hx, hy, limb * 0.92, front ? C(shade(k.suit2, 0.05)) : C(shade(k.suit2, -0.25)));
    if (k.body === "armor") px.disc(shX + Math.sin(a) * 1.2 * S, shY + Math.cos(a) * 1.4 * S, 2.3 * S, front ? C(k.trim) : C(shade(k.trim, -0.3)));
    return [hx, hy];
  };
  const leg = (ha: number, ka: number, front: boolean) => {
    const a = ha * R, kx = hipX + Math.sin(a) * 6 * S, ky = hipY + Math.cos(a) * 6 * S;
    const b = (ha - ka) * R, fx = kx + Math.sin(b) * 6 * S, fy = ky + Math.cos(b) * 6 * S;
    px.seg(hipX, hipY, kx, ky, legR, front ? C(suit) : C(back));
    px.seg(kx, ky, fx, fy, legR * 0.9, front ? C(shade(suit, -0.08)) : C(shade(back, -0.1)));
    px.seg(fx - 0.6 * S, fy + 0.2 * S, fx + 2.4 * S, fy + 0.4 * S, 1.05 * S, front ? C(boots) : C(shade(boots, -0.3)));
    if (k.body === "armor") px.disc(kx, ky, 1.8 * S, front ? C(k.trim) : C(shade(k.trim, -0.3)));
  };

  // back side
  const [bhx, bhy] = arm(sB, eB, false);
  if (k.twin) weapon(px, k, bhx, bhy, (w - 25) , S, true);
  leg(hB, kB, false);
  // torso
  const tr0 = (k.body === "bulky" ? 4.6 : k.body === "armor" ? 3.8 : 3.1) * S, tr1 = (k.body === "bulky" ? 5.4 : k.body === "armor" ? 4.3 : 3.4) * S;
  px.taper(hipX, hipY, neckX, neckY, tr0, tr1, C(suit));
  // chest shading: the back half a touch darker, a cross-wrap and the belt
  px.taper(hipX - Math.cos(lean) * tr0 * 0.55, hipY - Math.sin(lean) * tr0 * 0.55, neckX - Math.cos(lean) * tr1 * 0.6, neckY - Math.sin(lean) * tr1 * 0.6, tr0 * 0.4, tr1 * 0.4, C(shade(suit, -0.18)));
  const bx = Math.sin(lean) * 1.6 * S, by = -Math.cos(lean) * 1.6 * S, px2 = Math.cos(lean), py2 = Math.sin(lean);
  if (k.body === "armor") {
    for (let i = 0; i < 3; i++) { const t = 0.35 + i * 0.2; const cx = hipX + (neckX - hipX) * t, cy = hipY + (neckY - hipY) * t; px.seg(cx - px2 * tr1 * 0.95, cy - py2 * tr1 * 0.95, cx + px2 * tr1 * 0.95, cy + py2 * tr1 * 0.95, 0.6 * S, C(shade(k.trim, -0.2))); }
  } else {
    px.seg(neckX - px2 * 2 * S, neckY - py2 * 2 * S + 1 * S, hipX + px2 * 2.4 * S + bx, hipY + py2 * 2.4 * S + by, 0.55 * S, C(shade(k.suit2, 0.1)));
  }
  px.seg(hipX + bx - px2 * tr0, hipY + by - py2 * tr0, hipX + bx + px2 * tr0, hipY + by + py2 * tr0, 0.95 * S, C(k.accent));
  if (k.head === "bald") for (let i = -2; i <= 2; i++) px.disc(neckX + i * 1.3 * S + px2, neckY + 1.6 * S + Math.abs(i) * 0.5 * S, 0.8 * S, C("#5a2a1a"));
  // skirt (hakama / armour plates)
  if (k.body === "robe" || k.body === "armor") {
    const sk = k.body === "armor" ? C(k.trim) : C(shade(k.suit2, 0.1));
    px.poly([hipX - 3.2 * S, hipY - 1 * S, hipX + 3.4 * S, hipY - 1 * S, hipX + 5.2 * S, hipY + 6.5 * S, hipX - 5 * S, hipY + 6.5 * S], sk);
    if (k.body === "armor") for (let i = -1; i <= 1; i++) px.seg(hipX + i * 2.6 * S, hipY + 0.5 * S, hipX + i * 3.4 * S, hipY + 6 * S, 0.45 * S, C(shade(k.trim, -0.35)));
  }
  leg(hF, kF, true);
  if (k.body === "robe") px.poly([hipX - 3 * S, hipY + 1 * S, hipX + 3.6 * S, hipY + 1 * S, hipX + 4.8 * S + Math.sin(hF * R) * 3 * S, hipY + 7.5 * S, hipX - 4.2 * S, hipY + 7.5 * S], C(shade(k.suit2, 0.18)));
  // head
  const ha = lean + hd * R, hr = (k.head === "oni" ? 3.9 : 3.5) * S;
  const hx = neckX + Math.sin(ha) * 3.6 * S, hy = neckY - Math.cos(ha) * 3.6 * S;
  head(px, k, hx, hy, hr, ha, S);
  // front arm and its weapon
  const shX = neckX - Math.sin(lean) * 1.6 * S + 0.6 * S, shY = neckY + Math.cos(lean) * 1.6 * S;
  const a = sF * R, ex = shX + Math.sin(a) * 5 * S, ey = shY + Math.cos(a) * 5 * S;
  const b = (sF + eF) * R, fhx = ex + Math.sin(b) * 5 * S, fhy = ey + Math.cos(b) * 5 * S;
  weapon(px, k, fhx, fhy, w, S, false);
  px.seg(shX, shY, ex, ey, limb, C(suit));
  if (k.body === "armor") px.disc(shX + Math.sin(a) * 1.2 * S, shY + Math.cos(a) * 1.4 * S, 2.3 * S, C(k.trim));
  px.seg(ex, ey, fhx, fhy, limb * 0.92, C(shade(k.suit2, 0.05)));
  px.disc(fhx, fhy, 1.25 * S, C(k.head === "oni" || k.head === "bald" ? k.skin : shade(k.suit2, -0.1)));
  if (k.weapon === "bow") bowString(px, k, fhx, fhy, bhx, bhy, w, S);
  if (k.shield) {
    const sc = C(k.shield), cx = hipX + 4.5 * S, cy = hipY - 3 * S;
    px.poly([cx - 1 * S, cy - 9 * S, cx + 4 * S, cy - 8 * S, cx + 4.5 * S, cy + 7 * S, cx - 0.5 * S, cy + 8 * S], sc);
    px.seg(cx + 1.8 * S, cy - 6 * S, cx + 1.8 * S, cy + 5 * S, 0.6 * S, C(shade(k.shield, 0.35)));
    px.disc(cx + 1.8 * S, cy - 0.5 * S, 1.4 * S, C(k.trim));
  }
}

function head(px: Pix, k: Look, x: number, y: number, r: number, a: number, S: number) {
  const fx = Math.cos(a); // forward along the face
  const eye = C(k.eye);
  switch (k.head) {
    case "hood": case "pony": {
      if (k.head === "pony") { px.seg(x - r * 0.6, y - r * 0.7, x - r * 2.2, y + r * 0.6, 1.3 * S, C(k.hair ?? k.trim)); px.disc(x - r * 2.3, y + r * 0.8, 1.2 * S, C(k.hair ?? k.trim)); }
      px.disc(x, y, r, C(k.suit2));
      px.seg(x - r * 0.95, y - 0.4 * S, x - r * 2.0, y + 0.6 * S, 0.7 * S, C(k.accent)); // headband tails
      px.seg(x - r * 0.95, y - 0.4 * S, x - r * 1.9, y - 1.2 * S, 0.6 * S, C(k.accent));
      px.seg(x - r * 0.9, y - r * 0.35, x + r * 0.95, y - r * 0.35, 0.65 * S, C(k.accent));
      px.rect(x + fx * r * 0.15, y - 0.4 * S, r * 0.9, 1.6 * S, C(k.skin));
      px.rect(x + fx * r * 0.55, y - 0.2 * S, 1.2 * S, 1.0 * S, eye);
      break;
    }
    case "kasa": case "jingasa": {
      px.disc(x, y + 0.6 * S, r * 0.95, C(shade(k.suit2, -0.2)));
      px.rect(x + r * 0.2, y + 0.4 * S, 1.2 * S, 1 * S, eye);
      const wdt = k.head === "kasa" ? 6.2 : 5.4, hgt = k.head === "kasa" ? 3.6 : 2.2;
      const hc = k.head === "kasa" ? C(k.trim) : C(shade(k.suit2, 0.1));
      px.poly([x - wdt * S, y - 0.4 * S, x, y - hgt * S - r * 0.55, x + wdt * S, y - 0.4 * S], hc);
      px.seg(x - wdt * S, y - 0.3 * S, x + wdt * S, y - 0.3 * S, 0.5 * S, C(shade(k.head === "kasa" ? k.trim : k.suit2, -0.35)));
      if (k.head === "jingasa") px.disc(x, y - hgt * S - r * 0.3, 0.8 * S, C(k.accent));
      break;
    }
    case "kabuto": {
      px.disc(x, y, r, C(shade(k.suit2, -0.1)));
      px.rect(x + r * 0.1, y - 0.2 * S, r * 0.85, 1.2 * S, eye);
      px.poly([x - r * 1.1, y - r * 0.2, x + r * 1.05, y - r * 0.2, x + r * 0.8, y - r * 1.15, x - r * 0.8, y - r * 1.2], C(k.metal ?? "#3a3f52"));
      px.poly([x - r * 1.3, y - r * 0.3, x - r * 2.0, y + r * 0.9, x - r * 0.7, y + r * 0.4], C(k.metal ?? "#3a3f52"));
      px.rect(x - r * 0.2, y + r * 0.35, r * 1.2, r * 0.55, C(k.accent)); // menpo
      const cr = C(k.crest ?? "#ffcf4a");
      px.seg(x, y - r * 1.1, x - r * 1.0, y - r * 2.4, 0.7 * S, cr);
      px.seg(x, y - r * 1.1, x + r * 1.1, y - r * 2.5, 0.7 * S, cr);
      break;
    }
    case "oni": {
      px.disc(x, y, r, C(k.skin));
      px.disc(x - r * 0.2, y - r * 0.6, r * 0.75, C(k.hair ?? "#1a1a22"));
      const hc = C(k.horns ?? "#f2e6c8");
      px.taper(x - r * 0.3, y - r * 0.7, x - r * 0.6, y - r * 2.0, 1.1 * S, 0.3 * S, hc);
      px.taper(x + r * 0.4, y - r * 0.7, x + r * 0.7, y - r * 2.0, 1.1 * S, 0.3 * S, hc);
      px.rect(x + r * 0.15, y - 0.6 * S, 1.4 * S, 1.2 * S, eye);
      px.rect(x + r * 0.2, y + r * 0.45, r * 0.75, 0.9 * S, C("#1a0a0a"));
      px.set(x + r * 0.3, y + r * 0.35, C("#ffffff")); px.set(x + r * 0.8, y + r * 0.35, C("#ffffff"));
      break;
    }
    case "fox": {
      px.disc(x, y, r, C("#f4efe6"));
      px.poly([x - r * 0.7, y - r * 0.5, x - r * 0.3, y - r * 1.9, x + r * 0.1, y - r * 0.7], C("#f4efe6"));
      px.poly([x + r * 0.1, y - r * 0.6, x + r * 0.6, y - r * 1.9, x + r * 0.9, y - r * 0.4], C("#f4efe6"));
      px.seg(x + r * 0.15, y - r * 0.1, x + r * 0.75, y - r * 0.3, 0.5 * S, C("#d8303a"));
      px.rect(x + r * 0.3, y - r * 0.05, 1.3 * S, 0.8 * S, eye);
      px.disc(x + r * 0.95, y + r * 0.35, 0.8 * S, C("#2a1a1a"));
      if (k.hair) px.seg(x - r * 0.8, y, x - r * 1.6, y + r * 1.6, 1.4 * S, C(k.hair));
      break;
    }
    case "bald": {
      px.disc(x, y, r, C(k.skin));
      px.rect(x + r * 0.25, y - 0.3 * S, 1.2 * S, 0.9 * S, eye);
      px.rect(x + r * 0.1, y - r * 0.55, r * 0.9, 0.5 * S, C(shade(k.skin, -0.35)));
      break;
    }
    case "tengu": {
      px.disc(x, y, r, C(k.skin));
      px.disc(x - r * 0.5, y - r * 0.4, r * 0.8, C(k.hair ?? "#f2f2f2"));
      px.taper(x + r * 0.6, y + r * 0.1, x + r * 2.4, y + r * 0.25, 1.0 * S, 0.4 * S, C(shade(k.skin, -0.1)));
      px.rect(x + r * 0.2, y - r * 0.35, 1.3 * S, 0.9 * S, eye);
      px.rect(x - r * 0.4, y - r * 1.25, r * 0.9, r * 0.55, C("#15131c")); // tokin cap
      break;
    }
    case "helm": {
      px.rect(x - r, y - r, r * 2, r * 1.9, C(k.metal ?? "#6a7088"));
      px.rect(x - r, y - r, r * 2, r * 0.45, C(shade(k.metal ?? "#6a7088", 0.25)));
      px.disc(x + r * 0.45, y - 0.1 * S, 1.3 * S, eye);
      px.seg(x - r * 0.6, y + r * 0.55, x + r * 0.9, y + r * 0.55, 0.4 * S, C(shade(k.metal ?? "#6a7088", -0.4)));
      if (k.crest) px.seg(x, y - r, x + r * 0.8, y - r * 2, 0.7 * S, C(k.crest));
      break;
    }
    case "band": default: {
      px.disc(x, y, r, C(k.skin));
      px.disc(x - r * 0.3, y - r * 0.45, r * 0.85, C(k.hair ?? "#1a1a22"));
      px.seg(x - r, y - r * 0.25, x + r * 0.9, y - r * 0.25, 0.6 * S, C(k.accent));
      px.rect(x + r * 0.3, y - 0.1 * S, 1.2 * S, 0.9 * S, eye);
      break;
    }
  }
}

function weapon(px: Pix, k: Look, x: number, y: number, ang: number, S: number, twin: boolean) {
  const a = ang * DEG, dx = Math.sin(a), dy = Math.cos(a);
  const at = (d: number): [number, number] => [x + dx * d * S, y + dy * d * S];
  const bl = C(k.blade ?? "#e6eef8"), bd = C(shade(k.blade ?? "#e6eef8", -0.35)), wood = C("#6a4428"), iron = C(k.metal ?? "#3a3a46");
  const line = (d0: number, d1: number, r: number, c: number) => { const p = at(d0), q = at(d1); px.seg(p[0], p[1], q[0], q[1], r, c); };
  switch (twin ? (k.weapon === "katana" ? "kunai" : k.weapon) : k.weapon) {
    case "katana": line(-3, 0.6, 0.9 * S, C("#2a1d24")); px.disc(...at(1), 1.3 * S, C("#d8a838")); line(1.8, 15.5, 0.75 * S, bl); line(2, 14, 0.35 * S, bd); break;
    case "nodachi": line(-4, 0.6, 1 * S, C("#2a1d24")); px.disc(...at(1.2), 1.5 * S, C("#d8a838")); line(2, 21, 1.05 * S, bl); line(2.4, 19.5, 0.45 * S, bd); break;
    case "kama": line(-2, 4, 0.6 * S, wood); { const p = at(4.5); const q: [number, number] = [p[0] + Math.cos(a) * 4 * S, p[1] - Math.sin(a) * 4 * S]; px.taper(p[0], p[1], q[0], q[1], 0.9 * S, 0.3 * S, bl); } break;
    case "kunai": line(-1, 1, 0.6 * S, C("#2a1d24")); line(1, 5, 0.7 * S, bl); px.disc(...at(-1.6), 0.9 * S, C(k.accent)); break;
    case "spear": line(-9, 13, 0.6 * S, wood); { const p = at(13), q = at(17); px.taper(p[0], p[1], q[0], q[1], 1.1 * S, 0.2 * S, bl); } px.disc(...at(12.5), 0.9 * S, C(k.accent)); break;
    case "naginata": line(-8, 11, 0.6 * S, C("#2a1d24")); { const p = at(11), q = at(18); px.taper(p[0], p[1], q[0] + Math.cos(a) * 1.2 * S, q[1] - Math.sin(a) * 1.2 * S, 1.2 * S, 0.3 * S, bl); } break;
    case "staff": line(-10, 12, 0.7 * S, wood); px.disc(...at(12), 1.2 * S, C(k.accent)); break;
    case "club": { const p = at(-2), q = at(13); px.taper(p[0], p[1], q[0], q[1], 0.9 * S, 2.6 * S, iron); for (let i = 3; i < 13; i += 2.5) { const s = at(i); px.disc(s[0] + Math.cos(a) * 1.5 * S, s[1] - Math.sin(a) * 1.5 * S, 0.5 * S, C("#9a9aa8")); } break; }
    case "bow": { const c = C("#5a3a22"); for (let i = -6; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6; const b0 = (1 - t0 * t0) * 3, b1 = (1 - t1 * t1) * 3; px.seg(x + dx * b0 * S + Math.cos(a) * t0 * 9 * S, y + dy * b0 * S - Math.sin(a) * t0 * 9 * S, x + dx * b1 * S + Math.cos(a) * t1 * 9 * S, y + dy * b1 * S - Math.sin(a) * t1 * 9 * S, 0.6 * S, c); } break; }
    case "gun": line(-5, 1, 1.2 * S, wood); line(0, 14, 0.75 * S, iron); px.disc(...at(14), 0.6 * S, C("#1a1a20")); px.disc(...at(-1), 0.6 * S, C("#ff9a3a")); break;
    case "bomb": px.disc(x + dx * 1.5 * S, y + dy * 1.5 * S - 1 * S, 2.2 * S, C("#24222c")); px.seg(x + dx * 1.5 * S, y - 3 * S, x + dx * 2.5 * S + 1 * S, y - 4.6 * S, 0.4 * S, C("#c8a070")); px.disc(x + dx * 2.5 * S + 1.2 * S, y - 4.8 * S, 0.7 * S, C("#ffd25a")); break;
    case "lantern": line(-2, 3, 0.5 * S, wood); px.ell(x + dx * 3 * S, y + dy * 3 * S + 3 * S, 2.2 * S, 2.8 * S, C("#ff7a3a")); px.rect(x + dx * 3 * S - 2 * S, y + dy * 3 * S + 0.6 * S, 4 * S, 0.7 * S, C("#2a1a14")); px.rect(x + dx * 3 * S - 2 * S, y + dy * 3 * S + 5.2 * S, 4 * S, 0.7 * S, C("#2a1a14")); break;
    default: break;
  }
}

function bowString(px: Pix, k: Look, x: number, y: number, bx: number, by: number, ang: number, S: number) {
  const a = ang * DEG, c = C("#e8e2d0");
  const tx = x + Math.cos(a) * 9 * S * -1, ty = y - Math.sin(a) * 9 * S * -1, ux = x + Math.cos(a) * 9 * S, uy = y - Math.sin(a) * 9 * S;
  const pull = Math.hypot(bx - x, by - y) < 9 * S;
  const mx = pull ? bx : x - Math.sin(a) * 0.5 * S, my = pull ? by : y - Math.cos(a) * 0.5 * S;
  px.seg(tx, ty, mx, my, 0.3 * S, c); px.seg(ux, uy, mx, my, 0.3 * S, c);
  if (pull) { px.seg(mx, my, mx + Math.sin(a) * 15 * S, my + Math.cos(a) * 15 * S, 0.35 * S, C("#c8a070")); px.disc(mx + Math.sin(a) * 15 * S, my + Math.cos(a) * 15 * S, 0.7 * S, C(k.accent)); }
}

// ---------------------------------------------------------------- baking
export interface Fig { sheets: Record<string, Sheet>; anims: AnimSet; scale: number }
export function bake(k: Look, anims: AnimSet): Fig {
  const S = k.scale, W = Math.ceil(60 * S) & ~1, H = Math.ceil(50 * S), ox = W / 2, oy = H - Math.ceil(3 * S);
  const sheets: Record<string, Sheet> = {};
  for (const [name, a] of Object.entries(anims)) {
    const frames: Pix[] = [];
    for (let f = 0; f < a.n; f++) {
      const t = a.n === 1 ? 0 : a.loop ? f / a.n : f / (a.n - 1);
      const px = new Pix(W, H);
      figure(px, k, pose(a.keys, t), ox, oy);
      finish(px);
      frames.push(px);
    }
    sheets[name] = sheetOf(frames, ox, oy);
  }
  return { sheets, anims, scale: S };
}
export function finish(px: Pix, rim = RIM) { px.rim(rim, 0.38); px.shadow(DARK, 0.22); px.outline(OUT); }

// ---------------------------------------------------------------- animation sets
const P = (...v: number[]) => v;
/** the ninja's moves (heroes, rival ninja, kunoichi, generals and the shogun) */
export const NINJA: AnimSet = {
  idle: { n: 6, loop: true, keys: [[0, P(6, 22, 32, -14, 26, 50, 50, -10, 40, -4, 0, 115)], [0.5, P(8, 24, 36, -12, 30, 54, 54, -8, 44, -2, 0.7, 118)], [1, P(6, 22, 32, -14, 26, 50, 50, -10, 40, -4, 0, 115)]] },
  run: { n: 8, loop: true, keys: [[0, P(24, 50, 18, -38, 64, -70, 25, -80, 15, -6, -1.2, 255)], [0.25, P(22, 12, 78, 4, 14, -64, 25, -74, 15, -6, 0.3, 250)], [0.5, P(24, -38, 64, 50, 18, -70, 25, -80, 15, -6, -1.2, 255)], [0.75, P(22, 4, 14, 12, 78, -64, 25, -74, 15, -6, 0.3, 250)], [1, P(24, 50, 18, -38, 64, -70, 25, -80, 15, -6, -1.2, 255)]] },
  jump: { n: 2, loop: false, keys: [[0, P(6, 55, 75, -12, 45, 125, 30, -40, 25, -8, -1, 150)], [1, P(4, 50, 70, -16, 40, 135, 25, -30, 25, -6, -1, 160)]] },
  fall: { n: 2, loop: true, keys: [[0, P(0, 22, 30, -24, 36, 150, 25, 110, 30, 4, 0, 170)], [0.5, P(-2, 26, 34, -20, 40, 158, 25, 118, 30, 6, 0, 175)], [1, P(0, 22, 30, -24, 36, 150, 25, 110, 30, 4, 0, 170)]] },
  flip: { n: 1, loop: false, keys: [[0, P(20, 100, 135, 85, 130, 70, 95, 45, 95, 10, 2, 200)]] },
  wall: { n: 1, loop: false, keys: [[0, P(-6, 45, 75, 12, 64, 160, 25, 95, 55, -10, 0, 230)]] },
  dash: { n: 2, loop: true, keys: [[0, P(48, 62, 32, -64, 22, -86, 8, -96, 8, -14, 2.2, 262)], [0.5, P(50, 64, 34, -62, 24, -88, 8, -98, 8, -14, 2.4, 264)], [1, P(48, 62, 32, -64, 22, -86, 8, -96, 8, -14, 2.2, 262)]] },
  slash1: { n: 6, loop: false, keys: [[0, P(-6, 30, 30, -26, 26, 205, 40, -30, 30, 0, 0, 215)], [0.35, P(26, 46, 30, -34, 22, 82, 0, -50, 20, -6, 0.8, 72)], [0.6, P(22, 44, 30, -32, 22, 70, 10, -40, 25, -6, 0.8, 55)], [1, P(14, 34, 30, -24, 26, 62, 30, -20, 35, -4, 0.4, 70)]] },
  slash2: { n: 6, loop: false, keys: [[0, P(16, 40, 34, -28, 24, 20, 50, -40, 30, -4, 0.8, 20)], [0.35, P(-4, 34, 26, -22, 22, 172, 4, -60, 20, 8, -0.4, 168)], [0.65, P(-6, 32, 26, -20, 22, 182, 10, -50, 25, 8, -0.4, 182)], [1, P(4, 28, 30, -16, 26, 150, 40, -30, 30, 2, 0, 150)]] },
  slash3: { n: 7, loop: false, keys: [[0, P(-14, 26, 40, -30, 30, -55, 70, 20, 50, -4, 0.8, 268)], [0.3, P(-16, 22, 44, -32, 34, -70, 80, 30, 50, -4, 1.2, 275)], [0.5, P(34, 60, 24, -52, 12, 96, 0, 140, 20, -10, 1.4, 96)], [0.75, P(32, 58, 24, -50, 12, 94, 0, 150, 20, -10, 1.4, 94)], [1, P(18, 40, 30, -30, 24, 70, 30, 60, 40, -4, 0.6, 80)]] },
  air: { n: 5, loop: false, keys: [[0, P(-4, 70, 100, 30, 90, 205, 40, -30, 30, 0, -1, 215)], [0.4, P(22, 70, 100, 30, 90, 80, 0, -50, 20, -6, -1, 60)], [1, P(16, 64, 96, 26, 86, 64, 30, -20, 35, -4, -1, 66)]] },
  dstab: { n: 2, loop: false, keys: [[0, P(10, 85, 120, 70, 120, 20, 10, 40, 60, 10, -2, 10)], [1, P(10, 90, 125, 75, 125, 5, 0, 30, 60, 12, -2, 0)]] },
  throw: { n: 5, loop: false, keys: [[0, P(-4, 30, 28, -22, 26, 60, 40, 200, 40, 0, 0, 120)], [0.45, P(22, 40, 28, -30, 22, 50, 50, 70, 0, -6, 0.6, 110)], [1, P(12, 32, 30, -24, 26, 52, 50, 40, 30, -3, 0.3, 115)]] },
  hurt: { n: 2, loop: false, keys: [[0, P(-24, 30, 40, -10, 50, 140, 40, 120, 40, -20, 0, 160)], [1, P(-28, 34, 44, -8, 54, 150, 40, 130, 40, -24, 0.5, 165)]] },
  crouch: { n: 1, loop: false, keys: [[0, P(22, 85, 135, 55, 140, 60, 70, -10, 60, 0, 4.5, 110)]] },
  skill: { n: 6, loop: false, keys: [[0, P(-10, 30, 40, -30, 30, 200, 20, 60, 30, 0, 1, 200)], [0.4, P(30, 50, 30, -40, 20, 90, 0, -60, 20, -8, 1.5, 90)], [1, P(20, 44, 30, -32, 22, 70, 20, -40, 30, -4, 1, 70)]] },
  win: { n: 4, loop: true, keys: [[0, P(0, 26, 10, -26, 10, 172, 6, 30, 70, -6, 0, 180)], [0.5, P(0, 26, 10, -26, 10, 176, 4, 34, 74, -8, -0.6, 182)], [1, P(0, 26, 10, -26, 10, 172, 6, 30, 70, -6, 0, 180)]] },
};

/** foot soldiers: walk, a weapon wind-up and strike, hurt — patched per weapon */
export function soldier(wp: Weapon): AnimSet {
  // [shF, elF, shB, elB, wpn] while walking, winding up, striking
  const carry: Record<string, number[]> = { spear: [20, 70, -20, 30, 160], naginata: [20, 70, -20, 30, 160], bow: [10, 10, -20, 30, 180], gun: [40, 60, 20, 60, 200], club: [40, 80, -10, 30, 150], bomb: [10, 20, -20, 30, 0], lantern: [60, 40, -20, 30, 0], staff: [20, 70, -20, 30, 165], katana: [40, 60, -10, 30, 120], kama: [30, 60, -10, 40, 100], nodachi: [30, 60, -10, 30, 130], kunai: [30, 60, -10, 40, 100], none: [10, 20, -10, 20, 0] };
  const wind: Record<string, number[]> = { spear: [-20, 100, 10, 80, 90], naginata: [200, 20, 160, 30, 200], bow: [90, 0, 85, 150, 90], gun: [92, 0, 75, 40, 90], club: [200, 10, 190, 10, 195], bomb: [210, 60, -20, 30, 0], lantern: [80, 30, -20, 30, 0], staff: [200, 20, 160, 30, 200], katana: [205, 40, -30, 30, 215], kama: [205, 40, 180, 30, 215], nodachi: [210, 30, -30, 30, 220], kunai: [200, 60, -20, 30, 200], none: [160, 40, 140, 40, 0] };
  const hit: Record<string, number[]> = { spear: [88, 0, 70, 10, 90], naginata: [60, 0, 50, 10, 40], bow: [90, 0, 60, 60, 90], gun: [92, 0, 75, 40, 96], club: [60, 0, 70, 0, 40], bomb: [80, 0, -20, 30, 0], lantern: [80, 30, -20, 30, 0], staff: [60, 0, 50, 10, 40], katana: [82, 0, -50, 20, 72], kama: [82, 0, 90, 10, 72], nodachi: [80, 0, -50, 20, 60], kunai: [90, 0, -20, 30, 90], none: [90, 0, 80, 0, 0] };
  const c = carry[wp] ?? carry.none, w = wind[wp] ?? wind.none, h = hit[wp] ?? hit.none;
  const body = (lean: number, legs: number[], arms: number[], hd: number, bob: number) => [lean, ...legs, arms[0], arms[1], arms[2], arms[3], hd, bob, arms[4]];
  const L0 = [26, 10, -24, 18], L1 = [2, 28, 4, 4], L2 = [-24, 18, 26, 10], L3 = [4, 4, 2, 28], ST = [24, 30, -18, 24], LUNGE = [44, 24, -36, 16];
  const sway = (a: number[], k: number) => [a[0] + k * 8, a[1], a[2] - k * 8, a[3], a[4]];
  return {
    idle: { n: 4, loop: true, keys: [[0, body(4, ST, c, 0, 0)], [0.5, body(5, ST, c, 2, 0.6)], [1, body(4, ST, c, 0, 0)]] },
    walk: { n: 8, loop: true, keys: [[0, body(5, L0, sway(c, 1), 0, -0.5)], [0.25, body(4, L1, c, 0, 0.3)], [0.5, body(5, L2, sway(c, -1), 0, -0.5)], [0.75, body(4, L3, c, 0, 0.3)], [1, body(5, L0, sway(c, 1), 0, -0.5)]] },
    run: { n: 8, loop: true, keys: [[0, body(16, [46, 18, -36, 60], sway(c, 2), -4, -1)], [0.25, body(14, [10, 70, 4, 14], c, -4, 0.3)], [0.5, body(16, [-36, 60, 46, 18], sway(c, -2), -4, -1)], [0.75, body(14, [4, 14, 10, 70], c, -4, 0.3)], [1, body(16, [46, 18, -36, 60], sway(c, 2), -4, -1)]] },
    windup: { n: 3, loop: false, keys: [[0, body(4, ST, c, 0, 0)], [1, body(-8, ST, w, 4, 0.6)]] },
    strike: { n: 4, loop: false, keys: [[0, body(-8, ST, w, 4, 0.6)], [0.35, body(24, LUNGE, h, -6, 1)], [1, body(18, LUNGE, h, -4, 0.8)]] },
    hurt: { n: 2, loop: false, keys: [[0, body(-22, [30, 40, -10, 50], [140, 40, 120, 40, c[4]], -18, 0)], [1, body(-26, [34, 44, -8, 54], [150, 40, 130, 40, c[4]], -22, 0.5)]] },
    fly: { n: 4, loop: true, keys: [[0, body(20, [60, 80, 30, 70], c, 0, 0)], [0.5, body(22, [64, 84, 34, 74], c, 6, -1)], [1, body(20, [60, 80, 30, 70], c, 0, 0)]] },
  };
}
