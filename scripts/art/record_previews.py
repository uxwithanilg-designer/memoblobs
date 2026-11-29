"""Record a gameplay clip for each game's card: public/games/<slug>/preview.mp4.

Game cards play this clip when you hover them on a computer, or when a phone stops scrolling on them
(src/components/ui/PreviewPlayer.tsx); the home page's hero plays it big. For each game the script opens the live
player in Chrome (Playwright with the installed Chrome: nothing to download), presses the start button, skips
tutorial cards and plays for half a minute or more in the way that kind of game is played (racing: gas and steering;
runners: dodge and jump; shooters: move and fire; boards: taps), pressing "Try again" / "Next" when a round ends.
It records at 1280x720, notes every moment a dialog or card covers the game, and keeps the best-looking stretch of
real play — after the intro, no dialogs, the most colour, detail and movement — as a 640x360 silent H.264 MP4
(every browser and Android/iOS app plays it).

    python scripts/art/record_previews.py                 # every live game that has no preview.mp4 yet
    python scripts/art/record_previews.py cube-clash ...  # just these games (made again even if they exist)
    python scripts/art/record_previews.py --all           # every live game, again
    --sheets <dir>   also write a contact sheet per clip there, to look over
    --keep <dir>     keep each raw recording there as <slug>.webm
    python scripts/art/record_previews.py --cut <dir>/<slug>.webm <seconds> <slug>
                     make the clip again from a kept recording, starting at a moment you pick (when the chosen stretch
                     still shows a miss or a card: some games end a round every few seconds)

Needs: pip install playwright imageio-ffmpeg numpy; Chrome installed. Look at every clip before committing it; commit
the good ones (they go to R2 on push). Google Analytics requests are blocked, so recording doesn't count as plays.
"""
import json, os, random, shutil, subprocess, sys, tempfile, time
import numpy as np
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

BASE = os.environ.get("PREVIEW_BASE", "https://momoblobs.com")
ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
FF = imageio_ffmpeg.get_ffmpeg_exe()
W, H = 1280, 720          # recording size
OUT_W, OUT_H = 640, 360   # clip size
CLIP_S = 5.0              # clip length
ACTION = ("racing", "side", "runner", "adventure", "shoot", "platform", "bike")  # games that keep moving on their own
PLAY_S = {"action": 36, "board": 24}                     # how long to play
INTRO_S = {"action": 7.0, "board": 5.0}                  # after the start press, skip at least this much
# how a game is played when its category doesn't say it well enough
STYLE = {"peak-rover": "side", "tumble-truck": "side", "rumble-rally": "side", "bead-rush": "runner",
         "puddo-clayland": "platform", "obby-bike-blaster": "bike"}
STAGE = 24                                               # hook-driven games jump to this stage: a bigger, richer board

START = (r"^\W*(play now|play|start(?: [a-z']+){0,2}|deploy squad|deploy|quick race|race|run|let'?s go|let'?s play|"
         r"go|drive|ride|fly|climb|jump in|begin|tap to play|new game|continue)\W*$")
SKIP = r"^\W*(skip|skip intro|skip story|got it|let'?s [a-z]+!?|ok(ay)?|close|start playing|play|tap to continue)\W*$"
# after a round: carry on playing
AGAIN = r"^\W*(try again|retry|(play|climb|ride|race|drive|run|go) again|restart|revive.*|keep going|next|next level|next stage|next round|continue|resume|go on|(level|stage) \d+( in \d+)?)\W*$"
HIDE_SHELL = """
div.pointer-events-none.absolute.inset-x-0.top-0.z-30 { display: none !important; }
nextjs-portal, [data-nextjs-toast] { display: none !important; }
"""
# in the page: note every quarter second whether a dialog / card covers the game (big buttons in the middle, or a dialog)
WATCH = r"""
(() => {
  window.__ovl = [];
  const re = /^\W*(try again|retry|revive|next|next level|next stage|continue|resume|play again|restart|got it|ok|okay|skip|let'?s [a-z]+!?|claim|collect|close|home|no thanks|keep going|menu|settings|exit|quit|stage \d+.*|level \d+.*|play|play now|start|start the heist|deploy squad|run!?|race!?|quick race|career)\W*$/i;
  // something other than the game picture in the middle of a canvas game: loading screen, tip card, stage card, menu
  // (panels that let clicks through count too, so this looks at boxes, not at what a click would hit)
  const middle = () => {
    const W = innerWidth, H = innerHeight;
    const cv = [...document.querySelectorAll('canvas')].find((c) => { const r = c.getBoundingClientRect(); return r.width > W * 0.5 && r.height > H * 0.5; });
    if (!cv) return false;
    const pts = [[0.5, 0.5], [0.38, 0.42], [0.62, 0.42], [0.5, 0.64], [0.5, 0.3], [0.4, 0.22], [0.6, 0.22]].map(([x, y]) => [W * x, H * y]);
    const hit = new Set();
    for (const el of document.body.querySelectorAll('div,section,aside,header,p,h1,h2,h3,img')) {
      if (el.contains(cv) || el.closest('canvas')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.height < 24 || r.width * r.height > W * H * 0.7) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.35) continue;
      const solid = s.backgroundColor && !/rgba\([^)]*,\s*0(\.0+)?\)|transparent/.test(s.backgroundColor);
      const big = el.tagName === 'IMG' || /^H[123]$/.test(el.tagName) || parseFloat(s.fontSize) >= 30;
      if (!solid && !big) continue;
      pts.forEach(([x, y], i) => { if (x > r.left && x < r.right && y > r.top && y < r.bottom) hit.add(i); });
      if (hit.size >= 2) return true;
    }
    return false;
  };
  const covered = () => {
    const W = innerWidth, H = innerHeight;
    for (const b of document.querySelectorAll('button,[role=button]')) {
      const r = b.getBoundingClientRect();
      if (r.width < 100 || r.height < 28) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < W * 0.2 || cx > W * 0.8 || cy < H * 0.18 || cy > H * 0.95) continue;
      const s = getComputedStyle(b);
      if (s.visibility === 'hidden' || +s.opacity < 0.3) continue;
      const t = (b.innerText || '').trim().split('\n')[0];
      if (re.test(t)) return true;
    }
    for (const d of document.querySelectorAll('[role=dialog],[aria-modal=true]')) if (d.getBoundingClientRect().width > 120) return true;
    return middle();
  };
  setInterval(() => { try { window.__ovl.push([Date.now(), covered() ? 1 : 0]); } catch (e) {} }, 400);
})();
"""


def live_games():
    """slug -> category, for every live game"""
    path = os.path.join(ROOT, "public", "data", "catalog.json")
    return {g["slug"]: g.get("category", "") for g in json.load(open(path, encoding="utf8"))["games"]}


def click_text(page, pattern, prefer_big=True):
    """click the visible button/link whose text (or first line) matches; returns its text or None"""
    try:
        return page.evaluate(
            """([pattern, big]) => {
              const re = new RegExp(pattern, 'i');
              const els = [...document.querySelectorAll('button, [role=button], a')].filter((e) => {
                const r = e.getBoundingClientRect(), s = getComputedStyle(e);
                const t = (e.innerText || e.getAttribute('aria-label') || '').trim();
                const first = t.split('\\n')[0].trim(); // big buttons often carry a second line ("Play / Stage 3")
                return r.width > 20 && r.height > 16 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.2 && (re.test(t) || re.test(first))
                  && !/exit|quit|home|back|share|help|settings|shop|armory|store|upgrade|garage/i.test(first);
              });
              if (!els.length) return null;
              els.sort((a, b) => { const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); return big ? B.width * B.height - A.width * A.height : 0; });
              els[0].click();
              return (els[0].innerText || '').trim().split('\\n')[0].slice(0, 30);
            }""",
            [pattern, prefer_big],
        )
    except Exception:
        return None


def tap(page, spread=0.3):
    page.mouse.click(W * (0.5 + (random.random() - 0.5) * spread * 2), H * (0.55 + (random.random() - 0.5) * spread * 1.4))


def hold(page, key, s):
    page.keyboard.down(key); time.sleep(s); page.keyboard.up(key)


def tap_to_start(page):
    """story cards that say "Tap to start" (no button: the whole card is the button): tap the middle"""
    try:
        shown = page.evaluate(r"""() => [...document.querySelectorAll('div,p,span')].some((e) => {
          if (e.children.length > 2) return false;
          const t = (e.innerText || '').trim(), r = e.getBoundingClientRect();
          return /^(tap|click) (anywhere )?to (start|begin|continue|play)\W*$/i.test(t) && r.width > 0 && r.height > 0;
        })""")
    except Exception:
        return False
    if shown:
        page.mouse.click(W / 2, H * 0.6)
        time.sleep(0.8)
    return shown


def covered_now(page):
    try:
        return bool(page.evaluate("(window.__ovl || []).slice(-1).map(x => x[1])[0] || 0"))
    except Exception:
        return False


GAME_BUTTONS = r"""() => {
  // the game's own answer / piece buttons in the middle of the screen (quiz and memory games are played with these)
  const no = /pause|settings|help|hint|undo|redo|shop|home|menu|exit|quit|back|sound|music|mute|full|share|store|skip|boost|hammer|bomb|shake|eraser|shield|revive|retry|restart/i;
  const W = innerWidth, H = innerHeight;
  const els = [...document.querySelectorAll('button,[role=button]')].filter((b) => {
    const r = b.getBoundingClientRect(), s = getComputedStyle(b);
    const t = ((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')).trim();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return r.width > 24 && r.height > 24 && r.width < W * 0.6 && cx > W * 0.12 && cx < W * 0.88 && cy > H * 0.16 && cy < H * 0.92
      && s.visibility !== 'hidden' && +s.opacity > 0.3 && !b.disabled && !no.test(t);
  });
  if (!els.length) return false;
  els[Math.floor(Math.random() * els.length)].click();
  return true;
}"""


# Many games expose a test hook (window.__<engine>) with their own hint / solver: drive those games with real, good moves
# (and jump to a later, richer stage first). One step every ~0.65 s; two-tap moves are queued.
AUTO_JS = r"""(stage) => {
  // games with a bot of their own: switch it on (again after every restart)
  if (window.__vine && typeof window.__vine.setAutopilot === 'function') {
    const on = () => { const v = window.__vine; if (v && !v.auto) v.setAutopilot(true); };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 500);
    return 'vine-bot';
  }
  if (window.__escape && window.__escape.last) {
    const on = () => { const s = window.__escape.last; if (s && s.sim && !s.sim.o.bot) s.sim.o.bot = true; };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 300);
    return 'escape-bot';
  }
  if (window.__jam && window.__jam.last) {
    window.__autoT = setInterval(() => { try {
      const s = window.__jam.last;
      if (!s || s.won || s.hinting || s.r.busy || s.s.lost) return;
      s.nextMove((m) => { if (m) s.commit(m); });
    } catch (e) {} }, 900);
    return 'jam-solver';
  }
  if (window.__arcade && window.__arcade.meta) return ARCADE(window.__arcade.meta.slug);
  const name = Object.keys(window).filter((k) => /^__[a-z]+$/.test(k) && k !== '__ovl' && k !== '__arcade' && window[k] && typeof window[k] === 'object' && !Array.isArray(window[k])
    && ['hint', 'next', 'best', 'solve', 'fill', 'fillAllBut', 'lay', 'draw', 'demo'].some((f) => Object.prototype.hasOwnProperty.call(window[k], f) && typeof window[k][f] === 'function'))[0];
  if (!name) return null;
  let h = window[name];
  const id = name.slice(2);
  // puzzle hubs (no start button): open one puzzle of a colourful kind
  const PLAY = { trail: ['classic', 'medium'], crown: ['grand', 'medium'], glow: ['grand', 'medium'], quilt: ['giant', 'medium'], sudoku: ['classic9', 'medium'] };
  if (PLAY[id] && typeof h.play === 'function') { try { h.play(PLAY[id][0], PLAY[id][1]); } catch (e) {} }
  else if (typeof h.start === 'function' && id !== 'tide') { try { h.start(({ vial: 12 })[id] || stage); } catch (e) {} }
  const busy = () => { try { return (h.busy && h.busy()) || (h.idle && !h.idle()); } catch (e) { return false; } };
  const q = [];
  let left = null, gap = 650, last = 0;
  const openOf = () => {
    try {
      if (id === 'sudoku') return h.game().p.givens.filter((v) => v === 0).length;
      const p = h.puzzle && h.puzzle(); if (!p) return 30;
      if (id === 'crown') return p.solution.length - p.givens.length;
      if (id === 'glow') return p.solution.filter((_, i) => !p.givens[i]).length;
      return p.solution.length;
    } catch (e) { return 30; }
  };
  // a tip card or round-end card blocks moves: close it / carry on first
  const card = /^\W*(got it|ok|okay|let'?s go|let'?s play|continue|next|next stage|next level|play on|keep going|try again|retry|(level|stage) \d+( in \d+)?)\W*$/i;
  const cardButton = () => [...document.querySelectorAll('button')].find((b) => {
    const r = b.getBoundingClientRect(); return r.width > 90 && r.height > 26 && card.test((b.innerText || '').trim().split('\n')[0]);
  });
  const step = () => {
    h = window[name] || h; // a React game rebuilds its hook when its state changes: always use the newest
    const cb = cardButton(); if (cb) { cb.click(); return; }
    if (busy()) return;
    if (q.length) { q.shift()(); return; }
    let m;
    switch (id) {
      case 'unveil': case 'pups': m = h.hint(); if (m >= 0) h.tap(m); break;
      case 'tac': m = h.next(); if (m >= 0) h.tap(m); break;
      case 'splash': m = h.hint(); if (m !== -1 && m != null) h.move(m); break;
      case 'wiggle': m = h.next(); if (m != null) h.move(m); break;
      case 'band': m = h.next(); if (m) h.move(m); break;
      case 'rope': m = h.next(); if (m) { h.tap(m.from); q.push(() => h.tap(m.to)); } break;
      case 'plank': m = h.next(); if (m) { h.screw(m.from); q.push(() => h.hole(m.to)); } break;
      case 'vial': m = (h.solve() || [])[0]; if (m) { h.tap(m[0]); q.push(() => h.tap(m[1])); } break;
      case 'picnic': m = h.hint(); if (m) { h.tap(m[0]); q.push(() => h.tap(m[1])); } break;
      case 'jade': m = h.hint(); if (m) { if (m.drag) h.drag(m.drag.from, m.drag.dir, m.drag.k); else { h.tap(m.a); q.push(() => h.tap(m.b)); } } break;
      case 'treat': m = h.hint(); if (m) h.move(m.from, m.slot, m.to); break;
      case 'melon': case 'marble': m = h.best(); if (!Number.isNaN(m)) h.drop(m); break;
      case 'nova': m = h.best(); if (m >= 0) h.drop(m); break;
      case 'flutter': m = h.next(); if (m != null && m >= 0) h.drop(m); break;
      case 'skyrift': m = h.best(); if (m) h.swap(m[0], m[1]); break;
      case 'breeze': case 'relic': case 'sprout': m = h.best(); if (m) { if (m.swap) { h.swap(); q.push(() => { const b = h.best(); h.shoot(b ? b.angle : m.angle); }); } else h.shoot(m.angle); } break;
      case 'crown': case 'glow': case 'quilt': case 'trail': case 'sudoku': {
        // fill a cell at a time, spread over the whole ~25 s of play whatever the board size (small boards would be done before the clip)
        if (left === null) { const p = id === 'sudoku' ? h.game() : h.puzzle(); if (!p) return; left = openOf(); gap = Math.max(650, 25000 / Math.max(1, left)); }
        if (left > 0 && Date.now() - last >= gap) { last = Date.now(); left -= 1; const f = h.fill || h.lay || h.draw || h.fillAllBut; f.call(h, left); }
        break;
      }
      case 'tide': if (Math.random() < 0.6) h.place(Math.floor(Math.random() * 3), Math.floor(Math.random() * 8), Math.floor(Math.random() * 8)); break;
    }
  };
  window.__autoT = setInterval(() => { try { step(); } catch (e) {} }, 650);
  return id;

  // arcade games (window.__arcade, dev only): read the round from the game and make the right move, after a short
  // human pause, so the clip shows good play instead of misses
  function ARCADE(slug) {
    const slide = { path: [] };
    const slideNext = (g) => {
      const n = g.n, N = n * n, H = N - 1, cur = g.cells.join(',');
      if (n > 3) return null;
      if (slide.path.length && slide.path[0].key === cur) return slide.path.shift().pos;
      const goal = Array.from({ length: N }, (_, i) => i).join(',');
      if (cur === goal) return null;
      const prev = new Map([[cur, null]]), q = [g.cells.slice()];
      let qi = 0, found = null;
      while (qi < q.length) {
        const s = q[qi++], k = s.join(',');
        if (k === goal) { found = k; break; }
        const gp = s.indexOf(H), gr = Math.floor(gp / n), gc = gp % n;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const r = gr + dr, c = gc + dc;
          if (r < 0 || c < 0 || r >= n || c >= n) continue;
          const p = r * n + c, t = s.slice(); t[gp] = t[p]; t[p] = H;
          const tk = t.join(',');
          if (!prev.has(tk)) { prev.set(tk, [k, p]); q.push(t); }
        }
      }
      if (!found) return null;
      const steps = [];
      for (let k = found; prev.get(k); k = prev.get(k)[0]) steps.unshift({ key: prev.get(k)[0], pos: prev.get(k)[1] });
      slide.path = steps;
      return slide.path.length && slide.path[0].key === cur ? slide.path.shift().pos : null;
    };
    const mazeNext = (g) => {
      const N = g.rows * g.cols, from = g.here();
      const pass = (i, d) => {
        if (!(g.open[i] & (1 << d))) return false;
        const j = g.nb(i, d); if (j < 0) return false;
        const door = g.doorAt(i, j); return !(door && door.locked && !g.keys.includes(door.col));
      };
      const par = new Array(N).fill(-1), dir = new Array(N).fill(-1), seen = new Array(N).fill(false), order = [];
      seen[from] = true; const q = [from];
      while (q.length) {
        const i = q.shift(); order.push(i);
        for (let d = 0; d < 4; d++) { if (!pass(i, d)) continue; const j = g.nb(i, d); if (seen[j]) continue; seen[j] = true; par[j] = i; dir[j] = d; q.push(j); }
      }
      const want = new Set(g.items.filter((it) => !it.got).map((it) => it.cell));
      let target = order.find((i) => i !== from && want.has(i));
      if (target == null && seen[g.exit] && g.exit !== from) target = g.exit;
      if (target == null) return -1;
      let i = target; while (par[i] !== from) { i = par[i]; if (i < 0) return -1; }
      return dir[i];
    };
    const A = {
      'color-clash': (g) => { if (!g.waiting) return; const right = g.rule === 'ink' ? g.ink : g.word; const b = g.btns.find((b) => b.col.id === right.id); return b && (() => g.answer(b)); },
      'fish-watch': (g) => { if (g.phase !== 'pick') return; const f = g.fish.find((f) => f.target && f.state === 'swim'); return f && (() => g.onDown(f.x, f.y)); },
      'blink-change': (g) => { if (g.phase !== 'find' || g.phaseT < 1) return; const df = g.diffs.find((d) => !d.found); if (!df) return; const o = g.objs.find((v) => v.id === df.obj); const c = o && g.cells[o.cell]; return c && (() => g.onDown(c.x, c.y)); },
      'shadow-match': (g) => { if (!g.P || g.phase !== 'pick') return; const c = g.cards.find((c) => c.url === g.P.url && c.state === 'idle' && c.pop >= 0.6); return c && (() => g.choose(c)); },
      'bolt-beeps': (g) => g.phase === 'input' && g.idx < g.want.length ? () => g.press(g.want[g.idx]) : null,
      'grid-glow': (g) => { if (g.phase !== 'input') return; const i = g.inOrder ? g.targets[g.idx] : g.targets.find((i) => !g.found.has(i)); return i != null ? () => g.tap(i) : null; },
      'number-ninja': (g) => { if (g.phase !== 'play') return; const t = g.tiles.find((q) => !q.done && q.ord === g.idx); return t && (() => g.onDown(t.x, t.y)); },
      'who-said-it': (g) => g.phase === 'input' && g.idx < g.seq.length ? () => g.tap(g.seq[g.idx]) : null,
      'more-or-less': (g) => g.phase === 'answer' ? () => g.choose(g.answer) : null,
      'quick-hoot': (g) => g.phase === 'now' ? () => g.onDown(g.W / 2, g.sb.y + g.sb.h / 2) : null,
      'order-up': (g) => {
        if (g.phase !== 'build') return;
        const c = g.cakes[g.ci], B = g.built; let b;
        if (B.layers.length < c.layers.length) b = g.btns.find((b) => b.kind === 'f' && b.id === c.layers[B.layers.length]);
        else { const t = c.tops.find((t) => !B.tops.some((x) => x.t === t)); b = t && g.btns.find((b) => b.kind === 't' && b.id === t); }
        return b && (() => g.press(b));
      },
      'whats-missing': (g) => { if (g.phase !== 'pick') return; const o = g.opts.find((o) => o.state === 'idle' && g.stolen.includes(o.id) && !g.found.includes(o.id)); return o && (() => g.pick(o)); },
      'gloop-pipes': (g) => {
        if (g.phase !== 'play') return;
        let i = g.pipes.findIndex((p) => !p.locked && p.path && g.need(p) > 0);
        if (i < 0) i = g.pipes.findIndex((p) => !p.locked && g.need(p) > 0);
        return i >= 0 ? () => g.turn(i) : null;
      },
      'slide-ship': (g) => { if (g.phase !== 'play') return; const p = slideNext(g); return p != null ? () => g.tryMove(p) : null; },
      'maze-munch': (g) => { if (g.phase !== 'play' || g.queued >= 0) return; const d = mazeNext(g); return d >= 0 ? () => { g.queued = d; g.run = -1; } : null; },
    };
    if (!A[slug]) return null;
    const delay = { 'maze-munch': 0, 'quick-hoot': 180, 'slide-ship': 420, 'gloop-pipes': 480 }[slug] ?? 700;
    let since = null, cool = 0;
    window.__autoT = setInterval(() => { try {
      const g = window.__arcade; if (!g) return;
      const now = performance.now();
      if (g.paused || g.hud.status !== 'playing' || g.trans || g.locked) { since = null; return; }
      if (now < cool) return;
      const act = A[g.meta.slug](g);
      if (!act) { since = null; return; }
      if (since === null) { since = now; if (delay) return; }
      if (now - since < delay) return;
      act(); since = null; cool = now + 250;
    } catch (e) {} }, 120);
    return 'arcade:' + slug;
  }
}"""


def play(page, seconds, category):
    """play in the way each kind of game moves (never Space: several games pause on it), and carry on after a round"""
    end = time.time() + seconds
    side = "ArrowLeft"
    n = 0
    while time.time() < end:
        n += 1
        side = "ArrowRight" if side == "ArrowLeft" else "ArrowLeft"
        if category == "side":
            # side-view drivers: Right is the gas (Left is the brake); let go now and then over bumps
            page.keyboard.down("ArrowRight"); page.keyboard.down("d")
            time.sleep(0.6)
            if n % 5 == 0: page.keyboard.up("ArrowRight"); page.keyboard.up("d"); time.sleep(0.15)
        elif category == "racing":
            # gas pressed again each time (a racer drops held keys when the window loses focus); short steering taps,
            # mostly straight: stays on the road and keeps its speed
            page.keyboard.up("ArrowUp"); page.keyboard.down("ArrowUp")
            if n % 3 == 0: hold(page, side, 0.18)
            time.sleep(0.45)
        elif category == "runner":
            hold(page, side, 0.12)
            if n % 3 == 0: page.keyboard.press("ArrowUp")
            time.sleep(0.5)
        elif category == "adventure":
            hold(page, "ArrowUp", 0.5)
            if n % 2 == 0: hold(page, side, 0.15)
            if n % 3 == 0: page.keyboard.press("ArrowUp")
            time.sleep(0.2)
        elif category == "platform":
            # side-scrolling platformers: run right with fire held, jump now and then
            page.keyboard.down("ArrowRight"); page.keyboard.down("x")
            if n % 2 == 0: hold(page, "ArrowUp", 0.35)
            time.sleep(0.4)
        elif category == "bike":
            # bike obbies: W pedals; jump and fire through the game's own object (its Space also pauses the player)
            page.keyboard.down("w")
            try: page.evaluate("() => { const g = window.__obbybike; if (g) { g.setFire(true); if (Math.random() < 0.5) g.jump(); } }")
            except Exception: pass
            time.sleep(0.45)
        elif category == "shoot":
            hold(page, "w", 0.35)
            hold(page, "a" if side == "ArrowLeft" else "d", 0.18)
            for _ in range(4): tap(page, 0.06); time.sleep(0.1)
        else:  # boards and quizzes: the game's own buttons when it has them, else taps around the middle
            clicked = False
            try: clicked = page.evaluate(GAME_BUTTONS) if n % 2 == 0 else False
            except Exception: pass
            if not clicked: tap(page, 0.3)
            time.sleep(0.75)
        # story scenes and intros: skip them whenever a Skip button shows
        if n % 3 == 1:
            click_text(page, r"^\W*(skip|skip intro|skip story|skip cutscene)\W*$", prefer_big=False)
        # a round ended (a dialog covers the game, or it went back to its menu): carry on
        if n % 2 == 0 and covered_now(page):
            if click_text(page, AGAIN, prefer_big=True) or click_text(page, SKIP, prefer_big=False) or click_text(page, START) or tap_to_start(page):
                time.sleep(0.8)
    if category == "racing":
        page.keyboard.up("ArrowUp")
    if category == "side":
        page.keyboard.up("ArrowRight"); page.keyboard.up("d")
    if category == "platform":
        page.keyboard.up("ArrowRight"); page.keyboard.up("x")
    if category == "bike":
        page.keyboard.up("w")


def frames(video, fps=10):
    """the recording as small colour frames"""
    cmd = [FF, "-v", "error", "-i", video, "-vf", f"fps={fps},scale=160:90", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 90, 160, 3).astype(np.float32), fps


def best_window(video, skip_s, covered):
    """start of the best-looking CLIP_S seconds after skip_s with nothing covering the game"""
    f, fps = frames(video)
    if len(f) < fps * (CLIP_S + 1):
        return 0.0, 0.0
    skip_s = min(skip_s, len(f) / fps - CLIP_S - 0.2)
    gray = f.mean(axis=3)
    motion = np.concatenate([[0], np.abs(np.diff(gray, axis=0)).mean(axis=(1, 2))])
    rg = f[..., 0] - f[..., 1]; yb = 0.5 * (f[..., 0] + f[..., 1]) - f[..., 2]
    colour = np.sqrt(rg.std(axis=(1, 2)) ** 2 + yb.std(axis=(1, 2)) ** 2) + 0.3 * np.sqrt(rg.mean(axis=(1, 2)) ** 2 + yb.mean(axis=(1, 2)) ** 2)
    detail = np.abs(np.diff(gray, axis=2)).mean(axis=(1, 2))
    score = np.clip(motion, 0, 9) / 9 * 0.5 + np.clip(colour / 60, 0, 1) * 0.3 + np.clip(detail / 12, 0, 1) * 0.2
    score[gray.std(axis=(1, 2)) < 12] = -5           # flat frames: loading, fades
    for t in covered:                                   # a dialog or card on screen (with half a second around it)
        a, b = int((t - 0.5) * fps), int((t + 0.75) * fps)
        score[max(0, a):max(0, b)] = -5
    win = int(CLIP_S * fps)
    s0 = int(skip_s * fps)
    best, at = -1e9, s0
    for i in range(s0, max(s0 + 1, len(score) - win)):
        s = score[i:i + win].sum()
        if s > best:
            best, at = s, i
    return at / fps, best / win


def encode(video, start, dest, zoom=1.0):
    """the clip, 640x360; zoom > 1 crops into the middle (boards sit small in a wide frame)"""
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".tmp.mp4"
    cw, ch = int(W / zoom) // 2 * 2, int(H / zoom) // 2 * 2
    crop = f"crop={cw}:{ch}:{(W - cw) // 2}:{int((H - ch) * 0.55)}," if zoom > 1 else ""
    cmd = [FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", video, "-t", str(CLIP_S), "-an",
           "-vf", f"fps=30,{crop}scale={OUT_W}:{OUT_H}:flags=lanczos,format=yuv420p",
           "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26",
           "-movflags", "+faststart", tmp]
    subprocess.run(cmd, check=True)
    os.replace(tmp, dest)


def sheet(clip, dest):
    subprocess.run([FF, "-v", "error", "-y", "-i", clip, "-vf", f"fps={5 / CLIP_S},scale=256:144,tile=5x1", "-frames:v", "1", dest], check=True)


def record(browser, slug, category, workdir):
    kind = "action" if category in ACTION else "board"
    ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=1,
                              record_video_dir=workdir, record_video_size={"width": W, "height": H})
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    ctx.add_init_script(WATCH)
    page = ctx.new_page()
    t0 = time.time()
    page.goto(f"{BASE}/play?g={slug}", wait_until="domcontentloaded", timeout=240000)
    page.add_style_tag(content=HIDE_SHELL)
    started = None
    for _ in range(70):  # a dev server compiles a game on its first visit
        time.sleep(0.7)
        started = click_text(page, START)
        if started:
            break
        try:
            if page.evaluate("() => Object.keys(window).some((k) => /^__[a-z]+$/.test(k) && window[k] && typeof window[k].play === 'function' && (window[k].puzzle || window[k].game))"):
                break
        except Exception:
            pass
    t_start = time.time() - t0
    time.sleep(1.5)
    if started:  # some menus ask once more (pick a mode, then start)
        again = click_text(page, START)
        if again: started += f" > {again}"; time.sleep(1.2)
    for _ in range(3):
        if not (click_text(page, SKIP, prefer_big=False) or tap_to_start(page)):
            break
        time.sleep(0.6)
    # the game's own hint / solver plays, from a later stage, when it has a test hook
    auto = None
    try: auto = page.evaluate(AUTO_JS, STAGE)
    except Exception: pass
    t_play = time.time() - t0
    if auto:
        started = f"{started} / auto:{auto}"
        time.sleep(1.5)
        for _ in range(3):  # a new stage can bring a tip card
            if not click_text(page, SKIP, prefer_big=False): break
            time.sleep(0.6)
        end = time.time() + PLAY_S["board"]
        while time.time() < end:
            time.sleep(0.8)
            if covered_now(page):
                if not click_text(page, AGAIN, prefer_big=True) and not click_text(page, SKIP, prefer_big=False): tap_to_start(page)
    else:
        play(page, PLAY_S[kind], category)
    ovl = page.evaluate("window.__ovl || []")
    covered = [ms / 1000 - t0 for ms, on in ovl if on]
    video = page.video.path()
    ctx.close()
    return video, max(t_start + INTRO_S[kind], t_play + 2.0 if auto else 0), started, covered, ("board" if auto else kind)


def main():
    if "--cut" in sys.argv:
        video, at, slug = sys.argv[sys.argv.index("--cut") + 1:][:3]
        dest = os.path.join(ROOT, "public", "games", slug, "preview.mp4")
        encode(video, float(at), dest)
        print(f"  {slug}: clip from {float(at):.1f}s, {os.path.getsize(dest) // 1024} KB", flush=True)
        return
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    keep = None
    if "--keep" in sys.argv:
        keep = sys.argv[sys.argv.index("--keep") + 1]
        args = [a for a in args if a != keep]
        os.makedirs(keep, exist_ok=True)
    sheets = None
    if "--sheets" in sys.argv:
        sheets = sys.argv[sys.argv.index("--sheets") + 1]
        args = [a for a in args if a != sheets]
        os.makedirs(sheets, exist_ok=True)
    live = live_games()
    if args:
        slugs = args
    elif "--all" in sys.argv:
        slugs = list(live)
    else:
        slugs = [s for s in live if not os.path.exists(os.path.join(ROOT, "public", "games", s, "preview.mp4"))]
    print(f"recording {len(slugs)} games from {BASE}", flush=True)
    work = tempfile.mkdtemp(prefix="previews-")
    done = failed = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True,
                                    args=["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist",
                                          "--enable-gpu-rasterization", "--use-angle=d3d11", "--enable-unsafe-swiftshader"])
        for slug in slugs:
            try:
                cat = STYLE.get(slug, live.get(slug, ""))
                video, skip_s, started, covered, kind = record(browser, slug, cat, work)
                at, q = best_window(video, skip_s, covered)
                dest = os.path.join(ROOT, "public", "games", slug, "preview.mp4")
                encode(video, at, dest)
                if sheets: sheet(dest, os.path.join(sheets, f"{slug}.png"))
                if keep: shutil.move(video, os.path.join(keep, f"{slug}.webm"))
                else: os.remove(video)
                done += 1
                print(f"  {slug}: start '{started}', clip from {at:.1f}s, score {q:.2f}, {len(covered)} covered, {os.path.getsize(dest) // 1024} KB", flush=True)
            except Exception as e:  # keep going: one stuck game shouldn't stop the rest
                failed += 1
                print(f"  {slug}: FAILED {type(e).__name__}: {str(e)[:160]}", flush=True)
        browser.close()
    shutil.rmtree(work, ignore_errors=True)
    print(f"done: {done} clips, {failed} failed", flush=True)


if __name__ == "__main__":
    main()
