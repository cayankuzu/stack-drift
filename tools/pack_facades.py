"""Packs the baked facade tiles for the game: python tools/pack_facades.py <baked dir> public/assets/facades
1024 px sets for computers, 512 px for phones. Shade from the ambient pass goes lightly into the colour so walls keep depth in full sun."""
import sys, os, glob
from PIL import Image
import numpy as np
src, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True); total = 0
for f in sorted(glob.glob(os.path.join(src, '*_light.png'))):
    n = os.path.basename(f)[:-10]
    im = {p: Image.open(os.path.join(src, f'{n}_{p}.png')).convert('RGB') for p in ('col', 'nrm', 'orm', 'light')}
    if n == 'storefront_0':                                           # the cream sign would burn white at night
        w, h = im['light'].size; box = (w // 2, 0, w, round(h * .255)); im['light'].paste(im['light'].crop(box).point(lambda v: int(v * .36)), box[:2])
    ao = np.asarray(im['orm'], np.float32)[..., :1] / 255
    col = np.asarray(im['col'], np.float32) * (0.55 + 0.45 * ao); im['col'] = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8))
    for px, d in ((1024, ''), (512, 's/')):
        os.makedirs(os.path.join(out, d), exist_ok=True)
        for p, q in (('col', 84), ('nrm', 82), ('orm', 78), ('light', 80)):
            if px == 512 and p == 'nrm': continue                      # phones light the walls without relief
            w = 512 if p == 'orm' else px                               # shine and shade change slowly: a quarter of the memory
            i = im[p]; h = round(w * i.height / i.width)
            if w != i.width: i = i.resize((w, h), Image.LANCZOS)
            t = os.path.join(out, d, f'{n}_{p}.webp'); i.save(t, quality=q, method=5); total += os.path.getsize(t)
    print(n)
print('toplam MB', round(total / 1e6, 1))
