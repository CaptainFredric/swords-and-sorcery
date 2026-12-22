"""helmet.py -- the helmet, built from the concept (part of plates.py).

The sculpt's helmet was a soft cast of the drawing: turned 14 degrees off the knight's face, its two sides unlike, its
edges melted, and where the drawing has steel cheek plates outlined by a thin bright line, two slabs of solid light. So it
is built instead, as the hands and the sword are: a handful of closed convex plates, flat colours, and on every edge the
narrow pale chamfer that the drawing's edges catch the light with. Left is right mirrored. The drawing's bolt and slots on
the cheek guards are left off (they read as ears); the guards themselves, a step proud of the skull, are the shape.

Heights are the finished file's (LIFT above the parts blend's), metres; +y is the knight's front, +x his right.
"""
from __future__ import annotations

import bmesh
import numpy as np
from mathutils import Matrix, Vector

LIFT = 0.0268          # how much higher the exported body stands than it does here (motion.py's lift_rest)
CHAMFER = 0.0032       # the bright edge
PANEL = 0.22           # radians: facets nearer than this in slope are one panel
NECK_BLUE = 1.50       # above this, blue on the body is the old visor's light painted on the neck

# the concept's colours, as sRGB bytes in the finished atlas: each is the nearest texel the armour already has
TONES = {"crown": (146, 141, 148), "steel": (122, 118, 128), "band": (106, 102, 113), "low": (88, 85, 97), "shade": (62, 60, 73),
         "edge": (166, 161, 166), "gold": (190, 160, 128), "goldLight": (218, 196, 172), "goldShade": (150, 122, 98),
         "red": (142, 44, 48), "redLight": (172, 66, 66), "redShade": (104, 28, 34)}


SQUAT = (1.800, 0.78)  # the dome above the brow, this much of its first height: broad and low, as drawn, the crest tall over it


def squat(z):
    return z if z < SQUAT[0] else SQUAT[0] + (z - SQUAT[0]) * SQUAT[1]


def both(*points):
    return [(s * x, y, squat(z)) for x, y, z in points for s in ((1, -1) if x else (1,))]


# --- the plates, as the corners of convex solids -----------------------------------------------------------------
# the skull: a crown strip falling to the brow, sloped facets round it, upright walls under them
SKULL = both((0.048, -0.050, 1.944), (0.048, 0.030, 1.962), (0.044, 0.205, 1.904),                    # the crown strip
             (0.062, -0.128, 1.872), (0.128, -0.080, 1.874), (0.156, 0.030, 1.870), (0.130, 0.176, 1.858),   # where the walls begin
             (0.046, 0.246, 1.872),
             (0.062, -0.136, 1.750), (0.132, -0.084, 1.750), (0.160, 0.032, 1.750), (0.134, 0.184, 1.770),   # (inside the bands)
             (0.040, 0.256, 1.770))
# the band under it, carried on down round the back, a finger proud
NAPE = both((0.067, -0.147, 1.800), (0.140, -0.093, 1.800), (0.1685, 0.030, 1.800), (0.1665, 0.075, 1.800),
            (0.062, -0.137, 1.684), (0.129, -0.086, 1.680), (0.156, 0.030, 1.672), (0.154, 0.075, 1.672))
BROW = both((0.1630, 0.070, 1.812), (0.1430, 0.190, 1.808), (0.041, 0.2655, 1.804),                          # its front: the brow band
            (0.1610, 0.070, 1.766), (0.1410, 0.188, 1.764), (0.040, 0.2630, 1.762))
# the cheek guards: a step proud of the band, their front edge cut back toward the jaw
GUARD = [(0.140, 0.008, 1.794), (0.140, 0.130, 1.790), (0.1745, 0.014, 1.788), (0.1715, 0.122, 1.784),
         (0.134, 0.000, 1.668), (0.134, 0.106, 1.640), (0.1650, 0.006, 1.674), (0.1620, 0.098, 1.648)]
# the face: a dark recess, a column of shadowed steel behind each guard, and a plate each side of the T
RECESS = both((0.128, 0.040, 1.786), (0.128, 0.150, 1.786), (0.034, 0.236, 1.786), (0.118, 0.040, 1.612), (0.112, 0.146, 1.606), (0.030, 0.222, 1.592))
COLUMN = [(0.112, 0.100, 1.778), (0.112, 0.176, 1.778), (0.142, 0.100, 1.778), (0.139, 0.158, 1.778),
          (0.106, 0.100, 1.622), (0.106, 0.166, 1.612), (0.132, 0.100, 1.630), (0.130, 0.150, 1.620)]
# the chin: a shallow keel of steel closing the face from below (a head thrown back showed a black bucket there)
CHIN = both((0.113, 0.060, 1.622), (0.106, 0.146, 1.611), (0.028, 0.2215, 1.5985), (0.092, 0.066, 1.596), (0.086, 0.136, 1.589),
            (0, 0.060, 1.578), (0, 0.205, 1.576))
# the ridge: a strip over the crown and the keel that comes down between the eyes
STRIP = both((0.043, 0.030, 1.972), (0.040, 0.236, 1.904), (0.046, 0.030, 1.956), (0.043, 0.236, 1.886))
KEEL = both((0.033, 0.222, 1.912), (0.033, 0.276, 1.904), (0, 0.302, 1.908),
            (0.030, 0.222, 1.758), (0.030, 0.272, 1.754), (0, 0.292, 1.704), (0, 0.250, 1.710))
# the crest's blocks in profile (y, z), front to back, and half their width
CREST = (
    (((0.128, 1.860), (0.112, 1.9985), (0.034, 1.9985), (0.018, 1.880)), 0.037),
    (((0.040, 1.890), (0.022, 1.972), (-0.056, 1.952), (-0.046, 1.870)), 0.032),
    (((-0.028, 1.870), (-0.046, 1.944), (-0.114, 1.904), (-0.092, 1.840)), 0.035),
    (((-0.070, 1.850), (-0.106, 1.892), (-0.162, 1.834), (-0.120, 1.805)), 0.031),
    (((-0.110, 1.825), (-0.152, 1.842), (-0.176, 1.748), (-0.130, 1.744)), 0.035),
    (((-0.120, 1.760), (-0.166, 1.763), (-0.186, 1.700), (-0.132, 1.694)), 0.031),
)


def face_at(s: float, z: float, out: float = 0.0):
    """A point on the right-hand face plate: `s` from beside the T (0) to the cheek (1), `out` in front of it."""
    lean = 0.10 * (1.72 - z)
    return (0.026 + 0.090 * s + out * 0.60, 0.254 - 0.070 * s - lean + out * 0.80, z)


# steel inside the line (s, z), and the line itself: down beside the T, out along the plate's top, and up at its end
PLATE = ((0.180, 1.706), (1.0, 1.719), (0.97, 1.622), (0.200, 1.594))
LINE = (((0.0, 1.728), (0.180, 1.7305), (0.180, 1.592), (0.03, 1.584)),
        ((0.0, 1.728), (0.80, 1.742), (0.80, 1.7235), (0.0, 1.7085)),
        ((0.76, 1.760), (0.98, 1.764), (0.98, 1.7275), (0.76, 1.7225)))


def _halves(points, texel):
    """The part of a face on the knight's right, and its mirror image."""
    right = []
    for a, b in zip(points, points[1:] + points[:1]):
        if a.x > -1e-7:
            right.append(Vector((max(0.0, a.x), a.y, a.z)))
        if (a.x > 1e-7) != (b.x > 1e-7) and abs(a.x) > 1e-7 and abs(b.x) > 1e-7:
            right.append(Vector((0.0, *a.lerp(b, a.x / (a.x - b.x))[1:])))
    if len(right) < 3 or max(p.x for p in right) < 1e-6:
        return []
    return [(right, texel), ([Vector((-p.x, p.y, p.z)) for p in reversed(right)], texel)]


class Shell:
    """Faces gathered into one part, each its own corners (flat, as the hands are) and one texel."""

    def __init__(self, texel):
        self.texel, self.faces = texel, []

    def solid(self, points, tone, chamfer=CHAMFER, edge="edge"):
        """The convex solid round `points`: `tone(normal, middle)` for its faces, `edge` for its chamfers."""
        bm = bmesh.new()
        verts = [bm.verts.new(p) for p in points]
        hull = bmesh.ops.convex_hull(bm, input=verts)
        bmesh.ops.delete(bm, geom=[v for v in (*hull["geom_interior"], *hull["geom_unused"]) if isinstance(v, bmesh.types.BMVert)], context="VERTS")
        # (corners that miss one plane by a hair still make one panel, as drawn)
        bmesh.ops.dissolve_limit(bm, angle_limit=PANEL, verts=bm.verts, edges=bm.edges)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if chamfer:
            cut = set(bmesh.ops.bevel(bm, geom=[*bm.verts, *bm.edges], offset=chamfer, segments=1, affect="EDGES", profile=0.5,
                                      clamp_overlap=True)["faces"])
        else:
            cut = set()
        bm.normal_update()
        across = min(p[0] for p in points) < -1e-6 and max(p[0] for p in points) > 1e-6
        kept = []
        for f in bm.faces:
            name = tone(f.normal, f.calc_center_median())
            if f in cut:
                name = edge if f.normal.z > -0.35 else name
            kept.append(([v.co.copy() for v in f.verts], self.texel(name)))
        bm.free()
        # (a plate across the middle: its right half, and that half's mirror: the chamfer cuts no corner of its own accord)
        self.faces += [face for points, texel in kept for face in _halves(points, texel)] if across else kept

    def pair(self, points, tone, **kw):
        for side in (1, -1):
            self.solid([(side * x, y, z) for x, y, z in points], tone, **kw)

    def write(self, obj) -> int:
        me = obj.data
        layer = me.uv_layers.active.name
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new(layer)
        for points, texel in self.faces:
            face = bm.faces.new([bm.verts.new(p) for p in points])
            for loop in face.loops:
                loop[uv].uv = texel
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.transform(obj.matrix_world.inverted() @ Matrix.Translation((0, 0, -LIFT)))
        bm.normal_update()
        bm.to_mesh(me)
        count = len(bm.faces)
        bm.free()
        me.update()
        obj.vertex_groups.clear()
        obj.vertex_groups.new(name="head").add(list(range(len(me.vertices))), 1.0, "REPLACE")
        return count


def by_light(up, side, down):
    return lambda n, _: up if n.z > 0.45 else down if n.z < -0.25 else side


def skull_tone(n, c):
    if n.z > 0.75:
        return "crown"
    if n.z > 0.25:
        return "crown" if n.y < 0.2 else "steel"
    return "steel" if n.y > -0.4 else "band"


def forge_helmet(objects: dict, padding_uv, nearest) -> dict:
    """The four helmet parts' meshes made anew. `nearest(colours)` finds a texel of the armour for each colour."""
    texels = nearest(TONES)
    texels["dark"] = tuple(padding_uv)
    texel = texels.__getitem__
    shell, jaw, visor, crest = (Shell(texel) for _ in range(4))
    shell.solid(SKULL, skull_tone)
    shell.solid(NAPE, by_light("steel", "band", "shade"))
    shell.solid(BROW, by_light("steel", "band", "shade"))
    shell.pair(GUARD, by_light("crown", "steel", "low"))
    shell.solid(STRIP, by_light("goldLight", "gold", "goldShade"), edge="goldLight")
    shell.solid(KEEL, by_light("goldLight", "gold", "goldShade"), edge="goldLight")
    jaw.solid(RECESS, lambda n, c: "dark", chamfer=0)
    jaw.pair(COLUMN, by_light("low", "shade", "dark"), edge="low")
    jaw.pair([face_at(s, z, o) for s, z in PLATE for o in (-0.030, 0.003)], by_light("steel", "band", "shade"))
    jaw.solid(CHIN, by_light("steel", "band", "low"))
    for bar in LINE:
        visor.pair([face_at(s, z, o) for s, z in bar for o in (-0.012, 0.0015)], lambda n, c: "edge", chamfer=0)
    for profile, half in CREST:
        crest.solid([(x, y, z) for y, z in profile for x in (half, -half)], by_light("redLight", "red", "redShade"), edge="redLight")
    report = {name: part.write(objects[name]) for name, part in
              (("HelmetShell", shell), ("HelmetJaw", jaw), ("Visor", visor), ("Crest", crest))}
    report["neck"] = _put_out(objects["Breastplate"], padding_uv)
    return report


def _put_out(body, padding_uv) -> int:
    """The old visor's light had been painted down the neck too: dark there."""
    me = body.data
    image = next(n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image)
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    uv = me.uv_layers.active.data
    count = 0
    for p in me.polygons:
        if (body.matrix_world @ p.center).z + LIFT < NECK_BLUE:
            continue
        u = np.mean([uv[i].uv[:] for i in p.loop_indices], 0)
        r, _, b = px[int(u[1] % 1 * h) % h, int(u[0] % 1 * w) % w, :3]
        if b > 1.35 * r and b > 0.12:
            for i in p.loop_indices:
                uv[i].uv = padding_uv
            count += 1
    return count
