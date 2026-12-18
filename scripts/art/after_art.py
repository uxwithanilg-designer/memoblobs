"""Afterglow Drive key art, made from the real game: headless Chrome (muted) opens the player on the dev server (PORT,
default 3000), loads a job in one of the cities with the sports car the shot wants, lets the game's own autopilot drive
for a while, then freezes a moment: the car screaming toward the lens from the roadside (framed low, three-quarters on),
a crew car going up in flames beside it, the crew boss's war machine, a neon night run, a crane shot down the avenue.
The shots go to scripts/art/out/blvd. Then lays them out as the site's pictures (a full-bleed scene with a dark plum
edge, the AFTERGLOW / DRIVE logo with its neon bar, pills and a strip of city snapshots) into
public/games/afterglow-drive/: cover.webp (1280x720), og.jpg (1200x630), card.webp (600x800), poster.webp (1000x1500)
and the small cover-sm / poster-sm.

usage: PORT=3221 python scripts/art/after_art.py [capture] [build]      (ONLY=drift,boss to redo some shots)
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "afterglow-drive")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "after")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, job kind ("boss" = the last job), viewport, seconds of play, mood, shot, ride)
SCENES = [
    ("stunt", 1, "terminal", (1280, 720), 4, "night", "air", "drift"),
    ("crews", 2, "pirates", (1280, 720), 9, "night", "action", "interceptor"),
    ("boss", 1, "boss", (1280, 720), 9, "night", "boss", "interceptor"),
    ("neon", 601, "pirates", (1280, 720), 9, "night", "action", "hyper"),
    ("alpine", 201, "luggage", (1280, 720), 6, "night", "hero", "rally"),
    ("blossom", 301, "express", (1280, 720), 8, "night", "hero", "roadster"),
    ("skyline", 801, "express", (1280, 720), 3, "night", "wide", "gt"),
    ("tall", 1, "terminal", (720, 1280), 4, "night", "air", "drift"),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.id = 'hide'; s.textContent = 'body * { visibility: hidden !important; } canvas.ag-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
START = """([n0, kind, mood, ride]) => {
  const g = window.__ag, kit = window.__agKit;
  for (const k of ['onHud', 'onEvent', 'onCheckpoint', 'onCoins', 'onLives', 'onTotals']) g.opts[k] = () => {};
  g.noOverlay = true; g.moodOverride = mood; g.bot = true; g.lives = 5;
  g.setLoadout({ bus: ride, gun: 'rocket', bomb: 'cluster', bombKinds: ['sticky', 'cluster', 'emp'], upgrades: { armor: 6, engine: 6, nitro: 6, power: 6, rate: 6, belt: 4, magnet: 4, luck: 2 }, autoFire: true }, false);
  // the boss is the last job; the action shots play the first stage near n0 that has the job
  let n = n0;
  if (kind !== 'boss') for (let k = 0; k < 40; k++) if (kit.stagePlan(n0 + k).phases.some((q) => q.kind === kind)) { n = n0 + k; break; }
  g.load(n, 0, 'intro');
  const ix = kind === 'boss' ? g.plan.phases.length - 1 : Math.max(0, g.plan.phases.findIndex((q) => q.kind === kind));
  if (ix > 0) g.load(n, ix, 'intro');
  window.__ride = ride;
  return g.phase.kind + ' in ' + g.plan.city.name + ' (stage ' + n + ')';
}"""
SHOOT = """([shot]) => {
  const g = window.__ag, kit = window.__agKit, c = g.camera, h = g.hero, V = c.position.constructor, tall = innerHeight > innerWidth, L = g.heroCar.info.L, Wd = g.heroCar.info.W;
  g.stop(); g.gov.dispose(); g.renderer.setPixelRatio(1.5); g.resize();
  g.hero.hp = g.hero.max; g.hero.flash = 0; g.hero.inv = 0;
  // no white hit flash on your ride in the picture
  if (g.heroCar && g.heroCar.mat && g.heroCar.mat.own) g.heroCar.mat.own.uFx.value.x = 0;
  // no car parked right in front of the lens: nothing within reach of the line from the camera to you
  const open = (cx, cz) => { for (const o of g.cars) { if (!o.on) continue; const vx = h.x - cx, vz = h.z - cz, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((o.x - cx) * vx + (o.z - cz) * vz) / L2)), px = cx + vx * t - o.x, pz = cz + vz * t - o.z; if (t < 0.85 && px * px + pz * pz < (o.r + 1.4) * (o.r + 1.4)) return false; } return true; };
  // no goal arrow, guide or warning rings in the pictures
  g.beacon.visible = false; g.chevron.visible = false; g.guide.visible = false; g.warnMesh.visible = false;
  // sharp shadows
  const sh = g.sunL.shadow; if (g.sunL.castShadow) { sh.mapSize.set(4096, 4096); if (sh.map) { sh.map.dispose(); sh.map = null; } }
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), qx = Math.cos(h.yaw), qz = -Math.sin(h.yaw);
  let cx, cy, cz, lx, ly, lz, fov = tall ? 62 : 46;
  if (shot === 'boss' && g.boss.on) {
    const b = g.boss, dx = b.x - h.x, dz = b.z - h.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    // the first spot behind your tank that is clear of buildings and sees the war machine
    cy = tall ? 5.5 : 4.4;
    for (const [back, side] of [[10, 7], [10, -7], [13, 8], [13, -8], [8, 5], [8, -5], [16, 0]]) {
      cx = h.x - ux * back + uz * side; cz = h.z - uz * back - ux * side;
      if (g.city.roofAt(cx, cz, 1.4) < 0.5 && !g.city.blocked(cx, cz, b.x, b.z, 3) && !g.city.blocked(cx, cz, h.x, h.z, 2) && open(cx, cz)) break;
    }
    lx = h.x * 0.35 + b.x * 0.65; lz = h.z * 0.35 + b.z * 0.65; ly = b.y + 4; fov = tall ? 64 : 50;
  } else if (shot === 'stop') {
    // from the curb ahead of the bus, low, looking back along it at the open doors and the riders walking up
    const st = kit.dockInfo(), side = ((st.sx - h.x) * qx + (st.sz - h.z) * qz) >= 0 ? 1 : -1;
    for (const [a, o] of [[L / 2 + 7, Wd / 2 + 3.4], [L / 2 + 9, Wd / 2 + 2.6], [L / 2 + 5, Wd / 2 + 4.2], [L / 2 + 11, Wd / 2 + 1.8]]) {
      cx = h.x + fx * a + qx * side * o; cz = h.z + fz * a + qz * side * o;
      if (g.city.roofAt(cx, cz, 0.8) < 0.5 && open(cx, cz)) break;
    }
    cy = tall ? 2.1 : 1.75; lx = h.x - fx * L * 0.12 + qx * side * Wd * 0.4; lz = h.z - fz * L * 0.12 + qz * side * Wd * 0.4; ly = tall ? 2.6 : 2.0; fov = tall ? 66 : 54;
  } else if (shot === 'drive') {
    // from the roadside ahead, the bus coming at the lens three-quarters on
    for (const [a, o] of [[L / 2 + 6, 4.2], [L / 2 + 6, -4.2], [L / 2 + 8, 3.6], [L / 2 + 8, -3.6], [L / 2 + 10, 3]]) {
      cx = h.x + fx * a + qx * o; cz = h.z + fz * a + qz * o;
      if (g.city.roofAt(cx, cz, 1) < 0.5 && !g.city.blocked(h.x, h.z, cx, cz, 1.2) && open(cx, cz)) break;
    }
    cy = tall ? 1.5 : 1.15; lx = h.x - fx * 1.5; lz = h.z - fz * 1.5; ly = tall ? 1.5 : 1.1; fov = tall ? 60 : 46;
  } else if (shot === 'hero') {
    // the racing-game hero angle: low behind one rear corner, the car three-quarters on and the boulevard opening ahead
    let side = 1;
    const K = tall ? 1.45 : 1;
    for (const [bk, o] of [[L / 2 + 3.4, 3.4], [L / 2 + 3.4, -3.4], [L / 2 + 4.4, 3], [L / 2 + 4.4, -3], [L / 2 + 5.5, 2.2], [L / 2 + 5.5, -2.2]]) {
      cx = h.x - fx * bk * K + qx * o * K; cz = h.z - fz * bk * K + qz * o * K; side = Math.sign(o);
      if (g.city.roofAt(cx, cz, 0.8) < 0.5 && !g.city.blocked(h.x, h.z, cx, cz, 1.0) && open(cx, cz)) break;
    }
    const ahead = tall ? 1.2 : 7, lat = tall ? 0 : 0.8;
    cy = tall ? 2.1 : 1.3; lx = h.x + fx * ahead - qx * side * lat; lz = h.z + fz * ahead - qz * side * lat; ly = tall ? 1.2 : 1.05; fov = tall ? 56 : 47;
  } else if (shot === 'air') {
    // out on the road ahead of the jump, on the side the roof tips toward, looking back at the car mid-roll: the whole
    // line of sight runs over the road, so no tree or lamp on the sidewalk gets in the way
    const side = -Math.sign(h.rollA || 1), K = tall ? 0.9 : 1;
    const clear = (x, z) => { for (let t = 0; t <= 1.0001; t += 0.1) if (!g.city.onRoad(x + (h.x - x) * t, z + (h.z - z) * t)) return false; return true; };
    for (const [a, o] of (tall ? [[13, 4], [11, 5], [15, 3], [12, 2], [9, 4], [17, 2], [13, -2], [10, 0]] : [[10, 3], [9, 3.5], [11, 2.5], [12, 3], [8, 3], [10, 1.5], [13, 2], [14, 4]])) {
      cx = h.x + fx * a * K + qx * side * o * K; cz = h.z + fz * a * K + qz * side * o * K;
      if (clear(cx, cz) && open(cx, cz)) break;
    }
    cy = h.y + (tall ? 0.2 : 0.4); lx = h.x - fx * 1.5; lz = h.z - fz * 1.5; ly = h.y + (tall ? 0.6 : 0.5); fov = tall ? 58 : 44;
    if (!tall) {
      // the wide pictures carry the logo on the left: aim a little to the left so the car sits right of centre
      const dx = h.x - cx, dz = h.z - cz, dl = Math.hypot(dx, dz) || 1, off = dl * 0.24;
      lx -= (-dz / dl) * off; lz -= (dx / dl) * off;
    }
  } else if (shot === 'wide') {
    // a low crane shot down the avenue: the towers against the sky, the chase on the street below
    // straight down the avenue (the roads run on a grid)
    const ax = Math.abs(fx) > Math.abs(fz), sx = ax ? Math.sign(fx) : 0, sz = ax ? 0 : Math.sign(fz);
    cx = h.x - sx * 40; cz = h.z - sz * 40; cy = 24; lx = h.x + sx * 90; lz = h.z + sz * 90; ly = 9; fov = 62;
  } else {
    // the action: the burning wreck just taken down (else the nearest gang car), framed past your car
    let best = null, bd = 1e9;
    for (const o of g.cars) if (o.on && o.role !== 'traffic' && o.role !== 'parked' && o.role !== 'cop') { const ax = o.x - h.x, az = o.z - h.z, d = Math.hypot(ax, az), s = d - (o.wreck > 0 ? 30 : 0) + (ax * fx + az * fz < 0 ? 45 : 0); if (d < 70 && s < bd) { bd = s; best = o; } }
    const tx = best ? best.x : h.x + fx * 16, tz = best ? best.z : h.z + fz * 16;
    const dx = tx - h.x, dz = tz - h.z, dl = Math.max(6, Math.hypot(dx, dz)), ux = dx / dl, uz = dz / dl;
    // the first spot that is clear of buildings and sees your car
    cy = tall ? 2.8 : 2.3;
    // a tank from three-quarters on, so its cannon shows in profile pointing at the action
    const spots = [[L / 2 + 4, 4], [L / 2 + 4, -4], [L / 2 + 6, 5], [L / 2 + 6, -5], [L / 2 + 8, 2.5], [L / 2 + 8, -2.5]];
    for (const [back, side] of spots) {
      cx = h.x - ux * back + uz * side; cz = h.z - uz * back - ux * side;
      if (g.city.roofAt(cx, cz, 1.4) < 0.5 && !g.city.blocked(h.x, h.z, cx, cz, cy) && open(cx, cz)) break;
    }
    lx = h.x + ux * dl * 0.5; lz = h.z + uz * dl * 0.5; ly = 2.2; fov = tall ? 64 : 52;
  }
  c.fov = fov; c.updateProjectionMatrix(); c.position.set(cx, cy, cz); c.lookAt(lx, ly, lz); c.updateMatrixWorld();
  g.render();
  let n = 0; for (const o of g.cars) if (o.on && o.role === 'gang') n++;
  return { url: g.renderer.domElement.toDataURL('image/png'), gang: n, kind: g.phase.kind, city: g.plan.city.name };
}"""
# play until a takedown has just happened (the explosion still in the air), with gang cars close by
ACTION = """([secs]) => {
  const g = window.__ag; g.stop();
  for (let i = 0; i < secs * 30; i++) { g.frame(1 / 30); g.hero.hp = g.hero.max; }
  let td = g.takedowns, waited = 0;
  while (waited < 1800) { g.frame(1 / 30); g.hero.hp = g.hero.max; waited++; if (g.takedowns > td && g.mode === 'play') break; }
  for (let i = 0; i < 4; i++) g.frame(1 / 30);
  g.hero.inv = 0; g.frame(1 / 30);
  g.cine = null; return waited;
}"""
STOPWAIT = """() => {
  const g = window.__ag, kit = window.__agKit; g.stop();
  let w = 0;
  while (w < 30 * 240) { g.frame(1 / 30); g.hero.hp = g.hero.max; w++; const st = kit.dockInfo(); if (st.docked && st.dockT > 0.7) break; }
  let walking = 0;
  for (let i = 0; i < 40; i++) { g.frame(1 / 30); walking = 0; for (const p of g.peds) if (p.on && p.state === 5 && p.st > 0) walking++; if (walking >= 2) break; }
  g.cine = null; return [w, walking];
}"""
# for the hero shot: keep driving until the car is mid-block on a road, lined up with it and at speed
# fly off ramps until the car is rolling on its side high in the air
AIRWAIT = """() => {
  const g = window.__ag, h = g.hero; g.stop();
  for (let i = 0; i < 120 * 30; i++) { g.frame(1 / 30); h.hp = h.max;
    if (h.rolls && Math.abs(h.rollA) > 0.6 && Math.abs(h.rollA) < 1.0 && h.y > 2.6) { g.cine = null; return { t: i / 30, y: h.y, a: h.rollA }; } }
  g.cine = null; return null;
}"""
HEROWAIT = """() => {
  const g = window.__ag, h = g.hero; g.stop(); let w = 0;
  while (w < 30 * 30) { g.frame(1 / 30); h.hp = h.max; w++;
    const al = Math.abs(Math.sin(2 * h.yaw)) < 0.12, ox = g.city.onRoad(h.x + 9, h.z) && g.city.onRoad(h.x - 9, h.z), oz = g.city.onRoad(h.x, h.z + 9) && g.city.onRoad(h.x, h.z - 9);
    if (g.city.onRoad(h.x, h.z) && al && (ox !== oz) && Math.abs(h.speed) > 14 && h.drift < 3 && h.y < 0.05) break; }
  g.cine = null; return w;
}"""
BOSSHOLD = """() => {
  const g = window.__ag, h = g.hero, b = g.boss; g.stop();
  g.autoFire = false; g.bot = false; g.autopilot = false;
  for (let i = 0; i < 75; i++) { g.frame(1 / 30); h.hp = h.max; }
  h.yaw = Math.atan2(b.x - h.x, b.z - h.z); h.vx = h.vz = h.speed = 0;
  for (let i = 0; i < 2; i++) g.frame(1 / 30);
}"""
LOGO = """([w, size, bar]) => {
  document.getElementById('hide')?.remove();
  const st = document.createElement('style');
  st.textContent = 'body > *:not(#artlogo) { display: none !important; } html, body { background: transparent !important; } #artlogo { position: fixed; left: 0; top: 0; padding: 40px 50px 30px; display: flex; flex-direction: column; align-items: center; line-height: .84; font-family: var(--font-chakra), sans-serif; font-weight: 700; font-style: italic; text-transform: uppercase; } #artlogo .a { font-size: SIZEpx; letter-spacing: .01em; color: #fff; -webkit-text-stroke: STROKEpx #0a1226; paint-order: stroke fill; text-shadow: 0 0 34px rgba(255,58,176,.85), 0 OFF1px 0 #ff3ab0, 0 OFF2px 0 #0a1226; } #artlogo .b { margin-top: 6px; font-size: SIZE2px; letter-spacing: .3em; padding-left: .3em; color: #2af0ff; -webkit-text-stroke: STROKEpx #0a1226; paint-order: stroke fill; text-shadow: 0 0 34px rgba(42,240,255,.75), 0 OFF1px 0 #1a7ab8, 0 OFF2px 0 #0a1226; } #artlogo .bar { margin-top: 18px; width: BARpx; height: BARHpx; border-radius: 8px; background: linear-gradient(90deg, #ff5ad8, #c07aff 50%, #2af0ff); box-shadow: 0 0 26px rgba(255,90,216,.6), inset 0 0 0 3px #0a1226; }'
    .replaceAll('SIZE2', String(Math.round(size * 0.74))).replaceAll('SIZE', String(size)).replaceAll('STROKE', String(Math.max(2, Math.round(size / 40)))).replaceAll('OFF1', String(Math.round(size * 0.06))).replaceAll('OFF2', String(Math.round(size * 0.1))).replaceAll('BARH', String(Math.round(size * 0.1))).replaceAll('BAR', String(bar)).replaceAll('HZ3', String(Math.round(size * 0.34))).replaceAll('HZ2', String(Math.round(size * 0.2)));
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'artlogo'; d.innerHTML = '<span class="a">Afterglow</span><span class="b">Drive</span><div class="bar"></div>';
  document.body.appendChild(d);
  return d.getBoundingClientRect().width;
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        for name, stage, ph, (w, h), secs, mood, shot, ride in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto(f"http://localhost:{PORT}/play?g=afterglow-drive", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__ag && window.__ag.mode === 'attract'", timeout=900000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1200)
            print("load", name, pg.evaluate(START, [stage, ph, mood, ride]), flush=True)
            pg.wait_for_function("() => window.__ag.mode === 'play' && !window.__ag.cine", timeout=120000)
            if shot == "boss":
                pg.wait_for_function("() => window.__ag.boss.on && window.__ag.mode === 'play' && !window.__ag.cine", timeout=120000)
                # hold fire so the war machine reads clearly (no hit flash, no blasts), and face it
                pg.evaluate(BOSSHOLD)
            if shot == "action": print("waited", pg.evaluate(ACTION, [secs]), flush=True)
            elif shot != "boss": pg.evaluate("([s]) => { const g = window.__ag; g.stop(); for (let i = 0; i < s * 30; i++) { g.frame(1 / 30); g.hero.hp = g.hero.max; } g.cine = null; }", [secs])
            if shot == "hero": print("on the road after", pg.evaluate(HEROWAIT), flush=True)
            if shot == "air": print("in the air", pg.evaluate(AIRWAIT), flush=True)
            info = pg.evaluate(SHOOT, [shot])
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(info.pop("url").split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        if not ONLY or "logo" in ONLY:
            for name, size, bar in (("logo", 190, 520), ("logo-tall", 170, 460)):
                pg = b.new_page(viewport={"width": 1400, "height": 900}, device_scale_factor=1)
                pg.goto(f"http://localhost:{PORT}/play?g=afterglow-drive", wait_until="domcontentloaded", timeout=900000)
                pg.wait_for_function("() => window.__ag && window.__ag.mode === 'attract'", timeout=900000)
                pg.evaluate(LOGO, [0, size, bar]); pg.wait_for_timeout(400)
                pg.locator("#artlogo").screenshot(path=os.path.join(SHOTS, f"{name}.png"), omit_background=True)
                print("logo", name, flush=True)
                pg.close()
        b.close()


def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def logo(width, tall=False):
    im = Image.open(os.path.join(SHOTS, "logo-tall.png" if tall else "logo.png")).convert("RGBA")
    bb = im.getbbox(); im = im.crop(bb)
    return im.resize((width, int(im.height * width / im.width)), Image.LANCZOS)


def cover_fit(im, w, h, fx=0.5, fy=0.5, zoom=1.0):
    s = max(w / im.width, h / im.height) * zoom
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def edge(img, side, size, color=(16, 8, 30), alpha=225):
    """a dark plum fade on one side, so the logo reads"""
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def lightbar(img, y, h=6):
    """a neon strip along an edge: pink to violet to cyan"""
    w = img.width; g = Image.new("RGBA", (w, h), (0, 0, 0, 255)); d = ImageDraw.Draw(g)
    stops = [(255, 90, 216), (192, 122, 255), (42, 240, 255)]
    for x in range(w):
        t = x / max(1, w - 1) * 2; i = min(1, int(t)); u = t - i
        d.line([(x, 0), (x, h)], fill=tuple(int(stops[i][k] * (1 - u) + stops[i + 1][k] * u) for k in range(3)) + (255,))
    img.alpha_composite(g, (0, y))


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=3):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (214, 236, 255, 255)), 16); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    dark = Image.new("RGBA", frame.size, (0, 0, 0, 170)); sh.paste(dark, (15, 22), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(7))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def pill(img, x, y, text, size, bg, fg=(255, 255, 255), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], (y1 - y) / 2, fill=(6, 10, 22))
    if isinstance(bg, tuple) and len(bg) == 2:
        grad = Image.new("RGBA", (int(x1 - x0), int(y1 - y)), (0, 0, 0, 0)); gd = ImageDraw.Draw(grad)
        for xx in range(grad.width):
            t = xx / max(1, grad.width - 1); col = tuple(int(bg[0][k] * (1 - t) + bg[1][k] * t) for k in range(3)) + (255,)
            gd.line([(xx, 0), (xx, grad.height)], fill=col)
        m = Image.new("L", grad.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, grad.width - 1, grad.height - 1], (y1 - y) / 2, fill=255)
        img.paste(grad, (int(x0), int(y)), m)
    else:
        d.rounded_rectangle([x0, y, x1, y1], (y1 - y) / 2, fill=bg)
    d = ImageDraw.Draw(img); d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    OG = ((230, 40, 160), (110, 50, 230)); INK = (22, 16, 40); GOLD = ((232, 150, 10), (255, 200, 40))
    W, H = 1280, 720
    img = cover_fit(shot("stunt"), W, H, 0.62, 0.5, 1.04).convert("RGBA")
    edge(img, "left", 640); edge(img, "bottom", 200, alpha=160)
    lg = logo(470); img.alpha_composite(lg, (44, 28))
    ty = 28 + lg.height
    pill(img, 56, ty + 8, "DIAMONDS · RAMPS · BARREL ROLLS", 22, OG)
    pill(img, 56, ty + 58, "1200 NIGHTS · 12 NEON CITIES · 16 CARS", 22, INK)
    strip(img, ["crews", "boss", "neon"], 58, 548, 186, 104, 24)
    lightbar(img, H - 8, 8)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("alpine"), W, H, 0.62, 0.5, 1.04).convert("RGBA")
    edge(img, "left", 600); edge(img, "bottom", 190, alpha=160)
    lg = logo(430); img.alpha_composite(lg, (40, 22))
    ty = 22 + lg.height
    pill(img, 52, ty + 6, "NEON NIGHT CAR STUNTS 3D", 22, OG)
    pill(img, 52, ty + 54, "1200 NIGHTS · 12 NEON CITIES", 22, INK)
    strip(img, ["blossom", "skyline", "crews"], 52, 470, 176, 100, 22)
    lightbar(img, H - 8, 8)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.62).convert("RGBA")
    edge(img, "top", 380, alpha=215); edge(img, "bottom", 170, alpha=150)
    lg = logo(380, True); img.alpha_composite(lg, ((W - lg.width) // 2, 18))
    pill(img, W // 2, 18 + lg.height + 4, "NEON NIGHT CAR STUNTS 3D", 18, OG, center=True)
    lightbar(img, 0, 7)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall"), W, H, 0.5, 0.58).convert("RGBA")
    edge(img, "top", 620, alpha=220); edge(img, "bottom", 560, alpha=215)
    lg = logo(640, True); img.alpha_composite(lg, ((W - lg.width) // 2, 60))
    pill(img, W // 2, 60 + lg.height + 10, "DIAMONDS · RAMPS · NEON RACES", 26, OG, center=True)
    strip(img, ["neon", "alpine", "boss"], 40, H - 300, 270, 160, 40)
    lightbar(img, 0, 9)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
