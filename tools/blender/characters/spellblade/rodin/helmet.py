"""helmet.py -- the sculpt's helmet made even (part of plates.py).

Rodin turned the helmet 14 degrees off the way the knight faces and set it 2 cm off the neck, one eye a clean pane and
the other torn. It is turned square to the head and centred; the bolt, the slot and the grooves on its cheek, which stood
off it like an ear, are ironed flat, in the metal and in the paint; and that half, the one with the clean eye, becomes
both. The crest is built again as the concept's stack of blocks, over the sculpt's own outline.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

TURN = 13.9            # degrees: how far the sculpt's own plane of symmetry stands off the knight's (found by reflection)
OFF = -0.020           # metres: and how far beside the middle
LIFT = 0.0268          # metres: how much higher the exported body stands; every height below is the finished file's
PARTS = ("HelmetShell", "HelmetJaw", "Visor")
WELD = 2e-4
# the cheek, squared (metres, rest): how far out it starts, its reach back and forward, down and up; the seam across it
# (height at y = 0, and its rise toward the back), and the bolt
CHEEK = {"out": 0.085, "y": (-0.100, 0.152), "z": (1.660, 1.850)}
SEAM = (1.783, -0.15)
MARK_OUT = 0.060
MARKS = ((0.076, 0.141, 1.712, 1.779), (-0.058, 0.018, 1.742, 1.828))   # the bolt and the slot: (y from, to, z from, to)
IRON = (0.075, 0.007)  # the paint there: the median of what lies this far along the cheek and this far up or down it
GLOW = {"out": 0.098, "y": 0.152, "shade": 0.105}      # beyond this from the middle, and behind this, the helmet is plate and not visor
FLAT = 0.06            # how far from the middle the plates run flat across it
# the crest's blocks in profile (y, z), front to back, and half their width
CREST = (
    (((0.112, 1.900), (0.112, 1.996), (0.022, 1.998), (-0.022, 1.972), (-0.022, 1.900)), 0.053),
    (((0.000, 1.900), (-0.012, 1.978), (-0.094, 1.944), (-0.082, 1.900), (-0.050, 1.860)), 0.049),
    (((-0.030, 1.900), (-0.088, 1.915), (-0.114, 1.896), (-0.100, 1.826), (-0.045, 1.815)), 0.045),
    (((-0.045, 1.850), (-0.112, 1.838), (-0.130, 1.768), (-0.115, 1.730), (-0.066, 1.734)), 0.052),
)
CHAMFER = 0.007
BAND = ((0.100, 1.9525), (0.160, 1.9235), 0.050)   # the brow band under the crest's front edge: (y, z) back, front; half width
CHIN = 1.612            # below this the helmet's blue is the light painted under its chin
NECK_BLUE = 1.50       # above this the body's blue is the visor's light painted on the neck


def _image(me):
    return next(n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image)


def _pixels(image) -> np.ndarray:
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def _cheek(p) -> bool:
    return p.x < -CHEEK["out"] and CHEEK["y"][0] < p.y < CHEEK["y"][1] and CHEEK["z"][0] < p.z < CHEEK["z"][1]


def _cut_marks(bm, image) -> int:
    """The bolt and the slot cut out of the cheek, and the plate closed over them: flat, in the plate's own paint."""
    uv = bm.loops.layers.uv.active
    px = _pixels(image)
    h, w = px.shape[:2]

    def texel(f):
        return sum((loop[uv].uv for loop in f.loops), Vector((0, 0))) / len(f.loops)

    def paint(f):
        u = texel(f)
        return px[int(u.y % 1 * h) % h, int(u.x % 1 * w) % w, :3]
    made = 0
    for y0, y1, z0, z1 in MARKS:
        # (scored round first: the sculpt's triangles there are as long as the cheek)
        for co, no in (((0, y0, 0), (0, 1, 0)), ((0, y1, 0), (0, 1, 0)), ((0, 0, z0), (0, 0, 1)), ((0, 0, z1), (0, 0, 1))):
            side = [f for f in bm.faces if all(v.co.x < -MARK_OUT for v in f.verts)
                    and min(v.co.y for v in f.verts) < y1 + 1e-4 and max(v.co.y for v in f.verts) > y0 - 1e-4
                    and min(v.co.z for v in f.verts) < z1 + 1e-4 and max(v.co.z for v in f.verts) > z0 - 1e-4]
            geom = {g for f in side for g in (*f.verts, *f.edges, f)}
            bmesh.ops.bisect_plane(bm, geom=list(geom), plane_co=co, plane_no=no, dist=1e-5)

        def within(p):
            return p.x < -MARK_OUT and y0 < p.y < y1 and z0 < p.z < z1
        gone = [f for f in bm.faces if within(f.calc_center_median())]
        rim = {v for f in gone for v in f.verts
               if min(abs(v.co.y - y0), abs(v.co.y - y1), abs(v.co.z - z0), abs(v.co.z - z1)) < 1e-4}
        beside = [f for f in {f for v in rim for f in v.link_faces} - set(gone) if f.normal.x < -0.5]
        beside = [f for f in beside if np.ptp(paint(f)) < 0.09]  # (plate, not the visor's light on it)
        if len(rim) < 4 or not beside:
            raise ValueError("the helmet's cheek has moved: no mark to cut out of it")
        usual = np.median([paint(f) for f in beside], 0)
        plain = texel(min(beside, key=lambda f: np.abs(paint(f) - usual).sum())).copy()
        bmesh.ops.delete(bm, geom=gone, context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        middle = Vector((0, (y0 + y1) / 2, (z0 + z1) / 2))
        # the outermost point each way round: the sculpt has a second, looser skin behind the first here
        ring: dict = {}
        for v in (v for v in rim if v.is_valid):
            turn = round(math.atan2(v.co.z - middle.z, v.co.y - middle.y) / 0.035)
            key = (round(math.hypot(v.co.y - middle.y, v.co.z - middle.z), 3), -v.co.x)      # (its corners before all)
            if turn not in ring or key > ring[turn][0]:
                ring[turn] = (key, v)
        rim = [ring[turn][1] for turn in sorted(ring)]
        fan = bmesh.ops.triangulate(bm, faces=[bm.faces.new(rim)], quad_method="BEAUTY", ngon_method="BEAUTY")["faces"]
        for f in fan:
            f.normal_update()
            if f.normal.x > 0:
                f.normal_flip()
            f.smooth = True
            for loop in f.loops:
                loop[uv].uv = plain
        made += len(fan)
    bm.normal_update()
    return made


def _iron_metal(bm) -> int:
    """The cheek's dents filled out to the slab they are cut in, above its seam and below it (the visor's recess in front
    of it left as deep as it was)."""
    verts = [v for v in bm.verts if _cheek(v.co) and v.co.y < 0.135 and (v.co.y < 0.03 or v.co.x < -0.125)]
    moved = 0
    for upper in (False, True):
        band = [v for v in verts if (v.co.z > SEAM[0] + SEAM[1] * v.co.y) == upper]
        firm = np.array([v.co[:] for v in band])
        if len(firm) < 8:
            continue
        for v in band:
            # the outermost flat that touches the slab here: the least plane over the others, through a fan of slopes
            best = min(max(-firm[:, 0] - a * (firm[:, 1] - v.co.y) - b * (firm[:, 2] - v.co.z))
                       for a in np.linspace(-1.2, 1.2, 25) for b in np.linspace(-0.5, 0.5, 11))
            if abs(-v.co.x - best) > 1e-4:
                v.co.x = -best
                moved += 1
    return moved


def _texels(bm, shape, faces) -> dict:
    """Every texel these faces show, and where on them it lies: {(row, column): point}."""
    h, w = shape[:2]
    uv = bm.loops.layers.uv.active
    found: dict = {}
    for f in faces:
        for k in range(1, len(f.loops) - 1):
            corners = [f.loops[i] for i in (0, k, k + 1)]
            t = np.array([[c[uv].uv.x * w - 0.5, c[uv].uv.y * h - 0.5] for c in corners])
            p = np.array([c.vert.co[:] for c in corners])
            lo, hi = np.floor(t.min(0)).astype(int) - 1, np.ceil(t.max(0)).astype(int) + 1
            m = np.array([t[1] - t[0], t[2] - t[0]]).T
            if abs(np.linalg.det(m)) < 1e-6:
                continue
            inv = np.linalg.inv(m)
            gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
            s = (np.stack([gx.ravel(), gy.ravel()], 1) - t[0]) @ inv.T
            near = (s[:, 0] > -0.25) & (s[:, 1] > -0.25) & (s.sum(1) < 1.25)      # (and the texels just past its edge)
            for x, y, (a, b) in zip(gx.ravel()[near], gy.ravel()[near], s[near]):
                found.setdefault((int(y) % h, int(x) % w), p[0] + a * (p[1] - p[0]) + b * (p[2] - p[0]))
    return found


def _store(image, px) -> None:
    image.pixels.foreach_set(px.ravel())
    image.update()
    image.pack()


def _put_out(bm, image) -> int:
    """The visor's light painted on the cheek beside it: steel there, as light and dark as the paint was."""
    px = _pixels(image)
    found = _texels(bm, px.shape, [f for f in bm.faces if f.calc_center_median().x < -GLOW["out"] + 0.01
                                   and f.calc_center_median().y < GLOW["y"] + 0.01])
    at = np.array([k for k, p in found.items() if p[0] < -GLOW["out"] and p[1] < GLOW["y"]])
    c = px[at[:, 0], at[:, 1], :3]
    front = np.array([found[tuple(k)][1] for k in at]) > GLOW["shade"]     # (and the shade it stood in, by the visor)
    blue = np.maximum(np.clip((c[:, 2] - 1.12 * c[:, 0]) / 0.05, 0, 1), front)[:, None]
    steel = c[blue[:, 0] == 0]
    tone = np.median(steel, 0)
    level = np.clip(c.mean(1, keepdims=True) / max(1e-6, float(tone.mean())), 0.80, 1.0)
    px[at[:, 0], at[:, 1], :3] = c + (tone * level - c) * blue
    _store(image, px)
    return int((blue > 0.5).sum())


def _iron_paint(bm, image) -> int:
    """The cheek's paint without its marks: each texel the median of its neighbours along the plate, the seam followed."""
    px = _pixels(image)
    found = _texels(bm, px.shape, [f for f in bm.faces if any(_cheek(v.co) for v in f.verts) and f.normal.x <= -0.35])
    if not found:
        return 0
    at = np.array(list(found))
    where = np.array(list(found.values()))
    up = where[:, 2] - SEAM[1] * where[:, 1]
    colour = px[at[:, 0], at[:, 1], :3].copy()
    grey = (colour.max(1) - colour.min(1)) < 0.12              # (the visor's light and the crest's red are not the plate's)
    order = np.argsort(up)
    new = colour.copy()
    for i in np.where(grey)[0]:
        lo, hi = np.searchsorted(up[order], (up[i] - IRON[1], up[i] + IRON[1]))
        n = order[lo:hi]
        n = n[grey[n] & (np.abs(where[n, 1] - where[i, 1]) < IRON[0])]
        y0, y1 = CHEEK["y"]
        edge = min(1.0, max(0.0, min(where[i, 1] - y0, y1 - where[i, 1]) / 0.015))
        top = min(1.0, max(0.0, min(where[i, 2] - CHEEK["z"][0], CHEEK["z"][1] - where[i, 2]) / 0.012))
        if len(n) > 12:
            new[i] += (np.median(colour[n], 0) - colour[i]) * min(edge, top)
    px[at[:, 0], at[:, 1], :3] = new
    _store(image, px)
    return len(at)


def _red_faces(bm, image) -> list:
    px = _pixels(image)
    h, w = px.shape[:2]
    uv = bm.loops.layers.uv.active
    out = []
    for f in bm.faces:
        u = sum((loop[uv].uv for loop in f.loops), Vector((0, 0))) / len(f.loops)
        c = px[int(u.y % 1 * h) % h, int(u.x % 1 * w) % w, :3]
        if c[0] > 0.15 and c[0] > 1.8 * c[1]:
            out.append(f)
    return out


def _flatten_middle(bm) -> None:
    """Where the two halves meet the plate runs straight across: no crease, whichever way the sculpt leaned there."""
    bm.normal_update()
    moves = {}
    for v in bm.verts:
        if abs(v.co.x) > 1e-4:
            continue
        n = Vector((0, v.normal.y, v.normal.z))
        if n.length < 0.3:
            continue
        n.normalize()
        rises = [((e.other_vert(v).co - v.co).dot(n), abs(e.other_vert(v).co.x)) for e in v.link_edges]
        rises = [(r, x) for r, x in rises if 1e-3 < x < FLAT and abs(r) < 0.6 * x + 0.002]
        if rises:
            moves[v] = n * (sum(r for r, _ in rises) / len(rises))
    for v, m in moves.items():
        v.co += m


def _finish(bm, me, back) -> None:
    bm.transform(Matrix.Translation((0, 0, -LIFT)))
    bm.transform(back)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    me.update()


def _ride_head(obj) -> None:
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name="head").add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")


def _reds(obj) -> tuple:
    """The crest's own paint: a texel each for its light, its middle and its shade."""
    me = obj.data
    px = _pixels(_image(me))
    h, w = px.shape[:2]
    uv = np.array([np.mean([me.uv_layers.active.data[i].uv[:] for i in p.loop_indices], 0) for p in me.polygons])
    c = px[(uv[:, 1] % 1 * h).astype(int) % h, (uv[:, 0] % 1 * w).astype(int) % w, :3]
    red = np.where((c[:, 0] > 2.0 * c[:, 1]) & (c[:, 0] > 0.15))[0]
    red = red[np.argsort(c[red].mean(1))]
    return tuple(tuple(uv[red[int(len(red) * q)]]) for q in (0.88, 0.55, 0.18))


def _build_crest(obj) -> int:
    light, middle, shade = _reds(obj)
    back = obj.matrix_world.inverted()
    me = obj.data
    layer = me.uv_layers.active.name
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new(layer)
    for profile, half in CREST:
        block = bmesh.new()
        sides = [[block.verts.new((x, y, z)) for y, z in profile] for x in (-half, half)]
        block.faces.new(sides[0])
        block.faces.new(sides[1][::-1])
        for i in range(len(profile)):
            j = (i + 1) % len(profile)
            block.faces.new((sides[0][i], sides[1][i], sides[1][j], sides[0][j]))
        bmesh.ops.recalc_face_normals(block, faces=block.faces)
        bmesh.ops.bevel(block, geom=[*block.verts, *block.edges], offset=CHAMFER, segments=1, affect="EDGES", profile=0.5)
        block.normal_update()
        for f in block.faces:
            n = f.normal
            edge = sum(1 for e in f.edges if e.calc_length() < CHAMFER * 2.2) >= 2 or len(f.verts) == 3
            tone = light if n.z > 0.5 or (edge and n.z > -0.2) else shade if n.z < -0.3 else middle
            new = bm.faces.new([bm.verts.new(v.co) for v in f.verts])     # (its own corners: flat, as the hands are)
            for loop in new.loops:
                loop[uv].uv = tone
        block.free()
    bmesh.ops.triangulate(bm, faces=bm.faces)
    count = len(bm.faces)
    _finish(bm, me, back)
    _ride_head(obj)
    return count


def even(objects: dict, padding_uv) -> dict:
    """The helmet squared, its cheek ironed, and its clean side (-x) mirrored onto the other, paint and all."""
    report = {}
    square = Matrix.Translation((-OFF, 0, LIFT)) @ Matrix.Rotation(math.radians(TURN), 4, "Z")
    for name in PARTS:
        obj = objects[name]
        me = obj.data
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.transform(square @ obj.matrix_world)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=WELD)
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, 0, 0), plane_no=(1, 0, 0),
                               dist=1e-4, clear_outer=True)
        bm.normal_update()
        if name == "HelmetShell":
            report["putOut"] = _put_out(bm, _image(me))
            report["ironedTexels"] = _iron_paint(bm, _image(me))
            report["cutMarks"] = _cut_marks(bm, _image(me))
            report["ironedVertices"] = _iron_metal(bm)
            # (the foot of the sculpt's crest, below where the crest was cut from the shell: the last block stands there)
            red = _red_faces(bm, _image(me))
            bmesh.ops.delete(bm, geom=[f for f in red if f.calc_center_median().y < -0.03 and f.calc_center_median().x > -0.075], context="FACES")
        bmesh.ops.mirror(bm, geom=[*bm.verts, *bm.edges, *bm.faces], matrix=Matrix.Identity(4), merge_dist=1e-4, axis="X")
        if name == "HelmetShell":
            _flatten_middle(bm)
            uv = bm.loops.layers.uv.active
            (y0, z0), (y1, z1), half = BAND
            near = min((f for f in bm.faces if abs(f.calc_center_median().x) < half and f.normal.z > 0.5 and f.calc_center_median().y > y1),
                       key=lambda f: f.calc_center_median().y)
            texel = sum((loop[uv].uv for loop in near.loops), Vector((0, 0))) / len(near.loops)
            plate = bm.faces.new([bm.verts.new(c) for c in ((-half, y0, z0), (half, y0, z0), (half, y1, z1), (-half, y1, z1))])
            plate.normal_update()
            if plate.normal.z < 0:
                plate.normal_flip()
            for loop in plate.loops:
                loop[uv].uv = texel
        _finish(bm, me, obj.matrix_world.inverted())
        _ride_head(obj)
        report[name] = len(me.polygons)
    report["Crest"] = _build_crest(objects["Crest"])
    # the visor's light had been painted down the neck and under the chin too
    report["neck"] = 0
    for name, low, high in (("Breastplate", NECK_BLUE, 9.0), ("HelmetJaw", 0.0, CHIN), ("HelmetShell", 0.0, CHIN)):
        obj = objects[name]
        me = obj.data
        px = _pixels(_image(me))
        h, w = px.shape[:2]
        uv = me.uv_layers.active.data
        for p in me.polygons:
            if not low < (obj.matrix_world @ p.center).z + LIFT < high:
                continue
            u = np.mean([uv[i].uv[:] for i in p.loop_indices], 0)
            r, g, b = px[int(u[1] % 1 * h) % h, int(u[0] % 1 * w) % w, :3]
            if b > 1.25 * r and b > 0.10:
                for i in p.loop_indices:
                    uv[i].uv = padding_uv
                report["neck"] += 1
    return report
