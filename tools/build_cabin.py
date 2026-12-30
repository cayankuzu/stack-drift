"""The inside of the player's car for the cockpit camera -> public/assets/models/cabin.glb

  blender -b --factory-startup -P tools/build_cabin.py -- <out.glb> <generic-hand/left.glb> [preview.png]

Metres; the origin is the driver's eye, +X ahead, +Y left, +Z up. The driver sits on the left, the middle of the car is y = -0.34.
One vertex carries everything the game needs: colour with the shading of the corners baked in, UV0 = roughness / metalness,
UV1 = own light / light it receives from the instruments (baked with its shadows).
"""
import bpy, bmesh, math, random, sys
from mathutils import Matrix as M, Vector as V, noise
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]
MID = -.34
bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene

# colour (linear), roughness, metalness, own light
SKIN = {
    'dash': ((.030, .028, .027), .66, 0, 0), 'soft': ((.050, .044, .040), .72, 0, 0), 'plastic': ((.020, .021, .023), .5, 0, 0),
    'gloss': ((.012, .012, .014), .16, 0, 0), 'chrome': ((.52, .53, .55), .22, 1, 0), 'steel': ((.20, .21, .22), .4, 1, 0),
    'cloth': ((.105, .098, .088), .95, 0, 0), 'rubber': ((.012, .012, .012), .85, 0, 0), 'stitch': ((.34, .030, .022), .8, 0, 0),
    'rim': ((.028, .021, .017), .44, 0, 0), 'hole': ((.003, .003, .003), .9, 0, 0), 'bone': ((.46, .40, .29), .6, 0, 0),
    'lcd': ((.05, .55, .22), .3, 0, .55), 'amber': ((1.0, .30, .03), .3, 0, .7), 'red': ((.9, .03, .02), .3, 0, .6), 'tape': ((.20, .20, .19), .55, 0, 0),
    'glove': ((.052, .030, .019), .50, 0, 0), 'sleeve': ((.060, .058, .050), .92, 0, 0), 'paper': ((.42, .38, .28), .9, 0, 0),
}
NAMES = list(SKIN)
GAUGE = V((.655, 0, -.262))                                   # where the light of the instruments comes from
WHEEL_AT, WHEEL_TILT, R, TUBE = V((.50, 0, -.318)), math.radians(24), .182, .0155


class Part:
    def __init__(s): s.bm = bmesh.new()

    def paint(s, verts, k, smooth=True):
        for f in {f for v in verts for f in v.link_faces}: f.material_index = NAMES.index(k); f.smooth = smooth

    def box(s, at, size, k, bevel=.004, turn=(0, 0, 0), seg=2):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1, matrix=M.Diagonal((*size, 1)))
        if bevel: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bevel, min(size) * .45), segments=seg, profile=.5, affect='EDGES')
        b.transform(M.Translation(at) @ M.Rotation(turn[2], 4, 'Z') @ M.Rotation(turn[1], 4, 'Y') @ M.Rotation(turn[0], 4, 'X')); s.take(b, k)

    def take(s, b, k):
        for f in b.faces: f.material_index = NAMES.index(k); f.smooth = True
        me = bpy.data.meshes.new('t'); b.to_mesh(me); b.free(); s.bm.from_mesh(me); bpy.data.meshes.remove(me)

    def tube(s, pts, r, k, n=10, closed=False):
        """r may be one number or one per point."""
        P = [V(p) for p in pts]; L = len(P); rr = r if isinstance(r, (list, tuple)) else [r] * L; rings = []; up = None
        for i, p in enumerate(P):
            a = P[(i + 1) % L] if closed or i + 1 < L else p; b = P[i - 1] if closed or i else p; d = (a - b).normalized()
            if up is None: up = d.cross(V((0, 0, 1)) if abs(d.z) < .9 else V((1, 0, 0))).normalized()
            up = (up - d * up.dot(d)).normalized(); w = d.cross(up)
            rings.append([s.bm.verts.new(p + (up * math.cos(2 * math.pi * j / n) + w * math.sin(2 * math.pi * j / n)) * rr[i]) for j in range(n)])
        for i in range(L if closed else L - 1):
            A, B = rings[i], rings[(i + 1) % L]
            for j in range(n): f = s.bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j])); f.material_index = NAMES.index(k); f.smooth = True
        if not closed:
            for ring in (rings[0], rings[-1]): s.bm.faces.new(ring).material_index = NAMES.index(k)

    def disc(s, at, r, depth, k, axis=(-1, 0, 0), r2=None, n=28):
        m = M.Translation(at) @ V((0, 0, 1)).rotation_difference(V(axis)).to_matrix().to_4x4()
        q = bmesh.ops.create_cone(s.bm, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=depth, cap_ends=True, matrix=m); s.paint(q['verts'], k)

    def sweep(s, profile, ys, k, shift=lambda y: (0, 0)):
        """A profile of (x, z) points drawn along y."""
        rows = []
        for y in ys: dx, dz = shift(y); rows.append([s.bm.verts.new((x + dx, y, z + dz)) for x, z in profile])
        for A, B in zip(rows, rows[1:]):
            for j in range(len(profile) - 1): f = s.bm.faces.new((A[j], A[j + 1], B[j + 1], B[j])); f.material_index = NAMES.index(k); f.smooth = True


def smooth_line(pts, n=6):
    """Catmull-Rom through the points."""
    P = [V(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        for k in range(n):
            t = k / n; a, b, c, d = P[i - 1:i + 3]
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def spread(a, b, n): return [a + (b - a) * i / n for i in range(n + 1)]


# ------------------------------------------------------------------ dashboard, doors, centre stack
cabin = Part()
top = [(p.x, p.y) for p in smooth_line([V((1.12, -.335, 0)), V((.95, -.300, 0)), V((.78, -.288, 0)), V((.675, -.296, 0)), V((.640, -.318, 0)), V((.650, -.350, 0)), V((.688, -.372, 0))], 5)]
low = [(p.x, p.y) for p in smooth_line([V((.688, -.372, 0)), V((.660, -.40, 0)), V((.640, -.47, 0)), V((.655, -.56, 0)), V((.74, -.72, 0))], 5)]
crown = lambda y: (.028 * ((y - MID) / .84) ** 2 * -1, -.018 * ((y - MID) / .84) ** 2)
ys = spread(.54, -1.22, 44)
cabin.sweep(top, ys, 'dash', crown); cabin.sweep(low, ys, 'soft', crown)
cabin.tube([(.668 + crown(y)[0], y, -.3745 + crown(y)[1]) for y in spread(-.22, -1.18, 30)], .004, 'steel', 8)                    # trim line on the passenger side
for y in spread(.52, -1.2, 108):                                                                                                  # seam along the edge of the dash
    if abs(y) > .2: dx, dz = crown(y); cabin.box((.6385 + dx, y, -.3125 + dz), (.0022, .0085, .0022), 'stitch', 0)
# Binnacle: a hood over the instruments, open towards the driver
for x0, x1, grow, k in ((.555, .80, 0, 'dash'), (.560, .74, -.012, 'hole')):
    rows = []
    for i in range(9):
        t = i / 8; x = x0 + (x1 - x0) * t; w = (.205 + grow) * (1 - .10 * t * t); h = (.124 + grow) * (1 - .55 * max(0, t - .45) ** 1.3)
        rows.append([cabin.bm.verts.new((x + .035 * (1 - math.sin(a)) * (1 - t), math.copysign(abs(math.cos(a)) ** .55, math.cos(a)) * w, -.310 + abs(math.sin(a)) ** .62 * h)) for a in (math.pi * j / 26 for j in range(27))])
    for A, B in zip(rows, rows[1:]):
        for j in range(26):
            q = (A[j], A[j + 1], B[j + 1], B[j]); f = cabin.bm.faces.new(q if k == 'dash' else q[::-1]); f.material_index = NAMES.index(k); f.smooth = True
    if k == 'dash': lip = [v.co.copy() for v in rows[0]]
cabin.tube(lip, .0075, 'soft', 8)
cabin.box((.692, 0, -.262), (.012, .368, .086), 'hole', .002)
for sd in (-1, 1):                                                                                                                # stalks behind the wheel
    cabin.tube([(.60, sd * .03, -.33), (.575, sd * .10, -.315), (.565, sd * .165, -.298)], [.008, .0065, .0085], 'plastic', 8)
cabin.tube([(.50, 0, -.318), (.72, 0, -.42)], .034, 'plastic', 16)
# Centre stack: round vents, an old radio, switches, a hazard button
for y in (MID + .085, MID - .085, .40, -1.06):
    c = V((.640 + crown(y)[0], y, -.415)); cabin.disc(c, .040, .02, 'plastic'); cabin.disc(c + V((-.010, 0, 0)), .040, .006, 'steel', r2=.036); cabin.disc(c + V((-.0125, 0, 0)), .034, .004, 'hole')
    for k in range(-2, 3): cabin.box(c + V((-.013, 0, k * .012)), (.010, .062 * math.sqrt(max(.1, 1 - (k * .32) ** 2)), .0022), 'plastic', .0008, (0, .5, 0))
    cabin.disc(c + V((-.016, 0, 0)), .007, .006, 'chrome', n=12)
cabin.box((.640, MID, -.52), (.05, .22, .125), 'plastic', .008)
cabin.box((.613, MID, -.490), (.008, .188, .050), 'gloss', .003); cabin.box((.6085, MID + .012, -.488), (.002, .094, .021), 'lcd', 0)
for sd in (-1, 1): cabin.disc((.605, MID + sd * .077, -.490), .0135, .018, 'chrome', n=20); cabin.disc((.5955, MID + sd * .077, -.490), .0105, .002, 'rubber', n=20)
for k in range(5): cabin.box((.609, MID - .034 + k * .021, -.508), (.005, .015, .006), 'plastic', .001)
for k in range(6): cabin.box((.612, MID - .075 + k * .030, -.545), (.012, .023, .015), 'plastic', .002, (0, .12, 0)); cabin.box((.6055, MID - .075 + k * .030, -.541), (.001, .006, .0014), 'amber' if k % 3 else 'lcd', 0)
cabin.box((.634, MID, -.404), (.014, .026, .022), 'plastic', .003); cabin.box((.6265, MID, -.404), (.002, .013, .010), 'red', 0)
# Passenger side: glove box, a grab handle, tape over a crack, an old parking ticket and a cigarette packet
cabin.box((.655, -.84, -.505), (.012, .44, .145), 'soft', .006, (0, .05, 0)); cabin.box((.645, -.84, -.448), (.008, .07, .016), 'steel', .003)
cabin.tube([(.665, -.68, -.40), (.635, -.70, -.398), (.632, -.98, -.398), (.665, -1.0, -.40)], .0085, 'rubber', 8)
cabin.box((.80, -.62, -.2885), (.036, .20, .0016), 'tape', 0, (0, 0, .35)); cabin.box((.84, -.70, -.2880), (.030, .13, .0016), 'tape', 0, (0, 0, -.6))
cabin.box((.93, -.20, -.2945), (.11, .075, .0012), 'paper', 0, (0, 0, .25)); cabin.box((.80, -.98, -.279), (.055, .086, .022), 'paper', .001, (0, 0, .5)); cabin.box((.80, -.98, -.2675), (.056, .087, .003), 'red', 0, (0, 0, .5))
# Doors with window sill, handle and speaker
for y, sd in ((.545, 1), (-1.225, -1)):
    for (z0, z1, k, out) in ((-.80, -.40, 'soft', .02), (-.40, -.315, 'dash', 0)): cabin.box((.32, y + sd * out, (z0 + z1) / 2), (1.5, .05, z1 - z0), k, .016)
    cabin.box((.32, y - sd * .008, -.312), (1.5, .062, .022), 'plastic', .010); cabin.box((.30, y - sd * .045, -.50), (.42, .05, .035), 'dash', .014)
    cabin.tube([(.50, y - sd * .030, -.42), (.47, y - sd * .055, -.418), (.36, y - sd * .055, -.418), (.33, y - sd * .030, -.42)], .007, 'chrome', 8)

# ------------------------------------------------------------------ pillars, roof, visors, mirror housing
frame = Part()
for y0, y1, sd in ((.515, .455, 1), (-1.195, -1.135, -1)):
    line = smooth_line([V((1.12, y0 + sd * .02, -.34)), V((.86, y0, -.10)), V((.60, (y0 + y1) / 2, .13)), V((.42, y1, .255)), V((.20, y1 + sd * .02, .315))], 7)
    frame.tube(line, [.030 + .006 * i / len(line) for i in range(len(line))], 'cloth', 14)
    frame.tube([(p.x, p.y - sd * .012, p.z - .026) for p in line], .008, 'rubber', 8)                                              # the seal along the glass
    frame.tube([(.42, y1 + sd * .01, .262), (.0, y1 + sd * .03, .30), (-.7, y1 + sd * .03, .30)], .034, 'cloth', 12)
    frame.tube([(-.16, y1 + sd * .02, .30), (-.22, y1 + sd * .06, -.1), (-.26, y1 + sd * .09, -.6)], .05, 'cloth', 12)
roof = [(p.x, p.y) for p in smooth_line([V((.455, .235, 0)), V((.40, .262, 0)), V((.25, .300, 0)), V((0, .325, 0)), V((-.7, .33, 0))], 5)]
frame.sweep(roof[::-1], spread(.50, -1.18, 24), 'cloth', lambda y: (.055 * (1 - ((y - MID) / .84) ** 2), .030 * (1 - ((y - MID) / .84) ** 2)))
frame.tube([(.470 + .055 * (1 - ((y - MID) / .84) ** 2), y, .238 + .030 * (1 - ((y - MID) / .84) ** 2)) for y in spread(.47, -1.15, 26)], .016, 'cloth', 10)
for y in (.05, -.73): frame.box((.40, y, .262), (.13, .36, .016), 'soft', .007, (0, .30, 0)); frame.box((.40, y + .10, .2515), (.10, .05, .002), 'paper', 0, (0, .30, .1))
frame.disc((.46, MID, .243), .016, .02, 'plastic', (0, 0, -1)); frame.tube([(.46, MID, .24), (.448, MID, .205), (.438, MID, .185)], .007, 'plastic', 8)
frame.box((.432, MID, .165), (.026, .262, .070), 'plastic', .012, (0, -.14, .20), 3)
# Wipers resting on the glass
wiper = Part(); wiper.tube([(0, 0, 0), (-.03, .22, .022), (-.05, .44, .040)], [.007, .005, .004], 'rubber', 6); wiper.tube([(-.052, .10, .026), (-.075, .62, .050)], .0045, 'rubber', 6)

# ------------------------------------------------------------------ steering wheel, in its own space: axis X (towards the car's nose), rim in Y/Z
wheel = Part()
rim = [V((0, math.cos(a) * R, math.sin(a) * R)) for a in (2 * math.pi * i / 72 for i in range(72))]
grip = [TUBE * (1 + .16 * max(0, math.cos(2 * (2 * math.pi * i / 72))) ** 2 + .025 * math.sin(i * 2.4)) for i in range(72)]
wheel.tube(rim, grip, 'rim', 14, True)
for i in range(180):                                                                                                              # seam on the inside of the rim
    a = 2 * math.pi * i / 180
    if i % 2: wheel.box((-.004, math.cos(a) * (R - TUBE * 1.02), math.sin(a) * (R - TUBE * 1.02)), (.0028, .0030, .0014), 'stitch', 0, (a, 0, 0))
for a, w in ((0, .030), (math.pi, .030), (-math.pi / 2, .034)):
    d = V((0, math.cos(a), math.sin(a))); side = V((0, -math.sin(a), math.cos(a))); rows = []
    for t in spread(.03, R - .010, 7): e = .5 + .5 * abs(2 * (t / R) - 1); rows.append([wheel.bm.verts.new(V((.022 * (1 - t / R) + dx, 0, 0)) + d * t + side * (sy * w * e)) for dx, sy in ((-.004, -.5), (-.007, 0), (-.004, .5), (.004, .5), (.004, -.5))])
    for A, B in zip(rows, rows[1:]):
        for j in range(5): f = wheel.bm.faces.new((A[j], A[(j + 1) % 5], B[(j + 1) % 5], B[j])); f.material_index = NAMES.index('steel'); f.smooth = True
    for t in (.075, .105, .135): wheel.disc(d * t + V((.022 * (1 - t / R) - .0068, 0, 0)), .0068, .0022, 'hole', n=14)
wheel.disc((.014, 0, 0), .050, .030, 'plastic', r2=.044, n=36); wheel.disc((-.002, 0, 0), .044, .005, 'chrome', r2=.041, n=36); wheel.disc((-.0045, 0, 0), .0385, .004, 'gloss', n=36)
q = bmesh.ops.create_uvsphere(wheel.bm, u_segments=18, v_segments=12, radius=1, matrix=M.Translation((-.0065, 0, .006)) @ M.Diagonal((.0085, .0185, .0185, 1))); wheel.paint(q['verts'], 'bone')      # the skull on the horn
wheel.box((-.0095, 0, -.0145), (.009, .017, .016), 'bone', .003)
for sd in (-1, 1): wheel.disc((-.0135, sd * .0076, .0045), .0052, .005, 'hole', n=12)
wheel.disc((-.0148, 0, -.0045), .0024, .004, 'hole', n=3)
for k in range(5): wheel.box((-.0143, -.0058 + k * .0029, -.0150), (.0012, .0007, .011), 'hole', 0)

# ------------------------------------------------------------------ hands
def hand(path):
    """The left hand of the WebXR input profiles (MIT, (c) 2019 Amazon) closed round the rim, as a leather glove in the wheel's space.

    In the file the fingers point to -Z, the thumb to +Y and the palm to +X. Every finger closes joint by joint until it touches the rim.
    """
    had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in had]
    rig = next(o for o in new if o.type == 'ARMATURE'); skin = next(o for o in new if o.type == 'MESH' and o.vertex_groups)
    J = {b.name: rig.matrix_world @ b.head_local for b in rig.data.bones}; C = V((.0005, 0, -.031)); turns = {'wrist': M()}
    for finger, thick in (('index', .0088), ('middle', .0090), ('ring', .0086), ('pinky', .0078)):
        names = [f'{finger}-finger-' + k for k in ('phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip')]; t = M(); turns[f'{finger}-finger-metacarpal'] = M()
        for a, b, most in zip(names, names[1:], (74, 98, 62)):
            best = None
            for deg in range(0, most + 1, 2):
                m = t @ M.Translation(J[a]) @ M.Rotation(-math.radians(deg), 4, 'Y') @ M.Translation(-J[a]); p, q = m @ J[a], m @ J[b]
                near = min(math.hypot(r.x - C.x, r.z - C.z) for r in (p.lerp(q, k / 10) for k in range(2, 11)))
                if near >= TUBE * 1.12 + thick or best is None: best = m
            t = best; turns[a] = t
        turns[names[-1]] = t
    # The thumb lies along the rim on the driver's side
    t = M(); T = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip']; turns[T[0]] = M.Translation(J[T[0]]) @ M.Rotation(math.radians(10), 4, 'X') @ M.Translation(-J[T[0]]); t = turns[T[0]]
    for a, b, aim in zip(T[1:], T[2:], ((.66, .75, .04), (.72, .42, -.55))):
        d = (t.to_3x3() @ (J[b] - J[a])).normalized(); m = d.rotation_difference(V(aim).normalized()).to_matrix().to_4x4(); at = t @ J[a]; t = M.Translation(at) @ m @ M.Translation(-at) @ t; turns[a] = t
    turns[T[-1]] = t
    b = bmesh.new(); b.from_mesh(skin.data); b.transform(skin.matrix_world); lay = b.verts.layers.deform.active; nm = {g.index: g.name for g in skin.vertex_groups}; b.normal_update()
    for v in b.verts:
        v.co += v.normal * .0011; w = [(turns.get(nm[k], M()), x) for k, x in v[lay].items() if x > 0]; tot = sum(x for _, x in w) or 1
        v.co = sum(((m @ v.co) * (x / tot) for m, x in w), V())
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=.00005); bmesh.ops.subdivide_edges(b, edges=b.edges[:], cuts=1, use_grid_fill=True, smooth=.6)
    basis = M(((0, 0, -1, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))                                                             # -Z ahead, +X to the right, +Y up
    place = M.Rotation(GRIP, 4, 'X') @ M.Translation((0, R, 0)) @ M.Rotation(-math.radians(42), 4, 'Z') @ M.Rotation(-math.radians(13), 4, 'Y') @ basis @ M.Translation(-V((C.x, -.010, C.z)))
    b.transform(place); b.normal_update()
    for o in new: bpy.data.objects.remove(o)
    me = bpy.data.meshes.new('el'); b.to_mesh(me); b.free(); return me, place @ V((-.031, -.006, .060)), place @ V((-.028, -.006, .160))


GRIP = math.radians(20)
me, WRIST, ELBOW = hand(ARGS[1])
print('EL', len(me.polygons), WRIST)
for sd in (1, -1):
    b = bmesh.new(); b.from_mesh(me)
    if sd < 0: b.transform(M.Diagonal((1, -1, 1, 1))); bmesh.ops.reverse_faces(b, faces=b.faces[:])
    wheel.take(b, 'glove')
# Forearm along +X from the wrist, so that the game can point it at the elbow: an old army jacket, creased at the cuff
arm = Part(); L = .36; N = 46
def crease(i, a): x = i / N; return 1 + (.16 * (1 - x) + .05) * noise.noise(V((x * 13, math.cos(a) * 1.1, math.sin(a) * 1.1))) + .05 * noise.noise(V((x * 34, math.cos(a) * 2.6, math.sin(a) * 2.6)))
rings = []
for i in range(N + 1):
    x = -.004 + L * i / N; r = .0375 + .017 * (i / N) + (.0025 if i < 4 else 0) - (.004 if i == 0 else 0)
    rings.append([arm.bm.verts.new((x, math.cos(a) * r * 1.06 * crease(i, a), math.sin(a) * r * .94 * crease(i, a))) for a in (2 * math.pi * k / 26 for k in range(26))])
for A, B in zip(rings, rings[1:]):
    for k in range(26): f = arm.bm.faces.new((A[k], A[(k + 1) % 26], B[(k + 1) % 26], B[k])); f.material_index = NAMES.index('sleeve'); f.smooth = True
bmesh.ops.recalc_face_normals(arm.bm, faces=arm.bm.faces)

# ------------------------------------------------------------------ what hangs from the mirror: a small skull on a bead chain
charm = Part()
for k in range(11): q = bmesh.ops.create_uvsphere(charm.bm, u_segments=8, v_segments=6, radius=.0034, matrix=M.Translation((0, 0, -.004 - k * .0072))); charm.paint(q['verts'], 'steel')
q = bmesh.ops.create_uvsphere(charm.bm, u_segments=18, v_segments=14, radius=1, matrix=M.Translation((0, 0, -.098)) @ M.Diagonal((.0165, .0145, .0155, 1))); charm.paint(q['verts'], 'bone'); charm.box((-.006, 0, -.114), (.014, .016, .013), 'bone', .004)
for sd in (-1, 1): charm.disc((-.0145, sd * .0060, -.099), .0044, .006, 'hole', n=12)
for k in range(5): charm.box((-.0132, -.0052 + k * .0026, -.1145), (.001, .0007, .009), 'hole', 0)

# ------------------------------------------------------------------ shading of the corners and the light of the instruments
PARTS = {'cabin': (cabin, M()), 'frame': (frame, M()), 'wheel': (wheel, M.Translation(WHEEL_AT) @ M.Rotation(WHEEL_TILT, 4, 'Y')), 'arm': (arm, None), 'charm': (charm, M.Translation((.438, MID, .128))), 'wiper': (wiper, None)}
allbm = bmesh.new()
for n, (p, m) in PARTS.items():
    for _ in range(3):
        long = [e for e in p.bm.edges if e.calc_length() > .055]
        if not long or n in ('wiper',): break
        bmesh.ops.subdivide_edges(p.bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(p.bm, faces=p.bm.faces[:])
    p.bm.normal_update()
    if m is not None: t = p.bm.copy(); t.transform(m); q = bpy.data.meshes.new('a'); t.to_mesh(q); t.free(); allbm.from_mesh(q)
tree = BVHTree.FromBMesh(allbm)
rnd = random.Random(3); RAYS = []
while len(RAYS) < 40:
    d = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
    if .1 < d.length < 1: RAYS.append(d.normalized())


def finish(name, p, m):
    own = tree if m is not None else BVHTree.FromBMesh(p.bm); m = m or M(); turn = m.to_3x3(); data = {}
    for v in p.bm.verts:
        c = m @ v.co; n = (turn @ v.normal).normalized(); hit = tot = 0
        for d in RAYS:
            w = d.dot(n)
            if w < .08: continue
            tot += w; h = own.ray_cast(c + n * .0015, d, .22)
            if h[0] is not None: hit += w * (1 - (h[3] / .22) ** 1.5 * .8)
        ao = 1 - hit / max(tot, 1e-6); to = GAUGE + V((-.03, 0, 0)) - c; r = to.length; lit = 0
        if n.dot(to) > 0 and name != 'arm' and own.ray_cast(c + n * .002, to.normalized(), r - .02)[0] is None: lit = n.dot(to) / r / (1 + (r / .16) ** 2)
        data[v.index] = (max(.10, ao ** 1.25), min(1, lit * 1.6), c)
    me = bpy.data.meshes.new(name); p.bm.to_mesh(me); col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); uv = me.uv_layers.new(name='UVMap'); uv2 = me.uv_layers.new(name='UV2')
    for f in me.polygons:
        k = NAMES[f.material_index]; base, rough, metal, glow = SKIN[k]
        for li in f.loop_indices:
            ao, lit, c = data[me.loops[li].vertex_index]; co = me.vertices[me.loops[li].vertex_index].co; w = V(co) * 9; g = noise.noise(w * 3) * .5 + noise.noise(w * 11) * .3; rgb = [max(0, x * (1 + g * .55)) for x in base]; ro = rough + g * .10
            if k in ('glove', 'sleeve', 'rim'):                                                                                    # old blood, thickest where the hands work
                s = noise.noise(V(co) * 34 + V((3, 1, 7))) + .5 * noise.noise(V(co) * 90); stain = max(0, min(1, (s - (.10 if k == 'glove' else .34)) * 4)); rgb = [a + (b - a) * stain * .85 for a, b in zip(rgb, (.105, .006, .004))]; ro += (.24 - ro) * stain * .7
            if k == 'glove':                                                                                                       # creases and seams of the leather
                rgb = [x * (.82 + .30 * abs(noise.noise(V(co) * 160))) for x in rgb]
            if k in ('dash', 'soft', 'cloth', 'plastic'):                                                                          # dust and grease
                s = max(0, noise.noise(V(co) * 7 + V((9, 2, 4))) - .1); rgb = [a + b * s * .10 for a, b in zip(rgb, (.30, .26, .20))]; ro += s * .12
            col.data[li].color = (*[x * (ao if not glow else 1) for x in rgb], 1); uv.data[li].uv = (max(.04, min(1, ro)), 1 - metal); uv2.data[li].uv = (glow, 1 - lit)
    mat = bpy.data.materials.get('cabin') or bpy.data.materials.new('cabin'); me.materials.clear(); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); SCENE.collection.objects.link(o); print('PARCA', name, len(me.polygons), flush=True); return o


OBJ = {n: finish(n, p, m) for n, (p, m) in PARTS.items()}


def sheet(name, rows):
    """A grid of points with plain 0-1 UVs, for the glass and the pictures drawn by the game."""
    me = bpy.data.meshes.new(name); h, w = len(rows), len(rows[0]); me.from_pydata([p for r in rows for p in r], [], [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(h - 1) for j in range(w - 1)])
    uv = me.uv_layers.new(name='UVMap')
    for lp in me.loops: uv.data[lp.index].uv = ((lp.vertex_index % w) / (w - 1), (lp.vertex_index // w) / (h - 1))
    me.update(); o = bpy.data.objects.new(name, me); SCENE.collection.objects.link(o)
    for q in me.polygons: q.use_smooth = True
    return o


# Seen from the driver: u runs from left (+Y) to right, v from bottom to top
sheet('gauge', [[(.680 - .018 * v, .148 - .296 * u, -.2935 + .0860 * v) for u in (0, 1)] for v in (0, 1)])
sheet('mirror', [[V((.4170, MID, .165)) + M.Rotation(.20, 3, 'Z') @ (M.Rotation(-.14, 3, 'Y') @ V((0, .122 - .244 * u, -.028 + .056 * v))) for u in (0, 1)] for v in (0, 1)])
sheet('glass', [[(1.10 - .66 * v + .05 * (1 - (2 * u - 1) ** 2), (.52 - 1.72 * u) * (1 - v) + (.45 - 1.58 * u) * v, -.325 + .59 * v + .025 * (1 - (2 * u - 1) ** 2)) for u in spread(0, 1, 12)] for v in spread(0, 1, 6)])
OBJ['wheel'].location = WHEEL_AT; OBJ['wheel'].rotation_euler = (0, WHEEL_TILT, 0); OBJ['charm'].location = (.438, MID, .128); OBJ['arm']['wrist'] = [float(x) for x in WRIST]
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_extras=True, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='PLACEHOLDER', export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12)
import os
print('CIKTI', os.path.getsize(OUT) // 1024, 'KB')

if len(ARGS) > 2:
    OBJ['wiper'].hide_render = True; w = OBJ['wheel'].matrix_basis @ WRIST; OBJ['arm'].matrix_world = M.Translation(w) @ V((1, 0, 0)).rotation_difference(V((0, .33, -.52)) - w).to_matrix().to_4x4()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); SCENE.collection.objects.link(cam); SCENE.camera = cam; cam.data.clip_start = .02; cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(72); cam.rotation_euler = (math.radians(86), 0, math.radians(-90))
    SCENE.render.engine = 'BLENDER_WORKBENCH'; s = SCENE.display.shading; s.light = 'STUDIO'; s.color_type = 'VERTEX'; s.show_cavity = True
    SCENE.render.resolution_x, SCENE.render.resolution_y = 1280, 720; SCENE.render.film_transparent = False; SCENE.view_settings.exposure = 2.2; SCENE.view_settings.view_transform = 'Standard'; SCENE.render.filepath = ARGS[2]; bpy.ops.render.render(write_still=True)
    cam.data.angle = math.radians(24); cam.rotation_euler = (math.radians(70), 0, math.radians(-90 + 20)); SCENE.render.filepath = ARGS[2].replace('.png', '_el.png'); bpy.ops.render.render(write_still=True)
