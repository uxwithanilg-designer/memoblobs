// Sugarfall — the cast, painted pixel by pixel. Pip, a little gumdrop candy courier with a satchel and a star antenna,
// is the hero; each land has a friend who cheers beside Pip (a mint drop in a leaf hat, a toffee in a sun hat, a
// snowflake sugar cube, a cocoa bean with a lantern, a soda bubble in headphones, a gummy jellyfish, a bat-winged grape
// drop, a marshmallow puff, a cinnamon fireball, a rock-candy sprite, a sakura mochi and a star cookie); Zest the
// Sourling is the rival in duels; and twelve bosses rule the lands. Every character is baked in six expressions —
// idle, blink, happy, worried, hurt and attacking — and the game bobs, squashes and flashes them as they react.
import { Pix, C } from "./pix";
import { shade } from "./util";
import type { BossId, FriendId } from "./worlds";

export type Pose = "idle" | "blink" | "happy" | "worry" | "hurt" | "attack";
export const POSES: Pose[] = ["idle", "blink", "happy", "worry", "hurt", "attack"];
type Body = "drop" | "round" | "bean" | "cube" | "star" | "puff" | "lemon" | "snake" | "yeti" | "blob" | "can" | "octo" | "witch" | "cloud" | "dragon" | "golem" | "oni" | "void" | "jelly" | "fire" | "crystal" | "mochi" | "cookie" | "gremlin";
type Acc = "satchel" | "antenna" | "leafhat" | "sunhat" | "scarf" | "lantern" | "headphones" | "batwings" | "crown" | "monocle" | "horns" | "witchhat" | "tentacles" | "spikes" | "flames" | "cape" | "bow" | "sprinkles" | "leafhair" | "fangs" | "rattle" | "bolt" | "wings";
interface Spec { w: number; h: number; body: Body; color: string; color2: string; eye?: "cute" | "angry" | "mean"; acc: Acc[]; scale?: number }

function shadeBody(p: Pix, hex: string, x0: number, y0: number, x1: number, y1: number) {
  const cb = C(hex), cl = C(shade(hex, 0.32)), cd = C(shade(hex, -0.28)), cdd = C(shade(hex, -0.45));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, (x1 - x0) / 2), ry = Math.max(1, (y1 - y0) / 2);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (p.get(x, y) !== cb) continue;
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, l = -nx * 0.5 - ny * 0.85;
    p.set(x, y, l > 0.55 ? cl : l < -0.8 ? cdd : l < -0.35 ? cd : cb);
  }
}

function paint(s: Spec, pose: Pose): Pix {
  const p = new Pix(s.w, s.h);
  const W = s.w, H = s.h, cx = W / 2;
  const col = C(s.color), c2 = C(s.color2), dk = C(shade(s.color, -0.55)), wh = C("#ffffff"), ink = C("#1c0d1e");
  const k = s.scale ?? 1;
  const has = (a: Acc) => s.acc.includes(a);
  // --- behind the body
  if (has("batwings") || has("wings")) {
    const wc = has("batwings") ? C("#3a1d55") : C("#f4fbff"), wy = H * 0.42;
    p.poly([cx - 6 * k, wy, cx - 17 * k, wy - 8 * k, cx - 15 * k, wy + 2 * k, cx - 19 * k, wy + 6 * k, cx - 7 * k, wy + 6 * k], wc);
    p.poly([cx + 6 * k, wy, cx + 17 * k, wy - 8 * k, cx + 15 * k, wy + 2 * k, cx + 19 * k, wy + 6 * k, cx + 7 * k, wy + 6 * k], wc);
  }
  if (has("cape")) p.poly([cx - 16 * k, H * 0.35, cx + 16 * k, H * 0.35, cx + 26 * k, H - 2, cx - 26 * k, H - 2], C("#3a0a5a"));
  if (has("tentacles")) for (let t = 0; t < 6; t++) { const x = cx - 22 * k + t * 8.8 * k; p.seg(x, H * 0.6, x + (t % 2 ? 4 : -4) * k, H - 3, 3.2 * k, c2); p.disc(x + (t % 2 ? 4 : -4) * k, H - 4, 3 * k, c2); }
  if (has("flames")) for (let t = 0; t < 7; t++) { const x = cx - 18 * k + t * 6 * k; p.poly([x - 4 * k, H * 0.3, x, H * 0.3 - (8 + (t % 3) * 5) * k, x + 4 * k, H * 0.3], C(t % 2 ? "#ffb347" : "#ff5a2a")); }
  if (has("rattle")) { for (let t = 0; t < 4; t++) p.ell(W - 8 * k - t * 3 * k, H - 8 * k - t * 4 * k, 3.4 * k, 2.6 * k, C(t % 2 ? "#ffd36f" : "#c88a3a")); }
  // --- the body
  let bx0 = 0, by0 = 0, bx1 = W - 1, by1 = H - 1;
  const B = (x0: number, y0: number, x1: number, y1: number) => { bx0 = Math.floor(x0); by0 = Math.floor(y0); bx1 = Math.ceil(x1); by1 = Math.ceil(y1); };
  switch (s.body) {
    case "drop": case "jelly": { const r = W * 0.36; p.disc(cx, H - r - 3, r, col); p.poly([cx - r * 0.82, H - r * 1.5, cx, H * 0.12, cx + r * 0.82, H - r * 1.5], col); B(cx - r, H * 0.12, cx + r, H - 3); if (s.body === "jelly") for (let t = 0; t < 5; t++) p.seg(cx - r * 0.7 + t * r * 0.35, H - 6, cx - r * 0.7 + t * r * 0.35 + (t % 2 ? 2 : -2), H - 1, 1.2, c2); break; }
    case "round": case "puff": case "mochi": case "cookie": { const r = W * 0.38; p.ell(cx, H - r * 0.95 - 3, r, r * 0.92, col); if (s.body === "puff") { p.disc(cx - r * 0.7, H - r * 1.2, r * 0.45, col); p.disc(cx + r * 0.7, H - r * 1.2, r * 0.45, col); } B(cx - r, H - r * 1.9 - 3, cx + r, H - 3); break; }
    case "bean": p.ell(cx, H * 0.58, W * 0.34, H * 0.4, col); B(cx - W * 0.34, H * 0.18, cx + W * 0.34, H * 0.98); break;
    case "cube": case "can": { const w = W * 0.66, h = H * 0.66; p.rrect(cx - w / 2, H - h - 3, w, h, 4, col); B(cx - w / 2, H - h - 3, cx + w / 2, H - 3); if (s.body === "can") { for (let x = Math.floor(cx - w / 2); x < cx + w / 2; x++) { p.set(x, Math.floor(H - h - 1), c2); p.set(x, Math.floor(H - 5), c2); } } break; }
    case "star": case "fire": case "crystal": p.star(cx, H * 0.58, W * 0.2, W * 0.42, s.body === "crystal" ? 4 : 5, -Math.PI / 2, col); B(cx - W * 0.42, H * 0.16, cx + W * 0.42, H * 0.98); break;
    case "lemon": { p.ell(cx, H * 0.58, W * 0.4, H * 0.34, col); p.ell(cx - W * 0.42, H * 0.58, 3 * k, 2.4 * k, col); p.ell(cx + W * 0.42, H * 0.58, 3 * k, 2.4 * k, col); B(cx - W * 0.45, H * 0.24, cx + W * 0.45, H * 0.92); break; }
    case "snake": { p.ell(cx, H * 0.8, W * 0.42, H * 0.16, c2); p.seg(cx - W * 0.1, H * 0.78, cx, H * 0.36, 8 * k, col); p.ell(cx, H * 0.34, W * 0.26, H * 0.2, col); B(cx - W * 0.42, H * 0.14, cx + W * 0.42, H * 0.96); break; }
    case "yeti": case "golem": { p.rrect(cx - W * 0.36, H * 0.22, W * 0.72, H * 0.74, 10 * k, col); p.ell(cx - W * 0.38, H * 0.62, 6 * k, 10 * k, col); p.ell(cx + W * 0.38, H * 0.62, 6 * k, 10 * k, col); B(cx - W * 0.44, H * 0.22, cx + W * 0.44, H * 0.96); break; }
    case "blob": { p.ell(cx, H * 0.62, W * 0.44, H * 0.34, col); p.disc(cx - W * 0.2, H * 0.36, W * 0.16, col); p.disc(cx + W * 0.16, H * 0.33, W * 0.18, col); for (let t = 0; t < 5; t++) p.seg(cx - W * 0.3 + t * W * 0.15, H * 0.8, cx - W * 0.3 + t * W * 0.15, H * 0.97, 2.4 * k, col); B(cx - W * 0.44, H * 0.18, cx + W * 0.44, H * 0.97); break; }
    case "octo": { p.ell(cx, H * 0.4, W * 0.36, H * 0.3, col); B(cx - W * 0.36, H * 0.1, cx + W * 0.36, H * 0.7); break; }
    case "witch": case "void": { p.poly([cx - W * 0.3, H * 0.96, cx - W * 0.2, H * 0.4, cx + W * 0.2, H * 0.4, cx + W * 0.3, H * 0.96], c2); p.ell(cx, H * 0.38, W * 0.24, H * 0.2, col); B(cx - W * 0.24, H * 0.18, cx + W * 0.24, H * 0.58); break; }
    case "cloud": { for (const [dx, dy, r] of [[-0.24, 0.55, 0.2], [0, 0.45, 0.26], [0.24, 0.55, 0.2], [-0.1, 0.66, 0.22], [0.12, 0.66, 0.22]] as const) p.disc(cx + dx * W, dy * H, r * W, col); B(cx - W * 0.44, H * 0.19, cx + W * 0.44, H * 0.88); break; }
    case "dragon": { p.ell(cx, H * 0.62, W * 0.34, H * 0.3, col); p.ell(cx, H * 0.34, W * 0.24, H * 0.2, col); p.ell(cx, H * 0.42, W * 0.16, H * 0.1, C(shade(s.color, 0.2))); B(cx - W * 0.34, H * 0.14, cx + W * 0.34, H * 0.92); break; }
    case "oni": { p.rrect(cx - W * 0.32, H * 0.2, W * 0.64, H * 0.7, 12 * k, col); B(cx - W * 0.32, H * 0.2, cx + W * 0.32, H * 0.9); break; }
    case "gremlin": { p.ell(cx, H * 0.6, W * 0.34, H * 0.32, col); p.poly([cx - W * 0.34, H * 0.5, cx - W * 0.5, H * 0.3, cx - W * 0.22, H * 0.42], col); p.poly([cx + W * 0.34, H * 0.5, cx + W * 0.5, H * 0.3, cx + W * 0.22, H * 0.42], col); B(cx - W * 0.5, H * 0.28, cx + W * 0.5, H * 0.92); break; }
  }
  shadeBody(p, s.color, bx0, by0, bx1, by1);
  // belly / face plate
  if (s.body === "cookie") for (let t = 0; t < 7; t++) p.set(cx - 8 + ((t * 7) % 17), by0 + 6 + ((t * 5) % (by1 - by0 - 8)), C(["#ff5d8f", "#5ec8ff", "#ffd36f", "#7ae08a"][t % 4]));
  if (has("sprinkles")) for (let t = 0; t < 8; t++) p.set(cx - 9 + ((t * 7) % 19), by0 + 4 + ((t * 5) % 10), C(["#ff5d8f", "#5ec8ff", "#ffffff", "#7ae08a"][t % 4]));
  // --- face
  const fy = s.body === "witch" || s.body === "void" ? H * 0.38 : s.body === "octo" ? H * 0.42 : s.body === "snake" ? H * 0.32 : s.body === "dragon" ? H * 0.32 : (by0 + by1) / 2 - (by1 - by0) * 0.05;
  const big = W > 50;
  const er = big ? 4.2 : 2.6, gap = big ? 9 : 5.2;
  const ex0 = cx - gap, ex1 = cx + gap;
  const angry = s.eye === "angry" || s.eye === "mean";
  const glow = pose === "attack" ? C("#ff3a3a") : ink;
  if (pose === "blink") { p.seg(ex0 - er, fy, ex0 + er, fy, 0.7, ink); p.seg(ex1 - er, fy, ex1 + er, fy, 0.7, ink); }
  else if (pose === "happy") { p.seg(ex0 - er, fy + 1, ex0, fy - er * 0.7, 0.8, ink); p.seg(ex0, fy - er * 0.7, ex0 + er, fy + 1, 0.8, ink); p.seg(ex1 - er, fy + 1, ex1, fy - er * 0.7, 0.8, ink); p.seg(ex1, fy - er * 0.7, ex1 + er, fy + 1, 0.8, ink); }
  else if (pose === "hurt") { p.seg(ex0 - er, fy - er, ex0 + er, fy + er, 0.8, ink); p.seg(ex0 - er, fy + er, ex0 + er, fy - er, 0.8, ink); p.seg(ex1 - er, fy - er, ex1 + er, fy + er, 0.8, ink); p.seg(ex1 - er, fy + er, ex1 + er, fy - er, 0.8, ink); }
  else {
    p.ell(ex0, fy, er, er * 1.2, wh); p.ell(ex1, fy, er, er * 1.2, wh);
    const pr = er * 0.62, po = pose === "worry" ? 0.6 : 0.2;
    p.disc(ex0 + po, fy + 0.4, pr, glow); p.disc(ex1 - po + 0.4, fy + 0.4, pr, glow);
    p.set(ex0 - pr * 0.4, fy - pr * 0.6, wh); p.set(ex1 - pr * 0.4, fy - pr * 0.6, wh);
    if (angry || pose === "attack") { p.seg(ex0 - er - 1, fy - er * 1.6, ex0 + er, fy - er * 0.9, 0.9, dk); p.seg(ex1 + er + 1, fy - er * 1.6, ex1 - er, fy - er * 0.9, 0.9, dk); }
    if (pose === "worry") { p.seg(ex0 - er, fy - er * 1.2, ex0 + er, fy - er * 1.8, 0.7, dk); p.seg(ex1 + er, fy - er * 1.2, ex1 - er, fy - er * 1.8, 0.7, dk); }
  }
  if (has("monocle")) p.ring(ex1, fy, er + 0.6, er + 1.8, C("#ffd36f"));
  // mouth
  const my = fy + (big ? 9 : 5.4);
  if (pose === "happy" || pose === "attack") {
    p.ell(cx, my, big ? 7 : 3.6, big ? 5 : 2.8, C("#6a1030"));
    p.ell(cx, my + (big ? 2 : 1.2), big ? 4 : 2, big ? 2 : 1.1, C("#ff6f91"));
    if (angry || has("fangs")) { p.poly([cx - 5, my - 3, cx - 3, my + 2, cx - 1, my - 3], wh); p.poly([cx + 1, my - 3, cx + 3, my + 2, cx + 5, my - 3], wh); }
  } else if (pose === "worry" || pose === "hurt") p.ell(cx, my + 1, big ? 3.4 : 1.8, big ? 2.6 : 1.4, C("#6a1030"));
  else if (angry) { p.seg(cx - (big ? 7 : 3), my, cx + (big ? 7 : 3), my - 1, big ? 1.2 : 0.7, C("#3a0818")); if (has("fangs")) { p.poly([cx - 5, my - 1, cx - 3.5, my + 4, cx - 2, my - 1], wh); p.poly([cx + 2, my - 1, cx + 3.5, my + 4, cx + 5, my - 1], wh); } }
  else { p.seg(cx - 2.4, my - 0.6, cx, my + 0.8, 0.7, C("#3a0818")); p.seg(cx, my + 0.8, cx + 2.4, my - 0.6, 0.7, C("#3a0818")); }
  // cheeks
  if (!angry) { p.ell(ex0 - er * 1.2, my - 1, er * 0.7, er * 0.4, C("#ff8fb0")); p.ell(ex1 + er * 1.2, my - 1, er * 0.7, er * 0.4, C("#ff8fb0")); }
  // --- in front
  const top = by0;
  if (has("antenna")) { p.seg(cx, top + 1, cx + 2, top - 6, 0.6, C("#4a2a3e")); p.star(cx + 2, top - 7, 1.4, 3.2, 5, -Math.PI / 2, C("#ffd21f")); }
  if (has("satchel")) { p.seg(cx - W * 0.3, top + 6, cx + W * 0.25, by1 - 6, 0.7, C("#7a3a1a")); p.rrect(cx + W * 0.12, by1 - 10, 8, 6, 2, C("#c86a3a")); }
  if (has("leafhat")) { p.ell(cx, top + 1, W * 0.22, 2.4, C("#2fae6a")); p.seg(cx, top, cx + 3, top - 4, 0.8, C("#2fae6a")); }
  if (has("sunhat")) { p.ell(cx, top + 2, W * 0.42, 2.4, C("#ffe08a")); p.ell(cx, top - 1, W * 0.2, 3.4, C("#ffd36f")); p.rect(cx - W * 0.2, top + 0.5, W * 0.4, 1, C("#ff5d73")); }
  if (has("scarf")) { p.rect(bx0 + 2, by1 - (by1 - by0) * 0.38, bx1 - bx0 - 3, 3, C("#ff3e5e")); p.rect(cx + 4, by1 - (by1 - by0) * 0.38, 3, 7, C("#ff3e5e")); }
  if (has("lantern")) { p.seg(bx1 - 2, by0 + 8, bx1 + 4, by0 + 4, 0.6, C("#5a3a2a")); p.rrect(bx1 + 1, by0 + 5, 6, 7, 2, C("#ffd36b")); p.set(bx1 + 3, by0 + 8, C("#fff4c8")); }
  if (has("headphones")) { p.ring(cx, fy - 2, W * 0.36, W * 0.36 + 2, C("#2a1a4a")); p.rrect(bx0 - 2, fy - 2, 5, 8, 2, C("#ff5fb0")); p.rrect(bx1 - 2, fy - 2, 5, 8, 2, C("#ff5fb0")); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (y > fy + 2 && p.get(x, y) === C("#2a1a4a")) p.set(x, y, 0); }
  if (has("crown")) { const cw = big ? 22 : 12, ch = big ? 12 : 6, ty = top - ch + 3; p.poly([cx - cw / 2, ty + ch, cx - cw / 2, ty, cx - cw / 4, ty + ch * 0.5, cx, ty - 2, cx + cw / 4, ty + ch * 0.5, cx + cw / 2, ty, cx + cw / 2, ty + ch], C("#ffd21f")); p.disc(cx, ty + ch * 0.55, big ? 2.2 : 1.2, C("#ff3b5c")); }
  if (has("horns")) { p.poly([cx - W * 0.28, top + 6, cx - W * 0.36, top - 9 * k, cx - W * 0.16, top + 2], C("#fff4dc")); p.poly([cx + W * 0.28, top + 6, cx + W * 0.36, top - 9 * k, cx + W * 0.16, top + 2], C("#fff4dc")); }
  if (has("witchhat")) { p.ell(cx, top + 2, W * 0.32, 3, C("#1a0a28")); p.poly([cx - W * 0.17, top + 2, cx + 4, top - H * 0.24, cx + W * 0.17, top + 2], C("#1a0a28")); p.rect(cx - W * 0.16, top - 1, W * 0.32, 2, C("#ff5d8f")); }
  if (has("spikes")) for (let t = 0; t < 5; t++) { const x = bx0 + 6 + t * ((bx1 - bx0 - 12) / 4); p.poly([x - 4, top + 4, x, top - 8 * k, x + 4, top + 4], C(t % 2 ? "#a8f0ff" : "#ff7af0")); }
  if (has("leafhair")) for (let t = 0; t < 3; t++) p.poly([cx - 6 + t * 6, top + 3, cx - 8 + t * 7, top - 7, cx - 2 + t * 6, top + 2], C("#7ae03a"));
  if (has("bow")) { p.poly([cx - 7, top, cx, top + 3, cx - 7, top + 6], C("#ff5d8f")); p.poly([cx + 7, top, cx, top + 3, cx + 7, top + 6], C("#ff5d8f")); p.disc(cx, top + 3, 1.6, C("#ff2a6a")); }
  if (has("bolt")) p.poly([cx + 10, top - 6, cx + 5, top + 4, cx + 9, top + 4, cx + 6, top + 13, cx + 14, top + 1, cx + 10, top + 1], C("#ffe45f"));
  p.rim(C("#ffffff"), 0.3);
  p.outline(C("#1a0814"));
  return p;
}

export const HERO: Spec = { w: 34, h: 38, body: "drop", color: "#ff6fa8", color2: "#ffd0e4", eye: "cute", acc: ["antenna", "satchel"] };
export const RIVAL: Spec = { w: 36, h: 36, body: "gremlin", color: "#c8e83a", color2: "#7aa81a", eye: "mean", acc: ["leafhair", "fangs"] };
export const FRIEND_SPEC: Record<FriendId, Spec> = {
  mint: { w: 30, h: 32, body: "drop", color: "#5ee0a8", color2: "#c8ffe8", acc: ["leafhat"] },
  dune: { w: 30, h: 32, body: "round", color: "#ffb347", color2: "#ffe0a8", acc: ["sunhat"] },
  flake: { w: 30, h: 32, body: "cube", color: "#bfe8ff", color2: "#ffffff", acc: ["scarf"] },
  cocoa: { w: 30, h: 32, body: "bean", color: "#a0603a", color2: "#d8a070", acc: ["lantern"] },
  volt: { w: 30, h: 32, body: "round", color: "#4ad8ff", color2: "#c8f6ff", acc: ["headphones"] },
  coral: { w: 30, h: 32, body: "jelly", color: "#ff7aa8", color2: "#ffc0d8", acc: ["bow"] },
  nyx: { w: 30, h: 32, body: "drop", color: "#8a5ad0", color2: "#c8a8ff", acc: ["batwings"] },
  mallo: { w: 30, h: 32, body: "puff", color: "#fff0f5", color2: "#ffd0e0", acc: [] },
  ember: { w: 30, h: 32, body: "fire", color: "#ff6a3a", color2: "#ffd36b", acc: [] },
  quartz: { w: 30, h: 32, body: "crystal", color: "#a8f0ff", color2: "#ffffff", acc: [] },
  sakura: { w: 30, h: 32, body: "mochi", color: "#ffc8d8", color2: "#ff8fb0", acc: ["leafhat"] },
  nova: { w: 30, h: 32, body: "cookie", color: "#e8b070", color2: "#ffd36f", acc: ["wings"] },
};
export const BOSS_SPEC: Record<BossId, Spec> = {
  baron: { w: 72, h: 72, body: "lemon", color: "#ffe24a", color2: "#c8a81a", eye: "angry", acc: ["crown", "monocle", "fangs"], scale: 1.6 },
  rattle: { w: 72, h: 72, body: "snake", color: "#e0883a", color2: "#a8501a", eye: "mean", acc: ["rattle", "fangs"], scale: 1.6 },
  yeti: { w: 72, h: 72, body: "yeti", color: "#eef8ff", color2: "#a8d0f0", eye: "angry", acc: ["horns", "fangs", "scarf"], scale: 1.6 },
  glop: { w: 72, h: 72, body: "blob", color: "#7a4a2a", color2: "#4a2a14", eye: "mean", acc: ["fangs"], scale: 1.6 },
  fizz: { w: 72, h: 72, body: "can", color: "#4ad8ff", color2: "#ff5fb0", eye: "angry", acc: ["headphones", "bolt"], scale: 1.6 },
  gumbo: { w: 72, h: 72, body: "octo", color: "#ff5fa0", color2: "#d83a7a", eye: "mean", acc: ["tentacles", "sprinkles"], scale: 1.6 },
  licorice: { w: 72, h: 72, body: "witch", color: "#b88ad8", color2: "#2a1440", eye: "mean", acc: ["witchhat", "batwings"], scale: 1.6 },
  thunder: { w: 72, h: 72, body: "cloud", color: "#b8c8e8", color2: "#6a7aa8", eye: "angry", acc: ["bolt"], scale: 1.6 },
  magmaw: { w: 72, h: 72, body: "dragon", color: "#ff6a2a", color2: "#a82a0a", eye: "angry", acc: ["horns", "flames", "fangs", "wings"], scale: 1.6 },
  geodon: { w: 72, h: 72, body: "golem", color: "#8a7ad0", color2: "#4a3a90", eye: "angry", acc: ["spikes"], scale: 1.6 },
  oni: { w: 72, h: 72, body: "oni", color: "#5ac85a", color2: "#2a8a2a", eye: "angry", acc: ["horns", "fangs"], scale: 1.6 },
  void: { w: 76, h: 76, body: "void", color: "#9a5aff", color2: "#2a0a4a", eye: "mean", acc: ["crown", "cape", "fangs"], scale: 1.6 },
};

export interface CharArt { pose: Record<Pose, HTMLCanvasElement>; w: number; h: number }
const cache = new Map<string, CharArt>();
function bake(key: string, s: Spec): CharArt {
  const hit = cache.get(key); if (hit) return hit;
  const pose = {} as Record<Pose, HTMLCanvasElement>;
  for (const ps of POSES) pose[ps] = paint(s, ps).toCanvas();
  const a = { pose, w: s.w, h: s.h };
  cache.set(key, a);
  return a;
}
export const heroArt = () => bake("hero", HERO);
export const rivalArt = () => bake("rival", RIVAL);
export const friendArt = (id: FriendId) => bake(`f:${id}`, FRIEND_SPEC[id]);
export const bossArt = (id: BossId) => bake(`b:${id}`, BOSS_SPEC[id]);
/** a portrait as a data URL (for the HTML menus) */
export function portrait(kind: "hero" | "rival" | FriendId | BossId, pose: Pose = "idle") {
  const a = kind === "hero" ? heroArt() : kind === "rival" ? rivalArt() : kind in FRIEND_SPEC ? friendArt(kind as FriendId) : bossArt(kind as BossId);
  return a.pose[pose].toDataURL();
}
