"""python -I tools/pack_thumbs.py <dir with id_b.png and id_w.png> public/assets/cars : alpha from the black and the white shot, trimmed to one size"""
import cv2, numpy as np, sys, pathlib
src, dst = map(pathlib.Path, sys.argv[1:3])
for p in sorted(src.glob('*_b.png')):
    b = cv2.imread(str(p)).astype(np.float32) / 255; w = cv2.imread(str(p).replace('_b.png', '_w.png')).astype(np.float32) / 255
    a = np.clip(1 - (w - b).mean(2), 0, 1); a[a < .02] = 0; rgb = np.clip(b / np.maximum(a, 1e-3)[..., None], 0, 1)
    ys, xs = np.where(a > .1); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pre = np.dstack([rgb * a[..., None], a])[y0:y1, x0:x1]; k = min(344 / pre.shape[1], 168 / pre.shape[0]); s = cv2.resize(pre, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    o = np.zeros((180, 360, 4), np.float32); y, x = 180 - 6 - s.shape[0], (360 - s.shape[1]) // 2; o[y:y + s.shape[0], x:x + s.shape[1]] = s
    o[..., :3] /= np.maximum(o[..., 3:], 1e-3); out = dst / (p.name[:-6] + '.webp'); cv2.imwrite(str(out), (np.clip(o, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90]); print(out.name, out.stat().st_size)
