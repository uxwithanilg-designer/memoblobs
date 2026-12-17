"""Grinjack's card clip (public/games/grinjack-chase/preview.mp4), rendered frame by frame from the real game: headless
Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a floor of a stage (The Grin Chase on
stage 1 by default, where he hunts you from the start), gives the explorer a late-game loadout and lets the game's own
bot play, through your own eyes with your flashlight and gun. It first plays a few seconds past the start, then steps
the game exactly 1/30 s per frame while it captures each frame of the 3D view (the page's buttons and panels hidden),
so the clip is perfectly smooth however busy the computer is. Of the stretch it renders it keeps the 5 seconds with
the most action (Grinjack on screen, lit up and stunned, coins, pops) and never a catch or a hit, encoded like the
other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3217 python scripts/art/grin_clip.py [stage] [floor index]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "grinjack-chase", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1
FLOOR = int(sys.argv[2]) if len(sys.argv) > 2 else 1
GUN = os.environ.get("GUN") or "laser"
SKIP = float(os.environ.get("SKIP") or 5)
FPS, CLIP = 30, 5.0
SPAN = float(os.environ.get("SPAN") or 10)
W, H = 960, 540
SETUP = """([n, fi, gun, skip]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.gj-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__grin; window.__g = g;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  window.__ev = [];
  for (const k of ['onHud', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.opts.onEvent = (e) => window.__ev.push([window.__t || 0, e.k, e.text || e.title || '']);
  g.noOverlay = true; g.bot = true; g.autopilot = true; g.lives = 3;
  g.setLoadout({ gun, bomb: 'flashbang', bombKinds: ['flashbang', 'glow', 'decoy'], upgrades: { legs: 6, lungs: 6, battery: 8, armor: 6, light: 8, magnet: 4, luck: 2, ears: 4 }, autoFire: true, sens: 1 });
  g.load(n, fi, 'intro');
  let w = 0; while (g.mode !== 'play' && w < 1200) { g.frame(1 / 30); w++; }
  for (let i = 0; i < skip * 30; i++) { g.frame(1 / 30); g.hp = g.maxHp; g.lives = 3; }
  // then play on until he comes for you down a straight hall, with nothing else close
  const a = g.act, G = a.grin, f = g.floor, C = 4, open = (t) => t === 0 || t === 2;
  const straight = (x0, z0, x1, z1) => {
    const ax = Math.floor(x0 / C), az = Math.floor(z0 / C), bx = Math.floor(x1 / C), bz = Math.floor(z1 / C);
    if (ax === bx) { for (let z = Math.min(az, bz); z < Math.max(az, bz); z++) if (!open(f.hE[(z + 1) * f.w + ax])) return false; return true; }
    if (az === bz) { for (let x = Math.min(ax, bx); x < Math.max(ax, bx); x++) if (!open(f.vE[az * (f.w + 1) + x + 1])) return false; return true; }
    return false;
  };
  const crowd = () => { for (const e of a.ents) if (e.on && Math.hypot(e.x - g.px, e.z - g.pz) < 5) return true; return false; };
  let found = -1;
  for (let i = 0; i < 30 * 240 && found < 0; i++) {
    g.frame(1 / 30); g.hp = g.maxHp; g.lives = 3; g.battery = 100;
    const d = Math.hypot(G.x - g.px, G.z - g.pz);
    const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(-(G.x - g.px), -(G.z - g.pz)) - g.yaw), Math.cos(Math.atan2(-(G.x - g.px), -(G.z - g.pz)) - g.yaw)));
    if (g.mode === 'play' && !g.cine && G.on && G.state === 'hunt' && G.stunT <= 0 && d > 7 && d < 13 && ang < 0.5 && !crowd()) found = i;
  }
  window.__found = found;
  window.__ev.length = 0; window.__t = 0; window.__vis = [];
  const v = new g.camera.position.constructor();
  window.__step = () => {
    g.frame(1 / 30); window.__t += 1 / 30; g.hp = Math.max(g.hp, 40); g.lives = 3;
    // is Grinjack in the picture, near enough to read?
    const G = g.act.grin; let k = 0;
    if (G.on) { v.set(G.x, G.y + 1.9, G.z); const d = v.distanceTo(g.camera.position); v.project(g.camera); if (v.z < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.9 && d < 14) k = d < 9 ? 1 : 0.6; }
    window.__vis.push(k);
  };
  return g.plan.name + ' / ' + g.fp.name + ' (' + g.fp.kind + ') in ' + g.fp.level.name + ' · found at ' + (found / 30).toFixed(1) + ' s';
}"""
STEP = "() => { window.__step(); window.__g.render(); }"
BAD = {"caught", "hurt", "heart", "outOfHearts"}


def score(e, text):
    if e == "toast" and "stunned" in text.lower(): return 2.0
    return {"pickup": 0.3, "spot": 0.6, "flash": 0.8, "exitOpen": 0.5, "grinAwake": 0.8, "objective": 0.3}.get(e, 0)


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__grin; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__grin === window.__r0 && window.__grin.mode === 'attract'"): return


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="grinclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=grinjack-chase", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__grin && window.__grin.mode === 'attract'", timeout=900000)
        settle(pg)
        print("scene", pg.evaluate(SETUP, [STAGE, FLOOR, GUN, SKIP]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 90 == 0: print("frame", i, flush=True)
        ev = pg.evaluate("() => window.__ev.filter((e) => e[0] > 0)")
        vis = pg.evaluate("() => window.__vis")
        b.close()
    L = int(CLIP * FPS); best, start = -1e9, 0
    for s in range(0, n - L + 1, 5):
        a, z = s / FPS, (s + L) / FPS
        k = sum(score(e, tx) * (1.3 if a + 0.6 <= t < z - 1.0 else 1) for t, e, tx in ev if a <= t < z)
        k += sum(vis[s:s + L]) * 0.06
        # never a miss: a catch, a hit or a lost heart anywhere in (or just before) the clip
        if any(e in BAD for t, e, _ in ev if a - 1.0 <= t < z + 0.3): k -= 100
        if k > best: best, start = k, s
    print("events", [(round(t, 1), e, tx) for t, e, tx in ev][:40], flush=True)
    print("clip from", start / FPS, "s scoring", round(best, 2), "grin on screen", round(sum(vis[start:start + L]) / L, 2), flush=True)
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
