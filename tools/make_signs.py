"""Paints the shop signs and the spray tags for tools/bake_facades.py: python -I tools/make_signs.py <signs.png> <tags.png>
One row per shop, top to bottom, in the order of SHOPS in bake_facades.py. Only names of trades, no real brands."""
import sys, random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 2048, 160
F = 'C:/Windows/Fonts/'
SIGNS = [  # text, board, letters, font, small line under it, glowing tube letters
    ('TEKEL BAYİ', '#141c4a', '#f2f0e6', 'ariblk.ttf', 'SOĞUK İÇECEK · TÜTÜN', 0), ('KASAP', '#7c1015', '#f7ead8', 'ariblk.ttf', 'TAZE ET', 0),
    ('BİLARDO SALONU', '#0c2a1c', '#e8d9a0', 'georgiab.ttf', '', 0), ('REHİN · ALTIN', '#d8b431', '#2a1405', 'impact.ttf', 'ANINDA NAKİT', 0),
    ('KEBAP SALONU', '#a31a12', '#ffd84a', 'ariblk.ttf', '24 SAAT AÇIK', 0), ('ÇAMAŞIRHANE', '#dfe7ea', '#1c4f86', 'arialbd.ttf', 'JETONLU', 0),
    ('OYUN SALONU', '#0a0814', '#38e0ff', 'impact.ttf', '', 1), ('GECE BAR', '#0a0710', '#ff3d78', 'impact.ttf', '', 1),
    ('DÖVME', '#0b0b0d', '#ff5a2a', 'impact.ttf', '', 1), ('HIRDAVAT', '#3a4a35', '#ece6d2', 'arialbd.ttf', 'BOYA · NALBUR', 0),
    ('BERBER', '#e9e4d6', '#8a1620', 'georgiab.ttf', '', 0), ('ÇAY EVİ', '#5e1210', '#f0dfc0', 'georgiab.ttf', '', 0),
    ('MARKET', '#0d5a34', '#f4f4ee', 'ariblk.ttf', 'MEYVE · SEBZE', 0), ('OTEL', '#10131c', '#ffb02e', 'impact.ttf', '', 1),
    ('SAATÇİ', '#2b2420', '#d9c08a', 'georgiab.ttf', 'TAMİR', 0), ('FIRIN', '#c27a1c', '#3a1606', 'ariblk.ttf', '', 0)]
rnd = random.Random(7)
out = Image.new('RGB', (W, H * len(SIGNS)))
for i, (t, board, ink, font, small, tube) in enumerate(SIGNS):
    s = Image.new('RGB', (W, H), board); d = ImageDraw.Draw(s)
    big = ImageFont.truetype(F + font, 96 if small else 118); w = d.textlength(t, font=big)
    if w > W * .8: big = ImageFont.truetype(F + font, int(big.size * W * .8 / w)); w = d.textlength(t, font=big)
    y = H * (.42 if small else .5)
    if tube:
        g = Image.new('RGB', (W, H)); ImageDraw.Draw(g).text((W / 2, y), t, ink, big, 'mm'); g = g.filter(ImageFilter.GaussianBlur(16))
        s = Image.fromarray(__import__('numpy').clip(__import__('numpy').asarray(s, int) + __import__('numpy').asarray(g, int), 0, 255).astype('uint8')); d = ImageDraw.Draw(s)
        d.text((W / 2, y), t, board, big, 'mm', stroke_width=7, stroke_fill=ink)                             # outline of a bent glass tube
    else:
        d.text((W / 2, y), t, ink, big, 'mm')
        if small: d.text((W / 2, H * .83), small, ink, ImageFont.truetype(F + 'arialbd.ttf', 34), 'mm')
        d.rectangle((6, 6, W - 7, H - 7), outline=ink, width=3)
    for _ in range(46):                                                                                    # rain runs down, corners are knocked off
        x = rnd.randrange(W); L = rnd.randrange(20, H); a = Image.new('L', (rnd.randrange(3, 26), L), rnd.randrange(18, 70)).filter(ImageFilter.GaussianBlur(3)); s.paste((24, 20, 16), (x, 0), a)
    out.paste(s, (0, i * H))
out.save(sys.argv[1])

# Spray paint on shutters: quick hand styles, drawn as one moving pen with a soft edge, and a few fat outlined throw-ups
N, TW, TH = 6, 1024, 512
tags = Image.new('RGBA', (TW, TH * N))
CAN = ['#d8d4c8', '#1d1d20', '#a3202a', '#2f6fa8', '#c9a227', '#2f7d4a']


def pen(d, pts, width, col):
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.dist(a, b) / 3))
        for k in range(n): x = a[0] + (b[0] - a[0]) * k / n; y = a[1] + (b[1] - a[1]) * k / n; d.ellipse((x - width, y - width, x + width, y + width), fill=col)


for i in range(N):
    t = Image.new('RGBA', (TW, TH)); d = ImageDraw.Draw(t)
    if i % 2:                                                                                                # fat letters with an outline
        a, b = rnd.sample(CAN, 2); f = ImageFont.truetype(F + 'ariblk.ttf', 300); w = rnd.choice(['SDK', 'KAN', 'DRF', 'GCE']); x = 70
        for ch in w:
            c = Image.new('RGBA', (460, 460)); cd = ImageDraw.Draw(c); cd.text((230, 230), ch, a, f, 'mm', stroke_width=34, stroke_fill=b); cd.text((230, 230), ch, a, f, 'mm', stroke_width=12, stroke_fill=a)
            c = c.rotate(rnd.uniform(-14, 14), Image.BICUBIC); t.alpha_composite(c, (int(x) - 60, 20 + rnd.randrange(-20, 20))); x += 250
    else:
        for _ in range(3):                                                                                   # quick tags
            col = rnd.choice(CAN); x, y = rnd.uniform(60, 420), rnd.uniform(120, 380); p = [(x, y)]; ph = rnd.uniform(0, 6)
            for k in range(70):
                x += 7 + 5 * math.sin(k * .55 + ph); y += 26 * math.sin(k * .83 + ph) + 9 * math.cos(k * 1.9); p.append((x, y))
            pen(d, p, rnd.uniform(4, 8), col); pen(d, [(p[0][0], p[0][1] + 90), (x, y + 60)], 4, col)
            for q in rnd.sample(p, 5): pen(d, [q, (q[0] + 1, q[1] + rnd.uniform(30, 130))], 2.5, col)
    tags.paste(t.filter(ImageFilter.GaussianBlur(1.6)), (0, i * TH))
tags.save(sys.argv[2]); print('tabela', out.size, 'sprey', tags.size)
