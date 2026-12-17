"""Vaultstrike key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), starts a stage, lets the game's own test pilot run it and freezes one moment: the Vaultstriker
mid-run over the sky course with the camera out in front of her (a low film angle, the floating islands and the sea of
clouds behind), the first-person view in an arena fight or a vault boss, or a run through each world for the strip of
snapshots. Captures go to scripts/art/out/vault. Then lays the shots out as the site's pictures (a full-bleed scene
with a soft edge, the VAULT / STRIKE title with its cube crest, pills and a strip of worlds) into
public/games/vaultstrike/: cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630) and
the small cover-sm / poster-sm.

usage: PORT=3263 python scripts/art/vault_art.py [capture] [build]      (ONLY=hero,boss to redo some shots)
"""
import base64
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "vaultstrike")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "vault")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, viewport, shot, spec): front = the camera out ahead of the hero looking back at her (third person);
# fps = the game's own first-person camera (with the gun) once the fight is on; world = the first-person run
SCENES = [
    ("hero", (1280, 720), "front", {"stage": 1, "room": 0, "t": 7.0, "fwd": 4.8, "right": 2.0, "up": 0.8, "lback": 8, "lup": 1.2, "lr": 1.6, "fov": 46, "seed": 12}),
    ("tall", (900, 1200), "front", {"stage": 1, "room": 0, "t": 7.0, "fwd": 4.4, "right": 0.5, "up": 0.5, "lback": 7, "lup": 3.4, "lr": 0.3, "fov": 56, "seed": 7}),
    ("fight", (1280, 720), "fps", {"stage": 1, "room": 1, "t": 9, "seed": 3}),
    ("boss", (1280, 720), "boss", {"stage": 1, "room": 5, "seed": 3}),
    ("neon", (1280, 720), "world", {"stage": 101, "room": 0, "t": 6, "seed": 2}),
    ("candy", (1280, 720), "world", {"stage": 201, "room": 0, "t": 6, "seed": 2}),
    ("frost", (1280, 720), "world", {"stage": 301, "room": 0, "t": 6, "seed": 2}),
    ("forge", (1280, 720), "world", {"stage": 401, "room": 0, "t": 6, "seed": 2}),
    ("jungle", (1280, 720), "world", {"stage": 601, "room": 0, "t": 6, "seed": 2}),
    ("orbit", (1280, 720), "world", {"stage": 801, "room": 0, "t": 6, "seed": 2}),
    ("hollow", (1280, 720), "world", {"stage": 901, "room": 0, "t": 6, "seed": 2}),
    ("crystal", (1280, 720), "world", {"stage": 1001, "room": 0, "t": 6, "seed": 2}),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.vs-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """([shot, sp]) => {
  // a seeded Math.random: the course, the bots and the pilot come out the same every run
  let a = (sp.seed || 1) >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = window.__vault, c = g.camera;
  g.stop(); g.renderer.setPixelRatio(1.5); g.resize(); g.god = true;
  g.setHero('pixa');
  g.attract(sp.stage, sp.room || 0); g.play(); g.bot = true; g.camHold = true;
  let fr = 0;
  // past the fly-in: the shot is all play
  while ((g.mode !== 'play' || g.cine) && fr < 60 * 20) { g.frame(1 / 60); fr++; }
  const t0 = g.t;
  while (fr < 60 * 200) {
    g.frame(1 / 60); fr++;
    if (g.mode !== 'play' || g.cine) continue;
    const r = g.course.rooms[g.roomI], el = g.t - t0;
    if (shot === 'front' && el > sp.t && r.plan.kind === 'run' && g.vel.y > 1.5 && g.vel.y < 6 && Math.hypot(g.vel.x, g.vel.z) > 7) break;
    if (shot === 'world' && el > 1.5 && r.plan.kind === 'run' && g.grounded) break;
    if (shot === 'fps' && el > sp.t && g.fire && Math.abs(g.pitch) < 0.12 && g.foes.filter((f) => f.on && f.spawnT <= 0 && Math.hypot(f.x - g.pos.x, f.z - g.pos.z) < 22).length >= 3 && g.kick > 0.06) break;
    if (shot === 'boss' && g.boss && !g.boss.dead && el > 5 && g.fire && g.kick > 0.06 && g.boss.hp < g.boss.max * 0.92) break;
  }
  if (shot === 'front') {
    const P = g.pos, yaw = g.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const h = g.heroRig; h.root.visible = true; h.root.position.set(P.x, P.y, P.z); h.root.rotation.y = yaw;
    h.pose(1.1, 1, 0.5, 0.75, 0, g.t);
    c.position.set(P.x + fx * sp.fwd + rx * sp.right, P.y + sp.up, P.z + fz * sp.fwd + rz * sp.right);
    const lr = sp.lr || 0; c.lookAt(P.x - fx * sp.lback + rx * lr, P.y + sp.lup, P.z - fz * sp.lback + rz * lr);
    c.fov = sp.fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
    g.weather.update(0, g.t, c.position.x, c.position.y, c.position.z);
    g.renderer.clear(); g.renderer.render(g.scene, c);
  } else if (shot === 'world') { g.renderer.clear(); g.renderer.render(g.scene, c); } else g.render();
  return { url: g.renderer.domElement.toDataURL('image/png'), world: g.plan.world.name, room: g.roomI, kind: g.course.rooms[g.roomI].plan.kind, frames: fr, mode: g.mode, boss: g.boss ? Math.round(g.boss.hp) : null };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, (w, h), shot, spec in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=vaultstrike", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__vault && window.__vault.plan", timeout=900000)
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


INK = (18, 10, 48)
LIME, CYAN, PINK, GOLD = (184, 255, 58), (44, 244, 255), (255, 58, 200), (255, 210, 58)


def edge(img, side, size, color=INK, alpha=215):
    """a soft indigo fade on one side, so the title reads"""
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


def thumb(im, w, h, border=4, ring=CYAN):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 16)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), ring + (255,)), 19); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, INK + (190,)); sh.paste(dark, (15, 15), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(9))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    rings = [CYAN, LIME, PINK, GOLD]
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h, ring=rings[i % len(rings)]), (x + i * (w + gap) - 15, y - 15))


def crest(img, cx, cy, s):
    """the logo's vault cube: an isometric voxel cube (lime top, cyan and pink sides) inside a ring of ticks, with a glow"""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    lw = max(3, int(s * 0.06)); ink = INK + (255,)
    for i in range(20):
        a = i * math.pi / 10
        r0, r1, wa = s * 0.9, s * 1.08, 0.07
        pts = [(cx + math.cos(a - wa) * r0, cy + math.sin(a - wa) * r0), (cx + math.cos(a - wa) * r1, cy + math.sin(a - wa) * r1),
               (cx + math.cos(a + wa) * r1, cy + math.sin(a + wa) * r1), (cx + math.cos(a + wa) * r0, cy + math.sin(a + wa) * r0)]
        d.polygon(pts, fill=(CYAN if i % 2 else PINK) + (255,))
    r = s * 0.8
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(30, 18, 76, 255), outline=ink, width=lw)
    k = s * 0.5
    top = [(cx, cy - k), (cx + k * 0.87, cy - k * 0.5), (cx, cy), (cx - k * 0.87, cy - k * 0.5)]
    left = [(cx - k * 0.87, cy - k * 0.5), (cx, cy), (cx, cy + k), (cx - k * 0.87, cy + k * 0.5)]
    right = [(cx + k * 0.87, cy - k * 0.5), (cx, cy), (cx, cy + k), (cx + k * 0.87, cy + k * 0.5)]
    d.polygon(top, fill=LIME + (255,), outline=ink, width=lw)
    d.polygon(left, fill=(160, 60, 230, 255), outline=ink, width=lw)
    d.polygon(right, fill=(120, 40, 200, 255), outline=ink, width=lw)
    # the vault door on the front faces: a keyhole in lime
    d.ellipse([cx + k * 0.3, cy + k * 0.12, cx + k * 0.58, cy + k * 0.4], fill=LIME + (255,), outline=ink, width=max(2, lw // 2))
    glow = layer.filter(ImageFilter.GaussianBlur(max(4, int(s * 0.4))))
    tint = Image.new("RGBA", img.size, CYAN + (0,)); tint.putalpha(Image.eval(glow.split()[3], lambda v: min(255, int(v * 0.6))))
    img.alpha_composite(tint); img.alpha_composite(layer)


def title(img, x, y, size, center=False):
    """VAULT (white, stepped in cyan and ink) over STRIKE (lime, stepped in pink and ink), the cube crest beside"""
    f1 = ImageFont.truetype(FONT, size); f2 = ImageFont.truetype(FONT, size)
    d = ImageDraw.Draw(img)
    a, b = "VAULT", "STRIKE"
    sp = size * 0.05
    wa = sum(d.textlength(ch, font=f1) for ch in a) + sp * (len(a) - 1)
    wb = sum(d.textlength(ch, font=f2) for ch in b) + sp * (len(b) - 1)
    if center and max(wa, wb) > img.width * 0.88:
        k = img.width * 0.88 / max(wa, wb); return title(img, x, y, int(size * k), center)
    xa = x - wa / 2 if center else x
    xb = x - wb / 2 if center else x
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 15); ink = INK + (255,)
    xx = xa
    for ch in a:
        for kk, col in ((11, INK), (6, (20, 150, 190))):
            ld.text((xx, y + kk * size / 100), ch, font=f1, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, y), ch, font=f1, fill=(255, 255, 255, 255), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f1) + sp
    yb = y + size * 0.92
    xx = xb
    for ch in b:
        for kk, col in ((11, INK), (6, (200, 30, 150))):
            ld.text((xx, yb + kk * size / 100), ch, font=f2, fill=col + (255,), stroke_width=sw, stroke_fill=ink)
        ld.text((xx, yb), ch, font=f2, fill=LIME + (255,), stroke_width=sw, stroke_fill=ink)
        xx += d.textlength(ch, font=f2) + sp
    glow = layer.filter(ImageFilter.GaussianBlur(18))
    tint = Image.new("RGBA", img.size, CYAN + (0,)); tint.putalpha(Image.eval(glow.split()[3], lambda v: min(255, int(v * 0.4))))
    img.alpha_composite(tint); img.alpha_composite(layer)
    if center: crest(img, int(x + wa / 2 + size * 0.62), int(y + size * 0.48), int(size * 0.4))
    else: crest(img, int(xa + wa + size * 0.66), int(y + size * 0.48), int(size * 0.4))
    return yb + size * 0.98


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
    ty = title(img, 54, 30, 116)
    pill(img, 60, ty + 4, "PARKOUR · SHOOT · CRACK THE VAULTS", 24, LIME)
    pill(img, 60, ty + 58, "1200 STAGES · 12 WORLDS · BOSSES", 24, CYAN)
    strip(img, ["neon", "frost", "forge"], 60, 548, 196, 110, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("boss"), W, H, 0.5, 0.3).convert("RGBA")
    edge(img, "left", 620); edge(img, "bottom", 200, alpha=150)
    ty = title(img, 50, 24, 104)
    pill(img, 56, ty + 2, "3D VOXEL FPS · RUN, JUMP & SHOOT", 22, LIME)
    pill(img, 56, ty + 52, "1200 STAGES · 12 WORLDS", 22, CYAN)
    strip(img, ["candy", "jungle", "crystal"], 54, 478, 184, 102, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.62).convert("RGBA")
    edge(img, "top", 330, alpha=205); edge(img, "bottom", 190, alpha=140)
    ty = title(img, W // 2 - 30, 26, 92, center=True)
    pill(img, W // 2, ty + 2, "3D VOXEL PARKOUR SHOOTER", 18, LIME, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.6).convert("RGBA")
    edge(img, "top", 560, alpha=210); edge(img, "bottom", 320, alpha=190)
    ty = title(img, W // 2 - 50, 70, 152, center=True)
    pill(img, W // 2, ty + 10, "PARKOUR · SHOOT · CRACK THE VAULTS", 28, LIME, center=True)
    pill(img, W // 2, H - 110, "1200 STAGES · 12 WORLDS · BOSSES", 28, CYAN, center=True)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
