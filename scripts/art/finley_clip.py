"""Finley's Reef Rescue hover clip, recorded frame by frame: the game's own loop is stopped and the script steps it
exactly 1/25 s per captured frame, so the clip is smooth however busy the computer is. The game's auto-player
(window.__finley.bot) solves the rooms for real — pulls the right pins (water pours, lava turns to stone, sharks are
stranded), turns the pipes and picks the right riddle item — and the camera swims on to the next room. Banners, toasts
and tips are hidden (the HUD shows). It writes <work dir>/raw.mp4 and a contact sheet (2 frames a second); look it over,
then cut the card clip:
   python scripts/art/finley_clip.py <base url> <work dir> [stage] [room] [warm-up s] [capture s]
   python scripts/art/finley_clip.py --cut <work dir> <start s>   -> public/games/finleys-reef-rescue/preview.mp4"""
import os, sys, time, subprocess
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
FF = imageio_ffmpeg.get_ffmpeg_exe()
if sys.argv[1] == "--cut":
    work, start = sys.argv[2], float(sys.argv[3])
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "games", "finleys-reef-rescue", "preview.mp4")
    subprocess.run([FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", f"{work}/raw.mp4", "-t", "5", "-an", "-vf", "fps=25,scale=640:360:flags=neighbor,format=yuv420p",
                    "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "24", "-movflags", "+faststart", dest], check=True)
    print("clip:", dest); sys.exit(0)
BASE, WORK = sys.argv[1].rstrip("/"), sys.argv[2]
STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 6
ROOM = int(sys.argv[4]) if len(sys.argv) > 4 else 0
WARM = float(sys.argv[5]) if len(sys.argv) > 5 else 0.5
CAP = float(sys.argv[6]) if len(sys.argv) > 6 else 16
FPS = 25
os.makedirs(WORK + "/frames", exist_ok=True)
for f in os.listdir(WORK + "/frames"): os.remove(WORK + "/frames/" + f)
SETUP = r"""([n, room]) => {
  const g = window.__finley;
  g.stop(); g.setCine(true); g.load(n, 'intro', room); g['go']();
  g.bot = true;
  const dt = 1 / 25;
  window.__step = () => { g.frameStep(dt); };
  window.__shot = () => new Promise((r) => requestAnimationFrame(() => { window.__step(); requestAnimationFrame(() => r(true)); }));
  return g.plan.rooms.map((r) => r.kind).join(',');
}"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--use-angle=d3d11"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    ctx.add_init_script("window.__finleyQ = 'high'; localStorage.setItem('momoblobs-finley', JSON.stringify({ state: { stage: %d, seenHelp: true, cine: true }, version: 1 }))" % STAGE)
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    page.goto(BASE + "/play?g=finleys-reef-rescue", wait_until="domcontentloaded", timeout=300000)
    page.wait_for_function("() => !!(window.__finley && document.querySelector('.rf-cta'))", timeout=300000, polling=1000)
    time.sleep(3)
    page.evaluate("() => document.querySelector('.rf-cta').click()"); time.sleep(1.5)
    page.add_style_tag(content="nextjs-portal,.rf-toast,.rf-banner,.rf-intro,.rf-tip,.rf-clear,.rf-keys,.rf-acts{display:none!important}")
    print(page.evaluate(SETUP, [STAGE, ROOM]), flush=True)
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
