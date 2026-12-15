"""Featherbolt Wars key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), loads a fort, lets the game's own autopilot fling its birds and freezes one moment: a bird on its way
in (the camera is solved so the bird sits mid-frame and the fort with its Snatchers on the right), the burst just after
a bird smashes in (a low angle along the lane, the land's own sky and set pieces behind), or a boss machine. The bird
in the hero shots is drawn a little larger than in play, so it reads on a small card. Captures go to
scripts/art/out/bolt. Then lays the shots out as the site's pictures (a full-bleed scene with a soft edge, the
FEATHERBOLT / WARS title, pills and a strip of land snapshots) into public/games/featherbolt-wars/:
cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3263 python scripts/art/bolt_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "featherbolt-wars")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "bolt")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, viewport, shot, spec)
SCENES = [
    ("hero", (1280, 720), "hero", {"stage": 60, "fort": 0, "atX": 15.5, "want": [0.12, 0.22, 0.6, -0.42], "fov": 44, "scale": 2.0}),
    ("tall", (720, 1280), "hero", {"stage": 60, "fort": 0, "lob": True, "atY": 10.5, "want": [-0.05, 0.12, 0.12, -0.5], "fov": 52, "scale": 2.0}),
    ("air", (1280, 720), "hero", {"stage": 330, "fort": 0, "atX": 14, "want": [0.12, 0.05, 0.62, 0.1], "fov": 46, "scale": 1.8, "fy": 7.5}),
    ("boss", (1280, 720), "boss", {"stage": 1, "fort": 7}),
    ("canyon", (1280, 720), "smash", {"stage": 130, "fort": 0}),
    ("jungle", (1280, 720), "smash", {"stage": 230, "fort": 0}),
    ("frost", (1280, 720), "smash", {"stage": 330, "fort": 3}),
    ("cove", (1280, 720), "smash", {"stage": 430, "fort": 0}),
    ("crater", (1280, 720), "smash", {"stage": 530, "fort": 0}),
    ("autumn", (1280, 720), "smash", {"stage": 630, "fort": 0}),
    ("blossom", (1280, 720), "smash", {"stage": 830, "fort": 0}),
    ("crystal", (1280, 720), "smash", {"stage": 930, "fort": 0}),
    ("cloud", (1280, 720), "smash", {"stage": 1030, "fort": 0}),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.fb-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """([shot, sp]) => {
  const g = window.__bolt, c = g.camera, V = c.position.constructor;
  g.stop(); g.noOverlay = true; g.renderer.setPixelRatio(1.5); g.resize();
  g.camHold = null; g.loadStage(sp.stage, sp.fort, true); g.bot = !sp.lob; g.hearts = 9;
  const f = g.fort, alive = () => f.ps.filter((p) => p.alive && p.b && p.kind !== 'ledge');
  const bird = () => g.flyers.find((q) => q.on && q.b && q.kind === 'bird');
  let fr = 0, hitAt = -1, info = '';
  let lobX = 0;
  if (sp.lob) {
    // a high lob that drops onto the fort's first tower: the bird comes down over it (a tall picture)
    while (fr < 60 * 20 && !(g.mode === 'aim' && g.loadT >= 1)) { g.frame(1 / 60); fr++; }
    const xs0 = alive().map((p) => p.b.x), fx0 = Math.min(...xs0) + 1.5; lobX = fx0 + f.ox;
    const pw = 24 * g.gunDef.power, len = 2.6, k = 0.04, gr = 10;
    let bestTh = 1.1, bestE = 1e9;
    for (let th = 0.95; th <= 1.35; th += 0.002) {
      const sx = 0.2 - Math.cos(th) * len, sy = 2.1 - Math.sin(th) * len, vx = pw * Math.cos(th), vy = pw * Math.sin(th), q = 1 - ((fx0 - sx) * k) / vx;
      if (q <= 0) continue; const t = -Math.log(q) / k, e1 = 1 - q, y = sy + ((vy + gr / k) * e1) / k - (gr * t) / k;
      if (Math.abs(y - 3) < bestE) { bestE = Math.abs(y - 3); bestTh = th; }
    }
    g.pullX = -Math.cos(bestTh) * len; g.pullY = -Math.sin(bestTh) * len; g.release();
  }
  // play until the moment: a bird on its way in, a bird just smashed in, or the boss up and about
  while (fr < 60 * 60) {
    g.frame(1 / 60); fr++;
    const fl = bird();
    if (shot === 'hero' && !sp.lob && fl && fl.b.x >= sp.atX && fl.firstHitT < 0) break;
    if (shot === 'hero' && sp.lob && fl && fl.b.vy < 0 && fl.b.y < sp.atY && fl.firstHitT < 0) break;
    if (shot === 'smash' && fl && fl.firstHitT >= 0 && hitAt < 0) hitAt = fr;
    if (shot === 'smash' && hitAt > 0 && fr - hitAt >= 18) break;
    if (shot === 'boss' && fr > 60 * 6 && g.mode === 'aim') break;
  }
  const fl = bird();
  const set = (cx, cy, cz, lx, ly, lz, fov) => { g.camHold = { x: cx, y: cy, z: cz, lx, ly, lz }; c.fov = fov; c.updateProjectionMatrix(); };
  // look at the target so that a point lands where we want it on the screen
  const aimAt = (cx, cy, cz, bx, by, wx, wy) => {
    let lx = bx + 3, ly = by - 1, lz = 0;
    for (let k = 0; k < 14; k++) {
      c.position.set(cx, cy, cz); c.lookAt(lx, ly, lz); c.updateMatrixWorld();
      const p = new V(bx, by, 0).project(c), e = c.matrixWorld.elements, d = Math.hypot(lx - cx, ly - cy, lz - cz);
      const sx = (p.x - wx) * d * 0.5, sy = (p.y - wy) * d * 0.3;
      lx += e[0] * sx + e[4] * sy; ly += e[1] * sx + e[5] * sy; lz += e[2] * sx + e[6] * sy;
    }
    return [lx, ly, lz];
  };
  const xs = alive().map((p) => p.b.x + f.ox), x0 = Math.min(...xs), x1 = Math.max(...xs), top = Math.max(...alive().map((p) => p.b.y));
  if (shot === 'hero' && fl) {
    // search a camera spot for the bird mid-frame and the fort where the layout wants it
    const bx = fl.b.x + f.ox, by = fl.b.y, fx = sp.lob ? lobX : (x0 + Math.min(x1, x0 + 12)) / 2, fy = sp.fy ?? 2.6, w = sp.want;
    c.fov = sp.fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
    let best = null;
    // the camera stays about level with the bird (sky and hills behind it, not a look down on the grass)
    for (let cz = sp.lob ? 11 : 7; cz <= 18; cz += 0.5) for (let ax = -4; ax <= 8; ax += 0.5) for (let cy = Math.max(sp.lob ? 3.2 : 1.4, by - (sp.lob ? 9 : 3.5)); cy <= by + 0.6; cy += 0.35) {
      const L = aimAt(bx + ax, cy, cz, bx, by, w[0], w[1]);
      c.position.set(bx + ax, cy, cz); c.lookAt(L[0], L[1], L[2]); c.updateMatrixWorld();
      const q = new V(fx, fy, 0).project(c), p = new V(bx, by, 0).project(c), qt = new V(fx, fy + 3.2, 0).project(c), qb = new V(fx, 0, 0).project(c);
      const pitch = Math.asin((L[1] - cy) / Math.hypot(L[0] - bx - ax, L[1] - cy, L[2] - cz));
      const out = Math.max(0, Math.abs(qt.x) - 0.92) + Math.max(0, Math.abs(qb.x) - 0.92) + Math.max(0, -0.95 - qb.y) + Math.max(0, qt.y - 0.95);
      const err = Math.hypot(q.x - w[2], q.y - w[3]) + Math.hypot(p.x - w[0], p.y - w[1]) * 3 + Math.max(0, -pitch - (sp.lob ? 0.45 : 0.06)) * 6 + out * 4 - (18 - cz) * 0.01;
      if (!best || err < best.err) best = { err, cam: [bx + ax, cy, cz], L };
    }
    set(best.cam[0], best.cam[1], best.cam[2], best.L[0], best.L[1], best.L[2], sp.fov);
    info = 'bird ' + fl.bird.id + ' err ' + best.err.toFixed(2);
  } else if (shot === 'smash') {
    // low along the lane, a little in front of where the bird went in
    const ix = fl ? fl.b.x + f.ox : (x0 + x1) / 2, iy = fl ? fl.b.y : 2;
    set(ix - 7.5, Math.max(1.5, iy * 0.45 + 1.1), 10.5, ix + 2.2, Math.max(1.6, iy * 0.6 + 0.9), 0, 42);
    info = 'impact at ' + ix.toFixed(1) + ',' + iy.toFixed(1);
  } else {
    const hb = f.hull && f.hull.b, hx = hb ? hb.x + f.ox : (x0 + x1) / 2, hy = hb ? hb.y : 3;
    set(hx - 10, 2.2, 12.5, hx - 1.5, hy + 0.6, 0, 42);
    info = 'boss at ' + hx.toFixed(1);
  }
  g.frame(1e-4);
  if (shot === 'hero' && fl && fl.rig) { fl.rig.root.scale.multiplyScalar(sp.scale); fl.rig.root.updateMatrixWorld(true); }
  g.renderer.render(g.scene, c);
  return { url: g.renderer.domElement.toDataURL('image/png'), land: g.plan.land.name, mission: g.plan.forts[sp.fort].mission, info, foes: f.foes };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, (w, h), shot, spec in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=featherbolt-wars", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__bolt && window.__bolt.plan", timeout=900000)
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


INK = (42, 16, 72)


def edge(img, side, size, color=INK, alpha=215):
    """a soft dusk-purple fade on one side, so the title reads"""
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
    dark = Image.new("RGBA", frame.size, INK + (150,)); sh.paste(dark, (15, 22), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(7))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def bolt(img, cx, cy, s):
    """the logo's lightning feather-bolt: gold, outlined in ink, with a soft glow"""
    pts = [(-0.18, -1.0), (0.42, -1.0), (0.08, -0.22), (0.48, -0.22), (-0.3, 1.0), (-0.06, 0.12), (-0.46, 0.12)]
    poly = [(cx + x * s, cy + y * s) for x, y in pts]
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    d.polygon([(x + s * 0.06, y + s * 0.1) for x, y in poly], fill=(232, 52, 58, 255))
    d.polygon(poly, fill=(255, 224, 74, 255), outline=INK + (255,), width=max(3, int(s * 0.09)))
    glow = layer.filter(ImageFilter.GaussianBlur(max(3, int(s * 0.35))))
    img.alpha_composite(Image.eval(glow, lambda v: min(255, int(v * 0.8)))); img.alpha_composite(layer)


def title(img, x, y, size, center=False):
    """FEATHERBOLT (white, stepped in orange and ink) over W A R S (sun yellow, stepped in red and ink), a gold bolt"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.92))
    d = ImageDraw.Draw(img)
    a, b = "FEATHERBOLT", "WARS"
    wa = d.textlength(a, font=f1)
    if center and wa > img.width * 0.9:
        size = int(size * img.width * 0.9 / wa); f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.92)); wa = d.textlength(a, font=f1)
    sp = size * 0.2
    wb = sum(d.textlength(ch, font=f2) for ch in b) + sp * (len(b) - 1)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x + 4
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 16)
    ink = INK + (255,)
    for k, col in ((9, INK), (5, (255, 122, 58))):
        ld.text((xa, y + k * size / 100), a, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
    ld.text((xa, y), a, font=f1, fill=(255, 255, 255, 255), stroke_width=sw, stroke_fill=ink)
    yb = y + size * 0.9
    xx = xb
    for ch in b:
        for k, col in ((9, INK), (5, (232, 52, 58))):
            ld.text((xx, yb + k * size / 100), ch, font=f2, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, yb), ch, font=f2, fill=(255, 224, 74, 255), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f2) + sp
    shadow = layer.filter(ImageFilter.GaussianBlur(14))
    shadow = Image.eval(shadow, lambda v: min(255, int(v * 0.55)))
    img.alpha_composite(shadow); img.alpha_composite(layer)
    bolt(img, int(xb + wb + size * 0.5), int(yb + size * 0.48), int(size * 0.5))
    return yb + size * 1.08


def pill(img, x, y, text, size, bg, fg=INK, center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=INK)
    d.rounded_rectangle([x0, y, x1, y1], (y1 - y) / 2, fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    SUN, FIRE, SKY = (255, 224, 74), (255, 122, 58), (138, 222, 255)
    W, H = 1280, 720
    img = cover_fit(shot("hero"), W, H, 0.5, 0.5).convert("RGBA")
    edge(img, "left", 640); edge(img, "bottom", 210, alpha=150)
    ty = title(img, 52, 30, 104)
    pill(img, 58, ty + 4, "FLING · SMASH · FREE THE SKY EGGS", 24, SUN)
    pill(img, 58, ty + 58, "1200 STAGES · 12 LANDS · BOSSES", 24, FIRE, (255, 255, 255))
    strip(img, ["canyon", "crater", "cloud"], 58, 534, 196, 112, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("boss"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 620); edge(img, "bottom", 200, alpha=150)
    ty = title(img, 48, 24, 98)
    pill(img, 54, ty + 2, "BRING THE FORTS DOWN", 24, SUN)
    pill(img, 54, ty + 54, "1200 STAGES · 12 LANDS", 24, FIRE, (255, 255, 255))
    strip(img, ["autumn", "blossom", "cove"], 52, 470, 184, 104, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.8).convert("RGBA")
    edge(img, "top", 380, alpha=205); edge(img, "bottom", 190, alpha=140)
    ty = title(img, W // 2, 26, 84, center=True)
    pill(img, W // 2, ty + 4, "BIRD SLINGSHOT WAR", 18, SUN, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.9).convert("RGBA")
    edge(img, "top", 620, alpha=210); edge(img, "bottom", 300, alpha=190)
    ty = title(img, W // 2, 70, 136, center=True)
    pill(img, W // 2, ty + 10, "FLING · SMASH · FREE THE SKY EGGS", 26, SUN, center=True)
    pill(img, W // 2, H - 110, "1200 STAGES · 12 LANDS · BOSSES", 28, FIRE, (255, 255, 255), center=True)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
