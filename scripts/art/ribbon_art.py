"""Ribbon Rush key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), loads a heat of the wanted kind in one of the twelve worlds, lets the game's own autopilot race until the
wanted moment comes up (flying off a jump, upside down at the top of a loop, a rival pack on the tail, the boss ahead,
or just carving a fast bend), then freezes it and frames it from a low cinematic angle: in front of the car with the
track, the sky and the world behind, outside a loop, or high and wide over the ribbon of track. The logo is set in the
game's own type (Lilita One, as on the home screen) by the page itself and captured with a clear background. Captures
go to scripts/art/out/ribbon. Then lays them out as the site's pictures (a full-bleed scene with a deep-indigo edge,
the RIBBON / RUSH logo with its ribbon swoosh, pills and a strip of world snapshots) into public/games/ribbon-rush/:
cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630), and the small cover-sm.webp
(640x360) and poster-sm.webp (640x960).

usage: PORT=3217 python scripts/art/ribbon_art.py [capture] [build]      (ONLY=loop,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "ribbon-rush")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "ribbon")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, heat kind, viewport, mood, moment, framing, car, side (1 / -1))
SCENES = [
    ("hero", 1, "stunt", (1280, 720), "golden", "air", "air", "comet", 1),
    ("loop", 1, "stunt", (1280, 720), "day", "loop", "loop", "comet", 1),
    ("pack", 5, "race", (1280, 720), "sunset", "pack", "pack", "phantom", 1),
    ("boss", 1, "boss", (1280, 720), "day", "boss", "boss", "comet", 1),
    ("canyon", 3, "race", (1280, 720), "day", "cruise", "wide", "dune", -1),
    ("alpine", 2, "race", (1280, 720), "golden", "cruise", "front", "hornet", 1),
    ("sakura", 7, "race", (1280, 720), "golden", "cruise", "wide", "viper", 1),
    ("clouds", 9, "coins", (1280, 720), "day", "air", "air", "hornet", -1),
    ("volcano", 6, "stunt", (1280, 720), "night", "cruise", "wide", "titan", 1),
    ("coast", 4, "race", (1280, 720), "day", "cruise", "wide", "viper", 1),
    ("tall", 9, "coins", (720, 1280), "day", "air", "air", "hornet", -1),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__ribbon; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__ribbon === window.__r0 && window.__ribbon.mode === 'attract'"): return


HIDE = "(() => { const s = document.createElement('style'); s.id = 'hide'; s.textContent = 'body * { visibility: hidden !important; } canvas.rr-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
START = """([n, kind, mood, car]) => {
  const g = window.__ribbon;
  g.stop();
  for (const k of ['onHud', 'onEvent', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.opts.onHeat = () => false;
  g.noOverlay = true; g.moodOverride = mood; g.autopilot = true; g.bot = true; g.lives = 5;
  g.setLoadout({ car, gun: 'plasma', bomb: 'cluster', bombKinds: ['spike', 'cluster', 'strike'], upgrades: { engine: 8, nitro: 8, grip: 8, armor: 8, power: 8, magnet: 4, recharge: 4, luck: 2 }, autoFire: true, autoGas: true }, false);
  g.load(n, 0, 'intro');
  const ix = Math.max(0, g.plan.heats.findIndex((h) => h.kind === kind));
  if (ix > 0) g.load(n, ix, 'intro');
  return g.heat.kind + ' "' + g.heat.name + '" in ' + g.plan.theme.name + ' (' + Math.round(g.tr.n) + ' m)';
}"""
# race (the game's own autopilot) until the wanted moment comes up
FIND = """([moment]) => {
  const g = window.__ribbon, c = g.cs, F_LOOP = 16, F_TUNNEL = 32, F_WALLRIDE = 256;
  let w = 0; while (g.mode !== 'play' && w < 900) { g.frame(1 / 30); w++; }
  const fl = () => g.tr.flags[Math.max(0, Math.min(g.tr.n - 1, Math.round(c.s)))];
  let i = 0, ok = false;
  for (; i < 30 * 420 && g.mode === 'play'; i++) {
    g.frame(1 / 30); c.hp = c.max; g.lives = 5;
    if (g.cine && g.cine.kind !== 'loop' && g.cine.kind !== 'jump') continue;
    if (i < 30 * 4) continue;
    if (moment === 'air') { if (c.air && c.airT > 0.3 && g.cu.y > 0.86 && g.cp.y - g.world.groundAt(g.cp.x, g.cp.z) > 9) { ok = true; break; } }
    else if (moment === 'loop') { if (fl() & F_LOOP && g.cu.y < -0.9 && !c.air) { ok = true; break; } }
    else if (moment === 'pack') {
      let n = 0; for (const r of g.act.rivals) if (r.on && !r.out && r.wreck <= 0 && c.s - r.s > 3 && c.s - r.s < 22) n++;
      if (n >= 2 && !c.air && g.cu.y > 0.9 && !(fl() & F_TUNNEL)) { ok = true; break; }
    }
    else if (moment === 'boss') {
      const b = g.act.boss;
      if (g.act.bossOn() && b.s - c.s > 28 && b.s - c.s < 42 && !c.air && g.cu.y > 0.9 && i > 30 * 16) { ok = true; break; }
    }
    else { if (i > 30 * 14 && !c.air && c.v > 32 && g.cu.y > 0.93 && !(fl() & (F_TUNNEL | F_LOOP | F_WALLRIDE))) { ok = true; break; } }
  }
  g.cine = null; g.slow = 1;
  return { ok, secs: +(i / 30).toFixed(1), s: Math.round(c.s), v: Math.round(c.v * 3.6), air: c.air, up: +g.cu.y.toFixed(2) };
}"""
SHOOT = """([framing, side]) => {
  const g = window.__ribbon, cam = g.camera, c = g.cs, tall = innerHeight > innerWidth;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.5); g.resize();
  const sh = g.world.sun.shadow; if (g.world.sun.castShadow) { sh.mapSize.set(4096, 4096); if (sh.map) { sh.map.dispose(); sh.map = null; } }
  g.streaks.mesh.visible = false; g.act.boss.flash = 0;
  const P = g.cp, F = g.cf, U = g.cu, L = g.cl;
  const at = (a, u, l) => [P.x + F.x * a + U.x * u + L.x * l * side, P.y + F.y * a + U.y * u + L.y * l * side, P.z + F.z * a + U.z * u + L.z * l * side];
  let C, T, fov, free = false;
  if (framing === 'air') { C = at(tall ? 9.5 : 9, tall ? -1.4 : -1.2, tall ? 3.4 : 5.2); T = at(0, tall ? 2.2 : 1.1, tall ? 0.2 : 0.3); fov = tall ? 62 : 46; }
  else if (framing === 'front') { C = at(8.5, 1.3, 4); T = at(-1.5, 0.9, 0.4); fov = tall ? 60 : 46; }
  else if (framing === 'pack') { C = at(12, 2.6, 3.2); T = at(-8, 0.4, -0.4); fov = 42; }
  else if (framing === 'wide') { C = at(-15, 8.5, 11); T = at(30, -1, -3); fov = tall ? 66 : 54; }
  else if (framing === 'boss') {
    // behind the car on a long lens: the boss looming down the track ahead
    const b = g.act.boss; C = at(-9, 2.6, 2.4); T = [P.x * 0.15 + b.x * 0.85, P.y * 0.15 + b.y * 0.85 + 2.4, P.z * 0.15 + b.z * 0.85]; fov = tall ? 44 : 30;
  } else if (framing === 'loop') {
    // beside the loop, level with its middle (the car's up points at it), looking up at the car hanging upside down at the top
    C = at(2, 17, 30); T = at(0, 4, 0); fov = tall ? 62 : 52; free = true;
  }
  if (!free) C[1] = Math.max(C[1], g.world.groundAt(C[0], C[2]) + 1.2);
  cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.position.set(C[0], C[1], C[2]); cam.lookAt(T[0], T[1], T[2]); cam.updateMatrixWorld();
  g.world.follow(cam.position, P.x, P.y, P.z);
  g.render();
  return { url: g.renderer.domElement.toDataURL('image/png'), world: g.plan.theme.name, mood: g.mood };
}"""
LOGO = """([size, bar]) => {
  document.getElementById('hide')?.remove();
  const st = document.createElement('style');
  st.textContent = 'body > *:not(#artlogo) { display: none !important; } html, body { background: transparent !important; } #artlogo { position: fixed; left: 0; top: 0; padding: 40px 70px 40px; display: flex; flex-direction: column; align-items: center; line-height: .86; font-family: var(--font-lilita), sans-serif; text-transform: uppercase; font-style: italic; } #artlogo span { paint-order: stroke fill; transform: skewX(-8deg); } #artlogo .a { font-size: SIZE1px; letter-spacing: .04em; color: #ffffff; -webkit-text-stroke: S1px #120c3a; text-shadow: 0 O1px 0 #120c3a; } #artlogo .b { margin-top: -.02em; font-size: SIZE2px; background: linear-gradient(180deg, #ffe46a 0%, #ffb02a 40%, #ff4d6d 100%); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: S2px #120c3a; filter: drop-shadow(0 O2px 0 #2af0ff) drop-shadow(0 O3px 0 #120c3a); } #artlogo svg { width: BARpx; height: BARHpx; margin-top: 6px; overflow: visible; }'
    .replaceAll('SIZE1', String(Math.round(size * 0.5))).replaceAll('SIZE2', String(size)).replaceAll('S1', String(Math.max(3, Math.round(size / 22)))).replaceAll('S2', String(Math.max(4, Math.round(size / 17))))
    .replaceAll('O1', String(Math.round(size * 0.035))).replaceAll('O2', String(Math.round(size * 0.04))).replaceAll('O3', String(Math.round(size * 0.075))).replaceAll('BARH', String(Math.round(size * 0.2))).replaceAll('BAR', String(bar));
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'artlogo';
  d.innerHTML = '<span class="a">Ribbon</span><span class="b">Rush</span><svg viewBox="0 0 440 40" aria-hidden="true"><path d="M4 26 C70 6 120 38 180 18 S300 4 330 20 C352 32 374 6 360 4 C344 1 342 32 380 26 S430 12 436 14" fill="none" stroke="#120c3a" stroke-width="14" stroke-linecap="round"/><path d="M4 26 C70 6 120 38 180 18 S300 4 330 20 C352 32 374 6 360 4 C344 1 342 32 380 26 S430 12 436 14" fill="none" stroke="#2af0ff" stroke-width="7" stroke-linecap="round"/><path d="M4 26 C70 6 120 38 180 18" fill="none" stroke="#ff4d6d" stroke-width="7" stroke-linecap="round"/></svg>';
  document.body.appendChild(d);
  return d.getBoundingClientRect().width;
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, stage, kind, (w, h), mood, moment, framing, car, side in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=ribbon-rush", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__ribbon && window.__ribbon.mode === 'attract'", timeout=900000)
            pg.evaluate(HIDE)
            settle(pg)
            print("load", name, pg.evaluate(START, [stage, kind, mood, car]), flush=True)
            print("find", pg.evaluate(FIND, [moment]), flush=True)
            info = pg.evaluate(SHOOT, [framing, side])
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(info.pop("url").split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        if not ONLY or "logo" in ONLY:
            for name, size, bar in (("logo", 200, 520), ("logo-tall", 190, 480)):
                pg = b.new_page(viewport={"width": 1500, "height": 900}, device_scale_factor=1)
                pg.goto(f"http://localhost:{PORT}/play?g=ribbon-rush", wait_until="domcontentloaded", timeout=900000)
                pg.wait_for_function("() => window.__ribbon && window.__ribbon.mode === 'attract'", timeout=900000)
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


def edge(img, side, size, color=(14, 10, 52), alpha=225):
    """a deep-indigo fade on one side, so the logo reads"""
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
    """the holo stripe along one edge: coral to gold to cyan"""
    w = img.width; g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    stops = [(255, 77, 109), (255, 210, 58), (42, 240, 255)]
    for x in range(w):
        t = x / max(1, w - 1) * 2; i = min(1, int(t)); f = t - i; a, b = stops[i], stops[i + 1]
        d.line([(x, 0), (x, h)], fill=tuple(int(a[k] * (1 - f) + b[k] * f) for k in range(3)) + (255,))
    img.alpha_composite(g, (0, y))


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=3):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (240, 246, 255, 255)), 16); frame.alpha_composite(c, (border, border))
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
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=(10, 6, 36))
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
    CS = ((255, 77, 109), (255, 150, 50)); INK = (30, 24, 92)
    W, H = 1280, 720
    # the rally car flying past the floating islands on the right, the logo in the open sky on the left
    img = cover_fit(shot("clouds"), W, H, 0.7, 0.45, 1.06).convert("RGBA")
    edge(img, "left", 560, alpha=185); edge(img, "bottom", 200, alpha=150)
    lg = logo(470); lx = 44; img.alpha_composite(lg, (lx, 26))
    ty = 26 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 10, "LOOPS · JUMPS · WALL RIDES", 22, CS, center=True)
    pill(img, cx, ty + 60, "1200 STAGES · 12 WORLDS · BOSSES", 22, INK, center=True)
    strip(img, ["loop", "pack", "boss"], 58, 548, 186, 104, 24)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    # the car upside down at the top of a loop on the left, the logo on the right
    img = cover_fit(shot("loop"), W, H, 0.2, 0.5, 1.04).convert("RGBA")
    edge(img, "right", 600); edge(img, "bottom", 190, alpha=150)
    lg = logo(430); lx = W - lg.width - 40; img.alpha_composite(lg, (lx, 22))
    ty = 22 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 8, "STUNT TRACK RACER 3D", 22, CS, center=True)
    pill(img, cx, ty + 56, "1200 STAGES · 12 WORLDS", 22, INK, center=True)
    strip(img, ["pack", "sakura", "canyon"], W - 3 * 176 - 2 * 22 - 52, 470, 176, 100, 22)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 360, alpha=205); edge(img, "bottom", 170, alpha=140)
    lg = logo(390, True); img.alpha_composite(lg, ((W - lg.width) // 2, 16))
    pill(img, W // 2, 16 + lg.height + 6, "STUNT TRACK RACER 3D", 18, CS, center=True)
    stripe(img, 0, 5)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.56).convert("RGBA")
    edge(img, "top", 600, alpha=215); edge(img, "bottom", 560, alpha=210)
    lg = logo(650, True); img.alpha_composite(lg, ((W - lg.width) // 2, 56))
    pill(img, W // 2, 56 + lg.height + 12, "LOOPS · JUMPS · WALL RIDES", 26, CS, center=True)
    strip(img, ["loop", "clouds", "boss"], 40, H - 300, 270, 160, 40)
    stripe(img, 0, 7)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
