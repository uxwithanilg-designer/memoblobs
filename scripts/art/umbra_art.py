"""Umbra Legion key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), loads a stage (stage n is realm (n - 1) % 12), gives the knight a late-game loadout and a big shadow
legion, and lets the game's own bot fight until a battle is in full swing (or the realm lord is up). Then it freezes
the game and frames it: low behind the knight with the violet legion at his back and the enemy army charging in, face
to face with the boss, or wide over a realm's battlefield. The logo is set in the game's own type (Lilita One, as on
the home screen) by the page itself and captured with a clear background. Captures go to scripts/art/out/umbra. Then
lays them out as the site's pictures (a full-bleed battle with a dark violet edge, the UMBRA LEGION logo, pills and a
strip of realm snapshots) into public/games/umbra-legion/: cover.webp (1280x720), card.webp (600x800), poster.webp
(1000x1500), og.jpg (1200x630), and the small cover-sm.webp (640x360) and poster-sm.webp (640x960).

usage: PORT=3217 python scripts/art/umbra_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "umbra-legion")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "umbra")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, leg index, viewport, moment, framing)
SCENES = [
    ("hero", 1, 1, (1280, 720), "battle", "legion"),
    ("front", 5, 2, (1280, 720), "battle", "front"),
    ("boss", 6, -1, (1280, 720), "boss", "boss"),
    ("frost", 2, 1, (1280, 720), "battle", "wide"),
    ("dunes", 3, 1, (1280, 720), "battle", "wide"),
    ("marsh", 4, 1, (1280, 720), "battle", "wide"),
    ("forge", 6, 1, (1280, 720), "battle", "wide"),
    ("crystal", 8, 1, (1280, 720), "battle", "wide"),
    ("jungle", 9, 1, (1280, 720), "battle", "wide"),
    ("citadel", 12, 1, (1280, 720), "battle", "wide"),
    ("tall", 1, 1, (720, 1280), "battle", "legion"),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__umbra; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__umbra === window.__r0 && window.__umbra.mode === 'attract'"): return


HIDE = "(() => { const s = document.createElement('style'); s.id = 'hide'; s.textContent = 'body * { visibility: hidden !important; } canvas.ul-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
LOADOUT = "{ blade: 'moon', side: 'storm', bomb: 'thunder', bombKinds: ['soul', 'fire', 'thunder'], upgrades: { might: 6, vitality: 6, swift: 3, legion: 8, reach: 3, command: 4, greed: 2, recharge: 3 }, autoArise: true }"
START = """([n, legI]) => {
  const g = window.__umbra;
  g.stop();
  for (const k of ['onHud', 'onEvent', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.noOverlay = true;
  g.setLoadout(""" + LOADOUT + """);
  const L = legI < 0 ? stageLegs(n) - 1 : legI;
  g.load(n, L, 'attract');
  return g.plan.name + ' / leg ' + (L + 1) + ' ' + g.leg.kind + ' in ' + g.plan.realm.name;
  function stageLegs(n) { g.load(n, 0, 'attract'); return g.plan.legs.length; }
}"""
# play (the game's own bot) until the wanted moment comes up, topping up the legion as it goes
FIND = """([moment]) => {
  const g = window.__umbra, A = g.army;
  const shades = () => A.units.filter((u) => u.on && u.side === 1 && u.state !== 1);
  const foes = () => A.units.filter((u) => u.on && u.side === 0 && u.state !== 1);
  const grow = () => {
    const s = shades(); if (s.length >= Math.min(g.armyCap, 34)) return;
    const kinds = ['grunt', 'spear', 'brute', 'archer', 'rider', 'knight', 'grunt', 'spear', 'mage', 'brute'];
    const k = kinds[s.length % kinds.length], a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 5;
    const look = s[0] ? s[0].look : 'beast';
    A.spawn(1, k, look, '#c8a8ff', '#2a1a40', '#5a3a8a', g.kx + Math.sin(a) * d, g.kz + Math.cos(a) * d);
  };
  for (let i = 0; i < 30 * 360; i++) {
    g.frame(1 / 30); g.hp = g.maxHp; if (i % 10 === 0) grow();
    if (g.cine) continue;
    if (moment === 'boss') { if (g.phase === 'battle' && g.boss.on && g.boss.hp > 0 && g.phaseT > 6 && Math.hypot(g.boss.x - g.kx, g.boss.z - g.kz) < 16) return { ok: true, t: i / 30, foes: foes().length, shades: shades().length }; }
    else if (g.phase === 'battle' && g.phaseT > 5 && foes().length >= 14 && shades().length >= 18) {
      // the enemy close in front of the knight
      let near = 0; for (const u of foes()) if (Math.hypot(u.x - g.kx, u.z - g.kz) < 14) near++;
      if (near >= 8) return { ok: true, t: i / 30, foes: foes().length, shades: shades().length };
    }
  }
  return { ok: false, phase: g.phase, foes: foes().length, shades: shades().length };
}"""
SHOOT = """([framing]) => {
  const g = window.__umbra, cam = g.camera, A = g.army, W = g.world, tall = innerHeight > innerWidth;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.5); g.resize();
  g.cine = null;
  // where the enemy is: the middle of the foes near the knight
  let fx = 0, fz = 0, n = 0;
  for (const u of A.units) if (u.on && u.side === 0 && u.state !== 1 && Math.hypot(u.x - g.kx, u.z - g.kz) < 22) { fx += u.x; fz += u.z; n++; }
  if (g.boss.on && g.boss.hp > 0) { fx = g.boss.x; fz = g.boss.z; n = 1; }
  if (!n) { fx = g.kx + Math.sin(g.kYaw) * 10; fz = g.kz + Math.cos(g.kYaw) * 10; n = 1; } else { fx /= n; fz /= n; }
  const dx = fx - g.kx, dz = fz - g.kz, L = Math.max(0.01, Math.hypot(dx, dz)), ux = dx / L, uz = dz / L, sx = uz, sz = -ux;
  // the knight faces the enemy, mid-swing
  g.kYaw = Math.atan2(ux, uz); g.kYawMove = g.kYaw; g.kvx = ux * 4; g.kvz = uz * 4;
  g.swingT = g.swingDur * 0.42;
  // let the frame draw everyone in place (no time passes)
  g.frame(0.0001);
  const ky = g.kY;
  let C, T, fov;
  if (framing === 'legion') {
    // low behind the knight's shoulder: the legion around him, the enemy charging in
    C = [g.kx - ux * 7.5 + sx * 3.2, ky + 3.4, g.kz - uz * 7.5 + sz * 3.2]; T = [g.kx + ux * 6, ky + 1.6, g.kz + uz * 6]; fov = tall ? 70 : 50;
  } else if (framing === 'front') {
    // in front of the knight, looking back at him and his legion with the enemy around
    C = [g.kx + ux * 6.5 + sx * 2.5, ky + 2.6, g.kz + uz * 6.5 + sz * 2.5]; T = [g.kx - ux * 2, ky + 1.5, g.kz - uz * 2]; fov = tall ? 70 : 50;
  } else if (framing === 'boss') {
    const B = g.boss, h = B.h || 6;
    C = [g.kx - ux * 9 + sx * 4, ky + 3.2, g.kz - uz * 9 + sz * 4]; T = [B.x, B.y + h * 0.5, B.z]; fov = tall ? 72 : 54;
  } else {
    // wide and high over the battlefield, the realm's landmark beyond
    C = [g.kx - ux * 16 + sx * 9, ky + 11, g.kz - uz * 16 + sz * 9]; T = [g.kx + ux * 10, ky + 1, g.kz + uz * 10]; fov = tall ? 72 : 56;
  }
  const gy = W.height(C[0], C[2]) + 1.4; if (C[1] < gy) C[1] = gy;
  cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(C[0], C[1], C[2]); cam.lookAt(T[0], T[1], T[2]); cam.updateMatrixWorld();
  W.update(0.0001, cam, g.kx, g.kz, true);
  g.renderer.render(g.scene, cam);
  return { url: g.renderer.domElement.toDataURL('image/png'), realm: g.plan.realm.name, leg: g.leg.kind, d: +L.toFixed(1) };
}"""
LOGO = """([size]) => {
  document.getElementById('hide')?.remove();
  const st = document.createElement('style');
  st.textContent = `body > *:not(#artlogo) { display: none !important; } html, body { background: transparent !important; }
#artlogo { position: fixed; left: 0; top: 0; padding: 40px 70px 40px; display: flex; flex-direction: column; align-items: center; line-height: .86; }
#artlogo .a { font-family: var(--font-lilita), sans-serif; font-size: ${size}px; text-transform: uppercase; letter-spacing: .02em; background: linear-gradient(180deg, #fff6ff 0%, #d9b8ff 38%, #9a5aff 72%, #5a2ab8 100%); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: ${Math.max(6, Math.round(size / 15))}px #120a22; paint-order: stroke fill; filter: drop-shadow(0 8px 0 #0a0614) drop-shadow(0 0 26px rgba(154, 90, 255, .55)); }
#artlogo .b { margin-top: ${Math.round(size * 0.06)}px; font-family: var(--font-lilita), sans-serif; font-size: ${Math.round(size * 0.46)}px; letter-spacing: .26em; text-transform: uppercase; background: linear-gradient(180deg, #fff8d8 0%, #ffd23a 55%, #d88a0a 100%); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: ${Math.max(5, Math.round(size / 20))}px #120a22; paint-order: stroke fill; filter: drop-shadow(0 6px 0 #0a0614); }
#artlogo svg { width: ${Math.round(size * 2.6)}px; height: ${Math.round(size * 0.3)}px; margin-top: ${Math.round(size * 0.04)}px; }`;
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'artlogo';
  d.innerHTML = '<span class="a">Umbra</span><svg viewBox="0 0 400 46" aria-hidden="true"><path d="M10 23 H160 M240 23 H390" stroke="#120a22" stroke-width="10" stroke-linecap="round"/><path d="M10 23 H160 M240 23 H390" stroke="#ffd23a" stroke-width="4" stroke-linecap="round"/><path d="M200 3 L222 23 L200 43 L178 23 Z" fill="#9a5aff" stroke="#120a22" stroke-width="5"/><path d="M200 12 L211 23 L200 34 L189 23 Z" fill="#fff0ff"/></svg><span class="b">Legion</span>';
  document.body.appendChild(d);
  return d.getBoundingClientRect().width;
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, stage, legI, (w, h), moment, framing in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=umbra-legion", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__umbra && window.__umbra.mode === 'attract'", timeout=900000)
            pg.evaluate(HIDE)
            settle(pg)
            for tries in range(3):
                print("load", name, pg.evaluate(START, [stage, legI]), flush=True)
                found = pg.evaluate(FIND, [moment]); print("find", found, flush=True)
                if found["ok"]: break
            info = pg.evaluate(SHOOT, [framing])
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(info.pop("url").split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        if not ONLY or "logo" in ONLY:
            for name, size in (("logo", 170), ("logo-tall", 160)):
                pg = b.new_page(viewport={"width": 1500, "height": 900}, device_scale_factor=1)
                pg.goto(f"http://localhost:{PORT}/play?g=umbra-legion", wait_until="domcontentloaded", timeout=900000)
                pg.wait_for_function("() => window.__umbra && window.__umbra.mode === 'attract'", timeout=900000)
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


def edge(img, side, size, color=(16, 8, 30), alpha=225):
    """a dark violet fade on one side, so the logo reads"""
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
    """the legion stripe along one edge: gold to violet to deep purple"""
    w = img.width; g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    stops = [(255, 210, 58), (154, 90, 255), (74, 30, 150)]
    for x in range(w):
        t = x / max(1, w - 1) * 2; i = min(1, int(t)); f = t - i; a, b = stops[i], stops[i + 1]
        d.line([(x, 0), (x, h)], fill=tuple(int(a[k] * (1 - f) + b[k] * f) for k in range(3)) + (255,))
    img.alpha_composite(g, (0, y))


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=3):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (214, 180, 255, 255)), 16); frame.alpha_composite(c, (border, border))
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
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=(10, 4, 20))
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
    VIO = ((122, 58, 232), (190, 92, 255)); GOLD = ((232, 150, 20), (255, 200, 60)); INK = (28, 14, 48)
    W, H = 1280, 720
    # the knight and his legion on the right, the logo on the left
    img = cover_fit(shot("hero"), W, H, 0.62, 0.5, 1.04).convert("RGBA")
    edge(img, "left", 560, alpha=210); edge(img, "bottom", 200, alpha=165)
    lg = logo(440); lx = 50; img.alpha_composite(lg, (lx, 26))
    ty = 26 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 12, "DEFEAT THEM · RAISE THEM", 22, VIO, center=True)
    pill(img, cx, ty + 62, "1200 STAGES · 12 REALMS · BOSSES", 22, INK, center=True)
    strip(img, ["frost", "forge", "boss"], 58, 548, 186, 104, 24)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("front"), W, H, 0.3, 0.5, 1.04).convert("RGBA")
    edge(img, "right", 600, alpha=215); edge(img, "bottom", 190, alpha=160)
    lg = logo(400); lx = W - lg.width - 60; img.alpha_composite(lg, (lx, 22))
    ty = 22 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 10, "SHADOW ARMY WAR 3D", 22, VIO, center=True)
    pill(img, cx, ty + 58, "1200 STAGES · 12 REALMS", 22, INK, center=True)
    strip(img, ["dunes", "crystal", "citadel"], W - 3 * 176 - 2 * 22 - 52, 470, 176, 100, 22)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 340, alpha=215); edge(img, "bottom", 170, alpha=150)
    lg = logo(380, True); img.alpha_composite(lg, ((W - lg.width) // 2, 16))
    pill(img, W // 2, 16 + lg.height + 8, "SHADOW ARMY WAR 3D", 18, VIO, center=True)
    stripe(img, 0, 5)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 600, alpha=220); edge(img, "bottom", 560, alpha=215)
    lg = logo(620, True); img.alpha_composite(lg, ((W - lg.width) // 2, 56))
    pill(img, W // 2, 56 + lg.height + 14, "DEFEAT THEM · RAISE THEM", 26, VIO, center=True)
    pill(img, W // 2, 56 + lg.height + 76, "1200 STAGES · 12 REALMS", 24, GOLD, (30, 14, 4), center=True)
    strip(img, ["marsh", "jungle", "boss"], 40, H - 300, 270, 160, 40)
    stripe(img, 0, 7)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
