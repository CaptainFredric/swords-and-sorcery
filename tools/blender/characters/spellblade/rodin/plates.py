"""The sculpt's own armour as rigid plates over a dark undersuit (RODIN_PLATES=1; the last of parts.py's work).

Rodin's sculpt is one fused shell, so any skinning that blends two bones across a plate stretches it: at a deep bend it
smears or folds through itself. Here the limbs' plates go wholly to one bone each, and nothing on them ever stretches:

- **Plates** (`rigidify`): the pauldrons, upper arms, vambraces and the elbow, knee and ankle cops. Each face takes the
  bone that carries most of its corners, the labels are smoothed over the surface so a boundary runs as a line, and the
  edges between plates are split. The cuirass, belt and thighs stay skinned: cut rigid they cracked into slivers at
  every turn of the trunk; the cuirass instead passes from pelvis to chest in one smooth curve (`bind_trunk`).
- **Scarf** (`bind_scarf`): the red cloth round the neck, all the chest's, so a raised arm no longer tears it.
- **Undersuit** (`undersuit`, `filling`): a copy of the trunk and limbs, 9 mm in, in the padding's dark slate. Where a
  bend opens a gap between two plates it shows arming cloth, never the sky. Any of it that is not under a plate goes.
- **Cleaning**: what the sculpt's own cape, tabard and sword left on the body when they were cut off it
  (`drop_cloth_remnants`, `drop_old_pommel`, `clean_stains`, `drop_scraps`), and the teeth of the cut arms (`sand_edges`).

The helmet (wholly the head's) and the remodelled hands (each lame already rigid) are left as they are. The boots are
stood on production's soles later, by scripts/splice-spellblade-body.mjs, which knows both models.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from tools.blender.characters.spellblade.rodin.hands import CUFF
from tools.blender.characters.spellblade.rodin.helmet import forge_helmet

PLATE_PARTS = ("Breastplate", "Pauldron.L", "Pauldron.R", "Gauntlet.L", "Gauntlet.R",
               "Greave.L", "Greave.R", "Boot.L", "Boot.R")
# the body but its pauldrons and boots (one rigid shell each: no gap of theirs opens) and its scarf (`undersuit` leaves
# the red cloth and the collar out: a suit under thin cloth shows through it)
SUIT_PARTS = tuple(n for n in PLATE_PARTS if not n.startswith(("Pauldron", "Boot")))
SUIT_REACH = 0.05             # metres: a suit face with no plate over it within this is out in the open, and goes
SUIT_SHOULDER = 0.6           # a suit face with more than this share of its weight on the shoulder's bones goes
SUIT_COLLAR = 1.42            # metres: no suit on the trunk above this
WAIST = (1.155, 1.39)         # metres: the trunk passes from pelvis through spine to chest over this height, from the top of the belt
SCARF_FLOOR = 1.15            # metres: red cloth above this is the scarf and the cape's top
SCARF_HEM = (1.30, 11.0)       # the scarf's lower edge at the back: z = first + second * x^2 (metres, before the rest lift)
HEM = (1.470, -0.06)          # metres: where the scarf ends at the back, and how far back that is
STAINS = (0.05, 1.20, 1.70)   # metres: the back from the waist to the shoulders (further forward than, above, below)
SEAT = (0.0, -0.21, 0.15, 1.07)   # metres: behind this, from here to here across, below the belt
SAND_ROUNDS = 4
SCRAP = (8, 0.004)             # an island of this many faces or fewer and less than this area (m2) is a crumb of a cut
CUFF_COVER = 0.032             # metres back from the cuff's seat the vambrace ends: the cuff reaches 65 mm over it
CUFF_CLEAR = 0.003             # metres: how far inside the cuff's sides the vambrace is kept
CUFF_PAST = 0.006              # metres: and how far past its rim that still holds, easing off
LINING = (0.9, 0.004)          # the cuff's lining: its size against the cuff (within its flat sides), and how far back from its seat it sits (metres)
WRIST = (0.040, 0.030, 0.012)  # metres: the padded wrist's radius at the cuff and at the hand, and how far it goes into the hand
SHOULDER = (0.17, 0.23, 0.16)  # metres from the middle: inside the first a shoulder's piece is the trunk's own cloth, and
#                                inside the second too where it is darker than the third (its plate's rim starts at 0.19)
COLLAR_CENTRE = (0.0, -0.02, 1.50)   # metres, before the rest lift: the base of the neck
COLLAR_SIZE = (0.25, 0.20, 0.12)     # the filling's furthest reach across, fore and aft, and up
NECK = ((-0.075, 0.098), (-0.035, 0.092), (-0.030, 0.086), (0.010, 0.089), (0.015, 0.083), (0.055, 0.086), (0.060, 0.080), (0.105, 0.078))   # from the neck's joint up: height, radius (m), a padded band at a time
ELBOW_BALL, ELBOW_CLEAR = 0.075, 0.10   # the elbow's dark ball (radius, m), and how far round it the suit's torn sleeve is dropped
SKIP_BONES = ("tabard", "cape", "finger_", "thumb_")
SMOOTH_ROUNDS = 4
# the bones whose plates go rigid: the joints' cops (the sculpt's couters, poleyns and ankle plates). The
# rest of the shell keeps Rodin's smooth weights: it is one fused surface (cuirass, belt, scarf and cape welded
# together), and cut rigid along the chest, spine and pelvis it cracked into slivers at every turn of the trunk
RIGID_BONES = ("elbow.", "knee.", "ankle.")
# and the arms: the pauldron, the upper arm's plate and the vambrace, each on its own bone, none of it on
# the trunk (left blended, the sword arm's reach in Slash_3 drew them out 24 cm)
RIGID_BY_PART = {"Gauntlet": RIGID_BONES + ("upper_arm.", "forearm."), "Pauldron": ("pauldron.",)}
# a pauldron is one plate, all of it on its own bone; and what the sculpt's weights gave the shoulder's bones on the arm
# goes to the upper arm: split between them, the seams were saw teeth that a raised arm showed from behind
MERGE_BONES = {"Gauntlet": (("pauldron.", "clavicle."), "upper_arm."),
               "Pauldron": (("clavicle.", "upper_arm.", "elbow.", "forearm."), "pauldron.")}
TRUNK = ("spine", "chest", "pelvis", "neck")
UNDERSUIT_INSET = 0.009       # metres the undersuit sits inside the plates
TABARD = (0.112, 1.052, 0.160)   # metres: the tabard's half width at its top, the belt's lower edge, and what is behind the cloth
PANEL = (0.100, 0.885, 1.075, 0.203)   # metres: that panel's half width, foot, head and how far forward
ARMPIT = 0.125                 # metres in from the upper arm's bone: from here on the ribs are the trunk's
ARMPIT_LAP = 0.025             # and this much of them stays on the arm too
STRIP = (0.12, 0.95)            # metres: strips of the seat down the back of a thigh: further out than, and below
FRINGE = (0.095, 0.135, 1.062)   # metres: where the old tabard's border hung: from the middle, to here, below this
VAMBRACE_WHOLE = (300, 0.047)   # degrees round the sword forearm: the middle of the side the sculpt left whole; and metres
                               # from the cuff's middle toward it: where it is mirrored, so both sides stand as far off the cuff
SUIT_FOLLOW = (0.035, 0.004)   # metres: a corner of the suit rides as the plates within the first do, the nearest most; and how
                               # much further in it goes where a plate covers it
UNDERSUIT_KEEP = 0.35         # share of its faces the undersuit keeps after thinning


def _weights(obj) -> list[dict[str, float]]:
    names = {g.index: g.name for g in obj.vertex_groups}
    return [{names[g.group]: g.weight for g in v.groups if g.weight > 0} for v in obj.data.vertices]


def _hand_vertex(w: dict[str, float]) -> bool:
    return any(k.startswith(("finger_", "thumb_")) for k in w) or w.get("hand.L", 0) + w.get("hand.R", 0) > 0.3


def _off_trunk(obj) -> None:
    for v, w in zip(obj.data.vertices, _weights(obj)):
        arm = {k: x for k, x in w.items() if k not in TRUNK}
        total = sum(arm.values())
        if total < 1e-4 or len(arm) == len(w):
            continue
        for k in w:
            if k in TRUNK:
                obj.vertex_groups[k].remove([v.index])
        for k, x in arm.items():
            obj.vertex_groups[k].add([v.index], x / total, "REPLACE")


def _cull_exposed(suit, plates) -> int:
    """The inset is one distance everywhere, so where the armour is thinner or folded the suit comes out of its far
    side as dark shards. A corner is under the armour when the first thing outward of it is the inside of a plate."""
    trees = []
    for obj in plates:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        trees.append(BVHTree.FromBMesh(bm))
        bm.free()

    def covered(point, normal) -> bool:
        hits = [h for h in (t.ray_cast(point, normal, SUIT_REACH) for t in trees) if h[0] is not None]
        return bool(hits) and min(hits, key=lambda h: h[3])[1].dot(normal) > 0

    bm = bmesh.new()
    bm.from_mesh(suit.data)
    bm.normal_update()
    out = {v for v in bm.verts if not covered(v.co, v.normal)}
    doomed = [f for f in bm.faces if any(v in out for v in f.verts) or not covered(f.calc_center_median(), f.normal)]
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(suit.data)
    bm.free()
    suit.data.update()
    return len(doomed)


def undersuit(objects: dict, padding_uv) -> bpy.types.Object:
    """The dark padded suit under the plates (see the module notes)."""
    copies = []
    for name in SUIT_PARTS:
        src = objects[name]
        obj = src.copy()
        obj.data = src.data.copy()
        bpy.context.scene.collection.objects.link(obj)
        c = _face_colours(obj.data)
        red = (c[:, 0] > 0.2) & (c[:, 0] > 2.2 * c[:, 1]) & (c[:, 0] > 2 * c[:, 2])
        cut = bmesh.new()
        cut.from_mesh(obj.data)
        cut.faces.ensure_lookup_table()
        bmesh.ops.delete(cut, geom=[f for f in cut.faces if red[f.index] or (
            name == "Breastplate" and f.calc_center_median().z > SUIT_COLLAR)], context="FACES")
        bmesh.ops.remove_doubles(cut, verts=cut.verts, dist=1e-4)   # (joined first: a split seam's two sides shrink apart)
        # (nor on the shoulder: the upper arm is one plate up under the pauldron, and a suit that bends came through both)
        deform = cut.verts.layers.deform.verify()
        shoulder = {g.index for g in obj.vertex_groups if g.name.startswith(("upper_arm.", "pauldron.", "clavicle."))}
        bmesh.ops.delete(cut, geom=[f for f in cut.faces if sum(
            w for v in f.verts for g, w in v[deform].items() if g in shoulder) > SUIT_SHOULDER * len(f.verts)], context="FACES")
        cut.to_mesh(obj.data)
        cut.free()
        if name.startswith("Gauntlet"):                        # (the arm's suit follows the arm's bones, as its plates do)
            _off_trunk(obj)
        copies.append(obj)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in copies:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    bpy.ops.object.join()
    suit = bpy.context.view_layer.objects.active
    suit.name = suit.data.name = "Undersuit"
    # (the remodelled hands' lames are rigid and close-fitting: no suit under them)
    w = _weights(suit)
    bm = bmesh.new()
    bm.from_mesh(suit.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if _hand_vertex(w[v.index])], context="VERTS")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    for v in bm.verts:
        v.co -= v.normal * UNDERSUIT_INSET
    uv = bm.loops.layers.uv.active
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            loop[uv].uv = padding_uv
    bm.to_mesh(suit.data)
    bm.free()
    suit.data.update()
    try:
        suit.data.free_normals_split()
    except AttributeError:
        pass
    if hasattr(suit.data, "normals_split_custom_set"):
        try:
            bpy.ops.object.select_all(action="DESELECT")
            suit.select_set(True)
            bpy.context.view_layer.objects.active = suit
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except RuntimeError:
            pass
    decimate = suit.modifiers.new("Thin", "DECIMATE")
    decimate.ratio = UNDERSUIT_KEEP
    bpy.ops.object.select_all(action="DESELECT")
    suit.select_set(True)
    bpy.context.view_layer.objects.active = suit
    bpy.ops.object.modifier_move_to_index(modifier="Thin", index=0)
    bpy.ops.object.modifier_apply(modifier="Thin")
    suit["exposed"] = _cull_exposed(suit, [objects[name] for name in PLATE_PARTS])
    for coll in list(suit.users_collection):
        coll.objects.unlink(suit)
    for coll in objects["Greave.L"].users_collection:
        coll.objects.link(suit)
    return suit


def rigidify(obj) -> dict:
    """Every face of `obj` wholly on one bone, its plates split apart (see the module notes)."""
    me = obj.data
    w = _weights(obj)
    names = sorted({k for d in w for k in d})
    index = {n: i for i, n in enumerate(names)}
    part = obj.name.split(".")[0]
    rigid = RIGID_BY_PART.get(part, RIGID_BONES)
    if part == "Pauldron" and "chest" not in index:
        raise ValueError("bind the scarf before the plates")
    # the vambrace's cream rim is one hoop: the half of it the elbow's bone claimed goes with the rest, on the forearm
    c = _face_colours(me)
    rim = (c.mean(1) > 0.38) & (c[:, 0] > 1.08 * c[:, 2]) if part == "Gauntlet" else np.zeros(len(c), bool)
    V = np.zeros((len(w), len(names)))
    for i, d in enumerate(w):
        for k, v in d.items():
            V[i, index[k]] = v
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bm.verts.ensure_lookup_table()
    keep = np.array([not _hand_vertex(w[v.index]) for v in bm.verts])
    skip = np.array([n.startswith(SKIP_BONES) for n in names])
    label = np.full(len(bm.faces), -1)
    for f in bm.faces:
        idx = [v.index for v in f.verts]
        if not keep[idx].all():
            continue
        s = V[idx].sum(0)
        s[skip] = -1
        if part == "Pauldron" and s[index["chest"]] > 0.99 * len(idx):     # (the scarf: the chest's)
            label[f.index] = -2
            continue
        if part in RIGID_BY_PART:
            s[[index[n] for n in TRUNK if n in index]] = -1
        best = int(s.argmax())
        take, give = MERGE_BONES.get(part, (None, None))
        if take and names[best].startswith(take):
            best = index.get(give + names[best][-1], best)
        if rim[f.index] and names[best].startswith("elbow."):
            best = index[names[best].replace("elbow.", "forearm.")]
        label[f.index] = best if names[best].startswith(rigid) else -2
    # neighbours by shared edge, for the smoothing
    nbr = [[g.index for e in f.edges for g in e.link_faces if g.index != f.index] for f in bm.faces]
    for _ in range(SMOOTH_ROUNDS):
        new = label.copy()
        for i, n in enumerate(nbr):
            if label[i] < 0 or not n:
                continue
            if label[i] == -1:
                continue
            votes = {}
            for j in n:
                if label[j] != -1:
                    votes[label[j]] = votes.get(label[j], 0) + 1
            if not votes:
                continue
            best = max(votes, key=votes.get)
            if votes[best] >= 2 and best != label[i]:
                new[i] = best
        label = new
    # split every edge whose two faces ride different bones
    seams = [e for e in bm.edges if len(e.link_faces) == 2
             and (label[e.link_faces[0].index] >= 0 or label[e.link_faces[1].index] >= 0)
             and label[e.link_faces[0].index] != label[e.link_faces[1].index]
             and -1 not in (label[e.link_faces[0].index], label[e.link_faces[1].index])]
    layer = bm.faces.layers.int.new("plate_bone")
    for f in bm.faces:
        f[layer] = int(label[f.index])
    bmesh.ops.split_edges(bm, edges=seams)
    deform = bm.verts.layers.deform.verify()
    groups = {n: (obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n)).index for n in names}
    moved = 0
    for v in bm.verts:
        bones = {f[layer] for f in v.link_faces}
        if len(bones) != 1 or min(bones) < 0:
            continue
        bone = names[bones.pop()]
        dv = v[deform]
        dv.clear()
        dv[groups[bone]] = 1.0
        moved += 1
    bm.faces.layers.int.remove(layer)
    # keep each corner's normal (the split must not change the shading)
    old = np.empty(len(me.loops) * 3)
    me.corner_normals.foreach_get("vector", old)
    bm.to_mesh(me)
    bm.free()
    me.update()
    counts = np.bincount(label[label >= 0], minlength=len(names))
    return {"faces": int((label >= 0).sum()), "seams": len(seams), "rigidVertices": moved,
            "plates": {names[i]: int(c) for i, c in enumerate(counts) if c}}


def drop_cloth_remnants(obj) -> int:
    """The sculpt's cape and tabard left cloth on the body behind and below the cut that freed them. The game's cloth
    hangs over it, so any that shows is a ghost of a second cape: the red faces behind the body under 1.15 m and in
    front under 0.95 m go."""
    me = obj.data
    image = next((n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None)
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    doomed = []
    for p in me.polygons:
        u = uv[p.loop_start:p.loop_start + p.loop_total].mean(0)
        r, g, b = px[int(u[1] % 1 * h) % h, int(u[0] % 1 * w) % w, :3]
        if r > 0.2 and r > 2.2 * g and r > 2 * b:
            z, y = p.center.z, p.center.y
            if (y < -0.1 and z < 1.15) or (y >= -0.1 and z < 0.95):
                doomed.append(p.index)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in doomed], context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    return len(doomed)


OLD_GRIP = ((0.521, -0.050, 0.869), (0.367, -0.127, 1.091))   # metres, rest: the sculpt's own grip, guard end to pommel


GRIP_STUB = (0.13, 0.108, 10, 85)   # the old grip's own stub on the vambrace: from this far down the forearm, what stands
#                                     further than this off its line, between these degrees round it from the old grip's
#                                     side (the vambrace's rim, as far out, is all on the other side: -60 to -20)


def drop_old_pommel(gauntlet, rig) -> int:
    """The sculpt's sword went, but its grip and pommel stayed fused along the outside of the forearm: the faces round
    that line that stand off the forearm go."""
    start, end = (np.array(p) for p in OLD_GRIP)
    line = (end - start) / np.linalg.norm(end - start)
    elbow = np.array(rig.matrix_world @ rig.data.bones["forearm.R"].head_local)
    arm = np.array(rig.matrix_world @ rig.data.bones["forearm.R"].tail_local) - elbow
    arm = arm / np.linalg.norm(arm)
    beside = (start + end) / 2 - elbow
    beside = beside - arm * (beside @ arm)
    beside = beside / np.linalg.norm(beside)
    me = gauntlet.data
    doomed = []
    for p in me.polygons:
        c = np.array(gauntlet.matrix_world @ p.center)
        along = float((c - start) @ line)
        off = np.linalg.norm(c - start - line * along)
        from_arm = np.linalg.norm((c - elbow) - arm * ((c - elbow) @ arm))
        turn = np.degrees(np.arctan2((c - elbow) @ np.cross(arm, beside), (c - elbow) @ beside))
        stub = (c - elbow) @ arm > GRIP_STUB[0] and from_arm > GRIP_STUB[1] and GRIP_STUB[2] < turn < GRIP_STUB[3]
        if stub or (-0.08 < along < 0.40 and ((off < 0.12 and from_arm > 0.155) or (off < 0.06 and from_arm > 0.115))):
            doomed.append(p.index)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in doomed], context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    return len(doomed)


def trim_wrist(gauntlet, cuff, padding_uv) -> int:
    """The sculpt's hand was cut off square to the sword's grip, its new cuff sits square to the forearm: what of the
    vambrace stood out past the cuff, a sawn-off splinter beside the fist, is sliced off inside it. A dark
    lining closes the cuff there and a padded wrist runs from it into the hand, bending with both: without them a bent
    hand came away from an empty tube with the grass showing through."""
    seat, toward, radius = Vector(cuff[0]), Vector(cuff[1]), cuff[2]
    names = {g.index: g.name for g in gauntlet.vertex_groups}
    bm = bmesh.new()
    bm.from_mesh(gauntlet.data)
    deform, uv = bm.verts.layers.deform.verify(), bm.loops.layers.uv.verify()

    def vambrace(face) -> bool:                                # (the built hand and cuff are painted with single texels)
        first = face.loops[0][uv].uv
        if all((loop[uv].uv - first).length < 1e-6 for loop in face.loops):
            return False
        share = sum(w for v in face.verts for g, w in v[deform].items() if names[g].startswith("forearm."))
        return share > 0.5 * len(face.verts)
    faces = [f for f in bm.faces if vambrace(f)]
    at = gauntlet.matrix_world.inverted() @ (seat + toward * CUFF_COVER)
    normal = (gauntlet.matrix_world.inverted().to_3x3() @ toward).normalized()
    near = {e for f in faces for e in f.edges}
    verts = {v for f in faces for v in f.verts}
    # what of the vambrace pokes out through the cuff's flat sides (dark specks all over it) is drawn in under them
    middle = gauntlet.matrix_world.inverted() @ seat
    for v in verts:
        along = (v.co - middle).dot(normal)
        off = v.co - middle - normal * along
        inside = np.interp(along, (0, 0.78 * CUFF["length"], CUFF["length"]), (0.96, CUFF["flare"], 1.05 * CUFF["flare"])) \
            * radius * np.cos(np.pi / CUFF["sides"]) - CUFF_CLEAR
        if 0 < along < CUFF["length"] + 0.004 and off.length > inside:
            v.co = middle + normal * along + off * (inside / off.length)
        if -0.02 < along < CUFF["length"] + 0.004:                  # (and none of it goes with the hand: it is under the cuff)
            v[deform].clear()
            v[deform][gauntlet.vertex_groups[f"forearm.{gauntlet.name[-1]}"].index] = 1.0
    bmesh.ops.bisect_plane(bm, geom=[*verts, *near, *faces], plane_co=at, plane_no=normal, dist=1e-5)
    doomed = [f for f in bm.faces if vambrace(f) and (f.calc_center_median() - at).dot(normal) < 0]
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    side = gauntlet.name[-1]
    forearm, hand = (gauntlet.vertex_groups[f"{bone}.{side}"].index for bone in ("forearm", "hand"))
    centre = gauntlet.matrix_world.inverted() @ (seat + toward * LINING[1])
    heel = sorted((v for v in bm.verts if v[deform].get(hand, 0) > 0.5), key=lambda v: -(v.co - centre).dot(normal))
    heel = sum((v.co for v in heel[:len(heel) // 4]), Vector()) / (len(heel) // 4) - normal * WRIST[2]
    across = normal.orthogonal().normalized()

    def ring(middle, radius, share):                           # (`share` of it the hand's, the rest the forearm's)
        out = [bm.verts.new(middle + Matrix.Rotation(2 * np.pi * k / 12, 3, normal) @ across * radius) for k in range(12)]
        for v in out:
            for group, w in ((forearm, 1 - share), (hand, share)):
                if w > 0:
                    v[deform][group] = w
        return out
    rings = [ring(centre, radius * LINING[0], 0.0)]            # the lining, then the wrist's sleeve out to the hand
    rings += [ring(centre.lerp(heel, t), WRIST[0] + (WRIST[1] - WRIST[0]) * t, t) for t in (0.0, 1 / 3, 2 / 3, 1.0)]
    for near, far in zip(rings, rings[1:]):
        for k in range(12):
            face = bm.faces.new((near[k], near[(k + 1) % 12], far[(k + 1) % 12], far[k]))
            face.normal_update()
            out = -normal if near is rings[0] else face.calc_center_median() - centre.lerp(heel, 0.5)
            if near is not rings[0]:
                out = out - normal * out.dot(normal)
            if face.normal.dot(out) < 0:
                face.normal_flip()
            for loop in face.loops:
                loop[uv].uv = padding_uv
    bm.to_mesh(gauntlet.data)
    bm.free()
    gauntlet.data.update()
    return len(doomed)


def tuck_under_cuff(gauntlet, cuff, clear: float = CUFF_CLEAR, reach: float = 1.0) -> int:
    """What the later passes (the vambrace mended, plates merged and sanded) brought out again through the cuff's sides,
    a leaf of plate up to 2 cm proud of it, drawn back in under them; just past its rim, no further out than a slope.
    (The suit's own scraps there too, `clear` further in: what of it lies within `reach` of the cuff's middle.)"""
    inverse = gauntlet.matrix_world.inverted()
    middle, normal, radius = inverse @ Vector(cuff[0]), (inverse.to_3x3() @ Vector(cuff[1])).normalized(), cuff[2]
    me, moved, length = gauntlet.data, 0, CUFF["length"]
    uv = me.uv_layers.active.data
    sculpt = {v for p in me.polygons if reach < 1 or any((uv[l].uv - uv[p.loop_start].uv).length > 1e-6 for l in p.loop_indices) for v in p.vertices}
    for i in sculpt:
        along = (me.vertices[i].co - middle).dot(normal)
        off = me.vertices[i].co - middle - normal * along
        if not 0 < along < length + CUFF_PAST or off.length > reach:
            continue
        inside = np.interp(along, (0, 0.78 * length, length), (0.96, CUFF["flare"], 1.05 * CUFF["flare"])) \
            * radius * np.cos(np.pi / CUFF["sides"]) - clear + max(0.0, along - length)
        if off.length > inside:
            me.vertices[i].co = middle + normal * along + off * (inside / off.length)
            moved += 1
    me.update()
    return moved


def _face_colours(me) -> np.ndarray:
    image = next((n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None)
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    uv = np.array([uv[p.loop_start:p.loop_start + p.loop_total].mean(0) for p in me.polygons])
    return px[(uv[:, 1] % 1 * h).astype(int) % h, (uv[:, 0] % 1 * w).astype(int) % w, :3]


def _is_red(c) -> np.ndarray:
    return (c[:, 0] > 0.14) & (c[:, 0] > 1.9 * c[:, 1]) & (c[:, 0] > 1.8 * c[:, 2])


def hem_scarf(obj, padding_uv) -> dict:
    """The scarf's back edge, which the cape's cut left in torn triangles over the game's cape: cut straight at `HEM`.
    With it go the red scraps of that cape under the belt, and the red its paint bled onto the dark cloth in the shoulders."""
    me = obj.data
    c = _face_colours(me)
    red = _is_red(c)
    dark = (c.mean(1) < SHOULDER[2]) & (c[:, 0] < 1.5 * c[:, 2])     # (the scarf's own shade is dark too, but red)
    bm = bmesh.new()
    bm.from_mesh(me)
    cloth = bm.faces.layers.int.new("red")
    bm.faces.ensure_lookup_table()
    uv = bm.loops.layers.uv.active
    fringe, bled = [], 0
    for f in bm.faces:
        m = f.calc_center_median()
        f[cloth] = int(red[f.index] and m.y < HEM[1] and m.z > SCARF_FLOOR)
        if red[f.index] and obj.name.startswith("Breastplate") and m.y < 0 and m.z < 1.10:
            fringe.append(f)
        elif dark[f.index] and obj.name.startswith("Pauldron") and abs(m.x) < SHOULDER[1]:
            for loop in f.loops:
                loop[uv].uv = padding_uv
            bled += 1
    bmesh.ops.delete(bm, geom=fringe, context="FACES")
    faces = [f for f in bm.faces if f[cloth]]
    bmesh.ops.bisect_plane(bm, geom=list({g for f in faces for g in (*f.verts, *f.edges, f)}), dist=1e-5,
                           plane_co=(0, 0, HEM[0]), plane_no=(0, 0, 1))
    below = [f for f in bm.faces if f[cloth] and f.calc_center_median().z < HEM[0]]
    bmesh.ops.delete(bm, geom=below, context="FACES")
    bm.faces.layers.int.remove(cloth)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return {"fringe": len(fringe), "below": len(below), "bled": bled}


def bind_scarf(obj) -> dict:
    """The scarf and the cape's top wholly the chest's. The split by bone had left two fifths of it on the pauldrons, so
    every raised arm tore it. With it goes the dark cloth inside each shoulder's rim (`SHOULDER`), which is the trunk's: on
    the pauldron's bone it swung up in shreds behind a raised arm, and left the ribs open. What the cape's cut left hanging below the scarf at the back (a torn panel and scraps of
    its border) goes: the game's cape has its own top there, over production's backplate."""
    me = obj.data
    c = _face_colours(me)
    red = (c[:, 0] > 0.2) & (c[:, 0] > 2.2 * c[:, 1]) & (c[:, 0] > 2 * c[:, 2])
    cream = (c.mean(1) > 0.4) & (c[:, 0] > c[:, 2])
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.faces.layers.int.new("cloth")
    bm.faces.ensure_lookup_table()
    cloth = {f for f in bm.faces if red[f.index] and f.calc_center_median().z > SCARF_FLOOR}
    def panel(f):
        m = f.calc_center_median()
        return m.y < -0.08 and abs(m.x) < 0.30 and m.z < SCARF_HEM[0] + SCARF_HEM[1] * m.x * m.x and m.z < 1.50
    def border(f):                                             # (the cape's cream edging: nothing else back there is cream)
        m = f.calc_center_median()
        return cream[f.index] and m.y < -0.12 and (panel(f) or abs(m.x) < 0.17 and SCARF_FLOOR < m.z < 1.55)
    scraps = [f for f in bm.faces if f in cloth and panel(f) or border(f)]
    cloth -= set(scraps)
    if obj.name.startswith("Pauldron"):
        dark = c.mean(1) < SHOULDER[2]
        for f in set(bm.faces) - cloth - set(scraps):
            x = abs(f.calc_center_median().x)
            if x < SHOULDER[0] and not cream[f.index]:
                cloth.add(f)
            elif x < SHOULDER[1] and dark[f.index]:            # (its edge was torn, and stood out of the scarf in spikes:
                scraps.append(f)                               #  the flank's filling is there instead)
    for f in cloth:
        f[layer] = 1
    edges = [e for e in bm.edges if len({f[layer] for f in e.link_faces}) == 2]
    bmesh.ops.delete(bm, geom=scraps, context="FACES")
    bmesh.ops.split_edges(bm, edges=[e for e in edges if e.is_valid])
    group = obj.vertex_groups.get("chest") or obj.vertex_groups.new(name="chest")
    deform = bm.verts.layers.deform.verify()
    bound = 0
    for v in bm.verts:
        if v.link_faces and all(f[layer] for f in v.link_faces):
            v[deform].clear()
            v[deform][group.index] = 1.0
            bound += 1
    bm.faces.layers.int.remove(layer)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return {"faces": len(cloth), "vertices": bound, "scraps": len(scraps)}


def clean_stains(obj, padding_uv) -> int:
    """Where the cape was cut from the back, the sculpt's paint runs from its red into the plate beside it: those faces
    take the padding's plain slate, or they read as torn cloth at every turn of the arm."""
    me = obj.data
    c = _face_colours(me)
    red = (c[:, 0] > 0.2) & (c[:, 0] > 2.2 * c[:, 1]) & (c[:, 0] > 2 * c[:, 2])
    stained = (c[:, 0] > 1.25 * c[:, 1]) & (c[:, 0] > 1.1 * c[:, 2]) & (c.mean(1) < 0.2) & ~red
    uv = me.uv_layers.active.data
    count = 0
    # and what is left of the cape's own cloth on the seat of the trousers, under the belt and between the pouches: seen
    # whenever the game's cape swings aside
    seat = (c[:, 0] > 1.5 * c[:, 1]) & (c[:, 2] > 0.85 * c[:, 1])
    for p in me.polygons:
        x, y, z = p.center
        if seat[p.index] and y < SEAT[0] and SEAT[1] < x < SEAT[2] and z < SEAT[3]:
            for loop in p.loop_indices:
                uv[loop].uv = padding_uv
            count += 1
        elif stained[p.index] and p.center.y < STAINS[0] and STAINS[1] < p.center.z < STAINS[2]:
            for loop in p.loop_indices:
                uv[loop].uv = padding_uv
            count += 1
    return count


def sand_edges(obj) -> int:
    """The teeth along a cut edge (faces hanging by one side) go, a few rounds, until the edge runs as a line. The suit is
    behind it. An edge counts as cut only where no face of the same bone meets it in the same place: the mesh is also
    split along its texture's seams, and those are not edges of the armour."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    hand = {g.index for g in obj.vertex_groups if g.name.startswith(("finger_", "thumb_", "hand."))}
    deform = bm.verts.layers.deform.verify()
    spot = {v: (tuple(round(x, 4) for x in v.co), max(v[deform].items(), key=lambda g: g[1])[0] if v[deform] else -1)
            for v in bm.verts}
    sides = {f: [frozenset((spot[e.verts[0]], spot[e.verts[1]])) for e in f.edges] for f in bm.faces
             if not any(g in hand and w > 0.01 for v in f.verts for g, w in v[deform].items())}
    fixed = {frozenset((spot[e.verts[0]], spot[e.verts[1]])) for f in bm.faces if f not in sides for e in f.edges}
    doomed = []
    for _ in range(SAND_ROUNDS):
        meets = {}
        for edges in sides.values():
            for e in edges:
                meets[e] = meets.get(e, 0) + 1
        teeth = [f for f, edges in sides.items() if sum(meets[e] == 1 and e not in fixed for e in edges) >= 2]
        for f in teeth:
            del sides[f]
        doomed += teeth
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(doomed)


def drop_scraps(obj) -> int:
    """The loose crumbs the cuts left (a few faces joined to nothing) go; the gauntlets' studs, as small, are no crumbs."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    deform, uv = bm.verts.layers.deform.verify(), bm.loops.layers.uv.verify()
    hand = {g.index for g in obj.vertex_groups if g.name.startswith("hand.")}

    def stud(faces) -> bool:                                   # (closed, on the hand, each face painted with one texel)
        return all(hand & {g for g, w in v[deform].items() if w > 0.5} for f in faces for v in f.verts) and \
            all((loop[uv].uv - f.loops[0][uv].uv).length < 1e-6 for f in faces for loop in f.loops)
    spots = {}
    for f in bm.faces:                                         # (joined by place: the export's seams are not breaks)
        for v in f.verts:
            spots.setdefault(tuple(round(x, 4) for x in v.co), []).append(f)
    seen, doomed = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        island, stack = [], [f]
        seen.add(f)
        while stack:
            g = stack.pop()
            island.append(g)
            for v in g.verts:
                for h in spots[tuple(round(x, 4) for x in v.co)]:
                    if h not in seen:
                        seen.add(h)
                        stack.append(h)
        if len(island) <= SCRAP[0] and sum(g.calc_area() for g in island) < SCRAP[1] and not stud(island):
            doomed += island
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(doomed)


def trunk_share(z: float) -> tuple:
    """How a point of the trunk at height `z` rides pelvis, spine and chest: one smooth curve over the waist."""
    t = min(1.0, max(0.0, (z - WAIST[0]) / (WAIST[1] - WAIST[0])))
    return ("pelvis", (1 - t) ** 2), ("spine", 2 * t * (1 - t)), ("chest", t * t)


def filling(suit, shells, padding_uv, at, size, bone=None) -> int:
    """A dark filling inside the shells: a ball round `at`, each corner drawn in until it is 2 cm inside whatever covers it.
    Under the scarf (the suit stops at SUIT_COLLAR, or it would show through the thin cloth), which is open at the
    shoulders; and in the chest, whose armholes a raised arm opens. The sky showed through both. Bound to the trunk, or to `bone`."""
    trees = []
    for obj in shells:
        w = _weights(obj)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.verts.ensure_lookup_table()                         # (not the neck: it stands inside the scarf's filling)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if w[v.index].get("neck", 0) + w[v.index].get("head", 0) > 0.5], context="VERTS")
        trees.append(BVHTree.FromBMesh(bm))
        bm.free()
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3 if bone else 4, radius=1.0)
    centre = Vector(at)
    reach = {}
    for v in bm.verts:
        d = v.co.normalized()
        hits = [h[3] for h in (t.ray_cast(centre, d, 0.5) for t in trees) if h[0] is not None]
        radius = 1 / Vector((d.x / size[0], d.y / size[1], d.z / size[2])).length
        reach[v] = min([radius] + [h - 0.02 for h in hits])
    for _ in range(3):                                         # (over a gap no wider than what is round it)
        reach = {v: min(r, sum(reach[e.other_vert(v)] for e in v.link_edges) / len(v.link_edges) + 0.004) for v, r in reach.items()}
    for v, r in reach.items():
        v.co = centre + v.co.normalized() * max(r, 0.01)
    uv = bm.loops.layers.uv.new(suit.data.uv_layers.active.name)
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            loop[uv].uv = padding_uv
    me = bpy.data.meshes.new("Filling")
    bm.to_mesh(me)
    count = len(bm.faces)
    bm.free()
    _join(suit, me, lambda z: ((bone, 1.0),) if bone else trunk_share(z))
    return count


def _join(suit, me, rides) -> None:
    """A mesh made part of the suit, each corner riding the bones `rides(height)` gives it."""
    for m in suit.data.materials:
        me.materials.append(m)
    obj = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj.matrix_world = suit.matrix_world.copy()
    for v in me.vertices:
        for name, x in rides(v.co.z):
            if x > 1e-4:
                (obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)).add([v.index], x, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    suit.select_set(True)
    bpy.context.view_layer.objects.active = suit
    bpy.ops.object.join()


def elbow_joint(suit, rig, gauntlet, padding_uv, side) -> dict:
    """A dark ball in the elbow, under its cop, turning with it. The suit's sleeve ends there where no plate covers it (the
    crook), in a torn edge that hung out as shreds when the arm bent: the ball takes that end's place."""
    at = rig.matrix_world @ rig.data.bones[f"forearm.{side}"].head_local
    bm = bmesh.new()
    bm.from_mesh(suit.data)
    torn = [f for f in bm.faces if (f.calc_center_median() - at).length < ELBOW_CLEAR]
    bmesh.ops.delete(bm, geom=torn, context="FACES")
    bm.to_mesh(suit.data)
    bm.free()
    suit.data.update()
    return {"torn": len(torn), "faces": filling(suit, [gauntlet], padding_uv, at, (ELBOW_BALL,) * 3, f"elbow.{side}")}


def neck(suit, rig, uv) -> int:
    """The padded neck, from inside the scarf up into the helmet. There was only the sculpt's stump, cut off under the
    jaw: a head tipped back stood away from it. It bends with the neck, each ring between the bones it stands between."""
    low, high = (rig.matrix_world @ rig.data.bones[n].head_local for n in ("neck", "head"))
    sides, bm = 12, bmesh.new()
    rings = [[bm.verts.new((r * math.cos(k * math.tau / sides), low.y + 0.012 + r * 1.02 * math.sin(k * math.tau / sides), low.z + z))
              for k in range(sides)] for z, r in NECK]
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(rings[-1])
    layer = bm.loops.layers.uv.new(suit.data.uv_layers.active.name)
    for f in bm.faces:
        for loop in f.loops:
            loop[layer].uv = uv
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Neck")
    bm.to_mesh(me)
    count = len(bm.faces)
    bm.free()
    def rides(z):
        up = min(1.0, max(0.0, (z - low.z + 0.03) / (high.z - low.z + 0.03)))       # chest, then neck, then head
        return ("chest", max(0.0, 1 - 2 * up)), ("neck", 1 - abs(2 * up - 1)), ("head", max(0.0, 2 * up - 1))
    _join(suit, me, rides)
    return count


def bind_trunk(obj) -> int:
    """The cuirass's own weights: nothing on the arms, and from pelvis through spine to chest in one smooth curve over
    the waist (as production's --blend-waist), so a turn of the trunk is spread instead of pinched."""
    trunk = 0
    groups = {n: obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n) for n in ("pelvis", "spine", "chest")}
    weights = _weights(obj)
    for v, w in zip(obj.data.vertices, weights):
        if any(k.startswith(("thigh.", "neck", "head")) and x > 0.02 for k, x in w.items()) or w.get("chest", 0) > 0.999:
            continue
        for g in list(v.groups):
            obj.vertex_groups[g.group].remove([v.index])
        for name, x in trunk_share(v.co.z):
            if x > 1e-4:
                groups[name].add([v.index], x, "REPLACE")
        trunk += 1
    return trunk


def bind_armpit(gauntlet, rig, side) -> int:
    """The sculpt has the ribs beside each arm in one piece with it: the arm's, they lifted off the trunk like a flap when
    it swung back. Cut straight along the arm, `ARMPIT` in from its bone, what is nearer the trunk is the trunk's."""
    shoulder = rig.data.bones[f"upper_arm.{side}"].head_local
    arm = rig.data.bones[f"forearm.{side}"].head_local - shoulder
    inward = Vector((arm.z, 0, -arm.x)).normalized() * (1 if side == "R" else -1)
    me, name = gauntlet.data, f"upper_arm.{side}"
    group = gauntlet.vertex_groups[name].index
    bm = bmesh.new()
    bm.from_mesh(me)
    deform = bm.verts.layers.deform.verify()
    def arms(f):
        return all(v[deform].get(group, 0) > 0.5 for v in f.verts)
    at = shoulder + inward * ARMPIT
    for lap in (0, ARMPIT_LAP):
        faces = [f for f in bm.faces if arms(f)]
        bmesh.ops.bisect_plane(bm, geom=list({g for f in faces for g in (*f.verts, *f.edges, f)}), dist=1e-5,
                               plane_co=at + inward * lap, plane_no=inward)
    # (the arm keeps the first of it as well, so that no daylight opens between the two)
    def past(f):
        return (f.calc_center_median() - at).dot(inward)
    lapped = [f for f in bm.faces if arms(f) and 0 < past(f) < ARMPIT_LAP]
    bmesh.ops.duplicate(bm, geom=list({g for f in lapped for g in (*f.verts, *f.edges, f)}))
    ribs = {f for f in bm.faces if arms(f) and past(f) > 0} - set(lapped)
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({f in ribs for f in e.link_faces}) > 1])
    chest = (gauntlet.vertex_groups.get("chest") or gauntlet.vertex_groups.new(name="chest")).index
    for v in {v for f in ribs for v in f.verts}:
        v[deform].clear()
        v[deform][chest] = 1.0
    bm.to_mesh(me)
    bm.free()
    me.update()
    return len(ribs)


def drop_fringe(body) -> int:
    """Shreds of the sculpt's own tabard, its cream border: they hang below the belt on either side of the game's. And at
    the back, strips of the seat that ran on down a thigh: the pelvis's, they stood off behind a running leg."""
    me = body.data
    c = _face_colours(me)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    shreds = []
    for f in bm.faces:
        m, k = f.calc_center_median(), c[f.index]
        if FRINGE[0] < abs(m.x) < FRINGE[1] and m.y > 0.18 and m.z < FRINGE[2] and k.mean() > 0.25 or (
                abs(m.x) > STRIP[0] and m.y < 0.05 and m.z < STRIP[1] and k.mean() < 0.12):
            shreds.append(f)
    bmesh.ops.delete(bm, geom=shreds, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    return len(shreds)


def mend_vambrace(gauntlet, rig, side="R") -> dict:
    """The sculpt held its own sword against the inside of this forearm; cut away, it left torn leather, chips and an open
    rim there. The vambrace's outer half is whole: the torn half goes, and the whole one is mirrored in its place."""
    bones = rig.data.bones
    elbow, wrist = bones[f"forearm.{side}"].head_local, bones[f"hand.{side}"].head_local
    axis = (wrist - elbow).normalized()
    u = axis.cross(Vector((0, 0, 1))).normalized()
    turn = math.radians(VAMBRACE_WHOLE[0])
    out = (u * math.cos(turn) + axis.cross(u) * math.sin(turn)).normalized()
    me = gauntlet.data
    colours, weights = _face_colours(me), _weights(gauntlet)
    uv = me.uv_layers.active.data
    cuff, vambrace = [], []
    for p in me.polygons:
        corners = np.array([uv[i].uv[:] for i in p.loop_indices])
        c = colours[p.index]
        if np.ptp(corners, axis=0).max() < 1e-5:                       # (one texel: the remodelled cuff and hand)
            if c[0] > 1.6 * c[2] and c.mean() > 0.12:                  # (the cuff's brass rim)
                cuff.append(p.center.copy())
            continue
        ride = {}
        for i in p.vertices:
            for k, x in weights[i].items():
                ride[k] = ride.get(k, 0) + x / len(p.vertices)
        if ride.get(f"forearm.{side}", 0) + ride.get(f"elbow.{side}", 0) + ride.get(f"hand.{side}", 0) < 0.5:
            continue
        dark = c.mean() < 0.075 and not c[0] > 1.5 * c[2]
        if not (dark and (p.center - elbow).dot(axis) < 0.14):         # (the padded elbow is not the vambrace's)
            vambrace.append(p.index)
    middle = sum(cuff, Vector()) / len(cuff) + out * VAMBRACE_WHOLE[1]
    bm = bmesh.new()
    bm.from_mesh(me)
    tag = bm.faces.layers.int.new("vambrace")                         # (first: a new layer unmakes the faces in hand)
    bm.faces.ensure_lookup_table()
    for i in vambrace:
        bm.faces[i][tag] = 1
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({f[tag] for f in e.link_faces}) > 1])
    geom = list({g for f in bm.faces if f[tag] for g in (*f.verts, *f.edges, f)})
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-4, plane_co=middle, plane_no=out)
    torn = [f for f in bm.faces if f[tag] and (f.calc_center_median() - middle).dot(out) < 0]
    bmesh.ops.delete(bm, geom=torn, context="FACES")
    whole = [f for f in bm.faces if f[tag]]
    copy = bmesh.ops.duplicate(bm, geom=list({g for f in whole for g in (*f.verts, *f.edges, f)}))["geom"]
    for v in (g for g in copy if isinstance(g, bmesh.types.BMVert)):
        v.co -= out * (2 * (v.co - middle).dot(out))
    bmesh.ops.reverse_faces(bm, faces=[g for g in copy if isinstance(g, bmesh.types.BMFace)])
    # (what goes down into the cuff goes well inside its wall)
    centre = middle - out * VAMBRACE_WHOLE[1]
    for v in bm.verts:
        d = v.co - centre
        if any(f[tag] for f in v.link_faces) and d.dot(axis) > -0.002:
            v.co -= (d - axis * d.dot(axis)) * 0.22
    seam = [v for v in bm.verts if abs((v.co - middle).dot(out)) < 2e-4 and any(f[tag] for f in v.link_faces)]
    bmesh.ops.remove_doubles(bm, verts=seam, dist=3e-4)
    bm.faces.layers.int.remove(tag)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    me.update()
    return {"torn": len(torn), "whole": len(whole)}


def clear_for_tabard(body, suit, legs, cloth_uv) -> dict:
    """The sculpt's own tabard ended in a torn hem of cloth and padding under the belt, over the top of the game's: cut
    clean away there (the game's goes up behind the belt instead), and the suit and the thighs drawn in behind the cloth."""
    half, belt, front = TABARD
    bm = bmesh.new()
    bm.from_mesh(body.data)
    for co, no in (((half, 0, 0), (1, 0, 0)), ((-half, 0, 0), (1, 0, 0)), ((0, 0, belt), (0, 0, 1))):
        near = [f for f in bm.faces if f.calc_center_median().y > front and f.calc_center_median().z < belt + 0.05
                and abs(f.calc_center_median().x) < half + 0.08]
        geom = {g for f in near for g in (*f.verts, *f.edges, f)}
        bmesh.ops.bisect_plane(bm, geom=list(geom), dist=1e-5, plane_co=co, plane_no=no)
    doomed = [f for f in bm.faces if (c := f.calc_center_median()).y > front and c.z < belt and abs(c.x) < half]
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    # (and a plain panel of its cloth under the buckle: the game's tabard has a notch in its top)
    uv, deform = bm.loops.layers.uv.active, bm.verts.layers.deform.verify()
    pelvis = (body.vertex_groups.get("pelvis") or body.vertex_groups.new(name="pelvis")).index
    x, low, high, y = PANEL
    corners = [bm.verts.new(c) for c in ((-x, y, low), (-x, y, high), (x, y, high), (x, y, low))]
    for v in corners:
        v[deform][pelvis] = 1.0
    panel = bm.faces.new(corners)
    for loop in panel.loops:
        loop[uv].uv = cloth_uv
    bm.normal_update()
    if panel.normal.y < 0:
        panel.normal_flip()
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    drawn = 0
    for obj in (suit, *legs):
        for v in obj.data.vertices:
            beside = min(1.0, max(0.0, (half + 0.05 - abs(v.co.x)) / 0.04))       # (eased in from beside the cloth)
            if v.co.y > front and 0.70 < v.co.z < belt and beside > 0:
                v.co.y += (front - v.co.y) * beside * min(1.0, (v.co.z - 0.70) / 0.08)
                drawn += 1
        obj.data.update()
    return {"faces": len(doomed), "suit": drawn}


def mark_suit(suit) -> None:
    """Know the suit's own corners from the fillings and joints added to it later (they have bones of their own)."""
    mark = suit.data.attributes.new("suit", "INT", "POINT")
    mark.data.foreach_set("value", np.ones(len(suit.data.vertices), dtype=np.int32))


def follow_plates(suit, plates) -> int:
    """The suit was cut from the sculpt before its plates were made rigid, and bent softly under them: a turned waist or
    a run brought it out through the cuirass, the belt and the greaves. Each of its corners rides as the plates over it
    do: wholly with one under the middle of a plate, shared where two meet."""
    points, rides = [], []
    for obj in plates:
        w = _weights(obj)
        for p in obj.data.polygons:
            total = {}
            for i in p.vertices:
                for k, x in w[i].items():
                    total[k] = total.get(k, 0) + x / len(p.vertices)
            points.append(tuple(p.center))
            rides.append(total)
    tree = KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    mark = suit.data.attributes["suit"]
    reach, inset = SUIT_FOLLOW
    count = 0
    for v in suit.data.vertices:
        near = tree.find_range(v.co, reach) if mark.data[v.index].value else []
        if not near:
            continue
        share = {}
        closest = min(d for _, _, d in near)
        for _, i, d in near:
            pull = (1 - d / reach) ** 2 / (1 + ((d - closest) / 0.006) ** 2)
            for k, x in rides[i].items():
                share[k] = share.get(k, 0) + x * pull
        top = sorted(share.items(), key=lambda kv: -kv[1])[:4]
        total = sum(x for _, x in top)
        if total < 1e-6:
            continue
        for g in list(v.groups):
            suit.vertex_groups[g.group].remove([v.index])
        for k, x in top:
            if x / total > 0.01:
                (suit.vertex_groups.get(k) or suit.vertex_groups.new(name=k)).add([v.index], x / total, "REPLACE")
        v.co -= v.normal * inset
        count += 1
    suit.data.attributes.remove(mark)
    suit.data.update()
    return count


def build_plates(rig, objects: dict, padding_uv, cuffs: dict) -> dict:
    report = {"clothRemnants": {name: drop_cloth_remnants(objects[name])
                                for name in ("Breastplate", "Greave.L", "Greave.R")}}
    from tools.blender.characters.spellblade.rodin.parts import nearest_texels          # (parts imports this module)
    from tools.blender.characters.spellblade.rodin.armour import LEATHER, finish_armour    # (and so does armour)
    from tools.blender.characters.spellblade.rodin.helmet import TONES
    from tools.blender.characters.spellblade.rodin.limbs import CLOTH, finish_limbs
    armour = [objects[n] for n in ("HelmetShell", "Crest", "Breastplate", "Pauldron.L", "Pauldron.R", "Greave.L")]
    texels = nearest_texels(armour, {**TONES, **LEATHER, **CLOTH})       # (now: the sculpt's paint goes as its plates do)
    report["helmet"] = forge_helmet(objects, padding_uv, lambda colours: nearest_texels(armour, colours))
    report["wrists"] = {side: trim_wrist(objects[f"Gauntlet.{side}"], cuffs[side], padding_uv) for side in "LR"}
    report["vambrace"] = mend_vambrace(objects["Gauntlet.R"], rig)
    suit = undersuit(objects, padding_uv)
    report["undersuit"] = {"faces": len(suit.data.polygons), "exposed": suit["exposed"]}
    mark_suit(suit)
    report["hem"] = {name: hem_scarf(objects[name], padding_uv) for name in ("Breastplate", "Pauldron.L", "Pauldron.R")}
    report["scarf"] = {name: bind_scarf(objects[name]) for name in ("Breastplate", "Pauldron.L", "Pauldron.R")}
    report["trunk"] = bind_trunk(objects["Breastplate"])
    report["stains"] = {name: clean_stains(objects[name], padding_uv) for name in PLATE_PARTS if not name.startswith(("Greave", "Boot"))}
    report["scraps"] = {name: drop_scraps(objects[name]) for name in PLATE_PARTS}
    for name in PLATE_PARTS:
        report[name] = rigidify(objects[name])
    report["armpits"] = {side: bind_armpit(objects[f"Gauntlet.{side}"], rig, side) for side in "LR"}
    report["fringe"] = drop_fringe(objects["Breastplate"])
    report["undersuit"]["follows"] = follow_plates(suit, [objects[n] for n in PLATE_PARTS if not n.startswith(("Pauldron", "Boot"))])
    report["tabard"] = clear_for_tabard(objects["Breastplate"], suit, [objects["Greave.L"], objects["Greave.R"]],
                                        nearest_texels(armour, {"cloth": (118, 20, 30)})["cloth"])
    report["sanded"] = {name: sand_edges(objects[name]) for name in PLATE_PARTS if name.startswith("Gauntlet")}
    from tools.blender.characters.spellblade.rodin.shoulders import finish_shoulders      # (shoulders uses this module)
    dark = nearest_texels(armour, {"dark": (40, 40, 50)})["dark"]
    report["shoulders"] = finish_shoulders(rig, objects, suit, dark)
    from tools.blender.characters.spellblade.rodin.legs import finish_legs                # (and so does legs)
    texels["dark"] = dark
    report["legs"] = finish_legs(rig, objects, suit, dark, nearest_texels([objects["Greave.L"]], {"steel": (56, 55, 64)})["steel"], texels.__getitem__)
    report["armour"] = finish_armour(rig, objects, suit, texels)
    report["limbs"] = finish_limbs(rig, objects, texels)
    report["tucked"] = {side: tuck_under_cuff(objects[f"Gauntlet.{side}"], cuffs[side]) + tuck_under_cuff(suit, cuffs[side], 0.012, 0.16) for side in "LR"}
    return report
