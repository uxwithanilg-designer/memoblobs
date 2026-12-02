// Sugarfall — the board itself, as pure logic (no drawing): a grid of up to 9×9 cells, some of them cut out of the
// shape, holding candies in up to six colours. A swap is only good if it lines up three or more (or makes a 2×2
// square); lines of four make a Rocket, L and T shapes a Bomb, 2×2 squares a Pixie that flies to whatever the round
// needs, and five in a line a Prism that clears a whole colour. Two specials swapped together make a combo (cross
// rockets, triple rockets, a mega bomb, a pixie carrying a rocket, a prism turning a colour into rockets, a board
// wipe). Under and over the candies sit the round's obstacles: jelly (1–2 layers) under the candies, frosting blocks
// (1–3 layers), toffee crates (1–2), chocolate that grows by one cell every turn you don't break any, and licorice
// locks that pin a candy in place. Treats ride down the columns and are collected at the bottom.
//
// The game drives it one step at a time — clear, fall, clear, fall — and animates each step from what it returns.
// The same board also runs whole turns instantly for hints, the rival in a duel and the auto-player: it can copy
// itself into a scratch board (randomness included), try every move and score the outcome.

export const NONE = 0, NORMAL = 1, ROCKET_H = 2, ROCKET_V = 3, BOMB = 4, PIXIE = 5, PRISM = 6, TREAT = 7;
export const FROST = 1, CHOCO = 2, CRATE = 3;
export const MAX_W = 9, MAX_H = 9;

export class Rand {
  s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 0x9e3779b9; }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number) { return Math.floor(this.next() * n) % n; }
}

export interface RoundDef {
  w: number; h: number; colors: number; seed: number;
  /** 1 = a playable cell */
  mask: number[];
  jelly?: number[]; cover?: number[]; coverHp?: number[]; lock?: number[];
  /** treats to bring down this round (spawned from the top a few at a time) */
  treats?: number;
  /** extra specials placed at the start: [cell, kind] */
  presets?: [number, number][];
}

export interface Pop { i: number; id: number; col: number; kind: number; delay: number }
export type FxType = "rocketH" | "rocketV" | "bomb" | "pixie" | "prism" | "cross" | "triple" | "megabomb" | "wipe" | "convert";
export interface Fx { type: FxType; i: number; to: number; col: number; delay: number }
export interface CoverHit { i: number; kind: number; left: number; delay: number }
export interface JellyHit { i: number; left: number; delay: number }
export interface Made { i: number; id: number; col: number; kind: number; delay: number }
export interface ClearStep {
  kind: "clear"; cascade: number; pops: Pop[]; fx: Fx[]; covers: CoverHit[]; jelly: JellyHit[]; locks: number[]; made: Made[];
  colorCount: number[]; fired: number; score: number; matched: number;
}
export interface FallMove { id: number; from: number; to: number }
export interface Spawn { id: number; i: number; col: number; kind: number; above: number }
export interface FallStep { kind: "fall"; moves: FallMove[]; spawns: Spawn[]; exits: { id: number; i: number }[] }
export type Step = ClearStep | FallStep;

/** what the round wants, so pixies fly to the right place and the evaluator scores moves sensibly */
export interface Wants { colors: number[]; jelly: boolean; frost: boolean; choco: boolean; crate: boolean; lock: boolean; treat: boolean; any: boolean }
export const WANT_NOTHING: Wants = { colors: [], jelly: false, frost: false, choco: false, crate: false, lock: false, treat: false, any: true };

/** running totals for a turn (what the evaluator and the goals read) */
export interface Tally {
  pops: number; colors: number[]; jelly: number; frost: number; choco: number; crate: number; locks: number; treats: number;
  specialsMade: number; fired: number; cascades: number; score: number;
}
export const newTally = (): Tally => ({ pops: 0, colors: [0, 0, 0, 0, 0, 0], jelly: 0, frost: 0, choco: 0, crate: 0, locks: 0, treats: 0, specialsMade: 0, fired: 0, cascades: 0, score: 0 });
export function resetTally(t: Tally) {
  t.pops = 0; t.jelly = 0; t.frost = 0; t.choco = 0; t.crate = 0; t.locks = 0; t.treats = 0; t.specialsMade = 0; t.fired = 0; t.cascades = 0; t.score = 0;
  t.colors.fill(0);
}

const isSpecial = (k: number) => k === ROCKET_H || k === ROCKET_V || k === BOMB || k === PIXIE;

export class Board {
  w = 0; h = 0; n = 0; colors = 5;
  mask = new Uint8Array(MAX_W * MAX_H);
  col = new Int8Array(MAX_W * MAX_H);
  kind = new Uint8Array(MAX_W * MAX_H);
  id = new Int32Array(MAX_W * MAX_H);
  jelly = new Uint8Array(MAX_W * MAX_H);
  cover = new Uint8Array(MAX_W * MAX_H);
  hp = new Uint8Array(MAX_W * MAX_H);
  lock = new Uint8Array(MAX_W * MAX_H);
  /** moved in the last fall (specials from cascades form where the falling candy landed) */
  fresh = new Uint8Array(MAX_W * MAX_H);
  rand = new Rand(1);
  nextId = 1;
  treatsLeft = 0; treatsGot = 0; treatsOn = 0;
  wants: Wants = WANT_NOTHING;
  /** what this turn did so far */
  tally: Tally = newTally();
  private state: "idle" | "combo" | "match" | "fall" = "idle";
  private swapA = -1; private swapB = -1;
  private comboKind = ""; private comboCol = -1; private comboKindB = 0;
  private cascade = 0;
  private hitMark = new Uint8Array(MAX_W * MAX_H);
  private adjMark = new Uint8Array(MAX_W * MAX_H);
  private fired = new Uint8Array(MAX_W * MAX_H);
  private work: number[] = []; private workD: number[] = [];
  private matchMark = new Uint8Array(MAX_W * MAX_H);
  private group = new Int16Array(MAX_W * MAX_H);
  chocoHit = false;

  // ---------------------------------------------------------------- setup
  load(d: RoundDef) {
    this.w = d.w; this.h = d.h; this.n = d.w * d.h; this.colors = d.colors;
    this.rand = new Rand(d.seed);
    this.mask.fill(0); this.col.fill(-1); this.kind.fill(NONE); this.id.fill(0); this.jelly.fill(0); this.cover.fill(0); this.hp.fill(0); this.lock.fill(0); this.fresh.fill(0);
    for (let i = 0; i < this.n; i++) {
      this.mask[i] = d.mask[i] ? 1 : 0;
      if (!this.mask[i]) continue;
      this.jelly[i] = d.jelly?.[i] ?? 0;
      this.cover[i] = d.cover?.[i] ?? 0;
      this.hp[i] = this.cover[i] ? Math.max(1, d.coverHp?.[i] ?? 1) : 0;
      this.lock[i] = this.cover[i] ? 0 : (d.lock?.[i] ?? 0);
    }
    this.treatsLeft = d.treats ?? 0; this.treatsGot = 0; this.treatsOn = 0;
    this.state = "idle"; this.cascade = 0;
    this.fill();
    if (d.presets) for (const [i, k] of d.presets) if (this.mask[i] && !this.cover[i] && !this.lock[i] && this.kind[i] === NORMAL) this.kind[i] = k;
    resetTally(this.tally);
  }
  /** a fresh board with no matches on it and at least one move */
  private fill() {
    for (let tries = 0; tries < 60; tries++) {
      for (let i = 0; i < this.n; i++) {
        this.col[i] = -1; this.kind[i] = NONE; this.id[i] = 0;
        if (!this.mask[i] || this.cover[i]) continue;
        this.col[i] = this.safeColor(i); this.kind[i] = NORMAL; this.id[i] = this.nextId++;
      }
      // the first treats start in the top row
      let t = Math.min(this.treatsLeft, 2);
      for (let x = 0; x < this.w && t > 0; x++) {
        const i = this.topOf(x);
        if (i >= 0 && !this.lock[i] && this.rand.next() < 0.5) { this.kind[i] = TREAT; this.col[i] = -1; this.treatsLeft--; this.treatsOn++; t--; }
      }
      if (this.hasMove()) return;
      this.treatsLeft += this.treatsOn; this.treatsOn = 0;
    }
  }
  private safeColor(i: number) {
    const x = i % this.w, y = (i / this.w) | 0;
    for (let k = 0; k < 12; k++) {
      const c = this.rand.int(this.colors);
      if (x >= 2 && this.col[i - 1] === c && this.col[i - 2] === c) continue;
      if (y >= 2 && this.col[i - this.w] === c && this.col[i - 2 * this.w] === c) continue;
      if (x >= 1 && y >= 1 && this.col[i - 1] === c && this.col[i - this.w] === c && this.col[i - this.w - 1] === c) continue;
      return c;
    }
    return this.rand.int(this.colors);
  }
  private topOf(x: number) { for (let y = 0; y < this.h; y++) { const i = y * this.w + x; if (this.mask[i] && !this.cover[i]) return i; } return -1; }
  /** the cell where treats leave this column: its lowest playable cell */
  exitOf(x: number) { for (let y = this.h - 1; y >= 0; y--) { const i = y * this.w + x; if (this.mask[i]) return i; } return -1; }

  copyFrom(o: Board) {
    this.w = o.w; this.h = o.h; this.n = o.n; this.colors = o.colors;
    this.mask.set(o.mask); this.col.set(o.col); this.kind.set(o.kind); this.id.set(o.id); this.jelly.set(o.jelly); this.cover.set(o.cover); this.hp.set(o.hp); this.lock.set(o.lock); this.fresh.set(o.fresh);
    this.rand.s = o.rand.s; this.nextId = o.nextId; this.treatsLeft = o.treatsLeft; this.treatsGot = o.treatsGot; this.treatsOn = o.treatsOn; this.wants = o.wants;
    this.state = "idle"; this.cascade = 0;
  }

  // ---------------------------------------------------------------- queries
  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  matchable(i: number) { const k = this.kind[i]; return this.mask[i] === 1 && this.cover[i] === 0 && this.col[i] >= 0 && (k === NORMAL || isSpecial(k)); }
  swappable(i: number) { return this.mask[i] === 1 && this.cover[i] === 0 && this.lock[i] === 0 && this.kind[i] !== NONE; }
  adjacent(a: number, b: number) {
    const ax = a % this.w, ay = (a / this.w) | 0, bx = b % this.w, by = (b / this.w) | 0;
    return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
  }
  count(kind: number) { let c = 0; for (let i = 0; i < this.n; i++) if (this.mask[i] && this.cover[i] === kind) c++; return c; }
  jellyLeft() { let c = 0; for (let i = 0; i < this.n; i++) c += this.jelly[i]; return c; }
  coverLeft(kind: number) { let c = 0; for (let i = 0; i < this.n; i++) if (this.cover[i] === kind) c += kind === CHOCO ? 1 : this.hp[i]; return c; }
  locksLeft() { let c = 0; for (let i = 0; i < this.n; i++) c += this.lock[i]; return c; }
  /** does cell i (with colour c) sit in a line of three or a 2×2 square? */
  private lineAt(i: number, c: number) {
    const w = this.w, x = i % w, y = (i / w) | 0;
    let l = 0, r = 0, u = 0, d = 0;
    while (x - l - 1 >= 0 && this.matchable(i - l - 1) && this.col[i - l - 1] === c) l++;
    while (x + r + 1 < w && this.matchable(i + r + 1) && this.col[i + r + 1] === c) r++;
    if (l + r >= 2) return true;
    while (y - u - 1 >= 0 && this.matchable(i - (u + 1) * w) && this.col[i - (u + 1) * w] === c) u++;
    while (y + d + 1 < this.h && this.matchable(i + (d + 1) * w) && this.col[i + (d + 1) * w] === c) d++;
    if (u + d >= 2) return true;
    for (let oy = -1; oy <= 0; oy++) for (let ox = -1; ox <= 0; ox++) {
      const sx = x + ox, sy = y + oy;
      if (sx < 0 || sy < 0 || sx + 1 >= w || sy + 1 >= this.h) continue;
      const s = sy * w + sx;
      if (this.sq(s, c)) return true;
    }
    return false;
  }
  private sq(s: number, c: number) {
    const w = this.w;
    return this.matchable(s) && this.matchable(s + 1) && this.matchable(s + w) && this.matchable(s + w + 1) &&
      this.col[s] === c && this.col[s + 1] === c && this.col[s + w] === c && this.col[s + w + 1] === c;
  }
  /** would swapping a and b be a good move? (the board is left as it was) */
  validSwap(a: number, b: number) {
    if (!this.swappable(a) || !this.swappable(b) || !this.adjacent(a, b)) return false;
    const ka = this.kind[a], kb = this.kind[b];
    if (ka === TREAT && kb === TREAT) return false;
    if (ka === PRISM || kb === PRISM) return ka !== TREAT && kb !== TREAT;
    if (isSpecial(ka) && isSpecial(kb)) return true;
    this.swapRaw(a, b);
    const ok = (this.matchable(a) && this.lineAt(a, this.col[a])) || (this.matchable(b) && this.lineAt(b, this.col[b]));
    this.swapRaw(a, b);
    return ok;
  }
  private swapRaw(a: number, b: number) {
    let t: number;
    t = this.col[a]; this.col[a] = this.col[b]; this.col[b] = t;
    t = this.kind[a]; this.kind[a] = this.kind[b]; this.kind[b] = t;
    t = this.id[a]; this.id[a] = this.id[b]; this.id[b] = t;
  }
  /** every good move, as pairs [a, b, a, b, …] (reuses out) */
  moves(out: number[]) {
    out.length = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.swappable(i)) continue;
      const x = i % this.w;
      if (x + 1 < this.w && this.validSwap(i, i + 1)) out.push(i, i + 1);
      if (i + this.w < this.n && this.validSwap(i, i + this.w)) out.push(i, i + this.w);
    }
    return out;
  }
  private scratchMoves: number[] = [];
  hasMove() { return this.moves(this.scratchMoves).length > 0; }

  // ---------------------------------------------------------------- a turn
  /** make the swap; false (and nothing changes) if it isn't a good move */
  trySwap(a: number, b: number) {
    if (!this.validSwap(a, b)) return false;
    resetTally(this.tally);
    this.chocoHit = false;
    const ka = this.kind[a], kb = this.kind[b];
    this.swapRaw(a, b);
    this.swapA = b; this.swapB = a; // where each piece is now (the one that moved into b came from a)
    this.cascade = 0;
    this.comboKind = "";
    if (ka === PRISM || kb === PRISM) {
      // (after the swap the piece from a sits in b and the one from b in a)
      const other = ka === PRISM ? kb : ka, oc = ka === PRISM ? this.col[a] : this.col[b];
      this.comboKind = other === PRISM ? "prism2" : isSpecial(other) ? "prismSpecial" : "prismColor";
      this.comboCol = oc; this.comboKindB = other;
      this.state = "combo";
    } else if (isSpecial(ka) && isSpecial(kb)) {
      this.comboKind = ka === PIXIE || kb === PIXIE ? (ka === PIXIE && kb === PIXIE ? "pixie2" : "pixieCarry") : ka === BOMB && kb === BOMB ? "bomb2" : ka === BOMB || kb === BOMB ? "rocketBomb" : "rocket2";
      this.comboKindB = ka === PIXIE ? kb : ka;
      this.state = "combo";
    } else this.state = "match";
    return true;
  }
  busy() { return this.state !== "idle"; }

  /** the next step of the turn, or null when the board has settled */
  step(): Step | null {
    for (let guard = 0; guard < 6; guard++) {
      if (this.state === "combo") { this.state = "fall"; return this.doCombo(); }
      if (this.state === "match") {
        const s = this.doMatches();
        if (!s) { this.state = "idle"; return null; }
        this.state = "fall";
        return s;
      }
      if (this.state === "fall") {
        const f = this.settle();
        // a treat left the board: fill its place before looking for matches
        if (f.exits.length) this.state = "fall"; else { this.state = "match"; this.cascade++; }
        if (f.moves.length || f.spawns.length || f.exits.length) return f;
        continue;
      }
      return null;
    }
    return null;
  }
  /** run the rest of the turn instantly */
  resolve() { while (this.step()) { /* keep going */ } }

  // ---------------------------------------------------------------- matches
  private newClear(): ClearStep {
    return { kind: "clear", cascade: this.cascade, pops: [], fx: [], covers: [], jelly: [], locks: [], made: [], colorCount: [0, 0, 0, 0, 0, 0], fired: 0, score: 0, matched: 0 };
  }
  private doMatches(): ClearStep | null {
    const w = this.w, h = this.h, n = this.n, mm = this.matchMark;
    mm.fill(0, 0, n);
    let any = false;
    // lines of three or more
    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w) {
        const i = y * w + x;
        if (!this.matchable(i)) { x++; continue; }
        const c = this.col[i]; let e = x + 1;
        while (e < w && this.matchable(y * w + e) && this.col[y * w + e] === c) e++;
        if (e - x >= 3) { for (let k = x; k < e; k++) mm[y * w + k] |= 1; any = true; }
        x = e;
      }
    }
    for (let x = 0; x < w; x++) {
      let y = 0;
      while (y < h) {
        const i = y * w + x;
        if (!this.matchable(i)) { y++; continue; }
        const c = this.col[i]; let e = y + 1;
        while (e < h && this.matchable(e * w + x) && this.col[e * w + x] === c) e++;
        if (e - y >= 3) { for (let k = y; k < e; k++) mm[k * w + x] |= 2; any = true; }
        y = e;
      }
    }
    // 2×2 squares
    for (let y = 0; y + 1 < h; y++) for (let x = 0; x + 1 < w; x++) {
      const s = y * w + x;
      if (this.matchable(s) && this.sq(s, this.col[s])) { mm[s] |= 4; mm[s + 1] |= 4; mm[s + w] |= 4; mm[s + w + 1] |= 4; any = true; }
    }
    if (!any) return null;
    const st = this.newClear();
    this.beginHits();
    // group the matched cells by colour into connected shapes and decide each shape's special
    const g = this.group; g.fill(-1, 0, n);
    let gid = 0;
    const stack: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!mm[i] || g[i] >= 0) continue;
      const c = this.col[i], cells: number[] = [];
      stack.length = 0; stack.push(i); g[i] = gid;
      while (stack.length) {
        const j = stack.pop()!; cells.push(j);
        const jx = j % w, jy = (j / w) | 0;
        const nb = [jx > 0 ? j - 1 : -1, jx < w - 1 ? j + 1 : -1, jy > 0 ? j - w : -1, jy < h - 1 ? j + w : -1];
        for (const k of nb) if (k >= 0 && mm[k] && g[k] < 0 && this.col[k] === c) { g[k] = gid; stack.push(k); }
      }
      gid++;
      this.resolveGroup(st, cells, c);
    }
    this.runHits(st);
    this.swapA = this.swapB = -1;
    st.matched = gid;
    st.score += gid * 20 * (1 + this.cascade);
    this.tally.score += st.score;
    if (this.cascade > 0) this.tally.cascades++;
    for (let i = 0; i < n; i++) this.fresh[i] = 0;
    return st;
  }
  private resolveGroup(st: ClearStep, cells: number[], c: number) {
    const w = this.w, mm = this.matchMark;
    // the longest straight line in the shape, and whether it has lines both ways
    let best = 0, bestDir = 0, bestMid = cells[0], hasH = false, hasV = false, cross = -1, square = -1;
    for (const i of cells) {
      if (mm[i] & 1) {
        const x = i % w; let l = 0, r = 0;
        while (x - l - 1 >= 0 && mm[i - l - 1] & 1 && this.col[i - l - 1] === c) l++;
        while (x + r + 1 < w && mm[i + r + 1] & 1 && this.col[i + r + 1] === c) r++;
        const len = l + r + 1;
        if (len >= 3) hasH = true;
        if (len > best) { best = len; bestDir = 1; bestMid = i - l + ((len - 1) >> 1); }
      }
      if (mm[i] & 2) {
        const y = (i / w) | 0; let u = 0, d = 0;
        while (y - u - 1 >= 0 && mm[i - (u + 1) * w] & 2 && this.col[i - (u + 1) * w] === c) u++;
        while (y + d + 1 < this.h && mm[i + (d + 1) * w] & 2 && this.col[i + (d + 1) * w] === c) d++;
        const len = u + d + 1;
        if (len >= 3) hasV = true;
        if (len > best) { best = len; bestDir = 2; bestMid = i - u * w + ((len - 1) >> 1) * w; }
      }
      if ((mm[i] & 3) === 3) cross = i;
      if (mm[i] & 4 && square < 0) square = i;
    }
    let make = NONE;
    if (best >= 5) make = PRISM;
    else if (hasH && hasV) make = BOMB;
    else if (best === 4) make = bestDir === 1 ? ROCKET_V : ROCKET_H;
    else if (square >= 0 && cells.length >= 4) make = PIXIE;
    // where it forms: the swapped cell, else where a falling candy landed, else the middle of the shape
    let at = -1;
    if (make !== NONE) {
      const ok = (i: number) => this.kind[i] === NORMAL && !this.lock[i];
      if (cells.includes(this.swapA) && ok(this.swapA)) at = this.swapA;
      else if (cells.includes(this.swapB) && ok(this.swapB)) at = this.swapB;
      else {
        const pref = make === BOMB ? cross : make === PIXIE ? square : bestMid;
        if (pref >= 0 && ok(pref)) at = pref;
        else for (const i of cells) if (this.fresh[i] && ok(i)) { at = i; break; }
        if (at < 0) for (const i of cells) if (ok(i)) { at = i; break; }
      }
    }
    for (const i of cells) {
      if (i === at) continue;
      this.queueHit(i, 0, true);
    }
    if (at >= 0) {
      this.kind[at] = make;
      this.id[at] = this.nextId++;
      this.hitMark[at] = 1; // it stays
      st.made.push({ i: at, id: this.id[at], col: c, kind: make, delay: 0.05 });
      this.tally.specialsMade++;
      st.score += make === PRISM ? 200 : make === BOMB ? 120 : 90;
      // it still counts toward its colour and clears the jelly beneath it
      st.colorCount[c]++; this.tally.colors[c]++; this.tally.pops++;
      if (this.jelly[at]) { this.jelly[at]--; this.tally.jelly++; st.jelly.push({ i: at, left: this.jelly[at], delay: 0 }); }
      this.adjacentHits(st, at, 0);
    }
  }

  // ---------------------------------------------------------------- hits and blasts
  private beginHits() {
    const n = this.n;
    this.hitMark.fill(0, 0, n); this.adjMark.fill(0, 0, n); this.fired.fill(0, 0, n); this.matchHit.fill(0, 0, n); this.targeted.fill(0, 0, n);
    this.work.length = 0; this.workD.length = 0;
  }
  private matchHit = new Uint8Array(MAX_W * MAX_H);
  private targeted = new Uint8Array(MAX_W * MAX_H);
  private queueHit(i: number, d: number, byMatch = false) {
    if (i < 0 || i >= this.n || !this.mask[i]) return;
    this.work.push(i); this.workD.push(d);
    if (byMatch) this.matchHit[i] = 1;
  }
  private runHits(st: ClearStep) {
    for (let k = 0; k < this.work.length; k++) {
      const i = this.work[k], d = this.workD[k];
      if (this.hitMark[i]) continue;
      this.hitMark[i] = 1;
      const byMatch = this.matchHit[i] === 1; this.matchHit[i] = 0;
      this.hitCell(st, i, d, byMatch);
    }
    this.work.length = 0; this.workD.length = 0;
  }
  private damageCover(st: ClearStep, i: number, d: number) {
    const kind = this.cover[i];
    if (!kind) return false;
    this.hp[i] = Math.max(0, this.hp[i] - 1);
    if (kind === FROST) this.tally.frost++;
    if (kind === CRATE) this.tally.crate++;
    if (kind === CHOCO) { this.hp[i] = 0; this.tally.choco++; this.chocoHit = true; }
    if (this.hp[i] === 0) { this.cover[i] = 0; this.col[i] = -1; this.kind[i] = NONE; this.id[i] = 0; }
    st.covers.push({ i, kind, left: this.hp[i], delay: d });
    st.score += 40;
    return true;
  }
  private adjacentHits(st: ClearStep, i: number, d: number) {
    const w = this.w, x = i % w, y = (i / w) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < this.h - 1 ? i + w : -1];
    for (const k of nb) if (k >= 0 && this.cover[k] && !this.adjMark[k] && !this.hitMark[k]) { this.adjMark[k] = 1; this.damageCover(st, k, d + 0.04); }
  }
  private hitCell(st: ClearStep, i: number, d: number, byMatch: boolean) {
    if (this.cover[i]) { if (!this.adjMark[i]) { this.adjMark[i] = 1; this.damageCover(st, i, d); } return; }
    const k = this.kind[i];
    if (k === NONE) return;
    if (this.lock[i]) {
      this.lock[i] = 0; this.tally.locks++; st.locks.push(i); st.score += 30;
      if (byMatch) this.adjacentHits(st, i, d);
      return;
    }
    if (k === TREAT) return;
    if (k === PRISM) { this.fire(st, i, d); return; }
    if (isSpecial(k) && !this.fired[i]) this.fire(st, i, d);
    const c = this.col[i];
    st.pops.push({ i, id: this.id[i], col: c, kind: k, delay: d });
    if (c >= 0) { st.colorCount[c]++; this.tally.colors[c]++; }
    this.tally.pops++;
    st.score += 30 * (1 + this.cascade);
    if (this.jelly[i]) { this.jelly[i]--; this.tally.jelly++; st.jelly.push({ i, left: this.jelly[i], delay: d }); }
    if (byMatch) this.adjacentHits(st, i, d);
    this.col[i] = -1; this.kind[i] = NONE; this.id[i] = 0;
  }
  /** a special goes off at cell i */
  private fire(st: ClearStep, i: number, d: number, as = 0) {
    const k = as || this.kind[i], w = this.w, x = i % w, y = (i / w) | 0, c = this.col[i];
    this.fired[i] = 1; st.fired++; this.tally.fired++;
    st.score += 60;
    if (k === ROCKET_H) { st.fx.push({ type: "rocketH", i, to: i, col: c, delay: d }); for (let xx = 0; xx < w; xx++) if (xx !== x) this.queueHit(y * w + xx, d + Math.abs(xx - x) * 0.035); }
    else if (k === ROCKET_V) { st.fx.push({ type: "rocketV", i, to: i, col: c, delay: d }); for (let yy = 0; yy < this.h; yy++) if (yy !== y) this.queueHit(yy * w + x, d + Math.abs(yy - y) * 0.035); }
    else if (k === BOMB) { st.fx.push({ type: "bomb", i, to: i, col: c, delay: d }); this.area(x, y, 1, d + 0.06, i); }
    else if (k === PIXIE) {
      this.area4(x, y, d);
      const t = this.target(i);
      st.fx.push({ type: "pixie", i, to: t, col: c, delay: d });
      if (t >= 0) this.queueHit(t, d + 0.45);
    } else if (k === PRISM) {
      // hit by something else: clear the most common colour
      const cc = this.commonColor();
      st.fx.push({ type: "prism", i, to: i, col: cc, delay: d });
      st.pops.push({ i, id: this.id[i], col: -1, kind: PRISM, delay: d });
      if (this.jelly[i]) { this.jelly[i]--; this.tally.jelly++; st.jelly.push({ i, left: this.jelly[i], delay: d }); }
      this.col[i] = -1; this.kind[i] = NONE; this.id[i] = 0;
      for (let j = 0; j < this.n; j++) if (this.matchable(j) && this.col[j] === cc) this.queueHit(j, d + 0.15 + this.dist(i, j) * 0.025);
    }
  }
  private area(x: number, y: number, r: number, d: number, skip = -1) {
    for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) {
      if (!this.inside(xx, yy)) continue;
      const j = yy * this.w + xx; if (j === skip) continue;
      this.queueHit(j, d + (Math.abs(xx - x) + Math.abs(yy - y)) * 0.03);
    }
  }
  private area4(x: number, y: number, d: number) {
    if (x > 0) this.queueHit(y * this.w + x - 1, d + 0.03);
    if (x < this.w - 1) this.queueHit(y * this.w + x + 1, d + 0.03);
    if (y > 0) this.queueHit((y - 1) * this.w + x, d + 0.03);
    if (y < this.h - 1) this.queueHit((y + 1) * this.w + x, d + 0.03);
  }
  private dist(a: number, b: number) { const w = this.w; return Math.abs((a % w) - (b % w)) + Math.abs(((a / w) | 0) - ((b / w) | 0)); }
  private commonColor() {
    const cnt = [0, 0, 0, 0, 0, 0];
    for (let j = 0; j < this.n; j++) if (this.matchable(j)) cnt[this.col[j]]++;
    let b = 0; for (let c = 1; c < 6; c++) if (cnt[c] > cnt[b]) b = c;
    return b;
  }
  /** where a pixie goes: whatever the round needs most */
  target(from: number) {
    const W = this.wants;
    let best = -1, bv = -1;
    for (let j = 0; j < this.n; j++) {
      if (!this.mask[j] || this.hitMark[j] || this.targeted[j] || j === from) continue;
      let v = 0;
      const cv = this.cover[j];
      if (cv === CHOCO && W.choco) v = 9;
      else if (cv === FROST && W.frost) v = 7 + this.hp[j];
      else if (cv === CRATE && W.crate) v = 7 + this.hp[j];
      else if (cv) v = 2;
      else if (this.lock[j] && W.lock) v = 7;
      else if (this.jelly[j] && W.jelly) v = 6 + this.jelly[j];
      else if (W.treat && this.kind[j] !== TREAT && j >= this.w && this.kind[j - this.w] === TREAT) v = 8;
      else if (this.col[j] >= 0 && W.colors.includes(this.col[j])) v = 4;
      else if (this.kind[j] !== NONE && this.kind[j] !== TREAT) v = 1;
      if (v <= 0) continue;
      v += this.rand.next() * 0.9;
      if (v > bv) { bv = v; best = j; }
    }
    if (best >= 0) this.targeted[best] = 1;
    return best;
  }

  // ---------------------------------------------------------------- combos
  private doCombo(): ClearStep {
    const st = this.newClear();
    this.beginHits();
    const b = this.swapA, a = this.swapB, w = this.w, x = b % w, y = (b / w) | 0;
    const kind = this.comboKind;
    // both pieces are used up by the combo
    const used = (i: number) => {
      st.pops.push({ i, id: this.id[i], col: this.col[i], kind: this.kind[i], delay: 0 });
      if (this.col[i] >= 0) { st.colorCount[this.col[i]]++; this.tally.colors[this.col[i]]++; }
      if (this.jelly[i]) { this.jelly[i]--; this.tally.jelly++; st.jelly.push({ i, left: this.jelly[i], delay: 0 }); }
      this.tally.pops++; this.fired[i] = 1; this.hitMark[i] = 1;
      this.col[i] = -1; this.kind[i] = NONE; this.id[i] = 0;
    };
    this.tally.fired += 2; st.fired += 2;
    if (kind === "prismColor") {
      const c = this.comboCol;
      used(a); used(b);
      st.fx.push({ type: "prism", i: b, to: b, col: c, delay: 0 });
      for (let j = 0; j < this.n; j++) if (this.matchable(j) && this.col[j] === c) this.queueHit(j, 0.18 + this.dist(b, j) * 0.03);
      st.score += 500;
    } else if (kind === "prismSpecial") {
      const c = this.comboCol, sk = this.comboKindB;
      used(a); used(b);
      st.fx.push({ type: "convert", i: b, to: b, col: c, delay: 0 });
      let k = 0;
      for (let j = 0; j < this.n; j++) {
        if (!this.matchable(j) || this.col[j] !== c || this.kind[j] !== NORMAL || this.lock[j]) continue;
        const nk = sk === ROCKET_H || sk === ROCKET_V ? (this.rand.next() < 0.5 ? ROCKET_H : ROCKET_V) : sk;
        this.kind[j] = nk; this.id[j] = this.nextId++;
        st.made.push({ i: j, id: this.id[j], col: c, kind: nk, delay: 0.1 + k * 0.05 });
        this.queueHit(j, 0.55 + k * 0.08); k++;
      }
      st.score += 800;
    } else if (kind === "prism2") {
      used(a); used(b);
      st.fx.push({ type: "wipe", i: b, to: b, col: -1, delay: 0 });
      for (let j = 0; j < this.n; j++) this.queueHit(j, 0.2 + this.dist(b, j) * 0.04);
      st.score += 1500;
    } else if (kind === "rocket2") {
      used(a); used(b);
      st.fx.push({ type: "cross", i: b, to: b, col: -1, delay: 0 });
      for (let xx = 0; xx < w; xx++) this.queueHit(y * w + xx, Math.abs(xx - x) * 0.035);
      for (let yy = 0; yy < this.h; yy++) this.queueHit(yy * w + x, Math.abs(yy - y) * 0.035);
      st.score += 400;
    } else if (kind === "rocketBomb") {
      used(a); used(b);
      st.fx.push({ type: "triple", i: b, to: b, col: -1, delay: 0 });
      for (let o = -1; o <= 1; o++) {
        if (y + o >= 0 && y + o < this.h) for (let xx = 0; xx < w; xx++) this.queueHit((y + o) * w + xx, 0.05 + Math.abs(xx - x) * 0.035);
        if (x + o >= 0 && x + o < w) for (let yy = 0; yy < this.h; yy++) this.queueHit(yy * w + x + o, 0.05 + Math.abs(yy - y) * 0.035);
      }
      st.score += 700;
    } else if (kind === "bomb2") {
      used(a); used(b);
      st.fx.push({ type: "megabomb", i: b, to: b, col: -1, delay: 0 });
      this.area(x, y, 2, 0.08);
      st.score += 700;
    } else if (kind === "pixie2") {
      used(a); used(b);
      this.area4(x, y, 0);
      for (let k = 0; k < 3; k++) {
        const t = this.target(b);
        st.fx.push({ type: "pixie", i: b, to: t, col: -1, delay: k * 0.12 });
        if (t >= 0) this.queueHit(t, 0.5 + k * 0.12);
      }
      st.score += 400;
    } else if (kind === "pixieCarry") {
      const carry = this.comboKindB;
      used(a); used(b);
      this.area4(x, y, 0);
      const t = this.target(b);
      st.fx.push({ type: "pixie", i: b, to: t, col: -2 - carry, delay: 0 });
      if (t >= 0) {
        const tx = t % w, ty = (t / w) | 0;
        const d = 0.5;
        if (carry === BOMB) { st.fx.push({ type: "bomb", i: t, to: t, col: -1, delay: d }); this.area(tx, ty, 1, d); }
        else if (carry === ROCKET_H) { st.fx.push({ type: "rocketH", i: t, to: t, col: -1, delay: d }); for (let xx = 0; xx < w; xx++) this.queueHit(ty * w + xx, d + Math.abs(xx - tx) * 0.035); }
        else { st.fx.push({ type: "rocketV", i: t, to: t, col: -1, delay: d }); for (let yy = 0; yy < this.h; yy++) this.queueHit(yy * w + tx, d + Math.abs(yy - ty) * 0.035); }
      }
      st.score += 400;
    }
    this.runHits(st);
    this.tally.score += st.score;
    return st;
  }

  // ---------------------------------------------------------------- gravity
  private solid(i: number) { return this.cover[i] !== 0 || this.lock[i] !== 0; }
  private settle(): FallStep {
    const f: FallStep = { kind: "fall", moves: [], spawns: [], exits: [] };
    const w = this.w, h = this.h;
    const spawned = new Int8Array(w);
    for (let pass = 0; pass < 160; pass++) {
      let changed = false;
      // straight down, column by column, segment by segment between solid cells
      for (let x = 0; x < w; x++) {
        let write = -1; // lowest empty cell waiting to be filled in this segment
        for (let y = h - 1; y >= -1; y--) {
          const i = y * w + x;
          if (y >= 0 && !this.mask[i]) continue; // gaps are see-through
          if (y < 0 || this.solid(i)) {
            // the top of the board: new candies drop in (only if nothing solid sits above the gap)
            if (y < 0 && write >= 0) {
              for (let yy = (write / w) | 0; yy >= 0; yy--) {
                const j = yy * w + x;
                if (!this.mask[j]) continue;
                if (this.solid(j)) break;
                if (this.kind[j] !== NONE) continue;
                this.spawnAt(j, f, spawned[x]++);
                changed = true;
              }
            }
            write = -1;
            continue;
          }
          if (this.kind[i] === NONE) { if (write < 0) write = i; continue; }
          if (write >= 0) {
            // move this candy down to write
            this.move(i, write, f);
            changed = true;
            // next empty above write
            let ny = ((write / w) | 0) - 1;
            write = -1;
            for (; ny > ((i / w) | 0) - 1; ny--) { const j = ny * w + x; if (this.mask[j] && !this.solid(j) && this.kind[j] === NONE) { write = j; break; } }
            if (write < 0) write = i;
          }
        }
      }
      if (changed) continue;
      // empty cells that nothing can reach from above take a candy from a top corner
      let diag = false;
      for (let y = h - 1; y >= 1 && !diag; y--) for (let x = 0; x < w && !diag; x++) {
        const i = y * w + x;
        if (!this.mask[i] || this.solid(i) || this.kind[i] !== NONE) continue;
        for (const dx of [-1, 1]) {
          const sx = x + dx; if (sx < 0 || sx >= w) continue;
          const s = (y - 1) * w + sx;
          if (!this.mask[s] || this.solid(s) || this.kind[s] === NONE) continue;
          this.move(s, i, f); diag = true; break;
        }
      }
      if (!diag) break;
    }
    // pockets sealed off by obstacles get a new candy that pops in where it stands
    for (let i = 0; i < this.n; i++) if (this.mask[i] && !this.solid(i) && this.kind[i] === NONE) this.spawnAt(i, f, -1);
    // treats that reached the bottom leave the board
    for (let x = 0; x < w; x++) {
      const e = this.exitOf(x);
      if (e >= 0 && this.kind[e] === TREAT) {
        f.exits.push({ id: this.id[e], i: e });
        this.kind[e] = NONE; this.col[e] = -1; this.id[e] = 0;
        this.treatsGot++; this.treatsOn--; this.tally.treats++;
      }
    }
    return f;
  }
  private move(from: number, to: number, f: FallStep) {
    this.col[to] = this.col[from]; this.kind[to] = this.kind[from]; this.id[to] = this.id[from];
    this.col[from] = -1; this.kind[from] = NONE; this.id[from] = 0;
    this.fresh[to] = 1;
    // merge with an earlier move of the same candy this step
    for (let k = f.moves.length - 1; k >= 0; k--) if (f.moves[k].id === this.id[to]) { f.moves[k].to = to; return; }
    for (let k = f.spawns.length - 1; k >= 0; k--) if (f.spawns[k].id === this.id[to]) { f.spawns[k].i = to; return; }
    f.moves.push({ id: this.id[to], from, to });
  }
  private spawnAt(i: number, f: FallStep, above: number) {
    let k = NORMAL, c = this.rand.int(this.colors);
    if (above >= 0 && this.treatsLeft > 0 && this.treatsOn < 2 && this.rand.next() < 0.22) { k = TREAT; c = -1; this.treatsLeft--; this.treatsOn++; }
    this.col[i] = c; this.kind[i] = k; this.id[i] = this.nextId++; this.fresh[i] = 1;
    f.spawns.push({ id: this.id[i], i, col: c, kind: k, above });
  }

  /** hit a list of cells (the hammer, rocket drops, the sugar rush at the end of a round); then the board falls as
   *  after any clear. Specials hit this way go off. */
  detonate(list: number[], gap = 0.08, makeKind = 0): ClearStep {
    resetTally(this.tally);
    this.chocoHit = false;
    this.cascade = 0;
    const st = this.newClear();
    this.beginHits();
    list.forEach((i, k) => {
      if (makeKind && this.kind[i] === NORMAL && !this.lock[i]) {
        const nk = makeKind === ROCKET_H || makeKind === ROCKET_V ? (this.rand.next() < 0.5 ? ROCKET_H : ROCKET_V) : makeKind;
        this.kind[i] = nk; this.id[i] = this.nextId++;
        st.made.push({ i, id: this.id[i], col: this.col[i], kind: nk, delay: k * gap });
      }
      this.queueHit(i, k * gap + (makeKind ? 0.25 : 0));
    });
    this.runHits(st);
    this.tally.score += st.score;
    this.state = "fall";
    return st;
  }

  // ---------------------------------------------------------------- end of turn
  chocoIdle = 0;
  /** chocolate grows after two turns in a row without breaking any; returns [from, to] or null */
  spreadChoco(): [number, number] | null {
    if (this.chocoHit) { this.chocoIdle = 0; return null; }
    if (++this.chocoIdle < 2) return null;
    this.chocoIdle = 0;
    const cand: number[] = [];
    for (let i = 0; i < this.n; i++) {
      if (this.cover[i] !== CHOCO) continue;
      const x = i % this.w, y = (i / this.w) | 0;
      const nb = [x > 0 ? i - 1 : -1, x < this.w - 1 ? i + 1 : -1, y > 0 ? i - this.w : -1, y < this.h - 1 ? i + this.w : -1];
      for (const k of nb) if (k >= 0 && this.mask[k] && !this.cover[k] && this.kind[k] === NORMAL && !this.lock[k]) cand.push(i, k);
    }
    if (!cand.length) return null;
    const p = this.rand.int(cand.length / 2) * 2, from = cand[p], to = cand[p + 1];
    this.cover[to] = CHOCO; this.hp[to] = 1; this.col[to] = -1; this.kind[to] = NONE; this.id[to] = 0;
    return [from, to];
  }
  /** a boss or the rival drops obstacles onto random candies; returns the cells */
  addObstacles(kind: "frost" | "choco" | "lock" | "crate", count: number, hp = 1): number[] {
    const cand: number[] = [];
    let cells = 0, blocked = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.mask[i]) continue;
      cells++; if (this.cover[i] || this.lock[i]) blocked++;
      if (!this.cover[i] && !this.lock[i] && this.kind[i] === NORMAL) cand.push(i);
    }
    // never bury the board: at most a third of it under obstacles
    count = Math.min(count, Math.max(0, Math.floor(cells * 0.34) - blocked));
    const out: number[] = [];
    for (let k = 0; k < count && cand.length; k++) {
      const p = this.rand.int(cand.length), i = cand[p]; cand.splice(p, 1);
      if (kind === "lock") this.lock[i] = 1;
      else { this.cover[i] = kind === "frost" ? FROST : kind === "choco" ? CHOCO : CRATE; this.hp[i] = kind === "choco" ? 1 : hp; this.col[i] = -1; this.kind[i] = NONE; this.id[i] = 0; }
      out.push(i);
    }
    return out;
  }
  /** mix the candies up (keeping obstacles, specials and treats in place) until there's a move and no match */
  shuffle(): FallMove[] {
    const cells: number[] = [];
    for (let i = 0; i < this.n; i++) if (this.mask[i] && !this.cover[i] && !this.lock[i] && this.kind[i] === NORMAL) cells.push(i);
    const cols = cells.map((i) => this.col[i]), ids = cells.map((i) => this.id[i]);
    for (let tries = 0; tries < 80; tries++) {
      const order = cells.map((_, k) => k);
      for (let k = order.length - 1; k > 0; k--) { const j = this.rand.int(k + 1); const t = order[k]; order[k] = order[j]; order[j] = t; }
      cells.forEach((i, k) => { this.col[i] = cols[order[k]]; this.id[i] = ids[order[k]]; });
      if (tries > 60) { for (const i of cells) this.col[i] = this.rand.int(this.colors); }
      let match = false;
      for (const i of cells) if (this.lineAt(i, this.col[i])) { match = true; break; }
      if (!match && this.hasMove()) break;
    }
    const out: FallMove[] = [];
    cells.forEach((i) => { const was = cells[ids.indexOf(this.id[i])]; out.push({ id: this.id[i], from: was ?? i, to: i }); });
    return out;
  }
}

// ---------------------------------------------------------------- choosing moves (hints, the rival, the auto-player)
const scratch = new Board();
const tmpMoves: number[] = [];
/** how good a finished turn was for a round that wants w */
export function valueOf(t: Tally, w: Wants, treatGain: number) {
  let v = t.pops * 1 + t.specialsMade * 7 + t.fired * 4 + t.cascades * 1.5;
  for (const c of w.colors) v += t.colors[c] * 9;
  if (w.jelly) v += t.jelly * 8;
  if (w.frost) v += t.frost * 9;
  if (w.crate) v += t.crate * 9;
  if (w.choco) v += t.choco * 12;
  if (w.lock) v += t.locks * 9;
  if (w.treat) v += t.treats * 70 + treatGain * 6;
  if (w.any) v += t.pops * 1.5;
  return v;
}
function treatDepth(b: Board) { let d = 0; for (let i = 0; i < b.n; i++) if (b.kind[i] === TREAT) d += (i / b.w) | 0; return d; }
/** the best move for this board: [a, b, value]; skill 0..1 adds mistakes below 1. It never sees the candies that
 *  will fall in next (the scratch board refills from a different random stream), so it plays like a sharp human. */
export function bestMove(b: Board, skill = 1, noise?: Rand): [number, number, number] | null {
  b.moves(tmpMoves);
  if (!tmpMoves.length) return null;
  const list = tmpMoves.slice();
  let ba = -1, bb = -1, bv = -Infinity;
  const d0 = treatDepth(b);
  for (let k = 0; k < list.length; k += 2) {
    scratch.copyFrom(b);
    scratch.rand.s = (b.rand.s ^ 0x5bd1e995) + k * 7919;
    if (!scratch.trySwap(list[k], list[k + 1])) continue;
    scratch.resolve();
    let v = valueOf(scratch.tally, b.wants, treatDepth(scratch) - d0 + scratch.treatsGot - b.treatsGot);
    if (skill < 1 && noise) v *= 1 - (1 - skill) * noise.next() * 1.6;
    if (v > bv) { bv = v; ba = list[k]; bb = list[k + 1]; }
  }
  return ba < 0 ? null : [ba, bb, bv];
}
