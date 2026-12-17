"""Ribbon Rush's card clip (public/games/ribbon-rush/preview.mp4), rendered frame by frame from the real game: headless
Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a heat of the wanted kind (a Stunt Show
by default) at the given stage, gives the car a late-game loadout and lets the game's own autopilot race, with the
game's own chase camera and its cinematic loop and jump shots. It first races a few seconds past the start, then steps
the game exactly 1/30 s per frame while it captures each frame of the 3D view (the page's buttons and panels hidden),
so the clip is perfectly smooth however busy the computer is. Of the stretch it renders it keeps the 5 seconds with
the most action (loops, big air, takedowns, coins) and never a fall, a crash or a lost heart, encoded like the other
clips (640x360, H.264, silent, 30 fps).

usage: PORT=3217 python scripts/art/ribbon_clip.py [stage] [heat kind]      (SHEET=path.jpg also writes a contact sheet;
AROUND=LOOP centres the clip on the first loop, LEAD=1.6 seconds before it; CHASE=1 keeps the chase camera through
loops and jumps)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "ribbon-rush", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1
KIND = sys.argv[2] if len(sys.argv) > 2 else "stunt"
MOOD = os.environ.get("MOOD") or "golden"
CAR = os.environ.get("CAR") or "comet"
SKIP = float(os.environ.get("SKIP") or 6)
FPS, CLIP = 30, 5.0
SPAN = float(os.environ.get("SPAN") or 18)
W, H = 960, 540
SETUP = """([n, kind, mood, car, skip]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.rr-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__ribbon; window.__g = g;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  window.__ev = [];
  for (const k of ['onHud', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.opts.onHeat = () => false;
  g.opts.onEvent = (e) => window.__ev.push([window.__t || 0, e.k, e.text || '']);
  g.noOverlay = true; g.moodOverride = mood; g.autopilot = true; g.bot = true; g.lives = 5;
  g.setLoadout({ car, gun: 'homing', bomb: 'cluster', bombKinds: ['spike', 'cluster', 'strike'], upgrades: { engine: 8, nitro: 8, grip: 8, armor: 8, power: 6, magnet: 4, recharge: 4, luck: 2 }, autoFire: true, autoGas: true }, false);
  g.load(n, 0, 'intro');
  const ix = Math.max(0, g.plan.heats.findIndex((h) => h.kind === kind));
  if (ix > 0) g.load(n, ix, 'intro');
  let w = 0; while (g.mode !== 'play' && w < 900) { g.frame(1 / 30); w++; }
  for (let i = 0; i < skip * 30; i++) { g.frame(1 / 30); g.cs.hp = g.cs.max; g.lives = 5; }
  window.__ev.length = 0; window.__t = 0; window.__hp = [];
  const chase = !!window.__chase;
  window.__step = () => { if (chase) { g.loopCamT = 99; g.jumpCamT = 99; if (g.cine && (g.cine.kind === 'loop' || g.cine.kind === 'jump')) { g.cine = null; g.camOff.copy(g.camPos).sub(g.cp); } } const h0 = g.cs.hp; g.frame(1 / 30); window.__t += 1 / 30; if (g.cs.hp < h0 - 0.5) window.__ev.push([window.__t, 'hurt', '']); g.cs.hp = Math.max(g.cs.hp, g.cs.max * 0.6); g.lives = 5; };
  return g.plan.theme.name + ' · stage ' + n + ' · ' + g.heat.kind + ' "' + g.heat.name + '" · ' + g.mood + ' · ' + Math.round(g.tr.n) + ' m';
}"""
STEP = "() => { window.__step(); window.__g.render(); }"
BAD = {"fall", "heart", "heatFail", "hurt"}


def score(e, text):
    if e == "stunt": return 1.6 if "LOOP" in text.upper() else 1.0
    return {"takedown": 1.2, "pickup": 0.3, "cp": 0.15, "bossDown": 2.0}.get(e, 0)


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__ribbon; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__ribbon === window.__r0 && window.__ribbon.mode === 'attract'"): return


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="ribbonclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=ribbon-rush", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__ribbon && window.__ribbon.mode === 'attract'", timeout=900000)
        settle(pg)
        if os.environ.get("CHASE"): pg.evaluate("() => { window.__chase = true; }")
        print("scene", pg.evaluate(SETUP, [STAGE, KIND, MOOD, CAR, SKIP]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 90 == 0: print("frame", i, flush=True)
        ev = pg.evaluate("() => window.__ev.filter((e) => e[0] > 0)")
        b.close()
    L = int(CLIP * FPS); best, start = -1e9, 0
    for s in range(0, n - L + 1, 5):
        a, z = s / FPS, (s + L) / FPS
        k = sum(score(e, tx) * (1.3 if a + 0.6 <= t < z - 1.0 else 1) for t, e, tx in ev if a <= t < z)
        # never a miss: a fall, a crash or a lost heart anywhere in (or just before) the clip
        if any(e in BAD for t, e, _ in ev if a - 1.0 <= t < z + 0.3): k -= 100
        if k > best: best, start = k, s
    # AROUND=LOOP: centre the clip on the first stunt of that name instead (LEAD seconds before it)
    around, lead = os.environ.get("AROUND"), float(os.environ.get("LEAD") or 1.6)
    hit = [t for t, e, tx in ev if around and e == "stunt" and around in tx.upper()]
    if hit: start = max(0, min(n - L, int((hit[0] - lead) * FPS)))
    print("events", [(round(t, 1), e, tx) for t, e, tx in ev if e not in ("count",)][:40], flush=True)
    print("clip from", start / FPS, "s scoring", round(best, 2), flush=True)
    subprocess.run([ff, "-y", "-v", "error", "-framerate", str(FPS), "-start_number", str(start), "-i", os.path.join(tmp, "%05d.png"), "-frames:v", str(L),
                    "-vf", "scale=640:360:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26",
                    "-an", "-movflags", "+faststart", OUT], check=True)
    print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB", flush=True)
    sheet = os.environ.get("SHEET")
    if sheet:
        from PIL import Image
        ims = [Image.open(os.path.join(tmp, f"{start + j:05d}.png")).convert("RGB").resize((320, 180)) for j in range(0, L, L // 8)][:8]
        sh = Image.new("RGB", (320 * 4, 180 * 2))
        for j, im in enumerate(ims): sh.paste(im, ((j % 4) * 320, (j // 4) * 180))
        sh.save(sheet, quality=86)


main()
