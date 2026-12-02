"""Blockshot Rivals key art, made from the real game: posed moments in several arenas (headless Chrome, muted, the dev
server on PORT, default 3000) into scripts/art/out/rivals — your agent firing into a rival crew charging across Blockport
Plaza under the packed stands, the same fight in first person, a champion towering over the camera in Neon Downtown, the
Sunny Boardwalk with its Ferris wheel, the Gridline Lab and a tall shot — plus the logo from the home screen, then lays
them out like the site's other covers into public/games/blockshot-rivals/: cover.webp (1280x720), card.webp (600x800),
poster.webp (1000x1500), og.jpg (1200x630).

usage: PORT=3000 python scripts/art/rivals_art.py [capture] [build]      (ONLY=fight,champ to capture some)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "blockshot-rivals")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "rivals")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
URL = f"http://localhost:{PORT}/play?g=blockshot-rivals"
READY = "() => window.__rivals && document.querySelector('.rv-play:not([disabled])')"
PRESENT = "() => new Promise((r) => requestAnimationFrame(() => { window.__rivals.frame(1 / 240); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }))"
# (name, stage, round, viewport, kind, agent, gun)
SCENES = [
    ("fight", 3, 0, (1280, 720), "fight", "nova", "ar"), ("fps", 3, 0, (1280, 720), "fps", "nova", "kilo"), ("champ", 460, 7, (1280, 720), "champ", "blaze", "hammer"),
    ("boardwalk", 53, 0, (1280, 720), "fight", "dash", "zip"), ("lab", 103, 0, (1280, 720), "fight", "jet", "pulse"), ("downtown", 453, 0, (1280, 720), "fight", "ghost", "burst"),
    ("tall", 3, 0, (720, 1280), "fight", "nova", "ar"),
]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } .rv-host, .rv-host > canvas:first-child { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """async ([n, rd, kind, tall]) => {
  const g = window.__rivals;
  g.stop(); g.setCine(false);
  g.load(n, 'intro', { round: rd }); g.skipIntro(); g.frame(1 / 30);
  g.bot = false; g.autoFire = false; g.photoCam = null; g.thirdPerson = false;
  const frames = (k) => { for (let i = 0; i < k; i++) g.frame(1 / 60); };
  frames(140);
  g['countdown'] = 0; g['dropT'] = 9999;
  const me = g.me; me.inv = 9999; g.yaw = Math.PI; g.pitch = 0.03;
  const F = g.field;
  // an open spot: you, the camera behind you and the ground ahead all clear
  const clearAt = (x, z, r) => !F.hitsBox(x, z, r) && !F.solidAt(x, 1.2, z);
  let best = [0, 6];
  search: for (const z of [6, 5, 4, 7, 3, 8, 2]) for (const x of [0, -2, 2, -4, 4, -6, 6]) {
    if (!clearAt(x, z, 1.2) || !clearAt(x + 2.6, z + 3.8, 0.8) || !clearAt(x + 1.3, z + 1.9, 0.6)) continue;
    let ok = true; for (let d = 3; d < 12; d += 1.5) if (F.solidAt(x - 0.3, 1.4, z - d)) { ok = false; break; }
    if (ok) { best = [x, z]; break search; }
  }
  me.x = best[0]; me.z = best[1]; me.y = 0;
  const rivals = g.bots.list.filter((b) => b.team !== 0 || kind === 'champ' && b.team !== 0);
  const mates = g.bots.list.filter((b) => b.team === 0);
  const pose = (b, x, z) => { b.x = me.x + x; b.z = me.z + z; b.y = F.floorAt(b.x, b.z, 3); b.alive = true; b.dead = false; b.hp = b.maxHp; b.spawnT = 0; b.yaw = b.aimYaw = Math.atan2(me.x - b.x, me.z - b.z); b.aimPitch = 0.05; b.stun = 99; b.vx = 0; b.vz = 0; b.ph = Math.random() * 6; b.run = 0.7; b.target = null; };
  let info = { arena: g.plan.arena, crew: g.plan.crew };
  if (kind === 'fight' || kind === 'fps') {
    const spots = [[-2.2, -8], [1.8, -9.5], [4.2, -7.5], [-4.8, -12], [0.2, -13.5], [3.5, -15], [-1.5, -17], [5.8, -12.5], [-6.5, -16], [2.0, -19]];
    rivals.slice(0, spots.length).forEach((b, i) => pose(b, spots[i][0], spots[i][1]));
    mates.forEach((b, i) => { if (i < 2) pose(b, i ? 6.8 : -4.8, i ? -3.4 : 0.2); else { b.x = 30; b.z = 38; } });
    mates.forEach((b) => { b.yaw = b.aimYaw = Math.PI; });
    frames(6);
    // the rivals fire back: tracers and flashes
    for (let k = 0; k < 2; k++) rivals.slice(0, 7).forEach((b) => { const ex = b.x + Math.sin(b.yaw) * 0.6, ez = b.z + Math.cos(b.yaw) * 0.6; g.fx.muzzle(ex, b.y + 1.42, ez, '#FFD27A', 0.3); g.fx.tracer(ex, b.y + 1.42, ez, me.x + (Math.random() - 0.5) * 3, 1.2 + Math.random(), me.z + (Math.random() - 0.5) * 3, '#FFD27A', 0.035, 0.3); });
    g.setFire(true); frames(12);
    g['blast'](me.x - 3.0, 0.6, me.z - 13.5, 4.2, 0, null, 0, true);
    frames(6); g.setFire(true); frames(3);
    if (kind === 'fight') g.photoCam = tall ? [me.x + 1.7, 2.1, me.z + 4.2, me.x - 1.0, 2.0, me.z - 11] : [me.x + 2.6, 1.75, me.z + 3.8, me.x - 1.2, 1.9, me.z - 9];
    frames(2);
  } else if (kind === 'champ') {
    const c = g.match.champ;
    pose(c, 0.8, -7.5); c.stun = 99;
    mates.forEach((b) => { b.x = 30; b.z = 38; });
    rivals.filter((b) => b !== c).slice(0, 4).forEach((b, i) => pose(b, [-3.4, 3.6, -6, 6.2][i], [-10, -10.5, -13, -13.5][i]));
    frames(8);
    g.setFire(true); frames(10); g.setFire(false);
    me.x = c.x - 1.5; me.z = c.z + 14; g.yaw = Math.PI; frames(2);
    g.photoCam = [c.x + 2.0, 0.75, c.z + 4.6, c.x - 0.4, c.y + 1.75 * c.s, c.z];
    frames(2);
    info = { champ: c.name };
  }
  return info;
}"""


def ready(pg):
    pg.wait_for_function(READY, timeout=300000)


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        only = os.environ.get("ONLY")
        if not only or "logo" in only:
            # the logo on black and on white: the difference gives each pixel's exact transparency
            for bg, fname in (("#000000", "logo_b.png"), ("#ffffff", "logo_w.png")):
                pg = b.new_page(viewport={"width": 1000, "height": 700}, device_scale_factor=2)
                pg.goto(URL, wait_until="domcontentloaded", timeout=300000)
                ready(pg)
                pg.wait_for_timeout(3000)
                pg.add_style_tag(content="html, body, .rv-root, .rv-ui, .rv-home { background: %s !important; } body * { visibility: hidden !important; } .rv-logo, .rv-logo * { visibility: visible !important; } nextjs-portal { display: none !important; } .rv-logo { filter: none !important; } .rv-logo span { animation: none !important; } .rv-logo .a { filter: drop-shadow(0 3px 0 #1A3AA8) drop-shadow(0 3px 0 #0E1E66) !important; } .rv-logo .b { filter: drop-shadow(0 3px 0 #6A0E5A) drop-shadow(0 3px 0 #3A0630) !important; } .rv-host, .rv-shade, .rv-vig { display: none !important; }" % bg)
                pg.wait_for_timeout(500)
                pg.locator(".rv-logo").screenshot(path=os.path.join(SHOTS, fname))
                pg.close()
        for name, stage, rd, (w, h), kind, agent, gun in SCENES:
            if only and name not in only.split(","): continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.add_init_script("localStorage.setItem('momoblobs-rivals', JSON.stringify({ state: { stage: %d, agent: '%s', agents: ['nova','brick','dash','patch','hawk','boom','jet','ghost','volt','blaze'], guns: ['ar','zip','boom','burst','bolt','kilo','hammer','bow','splat','dmr','drum','pulse','pistol','cannon','stars','twins'], primary: '%s', seenHelp: true, cine: false }, version: 1 }))" % (stage, agent, gun))
            pg.goto(URL, wait_until="domcontentloaded", timeout=300000)
            ready(pg)
            pg.evaluate("() => document.querySelector('.rv-play').click()")
            pg.wait_for_timeout(2500)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(800)
            for attempt in range(6):
                info = pg.evaluate(SHOOT, [stage, rd, kind, h > w])
                pg.evaluate(PRESENT)
                pg.wait_for_timeout(250)
                path = os.path.join(SHOTS, f"{name}.png")
                pg.screenshot(path=path, timeout=60000)
                lo, hi = Image.open(path).convert("L").getextrema()
                if hi - lo > 40: break
                print("blank frame, again", name, flush=True)
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


# ---------------------------------------------------------------- layout
def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fy=0.5, fx=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def backdrop(im, w, h, dark=0.45):
    bg = cover_fit(im, w, h).filter(ImageFilter.GaussianBlur(12))
    return Image.blend(bg, Image.new("RGB", (w, h), (5, 8, 18)), dark)


def cut(im, r):
    """cut corners, like the game's panels"""
    m = Image.new("L", im.size, 255)
    d = ImageDraw.Draw(m)
    d.polygon([(im.width - r, 0), (im.width, 0), (im.width, r)], fill=0)
    d.polygon([(0, im.height - r), (0, im.height), (r, im.height)], fill=0)
    out = im.convert("RGBA"); out.putalpha(m)
    return out


def card_of(im, w, h, angle, border=8, c1=(58, 240, 255), c2=(255, 74, 216)):
    c = cover_fit(im, w, h)
    W, H = w + border * 2, h + border * 2
    frame = Image.new("RGB", (W, H))
    g = ImageDraw.Draw(frame)
    for x in range(W): t = x / W; g.line([(x, 0), (x, H)], fill=tuple(int(c1[i] * (1 - t) + c2[i] * t) for i in range(3)))
    frame.paste(c, (border, border))
    frame = cut(frame, 22)
    rot = frame.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (rot.width + 60, rot.height + 60), (0, 0, 0, 0))
    a = rot.split()[3].point(lambda v: v * 0.55)
    sh.paste(Image.new("RGBA", rot.size, (0, 0, 0, 255)), (40, 46), a)
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    sh.alpha_composite(rot, (20, 16))
    return sh


def matted():
    """the logo with real transparency, from its shots on black and on white"""
    k = Image.open(os.path.join(SHOTS, "logo_b.png")).convert("RGB"); w = Image.open(os.path.join(SHOTS, "logo_w.png")).convert("RGB")
    pk, pw = k.load(), w.load()
    out = Image.new("RGBA", k.size)
    po = out.load()
    for y in range(k.height):
        for x in range(k.width):
            rb, gb, bb = pk[x, y]; rw, gw, bw = pw[x, y]
            a = 255 - min(255, max(0, ((rw - rb) + (gw - gb) + (bw - bb)) // 3))
            if a <= 2: po[x, y] = (0, 0, 0, 0); continue
            po[x, y] = (min(255, rb * 255 // a), min(255, gb * 255 // a), min(255, bb * 255 // a), a)
    return out


def logo(width):
    im = matted()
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
    sk = size * 0.45
    d.polygon([(x0 + sk, y + 5), (x0 + w + pad * 2 + sk, y + 5), (x0 + w + pad * 2, y + size * 1.55 + 5), (x0, y + size * 1.55 + 5)], fill=(0, 0, 0))
    d.polygon([(x0 + sk, y), (x0 + w + pad * 2 + sk, y), (x0 + w + pad * 2, y + size * 1.55), (x0, y + size * 1.55)], fill=bg)
    d.text((x0 + pad + sk * 0.5, y + size * 0.22), text, font=f, fill=fg)
    return x0 + w + pad * 2


def fade_left(img, W, H, k=0.55, a=215):
    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(fade)
    for i in range(int(W * k)): g.line([(i, 0), (i, H)], fill=(4, 6, 16, int(a * (1 - i / (W * k)))))
    img.alpha_composite(fade)


def build():
    os.makedirs(OUT, exist_ok=True)
    fight, fps, champ, board, lab, down, tall = (shot(n) for n in ("fight", "fps", "champ", "boardwalk", "lab", "downtown", "tall"))
    CYAN, MAG, GOLD = (58, 216, 240), (255, 74, 216), (255, 210, 63)

    # cover 1280x720: the fight full-bleed; the logo and pills on the left over a dark fade
    W, H = 1280, 720
    img = cover_fit(fight, W, H, fx=0.75).convert("RGBA")
    fade_left(img, W, H)
    lg = logo(520); img.alpha_composite(lg, (46, 120))
    pill(img, 56, 140 + lg.height + 24, "3D PIXEL ARENA FPS", 30, CYAN, (6, 16, 30))
    pill(img, 56, 140 + lg.height + 86, "20 CREWS · 13 GAME MODES · 1,000 NIGHTS", 25, MAG, (255, 255, 255))
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=80)

    # og 1200x630
    W, H = 1200, 630
    img = backdrop(fight, W, H, 0.4).convert("RGBA")
    c2 = card_of(champ, 470, 265, -6, c1=GOLD, c2=MAG); img.alpha_composite(c2, (660, 310))
    c1 = card_of(fps, 560, 315, 4); img.alpha_composite(c1, (590, 24))
    lg = logo(480); img.alpha_composite(lg, (40, 110))
    pill(img, 52, 130 + lg.height + 20, "3D PIXEL ARENA FPS", 26, CYAN, (6, 16, 30))
    pill(img, 52, 130 + lg.height + 76, "TEAM BATTLES · GUN GAME", 23, MAG, (255, 255, 255))
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=86)

    # card 600x800: the logo on top, two gameplay cards below
    W, H = 600, 800
    img = backdrop(fight, W, H, 0.38).convert("RGBA")
    lg = logo(520); img.alpha_composite(lg, ((W - lg.width) // 2, 46))
    pill(img, W // 2, 60 + lg.height + 14, "THE PIXEL ARENA LEAGUE", 24, CYAN, (6, 16, 30), center=True)
    c1 = card_of(fps, 470, 265, -5); img.alpha_composite(c1, (20, 330))
    c2 = card_of(champ, 470, 265, 6, c1=GOLD, c2=MAG); img.alpha_composite(c2, (96, 530))
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=80)

    # poster 1000x1500: the tall shot, the logo above, a strip of arenas below
    W, H = 1000, 1500
    img = cover_fit(tall, W, H).convert("RGBA")
    top = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(top)
    for i in range(560): g.line([(0, i), (W, i)], fill=(4, 6, 16, int(215 * (1 - i / 560))))
    img.alpha_composite(top, (0, 0))
    bot = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(bot)
    for i in range(560): g.line([(0, i), (W, i)], fill=(4, 6, 16, int(225 * (i / 560))))
    img.alpha_composite(bot, (0, H - 560))
    lg = logo(820); img.alpha_composite(lg, ((W - lg.width) // 2, 80))
    pill(img, W // 2, 100 + lg.height + 20, "LOCK IN · LIGHT THEM UP", 32, CYAN, (6, 16, 30), center=True)
    for i, s in enumerate((board, lab, down)):
        cc = card_of(s, 280, 175, (-5, 0, 5)[i], border=7, c1=(CYAN, MAG, GOLD)[i], c2=(MAG, CYAN, MAG)[i])
        img.alpha_composite(cc, (30 + i * 315, H - 330))
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
