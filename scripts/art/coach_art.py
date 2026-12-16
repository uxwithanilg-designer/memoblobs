"""Cliffhanger Coach key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), loads a leg in one of the regions, lets the game's own autopilot drive until the deck is full of riders,
then freezes the moment and frames it from a low cinematic angle in front of the coach (the riders' faces, the cliff
road and the view behind), or beside a rider flying off in a bend, or past the coach at a boss. The logo is set in the
game's own type (Lilita One, as on the home screen) by the page itself and captured with a clear background. Captures
go to scripts/art/out/coach. Then lays them out as the site's pictures (a full-bleed scene with a deep-teal edge, the
CLIFFHANGER / COACH logo with its road stripe, pills and a strip of region snapshots) into
public/games/cliffhanger-coach/: cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg
(1200x630), and the small cover-sm.webp (640x360) and poster-sm.webp (640x960).

usage: PORT=3217 python scripts/art/coach_art.py [capture] [build]      (ONLY=coast,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "cliffhanger-coach")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "coach")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, leg (-1 = the boss leg), viewport, riders wanted on deck, mood, shot, coach, side (1 / -1 / 0 = the open side))
SCENES = [
    ("coast", 1, 0, (1280, 720), 7, "day", "hero", "sunny", 0),
    ("fling", 1, 2, (1280, 720), 7, "golden", "fling", "sunny", 0),
    ("boss", 1, -1, (1280, 720), 6, "sunset", "boss", "sunny", 0),
    ("canyon", 3, 0, (1280, 720), 7, "day", "hero", "safari", 0),
    ("sakura", 5, 0, (1280, 720), 7, "day", "hero", "trolley", 0),
    ("clouds", 11, 0, (1280, 720), 8, "golden", "hero", "skyliner", 0),
    ("fjord", 7, 0, (1280, 720), 7, "day", "hero", "alpine", 0),
    ("lava", 9, 0, (1280, 720), 7, "golden", "hero", "party", 0),
    ("tall", 1, 0, (720, 1280), 7, "golden", "hero", "sunny", 0),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__c0 = window.__coach; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__coach === window.__c0 && window.__coach.mode === 'attract'"): return

HIDE = "(() => { const s = document.createElement('style'); s.id = 'hide'; s.textContent = 'body * { visibility: hidden !important; } canvas.cc-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
START = """([n, leg, mood, coach]) => {
  const g = window.__coach;
  g.stop();
  for (const k of ['onHud', 'onEvent', 'onCoins', 'onLives']) g.opts[k] = () => {};
  g.noOverlay = true; g.moodOverride = mood; g.bot = true; g.lives = 5;
  g.setLoadout({ coach, gun: 'rocket', bomb: 'firework', bombKinds: ['banana', 'firework', 'thunder'], upgrades: { grip: 8, springs: 8, engine: 6, brakes: 6, armor: 8, power: 6, magnet: 4, luck: 2 }, autoFire: true, autoGas: true }, false);
  g.load(n, 0, 'intro');
  const ix = leg < 0 ? g.plan.legs.length - 1 : leg;
  if (ix > 0) g.load(n, ix, 'intro');
  return g.leg.kind + ' in ' + g.plan.region.name + ' (' + g.seats + ' seats)';
}"""
# drive (the game's own autopilot) until the deck has enough riders and the coach is rolling between stops
FILL = """([want, shot]) => {
  const g = window.__coach, c = g.cs, seated = () => g.riders.list.filter((r) => r.on && r.st === 'seat').length;
  let w = 0; while ((g.mode !== 'play' || g.cine) && w < 900) { g.frame(1 / 30); w++; }
  const need = Math.min(want, g.seats);
  let i = 0;
  for (; i < 30 * 600; i++) {
    g.frame(1 / 30); c.hp = c.max; g.lives = 5;
    if (shot === 'boss') { if (g.boss.on && !g.cine && i > 30 * 6 && seated() >= Math.min(need, 4)) break; continue; }
    // rolling between stops (no shelter in the frame), with the deck full (or as full as this leg gets)
    const clear = g.stops.every((st) => Math.abs(st.info.s - c.s) > 70);
    if ((seated() >= need || (i > 30 * 150 && seated() >= 5)) && clear && c.dock < 0 && c.v > 9 && !g.cine && i > 90) break;
  }
  if (shot === 'boss') for (let k = 0; k < 45; k++) { g.frame(1 / 30); c.hp = c.max; }
  g.cine = null; g.slow = 1;
  return { frames: i, seated: seated(), v: +c.v.toFixed(1) };
}"""
# a rider thrown off in a bend: a hard knock, then a few frames so they're in the air
FLING = """() => {
  const g = window.__coach, grip = g.opts.upgrades.grip; g.opts.upgrades.grip = 0; g.jolt(8, 0, 5);
  for (let i = 0; i < 10; i++) g.frame(1 / 30);
  g.opts.upgrades.grip = grip;
  g.cine = null; g.slow = 1;
  return g.riders.list.filter((r) => r.on && r.st === 'fly').length;
}"""
SHOOT = """([shot, side0]) => {
  const g = window.__coach, cam = g.camera, c = g.cs, o = g.origin, tall = innerHeight > innerWidth;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.5); g.resize();
  const sh = g.world.sun.shadow; if (g.world.sun.castShadow) { sh.mapSize.set(4096, 4096); if (sh.map) { sh.map.dispose(); sh.map = null; } }
  g.act.ringPool.mesh.visible = false; g.act.zonePool.mesh.visible = false;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), sx = Math.cos(c.yaw), sz = -Math.sin(c.yaw);
  const ground = (x, z) => g.world.groundAt(x, z);
  // the open side (sea, valley or drop) makes the best backdrop
  const open = (s) => -(ground(c.x + sx * s * 18, c.z + sz * s * 18) + ground(c.x + sx * s * 40, c.z + sz * s * 40));
  const side = side0 || (open(1) >= open(-1) ? 1 : -1);
  let cx, cy, cz, lx, ly, lz, fov;
  if (shot === 'fling') {
    let r = null; for (const q of g.riders.list) if (q.on && q.st === 'fly' && (!r || q.y > r.y)) r = q;
    const tx = r ? r.x : c.x, ty = r ? r.y : c.y + 3, tz = r ? r.z : c.z;
    cx = tx + sx * side * 8 + fx * 7; cz = tz + sz * side * 8 + fz * 7; cy = Math.max(ty + 0.5, c.y + 2.6);
    lx = (tx + c.x) / 2; ly = (ty + c.y + 2.4) / 2; lz = (tz + c.z) / 2; fov = tall ? 62 : 50;
  } else if (shot === 'boss' && g.boss.on) {
    const b = g.boss, dx = b.x - c.x, dz = b.z - c.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    cx = c.x - ux * 13 + uz * 5 * side; cz = c.z - uz * 13 - ux * 5 * side; cy = c.y + 4.2;
    lx = c.x * 0.4 + b.x * 0.6; lz = c.z * 0.4 + b.z * 0.6; ly = b.wy + 3; fov = tall ? 62 : 50;
  } else {
    // ahead of the coach and out to the open side, low: the riders' faces with the cliff road and the view behind
    const ahead = tall ? 13 : 12.5, out = tall ? 4.2 : 6.5;
    cx = c.x + fx * ahead + sx * side * out; cz = c.z + fz * ahead + sz * side * out; cy = c.y + (tall ? 4.4 : 3.4);
    lx = c.x - fx * 2 - sx * side * 1.2; lz = c.z - fz * 2 - sz * side * 1.2; ly = c.y + 2.6; fov = tall ? 60 : 46;
  }
  cy = Math.max(cy, ground(cx, cz) + 1.6);
  cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(cx - o.x, cy, cz - o.z); cam.lookAt(lx - o.x, ly, lz - o.z); cam.updateMatrixWorld();
  g.world.follow(new cam.position.constructor(cx, cy, cz), c.x, c.y, c.z, o);
  g.render();
  return { url: g.renderer.domElement.toDataURL('image/png'), seated: g.riders.list.filter((r) => r.on && r.st === 'seat').length, region: g.plan.region.name, mood: g.mood, side };
}"""
LOGO = """([size, bar]) => {
  document.getElementById('hide')?.remove();
  const st = document.createElement('style');
  st.textContent = 'body > *:not(#artlogo) { display: none !important; } html, body { background: transparent !important; } #artlogo { position: fixed; left: 0; top: 0; padding: 40px 60px 40px; display: flex; flex-direction: column; align-items: center; line-height: .86; font-family: var(--font-lilita), sans-serif; text-transform: uppercase; } #artlogo span { paint-order: stroke fill; } #artlogo .a { font-size: SIZE1px; letter-spacing: .03em; color: #fff7e0; -webkit-text-stroke: S1px #0b2230; text-shadow: 0 O1px 0 #0b2230; } #artlogo .b { margin-top: -.04em; font-size: SIZE2px; color: #ffd23a; -webkit-text-stroke: S2px #0b2230; text-shadow: 0 O2px 0 #ff6b4a, 0 O3px 0 #0b2230; } #artlogo .road { position: relative; width: BARpx; height: BARHpx; margin-top: 14px; border-radius: 8px; background: #2a3540; box-shadow: inset 0 0 0 S1px #0b2230, 0 O1px 0 #0b2230; overflow: hidden; } #artlogo .road i { position: absolute; left: 0; right: 0; top: 36%; height: 28%; background: repeating-linear-gradient(90deg, #ffd23a 0 26px, transparent 26px 48px); }'
    .replaceAll('SIZE1', String(Math.round(size * 0.48))).replaceAll('SIZE2', String(size)).replaceAll('S1', String(Math.max(3, Math.round(size / 22)))).replaceAll('S2', String(Math.max(4, Math.round(size / 17))))
    .replaceAll('O1', String(Math.round(size * 0.035))).replaceAll('O2', String(Math.round(size * 0.05))).replaceAll('O3', String(Math.round(size * 0.085))).replaceAll('BARH', String(Math.round(size * 0.12))).replaceAll('BAR', String(bar));
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'artlogo'; d.innerHTML = '<span class="a">Cliffhanger</span><span class="b">Coach</span><div class="road"><i></i></div>';
  document.body.appendChild(d);
  return d.getBoundingClientRect().width;
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, stage, leg, (w, h), want, mood, shot, coach, side in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=cliffhanger-coach", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__coach && window.__coach.mode === 'attract'", timeout=900000)
            pg.evaluate(HIDE)
            settle(pg)
            print("load", name, pg.evaluate(START, [stage, leg, mood, coach]), flush=True)
            print("fill", pg.evaluate(FILL, [want, shot]), flush=True)
            if shot == "fling": print("flying", pg.evaluate(FLING), flush=True)
            info = pg.evaluate(SHOOT, [shot, side])
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(info.pop("url").split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        if not ONLY or "logo" in ONLY:
            for name, size, bar in (("logo", 200, 560), ("logo-tall", 190, 520)):
                pg = b.new_page(viewport={"width": 1500, "height": 900}, device_scale_factor=1)
                pg.goto(f"http://localhost:{PORT}/play?g=cliffhanger-coach", wait_until="domcontentloaded", timeout=900000)
                pg.wait_for_function("() => window.__coach && window.__coach.mode === 'attract'", timeout=900000)
                pg.evaluate(LOGO, [size, bar]); pg.wait_for_timeout(500)
                pg.locator("#artlogo").screenshot(path=os.path.join(SHOTS, f"{name}.png"), omit_background=True)
                print("logo", name, flush=True)
                pg.close()
        b.close()


def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def logo(width, tall=False):
    im = Image.open(os.path.join(SHOTS, "logo-tall.png" if tall else "logo.png")).convert("RGBA")
    bb = im.getbbox(); im = im.crop(bb)
    return im.resize((width, int(im.height * width / im.width)), Image.LANCZOS)


def cover_fit(im, w, h, fx=0.5, fy=0.5, zoom=1.0):
    s = max(w / im.width, h / im.height) * zoom
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def edge(img, side, size, color=(8, 30, 42), alpha=225):
    """a deep-teal fade on one side, so the logo reads"""
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "right": d.line([(w - 1 - i, 0), (w - 1 - i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def stripe(img, y, h=6):
    """the road stripe along one edge: coral to sun to mint"""
    w = img.width; g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    stops = [(255, 107, 74), (255, 210, 58), (58, 240, 196)]
    for x in range(w):
        t = x / max(1, w - 1) * 2; i = min(1, int(t)); f = t - i; a, b = stops[i], stops[i + 1]
        d.line([(x, 0), (x, h)], fill=tuple(int(a[k] * (1 - f) + b[k] * f) for k in range(3)) + (255,))
    img.alpha_composite(g, (0, y))


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=3):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (255, 247, 224, 255)), 16); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, (0, 0, 0, 170)); sh.paste(dark, (15, 22), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(7))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def pill(img, x, y, text, size, bg, fg=(255, 255, 255), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=(6, 22, 32))
    if isinstance(bg, tuple) and len(bg) == 2:
        grad = Image.new("RGBA", (int(x1 - x0), int(y1 - y)), (0, 0, 0, 0)); gd = ImageDraw.Draw(grad)
        for xx in range(grad.width):
            t = xx / max(1, grad.width - 1); col = tuple(int(bg[0][k] * (1 - t) + bg[1][k] * t) for k in range(3)) + (255,)
            gd.line([(xx, 0), (xx, grad.height)], fill=col)
        m = Image.new("L", grad.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, grad.width - 1, grad.height - 1], (y1 - y) / 2, fill=255)
        img.paste(grad, (int(x0), int(y)), m)
    else:
        d.rounded_rectangle([x0, y, x1, y1], (y1 - y) / 2, fill=bg)
    d = ImageDraw.Draw(img); d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    CS = ((255, 107, 74), (255, 168, 40)); TEAL = (12, 44, 58)
    W, H = 1280, 720
    # the coach on the left, the logo in the open sky over the sea on the right
    img = cover_fit(shot("coast"), W, H, 0.1, 0.5, 1.08).convert("RGBA")
    edge(img, "right", 560, alpha=200); edge(img, "bottom", 200, alpha=160)
    lg = logo(460); lx = W - lg.width - 44; img.alpha_composite(lg, (lx, 30))
    ty = 30 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 10, "DRIVE · DON'T SPILL YOUR RIDERS", 22, CS, center=True)
    pill(img, cx, ty + 60, "1200 STAGES · 12 REGIONS · BOSSES", 22, TEAL, center=True)
    strip(img, ["canyon", "clouds", "boss"], W - 3 * 186 - 2 * 24 - 58, 548, 186, 104, 24)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("sakura"), W, H, 0.75, 0.5, 1.1).convert("RGBA")
    edge(img, "left", 600); edge(img, "bottom", 190, alpha=160)
    lg = logo(430); img.alpha_composite(lg, (40, 24))
    ty = 24 + lg.height
    pill(img, 52, ty + 8, "OPEN BUS DRIVING 3D", 22, CS)
    pill(img, 52, ty + 56, "1200 STAGES · 12 REGIONS", 22, TEAL)
    strip(img, ["fling", "fjord", "canyon"], 52, 470, 176, 100, 22)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.62).convert("RGBA")
    edge(img, "top", 380, alpha=215); edge(img, "bottom", 170, alpha=150)
    lg = logo(400, True); img.alpha_composite(lg, ((W - lg.width) // 2, 18))
    pill(img, W // 2, 18 + lg.height + 6, "OPEN BUS DRIVING 3D", 18, CS, center=True)
    stripe(img, 0, 5)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.58).convert("RGBA")
    edge(img, "top", 620, alpha=220); edge(img, "bottom", 560, alpha=215)
    lg = logo(660, True); img.alpha_composite(lg, ((W - lg.width) // 2, 60))
    pill(img, W // 2, 60 + lg.height + 12, "DRIVE · DON'T SPILL YOUR RIDERS", 26, CS, center=True)
    strip(img, ["fjord", "clouds", "boss"], 40, H - 300, 270, 160, 40)
    stripe(img, 0, 7)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
