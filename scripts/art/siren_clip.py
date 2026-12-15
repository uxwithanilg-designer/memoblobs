"""Siren Strike's card clip (public/games/siren-strike/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a Gang Sweep mission in one of
the cities (Future Core by default), gives the pursuit car a late-game loadout and lets the game's own autopilot
drive, ram and shoot, with the game's own chase camera and its slow-motion takedown shots. It steps the game exactly
1/30 s per frame while it captures each frame of the 3D view (the page's buttons, panels and radar hidden), so the
clip is perfectly smooth however busy the computer is. Of the stretch it renders it keeps the 5 seconds with the most
takedowns, encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3217 python scripts/art/siren_clip.py [stage] [mission kind]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "siren-strike", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1101
KIND = sys.argv[2] if len(sys.argv) > 2 else "sweep"
MOOD = os.environ.get("MOOD") or None
FPS, CLIP, SPAN = 30, 5.0, 18.0
W, H = 960, 540
SETUP = """([n, kind, mood]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.ss-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__siren;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  for (const k of ['onHud', 'onEvent', 'onCheckpoint', 'onCoins', 'onLives', 'onTotals']) g.opts[k] = () => {};
  g.noOverlay = true; g.moodOverride = mood; g.bot = true; g.lives = 5;
  g.setLoadout({ ride: 'cruiser', gun: 'rocket', bomb: 'cluster', bombKinds: ['sticky', 'cluster', 'emp'], upgrades: { armor: 6, engine: 6, nitro: 6, power: 6, rate: 6, belt: 4, magnet: 4, luck: 2 }, autoFire: true }, false);
  g.load(n, 0, 'intro');
  let ph = g.plan.phases.findIndex((p) => p.kind === kind); if (ph < 0) ph = 0;
  g.load(n, ph, 'intro');
  // past the fly-in, then a little play to get the gang cars out
  let w = 0; while ((g.mode !== 'play' || g.cine) && w < 900) { g.frame(1 / 30); w++; }
  for (let i = 0; i < 240; i++) { g.frame(1 / 30); g.hero.hp = g.hero.max; }
  g.phase.goal = 9999;
  window.__t = 0; window.__tds = []; window.__last = g.takedowns;
  window.__step = () => { g.frame(1 / 30); window.__t += 1 / 30; g.hero.hp = Math.max(g.hero.hp, g.hero.max * 0.6); g.lives = 5;
    if (g.takedowns > window.__last) { window.__tds.push([window.__t, g.takedowns - window.__last]); window.__last = g.takedowns; } };
  return g.plan.city.name + ' · ' + g.phase.kind + ' · ' + g.light.mood;
}"""
STEP = "() => { const g = window.__siren; window.__step(); g.render(); }"


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="sirenclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=siren-strike", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__siren && window.__siren.mode === 'attract'", timeout=900000)
        pg.wait_for_timeout(1500)
        print("scene", pg.evaluate(SETUP, [STAGE, KIND, MOOD]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, flush=True)
        tds = pg.evaluate("() => window.__tds")
        b.close()
    L = int(CLIP * FPS); best, start = -1, 0
    for s in range(0, n - L + 1, 5):
        a, z = s / FPS, (s + L) / FPS
        # takedowns inside the clip, a little extra for ones in its middle (the blast plays out on screen)
        k = sum(c * (1.3 if a + 0.8 <= t < z - 1.2 else 1) for t, c in tds if a <= t < z)
        if k > best: best, start = k, s
    print("takedowns", sum(c for _, c in tds), "clip from", start / FPS, "s with", round(best, 1), flush=True)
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
