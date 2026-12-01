"""Last Block Standing hover clip, recorded frame by frame: the game's own loop is stopped and the script steps it
exactly 1/25 s per captured frame, so the clip is perfectly smooth however busy the computer is. The game's own bot
plays (window.__stand.bot): it turns to the zombie nearest the sights, fires, kites back from the closest, throws
grenades into packs and uses the hero's ability; the script also cycles power weapons and heroes' grenades so the clip
shows the best toys. Banners, toasts and the intro card are hidden (only the HUD shows). It writes <work dir>/raw.mp4
and a contact sheet (2 frames a second); look it over, then cut the card clip from the moment you pick:
   python scripts/art/stand_clip.py <base url> <work dir> [stage] [warmup s] [capture s] [hero]
   python scripts/art/stand_clip.py --cut <work dir> <start s>   -> public/games/last-block-standing/preview.mp4
<base url> is the live site or a local build (the dev server, or out/ served with clean URLs)."""
import os, sys, time, subprocess
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
FF = imageio_ffmpeg.get_ffmpeg_exe()
if sys.argv[1] == "--cut":
    work, start = sys.argv[2], float(sys.argv[3])
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "games", "last-block-standing", "preview.mp4")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    subprocess.run([FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", f"{work}/raw.mp4", "-t", "5", "-an", "-vf", "fps=25,scale=640:360:flags=lanczos,format=yuv420p",
                    "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26", "-movflags", "+faststart", dest], check=True)
    print("clip:", dest); sys.exit(0)
BASE, WORK = sys.argv[1].rstrip("/"), sys.argv[2]
STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 12
WARM = float(sys.argv[4]) if len(sys.argv) > 4 else 16
CAP = float(sys.argv[5]) if len(sys.argv) > 5 else 16
HERO = sys.argv[6] if len(sys.argv) > 6 else "jax"
FPS = 25
os.makedirs(WORK + "/frames", exist_ok=True)
for f in os.listdir(WORK + "/frames"): os.remove(WORK + "/frames/" + f)
SETUP = r"""() => {
  const g = window.__stand;
  g.stop(); g.setCine(false); g.bot = true; g.autoFire = true;
  const st = { pwT: 3, pw: 0, packT: 0 };
  const TYPES = ['walker', 'walker', 'runner', 'walker', 'brute', 'boomer', 'crawler', 'walker', 'runner', 'spitter'];
  const PW = ['minigun', 'rocket', 'laser', 'doom'];
  const dt = 1 / 25;
  window.__step = () => {
    if (g.mode === 'intro') g.skipIntro();
    if (g.mode === 'play') {
      g.hero.hp = g.hero.maxHp;
      if ((st.pwT -= dt) <= 0) { st.pwT = 5; g.power = { id: PW[st.pw++ % PW.length], t: 25 }; g.selectSlot(2); }
      // keep a crowd coming at the hero (the bot fights them for real)
      if ((st.packT -= dt) <= 0 && g.horde.alive < 28) {
        st.packT = 1.1;
        const H = g.hero, a = g.yaw + (Math.random() - 0.5) * 0.9, d = 11 + Math.random() * 8;
        for (let k = 0; k < 5; k++) g['spawnOne'](TYPES[Math.floor(Math.random() * TYPES.length)], H.x + Math.sin(a) * d + (Math.random() - 0.5) * 5, H.z + Math.cos(a) * d + (Math.random() - 0.5) * 5, Math.random() < 0.3);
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
    ctx.add_init_script("localStorage.setItem('momoblobs-stand', JSON.stringify({ state: { stage: %d, hero: '%s', heroes: ['jax','mira','bruno','zed','kai','pip','luna','rosa','ozzy','nova'], guns: ['blaster','rattler','boomstick','ranger','twins','hammer'], loadout: ['hammer','boomstick'], seenHelp: true, cine: false }, version: 1 }))" % (STAGE, HERO))
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    for attempt in range(3):
        try:
            page.goto(BASE + "/play?g=last-block-standing", wait_until="domcontentloaded", timeout=300000)
            page.wait_for_function("() => !!(window.__stand && document.querySelector('.lbs-play:not([disabled])'))", timeout=200000, polling=1000)
            break
        except Exception as e:
            print("load retry", attempt, str(e)[:80], flush=True)
    page.add_style_tag(content="nextjs-portal,.lbs-toast,.lbs-banner,.lbs-intro,.lbs-tip,.lbs-clear,.lbs-letter,.lbs-keys{display:none!important}")
    time.sleep(2)
    page.evaluate("() => document.querySelector('.lbs-play').click()"); time.sleep(1.5)
    print(page.evaluate(SETUP), flush=True)
    t0 = time.time()
    page.evaluate(f"() => {{ for (let i = 0; i < {int(WARM * FPS)}; i++) window.__step(); }}")
    print("warm-up done in %.0fs" % (time.time() - t0), page.evaluate("() => ({ mode: window.__stand.mode, alive: window.__stand.horde.alive, phase: window.__stand.phaseI })"), flush=True)
    n = int(CAP * FPS); t0 = time.time()
    for i in range(n):
        page.evaluate("() => window.__shot()")
        page.screenshot(path=f"{WORK}/frames/f{i:04d}.jpg", type="jpeg", quality=92)
        if i % 50 == 0: print(" frame", i, "%.0fs" % (time.time() - t0), flush=True)
    print("captured", n, "frames; errors:", errs[:5], flush=True)
    b.close()
subprocess.run([FF, "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{WORK}/frames/f%04d.jpg", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", f"{WORK}/raw.mp4"], check=True)
subprocess.run([FF, "-v", "error", "-y", "-i", f"{WORK}/raw.mp4", "-vf", "fps=2,scale=320:180,tile=6x5", "-frames:v", "1", f"{WORK}/sheet.jpg"], check=True)
print("raw:", f"{WORK}/raw.mp4")
