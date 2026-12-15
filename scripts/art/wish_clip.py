"""Wishwater Isles' card clip (public/games/wishwater-isles/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a Raider Rumble phase partway
through a stage (the first raid, in the pumpkin fields by the shore), lets the game's own autopilot play it with the
Starfish Scatter and steps the game exactly 1/30 s per frame while it captures each frame (the 3D view and the
numbers and bars over it; the page's buttons and panels hidden). The camera rides low behind the hero and drifts
slowly round; when the phase is won the game's own victory orbit takes over while the colour wave rolls back over
the island. Of the stretch it renders it keeps 5 seconds: the busiest fighting that runs into that colour wave.
Encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3217 python scripts/art/wish_clip.py [stage] [phase]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "wishwater-isles", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1
PHASE = int(sys.argv[2]) if len(sys.argv) > 2 else 0
FPS, CLIP, SPAN = 30, 5.0, 16.0
W, H = 960, 540
SETUP = """([n, ph]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.wi-canvas, canvas.wi-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__wish;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  window.setTimeout = (f, ms) => { (window.__q = window.__q || []).push([window.__t + (ms || 0) / 1000, f]); return 0; };
  window.__t = 0; window.__q = []; window.__kills = []; window.__clear = -1;
  g.opts.onHud = () => {}; g.opts.onCheckpoint = () => {}; g.opts.onCoins = () => {}; g.opts.onLives = () => {}; g.opts.onBombs = () => {}; g.opts.onEvent = () => {};
  g.setLoadout({ look: Object.assign({}, g.opts.look, { gun: 'starfish' }), bomb: 'coco', upgrades: { hearts: 2, power: 2, speed: 1, magnet: 2, bombs: 1, coins: 0, armor: 2, jump: 0 }, autoFire: true });
  g.bot = true; g.lives = 5; g.load(n, ph, 'intro');
  let w = 0; while (!(g.mode === 'play' && g.phaseI === ph) && w < 4000) { g.frame(1 / 30); w++; }
  for (let i = 0; i < 150; i++) { g.frame(1 / 30); g.hp = g.hpMax; }
  // a heavier wave, as later stages bring, and a phase that is won a few seconds in, so the colour wave rolls in
  g.phase.alive = Math.max(g.phase.alive, 16); g.phase.rate *= 2;
  g.phase.goal = Math.floor(g.prog) + 10;
  window.__cam = { x: g.px, z: g.pz };
  window.__last = g.killsPhase;
  window.__step = () => { g.frame(1 / 30); window.__t += 1 / 30; g.hp = Math.max(g.hp, g.hpMax * 0.6); g.lives = 5;
    if (g.killsPhase > window.__last) { window.__kills.push([window.__t, g.killsPhase - window.__last]); window.__last = g.killsPhase; }
    if (g.mode === 'clear' && window.__clear < 0) window.__clear = window.__t;
    const q = window.__q; for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= window.__t) { const f = q[j][1]; q.splice(j, 1); f(); } };
  return g.plan.island.name + ' · ' + g.phase.kind + ' · goal ' + g.phase.goal;
}"""
CAM = """() => { const g = window.__wish, m = window.__cam;
  if (g.mode === 'play') {
    // the game's own camera angle, brought a little closer for a small card, drifting slowly round
    m.x += (g.px - m.x) * 0.1; m.z += (g.pz - m.z) * 0.1;
    const a = g.camYawS + Math.sin(window.__t * 0.3) * 0.18, y = g.py;
    g.camHold = { x: m.x + Math.sin(a) * 9.6, y: y + 6.4, z: m.z + Math.cos(a) * 9.6, lx: m.x - Math.sin(a) * 1.5, ly: y + 1, lz: m.z - Math.cos(a) * 1.5 };
  } else g.camHold = null;
  window.__step();
  g.renderer.render(g.scene, g.camera); }"""


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="wishclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=wishwater-isles", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__wish && window.__wish.loaded >= 0", timeout=900000)
        pg.wait_for_timeout(1500)
        print("scene", pg.evaluate(SETUP, [STAGE, PHASE]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(CAM)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, flush=True)
        kills = pg.evaluate("() => window.__kills"); clear = pg.evaluate("() => window.__clear")
        b.close()
    L = int(CLIP * FPS)
    if clear > 0:
        start = max(0, min(n - L, int((clear + 2.2) * FPS) - L))
    else:
        best, start = -1, 0
        for s in range(0, n - L + 1, 5):
            k = sum(c for t, c in kills if s / FPS <= t < (s + L) / FPS)
            if k >= best: best, start = k, s
    k = sum(c for t, c in kills if start / FPS <= t < (start + L) / FPS)
    print("kills", sum(c for _, c in kills), "clear at", clear, "clip from", start / FPS, "s with", k, "splats", flush=True)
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
