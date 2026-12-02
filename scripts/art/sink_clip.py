"""Sinkhole Havoc's card clip (public/games/sinkhole-havoc/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a stage, lets the game's own
autopilot play for a moment, grows your sinkhole to a good size and keeps it busy downtown — rival holes a little smaller than you to
chase, the city full of people, cars and buildings — and steps the game exactly 1/30 s per frame while it captures
each frame (the 3D view and the names and pop-ups over it; the page's buttons and panels hidden). The camera sits a
little lower than in play and drifts slowly round the hole, so the swallowing reads at card size. Stepping by hand
keeps the clip perfectly smooth however busy the computer is. Of the stretch it renders it keeps the 5 seconds where
the most (and the biggest) things went down the hole, encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3000 python scripts/art/sink_clip.py [stage]
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "sinkhole-havoc", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 7
MOOD = os.environ.get("MOOD", "day")
GROW = int(os.environ.get("LV", "13"))
FPS, CLIP, SPAN = 30, 5.0, 14.0
W, H = 960, 540
SETUP = """([n, mood, grow]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.sh-canvas, canvas.sh-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__sink;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  window.setTimeout = (f, ms) => { (window.__q = window.__q || []).push([window.__t + (ms || 0) / 1000, f]); return 0; };
  window.__t = 0; window.__q = []; window.__eats = [];
  g.opts.onHud = () => {}; g.opts.onCheckpoint = () => {}; g.opts.onCoins = () => {}; g.opts.onLives = () => {}; g.opts.onBombs = () => {}; g.opts.onEvent = () => {};
  g.moodOverride = mood; g.bot = true;
  g.load(n, 0, 'intro'); g.cine = null; g.mode = 'play';
  // grow for a while (not drawn), staying the biggest hole around
  const h = g.hero;
  const calm = () => { for (const o of g.holes) if (o.on && !o.me && !o.dead && o.level >= h.level - 1) { o.level = Math.max(1, h.level - 3); o.prog = 0; } };
  g.bombs = 0;
  for (let i = 0; i < 90; i++) { calm(); g.frame(1 / 30); }
  h.level = grow; h.prog = 0;
  for (let i = 0; i < 75; i++) { calm(); g.frame(1 / 30); }
  g.phase.goal = 999; g.prog = 0;
  let lastEats = h.eats, lastMass = 0;
  window.__step = (k) => { for (let i = 0; i < k; i++) { calm(); g.lives = 3; g.bombs = 0; g.frame(1 / 30); window.__t += 1 / 30;
      if (h.eats > lastEats) { window.__eats.push([window.__t, h.eats - lastEats, h.level]); lastEats = h.eats; }
      const q = window.__q; for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= window.__t) { const f = q[j][1]; q.splice(j, 1); f(); } } };
  window.__cam = { x: h.x, z: h.z };
  return g.realm.id + ' size ' + h.level;
}"""
CAM = """() => { const g = window.__sink, h = g.hero, c = g.camera, m = window.__cam; window.__step(1);
  m.x += (h.x - m.x) * 0.12; m.z += (h.z - m.z) * 0.12;
  const a = 0.35 + window.__t * 0.03, r = h.r;
  c.fov = 50; c.updateProjectionMatrix();
  c.position.set(m.x + Math.sin(a) * (12 + r * 2.4), 13 + r * 2.6, m.z + Math.cos(a) * (12 + r * 2.4)); c.lookAt(m.x, 0.5, m.z);
  g.wu.uCam.value.copy(c.position); g.wu.uFocus.value.set(h.x, 1, h.z); g.wu.uCutR.value = 3 + r * 1.5;
  g.city.update(0, g.time, c, m.x, m.z);
  g.render(); }"""


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="sinkclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=sinkhole-havoc", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__sink && window.__sink.L", timeout=900000)
        pg.wait_for_timeout(1500)
        print("realm", pg.evaluate(SETUP, [STAGE, MOOD, GROW]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(CAM)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, flush=True)
        eats = pg.evaluate("() => window.__eats")
        b.close()
    L = int(CLIP * FPS); best, start = -1, 0
    for s in range(0, n - L + 1, 5):
        a, z = s / FPS, (s + L) / FPS
        k = sum(c for t, c, lv in eats if a <= t < z)
        if k >= best: best, start = k, s
    print("swallows", sum(c for _, c, _ in eats), "clip from", start / FPS, "s with", best, flush=True)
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
