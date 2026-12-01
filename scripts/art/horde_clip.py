"""Horde Breakers' card clip (public/games/horde-breakers/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a stage's first horde (a big squad, the horde
kept thick), lets the game's own autopilot fight it, and steps the game exactly 1/30 s per frame while it captures each frame (the 3D view
with its gate signs; the page's buttons and panels hidden). Stepping by hand keeps the clip perfectly smooth however
busy the computer is. Of the stretch it renders it keeps the 5 seconds with the most zombies put down, encoded like
the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3000 python scripts/art/horde_clip.py [stage]
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "horde-breakers", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 14
FPS, CLIP, SPAN = 30, 5.0, 16.0
W, H = 960, 540
SETUP = """(n) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.hb-canvas, canvas.hb-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__horde;
  g.stop();
  window.setTimeout = (f, ms) => { (window.__q = window.__q || []).push([window.__t + (ms || 0) / 1000, f]); return 0; };
  window.__t = 0; window.__q = []; window.__kills = [];
  g.opts.onHud = () => {}; g.opts.onCheckpoint = () => {}; g.opts.onCoins = () => {}; g.opts.onLives = () => {}; g.opts.onBombs = () => {};
  g.opts.onEvent = () => {};
  g.load(n, 0, 'intro'); g.cine = null; g.mode = 'play'; g.autopilot = true;
  // a big squad, and a thick horde that keeps charging up the road
  g.opts.gun = 'rifle'; g.bombs = 3;
  for (let i = 0; i < 14; i++) g.addSoldier();
  const ks = ['walker', 'walker', 'runner', 'walker', 'brute', 'runner', 'walker', 'bloater'];
  let feed = 0;
  const more = () => { feed -= 1 / 30; if (feed > 0 || g.zcount > 110) return; feed = 0.2; for (let j = 0; j < 4; j++) g.spawnZed(ks[Math.floor(Math.random() * ks.length)], (Math.random() - 0.5) * 15, g.sz + 24 + Math.random() * 24); };
  let last = g.kills;
  window.__step = (k) => { for (let i = 0; i < k; i++) { g.hp = g.maxHp; g.lives = 3; more(); g.frame(1 / 30); window.__t += 1 / 30; if (g.kills > last) { for (let j = last; j < g.kills; j++) window.__kills.push(window.__t); last = g.kills; } const q = window.__q; for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= window.__t) { const f = q[j][1]; q.splice(j, 1); f(); } } };
  window.__step(30 * 10);
  return g.plan.region;
}"""


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="hordeclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=horde-breakers", wait_until="domcontentloaded", timeout=600000)
        pg.wait_for_function("() => window.__horde && window.__horde.world", timeout=600000)
        pg.wait_for_timeout(1500)
        print("region", pg.evaluate(SETUP, STAGE), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate("() => { window.__step(1); window.__horde.render(); }")
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, flush=True)
        kills = pg.evaluate("() => window.__kills")
        b.close()
    t0 = 10.0; L = int(CLIP * FPS); best, start = -1, 0
    for s in range(0, n - L + 1, 5):
        a, z = t0 + s / FPS, t0 + (s + L) / FPS
        k = sum(1 for t in kills if a <= t < z)
        if k >= best: best, start = k, s
    print("kills", len(kills), "clip from", start / FPS, "s with", best, flush=True)
    subprocess.run([ff, "-y", "-v", "error", "-framerate", str(FPS), "-start_number", str(start), "-i", os.path.join(tmp, "%05d.png"), "-frames:v", str(L),
                    "-vf", "scale=640:360:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26",
                    "-an", "-movflags", "+faststart", OUT], check=True)
    print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB", flush=True)


main()
