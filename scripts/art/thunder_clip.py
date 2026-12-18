"""Thunderback's card clip (public/games/thunderback/preview.mp4), rendered frame by frame from the real game: headless
Chrome (muted) opens the player on the dev server (PORT, default 3000), starts a sector (stage 1's first rampage by
default) and lets the game's own test pilot tear through it with the game's own camera: punches, ground slams,
buildings crumbling floor by floor and collapsing in dust, cars thrown at the robot army, gauntlet bolts and coins
pouring out. It steps the game exactly 1/30 s per frame while it captures each frame (the page's buttons and panels
hidden), so the clip is smooth however busy the computer is. Of the stretch it renders it keeps the 5 seconds with the
most going on (collapses, robots down, cars, slams) and never a fly-in, a banner or a knock-down. Encoded like the other
clips (640x360, H.264, silent, 30 fps).

usage: PORT=3263 python scripts/art/thunder_clip.py [stage] [sector] [seed]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "thunderback", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1
SECTOR = int(sys.argv[2]) if len(sys.argv) > 2 else 0
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 11
FPS, CLIP, SPAN = 30, 5.0, float(os.environ.get("SPAN", "34"))
W, H = 960, 540
SETUP = """([n, sec, seed]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.tb-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  // a seeded Math.random: the city, the army and the pilot come out the same every run
  let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__thunder;
  g.stop(); g.renderer.setPixelRatio(1.25); g.resize();
  g.god = true;
  window.__t = 0; window.__ev = []; window.__fr = [];
  const on = g.opts.onEvent; g.opts.onEvent = (e) => { window.__ev.push([window.__t, e.type]); on(e); };
  const tot = g.opts.onTotals; g.opts.onTotals = (t) => { if (t.buildings) window.__ev.push([window.__t, 'bld']); if (t.robots) window.__ev.push([window.__t, 'bot']); if (t.cars) window.__ev.push([window.__t, 'car']); tot(t); };
  g.attract(n, sec); g.play(); g.bot = true;
  // past the fly-in: the clip is all play
  let w = 0; while ((g.mode !== 'play' || g.cine) && w < 30 * 20) { g.frame(1 / 30); w++; }
  for (let i = 0; i < 20; i++) g.frame(1 / 30);
  window.__step = () => {
    g.frame(1 / 30); window.__t += 1 / 30;
    const near = g.foes.filter((f) => f.on && Math.hypot(f.x - g.pos.x, f.z - g.pos.z) < 40).length;
    window.__fr.push([g.mode, g.cine ? 1 : 0, g.punchT > 0 ? 1 : 0, g.holding ? 1 : 0, near, g.climb >= 0 ? 1 : 0]);
  };
  return g.plan.region.name + ' · ' + g.plan.sectors[g.secI].name + ' · ' + g.plan.label;
}"""
STEP = "() => { const g = window.__thunder; window.__step(); return g.mode; }"


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="thunderclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=thunderback", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__thunder && window.__thunder.plan", timeout=900000)
        pg.wait_for_timeout(1500)
        print("scene", pg.evaluate(SETUP, [STAGE, SECTOR, SEED]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            mode = pg.evaluate(STEP)
            for tries in range(3):
                try: pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"), timeout=180000); break
                except Exception as e:
                    if tries == 2: raise
                    print("retry screenshot", i, e.__class__.__name__, flush=True)
            if i % 60 == 0: print("frame", i, mode, flush=True)
        ev = pg.evaluate("() => window.__ev"); fr = pg.evaluate("() => window.__fr")
        b.close()
    L = int(CLIP * FPS)
    blds = [t for t, k in ev if k == "bld"]; bots = [t for t, k in ev if k == "bot"]; cars = [t for t, k in ev if k == "car"]
    bad = [t for t, k in ev if k in ("died", "respawn", "sector", "sectorClear", "stage", "boss", "wave", "region", "crown")]
    best, start = -1e9, 0
    for s in range(0, n - L + 1, 3):
        win = fr[s:s + L]
        if any(m != "play" or c for m, c, *_ in win): continue
        a, b2 = s / FPS, (s + L) / FPS
        if any(a - 0.4 <= t <= b2 + 0.2 for t in bad): continue
        nb = sum(1 for t in blds if a <= t <= b2); nr = sum(1 for t in bots if a <= t <= b2); nc = sum(1 for t in cars if a <= t <= b2)
        punch = sum(x[2] for x in win) / L; hold = sum(x[3] for x in win) / L; crowd = sum(min(x[4], 6) for x in win) / L; climb = sum(x[5] for x in win) / L
        sc = nb * 5 + nr * 2 + nc * 1.5 + punch * 4 + hold * 3 + crowd * 0.6 - climb * 4
        if any(a <= t <= a + 1.2 for t in blds): sc += 2
        if sc > best: best, start = sc, s
    print("buildings", len(blds), "robots", len(bots), "clip from", start / FPS, "s score", round(best, 2), flush=True)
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
