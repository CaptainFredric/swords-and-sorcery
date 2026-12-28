"""The Spellblade's right leg, made from his left one (the last stage of plates.py).

The sculpt stands with its weight on the left leg. That leg came out whole; the right one, bent and turned under the sword,
has a boot with a twisted sole, straps torn round the ankle, a lump of steel on the outside of it and splinters up the
shin. So from the knee down the right leg's plates, and the padding under them, are the left's, mirrored. The two legs
rest in different poses (the fit gives each bone the sculpt's own joints), so each part is carried bone to bone.

First the left leg's joints. Its pieces were shared out between the bones along ragged lines, through the cloth and the
straps, which tore them whenever a joint bent. The straps' and the kneecap's own edges are clean lines all the way round
(STRAP, KNEE): each piece goes whole to the bone it is on, the cloth in between goes, and padding inside bends with both.

The boots are then stood on the ground by scripts/splice-spellblade-body.mjs (seatBoot).
"""
from __future__ import annotations

import math

import bmesh
import numpy as np
from mathutils import Matrix, Vector

from tools.blender.characters.spellblade.rodin.limbs import finish_leg
from tools.blender.characters.spellblade.rodin.plates import _face_colours

MIRROR = Matrix.Diagonal((-1, 1, 1, 1))
BELOW = ("knee.", "shin.", "ankle.", "foot.")           # what of the leg is mirrored: his own thigh, and what hangs on it, stays
# degrees round the left shin from straight ahead (outward is negative) and metres up: the upper edge of the ankle's straps
STRAP = ((-180, 0.25), (-145, 0.261), (-122, 0.246), (-100, 0.226), (-80, 0.2), (-54, 0.166), (-48, 0.168), (-33, 0.229),
         (10, 0.221), (46, 0.166), (60, 0.168), (80, 0.192), (120, 0.226), (155, 0.233), (176, 0.247), (180, 0.25))
STRAP_TRIM = 0.035             # metres: a pale or brown face this near above the line is the straps' own edge
# and the knee's: the kneecap and its strap's upper edge, their lower edge, and the shin's upper edge
KNEE = {"top": ((-180, 0.612), (-140, 0.615), (-80, 0.613), (-75, 0.618), (-48, 0.641), (-38, 0.588), (-25, 0.611),
                (12, 0.591), (18, 0.565), (28, 0.546), (45, 0.536), (70, 0.561), (100, 0.576), (170, 0.602), (180, 0.607)),
        "low": ((-180, 0.55), (-140, 0.548), (-110, 0.545), (-85, 0.54), (-72, 0.503), (-50, 0.478), (-28, 0.425), (10, 0.402),
                (20, 0.43), (22, 0.465), (45, 0.455), (68, 0.478), (72, 0.492), (120, 0.512), (180, 0.55)),
        "shin": ((-180, 0.51), (-150, 0.517), (-115, 0.51), (-75, 0.475), (-72, 0.503), (-50, 0.478), (-28, 0.425), (10, 0.402),
                 (22, 0.432), (40, 0.42), (50, 0.418), (80, 0.437), (120, 0.457), (180, 0.5))}
KNEE_REACH, EDGE = (0.36, 0.7), 0.018         # metres up: what is looked at; and how near a line the paint decides
# where his own right thigh ends, over the old kneecap and strap (outward is negative again)
RIGHT_HEM = ((-180, 0.615), (-125, 0.625), (-115, 0.641), (-78, 0.641), (-72, 0.626), (-48, 0.658), (0, 0.618), (10, 0.586),
             (18, 0.561), (28, 0.549), (42, 0.546), (55, 0.556), (60, 0.569), (100, 0.576), (140, 0.601), (180, 0.608))
SUIT_HEM = 0.665               # metres up: the suit's own torn hem at both knees goes: the sleeve through the knee is under his trousers
SHARD = 0.0006                 # square metres: a loose piece of a cut smaller than this goes
ANKLE_REACH = 0.36             # metres up: what is below this is looked at
# two sleeves inside them, ring by ring (metres up): the shin plate's own foot, down under the straps, so a turned boot
# opens no gap over them; and in that the padded ankle, the shin's above the first of BEND and the foot's below the second
COLLAR, COLLAR_GAP = (0.29, 0.265, 0.24, 0.215, 0.19, 0.165, 0.145), 0.014
SOCK, SOCK_GAP = (0.32, 0.27, 0.235, 0.2, 0.17, 0.14, 0.11, 0.08), 0.012
BEND = (0.2, 0.115)
SIDES = 14
# and one through the knee, from inside the trousers to inside the shin: metres up; how much of it is the thigh's and the
# knee's (the shin has the rest); and the percent of the plates' corners it reaches out past, to fill the kneecap from
# behind (too thin, and the kneecap stood off the leg when he ran; too thick, and it swallowed the shin's edge)
KNEE_RINGS = {0.7: (1, 0, 0), 0.66: (0.7, 0.3, 0), 0.62: (0.3, 0.7, 10), 0.58: (0.05, 0.95, 15), 0.54: (0, 0.95, 30),
              0.5: (0, 0.9, 50), 0.46: (0, 0.65, 25), 0.42: (0, 0.25, 0), 0.38: (0, 0, 0)}
KNEE_GAP, IN_TROUSERS = 0.006, (0.63, 0.86)    # and above this it narrows to this share, inside the trousers


def _lead(obj) -> list:
    names = [g.name for g in obj.vertex_groups]
    return [max(((g.weight, names[g.group]) for g in v.groups), default=(0, ""))[1] for v in obj.data.vertices]


def _limb(rig, bone, end):
    return rig.data.bones[bone].head_local.copy(), rig.data.bones[end].head_local.copy()


def _carry(rig, bone, end) -> Matrix:
    """What takes the left leg's `bone` (mirrored) onto the right's: joint on joint, laid along it. (No twist about it: at
    rest both legs' plates face the way they do when he stands.)"""
    a, b = (MIRROR @ p for p in _limb(rig, f"{bone}.L", f"{end}.L"))
    c, d = _limb(rig, f"{bone}.R", f"{end}.R")
    along = Matrix.Scale((d - c).length / (b - a).length, 4, (d - c).normalized())
    lay = (b - a).rotation_difference(d - c).to_matrix().to_4x4()
    return Matrix.Translation(c) @ along @ lay @ Matrix.Translation(-a) @ MIRROR


def _halfway(a: Matrix, b: Matrix, joint: Vector) -> Matrix:
    """Between two carries that agree at `joint` (the right leg's): a cop turns half as far as the limb below it."""
    turn = a.to_3x3() @ MIRROR.to_3x3(), b.to_3x3() @ MIRROR.to_3x3()
    middle = turn[0].to_quaternion().slerp(turn[1].to_quaternion(), 0.5).to_matrix() @ MIRROR.to_3x3()
    home = a.inverted() @ joint
    return Matrix.Translation(joint) @ middle.to_4x4() @ Matrix.Translation(-home)


def _copy(left, right, carries: dict, wanted=None) -> int:
    """The left object's faces (those of `wanted` corners) added to `right`, each corner carried with the bones it rides."""
    me, target = left.data, right.data
    names = [g.name for g in left.vertex_groups]
    uv, target_uv = me.uv_layers.active.data, target.uv_layers.active.name
    normals = [Vector(n.vector) for n in me.corner_normals]
    old = [Vector(n.vector) for n in target.corner_normals]
    other = lambda n: n[:-1] + {"L": "R", "R": "L"}[n[-1]] if n[-2:] in (".L", ".R") else n      # noqa: E731
    bm = bmesh.new()
    bm.from_mesh(target)
    layer, deform = bm.loops.layers.uv[target_uv], bm.verts.layers.deform.verify()
    made, turns = {}, {}
    for v in me.vertices:
        share = {names[g.group]: g.weight for g in v.groups if g.weight > 0}
        total = sum(share.values())
        blend = Matrix(((0,) * 4,) * 4)
        for bone, w in share.items():
            blend += (carries.get(bone) or MIRROR) * (w / total)
        made[v.index] = (blend @ v.co, {other(k): w / total for k, w in share.items()})
        turns[v.index] = blend.to_3x3().inverted_safe().transposed()
    verts, extra = {}, []
    for p in me.polygons:
        if wanted is not None and not all(wanted[i] for i in p.vertices):
            continue
        corners = []
        for i in reversed(p.vertices):                               # (mirrored: wound the other way)
            if i not in verts:
                co, share = made[i]
                verts[i] = bm.verts.new(co)
                for bone, w in share.items():
                    group = right.vertex_groups.get(bone) or right.vertex_groups.new(name=bone)
                    verts[i][deform][group.index] = w
            corners.append(verts[i])
        face = bm.faces.new(corners)
        face.smooth, face.material_index = p.use_smooth, p.material_index
        for loop, k in zip(face.loops, reversed(p.loop_indices)):
            loop[layer].uv = uv[k].uv
            extra.append((turns[me.loops[k].vertex_index] @ normals[k]).normalized())
    bm.to_mesh(target)
    bm.free()
    target.normals_split_custom_set([tuple(n) for n in old + extra])
    target.update()
    return len(target.polygons)


def _drop(obj, doomed, some: bool = False) -> int:
    """Delete the faces all of whose corners (or `some` of them) are doomed, keeping the rest's normals."""
    me = obj.data
    keep = [p for p in me.polygons if not (any if some else all)(doomed[i] for i in p.vertices)]
    normals = [tuple(me.corner_normals[k].vector) for p in keep for k in p.loop_indices]
    kept, gone = {p.index for p in keep}, len(me.polygons) - len(keep)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in kept], context="FACES_ONLY")
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context="EDGES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.normals_split_custom_set(normals)
    me.update()
    return gone


def _round_shin(rig, p, side: str = "L") -> tuple[float, float]:
    """Where `p` is about the shin of `side`: degrees round it (outward is negative), and metres off it."""
    foot, knee = _limb(rig, f"foot.{side}", f"shin.{side}")
    middle = foot + (knee - foot) * min(1, max(0, (p.z - foot.z) / (knee.z - foot.z)))
    across = (p.x - middle.x) * (1 if side == "L" else -1)
    return math.degrees(math.atan2(across, p.y - middle.y)), math.hypot(p.x - middle.x, p.y - middle.y)


def _share_out(obj, wanted) -> dict:
    """Each face goes whole to the bone `wanted(face)` names: parted from its neighbours on others, bound to that bone alone.
    "" sends it away, None leaves it be. Loose shards of what was cut go too."""
    me = obj.data
    normals = [tuple(n.vector) for n in me.corner_normals]
    bm = bmesh.new()
    bm.from_mesh(me)
    deform = bm.verts.layers.deform.verify()
    bm.faces.ensure_lookup_table()
    home = {f: wanted(f) for f in bm.faces}
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({home[f] for f in e.link_faces} - {None}) > 1])
    bm.faces.ensure_lookup_table()
    home, gone, seen, spots = {f: wanted(f) for f in bm.faces}, [], set(), {}
    spot = lambda v: tuple(round(x, 4) for x in v.co)                     # noqa: E731 (the plates' own seams are not breaks)
    for f in bm.faces:
        for v in f.verts:
            spots.setdefault(spot(v), []).append(f)
    for f in bm.faces:
        if home[f] is None or f in seen:
            continue
        piece, todo = [], [f]
        seen.add(f)
        while todo:
            g = todo.pop()
            piece.append(g)
            for v in g.verts:
                for h in spots[spot(v)]:
                    if h not in seen and home[h] in (home[f], None):
                        seen.add(h)
                        todo.append(h)
        if home[f] == "" or sum(g.calc_area() for g in piece) < SHARD:
            gone += [g for g in piece if home[g] is not None]
    count = {}
    for v in bm.verts:
        near = {home[f] for f in v.link_faces}
        homes = near - {"", None}
        if homes and not (None in near and min(homes).startswith("thigh")):        # (the thigh blends on into the hips)
            bone = min(homes, key=lambda b: ("thigh", "shin", "knee", "foot").index(b[:-2]))
            v[deform].clear()
            v[deform][(obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)).index] = 1.0
            count[bone] = count.get(bone, 0) + 1
    lost = {f.index for f in gone}
    normals = [n for p in me.polygons if p.index not in lost for n in normals[p.loop_start:p.loop_start + p.loop_total]]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.normals_split_custom_set(normals)
    me.update()
    return {**count, "gone": len(gone)}


def _over(line, turn: float) -> float:
    return float(np.interp(turn, *zip(*line)))


def part_ankle(obj, rig) -> dict:
    """The left leg's plates below ANKLE_REACH, each wholly the shin's or the foot's (STRAP)."""
    colours = _face_colours(obj.data)
    warm = colours[:, 0] > 1.14 * colours[:, 2]
    tone = {}

    def wanted(f):
        warmth = tone.setdefault(f, bool(warm[f.index]))
        if max(v.co.z for v in f.verts) > ANKLE_REACH:
            return None
        c = f.calc_center_median()
        return "shin.L" if c.z - _over(STRAP, _round_shin(rig, c)[0]) > (STRAP_TRIM if warmth else 0) else "foot.L"
    return _share_out(obj, wanted)


def part_knee(obj, rig) -> dict:
    """The left knee's plates, each wholly the thigh's, the knee's or the shin's (KNEE); the cloth between them goes."""
    lead = _lead(obj)
    ours = {i for i, bone in enumerate(lead) if bone in ("thigh.L", "knee.L", "shin.L")}
    colours, keep, tone = _face_colours(obj.data), {}, {}
    warm = colours[:, 0] > 1.14 * colours[:, 2]

    def wanted(f):
        tone.setdefault(f, bool(warm[f.index]))
        if not keep.setdefault(f, all(v.index in ours for v in f.verts)):
            return None
        if max(v.co.z for v in f.verts) <= KNEE_REACH[0] or max(v.co.z for v in f.verts) > KNEE_REACH[1]:
            return None
        c = f.calc_center_median()
        turn, pale = _round_shin(rig, c)[0], tone[f]
        top, low, shin = (_over(KNEE[edge], turn) for edge in ("top", "low", "shin"))
        # (near a line the paint decides: the pale rims and straps are plate, the dark over and between them cloth, and
        # where kneecap and shin meet the steel is the kneecap's and the pale edge the shin's)
        if c.z > top + (EDGE if pale else 0):
            return "thigh.L"
        if low - shin < 0.001:
            return "knee.L" if c.z > low + (EDGE if pale else -EDGE) else "shin.L"
        if shin < c.z < low:
            return ("knee.L" if c.z > (low + shin) / 2 else "shin.L") if pale else ""
        return "knee.L" if c.z >= low else "shin.L"
    return _share_out(obj, wanted)


def hem_thigh(obj, rig) -> dict:
    """What of the old right leg is below his thigh's hem goes, all the way down."""
    lead = _lead(obj)
    leg = {i for i, bone in enumerate(lead) if bone.endswith(".R") and bone.startswith(("thigh.", *BELOW))}
    colours, ours, tone = _face_colours(obj.data), {}, {}
    warm = (colours[:, 0] > 1.14 * colours[:, 2]) & (colours.mean(1) > 0.12)

    def wanted(f):
        tone.setdefault(f, bool(warm[f.index]))
        if not ours.setdefault(f, all(v.index in leg for v in f.verts)):
            return None
        c = f.calc_center_median()
        if c.z < _over(RIGHT_HEM, _round_shin(rig, c, "R")[0]) + (3 * EDGE if tone[f] else 0):       # (and the old rims)
            return ""
        return "thigh.R" if max(v.co.z for v in f.verts) < KNEE_REACH[1] else None
    return _share_out(obj, wanted)


def sleeve(obj, plates, rig, rings, gap: float, uv, share=None, narrow=None) -> int:
    """A sleeve round the left leg just inside the plates, in `obj`: the shin's, or riding the bones `share(z)` gives."""
    near = [[[] for _ in range(SIDES)] for _ in rings]
    for plate in plates:
        for p in plate.data.polygons:
            for q in (p.center, *(plate.data.vertices[i].co for i in p.vertices)):
                turn, off = _round_shin(rig, Vector(q))
                for row, z in enumerate(rings):
                    if abs(q[2] - z) < 0.022 and off > 0.02:
                        near[row][int((turn + 180) / 360 * SIDES) % SIDES].append(off)
    foot, knee = _limb(rig, "foot.L", "shin.L")
    hip = rig.data.bones["thigh.L"].head_local
    built = []
    for row, z in enumerate(rings):
        low, high = (foot, knee) if z < knee.z else (knee, hip)          # (above the knee it is the thigh it goes round)
        middle = low + (high - low) * max(0, (z - low.z) / (high.z - low.z))
        past = rings[z][2] if isinstance(rings, dict) else 0
        reach = [float(np.percentile(r, past)) if r else None for r in near[row]]
        usual = float(np.median([r for r in reach if r is not None]))
        reach = [min(usual * 1.25, usual if r is None else r) for r in reach]
        soft = [min(reach[k], (reach[k - 1] + 2 * reach[k] + reach[(k + 1) % SIDES]) / 4) - gap for k in range(SIDES)]
        if narrow and z > narrow[0]:
            soft = [r * narrow[1] for r in soft]
        built.append((middle, soft, share(z) if share else {"shin.L": 1}))
    return _tube(obj, built, uv, share is not None)


def _tube(obj, rings, uv, smooth: bool = True) -> int:
    """An upright tube added to `obj`, ring under ring: each its middle, its reach on every side, and the bones it rides."""
    me = obj.data
    old = [tuple(n.vector) for n in me.corner_normals]
    bm = bmesh.new()
    bm.from_mesh(me)
    deform, layer = bm.verts.layers.deform.verify(), bm.loops.layers.uv.active
    built = []
    for middle, reach, share in rings:
        ring = []
        for k, r in enumerate(reach):
            a = (k + 0.5) / SIDES * 2 * math.pi - math.pi
            v = bm.verts.new((middle.x + math.sin(a) * r, middle.y + math.cos(a) * r, middle.z))
            for bone, w in share.items():
                if w > 0:
                    v[deform][(obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)).index] = w
            ring.append(v)
        built.append(ring)
    made = []
    for upper, lower in zip(built, built[1:]):
        for k in range(SIDES):
            j = (k + 1) % SIDES
            f = bm.faces.new((upper[k], upper[j], lower[j], lower[k]))
            f.smooth = smooth
            for loop in f.loops:
                loop[layer].uv = uv
            made.append(f)
    bm.normal_update()
    centre = sum((middle for middle, _, _ in rings), Vector()) / len(rings)
    if sum(f.normal.dot(Vector((*(f.calc_center_median() - centre).xy, 0))) for f in made) < 0:
        bmesh.ops.reverse_faces(bm, faces=made)
        bm.normal_update()
    extra = [tuple(loop.vert.normal if smooth else f.normal) for f in made for loop in f.loops]
    bm.to_mesh(me)
    bm.free()
    me.normals_split_custom_set(old + extra)
    me.update()
    return len(made)


def finish_legs(rig, objects: dict, suit, padding_uv, steel_uv, texel) -> dict:
    greaves, boots = (objects["Greave.L"], objects["Greave.R"]), (objects["Boot.L"], objects["Boot.R"])
    left, report = (greaves[0], boots[0]), {}
    # the left leg's joints: first the padding's size, from the plates as they are, then the plates parted
    low = min(v.co.z for v in boots[1].data.vertices)
    ankle_share = lambda z: {"shin.L": min(1, max(0, (z - BEND[1]) / (BEND[0] - BEND[1]))),                 # noqa: E731
                             "foot.L": 1 - min(1, max(0, (z - BEND[1]) / (BEND[0] - BEND[1])))}
    knee_share = lambda z: dict(zip(("thigh.L", "knee.L", "shin.L"), (*KNEE_RINGS[z][:2], 1 - sum(KNEE_RINGS[z][:2]))))     # noqa: E731
    report["suit hem"] = hem_thigh(suit, rig)                          # (now: `padding` counts on from what is left)
    lead = _lead(suit)
    _drop(suit, [b in ("ankle.L", "foot.L", "knee.L") or (b == "shin.L" and v.co.z < SOCK[0]) or (b.startswith("thigh.") and v.co.z < SUIT_HEM)
                 for b, v in zip(lead, suit.data.vertices)], some=True)
    before = len(suit.data.vertices)
    report["padding"] = sleeve(suit, left, rig, SOCK, SOCK_GAP, padding_uv, ankle_share) \
        + sleeve(suit, greaves[:1], rig, KNEE_RINGS, KNEE_GAP, padding_uv, knee_share, IN_TROUSERS)
    padding = set(range(before, len(suit.data.vertices)))
    for obj in left:
        report[obj.name] = [part_ankle(obj, rig), part_knee(obj, rig)]
    # (then the leg's plates made anew, in the helmet's style: the old ones have given the padding and the collar their size)
    old = [b.startswith(BELOW) for b in _lead(greaves[0])]
    report["collar"] = sleeve(greaves[0], left, rig, COLLAR, COLLAR_GAP, steel_uv)
    report["leg"] = finish_leg(rig, *left, texel, old + [False] * (len(greaves[0].data.vertices) - len(old)))
    # and the right leg from it
    ankle = rig.data.bones["foot.R"].head_local
    foot = Matrix.Translation(ankle) @ MIRROR @ Matrix.Translation(-rig.data.bones["foot.L"].head_local)
    # (stood as low as the sculpt's boot was: the whole rest is lifted by the lowest sole)
    lift = low - min((foot @ v.co).z for v in boots[0].data.vertices)
    shin = _carry(rig, "shin", "foot")
    carries = {"thigh.L": _carry(rig, "thigh", "shin"), "knee.L": shin, "shin.L": shin, "ankle.L": _halfway(shin, foot, ankle),
               "foot.L": Matrix.Translation((0, 0, lift)) @ foot}
    for ours, right in (greaves, boots, (suit, suit)):
        if ours is not suit:
            report[right.name + " hem"] = hem_thigh(right, rig)
        wanted = [b.startswith(BELOW) and b.endswith(".L") for b in _lead(ours)]
        if ours is suit:
            wanted = [w or i in padding for i, w in enumerate(wanted)]
        report[right.name + " faces"] = _copy(ours, right, carries, wanted)
    return report
