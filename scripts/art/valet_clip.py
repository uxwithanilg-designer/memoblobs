"""Valet Vendetta's card clip (public/games/valet-vendetta/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), starts a job (Neon Downtown in the rain
by default), lets the game's own autopilot drive the job car through the streets and into its glowing bay, with the
game's own chase camera and its parked orbit shot. It steps the game exactly 1/30 s per frame while it captures each
frame (the 3D view and the score pops over it; the page's buttons, panels and the radar hidden), so the clip is smooth
however busy the computer is. Of the stretch it renders it keeps the 5 seconds that end on a park (the run-in, the
glide into the lines, the stars), never the walk, the job intro or a miss. Encoded like the other clips (640x360,
H.264, silent, 30 fps).

usage: PORT=3263 python scripts/art/valet_clip.py [stage] [job] [seed]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "valet-vendetta", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 103
JOB = int(sys.argv[2]) if len(sys.argv) > 2 else 0
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 7
FPS, CLIP, SPAN = 30, 5.0, 40.0
W, H = 960, 540
SETUP = """([n, job, seed]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.vv-canvas, canvas.vv-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  // a seeded Math.random: traffic, sparks and the autopilot come out the same every run
  let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__valet;
  g.stop(); g.renderer.setPixelRatio(1.25); g.resize();
  g.god = true; g.noRadar = true;
  window.__t = 0; window.__ev = []; window.__modes = [];
  const on = g.opts.onEvent; g.opts.onEvent = (e) => { window.__ev.push([window.__t, e.type, e.perfect ? 1 : 0, e.stars || 0]); on(e); };
  g.attract(n, job); g.play(); g.bot = true;
  // past the fly-in and the walk to the car: the clip is all driving
  let w = 0; while (g.mode !== 'drive' && w < 60 * 30) { g.frame(1 / 30); w++; }
  window.__step = () => { g.frame(1 / 30); window.__t += 1 / 30; window.__modes.push([g.mode, Math.round(g.car.speedAbs * 10) / 10]); };
  return g.plan.land.name + ' · ' + g.plan.weather + ' · ' + g.job.mission + ' · ' + g.plan.name;
}"""
STEP = "() => { const g = window.__valet; window.__step(); g.renderer.render(g.scene, g.camera); return g.mode; }"


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="valetclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=valet-vendetta", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__valet && window.__valet.plan", timeout=900000)
        pg.wait_for_timeout(1500)
        print("scene", pg.evaluate(SETUP, [STAGE, JOB, SEED]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            mode = pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, mode, flush=True)
        ev = pg.evaluate("() => window.__ev"); modes = pg.evaluate("() => window.__modes")
        b.close()
    L = int(CLIP * FPS)
    parks = [(t, perfect, stars) for t, kind, perfect, stars in ev if kind == "parked"]
    best, start = -1e9, 0
    for s in range(0, n - L + 1, 3):
        win = modes[s:s + L]
        if any(m not in ("drive", "parked") for m, _ in win): continue
        a = s / FPS
        # a park about two thirds of the way in: the run-in, the glide into the lines and the stars
        sc = 0.0
        for t, perfect, stars in parks:
            if a + 2.6 <= t <= a + 3.8: sc += 10 + stars + perfect * 3 - abs(t - (a + 3.2)) * 2
        sc += sum(v for m, v in win if m == "drive") / max(1, len(win)) * 0.15
        if sc > best: best, start = sc, s
    print("parks", [(round(t, 1), p, st) for t, p, st in parks], "clip from", start / FPS, "s score", round(best, 2), flush=True)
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
