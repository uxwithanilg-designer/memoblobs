"""Blockfire Raiders key art, made from the real game: captures moments from several worlds (headless Chrome, muted,
the dev server on PORT, default 3000) into scripts/art/out/raid — all six raiders lined up before the rift, Rook
firing into a pack of ghouls and slimes, Brick's minigun against the Molten Colossus, Blaze's fire nova, and wide views
of the dunes, a haunted manor, the neon district and the shadow throne — plus the pixel logo from the home screen, then
lays them out like the site's other covers into public/games/blockfire-raiders/: cover.webp (1280x720), card.webp
(600x800), poster.webp (1000x1500), og.jpg (1200x630).

usage: PORT=3000 python scripts/art/raid_art.py [capture] [build]      (ONLY=squad,boss to capture some)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "blockfire-raiders")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "raid")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
URL = f"http://localhost:{PORT}/play?g=blockfire-raiders"
READY = "() => window.__raid && window.__raid.map"
PRESENT = "() => new Promise((r) => requestAnimationFrame(() => { window.__raid.frame(1 / 240); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }))"
# (name, stage, viewport, kind, hero)
SCENES = [
    ("squad", 70, (1280, 720), "squad", "rook"), ("fight", 7, (1280, 720), "fight", "rook"), ("boss", 305, (1280, 720), "boss", "brick"),
    ("nova", 424, (1280, 720), "nova", "blaze"), ("dunes", 63, (1280, 720), "wide", "rook"), ("night", 426, (1280, 720), "wide", "rook"),
    ("neon", 1084, (1280, 720), "wide", "rook"), ("throne", 1146, (1280, 720), "wide", "rook"), ("tall", 305, (720, 1280), "boss", "pip"),
]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } .rd-stage, .rd-stage > canvas:first-child { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """async ([n, kind, hero]) => {
  const g = window.__raid;
  g.stop();
  g.setHero(hero);
  g.load(n, 'attract');
  g.foes = []; g.drops = g.drops.filter((d) => d.kind !== 'crate');
  g.mode = 'play'; g.modeT = 99; g.zoneDone = true; g.zoneStarted = true;
  g.ov.style.display = 'none';
  const V = g.map.vox, M = g.map, p = g.p;
  const frames = (k) => { for (let i = 0; i < k; i++) g.frame(1 / 60); };
  const top = (x, z) => V.top(Math.floor(x), Math.floor(z));
  const foe = (k, x, z, tx, tz, o = {}) => { const f = g.spawnFoe(k, x, z, o.zone ?? 0, o); if (f) { f.rise = 1; f.yaw = Math.atan2(tx - f.x, tz - f.z); f.speed *= 0.25; f.dmg = 0; f.shotCd = 99; f.atkCd = 99; f.hp = 1e9; f.maxHp = 1e9; } return f; };
  const aimAt = (x, y, z) => { let yaw = g.camYaw, px = p.x, pz = p.z; for (let i = 0; i < 3; i++) { px = p.x - Math.cos(yaw) * 0.85; pz = p.z + Math.sin(yaw) * 0.85; yaw = Math.atan2(x - px, z - pz); } g.camYaw = yaw; g.camPitch = Math.atan2(y - (p.y + 1.8), Math.hypot(x - px, z - pz)); };
  const purple = (x, y, z, n) => g.view.sparks.burst(x, y, z, n, 0.8, 0.4, 1, 5, 0.16, 0.9, -1);
  // a flat cleared patch (ramparts and the rift stay), at the ground's height in its middle
  const clear = (cx, cz, rx, rz) => {
    const h = top(cx, cz);
    for (let z = Math.floor(cz - rz); z <= cz + rz; z++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (x < 2 || z < 2 || x > M.size - 3 || z > M.size - 3 || V.get(x, 1, z) === 41) continue;
      let keep = false; for (let y = h; y < h + 14; y++) { const id = V.get(x, y, z); if (id === 42 || id === 10 || id === 29) keep = true; }
      if (keep) continue;
      for (let y = h; y < V.Y; y++) V.set(x, y, z, 0);
      for (let y = 1; y < h; y++) if (!V.get(x, y, z)) V.set(x, y, z, 3);
      V.set(x, h - 1, z, (x * 7 + z * 3) % 11 === 0 ? 8 : 2);
    }
    return h;
  };
  if (kind === 'squad') {
    // all six raiders before the rift, monsters spilling out of it behind them
    const R = M.rift, cx = R.x, fz = R.z - 13;
    const y = clear(cx, R.z - 13, 13, 9);
    p.dead = true;
    const L = [['rook', 0, 0], ['pip', -2.2, 1.1], ['brick', 2.4, 1.0], ['nova', -4.3, 2.3], ['fang', 4.6, 2.1], ['blaze', -6.3, 3.6]];
    g.squad = L.map(([id, dx, dz], i) => ({ id, x: cx + dx, y, z: fz + dz, yaw: Math.PI + dx * 0.04, aim: -0.06 + (i % 2) * 0.05, walk: 0 }));
    const mon = ['ghoul', 'bonebow', 'brute', 'hexer', 'ghoul', 'slime', 'golem', 'ghoul'];
    for (let k = 0; k < mon.length; k++) { const a = (k / (mon.length - 1) - 0.5) * 2.4; foe(mon[k], R.x + Math.sin(a) * 6.5, R.z - 5 - Math.cos(a) * 1.5, cx, fz, { zone: M.zones.length - 1 }); }
    frames(10);
    for (let k = 0; k < 4; k++) purple(R.x, R.y + 4 + k * 1.5, R.z - 0.5, 34);
    g.photoCam = [cx + 1.5, y + 0.95, fz - 5.4, cx + 0.1, y + 2.7, R.z];
    frames(3);
    return { world: g.world.name, kind };
  }
  if (kind === 'wide') {
    const Z = M.zones.find((q) => ['pyramid', 'temple', 'graveyard', 'manor', 'fort', 'market'].includes(q.site)) ?? M.zones[1];
    p.x = Z.cx; p.z = Z.cz - 5; p.y = top(p.x, p.z);
    for (let k = 0; k < 6; k++) { const s = Z.spawns[k % Z.spawns.length]; foe(g.plan.foes[k % g.plan.foes.length].kind, s.x, s.z, p.x, p.z, { zone: M.zones.indexOf(Z) }); }
    g.photoCam = [Z.cx - 18, 26, Z.z0 - 12, Z.cx + 2, 13, Z.cz + 2];
    frames(16);
    return { world: g.world.name, zone: Z.name };
  }
  if (kind === 'boss') {
    // the boss before the rift across a cleared plaza; the raider in the foreground firing
    const R = M.rift, zi = M.zones.length - 1;
    const y = clear(R.x, R.z - 14, 12, 11);
    const bx = R.x - 1, bz = R.z - 8;
    p.x = R.x + 1.5; p.z = R.z - 21; p.y = y;
    const base = g.plan.boss ? g.plan.boss.base : 'golem';
    const kindOf = { slime: 'slime', brute: 'brute', hexer: 'hexer', spider: 'spider', golem: 'golem', bat: 'bat' }[base];
    const b = foe(kindOf, bx, bz, p.x, p.z, { zone: zi, boss: base });
    for (let k = 0; k < 4; k++) foe(g.plan.foes[k % g.plan.foes.length].kind, bx + (k - 1.5) * 3.6, bz + 2.5 + (k % 2) * 1.5, p.x, p.z, { zone: zi });
    // a few boulders of cover
    for (const [ox, oz] of [[-5, 4], [5, 3], [-3, -2]]) { V.set(Math.floor(R.x + ox), y, Math.floor(R.z - 14 + oz), 7); V.set(Math.floor(R.x + ox) + 1, y, Math.floor(R.z - 14 + oz), 7); }
    aimAt(b.x, b.y + b.h * 0.5, b.z);
    g.setFire(true); frames(46); g.setFire(true); frames(8);
    for (let k = 0; k < 3; k++) purple(R.x, R.y + 5, R.z - 0.5, 26);
    g.photoCam = hero === 'pip' ? [p.x - 1.2, p.y + 1.5, p.z - 2.6, b.x - 0.3, b.y + b.h * 0.6, b.z] : [p.x - 2.6, p.y + 1.7, p.z - 3.2, b.x - 1.2, b.y + b.h * 0.5, b.z];
    frames(1);
    return { world: g.world.name, boss: b.name };
  }
  // the fight and the nova: a cleared yard in the first zone, a little cover, the pack coming in
  const Z = M.zones[0];
  const cx = Math.floor(Z.cx), cz = Math.floor(Z.cz);
  const y = clear(cx, cz, Math.min(11, Math.floor((Z.x1 - Z.x0) / 2) - 2), Math.min(11, Math.floor((Z.z1 - Z.z0) / 2) - 2));
  p.x = cx - 5.5; p.z = cz - 4.5; p.y = y;
  if (kind === 'nova') {
    p.x = cx; p.z = cz;
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; foe(k % 3 ? 'ghoul' : 'wisp', p.x + Math.cos(a) * 3.8, p.z + Math.sin(a) * 3.8, p.x, p.z); }
    g.camYaw = 0.6; g.camPitch = -0.2; frames(6);
    g.abilityCd = 0; g.ability(); frames(7);
    g.photoCam = [p.x - 6, p.y + 4.6, p.z - 6.5, p.x, p.y + 0.8, p.z];
    frames(1);
    return { world: g.world.name, kind };
  }
  // cover: a low stone wall and crates to the side, a boom barrel by the pack
  for (let x = cx - 8; x <= cx - 4; x++) V.set(x, y, cz - 1, 8);
  V.set(cx - 8, y + 1, cz - 1, 8); V.set(cx + 4, y, cz - 6, 22); V.set(cx + 4, y + 1, cz - 6, 22); V.set(cx + 5, y, cz - 6, 23);
  const kinds = ['ghoul', 'slime', 'ghoul', 'bonebow', 'slime', 'ghoul', 'boomcap', 'ghoul'];
  kinds.forEach((k, i) => foe(k, cx + 3.5 + (i % 4) * 1.6 - (i >> 2) * 0.8, cz + 4 + (i >> 2) * 2.4 + (i % 2) * 0.6, p.x, p.z));
  const t = g.foes[1];
  aimAt(t.x, t.y + t.h * 0.55, t.z);
  g.setFire(true); frames(14);
  g.explode(g.foes[2].x, g.foes[2].y + 0.5, g.foes[2].z, 2.6, 0, true, false);
  frames(4); g.setFire(true); frames(4);
  const dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz);
  g.photoCam = [p.x - dz / l * 2.6 - dx / l * 2.8, p.y + 2.0, p.z + dx / l * 2.6 - dz / l * 2.8, p.x + dx / l * 7, p.y + 1.0, p.z + dz / l * 7];
  frames(1);
  return { world: g.world.name, kind };
}"""


def ready(pg):
    pg.wait_for_function(READY, timeout=240000)


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--autoplay-policy=no-user-gesture-required"])
        only = os.environ.get("ONLY")
        if not only or "logo" in only:
            pg = b.new_page(viewport={"width": 1000, "height": 700}, device_scale_factor=2)
            pg.goto(URL, wait_until="domcontentloaded", timeout=240000)
            ready(pg)
            pg.wait_for_timeout(3000)
            pg.add_style_tag(content="* { background: #00ff00 !important; } body * { visibility: hidden !important; } .rd-logo, .rd-logo * { visibility: visible !important; } nextjs-portal { display: none !important; } .rd-logo { filter: none !important; } .rd-logo span { animation: none !important; }")
            pg.wait_for_timeout(400)
            pg.locator(".rd-logo").screenshot(path=os.path.join(SHOTS, "logo.png"))
            pg.close()
        for name, stage, (w, h), kind, hero in SCENES:
            if only and name not in only.split(","): continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(URL, wait_until="domcontentloaded", timeout=240000)
            ready(pg)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            for attempt in range(6):
                info = pg.evaluate(SHOOT, [stage, kind, hero])
                pg.evaluate(PRESENT)
                pg.wait_for_timeout(250)
                path = os.path.join(SHOTS, f"{name}.png")
                pg.screenshot(path=path, timeout=60000)
                lo, hi = Image.open(path).convert("L").getextrema()
                if hi - lo > 40: break
                print("blank frame, again", name, flush=True)
                pg.reload(wait_until="domcontentloaded", timeout=240000)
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
    return Image.blend(bg, Image.new("RGB", (w, h), (14, 12, 34)), dark)


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = im.convert("RGBA"); out.putalpha(m)
    return out


def card_of(im, w, h, angle, border=10, radius=22, rim=(124, 245, 255)):
    c = cover_fit(im, w, h)
    frame = Image.new("RGB", (w + border * 2, h + border * 2), rim)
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
    squad, fight, boss, nova, dunes, night, neon, throne, tall = (shot(n) for n in ("squad", "fight", "boss", "nova", "dunes", "night", "neon", "throne", "tall"))
    ORANGE, CYAN = (255, 138, 61), (124, 245, 255)

    # cover 1280x720: the six raiders before the rift, full-bleed; the logo and pills on the left over a dark fade
    W, H = 1280, 720
    img = cover_fit(squad, W, H).convert("RGBA")
    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(fade)
    for i in range(int(W * 0.56)): g.line([(i, 0), (i, H)], fill=(12, 8, 30, int(215 * (1 - i / (W * 0.56))) ** 1))
    img.alpha_composite(fade)
    lg = logo(500); img.alpha_composite(lg, (48, 110))
    pill(img, 56, 130 + lg.height + 24, "3D PIXEL SHOOTER", 30, ORANGE, (40, 10, 0))
    pill(img, 56, 130 + lg.height + 86, "6 RAIDERS · 1200+ RAIDS", 30, CYAN, (6, 30, 44))
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=80)

    # og 1200x630
    W, H = 1200, 630
    img = backdrop(dunes, W, H, 0.4).convert("RGBA")
    c2 = card_of(boss, 470, 265, -6, rim=ORANGE); img.alpha_composite(c2, (660, 310))
    c1 = card_of(fight, 560, 315, 4); img.alpha_composite(c1, (590, 24))
    lg = logo(500); img.alpha_composite(lg, (46, 96))
    pill(img, 56, 116 + lg.height + 20, "3D PIXEL SHOOTER", 28, ORANGE, (40, 10, 0))
    pill(img, 56, 116 + lg.height + 78, "RAID THE ZONES · SEAL THE RIFT", 26, CYAN, (6, 30, 44))
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=86)

    # card 600x800: the logo on top, two gameplay cards below
    W, H = 600, 800
    img = backdrop(night, W, H, 0.35).convert("RGBA")
    lg = logo(500); img.alpha_composite(lg, ((W - lg.width) // 2, 34))
    pill(img, W // 2, 44 + lg.height + 14, "SHOOT · RAID · SEAL THE RIFT", 22, ORANGE, (40, 10, 0), center=True)
    c1 = card_of(squad, 470, 265, -5); img.alpha_composite(c1, (20, 330))
    c2 = card_of(fight, 470, 265, 6, rim=ORANGE); img.alpha_composite(c2, (96, 530))
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=80)

    # poster 1000x1500: the tall boss fight, the logo above, a strip of worlds below
    W, H = 1000, 1500
    img = cover_fit(tall, W, H).convert("RGBA")
    top = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(top)
    for i in range(560): g.line([(0, i), (W, i)], fill=(12, 8, 30, int(215 * (1 - i / 560))))
    img.alpha_composite(top, (0, 0))
    bot = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(bot)
    for i in range(560): g.line([(0, i), (W, i)], fill=(12, 8, 30, int(225 * (i / 560))))
    img.alpha_composite(bot, (0, H - 560))
    lg = logo(800); img.alpha_composite(lg, ((W - lg.width) // 2, 70))
    pill(img, W // 2, 90 + lg.height + 20, "LEAD THE RAID · SEAL THE RIFT", 32, ORANGE, (40, 10, 0), center=True)
    for i, s in enumerate((dunes, neon, throne)):
        cc = card_of(s, 280, 175, (-5, 0, 5)[i], border=8, radius=16)
        img.alpha_composite(cc, (30 + i * 315, H - 330))
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
