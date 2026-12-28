"""Cuts the authored Rightful Renowner into rigid pieces that can move.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/renowner/cut_renowner.py

The source art (assets/source/rightful-renowner) came already split, but along ragged lines and with nothing behind them:
his hands shattered and his sword bent the moment he moved. Joined up again he is one closed surface, so here he is cut
where he would really move (waist, neck, shoulders, elbows, wrists), every cut is closed, and each piece is set down
about its own joint. What he never had (an arm long enough to swing, a grip, a blade that is the same on both sides) is
built in client/worlds/renownerFigure.mjs, from the same measures.

Measures are the source's own metres: x across (his left +), y up, z the way he faces.
"""
import json, math, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SOURCE = os.path.join(ROOT, 'assets/source/rightful-renowner/Rightful_Renowner_GameReady_PBR.glb')
OUT = os.path.join(ROOT, 'client/assets/props/rightful-renowner/rightful-renowner.glb')

# (Blender holds a glTF turned: its x, -z, y)
B = lambda p: Vector((p[0], -p[2], p[1]))
G = lambda v: Vector((v[0], v[2], -v[1]))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
bpy.context.scene.frame_set(0)
source = {o.name.replace('Renowner_', ''): o for o in bpy.data.objects if o.type == 'MESH'}
for o in source.values():
    o.animation_data_clear()
material = source['Sword'].data.materials[0]


def islands(bm):
    seen, out = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        stack, part = [v], []
        seen.add(v)
        while stack:
            a = stack.pop()
            part.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        out.append(part)
    return out


def joined(names, keep):
    """The named source meshes as one surface, with only the islands `keep` likes."""
    bm = bmesh.new()
    for name in names:
        me = source[name].data.copy()
        me.transform(source[name].matrix_world)
        bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    for part in islands(bm):
        if not keep(part):
            bmesh.ops.delete(bm, geom=part, context='VERTS')
    return bm


def mesh_object(bm, name):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    me.materials.clear()
    me.materials.append(material)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


FIGURE = [n for n in source if n not in ('Pedestal_Base', 'Interaction_Carpet', 'Dispenser_Housing', 'Dispenser_Hatch', 'Dispenser_Tray', 'Token')]
body = joined(FIGURE + ['Pedestal_Base'], lambda part: len(part) != 178)

# the surface as it was, for the shading of what is cut from it
bpy.ops.object.select_all(action='DESELECT')
for name in FIGURE + ['Pedestal_Base']:
    copy = source[name].copy()
    copy.data = source[name].data.copy()
    copy.parent = None
    copy.matrix_world = source[name].matrix_world.copy()
    bpy.context.scene.collection.objects.link(copy)
    copy.select_set(True)
    bpy.context.view_layer.objects.active = copy
bpy.context.view_layer.update()
bpy.ops.object.join()
before = bpy.context.object
before.data.transform(before.matrix_world)
before.matrix_world = Matrix.Identity(4)

def slice_at(bm, at, normal, box):
    """Parts the surface along a plane, but only inside a box: [x0, x1, y0, y1, z0, z1]."""
    x0, x1, y0, y1, z0, z1 = box
    def inside(f):
        p = G(f.calc_center_median())
        return x0 <= p.x <= x1 and y0 <= p.y <= y1 and z0 <= p.z <= z1
    faces = [f for f in bm.faces if inside(f)]
    geom = faces + list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts})
    cut = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=B(at), plane_no=B(normal))['geom_cut']
    edges = [e for e in cut if isinstance(e, bmesh.types.BMEdge)]
    bmesh.ops.split_edges(bm, edges=edges)
    return len(edges)


# Where he bends. ARM points are for the arm at -x; the other is its mirror.
WAIST = 2.70
SHOULDER, ELBOW, WRIST = Vector((-0.60, 3.42, -0.02)), Vector((-0.68, 2.96, 0.27)), Vector((-0.235, 3.05, 0.575))
FORE = (WRIST - ELBOW).normalized()
HILT = Vector((0.0, 3.09, 0.60))


def mirrored(v):
    return Vector((-v.x, v.y, v.z))


print('deck', slice_at(body, (0, 2.035, 0), (0, 1, 0), (-0.72, 0.72, 1.7, 2.3, -0.47, 0.45)))
# the waist: under his belt, but round the stone tail that hangs down his back, which is his back's
print('waist', slice_at(body, (0, WAIST, 0), (0, 1, 0), (-0.75, 0.75, WAIST - 0.4, WAIST + 0.4, -0.49, 0.52)))
print('neck', slice_at(body, (0, 3.655, 0), (0, 1, 0), (-0.2, 0.2, 3.5, 3.8, -0.26, 0.125)))
for s in (1, -1):
    m = (lambda v: v) if s > 0 else mirrored
    span = lambda a, b: (a, b) if s > 0 else (-b, -a)
    n = m(Vector((0.953, 0.245, -0.176)))
    print('shoulder', slice_at(body, m(Vector((-0.44, 3.60, -0.08))), n, (*span(-0.75, -0.2), 3.0, 3.9, -0.5, 0.45)))
    print('socket', slice_at(body, m(Vector((-0.47, 3.4, 0))), m(Vector((1, 0, 0))), (*span(-0.62, -0.33), 2.9, 3.64, -0.4, 0.21)))
    print('upper', slice_at(body, m(Vector((-0.66, 3.135, 0.17))), m(Vector((0.08, 0.86, -0.50))), (*span(-0.95, -0.4), 2.8, 3.4, -0.3, 0.5)))
    print('cuff', slice_at(body, m(ELBOW + FORE * 0.055), m(FORE), (*span(-1.0, -0.42), 2.6, 3.25, 0.0, 0.7)))
    print('wrist', slice_at(body, m(ELBOW + FORE * 0.475), m(FORE), (*span(-0.42, -0.1), 2.8, 3.3, 0.3, 0.75)))


# ------------------------------------------------------------------------------------------------ which piece is what
def box_of(part):
    p = [G(v.co) for v in part]
    return [min(q[k] for q in p) for k in range(3)], [max(q[k] for q in p) for k in range(3)]


def name_of(lo, hi, count):
    mid = [(a + b) / 2 for a, b in zip(lo, hi)]
    if hi[1] < 2.045:
        return 'plinth' if count > 20 else None
    if hi[1] < 2.71 and count != 16:
        return 'skirt'
    if lo[1] < 1.6 or (count in (16, 34) and abs(mid[0]) < 0.05):
        return 'hands'
    if lo[1] > 3.6:
        return 'head'
    if count < 30:
        return None
    if lo[0] < -0.4 and hi[0] < -0.2 or lo[0] > 0.2:
        if lo[0] > 0:
            return None  # (his left arm is the mirror of his right)
        return 'pauldron' if hi[1] > 3.5 else 'forearm' if hi[2] > 0.5 else 'elbow'
    return 'trunk'


named = {}
for part in islands(body):
    name = name_of(*box_of(part), len(part))
    if name:
        named.setdefault(name, []).append(set(part))
print({k: [len(p) for p in v] for k, v in named.items()})

# A cut is closed with a flat of the darkest thing in the picture.
DARK, HIDE = (775 / 1024, 1 - 690 / 1024), (565 / 1024, 1 - 262 / 1024)


def piece(name, bm=None):
    verts = set().union(*named[name]) if bm is None else None
    out = (bm or body).copy()
    if verts is not None:
        body.verts.index_update()
        keep = {v.index for v in verts}
        out.verts.ensure_lookup_table()
        bmesh.ops.delete(out, geom=[v for v in out.verts if v.index not in keep], context='VERTS')
    return out


def close(bm, flat=DARK):
    uv = bm.loops.layers.uv.active
    edges = [e for e in bm.edges if e.is_boundary]
    made = bmesh.ops.holes_fill(bm, edges=edges, sides=0)['faces'] if edges else []
    made = bmesh.ops.triangulate(bm, faces=made)['faces'] if made else []
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in made:
        for l in f.loops:
            l[uv].uv = flat
    return bm


def clip(bm, at, normal):
    """Keeps what is behind the plane."""
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=B(at), plane_no=B(normal), clear_outer=True)
    return bm


made = {}


def finish(bm, name, frame, flat=DARK):
    """Shaded as it was, then stood in its joint's own space. frame: native to joint."""
    o = mesh_object(close(bm, flat) if flat else bm, name)
    m = o.modifiers.new('shade', 'DATA_TRANSFER')
    m.object = before
    m.use_loop_data = True
    m.data_types_loops = {'CUSTOM_NORMAL'}
    m.loop_mapping = 'POLYINTERP_NEAREST'
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)
    turn = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))).to_4x4()   # Blender to glTF
    o.data.transform(turn.inverted() @ frame @ turn)
    made.setdefault(name, []).append(o)
    return o


def at(p):
    return Matrix.Translation(-Vector(p))


def limb(start, down, side):
    """The space of a limb hung along -y from `start`, its hinge along x (RenownerModel.mjs poses it so)."""
    y = -down.normalized()
    z = side.cross(y).normalized()
    x = y.cross(z)
    return Matrix((x, y, z)).to_4x4() @ Matrix.Translation(-start)


axis = (WRIST - SHOULDER).normalized()
out = ELBOW - SHOULDER
hinge = axis.cross(out - axis * out.dot(axis)).normalized()

finish(piece('plinth'), 'plinth', at((0, 0, 0)), None)   # (open on top, where he stands, and at the slot)
finish(piece('skirt'), 'skirt', at((0, 2.04, 0)))
finish(piece('trunk'), 'trunk', at((0, 2.82, -0.12)))
finish(piece('head'), 'head', at((0, 3.64, 0)))
finish(piece('pauldron'), 'pauldron', at(SHOULDER))

# The gauntlet's cuff was painted against his chest, so one side of it is soot. The good half is kept, straightened about
# its own middle, and turned about to make the other.
picture = next(n.image for n in material.node_tree.nodes if n.type == 'TEX_IMAGE' and 'diffuse' in n.image.name.lower())
width, height = picture.size
pixels = list(picture.pixels)


def light_of(bm, f):
    uv = bm.loops.layers.uv.active
    u, v = (sum(l[uv].uv[k] for l in f.loops) / len(f.loops) for k in (0, 1))
    i = (min(height - 1, int((v % 1) * height)) * width + min(width - 1, int((u % 1) * width))) * 4
    return sum(pixels[i:i + 3]) / 3


frame = limb(ELBOW, WRIST - ELBOW, hinge)
turn = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))).to_4x4()
cuff = piece('forearm')
cuff.transform(turn.inverted() @ frame @ turn)
ys = [G(v.co).y for v in cuff.verts]
def middle(lo, hi):
    ring = [G(v.co) for v in cuff.verts if lo <= G(v.co).y <= hi]
    return [(min(p[k] for p in ring) + max(p[k] for p in ring)) / 2 for k in (0, 2)]
top, foot = max(ys), min(ys)
m0, m1 = middle(top - 0.12, top), middle(foot, foot + 0.1)
for v in cuff.verts:
    p = G(v.co)
    k = (top - p.y) / (top - foot)
    v.co = B((p.x - (m0[0] + (m1[0] - m0[0]) * k), p.y, p.z - (m0[1] + (m1[1] - m0[1]) * k)))
cuff.normal_update()
best = max(range(36), key=lambda i: sum(min(0.45, light_of(cuff, f)) * f.calc_area() for f in cuff.faces
                                        if (lambda p: p.x * math.sin(i * math.pi / 18) + p.z * math.cos(i * math.pi / 18))(G(f.calc_center_median())) > 0))
for part in islands(cuff):
    if len(part) < 60:
        bmesh.ops.delete(cuff, geom=part, context='VERTS')
way = Vector((math.sin(best * math.pi / 18), 0, math.cos(best * math.pi / 18)))
print('the cuff is clean toward', best * 10, 'degrees')
half = clip(clip(cuff, (0, 0, 0), -way), (0, top - 0.035, 0), (0, 1, 0))
# (the two halves must meet: at every height its two raw edges are set the same distance from the middle)
across = Vector((way.z, 0, -way.x))
edge = [G(v.co) for v in half.verts if abs(G(v.co).dot(way)) < 1e-3 and v.is_boundary]
sides = [sorted((p.y, p.dot(across)) for p in edge if (p.dot(across) > 0) == right) for right in (True, False)]


def reach(side, y):
    before = [q for q in side if q[0] <= y] or side[:1]
    after = [q for q in side if q[0] >= y] or side[-1:]
    (y0, u0), (y1, u1) = before[-1], after[0]
    return u0 if y1 - y0 < 1e-6 else u0 + (u1 - u0) * (y - y0) / (y1 - y0)


for v in half.verts:
    p = G(v.co)
    v.co = B(p - across * ((reach(sides[0], p.y) + reach(sides[1], p.y)) / 2))
both = half.copy()
spun = bpy.data.meshes.new('spun')
half.to_mesh(spun)
spun.transform(turn.inverted() @ Matrix.Rotation(math.pi, 4, 'Y') @ turn)
both.from_mesh(spun)
bmesh.ops.remove_doubles(both, verts=[v for v in both.verts if v.is_boundary and abs(G(v.co).dot(way)) < 1e-3], dist=0.022)
print('gauntlet cuff: open edges', sum(e.is_boundary for e in both.edges))
o = mesh_object(close(both), 'vambrace')
for poly in o.data.polygons:
    poly.use_smooth = True
o.data.set_sharp_from_angle(angle=math.radians(32))
made['vambrace'] = [o]

# the fist: the one at -x, and the fingers in front of it, off the hilt
hands = piece('hands')
fist = clip(clip(clip(hands.copy(), (0, 2.945, 0), (0, -1, 0)), (0, 3.245, 0), (0, 1, 0)), (0.085, 0, 0), (1, 0, 0))
back = Vector((WRIST.x - HILT.x, 0, WRIST.z - 0.10 - HILT.z)).normalized()
y = Vector((0, 1, 0))
z = -back
finish(fist, 'fist', Matrix((y.cross(z), y, z)).to_4x4() @ at(HILT), HIDE)

# the guard and its jewel, in front and, turned about, behind; and the pommel
for turned in (False, True):
    spin = Matrix.Rotation(math.pi, 4, 'Y') if turned else Matrix.Identity(4)
    upper = clip(clip(clip(hands.copy(), (0, 2.757, 0), (0, -1, 0)), (0, 2.945, 0), (0, 1, 0)), (0, 0, HILT.z - 0.02), (0, 0, -1))
    lower = clip(clip(clip(clip(hands.copy(), (0, 2.757, 0), (0, 1, 0)), (0, 2.635, 0), (-1, -1, 0)), (0, 2.635, 0), (1, -1, 0)), (0, 0, HILT.z - 0.02), (0, 0, -1))
    for bm in (upper, lower):
        for part in islands(bm):      # (what else of his hands hangs so low)
            lo, hi = box_of(part)
            if lo[1] > 2.86 or hi[0] < -0.02 and lo[1] > 2.8 or lo[0] > 0.02 and lo[1] > 2.8:
                bmesh.ops.delete(bm, geom=part, context='VERTS')
        finish(bm, 'guard', spin @ at((0, 2.80, HILT.z)))
finish(clip(hands.copy(), (0, 3.325, 0), (0, -1, 0)), 'pommel', at((0, 3.325, HILT.z)))

# the dispenser's own pieces, each where it hangs
for name, new in (('Dispenser_Housing', 'housing'), ('Dispenser_Hatch', 'hatch'), ('Dispenser_Tray', 'tray')):
    o = source[name]
    me = o.data.copy()
    me.transform(Matrix.Diagonal(o.matrix_world.to_scale()).to_4x4())
    d = bpy.data.objects.new(new, me)
    bpy.context.scene.collection.objects.link(d)
    d.location = o.matrix_world.to_translation()
    made[new] = [d]

keep = set()
for name, objects in made.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = f'renowner_{name}'
    o.data.validate(clean_customdata=False)
    keep.add(o)
    print(name, len(o.data.vertices), 'verts', len(o.data.polygons), 'faces', [round(v, 2) for v in o.dimensions])
for o in list(bpy.data.objects):
    if o not in keep:
        bpy.data.objects.remove(o)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='WEBP', export_image_quality=88, export_animations=False, export_yup=True)
print('wrote', OUT, os.path.getsize(OUT))
