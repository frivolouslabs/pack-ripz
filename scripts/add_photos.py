"""Turn a folder of your photos into the helix's photo set.

Usage:
  pip install Pillow pillow-heif     # pillow-heif only for iPhone .HEIC files
  python3 scripts/add_photos.py ~/Pictures/helix

Replaces site/photos/wall/, site/photos/images/ and site/photos/wall.json.
Each photo is turned upright, resized (800px wall copy, 2000px full copy)
and saved as JPEG with all metadata (including GPS location) removed.
Photos are used in the folder's name order, so prefix names to reorder.
"""
import json, pathlib, shutil, sys
from PIL import Image, ImageOps

try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass

EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
ROOT = pathlib.Path(__file__).resolve().parent.parent / "site" / "photos"

def fit(img, long_side):
    img = img.copy()
    img.thumbnail((long_side, long_side), Image.LANCZOS)
    return img

def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = pathlib.Path(sys.argv[1]).expanduser()
    files = sorted(p for p in src.iterdir() if p.suffix.lower() in EXTS)
    if not files:
        sys.exit(f"No photos found in {src}")
    for sub in ("wall", "images"):
        shutil.rmtree(ROOT / sub, ignore_errors=True)
        (ROOT / sub).mkdir(parents=True)
    out = []
    for i, path in enumerate(files, 1):
        try:
            img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
        except Exception as error:
            print(f"skipped {path.name}: {error}")
            continue
        name = f"{i:03d}.jpg"
        fit(img, 2000).save(ROOT / "images" / name, quality=82, optimize=True)
        wall = fit(img, 800)
        wall.save(ROOT / "wall" / name, quality=80, optimize=True)
        out.append({"src": f"/photos/wall/{name}", "w": wall.width, "h": wall.height})
    (ROOT / "wall.json").write_text(json.dumps(out, indent=1) + "\n")
    tall = sum(p["h"] > p["w"] for p in out)
    print(f"{len(out)} photos: {tall} portrait, {len(out) - tall} landscape. Bump PHOTO_REV in site/helix.js.")

main()
