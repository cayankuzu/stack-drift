"""python -I tools/android_icons.py : launcher icons and the start picture for the Android app, from public/icon-512.png"""
from PIL import Image
import pathlib
res = pathlib.Path('android/app/src/main/res'); src = Image.open('public/icon-512.png').convert('RGBA'); BG = (18, 6, 10, 255)
def on(size, k, bg=BG):
    c = Image.new('RGBA', size if isinstance(size, tuple) else (size, size), bg); s = int(min(c.size) * k); i = src.resize((s, s), Image.LANCZOS); c.alpha_composite(i, ((c.width - s) // 2, (c.height - s) // 2)); return c
for d, s in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
    p = res / f'mipmap-{d}'; on(s, 1).save(p / 'ic_launcher.png'); on(s, 1).save(p / 'ic_launcher_round.png'); on(s * 108 // 48, .62, (0, 0, 0, 0)).save(p / 'ic_launcher_foreground.png')
for f in res.glob('drawable*/splash.png'): w = Image.open(f).size; on(w, .34).convert('RGB').save(f)
c = res / 'values/ic_launcher_background.xml'; c.write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#12060A</color>\n</resources>\n', encoding='utf-8'); print('tamam')
