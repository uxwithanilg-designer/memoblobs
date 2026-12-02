"""Blockshot Rivals hover clip, recorded frame by frame: the game's own loop is stopped and the script steps it exactly
1/25 s per captured frame, so the clip is perfectly smooth however busy the computer is. The game's own auto-player
plays in first person (window.__rivals.bot): it turns to the rival nearest the sights, fires, reloads, slides, jumps,
throws grenades and fires the agent's power, while it plays the round for real; the script keeps rivals coming from
the front now and then and hands it a supply weapon, so the clip shows the best of the arena. Banners, toasts and the
intro card are hidden (the HUD shows). It writes <work dir>/raw.mp4 and a contact sheet (2 frames a second); look it
over, then cut the card clip from the moment you pick:
   python scripts/art/rivals_clip.py <base url> <work dir> [stage] [round] [warmup s] [capture s] [agent] [gun]
   python scripts/art/rivals_clip.py --cut <work dir> <start s>   -> public/games/blockshot-rivals/preview.mp4
<base url> is the live site or a local build (the dev server, or out/ served with clean URLs)."""
import os, sys, time, subprocess
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
FF = imageio_ffmpeg.get_ffmpeg_exe()
if sys.argv[1] == "--cut":
    work, start = sys.argv[2], float(sys.argv[3])
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "games", "blockshot-rivals", "preview.mp4")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    subprocess.run([FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", f"{work}/raw.mp4", "-t", "5", "-an", "-vf", "fps=25,scale=640:360:flags=lanczos,format=yuv420p",
                    "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26", "-movflags", "+faststart", dest], check=True)
    print("clip:", dest); sys.exit(0)
BASE, WORK = sys.argv[1].rstrip("/"), sys.argv[2]
STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 1
ROUND = int(sys.argv[4]) if len(sys.argv) > 4 else 0
WARM = float(sys.argv[5]) if len(sys.argv) > 5 else 8
CAP = float(sys.argv[6]) if len(sys.argv) > 6 else 16
AGENT = sys.argv[7] if len(sys.argv) > 7 else "nova"
GUN = sys.argv[8] if len(sys.argv) > 8 else "ar"
FPS = 25
os.makedirs(WORK + "/frames", exist_ok=True)
for f in os.listdir(WORK + "/frames"): os.remove(WORK + "/frames/" + f)
SETUP = r"""(rd) => {
  const g = window.__rivals;
  g.stop(); g.setCine(false); g.load(g.stage, 'intro', { round: rd }); g.skipIntro(); g.frame(1 / 25);
  g.bot = true; g.autoFire = true;
  const st = { pwT: 7, pw: 0, packT: 0 };
  const PW = ['minigun', 'rocket', 'laser'];
  const dt = 1 / 25;
  window.__step = () => {
    if (g.mode === 'intro') g.skipIntro();
    if (g.mode === 'play' || g.mode === 'end') {
      g.me.hp = g.me.maxHp; g['countdown'] = 0;
      if ((st.pwT -= dt) <= 0) { st.pwT = 8; if (Math.random() < 0.55) { g.power = { id: PW[st.pw++ % PW.length], t: 6 }; g.selectSlot(2); } }
      // now and then bring a couple of rivals round the front (they fight for real)
      if ((st.packT -= dt) <= 0) {
        st.packT = 2.2;
        const me = g.me, a = g.yaw + (Math.random() - 0.5) * 0.7, d = 10 + Math.random() * 8;
        let n = 0;
        for (const b of g.bots.list) { if (n >= 2 || !b.alive || b.team === 0 && !g.match.ffa) continue; const dd = Math.hypot(b.x - me.x, b.z - me.z); if (dd < 20) continue; const x = me.x + Math.sin(a) * d + (Math.random() - 0.5) * 6, z = me.z + Math.cos(a) * d + (Math.random() - 0.5) * 6; if (g.field.hitsBox(x, z, 0.8) || Math.abs(x) > 38 || Math.abs(z) > 38) continue; b.x = x; b.z = z; b.y = g.field.floorAt(x, z, 3); n++; }
      }
    }
    g.frame(dt);
  };
  window.__shot = () => new Promise((r) => requestAnimationFrame(() => { window.__step(); requestAnimationFrame(() => r(true)); }));
  return 'ok';
}"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--enable-unsafe-swiftshader"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    ctx.add_init_script("localStorage.setItem('momoblobs-rivals', JSON.stringify({ state: { stage: %d, agent: '%s', agents: ['nova','brick','dash','patch','hawk','boom','jet','ghost','volt','blaze'], guns: ['ar','zip','boom','burst','bolt','kilo','hammer','bow','splat','dmr','drum','pulse','pistol','cannon','stars','twins'], primary: '%s', seenHelp: true, cine: false }, version: 1 }))" % (STAGE, AGENT, GUN))
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    for attempt in range(3):
        try:
            page.goto(BASE + "/play?g=blockshot-rivals", wait_until="domcontentloaded", timeout=300000)
            page.wait_for_function("() => !!(window.__rivals && document.querySelector('.rv-play:not([disabled])'))", timeout=200000, polling=1000)
            break
        except Exception as e:
            print("load retry", attempt, str(e)[:80], flush=True)
    page.add_style_tag(content="nextjs-portal,.rv-toast,.rv-banner,.rv-intro,.rv-tip,.rv-clear,.rv-letter,.rv-keys,.rv-count,.rv-elim{display:none!important}")
    time.sleep(2)
    page.evaluate("() => document.querySelector('.rv-play').click()"); time.sleep(1.5)
    print(page.evaluate(SETUP, ROUND), flush=True)
    t0 = time.time()
    page.evaluate(f"() => {{ for (let i = 0; i < {int(WARM * FPS)}; i++) window.__step(); }}")
    print("warm-up done in %.0fs" % (time.time() - t0), page.evaluate("() => ({ mode: window.__rivals.mode, alive: window.__rivals.bots.alive, round: window.__rivals.roundI })"), flush=True)
    n = int(CAP * FPS); t0 = time.time()
    for i in range(n):
        page.evaluate("() => window.__shot()")
        page.screenshot(path=f"{WORK}/frames/f{i:04d}.jpg", type="jpeg", quality=92)
        if i % 50 == 0: print(" frame", i, "%.0fs" % (time.time() - t0), flush=True)
    print("captured", n, "frames; errors:", errs[:5], flush=True)
    b.close()
subprocess.run([FF, "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{WORK}/frames/f%04d.jpg", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", f"{WORK}/raw.mp4"], check=True)
subprocess.run([FF, "-v", "error", "-y", "-i", f"{WORK}/raw.mp4", "-vf", "fps=2,scale=320:180,tile=6x6", "-frames:v", "1", f"{WORK}/sheet.jpg"], check=True)
print("raw:", f"{WORK}/raw.mp4")
