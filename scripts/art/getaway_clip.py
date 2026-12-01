"""Getaway Gunner hover clip, recorded frame by frame: the game's own loop is stopped and the script steps it exactly
1/25 s per captured frame, so the clip is perfectly smooth however busy the computer is. A bot plays: it locks on to
the chaser nearest the crosshair, swings the aim to it and fires, switches power weapons every few seconds and lobs
cluster, shock, frost, sticky, TNT and rocket-barrage bombs into packs. Toasts and banners are hidden (only the HUD shows). It writes
<work dir>/raw.mp4 and a contact sheet (2 frames a second); look it over, then cut the card clip from the moment you pick:
   python scripts/art/getaway_clip.py <base url> <work dir> [stage] [warmup s] [capture s]
   python scripts/art/getaway_clip.py --cut <work dir> <start s>   -> public/games/getaway-gunner/preview.mp4
<base url> is the live site or a local build (the dev server, or out/ served with clean URLs)."""
import os, sys, time, subprocess
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
FF = imageio_ffmpeg.get_ffmpeg_exe()
if sys.argv[1] == "--cut":
    work, start = sys.argv[2], float(sys.argv[3])
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public", "games", "getaway-gunner", "preview.mp4")
    subprocess.run([FF, "-v", "error", "-y", "-ss", f"{start:.2f}", "-i", f"{work}/raw.mp4", "-t", "5", "-an", "-vf", "fps=25,scale=640:360:flags=lanczos,format=yuv420p",
                    "-c:v", "libx264", "-profile:v", "main", "-level", "3.1", "-preset", "slow", "-crf", "26", "-movflags", "+faststart", dest], check=True)
    print("clip:", dest); sys.exit(0)
BASE, WORK = sys.argv[1].rstrip("/"), sys.argv[2]
STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 2
WARM = float(sys.argv[4]) if len(sys.argv) > 4 else 14
CAP = float(sys.argv[5]) if len(sys.argv) > 5 else 14
FPS = 25
os.makedirs(WORK + "/frames", exist_ok=True)
for f in os.listdir(WORK + "/frames"): os.remove(WORK + "/frames/" + f)
SETUP = r"""() => {
  const g = window.__gg;
  g.stop();
  const st = { tgt: null, nadeT: 2, pwT: 0, pw: 0, bomb: 0 };
  const PW = ['thunder', 'minigun', 'rocket', 'inferno', 'gatling', 'mortar'], BOMBS = ['cluster', 'barrage', 'shock', 'sticky', 'tnt', 'frost'];
  const dt = 1 / 25;
  window.__step = () => {
    if (g.mode === 'intro') g.skipIntro();
    if (g.mode === 'play') {
      g.truck.hp = g.truck.maxHp;
      if ((st.pwT -= dt) <= 0) { st.pwT = 6; g.power = { id: PW[st.pw++ % PW.length], ammo: 999 }; g.selectSlot(3); }
      if (st.tgt && (st.tgt.state !== 'chase' || st.tgt.z < -90)) st.tgt = null;
      if (!st.tgt) { let bs = 1e9; for (const e of g.enemies) { if (e.state !== 'chase' || e.convoy || e.z < -80) continue; const p = g.ndcOf(e.x, e.y + 1, e.z); if (!p) continue; const s = Math.hypot(p[0] - g.aim.nx, p[1] - g.aim.ny) * 40 + Math.abs(e.z) * 0.3; if (s < bs) { bs = s; st.tgt = e; } } }
      const e = st.tgt;
      if (!e) { g.setFire(false); g.setAimNdc(g.aim.nx * 0.96, g.aim.ny * 0.96 - 0.004); }
      else {
        const p = g.ndcOf(e.x, e.y + e.def.hull.c[1] + 0.3, e.z + e.def.hull.c[2] * 0.5);
        if (p) { g.setAimNdc(g.aim.nx + (p[0] - g.aim.nx) * 0.2, g.aim.ny + (p[1] - g.aim.ny) * 0.2); g.setFire(Math.hypot(p[0] - g.aim.nx, p[1] - g.aim.ny) < 0.08); }
        if ((st.nadeT -= dt) <= 0 && Math.abs(e.z) < 30) { st.nadeT = 4 + Math.random() * 2; const b = BOMBS[st.bomb++ % BOMBS.length]; g.belt[b] = Math.max(1, g.belt[b]); g.bombSel = b; g.throwGrenade(); }
      }
    } else g.setFire(false);
    g.frame(dt);
  };
  window.__shot = () => new Promise((r) => requestAnimationFrame(() => { window.__step(); requestAnimationFrame(() => r(true)); }));
  return 'ok';
}"""
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--enable-unsafe-swiftshader"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    ctx.route("**/*", lambda r: r.abort() if any(h in r.request.url for h in ("googletagmanager", "google-analytics", "doubleclick")) else r.continue_())
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    for attempt in range(3):
        try:
            page.goto(BASE + "/play?g=getaway-gunner", wait_until="domcontentloaded", timeout=300000)
            page.wait_for_function("() => !!(window.__gg && document.querySelector('.gg-cta'))", timeout=150000, polling=1000)
            break
        except Exception as e:
            print("load retry", attempt, str(e)[:80], flush=True)
    page.add_style_tag(content="nextjs-portal,.gg-toastwrap,.gg-popwrap,.gg-skip,.gg-intro,.gg-clearwrap{display:none!important}")
    time.sleep(2)
    page.locator(".gg-cta").first.click(); time.sleep(1.5)
    page.evaluate(f"() => {{ window.__gg.load({STAGE}, 'intro'); }}"); time.sleep(0.5)
    print(page.evaluate(SETUP), flush=True)
    t0 = time.time()
    page.evaluate(f"() => {{ for (let i = 0; i < {int(WARM * FPS)}; i++) window.__step(); }}")
    print("warm-up done in %.0fs" % (time.time() - t0), page.evaluate("() => ({ mode: window.__gg.mode, foes: window.__gg.enemies.length, kills: window.__gg.runKills })"), flush=True)
    n = int(CAP * FPS); t0 = time.time()
    for i in range(n):
        page.evaluate("() => window.__shot()")
        page.screenshot(path=f"{WORK}/frames/f{i:04d}.jpg", type="jpeg", quality=92)
        if i % 50 == 0: print(" frame", i, "%.0fs" % (time.time() - t0), flush=True)
    print("captured", n, "frames;", "kills", page.evaluate("() => window.__gg.runKills"), "errors:", errs[:5], flush=True)
    b.close()
subprocess.run([FF, "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{WORK}/frames/f%04d.jpg", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", f"{WORK}/raw.mp4"], check=True)
subprocess.run([FF, "-v", "error", "-y", "-i", f"{WORK}/raw.mp4", "-vf", "fps=2,scale=320:180,tile=6x5", "-frames:v", "1", f"{WORK}/sheet.jpg"], check=True)
print("raw:", f"{WORK}/raw.mp4")
