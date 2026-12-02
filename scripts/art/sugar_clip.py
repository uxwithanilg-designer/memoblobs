"""Sugarfall hover clip, recorded frame by frame: the game's own loop is stopped and the script steps it exactly 1/25 s
per captured frame, so the clip is smooth however busy the computer is. The game's auto-player (window.__sugar.bot)
plays a real round — real swaps, cascades, specials and combos; in a boss round the boss reacts and strikes back.
Banners, toasts and the HUD are hidden. It writes <work dir>/raw.mp4, a contact sheet (2 frames a second) and
<work dir>/activity.txt; it prints the liveliest 5-second stretch with no round change in it. Look it over, then cut:
   python scripts/art/sugar_clip.py <base url> <work dir> [stage] [last round 0/1] [warm-up s] [capture s]
   python scripts/art/sugar_clip.py --cut <work dir> <start s>   -> public/games/sugarfall/preview.mp4"""
import os, sys, time, subprocess
import imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()
if sys.argv[1] == "--cut":
    work, start = sys.argv[2], float(sys.argv[3])
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "games", "sugarfall", "preview.mp4")
    subprocess.run([FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", f"{work}/raw.mp4", "-t", "5", "-an", "-vf", "fps=25,scale=640:360:flags=lanczos,format=yuv420p",
                    "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "24", "-movflags", "+faststart", dest], check=True)
    print("clip:", dest); sys.exit(0)
from playwright.sync_api import sync_playwright
BASE, WORK = sys.argv[1].rstrip("/"), sys.argv[2]
STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 30
LAST = (sys.argv[4] == "1") if len(sys.argv) > 4 else True
WARM = float(sys.argv[5]) if len(sys.argv) > 5 else 3
CAP = float(sys.argv[6]) if len(sys.argv) > 6 else 18
FPS = 25
os.makedirs(WORK + "/frames", exist_ok=True)
for f in os.listdir(WORK + "/frames"): os.remove(WORK + "/frames/" + f)
SETUP = r"""() => {
  const g = window.__sugar;
  g.stop(); g.setCine(true); g.setHints(false);
  g.bot = true; g.immortal = true;
  const fx = g.foeX > g.bx + g.bw ? (g.bx + g.bw / 2) * 0.72 + g.foeX * 0.28 : g.bx + g.bw / 2;
  g.clipCam = { x: fx, y: g.by + g.bh / 2, z: 1.2 };
  window.__step = () => { g.frame(1 / 25); };
  window.__act = () => { let a = 0; for (const p of g['parts']) if (p.on) a++; for (const f of g['fx']) if (f.on && f.started) a += 12; for (const t of g['txts']) if (t.on) a += 20; return a; };
  return 'ok';
}"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    ctx.add_init_script("localStorage.setItem('momoblobs-sugar', JSON.stringify({ state: { stage: %d, round: 0, seenHelp: true }, version: 1 }))" % STAGE)
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    page.goto(BASE + "/play?g=sugarfall", wait_until="domcontentloaded", timeout=300000)
    page.wait_for_function("() => !!(window.__sugar && document.querySelector('.sf-cta'))", timeout=300000, polling=1000)
    time.sleep(2)
    page.evaluate("() => document.querySelector('.sf-cta').click()")
    page.wait_for_function("() => window.__sugar.mode === 'idle'", timeout=60000, polling=200)
    if LAST:
        page.evaluate("() => { const g = window.__sugar; g.play(g.plan.n, g.plan.rounds - 1); }")
        time.sleep(1.0)
        page.wait_for_function("() => window.__sugar.mode === 'idle' && window.__sugar.rp && window.__sugar.rp.r === window.__sugar.plan.rounds - 1", timeout=60000, polling=200)
    page.add_style_tag(content="nextjs-portal,.sf-hud,.sf-boosts,.sf-keys,.sf-banner,.sf-intro,.sf-toast,.sf-tip,.sf-fail{display:none!important} [aria-label*='ause'],[aria-label*='enu']{display:none!important}")
    print(page.evaluate(SETUP), flush=True)
    page.evaluate(f"() => {{ for (let i = 0; i < {int(WARM * FPS)}; i++) window.__step(); }}")
    n = int(CAP * FPS); t0 = time.time(); act = []
    for i in range(n):
        a = page.evaluate("() => { window.__step(); return [window.__act(), window.__sugar.mode, window.__sugar.rp ? window.__sugar.rp.r : -1]; }")
        act.append(a)
        page.locator(".sf-view canvas").screenshot(path=f"{WORK}/frames/f{i:04d}.jpg", type="jpeg", quality=92)
        if i % 100 == 0: print(" frame", i, "%.0fs" % (time.time() - t0), flush=True)
    print("captured", n, "frames; errors:", errs[:5], flush=True)
    b.close()
with open(f"{WORK}/activity.txt", "w") as f:
    for i, (a, m, r) in enumerate(act): f.write(f"{i / FPS:.2f} {a} {m} {r}\n")
# the liveliest 5 s with no round change (no intro / clear / loading in it)
W = 5 * FPS; best, bi = -1, 0
for s in range(0, max(1, len(act) - W)):
    win = act[s:s + W]
    if any(m in ("intro", "clear", "loading", "fail") for _, m, _ in win) or len(set(r for _, _, r in win)) > 1: continue
    v = sum(a for a, _, _ in win)
    if v > best: best, bi = v, s
print(f"best start: {bi / FPS:.2f}s (activity {best})", flush=True)
subprocess.run([FF, "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{WORK}/frames/f%04d.jpg", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", f"{WORK}/raw.mp4"], check=True)
subprocess.run([FF, "-v", "error", "-y", "-i", f"{WORK}/raw.mp4", "-vf", "fps=2,scale=320:180,tile=6x6", "-frames:v", "1", f"{WORK}/sheet.jpg"], check=True)
print("raw:", f"{WORK}/raw.mp4")
