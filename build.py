"""Baut index.html (das komplette Spiel in einer Datei) aus src/ und assets/.

Aufruf:  python3 build.py
"""
import base64, json, os

ROOT = os.path.dirname(os.path.abspath(__file__))

def read(*parts):
    return open(os.path.join(ROOT, *parts), encoding="utf8").read()

def b64(*parts):
    return base64.b64encode(open(os.path.join(ROOT, *parts), "rb").read()).decode()

assets = {}
for f in sorted(os.listdir(os.path.join(ROOT, "assets", "images"))):
    if f.endswith(".webp"):
        assets[f[:-5]] = "data:image/webp;base64," + b64("assets", "images", f)
assets["font-pixel"] = "data:font/ttf;base64," + b64("assets", "fonts", "pressstart.ttf")
assets["font-body"] = "data:font/ttf;base64," + b64("assets", "fonts", "vt323.ttf")

asset_js = "window.ASSETS = {\n" + ",\n".join(f'  {json.dumps(k)}: "{v}"' for k, v in assets.items()) + "\n};"
html = (read("src", "index.html")
        .replace("/*@@STYLE@@*/", read("src", "style.css"))
        .replace("/*@@GAME@@*/", read("src", "game.js"))
        .replace("/*@@ASSETS@@*/", asset_js))

open(os.path.join(ROOT, "index.html"), "w", encoding="utf8").write(html)
print(f"index.html gebaut ({len(html) // 1024} KB)")
