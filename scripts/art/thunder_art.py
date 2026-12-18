"""Thunderback key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), starts a stage, lets the game's own test pilot rampage through it and freezes one moment: the silverback
roaring with a car held over its head on the boulevard (a low film angle from in front, the towers and the sky behind),
the game's own camera in a fight with the robot army or a titan, or each city for the strip of snapshots. Captures go
to scripts/art/out/thunder. Then lays the shots out as the site's pictures (a full-bleed scene with a soft edge, the
THUNDER / BACK title with its lightning-fist crest, pills and a strip of cities) into public/games/thunderback/:
cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630) and the small cover-sm /
poster-sm.

usage: PORT=3263 python scripts/art/thunder_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import math
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "thunderback")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "thunder")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, viewport, shot, spec): front = the camera out in front of the silverback looking back at it as it roars with a
# car overhead; game = the game's own camera in the middle of a fight; boss = a titan fight; city = a look down a city
SCENES = [
    ("hero", (1280, 720), "front", {"stage": 1, "sector": 0, "t": 6.0, "dist": 15, "side": -6, "up": 2.2, "lup": 9.5, "lr": -4, "fov": 50, "seed": 4}),
    ("tall", (900, 1200), "front", {"stage": 1, "sector": 0, "t": 6.0, "dist": 17, "side": -2, "up": 1.6, "lup": 11, "lr": -0.5, "fov": 62, "seed": 4}),
    ("fight", (1280, 720), "game", {"stage": 1, "sector": 1, "t": 8, "seed": 3}),
    ("boss", (1280, 720), "boss", {"stage": 1, "sector": -1, "seed": 3}),
    ("tallboss", (900, 1200), "boss", {"stage": 1, "sector": -1, "seed": 3}),
    ("neon", (1280, 720), "city", {"stage": 101, "seed": 2}),
    ("maple", (1280, 720), "city", {"stage": 201, "seed": 2}),
    ("dunes", (1280, 720), "city", {"stage": 301, "seed": 2}),
    ("frost", (1280, 720), "city", {"stage": 401, "seed": 2}),
    ("sakura", (1280, 720), "city", {"stage": 501, "seed": 2}),
    ("canyon", (1280, 720), "city", {"stage": 701, "seed": 2}),
    ("foundry", (1280, 720), "city", {"stage": 901, "seed": 2}),
    ("citadel", (1280, 720), "city", {"stage": 1101, "seed": 2}),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.tb-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """([shot, sp]) => {
  // a seeded Math.random: the city, the army and the pilot come out the same every run
  let a = (sp.seed || 1) >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__thunder, c = g.camera;
  g.stop(); g.renderer.setPixelRatio(1.5); g.resize(); g.god = true;
  g.attract(sp.stage, 0);
  if (sp.sector < 0) g.attract(sp.stage, g.plan.sectors.length - 1); else if (sp.sector) g.attract(sp.stage, sp.sector);
  g.play(); g.bot = true;
  let fr = 0;
  while ((g.mode !== 'play' || g.cine) && fr < 60 * 20) { g.frame(1 / 60); fr++; }
  const t0 = g.t;
  if (shot === 'city') {
    for (let i = 0; i < 60; i++) g.frame(1 / 60);
    const P = g.pos; c.position.set(P.x + 14, P.y + 30, P.z + 34); c.lookAt(P.x - 4, P.y + 14, P.z - 120); c.fov = 58; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
    g.renderer.clear(); g.renderer.render(g.scene, c);
    return { url: g.renderer.domElement.toDataURL('image/png'), city: g.plan.region.name, frames: fr };
  }
  while (fr < 60 * 240) {
    g.frame(1 / 60); fr++;
    if (g.mode !== 'play' || g.cine) continue;
    const el = g.t - t0;
    if (shot === 'front' && el > sp.t && g.grounded && !g.holding && g.climb < 0) {
      // grab the nearest car and lift it over the head
      g.bot = false; g.setMove(0, 0); g.setFire(false); g.grab();
      if (g.holding) { for (let i = 0; i < 40; i++) g.frame(1 / 60); break; }
      g.bot = true;
    }
    if (shot === 'game' && el > sp.t && g.foes.filter((f) => f.on && Math.hypot(f.x - g.pos.x, f.z - g.pos.z) < 40).length >= 4 && g.punchT > 0.1) break;
    if (shot === 'boss' && g.boss && !g.boss.dead && el > 6 && g.boss.hp < g.boss.max * 0.9 && g.boss.move && Math.hypot(g.boss.x - g.pos.x, g.boss.z - g.pos.z) < 60) break;
  }
  if (shot === 'front') {
    const P = g.pos, yaw = g.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    // the roar with the car overhead
    g.roarT = 0.9;
    for (let i = 0; i < 6; i++) g.frame(1 / 60);
    c.position.set(P.x + fx * sp.dist + rx * sp.side, P.y + sp.up, P.z + fz * sp.dist + rz * sp.side);
    c.lookAt(P.x + rx * sp.lr, P.y + sp.lup, P.z + rz * sp.lr);
    c.fov = sp.fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
    g.renderer.clear(); g.renderer.render(g.scene, c);
  } else { g.renderer.clear(); g.renderer.render(g.scene, c); }
  return { url: g.renderer.domElement.toDataURL('image/png'), city: g.plan.region.name, sector: g.secI, frames: fr, mode: g.mode, boss: g.boss ? Math.round(g.boss.hp) : null, holding: !!g.holding };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, (w, h), shot, spec in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=thunderback", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__thunder && window.__thunder.plan", timeout=900000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(SHOOT, [shot, spec])
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(info.pop("url").split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fx=0.5, fy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


INK = (10, 15, 28)
AMBER, BLUE, EMBER, GOLD = (255, 194, 58), (58, 216, 255), (255, 90, 42), (255, 224, 122)


def edge(img, side, size, color=INK, alpha=215):
    """a soft storm-navy fade on one side, so the title reads"""
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.7)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "right": d.line([(w - 1 - i, 0), (w - 1 - i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=4, ring=BLUE):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 16)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), ring + (255,)), 19); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, INK + (190,)); sh.paste(dark, (15, 15), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(9))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    rings = [BLUE, AMBER, EMBER, GOLD]
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h, ring=rings[i % len(rings)]), (x + i * (w + gap) - 15, y - 15))


def crest(img, cx, cy, s):
    """the logo's crest: a steel-blue fist with a lightning bolt, inside a ring of bolts, with a glow"""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    lw = max(3, int(s * 0.06)); ink = INK + (255,)
    for i in range(12):
        a = i * math.pi / 6
        r0, r1, wa = s * 0.9, s * 1.12, 0.1
        pts = [(cx + math.cos(a - wa) * r0, cy + math.sin(a - wa) * r0), (cx + math.cos(a) * r1, cy + math.sin(a) * r1), (cx + math.cos(a + wa) * r0, cy + math.sin(a + wa) * r0)]
        d.polygon(pts, fill=(BLUE if i % 2 else AMBER) + (255,))
    r = s * 0.8
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(20, 30, 52, 255), outline=ink, width=lw)
    k = s * 0.5
    d.rounded_rectangle([cx - k, cy - k * 0.55, cx + k, cy + k * 0.85], int(k * 0.35), fill=(58, 106, 232, 255), outline=ink, width=lw)
    for j in range(4):
        x0 = cx - k + j * k * 0.5
        d.rounded_rectangle([x0 + 2, cy - k * 0.95, x0 + k * 0.5 - 2, cy - k * 0.35], int(k * 0.2), fill=(90, 140, 255, 255), outline=ink, width=max(2, lw // 2))
    bolt = [(cx + k * 0.15, cy - k * 0.4), (cx - k * 0.3, cy + k * 0.15), (cx, cy + k * 0.15), (cx - k * 0.2, cy + k * 0.75), (cx + k * 0.4, cy - k * 0.05), (cx + k * 0.08, cy - k * 0.05)]
    d.polygon(bolt, fill=AMBER + (255,), outline=ink, width=max(2, lw // 2))
    glow = layer.filter(ImageFilter.GaussianBlur(max(4, int(s * 0.4))))
    tint = Image.new("RGBA", img.size, BLUE + (0,)); tint.putalpha(Image.eval(glow.split()[3], lambda v: min(255, int(v * 0.6))))
    img.alpha_composite(tint); img.alpha_composite(layer)


def title(img, x, y, size, center=False):
    """THUNDER (white, stepped in blue and ink) over BACK (amber, stepped in ember and ink), the fist crest beside"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 1.08))
    d = ImageDraw.Draw(img)
    a, b = "THUNDER", "BACK"
    sp = size * 0.04
    wa = sum(d.textlength(ch, font=f1) for ch in a) + sp * (len(a) - 1)
    wb = sum(d.textlength(ch, font=f2) for ch in b) + sp * (len(b) - 1)
    if center and max(wa, wb) + size * 1.2 > img.width * 0.92:
        k = img.width * 0.92 / (max(wa, wb) + size * 1.2); return title(img, x, y, int(size * k), center)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 15); ink = INK + (255,)
    xx = xa
    for ch in a:
        for kk, col in ((11, INK), (6, (30, 110, 200))):
            ld.text((xx, y + kk * size / 100), ch, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, y), ch, font=f1, fill=(255, 255, 255, 255), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f1) + sp
    yb = y + size * 0.92
    xx = xb
    for ch in b:
        for kk, col in ((11, INK), (6, (210, 70, 20))):
            ld.text((xx, yb + kk * size / 100), ch, font=f2, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, yb), ch, font=f2, fill=AMBER + (255,), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f2) + sp
    glow = layer.filter(ImageFilter.GaussianBlur(18))
    tint = Image.new("RGBA", img.size, BLUE + (0,)); tint.putalpha(Image.eval(glow.split()[3], lambda v: min(255, int(v * 0.4))))
    img.alpha_composite(tint); img.alpha_composite(layer)
    if center: crest(img, int(x + max(wa, wb) / 2 + size * 0.6), int(y + size * 0.5), int(size * 0.42))
    else: crest(img, int(xa + wa + size * 0.64), int(y + size * 0.5), int(size * 0.42))
    return yb + size * 1.05


def pill(img, x, y, text, size, bg, fg=INK, center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=INK)
    d.rounded_rectangle([x0, y, x1, y1], (y1 - y) / 2, fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def tall_sky(im):
    """the portrait titan shot with more sky on top (the top band of sky stretched up and softened, faded into the
    shot), and the foreground trimmed, so the titan stands below the title on the card and the poster"""
    w, h = im.size
    body = im.crop((0, 0, w, int(h * 0.88)))
    sky = im.crop((0, 0, w, int(h * 0.14))).resize((w, int(h * 0.3)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(5))
    ov = int(h * 0.06)
    out = Image.new("RGB", (w, sky.height + body.height - ov))
    out.paste(sky, (0, 0))
    mask = Image.linear_gradient("L").resize((w, ov))
    top = body.crop((0, 0, w, ov)); out.paste(body, (0, sky.height - ov))
    out.paste(Image.composite(top, sky.crop((0, sky.height - ov, w, sky.height)), mask), (0, sky.height - ov))
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    W, H = 1280, 720
    # the hero shot mirrored, so the silverback and its car stand on the right, clear of the title; lifted a little
    hero = ImageEnhance.Brightness(ImageOps.mirror(shot("hero"))).enhance(1.12)
    img = cover_fit(hero, W, H, 0.5, 0.5).convert("RGBA")
    edge(img, "left", 640); edge(img, "bottom", 220, alpha=160)
    ty = title(img, 54, 30, 104)
    pill(img, 60, ty + 4, "SMASH · THROW · ROAR", 24, AMBER)
    pill(img, 60, ty + 58, "1200 STAGES · 12 CITIES · TITANS", 24, BLUE)
    strip(img, ["neon", "frost", "foundry"], 60, 548, 196, 110, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("boss"), W, H, 0.5, 0.4).convert("RGBA")
    edge(img, "left", 620); edge(img, "bottom", 200, alpha=150)
    ty = title(img, 50, 24, 96)
    pill(img, 56, ty + 2, "3D GORILLA CITY SMASH", 22, AMBER)
    pill(img, 56, ty + 52, "1200 STAGES · 12 CITIES", 22, BLUE)
    strip(img, ["sakura", "dunes", "citadel"], 54, 478, 184, 102, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(tall_sky(shot("tallboss")), W, H, 0.5, 0.3).convert("RGBA")
    edge(img, "top", 330, alpha=205); edge(img, "bottom", 190, alpha=140)
    ty = title(img, W // 2 - 30, 26, 84, center=True)
    pill(img, W // 2, ty + 2, "3D GORILLA CITY SMASH", 18, AMBER, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(tall_sky(shot("tallboss")), W, H, 0.5, 0.3).convert("RGBA")
    edge(img, "top", 560, alpha=210); edge(img, "bottom", 320, alpha=190)
    ty = title(img, W // 2 - 50, 70, 140, center=True)
    pill(img, W // 2, ty + 10, "SMASH · THROW · ROAR", 28, AMBER, center=True)
    pill(img, W // 2, H - 110, "1200 STAGES · 12 CITIES · TITANS", 28, BLUE, center=True)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
