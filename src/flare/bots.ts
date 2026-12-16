// Flarepoint Heroes — the bots: your team, the rivals, the Warden's drones, and the autopilot that plays you on the
// title screen, in the card preview and in the stage tests. A bot looks about it a few times a second for a rival it
// can see (in front, or close behind, or whoever just hit it), takes a moment to react (less the sharper it is), turns
// its aim at a limited speed with an error that settles as it tracks, and pulls the trigger once its sights sit where
// it believes the target is — so a dull bot sprays and a sharp one snaps to heads. It walks by route maps (how far
// every square is from where it wants to be, stairs, jumps and jump pads included), strafes in a fight, keeps the
// distance its gun likes, throws its power and uses its move when they fit, and plays the match: stands in the Flare
// Point, carries relics to the altar, rides the cart, jumps the Warden's shockwaves and laser, and steps out of red rings.
import { Rng, angDiff, clamp, lerp } from "./core";
import { GUNS, heroById } from "./gear";
import { STEP } from "./map";
import type { Actor, Cmd, Sim } from "./sim";

interface Goal { cell: number; x: number; z: number; why: "obj" | "hunt" | "roam" | "relic" | "altar" | "ring" }

export class Brain {
  readonly sim: Sim;
  readonly a: Actor;
  skill: number;
  readonly rng: Rng;
  readonly cmd: Cmd;
  yaw: number; pitch = 0;
  target: Actor | null = null;
  private seenT = 0; private react = 0.4;
  private ex = 0; private ey = 0; private jx = 0; private jy = 0; private jT = 0;
  private scanT: number; private goalT = 0;
  goal: Goal | null = null;
  private strafe = 1; private strafeT = 0;
  readonly role: "obj" | "hunt";
  private stuckT = 0; private lastD = 1e9; private lastX = 0; private lastZ = 0; private checkT = 0;
  private unstickT = 0; private unstickX = 0; private unstickZ = 0;
  private headPref: boolean;
  private orbit: number;
  private alert: Actor | null = null; private alertT = 0;
  private dodge = true; private dodgeAct = "";
  private lastSeen: { x: number; z: number; t: number } | null = null;
  private burstT = 0; private pauseT = 0;

  constructor(sim: Sim, a: Actor, skill: number, seed: number) {
    this.sim = sim; this.a = a; this.skill = skill;
    this.rng = new Rng(seed);
    this.cmd = { mx: 0, mz: 0, yaw: a.yaw, pitch: 0, fire: false, ads: false, jump: false, q: false, e: false, reload: false, swap: false, flip: false };
    this.yaw = a.yaw;
    this.scanT = this.rng.next() * 0.3;
    const pusher = (sim.mode === "cart" && a.team === 0) || (sim.mode === "hold" && a.team !== 0);
    const objShare = sim.mode === "point" ? 0.7 : sim.mode === "cart" || sim.mode === "hold" ? (pusher ? 0.78 : 0.55) : sim.mode === "relic" ? 0.35 : 0;
    this.role = this.rng.next() < objShare ? "obj" : "hunt";
    this.headPref = this.rng.next() < skill * 0.55;
    this.orbit = this.rng.chance(0.5) ? 1 : -1;
  }

  /** someone just hurt this bot: it turns to deal with them */
  hurtBy(o: Actor) {
    if (o === this.target) return;
    this.alert = o; this.alertT = 1.6;
    this.scanT = Math.min(this.scanT, 0.08 + (1 - this.skill) * 0.2);
  }

  tick(dt: number): Cmd {
    const s = this.sim, a = this.a, c = this.cmd;
    c.fire = c.jump = c.q = c.e = c.reload = c.swap = c.flip = c.ads = false;
    if (!a.alive) { this.target = null; return c; }
    if (a.yaw !== this.yaw && Math.abs(angDiff(a.yaw, this.yaw)) > 0.6) this.yaw = a.yaw; // put back at a spawn
    if (this.alertT > 0) { this.alertT -= dt; if (this.alertT <= 0) this.alert = null; }
    if (a.kind === "drone") return this.drone(dt);

    // ---- senses, a few times a second
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = 0.16 + this.rng.next() * 0.12; this.scan(); }
    // ---- where to go
    this.goalT -= dt;
    if (this.goalT <= 0 || !this.goal) { this.goalT = 0.55 + this.rng.next() * 0.5; this.pickGoal(); }
    const route = this.route(dt), near = route[2];
    let wx = route[0], wz = route[1];

    const T = this.target;
    const g = GUNS[a.guns[a.slot]];
    let wantYaw = Math.hypot(wx, wz) > 0.1 ? Math.atan2(-wx, -wz) : this.yaw;
    let wantPitch = 0;
    let trueYaw = wantYaw, truePitch = 0, dist = 0;
    const B = s.boss;

    // the error in the aim: a flick that settles plus a wobble that never quite goes
    this.jT -= dt;
    if (this.jT <= 0) {
      this.jT = 0.25 + this.rng.next() * 0.35;
      const w = Math.pow(1 - this.skill, 1.5) * 0.13 + 0.006;
      this.jx = (this.rng.next() - 0.5) * 2 * w; this.jy = (this.rng.next() - 0.5) * 2 * w * 0.7;
    }
    const settle = Math.min(1, dt * lerp(1.4, 6.5, this.skill));
    this.ex += (this.jx - this.ex) * settle; this.ey += (this.jy - this.ey) * settle;

    let aimPoint: [number, number, number] | null = null;
    if (T) {
      this.seenT += dt;
      const yAim = this.headPref ? T.y + 1.58 * T.size : T.y + (T.kind === "drone" ? 0.1 : 1.0 * T.size);
      aimPoint = [T.x, yAim, T.z];
    } else if (B && !B.down) {
      // shoot the Warden: the core when it faces us, the body otherwise
      const fx = -Math.sin(B.yaw), fz = -Math.cos(B.yaw);
      const front = (a.x - B.x) * fx + (a.z - B.z) * fz > 0.3 * Math.hypot(a.x - B.x, a.z - B.z);
      aimPoint = front ? [B.x + fx * 1.15, 4.6, B.z + fz * 1.15] : [B.x, 4.4, B.z];
      if (this.seenT < this.react) this.seenT += dt;
      if (!s.m.sees(a.x, s.eye(a), a.z, aimPoint[0], aimPoint[1], aimPoint[2])) aimPoint = null;
    }
    if (aimPoint) {
      const dx = aimPoint[0] - a.x, dy = aimPoint[1] - s.eye(a), dz = aimPoint[2] - a.z;
      dist = Math.hypot(dx, dz);
      trueYaw = Math.atan2(-dx, -dz); truePitch = Math.atan2(dy, dist);
      wantYaw = trueYaw + this.ex; wantPitch = truePitch + this.ey;
    }

    // ---- moving in a fight: keep the gun's distance, strafe
    if (T && aimPoint) {
      const pref = g.id === "longshot" ? 19 : g.id === "thunder" || g.id === "brute" ? 6 : g.id === "cannon" ? 9 : 11;
      const tx = (T.x - a.x) / Math.max(0.1, dist), tz = (T.z - a.z) / Math.max(0.1, dist);
      const objective = this.goal && this.goal.why !== "hunt" && this.goal.why !== "roam";
      if (!objective) {
        if (dist < pref * 0.6) { wx = -tx; wz = -tz; }
        else if (dist < pref * 1.15) { wx *= 0.2; wz *= 0.2; }
      }
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = 0.5 + this.rng.next() * 1.0; this.strafe = this.rng.chance(0.5) ? 1 : -1; }
      const k = lerp(0.35, 0.95, this.skill);
      wx += -tz * this.strafe * k; wz += tx * this.strafe * k;
      if (this.skill > 0.55 && a.ground && this.rng.chance(dt * (this.skill - 0.5) * 1.4)) c.jump = true;
    }
    // ---- the Warden: keep a ring round it, step out of red rings, jump shockwaves and the laser
    if (B && !B.down) this.bossMoves(dt, (x, z) => { wx = x; wz = z; });

    // ---- turning, at a limited speed
    const turn = lerp(2.4, 9.5, this.skill) * dt * (aimPoint ? 1 : 0.7);
    this.yaw += clamp(angDiff(this.yaw, wantYaw), -turn, turn);
    this.pitch += clamp(wantPitch - this.pitch, -turn, turn);
    c.yaw = this.yaw; c.pitch = this.pitch;

    // ---- the trigger
    if (aimPoint && this.seenT >= this.react) {
      const off = Math.abs(angDiff(this.yaw, wantYaw)) + Math.abs(this.pitch - wantPitch) * 0.6;
      // a dull bot fires in bursts with pauses; a sharp one holds it down
      this.burstT -= dt;
      if (this.burstT <= -this.pauseT) { this.burstT = 0.35 + this.skill * 1.2 + this.rng.next() * 0.4; this.pauseT = (1 - this.skill) * (0.25 + this.rng.next() * 0.5); }
      if (off < 0.06 + (g.pellets > 1 ? 0.06 : 0) && dist < g.range * 0.95 && this.burstT > 0) c.fire = true;
      if ((g.id === "longshot" && dist > 8) || (this.skill > 0.5 && (g.id === "ranger" || g.id === "striker") && dist > 16)) c.ads = true;
      // sniper: steady first
      if (g.id === "longshot" && a.adsK < 0.85) c.fire = false;
    }
    // reload in a quiet moment; the pistol when the main gun runs dry mid-fight
    const magFull = Math.round(g.mag * (a.cards.includes("deepmag") ? 1.5 : 1));
    if (!T && a.reloadT <= 0 && a.mag[a.slot] < magFull * 0.45) c.reload = true;
    if (s.mode !== "ladder") {
      if (T && a.slot === 0 && a.mag[0] <= 0 && this.skill > 0.45 && dist < 14) c.swap = true;
      else if (!T && a.slot === 1 && a.swapT <= 0) c.swap = true;
    }

    // ---- powers
    this.powers(dt, T, dist, trueYaw, truePitch);

    // ---- into the stick
    if (this.unstickT > 0) { this.unstickT -= dt; wx = this.unstickX; wz = this.unstickZ; }
    const L = Math.hypot(wx, wz);
    if (L > 0.05 && (!near || L > 1)) { wx /= L; wz /= L; }
    const fX = -Math.sin(this.yaw), fZ = -Math.cos(this.yaw), rX = Math.cos(this.yaw), rZ = -Math.sin(this.yaw);
    c.mx = wx * rX + wz * rZ;
    c.mz = wx * fX + wz * fZ;
    return c;
  }

  // ---------------------------------------------------------------- seeing
  private scan() {
    const s = this.sim, a = this.a, m = s.m;
    const eye = s.eye(a);
    let best: Actor | null = null, bd = 1e9;
    for (const o of s.actors) {
      if (!o.alive || o.gone || !s.enemies(a, o)) continue;
      const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz);
      if (d > 70) continue;
      const ahead = Math.abs(angDiff(this.yaw, Math.atan2(-dx, -dz)));
      if (!(ahead < 1.3 || d < 4.5 || o === this.alert || o === this.target)) continue;
      if (!m.sees(a.x, eye, a.z, o.x, o.y + 1.1 * o.size, o.z) && !m.sees(a.x, eye, a.z, o.x, o.y + 1.6 * o.size, o.z)) continue;
      const sc = d + (o === this.target ? -5 : 0) + (o === this.alert ? -6 : 0) + (o.carry > 0 ? -4 : 0) + (o.hp / o.maxHp) * 3 + (o.kind === "drone" ? -2 : 0);
      if (sc < bd) { bd = sc; best = o; }
    }
    if (best !== this.target) {
      if (best) {
        this.seenT = 0;
        this.react = lerp(0.62, 0.16, this.skill) + this.rng.next() * 0.12;
        // the flick: the first look lands off target, more so for a dull bot
        const f = (1 - this.skill) * 0.32 + 0.02;
        this.ex = (this.rng.next() - 0.5) * 2 * f; this.ey = (this.rng.next() - 0.5) * f;
      }
      this.target = best;
    }
    if (best) this.lastSeen = { x: best.x, z: best.z, t: s.t };
  }

  // ---------------------------------------------------------------- where to go
  private cellGoal(x: number, z: number, why: Goal["why"]): Goal {
    const m = this.sim.m;
    const I = m.half - 0.5;
    x = clamp(x, -I, I); z = clamp(z, -I, I);
    return { cell: m.idx(x, z), x, z, why };
  }
  private hunt(): Goal {
    const s = this.sim, a = this.a;
    // the last place a rival was seen, then the nearest rival (the bots hear the fight)
    if (this.lastSeen && s.t - this.lastSeen.t < 2.5 && Math.hypot(this.lastSeen.x - a.x, this.lastSeen.z - a.z) > 2) return this.cellGoal(this.lastSeen.x, this.lastSeen.z, "hunt");
    let best: Actor | null = null, bd = 1e9;
    for (const o of s.actors) {
      if (!o.alive || o.gone || !s.enemies(a, o) || o.kind !== "hero") continue;
      const d = Math.hypot(o.x - a.x, o.z - a.z) + this.rng.next() * 6;
      if (d < bd) { bd = d; best = o; }
    }
    if (best) return this.cellGoal(best.x, best.z, "hunt");
    const h = s.m.hot[this.rng.int(0, s.m.hot.length - 1)];
    return this.cellGoal(h.x, h.z, "roam");
  }
  private pickGoal() {
    const s = this.sim, a = this.a, m = s.m;
    switch (s.mode) {
      case "point": {
        if (this.role === "obj" || s.zoneWho === 1 - (a.team === 0 ? 0 : 1) || s.zoneWho === -1 && this.rng.chance(0.4)) {
          const ang = this.rng.next() * Math.PI * 2, r = this.rng.next() * (m.zone.r - 1.3);
          this.goal = this.cellGoal(m.zone.x + Math.cos(ang) * r, m.zone.z + Math.sin(ang) * r, "obj");
          return;
        }
        break;
      }
      case "relic": {
        if (a.carry > 0) { this.goal = this.cellGoal(m.altar.x + this.rng.range(-0.8, 0.8), m.altar.z + this.rng.range(-0.8, 0.8), "altar"); return; }
        let best = null as null | { x: number; z: number }, bd = 26;
        for (const r of s.relics) { const d = Math.hypot(r.x - a.x, r.z - a.z); if (d < bd) { bd = d; best = r; } }
        if (best) { this.goal = this.cellGoal(best.x, best.z, "relic"); return; }
        break;
      }
      case "cart": case "hold": {
        if (this.role === "obj") {
          const p = s.cartPos();
          const ang = this.rng.next() * Math.PI * 2, r = 1.4 + this.rng.next() * 1.4;
          this.goal = this.cellGoal(p.x + Math.cos(ang) * r, p.z + Math.sin(ang) * r, "obj");
          return;
        }
        break;
      }
      case "boss": {
        const B = s.boss!;
        const ang = Math.atan2(a.z - B.z, a.x - B.x) + this.orbit * 0.6;
        const r = 10 + this.rng.next() * 3;
        this.goal = this.cellGoal(B.x + Math.cos(ang) * r, B.z + Math.sin(ang) * r, "ring");
        if (this.rng.chance(0.08)) this.orbit = -this.orbit;
        return;
      }
    }
    this.goal = this.hunt();
  }

  /** the way to walk this step (world x, z) along the route map, and whether we're at the goal already */
  private route(dt: number): [number, number, boolean] {
    const s = this.sim, a = this.a, m = s.m, g = this.goal;
    if (!g) return [0, 0, true];
    const N = m.N;
    const cell = m.idx(a.x, a.z);
    const f = s.fieldTo(g.cell);
    const here = f[cell];
    if (here >= 1e8) {
      // can't get there from here (up on something odd, or the goal's on a roof with no way up): somewhere else
      const h = m.hot[this.rng.int(0, m.hot.length - 1)];
      this.goal = this.cellGoal(h.x, h.z, "roam");
      this.goalT = 1.5;
      if (a.ground) this.cmd.jump = this.rng.chance(0.3);
      return [this.rng.range(-1, 1), this.rng.range(-1, 1), false];
    }
    // stuck? (no nearer for a while) then hop and wiggle
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 0.6;
      const moved = Math.hypot(a.x - this.lastX, a.z - this.lastZ);
      if (here >= this.lastD - 0.05 && moved < 0.35 && here > 1.5) this.stuckT += 0.6; else this.stuckT = 0;
      this.lastD = here; this.lastX = a.x; this.lastZ = a.z;
      if (this.stuckT >= 1.2) {
        this.stuckT = 0; this.unstickT = 0.45;
        const ang = this.rng.next() * Math.PI * 2;
        this.unstickX = Math.cos(ang); this.unstickZ = Math.sin(ang);
        if (a.ground) this.cmd.jump = true;
        this.goalT = 0;
      }
    }
    if (here < 1.6) {
      const dx = g.x - a.x, dz = g.z - a.z, d = Math.hypot(dx, dz);
      if (d < 0.35) return [0, 0, true];
      return [dx / d * Math.min(1, d), dz / d * Math.min(1, d), true];
    }
    // the best next square
    const i = cell % N, j = (cell - i) / N;
    let best = -1, bc = here + 0.05;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ui = i + di, uj = j + dj;
      if (ui < 0 || uj < 0 || ui >= N || uj >= N) continue;
      const v = uj * N + ui;
      const diag = di !== 0 && dj !== 0;
      if (diag) {
        const s1 = j * N + ui, s2 = uj * N + i, hv = m.h[v];
        if (Math.abs(m.h[s1] - hv) > STEP || Math.abs(m.h[s2] - hv) > STEP || Math.abs(m.h[cell] - hv) > STEP) continue;
      }
      const sc = m.stepCost(cell, v, diag);
      if (sc < 0) continue;
      const cost = sc + f[v];
      if (cost < bc) { bc = cost; best = v; }
    }
    if (best < 0) return [0, 0, true];
    let bi = best % N, bj = (best - bi) / N;
    // look one further along a straight run, for a smoother line
    const hb = m.h[best];
    let nx = bi - m.half + 0.5, nz = bj - m.half + 0.5;
    if (Math.abs(hb - m.h[cell]) <= STEP) {
      let b2 = -1, c2 = f[best];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ui = bi + di, uj = bj + dj;
        if ((!di && !dj) || ui < 0 || uj < 0 || ui >= N || uj >= N) continue;
        const v = uj * N + ui;
        if (Math.abs(m.h[v] - hb) > STEP || f[v] >= c2 - 0.5) continue;
        if (di && dj) { const s1 = bj * N + ui, s2 = uj * N + bi; if (Math.abs(m.h[s1] - hb) > STEP || Math.abs(m.h[s2] - hb) > STEP) continue; }
        c2 = f[v]; b2 = v;
      }
      if (b2 >= 0 && m.padIndex(nx, nz) < 0) { bi = b2 % N; bj = (b2 - bi) / N; nx = (nx + bi - m.half + 0.5) / 2; nz = (nz + bj - m.half + 0.5) / 2; }
    }
    // up a jump?
    const rise = hb - a.y;
    if (rise > STEP - 0.05 && a.ground && Math.hypot(nx - a.x, nz - a.z) < 1.35) this.cmd.jump = true;
    const dx = nx - a.x, dz = nz - a.z, d = Math.hypot(dx, dz) || 1;
    return [dx / d, dz / d, false];
  }

  // ---------------------------------------------------------------- powers
  private powers(dt: number, T: Actor | null, dist: number, yaw: number, pitch: number) {
    const s = this.sim, a = this.a, c = this.cmd, H = heroById(a.hero);
    const will = (k: number) => this.rng.chance(dt * k * (0.35 + this.skill));
    const B = s.boss && !s.boss.down ? s.boss : null;
    // the throw
    if (a.qT <= 0 && (T || B) && this.seenT > this.react + 0.2) {
      const kind = H.q.kind;
      const tx = T ? T.x : B!.x, tz = T ? T.z : B!.z, ty = T ? T.y + 0.9 : 3;
      const d = Math.hypot(tx - a.x, tz - a.z);
      const ok = kind === "jar" || kind === "orb" ? d > 4 && d < 22 : d < 26;
      if (ok && will(1.6) && s.m.sees(a.x, s.eye(a), a.z, tx, ty, tz)) {
        const dy = ty - (s.eye(a) - 0.15);
        const p = kind === "star" ? Math.atan2(dy, d) : kind === "hatchet" ? arcPitch(d, dy, 30, 1, 7) : arcPitch(d, dy, 19, 3.5, 20);
        c.yaw = Math.atan2(-(tx - a.x), -(tz - a.z)); c.pitch = p; c.q = true;
        return;
      }
    }
    if (a.eT > 0) return;
    const off = Math.abs(angDiff(this.yaw, yaw));
    switch (H.e.kind) {
      case "slam":
        if (T && dist < 3.1 && Math.abs(T.y - a.y) < 1.5) c.e = true;
        break;
      case "dash":
        if (T && dist > 2 && dist < 8 && off < 0.16 && will(3)) c.e = true;
        else if (!T && !B && this.goal && this.goal.why !== "obj" && this.cmd.mz > 0.8 && will(0.25)) c.e = true;
        break;
      case "grapple": {
        if (T && T.y - a.y > 1.6 && dist < 20 && off < 0.2 && will(2)) { c.pitch = Math.atan2(T.y + 0.2 - s.eye(a), dist); c.e = true; }
        else if (!T && !B && will(0.2)) {
          const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), p = 0.42;
          const t = s.m.ray(a.x, s.eye(a), a.z, fx * Math.cos(p), Math.sin(p), fz * Math.cos(p), 20);
          if (t > 4 && t < 19) { c.pitch = p; c.e = true; }
        }
        break;
      }
      case "blink":
        if (T && dist > 7 && dist < 13 && off < 0.2 && will(1.5)) c.e = true;
        else if (T && a.hp < a.maxHp * 0.35 && will(2)) { c.yaw = this.yaw + Math.PI * (this.rng.chance(0.5) ? 0.6 : -0.6); c.e = true; }
        else if (!T && !B && this.cmd.mz > 0.8 && will(0.3)) c.e = true;
        break;
    }
    void pitch;
  }

  // ---------------------------------------------------------------- the Warden fight
  private bossMoves(dt: number, set: (x: number, z: number) => void) {
    const s = this.sim, a = this.a, B = s.boss!, c = this.cmd;
    if (B.act !== this.dodgeAct) { this.dodgeAct = B.act; this.dodge = this.rng.next() < 0.45 + this.skill * 0.55; }
    // red rings: get out
    let px = 0, pz = 0, danger = false;
    for (const st of s.strikes) {
      if (st.t > 1.8) continue;
      const dx = a.x - st.x, dz = a.z - st.z, d = Math.hypot(dx, dz);
      if (d < st.r + 0.9) { danger = true; px += (dx / (d || 1)) * (st.r + 1 - d); pz += (dz / (d || 1)) * (st.r + 1 - d); }
    }
    if (danger && this.dodge) set(px, pz);
    const d = Math.hypot(a.x - B.x, a.z - B.z);
    // shockwaves: jump as the ring arrives
    for (const w of s.waves) { const gap = d - w.r; if (gap > 1.5 && gap < 2.7 && a.ground && this.dodge) c.jump = true; }
    // the laser sweeping round at knee height
    if (B.act === "laser" && B.laser > 0 && B.laser < 1 && a.ground && this.dodge) {
      const ang = B.laserFrom + (B.laserTo - B.laserFrom) * B.laser;
      const mine = Math.atan2(-(a.x - B.x), -(a.z - B.z));
      const ahead = angDiff(ang, mine) * Math.sign(B.laserTo - B.laserFrom);
      if (ahead > 0.1 && ahead < 0.3) c.jump = true;
    }
    // too close: back off
    if (d < 6 && !danger) set((a.x - B.x) / d, (a.z - B.z) / d);
    void dt;
  }

  // ---------------------------------------------------------------- a Warden drone: hover near a hero and shoot
  private drone(dt: number): Cmd {
    const s = this.sim, a = this.a, c = this.cmd;
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.3;
      let best: Actor | null = null, bd = 1e9;
      for (const o of s.actors) {
        if (!o.alive || o.gone || o.team === a.team) continue;
        const d = Math.hypot(o.x - a.x, o.z - a.z);
        if (d < bd && s.m.sees(a.x, a.y + 0.2, a.z, o.x, o.y + 1.1, o.z)) { bd = d; best = o; }
      }
      if (best !== this.target) { this.seenT = 0; this.react = 0.7; }
      this.target = best;
      if (!best) { // drift towards the nearest hero
        for (const o of s.actors) if (o.alive && !o.gone && o.team !== a.team && o.kind === "hero") { const d = Math.hypot(o.x - a.x, o.z - a.z); if (d < bd) { bd = d; this.goal = this.cellGoal(o.x, o.z, "hunt"); } }
      }
    }
    const T = this.target;
    let wx = 0, wz = 0, wantYaw = this.yaw, wantPitch = 0;
    if (T) {
      this.seenT += dt;
      const dx = T.x - a.x, dz = T.z - a.z, d = Math.hypot(dx, dz) || 1;
      wantYaw = Math.atan2(-dx, -dz) + this.ex * 2; wantPitch = Math.atan2(T.y + 1 - a.y - 0.2, d) + this.ey * 2;
      const tx = dx / d, tz = dz / d;
      if (d > 10) { wx = tx; wz = tz; } else if (d < 5) { wx = -tx; wz = -tz; }
      wx += -tz * this.orbit * 0.8; wz += tx * this.orbit * 0.8;
      if (this.seenT > this.react && Math.abs(angDiff(this.yaw, wantYaw)) < 0.08) c.fire = true;
    } else if (this.goal) {
      const dx = this.goal.x - a.x, dz = this.goal.z - a.z, d = Math.hypot(dx, dz) || 1;
      wx = dx / d; wz = dz / d;
    }
    this.jT -= dt;
    if (this.jT <= 0) { this.jT = 0.4; this.ex = (this.rng.next() - 0.5) * 0.08; this.ey = (this.rng.next() - 0.5) * 0.05; if (this.rng.chance(0.15)) this.orbit = -this.orbit; }
    const turn = 3 * dt;
    this.yaw += clamp(angDiff(this.yaw, wantYaw), -turn, turn);
    this.pitch += clamp(wantPitch - this.pitch, -turn, turn);
    c.yaw = this.yaw; c.pitch = this.pitch;
    const L = Math.hypot(wx, wz) || 1;
    wx = (wx / L) * 0.55; wz = (wz / L) * 0.55;
    const fX = -Math.sin(this.yaw), fZ = -Math.cos(this.yaw), rX = Math.cos(this.yaw), rZ = -Math.sin(this.yaw);
    c.mx = wx * rX + wz * rZ; c.mz = wx * fX + wz * fZ;
    if (a.mag[0] <= 0) c.reload = true;
    return c;
  }
}

/** the pitch to throw at so a lobbed thing (speed, upward kick, gravity) lands d away and dy up */
export function arcPitch(d: number, dy: number, sp: number, lift: number, g: number) {
  let best = 0.2, be = 1e9;
  for (let p = -0.5; p <= 1.1; p += 0.03) {
    const vh = Math.cos(p) * sp, vy = Math.sin(p) * sp + lift;
    const t = d / Math.max(0.5, vh);
    const y = vy * t - 0.5 * g * t * t;
    const e = Math.abs(y - dy);
    if (e < be) { be = e; best = p; }
  }
  return best;
}
