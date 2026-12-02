"""Moonblade Ninja hover clip, recorded frame by frame: the game's own loop is stopped and the script steps it exactly
1/25 s per captured frame, so the clip is smooth however busy the computer is. The game's auto-player
(window.__moon.bot) plays for real — runs, jumps, slashes combos, cuts arrows back, throws shuriken and fires its
special — and the script keeps the clan coming from ahead now and then, so the clip shows the best of the action. The
camera sits a little closer than in play. Banners, toasts and tips are hidden (the HUD shows). It writes
<work dir>/raw.mp4 and a contact sheet (2 frames a second); look it over, then cut the card clip:
   python scripts/art/moon_clip.py <base url> <work dir> [stage] [warm-up s] [capture s] [zoom]
   python scripts/art/moon_clip.py --cut <work dir> <start s>   -> public/games/moonblade-ninja/preview.mp4"""
import os, sys, time, subprocess
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
FF = imageio_ffmpeg.get_ffmpeg_exe()
if sys.argv[1] == "--cut":
    work, start = sys.argv[2], float(sys.argv[3])
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "games", "moonblade-ninja", "preview.mp4")
    subprocess.run([FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", f"{work}/raw.mp4", "-t", "5", "-an", "-vf", "fps=25,scale=640:360:flags=neighbor,format=yuv420p",
                    "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "24", "-movflags", "+faststart", dest], check=True)
    print("clip:", dest); sys.exit(0)
BASE, WORK = sys.argv[1].rstrip("/"), sys.argv[2]
STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 13
WARM = float(sys.argv[4]) if len(sys.argv) > 4 else 6
CAP = float(sys.argv[5]) if len(sys.argv) > 5 else 16
ZOOM = float(sys.argv[6]) if len(sys.argv) > 6 else 1.18
FPS = 25
os.makedirs(WORK + "/frames", exist_ok=True)
for f in os.listdir(WORK + "/frames"): os.remove(WORK + "/frames/" + f)
SETUP = r"""([n, zoom]) => {
  const g = window.__moon;
  g.stop(); g.setCine(true); g.load(n, 'intro', null); g.skipIntro();
  g.bot = true; g.immortal = true; g.botAssist = false;
  const st = { packT: 0 };
  const dt = 1 / 25;
  window.__step = () => {
    if (g.mode === 'play') {
      g.hp = g.maxHp; g.stars = Math.max(g.stars, 6);
      // now and then bring the clan round the front (they fight for real)
      if ((st.packT -= dt) <= 0) {
        st.packT = 2.4;
        if (!g.foes.some((f) => f.alive && f.active && f.x > g.x && f.x - g.x < 220)) {
          let n = 0;
          for (const f of g.foes) { if (n >= 2 || !f.alive || !f.active || f.def.fly || f.x < g.x + 300) continue; const x = g.x + 150 + n * 50; if (!g['standAt'](x, g.y + 2)) continue; f.x = f.home = x; f.y = g.y; f.alerted = true; f.st = 'chase'; n++; }
        }
      }
    }
    g.frame(dt);
    if (!g['cine']) g['zoomTo'] = zoom;
  };
  window.__shot = () => new Promise((r) => requestAnimationFrame(() => { window.__step(); requestAnimationFrame(() => r(true)); }));
  return 'ok';
}"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    ctx.add_init_script("localStorage.setItem('momoblobs-moon', JSON.stringify({ state: { stage: %d, seenHelp: true, cine: true }, version: 1 }))" % STAGE)
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    page.goto(BASE + "/play?g=moonblade-ninja", wait_until="domcontentloaded", timeout=300000)
    page.wait_for_function("() => !!(window.__moon && document.querySelector('.mn-cta'))", timeout=300000, polling=1000)
    time.sleep(3)
    page.evaluate("() => document.querySelector('.mn-cta').click()"); time.sleep(1.5)
    page.add_style_tag(content="nextjs-portal,.mn-toast,.mn-banner,.mn-intro,.mn-tip,.mn-clear,.mn-keys{display:none!important}")
    print(page.evaluate(SETUP, [STAGE, ZOOM]), flush=True)
    page.evaluate(f"() => {{ for (let i = 0; i < {int(WARM * FPS)}; i++) window.__step(); }}")
    n = int(CAP * FPS); t0 = time.time()
    for i in range(n):
        page.evaluate("() => window.__shot()")
        page.screenshot(path=f"{WORK}/frames/f{i:04d}.jpg", type="jpeg", quality=92)
        if i % 100 == 0: print(" frame", i, "%.0fs" % (time.time() - t0), flush=True)
    print("captured", n, "frames; errors:", errs[:5], flush=True)
    b.close()
subprocess.run([FF, "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{WORK}/frames/f%04d.jpg", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", f"{WORK}/raw.mp4"], check=True)
subprocess.run([FF, "-v", "error", "-y", "-i", f"{WORK}/raw.mp4", "-vf", "fps=2,scale=320:180,tile=6x6", "-frames:v", "1", f"{WORK}/sheet.jpg"], check=True)
print("raw:", f"{WORK}/raw.mp4")
