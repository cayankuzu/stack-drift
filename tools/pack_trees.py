"""python -I tools/pack_trees.py <dir with trees.png> public/assets/models : bleeds the leaf colour under the edges (no dark rims) and saves webp"""
import cv2, numpy as np, sys, pathlib
a = cv2.imread(str(pathlib.Path(sys.argv[1]) / 'trees.png'), cv2.IMREAD_UNCHANGED).astype(np.float32); rgb, al = a[..., :3], a[..., 3:] / 255
al[512:, 512:] = 1                                                     # the bark has no holes
acc, w = rgb * al, al.copy(); out = np.where(al > .9, rgb, 0); done = (al > .9).astype(np.float32)
for s in (1, 2, 4, 8, 16, 40):
    k = cv2.GaussianBlur(np.dstack([acc, w]), (0, 0), s); c = k[..., :3] / np.maximum(k[..., 3:], 1e-6); m = (done < .5) & (k[..., 3:] > .02); out = np.where(m, c, out); done = np.where(m, 1, done)
al = np.clip((al - .5) * 1.25 + .56, 0, 1)
b = np.dstack([np.clip(out, 0, 255), al * 255]).astype(np.uint8); p = pathlib.Path(sys.argv[2]) / 'trees.webp'; cv2.imwrite(str(p), b, [cv2.IMWRITE_WEBP_QUALITY, 88]); print(p, p.stat().st_size // 1000, 'KB')
