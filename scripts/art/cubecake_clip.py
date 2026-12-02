"""Cubecake Merge hover clip, recorded frame by frame: the game's own loop is stopped and the script steps it exactly
1/25 s per captured frame, so the clip is smooth however busy the computer is. A real stage is warmed up first with the
game's auto-player (window.__cubecake.bot) and a spread of candies is set out on the tray (the same staged showcase as
the store art), then it's recorded while the auto-player keeps playing for real: dropping
candies from the gumball machine and merging them up tier after tier with bursts of crumbs, the camera pushing in on
each new candy, customers being served and their coins flying to the counter. The HUD, banners, toasts and tips are
hidden and the camera is moved in on the shop (the order bubbles show). It writes <work dir>/raw.mp4 and a contact
sheet (2 frames a second); look it over, then cut the card clip:
   python scripts/art/cubecake_clip.py <base url> <work dir> [stage] [warm-up s] [capture s]
   python scripts/art/cubecake_clip.py --cut <work dir> <start s>   -> public/games/cubecake-merge/preview.mp4"""
import os, sys, time, subprocess
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
FF = imageio_ffmpeg.get_ffmpeg_exe()
if sys.argv[1] == "--cut":
    work, start = sys.argv[2], float(sys.argv[3])
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "games", "cubecake-merge", "preview.mp4")
    subprocess.run([FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", f"{work}/raw.mp4", "-t", "5", "-an", "-vf", "fps=25,scale=640:360:flags=neighbor,format=yuv420p",
                    "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "24", "-movflags", "+faststart", dest], check=True)
    print("clip:", dest); sys.exit(0)
BASE, WORK = sys.argv[1].rstrip("/"), sys.argv[2]
STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 31
WARM = float(sys.argv[4]) if len(sys.argv) > 4 else 10
CAP = float(sys.argv[5]) if len(sys.argv) > 5 else 16
FPS = 25
os.makedirs(WORK + "/frames", exist_ok=True)
for f in os.listdir(WORK + "/frames"): os.remove(WORK + "/frames/" + f)
SETUP = r"""async ([n, warm]) => {
  const g = window.__cubecake;
  g.stop(); g.setCine(false);
  await g.play(n);
  g.skipIntro(); g.frameStep(1 / 25);
  g.bot = true;
  g.warm(warm);
  g.showcase(0.62, 9); g.warm(0.6); g.botGap = 0.6;
  g.setCine(true);
  g.setInsets(0, 0, 0, 0); g.setInsets = () => undefined; g.pose(0.2, 0.45, 0);
  const dt = 1 / 25;
  window.__step = () => { g.frameStep(dt); };
  window.__shot = () => new Promise((r) => requestAnimationFrame(() => { window.__step(); requestAnimationFrame(() => r(true)); }));
  const b = g.board;
  return { stage: g.plan.n, shop: g.plan.shop.name, concept: g.plan.concept, mode: g.mode, top: b.maxTier, sugar: b.sugar };
}"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--use-angle=d3d11"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    ctx.add_init_script("window.__cubeQ = 'high'; localStorage.setItem('momoblobs-cubecake', JSON.stringify({ state: { stage: %d, seenHelp: true, cine: true, coins: 1240 }, version: 1 }))" % STAGE)
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    page.goto(BASE + "/play?g=cubecake-merge", wait_until="domcontentloaded", timeout=300000)
    page.wait_for_function("() => !!(window.__cubecake && document.querySelector('.cc-cta'))", timeout=300000, polling=1000)
    time.sleep(3)
    page.evaluate("() => document.querySelector('.cc-cta').click()"); time.sleep(1.5)
    page.add_style_tag(content="nextjs-portal,.cc-hud,.cc-bar,.cc-toast,.cc-banner,.cc-intro,.cc-tip,.cc-fail,.cc-keys{display:none!important} [aria-label*='ause'],[aria-label*='enu']{display:none!important}")
    time.sleep(0.6)
    print(page.evaluate(SETUP, [STAGE, WARM]), flush=True)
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
