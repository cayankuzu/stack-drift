"""Blender: street trees. blender -b --factory-startup -P tools/build_trees.py -- <out dir>
Leaves are modelled, gathered into sprigs and photographed once into trees.webp (sprig A, sprig B, cypress sprig, bark);
the trees then carry a few hundred of those sprigs on real branches. Normals point out of the crown, so it shades as one round
mass, and the inside of the crown is darker (vertex colour). Metres, z up; three broadleaf trees and two cypresses."""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, Quaternion
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; R = random.Random(11)


def link(name, me): o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o


def flat(name, rgb, rough=.6, translucent=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = .25; return m


# ---------------------------------------------------------------- 1. photograph the sprigs
greens = [flat(f'g{i}', c) for i, c in enumerate(((.055, .105, .028), (.075, .13, .035), (.04, .085, .028), (.10, .145, .04), (.13, .12, .035)))]; twig = flat('twig', (.07, .05, .035)); needles = [flat(f'n{i}', c) for i, c in enumerate(((.03, .07, .035), (.04, .088, .042), (.022, .055, .03)))]


def leaf(bm, at, d, up, L, W, mat):
    """A folded, pointed leaf."""
    d = d.normalized(); s = d.cross(up).normalized(); u = s.cross(d); rows = [(0, .05), (.18, .62), (.42, 1.0), (.7, .72), (.9, .28), (1, 0)]; prev = None
    for t, w in rows:
        c = at + d * (t * L) - u * (.22 * L * t * t); v = [bm.verts.new(c + s * (k * w * W / 2) + u * (abs(k) * w * W * .16)) for k in (-1, 0, 1)]
        if prev:
            for i in (0, 1): bm.faces.new((prev[i], prev[i + 1], v[i + 1], v[i])).material_index = mat
        prev = v


def stick(bm, a, b, r, mat):
    d = (b - a).normalized(); s = d.orthogonal().normalized(); t = d.cross(s); q = [[bm.verts.new(p + (s * math.cos(k * math.pi / 2) + t * math.sin(k * math.pi / 2)) * w) for k in range(4)] for p, w in ((a, r), (b, r * .5))]
    for k in range(4): bm.faces.new((q[0][k], q[0][(k + 1) % 4], q[1][(k + 1) % 4], q[1][k])).material_index = mat


def sprig(cx, cy, seed, n):
    """Twigs out of the middle of the picture with leaves along them, seen from +Z."""
    r = random.Random(seed); bm = bmesh.new(); o = Vector((cx, cy, 0))
    for k in range(n):
        a = 2 * math.pi * k / n + r.uniform(-.25, .25); e = o + Vector((math.cos(a), math.sin(a), r.uniform(-.3, .35))) * r.uniform(.24, .38); stick(bm, o, e, .006, 5)
        for j in range(9):
            t = r.uniform(.15, 1.05); p = o + (e - o) * t; da = a + r.uniform(-1.3, 1.3); d = Vector((math.cos(da), math.sin(da), r.uniform(-.35, .5))); L = r.uniform(.10, .155)
            if (Vector((p.x, p.y, 0)) + Vector((d.x, d.y, 0)).normalized() * L - o).length > .485: continue
            leaf(bm, p, d, Vector((r.uniform(-.5, .5), r.uniform(-.5, .5), 1)).normalized(), L, L * .62, r.choice((0, 0, 1, 1, 2, 2, 3, 4)))
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free()
    for m in greens + [twig]: me.materials.append(m)
    link('s', me)


def cypress(cx, cy):
    r = random.Random(5); bm = bmesh.new(); base = Vector((cx, cy - .47, 0))
    for k in range(34):
        x = r.uniform(-1, 1); a = base + Vector((x * .08, r.uniform(0, .45), r.uniform(-.05, .1))); d = Vector((x * .42, 1, r.uniform(-.1, .2))).normalized(); L = min(r.uniform(.25, .46), cy + .48 - a.y); stick(bm, a, a + d * L, .004, 3)
        for j in range(26):
            t = j / 26; p = a + d * (L * t); sd = 1 if j % 2 else -1; e = (d + Vector((sd * r.uniform(.5, .9), r.uniform(-.1, .2), r.uniform(-.3, .4)))).normalized(); q = p + e * r.uniform(.03, .065)
            if abs(q.x - cx) < .47 and q.y < cy + .485: stick(bm, p, q, .0085, r.choice((0, 1, 2)))
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free()
    for m in needles + [twig]: me.materials.append(m)
    link('c', me)


sprig(.5, 1.5, 1, 13); sprig(1.5, 1.5, 2, 15); cypress(.5, .5)
bpy.ops.mesh.primitive_plane_add(size=1, location=(1.5, .5, -.4)); pl = bpy.context.object; m = flat('bark', (.1, .08, .06), .9); nt = m.node_tree; pl.data.materials.append(m)      # plane-tree bark: grey-brown plates
co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 2.6, 1); vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.feature = 'DISTANCE_TO_EDGE'; no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 7; no.inputs['Detail'].default_value = 8
ra = nt.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].color = (.03, .024, .02, 1); ra.color_ramp.elements[1].color = (.17, .145, .115, 1); ra.color_ramp.elements[1].position = .16; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .8
L = nt.links.new; L(co.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], vo.inputs['Vector']); L(vo.outputs['Distance'], ra.inputs[0]); L(co.outputs['Object'], no.inputs['Vector']); L(ra.outputs[0], mx.inputs[6]); L(no.outputs[0], mx.inputs[7]); L(mx.outputs[2], nt.nodes['Principled BSDF'].inputs['Base Color'])
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2; cam.location = (1, 1, 5)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.6; sun.data.angle = .6; sun.rotation_euler = (.5, .3, 0); sc.collection.objects.link(sun)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
r = sc.render; r.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; r.film_transparent = True; r.resolution_x = r.resolution_y = 1024; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'
try:
    pf = bpy.context.preferences.addons['cycles'].preferences; pf.compute_device_type = 'OPTIX'; pf.get_devices()
    for d in pf.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
except Exception as e: print('GPU yok', e)
r.filepath = os.path.join(OUT, 'trees.png'); bpy.ops.render.render(write_still=True); print('RESIM', flush=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)

# ---------------------------------------------------------------- 2. the trees
CELL = {'a': (0, .5), 'b': (.5, .5), 'c': (0, 0), 'bark': (.5, 0)}; card = bpy.data.materials.new('tree')


class Tree:
    def __init__(s, name): s.name = name; s.v, s.f, s.uv, s.n, s.c = [], [], [], [], []

    def tube(s, pts, seg=7):
        """A branch along points (position, radius) with bark."""
        rings = []; length = 0
        for i, (p, rad) in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)][0] - pts[max(i - 1, 0)][0]).normalized(); x = d.orthogonal().normalized() if i == 0 else (x - d * x.dot(d)).normalized(); y = d.cross(x); length += (p - pts[i - 1][0]).length if i else 0
            rings.append([(p + (x * math.cos(a) + y * math.sin(a)) * rad, x * math.cos(a) + y * math.sin(a), k / seg, length) for k in range(seg + 1) for a in (2 * math.pi * k / seg,)])
        for A, B in zip(rings, rings[1:]):
            for k in range(seg):
                b0 = len(s.v); q = (A[k], A[k + 1], B[k + 1], B[k]); v0 = math.floor(A[k][3] / .9) * .9
                for p, n, u, l in q: s.v.append(p); s.n.append(n); s.uv.append((.505 + u * .49, .005 + min((l - v0) / 1.6, 1) * .49)); s.c.append(.55 + .45 * min(1, p.z / .8) if p.z < .8 else .85)
                s.f.append((b0, b0 + 1, b0 + 2, b0 + 3))

    def sprig(s, p, normal, size, cell, shade, centre, roll=None, up=None):
        z = normal.normalized(); x = (z.orthogonal() if up is None else up.cross(z)).normalized(); y = z.cross(x)
        if roll is not None: q = Quaternion(z, roll); x, y = q @ x, q @ y
        b0 = len(s.v); u0, v0 = CELL[cell]
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            c = p + x * (a * size / 2) + y * (b * size / 2); s.v.append(c); s.n.append(((c - centre).normalized() * .8 + z * .25 + Vector((0, 0, .25))).normalized()); s.uv.append((u0 + .25 + a * .245, v0 + .25 + b * .245)); s.c.append(shade)
        s.f.append((b0, b0 + 1, b0 + 2, b0 + 3))

    def done(s):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); uv = me.uv_layers.new(name='UVMap'); ca = me.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
        for l in me.loops: uv.data[l.index].uv = s.uv[l.vertex_index]; k = s.c[l.vertex_index]; ca.data[l.index].color = (k, k, k, 1)
        for p in me.polygons: p.use_smooth = True
        me.normals_split_custom_set_from_vertices(s.n); me.materials.append(card); link(s.name, me); print('AGAC', s.name, len(s.f) * 2, 'ucgen', [round(max(v[i] for v in s.v) - min(v[i] for v in s.v), 1) for i in range(3)], flush=True)


def bend(a, b, r0, r1, n, wob, rr): return [(a.lerp(b, i / n) + Vector((rr.uniform(-wob, wob), rr.uniform(-wob, wob), rr.uniform(-wob, wob) * .4)) * (0 if i in (0, n) else 1), r0 + (r1 - r0) * i / n) for i in range(n + 1)]


def broadleaf(name, seed, H, spread, cards):
    rr = random.Random(seed); t = Tree(name); fork = H * .36; top = Vector((rr.uniform(-.2, .2), rr.uniform(-.2, .2), fork)); t.tube([(Vector((0, 0, -.1)), .24), (Vector((0, 0, .12)), .175)] + bend(Vector((0, 0, .5)), top, .15, .12, 3, .05, rr), 8)
    centre = Vector((0, 0, H * .62)); blobs = [(Vector((0, 0, H * .78)), spread * .62)]; k = 5
    for i in range(k):
        a = 2 * math.pi * i / k + rr.uniform(-.35, .35); e = Vector((math.cos(a) * spread * .62, math.sin(a) * spread * .62, H * rr.uniform(.5, .68))); br = bend(top, e, .085, .03, 4, .14, rr); t.tube(br, 5); blobs.append((e, spread * rr.uniform(.42, .56)))
        m = br[2][0]; e2 = m + Vector((math.cos(a + .8), math.sin(a + .8), 1.1)) * spread * .4; t.tube(bend(m, e2, .045, .015, 2, .06, rr), 4)
    t.tube(bend(top, blobs[0][0], .1, .03, 4, .12, rr), 5); low = H * .36
    for i in range(cards):
        c, rad = blobs[i % len(blobs)]; d = Vector((rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(.15, 1))).normalized(); q = rr.uniform(.45, 1.0) ** .5; p = c + Vector((d.x, d.y, d.z * .78)) * rad * q
        if p.z < low: p.z = low + rr.uniform(0, .3)
        out_ = (p - centre).length / (spread * 1.05); shade = max(.32, min(1, .28 + .62 * out_ + .22 * (p.z - H * .5) / H)); f = (d + Vector((rr.gauss(0, .45), rr.gauss(0, .45), rr.gauss(.2, .45)))); t.sprig(p, f, rr.uniform(1.15, 1.7) * spread / 2.1, 'ab'[i % 2], shade, centre - Vector((0, 0, H * .12)), rr.uniform(0, 6.28))
    t.done()


def conifer(name, seed, H, rad, cards):
    rr = random.Random(seed); t = Tree(name); t.tube([(Vector((0, 0, -.1)), .15), (Vector((0, 0, .6)), .1), (Vector((0, 0, H * .8)), .02)], 7)
    for i in range(cards):
        z = (i + rr.random()) / cards; prof = math.sin(math.pi * min(1, (z * .93 + .07) ** .62)) ** .75; a = i * 2.39996; d = Vector((math.cos(a), math.sin(a), 0)); rd = rad * prof * rr.uniform(.45, .8); p = d * rd + Vector((0, 0, .45 + z * (H - 1.25))); f = (d + Vector((rr.gauss(0, .35), rr.gauss(0, .35), rr.uniform(.0, .3)))); s = rr.uniform(1.0, 1.35) * (1 - .35 * z)
        t.sprig(p, f, s, 'c', max(.35, min(1, .42 + .5 * rd / rad + .15 * z)), Vector((0, 0, p.z - .5)), rr.uniform(-.3, .3), Vector((0, 0, 1)))
    t.done()


broadleaf('oak_0', 3, 5.4, 2.1, 250); broadleaf('oak_1', 8, 6.0, 2.3, 270); broadleaf('oak_2', 21, 4.9, 1.95, 230); conifer('pine_0', 4, 6.6, .95, 170); conifer('pine_1', 9, 5.6, .85, 150)
f = os.path.join(OUT, 'trees.glb')
bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=True, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='PLACEHOLDER', export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=12, export_draco_normal_quantization=8)
print('TAMAM', round(os.path.getsize(f) / 1e3), 'KB')
