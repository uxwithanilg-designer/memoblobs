"""Treasure Smash key art, made from the real game: captures moments from several worlds (headless Chrome, muted, the
dev server on PORT, default 3000) into scripts/art/out/trove — Dusty smashing a wall as a diamond bursts out, the
Grand Diamond Chest bursting open, dynamite going off by a fort, wide views of pyramids, a pirate bay, a jungle temple
and a haunted manor — plus the pixel logo from the home screen, then lays them out like the site's other covers into
public/games/treasure-smash/: cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630).

usage: PORT=3000 python scripts/art/trove_art.py [capture] [build]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "treasure-smash")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "trove")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
URL = f"http://localhost:{PORT}/play?g=treasure-smash"
READY = "() => window.__trove && window.__trove.site"
PRESENT = "() => new Promise((r) => requestAnimationFrame(() => { window.__trove.frame(1 / 240); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }))"
# (name, stage, viewport, kind): smash = Dusty breaking a wall as a treasure bursts out; chest = the Grand Chest opening;
# blast = dynamite by a wall; wide = a high view over the site
SCENES = [
    ("smash", 3, (1280, 720), "smash"), ("chest", 62, (1280, 720), "chest"), ("blast", 250, (1280, 720), "blast"),
    ("pyramid", 75, (1280, 720), "wide"), ("bay", 140, (1280, 720), "wide"), ("jungle", 262, (1280, 720), "smash"),
    ("haunt", 440, (1280, 720), "wide"), ("tall", 1150, (720, 1280), "smash"),
]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } .tr-stage, .tr-stage > canvas:first-child { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """async ([n, kind]) => {
  const g = window.__trove;
  g.stop();
  g.load(n, 'attract');
  g.mode = 'play'; g.modeT = 99; g.powers.set('shield', 99);
  g.ov.style.display = 'none'; g.cursor.visible = false;
  const V = g.site.vox, T = g.site.treasures, p = g.p;
  for (const e of g.guards) e.alive = false;
  g.guards = [];
  const frames = (k) => { for (let i = 0; i < k; i++) g.frame(1 / 60); };
  // a camera spot with a clear view of (lx, ly, lz): tried around a preferred side, nearer if walls are in the way
  const HIT = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, t: 0, id: 0 };
  const clearCam = (lx, ly, lz, dist, h, prefYaw) => {
    for (const da of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, 2.6, -2.6, 3.14]) {
      const a = prefYaw + da;
      for (const dd of [dist, dist * 0.8, dist * 0.62]) {
        const cx = lx + Math.sin(a) * dd, cz = lz + Math.cos(a) * dd, cy = ly + h * (dd / dist);
        if (V.get(Math.floor(cx), Math.floor(cy), Math.floor(cz)) || V.get(Math.floor(cx), Math.floor(cy) + 1, Math.floor(cz))) continue;
        const dx = cx - lx, dy = cy - ly, dz = cz - lz, L = Math.hypot(dx, dy, dz);
        if (!V.raycast(lx + dx / L * 0.4, ly + dy / L * 0.4, lz + dz / L * 0.4, dx / L, dy / L, dz / L, L - 0.4, HIT)) return [cx, cy, cz, lx, ly, lz];
      }
    }
    return [lx - 3, ly + 7, lz - 3, lx, ly, lz];
  };
  if (kind === 'wide') {
    const Z = g.site.zones;
    const z = Z.find((q) => ['pyramid', 'temple', 'harbor', 'wreck', 'graveyard', 'manor', 'fort'].includes(q.site)) ?? Z[0];
    p.x = z.cx; p.z = z.cz - 6; p.y = V.top(Math.floor(p.x), Math.floor(p.z));
    for (let i = 0; i < 5 && g.dormant.length; i++) { const d = g.dormant.find((q) => Math.hypot(q.x - z.cx, q.z - z.cz) < 22) ?? g.dormant[i]; g.dormant.splice(g.dormant.indexOf(d), 1); const e = g.spawnGuard(d.kind, d.x, d.z, d.zone); if (e) { e.rise = 1; e.aggro = false; } }
    g.photoCam = [z.cx - 20, 30, z.z0 - 14, z.cx + 2, 14, z.cz + 2];
    frames(20);
    return { world: g.world.name, zone: z.name };
  }
  // a cleared patch of the site, a little in from the camp, flat at the ground's height (the rest stays as built)
  const S = g.site.size, cx = Math.floor(S / 2) + (kind === 'chest' ? 0 : 6), cz = 22, h = g.site.ground[cz * S + cx];
  for (let z = cz - 7; z <= cz + 7; z++) for (let x = cx - 7; x <= cx + 7; x++) {
    for (let y = h; y < V.Y; y++) V.set(x, y, z, 0);
    for (let y = 1; y < h; y++) if (!V.get(x, y, z)) V.set(x, y, z, 3);
    V.set(x, h - 1, z, 2);
  }
  const B = { BRICK: 15, CRATE: 22, POT: 24, BARREL: 23, GRAND: 33, VAULT: 21, METAL: 20, GILDED: 36, LAMP: 30, CRYSTAL: 29, MARBLE: 16 };
  if (kind === 'chest') {
    // the Grand Diamond Chest in its cut-open vault: gold-steel walls broken down around it, gems spraying out
    const x0 = cx - 1, z0 = cz;
    for (let y = h; y < h + 2; y++) for (let z = z0; z < z0 + 3; z++) for (let x = x0; x < x0 + 3; x++) V.set(x, y, z, B.GRAND);
    for (let z = z0 - 2; z <= z0 + 4; z++) for (let x = x0 - 2; x <= x0 + 4; x++) {
      const edge = x === x0 - 2 || x === x0 + 4 || z === z0 - 2 || z === z0 + 4;
      if (!edge) continue;
      const tall = (x + z) % 3 === 0 ? 3 : (x * 7 + z) % 4 === 0 ? 0 : 1;
      for (let y = h; y < h + tall; y++) V.set(x, y, z, z === z0 - 2 && Math.abs(x - x0 - 1) < 2 ? 0 : y === h ? B.VAULT : B.METAL);
    }
    V.set(x0 - 2, h + 3, z0 - 2, B.LAMP); V.set(x0 + 4, h + 3, z0 + 4, B.LAMP); V.set(x0 + 4, h, z0 - 2, B.CRYSTAL); V.set(x0 - 2, h, z0 + 4, B.CRYSTAL);
    p.x = x0 - 0.3; p.z = z0 - 3.4; p.y = h; p.vy = 0; g.camYaw = 0.25; g.camPitch = -0.05;
    frames(24);
    g.mode = 'clear'; g.modeT = 1;
    for (let k = 0; k < 4; k++) g.view.sparks.burst(x0 + 1.5, h + 2.4, z0 + 1.5, 40, 0.6, 1, 1, 7, 0.2, 1.4, -2);
    for (let k = 0; k < 30; k++) g.dropAt(k % 3 ? 'coin' : k % 2 ? 'diamond' : 'gold', x0 + 1.5, h + 2.4, z0 + 1.5);
    frames(16);
    g.photoCam = [x0 - 3.6, h + 3.6, z0 - 7.4, x0 + 1.0, h + 1.1, z0 + 0.6];
    frames(2);
    return { world: g.world.name, mode: g.mode };
  }
  // a wall of the world's bricks with crates and pots in front: Dusty swings, a treasure bursts out of the wall
  const wz = cz + 2;
  for (let x = cx - 4; x <= cx + 4; x++) for (let y = h; y < h + 3; y++) V.set(x, y, wz, (x + y) % 5 === 0 ? B.GILDED : B.BRICK);
  for (let x = cx - 4; x <= cx + 4; x += 2) V.set(x, h + 3, wz, B.BRICK);
  V.set(cx - 3, h, wz - 1, B.CRATE); V.set(cx - 3, h + 1, wz - 1, B.CRATE); V.set(cx + 3, h, wz - 1, B.POT); V.set(cx + 2, h, wz - 1, B.BARREL);
  p.x = cx + 0.5; p.z = wz - 1.7; p.y = h; p.vy = 0; g.camYaw = 0; g.camPitch = -0.05;
  frames(10);
  if (kind === 'blast') {
    g.bombsLive.push({ kind: 'mega', x: cx + 0.5, y: h + 0.6, z: wz - 0.5, vx: 0, vy: 0, vz: 0, fuse: 0.03, rest: true, spin: 0 });
    p.z -= 6; frames(18);
    g.photoCam = [cx - 8, h + 4.5, wz - 9, cx + 0.5, h + 1.5, wz];
    frames(1);
    return { world: g.world.name, kind: 'blast' };
  }
  g.setTool('hammer');
  p.swing = 0.01; g.swingHit = true;
  frames(14);
  // the treasure's block breaks: it bursts out of the wall right in front of Dusty
  V.set(cx, h + 1, wz, 0);
  g.view.sparks.burst(cx + 0.5, h + 1.5, wz, 36, 0.5, 1, 1, 6, 0.16, 0.8, -1);
  g.view.sparks.flash(cx + 0.5, h + 1.5, wz, 1.2, 0.8, 1.4, 1.4, 0.18);
  g.drops.push({ kind: 'diamond', x: cx + 0.5, y: h + 1.6, z: wz - 0.2, vx: 0, vy: 2, vz: 0, t: 0, alive: true, settled: true, life: 1e9, treasure: -1 });
  g.view.debris.burst(cx + 0.5, h + 1.5, wz, 12, 0.7, 0.3, 0.25, 4, 0.2);
  frames(5);
  p.swing = 0.55;
  g.photoCam = [cx - 3.0, h + 2.4, wz - 4.6, cx + 0.4, h + 1.25, wz - 0.6];
  frames(1);
  return { world: g.world.name, kind: 'smash' };
}"""


def ready(pg):
    pg.wait_for_function(READY, timeout=120000)


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--autoplay-policy=no-user-gesture-required"])
        pg = b.new_page(viewport={"width": 1000, "height": 700}, device_scale_factor=2)
        pg.goto(URL, wait_until="domcontentloaded", timeout=120000)
        ready(pg)
        pg.wait_for_timeout(3000)
        pg.add_style_tag(content="* { background: #00ff00 !important; } body * { visibility: hidden !important; } .tr-logo, .tr-logo * { visibility: visible !important; } nextjs-portal { display: none !important; } .tr-logo { filter: none !important; } .tr-logo span { animation: none !important; }")
        pg.wait_for_timeout(400)
        pg.locator(".tr-logo").screenshot(path=os.path.join(SHOTS, "logo.png"))
        pg.close()
        only = os.environ.get("ONLY")
        for name, stage, (w, h), kind in SCENES:
            if only and name not in only.split(","): continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(URL, wait_until="domcontentloaded", timeout=120000)
            ready(pg)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            for attempt in range(6):
                info = pg.evaluate(SHOOT, [stage, kind])
                pg.evaluate(PRESENT)
                pg.wait_for_timeout(250)
                path = os.path.join(SHOTS, f"{name}.png")
                pg.screenshot(path=path, timeout=60000)
                lo, hi = Image.open(path).convert("L").getextrema()
                if hi - lo > 40: break
                print("blank frame, again", name, flush=True)
                pg.reload(wait_until="domcontentloaded", timeout=120000)
                ready(pg)
                pg.evaluate(HIDE)
                pg.wait_for_timeout(1500)
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


# ---------------------------------------------------------------- layout
def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = (im.width - w) // 2, int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def backdrop(im, w, h, dark=0.45):
    bg = cover_fit(im, w, h).filter(ImageFilter.GaussianBlur(12))
    return Image.blend(bg, Image.new("RGB", (w, h), (20, 14, 34)), dark)


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = im.convert("RGBA"); out.putalpha(m)
    return out


def card_of(im, w, h, angle, border=10, radius=22):
    c = cover_fit(im, w, h)
    frame = Image.new("RGB", (w + border * 2, h + border * 2), (255, 226, 140))
    frame.paste(c, (border, border))
    frame = rounded(frame, radius + border)
    rot = frame.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (rot.width + 60, rot.height + 60), (0, 0, 0, 0))
    a = rot.split()[3].point(lambda v: v * 0.55)
    sh.paste(Image.new("RGBA", rot.size, (0, 0, 0, 255)), (40, 46), a)
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    sh.alpha_composite(rot, (20, 16))
    return sh


def keyed(path):
    im = Image.open(path).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if g > 140 and g > r * 1.4 and g > b * 1.4: px[x, y] = (0, 0, 0, 0)
            elif g > r and g > b and g - max(r, b) > 30: px[x, y] = (r, max(r, b), b, 160)
    return im


def logo(width):
    im = keyed(os.path.join(SHOTS, "logo.png"))
    bb = im.getbbox()
    if bb: im = im.crop(bb)
    h = int(im.height * width / im.width)
    return im.resize((width, h), Image.NEAREST if width >= im.width else Image.LANCZOS)


def pill(img, x, y, text, size, bg, fg=(255, 255, 255), center=False):
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f)
    pad = size * 0.7
    x0 = x - (w + pad * 2) / 2 if center else x
    d.rounded_rectangle((x0, y + 4, x0 + w + pad * 2, y + size * 1.55 + 4), radius=int(size * 0.3), fill=(0, 0, 0))
    d.rounded_rectangle((x0, y, x0 + w + pad * 2, y + size * 1.55), radius=int(size * 0.3), fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg)
    return x0 + w + pad * 2


def build():
    os.makedirs(OUT, exist_ok=True)
    smash, chest, blast, pyramid, bay, jungle, haunt, tall = (shot(n) for n in ("smash", "chest", "blast", "pyramid", "bay", "jungle", "haunt", "tall"))
    GOLD, CYAN = (255, 194, 61), (124, 245, 255)

    # cover 1280x720: the chest bursting open full-bleed (mirrored so it sits right), the logo and pills on the left
    W, H = 1280, 720
    # cropped from the left edge so the chest and Dusty sit right of the logo
    cw, ch = int(chest.width * 0.78), int(chest.height * 0.78)
    img = chest.crop((0, (chest.height - ch) // 2, cw, (chest.height - ch) // 2 + ch)).resize((W, H), Image.LANCZOS).convert("RGBA")
    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(fade)
    for i in range(W // 2): g.line([(i, 0), (i, H)], fill=(16, 10, 30, int(205 * (1 - i / (W / 2)) ** 1.4)))
    img.alpha_composite(fade)
    lg = logo(520); img.alpha_composite(lg, (52, 110))
    pill(img, 60, 130 + lg.height + 24, "3D PIXEL TREASURE HUNT", 30, GOLD, (42, 19, 0))
    pill(img, 60, 130 + lg.height + 86, "1200+ STAGES · 20 WORLDS", 30, CYAN, (6, 30, 44))
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=80)

    # og 1200x630
    W, H = 1200, 630
    img = backdrop(pyramid, W, H, 0.38).convert("RGBA")
    c2 = card_of(blast, 470, 265, -6); img.alpha_composite(c2, (660, 310))
    c1 = card_of(smash, 560, 315, 4); img.alpha_composite(c1, (590, 24))
    lg = logo(500); img.alpha_composite(lg, (46, 100))
    pill(img, 56, 120 + lg.height + 20, "3D PIXEL TREASURE HUNT", 28, GOLD, (42, 19, 0))
    pill(img, 56, 120 + lg.height + 78, "FIND THE HIDDEN GOLD & DIAMONDS", 26, CYAN, (6, 30, 44))
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=86)

    # card 600x800: the logo on top, two gameplay cards below
    W, H = 600, 800
    img = backdrop(bay, W, H, 0.35).convert("RGBA")
    lg = logo(480); img.alpha_composite(lg, ((W - lg.width) // 2, 30))
    pill(img, W // 2, 40 + lg.height + 14, "SMASH · DIG · BLAST", 24, GOLD, (42, 19, 0), center=True)
    c1 = card_of(smash, 470, 265, -5); img.alpha_composite(c1, (20, 330))
    c2 = card_of(chest, 470, 265, 6); img.alpha_composite(c2, (96, 530))
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=80)

    # poster 1000x1500: one tall smash, the logo above, a strip of worlds below
    W, H = 1000, 1500
    img = cover_fit(tall, W, H).convert("RGBA")
    top = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(top)
    for i in range(560): g.line([(0, i), (W, i)], fill=(16, 10, 30, int(210 * (1 - i / 560))))
    img.alpha_composite(top, (0, 0))
    bot = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(bot)
    for i in range(560): g.line([(0, i), (W, i)], fill=(16, 10, 30, int(225 * (i / 560))))
    img.alpha_composite(bot, (0, H - 560))
    lg = logo(780); img.alpha_composite(lg, ((W - lg.width) // 2, 70))
    pill(img, W // 2, 90 + lg.height + 20, "FIND EVERY HIDDEN TREASURE", 32, GOLD, (42, 19, 0), center=True)
    for i, s in enumerate((pyramid, jungle, haunt)):
        cc = card_of(s, 280, 175, (-5, 0, 5)[i], border=8, radius=16)
        img.alpha_composite(cc, (30 + i * 315, H - 330))
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
