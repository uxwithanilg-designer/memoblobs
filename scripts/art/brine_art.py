"""Brinefire Corsairs key art, made from the real game: headless Chrome (muted) opens the player on the dev server
(PORT, default 3000), loads a voyage (voyage n sails sea (n - 1) % 12), gives the captain a late-game ship and a full
crew, and lets the game's own bot sail and fight until a sea battle is in full swing (or the sea boss is up). Then it
fires a broadside, lets the shot fly for a moment, freezes the game and frames it: low off the stern quarter with the
guns blazing at an enemy ship alongside, ahead of the bow looking back at the ship and the enemy fleet, face to face
with the sea boss, or wide over the battle and the sea's islands. The logo is set in the game's own type (Lilita One,
as on the home screen) by the page itself and captured with a clear background. Captures go to
scripts/art/out/brine. Then lays them out as the site's pictures (a full-bleed sea battle with a deep-tide edge, the
BRINEFIRE CORSAIRS logo, pills and a strip of sea snapshots) into public/games/brinefire-corsairs/: cover.webp
(1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630), and the small cover-sm.webp (640x360)
and poster-sm.webp (640x960).

usage: PORT=3217 python scripts/art/brine_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "brinefire-corsairs")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "brine")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, voyage, mission index, viewport, moment, framing)
SCENES = [
    ("hero", 1, 0, (1280, 720), "battle", "stern"),
    ("front", 9, 0, (1280, 720), "battle", "bow"),
    ("boss", 7, -1, (1280, 720), "boss", "boss"),
    ("coral", 2, 0, (1280, 720), "battle", "wide"),
    ("floes", 4, 0, (1280, 720), "battle", "wide"),
    ("ember", 5, 0, (1280, 720), "battle", "wide"),
    ("ghost", 6, 0, (1280, 720), "battle", "wide"),
    ("monsoon", 10, 0, (1280, 720), "battle", "wide"),
    ("abyss", 11, 0, (1280, 720), "battle", "wide"),
    ("gilded", 9, 0, (1280, 720), "battle", "wide"),
    ("tall", 1, 0, (720, 1280), "battle", "stern"),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]


def settle(pg):
    """the dev build mounts the player twice: wait until the game on the page stays the same one for a while"""
    for _ in range(30):
        pg.evaluate("() => { window.__r0 = window.__brine; }")
        pg.wait_for_timeout(2500)
        if pg.evaluate("() => window.__brine === window.__r0 && window.__brine.mode === 'attract'"): return


HIDE = "(() => { const s = document.createElement('style'); s.id = 'hide'; s.textContent = 'body * { visibility: hidden !important; } canvas.bc-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
LOADOUT = "{ hull: 'galleon', shot: 'fire', special: 'mortar', upgrades: { cannons: 6, hullplate: 6, sails: 3, reload: 4, range: 3, crew: 4, greed: 2, rudder: 3 }, autoFire: true }"
START = """([n, legI]) => {
  const g = window.__brine;
  g.stop();
  for (const k of ['onHud', 'onEvent', 'onCoins', 'onLives', 'onCheckpoint', 'onTotals']) g.opts[k] = () => {};
  g.noOverlay = true;
  g.setLoadout(""" + LOADOUT + """, true);
  const L = legI < 0 ? stageLegs(n) - 1 : legI;
  g.load(n, L, 'attract');
  g.crewLv = 6; g.guns = Math.min(12, g.hull.guns + g.crewLv);
  return g.plan.name + ' / mission ' + (L + 1) + ' ' + g.leg.kind + ' in ' + g.plan.sea.name;
  function stageLegs(n) { g.load(n, 0, 'attract'); return g.plan.legs.length; }
}"""
# sail and fight (the game's own bot) until the wanted moment comes up
FIND = """([moment]) => {
  const g = window.__brine, M = g.me;
  const foes = () => g.fleet.ships.filter((s) => s.on && s.side === 0 && s.sink <= 0);
  for (let i = 0; i < 30 * 420; i++) {
    g.frame(1 / 30); g.hp = g.maxHp;
    if (g.cine) continue;
    if (moment === 'boss') { if (g.phase === 'battle' && g.boss.alive && g.phaseT > 6 && Math.hypot(g.boss.x - M.x, g.boss.z - M.z) < 46) return { ok: true, t: i / 30, foes: foes().length }; }
    else if (g.phase === 'battle' && g.phaseT > 4) {
      // an enemy ship alongside, abeam, inside cannon range, and more of the fleet around
      let side = 0, near = 0;
      for (const s of foes()) {
        const dx = s.x - M.x, dz = s.z - M.z, d = Math.hypot(dx, dz);
        if (d < 70) near++;
        const fwd = (dx * Math.sin(M.yaw) + dz * Math.cos(M.yaw)) / Math.max(1, d);
        if (d > 12 && d < 34 && Math.abs(fwd) < 0.45) side++;
      }
      if (side >= 1 && near >= 3) return { ok: true, t: i / 30, foes: foes().length, near };
    }
  }
  return { ok: false, phase: g.phase, foes: foes().length };
}"""
SHOOT = """([framing]) => {
  const g = window.__brine, cam = g.camera, M = g.me, W = g.world, tall = innerHeight > innerWidth;
  // the nearest enemy abeam: fire the broadside at it and let the shot fly
  let T = null, best = 1e9;
  for (const s of g.fleet.ships) if (s.on && s.side === 0 && s.sink <= 0) { const d = Math.hypot(s.x - M.x, s.z - M.z); if (d < best) { best = d; T = s; } }
  if (framing !== 'boss' && framing !== 'wide') { g.fireAll(true); for (let i = 0; i < 9; i++) { g.frame(1 / 30); g.hp = g.maxHp; } }
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.5); g.resize();
  g.cine = null;
  let fx, fz;
  if (g.boss.alive) { fx = g.boss.x; fz = g.boss.z; } else if (T) { fx = T.x; fz = T.z; } else { fx = M.x + Math.sin(M.yaw) * 30; fz = M.z + Math.cos(M.yaw) * 30; }
  const fwx = Math.sin(M.yaw), fwz = Math.cos(M.yaw);
  const dx = fx - M.x, dz = fz - M.z, L = Math.max(0.01, Math.hypot(dx, dz)), ux = dx / L, uz = dz / L;
  const my = W.waterY(M.x, M.z);
  let C, Tg, fov;
  if (framing === 'stern') {
    // low off the stern quarter on the far side from the enemy: our guns blazing at the ship alongside
    C = [M.x - fwx * 20 - ux * 15, my + 10.5, M.z - fwz * 20 - uz * 15]; Tg = [(M.x + fx) / 2 + fwx * 4, my + 3, (M.z + fz) / 2 + fwz * 4]; fov = tall ? 64 : 48;
  } else if (framing === 'bow') {
    // ahead of the bow, looking back at our ship with the enemy beyond
    C = [M.x + fwx * 26 - ux * 9, my + 6.5, M.z + fwz * 26 - uz * 9]; Tg = [M.x + ux * 6, my + 4, M.z + uz * 6]; fov = tall ? 66 : 50;
  } else if (framing === 'boss') {
    const B = g.boss, h = B.h || 10;
    C = [M.x - ux * 22 - fwx * 6, my + 6, M.z - uz * 22 - fwz * 6]; Tg = [B.x, W.waterY(B.x, B.z) + h * 0.45, B.z]; fov = tall ? 70 : 54;
  } else {
    // wide and high over the battle, the sea's islands and landmark beyond
    C = [M.x - ux * 46 - fwx * 12, my + 30, M.z - uz * 46 - fwz * 12]; Tg = [M.x + ux * 22, my, M.z + uz * 22]; fov = tall ? 70 : 54;
  }
  cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(C[0], C[1], C[2]); cam.lookAt(Tg[0], Tg[1], Tg[2]); cam.updateMatrixWorld();
  W.update(0.0001, cam, M.x, M.z);
  // light the shot from over the camera's shoulder, as a photographer keeps the sun behind them: the hulls and sails
  // show their colours instead of black backlit shapes, and the sun's glare leaves the water in front of the lens
  const la = Math.atan2(C[0] - Tg[0], C[2] - Tg[2]) + 0.75, lx = Math.sin(la) * 0.72, ly = 0.66, lz = Math.cos(la) * 0.72;
  W.sun.position.set(Tg[0] + lx * 80, ly * 80, Tg[2] + lz * 80); W.sun.target.position.set(Tg[0], 0, Tg[2]); W.sun.target.updateMatrixWorld();
  W.skyU.uSunDir.value.set(lx, ly, lz).normalize(); W.ocean.U.uSunDir.value.copy(W.skyU.uSunDir.value);
  g.fleet.draw(); g.shots.draw(); g.items.draw(); g.boss.draw();
  g.renderer.render(g.scene, cam);
  return { url: g.renderer.domElement.toDataURL('image/png'), sea: g.plan.sea.name, leg: g.leg.kind, d: +L.toFixed(1) };
}"""
LOGO = """([size]) => {
  document.getElementById('hide')?.remove();
  const st = document.createElement('style');
  st.textContent = `body > *:not(#artlogo) { display: none !important; } html, body { background: transparent !important; }
#artlogo { position: fixed; left: 0; top: 0; padding: 40px 70px 40px; display: flex; flex-direction: column; align-items: center; line-height: .86; }
#artlogo .a { font-family: var(--font-lilita), sans-serif; font-size: ${size}px; text-transform: uppercase; letter-spacing: .02em; background: linear-gradient(180deg, #fff8e0 0%, #ffd23a 34%, #ff8a2a 66%, #d83a1a 100%); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: ${Math.max(6, Math.round(size / 15))}px #061420; paint-order: stroke fill; filter: drop-shadow(0 8px 0 #030c14) drop-shadow(0 0 26px rgba(255, 138, 42, .5)); }
#artlogo .b { margin-top: ${Math.round(size * 0.06)}px; font-family: var(--font-lilita), sans-serif; font-size: ${Math.round(size * 0.5)}px; letter-spacing: .3em; text-transform: uppercase; background: linear-gradient(180deg, #f0fdff 0%, #9af4ff 50%, #2ac8d8 100%); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: ${Math.max(5, Math.round(size / 20))}px #061420; paint-order: stroke fill; filter: drop-shadow(0 6px 0 #030c14); }
#artlogo svg { width: ${Math.round(size * 2.6)}px; height: ${Math.round(size * 0.34)}px; margin-top: ${Math.round(size * 0.04)}px; }`;
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'artlogo';
  d.innerHTML = '<span class="a">Brinefire</span><svg viewBox="0 0 400 52" aria-hidden="true"><path d="M10 26 H150 M250 26 H390" stroke="#061420" stroke-width="10" stroke-linecap="round"/><path d="M10 26 H150 M250 26 H390" stroke="#ffd23a" stroke-width="4" stroke-linecap="round"/><path d="M170 46 L230 6 M230 46 L170 6" stroke="#061420" stroke-width="10" stroke-linecap="round"/><path d="M170 46 L230 6 M230 46 L170 6" stroke="#e8c87a" stroke-width="5" stroke-linecap="round"/><circle cx="200" cy="24" r="13" fill="#f4ecdc" stroke="#061420" stroke-width="4"/><circle cx="195.5" cy="23" r="3.4" fill="#061420"/><circle cx="204.5" cy="23" r="3.4" fill="#061420"/></svg><span class="b">Corsairs</span>';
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
            pg.goto(f"http://localhost:{PORT}/play?g=brinefire-corsairs", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__brine && window.__brine.mode === 'attract'", timeout=1800000, polling=2000)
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
            for name, size in (("logo", 150), ("logo-tall", 140)):
                pg = b.new_page(viewport={"width": 1700, "height": 900}, device_scale_factor=1)
                pg.goto(f"http://localhost:{PORT}/play?g=brinefire-corsairs", wait_until="domcontentloaded", timeout=900000)
                pg.wait_for_function("() => window.__brine && window.__brine.mode === 'attract'", timeout=1800000, polling=2000)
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


def edge(img, side, size, color=(4, 16, 26), alpha=225):
    """a deep-tide fade on one side, so the logo reads"""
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
    """the brass-to-sea stripe along one edge"""
    w = img.width; g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    stops = [(255, 210, 58), (42, 200, 216), (10, 90, 140)]
    for x in range(w):
        t = x / max(1, w - 1) * 2; i = min(1, int(t)); f = t - i; a, b = stops[i], stops[i + 1]
        d.line([(x, 0), (x, h)], fill=tuple(int(a[k] * (1 - f) + b[k] * f) for k in range(3)) + (255,))
    img.alpha_composite(g, (0, y))


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=3):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (232, 200, 122, 255)), 16); frame.alpha_composite(c, (border, border))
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
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=(2, 10, 18))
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
    SEA = ((10, 122, 168), (42, 200, 216)); FIRE = ((216, 58, 26), (255, 138, 42)); INK = (8, 30, 46)
    W, H = 1280, 720
    # the broadside on the right, the logo on the left
    img = cover_fit(shot("hero"), W, H, 0.62, 0.5, 1.04).convert("RGBA")
    edge(img, "left", 560, alpha=210); edge(img, "bottom", 200, alpha=165)
    lg = logo(470); lx = 44; img.alpha_composite(lg, (lx, 26))
    ty = 26 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 12, "SINK THEM · PLUNDER THEM", 22, FIRE, center=True)
    pill(img, cx, ty + 62, "1200 VOYAGES · 12 SEAS · BOSSES", 22, INK, center=True)
    strip(img, ["floes", "ember", "boss"], 58, 548, 186, 104, 24)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("front"), W, H, 0.3, 0.5, 1.04).convert("RGBA")
    edge(img, "right", 600, alpha=215); edge(img, "bottom", 190, alpha=160)
    lg = logo(430); lx = W - lg.width - 50; img.alpha_composite(lg, (lx, 22))
    ty = 22 + lg.height; cx = lx + lg.width // 2
    pill(img, cx, ty + 10, "PIRATE SHIP BATTLE 3D", 22, FIRE, center=True)
    pill(img, cx, ty + 58, "1200 VOYAGES · 12 SEAS", 22, INK, center=True)
    strip(img, ["coral", "ghost", "abyss"], W - 3 * 176 - 2 * 22 - 52, 470, 176, 100, 22)
    stripe(img, H - 6)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 340, alpha=215); edge(img, "bottom", 170, alpha=150)
    lg = logo(400, True); img.alpha_composite(lg, ((W - lg.width) // 2, 16))
    pill(img, W // 2, 16 + lg.height + 8, "PIRATE SHIP BATTLE 3D", 18, FIRE, center=True)
    stripe(img, 0, 5)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 600, alpha=220); edge(img, "bottom", 560, alpha=215)
    lg = logo(660, True); img.alpha_composite(lg, ((W - lg.width) // 2, 56))
    pill(img, W // 2, 56 + lg.height + 14, "SINK THEM · PLUNDER THEM", 26, FIRE, center=True)
    pill(img, W // 2, 56 + lg.height + 76, "1200 VOYAGES · 12 SEAS", 24, SEA, center=True)
    strip(img, ["monsoon", "gilded", "boss"], 40, H - 300, 270, 160, 40)
    stripe(img, 0, 7)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
