"""Wishwater Isles key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), loads a phase on one of the islands, lets the game's own autopilot play it for a few seconds (raccoon
raiders charging, blaster shots and splats in the air, coins flying), then freezes that moment and frames it from a
cinematic angle: low behind the hero towards the action, up at a boss machine, along the floating sky course, or a
wide look over the island. The colour is brought back (the art shows the islands bright, the way you leave them).
Captures go to scripts/art/out/wish. Then lays the shots out as the site's pictures (a full-bleed scene with a soft
edge, the WISHWATER / ISLES title, pills and a strip of island snapshots) into public/games/wishwater-isles/:
cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3217 python scripts/art/wish_art.py [capture] [build]      (ONLY=raid,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "wishwater-isles")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "wish")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, phase, viewport, seconds of play, mood, shot)
SCENES = [
    ("raid", 1, 0, (1280, 720), 16, "day", "hero"),
    ("boss", 1, 10, (1280, 720), 13, "sunset", "boss"),
    ("obby", 1, 4, (1280, 720), 9, "day", "obby"),
    ("fish", 1, 2, (1280, 720), 7, "sunset", "fish"),
    ("blossom", 101, 0, (1280, 720), 12, "day", "hero"),
    ("candy", 701, 0, (1280, 720), 12, "day", "hero"),
    ("frost", 501, 0, (1280, 720), 12, "dawn", "hero"),
    ("neon", 801, 0, (1280, 720), 12, "night", "hero"),
    ("ember", 601, 0, (1280, 720), 12, "sunset", "hero"),
    ("coral", 301, 0, (1280, 720), 12, "day", "wide"),
    ("cloud", 901, 0, (1280, 720), 12, "day", "wide"),
    ("isle", 1, 0, (1280, 720), 4, "day", "wide"),
    ("tall", 1, 0, (720, 1280), 16, "day", "hero"),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.wi-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
START = """([n, ph]) => {
  const g = window.__wish;
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {}; g.opts.onCoins = () => {}; g.opts.onLives = () => {}; g.opts.onBombs = () => {};
  g.noOverlay = true; g.lives = 5; g.load(n, ph, 'intro'); g.bot = true; g.speed = 1;
  return g.plan.phases[ph].kind + ' on ' + g.plan.island.name;
}"""
SHOOT = """([mood, shot, gloom]) => {
  const g = window.__wish, c = g.camera, tall = innerHeight > innerWidth, V = c.position.constructor;
  g.stop(); g.renderer.setPixelRatio(1.5); g.resize(); g.camHold = null; g.bot = false; g.stickX = 0; g.stickZ = 0;
  g.hp = g.hpMax;
  if (mood) g.artMood(mood);
  const H = (x, z) => Math.max(0, g.groundAt(x, z));
  const px = g.px, py = g.py, pz = g.pz;
  // where the action is: the boss, the next pads, the water off the pier, or a charge of raiders we stage in front of you
  let fx = Math.sin(g.face), fz = Math.cos(g.face), tx, ty, tz;
  const b = g.bossI;
  if (shot === 'boss' && b.on) { tx = b.x; tz = b.z; ty = H(b.x, b.z) + (g.boss ? g.boss.rig.height * 0.45 : 3) + b.y * 0.5; }
  else if (shot === 'obby') { const P = g.course.pieces, k = Math.min(P.length - 1, g.bestPiece + 3); tx = P[k].x; tz = P[k].z; ty = P[k].y; }
  else if (shot === 'fish') { const d = g.lm.dockEnd; tx = d.x + Math.cos(d.ang) * 9; tz = d.z + Math.sin(d.ang) * 9; ty = 0; }
  else { tx = px + fx * 10; tz = pz + fz * 10; ty = py + 1; }
  let dx = tx - px, dz = tz - pz; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  g.face = Math.atan2(dx, dz);
  // sharp shadows, and no islanders wandering through the shot
  const sh = g.sunL.shadow; if (g.sunL.castShadow) { sh.mapSize.set(4096, 4096); sh.camera.left = -34; sh.camera.right = 34; sh.camera.top = 34; sh.camera.bottom = -34; sh.camera.updateProjectionMatrix(); if (sh.map) { sh.map.dispose(); sh.map = null; } }
  if (shot !== 'wide') { for (const v of g.vills) if (v.on && Math.hypot(v.x - px, v.z - pz) < 16) g.dropVill(v); for (const q of g.picks) if (q.on && q.kind !== 'coin' && Math.hypot(q.x - px, q.z - pz) < 9) g.dropPick(q); }
  let side0 = 1;
  { const V3 = c.position.constructor, qx0 = -dz, qz0 = dx, test = (sg) => { c.position.set(px + dx * 2.5 + qx0 * 8.5 * sg, py + 2.4, pz + dz * 2.5 + qz0 * 8.5 * sg); c.lookAt(px + dx * 4.5, py + 1.2, pz + dz * 4.5); c.updateMatrixWorld(); return new V3(tx, ty, tz).project(c).x - new V3(px, py + 1, pz).project(c).x; };
    side0 = tall || test(1) > 0 ? 1 : -1; }
  if (shot === 'hero') {
    for (const f of g.foes) if (f.on && !f.boss && Math.hypot(f.x - px, f.z - pz) < 30) g.hitFoe(f, 1e6, px, pz, false);
    for (let k = 0; k < 20; k++) g.frame(1 / 60);
    const kinds = ['scamp', 'scamp', 'slinger', 'scamp', 'bruiser', 'scamp', 'slinger', 'scamp', 'scamp', 'bomber'];
    for (let k = 0; k < kinds.length; k++) {
      const along = (tall ? 5 : 5.5) + (k % 4) * 1.8 + Math.random() * 0.8, side = ((k % 5) - 2) * (tall ? 1.5 : 1.9) + (Math.random() - 0.5);
      const x = px + dx * along - dz * side, z = pz + dz * along + dx * side;
      if (g.groundAt(x, z) < 0.2) continue;
      const f = g.spawnFoe(kinds[k], x, z); if (f) { f.face = Math.atan2(px - x, pz - z); f.st = 0; f.cd = 9; f.t = 1; f.walk = Math.random() * 6; }
    }
  }
  // let the moment play out a little: shots leave the blaster, raiders run in, one gets splatted
  for (let k = 0; k < 8; k++) { g.frame(1 / 60); g.px = px; g.pz = pz; g.hp = g.hpMax; }
  if (shot === 'hero') { let best = null, bd = 1e9; for (const f of g.foes) if (f.on && !f.boss) { const d = Math.hypot(f.x - px, f.z - pz); if (d < bd) { bd = d; best = f; } } if (best) g.hitFoe(best, 1e6, px, pz, false); }
  for (let k = 0; k < 4; k++) { g.frame(1 / 60); g.px = px; g.pz = pz; g.hp = g.hpMax; }
  g.wu.uGloom.value = gloom;
  const qx = -dz, qz = dx;
  let cx, cy, cz, lx, ly, lz;
  const place = (sgn) => {
    if (shot === 'hero') { const fwd = tall ? -4.5 : -5.2, side = tall ? 3.6 : 3.4; cx = px + dx * fwd + qx * side * sgn; cz = pz + dz * fwd + qz * side * sgn; cy = py + (tall ? 3.2 : 2.9); lx = px + dx * (tall ? 4 : 5); lz = pz + dz * (tall ? 4 : 5); ly = py + (tall ? 0.9 : 1.0); }
    else if (shot === 'boss') { const back = tall ? 12 : 10; cx = px - dx * back + qx * (tall ? 3 : 5.5) * sgn; cz = pz - dz * back + qz * (tall ? 3 : 5.5) * sgn; cy = py + 2.2; lx = px * 0.4 + tx * 0.6; lz = pz * 0.4 + tz * 0.6; ly = ty * 0.75 + py * 0.25; }
    else if (shot === 'obby') { cx = px - dx * 6 + qx * 9 * sgn; cz = pz - dz * 6 + qz * 9 * sgn; cy = py + 4.5; lx = (px + tx) / 2; lz = (pz + tz) / 2; ly = (py + ty) / 2 + 0.5; }
    else if (shot === 'fish') { cx = px - dx * 4 + qx * 7 * sgn; cz = pz - dz * 4 + qz * 7 * sgn; cy = py + 2.6; lx = px + dx * 5; lz = pz + dz * 5; ly = py + 0.8; }
    else { const t = g.lm.tree, a = 0.9; cx = t.x + Math.sin(a) * 78; cz = t.z + Math.cos(a) * 78; cy = 38; lx = t.x - Math.sin(a) * 6; lz = t.z - Math.cos(a) * 6; ly = 2; }
    cy = Math.max(cy, H(cx, cz) + 1.6);
    c.fov = tall ? 60 : 48; c.updateProjectionMatrix(); c.position.set(cx, cy, cz); c.lookAt(lx, ly, lz); c.updateMatrixWorld();
    const h = new V(px, py + 1, pz).project(c), t = new V(tx, ty, tz).project(c); return [h.x, t.x];
  };
  // pick the side where the action reads left to right (you on the left of it), then slide the frame so you sit
  // right of the title on wide art and in the middle on tall art
  let [hx, ax] = place(shot === 'hero' ? side0 : 1); if (shot !== 'wide' && shot !== 'hero' && ax < hx) [hx, ax] = place(-1);
  if (shot !== 'wide') {
    const want = tall ? -0.1 : 0.12;
    for (let k = 0; k < 6; k++) { const off = (hx - want) * (tall ? 2.5 : 4); const rx = c.matrixWorld.elements[0], rz = c.matrixWorld.elements[2]; lx += rx * off; lz += rz * off; c.lookAt(lx, ly, lz); c.updateMatrixWorld(); hx = new V(px, py + 1, pz).project(c).x; }
  }
  g.camHold = { x: cx, y: cy, z: cz, lx, ly, lz };
  if (g.boss) g.boss.mat.userData.flash.value = 0;
  g.renderer.render(g.scene, c);
  let n = 0; for (const f of g.foes) if (f.on) n++;
  return { url: g.renderer.domElement.toDataURL('image/png'), foes: n, kind: g.phase.kind, island: g.plan.island.name, hx: +hx.toFixed(2) };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, stage, ph, (w, h), secs, mood, shot in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=wishwater-isles", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__wish && window.__wish.loaded >= 0", timeout=900000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1200)
            print("load", name, pg.evaluate(START, [stage, ph]), flush=True)
            pg.wait_for_function(f"() => window.__wish.mode === 'play' && window.__wish.phaseI === {ph}", timeout=120000)
            if shot == "boss": pg.wait_for_function("() => window.__wish.bossI.on && window.__wish.bossI.st !== 'enter' && window.__wish.mode === 'play'", timeout=120000)
            pg.wait_for_timeout(int(secs * 1000))
            info = pg.evaluate(SHOOT, [mood, shot, 0.0 if shot != "wide" else 0.0])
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


def edge(img, side, size, color=(10, 40, 62), alpha=215):
    """a soft deep-sea fade on one side, so the title reads"""
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.7)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=4):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 18)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (255, 255, 255, 255)), 21); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, (6, 30, 48, 150)); sh.paste(dark, (15, 22), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(7))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def bubble(img, cx, cy, r):
    """the logo's iridescent wish bubble"""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    cols = [(122, 242, 255), (255, 154, 210), (255, 226, 122), (154, 255, 200)]
    for k in range(4):
        rr = r - k * max(2, r // 14)
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=cols[k] + (200,), width=max(3, r // 10))
    d.ellipse([cx - r * 0.82, cy - r * 0.82, cx + r * 0.82, cy + r * 0.82], fill=(255, 255, 255, 46))
    d.ellipse([cx - r * 0.55, cy - r * 0.62, cx - r * 0.12, cy - r * 0.28], fill=(255, 255, 255, 190))
    glow = layer.filter(ImageFilter.GaussianBlur(max(2, r // 5)))
    img.alpha_composite(glow); img.alpha_composite(layer)


def title(img, x, y, size, center=False):
    """WISHWATER (sunny white, extruded in deep teal) over I S L E S (coral, extruded in plum), a bubble on the I"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.66))
    d = ImageDraw.Draw(img)
    a, b = "WISHWATER", "ISLES"
    wa = d.textlength(a, font=f1)
    if center and wa > img.width * 0.9:
        size = int(size * img.width * 0.9 / wa); f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.66)); wa = d.textlength(a, font=f1)
    sp = size * 0.1
    wb = sum(d.textlength(ch, font=f2) for ch in b) + sp * (len(b) - 1)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x + 4
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 18)
    ink = (8, 34, 52, 255)
    for k, col in ((11, (8, 34, 52)), (8, (14, 92, 110)), (4, (34, 170, 170))):
        ld.text((xa, y + k * size / 100), a, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
    ld.text((xa, y), a, font=f1, fill=(255, 252, 236, 255), stroke_width=sw, stroke_fill=ink)
    # a sunny sheen across the top half of the letters
    sheen = Image.new("RGBA", img.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sheen)
    sd.text((xa, y), a, font=f1, fill=(255, 226, 122, 255))
    cut = Image.new("L", img.size, 0); ImageDraw.Draw(cut).rectangle([0, y + size * 0.62, img.width, img.height], fill=255)
    sheen.putalpha(Image.composite(Image.new("L", img.size, 0), sheen.split()[3], cut))
    layer.alpha_composite(sheen)
    yb = y + size * 1.02
    xx = xb
    for i, ch in enumerate(b):
        for k, col in ((9, (8, 34, 52)), (6, (120, 30, 70)), (3, (200, 60, 70))):
            ld.text((xx, yb + k * size / 100), ch, font=f2, fill=col + (255,), stroke_width=max(2, sw - 1), stroke_fill=ink)
        ld.text((xx, yb), ch, font=f2, fill=(255, 122, 74, 255), stroke_width=max(2, sw - 1), stroke_fill=ink)
        xx += d.textlength(ch, font=f2) + sp
    shadow = layer.filter(ImageFilter.GaussianBlur(14))
    shadow = Image.eval(shadow, lambda v: min(255, int(v * 0.55)))
    img.alpha_composite(shadow); img.alpha_composite(layer)
    bubble(img, int(xb + wb + size * 0.42), int(yb + size * 0.3), int(size * 0.3))
    return yb + size * 0.82


def pill(img, x, y, text, size, bg, fg=(8, 34, 52), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=(8, 34, 52))
    d.rounded_rectangle([x0, y, x1, y1], (y1 - y) / 2, fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    TEAL, CORAL, SUN = (122, 242, 222), (255, 122, 74), (255, 226, 122)
    W, H = 1280, 720
    img = cover_fit(shot("raid"), W, H, 0.6, 0.5).convert("RGBA")
    edge(img, "left", 660); edge(img, "bottom", 220, alpha=150)
    ty = title(img, 52, 34, 112)
    pill(img, 58, ty + 6, "BLAST RAIDERS · FISH · BUILD · OBBY", 24, TEAL)
    pill(img, 58, ty + 60, "1200 STAGES · 12 ISLANDS · BOSSES", 24, CORAL, (255, 255, 255))
    strip(img, ["blossom", "candy", "neon"], 58, 534, 196, 112, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("boss"), W, H, 0.6, 0.45).convert("RGBA")
    edge(img, "left", 620); edge(img, "bottom", 200, alpha=150)
    ty = title(img, 48, 26, 104)
    pill(img, 54, ty + 4, "BRING THE COLOUR BACK", 24, TEAL)
    pill(img, 54, ty + 56, "1200 STAGES · 12 ISLANDS", 24, CORAL, (255, 255, 255))
    strip(img, ["obby", "fish", "frost"], 52, 470, 184, 104, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.62).convert("RGBA")
    edge(img, "top", 380, alpha=205); edge(img, "bottom", 190, alpha=140)
    ty = title(img, W // 2, 26, 100, center=True)
    pill(img, W // 2, ty + 4, "ISLAND ADVENTURE", 18, SUN, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.58).convert("RGBA")
    edge(img, "top", 620, alpha=210); edge(img, "bottom", 560, alpha=200)
    ty = title(img, W // 2, 70, 160, center=True)
    pill(img, W // 2, ty + 10, "BLAST · FISH · BUILD · BRING BACK THE COLOUR", 26, TEAL, center=True)
    strip(img, ["coral", "ember", "cloud"], 40, H - 300, 270, 160, 40)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
