"""Cliffhanger Coach's card clip (public/games/cliffhanger-coach/preview.mp4), rendered frame by frame from the real game:
headless Chrome (muted) opens the player on the dev server (PORT, default 3000), finds a leg of the wanted kind (a
Rascal Ambush by default) at or after the given stage, gives the coach a late-game loadout and lets the game's own
autopilot drive, fire and stop for riders, with the game's own chase camera and cinematic stop shots. It first drives
until the deck is full, then steps the game exactly 1/30 s per frame while it captures each frame of the 3D view (the
page's buttons and panels hidden), so the clip is perfectly smooth however busy the computer is. Of the stretch it
renders it keeps the 5 seconds with the most action (takedowns, coins, riders hopping on) and never a dropped rider or
a crash, encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3217 python scripts/art/coach_clip.py [stage] [leg kind]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "cliffhanger-coach", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 13
KIND = sys.argv[2] if len(sys.argv) > 2 else "ambush"
MOOD = os.environ.get("MOOD") or "golden"
COACH = os.environ.get("COACH") or "sunny"
FPS, CLIP, SPAN = 30, 5.0, 14.0
W, H = 960, 540
SETUP = """([n0, kind, mood, coach]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.cc-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  const g = window.__coach, kit = window.__coachKit; window.__g = g;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.25); g.resize();
  window.__ev = [];
  for (const k of ['onHud', 'onCoins', 'onLives']) g.opts[k] = () => {};
  g.opts.onEvent = (e) => window.__ev.push([window.__t || 0, e.k]);
  const hurt0 = g.hurt.bind(g); g.hurt = (...a) => { const h0 = g.cs.hp; hurt0(...a); if (g.cs.hp < h0) window.__ev.push([window.__t || 0, 'hurt']); };
  g.noOverlay = true; g.moodOverride = mood; g.bot = true; g.lives = 5;
  g.setLoadout({ coach, gun: 'pop', bomb: 'firework', bombKinds: ['banana', 'firework', 'thunder'], upgrades: { grip: 8, springs: 8, engine: 6, brakes: 6, armor: 8, power: 2, magnet: 4, luck: 2 }, autoFire: true, autoGas: true }, false);
  let n = n0, leg = 0;
  for (let k = 0; k < 24; k++) { const p = kit.stagePlan(n0 + k), i = p.legs.findIndex((l) => l.kind === kind); if (i >= 0) { n = n0 + k; leg = i; break; } }
  g.load(n, leg, 'intro');
  const c = g.cs, seated = () => g.riders.list.filter((r) => r.on && r.st === 'seat').length;
  let w = 0; while ((g.mode !== 'play' || g.cine) && w < 900) { g.frame(1 / 30); w++; }
  // a full deck (the clip shows a full coach), then drive on until the first Road Rascals show up
  g.seatGuests(Math.min(g.seats, 8));
  // a wave of two or more raiders makes the best chase: start filming as it rolls in
  let multi = false; const ev0 = g.opts.onEvent; g.opts.onEvent = (e) => { if (e.k === 'warn' && /^[2-9] Road Rascals/.test(e.text)) multi = true; ev0(e); };
  for (let i = 0; i < 30 * 240; i++) { g.frame(1 / 30); c.hp = c.max; g.lives = 5; if (multi && c.dock < 0 && !g.cine) break; }
  g.opts.onEvent = ev0; window.__ev.length = 0;
  window.__t = 0; window.__seat = [];
  // the action camera: ahead of the coach and out to the open side, looking back over the riders at the raiders behind
  const cam = g.camera, o = g.origin, ground = (x, z) => g.world.groundAt(x, z);
  let yS = c.yaw, side = 0, sideT = 0, init = false; const P = { x: 0, y: 0, z: 0 }, L = { x: 0, y: 0, z: 0 };
  const ease = (q, x, y, z, k) => { q.x += (x - q.x) * k; q.y += (y - q.y) * k; q.z += (z - q.z) * k; };
  window.__cam = () => {
    let d = c.yaw - yS; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; yS += d * 0.06;
    const fx = Math.sin(yS), fz = Math.cos(yS), sx = Math.cos(yS), sz = -Math.sin(yS);
    const open = (k) => -(ground(c.x + sx * k * 16, c.z + sz * k * 16) + ground(c.x + sx * k * 34, c.z + sz * k * 34));
    const want = open(1) >= open(-1) ? 1 : -1;
    if (!side) side = want; else if (want !== side) { sideT += 1 / 30; if (sideT > 2.5) { side = want; sideT = 0; } } else sideT = 0;
    let r = null, best = 1e9;
    for (const q of g.act.raiders) if (q.on && q.wreck <= 0) { const dd = Math.hypot(q.x - c.x, q.z - c.z); if (dd < 42 && dd < best) { best = dd; r = q; } }
    const bx = r ? r.x : c.x - fx * 9, bz = r ? r.z : c.z - fz * 9;
    const px = c.x + fx * 12 + sx * side * 7.5, pz = c.z + fz * 12 + sz * side * 7.5, py = Math.max(c.y + 6.2, ground(px, pz) + 3);
    const lx = c.x * 0.6 + bx * 0.4, lz = c.z * 0.6 + bz * 0.4, ly = c.y + 1.6;
    if (!init) { P.x = px; P.y = py; P.z = pz; L.x = lx; L.y = ly; L.z = lz; init = true; }
    ease(P, px, py, pz, 0.08); ease(L, lx, ly, lz, 0.1);
    cam.position.set(P.x - o.x, P.y, P.z - o.z); cam.lookAt(L.x - o.x, L.y, L.z - o.z);
    if (Math.abs(cam.fov - 54) > 0.05) { cam.fov = 54; cam.updateProjectionMatrix(); }
  };
  window.__step = () => { g.frame(1 / 30); window.__t += 1 / 30; c.hp = Math.max(c.hp, c.max * 0.6); g.lives = 5; window.__seat.push(seated()); window.__cam(); };
  return g.plan.region.name + ' · stage ' + n + ' · ' + g.leg.kind + ' · ' + g.mood + ' · ' + seated() + ' riders';
}"""
STEP = "() => { window.__step(); window.__g.render(); }"
SCORE = {"takedown": 1.0, "pickup": 0.25, "stop": 0.8}

def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__c0 = window.__coach; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__coach === window.__c0 && window.__coach.mode === 'attract'"): return

BAD = {"dropped", "hurt", "heart", "fail", "stolen", "missed"}


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="coachclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=cliffhanger-coach", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__coach && window.__coach.mode === 'attract'", timeout=900000)
        settle(pg)
        print("scene", pg.evaluate(SETUP, [STAGE, KIND, MOOD, COACH]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, flush=True)
        ev = pg.evaluate("() => window.__ev.filter((e) => e[0] > 0)")
        seat = pg.evaluate("() => window.__seat")
        b.close()
    L = int(CLIP * FPS); best, start = -1e9, 0
    for s in range(0, n - L + 1, 5):
        a, z = s / FPS, (s + L) / FPS
        k = sum(SCORE.get(e, 0) * (1.3 if a + 0.8 <= t < z - 1.2 else 1) for t, e in ev if a <= t < z)
        # never a miss: a rider dropped, a crash or a lost heart anywhere in (or just before) the clip
        if any(e in BAD for t, e in ev if a - 1.0 <= t < z): k -= 100
        k += min(seat[s:s + L]) * 0.15
        if k > best: best, start = k, s
    print("events", {e: sum(1 for _, x in ev if x == e) for e in set(x for _, x in ev)}, "clip from", start / FPS, "s scoring", round(best, 2), flush=True)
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
