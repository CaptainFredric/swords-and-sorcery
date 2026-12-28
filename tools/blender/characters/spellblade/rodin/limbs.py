"""limbs.py -- his forearms, belt, pouches, legs and boots, built as the helmet is (the rest of armour.py's work).

As there: the corners were read off the sculpt's own plates, so the silhouette is his. A leg is drawn once, the left one, and
legs.py makes the right from it; the two vambraces and the two pouches are each one design, laid out on either side. His
trousers were three torn layers (the greaves', the trunk's and the suit's), and are one pair now, cut to their size.

A corner on a limb is given round it: degrees from straight ahead (outward is positive), metres out from the bone, metres up.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from tools.blender.characters.spellblade.rodin.armour import FOLD, STEEL, TRIM, Plates
from tools.blender.characters.spellblade.rodin.helmet import by_light

RIMS = 9                                     # radians: no fold of a sheet is this sharp: only its rims are pale (leather bends)
HIDE = by_light("leatherLight", "leather", "leatherShade")
SHIN, SKIRT = by_light("steel", "band", "low"), by_light("band", "low", "shade")
SOLE = by_light("low", "shade", "dark")

# --- the leg --------------------------------------------------------------------------------------------------------
# the shin's tube: its corners round the bone (outward, ahead), the same from ankle to calf, and what it swells by at the top
TUBE = ((-0.012, 0.114), (0.066, 0.124), (0.106, 0.070), (0.110, -0.012), (0.068, -0.082), (-0.018, -0.086), (-0.068, -0.034), (-0.066, 0.046))
TUBE_ROWS = ((0.434, 1.10, 0.014), (0.340, 1.00, 0), (0.190, 0.98, 0))             # metres up, how wide, how far back
# the band under the knee: behind (from the outer side round to the inner), and the skirt of steel below it; and before
BAND = ((58, 0.138, 0.478, 0.430), (78, 0.146, 0.482, 0.436), (110, 0.158, 0.498, 0.452), (145, 0.165, 0.508, 0.462), (180, 0.152, 0.503, 0.457),
        (-145, 0.149, 0.482, 0.436), (-105, 0.149, 0.456, 0.410), (-66, 0.150, 0.425, 0.379), (-36, 0.136, 0.412, 0.366))
SKIRT_DROP, SKIRT_IN = 0.052, (0.006, 0.026)
CHEVRON = ((-38, 0.140, 0.424, 0.374), (-9, 0.170, 0.408, 0.360), (22, 0.176, 0.410, 0.362), (46, 0.166, 0.478, 0.412), (68, 0.158, 0.494, 0.434))
# the kneecap: rows down it, each (outward, ahead, up)
CAP = (((-0.066, 0.140, 0.584), (-0.048, 0.186, 0.594), (0.098, 0.182, 0.608), (0.138, 0.112, 0.628), (0.146, 0.044, 0.612)),
       ((-0.070, 0.150, 0.545), (-0.052, 0.204, 0.545), (0.106, 0.198, 0.550), (0.148, 0.118, 0.560), (0.152, 0.044, 0.560)),
       ((-0.060, 0.150, 0.490), (-0.042, 0.206, 0.480), (0.090, 0.200, 0.482), (0.128, 0.118, 0.495), (0.134, 0.052, 0.512)),
       ((-0.040, 0.136, 0.432), (-0.026, 0.174, 0.408), (0.066, 0.170, 0.408), (0.096, 0.112, 0.436), (0.112, 0.060, 0.474)))
CAP_TRIM = 0.62                                                      # of the first row's height, the pale rim over the steel
KNEE_STRAP = ((84, 0.124, 0.607, 0.553), (118, 0.128, 0.609, 0.556), (150, 0.140, 0.610, 0.556), (180, 0.132, 0.604, 0.550),
              (-150, 0.140, 0.592, 0.540), (-118, 0.143, 0.586, 0.530), (-88, 0.143, 0.566, 0.512), (-60, 0.165, 0.545, 0.478),
              (-40, 0.184, 0.531, 0.464), (-22, 0.178, 0.530, 0.464))
# the boot stands in a frame of its own: on the sole the clips were planted on, under the ankle, along it and up
BOOT = Matrix(((0.9837, 0.1564, -0.0885, -0.2650), (-0.1499, 0.9858, 0.0760, -0.0289), (0.0991, -0.0615, 0.9932, 0.0149), (0, 0, 0, 1)))
MIDDLE = -0.034                                                      # of its width
SOLE_LINE, TREAD = ((0.078, 0.300), (0.113, 0.210), (0.121, 0.130), (0.112, -0.045), (0.060, -0.124)), 0.028
TOE = ((0.072, 0.293, 0.026), (0.108, 0.206, 0.026), (0.114, 0.116, 0.026), (0.067, 0.286, 0.102), (0.099, 0.200, 0.107),
       (0.104, 0.136, 0.109), (0.052, 0.166, 0.152), (0.058, 0.142, 0.150))
VAMP = ((0.098, 0.170, 0.024), (0.098, -0.040, 0.024), (0.092, 0.150, 0.108), (0.092, -0.050, 0.108), (0.066, 0.120, 0.150), (0.066, -0.050, 0.150))
HEEL = ((0.107, 0.012, 0.026), (0.105, -0.045, 0.026), (0.056, -0.118, 0.026), (0.097, -0.024, 0.112), (0.094, -0.050, 0.112), (0.052, -0.114, 0.112))
COUNTER = ((0.097, -0.024, 0.110), (0.095, -0.050, 0.110), (0.054, -0.117, 0.110), (0.060, -0.066, 0.172), (0.044, -0.098, 0.172))
# its two straps, over the instep and round the heel: (across from the middle, along, up) of one edge and the other
INSTEP = (((-0.108, 0.094, 0.116), (-0.060, 0.186, 0.166), (0.060, 0.186, 0.166), (0.108, 0.094, 0.116)),
          ((-0.106, 0.056, 0.164), (-0.058, 0.150, 0.220), (0.058, 0.150, 0.220), (0.106, 0.056, 0.164)))
ANKLE = (((0.112, 0.070, 0.156), (0.112, -0.004, 0.196), (0.084, -0.066, 0.236), (0.038, -0.088, 0.250)),
         ((0.117, 0.078, 0.106), (0.119, -0.004, 0.146), (0.092, -0.078, 0.186), (0.042, -0.104, 0.200)))


def _about(rig, turn: float, reach: float, z: float) -> Vector:
    """A corner round the left leg's shin."""
    a = math.radians(turn)
    return _beside(rig, math.sin(a) * reach, math.cos(a) * reach, z)


def _beside(rig, out: float, ahead: float, z: float) -> Vector:
    foot, knee = (rig.data.bones[b].head_local for b in ("foot.L", "shin.L"))
    middle = foot + (knee - foot) * min(1, max(0, (z - foot.z) / (knee.z - foot.z)))
    return Vector((middle.x - out, middle.y + ahead, z))


def _strap(kit, rig, line, thick, tone, middle, edge, drop=None, inset=(0, 0), crease=FOLD):
    """A band round the shin along `line` (turn, reach, upper edge, lower); or, with `drop`, a skirt hanging from its lower edge."""
    rows = [[_about(rig, t, r, top) for t, r, top, _ in line], [_about(rig, t, r, low) for t, r, _, low in line]] if drop is None else \
        [[_about(rig, t, r - inset[0], low + 0.006) for t, r, _, low in line], [_about(rig, t, r - inset[1], low - drop) for t, r, _, low in line]]
    kit.sheet(rows, thick, tone, middle, edge=edge, crease=crease)


def shin(texel, rig) -> Plates:
    kit, middle = Plates(texel), _beside(rig, 0.02, 0.01, 0.42)
    kit.sheet([[_beside(rig, 0.02 + (x - 0.02) * k, 0.012 + (y - 0.012) * k - back, z) for x, y in TUBE] for z, k, back in TUBE_ROWS], 0.010, SHIN,
              _beside(rig, 0.02, 0.01, 0.3), crease=0.8, closed=True)
    _strap(kit, rig, BAND, 0.016, SKIRT, middle, "band", SKIRT_DROP, SKIRT_IN, RIMS)
    _strap(kit, rig, BAND, 0.020, TRIM, middle, "goldLight")
    _strap(kit, rig, CHEVRON, 0.022, TRIM, middle, "goldLight")
    return kit


def knee(texel, rig) -> Plates:
    kit, middle = Plates(texel), _beside(rig, 0.02, 0.0, 0.53)
    at = [[_beside(rig, *p) for p in row] for row in CAP]
    kit.sheet(at, 0.012, STEEL, middle, crease=0.45)
    out = lambda p, by: p + Vector((p.x - middle.x, p.y - middle.y, 0)).normalized() * by                # noqa: E731
    kit.sheet([[out(p, 0.004) for p in at[0]], [out(a.lerp(b, CAP_TRIM), 0.008) for a, b in zip(*at[:2])]], 0.018, TRIM, middle, edge="goldLight", crease=FOLD)
    _strap(kit, rig, KNEE_STRAP, 0.014, HIDE, _beside(rig, 0, 0, 0.56), "leatherLight", crease=RIMS)
    return kit


def boot(texel) -> Plates:
    kit, both = Plates(texel), lambda points: [(s * x, y, z) for x, y, z in points for s in (1, -1)]          # noqa: E731
    kit.solid(both([(x, y, z) for x, y in SOLE_LINE for z in (0, TREAD)]), SOLE, edge="low")
    kit.solid(both(VAMP), by_light("shade", "shade", "dark"), chamfer=0)
    kit.solid(both(TOE), by_light("crown", "steel", "band"))
    kit.solid(both(HEEL), by_light("crown", "steel", "band"))
    kit.solid(both(COUNTER), TRIM, edge="goldLight")
    kit.sheet([[*row, *((-x, y, z) for x, y, z in reversed(row))] for row in ANKLE], 0.022, HIDE, (0, 0.03, 0.17), edge="leatherLight", crease=RIMS)
    kit.sheet(INSTEP, 0.020, TRIM, (0, 0.03, 0.10), edge="goldLight", crease=FOLD)
    for face in kit.faces:
        face[0][:] = [BOOT @ Vector((p[0] + MIDDLE, p[1], p[2])) for p in face[0]]
    return kit


def finish_leg(rig, greave, sabaton, texel, drop) -> dict:
    """The left leg's plates below the thigh made anew; `drop` are the corners of the old ones on the greave."""
    from tools.blender.characters.spellblade.rodin.legs import _drop
    report = {"gone": _drop(greave, drop) + _drop(sabaton, [True] * len(sabaton.data.vertices))}
    for obj, kit, bone in ((greave, knee(texel, rig), "knee.L"), (greave, shin(texel, rig), "shin.L"), (sabaton, boot(texel), "foot.L")):
        report[bone] = kit.add_to(obj, lambda p, bone=bone: {bone: 1.0})
    return report


# --- the forearms ---------------------------------------------------------------------------------------------------
# in a frame along the bone from the elbow: (ahead, outward, up it), as `_forearm` gives. Of each arm the rim's corners (its
# lower edge the last number), the plate under it at two heights (middle, half its depth and width, height), and the band
VAMBRACE = {
    "R": {"rim": ((0.136, -0.010, -0.004, -0.062), (0.128, 0.092, 0.046, -0.010), (0.014, 0.132, 0.040, -0.014), (-0.100, 0.084, 0.026, -0.024),
                  (-0.134, -0.012, 0.022, -0.026), (-0.100, -0.110, 0.026, -0.024), (0.014, -0.158, 0.040, -0.014), (0.128, -0.114, 0.046, -0.010)),
          "plate": (((-0.010, -0.030), (0.092, 0.100), -0.100), ((-0.018, -0.036), (0.088, 0.096), -0.200)),
          "band": ((-0.022, -0.037), (0.106, 0.114), (-0.150, -0.196), 0.014)},
    "L": {"rim": ((0.092, -0.012, -0.066, -0.108), (0.066, 0.070, -0.070, -0.112), (-0.014, 0.096, -0.066, -0.110), (-0.092, 0.064, -0.054, -0.098),
                  (-0.120, -0.014, -0.040, -0.084), (-0.094, -0.096, -0.024, -0.068), (-0.010, -0.124, -0.020, -0.064), (0.068, -0.096, -0.044, -0.090)),
          "plate": (((-0.010, -0.012), (0.082, 0.086), -0.130), ((-0.004, -0.010), (0.080, 0.084), -0.200)),
          "band": ((-0.006, -0.011), (0.096, 0.099), (-0.152, -0.188), 0.008)},
}
ROUND = tuple((math.cos(math.radians(a)), math.sin(math.radians(a))) for a in range(0, 360, 45))


def _forearm(rig, side) -> Matrix:
    elbow, wrist = (rig.data.bones[f"{b}.{side}"].head_local for b in ("forearm", "hand"))
    up = (elbow - wrist).normalized()
    ahead = Vector((0, 1, 0) if side == "R" else (0, 0, 1))
    ahead = (ahead - up * ahead.dot(up)).normalized()
    out = (-up).cross(ahead)
    frame = Matrix((ahead, out, up)).transposed().to_4x4()
    frame.translation = elbow
    return frame


def vambrace(texel, rig, side) -> Plates:
    kit, frame, spec = Plates(texel), _forearm(rig, side), VAMBRACE[side]
    ring = lambda middle, half, z, tilt=0.0: [frame @ Vector((middle[0] + c * half[0], middle[1] + s * half[1], z - tilt * c)) for c, s in ROUND]     # noqa: E731
    top = [frame @ Vector((x * 0.87, y * 0.87, z * 0.3 + low * 0.7)) for x, y, z, low in spec["rim"]]
    kit.sheet([top, *(ring(*row) for row in spec["plate"])], 0.010, STEEL, frame @ Vector((0, 0, -0.1)), crease=FOLD, closed=True)
    kit.sheet([[frame @ Vector((x, y, (z, low)[k])) for x, y, z, low in spec["rim"]] for k in (0, 1)], 0.022, TRIM, frame @ Vector((0, 0, -0.02)),
              edge="goldLight", crease=FOLD, closed=True)
    middle, half, rows, tilt = spec["band"]
    kit.sheet([ring(middle, half, z, tilt) for z in rows], 0.018, TRIM, frame @ Vector((*middle, sum(rows) / 2)), edge="goldLight", crease=FOLD, closed=True)
    return kit


# --- the belt and what hangs on it ----------------------------------------------------------------------------------
BELT = ((0.0, 0.268), (0.104, 0.240), (0.188, 0.176), (0.214, 0.066), (0.198, -0.036), (0.136, -0.094), (0.0, -0.100), (-0.136, -0.094),
        (-0.208, -0.030), (-0.240, 0.066), (-0.216, 0.190), (-0.108, 0.258))
BELT_AT, KEEPER = (1.152, 1.078), (0.020, 0.0085, 1.161, 1.069)       # its edges; a keeper's half width, how proud, its edges
KEEPERS = ((-0.128, 0.238), (0.166, -0.066), (-0.170, -0.064))
STUD_AT, STUD_SIZE = Vector((0.190, 0.196, 1.106)), 0.054
# a pouch, from its hinge on the belt: how far round, how far out, and up. The flap, its lip, the bag, and the tongues
POUCH = {"R": (Vector((0.206, -0.002, 0)), Vector((0.970, -0.243, 0))), "L": (Vector((-0.236, 0.160, 0)), Vector((-0.927, 0.376, 0)))}
FLAP = ((0.132, -0.040, 1.086), (0.132, 0.004, 1.086), (0.144, 0.030, 1.034), (0.146, 0.076, 0.952), (0.146, 0.030, 0.944), (0.138, -0.030, 1.030))
LIP = ((0.147, 0.020, 1.020), (0.147, 0.044, 1.024), (0.150, 0.082, 0.958), (0.150, 0.084, 0.942), (0.150, 0.036, 0.934))
BAG = ((0.118, 0.000, 0.980), (0.118, 0.054, 0.975), (0.132, 0.134, 0.738), (0.128, 0.128, 0.718), (0.128, 0.092, 0.722))
TONGUES, TONGUE = (-0.040, 0.066), ((0.019, 0.050, 0.955), (0.019, 0.074, 0.955), (0.017, 0.106, 0.866), (0.017, 0.080, 0.862))
RIBBON = (((0.166, 0.222, 1.075), 0.024), ((0.196, 0.238, 0.960), 0.028), ((0.214, 0.240, 0.860), 0.030), ((0.226, 0.232, 0.775), 0.030))
SWAY = (1.03, 0.5)                                                   # what hangs from the belt: below here, and at most so much the leg's
RIBBON_ACROSS, NOTCH = Vector((0.72, -0.69, 0)), 0.045


# the two lames round his ribs and waist, from under one side of the chest plate round the back to the other (the sculpt had torn
# straps there): degrees from ahead, how far out from the middle; then each lame's edges, and how much further in it stands there
LAMES = ((26, 0.234), (58, 0.214), (90, 0.190), (122, 0.180), (152, 0.166), (180, 0.160))
LAME_EDGES, UNDER_CHEST = (((1.226, 0.020), (1.146, 0.040)), ((1.292, 0.000), (1.206, 0.014))), (12, 0.274)     # (the lower one's end)
RIBS = (1.135, 1.47)                                                 # between these heights the sculpt's trunk goes (but for the scarf)


def lames(texel) -> Plates:
    kit, middle = Plates(texel), (0, 0.03)
    for edges, half in zip(LAME_EDGES, ((UNDER_CHEST, *LAMES), LAMES)):
        line = [(-t, r) for t, r in half] + [(t, r) for t, r in reversed(half[:-1])]
        kit.sheet([[(middle[0] + math.sin(math.radians(t)) * (r - less), middle[1] + math.cos(math.radians(t)) * (r - less), z) for t, r in line]
                   for z, less in edges], 0.012, SKIRT, (0, 0.03, 1.22), edge="steel", crease=RIMS)
    return kit


def swing(p, trunk_share) -> dict:
    """How a point of the belt and what hangs from it rides: the belt the trunk's, and a bag or the ribbon more and more with the
    leg beside it (stiff on the hips, a bag's lower corner went into the ground under a knight lying on his face)."""
    leg = SWAY[1] * min(1.0, max(0.0, (SWAY[0] - p.z) / (SWAY[0] - 0.72)))
    return {**{bone: w * (1 - leg) for bone, w in trunk_share(p.z)}, "thigh.L" if p.x < 0 else "thigh.R": leg}


def girdle(texel) -> Plates:
    kit, centre = Plates(texel), Vector((0, 0.08, 1.11))
    kit.sheet([[(x, y, z) for x, y in BELT] for z in BELT_AT], 0.016, HIDE, centre, edge="leatherLight", crease=RIMS, closed=True)
    for x, y in KEEPERS:
        at = Vector((x, y, 0))
        a, b = min(((Vector((*p, 0)), Vector((*q, 0))) for p, q in zip(BELT, BELT[1:] + BELT[:1])), key=lambda s: ((s[0] + s[1]) / 2 - at).length)
        along = (b - a).normalized()
        out = along.cross(Vector((0, 0, 1)))
        out = out if out.dot(at - Vector((0, 0.08, 0))) > 0 else -out
        foot = a + along * (at - a).dot(along)
        half, proud, high, low = KEEPER
        kit.solid([foot + along * s * half + out * d + Vector((0, 0, z)) for s in (1, -1) for d in (-0.02, proud) for z in (low, high)], HIDE, edge="leatherLight")
    out = Vector((0.66, 0.75, 0)).normalized()
    across, up = out.cross(Vector((0, 0, 1))), Vector((0, 0, 1))
    diamond = lambda size, d: [STUD_AT + (across * a + up * b) * size + out * d for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))]       # noqa: E731
    kit.solid(diamond(STUD_SIZE, -0.012) + diamond(STUD_SIZE, 0.016), TRIM, edge="goldLight")
    kit.solid(diamond(STUD_SIZE * 0.52, 0.012) + diamond(STUD_SIZE * 0.52, 0.020) + [STUD_AT + out * 0.036], by_light("edge", "crown", "steel"), chamfer=0.0015)
    for hinge, out in POUCH.values():
        round_, up = Vector((0, 0, 1)).cross(out), Vector((0, 0, 1))
        box = lambda points, at=0.0: [hinge + round_ * (at + s * a) + out * d + up * z for a, d, z in points for s in (1, -1)]    # noqa: E731, B023
        kit.solid(box(BAG), HIDE, edge="leatherLight")
        for at in TONGUES:
            kit.solid(box(TONGUE, at if out.x > 0 else -at), HIDE, chamfer=0.002, edge="leatherLight")
        kit.solid(box(FLAP), HIDE, edge="leatherLight")
        kit.solid(box(LIP), by_light("tan", "tan", "leather"), edge="tanLight")
        side = 0.062 if out.x > 0 else -0.062
        face = hinge + round_ * side + out * 0.062 + up * 0.991
        lean = (out * 0.86 + up * 0.5).normalized()
        steep = round_.cross(lean)
        kit.solid([face + (round_ * a + steep * b) * 0.017 + lean * d for a, b in ((1, 0.4), (1, -0.4), (0.4, 1), (-0.4, 1), (-1, 0.4), (-1, -0.4), (0.4, -1), (-0.4, -1))
                   for d in (-0.008, 0.007)] + [face + lean * 0.016], by_light("steel", "band", "shade"), chamfer=0)
    # the ribbon hanging from the stud, cut to two points
    middle = [Vector(p) for p, _ in RIBBON]
    rows = [[p + RIBBON_ACROSS * half * s for s in (-1, 0, 1)] for p, (_, half) in zip(middle, RIBBON)]
    rows[-1][1] = rows[-1][1] + Vector((0, 0, NOTCH))
    kit.sheet(rows, 0.007, by_light("tan", "tan", "leather"), Vector((0.1, 0.1, 0.9)), edge="tanLight", crease=FOLD)
    return kit


# --- the trousers ---------------------------------------------------------------------------------------------------
CLOTH = {"tan": (150, 122, 98), "tanLight": (190, 160, 128), "clothLight": (58, 57, 70), "cloth": (46, 45, 57), "clothShade": (34, 33, 44)}
WEAVE = by_light("clothLight", "cloth", "clothShade")
# round the hips: metres up (the last is where they part), and each half's corners from the front seam to the one behind, in
# degrees; those same corners round his thigh, and the one between the legs; the leg's rows, and its hem drawn in to the knee
HIPS, HALF, HIP_AT = (1.100, 1.010, 0.930), (0, 32, 62, 92, 122, 152, 180), (0.0, 0.055)
THIGH, LEG, HEM = (-62, -22, 22, 70, 118, 160, 210, 262), (0.850, 0.770, 0.700, 0.645), (0.588, 0.86)
FLY, POUCH_BACK = 0.196, ((0.72, 0.95, 1.03, 1.10), (0.078, 0.018, -0.038, -0.046))     # no further ahead, nor out: height, and how far past the hinge
CROTCH = (0.030, 0.815)                                             # ahead, up
UNDER = (0.655, 1.06)                                                # between these heights nothing of the suit is seen: it goes


def _painted(me) -> list:
    """Which faces still wear the sculpt's paint (what is built since has one texel to a face)."""
    uv = me.uv_layers.active.data
    return [max((uv[k].uv - uv[p.loop_start].uv).length for k in p.loop_indices) > 1e-6 for p in me.polygons]


def _lead(obj) -> list:
    names = [g.name for g in obj.vertex_groups]
    return [max(((g.weight, names[g.group]) for g in v.groups), default=(0, ""))[1] for v in obj.data.vertices]


def trousers(rig, body, legs: dict, suit, texel) -> tuple:
    """One pair, cut round the old layers: each corner as far out as the cloth stood there (the middle of a few looks at it), and
    riding as the cloth nearest it did (the second thing given back says how). The old ones go."""
    from tools.blender.characters.spellblade.rodin.plates import _face_colours
    corners, faces, rides = [], [], []
    for obj in (body, suit, *legs.values()):
        lead, names = _lead(obj), [g.name for g in obj.vertex_groups]
        # (of the trunk's, all but the buckle and the panel under it)
        old = [obj is not body or x or c.mean() < 0.09 or p.center.y < 0.20 or abs(p.center.x) > 0.13
               for x, c, p in zip(_painted(obj.data), _face_colours(obj.data), obj.data.polygons)]
        base = len(corners)
        corners += [v.co.copy() for v in obj.data.vertices]
        rides += [{names[g.group]: g.weight for g in v.groups if g.weight > 0} for v in obj.data.vertices]
        ours = {p.index for p in obj.data.polygons if old[p.index] and p.center.z < HIPS[0] + 0.03
                and all(lead[i].startswith(("thigh", "pelvis")) for i in p.vertices)}
        faces += [[base + i for i in obj.data.polygons[k].vertices] for k in ours]
        _remove(obj, {k for k in ours if obj is not suit or UNDER[0] < obj.data.polygons[k].center.z < UNDER[1]})
    cloth, used = BVHTree.FromPolygons(corners, faces), sorted({i for f in faces for i in f})
    tree = KDTree(len(used))
    for i in used:
        tree.insert(corners[i], i)
    tree.balance()

    def reach(middle, turn, side, z, most):
        """How far out the cloth stands from `middle`, `turn` degrees round (outward is positive)."""
        seen = []
        for dt in (-7, 0, 7):
            for dz in (-0.012, 0, 0.012):
                a = math.radians(turn + dt)
                way = Vector((side * math.sin(a), math.cos(a), 0))
                most = min(most, -middle[0] / way.x) if middle[0] and way.x * middle[0] < 0 else most          # (not the other leg's)
                hit = cloth.ray_cast(Vector((middle[0], middle[1], z + dz)) + way * most, -way, most)
                if hit[0] is not None:
                    seen.append(most - hit[3])
        r, a = float(np.median(seen)) if seen else 0.1, math.radians(turn)
        p = Vector((middle[0] + side * math.sin(a) * r, middle[1] + math.cos(a) * r, z))
        # (behind the panel under the buckle, and inside the pouches)
        if abs(p.x) < 0.16 and z > 0.80:
            p.y = min(p.y, FLY)
        for hinge, out in POUCH.values():
            most_out = float(np.interp(z, *POUCH_BACK))
            if (over := (p - hinge).dot(out) - most_out) > 0 and abs((p - hinge).dot(Vector((0, 0, 1)).cross(out))) < 0.17:
                p -= out * over
        return p
    kit, middle = Plates(texel), Vector((*HIP_AT, 0))

    def patch(a, b, side, round_=False):
        for i in range(len(a) - (not round_)):
            j = (i + 1) % len(a)
            quad = [a[j], a[i], b[i], b[j]] if side < 0 else [a[i], a[j], b[j], b[i]]
            kit.faces.append((quad, None))
    seams = {}
    for side, s in (("L", -1), ("R", 1)):
        half = [[reach(HIP_AT, t, s, z, 0.30) for t in HALF] for z in HIPS]
        for row in half:
            for k in (0, -1):                                        # (the seams are both halves')
                row[k] = seams.setdefault((row[k].z, k), Vector((0, row[k].y, row[k].z)))
        hip, knee_ = (rig.data.bones[f"{b}.{side}"].head_local for b in ("thigh", "shin"))
        at = lambda z: hip + (knee_ - hip) * (hip.z - z) / (hip.z - knee_.z)                                 # noqa: E731, B023
        rows = [[reach(at(z), t, s, z, 0.25) for t in THIGH] for z in LEG]
        for k, y in ((0, half[-1][0].y), (6, half[-1][-1].y)):
            rows[0][k] = seams.setdefault(("part", k), Vector((0, y * 0.94, LEG[0] - 0.008)))
        rows[0][7] = seams.setdefault("crotch", Vector((0, *CROTCH)))
        foot = at(HEM[0])
        rows.append([Vector((foot.x + (p.x - at(LEG[-1]).x) * HEM[1], foot.y + (p.y - at(LEG[-1]).y) * HEM[1], HEM[0])) for p in rows[-1]])
        for a, b in zip([*half], [*half[1:], rows[0][:7]]):
            patch(a, b, s)
        for a, b in zip(rows, rows[1:]):
            patch(a, b, s, True)
    painted = []
    for quad, _ in kit.faces:                                        # (two flat folds to each panel, the way it bends less)
        a, b, c, d = quad
        for tri in ((a, b, c), (a, c, d)) if (a - c).length < (b - d).length else ((a, b, d), (b, c, d)):
            n = (tri[1] - tri[0]).cross(tri[2] - tri[0])
            if n.length > 1e-9:
                painted.append(([p.copy() for p in tri], texel(WEAVE(n.normalized(), None))))
    kit.faces = painted

    def share(p):
        total = {}
        for _, i, d in tree.find_n(p, 12):
            for bone, w in rides[i].items():
                total[bone] = total.get(bone, 0) + w / (d + 0.01)
        top = sorted(total.items(), key=lambda kv: -kv[1])[:4]
        whole = sum(w for _, w in top)
        return {bone: w / whole for bone, w in top}
    return kit, share


# --- the padding under it all ---------------------------------------------------------------------------------------
CLEAR = 0.006                                                        # metres: the padding stays this far inside a plate


def tuck(suit, plates, bones: tuple, axis, rows=(-9, 9)) -> int:
    """The suit's corners that ride `bones`, drawn in until they are inside whatever of `plates` (parts, or kits not yet added) is
    over them: `axis(point)` is the middle of the limb beside it."""
    corners, faces = [], []
    for obj in plates:
        for points in [q for q, _ in obj.faces] if isinstance(obj, Plates) else [[obj.data.vertices[i].co for i in p.vertices] for p in obj.data.polygons]:
            faces.append(range(len(corners), len(corners) + len(points)))
            corners += [p.copy() for p in points]
    tree, moved = BVHTree.FromPolygons(corners, faces), 0
    for v, lead in zip(suit.data.vertices, _lead(suit)):
        if not lead.startswith(bones) or not rows[0] < v.co.z < rows[1]:
            continue
        middle = axis(v.co)
        off = v.co - middle
        if off.length < 0.02:
            continue
        hit = tree.ray_cast(middle, off.normalized(), off.length + CLEAR)
        if hit[0] is not None:
            v.co, moved = middle + off.normalized() * max(0.015, hit[3] - CLEAR), moved + 1
    suit.data.update()
    return moved


def _remove(obj, gone: set) -> int:
    me = obj.data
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


def finish_limbs(rig, objects: dict, texels: dict) -> dict:
    from tools.blender.characters.spellblade.rodin.plates import _face_colours, trunk_share
    texel, report = texels.__getitem__, {}
    for side in "LR":
        obj = objects[f"Gauntlet.{side}"]
        names, old = [g.name for g in obj.vertex_groups], _painted(obj.data)
        lead = [max(((g.weight, names[g.group]) for g in v.groups), default=(0, ""))[1] for v in obj.data.vertices]
        ours = (f"forearm.{side}", f"elbow.{side}")
        gone = _remove(obj, {p.index for p in obj.data.polygons if old[p.index] and all(lead[i] in ours for i in p.vertices)})
        report[obj.name] = [gone, vambrace(texel, rig, side).add_to(obj, lambda p, bone=ours[0]: {bone: 1.0})]
    body, suit = objects["Breastplate"], bpy.data.objects["Undersuit"]
    low = BELT_AT[0] + 0.012
    hide = lambda k: k[0] > 1.16 * k[2] and k.mean() > 0.035 or k.mean() > 0.2                                     # noqa: E731
    colours, old = _face_colours(body.data), _painted(body.data)
    red = lambda k: k[0] > 1.8 * k[1] and k.mean() > 0.05                                                            # noqa: E731
    # (and the dark scraps of its back straps, which had been cleaned to one colour)
    old = [x or c.mean() < 0.14 and RIBS[0] < p.center.z < RIBS[1] and p.center.y < 0.03 for x, c, p in zip(old, colours, body.data.polygons)]
    gone = _remove(body, {p.index for p in body.data.polygons if old[p.index] and (
        p.center.z < low and hide(colours[p.index]) or RIBS[0] < p.center.z < RIBS[1] and not red(colours[p.index]))})
    report["lames"] = lames(texel).add_to(body, lambda p: dict(trunk_share(max(p.z, 1.16))))
    cloth, rides = trousers(rig, body, {side: objects[f"Greave.{side}"] for side in "LR"}, suit, texel)
    report["belt"] = [gone, girdle(texel).add_to(body, lambda p: swing(p, trunk_share))]
    along = lambda a, b: lambda p: a + (b - a) * min(1.0, max(0.0, (p - a).dot(b - a) / (b - a).length_squared))     # noqa: E731
    head = lambda name: rig.data.bones[name].head_local                                                             # noqa: E731
    report["tucked"] = [tuck(suit, [objects[f"Greave.{s}"]], (f"shin.{s}", f"knee.{s}", f"foot.{s}"), along(head(f"foot.{s}"), head(f"shin.{s}"))) for s in "LR"] \
        + [tuck(suit, [objects[f"Gauntlet.{s}"]], (f"forearm.{s}",), along(head(f"forearm.{s}"), head(f"hand.{s}"))) for s in "LR"] \
        + [tuck(suit, [cloth], (f"thigh.{s}", f"knee.{s}"), along(head(f"shin.{s}"), head(f"thigh.{s}")), (HEM[0] - 0.01, 0.80)) for s in "LR"] \
        + [tuck(suit, [body, cloth], ("pelvis", "spine", "thigh"), lambda p: Vector((*HIP_AT, p.z)), (0.98, BELT_AT[0] + 0.01))]
    report["trousers"] = cloth.add_to(suit, rides)                      # (cloth, so the suit's: the plates come off, or rust through, over it)
    return report
