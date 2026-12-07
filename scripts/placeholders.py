"""Make made-up placeholder photos (soft horizon scenes) for the helix.

Usage: python3 scripts/placeholders.py   (needs Pillow)
Writes site/photos/wall/*.jpg (800px), site/photos/images/*.jpg (1600px)
and site/photos/wall.json.
"""
import json, random, pathlib
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent / "site" / "photos"
PALETTES = [  # sky top, sky bottom, ground/sea, sun
    ((32, 58, 98), (240, 170, 120), (28, 40, 60), (255, 220, 170)),
    ((120, 170, 220), (220, 235, 245), (40, 90, 120), (255, 255, 240)),
    ((20, 20, 40), (90, 60, 120), (15, 15, 25), (240, 230, 255)),
    ((250, 200, 150), (255, 235, 210), (180, 120, 90), (255, 250, 230)),
    ((70, 110, 90), (190, 210, 180), (50, 70, 50), (250, 250, 220)),
    ((180, 200, 230), (245, 245, 250), (230, 235, 240), (255, 255, 255)),
    ((200, 80, 60), (250, 180, 90), (60, 30, 40), (255, 230, 150)),
    ((40, 90, 140), (120, 190, 210), (20, 60, 90), (240, 255, 255)),
]

def scene(w, h, rnd):
    top, bot, ground, sun = rnd.choice(PALETTES)
    img = Image.new("RGB", (w, h)); d = ImageDraw.Draw(img)
    horizon = int(h * rnd.uniform(0.5, 0.75))
    for y in range(h):
        t = min(y / horizon, 1)
        d.line([(0, y), (w, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bot)))
    r = int(min(w, h) * rnd.uniform(0.06, 0.14)); cx = int(w * rnd.uniform(0.2, 0.8)); cy = int(horizon * rnd.uniform(0.35, 0.85))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=sun)
    pts = [(0, horizon)]
    for i in range(1, 9):
        pts.append((w * i / 8, horizon - rnd.uniform(0, h * 0.12)))
    pts += [(w, h), (0, h)]
    d.polygon(pts, fill=ground)
    img = img.filter(ImageFilter.GaussianBlur(max(1, w // 400)))
    noise = Image.effect_noise((w, h), 18).convert("RGB")
    return Image.blend(img, noise, 0.04)

def main():
    rnd = random.Random(7)
    out = []
    for i in range(48):
        portrait = i % 3 != 2
        W, H = (1200, 1600) if portrait else (1600, 1066)
        big = scene(W, H, rnd)
        name = f"{i + 1:03d}.jpg"
        big.save(ROOT / "images" / name, quality=80, optimize=True)
        small = big.resize((W // 2, H // 2) if portrait else (800, 533), Image.LANCZOS)
        small.save(ROOT / "wall" / name, quality=78, optimize=True)
        out.append({"src": f"/photos/wall/{name}", "w": small.width, "h": small.height})
    (ROOT / "wall.json").write_text(json.dumps(out, indent=1) + "\n")

main()
