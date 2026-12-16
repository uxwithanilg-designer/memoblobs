"""Valet Vendetta key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), starts a job, lets the game's own autopilot drive and freezes one moment: the job car rolling up to its
glowing bay (a low film angle from the side, the bay's light column and the district behind), the roof gun firing on a
boss, or a car on the move through each district for the strip of snapshots. Captures go to scripts/art/out/valet.
Then lays the shots out as the site's pictures (a full-bleed scene with a soft edge, the VALET / VENDETTA title with its
gold key, pills and a strip of districts) into public/games/valet-vendetta/: cover.webp (1280x720), card.webp
(600x800), poster.webp (1000x1500), og.jpg (1200x630) and the small cover-sm / poster-sm.

usage: PORT=3263 python scripts/art/valet_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "valet-vendetta")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "valet")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, viewport, shot, spec)
SCENES = [
    ("hero", (1280, 720), "park", {"stage": 2, "d": 8, "lk": 0.4, "az": 105, "dist": 11, "y": 2.4, "ly": 1.0, "fov": 42, "box": [-0.2, 0.92, -0.75, 0.7], "want": [0.15, -0.25], "want2": [0.55, -0.1]}),
    ("tall", (900, 1200), "park", {"stage": 2, "d": 9, "lk": 0.5, "az": 160, "dist": 9, "y": 6.0, "ly": 0.4, "fov": 50, "box": [-0.7, 0.7, -0.88, 0.1], "want": [0, -0.55], "want2": [0.02, -0.12]}),
    ("boss", (1280, 720), "boss", {"stage": 1, "job": 3, "az": 165, "dist": 6.5, "y": 2.6, "fov": 46, "box": [-0.3, 0.9, -0.95, 0.6], "want": [0.15, -0.65], "want2": [0.3, 0.0]}),
    ("lantern", (1280, 720), "drive", {"stage": 201, "job": 0, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
    ("docks", (1280, 720), "drive", {"stage": 301, "job": 1, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
    ("motel", (1280, 720), "drive", {"stage": 401, "job": 2, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
    ("snow", (1280, 720), "drive", {"stage": 501, "job": 1, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
    ("beach", (1280, 720), "drive", {"stage": 601, "job": 0, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
    ("roof", (1280, 720), "drive", {"stage": 801, "job": 3, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
    ("casino", (1280, 720), "drive", {"stage": 1001, "job": 3, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
    ("works", (1280, 720), "drive", {"stage": 1101, "job": 0, "t": 5, "az": 30, "dist": 8, "y": 2.6}),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.vv-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """([shot, sp]) => {
  const g = window.__valet, c = g.camera;
  g.stop(); g.renderer.setPixelRatio(1.5); g.resize(); g.god = true; g.camHold = null;
  // the first park job of the stage whose bay is out in the open (a lot, a kerb or a driveway, not inside a garage)
  // (the job is played as it was set up: setting it up again can pick another bay)
  let job = sp.job || 0, ready = false;
  if (shot === 'park') for (let j = 0; j < 8; j++) { g.attract(sp.stage, j); if ((g.job.mission === 'park' || g.job.mission === 'squeeze') && g.bay && g.bay.kind !== 'garage' && (!sp.kind || g.bay.kind === sp.kind)) { job = j; ready = true; break; } }
  if (!ready) g.attract(sp.stage, job);
  g.play(); g.bot = true;
  let fr = 0; const dist = () => g.bay ? Math.hypot(g.bx - g.car.x, g.bz - g.car.z) : 1e9;
  while (fr < 60 * 150) {
    g.frame(1 / 60); fr++;
    if (shot === 'park' && g.mode === 'drive' && g.bayOn && dist() < sp.d) break;
    if (shot === 'boss' && g.mode === 'drive' && g.boss && g.boss.alive && Math.hypot(g.boss.car.x - g.car.x, g.boss.car.z - g.car.z) < 17 && !isNaN(g.aim) && g.modeT > 4) break;
    if (shot === 'drive' && g.mode === 'drive' && g.modeT > (sp.t || 5) && g.car.speedAbs > 7) break;
  }
  const C = g.car, w = g.map.world, f = [Math.sin(C.a), Math.cos(C.a)], fov = sp.fov || 42, V = c.position.constructor;
  c.fov = fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
  // the subject, the way it faces (u) and where the camera looks
  let ox, oz, u, look, far = null;
  if (shot === 'park') { const ux = g.bx - C.x, uz = g.bz - C.z, ul = Math.hypot(ux, uz) || 1; u = [ux / ul, uz / ul]; ox = C.x + ux * 0.5; oz = C.z + uz * 0.5; look = [C.x + ux * (sp.lk ?? 0.5), sp.ly ?? 1, C.z + uz * (sp.lk ?? 0.5)]; far = [g.bx, 0.4, g.bz]; }
  else if (shot === 'boss') { const B = g.boss.car, ux = B.x - C.x, uz = B.z - C.z, ul = Math.hypot(ux, uz); u = [ux / ul, uz / ul]; ox = C.x; oz = C.z; look = [C.x + ux * 0.62, 1.6, C.z + uz * 0.62]; far = [B.x, 1.4, B.z]; }
  else { u = f; ox = C.x; oz = C.z; look = [C.x - f[0] * 2, 1.0, C.z - f[1] * 2]; }
  const carPts = [[C.x, C.z], [C.x + f[0] * C.hl * 0.75, C.z + f[1] * C.hl * 0.75], [C.x - f[0] * C.hl * 0.75, C.z - f[1] * C.hl * 0.75]];
  // try camera spots around the wanted one: the car in clear view, the bay (or the boss) too, nothing close up filling the frame
  const az0 = (sp.az ?? 100) * Math.PI / 180, ua = Math.atan2(u[0], u[1]);
  let best = null;
  for (const da of [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75]) for (const mir of sp.mirror === false ? [1] : [1, -1]) for (const dk of [1, 0.8, 1.25, 1.5]) for (const hk of [1, 0.8, 1.3]) {
    const a = ua + mir * az0 + da * Math.PI / 180, dist = (sp.dist ?? 8) * dk, cy = (sp.y ?? 2.4) * hk;
    const cx = ox + Math.sin(a) * dist, cz = oz + Math.cos(a) * dist;
    if (w.blocked(cx, cz, 1.0)) continue;
    c.position.set(cx, cy, cz); c.lookAt(look[0], look[1], look[2]); c.updateMatrixWorld();
    let vis = 0; for (const [px, pz] of carPts) if (g.probe(px, 0.9, pz)[1]) vis++;
    if (vis < 2) continue;
    let ok = 0; if (far) { const dd = Math.hypot(far[0] - cx, far[1] - cy, far[2] - cz); if (g.probe(far[0], far[1], far[2])[0] >= dd - 2.5) ok = 1; }
    let near = 0; for (const i of [-0.7, 0, 0.7]) for (const j of [-0.7, 0, 0.7]) { if (g.probe(i, j)[0] < 5) near++; }
    // on screen where the layout wants them: the car (and the bay or boss) inside the frame box, near their spots
    const box = sp.box || [-0.85, 0.85, -0.8, 0.8];
    let out = 0, fit = 0;
    const scr = (x, y, z) => { const v = new V(x, y, z).project(c); if (v.z > 1 || v.x < box[0] || v.x > box[1] || v.y < box[2] || v.y > box[3]) out++; return v; };
    for (const [px, pz] of carPts) scr(px, 0.8, pz);
    const cv = scr(C.x, 0.8, C.z); if (sp.want) fit += Math.hypot(cv.x - sp.want[0], cv.y - sp.want[1]) * 3;
    if (far) { const fv = scr(far[0], far[1], far[2]); if (sp.want2) fit += Math.hypot(fv.x - sp.want2[0], fv.y - sp.want2[1]) * 2; }
    const sc = vis * 3 + ok * 4 - near * 2 - out * 6 - fit - Math.abs(da) / 30 - Math.abs(dk - 1) * 2 - Math.abs(hk - 1) * 1.5;
    if (!best || sc > best.sc) best = { sc, cam: [cx, cy, cz], vis, ok, near, out, da, mir };
  }
  if (!best) { const a = ua + az0; best = { sc: -99, cam: [ox + Math.sin(a) * (sp.dist ?? 8), sp.y ?? 2.4, oz + Math.cos(a) * (sp.dist ?? 8)] }; }
  const cam = best.cam;
  g.camHold = { x: cam[0], y: cam[1], z: cam[2], lx: look[0], ly: look[1], lz: look[2] };
  g.frame(1e-4); c.fov = fov; c.updateProjectionMatrix(); g.frame(1e-4); c.fov = fov; c.updateProjectionMatrix();
  g.renderer.render(g.scene, c);
  return { url: g.renderer.domElement.toDataURL('image/png'), land: g.plan.land.name, mission: g.job.mission, job, bay: g.bay && g.bay.kind, frames: fr, dist: Math.round(dist()), mode: g.mode, view: best && { sc: +best.sc.toFixed(1), vis: best.vis, ok: best.ok, near: best.near, out: best.out, da: best.da } };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, (w, h), shot, spec in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=valet-vendetta", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__valet && window.__valet.plan", timeout=900000)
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


INK = (18, 10, 38)
PINK, TEAL, GOLD = (255, 58, 106), (58, 232, 216), (255, 201, 58)


def edge(img, side, size, color=INK, alpha=215):
    """a soft night-ink fade on one side, so the title reads"""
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


def thumb(im, w, h, border=4, ring=TEAL):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 16)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), ring + (255,)), 19); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, ring + (170,)); sh.paste(dark, (15, 15), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(9))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    rings = [TEAL, PINK, GOLD, TEAL]
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h, ring=rings[i % len(rings)]), (x + i * (w + gap) - 15, y - 15))


def key(img, cx, cy, s):
    """the logo's valet key: a gold key with a ring bow and teeth, outlined in ink, with a neon glow"""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    lw = max(3, int(s * 0.12))
    r = s * 0.42
    bx, by = cx - s * 0.55, cy
    # the shaft and its teeth
    shaft = [(bx + r * 0.7, cy - s * 0.12), (cx + s * 0.95, cy - s * 0.12), (cx + s * 0.95, cy + s * 0.12), (bx + r * 0.7, cy + s * 0.12)]
    teeth = [[(cx + s * 0.55, cy + s * 0.1), (cx + s * 0.7, cy + s * 0.1), (cx + s * 0.7, cy + s * 0.42), (cx + s * 0.55, cy + s * 0.42)],
             [(cx + s * 0.78, cy + s * 0.1), (cx + s * 0.95, cy + s * 0.1), (cx + s * 0.95, cy + s * 0.32), (cx + s * 0.78, cy + s * 0.32)]]
    for poly in [shaft] + teeth:
        d.polygon([(x + s * 0.05, y + s * 0.08) for x, y in poly], fill=PINK + (255,))
    d.ellipse([bx - r + s * 0.05, by - r + s * 0.08, bx + r + s * 0.05, by + r + s * 0.08], fill=PINK + (255,))
    for poly in [shaft] + teeth: d.polygon(poly, fill=GOLD + (255,), outline=INK + (255,), width=lw)
    d.ellipse([bx - r, by - r, bx + r, by + r], fill=GOLD + (255,), outline=INK + (255,), width=lw)
    d.ellipse([bx - r * 0.42, by - r * 0.42, bx + r * 0.42, by + r * 0.42], fill=INK + (255,))
    glow = layer.filter(ImageFilter.GaussianBlur(max(3, int(s * 0.4))))
    img.alpha_composite(Image.eval(glow, lambda v: min(255, int(v * 0.85)))); img.alpha_composite(layer)


def title(img, x, y, size, center=False):
    """VALET (white, stepped in neon pink and ink) over V E N D E T T A (gold, stepped in teal and ink), the gold key"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.62))
    d = ImageDraw.Draw(img)
    a, b = "VALET", "VENDETTA"
    sp1 = size * 0.06
    wa = sum(d.textlength(ch, font=f1) for ch in a) + sp1 * (len(a) - 1)
    sp = size * 0.07
    wb = sum(d.textlength(ch, font=f2) for ch in b) + sp * (len(b) - 1)
    if center and max(wa, wb) > img.width * 0.88:
        k = img.width * 0.88 / max(wa, wb); return title(img, x, y, int(size * k), center)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x + 4
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 16)
    ink = INK + (255,)
    xx = xa
    for ch in a:
        for k, col in ((10, INK), (6, PINK)):
            ld.text((xx, y + k * size / 100), ch, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, y), ch, font=f1, fill=(255, 255, 255, 255), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f1) + sp1
    yb = y + size * 0.98
    xx = xb
    for ch in b:
        for k, col in ((10, INK), (6, (20, 150, 160))):
            ld.text((xx, yb + k * size / 100), ch, font=f2, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, yb), ch, font=f2, fill=GOLD + (255,), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f2) + sp
    # a neon glow behind the letters
    glow = layer.filter(ImageFilter.GaussianBlur(18))
    tint = Image.new("RGBA", img.size, PINK + (0,)); tint.putalpha(Image.eval(glow.split()[3], lambda v: min(255, int(v * 0.5))))
    img.alpha_composite(tint); img.alpha_composite(layer)
    if center: key(img, int(x + wa / 2 + size * 0.55), int(y + size * 0.5), int(size * 0.42))
    else: key(img, int(xa + wa + size * 0.62), int(y + size * 0.52), int(size * 0.42))
    return yb + size * 0.78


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
    W, H = 1280, 720
    img = cover_fit(shot("hero"), W, H, 0.5, 0.5).convert("RGBA")
    edge(img, "left", 640); edge(img, "bottom", 220, alpha=160)
    ty = title(img, 52, 30, 120)
    pill(img, 58, ty + 8, "PARK · SNEAK · CHASE · SHOOT", 24, GOLD)
    pill(img, 58, ty + 62, "1200 STAGES · 12 DISTRICTS · BOSSES", 24, PINK, (255, 255, 255))
    strip(img, ["lantern", "snow", "casino"], 58, 540, 196, 110, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("boss"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 620); edge(img, "bottom", 200, alpha=150)
    ty = title(img, 48, 24, 110)
    pill(img, 54, ty + 6, "TAKE BACK THE CARS", 24, GOLD)
    pill(img, 54, ty + 58, "1200 STAGES · 12 DISTRICTS", 24, PINK, (255, 255, 255))
    strip(img, ["beach", "motel", "roof"], 52, 474, 184, 102, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.5).convert("RGBA")
    edge(img, "top", 360, alpha=210); edge(img, "bottom", 190, alpha=140)
    ty = title(img, W // 2 - 30, 26, 96, center=True)
    pill(img, W // 2, ty + 6, "3D CAR PARKING WAR", 18, GOLD, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.5).convert("RGBA")
    edge(img, "top", 600, alpha=215); edge(img, "bottom", 320, alpha=190)
    ty = title(img, W // 2 - 50, 70, 160, center=True)
    pill(img, W // 2, ty + 12, "PARK · SNEAK · CHASE · SHOOT", 28, GOLD, center=True)
    pill(img, W // 2, H - 110, "1200 STAGES · 12 DISTRICTS · BOSSES", 28, PINK, (255, 255, 255), center=True)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
