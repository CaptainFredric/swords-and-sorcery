"""armour.py -- his shoulders, upper arms and chest, built as the helmet is (the last stage of plates.py but one).

The helmet (helmet.py) is flat facets, one colour each, with a narrow pale chamfer; the sculpt's plates beside it were dented
casts with their light and dirt painted on. So these too are built from their corners. The corners were read off the sculpt's
own plates, so the silhouette is his; what was crooked in it is straight (his chest plate and buckle stood a centimetre off
the middle, and the two shoulders were unlike).

The right shoulder is drawn; the left is its mirror image, laid where the sculpt's left one sat (LEFT). Metres, in the parts
blend's rest pose; +y is the knight's front, +x his right.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from tools.blender.characters.spellblade.rodin.helmet import CHAMFER, PANEL, Shell, by_light

# the mirrored right shoulder onto the sculpt's left one (a best fit of the two plates, 6 mm apart in the middle)
LEFT = Matrix(((0.9912, 0.1146, -0.0659, 0.1034), (-0.1074, 0.9887, 0.1043, -0.1644), (0.0772, -0.0963, 0.9924, 0.0409), (0, 0, 0, 1))) \
    @ Matrix.Diagonal((-1, 1, 1, 1))
STEEL, DARK = by_light("crown", "steel", "band"), by_light("low", "shade", "shade")
TRIM = lambda n, c: "goldLight" if n.z > 0.8 else "goldShade" if n.z < -0.35 else "gold"            # noqa: E731
BREAST = lambda n, c: "crown" if n.z > 0.05 else "steel"                                           # noqa: E731

# --- the shoulder: columns run from the bottom of the back, over the top, to the bottom of the front --------------
MIDDLE = Vector((0.33, -0.01, 1.48))
ARCH = ((-0.190, 1.470), (-0.178, 1.545), (-0.150, 1.622), (-0.078, 1.682), (0.030, 1.692), (0.140, 1.640), (0.172, 1.560), (0.186, 1.490))
BAND = ((0.200, 0.210, 0.218, 0.226, 0.228, 0.246, 0.258, 0.262), (0.262, 0.268, 0.278, 0.292, 0.298, 0.304, 0.309, 0.309))
RIDGE = ((0.350, -0.168, 1.500), (0.400, -0.124, 1.602), (0.418, -0.062, 1.634), (0.424, 0.030, 1.642), (0.416, 0.107, 1.602), (0.384, 0.156, 1.512))
FOOT = ((0.378, -0.158, 1.446), (0.450, -0.121, 1.498), (0.473, -0.058, 1.522), (0.479, 0.020, 1.526), (0.466, 0.078, 1.508), (0.426, 0.137, 1.466))
UNDER = (0, 2, 3, 4, 5, 7)                # the columns of the band that the dome's six run up under
RIM = (((0.300, -0.178, 1.497), (0.376, -0.160, 1.476), (0.440, -0.130, 1.520), (0.468, -0.060, 1.548),
        (0.476, -0.005, 1.554), (0.468, 0.062, 1.542), (0.428, 0.140, 1.502), (0.375, 0.162, 1.524)),
       ((0.290, -0.184, 1.455), (0.385, -0.172, 1.430), (0.465, -0.140, 1.483), (0.495, -0.062, 1.510),
        (0.504, -0.005, 1.517), (0.494, 0.066, 1.503), (0.447, 0.148, 1.452), (0.362, 0.168, 1.480)))
# the riveted plates where the band meets the rim: their corners (x, z), front and back faces (y), and the stud's middle
CORNERS = ((((0.384, 1.516), (0.313, 1.549), (0.263, 1.474), (0.349, 1.445)), (0.148, 0.196), (0.327, 1.497)),
           (((0.194, 1.482), (0.270, 1.548), (0.352, 1.492), (0.292, 1.428)), (-0.150, -0.202), (0.278, 1.488)))
STUD = (0.019, 0.017)                     # half its width, and how far it stands out

# --- the chest: rows from the collar down; for each, z, then x and y at the middle, the trim's inner edge, its outer.
# (the rows between are there to bend with the waist: only the keel and the fold at the bust are lines)
CHEST = ((1.478, (0, 0.236), (0.140, 0.210), (0.176, 0.184)), (1.400, (0, 0.268), (0.143, 0.230), (0.181, 0.198)),
         (1.318, (0, 0.301), (0.146, 0.250), (0.186, 0.212)), (1.278, (0, 0.299), (0.118, 0.259), (0.1545, 0.225)),
         (1.238, (0, 0.297), (0.090, 0.268), (0.123, 0.238)), (1.198, (0, 0.2945), (0.0625, 0.276), (0.0915, 0.250)),
         (1.158, (0, 0.292), (0.035, 0.284), (0.060, 0.262)))
FOLD = 0.20                               # radians
BEHIND = 0.030                            # metres: the padding stays this far behind the plate's face
PROUD = 0.009                             # the trim over the plate
SCARF_KEEP = 0.42                         # of the scarf's faces
STRAP = ((-0.100, 0.232), (-0.070, 0.252), (-0.030, 0.266), (0.030, 0.268), (0.075, 0.256), (0.108, 0.234))   # the belt's front: x, y
BUCKLE = (0.060, 0.034, 1.052, 1.169, 1.079, 1.143, 0.262, 0.309)     # half widths out and in, feet and heads out and in, back, front


class Plates(Shell):
    """The helmet's kit, with sheets: plates that are not convex, given as rows of corners."""

    def sheet(self, rows, thick, tone, centre, edge="edge", chamfer=CHAMFER, inside="dark", crease=PANEL / 2):
        """A plate through `rows` of points, `thick` behind them (toward `centre`), its rims and every fold sharper than `crease` chamfered."""
        bm = bmesh.new()
        hidden = bm.faces.layers.int.new("hidden")
        face = [[bm.verts.new(p) for p in row] for row in rows]
        for a, b in zip(face, face[1:]):
            for i in range(len(a) - 1):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()
        if sum((f.calc_center_median() - Vector(centre)).dot(f.normal) for f in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        back = {v: bm.verts.new(v.co - v.normal * thick) for v in [v for row in face for v in row]}
        front = list(bm.faces)
        lit = set(bm.edges)
        rims = [(loop.vert, loop.link_loop_next.vert) for f in front for loop in f.loops if len(loop.edge.link_faces) == 1]
        for f in front:
            bm.faces.new([back[v] for v in reversed(f.verts)])
        for a, b in rims:
            bm.faces.new((b, a, back[a], back[b]))
        bm.normal_update()
        behind = set(back.values())
        for f in bm.faces:
            f[hidden] = int(all(v in behind for v in f.verts))
        lit = [e for e in lit if e.calc_face_angle(9) > crease]
        cut = set(bmesh.ops.bevel(bm, geom=lit, offset=chamfer, segments=1, affect="EDGES", profile=0.5, clamp_overlap=True)["faces"]) if chamfer else set()
        bm.normal_update()
        for f in bm.faces:
            name = inside if f[hidden] else edge if f in cut and f.normal.z > -0.35 else tone(f.normal, f.calc_center_median())
            self.faces.append(([v.co.copy() for v in f.verts], self.texel(name)))
        bm.free()

    def add_to(self, obj, share, carry=Matrix()):
        """The faces, moved by `carry`, joined to `obj`; `share(point)` gives each corner its bones. Flat, and the rest as it was."""
        me = obj.data
        normals = [tuple(n.vector) for n in me.corner_normals]
        groups = {}
        bm = bmesh.new()
        bm.from_mesh(me)
        deform = bm.verts.layers.deform.verify()
        layer = bm.faces.layers.int.new("panel")
        uv = bm.loops.layers.uv.active
        flip = carry.determinant() < 0
        made = []
        for points, texel in self.faces:
            verts = [bm.verts.new(carry @ p) for p in (reversed(points) if flip else points)]
            f = bm.faces.new(verts)
            f.normal_update()
            made.append(f)
            for loop in f.loops:
                loop[uv].uv = texel
            for v in verts:
                for bone, w in share(v.co).items():
                    if bone not in groups:
                        groups[bone] = (obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)).index
                    if w > 1e-4:
                        v[deform][groups[bone]] = w
        # (one normal to a panel, though its corners miss a plane by a hair)
        flat = [f.normal.copy() for f in made]
        for k, f in enumerate(made):
            f[layer] = k + 1
        bmesh.ops.triangulate(bm, faces=made)
        bm.faces.index_update()
        count = len(bm.faces)
        bm.faces.sort(key=lambda f: f[layer] * count + f.index if f[layer] else f.index - count)
        bm.faces.index_update()
        extra = [tuple(flat[f[layer] - 1]) for f in bm.faces if f[layer] for _ in f.loops]
        bm.faces.layers.int.remove(layer)
        bm.to_mesh(me)
        bm.free()
        me.update()
        me.normals_split_custom_set(normals + extra)
        return len(extra) // 3


def shoulder(texel) -> Plates:
    kit = Plates(texel)
    under = [(x - 0.012, y * 0.93, 1.48 + (z - 1.48) * 0.94) for x, (y, z) in ((BAND[1][i], ARCH[i]) for i in UNDER)]
    kit.sheet([under, RIDGE, FOOT], 0.010, STEEL, MIDDLE)
    kit.sheet([[(x, y, z) for x, (y, z) in zip(BAND[0], ARCH)], [(x, y * 0.985, z - 0.005) for x, (y, z) in zip(BAND[1], ARCH)]],
              0.020, TRIM, MIDDLE, edge="goldLight")
    # the lame under the rim, dark, that the arm comes out through
    kit.sheet([[(x - 0.012, y * 0.95, z + 0.012) for x, y, z in RIM[1]], [(x - 0.022, y * 0.95, z - 0.026) for x, y, z in RIM[1]]], 0.008, DARK, MIDDLE, edge="low")
    kit.sheet([[Vector(p) + Vector((p[0] - MIDDLE.x, p[1] - MIDDLE.y, 0)).normalized() * 0.007 for p in row] for row in RIM], 0.018, TRIM, MIDDLE, edge="goldLight")
    for corners, (near, far), (x, z) in CORNERS:
        kit.solid([(cx, y, cz) for cx, cz in corners for y in (near, far)], lambda n, c, near=near: "dark" if n.y * near < -0.5 else TRIM(n, c), edge="goldLight")
        a, b = (Vector((corners[i][0] - corners[1][0], 0, corners[i][1] - corners[1][1])).normalized() * STUD[0] for i in (0, 2))
        base, way = Vector((x, far, z)), 1 if far > 0 else -1
        kit.solid([*(base + a * i + b * j + Vector((0, d, 0)) for i in (1, -1) for j in (1, -1) for d in (-0.004 * way, 0.004 * way)),
                   base + Vector((0, (STUD[1]) * way, 0))], TRIM, chamfer=0.0015, edge="goldLight")
    return kit


def chest(texel) -> Plates:
    kit = Plates(texel)
    centre = Vector((0, 0.05, 1.32))
    row = lambda z, points, out=0.0: [(s * x, y + out, z) for x, y, s in [(*p, -1) for p in reversed(points[1:])] + [(*p, 1) for p in points]]   # noqa: E731
    kit.sheet([row(z, (m, i, (o[0] - 0.012, o[1]))) for z, m, i, o in CHEST], 0.014, BREAST, centre, crease=FOLD)
    for side in (1, -1):
        kit.sheet([[(side * i[0], i[1] + PROUD, z) for z, _, i, _ in CHEST], [(side * o[0], o[1] + PROUD * 0.6, z) for z, _, _, o in CHEST]],
                  0.022, TRIM, centre, edge="goldLight", crease=FOLD)
    return kit


def buckle(texel) -> Plates:
    kit = Plates(texel)
    out, inn, foot, head, low, high, back, front = BUCKLE
    pale = by_light("edge", "crown", "steel")
    for a, b, c, d in ((-out, out, high, head), (-out, out, foot, low)):
        kit.solid([(x, y, z) for x in (a, b) for y in (back, front) for z in (c, d)], pale)
    kit.pair([(x, y, z) for x in (inn, out) for y in (back, front - 0.0005) for z in (low - 0.004, high + 0.004)], pale)
    kit.solid([(x, y, z) for x in (-inn - 0.004, inn + 0.004) for y in (back, front - 0.026) for z in (low - 0.004, high + 0.004)], lambda n, c: "leather", chamfer=0)
    kit.solid([(x, y, z) for x in (-inn - 0.004, 0.008) for y in (front - 0.028, front - 0.008) for z in (1.104, 1.118)], TRIM, chamfer=0.002, edge="goldLight")
    return kit


def belt(texel) -> Plates:
    """The strap that the old buckle was cast in one with, from where the belt still stands."""
    kit = Plates(texel)
    kit.sheet([[(x, y, z) for x, y in STRAP] for z in (1.151, 1.074)], 0.014, by_light("leatherLight", "leather", "leatherShade"), Vector((0, 0.05, 1.11)), edge="leatherLight", crease=FOLD)
    return kit


# --- the upper arm's plate: degrees round the arm from its outermost line (as shoulders.py's OPEN: behind to before on the
# left, before to behind on the right), and how far out the plate stands there at its flare; rows down the arm: share of its
# length, and of that reach
ARM = {"R": ((-106, -66, -16, 38, 82, 110), (0.130, 0.110, 0.098, 0.089, 0.105, 0.130), ((0.12, 0.84), (0.42, 0.93), (0.68, 1.03))),
       "L": ((-100, -64, -18, 34, 78, 112), (0.122, 0.136, 0.116, 0.097, 0.095, 0.112), ((0.12, 0.76), (0.48, 0.90), (0.90, 1.03)))}


def upper_arm(texel, rig, side) -> Plates:
    from tools.blender.characters.spellblade.rodin.shoulders import _frame
    kit, (joint, axis, length, out, fore) = Plates(texel), _frame(rig, side)
    turns, reach, rows = ARM[side]
    row = lambda t, k: [joint + axis * length * t + (out * math.cos(math.radians(d)) + fore * math.sin(math.radians(d))) * r * k for d, r in zip(turns, reach)]   # noqa: E731
    kit.sheet([row(t, k) for t, k in rows], 0.012, by_light("steel", "band", "low"), joint + axis * length * 0.5, crease=FOLD)
    return kit


def scarf(parts, texel, body) -> int:
    """The scarf cut into flat folds, in the crest's three reds, and all of it the chest's: a third of it was on each shoulder's
    part, and left with it when the plate was struck off him."""
    from tools.blender.characters.spellblade.rodin.plates import SCARF_FLOOR, _face_colours, _is_red
    bm = bmesh.new()
    for obj in parts:
        me, red = obj.data, _is_red(_face_colours(obj.data))
        for p in me.polygons:
            if red[p.index] and p.center.z > SCARF_FLOOR + 0.12:
                bm.faces.new([bm.verts.new(me.vertices[i].co) for i in p.vertices])
        # (with it, off the shoulders' parts, goes the last of the sculpt's cloth: the padding is whole beneath)
        _drop(obj, lambda c, k, b: obj is not body or _is_red(k[None])[0] and c.z > SCARF_FLOOR + 0.12)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0005)
    me = bpy.data.meshes.new("scarf")
    bm.to_mesh(me)
    bm.free()
    thing = bpy.data.objects.new("scarf", me)
    bpy.context.scene.collection.objects.link(thing)
    thin = thing.modifiers.new("thin", "DECIMATE")
    thin.ratio = SCARF_KEEP
    made = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    kit, tone = Plates(texel), by_light("redLight", "red", "redShade")
    for p in made.polygons:
        away = p.normal if p.normal.dot(p.center - Vector((0, 0, p.center.z - 0.02))) > 0 else -p.normal
        kit.faces.append(([made.vertices[i].co.copy() for i in p.vertices], texel(tone(away, p.center))))
    bpy.data.objects.remove(thing)
    bpy.data.meshes.remove(me)
    return kit.add_to(body, lambda p: {"chest": 1.0})


def _drop(obj, doomed) -> int:
    """The faces for which `doomed(middle, colour, bones)`, gone; the rest keep their normals."""
    from tools.blender.characters.spellblade.rodin.plates import _face_colours
    me = obj.data
    colours, names = _face_colours(me), [g.name for g in obj.vertex_groups]
    lead = [max(((g.weight, names[g.group]) for g in v.groups), default=(0, ""))[1] for v in me.vertices]
    gone = {p.index for p in me.polygons if doomed(p.center, colours[p.index], [lead[i] for i in p.vertices])}
    normals = [tuple(me.corner_normals[k].vector) for p in me.polygons if p.index not in gone for k in p.loop_indices]
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.update()
    me.normals_split_custom_set(normals)
    return len(gone)


def _outline(z: float) -> float:
    """Half the chest plate's width at height z."""
    return float(np.interp(-z, [-r[0] for r in CHEST], [r[3][0] for r in CHEST]))


# more of the concept's colours (helmet.py's TONES has the steel, the trim and the reds)
LEATHER = {"leather": (74, 48, 36), "leatherLight": (102, 64, 44), "leatherShade": (52, 34, 28)}


def _chest_face(x: float, z: float) -> float:
    """How far forward the chest plate stands at (x, z)."""
    rows = [(row[0], np.interp(abs(x), [p[0] for p in row[1:]], [p[1] for p in row[1:]])) for row in CHEST]
    return float(np.interp(-z, [-z for z, _ in rows], [y for _, y in rows]))


def tuck_padding(suit) -> int:
    """The padding that stood out through the new chest plate, back behind it."""
    moved = 0
    for v in suit.data.vertices:
        if CHEST[-1][0] < v.co.z < CHEST[0][0] + 0.02 and v.co.y > 0.1 and abs(v.co.x) < _outline(v.co.z):
            deep = _chest_face(v.co.x, min(v.co.z, CHEST[0][0])) - BEHIND
            if v.co.y > deep:
                v.co.y, moved = deep, moved + 1
    return moved


def finish_armour(rig, objects: dict, suit, texels: dict) -> dict:
    from tools.blender.characters.spellblade.rodin.plates import _is_red, trunk_share
    texel, report = texels.__getitem__, {}
    body = objects["Breastplate"]
    for side in "LR":
        report[f"Pauldron.{side}"] = [_drop(objects[f"Pauldron.{side}"], lambda c, k, b, bone=f"pauldron.{side}": all(x == bone for x in b))]
    report["scarf"] = scarf([body, objects["Pauldron.L"], objects["Pauldron.R"]], texel, body)
    kit = shoulder(texel)
    for side, carry in (("R", Matrix()), ("L", LEFT)):
        obj, bone = objects[f"Pauldron.{side}"], f"pauldron.{side}"
        report[obj.name].append(kit.add_to(obj, lambda p, bone=bone: {bone: 1.0}, carry))
    for side in "LR":
        obj, bone = objects[f"Gauntlet.{side}"], f"upper_arm.{side}"
        report[f"arm.{side}"] = [_drop(obj, lambda c, k, b: all(x == bone for x in b)), upper_arm(texel, rig, side).add_to(obj, lambda p, bone=bone: {bone: 1.0})]
    out, _, foot, head, _, _, back, _ = BUCKLE

    def old(c, k, bones):
        if _is_red(k[None])[0]:
            return False
        if -0.050 < c.x < 0.083 and foot - 0.006 < c.z < head + 0.008 and c.y > back - 0.002:       # (the old buckle, off the middle)
            return True
        if abs(c.x) < 0.12 and foot - 0.035 < c.z < foot + 0.02 and c.y > 0.205 and k.mean() > 0.08 and k[0] > 1.15 * k[2]:                                  # (and scraps of it below)
            return True
        return CHEST[-1][0] + 0.004 < c.z < 1.49 and c.y > 0.17 and abs(c.x) < 0.205 and (k.mean() > 0.26 or abs(c.x) < _outline(c.z) + 0.004)
    gone = _drop(body, old)
    share = lambda p: dict(trunk_share(p.z))                                          # noqa: E731
    report["Breastplate"] = [gone, chest(texel).add_to(body, share), buckle(texel).add_to(body, share), belt(texel).add_to(body, share)]
    report["padding"] = tuck_padding(suit)
    return report
