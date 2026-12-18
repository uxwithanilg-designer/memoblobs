"""Umbra Legion's card clip (public/games/umbra-legion/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), starts a stage (Petalfall Heights,
stage 5, its first camp raid, by default), gives the knight a late-game loadout and lets the game's own bot fight with a growing shadow
legion. It plays on until a battle is in full swing, then steps the game exactly 1/30 s per frame while it captures
each frame of the 3D view (the page's buttons and panels hidden, the damage numbers kept), so the clip is perfectly
smooth however busy the computer is. Of the stretch it renders it keeps the 5 seconds with the most action (the legion
rising, bombs, the Umbral Burst, a crowd on screen) and never a hit that costs a heart, encoded like the other clips
(640x360, H.264, silent, 30 fps).

usage: PORT=3217 python scripts/art/umbra_clip.py [stage] [leg index]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "umbra-legion", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 5
LEG = int(sys.argv[2]) if len(sys.argv) > 2 else 0
FPS, CLIP = 30, 5.0
SPAN = float(os.environ.get("SPAN") or 12)
W, H = 960, 540
SETUP = """([n, legI]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.ul-canvas, canvas.ul-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__umbra; window.__g = g;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  window.__ev = [];
  for (const k of ['onHud', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.opts.onEvent = (e) => window.__ev.push([window.__t || 0, e.k, e.text || e.title || '']);
  g.setLoadout({ blade: 'moon', side: 'storm', bomb: 'thunder', bombKinds: ['soul', 'fire', 'thunder'], upgrades: { might: 5, vitality: 8, swift: 3, legion: 8, reach: 3, command: 4, greed: 2, recharge: 4 }, autoArise: true });
  g.load(n, legI, 'intro'); g.bot = true; g.lives = 3;
  let w = 0; while (g.mode !== 'play' && w < 1200) { g.frame(1 / 30); w++; }
  const A = g.army;
  const shades = () => { let k = 0; for (const u of A.units) if (u.on && u.side === 1 && u.state !== 1) k++; return k; };
  // a veteran legion to start with: the clip shows the army at its best
  const kinds = ['grunt', 'spear', 'brute', 'archer', 'rider', 'knight', 'grunt', 'spear', 'mage', 'brute'];
  for (let i = 0; shades() < Math.min(g.armyCap - 6, 26) && i < 60; i++) {
    const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 5, look = A.units.find((u) => u.on && u.side === 1)?.look || 'beast';
    A.spawn(1, kinds[i % kinds.length], look, '#c8a8ff', '#2a1a40', '#5a3a8a', g.kx + Math.sin(a) * d, g.kz + Math.cos(a) * d);
  }
  // play on until the battle is in full swing, with the enemy close
  let found = -1;
  for (let i = 0; i < 30 * 300 && found < 0; i++) {
    g.frame(1 / 30); g.hp = g.maxHp; g.lives = 3;
    if (g.cine || g.phase !== 'battle' || g.phaseT < 3) continue;
    let near = 0; for (const u of A.units) if (u.on && u.side === 0 && u.state !== 1 && Math.hypot(u.x - g.kx, u.z - g.kz) < 13) near++;
    if (near >= 12) found = i;
  }
  window.__found = found;
  window.__ev.length = 0; window.__t = 0; window.__vis = [];
  const v = new g.camera.position.constructor();
  window.__step = () => {
    g.frame(1 / 30); window.__t += 1 / 30; g.hp = Math.max(g.hp, g.maxHp * 0.6); g.lives = 3;
    // how much of the battle is in the picture
    let k = 0;
    // enemies on screen count double: the clip should show the clash, not the legion standing about
    for (const u of A.units) if (u.on && u.state !== 1) { v.set(u.x, u.y + 1, u.z); v.project(g.camera); if (v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95) k += u.side === 0 ? 2 : 1; }
    window.__vis.push(Math.min(60, k));
  };
  return g.plan.name + ' / leg ' + (g.legI + 1) + ' ' + g.leg.kind + ' in ' + g.plan.realm.name + ' · found at ' + (found / 30).toFixed(1) + ' s · shades ' + shades();
}"""
STEP = "() => { window.__step(); window.__g.render(); }"
BAD = {"hurt", "heart", "outOfHearts", "cartLost", "stage", "legDone", "stageDone"}


def score(e, text):
    return {"risen": 2.0, "burst": 2.5, "toast": 0.3, "bossPhase": 0.8, "armyFull": 0.2}.get(e, 0)


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__umbra; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__umbra === window.__r0 && window.__umbra.mode === 'attract'"): return


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="umbraclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=umbra-legion", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__umbra && window.__umbra.mode === 'attract'", timeout=900000)
        settle(pg)
        print("scene", pg.evaluate(SETUP, [STAGE, LEG]), flush=True)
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
        k += sum(vis[s:s + L]) / L * 0.15
        # never a miss: a hit that costs a heart, a lost cart or a page change anywhere in (or just before) the clip
        if any(e in BAD for t, e, _ in ev if a - 1.0 <= t < z + 0.3): k -= 100
        if k > best: best, start = k, s
    print("events", [(round(t, 1), e, tx) for t, e, tx in ev][:40], flush=True)
    print("clip from", start / FPS, "s scoring", round(best, 2), "units on screen", round(sum(vis[start:start + L]) / L, 1), flush=True)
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
