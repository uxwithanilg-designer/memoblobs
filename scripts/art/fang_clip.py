"""Sunfang Run's card clip (public/games/sunfang-run/preview.mp4), rendered frame by frame from the real game: headless
Chrome (muted) opens the player on the dev server (PORT, default 3000), starts a leg (the Cloudspire guardian ambush by
default), lets the game's own autopilot run it (corners, jumps over gaps, slides under gates, coins, the wrist gun) with
the game's own chase camera. It steps the game exactly 1/30 s per frame while it captures each frame (the 3D view and
the coin pops over it; the page's buttons and panels hidden), so the clip is smooth however busy the computer is. Of the
stretch it renders it keeps the 5 seconds with the most going on (turns, jumps, slides, pickups) and no hit, never the
swoop-in, a stage banner or a stumble. Encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3263 python scripts/art/fang_clip.py [stage] [leg] [seed]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "sunfang-run", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1
LEG = int(sys.argv[2]) if len(sys.argv) > 2 else 3
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 11
FPS, CLIP, SPAN = 30, 5.0, 36.0
W, H = 960, 540
SETUP = """([n, leg, seed]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.sf-canvas, canvas.sf-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  // a seeded Math.random: the course, the sparks and the autopilot come out the same every run
  let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__fang;
  g.stop(); g.renderer.setPixelRatio(1.25); g.resize();
  g.god = true;
  window.__t = 0; window.__ev = []; window.__fr = [];
  const on = g.opts.onEvent; g.opts.onEvent = (e) => { window.__ev.push([window.__t, e.type]); on(e); };
  g.attract(n, leg); g.play(); g.bot = true;
  // past the swoop-in: the clip is all running
  let w = 0; while (g.mode !== 'run' && w < 30 * 20) { g.frame(1 / 30); w++; }
  for (let i = 0; i < 30; i++) g.frame(1 / 30);
  let air = false, slide = false, yaw = g.yaw, coins = g.coins;
  window.__step = () => {
    g.frame(1 / 30); window.__t += 1 / 30;
    const turn = Math.abs(((g.yaw - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > 0.5;
    window.__fr.push([g.mode, g.cur.kind, !air && g.air ? 1 : 0, !slide && g.slideT > 0 ? 1 : 0, turn ? 1 : 0, g.coins - coins, g.stumbleT > 0 ? 1 : 0]);
    air = g.air; slide = g.slideT > 0; yaw = g.yaw; coins = g.coins;
  };
  return g.plan.world.name + ' · ' + g.plan.legs[g.legI].name + ' · ' + g.plan.label;
}"""
STEP = "() => { const g = window.__fang; window.__step(); g.renderer.render(g.scene, g.camera); return g.mode; }"


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="fangclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=sunfang-run", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__fang && window.__fang.plan", timeout=900000)
        pg.wait_for_timeout(1500)
        print("scene", pg.evaluate(SETUP, [STAGE, LEG, SEED]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            mode = pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, mode, flush=True)
        ev = pg.evaluate("() => window.__ev"); fr = pg.evaluate("() => window.__fr")
        b.close()
    L = int(CLIP * FPS)
    hits = [t for t, kind in ev if kind in ("hit", "caught")]
    pick = [t for t, kind in ev if kind in ("pickup", "power")]
    best, start = -1e9, 0
    for s in range(0, n - L + 1, 3):
        win = fr[s:s + L]
        if any(m != "run" for m, *_ in win): continue
        a, b2 = s / FPS, (s + L) / FPS
        if any(a - 0.5 <= t <= b2 + 0.3 for t in hits) or any(st for *_, st in win): continue
        turns = sum(x[4] for x in win); jumps = sum(x[2] for x in win); slides = sum(x[3] for x in win); coins = sum(x[5] for x in win)
        rides = sum(1 for x in win if x[1] in ("cart", "zip")) / L
        sc = turns * 4 + jumps * 2.5 + slides * 2.5 + min(coins, 30) * 0.15 + sum(1 for t in pick if a <= t <= b2) * 2 + rides * 2
        # a turn in the first half reads best: the corner, then the run on
        if any(x[4] for x in win[: L // 2]): sc += 1.5
        if sc > best: best, start = sc, s
    print("hits", [round(t, 1) for t in hits], "clip from", start / FPS, "s score", round(best, 2), flush=True)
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
