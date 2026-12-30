"""Blender: models each facade tile for real (openings, frames, rooms with lamps and curtains, shops, air conditioners) and
renders it straight on into the game's texture sets: colour, normal, ao/roughness/metal and night light.
blender -b --factory-startup -P tools/bake_facades.py -- <polyhaven tex dir> <signs.png> <out dir> [names...]   (tools/make_signs.py paints signs.png and tags.png)
One tile is 4 bays x 4 floors = 64 x 72 game units (5.9 units = 1 m); every tile repeats seamlessly."""
import bpy, sys, os, random, math
A = sys.argv[sys.argv.index('--') + 1:]
TEX, SIGNS_PNG, OUT = (os.path.abspath(p) for p in A[:3]); ONLY = A[3:]
os.makedirs(OUT, exist_ok=True)
U = 5.9; TW, TH, SH = 64 / U, 72 / U, 22 / U


# ------------------------------------------------------------------ geometry: u to the right, z up, d towards the viewer (-Y)
def P(u, z, d): return (u, -d, z)


class Mesh:
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.mat = []; s.names = []; s.col = []

    def m(s, n):
        if n not in s.names: s.names.append(n)
        return s.names.index(n)

    def quad(s, pts, mat, uv=None, col=(1, 1, 1)):
        i = len(s.v); s.v += pts; s.f.append((i, i + 1, i + 2, i + 3)); s.uv += uv or [(0, 0), (1, 0), (1, 1), (0, 1)]
        s.mat.append(s.m(mat)); s.col += [(*col, 1)] * 4

    def rect(s, u0, z0, u1, z1, d, mat, uv=None, col=(1, 1, 1)):
        if u1 - u0 > 1e-4 and z1 - z0 > 1e-4:
            s.quad([P(u0, z0, d), P(u1, z0, d), P(u1, z1, d), P(u0, z1, d)], mat, uv or [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], col)

    def box(s, u0, z0, u1, z1, d0, d1, mat, col=(1, 1, 1)):
        t = d1 - d0
        s.rect(u0, z0, u1, z1, d1, mat, None, col)
        s.quad([P(u0, z0, d0), P(u0, z0, d1), P(u0, z1, d1), P(u0, z1, d0)], mat, [(u0, z0), (u0 + t, z0), (u0 + t, z1), (u0, z1)], col)
        s.quad([P(u1, z0, d1), P(u1, z0, d0), P(u1, z1, d0), P(u1, z1, d1)], mat, [(u1, z0), (u1 + t, z0), (u1 + t, z1), (u1, z1)], col)
        s.quad([P(u0, z1, d1), P(u1, z1, d1), P(u1, z1, d0), P(u0, z1, d0)], mat, [(u0, z1), (u1, z1), (u1, z1 + t), (u0, z1 + t)], col)
        s.quad([P(u0, z0, d0), P(u1, z0, d0), P(u1, z0, d1), P(u0, z0, d1)], mat, [(u0, z0), (u1, z0), (u1, z0 + t), (u0, z0 + t)], col)

    def disc(s, u, z, r, d0, d1, mat, n=20):
        for k in range(n):
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p, q = (u + r * math.cos(a), z + r * math.sin(a)), (u + r * math.cos(b), z + r * math.sin(b))
            i = len(s.v); s.v += [P(u, z, d1), P(p[0], p[1], d1), P(q[0], q[1], d1)]; s.f.append((i, i + 1, i + 2))
            s.uv += [(0, 0), (1, 0), (1, 1)]; s.mat.append(s.m(mat)); s.col += [(1, 1, 1, 1)] * 3
            s.quad([P(p[0], p[1], d0), P(q[0], q[1], d0), P(q[0], q[1], d1), P(p[0], p[1], d1)], mat)

    def hole(s, u0, z0, u1, z1, a0, b0, a1, b1, deep, wall, reveal):
        s.rect(u0, z0, a0, z1, 0, wall); s.rect(a1, z0, u1, z1, 0, wall); s.rect(a0, z0, a1, b0, 0, wall); s.rect(a0, b1, a1, z1, 0, wall)
        t = deep
        s.quad([P(a0, b0, 0), P(a0, b0, -t), P(a0, b1, -t), P(a0, b1, 0)], reveal, [(a0, b0), (a0 + t, b0), (a0 + t, b1), (a0, b1)])
        s.quad([P(a1, b0, -t), P(a1, b0, 0), P(a1, b1, 0), P(a1, b1, -t)], reveal, [(a1, b0), (a1 + t, b0), (a1 + t, b1), (a1, b1)])
        s.quad([P(a0, b1, -t), P(a1, b1, -t), P(a1, b1, 0), P(a0, b1, 0)], reveal, [(a0, b1), (a1, b1), (a1, b1 + t), (a0, b1 + t)])
        s.quad([P(a0, b0, 0), P(a1, b0, 0), P(a1, b0, -t), P(a0, b0, -t)], reveal, [(a0, b0), (a1, b0), (a1, b0 + t), (a0, b0 + t)])


WARM = [(1, .66, .34), (1, .74, .45), (1, .6, .28), (1, .82, .6)]
COOL = [(.78, .9, 1), (.9, .96, 1)]
WALLS = [(.62, .5, .36), (.55, .56, .5), (.6, .42, .36), (.42, .5, .56), (.68, .64, .55)]
CLOTH = [(.62, .56, .46), (.5, .12, .1), (.18, .27, .34), (.55, .5, .52), (.3, .36, .24), (.75, .72, .66)]


def shell(M, e0, f0, e1, f1, b, d, wall, floor=(.22, .15, .1)):
    M.rect(e0, f0, e1, f1, b, 'Room', None, wall)
    M.quad([P(e0, f0, b), P(e0, f0, d), P(e0, f1, d), P(e0, f1, b)], 'Room', None, wall)
    M.quad([P(e1, f0, d), P(e1, f0, b), P(e1, f1, b), P(e1, f1, d)], 'Room', None, wall)
    M.quad([P(e0, f1, b), P(e1, f1, b), P(e1, f1, d), P(e0, f1, d)], 'Room', None, (.72, .72, .7))
    M.quad([P(e0, f0, d), P(e1, f0, d), P(e1, f0, b), P(e0, f0, b)], 'Room', None, floor)


def panel(M, m, z, b, w, col):
    M.quad([P(m - w, z, b), P(m + w, z, b), P(m + w, z, b + .32), P(m - w, z, b + .32)], 'Lamp', None, col)


def room(M, u0, z0, u1, z1, d, R, lit, home=True, deep=2.6):
    """What is behind a window: walls, a lamp, curtains or blinds and a few pieces of furniture."""
    side = .2 if home else 0.0
    e0, e1, f0, f1, b = u0 - side, u1 + side, z0 - (.5 if home else 0), z1 + .25, d - deep
    shell(M, e0, f0, e1, f1, b, d, R.choice(WALLS) if home else (.6, .62, .62))
    if lit:
        c = R.choice(WARM) if home and R.random() < .82 else R.choice(COOL); k = R.uniform(.55, 1.25)
        if home:
            m = (e0 + e1) / 2 + R.uniform(-.3, .3); M.box(m - .16, f1 - .5, m + .16, f1 - .32, b + 1.2, b + 1.55, 'Lamp', tuple(x * k for x in c))
        else:
            panel(M, (e0 + e1) / 2, f1 - .03, b + 1.2, (e1 - e0) * .3, tuple(x * k for x in c))
    for _ in range(R.randint(1, 3)):
        x = R.uniform(e0, e1 - .6); h = R.uniform(.5, 1.9)
        M.box(x, f0, min(x + R.uniform(.35, .9), e1), min(f0 + h, f1 - .4), b, b + R.uniform(.3, .6), 'Room', R.choice([(.2, .12, .07), (.3, .22, .15), (.12, .13, .15), (.4, .36, .3)]))
    if R.random() < .6:
        x = R.uniform(u0, max(u0 + .01, u1 - .5)); M.box(x, z0 + (z1 - z0) * .5, x + .5, z0 + (z1 - z0) * .8, b, b + .03, 'Room', R.choice(CLOTH))
    r = R.random(); c = R.choice(CLOTH); q = d - .16; ww = u1 - u0
    if home and r < .55:                                                  # curtains with folds
        for a, e in ((u0, u0 + ww * R.uniform(.12, .42)), (u1 - ww * R.uniform(.12, .42), u1)):
            n = max(3, int((e - a) / .07))
            for k in range(n):
                x0, x1 = a + (e - a) * k / n, a + (e - a) * (k + 1) / n; o0, o1 = (.05, 0) if k % 2 else (0, .05)
                M.quad([P(x0, z0, q + o0), P(x1, z0, q + o1), P(x1, z1, q + o1), P(x0, z1, q + o0)], 'Cloth', None, c)
    elif r < .72:                                                         # blinds
        for k in range(int((z1 - z0) * R.uniform(.25, .8) / .06)): M.box(u0, z1 - (k + 1) * .06, u1, z1 - (k + 1) * .06 + .045, q, q + .012, 'Cloth', (.7, .69, .64))
    elif home and r < .8:
        M.rect(u0, z0, u1, z1, q, 'Cloth', None, c)


def frame(M, a0, b0, a1, b1, d, w, mat, mull=1, transom=0.0):
    M.box(a0, b0, a0 + w, b1, d, d + .06, mat); M.box(a1 - w, b0, a1, b1, d, d + .06, mat)
    M.box(a0 + w, b1 - w, a1 - w, b1, d, d + .06, mat); M.box(a0 + w, b0, a1 - w, b0 + w, d, d + .06, mat)
    for k in range(mull):
        c = a0 + (a1 - a0) * (k + 1) / (mull + 1); M.box(c - w * .5, b0 + w, c + w * .5, b1 - w, d, d + .05, mat)
    if transom:
        z = b0 + (b1 - b0) * transom; M.box(a0 + w, z - w * .4, a1 - w, z + w * .4, d, d + .045, mat)


def aircon(M, u, z):
    M.box(u, z, u + .8, z + .55, .05, .36, 'Plastic'); M.disc(u + .29, z + .275, .22, .36, .365, 'Dark')
    for k in range(6): M.box(u + .08, z + .06 + k * .075, u + .5, z + .075 + k * .075, .36, .375, 'Plastic')
    M.box(u + .1, z - .06, u + .14, z, 0, .34, 'Rust'); M.box(u + .66, z - .06, u + .7, z, 0, .34, 'Rust'); M.box(u + .82, z - .5, u + .85, z + .3, 0, .03, 'Plastic')


def homes(M, R, st):
    bw, fh = TW / 4, TH / 4
    for f in range(4):
        for b in range(4):
            u, z = b * bw, f * fh; ww, wh, sill = st['win']; c = u + bw / 2; a0, a1, b0, b1 = c - ww / 2, c + ww / 2, z + sill, z + sill + wh; dp = st['deep']
            M.hole(u, z, u + bw, z + fh, a0, b0, a1, b1, dp, 'Wall', 'Trim')
            room(M, a0, b0, a1, b1, -dp, R, R.random() < .46); M.rect(a0, b0, a1, b1, -dp + .03, 'Glass'); frame(M, a0, b0, a1, b1, -dp + .035, .07, 'Frame', st['mull'], st.get('transom', 0))
            M.box(a0 - .1, b0 - .1, a1 + .1, b0, 0, .13, 'Trim')
            if st['lintel']: M.box(a0 - .15, b1, a1 + .15, b1 + .22, 0, .07, 'Trim')
            if st['key']: M.box(c - .1, b1 - .02, c + .1, b1 + .28, .07, .12, 'Trim')
            if st['shutters'] and R.random() < .8:
                for x in (a0 - .47, a1 + .03):
                    M.box(x, b0, x + .44, b1, .01, .045, 'Shut')
                    for k in range(int(wh / .075) - 2): M.box(x + .05, b0 + .08 + k * .075, x + .39, b0 + .11 + k * .075, .045, .06, 'Shut')
            if st['rail'] and R.random() < .6:                            # a small rail in front of a tall window
                M.box(a0 - .04, b0 + .85, a1 + .04, b0 + .89, .1, .14, 'Metal')
                for k in range(int(ww / .11) + 1): M.box(a0 + k * .11, b0, a0 + k * .11 + .018, b0 + .85, .11, .13, 'Metal')
            if R.random() < st['ac']: aircon(M, c - .4, b0 - .75)
            if R.random() < st['dish']:
                x = u + bw - .34; M.disc(x, z + 1.7, .3, .28, .34, 'Plastic'); M.box(x - .02, z + 1.4, x + .02, z + 1.7, 0, .3, 'Metal')
        if st['band']: M.box(0, z + fh - .13, TW, z + fh, 0, .07, 'Trim'); M.box(0, z + fh - .19, TW, z + fh - .13, 0, .035, 'Trim')
    M.box(TW - .2, 0, TW - .1, TH, .02, .13, 'Metal')                     # rain pipe with its clips
    for f in range(8): M.box(TW - .23, f * fh / 2 + .4, TW - .07, f * fh / 2 + .45, .0, .145, 'Metal')
    for k in range(st['cables']): x = R.uniform(.2, TW - .3); M.box(x, 0, x + .018, TH, 0, .02, 'Dark')


def office(M, R):
    bw, fh = TW / 8, TH / 4
    for f in range(4):
        z = f * fh; b0, b1 = z + .95, z + 2.65
        M.rect(0, z, TW, b0, 0, 'Wall'); M.rect(0, b1, TW, z + fh, 0, 'Wall')
        M.quad([P(0, b1, -.3), P(TW, b1, -.3), P(TW, b1, 0), P(0, b1, 0)], 'Wall', [(0, b1), (TW, b1), (TW, b1 + .3), (0, b1 + .3)])
        M.quad([P(0, b0, 0), P(TW, b0, 0), P(TW, b0, -.3), P(0, b0, -.3)], 'Wall', [(0, b0), (TW, b0), (TW, b0 + .3), (0, b0 + .3)])
        for b in range(8):
            u = b * bw; room(M, u, b0, u + bw, b1, -.3, R, R.random() < .42, False, 3.4); M.rect(u, b0, u + bw, b1, -.27, 'Glass'); frame(M, u, b0, u + bw, b1, -.265, .045, 'Frame', 0, .3)
            if b % 2 == 0: M.box(max(u - .16, 0), z, u + .16, z + fh, 0, .12, 'Wall')
        M.box(TW - .16, z, TW, z + fh, 0, .12, 'Wall'); M.box(0, b0 - .06, TW, b0, 0, .16, 'Trim')
        if f % 2: aircon(M, bw * (1 + 2 * R.randrange(3)) + .25, z + .16)


def curtain(M, R, neon=None):
    bw, fh = TW / 8, TH / 4
    for f in range(4):
        z = f * fh
        for b in range(8):
            u = b * bw; t = [R.uniform(-.007, .007) for _ in range(4)]    # no two panes hang alike: that makes real glass towers glitter
            room(M, u, z + .62, u + bw, z + fh, -.05, R, R.random() < (.38 if neon else .5), False, 3.6)
            M.quad([P(u, z + .62, t[0]), P(u + bw, z + .62, t[1]), P(u + bw, z + fh, t[2]), P(u, z + fh, t[3])], 'Glass')
            M.rect(u, z, u + bw, z + .62, .0, 'Spandrel'); M.box(max(u - .03, 0), z, u + .03, z + fh, 0, .12, 'Frame')
        M.box(TW - .03, z, TW, z + fh, 0, .12, 'Frame'); M.box(0, z + .58, TW, z + .65, 0, .08, 'Frame'); M.box(0, z, TW, z + .04, 0, .08, 'Frame')
        if neon: M.box(0, z + .28, TW, z + .33, .1, .15, 'Neon', neon[f % len(neon)])
    if neon:
        for x in (bw * 2, bw * 6): M.box(x - .035, 0, x + .035, TH, .14, .2, 'Neon', neon[0])


def warehouse(M, R):
    n = 56; w = TW / n; h = TH / 4

    def ribs(z0, z1):
        for k in range(n):
            u = k * w; d = .05
            for x0, x1, e0, e1 in ((0, .3, 0, 0), (.3, .42, 0, d), (.42, .88, d, d), (.88, 1, d, 0)):
                M.quad([P(u + x0 * w, z0, e0), P(u + x1 * w, z0, e1), P(u + x1 * w, z1, e1), P(u + x0 * w, z1, e0)], 'Wall', [(u + x0 * w, z0), (u + x1 * w, z0), (u + x1 * w, z1), (u + x0 * w, z1)])
    for f in range(4):
        z = f * h
        if f % 2: ribs(z, z + h)
        else:
            ribs(z, z + .9); ribs(z + 2.1, z + h)
            for b in range(4):
                a, c = b * TW / 4 + .06, (b + 1) * TW / 4 - .06
                room(M, a, z + .9, c, z + 2.1, -.06, R, R.random() < .4, False, 4); M.rect(a, z + .9, c, z + 2.1, -.03, 'Glass'); frame(M, a, z + .9, c, z + 2.1, -.03, .05, 'Metal', 4, .5)
            for b in range(5): M.box(max(b * TW / 4 - .06, 0), z + .9, min(b * TW / 4 + .06, TW), z + 2.1, -.06, .06, 'Metal')
            M.box(0, z + .84, TW, z + .92, 0, .1, 'Metal'); M.box(0, z + 2.08, TW, z + 2.15, 0, .13, 'Metal')
        for k in range(28): x = (k + .5) * TW / 28; M.box(x, z + .3, x + .03, z + .33, .05, .062, 'Metal')


PACK = [(.42, .36, .26), (.16, .07, .04), (.06, .13, .07), (.34, .05, .04), (.05, .08, .2), (.42, .29, .07), (.24, .24, .25), (.5, .48, .44), (.1, .2, .22), (.3, .14, .08)]
GLASSW = [(.03, .1, .04), (.16, .06, .015), (.3, .2, .08), (.2, .24, .24), (.05, .03, .02)]
BREAD = [(.5, .27, .09), (.42, .2, .06), (.6, .38, .16)]
SHOPS = ['tekel', 'meat', 'pool', 'pawn', 'kebab', 'wash', 'slots', 'bar', 'ink', 'tools', 'barber', 'tea', 'market', 'hotel', 'pawn', 'bread']    # rows of signs.png
PALE = {3, 5, 10}                                                         # light boards would burn white at night


def goods(M, R, a, b, z, B, h, w, pal):
    """A shelf as in a real shop: every product stands there several times over, and some of it is sold out."""
    x = a
    while x < b - w[0]:
        if R.random() < .12: x += R.uniform(.08, .35); continue
        c = R.choice(pal); k = R.uniform(.6, 1.15); ww = R.uniform(*w); hh = R.uniform(*h)
        for _ in range(R.randint(3, 9)):
            if x + ww > b: break
            M.box(x, z, x + ww, z + hh * R.uniform(.97, 1), B + .06, B + .3, 'Room', tuple(v * k for v in c)); x += ww + .012


def man(M, R, x, z, d, sit=False):
    c = R.choice([(.03, .03, .035), (.06, .04, .03), (.03, .04, .07), (.08, .02, .02)]); h = .62 if sit else 1.42
    M.box(x - .21, z + (.45 if sit else 0), x + .21, z + (.45 if sit else 0) + h, d - .12, d + .1, 'Room', c); M.disc(x, z + (.45 if sit else 0) + h + .13, .115, d - .1, d + .08, 'Dark', 14)


def table(M, x, z, d): M.box(x - .35, z + .7, x + .35, z + .74, d - .3, d + .3, 'Room', (.2, .1, .05)); M.box(x - .03, z, x + .03, z + .7, d - .03, d + .03, 'Dark')


def inside(M, R, kind, a, b, top, g0, g1):
    f = .05; B = -3.6; mid = (a + b) / 2; W = b - a
    wall, floor, c, k = {'tekel': ((.5, .5, .48), (.2, .18, .16), (.85, .95, 1), .8), 'market': ((.6, .6, .56), (.3, .29, .27), (.9, .97, 1), .85), 'tools': ((.36, .34, .3), (.14, .12, .1), (1, .8, .55), .5),
        'meat': ((.68, .7, .7), (.3, .3, .3), (1, .72, .68), .85), 'pool': ((.1, .16, .12), (.08, .05, .04), (.75, 1, .7), .4), 'pawn': ((.3, .24, .17), (.12, .08, .05), (1, .8, .5), .6),
        'kebab': ((.62, .6, .54), (.26, .2, .16), (1, .86, .62), .85), 'wash': ((.52, .6, .62), (.28, .3, .3), (.8, 1, .96), .8), 'slots': ((.09, .05, .13), (.05, .03, .06), (.7, .25, 1), .3),
        'bar': ((.2, .06, .05), (.06, .03, .02), (1, .2, .14), .5), 'ink': ((.13, .13, .14), (.08, .08, .08), (1, .95, .9), .6), 'barber': ((.58, .56, .5), (.2, .2, .2), (1, .94, .84), .8),
        'tea': ((.42, .3, .2), (.2, .12, .07), (1, .74, .45), .7), 'hotel': ((.36, .2, .14), (.2, .06, .05), (1, .7, .4), .6), 'bread': ((.6, .46, .3), (.25, .18, .12), (1, .76, .46), .85)}[kind]
    shell(M, a, f, b, top + .3, B, -.34, wall, floor)
    for q in range(3): panel(M, a + W * (q + .5) / 3, top + .27, B + 1, .42, tuple(v * k * R.uniform(.75, 1.05) for v in c))
    if kind in ('tekel', 'market', 'tools', 'bread'):
        pal = {'tekel': GLASSW, 'market': PACK, 'tools': PACK[4:] + [(.3, .3, .3)] * 3, 'bread': BREAD}[kind]
        for q in range(5):
            z = .5 + q * .42; M.box(a + .15, z, b - .15, z + .025, B, B + .38, 'Room', (.25, .23, .2)); goods(M, R, a + .2, b - .2, z + .025, B, (.2, .3) if kind == 'tekel' else (.12, .32), (.06, .08) if kind == 'tekel' else (.08, .2), pal)
        M.box(a + .5, f, a + W * .5, 1.0, -2.0, -1.5, 'Room', (.3, .2, .12)); man(M, R, a + W * .3, f, -2.2)
        for q in range(3): goods(M, R, g0 + .1, g1 - .1, .43 + .0, -1.0, (.14, .34), (.1, .22), pal) if q == 0 and kind != 'tools' else None
    elif kind == 'meat':
        M.box(a + .2, 2.15, b - .2, 2.18, B + .5, B + .53, 'Metal')
        for q in range(8):
            x = a + .5 + q * (W - 1) / 7 + R.uniform(-.1, .1); h = R.uniform(.7, 1.1); r = R.uniform(.12, .2)
            for t in range(6): w = r * (.45 + math.sin((t + .6) / 6 * 3.0) * .75); M.box(x - w, 2.1 - h * (t + 1) / 6, x + w, 2.1 - h * t / 6, B + .4, B + .4 + w * 1.4, 'Room', (.42 if t % 3 else .55, .06 if t % 3 else .3, .05 if t % 3 else .24))
        M.box(a + .3, f, b - .3, .85, -1.9, -1.2, 'Room', (.6, .6, .6)); goods(M, R, a + .35, b - .35, .85, -1.75, (.05, .12), (.18, .34), [(.4, .05, .04), (.5, .16, .12), (.3, .03, .03)]); man(M, R, mid + .7, f, -2.3)
    elif kind == 'pool':
        for x in (a + W * .3, a + W * .72): M.box(x - .85, .62, x + .85, .82, -2.4, -1.3, 'Room', (.04, .3, .12)); M.box(x - .75, f, x + .75, .62, -2.2, -1.5, 'Dark'); M.box(x - .4, 1.75, x + .4, 1.85, -1.95, -1.7, 'Lamp', (.09, .085, .06))
        for x in (.18, .52, .9): man(M, R, a + W * x, f, -2.7)
    elif kind == 'pawn':
        for q in range(4): z = .5 + q * .5; M.box(a + .2, z, b - .2, z + .02, B, B + .4, 'Room', (.2, .12, .07)); goods(M, R, a + .3, b - .3, z + .02, B, (.06, .38), (.06, .3), [(.5, .36, .08), (.3, .3, .32), (.12, .07, .04), (.4, .28, .06)])
        goods(M, R, g0 + .1, g1 - .1, .43, -.95, (.05, .3), (.06, .16), [(.55, .4, .1), (.35, .35, .38), (.1, .06, .1)])
        for q in range(int((g1 - g0) / .16)): M.box(g0 + q * .16, .42, g0 + q * .16 + .022, top, -.42, -.4, 'Metal')
    elif kind == 'kebab':
        for q in range(4): x = a + .35 + q * (W - .7) / 4; M.box(x, 1.75, x + (W - .7) / 4 - .06, 2.3, B, B + .06, 'Neon', R.choice([(.3, .2, .07), (.32, .08, .04), (.3, .26, .16)]))
        M.box(a + .3, f, b - .3, 1.05, -2.7, -2.1, 'Room', (.5, .5, .5)); man(M, R, mid - .9, f, -2.95)
        for t in range(6): w = .1 + .03 * t; M.box(mid + .7 - w, 1.1 + t * .13, mid + .7 + w, 1.1 + (t + 1) * .13, -2.6, -2.4, 'Room', (.33, .13, .04))
        for x in (.2, .55): table(M, a + W * x, f, -1.2); man(M, R, a + W * x + .5, f, -1.2, True)
    elif kind == 'wash':
        for row in (0, 1):
            for q in range(int((W - .3) / .72)):
                x = a + .2 + q * .72; z = f + row * .92; M.box(x, z, x + .66, z + .88, B, B + .7, 'Room', (.62, .64, .64)); M.disc(x + .33, z + .4, .24, B + .7, B + .74, 'Metal'); M.disc(x + .33, z + .4, .18, B + .74, B + .76, 'Dark')
                M.box(x + .05, z + .74, x + .6, z + .84, B + .7, B + .71, 'Room', (.1, .25, .4))
        M.box(mid - 1.2, f + .4, mid + 1.2, f + .46, -1.9, -1.5, 'Room', (.5, .25, .06)); man(M, R, mid + .4, f, -1.75, True)
    elif kind == 'slots':
        for q in range(int((W - .4) / .74)):
            x = a + .25 + q * .74; col = R.choice([(.9, .1, .5), (.1, .7, .95), (.95, .6, .08), (.3, .9, .3), (.6, .15, .95)]); M.box(x, f, x + .6, 1.8, B + .1, B + .8, 'Dark')
            M.box(x + .07, 1.0, x + .53, 1.42, B + .8, B + .82, 'Neon', tuple(v * R.uniform(.35, .6) for v in col)); M.box(x + .07, 1.52, x + .53, 1.74, B + .8, B + .82, 'Neon', tuple(v * .55 for v in R.choice([(1, .2, .1), (1, .75, .15), col])))
            if R.random() < .5: man(M, R, x + .3, f, B + 1.35, True)
    elif kind == 'bar':
        for q in range(4): z = 1.05 + q * .36; M.box(a + .3, z, b - .3, z + .02, B, B + .3, 'Room', (.3, .1, .06)); goods(M, R, a + .35, b - .35, z + .02, B, (.2, .29), (.055, .075), GLASSW + [(.4, .06, .03)])
        M.box(a + .3, 2.42, b - .3, 2.46, B + .32, B + .36, 'Neon', (1, .12, .3)); M.box(a + .3, f, b - .3, 1.05, -2.5, -2.0, 'Room', (.14, .05, .03)); man(M, R, mid + .2, f, -2.8)
        for x in (.2, .42, .8): man(M, R, a + W * x, f + .3, -1.65, True)
    elif kind == 'ink':
        for q in range(16): x = a + .3 + (q % 8) * (W - .6) / 8; z = 1.1 + (q // 8) * .62; M.box(x, z, x + .42, z + .52, B, B + .03, 'Room', R.choice([(.6, .58, .52), (.5, .08, .06), (.45, .45, .45), (.08, .08, .09)]))
        M.box(mid - .7, f + .4, mid + .7, f + .55, -2.2, -1.6, 'Room', (.2, .02, .02)); man(M, R, mid + .9, f, -1.9, True)
    elif kind == 'barber':
        for q in range(3): x = a + W * (q + .5) / 3; M.box(x - .5, 1.0, x + .5, 2.0, B, B + .04, 'Neon', (.16, .17, .17)); M.box(x - .32, f + .4, x + .32, 1.25, -2.4, -1.9, 'Room', (.3, .04, .03)); M.box(x - .03, f, x + .03, f + .4, -2.2, -2.1, 'Metal')
        man(M, R, a + W * .25, f, -1.8); man(M, R, a + W / 6, f + .1, -2.3, True)
    elif kind == 'hotel':
        for q in range(24): M.box(mid - 1.1 + (q % 8) * .28, 1.25 + (q // 8) * .3, mid - .9 + (q % 8) * .28, 1.48 + (q // 8) * .3, B, B + .1, 'Room', (.1, .05, .03) if R.random() < .6 else (.5, .36, .1))
        M.box(mid - 1.5, f, mid + 1.5, 1.1, -2.6, -2.1, 'Room', (.2, .08, .04)); man(M, R, mid - .2, f, -2.8); M.box(mid + 1.0, 1.1, mid + 1.3, 1.42, -2.4, -2.2, 'Lamp', (.09, .055, .025))
    else:
        for x in (.18, .5, .82): table(M, a + W * x, f, -1.5 - R.random()); man(M, R, a + W * x + .45, f, -1.7, True); man(M, R, a + W * x - .45, f, -1.7, True)


def shops(M, R, pair):
    w = TW / 2; H = SH; top = H - 1.08
    for k, s in enumerate(pair):
        closed = s < 0; s = abs(s); a, b = k * w, (k + 1) * w; x0, x1 = a + .3, b - .3
        M.hole(a, 0, b, H, x0, 0, x1, top, .34, 'Wall', 'Trim')
        if closed:
            for q in range(int(top / .09) + 1): M.box(x0, q * .09, x1, min(q * .09 + .075, top), -.3, -.27, 'Shutter')
            M.rect(x0, 0, x1, top, -.3, 'Dark'); M.box(x0, 0, x1, .1, -.3, -.24, 'Metal'); t = R.randrange(6) / 6
            M.rect(x0 + .1, .15, x1 - .1, .15 + (x1 - x0 - .2) / 2, -.262, 'Tag', [(0, 1 - t - 1 / 6), (1, 1 - t - 1 / 6), (1, 1 - t), (0, 1 - t)])
        else:
            dw = 1.05; left = R.random() < .5; d0 = x0 if left else x1 - dw; g0, g1 = (x0 + dw, x1) if left else (x0, x1 - dw)
            M.box(g0, 0, g1, .42, -.34, -.18, 'ShopBase'); inside(M, R, SHOPS[s], a, b, top, g0, g1)
            M.rect(g0, .42, g1, top, -.3, 'Glass'); frame(M, g0, .42, g1, top, -.295, .06, 'Frame', max(1, int((g1 - g0) / 1.8)), .82)
            M.rect(d0, .02, d0 + dw, top, -.3, 'Glass'); frame(M, d0, .02, d0 + dw, top, -.295, .09, 'Frame', 0, .8)
            hx = d0 + (dw - .16 if left else .12); M.box(hx, .9, hx + .04, 1.35, -.24, -.18, 'Metal')
            for _ in range(R.randint(2, 5)):                              # notes and old posters on the glass
                x = R.uniform(g0 + .1, g1 - .5); z = R.uniform(.55, 1.5); h = R.choice((.22, .3, .42)); M.rect(x, z, x + h * .71, z + h, -.285, 'Cloth', None, R.choice([(.6, .58, .5), (.5, .12, .08), (.65, .5, .12), (.2, .28, .34)]))
        mid = (a + b) / 2; sw = w - .5; M.box(mid - sw / 2, top + .12, mid + sw / 2, top + .92, 0, .18, 'Dark'); v = 1 - (s + 1) / 16; m = .002
        M.rect(mid - sw / 2 + .04, top + .15, mid + sw / 2 - .04, top + .89, .185, 'SignOff' if closed else 'SignPale' if s in PALE else 'Sign', [(0, v + m), (1, v + m), (1, v + 1 / 16 - m), (0, v + 1 / 16 - m)])
        M.box(b - .11, 0, min(b + .11, TW), H, 0, .1, 'Trim')
    M.box(0, 0, .11, H, 0, .1, 'Trim'); M.box(0, H - .07, TW, H, 0, .16, 'Trim')


# ------------------------------------------------------------------ materials: every one can answer "col", "nrm", "orm" and "light"
def load(path, data):
    i = bpy.data.images.load(path, check_existing=True); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i


MATS = {}


def material(name, spec, W, H):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; N.clear()
    new = N.new; link = L.new
    out = new('ShaderNodeOutputMaterial'); em = new('ShaderNodeEmission'); uv = new('ShaderNodeUVMap'); geo = new('ShaderNodeNewGeometry')
    vc = new('ShaderNodeVertexColor'); vc.layer_name = 'Color'

    def rgb(c): n = new('ShaderNodeRGB'); n.outputs[0].default_value = (*c, 1); return n.outputs[0]

    def mix(a, b, f, mode='MIX'):
        n = new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; link(a, n.inputs[6]); link(b, n.inputs[7])
        if isinstance(f, float): n.inputs[0].default_value = f
        else: link(f, n.inputs[0])
        return n.outputs[2]

    def calc(op, a, b=0.0, c=0.0):
        n = new('ShaderNodeMath'); n.operation = op
        for i, x in enumerate((a, b, c)):
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: link(x, n.inputs[i])
        return n.outputs[0]

    def noise(su, sv, detail, seed):
        """Noise that repeats exactly once per tile: it walks a circle in both directions."""
        sep = new('ShaderNodeSeparateXYZ'); link(uv.outputs[0], sep.inputs[0]); c = new('ShaderNodeCombineXYZ'); n = new('ShaderNodeTexNoise')
        n.noise_dimensions = '4D'; n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = detail
        a, b = calc('MULTIPLY', sep.outputs[0], 2 * math.pi / W), calc('MULTIPLY', sep.outputs[1], 2 * math.pi / H)
        for i, (op, ang, s) in enumerate((('COSINE', a, su), ('SINE', a, su), ('COSINE', b, sv))): link(calc('MULTIPLY_ADD', calc(op, ang), s, seed), c.inputs[i])
        link(c.outputs[0], n.inputs['Vector']); link(calc('MULTIPLY_ADD', calc('SINE', b), sv, seed), n.inputs['W']); return n.outputs[0]

    def ramp(x, lo, hi):
        n = new('ShaderNodeValToRGB'); n.color_ramp.elements[0].position = lo; n.color_ramp.elements[1].position = hi; link(x, n.inputs[0]); return n.outputs[0]

    base = vc.outputs[0] if spec.get('vc') else rgb(spec.get('c', (.5, .5, .5))); nrm = geo.outputs['Normal']; rough = spec.get('r', .8)
    if spec.get('tex'):
        tn, rep = spec['tex']; mp = new('ShaderNodeMapping'); link(uv.outputs[0], mp.inputs[0]); mp.inputs['Scale'].default_value = (max(1, round(W / rep)) / W, max(1, round(H / rep)) / H, 1)

        def img(suf, data): n = new('ShaderNodeTexImage'); n.image = load(f'{TEX}/{tn}/{tn}_{suf}.jpg', data); link(mp.outputs[0], n.inputs[0]); return n.outputs[0]
        hsv = new('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = spec.get('sat', 1.0); hsv.inputs['Value'].default_value = spec.get('val', 1.0); link(img('diff', False), hsv.inputs['Color'])
        base = mix(hsv.outputs[0], rgb(spec['tint']), 1.0, 'MULTIPLY') if spec.get('tint') else hsv.outputs[0]
        nm = new('ShaderNodeNormalMap'); nm.uv_map = 'UVMap'; nm.inputs['Strength'].default_value = spec.get('bump', 1.0); link(img('nor', True), nm.inputs['Color']); nrm = nm.outputs[0]
        s = new('ShaderNodeSeparateColor'); link(img('arm', True), s.inputs[0]); rough = s.outputs[1]
    if spec.get('dirt'):
        k = spec['dirt']
        base = mix(base, mix(base, rgb(spec.get('dirtc', (.16, .13, .1))), 1.0, 'MULTIPLY'), calc('MULTIPLY', ramp(noise(9.0, .55, 6, 3.0), .46, .7), k))
        base = mix(base, mix(base, rgb((.45, .42, .4)), 1.0, 'MULTIPLY'), calc('MULTIPLY', ramp(noise(1.6, 1.6, 7, 11.0), .35, .75), k * .7))
    if spec.get('sign'):
        n = new('ShaderNodeTexImage'); n.image = load(SIGNS_PNG, False); link(uv.outputs[0], n.inputs[0]); base = n.outputs[0]
    if spec.get('tag'):
        n = new('ShaderNodeTexImage'); n.image = load(os.path.join(os.path.dirname(SIGNS_PNG), 'tags.png'), False); link(uv.outputs[0], n.inputs[0]); pe = new('ShaderNodeEmission'); link(n.outputs[0], pe.inputs[0])
        paint = new('ShaderNodeMixShader'); link(calc('MULTIPLY', n.outputs[1], .85), paint.inputs[0]); link(new('ShaderNodeBsdfTransparent').outputs[0], paint.inputs[1]); link(pe.outputs[0], paint.inputs[2])
    sx = new('ShaderNodeSeparateXYZ'); link(nrm, sx.inputs[0]); cb = new('ShaderNodeCombineXYZ')
    for i, (ax, k) in enumerate(((0, .5), (2, .5), (1, -.5))): link(calc('MULTIPLY_ADD', sx.outputs[ax], k, .5), cb.inputs[i])
    ao = new('ShaderNodeAmbientOcclusion'); ao.samples = 4; ao.inputs['Distance'].default_value = .8
    orm = new('ShaderNodeCombineColor'); link(ao.outputs['AO'], orm.inputs[0]); orm.inputs[2].default_value = spec.get('m', 0.0)
    if isinstance(rough, float): orm.inputs[1].default_value = rough
    else: link(rough, orm.inputs[1])
    dif = new('ShaderNodeBsdfDiffuse'); link(base, dif.inputs['Color']); glow = new('ShaderNodeEmission'); link(base, glow.inputs[0]); glow.inputs[1].default_value = spec.get('e', 0.0)
    tr = new('ShaderNodeBsdfTransparent'); see = new('ShaderNodeMixShader'); see.inputs[0].default_value = .74; pane = new('ShaderNodeEmission'); link(base, pane.inputs[0]); link(tr.outputs[0], see.inputs[1]); link(pane.outputs[0], see.inputs[2])

    def use(p):
        for l in list(out.inputs[0].links): L.remove(l)
        if spec.get('tag'):
            if p == 'col': link(paint.outputs[0], out.inputs[0])
            else: link(tr.outputs[0], out.inputs[0])
            return
        if p == 'light': link((tr if spec.get('glass') else glow if spec.get('e') else dif).outputs[0], out.inputs[0]); return
        if p == 'col' and spec.get('glass'): link(see.outputs[0], out.inputs[0]); return
        em.inputs[1].default_value = spec.get('day', 1.0) if p == 'col' else 1.0
        for l in list(em.inputs[0].links): L.remove(l)
        link({'col': base, 'nrm': cb.outputs[0], 'orm': orm.outputs[0]}[p], em.inputs[0]); link(em.outputs[0], out.inputs[0])
    MATS[name] = use; return m


COMMON = {
    'Room': dict(vc=1, r=.9, day=.1), 'Cloth': dict(vc=1, r=.95, day=.42), 'Lamp': dict(vc=1, e=26.0, day=.2), 'Neon': dict(vc=1, e=3.2, r=.4),
    'Glass': dict(c=(.045, .06, .075), r=.07, glass=1), 'Frame': dict(c=(.55, .53, .49), r=.45, dirt=.5), 'Metal': dict(c=(.12, .12, .125), r=.45, m=.6),
    'Rust': dict(c=(.24, .12, .07), r=.8), 'Plastic': dict(c=(.5, .48, .43), r=.55, dirt=.8), 'Dark': dict(c=(.025, .025, .028), r=.6),
    'Trim': dict(tex=('concrete_layers_02', 3.0), tint=(1.25, 1.18, 1.05), dirt=.5), 'Shutter': dict(c=(.34, .35, .36), r=.5, m=.5, dirt=.6),
    'ShopBase': dict(c=(.1, .1, .11), r=.4), 'Sign': dict(sign=1, e=1.15, r=.4), 'SignPale': dict(sign=1, e=.42, r=.4), 'SignOff': dict(sign=1, r=.5), 'Tag': dict(tag=1),
    'Shut': dict(c=(.12, .22, .17), r=.6, dirt=.4), 'Spandrel': dict(c=(.05, .06, .07), r=.25, m=.3)}


def bake(name, build, extra, storefront=False):
    if ONLY and not any(name.startswith(o) for o in ONLY): return
    if os.path.exists(os.path.join(OUT, f'{name}_light.png')) and not ONLY: return    # finished in an earlier run
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); W, H = TW, SH if storefront else TH; sc = bpy.context.scene
    M = Mesh(); build(M); me = bpy.data.meshes.new(name); me.from_pydata(M.v, [], M.f)
    uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', [c for t in M.uv for c in t])
    ca = me.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='CORNER'); ca.data.foreach_set('color', [c for t in M.col for c in t])
    specs = {**COMMON, **extra}
    for n in M.names: me.materials.append(material(n, specs[n], W, H))
    me.polygons.foreach_set('material_index', M.mat); me.update()
    for i in (-1, 0, 1):
        for j in ((0,) if storefront else (-1, 0, 1)):
            o = bpy.data.objects.new(f'{name}{i}{j}', me); o.location = (i * W, 0, j * H); sc.collection.objects.link(o)
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = max(W, H); cam = bpy.data.objects.new('c', cd)
    cam.location = (W / 2, -20, H / 2); cam.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'CYCLES'; pf = bpy.context.preferences.addons['cycles'].preferences
    try:
        pf.compute_device_type = 'OPTIX'; pf.get_devices()
        for d in pf.devices: d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e: print('GPU yok', e)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[1].default_value = 0
    r, c = sc.render, sc.cycles
    r.resolution_x = 1024; r.resolution_y = round(1024 * H / W); r.resolution_percentage = 100; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'
    c.max_bounces = 5; c.transparent_max_bounces = 8; c.sample_clamp_indirect = 4; c.filter_width = 1.2
    for p, spp in (('col', 16), ('nrm', 16), ('orm', 32), ('light', 96)):
        for u in MATS.values(): u(p)
        c.samples = spp; c.use_denoising = p in ('light', 'orm'); sc.view_settings.view_transform = 'Standard' if p in ('col', 'light') else 'Raw'
        r.filepath = os.path.join(OUT, f'{name}_{p}.png'); bpy.ops.render.render(write_still=True)
    print('PISTI', name, len(M.f), flush=True)


BRICK = dict(win=(1.35, 1.75, .8), deep=.2, mull=1, transom=.62, lintel=True, key=False, shutters=False, rail=False, ac=.2, dish=.12, band=False, cables=2)
FLAT = dict(win=(1.25, 1.65, .85), deep=.18, mull=1, lintel=True, key=False, shutters=True, rail=False, ac=.22, dish=.16, band=True, cables=3)
def home(kind, seed, **k): return lambda M: homes(M, random.Random(seed), dict(kind, **k))
def pane(c): return dict(c=c, r=.05, glass=1)


bake('brick_0', home(BRICK, 1), {'Wall': dict(tex=('red_brick_03', 1.6), tint=(1, .86, .8), dirt=.55)})
bake('brick_1', home(BRICK, 2, key=True, win=(1.2, 1.9, .7), rail=True), {'Wall': dict(tex=('red_brick_03', 1.6), tint=(.62, .52, .48), sat=.8, dirt=.7), 'Frame': dict(c=(.08, .1, .09), r=.5)})
bake('brick_2', home(BRICK, 3, win=(1.6, 1.6, .9), mull=2), {'Wall': dict(tex=('red_brick_03', 1.6), tint=(1.7, 1.75, 1.75), sat=.25, val=1.3, dirt=.75), 'Frame': dict(c=(.2, .09, .06), r=.5)})
bake('apartment_0', home(FLAT, 11), {'Wall': dict(tex=('painted_plaster_wall', 3.6), tint=(1.25, .86, .5), sat=.6, dirt=.6)})
bake('apartment_1', home(FLAT, 12, shutters=False, rail=True, win=(1.3, 2.0, .45)), {'Wall': dict(tex=('beige_wall_001', 3.0), tint=(1.0, .72, .62), dirt=.7), 'Frame': dict(c=(.75, .74, .7), r=.4)})
bake('apartment_2', home(FLAT, 13, win=(1.7, 1.5, .95), mull=2, shutters=False, ac=.4, band=False), {'Wall': dict(tex=('grey_plaster', 3.0), tint=(.86, .98, .98), dirt=.85)})
bake('office_0', lambda M: office(M, random.Random(21)), {'Wall': dict(tex=('concrete_layers_02', 3.6), tint=(1.05, 1.05, 1.02), dirt=.6), 'Frame': dict(c=(.07, .07, .075), r=.4, m=.5)})
bake('office_1', lambda M: office(M, random.Random(22)), {'Wall': dict(tex=('grey_plaster', 3.6), tint=(1.05, .92, .74), dirt=.7), 'Frame': dict(c=(.3, .24, .17), r=.4, m=.5)})
bake('office_2', lambda M: office(M, random.Random(23)), {'Wall': dict(tex=('concrete_layers_02', 3.6), tint=(.55, .6, .68), dirt=.7), 'Frame': dict(c=(.5, .5, .5), r=.35, m=.7)})
bake('glass_0', lambda M: curtain(M, random.Random(31)), {'Glass': pane((.035, .07, .1)), 'Frame': dict(c=(.3, .32, .34), r=.35, m=.8)})
bake('glass_1', lambda M: curtain(M, random.Random(32)), {'Glass': pane((.05, .055, .06)), 'Frame': dict(c=(.05, .05, .055), r=.4, m=.6), 'Spandrel': dict(c=(.09, .09, .1), r=.3, m=.4)})
bake('glass_2', lambda M: curtain(M, random.Random(33)), {'Glass': pane((.03, .085, .08)), 'Frame': dict(c=(.42, .36, .26), r=.35, m=.8)})
for i, n in enumerate(([(1, .05, .5), (.05, .6, 1)], [(.05, .75, 1), (.6, .1, 1)], [(1, .12, .1), (1, .45, .05)])):
    bake(f'neon_{i}', lambda M: curtain(M, random.Random(41 + i), n), {'Glass': pane((.03, .025, .05)), 'Frame': dict(c=(.04, .035, .055), r=.4, m=.6), 'Spandrel': dict(c=(.03, .025, .045), r=.3, m=.3)})
for i, (t, d) in enumerate((((.62, .72, .8), .8), ((.95, .72, .52), 1.0), ((.5, .62, .5), .9))):
    bake(f'warehouse_{i}', lambda M: warehouse(M, random.Random(51 + i)), {'Wall': dict(tex=('metal_plate', 2.7), tint=t, sat=.5, val=1.1, bump=.5, dirt=d, dirtc=(.32, .13, .05))})
# two shops per tile, minus = shutter down
for i, (a, tx) in enumerate((((12, 7), 'concrete_layers_02'), ((1, -11), 'grey_plaster'), ((4, 5), 'red_brick_03'), ((6, 3), 'grey_plaster'), ((-9, 0), 'concrete_layers_02'), ((10, 13), 'red_brick_03'))):
    bake(f'storefront_{i}', lambda M: shops(M, random.Random(61 + i * 7), a), {'Wall': dict(tex=(tx, 1.6 if 'brick' in tx else 3.0), dirt=.7), 'Frame': dict(c=(.07, .07, .075), r=.4, m=.5)}, True)
print('TAMAM')
