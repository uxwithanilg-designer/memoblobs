"""Record a gameplay clip for each game's card: public/games/<slug>/preview.mp4.

Game cards play this clip when you hover them on a computer, or when a phone stops scrolling on them
(src/components/ui/PreviewPlayer.tsx); the home page's hero plays it big. For each game the script opens the live
player in Chrome (Playwright with the installed Chrome: nothing to download), presses the start button, skips
tutorial cards and plays for half a minute or more in the way that kind of game is played (racing: gas and steering;
runners: dodge and jump; shooters: move and fire; boards: taps), pressing "Try again" / "Next" when a round ends.
The page is 1280x720; its own frames are captured (the CDP screencast, 960x540, on a thread of its own with each
frame's real time, so motion stays smooth — Playwright's built-in recorder drops about half the frames of a moving 3D
game). It notes every moment a dialog, a card or a miss ("Oops", "Crash", "Too much lost"...) covers the game, and
keeps the best-looking stretch of real play — after the intro, none of those, the most colour, detail and movement — as
a 640x360 silent H.264 MP4 at the game's own frame rate (every browser and Android/iOS app plays it).

    python scripts/art/record_previews.py                 # every live game that has no preview.mp4 yet
    python scripts/art/record_previews.py cube-clash ...  # just these games (made again even if they exist)
    python scripts/art/record_previews.py --all           # every live game, again
    --sheets <dir>   also write a contact sheet per clip there, to look over
    --keep <dir>     keep each raw recording there as <slug>.mp4
    python scripts/art/record_previews.py --cut <dir>/<slug>.mp4 <seconds> <slug>
                     make the clip again from a kept recording, starting at a moment you pick (when the chosen stretch
                     still shows a miss or a card: some games end a round every few seconds)

Needs: pip install playwright imageio-ffmpeg numpy; Chrome installed. Look at every clip before committing it; commit
the good ones (they go to R2 on push). Google Analytics requests are blocked, so recording doesn't count as plays.
"""
import asyncio, base64, json, os, random, re, shutil, socket, subprocess, sys, tempfile, threading, time
import numpy as np
import imageio_ffmpeg
from playwright.async_api import async_playwright
from playwright.sync_api import sync_playwright

BASE = os.environ.get("PREVIEW_BASE", "https://momoblobs.com")
ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
FF = imageio_ffmpeg.get_ffmpeg_exe()
W, H = 1280, 720          # page size
CAP_W, CAP_H = 960, 540   # captured frame size
OUT_W, OUT_H = 640, 360   # clip size
CLIP_S = 5.0              # clip length
ACTION = ("racing", "side", "runner", "adventure", "shoot", "platform", "bike")  # games that keep moving on their own
PLAY_S = {"action": 36, "board": 24}                     # how long to play
INTRO_S = {"action": 7.0, "board": 5.0}                  # after the start press, skip at least this much
# how a game is played when its category doesn't say it well enough
STYLE = {"peak-rover": "side", "tumble-truck": "side", "rumble-rally": "side", "bead-rush": "runner",
         "puddo-clayland": "platform", "obby-bike-blaster": "bike"}
RACERS = {"nitro-rush", "drift-kings", "moto-rush", "highway-heat"}  # the racing engine: its AI drives (dev)
STAGE = 24                                               # hook-driven games jump to this stage: a bigger, richer board

START = (r"^\W*(play now|play|start(?: [a-z']+){0,2}|deploy squad|deploy|quick race|race|smash|run|let'?s go|let'?s play|"
         r"go|drive|ride|fly|take off|climb|jump in|begin|tap to play|new game|continue)\W*$")
SKIP = r"^\W*(skip|skip intro|skip story|got it(\W+play)?|let'?s [a-z]+!?|ok(ay)?|close|start playing|play|tap to continue)\W*$"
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
  const miss = /^\W*(oops|whoops|ouch|crash(ed)?|wrecked|busted|too much lost|lost one|out of lives|game over|you lost|missed|wrong|time.s up|failed|knocked out)\b/i;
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
    // a miss shown in big letters: "Oops", "Crash!", "Too much lost", "Ouch", "Whoops", "Out of lives"...
    for (const el of document.querySelectorAll('div,span,p,h1,h2,h3,strong,b')) {
      if (el.children.length > 2) continue;
      const t = (el.textContent || '').trim();
      if (t.length > 40 || !miss.test(t)) continue;
      const r = el.getBoundingClientRect(), st = getComputedStyle(el);
      if (r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && +st.opacity > 0.3 && parseFloat(st.fontSize) >= 18) return true;
    }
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
  // Silkweb Spider Solitaire: a two-suit level, played by its own proven solution (so every move is a good one)
  if (window.__spider && typeof window.__spider.start === 'function') {
    window.__spider.start(201);
    setTimeout(() => { try { window.__spiderBoard && window.__spiderBoard.auto(520); } catch (e) {} }, 2500);
    return 'spider-solution';
  }
  // Neon Ace Hold'em: a six-handed Sit & Go; the Hard player takes your seat (a new one after every tournament)
  if (window.__holdem && typeof window.__holdem.sng === 'function') {
    window.__holdem.pace('normal');
    window.__holdem.setup({ seats: 4, level: 'easy', speed: 'turbo', limit: 'nl', room: 3 });
    if (window.__holdem.screen() !== 'table') window.__holdem.sng();
    window.__autoT = setInterval(() => { try {
      if (window.__holdem.screen() === 'result') window.__holdem.sng();
      if (window.__holdemTable) window.__holdemTable.auto(true);
    } catch (e) {} }, 700);
    return 'holdem-bot';
  }
  // Spades Night: a club table already dealt and bid; the Hard player takes your seat (again after every new match)
  if (window.__spades && typeof window.__spades.start === 'function') {
    window.__spades.speed('fast');
    if (window.__spades.screen() !== 'table') window.__spades.demo(14);
    window.__autoT = setInterval(() => { try {
      if (window.__spades.screen() === 'result') window.__spades.demo(14);
      if (window.__spadesTable) window.__spadesTable.auto(true);
    } catch (e) {} }, 700);
    return 'spades-bot';
  }
  // Gin Rummy Lounge: the Hard player takes your seat at a table (again after every new match)
  if (window.__gin && typeof window.__gin.start === 'function') {
    window.__gin.speed('normal');
    if (window.__gin.screen() !== 'table') window.__gin.start(Math.max(1, stage));
    window.__autoT = setInterval(() => { try {
      if (window.__gin.screen() === 'result') window.__gin.start(Math.max(1, stage));
      if (window.__ginTable) window.__ginTable.auto(true);
    } catch (e) {} }, 700);
    return 'gin-bot';
  }
  // games with a bot of their own: switch it on (again after every restart)
  // Mossblade: a combo stage in Mossy Woods; Pip runs it by himself, dash-slashing through lamps and enemies (he
  // can't die in the clip), stages roll on by themselves
  if (window.__moss && typeof window.__moss.start === 'function') {
    try { window.__moss.autopilot(true); window.__moss.start(4); } catch (e) {}
    window.__autoT = setInterval(() => { try { window.__moss.autopilot(true); } catch (e) {} }, 300);
    return 'moss-autopilot';
  }
  // Ashkeep: The Chase in the Gaol Cells; the hooded Gaoler comes down the torchlit halls and the autopilot runs past
  // the spike floors for the Great Gate in first person, lantern in hand (it can't be caught in the clip), stages roll on
  if (window.__ashkeep && typeof window.__ashkeep.start === 'function') {
    // into the game screen first (its ENTER would start the saved stage), then jump to a chase stage
    const enter = [...document.querySelectorAll('button')].find((x) => /ENTER|CONTINUE/.test(x.textContent || ''));
    if (enter) enter.click();
    setTimeout(() => { try { window.__ashkeep.autopilot(true); window.__ashkeep.start(26); window.__ashkeep.autopilot(true); } catch (e) {} }, 500);
    window.__autoT = setInterval(() => { try { window.__ashkeep.autopilot(true); } catch (e) {} }, 300);
    return 'ashkeep-autopilot';
  }
  // Flarepoint Heroes: a Team Clash in Sunfort Mesa, in first person; the autopilot runs, aims and fires for your hero
  // (gun, crosshair, hit markers, takedowns), the match plays on by itself
  if (window.__flarepoint && typeof window.__flarepoint.start === 'function') {
    // into the game screen first (its PLAY would start the saved stage), then jump to a team clash
    const play = [...document.querySelectorAll('button')].find((x) => /PLAY|CONTINUE/.test(x.textContent || ''));
    if (play) play.click();
    setTimeout(() => { try { window.__flarepoint.autopilot(true, 0.85); window.__flarepoint.start(13); window.__flarepoint.autopilot(true, 0.85); } catch (e) {} }, 500);
    window.__autoT = setInterval(() => { try { if (!window.__flarepoint.isAuto) window.__flarepoint.autopilot(true, 0.85); } catch (e) {} }, 300);
    return 'flarepoint-autopilot';
  }
  // Hushwater: a chase across the Lane Natatorium in first person; the autopilot runs and jumps tile to tile (sprint,
  // glowstick, hands) with the Murk's fin cutting the water behind, stages roll on by themselves
  if (window.__hushwater && typeof window.__hushwater.start === 'function') {
    const play = [...document.querySelectorAll('button')].find((x) => /PLAY|CONTINUE/.test(x.textContent || ''));
    if (play) play.click();
    setTimeout(() => { try { window.__hushwater.autopilot(true); window.__hushwater.start(104); window.__hushwater.autopilot(true); } catch (e) {} }, 500);
    window.__autoT = setInterval(() => { try { if (!window.__hushwater.isAuto) window.__hushwater.autopilot(true); } catch (e) {} }, 300);
    return 'hushwater-autopilot';
  }
  // Coilfeast: an arena match on the Biryani Bazaar table; your snake plays it on its own autopilot (it can't lose its
  // hearts in the clip) among a dozen rivals, long enough to curl round them and cut them off
  if (window.__coil && typeof window.__coil.start === 'function') {
    const play = [...document.querySelectorAll('button')].find((x) => /PLAY|CONTINUE/.test(x.textContent || ''));
    if (play) play.click();
    setTimeout(() => { try { const g = window.__coil; g.start(163); g.autopilot(true); g.world.player.len = 60; } catch (e) {} }, 500);
    window.__autoT = setInterval(() => { try { const g = window.__coil; g.autopilot(true); g.world.immortal = true; } catch (e) {} }, 300);
    return 'coilfeast-autopilot';
  }
  // Blockbound: a Sky Race in Meadow Skies; Kubo runs and jumps the floating block course against three rivals on
  // its own autopilot (it can't run out of hearts in the clip), and the next stage starts by itself
  if (window.__blockbound && typeof window.__blockbound.start === 'function') {
    // into the game screen first (its PLAY would start the saved stage), then jump to a race
    const play = [...document.querySelectorAll('button')].find((x) => /PLAY|CONTINUE/.test(x.textContent || ''));
    if (play) play.click();
    setTimeout(() => { try { window.__blockbound.autopilot(true); window.__blockbound.start(33); window.__blockbound.autopilot(true); } catch (e) {} }, 500);
    window.__autoT = setInterval(() => { try { window.__blockbound.autopilot(true); } catch (e) {} }, 300);
    return 'blockbound-autopilot';
  }
  // Afterhum: The Chase in the Yellow Halls; the Faceless comes down the hall under the humming tubes and the
  // autopilot runs for the green EXIT door in first person (it can't be caught in the clip), stages roll on by themselves
  if (window.__afterhum && typeof window.__afterhum.start === 'function') {
    // into the game screen first (its ENTER would start the saved stage), then jump to a chase stage
    const enter = [...document.querySelectorAll('button')].find((x) => /ENTER|CONTINUE/.test(x.textContent || ''));
    if (enter) enter.click();
    setTimeout(() => { try { window.__afterhum.autopilot(true); window.__afterhum.start(10); window.__afterhum.autopilot(true); } catch (e) {} }, 500);
    window.__autoT = setInterval(() => { try { window.__afterhum.autopilot(true); } catch (e) {} }, 300);
    return 'afterhum-autopilot';
  }
  // Lanternlost: The Chase in the Yellow Halls; the Hummer comes out of the dark and the autopilot runs the arrows to
  // the lift with it right behind (it can't be caught in the clip), stages roll on by themselves
  if (window.__hollow && typeof window.__hollow.start === 'function') {
    // into the game screen first (its ENTER would start the saved floor), then jump to a chase floor
    const enter = [...document.querySelectorAll('button')].find((x) => /ENTER|CONTINUE/.test(x.textContent || ''));
    if (enter) enter.click();
    setTimeout(() => { try { window.__hollow.autopilot(true); window.__hollow.start(10); window.__hollow.autopilot(true); } catch (e) {} }, 500);
    window.__autoT = setInterval(() => { try { window.__hollow.autopilot(true); } catch (e) {} }, 300);
    return 'hollow-autopilot';
  }
  if (window.__lantern && typeof window.__lantern.start === 'function') {
    try { window.__lantern.viewZoom = 1.75; window.__lantern.autopilot(true); window.__lantern.start(16); window.__lantern.autopilot(true); } catch (e) {}
    window.__autoT = setInterval(() => { try { window.__lantern.autopilot(true); } catch (e) {} }, 300);
    return 'lantern-autopilot';
  }
  // Gloamwick Manor: The Chase in the Grand Foyer; the Gloam comes out of the dark and the autopilot runs for the
  // way out in first person, slamming doors behind it (it can't be caught in the clip), stages roll on by themselves
  if (window.__gloam && typeof window.__gloam.start === 'function') {
    try { window.__gloam.autopilot(true); window.__gloam.start(10); window.__gloam.autopilot(true); } catch (e) {}
    window.__autoT = setInterval(() => { try { window.__gloam.autopilot(true); } catch (e) {} }, 300);
    return 'gloam-autopilot';
  }
  // Skydart: a Sky Race through Redrock Canyon (rival paper planes, wind streams, rings, rock pillars); the autopilot
  // flies the safe line and boosts (it can't crumple in the clip), stages roll on by themselves
  if (window.__skydart && typeof window.__skydart.start === 'function') {
    try { window.__skydart.autopilot(true); window.__skydart.start(56); } catch (e) {}
    window.__autoT = setInterval(() => { try { window.__skydart.autopilot(true); } catch (e) {} }, 300);
    return 'skydart-autopilot';
  }
  // Rustbowl Derby: a Last Car Standing in a dusty Ghost Town bowl (nine derby cars, tyre walls, the crowd); the autopilot rams,
  // boosts and T-bones (it can't be wrecked in the clip), rivals are kept close so the big hits come early
  if (window.__rustbowl && typeof window.__rustbowl.start === 'function') {
    try { window.__rustbowl.autopilot(true); window.__rustbowl.start(612); } catch (e) {}
    window.__autoT = setInterval(() => { try { const s = window.__rustbowl; s.autopilot(true); } catch (e) {} }, 300);
    return 'rustbowl-autopilot';
  }
  // Pulsewing GP: a Grand Prix at the Volcano Rim (six hover-jets, lava, boost arches, a wall ride); the autopilot flies,
  // slipstreams, boosts and rolls (it can't crash out in the clip) with the pack kept close, stages roll on by themselves
  if (window.__pulsewing && typeof window.__pulsewing.start === 'function') {
    try { window.__pulsewing.autopilot(true); window.__pulsewing.start(13); } catch (e) {}
    // keep the pack around you for the clip: riders far behind drift up, riders far ahead ease back
    window.__autoT = setInterval(() => { try { const s = window.__pulsewing; s.autopilot(true); const R = s.race, m = R.me;
      if (s.phase === 'play') for (const r of R.riders) { if (r.me || r.out || r.done) continue; if (r.s < m.s - 18) r.s += 3.5; else if (r.s > m.s + 45) r.s -= 3; } } catch (e) {} }, 300);
    return 'pulsewing-autopilot';
  }
  // Codefall Racer: a Delete Run in the Codefall Rain (eight light bikes, falling code, boost pads); the autopilot
  // rides, drafts, boosts and OVERCLOCKs (it can't crash out in the clip), stages roll on by themselves
  if (window.__codefall && typeof window.__codefall.start === 'function') {
    try { window.__codefall.autopilot(true); window.__codefall.start(26); } catch (e) {}
    window.__autoT = setInterval(() => { try { window.__codefall.autopilot(true); } catch (e) {} }, 300);
    return 'codefall-autopilot';
  }
  // Orbit Up: a planet field in the Candy Nebula, ten sectors in (the planet is already a big ringed world); the
  // autopilot steers, swallows the green-tag planets and dodges the red ones (it can't fall off in the clip)
  if (window.__orbit && typeof window.__orbit.start === 'function') {
    try { window.__orbit.autopilot(true); window.__orbit.start(stage, { stage, sector: 10, level: 0, gulps: 0, dust: 0, comets: 0, bumps: 0 }); } catch (e) {}
    window.__autoT = setInterval(() => { try { window.__orbit.autopilot(true); } catch (e) {} }, 300);
    return 'orbit-autopilot';
  }
  // Honk Out 3D: the Mega Jam on Beach Boulevard (one big packed lot); the autopilot taps the cars out, the bays fill
  // and passengers hop in, stages roll on by themselves
  if (window.__honk && typeof window.__honk.start === 'function') {
    try { window.__honk.autopilot(true); window.__honk.start(125); } catch (e) {}
    window.__autoT = setInterval(() => { try { window.__honk.autopilot(true); } catch (e) {} }, 300);
    return 'honk-autopilot';
  }
  // Chomp Reef 3D: a feast stage in the Coral Garden; the player's fish eats its way round (it can't be eaten in
  // the clip), stages roll on by themselves
  if (window.__reef && typeof window.__reef.start === 'function') {
    try { window.__reef.autopilot(true); window.__reef.start(62); } catch (e) {}
    window.__autoT = setInterval(() => { try { const x = window.__reef; x.autopilot(true); x.world.immortal = true; } catch (e) {} }, 300);
    return 'reef-autopilot';
  }
  // Burrow Worms: a sky-snatch stage in Candy Crust; the player's worm digs itself up and leaps out of the ground after
  // the critters (it can't crash in the clip), stages roll on by themselves
  if (window.__burrow && typeof window.__burrow.start === 'function') {
    try { window.__burrow.autopilot(true); window.__burrow.start(107); } catch (e) {}
    window.__autoT = setInterval(() => { try { const x = window.__burrow; x.autopilot(true); x.world.immortal = true; } catch (e) {} }, 300);
    return 'burrow-autopilot';
  }
  // Pixel Snake Saga: a busy stage in Candy Kingdom; the player's snake flies itself after the stage goal and rivals
  // crash into it (it can't crash in the clip), stages roll on by themselves
  if (window.__saga && typeof window.__saga.start === 'function') {
    try { window.__saga.autopilot(true); window.__saga.start(363); } catch (e) {}
    window.__autoT = setInterval(() => { try { const x = window.__saga; x.autopilot(true); x.world.immortal = true; } catch (e) {} }, 300);
    return 'saga-autopilot';
  }
  if (window.__vine && typeof window.__vine.setAutopilot === 'function') {
    const on = () => { const v = window.__vine; if (v && !v.auto) v.setAutopilot(true); };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 500);
    return 'vine-bot';
  }
  // Jetstorm Squadron: its own autopilot flies the dogfight (a sweep with the sky full of the Armada); a card clip
  // shows a clean fight, so the jet doesn't get shot down
  if (window.__jet) {
    const g = window.__jet;
    // over the blue-green archipelago, loaded quietly (no banners, no streak toasts over the clip)
    try { const ev = g.opts.onEvent; g.opts.onEvent = (e) => { if (e.k !== 'kill' && e.k !== 'stage' && e.k !== 'phase') ev(e); }; g.load(205, 0, 'attract'); g.cine = null; g.mode = 'play'; } catch (e) {}
    const on = () => { const x = window.__jet; if (!x) return; x.autopilot = true; x.p.hp = x.p.max; x.lives = 3; };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 300);
    return 'act:jet';
  }
  // Runaway Toy Express: its own autopilot runs the roofs (from a canyon leg: rock walls, arches, falling rocks); a
  // card clip shows a clean run, so bumps don't count
  if (window.__express) {
    const g = window.__express;
    try {
      // loaded quietly (no "started!" banners over the clip), straight into the run
      g.load(3, 0, 'attract');
      let i = g.plan.legs.findIndex((l) => l.set === 'canyon'); if (i < 0) i = g.plan.legs.findIndex((l) => l.set === 'bridge');
      g.load(3, Math.max(0, i), 'attract');
      g.cine = null; g.mode = 'play'; g.skipTo(g.leg.end * 0.12);
    } catch (e) {}
    const on = () => { const x = window.__express; if (!x) return; x.autopilot = true; x.hit = () => {}; };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 400);
    return 'act:express';
  }
  // action games keep their game object on window: a bot plays them for real (aim at the nearest enemy, turn to it,
  // fire when lined up, close in and strafe; a rider that follows the track and jumps the gaps), so the clip shows action
  const ACT = (() => {
    const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const shooter = (name, A) => {
      let tgt = null, pickT = 0, t = 0, jumpT = 2, wander = 1;
      window.__autoT = setInterval(() => { try {
        const g = A.game(); if (!g) return;
        t += 0.05;
        if (!A.playing(g)) { A.fire(g, false); A.move(g, 0, 0); return; }
        if (A.setup) A.setup(g);
        const me = A.me(g);
        if (me.maxHp) me.hp = me.maxHp; // a clip of a good run: the hero doesn't go down
        if (!tgt || !A.alive(tgt) || (pickT -= 0.05) <= 0) {
          let best = null, bd = 45;
          for (const e of A.targets(g)) { if (!A.alive(e)) continue; const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < bd) { bd = d; best = e; } }
          tgt = best; pickT = 1.5;
        }
        let fwd = 0, side = Math.sin(t * 0.8) * 0.55, fire = false;
        if (tgt) {
          const dx = tgt.x - me.x, dz = tgt.z - me.z, d = Math.hypot(dx, dz);
          const dy = ang(Math.atan2(dx, dz) - g.camYaw);
          g.camYaw += dy * 0.22;
          const pitch = Math.atan2(tgt.y + (A.th ?? 0.8) - (me.y + (A.eye ?? 1.2)), Math.max(1, d));
          g.camPitch += (Math.max(-0.7, Math.min(0.6, pitch)) - g.camPitch) * 0.25;
          fire = Math.abs(dy) < 0.3 && d < 32;
          fwd = d > 11 ? 0.8 : d < 5 ? -0.5 : 0.2;
        } else {
          // nothing in sight: walk on, look around and shoot what's ahead now and then (blocks crumble)
          g.camYaw += 0.012 * wander; if (Math.random() < 0.004) wander = -wander;
          g.camPitch += (-0.12 - g.camPitch) * 0.1;
          fwd = 0.75; fire = (t % 3) < 0.9;
        }
        if (A.safe && !A.safe(g, me, fwd, side)) { fwd = Math.min(fwd, 0); side = 0; g.camYaw += 0.06; }
        A.move(g, side, fwd); A.fire(g, fire);
        if ((jumpT -= 0.05) <= 0) { jumpT = 2.5 + Math.random() * 2; if (A.jump) A.jump(g); }
      } catch (e) {} }, 50);
      return 'act:' + name;
    };
    if (window.__blockstorm) return shooter('blockstorm', {
      game: () => window.__blockstorm, playing: (g) => g.mode === 'play', me: (g) => g.p, targets: (g) => g.enemies, alive: (e) => e.alive,
      fire: (g, on) => g.setFire(on), move: (g, x, y) => g.setMove(x, y), jump: (g) => { g.wantJump = true; }, th: 0.7, eye: 1.0,
    });
    if (window.__cubeclash) return shooter('cubeclash', {
      game: () => window.__cubeclash, playing: (g) => g.phase === 'play', me: (g) => g.p,
      targets: (g) => [...g.rivals.filter((r) => r.team !== 0 && !r.out), ...g.mobs], alive: (e) => e.alive,
      fire: (g, on) => g.setFire(on), move: (g, x, y) => g.setMove(x, y),
      jump: (g) => { g.setJump(true); setTimeout(() => { try { g.setJump(false); } catch (e) {} }, 120); },
      // never step toward the void: ground must be there, at about this height
      safe: (g, me, fwd, side) => {
        if (!fwd && !side) return true;
        const y = g.camYaw, ax = me.x + (Math.sin(y) * fwd - Math.cos(y) * side) * 1.8, az = me.z + (Math.cos(y) * fwd + Math.sin(y) * side) * 1.8;
        const top = g.map.vox.top(ax, az);
        return top > 0 && top >= me.y - 2.5;
      },
    });
    // Crumble Crew: the heist itself — walk at the loot with the mallet swinging, smashing through the walls on the way;
    // a robot that comes close gets the mallet too
    if (window.__crumble) {
      let lx = 0, lz = 0, stuck = 0, side = 1, goal = 0;
      window.__autoT = setInterval(() => { try {
        const g = window.__crumble;
        if (!g || g.mode !== 'play') { if (g) { g.setUse(false); g.setMove(0, 0); } return; }
        if (g.tool !== 'hammer' && g.bar().includes('hammer')) g.setTool('hammer', true);
        if (g.firstPerson) g.toggleView(); // see the crook swing
        const me = g.player, L = g.layout;
        me.hp = me.maxHp; // a clip of a good run: the crook doesn't go down
        let tx, tz;
        const bot = g.bots.find((b) => b.alive && !(b.spawnT > 0) && Math.hypot(b.x - me.x, b.z - me.z) < 4.5);
        if (bot) { tx = bot.x; tz = bot.z; }
        else {
          const spots = [...(L.loot || []), ...(L.vaults || [])];
          if (!spots.length) return;
          let s = spots[goal % spots.length];
          if (Math.hypot(s.x - me.x, s.z - me.z) < 1.6) { goal++; s = spots[goal % spots.length]; }
          tx = s.x; tz = s.z;
        }
        g.camYaw += ang(Math.atan2(tx - me.x, tz - me.z) - g.camYaw) * 0.18;
        g.camPitch += (-0.08 - g.camPitch) * 0.2;
        const moved = Math.hypot(me.x - lx, me.z - lz); lx = me.x; lz = me.z;
        stuck = moved < 0.02 ? stuck + 0.05 : 0;
        if (stuck > 3) { stuck = 0; side = -side; }
        g.setMove(stuck > 2 ? side * 0.8 : 0, 1);
        g.setUse(true);
      } catch (e) {} }, 50);
      return 'act:crumble';
    }
    if (window.__obbybike) {
      const out = { y: 0, p: null };
      window.__autoT = setInterval(() => { try {
        const g = window.__obbybike;
        if (!g || g.mode !== 'play') { if (g) { g.setFire(false); g.setStick(0, 0); } return; }
        const b = g.bike, cw = g.cw;
        const has = (a, d) => { const yw = b.yaw + a; cw.ground(b.x + Math.sin(yw) * d, b.z + Math.cos(yw) * d, b.y + 1.6, out); return out.y > b.y - 3.5; };
        // the heading with the most track ahead (near track counts double), a little bias to going straight
        let best = 0, bestS = -1e9;
        for (let a = -1.0; a <= 1.0001; a += 0.125) {
          let sc = 0;
          for (let d = 1.5; d <= 10.5; d += 1.5) if (has(a, d)) sc += d <= 4.5 ? 2 : 1;
          sc -= Math.abs(a) * 1.2;
          if (sc > bestS) { bestS = sc; best = a; }
        }
        g.setStick(Math.max(-1, Math.min(1, -best * 2.4)), 1);
        // a gap right ahead with track after it: jump
        if (b.onGround && !(has(best, 1.2) && has(best, 2.4)) && (has(best, 4) || has(best, 5.5) || has(best, 7))) g.jump();
        g.setFire(true);
      } catch (e) {} }, 40);
      return 'act:obby';
    }
    // Blade Harvest: open a stage, press start, and let the game's own slicing bot play (it cuts the produce in
    // combos and swipes around the thorn bombs); a stage clear or a new stage's card: start the next one too
    if (window.__harvest) {
      try { window.__harvest.start(stage); } catch (e) {}
      window.__autoT = setInterval(() => { try {
        const g = window.__harvest;
        const cb = [...document.querySelectorAll('button')].find((b) => /^\W*(got it|let.?s slice|level \d+( in \d+)?)\W*$/i.test((b.innerText || '').trim().split('\n')[0]));
        g.bot(true);
        if (cb) { cb.click(); return; }
        if (g.phase && g.phase() === 'ready' && g.def()) g.go();
      } catch (e) {} }, 400);
      return 'act:harvest';
    }
    // Treasure Smash: a real dig on a bright, rich stage — scan for the hoard, walk to the nearest piece hidden in a wall,
    // a crate or a pot and smash it out with the hammer (a far one gets a stick of dynamite); guardians that come close
    // get the guns or the hammer
    if (window.__trove) {
      const CLIP_STAGE = 64;
      const SHOW = { wall: 1, box: 1, safe: 1, nature: 1 };
      const st = { loaded: false, placed: false, tgt: -1, tgtT: 0, lx: 0, lz: 0, stuck: 0, side: 1, scanT: 2.5, bombT: 4, bombing: 0, back: 0, introT: 0, bad: new Set() };
      window.__autoT = setInterval(() => { try {
        const g = window.__trove; if (!g) return;
        if (!st.loaded) { if (g.mode === 'attract') return; st.loaded = true; if (g.stage !== CLIP_STAGE) { g.load(CLIP_STAGE, 'intro'); return; } }
        if (g.mode === 'intro') { if ((st.introT += 0.05) > 2.2) g.skipIntro(); return; }
        if (g.mode !== 'play') { g.setUse(false); g.setMove(0, 0); return; }
        const p = g.p, S = g.site, V = S.vox, N = S.size, T = S.treasures;
        // a desktop player has the mouse locked to the game: no "click to aim" hint under the crosshair
        if (!Object.getOwnPropertyDescriptor(g, 'pointerLocked')) Object.defineProperty(g, 'pointerLocked', { get: () => true, configurable: true });
        p.hp = p.maxHp; // a clip of a good run: the hunter doesn't go down, and the kit stays stocked
        for (const k in g.ammo) if (g.ammo[k] < 30) g.ammo[k] = 60;
        if ((g.bombs.dynamite || 0) < 2) g.bombs.dynamite = 2;
        // the camera ray runs through a point just right of the shoulder: turn it to run through (x, y, z)
        const aim = (x, y, z, k) => {
          let yaw = g.camYaw, px = p.x, pz = p.z;
          for (let i = 0; i < 3; i++) { px = p.x - Math.cos(yaw) * 0.85; pz = p.z + Math.sin(yaw) * 0.85; yaw = Math.atan2(x - px, z - pz); }
          const pitch = Math.max(-1.2, Math.min(0.7, Math.atan2(y - (p.y + 1.8), Math.hypot(x - px, z - pz))));
          g.camYaw += ang(yaw - g.camYaw) * k; g.camPitch += (pitch - g.camPitch) * k;
          return Math.abs(ang(yaw - g.camYaw)) + Math.abs(pitch - g.camPitch);
        };
        // the dig picks up where the hoard is thickest: a few steps from the richest cluster of pieces hidden in crates,
        // pots and walls (a real spot of this stage, so the clip isn't the walk out of camp)
        if (!st.placed) {
          st.placed = true;
          const cand = T.filter((t) => { const gh = S.ground[t.z * N + t.x]; return (t.hide === 'box' || t.hide === 'wall') && t.y - gh <= 2 && t.y >= gh - 1 && g.blockDmg(V.get(t.x, t.y, t.z), 'hammer') > 0; });
          let hub = null, hn = 0;
          for (const a of cand) { const n = cand.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 9).length; if (n > hn) { hn = n; hub = a; } }
          if (hub) for (let k = 0; k < 16; k++) {
            const a = k * 2.4, x = Math.floor(hub.x + Math.sin(a) * 4.5), z = Math.floor(hub.z + Math.cos(a) * 4.5);
            if (x < 3 || z < 3 || x > N - 4 || z > N - 4) continue;
            const gh = S.ground[z * N + x];
            if (!V.get(x, gh - 1, z) || V.get(x, gh, z) || V.get(x, gh + 1, z) || V.get(x, gh + 2, z)) continue;
            p.x = x + 0.5; p.z = z + 0.5; p.y = gh + 0.01; p.vx = p.vy = p.vz = 0;
            g.camYaw = Math.atan2(hub.x - x, hub.z - z); st.lx = p.x; st.lz = p.z;
            break;
          }
          return;
        }
        const moved = Math.hypot(p.x - st.lx, p.z - st.lz); st.lx = p.x; st.lz = p.z;
        if ((st.scanT -= 0.05) <= 0) { st.scanT = 10; g.scan(); }
        // a guardian close by: guns at range, the hammer up close
        let foe = null, fd = 10;
        for (const e of g.guards) { if (!e.alive || e.rise < 1 || Math.abs(e.y - p.y) > 4) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < fd) { fd = d; foe = e; } }
        if (foe) {
          const tools = g.toolsNow();
          g.setTool(fd < 2.4 ? 'hammer' : tools.includes('shotgun') && fd < 6 ? 'shotgun' : tools.includes('smg') ? 'smg' : 'pistol');
          const err = aim(foe.x, foe.y + (foe.h || 1) * 0.55, foe.z, 0.3);
          g.setMove(0, fd < 1.6 ? -0.6 : 0); g.setSprint(false);
          g.setUse(err < 0.22);
          return;
        }
        // the treasure to dig out next: the nearest one in a crate, a barrel or a pot, or in a wall or a tree with a face
        // to the open air, at about ground height, that the hammer breaks and with at most a wall in the way (nothing deep
        // inside a pyramid or a fort); one that takes too long is left for later
        if (st.tgt < 0 || T[st.tgt].found || (st.tgtT += 0.05) > 18) {
          if (st.tgt >= 0 && !T[st.tgt].found) st.bad.add(st.tgt);
          const open = (t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !V.get(t.x + dx, t.y, t.z + dz) && !V.get(t.x + dx, t.y + 1, t.z + dz));
          const walls = (t) => {
            const dx = t.x + 0.5 - p.x, dz = t.z + 0.5 - p.z, L = Math.hypot(dx, dz);
            let n = 0;
            for (let s = 1; s < L - 1.2; s += 0.5) {
              const x = Math.floor(p.x + dx / L * s), z = Math.floor(p.z + dz / L * s), gh = S.ground[z * N + x];
              if (V.get(x, gh, z) && V.get(x, gh + 1, z)) n++;
            }
            return n;
          };
          let best = -1, bd = 1e9;
          T.forEach((t, i) => {
            if (t.found || st.bad.has(i) || !SHOW[t.hide]) return;
            const gh = S.ground[t.z * N + t.x];
            if (t.y - gh > 2 || t.y < gh - 1 || !(g.blockDmg(V.get(t.x, t.y, t.z), 'hammer') > 0)) return;
            if (t.hide !== 'box' && !open(t)) return;
            const d = Math.hypot(t.x + 0.5 - p.x, t.z + 0.5 - p.z);
            if (d > 45) return;
            const w = walls(t);
            if (w > 4) return;
            const sc = d + w * 3 + Math.abs(t.y - p.y) * 2 - (t.hide === 'box' ? 5 : 0);
            if (sc < bd) { bd = sc; best = i; }
          });
          st.tgt = best; st.tgtT = 0;
        }
        if (st.tgt < 0) { g.setUse(false); g.setMove(0, 0.7); g.camYaw += 0.01; return; }
        const t = T[st.tgt], cx = t.x + 0.5, cy = t.y + 0.5, cz = t.z + 0.5;
        const dh = Math.hypot(cx - p.x, cz - p.z), dd = Math.hypot(cx - p.x, cy - p.y - 1, cz - p.z);
        // back off from a lit stick of dynamite
        if (st.back > 0) { st.back -= 0.05; g.setUse(false); g.setMove(0, -1); return; }
        if (st.bombing > 0) {
          st.bombing -= 0.05;
          const err = aim(cx, cy - 1.2, cz, 0.3);
          g.setMove(0, 0); g.setUse(false);
          if (err < 0.1) { g.throwBomb(); st.bombing = 0; st.back = 1.2; st.bombT = 9; }
          return;
        }
        // now and then a stick of dynamite at a piece a few steps off: the blast digs it out
        if ((st.bombT -= 0.05) <= 0 && dh > 3.5 && dh < 9) { st.bombing = 1.5; st.bombT = 9; return; }
        g.setTool('hammer');
        if (dd < 2.9) {
          // in reach: face the block it hides in and smash (a step back first when it's right underfoot)
          const err = aim(cx, cy, cz, 0.35);
          g.setMove(0, dh < 1.4 && cy < p.y + 1.2 ? -0.7 : 0); g.setSprint(false);
          g.setUse(err < 0.2);
          return;
        }
        // walk to it, swinging at whatever is in the way
        g.camYaw += ang(Math.atan2(cx - p.x, cz - p.z) - g.camYaw) * 0.15;
        g.camPitch += (-0.14 - g.camPitch) * 0.15;
        st.stuck = moved < 0.03 ? st.stuck + 0.05 : Math.max(0, st.stuck - 0.1);
        if (st.stuck > 1.2 && st.stuck < 1.26) g.jump();
        if (st.stuck > 2.6) { st.side = -st.side; st.stuck = 0.6; }
        g.setMove(st.stuck > 1.6 ? st.side : 0, 1); g.setSprint(dh > 8);
        g.setUse(st.stuck > 0.4 && g.cursor.visible);
      } catch (e) {} }, 50);
      return 'act:trove';
    }
    // Blockfire Raiders: a real fight on a bright Greenwood raid — Brick (the minigun raider, upgraded the way a player
    // who's been at it a while has him) starts in an open yard in the first zone (the walk to it is skipped and the ruins
    // there are cleared, so walls don't block the camera); when the waves climb out of the ground he locks on to the
    // monster most in front, turns to it smoothly and mows it down, strafes, and lobs grenades and the frag volley into
    // packs further off; perk cards are picked as they come
    if (window.__raid) {
      const CLIP_STAGE = 43;
      const st = { loaded: false, introT: 0, side: 1, sideT: 0, nadeT: 3, yard: null, tgt: null };
      // the recording hides the desktop key line under the slot bar
      { const css = document.createElement('style'); css.textContent = '.rd-keys{display:none!important}'; document.head.appendChild(css); }
      const yard = (g) => {
        const Z = g.map.zones[0], V = g.map.vox, cx = Math.floor(Z.cx), cz = Math.floor(Z.cz);
        const rx = Math.min(12, Math.floor((Z.x1 - Z.x0) / 2) - 2), rz = Math.min(12, Math.floor((Z.z1 - Z.z0) / 2) - 2);
        const h = V.top(cx, cz);
        for (let z = cz - rz; z <= cz + rz; z++) for (let x = cx - rx; x <= cx + rx; x++) {
          if (V.get(x, 1, z) === 41) continue;
          let keep = false; for (let y = h - 1; y < h + 14; y++) { const id = V.get(x, y, z); if (id >= 37) keep = true; }
          if (keep) continue;
          for (let y = h; y < V.Y; y++) V.set(x, y, z, 0);
          for (let y = 1; y < h; y++) if (!V.get(x, y, z)) V.set(x, y, z, 3);
          V.set(x, h - 1, z, (x * 7 + z * 3) % 11 === 0 ? 8 : 2);
        }
        return { x: cx + 0.5, z: cz + 0.5, y: h, r: Math.min(rx, rz) - 3 };
      };
      window.__autoT = setInterval(() => { try {
        const g = window.__raid; if (!g) return;
        if (!st.loaded) { if (g.mode === 'attract') return; st.loaded = true; if (g.stage !== CLIP_STAGE) { g.load(CLIP_STAGE, 'intro'); return; } }
        if (g.mode === 'intro') { if ((st.introT += 0.05) > 1.2) g.skipIntro(); return; }
        if (g.cards && g.cards.length) { g.pickCard(0); return; }
        if (g.mode !== 'play') { g.setFire(false); g.setMove(0, 0); return; }
        if (!Object.getOwnPropertyDescriptor(g, 'pointerLocked')) Object.defineProperty(g, 'pointerLocked', { get: () => true, configurable: true });
        const p = g.p;
        p.hp = p.maxHp; // a clip of a good run: the raider doesn't go down
        if (g.grenades < 2) g.grenades = 3;
        if (!st.yard) { g.setHero('brick'); g.setLevels({ hp: 10, dmg: 10, crit: 8, cd: 8, grenades: 5, magnet: 5 }); st.yard = yard(g); p.x = st.yard.x; p.z = st.yard.z - 2; p.y = st.yard.y + 0.01; p.vx = p.vy = p.vz = 0; g.camYaw = 0.25; g.camPitch = -0.08; return; }
        const Y = st.yard, off = Math.hypot(p.x - Y.x, p.z - Y.z);
        // one target at a time, the one most in front (a steady aim, not a camera whipping between monsters)
        if (st.tgt && (!st.tgt.alive || Math.hypot(st.tgt.x - p.x, st.tgt.z - p.z) > 30)) st.tgt = null;
        if (!st.tgt) { let bs = 1e9; for (const e of g.foes) { if (!e.alive || e.rise < 1) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d > 30) continue; const s = d + Math.abs(ang(Math.atan2(e.x - p.x, e.z - p.z) - g.camYaw)) * 9; if (s < bs) { bs = s; st.tgt = e; } } }
        let near = 99; for (const e of g.foes) if (e.alive && e.rise >= 1) near = Math.min(near, Math.hypot(e.x - p.x, e.z - p.z));
        const best = st.tgt, bd = best ? Math.hypot(best.x - p.x, best.z - p.z) : 99;
        if (best) {
          let yaw = g.camYaw, px = p.x, pz = p.z;
          for (let i = 0; i < 3; i++) { px = p.x - Math.cos(yaw) * 0.85; pz = p.z + Math.sin(yaw) * 0.85; yaw = Math.atan2(best.x - px, best.z - pz); }
          const pitch = Math.atan2(best.y + best.h * 0.55 - (p.y + 1.8), Math.hypot(best.x - px, best.z - pz));
          const dy = ang(yaw - g.camYaw);
          g.camYaw += Math.sign(dy) * Math.min(Math.abs(dy) * 0.2, 0.09); g.camPitch += (Math.max(-0.45, Math.min(0.25, pitch)) - g.camPitch) * 0.2;
          g.setFire(Math.abs(ang(yaw - g.camYaw)) < 0.12);
          if ((st.sideT -= 0.05) <= 0) { st.sideT = 1.4 + Math.random(); st.side = -st.side; }
          // stay in the open yard (back toward its middle when drifting out); keep the pack at arm's length
          if (off > 5) { const a = Math.atan2(Y.x - p.x, Y.z - p.z) - g.camYaw; g.setMove(Math.sin(a) * 0.7, Math.cos(a) * 0.7); }
          else g.setMove(st.side * 0.3, 0);
          // grenades and the ability into a pack well off (the blast and its crater away from the raider)
          if ((st.nadeT -= 0.05) <= 0 && bd > 9 && bd < 16 && near > 7) { st.nadeT = 4 + Math.random() * 2; if (g.abilityCd <= 0) g.ability(); else g.throwGrenade(); }
        } else {
          // nothing up yet: look over the yard toward the zone's middle
          g.camYaw += ang(Math.atan2(Y.x - p.x, Y.z - p.z) - g.camYaw) * 0.1; g.camPitch += (-0.08 - g.camPitch) * 0.1;
          g.setFire(false); g.setMove(0, off > 3 ? 0.5 : 0);
        }
      } catch (e) {} }, 50);
      return 'act:raid';
    }
    // Getaway Gunner: a real chase down a golden Sunset Mesa canyon — the gunner locks on to the chaser nearest the crosshair,
    // swings the aim to it smoothly and fires, with a power weapon in hand (a new one every few seconds: minigun, rockets,
    // thunder cannon, Inferno, gatling, cluster mortar), and lobs sticky, cluster and TNT bombs into packs; the truck is kept healthy
    if (window.__gg) {
      const CLIP_STAGE = 2;
      const st = { loaded: false, introT: 0, tgt: null, nadeT: 3, pwT: 0, pw: 0, bomb: 0 };
      const PW = ['minigun', 'rocket', 'thunder', 'inferno', 'gatling', 'mortar'], BOMBS = ['cluster', 'sticky', 'tnt', 'frag'];
      window.__autoT = setInterval(() => { try {
        const g = window.__gg; if (!g) return;
        if (!st.loaded) { if (g.mode === 'attract') return; st.loaded = true; if (g.stage !== CLIP_STAGE) { g.load(CLIP_STAGE, 'intro'); return; } }
        if (g.mode === 'intro') { if ((st.introT += 0.05) > 1.2) g.skipIntro(); return; }
        if (g.mode !== 'play') { g.setFire(false); return; }
        g.truck.hp = g.truck.maxHp;
        if ((st.pwT -= 0.05) <= 0) { st.pwT = 7; g.power = { id: PW[st.pw++ % PW.length], ammo: 999 }; g.selectSlot(3); }
        if (st.tgt && (st.tgt.state !== 'chase' || st.tgt.z < -90)) st.tgt = null;
        if (!st.tgt) { let bs = 1e9; for (const e of g.enemies) { if (e.state !== 'chase' || e.convoy || e.z < -80) continue; const p = g.ndcOf(e.x, e.y + 1, e.z); if (!p) continue; const s = Math.hypot(p[0] - g.aim.nx, p[1] - g.aim.ny) * 40 + Math.abs(e.z) * 0.3; if (s < bs) { bs = s; st.tgt = e; } } }
        const e = st.tgt;
        if (!e) { g.setFire(false); g.setAimNdc(g.aim.nx * 0.96, g.aim.ny * 0.96 - 0.004); return; }
        const p = g.ndcOf(e.x, e.y + e.def.hull.c[1] + 0.3, e.z + e.def.hull.c[2] * 0.5); if (!p) return;
        g.setAimNdc(g.aim.nx + (p[0] - g.aim.nx) * 0.22, g.aim.ny + (p[1] - g.aim.ny) * 0.22);
        g.setFire(Math.hypot(p[0] - g.aim.nx, p[1] - g.aim.ny) < 0.07);
        if ((st.nadeT -= 0.05) <= 0 && Math.abs(e.z) < 30) { st.nadeT = 4 + Math.random() * 2; if (g.abilityCd <= 0 && Math.random() < 0.4) g.ability(); else { const b = BOMBS[st.bomb++ % BOMBS.length]; g.belt[b] = Math.max(1, g.belt[b]); g.bombSel = b; g.throwGrenade(); } }
      } catch (e) {} }, 50);
      return 'act:gg';
    }
    // Chop Hop: open a stage, press start, and let the game's own planner flip the knife (it slices on the way, stays
    // clear of the spikes and goes for the big multiplier pads); clears and retries roll on to the next run
    if (window.__chop) {
      try { window.__chop.start(stage); } catch (e) {}
      window.__autoT = setInterval(() => { try {
        const g = window.__chop;
        const cb = [...document.querySelectorAll('button')].find((b) => /^\W*(got it|let.?s chop!?|level \d+( in \d+)?|try again)\W*$/i.test((b.innerText || '').trim().split('\n')[0]));
        g.bot(true);
        if (cb) { cb.click(); return; }
        if (g.phase && g.phase() === 'ready' && g.def()) g.go();
      } catch (e) {} }, 400);
      return 'act:chop';
    }
    // Twinkle Tap: jump to a sector with a par player's upgrades (a full sky: stars, planets, the saucer crew) and let
    // the game's own bot tap away, buy upgrades, fire powers and warp on
    if (window.__twinkle) {
      try { window.__twinkle.start(stage); } catch (e) {}
      setTimeout(() => { try { window.__twinkle.bot(true); } catch (e) {} }, 600);
      window.__autoT = setInterval(() => { try { window.__twinkle.bot(true); } catch (e) {} }, 2000);
      return 'act:twinkle';
    }
    // Bubble Siege: open a stage, start it, and let the solver bot aim and fire; clears roll on to the next stage
    if (window.__siege) {
      try { window.__siege.start(stage + 13); } catch (e) {}  // stage 37: a long pop goal, a dense storm
      window.__autoT = setInterval(() => { try {
        const g = window.__siege;
        const cb = [...document.querySelectorAll('button')].find((b) => /^\W*(got it|let.?s pop!?|level \d+( in \d+)?|try again)\W*$/i.test((b.innerText || '').trim().split('\n')[0]));
        g.bot(true);
        if (cb) { cb.click(); return; }
        if (g.phase && g.phase() === 'ready' && g.def()) g.go();
      } catch (e) {} }, 400);
      return 'act:siege';
    }
    // Wobble Wheels: open a track, start it, and let the game's driving bot take the wheel (full gas, tipping the car
    // in the air to land on the slope); crashes respawn on their own, clears roll on to the next track
    if (window.__wobble) {
      try { window.__wobble.start(stage + 2); } catch (e) {}  // a stage with lava slabs, jumps and spikes
      window.__autoT = setInterval(() => { try {
        const g = window.__wobble;
        const cb = [...document.querySelectorAll('button')].find((b) => /^\W*(got it|let.?s roll!?|level \d+( in \d+)?)\W*$/i.test((b.innerText || '').trim().split('\n')[0]));
        g.bot(true);
        if (cb) { cb.click(); return; }
        if (g.phase && g.phase() === 'ready' && g.def()) g.go();
      } catch (e) {} }, 400);
      return 'act:wobble';
    }
    return null;
  })();
  if (ACT) return ACT;
  // Slurp Lab: its own solution, one more move each step (restart, then play the first k moves)
  if (window.__slurpGame && typeof window.__slurpGame.playSolution === 'function') {
    let k = 0, last = null;
    window.__autoT = setInterval(() => { try {
      const g = window.__slurpGame;
      if (!g || g.done) return;
      if (g.st !== last) { last = g.st; k = 0; }
      if (k >= g.st.solution.length) return;
      k++; g.restart(); g.playSolution(k);
    } catch (e) {} }, 900);
    return 'slurp-solution';
  }
  // racers (dev): the game's own AI drives the player's car, cleanly
  if (window.__race && typeof window.__race.debugAutopilot === 'function') {
    const on = () => { const r = window.__race; if (r && !r.__clipAuto) { r.debugAutopilot('pro', 'racer'); r.__clipAuto = true; } };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 500);
    return 'race-ai';
  }
  // Sky Roll (dev): the autopilot that rolls the title screen follows the clean line
  if (window.__roll && window.__roll.sim) {
    const on = () => { const r = window.__roll; if (r && r.sim && !r.sim.o.bot) r.sim.o.bot = true; };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 300);
    return 'roll-bot';
  }
  if (window.__kiko && 'autopilot' in window.__kiko) {
    const on = () => { const k = window.__kiko; if (k && !k.autopilot) k.autopilot = true; };
    on(); window.__autoT = setInterval(() => { try { on(); } catch (e) {} }, 400);
    return 'kiko-bot';
  }
  if (window.__escape && window.__escape.last) {
    // its bot replays a route timed from the room's start: switched on later, the room's clock starts again now
    const on = () => { const s = window.__escape.last; if (s && s.sim && !s.sim.o.bot) { s.sim.o.bot = true; const st = s.sim.st[s.sim.cur]; if (st) st.t0 = s.sim.tick; } };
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
  let left = null, gap = 650, last = 0, busySince = 0;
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
    // (a card still sliding in has no size yet, so any shown button counts)
    const st = getComputedStyle(b); return st.display !== 'none' && st.visibility !== 'hidden' && card.test((b.innerText || '').trim().split('\n')[0]);
  });
  const step = () => {
    h = window[name] || h; // a React game rebuilds its hook when its state changes: always use the newest
    const cb = cardButton(); if (cb) { cb.click(); return; }
    // busy: wait, but not forever (some boards keep the flag up in headless Chrome and take moves all the same)
    if (busy()) { if (!busySince) busySince = Date.now(); if (Date.now() - busySince < 1500) return; } else busySince = 0;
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
      'pattern-parade': (g) => {
        if (g.phase !== 'play') return;
        const same = (x, y) => x.kind === y.kind && x.sh === y.sh && x.c === y.c && x.v === y.v;
        const o = g.opts.find((o) => o.state === 'idle' && same(o.t, g.ans)); return o ? () => g.pick(o) : null;
      },
      'odd-blob-out': (g) => { if (g.phase !== 'play') return; const b = g.blobs.find((x) => x.odd); return b ? () => g.tap(b) : null; },
      'spot-the-sneak': (g) => { if (g.found) return; const c = g.crowd.find((x) => x.sneak); return c ? () => g.onDown(c.x, c.y - c.s * 0.7) : null; },
      'memory-bridge': (g) => { if (g.phase !== 'hop') return; const st = g.stones[g.order[g.idx]]; return st ? () => g.onDown(st.x, st.y) : null; },
      'count-fast': (g) => {
        if (g.phase !== 'answer') return;
        if (g.keypad) { const d = g.keys.find((k) => k.label === String(g.n)), ok = g.keys.find((k) => k.label === '✓'); return d && ok ? () => { g.press(d); setTimeout(() => g.press(ok), 250); } : null; }
        const k = g.keys.find((x) => x.v === g.n); return k ? () => g.press(k) : null;
      },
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


class Capture:
    """The page's own frames (the CDP screencast), collected on a thread of its own with their real times, so the
    player's waits and key presses never hold them up. stop() writes them as a video and returns its path and the time
    (since the epoch) of its first frame."""

    def __init__(self, port, url_part, folder):
        self.port, self.url_part, self.folder = port, url_part, folder
        self.times, self.stop_flag, self.ready, self.error = [], threading.Event(), threading.Event(), None
        self.thread = threading.Thread(target=lambda: asyncio.run(self._run()), daemon=True)
        self.thread.start()
        if not self.ready.wait(90) or self.error:
            raise RuntimeError(f"capture didn't start: {self.error}")

    async def _run(self):
        try:
            async with async_playwright() as p:
                b = await p.chromium.connect_over_cdp(f"http://127.0.0.1:{self.port}")
                page = None
                for _ in range(300):
                    page = next((pg for c in b.contexts for pg in c.pages if self.url_part in pg.url), None)
                    if page:
                        break
                    await asyncio.sleep(0.1)
                cdp = await page.context.new_cdp_session(page)

                async def on_frame(e):
                    with open(os.path.join(self.folder, f"{len(self.times):06d}.jpg"), "wb") as f:
                        f.write(base64.b64decode(e["data"]))
                    self.times.append(e["metadata"]["timestamp"])
                    try:
                        await cdp.send("Page.screencastFrameAck", {"sessionId": e["sessionId"]})
                    except Exception:
                        pass
                cdp.on("Page.screencastFrame", lambda e: asyncio.ensure_future(on_frame(e)))
                await cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 90, "maxWidth": CAP_W, "maxHeight": CAP_H, "everyNthFrame": 1})
                self.ready.set()
                while not self.stop_flag.is_set():
                    await asyncio.sleep(0.05)
                try:
                    await cdp.send("Page.stopScreencast")
                except Exception:
                    pass
                await asyncio.sleep(0.3)
        except Exception as e:
            self.error = e
            self.ready.set()

    def stop(self, dest):
        end = time.time()
        self.stop_flag.set()
        self.thread.join(30)
        n = len(self.times)
        if n < 30:
            raise RuntimeError(f"only {n} frames captured")
        # each frame lasts until the next one came: a variable-rate video with the game's real timing
        lst = os.path.join(self.folder, "frames.txt")
        with open(lst, "w") as f:
            for i in range(n):
                dur = (self.times[i + 1] - self.times[i]) if i + 1 < n else max(1 / 30, end - self.times[i])
                f.write(f"file '{i:06d}.jpg'\nduration {max(0.001, dur):.6f}\n")
            f.write(f"file '{n - 1:06d}.jpg'\n")
        subprocess.run([FF, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-fps_mode", "vfr",
                        "-vf", f"scale={CAP_W}:{CAP_H}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-pix_fmt", "yuv420p", dest], check=True)
        shutil.rmtree(self.folder, ignore_errors=True)
        return dest, self.times


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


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


def frame_rate(video, start):
    """the game's own frame rate in the clip's stretch of the recording: the clip keeps it (25 fps played as 30 would
    repeat every sixth frame, a visible judder); faster pages are written at 30"""
    out = subprocess.run([FF, "-v", "info", "-ss", f"{start:.2f}", "-t", str(CLIP_S), "-i", video, "-vf", "showinfo", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    pts = [float(x) for x in re.findall(r"pts_time:([0-9.]+)", out)]
    if len(pts) < 10:
        return 30
    med = float(np.median(np.diff(pts)))
    return 30 if med <= 0.036 else 25 if med <= 0.045 else max(15, round(1 / med))


def encode(video, start, dest, zoom=1.0):
    """the clip, 640x360, at the game's own frame rate; zoom > 1 crops into the middle (boards sit small in a wide
    frame)"""
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".tmp.mp4"
    cw, ch = int(CAP_W / zoom) // 2 * 2, int(CAP_H / zoom) // 2 * 2
    crop = f"crop={cw}:{ch}:{(CAP_W - cw) // 2}:{int((CAP_H - ch) * 0.55)}," if zoom > 1 else ""
    cmd = [FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", video, "-t", str(CLIP_S), "-an",
           "-vf", f"fps={frame_rate(video, start)},{crop}scale={OUT_W}:{OUT_H}:flags=lanczos,format=yuv420p",
           "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26",
           "-movflags", "+faststart", tmp]
    subprocess.run(cmd, check=True)
    os.replace(tmp, dest)


def sheet(clip, dest):
    subprocess.run([FF, "-v", "error", "-y", "-i", clip, "-vf", f"fps={5 / CLIP_S},scale=256:144,tile=5x1", "-frames:v", "1", dest], check=True)


def record(browser, port, slug, category, workdir):
    kind = "action" if category in ACTION else "board"
    ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=1)
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    ctx.add_init_script(WATCH)
    page = ctx.new_page()
    t0 = time.time()
    page.goto(f"{BASE}/play?g={slug}", wait_until="domcontentloaded", timeout=240000)
    page.add_style_tag(content=HIDE_SHELL)
    cap = Capture(port, f"play?g={slug}", tempfile.mkdtemp(prefix=f"cap-{slug}-", dir=workdir))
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
    for _ in range(12 if slug in RACERS else 4):  # some games set their hook a moment after the start (a race after it loads)
        try: auto = page.evaluate(AUTO_JS, STAGE)
        except Exception: pass
        if auto: break
        time.sleep(1.5)
    t_play = time.time() - t0
    if auto:
        started = f"{started} / auto:{auto}"
        time.sleep(1.5)
        for _ in range(3):  # a new stage can bring a tip card
            if not click_text(page, SKIP, prefer_big=False): break
            time.sleep(0.6)
        end = time.time() + PLAY_S["action" if auto.startswith("act:") else "board"]
        while time.time() < end:
            time.sleep(0.8)
            if covered_now(page):
                if not click_text(page, AGAIN, prefer_big=True) and not click_text(page, SKIP, prefer_big=False): tap_to_start(page)
    else:
        play(page, PLAY_S[kind], category)
    ovl = page.evaluate("window.__ovl || []")
    video, times = cap.stop(os.path.join(workdir, f"{slug}.mp4"))
    ctx.close()
    off = times[0] - t0  # the video starts at its first frame: times since the page opened, moved onto the video's clock
    covered = [ms / 1000 - t0 - off for ms, on in ovl if on]
    # a moment the page stalled (a frame came late while it was animating) would show as a jerk: kept out of the clip like
    # a dialog. A page that only changes now and then (a puzzle board) sends no frames while it's still: not a stall.
    gaps = np.diff(times)
    for k, g in enumerate(gaps):
        near = gaps[max(0, k - 12):k + 12]
        if g > 0.12 and np.median(near) < 0.06:
            covered.append(times[k] - times[0])
    return video, max(0.0, max(t_start + INTRO_S[kind], t_play + 2.0 if auto else 0) - off), started, covered, ("board" if auto else kind)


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
    port = free_port()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True,
                                    args=["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist",
                                          "--enable-gpu-rasterization", "--use-angle=d3d11", "--enable-unsafe-swiftshader",
                                          f"--remote-debugging-port={port}"])
        for slug in slugs:
            try:
                cat = STYLE.get(slug, live.get(slug, ""))
                video, skip_s, started, covered, kind = record(browser, port, slug, cat, work)
                at, q = best_window(video, skip_s, covered)
                dest = os.path.join(ROOT, "public", "games", slug, "preview.mp4")
                encode(video, at, dest)
                if sheets: sheet(dest, os.path.join(sheets, f"{slug}.png"))
                if keep: shutil.move(video, os.path.join(keep, f"{slug}.mp4"))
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
