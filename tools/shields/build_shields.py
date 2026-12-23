# Builds the two game shields from the supplied Rodin models: real size, origin at the middle of the plate, the face
# toward -z (ahead, in the game's frame), fewer triangles and 1024 px textures.
#   blender -b --factory-startup -P tools/shields/build_shields.py -- <source.glb> <out.glb> <heater|pavise>
import bpy, sys, json
from mathutils import Matrix, Vector
src, out, kind = sys.argv[sys.argv.index('--') + 1:][:3]
HEIGHT = {'heater': 0.95, 'pavise': 1.5}[kind]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = o
o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
m = o.data
zs = [v.co.z for v in m.vertices]
k = HEIGHT / (max(zs) - min(zs))
for v in m.vertices: v.co = v.co * k
zs = [v.co.z for v in m.vertices]
lo, hi = min(zs), max(zs)
# the plate alone (the pavise's leg stands out behind it: +y is behind, the face looks along -y)
plate = [v.co for v in m.vertices if kind == 'heater' or v.co.y < 0.02]
midy = sorted(c.y for c in plate)[len(plate) // 2]
shift = Vector((0, midy, (lo + hi) / 2))
for v in m.vertices: v.co -= shift
d = o.modifiers.new('d', 'DECIMATE'); d.ratio = 0.5
bpy.ops.object.modifier_apply(modifier='d')
rows = 24
half = [0.0] * rows
for v in m.vertices:
    i = min(rows - 1, max(0, int((v.co.z / HEIGHT + 0.5) * rows)))
    half[i] = max(half[i], abs(v.co.x))
ys = [v.co.y for v in m.vertices]
print('SHIELD', json.dumps({'kind': kind, 'tris': sum(len(p.vertices) - 2 for p in m.polygons), 'half': [round(h, 3) for h in half], 'y': [round(min(ys), 3), round(max(ys), 3)]}))
# (in Blender the face looks along -y, which glTF's y-up turns to +z: turned round, it looks along -z, ahead)
o.data.transform(Matrix.Rotation(3.141592653589793, 4, 'Z'))
o.name = m.name = kind
for i in bpy.data.images:
    if i.size[0] > 1024: i.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_animations=False, export_yup=True)
