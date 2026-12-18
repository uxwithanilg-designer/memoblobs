"""Brinefire Corsairs' card clip (public/games/brinefire-corsairs/preview.mp4), rendered frame by frame from the real
game: headless Chrome (muted) opens the player on the dev server (PORT, default 3000), starts a voyage (Sunlit Shoals,
voyage 1, by default), gives the captain a late-game ship and crew and lets the game's own bot sail and fight. It plays
on until a sea battle is in full swing, then steps the game exactly 1/30 s per frame while it captures each frame of
the 3D view (the page's buttons and panels hidden, the damage numbers kept), so the clip is perfectly smooth however
busy the computer is. Of the stretch it renders it keeps the 5 seconds with the most action (broadsides, ships
sinking, specials, a fleet on screen) and never a hit that costs a heart, encoded like the other clips (640x360,
H.264, silent, 30 fps).

usage: PORT=3217 python scripts/art/brine_clip.py [voyage] [mission index]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "brinefire-corsairs", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1
LEG = int(sys.argv[2]) if len(sys.argv) > 2 else 0
FPS, CLIP = 30, 5.0
SPAN = float(os.environ.get("SPAN") or 24)
W, H = 960, 540
SETUP = """([n, legI]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.bc-canvas, canvas.bc-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__brine; window.__g = g;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  window.__ev = [];
  for (const k of ['onHud', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.opts.onEvent = (e) => window.__ev.push([window.__t || 0, e.k, e.text || e.name || '']);
  g.setLoadout({ hull: 'galleon', shot: 'fire', special: 'mortar', upgrades: { cannons: 6, hullplate: 8, sails: 3, reload: 4, range: 3, crew: 4, greed: 2, rudder: 3 }, autoFire: true }, true);
  g.load(n, legI, 'intro'); g.bot = true; g.lives = 3; g.crewLv = 6; g.guns = Math.min(12, g.hull.guns + g.crewLv);
  let w = 0; while (g.mode !== 'play' && w < 1200) { g.frame(1 / 30); w++; }
  const M = g.me;
  // sail on until the battle is in full swing, with an enemy ship close alongside
  let found = -1;
  for (let i = 0; i < 30 * 400 && found < 0; i++) {
    g.frame(1 / 30); g.hp = g.maxHp; g.lives = 3;
    if (g.cine || g.phase !== 'battle' || g.phaseT < 3) continue;
    let near = 0; for (const s of g.fleet.ships) if (s.on && s.side === 0 && s.sink <= 0 && Math.hypot(s.x - M.x, s.z - M.z) < 40) near++;
    if (near >= 4) found = i;
  }
  window.__found = found;
  window.__ev.length = 0; window.__t = 0; window.__vis = []; window.__sunk = [];
  const sunk0 = () => g.fleet.ships.filter((s) => s.on && s.sink > 0).length;
  const v = new g.camera.position.constructor();
  window.__step = () => {
    const before = sunk0();
    g.frame(1 / 30); window.__t += 1 / 30; g.hp = Math.max(g.hp, g.maxHp * 0.6); g.lives = 3;
    window.__sunk.push(Math.max(0, sunk0() - before));
    // how much of the battle is in the picture: ships, balls in flight
    let k = 0;
    for (const s of g.fleet.ships) if (s.on) { v.set(s.x, 2, s.z); v.project(g.camera); if (v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95) k += 3; }
    for (const b of g.shots.balls) if (b.on) { v.set(b.x, b.y, b.z); v.project(g.camera); if (v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95) k++; }
    window.__vis.push(Math.min(60, k));
  };
  return g.plan.name + ' / mission ' + (g.legI + 1) + ' ' + g.leg.kind + ' in ' + g.plan.sea.name + ' · found at ' + (found / 30).toFixed(1) + ' s · guns ' + g.guns;
}"""
STEP = "() => { window.__step(); window.__g.render(); }"
BAD = {"heart", "outOfHearts", "lost", "stage", "legDone", "stageDone"}


def score(e, text):
    return {"toast": 0.3, "bossPhase": 0.8, "crew": 0.6, "hurt": -4}.get(e, 0)


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__brine; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__brine === window.__r0 && window.__brine.mode === 'attract'"): return


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="brineclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=brinefire-corsairs", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__brine && window.__brine.mode === 'attract'", timeout=1800000, polling=2000)
        settle(pg)
        print("scene", pg.evaluate(SETUP, [STAGE, LEG]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 90 == 0: print("frame", i, flush=True)
        ev = pg.evaluate("() => window.__ev.filter((e) => e[0] > 0)")
        vis = pg.evaluate("() => window.__vis")
        sunk = pg.evaluate("() => window.__sunk")
        b.close()
    L = int(CLIP * FPS); best, start = -1e9, 0
    for s in range(0, n - L + 1, 5):
        a, z = s / FPS, (s + L) / FPS
        k = sum(score(e, tx) * (1.3 if a + 0.6 <= t < z - 1.0 else 1) for t, e, tx in ev if a <= t < z)
        k += sum(vis[s:s + L]) / L * 0.5
        # ships going down inside the clip, best when not at its very edges
        k += sum(2.0 * (1.3 if s + 18 <= j < s + L - 30 else 1) for j in range(s, s + L) if sunk[j] > 0)
        # never a miss: a hit that costs a heart, a lost merchant or a page change anywhere in (or just before) the clip
        if any(e in BAD for t, e, _ in ev if a - 1.0 <= t < z + 0.3): k -= 100
        if k > best: best, start = k, s
    print("events", [(round(t, 1), e, tx) for t, e, tx in ev][:40], flush=True)
    print("clip from", start / FPS, "s scoring", round(best, 2), "on screen", round(sum(vis[start:start + L]) / L, 1), "sunk", sum(sunk[start:start + L]), flush=True)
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
