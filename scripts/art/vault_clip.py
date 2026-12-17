"""Vaultstrike's card clip (public/games/vaultstrike/preview.mp4), rendered frame by frame from the real game: headless
Chrome (muted) opens the player on the dev server (PORT, default 3000), starts a sector (the first arena of stage 1 by
default), lets the game's own test pilot fight it in first person (strafing, jumping, the Pulse SMG, headshots, bots
bursting into voxels) with the game's own camera and the crosshair over it. It steps the game exactly 1/30 s per frame
while it captures each frame (the page's buttons and panels hidden), so the clip is smooth however busy the computer
is. Of the stretch it renders it keeps the 5 seconds with the most going on (kills, headshots, streaks, jumps) and never
a fly-in, a banner or a respawn. Encoded like the other clips (640x360, H.264, silent, 30 fps).

usage: PORT=3263 python scripts/art/vault_clip.py [stage] [room] [seed]      (SHEET=path.jpg also writes a contact sheet)
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get("OUT") or os.path.join(ROOT, "public", "games", "vaultstrike", "preview.mp4")
PORT = os.environ.get("PORT", "3000")
STAGE = int(sys.argv[1]) if len(sys.argv) > 1 else 1
ROOM = int(sys.argv[2]) if len(sys.argv) > 2 else 1
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 11
FPS, CLIP, SPAN = 30, 5.0, float(os.environ.get("SPAN", "34"))
W, H = 960, 540
SETUP = """([n, room, seed]) => {
  const s = document.createElement('style');
  s.textContent = 'body * { visibility: hidden !important; } canvas.vs-canvas, .vs-cross, .vs-cross * { visibility: visible !important; } nextjs-portal { display: none !important; }';
  document.head.appendChild(s);
  // a seeded Math.random: the course, the bots and the pilot come out the same every run
  let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__vault;
  g.stop(); g.renderer.setPixelRatio(1.25); g.resize();
  g.god = true; g.camHold = true;
  window.__t = 0; window.__ev = []; window.__fr = [];
  const on = g.opts.onEvent; g.opts.onEvent = (e) => { window.__ev.push([window.__t, e.type, e.head ? 1 : 0, e.kill ? 1 : 0]); on(e); };
  g.setHero('pixa');
  g.attract(n, room); g.play(); g.bot = true;
  // past the fly-in: the clip is all play
  let w = 0; while ((g.mode !== 'play' || g.cine) && w < 30 * 20) { g.frame(1 / 30); w++; }
  for (let i = 0; i < 20; i++) g.frame(1 / 30);
  let air = false;
  window.__step = () => {
    g.frame(1 / 30); window.__t += 1 / 30;
    const near = g.foes.filter((f) => f.on && f.spawnT <= 0 && Math.hypot(f.x - g.pos.x, f.z - g.pos.z) < 26).length;
    window.__fr.push([g.mode, g.cine ? 1 : 0, !air && !g.grounded ? 1 : 0, g.fire ? 1 : 0, near]);
    air = !g.grounded;
  };
  return g.plan.world.name + ' · ' + g.course.rooms[g.roomI].plan.name + ' · ' + g.plan.label;
}"""
STEP = "() => { const g = window.__vault; window.__step(); return g.mode; }"


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="vaultclip-")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        pg = b.new_page(viewport={"width": W, "height": H})
        pg.goto(f"http://localhost:{PORT}/play?g=vaultstrike", wait_until="domcontentloaded", timeout=900000)
        pg.wait_for_function("() => window.__vault && window.__vault.plan", timeout=900000)
        pg.wait_for_timeout(1500)
        print("scene", pg.evaluate(SETUP, [STAGE, ROOM, SEED]), flush=True)
        n = int(SPAN * FPS)
        for i in range(n):
            mode = pg.evaluate(STEP)
            pg.screenshot(path=os.path.join(tmp, f"{i:05d}.png"))
            if i % 60 == 0: print("frame", i, mode, flush=True)
        ev = pg.evaluate("() => window.__ev"); fr = pg.evaluate("() => window.__fr")
        b.close()
    L = int(CLIP * FPS)
    kills = [(t, h) for t, kind, h, k in ev if kind == "hit" and k]
    heads = [t for t, kind, h, k in ev if kind == "hit" and h]
    streaks = [t for t, kind, *_ in ev if kind == "streak"]
    bad = [t for t, kind, *_ in ev if kind in ("died", "respawn", "room", "roomClear", "stage", "boss")]
    best, start = -1e9, 0
    for s in range(0, n - L + 1, 3):
        win = fr[s:s + L]
        if any(m != "play" or c for m, c, *_ in win): continue
        a, b2 = s / FPS, (s + L) / FPS
        if any(a - 0.4 <= t <= b2 + 0.2 for t in bad): continue
        k = sum(1 for t, _ in kills if a <= t <= b2); hd = sum(1 for t in heads if a <= t <= b2); st = sum(1 for t in streaks if a <= t <= b2)
        jumps = sum(x[2] for x in win); firing = sum(x[3] for x in win) / L; crowd = sum(min(x[4], 6) for x in win) / L
        sc = k * 4 + hd * 1.5 + st * 3 + min(jumps, 4) * 0.8 + firing * 3 + crowd * 0.8
        # a kill in the first second reads best: the action starts at once
        if any(a <= t <= a + 1.0 for t, _ in kills): sc += 2
        if sc > best: best, start = sc, s
    print("kills", len(kills), "clip from", start / FPS, "s score", round(best, 2), flush=True)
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
