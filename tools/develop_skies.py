"""Develops the CC0 skies (tools/fetch_skies.py) into the game's panoramas: python -I tools/develop_skies.py <raw dir> public/assets/sky
The game keeps the colours it always had (blood-red evening, violet night, storm, fog); the clouds, stars and the sun's glow
are photographed. The sun is turned to where the game's light comes from and the horizon ends in the fog colour (SKY_HAZE)."""
import cv2, numpy as np, sys, pathlib, math
raw, out = map(pathlib.Path, sys.argv[1:3]); out.mkdir(parents=True, exist_ok=True)
hexlin = lambda h: (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255) ** 2.2
W, H = 4096, 2048; K = np.array([.2126, .7152, .0722], np.float32)
# file, sun (x, z) in the game, cloud contrast, own colour kept, palette from the zenith (0) to the horizon (0.5)
SKY = {
    'sunset': ('belfast_sunset_puresky', (-.72, .56), 1.25, .55, [(0, '#1c1434'), (.2, '#43204a'), (.33, '#8a3245'), (.42, '#c9553a'), (.47, '#c8623f'), (.492, '#8d463c')]),
    'night': ('qwantani_night_puresky', (.45, -.38), 1.0, .25, [(0, '#0a0d26'), (.24, '#151742'), (.38, '#2f2260'), (.455, '#4d2c6c'), (.492, '#2a2147')]),
    'rain': ('kloofendal_overcast_puresky', (.3, .42), 1.7, .3, [(0, '#18212d'), (.3, '#2a3745'), (.44, '#465669'), (.492, '#374453')]),
    'fog': ('overcast_soil_puresky', (.2, .3), 1.15, .3, [(0, '#4e575b'), (.3, '#6c7577'), (.44, '#8a908d'), (.492, '#808684')]),
}
only = sys.argv[3:]
for k, (f, sun, con, own, pal) in SKY.items():
    if only and k not in only: continue
    a = cv2.imread(str(raw / f'{f}_4k.hdr'), cv2.IMREAD_UNCHANGED)[:H // 2, :, ::-1].astype(np.float32)          # the sky half only
    s = cv2.resize(a, (1024, 256), interpolation=cv2.INTER_AREA); sl = cv2.GaussianBlur(s @ K, (0, 0), 4)
    col = int(sl.argmax() % 1024) * 4; u = (math.atan2(sun[1], sun[0]) / (2 * math.pi) + .5) % 1                   # three.js: u = atan2(z, x) / 2pi + 0.5
    a = np.roll(a, int(u * W) - col, 1); L = a @ K; base = np.median(cv2.resize(L, (1024, 256), interpolation=cv2.INTER_AREA), 1)
    base = np.convolve(np.pad(base, 16, 'edge'), np.ones(33) / 33, 'valid').astype(np.float32); base = np.interp((np.arange(H // 2) + .5) / 4, np.arange(256) + .5, base).astype(np.float32)[:, None]
    D = np.clip(L / base, .05, 9) ** con                                                    # clouds and glow against their own height
    if k == 'night':                                                                                               # a low city glow, and the stars on their own
        wide = cv2.resize(cv2.GaussianBlur(cv2.resize(L, (512, 128), interpolation=cv2.INTER_AREA), (0, 0), 5), (W, H // 2), interpolation=cv2.INTER_CUBIC); D = np.clip(wide / base, .6, 2.1) ** .55 * np.clip((L / cv2.GaussianBlur(L, (0, 0), 5)) ** 2.6, .8, 60)
    v = (np.arange(H // 2, dtype=np.float32) + .5) / H; P = np.stack([np.interp(v, [p[0] for p in pal], [hexlin(p[1])[c] for p in pal]) for c in range(3)], -1).astype(np.float32)[:, None]
    chroma = np.clip(a / np.maximum(L, 1e-5)[..., None], .3, 2.2) ** own; c = P * D[..., None] * chroma
    c = c / (1 + np.maximum(c - .55, 0))                                                                           # shoulder: only what is brighter than the old sky
    h = np.clip((v - .462) / .03, 0, 1); h = (h * h * (3 - 2 * h))[:, None, None]; c = c * (1 - h) + hexlin(pal[-1][1]) * h
    full = np.empty((H, W, 3), np.float32); full[:H // 2] = c; full[H // 2:] = hexlin(pal[-1][1])
    g = np.clip(full, 0, 1) ** (1 / 2.2); g[:H // 2] += (np.random.default_rng(1).random((H // 2, W, 1), np.float32) - .5) / 130        # fine grain hides 8-bit steps
    b = (np.clip(g, 0, 1) * 255 + .5).astype(np.uint8)[:, :, ::-1]
    for w, name, q in ((4096, k, 88), (2048, k + '_s', 84)): cv2.imwrite(str(out / f'{name}.webp'), b if w == W else cv2.resize(b, (w, w // 2), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q])
    cv2.imwrite(str(raw / f'{k}_son.jpg'), cv2.resize(b, (1024, 512), interpolation=cv2.INTER_AREA)[:270]); print(k, [round((out / f'{n}.webp').stat().st_size / 1e3) for n in (k, k + '_s')], 'KB', flush=True)
