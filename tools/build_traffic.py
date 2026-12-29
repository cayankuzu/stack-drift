"""Blender: the city's cars, modelled from nothing. A half cage of cross sections is subdivided into a body, wheel wells are cut,
and lamps, grille, seams, handles and plates are laid onto the finished surface by ray casting.
blender -b --factory-startup -P tools/build_traffic.py -- <out dir> <preview dir or -> [names...]   (one small .glb per car; without names only the missing ones)
+X is forward, metres. Every face points at one of 16 palette cells (paint, glass, chrome ...), so a whole car is one draw call.
Shade in corners and under the sills is baked into the vertex colours."""
import bpy, bmesh, sys, os, math, random, time
from mathutils import Vector
from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(A[0]); PREVIEW = None if A[1] == '-' else os.path.abspath(A[1]); ONLY = A[2:]; os.makedirs(OUT, exist_ok=True)
CELL = {n: i for i, n in enumerate(('paint', 'paint2', 'glass', 'black', 'chrome', 'head', 'tail', 'amber', 'rim', 'tyre', 'plate', 'dark', 'white', 'red', 'blue', 'grey'))}
bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene


def obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); SCENE.collection.objects.link(o)
    for c in CELL: me.materials.append(bpy.data.materials.get(c) or bpy.data.materials.new(c))
    return o


def apply(o, kind, **k):
    m = o.modifiers.new('m', kind)
    for a, v in k.items(): setattr(m, a, v)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='m')


def cage(c):
    """Rows of one section, from the middle of the floor over the side to the middle of the roof."""
    bm = bmesh.new(); cr = bm.edges.layers.float.new('crease_edge'); cv = bm.verts.layers.float.new('crease_vert'); sill, S = c['sill'], c['S']; rows = []
    for i, (x, zb, wb, zt, wt) in enumerate(S):
        end = i in (0, len(S) - 1); s = sill + (.06 if end else 0); zm = s + (zb - s) * .5; ws = wb * (.95 if not end else .97)
        P = [(0, s), (ws * .8, s), (ws, s + .07), (wb * c.get('belly', 1.02), zm), (wb, zb), (wb - .045, zb + .025), (wt, max(zt - c.get('edge', .05), zb + .03)), (wt * .62, zt), (0, zt + c.get('crown', .015))]
        rows.append(([bm.verts.new((x, y, z)) for y, z in P], [None if y == 0 else bm.verts.new((x, -y, z)) for y, z in P]))
    get = lambda r, side, j: r[0][j] if side == 0 or r[1][j] is None else r[1][j]
    n = len(rows[0][0]); face = {}
    for i in range(len(rows) - 1):
        a, b = rows[i], rows[i + 1]
        for j in range(n - 1):
            for sd in (0, 1):
                q = [get(a, sd, j), get(a, sd, j + 1), get(b, sd, j + 1), get(b, sd, j)]; f = bm.faces.new(q if sd else q[::-1]); face[i, j, sd] = f
    for r, fl in ((rows[0], False), (rows[-1], True)):
        for j in range(n - 1):
            q = [v for v in (r[0][j], r[0][j + 1], r[1][j + 1], r[1][j]) if v is not None]
            f = bm.faces.new(q[::-1] if fl else q); f.material_index = CELL['black'] if j < 2 else 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for (i, j, sd), f in face.items(): f.material_index = CELL['black'] if j < 2 else 0

    def crease(i0, i1, j, v):
        for i in range(i0, i1):
            for sd in (0, 1):
                e = bm.edges.get((get(rows[i], sd, j), get(rows[i + 1], sd, j)))
                if e: e[cr] = max(e[cr], v)
    last = len(rows) - 1; crease(0, last, 4, c.get('shoulder', .45)); crease(0, last, 2, .5); crease(0, last, 1, .7); crease(0, last, 6, c.get('rail', .35))
    for i in c.get('hard', ()):
        for sd in (0, 1):
            for j in range(5, n - 1):
                e = bm.edges.get((get(rows[i], sd, j), get(rows[i], sd, j + 1)))
                if e: e[cr] = .6
    # glass: each pane is set into its own frame
    for spans, js, th in ((c['side'], (5,), c.get('pillar', .024)), (c['front'] + c['back'], (6, 7), .05)):
        for i in spans:
            for sides in (((0,), (1,)) if js == (5,) else ((0, 1),)):
                fs = [face[i, j, sd] for j in js for sd in sides]
                bmesh.ops.inset_region(bm, faces=fs, thickness=th, depth=-.006, use_even_offset=True)
                for f in fs:
                    f.material_index = CELL['glass']
                    for e in f.edges:
                        if any(g not in fs for g in e.link_faces): e[cr] = 1.0
                cnt = {}
                for f in fs:
                    for v in f.verts: cnt[v] = cnt.get(v, 0) + 1
                for v, q in cnt.items():
                    if q == 1: v[cv] = .82                                  # the corners of a pane stay corners
    return obj('body', bm)


class Skin:
    """The finished surface, to lay parts on."""
    def __init__(s, o): s.o = o; bm = bmesh.new(); bm.from_mesh(o.data); s.t = BVHTree.FromBMesh(bm); bm.free(); s.bm = bmesh.new()

    def hit(s, p, d):
        r = s.t.ray_cast(Vector(p), Vector(d)); return r[0], r[1]

    def patch(s, how, pts, cell, lift=.008, n=6, m=4):
        """A four-cornered patch (in the view `how`) pressed onto the body: front/rear use (y, z), side uses (x, z)."""
        d = {'front': (-1, 0, 0), 'rear': (1, 0, 0), 'left': (0, -1, 0), 'right': (0, 1, 0)}[how]; g = []
        for a in range(n + 1):
            row = []
            for b in range(m + 1):
                u, v = a / n, b / m; q = [(pts[0][k] * (1 - u) + pts[1][k] * u) * (1 - v) + (pts[3][k] * (1 - u) + pts[2][k] * u) * v for k in (0, 1)]
                o = (6, q[0], q[1]) if how == 'front' else (-9, q[0], q[1]) if how == 'rear' else (q[0], 5, q[1]) if how == 'left' else (q[0], -5, q[1])
                h, nn = s.hit(o, d)
                if h is None: return
                row.append(h - Vector(d) * lift)
            g.append(row)
        vs = [[s.bm.verts.new(p) for p in r] for r in g]
        for a in range(n):
            for b in range(m):
                f = s.bm.faces.new((vs[a][b], vs[a + 1][b], vs[a + 1][b + 1], vs[a][b + 1])); f.normal_update()
                if f.normal.dot(Vector(d)) > 0: f.normal_flip()
                f.material_index = CELL[cell]

    def both(s, how, pts, cell, **k):
        s.patch(how, pts, cell, **k)
        if how in ('front', 'rear'): s.patch(how, [(-y, z) for y, z in pts], cell, **k)
        else: s.patch('right', pts, cell, **k)

    def seam(s, line, w=.009, how='left'):
        """A dark gap between two panels: a thin ribbon along a line in the side view, both sides of the car."""
        for (x0, z0), (x1, z1) in zip(line, line[1:]):
            L = math.hypot(x1 - x0, z1 - z0); ex, ez = (x1 - x0) / L * w * .5, (z1 - z0) / L * w * .5; x0, z0, x1, z1 = x0 - ex, z0 - ez, x1 + ex, z1 + ez; nx, nz = -(z1 - z0) / L * w / 2, (x1 - x0) / L * w / 2
            s.both(how, [(x0 - nx, z0 - nz), (x1 - nx, z1 - nz), (x1 + nx, z1 + nz), (x0 + nx, z0 + nz)], 'dark', lift=.0025, n=max(1, int(L / .06)), m=1)

    def box(s, at, size, cell, rot=0.0, bev=.012):
        r = bmesh.ops.create_cube(s.bm, size=1); vs = r['verts']
        for v in vs:
            p = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])); p = Vector((p.x * math.cos(rot) + p.z * math.sin(rot), p.y, -p.x * math.sin(rot) + p.z * math.cos(rot))); v.co = p + Vector(at)
        fs = {f for v in vs for f in v.link_faces}
        for f in fs: f.material_index = CELL[cell]
        if bev: bmesh.ops.bevel(s.bm, geom=list({e for f in fs for e in f.edges}), offset=min(bev, min(size) * .4), segments=1, affect='EDGES', material=-1)


def wheel(r, w, spokes=5, steel=False):
    """Tyre and rim turned around Y; the outside looks towards +Y."""
    bm = bmesh.new(); N = 28; h = w / 2; rr = r * .67
    def lathe(prof, cell):
        rings = [[bm.verts.new((q * math.cos(2 * math.pi * k / N), y, q * math.sin(2 * math.pi * k / N))) for k in range(N)] for q, y in prof]
        for a, b in zip(rings, rings[1:]):
            for k in range(N): bm.faces.new((a[k], a[(k + 1) % N], b[(k + 1) % N], b[k])).material_index = CELL[cell]
    lathe([(rr, -h * .8), (r * .93, -h), (r, -h * .72), (r, h * .72), (r * .93, h), (rr, h * .86)], 'tyre')
    lathe([(rr, h * .86), (rr * .95, h * .8), (rr * .9, h * .1), (0.02, h * .05)], 'rim' if steel else 'dark')
    lathe([(rr * .62, h * .16), (rr * .62, h * .3), (.02, h * .3)], 'grey')
    def bar(a, w0, w1, r0, r1, y0, y1, cell):
        c, s = math.cos(a), math.sin(a); q = []
        for rad, ww, y in ((r0, w0, y0), (r1, w1, y1)): q += [(rad * c - sg * ww * s, yy, rad * s + sg * ww * c) for sg in (-1, 1) for yy in (y - .03, y)]
        v = [bm.verts.new(p) for p in q]
        for f in ((1, 3, 7, 5), (0, 1, 5, 4), (3, 2, 6, 7)): bm.faces.new([v[i] for i in f]).material_index = CELL[cell]
    if steel:
        for k in range(8): bar(2 * math.pi * k / 8, r * .035, r * .05, rr * .5, rr * .75, h * .42, h * .36, 'dark')
    else:
        for k in range(spokes):
            for t in (-.2, .2): bar(2 * math.pi * k / spokes + t, r * .05, r * .036, rr * .2, rr * .95, h * .6, h * .8, 'rim')
    lathe([(rr * .3, h * .5), (rr * .26, h * .7), (.012, h * .72)], 'rim'); lathe([(rr * 1.0, h * .87), (rr * .93, h * .88), (rr * .9, h * .6)], 'rim')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj('wheel', bm)


def occlusion(o, wells):
    """Shade per corner: how much of the sky a point sees over the car, its wheels and the street."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for (x, y, r, w) in wells:
        bmesh.ops.create_cone(bm, segments=16, radius1=r, radius2=r, depth=w, cap_ends=True, matrix=__import__('mathutils').Matrix.Translation((x, y, r)) @ __import__('mathutils').Matrix.Rotation(math.pi / 2, 4, 'X'))
    t = BVHTree.FromBMesh(bm); bm.free(); R = random.Random(3); dirs = []
    while len(dirs) < 40:
        v = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized(); dirs.append(v)
    me = o.data; nor = [Vector((0, 0, 0)) for _ in me.vertices]
    for p in me.polygons:
        for v in p.vertices: nor[v] += p.normal * p.area
    val = []
    for v, n in zip(me.vertices, nor):
        n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1)); s = w = 0
        for d in dirs:
            k = d.dot(n)
            if k <= .05: continue
            w += k; p = v.co + n * .012
            if d.z < -.02 and p.z / -d.z < 1.6: s += k * .22 * min(1, p.z / -d.z / 1.6); continue     # the street close below
            if t.ray_cast(p, d, 1.1)[0] is None: s += k
        val.append(.18 + .82 * (s / w if w else 1))
    ca = me.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    for l in me.loops: a = val[l.vertex_index]; ca.data[l.index].color = (a, a, a, 1)


def finish(o, smooth=32):
    me = o.data; uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for l in p.loop_indices: uv.data[l].uv = ((p.material_index + .5) / 16, .5)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))


def one_material(o):
    m = bpy.data.materials.get('car') or bpy.data.materials.new('car')
    for p in o.data.polygons: p.material_index = 0
    o.data.materials.clear(); o.data.materials.append(m)


def join(o, bm):
    x = obj('parts', bm); bpy.ops.object.select_all(action='DESELECT'); x.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join(); return o


def car(name, c):
    if (name not in ONLY) if ONLY else os.path.exists(os.path.join(OUT, name + '.glb')): return
    t0 = time.time(); T = []; lap = lambda n: T.append(f'{n} {time.time() - t0:.0f}')
    o = cage(c); apply(o, 'SUBSURF', levels=2, render_levels=2, use_limit_surface=False)
    lap('govde'); r, ax = c['r'], c['axles']; W = max(s[2] for s in c['S']); track = W - c.get('tw', .2) / 2 - .02
    for x in (a for a in ax if a > c['S'][-1][0] - .2):                              # wheel wells: the cutter leaves its own dark walls
        for sd in (-1, 1):
            bm = bmesh.new(); M = __import__('mathutils').Matrix
            bmesh.ops.create_cone(bm, segments=28, radius1=r + .055, radius2=r + .055, depth=.62, cap_ends=True, matrix=M.Translation((x, sd * (W - .12), r + .01)) @ M.Rotation(math.pi / 2, 4, 'X'))
            for f in bm.faces: f.material_index = CELL['dark']
            k = obj('cut', bm); m = o.modifiers.new('m', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = k; m.solver = 'EXACT'; m.material_mode = 'INDEX'
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='m'); bpy.data.objects.remove(k)
    lap('kesim'); s = Skin(o)
    for q in c.get('panes', ()):                                                    # side windows: a black frame and the glass on it
        mx, mz = sum(a for a, _ in q) / 4, sum(b for _, b in q) / 4; s.both('left', [(a + (.035 if a > mx else -.035), b + (.028 if b > mz else -.022)) for a, b in q], 'black', lift=.004, n=10, m=5); s.both('left', q, 'glass', lift=.009, n=10, m=5)
    c['detail'](s, c, W); lap('ayrinti')
    for x in ax:                                                                    # a lip around every arch
        for sd, how in ((1, 'left'), (-1, 'right')):
            for k in range(14):
                a0, a1 = math.pi * (k / 14), math.pi * ((k + 1) / 14); q0, q1 = r + .06, r + .1
                pts = [(x + math.cos(a) * q, r + .01 + math.sin(a) * q) for a, q in ((a0, q0), (a1, q0), (a1, q1), (a0, q1))]
                if all(p[1] > c['sill'] + .01 for p in pts): s.patch(how, pts, c.get('lip', 'paint'), lift=.012, n=1, m=1)
    o = join(o, s.bm); o.name = o.data.name = f'{name}_body'
    occlusion(o, [(x, sd * track, r, c.get('tw', .2)) for x in ax for sd in (-1, 1)]); finish(o); lap('golge')
    far = o.copy(); far.data = o.data.copy(); far.name = far.data.name = f'{name}_far'; SCENE.collection.objects.link(far)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons); apply(far, 'DECIMATE', ratio=min(1, 750 / tris), use_collapse_triangulate=True)
    wh = wheel(r, c.get('tw', .2), c.get('spokes', 5), c.get('steel', False)); wh.name = wh.data.name = f'{name}_wheel'; occlusion(wh, []); finish(wh, 40)
    xs = [v.co.x for v in o.data.vertices] + [x + sg * r for x in ax for sg in (-1, 1)]; zs = [v.co.z for v in o.data.vertices]
    o['axles'] = [float(x) for x in ax]; o['r'] = r; o['track'] = track; o['L'] = max(xs) - min(xs); o['W'] = 2 * W; o['H'] = max(zs); o['cx'] = (max(xs) + min(xs)) / 2
    print('ARABA', name, 'govde', tris, 'uzak', len(far.data.polygons), 'teker', sum(len(p.vertices) - 2 for p in wh.data.polygons), [round(o[k], 2) for k in ('L', 'W', 'H')], 'sn:', *T, flush=True)
    if PREVIEW: preview()
    export(name)


def export(name):
    for o in bpy.data.objects: o.hide_render = False; one_material(o)
    f = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=True, export_extras=True, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='PLACEHOLDER', export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_normal_quantization=10)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    print('YAZILDI', name, round(os.path.getsize(f) / 1e3), 'KB', flush=True)


def preview(turn=(-.16, .84), lens=60):
    LOOK = dict(paint=((.35, .02, .02), .25, .4), paint2=((.6, .6, .58), .3, .3), glass=((.012, .016, .02), .05, .0), black=((.02, .02, .022), .55, 0), chrome=((.7, .7, .7), .15, 1), head=((.9, .92, 1), .1, .2), tail=((.9, .05, .03), .2, 0), amber=((1, .45, .05), .3, 0), rim=((.45, .46, .48), .3, .9), tyre=((.018, .018, .018), .85, 0), plate=((.8, .8, .78), .4, 0), dark=((.006, .006, .007), .7, 0), white=((.85, .87, .9), .3, 0), red=((.4, .01, .01), .15, 0), blue=((.02, .06, .5), .15, 0), grey=((.12, .12, .13), .4, .5))
    for n, (col, r, m) in LOOK.items():
        mt = bpy.data.materials.get(n) or bpy.data.materials.new(n); mt.use_nodes = True; b = mt.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
        if n == 'paint': b.inputs['Coat Weight'].default_value = 1
    os.makedirs(PREVIEW, exist_ok=True); SCENE.render.engine = 'BLENDER_EEVEE'; SCENE.eevee.taa_render_samples = 16; SCENE.render.resolution_x, SCENE.render.resolution_y = 1500, 620; wd = bpy.data.worlds.new('w'); SCENE.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.5, .56, .65, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .8
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (.8, .2, .6); SCENE.collection.objects.link(sun); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); SCENE.collection.objects.link(cam); SCENE.camera = cam; cam.data.lens = lens
    bpy.ops.mesh.primitive_plane_add(size=60); gr = bpy.context.object; g = bpy.data.materials.new('zemin'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.1, .1, .1, 1); gr.data.materials.append(g)
    bodies = [o for o in bpy.data.objects if o.name.endswith('_body')]; tmp = []
    for o in bpy.data.objects:
        if o.name.endswith(('_far', '_wheel')): o.hide_render = True
    for b in bodies:
        n = b.name[:-5]; w = bpy.data.objects[f'{n}_wheel']
        for x in b['axles']:
            for sd in (-1, 1): q = w.copy(); q.hide_render = False; q.location = (x, sd * b['track'], b['r']); q.rotation_euler = (0, 0, 0 if sd > 0 else math.pi); q.parent = b; SCENE.collection.objects.link(q); tmp.append(q)
        f = b.copy(); f.name = 'tmp'; f.rotation_euler = (0, 0, math.pi * turn[1]); f.location = (0, 0, 0); SCENE.collection.objects.link(f); tmp.append(f)
        for x in b['axles']:
            for sd in (-1, 1): q = w.copy(); q.hide_render = False; q.location = (x, sd * b['track'], b['r']); q.rotation_euler = (0, 0, 0 if sd > 0 else math.pi); q.parent = f; SCENE.collection.objects.link(q); tmp.append(q)
        for o in bodies: o.hide_render = o is not b
        for q in tmp: q.hide_render = not (q is f or q.parent in (b, f))
        k = b['L'] / 4.5; b.location = (-2.75 * k, 0, 0); b.rotation_euler = (0, 0, math.pi * turn[0]); f.location = (2.75 * k, 0, 0); cam.location = (0, -13.5 * k, 3.2 * k); cam.rotation_euler = (Vector((0, 0, .72 * k)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        SCENE.render.filepath = os.path.join(PREVIEW, n + '.jpg'); SCENE.render.image_settings.file_format = 'JPEG'; bpy.ops.render.render(write_still=True); b.location = (0, 0, 0); b.rotation_euler = (0, 0, 0); print('RESIM', n, flush=True)
    for q in tmp: bpy.data.objects.remove(q)
    for o in (gr, sun, cam): bpy.data.objects.remove(o)


# ------------------------------------------------------------------ details
def common(s, c, W, d):
    """What every road car carries: plates, handles, mirrors, seams, a bumper line and wipers."""
    x0, x1 = c['S'][0][0], c['S'][-1][0]
    s.patch('front', [(-.26, d['pf']), (.26, d['pf']), (.26, d['pf'] + .115), (-.26, d['pf'] + .115)], 'plate', lift=.016, n=2, m=1)
    s.patch('rear', [(-.26, d['pr']), (.26, d['pr']), (.26, d['pr'] + .115), (-.26, d['pr'] + .115)], 'plate', lift=.016, n=2, m=1)
    for x in d.get('handles', ()): s.both('left', [(x, d['hz']), (x + .17, d['hz']), (x + .17, d['hz'] + .028), (x, d['hz'] + .028)], d.get('handle', 'chrome'), lift=.02, n=2, m=1)
    for line in d.get('seams', ()): s.seam(line)
    mx, my, mz = d['mirror']
    for sd in (-1, 1):
        s.box((mx, sd * (my + .1), mz + .07), (.13, .19, .13), d.get('mirrorc', 'paint'), .12, .03); s.box((mx - .068, sd * (my + .1), mz + .07), (.006, .16, .1), 'chrome', .12, 0); s.box((mx + .01, sd * (my + .01), mz + .015), (.06, .09, .04), 'black', 0, .01)
    for y in (-.32, .18): s.box((d['wx'], y, d['wz']), (.02, .5, .012), 'black', 0, 0)


def lamps(s, h, t, drl=True):
    """Headlamps: a dark housing, two bright lenses and a light strip. Tail lamps: red with a brighter core."""
    s.both('front', h, 'dark', lift=.006, n=8, m=4); (y0, z0), (y1, z1), (y2, z2), (y3, z3) = h
    mid = lambda a, b, k: (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
    for u0, u1 in ((.12, .46), (.54, .88)):
        b0, b1, t0, t1 = mid(h[0], h[1], u0), mid(h[0], h[1], u1), mid(h[3], h[2], u0), mid(h[3], h[2], u1); s.both('front', [mid(b0, t0, .3), mid(b1, t1, .3), mid(b1, t1, .82), mid(b0, t0, .82)], 'head', lift=.014, n=3, m=2)
    if drl: s.both('front', [mid(h[0], h[3], .04), mid(h[1], h[2], .04), mid(h[1], h[2], .16), mid(h[0], h[3], .16)], 'white', lift=.016, n=6, m=1)
    s.both('rear', t, 'red', lift=.01, n=8, m=4); s.both('rear', [mid(t[0], t[2], .14), (mid(t[1], t[3], .14)), mid(t[2], t[0], .3), mid(t[3], t[1], .3)], 'tail', lift=.017, n=5, m=2)


def grille(s, pts, bars=5, cell='black', chrome=True):
    s.patch('front', pts, cell, lift=.006, n=10, m=4); (y0, z0), (y1, z1), (y2, z2), (y3, z3) = pts
    for k in range(bars):
        v = (k + .5) / bars; a, b = y0 + (y3 - y0) * v, y1 + (y2 - y1) * v; z = z0 + (z3 - z0) * v; s.patch('front', [(a + .02, z - .005), (b - .02, z - .005), (b - .02, z + .006), (a + .02, z + .006)], 'grey', lift=.014, n=8, m=1)
    if chrome: s.patch('front', [(y3, z3 - .012), (y2, z2 - .012), (y2, z2 + .01), (y3, z3 + .01)], 'chrome', lift=.013, n=10, m=1); s.patch('front', [(-.05, (z0 + z3) / 2 - .045), (.05, (z0 + z3) / 2 - .045), (.05, (z0 + z3) / 2 + .045), (-.05, (z0 + z3) / 2 + .045)], 'chrome', lift=.02, n=2, m=2)


def exhaust(s, x, y, z):
    s.box((x, y, z), (.12, .1, .05), 'chrome', 0, .015); s.box((x - .055, y, z), (.02, .075, .03), 'dark', 0, 0)


def bumper(s, zf, zr, w):
    s.patch('front', [(-w, zf), (w, zf), (w * .92, zf + .1), (-w * .92, zf + .1)], 'black', lift=.008, n=12, m=2); s.patch('rear', [(-w, zr), (w, zr), (w, zr + .09), (-w, zr + .09)], 'black', lift=.01, n=12, m=2)


def sedan(s, c, W):
    lamps(s, [(.46, .58), (.8, .63), (.79, .74), (.44, .69)], [(.42, .72), (.8, .72), (.78, .87), (.44, .86)]); grille(s, [(-.4, .5), (.4, .5), (.42, .66), (-.42, .66)]); bumper(s, .27, .3, .66)
    s.both('front', [(.52, .33), (.7, .35), (.69, .44), (.54, .43)], 'dark', n=4, m=2); s.both('front', [(.58, .37), (.65, .375), (.645, .41), (.585, .405)], 'head', lift=.016, n=2, m=2)
    common(s, c, W, dict(pf=.38, pr=.56, handles=(-.42, -1.32), hz=.83, mirror=(.5, W - .08, .93), wx=.72, wz=1.0, seams=(
        [(.72, .3), (.76, .6), (.7, .9)], [(-.5, .27), (-.5, .92)], [(-1.42, .93), (-1.4, .75), (-1.2, .62), (-1.02, .42), (-.98, .28)], [(.72, .29), (-.98, .28)])))
    s.both('left', [(.74, .905), (-1.55, .945), (-1.55, .96), (.74, .92)], 'chrome', lift=.006, n=16, m=1); exhaust(s, c['S'][-1][0] + .02, .5, .25)


def taxi(s, c, W):
    sedan(s, c, W)
    for k in range(11):
        for j in (0, 1): s.both('left', [(.62 - k * .16, .72 + j * .05), (.46 - k * .16, .72 + j * .05), (.46 - k * .16, .77 + j * .05), (.62 - k * .16, .77 + j * .05)], ('dark', 'white')[(k + j) % 2], lift=.006, n=1, m=1)


def police(s, c, W):
    sedan(s, c, W); s.both('left', [(.7, .34), (-1.0, .34), (-1.2, .86), (.7, .84)], 'paint2', lift=.004, n=16, m=6); s.seam([(-.5, .27), (-.5, .92)]); s.both('left', [(-.4, .835), (-.57, .835), (-.57, .86), (-.4, .86)], 'black', lift=.02, n=2, m=1)
    x = c['S'][0][0]
    for z in (.42, .7): s.box((x + .1, 0, z), (.06, 1.1, .06), 'black', 0, .015)                           # the ram bar
    for y in (-.42, .42): s.box((x + .1, y, .54), (.09, .07, .5), 'black', 0, .015)


def hatch(s, c, W):
    lamps(s, [(.44, .62), (.79, .68), (.76, .83), (.4, .74)], [(.55, .78), (.8, .76), (.76, 1.02), (.56, 1.0)]); grille(s, [(-.36, .6), (.36, .6), (.38, .7), (-.38, .7)], 3); bumper(s, .28, .3, .66); s.patch('front', [(-.45, .36), (.45, .36), (.4, .5), (-.4, .5)], 'dark', n=8, m=2)
    common(s, c, W, dict(pf=.4, pr=.62, handles=(-.36, -1.16), hz=.87, mirror=(.6, W - .08, .98), wx=.86, wz=1.05, mirrorc='black', seams=(
        [(.78, .3), (.84, .6), (.78, .94)], [(-.44, .28), (-.44, .97)], [(-1.24, .98), (-1.18, .74), (-.98, .5), (-.94, .29)], [(.78, .29), (-.94, .29)])))
    s.box((c['S'][-3][0] - + .02, 0, 1.445), (.24, 1.0, .03), 'paint', .1, .01); exhaust(s, c['S'][-1][0] + .02, .45, .26)


def suv(s, c, W):
    lamps(s, [(.5, .82), (.86, .85), (.85, .97), (.48, .95)], [(.6, .86), (.88, .84), (.85, 1.1), (.62, 1.08)]); grille(s, [(-.44, .7), (.44, .7), (.46, .93), (-.46, .93)], 6); bumper(s, .38, .42, .74)
    s.patch('front', [(-.5, .4), (.5, .4), (.46, .56), (-.46, .56)], 'dark', n=8, m=2); common(s, c, W, dict(pf=.56, pr=.72, handles=(-.38, -1.3), hz=1.0, mirror=(.62, W - .08, 1.1), wx=.9, wz=1.18, handle='chrome', seams=(
        [(.82, .4), (.86, .7), (.8, 1.07)], [(-.46, .38), (-.46, 1.1)], [(-1.4, 1.1), (-1.36, .9), (-1.1, .62), (-1.05, .4)], [(.82, .39), (-1.05, .39)])))
    s.both('left', [(.95, .4), (-1.0, .4), (-1.0, .52), (.95, .52)], 'black', lift=.012, n=14, m=1)
    for sd in (-1, 1):
        s.box((-.75, sd * .6, 1.685), (1.75, .035, .03), 'chrome', .012, .01)
        for x in (.05, -1.5): s.box((x, sd * .6, 1.65), (.07, .035, .07), 'black', 0, 0)
    exhaust(s, c['S'][-1][0] + .02, .55, .33)


def van(s, c, W, windows=False, lights=None, bars=False):
    lamps(s, [(.55, .8), (.9, .84), (.88, 1.06), (.6, .98)], [(.8, .8), (.93, .8), (.93, 1.3), (.8, 1.3)]); grille(s, [(-.46, .74), (.46, .74), (.5, .92), (-.5, .92)], 4, 'black', True); bumper(s, .34, .38, .84); s.patch('front', [(-.6, .44), (.6, .44), (.6, .62), (-.6, .62)], 'black', n=8, m=2)
    common(s, c, W, dict(pf=.48, pr=.62, handles=(1.12, .12), hz=1.02, mirror=(1.72, W - .05, 1.2), wx=1.98, wz=1.28, handle='black', mirrorc='black', seams=(
        [(1.86, .5), (1.9, .9), (1.82, 1.15)], [(.98, .4), (.98, 2.02)], [(-.3, .4), (-.3, 2.02)], [(1.86, .5), (-.3, .42)])))
    s.both('left', [(1.3, .56), (-2.5, .56), (-2.5, .66), (1.3, .66)], 'black', lift=.014, n=20, m=1)
    s.patch('rear', [(-.006, .4), (.006, .4), (.006, 2.05), (-.006, 2.05)], 'dark', lift=.004, n=1, m=10)
    if windows:
        for a, b in ((.86, -.2), (-.4, -1.5), (-1.6, -2.45)): s.both('left', [(a, 1.24), (b, 1.24), (b, 1.92), (a, 1.92)], 'glass', lift=.007, n=6, m=4)
        s.both('left', [(1.9, 1.05), (-2.6, 1.05), (-2.6, 1.13), (1.9, 1.13)], 'paint2', lift=.006, n=20, m=1)
    s.both('rear', [(.12, 1.3), (.76, 1.3), (.72, 1.9), (.12, 1.9)], 'glass', lift=.008, n=5, m=4)
    if lights:
        s.box((.95, 0, c['S'][5][3] + .015), (.3, 1.35, .1), 'black', 0, .02)
        for sd in (-1, 1): s.box((.95, sd * .42, c['S'][5][3] + .085), (.24, .5, .1), lights[0 if sd < 0 else 1], 0, .02)
    if bars:
        s.box((c['S'][0][0] + .1, 0, .72), (.09, 1.5, .1), 'black', 0, .02); s.box((c['S'][0][0] + .1, 0, 1.02), (.07, 1.5, .07), 'black', 0, .02)
        for y in (-.68, -.25, .25, .68): s.box((c['S'][0][0] + .1, y, .8), (.07, .07, .56), 'black', 0, .015)


def ambulance(s, c, W):
    van(s, c, W, lights=('red', 'blue')); s.both('left', [(1.86, .8), (-2.62, .8), (-2.62, .98), (1.86, .98)], 'red', lift=.008, n=20, m=2)
    for (a, b, e, f) in ((-1.35, 1.3, .16, .62), (-1.35, 1.3, .62, .16)): s.both('left', [(a - e / 2, b + .2 - f / 2), (a + e / 2, b + .2 - f / 2), (a + e / 2, b + .2 + f / 2), (a - e / 2, b + .2 + f / 2)], 'red', lift=.009 + e * .004, n=2, m=2)


def swat(s, c, W):
    van(s, c, W, lights=('red', 'blue'), bars=True); s.both('left', [(1.7, .84), (-2.6, .84), (-2.6, .98), (1.7, .98)], 'white', lift=.007, n=20, m=2)
    for x in (.3, -.7, -1.7): s.both('left', [(x, 1.42), (x - .5, 1.42), (x - .5, 1.66), (x, 1.66)], 'glass', lift=.006, n=3, m=2); s.both('left', [(x + .03, 1.53), (x - .53, 1.53), (x - .53, 1.56), (x + .03, 1.56)], 'black', lift=.02, n=3, m=1)


def pickup(s, c, W):
    lamps(s, [(.54, .82), (.88, .84), (.87, 1.0), (.52, .98)], [(.78, .82), (.92, .82), (.92, 1.12), (.78, 1.12)]); grille(s, [(-.48, .74), (.48, .74), (.5, .98), (-.5, .98)], 4); bumper(s, .44, .5, .8); s.patch('front', [(-.52, .48), (.52, .48), (.5, .62), (-.5, .62)], 'dark', n=8, m=2)
    common(s, c, W, dict(pf=.56, pr=.66, handles=(.02, -.86), hz=1.03, mirror=(1.02, W - .08, 1.14), wx=1.26, wz=1.2, handle='black', mirrorc='black', seams=(
        [(1.18, .46), (1.22, .75), (1.16, 1.1)], [(-.06, .44), (-.06, 1.13)], [(-.92, .44), (-.92, 1.16)], [(1.18, .45), (-.92, .45)])))
    x0, x1 = -1.12, c['S'][-1][0] + .1; mid = (x0 + x1) / 2; s.box((mid, 0, 1.14), (x0 - x1, 1.5, .02), 'dark', 0, 0)                 # the open bed
    for sd in (-1, 1): s.box((mid, sd * .78, 1.2), (x0 - x1 + .1, .1, .14), 'paint', 0, .02)
    s.box((x1, 0, 1.2), (.08, 1.6, .14), 'paint', 0, .02)
    for sd in (-1, 1): s.box((-1.02, sd * .6, 1.52), (.07, .07, .72), 'black', 0, .02)
    s.box((-1.02, 0, 1.87), (.07, 1.27, .07), 'black', 0, .02); s.both('left', [(1.0, .44), (-.95, .44), (-.95, .53), (1.0, .53)], 'black', lift=.03, n=10, m=1)


def muscle(s, c, W):
    lamps(s, [(.5, .62), (.84, .64), (.84, .76), (.5, .76)], [(.4, .74), (.86, .74), (.86, .86), (.4, .86)], False); grille(s, [(-.48, .58), (.48, .58), (.48, .76), (-.48, .76)], 4, 'black', False); bumper(s, .24, .28, .74); s.patch('front', [(-.6, .34), (.6, .34), (.56, .46), (-.56, .46)], 'dark', n=8, m=2)
    common(s, c, W, dict(pf=.42, pr=.52, handles=(-.72,), hz=.84, mirror=(.36, W - .08, .94), wx=.6, wz=1.0, handle='black', mirrorc='black', seams=([(.6, .3), (.64, .6), (.58, .92)], [(-.86, .27), (-.86, .94)], [(.6, .27), (-.86, .27)])))
    for y in (-.24, .24): s.patch('front', [(y - .1, .8), (y + .1, .8), (y + .1, .9), (y - .1, .9)], 'dark', n=2, m=2)
    s.box((1.35, 0, 1.0), (.62, .5, .2), 'chrome', .03, .03); s.box((1.42, 0, 1.13), (.42, .42, .12), 'black', .03, .03); s.box((1.62, 0, 1.15), (.05, .36, .1), 'red', 0, .01)      # the blower through the bonnet
    s.box((c['S'][-1][0] + .16, 0, 1.12), (.26, 1.7, .035), 'black', .12, .01)
    for sd in (-1, 1): s.box((c['S'][-1][0] + .2, sd * .7, 1.05), (.1, .04, .14), 'black', 0, 0); exhaust(s, c['S'][-1][0] + .02, sd * .52, .26)
    s.both('left', [(1.0, .36), (-.95, .36), (-.95, .43), (1.0, .43)], 'black', lift=.008, n=12, m=1)


def cab(s, c, W, hl=.86):
    """The front of a cab-over lorry."""
    lamps(s, [(.72, hl), (1.08, hl), (1.08, hl + .16), (.72, hl + .16)], [(.9, .74), (1.12, .74), (1.12, .9), (.9, .9)], False); grille(s, [(-.62, 1.12), (.62, 1.12), (.62, 1.4), (-.62, 1.4)], 4); s.patch('front', [(-1.12, .5), (1.12, .5), (1.12, .8), (-1.12, .8)], 'black', lift=.03, n=12, m=2)
    s.patch('front', [(-.26, .58), (.26, .58), (.26, .7), (-.26, .7)], 'plate', lift=.045, n=2, m=1); x = c['S'][0][0]
    for sd in (-1, 1): s.box((x - .12, sd * (W + .12), 1.95), (.08, .16, .46), 'black', 0, .03); s.box((x - .12, sd * (W + .02), 2.12), (.04, .2, .04), 'black', 0, 0); s.box((x - .75, sd * (W - .02), .62), (.7, .1, .06), 'grey', 0, .01)
    s.seam([(x - .22, .75), (x - .22, 2.3)]); s.seam([(x - 1.28, .75), (x - 1.28, 2.3)]); s.both('left', [(x - 1.05, 1.32), (x - 1.22, 1.32), (x - 1.22, 1.36), (x - 1.05, 1.36)], 'black', lift=.02, n=2, m=1)
    s.box((-.2, 0, .74), (abs(c['S'][-1][0]) * 2 - .1, .9, .22), 'dark', 0, .02)                       # chassis
    for a in c['axles'][1:]:
        for sd in (-1, 1): s.box((a, sd * (W - .16), c['r'] * 2 + .1), (c['r'] * 2.4, .4, .03), 'black', 0, .01)


def garbage(s, c, W):
    cab(s, c, W); s.box((-1.05, 0, 2.0), (4.3, 2.36, 2.0), 'paint', 0, .12); s.box((-3.62, 0, 1.75), (1.0, 2.3, 1.9), 'paint2', -.18, .1); s.box((-4.16, 0, 1.45), (.1, 1.9, 1.0), 'dark', -.18, 0)
    for k in range(6):
        for sd in (-1, 1): s.box((.85 - k * .76, sd * 1.19, 2.0), (.09, .06, 1.86), 'paint2', 0, .01)
    for sd in (-1, 1): s.box((-3.7, sd * 1.2, 2.2), (1.1, .08, .1), 'chrome', .7, .02); s.box((-4.25, sd * 1.0, .85), (.06, .3, .14), 'tail', 0, .01); s.box((-1.05, sd * 1.2, 1.12), (4.2, .03, .12), 'amber', 0, 0)
    s.box((-4.2, 0, .72), (.35, 2.2, .1), 'black', 0, .02); s.box((2.7, 0, 2.86), (.18, .7, .12), 'amber', 0, .03)


def firetruck(s, c, W):
    cab(s, c, W); s.box((-1.4, 0, 1.75), (5.0, 2.4, 1.6), 'paint', 0, .07)
    for k in range(4):
        for sd in (-1, 1): s.box((.45 - k * 1.2, sd * 1.205, 1.95), (1.04, .03, 1.0), 'grey', 0, .01); [s.box((.45 - k * 1.2, sd * 1.225, 1.55 + j * .16), (1.0, .02, .02), 'dark', 0, 0) for j in range(6)]
    for sd in (-1, 1):
        s.box((-1.4, sd * 1.21, 1.2), (5.0, .03, .16), 'white', 0, 0); s.box((-3.93, sd * .95, 1.1), (.05, .3, .3), 'tail', 0, .01); s.box((-1.0, sd * .34, 2.92), (5.4, .07, .1), 'chrome', .03, .01); s.box((2.75, sd * .5, 2.84), (.3, .62, .14), 'red' if sd < 0 else 'blue', 0, .03)
    for k in range(14): s.box((1.5 - k * .39, 0, 2.92 + (k - 6) * .0117), (.05, .66, .05), 'chrome', 0, 0)
    s.box((-1.9, 0, 2.68), (1.0, 1.0, .3), 'grey', 0, .05); s.box((c['S'][0][0] + .12, 0, .66), (.2, 2.3, .34), 'chrome', 0, .05)


def rig(s, c, W):
    cab(s, c, W); s.box((-1.7, 0, 1.0), (3.0, 1.0, .14), 'grey', 0, .02); s.box((-2.1, 0, 1.12), (.9, .9, .12), 'dark', 0, .02)
    for sd in (-1, 1):
        s.box((.18, sd * 1.05, 2.2), (.16, .16, 2.6), 'chrome', 0, .05); s.box((.18, sd * 1.05, 3.52), (.13, .13, .12), 'dark', .4, 0); s.box((-.3, sd * 1.0, .82), (1.1, .42, .5), 'chrome', 0, .1); s.box((-3.28, sd * .85, .86), (.05, .4, .14), 'tail', 0, .01)
    q = c['S'][0][0]
    for k in range(5): s.box((q + .3 + .03 * k, 0, .42 + k * .16), (.07, 2.5, .17), 'grey', -.25, .01)         # the plough
    for y in (-1.0, -.5, 0, .5, 1.0): s.box((q + .5, y, .72), (.42, .08, .08), 'chrome', 0, .03)
    for y in (-.6, -.2, .2, .6): s.box((1.7, y, 3.0), (.12, .22, .16), 'head', 0, .03)


def bus(s, c, W):
    lamps(s, [(.72, .7), (1.08, .72), (1.08, .9), (.72, .88)], [(.98, .9), (1.14, .9), (1.14, 1.5), (.98, 1.5)]); bumper(s, .38, .42, 1.1)
    s.patch('front', [(-1.02, 1.25), (1.02, 1.25), (1.0, 2.42), (-1.0, 2.42)], 'glass', lift=.01, n=12, m=6); s.patch('front', [(-.8, 2.5), (.8, 2.5), (.8, 2.74), (-.8, 2.74)], 'dark', lift=.012, n=8, m=2); s.patch('front', [(-.55, 2.56), (.55, 2.56), (.55, 2.68), (-.55, 2.68)], 'amber', lift=.018, n=6, m=1)
    x = 4.35
    while x > -4.6: s.both('left', [(x, 1.32), (x - 1.12, 1.32), (x - 1.12, 2.35), (x, 2.35)], 'glass', lift=.006, n=4, m=4); x -= 1.2
    s.patch('rear', [(-.95, 1.5), (.95, 1.5), (.95, 2.4), (-.95, 2.4)], 'glass', lift=.01, n=8, m=4); s.both('left', [(4.75, .92), (-4.8, .92), (-4.8, 1.12), (4.75, 1.12)], 'paint2', lift=.006, n=30, m=1)
    for d in (3.95, -.35): s.patch('right', [(d, .5), (d - 1.1, .5), (d - 1.1, 2.4), (d, 2.4)], 'dark', lift=.012, n=4, m=6); [s.patch('right', [(d - .04 - k * .54, .56), (d - .52 - k * .54, .56), (d - .52 - k * .54, 2.34), (d - .04 - k * .54, 2.34)], 'glass', lift=.018, n=2, m=5) for k in (0, 1)]
    s.patch('front', [(-.26, .46), (.26, .46), (.26, .575), (-.26, .575)], 'plate', lift=.016, n=2, m=1); s.patch('rear', [(-.26, .62), (.26, .62), (.26, .735), (-.26, .735)], 'plate', lift=.016, n=2, m=1)
    s.box((-1.2, 0, 3.05), (2.6, 1.5, .22), 'white', 0, .05)
    for sd in (-1, 1): s.box((4.95, sd * 1.36, 2.1), (.1, .12, .42), 'black', 0, .03); s.box((4.9, sd * 1.28, 2.4), (.05, .22, .05), 'black', 0, 0)


# sections: x, height of the shoulder, half width there, height of the top, half width of the top
SEDAN = dict(sill=.2, r=.325, axles=(1.36, -1.34), tw=.21, side=(), panes=([(.6, .985), (-.44, 1.0), (-.44, 1.33), (-.0, 1.31)], [(-.52, 1.0), (-1.4, 1.015), (-1.13, 1.32), (-.52, 1.335)]), front=(4,), back=(7,), hard=(4, 8), detail=sedan, S=[
    (2.2, .58, .6, .64, .5), (2.1, .64, .8, .72, .62), (1.72, .76, .87, .83, .68), (1.0, .86, .895, .93, .7), (.74, .89, .9, .97, .69), (-.06, .92, .905, 1.39, .555), (-.66, .935, .905, 1.445, .575), (-1.2, .945, .9, 1.4, .55), (-1.82, .95, .885, 1.03, .63), (-2.16, .93, .84, 1.0, .66), (-2.31, .84, .78, .93, .6)])
HATCH = dict(sill=.21, r=.315, axles=(1.26, -1.24), tw=.2, side=(), panes=([(.72, 1.03), (-.38, 1.04), (-.38, 1.385), (.12, 1.36)], [(-.46, 1.04), (-1.5, 1.07), (-1.28, 1.37), (-.46, 1.39)]), front=(4,), back=(7,), hard=(4, 8), detail=hatch, S=[
    (1.95, .6, .58, .67, .46), (1.86, .68, .78, .78, .6), (1.55, .82, .845, .89, .66), (1.05, .9, .87, .98, .68), (.88, .93, .875, 1.02, .68), (.1, .96, .88, 1.44, .56), (-.46, .97, .88, 1.5, .575), (-1.24, 1.0, .875, 1.46, .55), (-1.84, 1.02, .82, 1.09, .62), (-1.98, .9, .78, .98, .6)])
SUV = dict(sill=.3, r=.37, axles=(1.38, -1.36), tw=.24, side=(), panes=([(.76, 1.16), (-.4, 1.17), (-.4, 1.585), (.2, 1.555)], [(-.48, 1.17), (-1.3, 1.18), (-1.3, 1.57), (-.48, 1.59)], [(-1.38, 1.18), (-1.86, 1.2), (-1.6, 1.55), (-1.38, 1.565)]), front=(4,), back=(7,), hard=(4, 8), lip='black', detail=suv, S=[
    (2.22, .82, .66, .92, .55), (2.14, .88, .85, .99, .68), (1.8, .97, .925, 1.05, .74), (1.1, 1.05, .945, 1.12, .76), (.9, 1.07, .95, 1.16, .76), (.2, 1.09, .95, 1.64, .625), (-.48, 1.1, .95, 1.7, .64), (-1.5, 1.12, .945, 1.67, .615), (-2.12, 1.13, .89, 1.2, .67), (-2.28, 1.0, .85, 1.1, .66)])
VAN = dict(sill=.32, r=.35, axles=(1.72, -1.6), tw=.22, side=(), panes=([(1.74, 1.25), (1.04, 1.26), (1.04, 1.93), (1.24, 1.93)],), front=(3,), back=(), hard=(3,), rail=.55, steel=True, lip='black', belly=1.0, detail=van, S=[
    (2.62, .84, .74, .96, .62), (2.54, .96, .94, 1.1, .78), (2.3, 1.08, .985, 1.2, .82), (2.02, 1.14, .995, 1.27, .84), (1.2, 1.17, 1.0, 2.1, .84), (.92, 1.18, 1.0, 2.2, .86), (-.6, 1.18, 1.0, 2.24, .87), (-2.3, 1.18, 1.0, 2.24, .87), (-2.68, 1.17, .98, 2.2, .85), (-2.74, 1.1, .95, 2.12, .82)])
PICKUP = dict(sill=.4, r=.39, axles=(1.68, -1.5), tw=.25, side=(), panes=([(1.1, 1.19), (.0, 1.2), (.0, 1.64), (.6, 1.61)], [(-.09, 1.2), (-.82, 1.21), (-.76, 1.62), (-.09, 1.645)]), front=(4,), back=(7,), hard=(4, 8), lip='black', detail=pickup, S=[
    (2.5, .86, .68, .97, .56), (2.42, .94, .88, 1.05, .7), (2.1, 1.02, .93, 1.11, .76), (1.46, 1.08, .945, 1.16, .78), (1.24, 1.1, .95, 1.19, .77), (.6, 1.12, .95, 1.7, .62), (-.05, 1.13, .95, 1.76, .635), (-.78, 1.14, .95, 1.72, .61), (-1.06, 1.15, .95, 1.21, .82), (-2.3, 1.15, .94, 1.2, .86), (-2.6, 1.12, .92, 1.18, .85)])
BUS = dict(sill=.36, r=.48, axles=(2.9, -2.7), tw=.3, side=(), front=(), back=(), rail=.6, steel=True, belly=1.0, edge=.12, lip='black', detail=bus, S=[
    (4.98, 1.1, 1.08, 2.75, 1.0), (4.88, 1.15, 1.23, 2.88, 1.1), (4.5, 1.2, 1.25, 2.93, 1.13), (1.5, 1.2, 1.25, 2.95, 1.13), (-1.5, 1.2, 1.25, 2.95, 1.13), (-4.6, 1.2, 1.25, 2.93, 1.13), (-4.9, 1.15, 1.23, 2.86, 1.1), (-4.98, 1.1, 1.15, 2.76, 1.04)])
MUSCLE = dict(sill=.19, r=.35, axles=(1.45, -1.38), tw=.27, side=(), panes=([(.46, 1.0), (-.8, 1.015), (-.8, 1.255), (-.16, 1.25)], [(-.88, 1.015), (-1.24, 1.02), (-1.0, 1.245), (-.88, 1.255)]), front=(4,), back=(6,), hard=(4, 7), shoulder=.7, detail=muscle, S=[
    (2.42, .64, .8, .74, .68), (2.34, .7, .88, .8, .74), (1.95, .8, .93, .9, .76), (1.1, .87, .945, .97, .76), (.62, .9, .95, 1.0, .74), (-.12, .93, .955, 1.33, .58), (-.78, .95, .965, 1.36, .585), (-1.62, .98, .96, 1.05, .68), (-2.2, .97, .93, 1.03, .74), (-2.42, .88, .88, .96, .72)])
def CAB(x, tail): return dict(sill=.62, r=.5, tw=.34, front=(1,), side=(), panes=([(x - .36, 1.58), (x - 1.16, 1.58), (x - 1.16, 2.35), (x - .36, 2.3)],), back=(), hard=(1,), rail=.7, belly=1.0, edge=.1, steel=True, lip='black', S=[
    (x, 1.42, 1.12, 1.52, 1.02), (x - .05, 1.5, 1.17, 1.62, 1.06), (x - .24, 1.52, 1.19, 2.62, 1.02), (x - 1.3, 1.52, 1.19, 2.76, 1.04), (x - 1.7, 1.52, 1.18, 2.76, 1.04), (x - 1.75, 1.5, 1.15, 2.72, 1.0)] if tail is None else tail)
car('muscle', MUSCLE); car('garbage', dict(CAB(3.6, None), axles=(2.75, -1.5, -2.7), detail=garbage)); car('firetruck', dict(CAB(3.7, None), axles=(2.85, -2.2), detail=firetruck)); car('rig', dict(CAB(3.2, None), axles=(2.35, -1.5, -2.65), detail=rig))
car('sedan', SEDAN); car('taxi', dict(SEDAN, detail=taxi)); car('police', dict(SEDAN, detail=police)); car('hatch', HATCH); car('suv', SUV); car('pickup', PICKUP); car('bus', BUS); car('van', VAN)
car('dolmus', dict(VAN, detail=lambda s, c, W: van(s, c, W, True))); car('ambulance', dict(VAN, detail=ambulance))
car('swat', dict(VAN, detail=swat, sill=.42, r=.42, tw=.28, S=[(x * 1.02, zb + .1, w * 1.1, zt + (.12 if zt < 1.4 else .3), wt * 1.12) for x, zb, w, zt, wt in VAN['S']]))


# ------------------------------------------------------------------ the player's sports car
def apex(src):
    """The Khronos Car Concept (CC-BY 4.0, prepared by the Godot study's build_car.py), thinned out, on the same palette, with a finished tail."""
    name = 'apex'
    if (name not in ONLY) if ONLY else os.path.exists(os.path.join(OUT, name + '.glb')): return
    bpy.ops.import_scene.gltf(filepath=src); M = __import__('mathutils').Matrix; ob = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}; turn = M.Rotation(-math.pi / 2, 4, 'Z')
    CELLOF = (('paint1', 'paint'), ('paint2', 'paint2'), ('glass', 'glass'), ('brakelight', 'tail'), ('signallight', 'amber'), ('headlight', 'head'), ('mirror', 'chrome'), ('hardware', 'chrome'), ('rim', 'rim'), ('tire', 'tyre'), ('disc', 'grey'), ('license', 'dark'))
    def unseen(bm):
        """Door linings, seats and brackets that no eye outside can reach."""
        t = BVHTree.FromBMesh(bm); R = random.Random(5); dirs = [Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(.15, 1))).normalized() for _ in range(26)]; out = []
        for f in bm.faces:
            c = f.calc_center_median()
            if not any(abs(d.dot(f.normal)) > .06 and t.ray_cast(c + d * .003, d, 6)[0] is None for d in dirs): out.append(f)
        bmesh.ops.delete(bm, geom=out, context='FACES'); return len(out)
    def keep_lines(o):
        """Panel gaps, colour borders and creases stay where they are; only the smooth skin is thinned out."""
        bm = bmesh.new(); bm.from_mesh(o.data); fixed = set()
        for e in bm.edges:
            if len(e.link_faces) != 2 or e.link_faces[0].material_index != e.link_faces[1].material_index or e.calc_face_angle(0) > .5: fixed.update(v.index for v in e.verts)
        bm.free(); g = o.vertex_groups.new(name='sade'); g.add([v.index for v in o.data.vertices if v.index not in fixed], 1, 'REPLACE'); g.add(list(fixed), 0, 'REPLACE')
    def take(names, new, target, at=None):
        bm = bmesh.new()
        for n in names:
            o = ob[n]; t = o.data.copy(); t.transform(turn @ (M.Identity(4) if at else o.matrix_world)); cells = [next((c for k, c in CELLOF if k in m.name.lower()), 'black') for m in t.materials]
            for q in t.polygons: q.material_index = CELL[cells[q.material_index]]
            for u in list(t.uv_layers): t.uv_layers.remove(u)                         # only the palette's own layer may reach the game
            bm.from_mesh(t)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); gone = unseen(bm) if not at else 0; n = sum(len(f.verts) - 2 for f in bm.faces); print('SADE', new, 'gorunmeyen', gone, 'kalan', n, flush=True); o = obj(new, bm); keep_lines(o)
        if n > target: apply(o, 'DECIMATE', ratio=target / n, use_collapse_triangulate=True, **({} if at else dict(vertex_group='sade', vertex_group_factor=4)))
        o.vertex_groups.clear()
        return o
    hub = {k: turn @ ob[k].matrix_world.translation for k in ob if k.startswith('Wheel') and not k.endswith('_Pad')}
    o = take([k for k in ('Body', 'DoorL', 'DoorR', 'Hood', 'Glass', 'Headlights', 'Taillights', 'Signals') if k in ob], 'apex_body', 40000); wh = take([k for k in ob if k == 'WheelFrontL'], 'apex_wheel', 4200, True)
    for k in list(ob.values()): bpy.data.objects.remove(k)
    s = Skin(o); W = max(abs(v.co.y) for v in o.data.vertices if v.co.z < .7)
    s.patch('rear', [(-.80, .475), (.80, .475), (.86, .665), (-.86, .665)], 'black', lift=.006, n=26, m=5)                       # the lamp panel over the whole width
    s.patch('rear', [(-.80, .618), (.80, .618), (.81, .645), (-.81, .645)], 'tail', lift=.016, n=26, m=1)
    for k in range(4): s.both('rear', [(.44 + k * .092, .515), (.51 + k * .092, .515), (.525 + k * .092, .596), (.455 + k * .092, .596)], 'tail' if k != 1 else 'amber', lift=.015, n=2, m=2)
    for k in range(9): s.patch('rear', [(-.40, .488 + k * .0125), (.40, .488 + k * .0125), (.40, .492 + k * .0125), (-.40, .492 + k * .0125)], 'grey', lift=.011, n=12, m=1)
    s.patch('rear', [(-.33, .325), (.33, .325), (.35, .455), (-.35, .455)], 'dark', lift=.004, n=8, m=3); s.patch('rear', [(-.26, .335), (.26, .335), (.26, .445), (-.26, .445)], 'plate', lift=.018, n=2, m=1)
    s.both('rear', [(.52, .3), (.80, .33), (.82, .43), (.56, .43)], 'dark', lift=.006, n=6, m=3)
    for k in range(4): s.both('rear', [(.55 + k * .003, .325 + k * .027), (.79, .345 + k * .025), (.79, .351 + k * .025), (.55 + k * .003, .331 + k * .027)], 'grey', lift=.013, n=5, m=1)
    xr = min((h.x for h in (s.hit((-9, y, .2), (1, 0, 0))[0] for y in (-.5, 0, .5)) if h), default=-2.1)
    s.box((xr + .12, 0, .165), (.34, 1.16, .1), 'dark', .16, .01)                                                              # diffuser with fins and twin exhausts
    for y in (-.5, -.3, -.1, .1, .3, .5): s.box((xr + .1, y, .15), (.4, .014, .13), 'black', .16, 0)
    for sd in (-1, 1):
        for r0, r1, d, c in ((.058, .058, .2, 'chrome'), (.047, .047, .206, 'dark')):
            q = bmesh.ops.create_cone(s.bm, segments=22, radius1=r0, radius2=r1, depth=d, cap_ends=True, matrix=M.Translation((xr + .05, sd * .4, .245)) @ M.Rotation(math.pi / 2, 4, 'Y'))
            for f in {f for v in q['verts'] for f in v.link_faces}: f.material_index = CELL[c]
    o = join(o, s.bm); o.name = o.data.name = 'apex_body'; rad = max(v.co.z for v in wh.data.vertices); k = 27 / 5.9 / (max(v.co.x for v in o.data.vertices) - min(v.co.x for v in o.data.vertices)); ax = sorted({round(h.x, 2) for h in hub.values()}, reverse=True); ax = [ax[0], ax[-1]]; track = max(abs(h.y) for h in hub.values())
    occlusion(o, [(x, sd * track, rad, .24) for x in ax for sd in (-1, 1)]); finish(o, 40)
    far = o.copy(); far.data = o.data.copy(); far.name = far.data.name = 'apex_far'; SCENE.collection.objects.link(far); n = sum(len(p.vertices) - 2 for p in o.data.polygons); apply(far, 'DECIMATE', ratio=1500 / n, use_collapse_triangulate=True); occlusion(wh, []); finish(wh, 40)
    if sum(v.co.y for v in wh.data.vertices if abs(v.co.z) < .1 and abs(v.co.x) < .1) < 0: wh.data.transform(M.Rotation(math.pi, 4, 'Z')); print('teker cevrildi')
    for q in (o, far, wh): q.data.transform(M.Scale(k, 4))
    xs = [v.co.x for v in o.data.vertices]; o['axles'] = [float(x * k) for x in ax]; o['r'] = rad * k; o['track'] = track * k; o['L'] = max(xs) - min(xs); o['W'] = 2 * W * k; o['H'] = max(v.co.z for v in o.data.vertices); o['cx'] = (max(xs) + min(xs)) / 2
    print('ARABA apex govde', n, 'teker', len(wh.data.polygons), [round(o[q], 2) for q in ('L', 'W', 'H', 'r', 'track')], [round(x, 2) for x in o['axles']], flush=True)
    if PREVIEW: preview((.36, .8), 50)
    export(name)


# ------------------------------------------------------------------ the doom buggy: a tube frame, two seats and an open V8
def buggy():
    name = 'buggy'
    if (name not in ONLY) if ONLY else os.path.exists(os.path.join(OUT, name + '.glb')): return
    M = __import__('mathutils').Matrix; s = Skin.__new__(Skin); s.bm = bmesh.new(); r, tw, ax, track = .43, .36, (1.22, -1.16), .86
    def faces_of(vs, cell):
        for f in {f for v in vs for f in v.link_faces}: f.material_index = CELL[cell]
    def tube(pts, rad, cell, n=8):
        P = [Vector(p) for p in pts]; rings = []; up = Vector((0, 0, 1))
        for i, p in enumerate(P):
            d = ((P[i + 1] - p).normalized() if i + 1 < len(P) else Vector()) + ((p - P[i - 1]).normalized() if i else Vector()); d.normalize(); a = d.cross(up if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); b = d.cross(a)
            rings.append([s.bm.verts.new(p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * rad) for k in range(n)])
        for A_, B_ in zip(rings, rings[1:]):
            for k in range(n): s.bm.faces.new((A_[k], A_[(k + 1) % n], B_[(k + 1) % n], B_[k])).material_index = CELL[cell]
        for ring in (rings[0], rings[-1]): s.bm.faces.new(ring).material_index = CELL['dark']
    def pair(pts, rad, cell, n=8):
        for sd in (-1, 1): tube([(x, y * sd, z) for x, y, z in pts], rad, cell, n)
    def cone(at, r0, r1, d, cell, turn=(0, 0), seg=18):
        q = bmesh.ops.create_cone(s.bm, segments=seg, radius1=r0, radius2=r1, depth=d, cap_ends=True, matrix=M.Translation(at) @ M.Rotation(turn[1], 4, 'Z') @ M.Rotation(turn[0], 4, 'Y')); faces_of(q['verts'], cell)
    def loft(rows, cell):
        """Closed skin through sections (x, half width, bottom, top, bevel)."""
        R_ = []
        for x, w, z0, z1, c in rows: R_.append([s.bm.verts.new((x, y, z)) for y, z in ((-w + c, z0), (w - c, z0), (w, z0 + c), (w, z1 - c * 1.6), (w - c * 2.2, z1), (-w + c * 2.2, z1), (-w, z1 - c * 1.6), (-w, z0 + c))])
        fs = []
        for A_, B_ in zip(R_, R_[1:]):
            for k in range(8): fs.append(s.bm.faces.new((A_[k], A_[(k + 1) % 8], B_[(k + 1) % 8], B_[k])))
        for ring in (R_[0], R_[-1]): fs.append(s.bm.faces.new(ring))
        for f in fs: f.material_index = CELL[cell]
    s.box((-.1, 0, .33), (2.9, .84, .05), 'dark'); s.box((1.42, 0, .37), (.34, .6, .04), 'grey', .5)                                     # floor and skid plate
    loft([(1.66, .17, .42, .56, .03), (1.45, .25, .38, .66, .045), (1.05, .34, .35, .77, .06), (.62, .43, .34, .84, .06), (.42, .47, .34, .87, .05)], 'paint')          # nose
    loft([(1.52, .055, .66, .672, .004), (1.05, .075, .77, .782, .004), (.62, .09, .84, .852, .004), (.44, .095, .868, .88, .004)], 'black')                       # stripe with vents
    for k in range(4): s.box((.98 - k * .11, .2, .795 + k * .018), (.05, .15, .012), 'dark', .16, 0); s.box((.98 - k * .11, -.2, .795 + k * .018), (.05, .15, .012), 'dark', .16, 0)
    for sd in (-1, 1):                                                                                                               # side pods, seats
        L0 = len(s.bm.verts); s.bm.verts.ensure_lookup_table(); loft([(.42, .06, .34, .84, .02), (.1, .085, .34, .66, .025), (-.45, .1, .34, .62, .03), (-.82, .07, .36, .7, .025)], 'paint'); s.bm.verts.ensure_lookup_table()
        for v in s.bm.verts[L0:]: v.co.y += sd * .43
        s.box((-.12, sd * .2, .44), (.46, .32, .1), 'black', -.12, .03); s.box((-.41, sd * .2, .72), (.1, .32, .56), 'black', -.24, .035); s.box((-.13, sd * .2, .495), (.36, .2, .025), 'red', -.12); s.box((-.355, sd * .2, .72), (.03, .2, .44), 'red', -.24); s.box((-.5, sd * .2, 1.05), (.08, .2, .13), 'black', -.24, .03)
        for dy in (-.07, .07): s.box((-.33, sd * .2 + dy, .8), (.02, .035, .36), 'amber', -.24, 0)
    s.box((.36, 0, .82), (.16, .82, .12), 'black', .3, .03)
    for y in (-.26, -.14): cone((.275, y, .85), .045, .045, .02, 'white', (math.pi / 2 - .3, 0), 14)
    rim = [Vector((.13, -.2, .84)) + Vector((-math.sin(a) * .06, math.cos(a) * .15, math.sin(a) * .138)) for a in (2 * math.pi * k / 16 for k in range(17))]; tube(rim, .014, 'black', 6); tube([(.13, -.2, .84), (.36, -.2, .76)], .02, 'grey', 6); s.box((.13, -.2, .84), (.02, .27, .03), 'grey', .4, 0)
    C = 'paint2'                                                                                                                      # the cage
    pair([(.44, .46, .8), (.12, .43, 1.31), (.05, .42, 1.35), (-.44, .42, 1.38), (-.52, .43, 1.33), (-.56, .47, .4)], .027, C); pair([(-.46, .42, 1.37), (-1.5, .36, .84), (-1.72, .35, .72), (-1.74, .35, .5), (-.56, .46, .4)], .025, C)
    pair([(.44, .47, .8), (.42, .48, .42), (-.56, .48, .38)], .025, C); pair([(-.56, .455, .86), (.43, .475, .72)], .022, C); pair([(.44, .46, .8), (1.3, .24, .74), (1.66, .2, .62)], .022, C)
    for a, b in (((.08, .42, 1.34), (.08, -.42, 1.34)), ((-.46, .42, 1.37), (-.46, -.42, 1.37)), ((-.55, .45, .88), (-.55, -.45, .88)), ((-1.72, .35, .72), (-1.72, -.35, .72)), ((-1.73, .35, .5), (-1.73, -.35, .5)), ((-.46, .42, 1.37), (-.56, -.47, .5)), ((-.46, -.42, 1.37), (-.56, .47, .5)), ((.08, .42, 1.34), (-.46, 0, 1.375)), ((.08, -.42, 1.34), (-.46, 0, 1.375))): tube([a, b], .021, C)
    tube([(1.5, -.5, .4), (1.74, -.42, .44), (1.8, -.3, .47), (1.8, .3, .47), (1.74, .42, .44), (1.5, .5, .4)], .032, C); tube([(1.5, -.3, .62), (1.76, -.24, .7), (1.76, .24, .7), (1.5, .3, .62)], .026, C); pair([(1.8, .2, .47), (1.76, .2, .7)], .022, C)
    s.box((-1.08, 0, .56), (.62, .36, .36), 'grey', 0, .03); s.box((-1.45, 0, .5), (.24, .28, .26), 'dark', 0, .03)                   # V8 with blower, stacks and headers
    for sd in (-1, 1):
        s.bm.verts.ensure_lookup_table(); L0 = len(s.bm.verts); s.box((0, 0, 0), (.6, .16, .2), 'grey', 0, .02); s.box((0, 0, .115), (.56, .13, .05), 'red', 0, .02); s.bm.verts.ensure_lookup_table(); m = M.Translation((-1.08, sd * .2, .76)) @ M.Rotation(-sd * .7, 4, 'X')
        for v in s.bm.verts[L0:]: v.co = m @ v.co
        for k in range(4): x = -.86 - k * .145; tube([(x, sd * .27, .7), (x - .02, sd * .38, .66), (x - .1, sd * .4, .56), (-1.5, sd * .4, .52)], .026, 'chrome', 7)
        tube([(-1.38, sd * .4, .52), (-1.72, sd * .42, .56), (-1.92, sd * .42, .78), (-2.02, sd * .42, 1.1)], .062, 'chrome', 14); tube([(-1.99, sd * .42, 1.02), (-2.025, sd * .42, 1.115)], .05, 'dark', 12)
    s.box((-1.08, 0, .86), (.46, .2, .12), 'chrome', 0, .03); s.box((-1.08, 0, .97), (.4, .24, .13), 'black', 0, .03)
    for k in range(3): s.box((-.94 - k * .14, 0, 1.075), (.1, .2, .1), 'red', 0, .02); s.box((-.885 - k * .14, 0, 1.08), (.014, .15, .065), 'dark', 0, 0)
    cone((-.74, 0, .62), .12, .12, .04, 'black', (math.pi / 2, 0)); cone((-.74, 0, .86), .07, .07, .04, 'black', (math.pi / 2, 0)); tube([(-.72, .11, .62), (-.72, .065, .87)], .012, 'dark', 5); tube([(-.72, -.11, .62), (-.72, -.065, .87)], .012, 'dark', 5)
    for x in ax:                                                                                                                      # arms, springs, hubs
        y0 = .3 if x > 0 else .34
        for z in (.36, .52): pair([(x + .24, y0, z), (x, track - .16, .41)], .018, 'grey', 6); pair([(x - .24, y0, z), (x, track - .16, .41)], .018, 'grey', 6)
        pair([(x, y0 - .02, .82 if x > 0 else .92), (x, track - .22, .46)], .024, 'chrome', 8); pair([(x, y0 + .06, .75 if x > 0 else .84), (x, track - .28, .52)], .05, 'amber', 10); pair([(x, track - .2, .43), (x, track - .06, .43)], .09, 'dark', 12)
    for y in (-.3, -.12, .12, .3): cone((.115, y, 1.43), .07, .07, .06, 'black', (math.pi / 2, 0)); cone((.15, y, 1.43), .058, .058, .012, 'head', (math.pi / 2, 0)); tube([(.09, y, 1.35), (.11, y, 1.4)], .014, 'black', 5)
    for y in (-.3, .3): cone((1.6, y, .74), .105, .09, .1, 'black', (-math.pi / 2, 0)); cone((1.655, y, .74), .088, .088, .014, 'head', (math.pi / 2, 0)); cone((-1.755, y, .72), .055, .055, .03, 'black', (math.pi / 2, 0)); cone((-1.775, y, .72), .044, .044, .012, 'tail', (math.pi / 2, 0))
    s.box((-1.77, 0, .6), (.012, .4, .11), 'plate', 0, 0)
    q = bmesh.ops.create_uvsphere(s.bm, u_segments=14, v_segments=9, radius=1, matrix=M.Translation((1.2, 0, .86)) @ M.Diagonal((.095, .08, .085, 1))); faces_of(q['verts'], 'white'); s.box((1.265, 0, .785), (.07, .085, .06), 'white', 0, .015)          # the skull on the bonnet
    for sd in (-1, 1): q = bmesh.ops.create_uvsphere(s.bm, u_segments=8, v_segments=6, radius=.024, matrix=M.Translation((1.277, sd * .034, .85))); faces_of(q['verts'], 'dark')
    for k in range(4): s.box((1.302, -.027 + k * .018, .785), (.004, .004, .05), 'dark', 0, 0)
    bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces); o = obj('buggy_body', s.bm); o.data.name = 'buggy_body'; tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    occlusion(o, [(x, sd * track, r, tw) for x in ax for sd in (-1, 1)]); finish(o, 38)
    far = o.copy(); far.data = o.data.copy(); far.name = far.data.name = 'buggy_far'; SCENE.collection.objects.link(far); apply(far, 'DECIMATE', ratio=min(1, 1500 / tris), use_collapse_triangulate=True)
    wh = wheel(r, tw, 6); bm = bmesh.new(); bm.from_mesh(wh.data)                                                                        # off-road tread
    for k in range(22):
        for sd in (-1, 1):
            a = 2 * math.pi * (k + (.5 if sd > 0 else 0)) / 22; c = bmesh.ops.create_cube(bm, size=1, matrix=M.Rotation(a, 4, 'Y') @ M.Translation((0, sd * tw * .26, r + .008)) @ M.Rotation(sd * .35, 4, 'Z') @ M.Diagonal((.055, tw * .42, .034, 1)))
            for f in {f for v in c['verts'] for f in v.link_faces}: f.material_index = CELL['tyre']
    bm.to_mesh(wh.data); bm.free(); wh.name = wh.data.name = 'buggy_wheel'; occlusion(wh, []); finish(wh, 40)
    xs = [v.co.x for v in o.data.vertices]; o['axles'] = [float(x) for x in ax]; o['r'] = r + .02; o['track'] = track; o['L'] = max(xs) - min(xs); o['W'] = 2 * (track + tw / 2); o['H'] = 1.4; o['cx'] = (max(xs) + min(xs)) / 2
    print('ARABA buggy govde', tris, 'teker', sum(len(p.vertices) - 2 for p in wh.data.polygons), [round(o[k], 2) for k in ('L', 'W', 'H')], flush=True)
    if PREVIEW: preview()
    export(name)


buggy()
apex(os.environ.get('HERO', '../stack-drift-godot/assets/car/hero.glb'))
