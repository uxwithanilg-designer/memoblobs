// Tankjack City: the heat. Crimes raise your wanted stars: stealing a car under a cop's nose, knocking people over,
// wrecking traffic, wrecking police cars, downing police choppers, driving a stolen tank. One star sends a couple of
// cruisers to ram you; two, more of them; three brings the SWAT truck and a police chopper; four, army jeeps with
// machine guns; five, army tanks that lob shells onto red rings. Get out of sight and the stars drain away one by
// one, or drive through the paint shop's ring for a fresh coat and the police lose you at once. Some jobs set the
// heat themselves (a stolen tank always has the army after it).
import type { CarKind } from "./models";
import { roadSpot, spawnCar, nextNode, freeCar } from "./drive";
import { spawnAir } from "./combat";
import { clamp } from "./rng";
import { sfx } from "./sound";
import type { Car } from "./types";
import type { Game } from "./game";

/** how many police and army vehicles chase you at each star level, and which */
const WANT = [0, 2, 4, 6, 7, 8];
const AIR = [0, 0, 0, 1, 2, 2];
function copKind(stars: number, k: number): CarKind {
  const r = Math.random();
  if (stars >= 5 && r < 0.3) return Math.random() < 0.3 ? "heavy" : "tank";
  if (stars >= 4 && r < 0.55) return "jeep";
  if (stars >= 3 && r < (stars >= 4 ? 0.7 : 0.3)) return "swat";
  void k;
  return "cop";
}
export function stars(g: Game) { return Math.min(5, Math.floor(g.heat + 1e-6)); }
/** a crime: heat goes up (and a sound when a new star lights) */
export function addHeat(g: Game, n: number) {
  if (g.mode !== "play" || n <= 0) return;
  // the first cities forgive more: the wanted level climbs about half as fast at stage 1, full speed from stage 60
  n *= 0.55 + 0.45 * Math.min(1, (g.stage - 1) / 60);
  // each star past three is harder to earn: the army only rolls out after a long, loud spree
  if (g.heat >= 3) n *= g.heat >= 4 ? 0.3 : 0.5;
  const before = stars(g);
  g.heat = clamp(g.heat + n, 0, 5.2); g.heatSeen = 0;
  const after = stars(g);
  if (after > before) { sfx("wanted"); g.ev({ k: "stars", n: after }); if (after >= 3 && before < 3) g.ev({ k: "warn", text: after >= 5 ? "The army is rolling out tanks!" : after >= 4 ? "Army jeeps on your tail!" : "SWAT and a police chopper are coming!" }); }
}
/** a fresh coat at the paint shop: the police lose you (down to what the job demands) */
export function clearHeat(g: Game) {
  const floor = g.minStars;
  if (g.heat <= floor + 0.01) return false;
  g.heat = floor; g.heatSeen = 0;
  for (const c of g.cars) if (c.on && c.role === "cop" && c.wreck <= 0) { c.nav = "wander"; c.gx = c.x + (Math.random() - 0.5) * 300; c.gz = c.z + (Math.random() - 0.5) * 300; c.siren = 0; }
  for (const a of g.air) if (a.on && a.cop && a.dead <= 0) a.t = -99;
  return true;
}
export function dressCop(g: Game, c: Car, kind: CarKind) {
  const k = Math.min(1.6, g.plan.k), st = Math.max(1, stars(g));
  const army = kind === "jeep" || kind === "tank" || kind === "heavy";
  if (army) { c.body.set(kind === "jeep" ? "#5e6e40" : "#4e5e34"); c.trim.set("#2a3020"); }
  else if (kind === "swat") { c.body.set("#1e2430"); c.trim.set("#3a6ad8"); }
  else { c.body.set(g.cityDef.style === "future" || g.cityDef.style === "neon" ? "#1a1e2a" : "#f4f6fa"); c.trim.set("#1a3a9a"); }
  c.pool?.paint(c.slot, c.body, c.trim);
  const base = kind === "heavy" ? 2600 : kind === "tank" ? 1900 : kind === "swat" ? 560 : kind === "jeep" ? 360 : 220;
  c.hp = c.max = Math.round(base * (1 + k * 2.2));
  c.top = kind === "tank" || kind === "heavy" ? 15 : kind === "swat" ? 26 : kind === "jeep" ? 30 : 31 + k * 4;
  c.acc = kind === "tank" || kind === "heavy" ? 6 : 13; c.turn = kind === "tank" || kind === "heavy" ? 1.4 : 2.6;
  c.gun = kind === "tank" || kind === "heavy" ? 3 : kind === "jeep" || kind === "swat" ? 1 : st >= 3 ? 1 : 0;
  c.nav = "toward"; c.siren = 1; c.name = ""; c.lane = 0;
}
function spawnCop(g: Game): Car | null {
  const h = g.hero, s = roadSpot(g, h.x, h.z, 170, h.x, h.z, 85, 175); if (!s) return null;
  const kind = copKind(stars(g), g.plan.k);
  const c = spawnCar(g, kind, "cop", s.x, s.z, s.yaw); if (!c) return null;
  dressCop(g, c, kind); c.gx = h.x; c.gz = h.z;
  const [i, j] = g.city.nearNode(s.x, s.z); nextNode(g, c, i, j);
  return c;
}

export function updatePolice(g: Game, dt: number) {
  if (g.mode !== "play") return;
  const h = g.hero;
  if (g.heat < g.minStars) g.heat = g.minStars;
  const st = stars(g);
  // who can see you
  let seen = false, cops = 0;
  for (const c of g.cars) {
    if (!c.on || c.role !== "cop" || c.wreck > 0) continue;
    const d = Math.hypot(c.x - h.x, c.z - h.z);
    if (c.nav === "toward") { cops++; if (d < 70 && !g.city.blocked(c.x, c.z, h.x, h.z, 2.5)) seen = true; c.gx = h.x; c.gz = h.z; }
    // police that lost you (or you're clean) drive off and go home
    if (st === 0 && c.nav === "toward") { c.nav = "wander"; c.siren = 0; c.gx = c.x + (Math.random() - 0.5) * 300; c.gz = c.z + (Math.random() - 0.5) * 300; }
    if ((c.nav !== "toward" && d > 140) || d > 280) freeCar(g, c);
  }
  for (const a of g.air) if (a.on && a.cop && a.dead <= 0 && Math.hypot(a.x - h.x, a.z - h.z) < 60) seen = true;
  // out of sight long enough: the stars drain one by one
  g.heatSeen += dt;
  if (seen) g.heatSeen = 0;
  if (st > g.minStars && g.heatSeen > 9) { g.heat = Math.max(g.minStars, Math.floor(g.heat) - 0.001); g.heatSeen = 3; if (stars(g) < st) { sfx(stars(g) === 0 ? "cleared" : "tick"); if (stars(g) === 0) g.ev({ k: "toast", text: "You lost the police!", color: "#3aff8a" }); g.ev({ k: "stars", n: stars(g) }); } }
  // send police and army as the stars demand
  g.copT -= dt;
  if (g.copT <= 0) {
    g.copT = Math.max(1.2, 3.2 - st * 0.4);
    if (st > 0 && cops < WANT[st]) spawnCop(g);
    let air = 0; for (const a of g.air) if (a.on && a.cop && a.dead <= 0) air++;
    if (air < AIR[st] && Math.random() < 0.5) { const ang = Math.random() * 6.28, a = spawnAir(g, Math.random() < 0.7 ? "chopper" : "drone", h.x + Math.cos(ang) * 140, h.z + Math.sin(ang) * 140, true); if (a && air === 0) g.ev({ k: "radio", text: "Police chopper overhead!" }); }
  }
  // the siren wail from the nearest cop now and then
  g.sirenT -= dt;
  if (g.sirenT <= 0 && st > 0) {
    g.sirenT = 2.6 + Math.random() * 2;
    let best = 120, bc: Car | null = null; for (const c of g.cars) if (c.on && c.role === "cop" && c.wreck <= 0 && c.siren) { const d = Math.hypot(c.x - h.x, c.z - h.z); if (d < best) { best = d; bc = c; } }
    if (bc) g.snd(Math.random() < 0.3 ? "whoop" : "siren", bc.x, bc.z, 0.8);
  }
}
