"""Stormblade Royale's card clip (public/games/stormblade-royale/preview.mp4), rendered frame by frame from the real
game: headless Chrome (muted) opens the player on the dev server (PORT, default 3000), loads a stage, keeps a crowd of
the realm's monsters and a couple of rival champions coming at the hero, lets the game's own autopilot fight (sweeping
blade arcs, the champion's special, bombs), and steps the game exactly 1/30 s per frame while it captures each frame
(the 3D view and the names and numbers over it, without the minimap; the page's buttons and panels hidden). The camera
sits closer and lower than in play and drifts slowly round the hero, so the fight reads at card size. Stepping by hand
keeps the clip perfectly smooth however busy the computer is. Of the stretch it renders it keeps the 5 seconds with
the most knock-outs, encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3000 python scripts/art/blade_clip.py [stage]
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "stormblade-royale", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 307
CHAMP = os.environ.get("CHAMP", "kodiak")
WEAPON = os.environ.get("WEAPON", "axe")
MOOD = os.environ.get("MOOD", "day")
FPS, CLIP, SPAN = 30, 5.0, 14.0
W, H = 960, 540
SETUP = """([n, champ, weapon, mood]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.sb-canvas, canvas.sb-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__blade;
  g.stop();
  window.setTimeout = (f, ms) => { (window.__q = window.__q || []).push([window.__t + (ms || 0) / 1000, f]); return 0; };
  window.__t = 0; window.__q = []; window.__kills = [];
  g.opts.onHud = () => {}; g.opts.onCheckpoint = () => {}; g.opts.onCoins = () => {}; g.opts.onLives = () => {}; g.opts.onBombs = () => {};
  g.opts.onEvent = () => {};
  g.opts.champ = champ; g.opts.weapon = weapon;
  g.load(n, 0, 'intro'); if (mood) { g.plan.mood = mood; g.load(n, 0, 'intro'); }
  g.cine = null; g.mode = 'play'; g.autopilot = true; g.botBrave = true; g.noMap = true; g.bombs = 6;
  const kinds = Object.keys(g.round.mobs);
  let feed = 0, rfeed = 2;
  const more = () => {
    const h = g.hero; feed -= 1 / 30; rfeed -= 1 / 30;
    let k = 0, r = 0; for (const u of g.units) if (u.on && !u.dead && u !== h) { if (u.kind === 'mob') k++; else if (u.kind === 'champ') r++; }
    if (feed <= 0 && k < 16) { feed = k < 8 ? 0.08 : 0.25; const a = Math.random() * 6.28, d = 4.5 + Math.random() * 3.5; g.spawnMob(kinds[Math.floor(Math.random() * kinds.length)], h.x + Math.sin(a) * d, h.z + Math.cos(a) * d * 0.8 - 1); }
    if (rfeed <= 0 && r < 2) { rfeed = 3; const a = Math.random() * 6.28; g.addRival(5 + Math.floor(Math.random() * 9), h.x + Math.sin(a) * 9, h.z - 7, false, Math.random); }
  };
  let last = g.kills;
  window.__step = (k) => { for (let i = 0; i < k; i++) { const h = g.hero; h.hp = h.max; g.inv = 50; g.lives = 3; g.bombs = Math.max(g.bombs, 2); g.stormR = 0; more(); g.frame(1 / 30); window.__t += 1 / 30; if (g.kills > last) { for (let j = last; j < g.kills; j++) window.__kills.push(window.__t); last = g.kills; } const q = window.__q; for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= window.__t) { const f = q[j][1]; q.splice(j, 1); f(); } } };
  window.__step(30 * 8);
  window.__cam = { x: g.hero.x, z: g.hero.z };
  return g.realm.id + ' ' + g.plan.mood;
}"""
CAM = """() => { const g = window.__blade, h = g.hero, c = g.camera, m = window.__cam; window.__step(1);
  m.x += (h.x - m.x) * 0.12; m.z += (h.z - m.z) * 0.12;
  const a = 0.35 + window.__t * 0.035;
  c.fov = 50; c.updateProjectionMatrix();
  c.position.set(m.x + Math.sin(a) * 6.6, 6.0, m.z + Math.cos(a) * 6.6); c.lookAt(m.x, 1.0, m.z);
  g.arena.update(0, window.__t, c, m.x, m.z);
  g.render(); }"""


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="bladeclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=stormblade-royale", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__blade && window.__blade.arena", timeout=900000)
        pg.wait_for_timeout(1500)
        print("realm", pg.evaluate(SETUP, [STAGE, CHAMP, WEAPON, MOOD]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(CAM)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, flush=True)
        kills = pg.evaluate("() => window.__kills")
        b.close()
    t0 = 8.0; L = int(CLIP * FPS); best, start = -1, 0
    for s in range(0, n - L + 1, 5):
        a, z = t0 + s / FPS, t0 + (s + L) / FPS
        k = sum(1 for t in kills if a <= t < z)
        if k >= best: best, start = k, s
    print("kills", len(kills), "clip from", start / FPS, "s with", best, flush=True)
    subprocess.run([ff, "-y", "-v", "error", "-framerate", str(FPS), "-start_number", str(start), "-i", os.path.join(tmp, "%05d.png"), "-frames:v", str(L),
                    "-vf", "scale=640:360:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26",
                    "-an", "-movflags", "+faststart", OUT], check=True)
    print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB", flush=True)
    # a contact sheet of the kept stretch, for checking
    sheet = os.environ.get("SHEET")
    if sheet:
        from PIL import Image
        ims = [Image.open(os.path.join(tmp, f"{start + j:05d}.png")).convert("RGB").resize((320, 180)) for j in range(0, L, L // 8)][:8]
        sh = Image.new("RGB", (320 * 4, 180 * 2))
        for j, im in enumerate(ims): sh.paste(im, ((j % 4) * 320, (j // 4) * 180))
        sh.save(sheet, quality=86)


main()
