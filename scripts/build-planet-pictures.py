#!/usr/bin/env python3
"""The planet picker's pictures (data/worlds): one of each world, the small round ones in one sheet, and those of the kinds of battle.

Every source is a picture of the game's own (docs/planet-picker-2026-12-30.md says how they were taken); nothing here comes from a photograph or an official picture.
  python3 -I scripts/build-planet-pictures.py WORLDS PINS KINDS     (directories of <key>.jpg)
Needs Pillow. The sheet's order is the order of its names, which is written beside it for js/app.js (PP_PINS)."""
import glob, os, re, sys
from PIL import Image

worlds, pins, kinds = sys.argv[1:4]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
out = os.path.join(root, 'data', 'worlds')
os.makedirs(out, exist_ok=True)
names = lambda d: sorted(os.path.basename(f)[:-4] for f in glob.glob(os.path.join(d, '*.jpg')))
for k in names(worlds):
    Image.open(os.path.join(worlds, k + '.jpg')).convert('RGB').resize((540, 360), Image.LANCZOS).save(os.path.join(out, k + '.webp'), quality=74, method=6)
SIDE, COLS = 96, 12
keys = names(pins)
sheet = Image.new('RGB', (SIDE * COLS, SIDE * -(-len(keys) // COLS)))
for i, k in enumerate(keys):
    sheet.paste(Image.open(os.path.join(pins, k + '.jpg')).convert('RGB').resize((SIDE, SIDE), Image.LANCZOS), (i % COLS * SIDE, i // COLS * SIDE))
sheet.save(os.path.join(out, '_pins.webp'), quality=80, method=6)
for k in names(kinds):
    im = Image.open(os.path.join(kinds, k + '.jpg')).convert('RGB')
    w, h = im.size
    if w * 5 > h * 6.2:  # a tile is about 180 x 150: the middle of a wide picture
        cw = int(h * 1.24); im = im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    im.resize((520, round(520 * im.size[1] / im.size[0])), Image.LANCZOS).save(os.path.join(out, '_' + k + '.webp'), quality=72, method=6)
app = os.path.join(root, 'js', 'app.js')
s = open(app, encoding='utf8').read()
s2, n = re.subn(r"const PP_PINS='[^']*'", lambda m: "const PP_PINS='" + ' '.join(keys) + "'", s)
if n: open(app, 'w', encoding='utf8').write(s2)
print(len(keys), 'worlds', sum(os.path.getsize(f) for f in glob.glob(os.path.join(out, '*'))) // 1024, 'KB', '' if n else '(PP_PINS not found)')
