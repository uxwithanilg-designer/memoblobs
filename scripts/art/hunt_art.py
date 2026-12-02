"""Stickman Cube Hunter key art, made from the real game: loads a stage in each world (headless Chrome, muted, the dev
server on PORT, default 3000), lets the autopilot play for a few seconds, gathers a crowd of the world's cube monsters
ahead of the hero, lifts the hero up on the jetpack firing into them, and stages a low shot from beside the path
looking up past the hero at the blocky world behind, then captures it into scripts/art/out/hunt. Then lays the shots
out as the site's pictures (a full-bleed scene with a dark edge, the blocky gold title, pills and a strip of world
snapshots) into public/games/stickman-cube-hunter/: cover.webp (1280x720), card.webp (600x800), poster.webp
(1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/hunt_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "stickman-cube-hunter")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "hunt")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, viewport, side); a few shots pick their time of day
SCENES = [
    ("meadow", 8, (1280, 720), 1), ("coast", 108, (1280, 720), -1), ("glowcap", 208, (1280, 720), 1), ("dunes", 308, (1280, 720), -1),
    ("frost", 408, (1280, 720), 1), ("jungle", 508, (1280, 720), -1), ("mines", 608, (1280, 720), 1), ("cinder", 708, (1280, 720), -1),
    ("bayou", 808, (1280, 720), 1), ("sky", 908, (1280, 720), -1), ("blossom", 1008, (1280, 720), 1), ("citadel", 1108, (1280, 720), -1),
    ("tall", 8, (720, 1280), 1), ("tall2", 1008, (720, 1280), -1),
]
MOOD = {"meadow": "day", "tall": "day", "tall2": "golden", "coast": "day", "frost": "day", "dunes": "day"}
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.sh-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, side, mood]) => {
  const g = window.__hunt;
  g.stop();
  g.render = () => {};
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  window.setTimeout = () => 0;
  g.load(n, 1, 'intro'); if (mood) { g.plan.mood = mood; g.load(n, 1, 'intro'); } g.cine = null; g.mode = 'play'; g.autopilot = true; g.bombs = 0;
  for (let k = 0; k < 120; k++) { g.frame(1 / 30); g.hp = g.maxHp; }
  // a crowd of this world's monsters ahead of the hero
  g.autopilot = false; g.stickX = 0; g.fireHeld = false; g.jumpHeld = false;
  for (const f of g.foes) f.on = false;
  const kinds = Object.keys(g.plan.zones[1].mix);
  const gx = g.hx + side * 3;
  for (let i = 0; i < 9; i++) { const f = g.spawnFoe(kinds[i % kinds.length], gx + side * (1.6 + i * 1.25) + (Math.random() - 0.5) * 0.5); if (f) { f.spawnT = 0; f.cd = 9; } }
  g.heroFace = side;
  for (let k = 0; k < 20; k++) { g.frame(1 / 30); g.hp = g.maxHp; }
  // up on the jetpack, firing
  g.jumpPress(); g.jumpHeld = true; g.fireHeld = true;
  for (let k = 0; k < 16; k++) { g.frame(1 / 30); g.hp = g.maxHp; g.heroFace = side; }
  g.jumpHeld = false;
  for (let k = 0; k < 3; k++) { g.frame(1 / 30); g.hp = g.maxHp; g.heroFace = side; }
  g.blasts.clear(); for (const it of g.items) it.on = false; g.drawProps();
  const tall = innerHeight > innerWidth;
  g.camera.fov = tall ? 58 : 42; g.camera.updateProjectionMatrix();
  g.camera.position.set(g.hx - side * (tall ? 3.4 : 5.6), g.hy + (tall ? 1.4 : 1.2), tall ? 12.5 : 10);
  g.camera.lookAt(g.hx + side * (tall ? 1.4 : 3.2), g.hy + (tall ? 5 : 2.9), 0);
  g.backdrop.update(0.001, g.time, g.hx, g.hy, g.camera, 600);
  g.landMesh.update(g.hx - 60, g.hx + 60, g.time); g.landMesh.update(g.hx - 60, g.hx + 60, g.time); g.landMesh.update(g.hx - 60, g.hx + 60, g.time); g.landMesh.update(g.hx - 60, g.hx + 60, g.time);
  g.renderer.render(g.scene, g.camera);
  return { world: g.world.id, foes: g.foes.filter((e) => e.on && !e.dead).length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, (w, h), side in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(f"http://localhost:{PORT}/play?g=stickman-cube-hunter", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__hunt && window.__hunt.world", timeout=900000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, side, MOOD.get(name, "")])
            data = pg.evaluate("() => { const g = window.__hunt; g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); }")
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


def edge(img, side, size, color=(10, 8, 22), alpha=230):
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def stepped(w, h, s):
    """the game's panel shape: corners cut in two pixel steps"""
    return [(0, 2 * s), (s, 2 * s), (s, s), (2 * s, s), (2 * s, 0), (w - 2 * s, 0), (w - 2 * s, s), (w - s, s), (w - s, 2 * s), (w, 2 * s),
            (w, h - 2 * s), (w - s, h - 2 * s), (w - s, h - s), (w - 2 * s, h - s), (w - 2 * s, h), (2 * s, h), (2 * s, h - s), (s, h - s), (s, h - 2 * s), (0, h - 2 * s)]


def cut(im, s):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).polygon(stepped(im.width, im.height, s), fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=5):
    c = cut(cover_fit(im, w, h).convert("RGBA"), 6)
    frame = cut(Image.new("RGBA", (w + border * 2, h + border * 2), (255, 200, 58, 255)), 7); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, (0, 0, 0, 170)); sh.paste(dark, (15, 21), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(6))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def title(img, x, y, size, center=False):
    """STICKMAN (white, red block edge) over CUBE HUNTER (gold, extruded in orange blocks)"""
    f1 = ImageFont.truetype(FONT, int(size * 0.46)); f2 = ImageFont.truetype(FONT, size)
    d = ImageDraw.Draw(img)
    a, b = "S T I C K M A N", "CUBE HUNTER"
    w1 = d.textlength(a, font=f1); wb = d.textlength(b, font=f2)
    if center and wb > img.width * 0.94:
        f2 = ImageFont.truetype(FONT, int(size * img.width * 0.94 / wb)); wb = d.textlength(b, font=f2)
    x1 = x - w1 / 2 if center else x + 6
    x2 = x - wb / 2 if center else x
    y2 = y + size * 0.5
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 22)
    # the block extrusion under the big word
    for k, col in ((10, (26, 12, 8)), (8, (138, 58, 6)), (6, (200, 106, 10)), (3, (242, 154, 26))):
        ld.text((x2, y2 + k * size / 100), b, font=f2, fill=col + (255,), stroke_width=sw, stroke_fill=(26, 12, 8, 255))
    ld.text((x2, y2), b, font=f2, fill=(255, 200, 58, 255), stroke_width=sw, stroke_fill=(26, 12, 8, 255))
    for k, col in ((5, (26, 12, 8)), (3, (184, 30, 30)), (1.5, (255, 58, 58))):
        ld.text((x1, y + k * size / 100), a, font=f1, fill=col + (255,), stroke_width=max(2, sw - 2), stroke_fill=(26, 12, 8, 255))
    ld.text((x1, y), a, font=f1, fill=(255, 255, 255, 255), stroke_width=max(2, sw - 2), stroke_fill=(26, 12, 8, 255))
    # two little cubes by the title
    cx, cy, c = x2 + wb + size * 0.06, y2 - size * 0.05, int(size * 0.17)
    if center: cx = min(cx, img.width - c * 2.2)
    for (dx, dy, s, col, top) in ((0, 0, c, (90, 216, 106), (160, 240, 160)), (c * 1.1, c * 0.7, int(c * 0.75), (255, 122, 58), (255, 190, 140))):
        ld.rectangle([cx + dx, cy + dy, cx + dx + s, cy + dy + s], fill=col + (255,), outline=(26, 12, 8, 255), width=max(2, sw // 2))
        ld.rectangle([cx + dx + 3, cy + dy + 3, cx + dx + s - 3, cy + dy + s * 0.3], fill=top + (255,))
    shadow = layer.filter(ImageFilter.GaussianBlur(14))
    shadow = Image.eval(shadow, lambda v: min(255, int(v * 0.55)))
    img.alpha_composite(shadow); img.alpha_composite(layer)
    return y2 + size * 1.12


def pill(img, x, y, text, size, bg, fg=(42, 22, 6), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    s = max(3, size // 7)
    sh = [(px + 3, py + 6) for px, py in stepped(int(x1 - x0), int(y1 - y), s)]
    d.polygon([(px + x0, py + y) for px, py in sh], fill=(0, 0, 0))
    d.polygon([(px + x0, py + y) for px, py in stepped(int(x1 - x0), int(y1 - y), s)], fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    GOLD, RED = (255, 200, 58), (255, 90, 70)
    W, H = 1280, 720
    img = cover_fit(shot("meadow"), W, H, 0.62, 0.5).convert("RGBA")
    edge(img, "left", 720); edge(img, "bottom", 230, alpha=170)
    ty = title(img, 50, 40, 116)
    pill(img, 58, ty + 14, "RUN · FLY · BLAST THE CUBE MONSTERS", 25, GOLD)
    pill(img, 58, ty + 70, "1200 STAGES · 12 WORLDS · BOSSES", 25, RED, (255, 255, 255))
    strip(img, ["cinder", "frost", "glowcap"], 58, 530, 196, 114, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("coast"), W, H, 0.62, 0.5).convert("RGBA")
    edge(img, "left", 680); edge(img, "bottom", 200, alpha=160)
    ty = title(img, 46, 30, 108)
    pill(img, 54, ty + 10, "11 GUNS · JETPACK · BOMBS · BOSSES", 24, GOLD)
    pill(img, 54, ty + 62, "1200 STAGES · 12 WORLDS", 24, RED, (255, 255, 255))
    strip(img, ["dunes", "blossom", "citadel"], 52, 468, 184, 108, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 420, alpha=225); edge(img, "bottom", 200, alpha=150)
    ty = title(img, W // 2, 30, 92, center=True)
    pill(img, W // 2, ty + 6, "RUN · FLY · BLAST THE CUBE MONSTERS", 16, GOLD, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 660, alpha=225); edge(img, "bottom", 560, alpha=215)
    ty = title(img, W // 2, 70, 150, center=True)
    pill(img, W // 2, ty + 12, "11 GUNS · JETPACK · BOMBS · BOSSES", 30, GOLD, center=True)
    strip(img, ["jungle", "sky", "mines"], 40, H - 300, 270, 160, 40)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
