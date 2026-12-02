"""Sinkhole Havoc key art, made from the real game: loads a stage in each city (headless Chrome, muted, the dev server
on PORT, default 3000), grows your sinkhole, puts it on a road crossing among the buildings and stages the moment
things go in — cars, people, a tree and street things tipping over the glowing rim mid-fall, people running with
their arms up, rival holes nearby — then frames it from a cinematic angle so the city, its landmark and the skyline
show behind (one scene has the city's titan looming over the hole). Captures go to scripts/art/out/sink. Then lays
the shots out as the site's pictures (a full-bleed scene with a dark edge, the SINKHOLE / HAVOC title, pills and a
strip of city snapshots) into public/games/sinkhole-havoc/: cover.webp (1280x720), card.webp (600x800),
poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/sink_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "sinkhole-havoc")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "sink")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, viewport, size, mood, titan)
SCENES = [
    ("city", 7, (1280, 720), 14, "day", 0), ("neon", 607, (1280, 720), 13, "night", 0), ("fair", 307, (1280, 720), 13, "day", 0),
    ("frost", 507, (1280, 720), 13, "day", 0), ("farm", 707, (1280, 720), 13, "sunset", 0), ("moon", 1107, (1280, 720), 13, "night", 0),
    ("harbor", 107, (1280, 720), 13, "sunset", 0), ("dune", 407, (1280, 720), 13, "day", 0), ("titan", 7, (1280, 720), 15, "sunset", 1),
    ("tall", 7, (720, 1280), 13, "day", 0), ("tall2", 7, (720, 1280), 14, "sunset", 1),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.sh-canvas, canvas.sh-overlay { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, lv, mood, titan]) => {
  const g = window.__sink;
  g.stop(); g.gov.dispose();
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  window.setTimeout = () => 0;
  g.moodOverride = mood;
  g.renderer.setPixelRatio(1.5); g.resize();
  g.load(n, titan ? 99 : 0, 'intro');
  g.cine = null; g.mode = 'play'; g.autopilot = false; g.bot = false;
  const h = g.hero, L = g.L, W = g.world;
  // the hole on a road crossing near the middle, grown to size
  const i = Math.floor(L.roadsX.length / 2), j = Math.floor(L.roadsZ.length / 2);
  h.x = L.roadsX[i]; h.z = L.roadsZ[j]; h.vx = 0; h.vz = 0; h.level = lv; h.prog = 0; h.r = 0.8 * Math.pow(1.15, lv - 1);
  for (const o of g.holes) if (!o.me) { o.on = false; g.holeFx.hide(o.i); g.city.setHole(o.i, 0, 0, 0); }
  // clear the crossing, then stage things tipping in at the rim at different moments of their fall
  W.near(h.x, h.z, h.r + 4, (o) => { if (o.def.cat !== 'building' && o.def.cat !== 'landmark') W.kill(o); });
  const realm = g.realm, R = Math.random;
  const pick = (a) => a[Math.floor(R() * a.length)];
  const fallers = [pick(realm.cars), pick(realm.cars), pick(realm.people), pick(realm.people), pick(realm.people), pick(realm.people), pick(realm.park), pick(realm.street), pick(realm.street), pick(realm.people), pick(realm.cars), pick(realm.people), pick(realm.cars)];
  for (let k = 0; k < fallers.length; k++) {
    const a = -2.4 + k * 0.62 + R() * 0.2, d = h.r * (0.55 + R() * 0.3);
    const o = W.spawn(fallers[k], h.x + Math.cos(a) * d, h.z + Math.sin(a) * d, R() * 6.28, 1);
    if (o) { if (o.s > h.r * 0.92) { W.kill(o); continue; } W.fall(o, 0, h.x, h.z); for (let f = 0; f < 1 + (k % 4) * 2; f++) W.update(1 / 30, () => h, () => {}, () => {}); }
  }
  // people running away round the rim, cars nearby
  for (let k = 0; k < 16; k++) {
    const a = R() * 6.28, d = h.r + 1.5 + R() * 7, o = W.spawn(pick(realm.people), h.x + Math.cos(a) * d, h.z + Math.sin(a) * d, a, 1, 'wander', { rect: [h.x - 30, h.z - 30, h.x + 30, h.z + 30], speed: 1.4 });
    if (o) { o.panic = 1.5; o.px = h.x; o.pz = h.z; o.ph = R() * 6; }
  }
  // rival holes about: one bigger (red name), one smaller (green name)
  const r1 = g.addRival(R, lv + 3, true), r2 = g.addRival(R, Math.max(2, lv - 5), true);
  if (r1) { r1.x = h.x + 17; r1.z = h.z - 13; r1.r = 0.8 * Math.pow(1.15, r1.level - 1); r1.tx = r1.x; r1.tz = r1.z; }
  if (r2) { r2.x = h.x - 13; r2.z = h.z - 7; r2.r = 0.8 * Math.pow(1.15, r2.level - 1); r2.tx = r2.x; r2.tz = r2.z; }
  for (let k = 0; k < 4; k++) { W.update(1 / 30, () => h, () => {}, () => {}); }
  // the titan looms beyond the hole
  const b = g.boss;
  if (titan && b.on) { b.x = h.x - 4; b.z = h.z - 28; b.face = 0.2; g.titan.pose(b.x, b.z, b.face, 1, 0.45, 0.15, 0, 0); }
  // sparks swirling into the hole
  for (let k = 0; k < 40; k++) { const a = R() * 6.28, d = h.r * (0.8 + R() * 0.5); g.glow.spawn(h.x + Math.cos(a) * d, 0.4 + R() * 1.5, h.z + Math.sin(a) * d, -Math.cos(a) * 2, 0.5, -Math.sin(a) * 2, 1, 0.6 + R() * 0.6, h.a.getHex()); }
  g.glow.update(0.016); g.fx.update(0.016);
  for (const o of g.holes) g.drawHole(o, 0); g.holeFx.update(g.time + 1.3);
  const tall = innerHeight > innerWidth, c = g.camera;
  c.fov = tall ? 58 : 48; c.updateProjectionMatrix();
  if (titan) { c.position.set(h.x + 7, tall ? 7 : 6, h.z + 16 + h.r); c.lookAt(h.x - 2, tall ? 11 : 9, h.z - 16); }
  else if (tall) { c.position.set(h.x + 4, 17 + h.r * 1.2, h.z + 15 + h.r); c.lookAt(h.x, 0, h.z - 7); }
  else { c.position.set(h.x + 9, 12 + h.r * 1.3, h.z + 17 + h.r); c.lookAt(h.x - 3, 1, h.z - 9); }
  g.city.update(0.001, g.time, c, h.x, h.z);
  g.wu.uCutR.value = 0;
  g.sunL.position.set(h.x + 60, 110, h.z + 40); g.sunL.target.position.set(h.x, 0, h.z);
  if (g.sunL.castShadow) { const sh = g.sunL.shadow, sc = sh.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.updateProjectionMatrix(); sh.normalBias = 140 / sh.mapSize.x * 1.6; }
  g.renderer.render(g.scene, c);
  g.drawOverlay();
  const cv = document.createElement('canvas'); cv.width = g.renderer.domElement.width; cv.height = g.renderer.domElement.height;
  const cx = cv.getContext('2d'); cx.drawImage(g.renderer.domElement, 0, 0); cx.drawImage(g.overlay, 0, 0, cv.width, cv.height);
  return { url: cv.toDataURL('image/png'), realm: g.realm.id, q: g.quality, shadows: g.renderer.shadowMap.enabled };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, (w, h), lv, mood, titan in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=sinkhole-havoc", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__sink && window.__sink.L", timeout=900000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, lv, mood, titan])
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


def edge(img, side, size, color=(6, 8, 22), alpha=230):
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


def thumb(im, w, h, border=4):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 16)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (122, 255, 216, 255)), 19); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, (0, 0, 0, 170)); sh.paste(dark, (15, 21), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(6))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def vortex(img, cx, cy, r):
    """the logo's glowing sinkhole ring behind the title"""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    cols = [(58, 242, 192), (122, 90, 255), (255, 74, 154), (255, 210, 58)]
    for k in range(36):
        a0 = k * 10; d.arc([cx - r, cy - r * 0.42, cx + r, cy + r * 0.42], a0, a0 + 9, fill=cols[k % 4] + (230,), width=max(4, r // 11))
    d.ellipse([cx - r * 0.84, cy - r * 0.34, cx + r * 0.84, cy + r * 0.34], fill=(4, 6, 14, 235))
    glow = layer.filter(ImageFilter.GaussianBlur(r // 6))
    img.alpha_composite(glow); img.alpha_composite(layer)


def title(img, x, y, size, center=False):
    """SINKHOLE (mint, extruded in teal) over H A V O C (white, extruded in pink)"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.62))
    d = ImageDraw.Draw(img)
    a, b = "SINKHOLE", "HAVOC"
    wa = d.textlength(a, font=f1)
    if center and wa > img.width * 0.92:
        size = int(size * img.width * 0.92 / wa); f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.62)); wa = d.textlength(a, font=f1)
    wb = d.textlength(b, font=f2) + 6 * len(b)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x + 6
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 20)
    for k, col in ((10, (4, 10, 20)), (7, (19, 110, 90)), (4, (42, 200, 160))):
        ld.text((xa, y + k * size / 100), a, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=(4, 10, 20, 255))
    ld.text((xa, y), a, font=f1, fill=(122, 255, 216, 255), stroke_width=sw, stroke_fill=(4, 10, 20, 255))
    yb = y + size * 1.0
    xx = xb
    for ch in b:
        for k, col in ((9, (4, 10, 20)), (6, (120, 10, 60)), (3, (255, 74, 154))):
            ld.text((xx, yb + k * size / 100), ch, font=f2, fill=col + (255,), stroke_width=max(2, sw - 1), stroke_fill=(4, 10, 20, 255))
        ld.text((xx, yb), ch, font=f2, fill=(255, 255, 255, 255), stroke_width=max(2, sw - 1), stroke_fill=(4, 10, 20, 255))
        xx += d.textlength(ch, font=f2) + 6
    shadow = layer.filter(ImageFilter.GaussianBlur(14))
    shadow = Image.eval(shadow, lambda v: min(255, int(v * 0.6)))
    img.alpha_composite(shadow); img.alpha_composite(layer)
    return yb + size * 0.8


def pill(img, x, y, text, size, bg, fg=(6, 16, 28), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 3, y + 6, x1 + 3, y1 + 6], (y1 - y) / 2, fill=(0, 0, 0))
    d.rounded_rectangle([x0, y, x1, y1], (y1 - y) / 2, fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    MINT, PINK = (122, 255, 216), (255, 74, 154)
    W, H = 1280, 720
    img = cover_fit(shot("city"), W, H, 0.6, 0.5).convert("RGBA")
    edge(img, "left", 680); edge(img, "bottom", 220, alpha=170)
    ty = title(img, 52, 36, 120)
    pill(img, 58, ty + 4, "SWALLOW THE CITY · RULE THE STREETS", 25, MINT)
    pill(img, 58, ty + 60, "1200 STAGES · 12 CITIES · TITANS", 25, PINK, (255, 255, 255))
    strip(img, ["neon", "fair", "moon"], 58, 534, 196, 112, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("titan"), W, H, 0.6, 0.45).convert("RGBA")
    edge(img, "left", 640); edge(img, "bottom", 200, alpha=160)
    ty = title(img, 48, 26, 112)
    pill(img, 54, ty + 2, "GROW · BATTLE RIVAL HOLES · BOMBS", 24, MINT)
    pill(img, 54, ty + 54, "1200 STAGES · 12 CITIES", 24, PINK, (255, 255, 255))
    strip(img, ["frost", "farm", "harbor"], 52, 470, 184, 104, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.62).convert("RGBA")
    edge(img, "top", 400, alpha=225); edge(img, "bottom", 200, alpha=150)
    ty = title(img, W // 2, 28, 108, center=True)
    pill(img, W // 2, ty + 2, "SWALLOW THE CITY", 18, MINT, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 640, alpha=225); edge(img, "bottom", 560, alpha=215)
    ty = title(img, W // 2, 70, 168, center=True)
    pill(img, W // 2, ty + 8, "GROW · SWALLOW · BATTLE TITANS", 30, MINT, center=True)
    strip(img, ["city", "dune", "frost"], 40, H - 300, 270, 160, 40)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
