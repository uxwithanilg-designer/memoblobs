"""Jetstorm Squadron key art, made from the real game: loads operations in several theaters (headless Chrome, muted,
the dev server on PORT, default 3000), lets the autopilot fight for a few seconds so the sky fills with the Armada,
tracers and smoke, then captures a low, wide shot from in front of the jet (enemies, wingmen and the theater behind)
into scripts/art/out/jet. Then lays the shots out as the site's pictures (a full-bleed scene with a dark edge, the
title, pills and a strip of theater snapshots) into public/games/jetstorm-squadron/: cover.webp (1280x720),
card.webp (600x800), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/jet_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "jetstorm-squadron")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "jet")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, phase kind, viewport, side)
SCENES = [
    ("fjords", 3, "sweep", (1280, 720), -1), ("canyons", 104, "strike", (1280, 720), -1), ("archipelago", 206, "naval", (1280, 720), -1),
    ("volcano", 305, "airship", (1280, 720), -1), ("highlands", 407, "escort", (1280, 720), -1), ("ocean", 509, "boss", (1280, 720), -1),
    ("metro", 604, "defend", (1280, 720), -1), ("delta", 708, "sweep", (1280, 720), -1), ("storm", 806, "intercept", (1280, 720), -1),
    ("aurora", 904, "sweep", (1280, 720), -1), ("mesa", 1005, "strike", (1280, 720), -1), ("citadel", 1110, "boss", (1280, 720), -1),
    ("tall", 3, "sweep", (720, 1280), 1), ("tall2", 205, "airship", (720, 1280), 1),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.js-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, kind, side]) => {
  const g = window.__jet;
  g.stop();
  const draw = g.render.bind(g);
  g.render = () => {};
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  g.load(n, 0, 'intro');
  const i = g.plan.phases.findIndex((p) => p.kind === kind);
  g.load(n, Math.max(0, i), 'intro');
  g.cine = null; g.mode = 'play'; g.autopilot = true; g.lives = 9;
  for (let k = 0; k < 420; k++) { g.frame(1 / 30); g.p.hp = g.p.max; if (!g.p.alive) { g.p.alive = true; g.jet.visible = true; g.mode = 'play'; } }
  g.autopilot = false; g.setStick(0.35 * side, 0.1);
  for (let k = 0; k < 12; k++) { g.frame(1 / 30); g.p.hp = g.p.max; }
  g.setStick(0, 0);
  // a gentle bank, nose level, for the picture
  g.p.pitch = 0.03; g.p.roll = 0.22 * side; g.placeJet(1 / 60, 0.9);
  const p = g.p, tall = innerHeight > innerWidth;
  const fx = Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = Math.cos(p.yaw) * Math.cos(p.pitch), sx = Math.cos(p.yaw), sz = -Math.sin(p.yaw);
  // two Armada fighters just ahead, in the thick of the dogfight (the real models, placed for the picture)
  const foes = g.units.filter((u) => u.alive && u.team === 1 && u.dying === 0 && u.kind === 'fighter').slice(0, 2);
  const spots = [[70, 22 * side, 10, 0.35 * side, 0.55 * side], [135, -36 * side, 24, -0.25 * side, -0.45 * side]];
  foes.forEach((u, i) => { const [f, s, up, dy, roll] = spots[i]; u.pos.set(p.pos.x + fx * f + sx * s, p.pos.y + fy * f + up, p.pos.z + fz * f + sz * s); u.yaw = p.yaw + Math.PI + dy; u.pitch = -0.05; u.roll = roll; u.hp = u.max = 1e7; });
  // a burst of tracers toward the nearer one
  if (foes[0]) for (let k = 0; k < 7; k++) { g.fireGun(foes[0]); g.updateBullets(1 / 50); }
  if (foes[1]) { g.explode(foes[1].pos.clone().add(new foes[1].pos.constructor(14 * side, -4, 8)), 12, 0, 1, false); }
  for (let k = 0; k < 3; k++) { g.fx.update(1 / 60); g.glow.update(1 / 60); }
  g.drawUnits();
  // the camera: low and behind the jet, off to one side, looking up the tracer stream
  g.camera.fov = tall ? 58 : 48; g.camera.updateProjectionMatrix();
  g.camera.position.set(p.pos.x - fx * (tall ? 30 : 27) - sx * side * (tall ? 2 : 9), p.pos.y + (tall ? 8 : 7.5), p.pos.z - fz * (tall ? 30 : 27) - sz * side * (tall ? 2 : 9));
  g.camera.lookAt(p.pos.x + fx * 140 + sx * side * (tall ? -4 : 8), p.pos.y + fy * 140 + (tall ? 2 : 4), p.pos.z + fz * 140 + sz * side * (tall ? -4 : 8));
  g.render = draw; g.renderer.render(g.scene, g.camera);
  return { theater: g.plan.theater, kind: g.ph.kind, units: g.units.filter((u) => u.alive).length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, kind, (w, h), side in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(f"http://localhost:{PORT}/play?g=jetstorm-squadron", wait_until="domcontentloaded", timeout=300000)
            pg.wait_for_function("() => window.__jet && window.__jet.world", timeout=300000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, kind, side])
            data = pg.evaluate("() => { const g = window.__jet; g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); }")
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


def edge(img, side, size, color=(4, 10, 18), alpha=230):
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def thumb(im, w, h, border=4, angle=0):
    c = cover_fit(im, w, h)
    frame = Image.new("RGBA", (w + border * 2, h + border * 2), (106, 240, 255, 255)); frame.paste(c, (border, border))
    if angle: frame = frame.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (frame.width + 24, frame.height + 24), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", frame.size, (0, 0, 0, 180)), (12, 14), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(4))
    sh.alpha_composite(frame, (4, 4)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h, 4, (-2, 1, -1, 2)[i % 4]), (x + i * (w + gap), y))


def title(img, x, y, size, center=False):
    f = ImageFont.truetype(FONT, size); fs = ImageFont.truetype(FONT, int(size * 0.4))
    d = ImageDraw.Draw(img)
    t1, t2 = "JETSTORM", "S Q U A D R O N"
    w1 = d.textlength(t1, font=f); tx = x - w1 / 2 if center else x
    # a slanted chrome title with a cyan glow
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    for k in range(5, 0, -1): ld.text((tx + k * 2, y + k * 2), t1, font=f, fill=(10, 40, 60, 255))
    ld.text((tx, y), t1, font=f, fill=(234, 251, 255, 255), stroke_width=3, stroke_fill=(20, 90, 120, 255))
    glow = layer.filter(ImageFilter.GaussianBlur(10)); img.alpha_composite(glow); img.alpha_composite(layer)
    w2 = d.textlength(t2, font=fs); tx2 = x - w2 / 2 if center else x + 6
    d.text((tx2 + 2, y + size * 0.95 + 2), t2, font=fs, fill=(90, 50, 0)); d.text((tx2, y + size * 0.95), t2, font=fs, fill=(255, 192, 74))


def pill(img, x, y, text, size, bg, fg=(4, 18, 26), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.8
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6; c = size * 0.4
    pts = [(x0 + c, y), (x1, y), (x1, y1 - c), (x1 - c, y1), (x0, y1), (x0, y + c)]
    d.polygon([(px + 3, py + 5) for px, py in pts], fill=(0, 0, 0)); d.polygon(pts, fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    GOLD, CYAN = (255, 176, 32), (106, 240, 255)
    W, H = 1280, 720
    img = cover_fit(shot("fjords"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 700); edge(img, "bottom", 240, alpha=170)
    title(img, 56, 46, 112)
    pill(img, 64, 300, "DOGFIGHT · STRIKE · WIN THE WAR", 26, GOLD)
    pill(img, 64, 356, "1200 OPERATIONS · 12 THEATERS", 26, CYAN)
    strip(img, ["archipelago", "volcano", "metro"], 56, 520, 200, 120, 22)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("ocean"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 680); edge(img, "bottom", 200, alpha=150)
    title(img, 48, 36, 104)
    pill(img, 56, 280, "JETS · MISSILES · BOMBS · BOSSES", 24, GOLD)
    pill(img, 56, 334, "1200 OPERATIONS · 12 THEATERS", 24, CYAN)
    strip(img, ["canyons", "storm", "citadel"], 48, 456, 188, 112, 20)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 380, alpha=225); edge(img, "bottom", 180, alpha=150)
    title(img, W // 2, 30, 86, center=True)
    pill(img, W // 2, 190, "DOGFIGHT · STRIKE · WIN THE WAR", 19, GOLD, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 600, alpha=225); edge(img, "bottom", 560, alpha=215)
    title(img, W // 2, 70, 140, center=True)
    pill(img, W // 2, 330, "JETS · MISSILES · BOMBS · BOSSES", 30, GOLD, center=True)
    strip(img, ["highlands", "aurora", "mesa"], 28, H - 300, 280, 170, 30)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
