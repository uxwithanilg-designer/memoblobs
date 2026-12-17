"""Grinjack key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT, default
3000), loads a floor of a stage (each stage is one of the twelve levels), lets the game's own bot play until the wanted
moment comes up (Grinjack hunting you down a straight hall, the Hum King in his arena, a creature in the beam, or just a
long lamp-lit hall), then freezes it and frames it: over your shoulder with the flashlight on him, from the front as
you run with him behind you, through your own eyes, or down the hall. The logo is set in the game's own type (Lilita
One, as on the home screen) by the page itself and captured with a clear background. Captures go to
scripts/art/out/grin. Then lays them out as the site's pictures (a full-bleed scene with a dark warm edge, the
GRINJACK logo with its grin and pills, and a strip of level snapshots) into public/games/grinjack-chase/:
cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630), and the small cover-sm.webp
(640x360) and poster-sm.webp (640x960).

usage: PORT=3217 python scripts/art/grin_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "grinjack-chase")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "grin")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, floor index, viewport, moment, framing, gun, lamp power)
SCENES = [
    ("hero", 1, 1, (1280, 720), "chase", "over", "prism", 0.5),
    ("front", 1, 1, (1280, 720), "chase", "front", "flash", 0.55),
    ("pov", 1, 1, (1280, 720), "chase", "pov", "arc", 0.6),
    ("boss", 1, 3, (1280, 720), "boss", "over", "flash", 0.7),
    ("pool", 3, 0, (1280, 720), "hall", "hall", "flash", 1.0),
    ("play", 4, 0, (1280, 720), "hall", "hall", "flash", 1.0),
    ("party", 6, 0, (1280, 720), "hall", "hall", "flash", 0.9),
    ("arcade", 9, 0, (1280, 720), "hall", "hall", "flash", 1.8),
    ("hotel", 8, 0, (1280, 720), "hall", "hall", "flash", 1.0),
    ("mall", 10, 0, (1280, 720), "hall", "hall", "flash", 1.0),
    ("tall", 1, 1, (720, 1280), "chase", "over", "prism", 0.5),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__grin; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__grin === window.__r0 && window.__grin.mode === 'attract'"): return


HIDE = "(() => { const s = document.createElement('style'); s.id = 'hide'; s.textContent = 'body * { visibility: hidden !important; } canvas.gj-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
START = """([n, fi, gun]) => {
  const g = window.__grin;
  g.stop();
  for (const k of ['onHud', 'onEvent', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.noOverlay = true; g.bot = true; g.autopilot = true; g.lives = 3;
  g.setLoadout({ gun, bomb: 'flashbang', bombKinds: ['flashbang', 'glow', 'decoy'], upgrades: { legs: 6, lungs: 6, battery: 6, armor: 6, light: 6, magnet: 4, luck: 2, ears: 4 }, autoFire: true, sens: 1 });
  g.load(n, fi, 'intro');
  let w = 0; while (g.mode !== 'play' && w < 1200) { g.frame(1 / 30); w++; }
  return g.plan.name + ' / ' + g.fp.name + ' (' + g.fp.kind + ') in ' + g.fp.level.name;
}"""
# play (the game's own bot) until the wanted moment comes up
FIND = """([moment]) => {
  const g = window.__grin, a = g.act, G = a.grin, f = g.floor, C = 4;
  const open = (t) => t === 0 || t === 2;
  // a straight, open run of cells between two points on the same row or column
  const straight = (x0, z0, x1, z1) => {
    const ax = Math.floor(x0 / C), az = Math.floor(z0 / C), bx = Math.floor(x1 / C), bz = Math.floor(z1 / C);
    if (ax === bx && az === bz) return true;
    if (ax === bx) { for (let z = Math.min(az, bz); z < Math.max(az, bz); z++) if (!open(f.hE[(z + 1) * f.w + ax])) return false; return Math.abs(x0 - x1) < 1.6; }
    if (az === bz) { for (let x = Math.min(ax, bx); x < Math.max(ax, bx); x++) if (!open(f.vE[az * (f.w + 1) + x + 1])) return false; return Math.abs(z0 - z1) < 1.6; }
    return false;
  };
  // how many open cells straight ahead of the player
  const ahead = () => {
    const fx = -Math.sin(g.yaw), fz = -Math.cos(g.yaw);
    let dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz > 0 ? 2 : 0);
    const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
    let x = Math.floor(g.px / C), z = Math.floor(g.pz / C), n = 0;
    for (; n < 12; n++) {
      const e = dir === 0 ? f.hE[z * f.w + x] : dir === 2 ? f.hE[(z + 1) * f.w + x] : dir === 1 ? f.vE[z * (f.w + 1) + x + 1] : f.vE[z * (f.w + 1) + x];
      if (!open(e)) break; x += DX[dir]; z += DZ[dir];
    }
    const along = Math.abs(Math.abs(fx) > Math.abs(fz) ? fz : fx);
    return along < 0.25 ? n : 0;
  };
  const crowd = () => { let n = 0; for (const e of a.ents) if (e.on && Math.hypot(e.x - g.px, e.z - g.pz) < 4) n++; return n; };
  let i = 0, ok = false;
  for (; i < 30 * 300; i++) {
    g.frame(1 / 30); g.hp = g.maxHp; g.lives = 3; g.battery = 100;
    if (g.mode !== 'play' || g.cine) continue;
    if (moment === 'boss') { g.bot = false; g.autopilot = false; }
    else if (i < 30 * 3) continue;
    const d = Math.hypot(G.x - g.px, G.z - g.pz);
    if (moment === 'chase') { if (G.on && G.state === 'hunt' && d > 4.5 && d < 9 && straight(g.px, g.pz, G.x, G.z) && !crowd()) { ok = true; break; } }
    else if (moment === 'boss') { g.bot = false; g.autopilot = false; if (g.fp.kind === 'boss' && G.on && G.hp > 0 && (G.airT || 0) <= 0 && d > 6 && d < 12) { ok = true; break; } }
    else { if (i > 30 * 8 && ahead() >= 4 && (!G.on || d > 14) && !crowd()) { ok = true; break; } }
  }
  return { ok, secs: +(i / 30).toFixed(1), d: +Math.hypot(G.x - g.px, G.z - g.pz).toFixed(1), state: G.state };
}"""
SHOOT = """([framing, power]) => {
  const g = window.__grin, cam = g.camera, G = g.act.grin, tall = innerHeight > innerWidth;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.5); g.resize();
  // how far you can go from (x, z) along (dx, dz) before a wall
  const room = (x, z, dx, dz, max) => Math.min(max, g.act.rayHit(x, 1.5, z, dx, 0, dz, max + 1).t);
  g.world.powerTarget = g.world.power = power; g.world.update(0.016, g.real, G.x, G.z, G.on, 0);
  const boss = g.fp.kind === 'boss', gh = boss ? 3.1 : 2.0;
  // you face Grinjack (or keep looking down the hall)
  let tx = G.x, tz = G.z;
  if (framing === 'hall') { tx = g.px - Math.sin(g.yaw) * 10; tz = g.pz - Math.cos(g.yaw) * 10; }
  const dx = tx - g.px, dz = tz - g.pz, L = Math.max(0.01, Math.hypot(dx, dz)), ux = dx / L, uz = dz / L, sx = -uz, sz = ux;
  g.yaw = Math.atan2(-ux, -uz);
  if (framing !== 'hall') G.yaw = Math.atan2(-ux, -uz);
  g.pitch = framing === 'pov' ? Math.atan2(gh - 1.62, L) * 0.6 : 0;
  g.updateCamera(0); g.act.gU.uFlash.value = 0;
  let C, T, fov;
  if (framing === 'pov') { C = null; fov = tall ? 78 : 70; }
  else if (framing === 'hall') { C = [g.px - ux * 1.2, 1.45, g.pz - uz * 1.2]; T = [g.px + ux * 8, 1.35, g.pz + uz * 8]; fov = tall ? 80 : 68; }
  else if (framing === 'front') {
    // in front of you as you run, Grinjack behind you down the hall
    const bk = Math.max(1.2, room(g.px, g.pz, -ux, -uz, 3.0) - 0.45), sd = Math.max(0, room(g.px - ux * bk, g.pz - uz * bk, sx, sz, 1.1) - 0.35);
    C = [g.px - ux * bk + sx * sd, 1.45, g.pz - uz * bk + sz * sd]; T = [g.px + ux * 5 - sx * 0.2, 1.7, g.pz + uz * 5 - sz * 0.2]; fov = tall ? 70 : 50;
    g.yaw = Math.atan2(ux, uz);
  } else {
    // over your shoulder: you in the near corner, Grinjack lit by your flashlight down the hall
    const back = Math.max(1.3, room(g.px, g.pz, -ux, -uz, boss ? 3.4 : 2.7) - 0.45), sd = Math.max(0, room(g.px - ux * back, g.pz - uz * back, sx, sz, 1.05) - 0.35);
    C = [g.px - ux * back + sx * sd, boss ? 2.0 : 1.75, g.pz - uz * back + sz * sd]; T = [tx - sx * 0.6, boss ? 2.4 : 1.6, tz - sz * 0.6]; fov = tall ? 64 : (boss ? 56 : 46);
  }
  // the explorer in third-person shots, posed mid-run with the flashlight up
  g.vm.visible = framing === 'pov'; g.avatar.visible = framing === 'over' || framing === 'front';
  g.poseAvatar(framing === 'front' ? 1 : 0.35);
  if (C) {
    cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(C[0], C[1], C[2]); cam.lookAt(T[0], T[1], T[2]); cam.updateMatrixWorld();
    // the flashlight from your hand onto him
    g.spot.position.set(g.px + ux * 0.3 + sx * 0.25, 1.45, g.pz + uz * 0.3 + sz * 0.25);
    g.spot.target.position.set(tx, framing === 'hall' ? 1.2 : gh * 0.7, tz); g.spot.target.updateMatrixWorld();
    g.spot.intensity = framing === 'hall' ? 8 : framing === 'front' ? 6 : boss ? 7 : 14;
  } else { cam.fov = fov; cam.updateProjectionMatrix(); }
  g.render();
  return { url: g.renderer.domElement.toDataURL('image/png'), level: g.fp.level.name, d: +L.toFixed(1) };
}"""
LOGO = """([size]) => {
  document.getElementById('hide')?.remove();
  const st = document.createElement('style');
  st.textContent = `body > *:not(#artlogo) { display: none !important; } html, body { background: transparent !important; }
#artlogo { position: fixed; left: 0; top: 0; padding: 40px 70px 40px; display: flex; flex-direction: column; align-items: center; line-height: .86; }
#artlogo .a { font-family: var(--font-lilita), sans-serif; font-size: ${size}px; text-transform: uppercase; background: linear-gradient(180deg, #fffbe6 0%, #ffe36a 40%, #f2a81a 78%, #c86a0a 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 ${Math.round(size * 0.05)}px 0 #1a1206) drop-shadow(0 0 3px #1a1206) drop-shadow(0 0 2px #1a1206); }
#artlogo svg { width: ${Math.round(size * 3.4)}px; height: ${Math.round(size * 0.34)}px; margin-top: 2px; }
#artlogo .b { font-family: var(--font-lilita), sans-serif; font-size: ${Math.round(size * 0.24)}px; letter-spacing: .32em; text-transform: uppercase; color: #d8b8ff; -webkit-text-stroke: ${Math.max(5, Math.round(size / 18))}px #1a1206; paint-order: stroke fill; margin-top: 6px; }`;
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'artlogo';
  let teeth = ''; for (let i = 0; i < 8; i++) { const x = 40 + i * 40; teeth += '<path d="M' + x + ' ' + (10 + Math.sin(i / 7 * Math.PI) * 14).toFixed(1) + ' l0 ' + (i % 2 ? 7 : -7) + '" stroke="#ffe36a" stroke-width="3" stroke-linecap="round"/>'; }
  d.innerHTML = '<span class="a">Grinjack</span><svg viewBox="0 0 360 34" aria-hidden="true"><path d="M8 6 Q180 52 352 6" fill="none" stroke="#1a1206" stroke-width="9" stroke-linecap="round"/><path d="M8 6 Q180 52 352 6" fill="none" stroke="#ffe36a" stroke-width="4" stroke-linecap="round"/>' + teeth + '</svg><span class="b">Backrooms Chase</span>';
  document.body.appendChild(d);
  return d.getBoundingClientRect().width;
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, stage, fi, (w, h), moment, framing, gun, power in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=grinjack-chase", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__grin && window.__grin.mode === 'attract'", timeout=900000)
            pg.evaluate(HIDE)
            settle(pg)
            for tries in range(4):
                print("load", name, pg.evaluate(START, [stage, fi, gun]), flush=True)
                found = pg.evaluate(FIND, [moment]); print("find", found, flush=True)
                if found["ok"]: break
            info = pg.evaluate(SHOOT, [framing, power])
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(info.pop("url").split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        if not ONLY or "logo" in ONLY:
            for name, size in (("logo", 170), ("logo-tall", 160)):
                pg = b.new_page(viewport={"width": 1500, "height": 900}, device_scale_factor=1)
                pg.goto(f"http://localhost:{PORT}/play?g=grinjack-chase", wait_until="domcontentloaded", timeout=900000)
                pg.wait_for_function("() => window.__grin && window.__grin.mode === 'attract'", timeout=900000)
                pg.evaluate(LOGO, [size]); pg.wait_for_timeout(600)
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


def edge(img, side, size, color=(22, 15, 6), alpha=225):
    """a dark warm fade on one side, so the logo reads"""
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
    """the found-footage stripe along one edge: mustard to orange to violet"""
    w = img.width; g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    stops = [(255, 225, 74), (242, 140, 30), (138, 74, 232)]
    for x in range(w):
        t = x / max(1, w - 1) * 2; i = min(1, int(t)); f = t - i; a, b = stops[i], stops[i + 1]
        d.line([(x, 0), (x, h)], fill=tuple(int(a[k] * (1 - f) + b[k] * f) for k in range(3)) + (255,))
    img.alpha_composite(g, (0, y))


def rec(img, x, y, size):
    """the camcorder REC mark in a corner"""
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    d.ellipse([x, y + size * 0.18, x + size * 0.8, y + size * 0.98], fill=(255, 60, 60))
    d.text((x + size * 1.15, y), "REC", font=f, fill=(255, 250, 235), stroke_width=max(2, size // 9), stroke_fill=(26, 18, 6))


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=3):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (255, 236, 160, 255)), 16); frame.alpha_composite(c, (border, border))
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
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=(20, 12, 4))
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
    VIO = ((138, 74, 232), (196, 92, 220)); INK = (44, 30, 10)
    W, H = 1280, 720
    # Grinjack down the hall in your flashlight on the right, the logo on the left
    img = cover_fit(shot("hero"), W, H, 0.65, 0.5, 1.04).convert("RGBA")
    edge(img, "left", 560, alpha=200); edge(img, "bottom", 200, alpha=160)
    lg = logo(500); lx = 40; img.alpha_composite(lg, (lx, 30))
    ty = 30 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 12, "RUN · HIDE · LIGHT HIM UP", 22, VIO, center=True)
    pill(img, cx, ty + 62, "1200 STAGES · 12 LEVELS · BOSSES", 22, INK, center=True)
    strip(img, ["pool", "play", "boss"], 58, 548, 186, 104, 24)
    rec(img, W - 130, 26, 30)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    # running from him on the left, the logo on the right
    img = cover_fit(shot("front"), W, H, 0.3, 0.5, 1.04).convert("RGBA")
    edge(img, "right", 600, alpha=215); edge(img, "bottom", 190, alpha=160)
    lg = logo(450); lx = W - lg.width - 40; img.alpha_composite(lg, (lx, 26))
    ty = 26 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 10, "BACKROOMS ESCAPE 3D", 22, VIO, center=True)
    pill(img, cx, ty + 58, "1200 STAGES · 12 LEVELS", 22, INK, center=True)
    strip(img, ["party", "hotel", "mall"], W - 3 * 176 - 2 * 22 - 52, 470, 176, 100, 22)
    rec(img, 28, 24, 28)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 340, alpha=215); edge(img, "bottom", 170, alpha=150)
    lg = logo(420, True); img.alpha_composite(lg, ((W - lg.width) // 2, 18))
    pill(img, W // 2, 18 + lg.height + 8, "BACKROOMS ESCAPE 3D", 18, VIO, center=True)
    stripe(img, 0, 5)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.52).convert("RGBA")
    edge(img, "top", 600, alpha=220); edge(img, "bottom", 560, alpha=215)
    lg = logo(680, True); img.alpha_composite(lg, ((W - lg.width) // 2, 60))
    pill(img, W // 2, 60 + lg.height + 14, "RUN · HIDE · LIGHT HIM UP", 26, VIO, center=True)
    strip(img, ["pool", "hotel", "boss"], 40, H - 300, 270, 160, 40)
    rec(img, W - 150, 26, 34)
    stripe(img, 0, 7)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
