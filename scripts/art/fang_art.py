"""Sunfang Run key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), starts a leg, lets the game's own autopilot run and freezes one moment: the runner sprinting at the
camera with the Sunfang colossus right behind (a low film angle, the cliff path and the world behind), the wrist gun
firing on a boss, or a runner on the move through each world for the strip of snapshots. Captures go to
scripts/art/out/fang. Then lays the shots out as the site's pictures (a full-bleed scene with a soft edge, the SUNFANG /
RUN title with its sun crest, pills and a strip of worlds) into public/games/sunfang-run/: cover.webp (1280x720),
card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630) and the small cover-sm / poster-sm.

usage: PORT=3263 python scripts/art/fang_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "sunfang-run")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "fang")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, viewport, shot, spec): front = the camera ahead of the runner looking back (the colossus behind);
# chase = the game's own camera; boss = the game's own camera once the boss is in the fight
SCENES = [
    ("hero", (1280, 720), "front", {"stage": 1, "leg": 0, "t": 6.5, "fwd": 5.4, "right": 2.7, "up": 1.15, "lback": 5.5, "lup": 2.5, "lr": 3.2, "fov": 54, "chase": 7.5, "seed": 5}),
    ("tall", (900, 1200), "front", {"stage": 1, "leg": 0, "t": 6.5, "fwd": 5.2, "right": 2.0, "up": 1.0, "lback": 4.5, "lup": 3.1, "lr": 1.1, "fov": 60, "chase": 7.0, "seed": 5}),
    ("boss", (1280, 720), "boss", {"stage": 1, "leg": 4, "seed": 3}),
    ("jungle", (1280, 720), "chase", {"stage": 101, "leg": 0, "t": 5, "seed": 2}),
    ("frost", (1280, 720), "chase", {"stage": 201, "leg": 0, "t": 5, "seed": 2}),
    ("dunes", (1280, 720), "chase", {"stage": 301, "leg": 0, "t": 5, "seed": 2}),
    ("ember", (1280, 720), "chase", {"stage": 401, "leg": 0, "t": 5, "seed": 2}),
    ("crystal", (1280, 720), "chase", {"stage": 701, "leg": 0, "t": 5, "seed": 2}),
    ("blossom", (1280, 720), "chase", {"stage": 901, "leg": 0, "t": 5, "seed": 2}),
    ("atlantis", (1280, 720), "chase", {"stage": 1001, "leg": 0, "t": 5, "seed": 2}),
    ("golden", (1280, 720), "chase", {"stage": 1101, "leg": 0, "t": 5, "seed": 2}),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.sf-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """([shot, sp]) => {
  // a seeded Math.random: the course, the sparks and the autopilot come out the same every run
  let a = (sp.seed || 1) >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__fang, c = g.camera;
  g.stop(); g.renderer.setPixelRatio(1.5); g.resize(); g.god = true; g.camHold = false;
  g.attract(sp.stage, sp.leg || 0); g.play(); g.bot = true;
  let fr = 0;
  // past the swoop-in: the shot is all running
  while (g.mode !== 'run' && fr < 60 * 20) { g.frame(1 / 60); fr++; }
  const t0 = g.t;
  while (fr < 60 * 160) {
    if (sp.chase) { g.chaseD = sp.chase; g.chaseT = sp.chase; }
    g.frame(1 / 60); fr++;
    const cur = g.cur, onPath = cur.kind === 'path' || cur.kind === 'bridge';
    // a straight bit of path with room ahead and behind, the runner on the ground in the middle lane or near it
    const view = g.views.get(cur.id), near = view ? view.items.some((iv) => iv.item.alive && iv.item.u > g.u - (sp.chase || 9) - 5 && iv.item.u < g.u + 13) : true, clean = g.pw.shield <= 0 && g.pw.boost <= 0 && g.pw.wings <= 0;
    if (shot === 'front' && g.t - t0 > sp.t && onPath && g.mode === 'run' && !g.air && g.slideT <= 0 && g.u > 14 && g.u < cur.len - 16 && Math.abs(g.v) < 0.4 && !near && !cur.coins.some((k) => !k.taken && k.u > g.u - 1 && k.u < g.u + 9) && Math.abs(Math.sin(g.phase)) > 0.9 && clean) break;
    if (shot === 'chase' && g.t - t0 > sp.t && onPath && g.mode === 'run' && g.u > 6 && g.u < cur.len - 12) break;
    if (shot === 'boss' && g.boss && !g.boss.dead && g.boss.intro <= 0 && g.reveal <= 0 && g.t - t0 > 5 && g.shootT > 0.05 && onPath && g.boss.hp < g.boss.max * 0.92) break;
  }
  if (shot === 'front') {
    const P = g.P, yaw = g.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    g.camHold = true;
    c.position.set(P.x + fx * sp.fwd + rx * sp.right, P.y + sp.up, P.z + fz * sp.fwd + rz * sp.right);
    const lr = sp.lr || 0; c.lookAt(P.x - fx * sp.lback + rx * lr, P.y + sp.lup, P.z - fz * sp.lback + rz * lr);
    c.fov = sp.fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
    g.frame(1e-4); c.fov = sp.fov; c.updateProjectionMatrix();
  }
  g.renderer.render(g.scene, c);
  return { url: g.renderer.domElement.toDataURL('image/png'), world: g.plan.world.name, leg: g.legI, kind: g.cur.kind, frames: fr, mode: g.mode, boss: g.boss ? Math.round(g.boss.hp) : null };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, (w, h), shot, spec in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=sunfang-run", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__fang && window.__fang.plan", timeout=900000)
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


INK = (7, 26, 34)
GOLD, SUN, TEAL, CORAL = (255, 196, 58), (255, 150, 40), (46, 210, 196), (255, 98, 74)


def edge(img, side, size, color=INK, alpha=215):
    """a soft teal-ink fade on one side, so the title reads"""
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


def thumb(im, w, h, border=4, ring=TEAL):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 16)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), ring + (255,)), 19); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, INK + (190,)); sh.paste(dark, (15, 15), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(9))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    rings = [TEAL, GOLD, CORAL, TEAL]
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h, ring=rings[i % len(rings)]), (x + i * (w + gap) - 15, y - 15))


def crest(img, cx, cy, s):
    """the logo's sun crest: a gold sun disc with twelve rays and two ivory fangs, outlined in ink, with a warm glow"""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    lw = max(3, int(s * 0.07))
    ink = INK + (255,)
    for i in range(12):
        a = i * math.pi / 6 + math.pi / 12
        r0, r1, wa = s * 0.62, s * (1.02 if i % 2 == 0 else 0.88), 0.16
        pts = [(cx + math.cos(a - wa) * r0, cy + math.sin(a - wa) * r0), (cx + math.cos(a) * r1, cy + math.sin(a) * r1), (cx + math.cos(a + wa) * r0, cy + math.sin(a + wa) * r0)]
        d.polygon(pts, fill=(SUN if i % 2 else GOLD) + (255,), outline=ink, width=lw)
    r = s * 0.66
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=GOLD + (255,), outline=ink, width=lw)
    r2 = s * 0.46
    d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], fill=(255, 222, 120, 255), outline=(200, 120, 30, 255), width=max(2, lw // 2))
    # eyes and fangs
    for sx in (-1, 1):
        d.polygon([(cx + sx * s * 0.28, cy - s * 0.14), (cx + sx * s * 0.1, cy - s * 0.08), (cx + sx * s * 0.26, cy - s * 0.02)], fill=ink)
        d.polygon([(cx + sx * s * 0.2, cy + s * 0.06), (cx + sx * s * 0.06, cy + s * 0.06), (cx + sx * s * 0.13, cy + s * 0.4)], fill=(255, 250, 236, 255), outline=ink, width=max(2, lw // 2))
    glow = layer.filter(ImageFilter.GaussianBlur(max(4, int(s * 0.45))))
    tint = Image.new("RGBA", img.size, SUN + (0,)); tint.putalpha(Image.eval(glow.split()[3], lambda v: min(255, int(v * 0.7))))
    img.alpha_composite(tint); img.alpha_composite(layer)


def title(img, x, y, size, center=False):
    """SUNFANG (gold, stepped in sun orange and ink) over R U N (white, stepped in teal and ink), the sun crest"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, int(size * 0.8))
    d = ImageDraw.Draw(img)
    a, b = "SUNFANG", "RUN"
    sp1 = size * 0.04
    wa = sum(d.textlength(ch, font=f1) for ch in a) + sp1 * (len(a) - 1)
    sp = size * 0.16
    wb = sum(d.textlength(ch, font=f2) for ch in b) + sp * (len(b) - 1)
    if center and max(wa, wb) > img.width * 0.9:
        k = img.width * 0.9 / max(wa, wb); return title(img, x, y, int(size * k), center)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x + size * 0.04
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 15)
    ink = INK + (255,)
    xx = xa
    for ch in a:
        for k, col in ((11, INK), (6, (196, 92, 20))):
            ld.text((xx, y + k * size / 100), ch, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, y), ch, font=f1, fill=GOLD + (255,), stroke_width=sw, stroke_fill=ink)
        # a light band on the top of each letter, like carved sunstone
        xx += d.textlength(ch, font=f1) + sp1
    yb = y + size * 0.96
    xx = xb
    for ch in b:
        for k, col in ((11, INK), (6, (16, 140, 132))):
            ld.text((xx, yb + k * size / 100), ch, font=f2, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, yb), ch, font=f2, fill=(255, 250, 236, 255), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f2) + sp
    glow = layer.filter(ImageFilter.GaussianBlur(18))
    tint = Image.new("RGBA", img.size, SUN + (0,)); tint.putalpha(Image.eval(glow.split()[3], lambda v: min(255, int(v * 0.45))))
    img.alpha_composite(tint); img.alpha_composite(layer)
    if center: crest(img, int(x + wb / 2 + size * 0.62), int(yb + size * 0.42), int(size * 0.34))
    else: crest(img, int(xb + wb + size * 0.55), int(yb + size * 0.42), int(size * 0.34))
    return yb + size * 0.9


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
    edge(img, "left", 620); edge(img, "bottom", 220, alpha=160)
    ty = title(img, 52, 26, 118)
    pill(img, 58, ty + 8, "SWIPE · JUMP · SHOOT · OUTRUN", 24, GOLD)
    pill(img, 58, ty + 62, "1200 STAGES · 12 WORLDS · BOSSES", 24, TEAL)
    strip(img, ["jungle", "frost", "ember"], 58, 548, 196, 110, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("boss").transpose(Image.FLIP_LEFT_RIGHT), W, H, 0.45, 0.5).convert("RGBA")
    edge(img, "left", 600); edge(img, "bottom", 200, alpha=150)
    ty = title(img, 48, 22, 108)
    pill(img, 54, ty + 6, "GRAB THE IDOL · OUTRUN THE COLOSSUS", 22, GOLD)
    pill(img, 54, ty + 56, "1200 STAGES · 12 WORLDS", 22, TEAL)
    strip(img, ["crystal", "blossom", "atlantis"], 52, 478, 184, 102, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.62).convert("RGBA")
    edge(img, "top", 330, alpha=200); edge(img, "bottom", 190, alpha=140)
    ty = title(img, W // 2 - 26, 26, 96, center=True)
    pill(img, W // 2, ty + 4, "3D TEMPLE ESCAPE RUNNER", 18, GOLD, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 560, alpha=210); edge(img, "bottom", 320, alpha=190)
    ty = title(img, W // 2 - 44, 70, 158, center=True)
    pill(img, W // 2, ty + 12, "SWIPE · JUMP · SHOOT · OUTRUN", 28, GOLD, center=True)
    pill(img, W // 2, H - 110, "1200 STAGES · 12 WORLDS · BOSSES", 28, TEAL, center=True)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
