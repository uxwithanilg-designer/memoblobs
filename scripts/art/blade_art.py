"""Stormblade Royale key art, made from the real game: loads a stage in each realm (headless Chrome, muted, the dev
server on PORT, default 3000), lets the autopilot play for a moment, then stages a fight — a fan of the realm's
monsters and two rival champions in front of the hero, the hero mid-swing with a glowing crescent — and frames it from
a low cinematic angle so the realm's ground, scenery, sky and far landmarks show behind. Captures go to
scripts/art/out/blade. Then lays the shots out as the site's pictures (a full-bleed scene with a dark edge, the gold
STORMBLADE / ROYALE title, pills and a strip of realm snapshots) into public/games/stormblade-royale/: cover.webp
(1280x720), card.webp (600x800), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/blade_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "stormblade-royale")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "blade")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, viewport, champion, weapon, mood)
SCENES = [
    ("ember", 7, (1280, 720), "ember", "broadsword", "dusk"), ("grave", 107, (1280, 720), "nyx", "scythe", "dusk"),
    ("frost", 207, (1280, 720), "frostbeard", "cleaver", "day"), ("wild", 307, (1280, 720), "drako", "spear", "day"),
    ("tomb", 407, (1280, 720), "kodiak", "axe", "day"), ("sky", 507, (1280, 720), "lumen", "mace", "day"),
    ("coast", 607, (1280, 720), "ossian", "cleaver", "dusk"), ("crystal", 707, (1280, 720), "moira", "spear", "night"),
    ("bog", 807, (1280, 720), "sable", "katana", "dusk"), ("blossom", 907, (1280, 720), "vex", "daggers", "day"),
    ("forge", 1007, (1280, 720), "bastion", "hammer", "dusk"), ("void", 1107, (1280, 720), "nyx", "scythe", "night"),
    ("tall", 7, (720, 1280), "ember", "broadsword", "dusk"), ("tall2", 407, (720, 1280), "kodiak", "axe", "dusk"),
]
COLOR = {"broadsword": 0xffb04a, "daggers": 0xffd27a, "hammer": 0x7affc8, "spear": 0xb6ff5a, "axe": 0xffcf3a, "mace": 0xfff2a0, "katana": 0xff6a8a, "cleaver": 0x9af2ff, "scythe": 0xd08aff}
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.sb-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, champ, weapon, mood, col]) => {
  const g = window.__blade;
  g.stop();
  g.render = () => {};
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  window.setTimeout = () => 0;
  g.opts.champ = champ; g.opts.weapon = weapon;
  g.load(n, 0, 'intro'); if (mood) { g.plan.mood = mood; g.load(n, 0, 'intro'); }
  g.cine = null; g.mode = 'play'; g.autopilot = true;
  for (let k = 0; k < 60; k++) { g.frame(1 / 30); g.hero.hp = g.hero.max; }
  g.autopilot = false; g.stickX = 0; g.stickZ = 0; g.autoAttack = false; g.attackHeld = false;
  const h = g.hero;
  for (const u of g.units) if (u.on && u !== h) u.on = false;
  for (const it of g.items) it.on = false;
  for (const s of g.shots) s.on = false;
  for (const o of g.objs) o.on = false;
  g.stormR = 0; g.arena.setStorm(0, 0, 0);
  g.blasts.clear(); g.fx.clear(); g.glow.clear();
  // a fan of this realm's monsters ahead (toward -z), two rival champions behind them
  const kinds = Object.keys(g.round.mobs);
  // the crowd stands to the hero's left (-x), the camera looks in from the front so the hero's face shows
  for (let i = 0; i < 8; i++) {
    const a = -1.0 + i * 0.29, d = 2.7 + (i % 3) * 1.7;
    const m = g.spawnMob(kinds[i % kinds.length], h.x - Math.cos(a) * d, h.z + Math.sin(a) * d - 0.8);
    if (m) { m.think = 99; m.face = Math.atan2(h.x - m.x, h.z - m.z); m.atkCD = 9; }
  }
  const r1 = g.addRival(1, h.x - 8.5, h.z - 4.2, false, Math.random), r2 = g.addRival(2, h.x - 10, h.z + 2.6, false, Math.random);
  for (const r of [r1, r2]) if (r) { r.think = 99; r.face = Math.atan2(h.x - r.x, h.z - r.z); r.atkCD = 9; }
  for (let k = 0; k < 3; k++) { g.frame(1 / 30); h.hp = h.max; }
  g.fx.clear(); g.glow.clear();
  // the swing
  h.face = -Math.PI / 2; g.slash(h, 3.1, 2.7, col); h.atkT = 0.001; h.swing = 0.35;
  for (let k = 0; k < 7; k++) { g.frame(1 / 30); h.hp = h.max; }
  const tall = innerHeight > innerWidth;
  g.camera.fov = tall ? 60 : 50; g.camera.updateProjectionMatrix();
  if (tall) { g.camera.position.set(h.x - 0.3, 2.7, h.z + 7.6); g.camera.lookAt(h.x - 1.1, 2.0, h.z - 2); }
  else { g.camera.position.set(h.x - 1.6, 2.3, h.z + 7.4); g.camera.lookAt(h.x - 4.4, 1.45, h.z - 1.6); }
  g.arena.update(0.001, g.time, g.camera, h.x, h.z);
  g.renderer.render(g.scene, g.camera);
  return { realm: g.realm.id, mood: g.plan.mood, units: g.units.filter((u) => u.on && !u.dead).length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, (w, h), champ, weapon, mood in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(f"http://localhost:{PORT}/play?g=stormblade-royale", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__blade && window.__blade.arena", timeout=900000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, champ, weapon, mood, COLOR[weapon]])
            data = pg.evaluate("() => { const g = window.__blade; g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); }")
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(data.split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fx=0.5, fy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def edge(img, side, size, color=(12, 6, 14), alpha=230):
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def chamfer(w, h, s):
    """the game's panel shape: corners cut at 45 degrees"""
    return [(s, 0), (w - s, 0), (w, s), (w, h - s), (w - s, h), (s, h), (0, h - s), (0, s)]


def cut(im, s):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).polygon(chamfer(im.width, im.height, s), fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=4):
    c = cut(cover_fit(im, w, h).convert("RGBA"), 12)
    frame = cut(Image.new("RGBA", (w + border * 2, h + border * 2), (242, 200, 112, 255)), 14); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, (0, 0, 0, 170)); sh.paste(dark, (15, 21), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(6))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def title(img, x, y, size, center=False):
    """STORMBLADE (gold, extruded in crimson) over a gold rule and R O Y A L E (white)"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.44))
    d = ImageDraw.Draw(img)
    a, b = "STORMBLADE", "R O Y A L E"
    wa = d.textlength(a, font=f1)
    if center and wa > img.width * 0.94:
        f1 = ImageFont.truetype(FONT, int(size * img.width * 0.94 / wa)); size = int(size * img.width * 0.94 / wa); f2 = ImageFont.truetype(FONT, int(size * 0.44)); wa = d.textlength(a, font=f1)
    wb = d.textlength(b, font=f2)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x + 4
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 22)
    for k, col in ((10, (24, 6, 10)), (8, (110, 14, 26)), (5.5, (180, 30, 46)), (3, (216, 42, 58))):
        ld.text((xa, y + k * size / 100), a, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=(24, 6, 10, 255))
    ld.text((xa, y), a, font=f1, fill=(242, 200, 112, 255), stroke_width=sw, stroke_fill=(24, 6, 10, 255))
    # a light sheen on the top half of the gold word
    sheen = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(sheen).text((xa, y), a, font=f1, fill=(255, 240, 200, 120))
    band = Image.new("L", img.size, 0); ImageDraw.Draw(band).rectangle([0, 0, img.width, int(y + size * 0.52)], fill=255)
    sheen.putalpha(Image.composite(sheen.split()[3], Image.new("L", img.size, 0), band))
    layer.alpha_composite(sheen)
    yb = y + size * 1.24
    # a gold rule with a diamond under the big word
    ry = y + size * 1.13
    rx0, rx1 = (x - wa / 2, x + wa / 2) if center else (x + 4, x + wa)
    ld.rectangle([rx0, ry - 2, rx1, ry + 2], fill=(242, 200, 112, 220))
    mx = (rx0 + rx1) / 2; s = size * 0.07
    ld.polygon([(mx, ry - s), (mx + s, ry), (mx, ry + s), (mx - s, ry)], fill=(216, 42, 58, 255), outline=(242, 200, 112, 255))
    for k, col in ((4, (24, 6, 10)), (2, (180, 30, 46))):
        ld.text((xb, yb + k * size / 100), b, font=f2, fill=col + (255,), stroke_width=max(2, sw - 2), stroke_fill=(24, 6, 10, 255))
    ld.text((xb, yb), b, font=f2, fill=(255, 255, 255, 255), stroke_width=max(2, sw - 2), stroke_fill=(24, 6, 10, 255))
    shadow = layer.filter(ImageFilter.GaussianBlur(14))
    shadow = Image.eval(shadow, lambda v: min(255, int(v * 0.55)))
    img.alpha_composite(shadow); img.alpha_composite(layer)
    return yb + size * 0.6


def pill(img, x, y, text, size, bg, fg=(36, 10, 12), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    s = max(4, size // 3)
    d.polygon([(px + x0 + 3, py + y + 6) for px, py in chamfer(int(x1 - x0), int(y1 - y), s)], fill=(0, 0, 0))
    d.polygon([(px + x0, py + y) for px, py in chamfer(int(x1 - x0), int(y1 - y), s)], fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    GOLD, RED = (242, 200, 112), (216, 42, 58)
    W, H = 1280, 720
    img = cover_fit(shot("ember"), W, H, 0.7, 0.5).convert("RGBA")
    edge(img, "left", 700); edge(img, "bottom", 230, alpha=170)
    ty = title(img, 52, 40, 112)
    pill(img, 58, ty + 8, "FIGHT · LOOT · BE THE LAST CHAMPION", 25, GOLD)
    pill(img, 58, ty + 64, "1200 STAGES · 12 REALMS · BOSSES", 25, RED, (255, 255, 255))
    strip(img, ["frost", "crystal", "blossom"], 58, 534, 196, 112, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("tomb"), W, H, 0.7, 0.5).convert("RGBA")
    edge(img, "left", 660); edge(img, "bottom", 200, alpha=160)
    ty = title(img, 48, 30, 104)
    pill(img, 54, ty + 6, "12 CHAMPIONS · 16 WEAPONS · BOMBS", 24, GOLD)
    pill(img, 54, ty + 58, "1200 STAGES · 12 REALMS", 24, RED, (255, 255, 255))
    strip(img, ["wild", "void", "forge"], 52, 470, 184, 104, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 420, alpha=225); edge(img, "bottom", 200, alpha=150)
    ty = title(img, W // 2, 34, 96, center=True)
    pill(img, W // 2, ty + 4, "FIGHT · LOOT · BE THE LAST CHAMPION", 16, GOLD, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 660, alpha=225); edge(img, "bottom", 560, alpha=215)
    ty = title(img, W // 2, 76, 150, center=True)
    pill(img, W // 2, ty + 10, "12 CHAMPIONS · 16 WEAPONS · BOSSES", 30, GOLD, center=True)
    strip(img, ["grave", "coast", "crystal"], 40, H - 300, 270, 160, 40)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
