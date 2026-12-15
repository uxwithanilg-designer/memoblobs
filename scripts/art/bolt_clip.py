"""Featherbolt Wars' card clip (public/games/featherbolt-wars/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a fort, lets the game's own
autopilot fling its birds (its random choices seeded, so the same run comes out every time) and steps the game exactly
1/30 s per frame while it captures each frame (the 3D view and the score pops over it; the page's buttons and panels
hidden). The camera is the game's own: behind the sling as the bird is pulled and let go, riding along with it, then
on the fort as it comes down. Of the stretch it renders it keeps 5 seconds: from just before the launch that knocks
out the most Snatchers, through the smash and the fall. Encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3263 python scripts/art/bolt_clip.py [stage] [fort] [seed]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "featherbolt-wars", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 60
FORT = int(sys.argv[2]) if len(sys.argv) > 2 else 0
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 7
FPS, CLIP, SPAN = 30, 5.0, 22.0
W, H = 960, 540
SETUP = """([n, fi, seed]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.fb-canvas, canvas.fb-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  // a seeded Math.random: the autopilot's picks (and the sparks) come out the same every run
  let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__bolt;
  g.stop(); g.renderer.setPixelRatio(1.25); g.resize();
  window.setTimeout = (f, ms) => { (window.__q = window.__q || []).push([window.__t + (ms || 0) / 1000, f]); return 0; };
  window.__t = 0; window.__q = []; window.__kills = []; window.__rel = []; window.__clear = -1;
  g.loadStage(n, fi, true); g.bot = true; g.hearts = 9;
  const rel = g.release.bind(g); g.release = () => { window.__rel.push(window.__t); rel(); };
  window.__last = g.fort.foes;
  window.__step = () => { g.frame(1 / 30); window.__t += 1 / 30; g.hearts = 9;
    const f = g.fort; if (f && f.foes < window.__last) { window.__kills.push([window.__t, window.__last - f.foes]); } if (f) window.__last = f.foes;
    if (g.cleared && window.__clear < 0) window.__clear = window.__t;
    const q = window.__q; for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= window.__t) { const fn = q[j][1]; q.splice(j, 1); fn(); } };
  return g.plan.land.name + ' · ' + g.plan.forts[fi].mission + ' · foes ' + g.fort.foes;
}"""
STEP = """() => { const g = window.__bolt, f = g.fort; window.__step();
  // a film camera for a small card: low behind the sling while it is pulled, riding beside the bird as it flies, then
  // close on the fort where it went in while it comes down; every move eased so nothing jumps
  const m = window.__cm || (window.__cm = { x: -6, y: 3.2, z: 9, lx: 10, ly: 3, lz: 0, ix: 0, iy: 2 });
  const fl = g.flyers.find((q) => q.on && q.b && (q.kind === 'bird' || q.kind === 'bomb'));
  const xs = f ? f.ps.filter((p) => p.alive && p.b && p.kind !== 'ledge').map((p) => p.b.x + f.ox) : [20];
  const fx = xs.length ? (Math.min(...xs) + Math.min(Math.max(...xs), Math.min(...xs) + 10)) / 2 : 25;
  let t;
  if (fl) { const bx = fl.b.x + f.ox, by = fl.b.y; m.ix = bx; m.iy = by;
    t = fl.firstHitT >= 0 ? [bx - 6.5, Math.max(1.8, by * 0.5 + 1.4), 11, bx + 1.5, Math.max(1.6, by * 0.7 + 0.6), 0, 0.1]
                          : [bx - 3.2, by + 0.6, 8.5, bx + 4.5, by - 0.9, 0, 0.22]; }
  else if (g.mode === 'aim' || g.mode === 'intro') t = [-4.5, 3.4, 8.8, fx * 0.55, 3.1, 0, 0.08];
  else t = [m.ix - 6.5, Math.max(1.8, m.iy * 0.5 + 1.4), 11.5, m.ix + 1.5, Math.max(1.8, m.iy * 0.6 + 0.8), 0, 0.06];
  const k = t[6];
  m.x += (t[0] - m.x) * k; m.y += (t[1] - m.y) * k; m.z += (t[2] - m.z) * k; m.lx += (t[3] - m.lx) * k; m.ly += (t[4] - m.ly) * k; m.lz += (t[5] - m.lz) * k;
  g.camHold = { x: m.x, y: m.y, z: m.z, lx: m.lx, ly: m.ly, lz: m.lz };
  g.camera.fov = 44; g.camera.updateProjectionMatrix();
  g.frame(1e-4);
  g.renderer.render(g.scene, g.camera); return [g.mode, g.fortI]; }"""


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="boltclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=featherbolt-wars", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__bolt && window.__bolt.plan", timeout=900000)
        pg.wait_for_timeout(1500)
        print("scene", pg.evaluate(SETUP, [STAGE, FORT, SEED]), flush=True)
        n = int(SPAN * FPS); end = n
        for i in range(n):
            mode, fi = pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, mode, flush=True)
            # stop once the fort is done and the camera has moved on (no travel or next-fort frames in the clip)
            if fi != FORT or mode in ("travel", "failed", "stageclear"): end = i; break
        kills = pg.evaluate("() => window.__kills"); rel = pg.evaluate("() => window.__rel"); clear = pg.evaluate("() => window.__clear")
        b.close()
    L = int(CLIP * FPS)
    best, start = -1, 0
    for t in rel:
        s = max(0, min(end - L, int((t - 0.7) * FPS)))
        k = sum(c for tk, c in kills if s / FPS <= tk < (s + L) / FPS)
        if k > best: best, start = k, s
    print("releases", [round(t, 1) for t in rel], "kills", kills, "clear at", clear, "clip from", start / FPS, "s with", best, "knock-outs", flush=True)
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
