"""Skybrawl Aces key art, made from the real game: loads stages in several skies (headless Chrome, muted, the dev server
on PORT, default 3000), lets the autopilot brawl for a few seconds so the sky fills with rival pilots, tracers and
smoke, then stages a close chase shot — your plane big in front, two rivals ahead in the tracer stream, a blast — and
captures it into scripts/art/out/brawl. Then lays the shots out as the site's pictures (a full-bleed scene with a dark
edge, the sticker title, pills and a strip of sky snapshots) into public/games/skybrawl-aces/: cover.webp (1280x720),
card.webp (600x800), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/brawl_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "skybrawl-aces")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "brawl")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, round kind, viewport, side, plane)
SCENES = [
    ("meadow", 6, "brawl", (1280, 720), -1, "sparrow-1"), ("lagoon", 112, "brawl", (1280, 720), 1, "hornet-0"), ("canyon", 215, "bombers", (1280, 720), -1, "gull-1"),
    ("fjord", 318, "brawl", (1280, 720), 1, "falcon-1"), ("maple", 422, "squad", (1280, 720), -1, "swift-2"), ("blossom", 527, "brawl", (1280, 720), 1, "finch-2"),
    ("dunes", 630, "raid", (1280, 720), -1, "mantis-1"), ("volcano", 734, "brawl", (1280, 720), 1, "bison-2"), ("glacier", 838, "balloons", (1280, 720), -1, "pelican-1"),
    ("thunder", 942, "brawl", (1280, 720), 1, "dart-0"), ("lantern", 1046, "brawl", (1280, 720), -1, "arrow-2"), ("cloud", 1150, "brawl", (1280, 720), 1, "comet-1"),
    ("tall", 6, "brawl", (720, 1280), 1, "sparrow-1"), ("tall2", 112, "brawl", (720, 1280), -1, "hornet-0"),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.sb-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, kind, side, plane]) => {
  const g = window.__brawl;
  g.stop();
  const draw = g.render.bind(g);
  g.render = () => {};
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  g.setPlane(plane);
  g.load(n, 0, 'intro');
  const i = g.plan.rounds.findIndex((r) => r.kind === kind);
  g.load(n, Math.max(0, i), 'intro');
  g.cine = null; g.mode = 'play'; g.autopilot = true; g.lives = 9;
  for (let k = 0; k < 360; k++) { g.frame(1 / 30); g.p.hp = g.p.max; if (!g.p.alive) { g.p.alive = true; g.plane.visible = true; g.mode = 'play'; } }
  g.autopilot = false; g.setStick(0.3 * side, 0.12);
  for (let k = 0; k < 12; k++) { g.frame(1 / 30); g.p.hp = g.p.max; }
  g.setStick(0, 0);
  // climb a little above the ground for the picture, a gentle bank
  const p = g.p, W = g.world;
  p.pos.y = Math.max(p.pos.y, W.floorAt(p.pos.x, p.pos.z) + 110);
  p.pitch = 0.04; p.roll = 0.28 * side; g.placePlane(1 / 60);
  const tall = innerHeight > innerWidth;
  const fx = Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = Math.cos(p.yaw) * Math.cos(p.pitch), sx = Math.cos(p.yaw), sz = -Math.sin(p.yaw);
  // two rivals just ahead, in the thick of the brawl (the real models, placed for the picture)
  const foes = g.units.filter((u) => u.alive && u.plane && u.team !== 0 && u.dying === 0).slice(0, 3);
  const spots = [[60, 18 * side, 9, 0.4 * side, 0.7 * side], [115, -30 * side, 20, -0.3 * side, -0.5 * side], [180, 50 * side, 34, 0.9 * side, 0.9 * side]];
  foes.forEach((u, k) => { const [f, s, up, dy, roll] = spots[k]; u.pos.set(p.pos.x + fx * f + sx * s, p.pos.y + fy * f + up, p.pos.z + fz * f + sz * s); u.yaw = p.yaw + Math.PI + dy; u.pitch = -0.06; u.roll = roll; u.hp = u.max = 1e7; u.vel.set(0, 0, 0); });
  if (foes[0]) for (let k = 0; k < 8; k++) { g.fireGun(foes[0]); g.updateBullets(1 / 55); }
  // the third one trails smoke, hit
  if (foes[2]) { for (let k = 0; k < 40; k++) { const t = k / 40; g.fx.spawn(foes[2].pos.x - Math.sin(foes[2].yaw) * k * 2.2, foes[2].pos.y + k * 0.5, foes[2].pos.z - Math.cos(foes[2].yaw) * k * 2.2, 0, 0, 0, 3 * (1 - t) + 0.4, 3 + k * 0.18, k < 4 ? 0x5a4a40 : 0x3a3a3e, 0, 0, 0, 0.75 * (1 - t * 0.6)); } }
  for (let k = 0; k < 3; k++) { g.fx.update(1 / 60); g.glow.update(1 / 60); }
  g.drawUnits(1 / 60);
  // the camera: low behind the plane and off to one side, looking up the tracer stream
  g.camera.fov = tall ? 60 : 50; g.camera.updateProjectionMatrix();
  const back = tall ? 22 : 19, off = tall ? 3 : 8;
  g.camera.position.set(p.pos.x - fx * back - sx * side * off, p.pos.y + (tall ? 5.5 : 5), p.pos.z - fz * back - sz * side * off);
  g.camera.lookAt(p.pos.x + fx * 120 + sx * side * (tall ? -3 : 6), p.pos.y + fy * 120 + (tall ? 1 : 3), p.pos.z + fz * 120 + sz * side * (tall ? -3 : 6));
  g.world.light(0.016, g.time, g.camera.position);
  g.render = draw; g.renderer.render(g.scene, g.camera);
  return { sky: g.plan.sky, kind: g.rd.kind, units: g.units.filter((u) => u.alive).length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, kind, (w, h), side, plane in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(f"http://localhost:{PORT}/play?g=skybrawl-aces", wait_until="domcontentloaded", timeout=600000)
            pg.wait_for_function("() => window.__brawl && window.__brawl.world", timeout=600000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, kind, side, plane])
            data = pg.evaluate("() => { const g = window.__brawl; g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); }")
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(data.split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


# ---------------------------------------------------------------- layout
def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fx=0.5, fy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def edge(img, side, size, color=(8, 16, 42), alpha=220):
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=5, angle=0):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (255, 212, 74, 255)), 18); frame.alpha_composite(c, (border, border))
    if angle: frame = frame.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (frame.width + 24, frame.height + 24), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", frame.size, (0, 0, 0, 170)), (12, 14), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(5))
    sh.alpha_composite(frame, (4, 4)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h, 5, (-3, 2, -2, 3)[i % 4]), (x + i * (w + gap), y))


def title(img, x, y, size, center=False):
    f = ImageFont.truetype(FONT, size); fs = ImageFont.truetype(FONT, int(size * 0.42))
    d = ImageDraw.Draw(img)
    a, b = "SKY", "BRAWL"
    wa, wb = d.textlength(a, font=f), d.textlength(b, font=f)
    tx = x - (wa + wb) / 2 if center else x
    # a sticker title: white and gold letters with a thick navy outline and a drop
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    for k in range(7, 0, -1): ld.text((tx + k * 0.6, y + k * 1.3), a + b, font=f, fill=(16, 33, 74, 255), stroke_width=7, stroke_fill=(16, 33, 74, 255))
    ld.text((tx, y), a, font=f, fill=(255, 255, 255, 255), stroke_width=7, stroke_fill=(16, 33, 74, 255))
    ld.text((tx + wa, y), b, font=f, fill=(255, 212, 74, 255), stroke_width=7, stroke_fill=(16, 33, 74, 255))
    layer = layer.rotate(4, resample=Image.BICUBIC, center=(tx + (wa + wb) / 2, y + size / 2))
    glow = layer.filter(ImageFilter.GaussianBlur(14)); img.alpha_composite(Image.eval(glow, lambda v: v // 2)); img.alpha_composite(layer)
    # the ACES badge
    t2 = "A C E S"; w2 = d.textlength(t2, font=fs); bx = (x - w2 / 2 - fs.size * 0.7) if center else tx + 8; by = y + size * 1.02
    badge = Image.new("RGBA", img.size, (0, 0, 0, 0)); bd = ImageDraw.Draw(badge)
    bd.rounded_rectangle([bx, by + 6, bx + w2 + fs.size * 1.4, by + fs.size * 1.5 + 6], radius=int(fs.size * 0.75), fill=(176, 86, 10, 255))
    bd.rounded_rectangle([bx, by, bx + w2 + fs.size * 1.4, by + fs.size * 1.5], radius=int(fs.size * 0.75), fill=(255, 176, 40, 255))
    bd.text((bx + fs.size * 0.7, by + fs.size * 0.18), t2, font=fs, fill=(58, 22, 0, 255))
    badge = badge.rotate(4, resample=Image.BICUBIC, center=(bx + w2 / 2, by)); img.alpha_composite(badge)


def pill(img, x, y, text, size, bg, fg=(16, 33, 74), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], radius=int(size * 0.8), fill=(0, 0, 0)); d.rounded_rectangle([x0, y, x1, y1], radius=int(size * 0.8), fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    GOLD, SKY = (255, 196, 58), (138, 224, 255)
    W, H = 1280, 720
    img = cover_fit(shot("meadow"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 680); edge(img, "bottom", 230, alpha=160)
    title(img, 56, 40, 118)
    pill(img, 64, 316, "DOGFIGHT · BRAWL · RULE THE SKIES", 26, GOLD)
    pill(img, 64, 372, "1200 STAGES · 36 PLANES · 12 SKIES", 26, SKY)
    strip(img, ["lagoon", "blossom", "lantern"], 56, 520, 200, 120, 22)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("lagoon"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 660); edge(img, "bottom", 200, alpha=150)
    title(img, 48, 30, 110)
    pill(img, 56, 296, "PLANES · ROCKETS · BOMBS · BOSSES", 24, GOLD)
    pill(img, 56, 350, "1200 STAGES · 12 SKIES", 24, SKY)
    strip(img, ["canyon", "volcano", "cloud"], 48, 456, 188, 112, 20)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 380, alpha=215); edge(img, "bottom", 180, alpha=140)
    title(img, W // 2, 34, 88, center=True)
    pill(img, W // 2, 214, "DOGFIGHT · BRAWL · RULE THE SKIES", 18, GOLD, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 600, alpha=215); edge(img, "bottom", 560, alpha=210)
    title(img, W // 2, 70, 146, center=True)
    pill(img, W // 2, 370, "PLANES · ROCKETS · BOMBS · BOSSES", 30, GOLD, center=True)
    strip(img, ["fjord", "glacier", "thunder"], 28, H - 300, 280, 170, 30)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
