"""What the sculpt never had under its shoulders, built (the last of plates.py's work).

The sculpt is one fused shell with its arms half down, so where an arm lay against the ribs there is nothing: cut free, the
arm was a half pipe with torn cloth for an inner side, the trunk had two raw-edged armholes, and shreds of one hung on the
other. At rest the pauldrons hid it. A raised arm showed all of it, and he looked to be coming apart at the seams.

- **Trunk** (`trunk`): one closed padded body inside the cuirass from the belt to the collar. Under a plate it lies just
  inside it; across an armhole it runs on smoothly from the plates on either side.
- **Arms** (`arm`): a whole padded sleeve round each arm, from a ball at the shoulder's joint to the elbow's, so that it
  meets the trunk the same however the arm turns. The sculpt's plate stays as a rerebrace with straight edges
  (`rerebrace`), each turned in to the sleeve. The torn cloth goes.
- **Ribs** (`mirror_flank`, `ribs`, `hem`): the sculpt's left arm took half its ribs and their strap with it. The whole right
  flank is mirrored there; above the strap the padding shows, and what edges are left lie on it.
- **Pauldrons** (`pauldron`): sound plates with linings of their own; the scraps the cut left on them go.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SIDES = 16                       # round a sleeve
BAND = 0.036                     # metres: a quilted band
GROOVE = 0.95                    # a band's seam, as a share of its breadth
BALL = 0.082                     # metres: the shoulder's ball
SLEEVE = ((0.0, 0.0, 0.082), (0.12, 0.010, 0.083), (0.35, 0.030, 0.092), (0.70, 0.026, 0.086), (0.86, 0.008, 0.070), (1.0, 0.0, 0.064))
#                                share of the upper arm: how far in from its bone (m), and radius (m)
FOREARM = ((0.0, 0.066), (0.25, 0.064), (0.6, 0.052), (0.92, 0.042))
WRIST = 0.62                     # share of the forearm past which the wrist's own padding (joints.py) stands
CLEAR = 0.008                    # metres between the padding and the plate over it
ELBOW = (0.78, 0.085)            # past this share of the upper arm, what is nearer its middle than this (m) is the elbow's torn cloth
OPEN = {"L": (92, 108), "R": (112, 112)}  # degrees from the outermost line of the arm to where its plate ends, behind and before
TOP = 0.10                       # share of the upper arm at which its plate begins, under the pauldron
LIP = 0.016                      # metres: how far an edge of the plate turns in
TRUNK = (1.075, 1.475, 0.025)    # metres: from under the belt to inside the scarf, in rows this far apart
TRUNK_SIDES = 44
TRUNK_AXIS = 0.0                 # metres fore and aft
TRUNK_CLEAR = 0.017              # metres inside the cuirass
HEM = (1.19, 1.56, 0.11, 0.05)   # metres: the cuirass's edges between these heights, behind and outside these, are the armholes'
FLANK = (1.15, 1.56, 0.42, 0.212, 0.026)  # metres: the ribs from here to here; how dark (linear) their cloth is at most; where in
                                 # front the breastplate begins; and how much farther forward it stands on his left
SCARF = 0.15                     # metres: the scarf is torn only farther out than this
LAME = {"L": (-0.1, 0.236, 1.5, 1), "R": (-0.1, 0.24, 1.58, 0.215)}  # metres: the scrap of a torn lame behind each pauldron's rim: behind,
                                 # inside and above these (inside by more, a little below), and no lighter than this
RIBS = (1.2, 0.09, 0.13, -0.1)   # what of it is above this and farther out than this (m), and darker than this, goes; not behind this
CLOTH = (0.105, 0.105, 0.125)    # the sculpt's own arming cloth (linear): the padding is of the same


def _lerp(table, t):
    for a, b in zip(table, table[1:]):
        if t <= b[0]:
            k = max(0.0, (t - a[0]) / (b[0] - a[0]))
            return [x + (y - x) * k for x, y in zip(a[1:], b[1:])]
    return list(table[-1][1:])


def _tree(obj, wanted):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not wanted(f)], context="FACES")
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def _on(obj, prefix, share=0.5):
    groups = {g.index for g in obj.vertex_groups if g.name.startswith(prefix)}
    return {v.index for v in obj.data.vertices if sum(g.weight for g in v.groups if g.group in groups) > share}


def _delete(obj, doomed) -> int:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    gone = [f for f in bm.faces if doomed(f)]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(gone)


def _spot(v):
    return tuple(round(x, 4) for x in v.co)


def _open_edges(faces) -> dict:
    """The edges of these faces that nothing of theirs meets in the same place (a split texture seam is not an edge)."""
    meets = {}
    for f in faces:
        for e in f.edges:
            meets.setdefault(frozenset(map(_spot, e.verts)), []).append((e, f))
    return {k: v[0] for k, v in meets.items() if len(v) == 1}


def _tube(suit, rings, uv, bone, name) -> int:
    """A closed tube of flat facets through `rings` of points, made part of the suit and riding `bone` (or, a function, the
    bones it gives for a height)."""
    from tools.blender.characters.spellblade.rodin.plates import _join
    bm = bmesh.new()
    made = [[bm.verts.new(p) for p in ring] for ring in rings]
    for a, b in zip(made, made[1:]):
        n = len(a)
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(made[0])
    bm.faces.new(made[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    layer = bm.loops.layers.uv.new(suit.data.uv_layers.active.name)
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            loop[layer].uv = uv
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    count = len(bm.faces)
    bm.free()
    _join(suit, me, bone if callable(bone) else (lambda z: ((bone, 1.0),)))
    return count


def _frame(rig, side):
    bones = rig.data.bones
    shoulder, elbow = bones[f"upper_arm.{side}"].head_local, bones[f"forearm.{side}"].head_local
    axis = (elbow - shoulder).normalized()
    out = Vector((1 if side == "R" else -1, 0, 0))
    out = (out - axis * out.dot(axis)).normalized()
    return shoulder, axis, (elbow - shoulder).length, out, axis.cross(out)


def rerebrace(gauntlet, rig, side) -> dict:
    """The upper arm's plate cut to straight edges, each turned in; the torn cloth on its inner side, and the ribs', goes."""
    shoulder, axis, length, out, fore = _frame(rig, side)
    arm, ribs = _on(gauntlet, "upper_arm."), _on(gauntlet, "chest")
    bm = bmesh.new()
    bm.from_mesh(gauntlet.data)
    tag = bm.faces.layers.int.new("arm")
    for f in bm.faces:
        ids = [v.index for v in f.verts]
        f[tag] = 1 if all(i in arm for i in ids) else 2 if any(i in ribs for i in ids) else 0

    def at(p):
        d = p - shoulder
        t = d.dot(axis) / length
        inset, _ = _lerp(SLEEVE, t)
        r = d - axis * d.dot(axis) + out * inset
        return t, math.degrees(math.atan2(r.dot(fore), r.dot(out)))

    def cut(co, no, near):
        faces = [f for f in bm.faces if f[tag] == 1 and near(*at(f.calc_center_median()))]
        bmesh.ops.bisect_plane(bm, geom=list({g for f in faces for g in (*f.verts, *f.edges, f)}), dist=1e-5, plane_co=co, plane_no=no)
    middle = shoulder - out * SLEEVE[2][1]
    for way in (-1, 1):
        a = math.radians(OPEN[side][way > 0] * way)
        cut(middle, axis.cross(out * math.cos(a) + fore * math.sin(a)), lambda t, d, way=way: way * d > 60)
    cut(shoulder + axis * length * TOP, axis, lambda t, d: True)
    doomed = []
    for f in bm.faces:
        if f[tag] == 2:
            doomed.append(f)
        elif f[tag] == 1:
            t, d = at(f.calc_center_median())
            inset, radius = _lerp(SLEEVE, t)
            c = f.calc_center_median() - shoulder
            wide = (c - axis * c.dot(axis) + out * inset).length
            if t < TOP or abs(d) > OPEN[side][d > 0] or (t > ELBOW[0] and wide < ELBOW[1]):
                doomed.append(f)
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    # each edge turned in to the sleeve
    deform, uv = bm.verts.layers.deform.verify(), bm.loops.layers.uv.active
    ride = gauntlet.vertex_groups[f"upper_arm.{side}"].index
    turned = {}

    def inside(v):
        key = _spot(v)
        if key not in turned:
            t, _ = at(v.co)
            inset, _ = _lerp(SLEEVE, t)
            d = v.co - (shoulder + axis * (v.co - shoulder).dot(axis) - out * inset)
            turned[key] = bm.verts.new(v.co - d.normalized() * LIP)
            turned[key][deform][ride] = 1.0
        return turned[key]
    rims = _open_edges([f for f in bm.faces if f[tag] == 1])
    for e, f in rims.values():
        loops = {loop.vert: loop[uv].uv.copy() for loop in f.loops}
        a, b = e.verts
        try:
            lip = bm.faces.new((b, a, inside(a), inside(b)))
        except ValueError:
            continue
        lip.material_index = f.material_index
        for loop, v in zip(lip.loops, (b, a, a, b)):
            loop[uv].uv = loops[v]
    bm.faces.layers.int.remove(tag)
    bm.to_mesh(gauntlet.data)
    bm.free()
    gauntlet.data.update()
    return {"torn": len(doomed), "rim": len(rims)}


def arm(suit, gauntlet, rig, uv, side) -> int:
    """The padded sleeve: a ball at the shoulder, a quilted tube to the elbow, another inside the vambrace."""
    shoulder, axis, length, out, fore = _frame(rig, side)
    on = _on(gauntlet, "upper_arm.")
    plate = _tree(gauntlet, lambda f: all(v.index in on for v in f.verts))

    def ring(centre, radius, tree, x, y, off=Vector()):
        points = []
        for k in range(SIDES):
            d = x * math.cos(k * math.tau / SIDES) + y * math.sin(k * math.tau / SIDES)
            hit = tree.ray_cast(centre, d, 0.3)[3] if tree else None
            points.append(centre + d * max(0.03, min(radius, hit - CLEAR) if hit else radius))
        return points
    rings = [ring(shoulder + axis * (-BALL * math.cos(a)), BALL * math.sin(a), None, out, fore) for a in (0.25, 0.6, 0.95, 1.3)]
    bands = round(length / BAND)
    for i in range(bands * 3):
        t = (i + (0.0, 0.18, 0.82)[i % 3] * 3 - i % 3) / (bands * 3)
        inset, radius = _lerp(SLEEVE, t)
        rings.append(ring(shoulder + axis * length * t - out * inset, radius * (GROOVE if i % 3 == 0 else 1), plate, out, fore))
    count = _tube(suit, rings, uv, f"upper_arm.{side}", "Sleeve")
    elbow, wrist = (rig.data.bones[f"{n}.{side}"].head_local for n in ("forearm", "hand"))
    along, reach = (wrist - elbow).normalized(), (wrist - elbow).length
    x = along.orthogonal().normalized()
    on = _on(gauntlet, "forearm.")
    vambrace = _tree(gauntlet, lambda f: all(v.index in on for v in f.verts))
    rings = [ring(elbow + along * reach * t, _lerp(FOREARM, t)[0] * g, vambrace, x, along.cross(x))
             for t, g in ((0.0, 1), (0.10, 1), (0.13, GROOVE), (0.16, 1), (0.27, 1), (0.30, GROOVE), (0.33, 1), (WRIST - 0.04, 1))]
    return count + _tube(suit, rings, uv, f"forearm.{side}", "Sleeve")


def trunk(suit, body, uv) -> int:
    """The padded body (see the module's notes)."""
    from tools.blender.characters.spellblade.rodin.plates import trunk_share
    on = _on(body, ("pelvis", "spine", "chest"))
    shell = _tree(body, lambda f: all(v.index in on for v in f.verts))
    low, high, step = TRUNK
    rows = int(round((high - low) / step)) + 1
    reach = np.full((rows, TRUNK_SIDES), np.nan)
    for i in range(rows):
        for k in range(TRUNK_SIDES):
            a = k * math.tau / TRUNK_SIDES
            hit = shell.ray_cast(Vector((0, TRUNK_AXIS, low + i * step)), Vector((math.sin(a), math.cos(a), 0)), 0.5)[3]
            if hit is not None:
                reach[i, k] = hit - TRUNK_CLEAR
    # (a scrap of the shell standing well inside its neighbours is not the shell)
    for i in range(rows):
        for k in range(TRUNK_SIDES):
            near = [reach[j, (k + n) % TRUNK_SIDES] for j in range(max(0, i - 1), min(rows, i + 2)) for n in (-1, 0, 1)]
            near = [r for r in near if r == r]
            if reach[i, k] == reach[i, k] and reach[i, k] < np.median(near) - 0.025:
                reach[i, k] = np.nan
    known = ~np.isnan(reach)
    wide = np.where(known, reach, np.inf)                      # (as far in as the nearest of what is round it)
    for axis in (0, 1):
        wide = np.minimum(wide, np.minimum(np.roll(wide, 1, axis) if axis else np.vstack([wide[:1], wide[:-1]]),
                                           np.roll(wide, -1, axis) if axis else np.vstack([wide[1:], wide[-1:]])))
    reach = np.where(known, wide, reach)
    r = np.where(known, reach, np.nanmean(reach))
    for _ in range(600):                                       # (an armhole: as a skin drawn over it from its edges)
        up, down = np.vstack([r[:1], r[:-1]]), np.vstack([r[1:], r[-1:]])
        r = np.where(known, reach, (up + down + np.roll(r, 1, 1) + np.roll(r, -1, 1)) / 4)
    for _ in range(2):
        r = np.minimum(r, (np.roll(r, 1, 1) + np.roll(r, -1, 1)) / 2 + 0.004)
    print("TRUNK", int(known.sum()), "of", known.size)
    rings = []
    for i in range(0, rows, 2):                                # (quilted, as the sleeves are: a seam, and its band's two sides)
        for along, g in ((0, GROOVE), (0.3, 1.0), (0.7, 1.0)) if i + 2 < rows else ((0, 1.0),):
            at = r[i] + (r[min(i + 2, rows - 1)] - r[i]) * along
            at = np.minimum(at, r[min(i + 1, rows - 1)] + 0.004) if along else at
            rings.append([Vector((math.sin(k * math.tau / TRUNK_SIDES) * at[k] * g, TRUNK_AXIS + math.cos(k * math.tau / TRUNK_SIDES) * at[k] * g,
                                  low + (i + 2 * along) * step)) for k in range(TRUNK_SIDES)])
    top = rings[-1]
    for up, share in ((0.02, 0.9), (0.04, 0.72), (0.055, 0.45)):    # (its shoulders, inside the scarf)
        rings.append([Vector((p.x * share, TRUNK_AXIS + (p.y - TRUNK_AXIS) * share, high + up)) for p in top])
    return _tube(suit, rings, uv, trunk_share, "Trunk")


def _red(c):
    return c[0] > 0.12 and c[0] > 1.7 * c[1] and c[0] > 1.5 * c[2]


def _islands(faces) -> list:
    spots, seen, islands = {}, set(), []
    for f in faces:
        for e in f.edges:
            spots.setdefault(frozenset(map(_spot, e.verts)), []).append(f)
    for f in faces:
        if f in seen:
            continue
        island, stack = [], [f]
        seen.add(f)
        while stack:
            g = stack.pop()
            island.append(g)
            for e in g.edges:
                for h in spots[frozenset(map(_spot, e.verts))]:
                    if h not in seen:
                        seen.add(h)
                        stack.append(h)
        islands.append(island)
    return islands


def pauldron(obj, rig, side) -> dict:
    """Its plate is sound: a shell with a pale rim and a lining. What else the cut left on its bone goes (a torn lame and a
    cup beneath it, and crumbs), its small holes are filled, and the scarf's pieces beside it lose their shreds."""
    from tools.blender.characters.spellblade.rodin.plates import _face_colours
    colours = _face_colours(obj.data)
    joint = rig.data.bones[f"pauldron.{side}"].head_local
    on = _on(obj, "pauldron.")
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    kind = bm.faces.layers.int.new("kind")                     # 1: the pauldron's; 2: its pale rim; 3: the scarf
    for f in bm.faces:
        c = colours[f.index]
        f[kind] = (2 if c.mean() > 0.24 and c[0] > 1.14 * c[2] else 1) if all(v.index in on for v in f.verts) else 3 if _red(c) else 0
    plate = _tree(obj, lambda f: all(v.index in on for v in f.verts))
    def about(p):
        return math.degrees(math.atan2(p.z - joint.z + 0.06, p.y - joint.y))
    rim = [(about(c), abs(c.x)) for f in bm.faces if f[kind] == 2 for c in (f.calc_center_median(),)]
    back, inside, above, shade = LAME[side]
    under = 0
    for f in bm.faces:                                         # (what faces out from under the plate, or stands out from
        if f[kind] not in (1, 2):                              # its rim toward the neck, is no part of it)
            continue
        c = f.calc_center_median()
        away = Vector((0, c.y - joint.y, c.z - joint.z + 0.06)).normalized()
        beside = [x for a, x in rim if abs((a - about(c) + 180) % 360 - 180) < 9]
        if f[kind] == 1 and (f.normal.dot(away) > 0.05 and plate.ray_cast(c + away * 0.002, away, 0.08)[0] is not None or
                             beside and abs(c.x) < min(beside) - 0.004 and colours[f.index][0] < 1.14 * colours[f.index][2]) or (
                c.y < back and abs(c.x) < inside - (0.025 if c.z < above else 0) and c.z > above - 0.04
                and colours[f.index].mean() < shade):
            f[kind] = 0
            under += 1
    for wanted, rounds in (((1, 2), 6), ((3,), 5)):            # (teeth)
        for _ in range(rounds):
            rims = {}
            for _, f in _open_edges([f for f in bm.faces if f[kind] in wanted]).values():
                rims[f] = rims.get(f, 0) + 1
            for f, n in rims.items():
                if f[kind] == 3 and abs(f.calc_center_median().x) < SCARF:
                    continue                                   # (the scarf's middle is whole: only its ends were torn)
                if f[kind] != 2 and (n >= 2 or f[kind] == 1 and colours[f.index].mean() < 0.12):
                    f[kind] = 0
    for wanted in ((1, 2), (3,)):
        islands = sorted(_islands([f for f in bm.faces if f[kind] in wanted]), key=len, reverse=True)
        for island in islands[1:]:
            if wanted == (1, 2) or len(island) < 30:
                for f in island:
                    f[kind] = 0
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({f[kind] == 3 for f in e.link_faces}) > 1])
    gone = [f for f in bm.faces if f[kind] == 0]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    # the small holes: a flat patch each, in the colour of the rim
    deform, ride, uv = bm.verts.layers.deform.verify(), obj.vertex_groups[f"pauldron.{side}"].index, bm.loops.layers.uv.active
    rims = _open_edges([f for f in bm.faces if f[kind] in (1, 2)])
    beside, face_at = {}, {}
    for key, (_, f) in rims.items():
        if len(key) == 2:
            a, b = key
            beside.setdefault(a, set()).add(b)
            beside.setdefault(b, set()).add(a)
            face_at[a] = face_at[b] = f
    seen, filled = set(), 0
    for start in beside:
        if start in seen:
            continue
        loop, stack = [], [start]
        seen.add(start)
        while stack:
            a = stack.pop()
            loop.append(a)
            for b in beside[a]:
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        if not 3 <= len(loop) <= 26:
            continue
        verts = {a: bm.verts.new(a) for a in loop}
        for v in verts.values():
            v[deform][ride] = 1.0
        edges = [bm.edges.new((verts[a], verts[b])) for a in loop for b in beside[a] if a < b]
        new = [g for g in bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)["geom"] if isinstance(g, bmesh.types.BMFace)]
        pale = max((face_at[a] for a in loop), key=lambda f: sum(colours[f.index]) if f.index >= 0 else 0)
        texel = sum((loop_[uv].uv for loop_ in pale.loops), Vector((0, 0))) / len(pale.loops)
        middle = sum((Vector(a) for a in loop), Vector()) / len(loop)
        for f in new:
            f.material_index = pale.material_index
            f.normal_update()
            if f.normal.dot(middle - joint) < 0:
                f.normal_flip()
            for loop_ in f.loops:
                loop_[uv].uv = texel
        filled += len(new)
    count = sum(f[kind] in (1, 2) for f in bm.faces)
    bm.faces.layers.int.remove(kind)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return {"under": under, "gone": len(gone), "filled": filled, "plate": count}


def mirror_flank(body) -> dict:
    """The sculpt's left arm lay against its ribs and took half of them, and of the strap over them, with it. Its right
    flank is whole: from the breastplate's edge round to the spine it is mirrored in the other's place."""
    from tools.blender.characters.spellblade.rodin.plates import _face_colours
    colours = _face_colours(body.data)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    tag = bm.faces.layers.int.new("flank")
    for f in bm.faces:
        k, c = colours[f.index], f.calc_center_median()
        f[tag] = int(k.mean() < FLANK[2] and k[2] > 1.06 * k[0] and FLANK[0] - 0.05 < c.z < FLANK[1]
                     and c.y < FLANK[3] + (FLANK[4] if c.x < 0 else 0))
    for co, no in (((0, 0, FLANK[0]), (0, 0, 1)), ((0, 0, 0), (1, 0, 0))):
        faces = [f for f in bm.faces if f[tag]]
        bmesh.ops.bisect_plane(bm, geom=list({g for f in faces for g in (*f.verts, *f.edges, f)}), dist=1e-5, plane_co=co, plane_no=no)

    def flank(way):
        return [f for f in bm.faces if f[tag] and (c := f.calc_center_median()).z > FLANK[0] and way * c.x > 0]
    torn = flank(-1)
    bmesh.ops.delete(bm, geom=torn, context="FACES")
    whole = flank(1)
    copy = bmesh.ops.duplicate(bm, geom=list({g for f in whole for g in (*f.verts, *f.edges, f)}))["geom"]
    for v in copy:
        if isinstance(v, bmesh.types.BMVert):
            v.co.x = -v.co.x
            v.co.y += FLANK[4] * min(1, max(0, v.co.y / FLANK[3]))
    bmesh.ops.reverse_faces(bm, faces=[g for g in copy if isinstance(g, bmesh.types.BMFace)])
    bm.faces.layers.int.remove(tag)
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    return {"torn": len(torn), "whole": len(whole)}


def ribs(body) -> int:
    """The strap over the ribs stands; of the cloth above it, whose edges were the arm's, the padding takes the place."""
    from tools.blender.characters.spellblade.rodin.plates import _face_colours
    colours = _face_colours(body.data)
    bm = bmesh.new()
    bm.from_mesh(body.data)

    def there(f):
        c, k = f.calc_center_median(), colours[f.index]
        return c.z > RIBS[0] and abs(c.x) > RIBS[1] and c.y > RIBS[3] and c.y < FLANK[3] + 0.02 and k.mean() < FLANK[2] and k[2] > 1.06 * k[0]
    def about(f):
        c = f.calc_center_median()
        return round(math.degrees(math.atan2(c.y - 0.04, abs(c.x)))) // 8 + 60 * (c.x < 0)
    top = {}                                                   # the strap's upper edge, all the way round
    for f in bm.faces:
        if there(f) and colours[f.index].mean() > 1.3 * RIBS[2]:
            top.setdefault(about(f), []).append(max(v.co.z for v in f.verts))
    top = {a: float(np.percentile(z, 70)) for a, z in top.items()}
    gone = {f for f in bm.faces if there(f) and colours[f.index].mean() < RIBS[2]
            and max(v.co.z for v in f.verts) > top.get(about(f), 1.3) + 0.004}
    for island in _islands([f for f in bm.faces if there(f) and f not in gone]):
        if len(island) < 12:
            gone.update(island)
    bmesh.ops.delete(bm, geom=list(gone), context="FACES")
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    return len(gone)


def hem(body, suit, cloth_uv) -> dict:
    """The cuirass's raw edges round the armholes: the teeth go, and the edge is laid down on the padding."""
    from tools.blender.characters.spellblade.rodin.plates import _face_colours
    colours = _face_colours(body.data)
    on = _on(suit, ("pelvis", "spine", "chest"))
    padding = _tree(suit, lambda f: all(v.index in on for v in f.verts))
    bm = bmesh.new()
    bm.from_mesh(body.data)
    dark = bm.faces.layers.int.new("dark")
    for f in bm.faces:
        c = f.calc_center_median()
        f[dark] = int(not _red(colours[f.index]) and colours[f.index].mean() < 0.2 and HEM[0] < c.z < HEM[1] and c.y < HEM[2] and abs(c.x) > HEM[3])
    gone = 0
    for _ in range(5):
        rims = {}
        for _, f in _open_edges(bm.faces).values():
            rims[f] = rims.get(f, 0) + 1
        teeth = [f for f, n in rims.items() if n >= 2 and f[dark]]
        gone += len(teeth)
        bmesh.ops.delete(bm, geom=teeth, context="FACES")
    rim = {_spot(v) for e, f in _open_edges(bm.faces).values() if f[dark] for v in e.verts}
    laid, rims_at = 0, set()
    for v in bm.verts:
        if not v.link_faces or not all(f[dark] for f in v.link_faces):
            continue
        near = 1.0 if _spot(v) in rim else 0.5 if any(_spot(e.other_vert(v)) in rim for e in v.link_edges) else 0
        if near:
            co, normal, _, d = padding.find_nearest(v.co, 0.07)
            if co is not None:
                v.co = v.co.lerp(co + (co - Vector((0, TRUNK_AXIS, co.z))).normalized() * 0.002, near)
                laid += 1
                if near == 1:
                    rims_at.add(_spot(v))
    uv = bm.loops.layers.uv.active
    for f in bm.faces:                                         # (and what lies on it is of the same cloth)
        if f[dark] and any(_spot(v) in rims_at for v in f.verts):
            for loop in f.loops:
                loop[uv].uv = cloth_uv
    bm.faces.layers.int.remove(dark)
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    return {"teeth": gone, "laid": laid}


def cloth_texel(obj) -> tuple:
    """The texel of the sculpt nearest its arming cloth's colour."""
    from tools.blender.characters.spellblade.rodin.plates import _face_colours
    me = obj.data
    face = me.polygons[int(np.linalg.norm(_face_colours(me) - np.array(CLOTH), axis=1).argmin())]
    return tuple(np.mean([me.uv_layers.active.data[i].uv[:] for i in face.loop_indices], 0))


def finish_shoulders(rig, objects, suit, padding_uv) -> dict:
    from tools.blender.characters.spellblade.rodin.plates import COLLAR_CENTRE, COLLAR_SIZE, elbow_joint, filling, neck
    report, cloth_uv = {}, cloth_texel(objects["Breastplate"])
    arms = _on(suit, ("upper_arm.", "forearm.", "elbow.", "clavicle.", "pauldron."))
    for side in "LR":                                          # (the wrists' padding is whole, and the hands were fitted to it)
        elbow, wrist = (rig.data.bones[f"{n}.{side}"].head_local for n in ("forearm", "hand"))
        along = wrist - elbow
        arms = {i for i in arms if (suit.data.vertices[i].co - elbow).dot(along) / along.length_squared < WRIST
                or (suit.data.vertices[i].co.x > 0) != (side == "R")}
    chest = {i for i in _on(suit, ("pelvis", "spine", "chest", "neck", "head")) if suit.data.vertices[i].co.z > TRUNK[0]}
    report["suit"] = _delete(suit, lambda f: all(v.index in arms for v in f.verts) or any(v.index in chest for v in f.verts))
    for side in "LR":
        report[f"pauldron.{side}"] = pauldron(objects[f"Pauldron.{side}"], rig, side)
        report[f"rerebrace.{side}"] = rerebrace(objects[f"Gauntlet.{side}"], rig, side)
        report[f"elbow.{side}"] = elbow_joint(suit, rig, objects[f"Gauntlet.{side}"], cloth_uv, side)
        report[f"arm.{side}"] = arm(suit, objects[f"Gauntlet.{side}"], rig, cloth_uv, side)
    report["flank"] = mirror_flank(objects["Breastplate"])
    report["ribs"] = ribs(objects["Breastplate"])
    report["trunk"] = trunk(suit, objects["Breastplate"], cloth_uv)
    report["hem"] = hem(objects["Breastplate"], suit, cloth_uv)
    shells = [objects[n] for n in ("Breastplate", "Pauldron.L", "Pauldron.R")]
    report["collar"] = filling(suit, shells, padding_uv, COLLAR_CENTRE, COLLAR_SIZE)
    report["neck"] = neck(suit, rig, cloth_uv)
    return report
