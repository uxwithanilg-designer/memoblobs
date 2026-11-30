"""Render the categories' 3D art (main.js: one glossy model per category, three.js in headless Chrome) to
public/brand/cats/<id>.webp (512 px, Explore cards) and <id>-sm.webp (256 px, the home tiles).

    python scripts/art/cat_icons/render.py            # all of them
    python scripts/art/cat_icons/render.py racing     # just these

Needs: pip install playwright pillow; Chrome installed; npm ci (it uses the project's own three.js).
"""
import base64, functools, http.server, io, os, socketserver, sys, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
OUT = os.path.join(ROOT, "public", "brand", "cats")
os.makedirs(OUT, exist_ok=True)
http.server.SimpleHTTPRequestHandler.extensions_map[".js"] = "text/javascript"
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
handler.log_message = lambda *a: None
srv = socketserver.TCPServer(("127.0.0.1", 0), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--ignore-gpu-blocklist", "--use-angle=d3d11", "--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width": 800, "height": 800})
    pg.on("pageerror", lambda e: print("page error:", e))
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/scripts/art/cat_icons/index.html")
    pg.wait_for_function("window.ready === true", timeout=60000)
    for i in sys.argv[1:] or pg.evaluate("window.ICONS"):
        png = base64.b64decode(pg.evaluate(f"window.renderIcon({i!r})").split(",", 1)[1])
        im = Image.open(io.BytesIO(png)).convert("RGBA")
        for size, suf in ((512, ""), (256, "-sm")):
            im.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, f"{i}{suf}.webp"), "WEBP", quality=84, method=6)
        print("rendered", i, flush=True)
    b.close()
srv.shutdown()
