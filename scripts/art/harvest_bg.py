"""Blade Harvest play backdrop: a warm painted orchard market at sunset — a glowing sky, a low sun, rows of orchard trees
on soft hills, a wooden market awning with strings of lanterns across the top, drawn with PIL at double size (all
original). Saved as public/games/blade-harvest/bg.webp (landscape) and bg-tall.webp (portrait). The game tints it per
world with a soft colour wash.

usage: python scripts/art/harvest_bg.py
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "blade-harvest")


def lerp(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))


def scene(W0, H0, seed):
    S = 2
    W, H = W0 * S, H0 * S
    rnd = random.Random(seed)
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    stops = [(0.0, (60, 40, 110)), (0.35, (220, 110, 120)), (0.6, (255, 190, 120)), (1.0, (255, 225, 170))]
    for y in range(H):
        t = y / H
        for (a, ca), (b, cb) in zip(stops, stops[1:]):
            if a <= t <= b: d.line([(0, y), (W, y)], fill=lerp(ca, cb, (t - a) / (b - a))); break
    im = im.convert("RGBA")
    # the low sun with a soft glow
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    sx, sy, sr = W * 0.62, H * 0.56, min(W, H) * 0.12
    gd.ellipse([sx - sr * 3, sy - sr * 3, sx + sr * 3, sy + sr * 3], fill=(255, 220, 150, 90))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(sr)))
    ImageDraw.Draw(im).ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(255, 236, 190, 255))
    # hills with rows of orchard trees, back to front
    for li, (base, col, tree) in enumerate([(0.62, (170, 100, 120), (140, 80, 110)), (0.7, (120, 80, 100), (100, 60, 90)), (0.8, (80, 56, 80), (64, 44, 70))]):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
        ph = rnd.random() * 6
        pts = [(x, H * base + math.sin(x / W * math.pi * (1.5 + li) + ph) * H * 0.03) for x in range(0, W + 10, 10)]
        ld.polygon(pts + [(W, H), (0, H)], fill=col + (255,))
        r = (22 + li * 12) * S
        for x in range(int(r), W, int(r * 2.4)):
            y = H * base + math.sin(x / W * math.pi * (1.5 + li) + ph) * H * 0.03
            ld.rectangle([x - r * 0.12, y - r * 0.9, x + r * 0.12, y + 4], fill=tree + (255,))
            ld.ellipse([x - r, y - r * 2.1, x + r, y - r * 0.6], fill=tree + (255,))
            for k in range(3):
                fx, fy = x + rnd.uniform(-r * 0.6, r * 0.6), y - r * rnd.uniform(1.0, 1.8)
                ld.ellipse([fx - 4 * S, fy - 4 * S, fx + 4 * S, fy + 4 * S], fill=(255, 170, 90, 200))
        im.alpha_composite(layer.filter(ImageFilter.GaussianBlur((2 - li * 0.6) * S)))
    # the market awning across the top: striped canvas with a scalloped edge, and lantern strings
    aw = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ad = ImageDraw.Draw(aw)
    ah = H * 0.075
    stripe = W / 10
    for k in range(10):
        ad.rectangle([k * stripe, 0, (k + 1) * stripe, ah], fill=((200, 60, 60) if k % 2 else (255, 236, 210)) + (255,))
        ad.ellipse([k * stripe, ah - stripe * 0.25, (k + 1) * stripe, ah + stripe * 0.25], fill=((200, 60, 60) if k % 2 else (255, 236, 210)) + (255,))
    for row in range(2):
        y0 = ah + H * (0.05 + row * 0.06)
        pts = [(x, y0 + math.sin(x / W * math.pi) * H * 0.04) for x in range(0, W + 10, 10)]
        ad.line(pts, fill=(60, 40, 40, 255), width=2 * S)
        for x in range(int(stripe * 0.5) + row * int(stripe * 0.5), W, int(stripe)):
            y = y0 + math.sin(x / W * math.pi) * H * 0.04
            lr = 11 * S
            col = [(255, 200, 80), (255, 120, 90), (255, 230, 140)][(x // int(stripe)) % 3]
            ad.ellipse([x - lr * 2.2, y - lr * 1.2, x + lr * 2.2, y + lr * 3.2], fill=col + (60,))
            ad.ellipse([x - lr, y, x + lr, y + lr * 2], fill=col + (255,))
    im.alpha_composite(aw.filter(ImageFilter.GaussianBlur(0.8 * S)))
    # a soft vignette so the produce stands out
    vg = Image.new("L", (W, H), 0); vd = ImageDraw.Draw(vg)
    vd.ellipse([-W * 0.2, -H * 0.1, W * 1.2, H * 1.1], fill=255)
    vg = vg.filter(ImageFilter.GaussianBlur(W * 0.12))
    dark = Image.new("RGBA", (W, H), (30, 14, 40, 150)); dark.putalpha(Image.eval(vg, lambda v: int((255 - v) * 0.55)))
    im.alpha_composite(dark)
    return im.convert("RGB").resize((W0, H0), Image.LANCZOS)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    scene(1600, 900, 3).save(os.path.join(OUT, "bg.webp"), quality=80, method=6)
    scene(900, 1600, 8).save(os.path.join(OUT, "bg-tall.webp"), quality=80, method=6)
    print("wrote bg.webp, bg-tall.webp")
