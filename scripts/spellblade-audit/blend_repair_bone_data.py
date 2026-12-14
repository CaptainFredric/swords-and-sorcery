# Hydrogen rev2's armature stores each bone's rest matrix (matrix_local) inconsistently with its parent-relative
# head and its edit-bone head/tail/roll. Read every bone's stored matrix_local and length before edit mode, then in edit
# mode set each edit bone to exactly that matrix and length, so head/tail/roll and the parent links agree with the
# matrices the Actions were keyed against. Then export every Action through the NLA as blend_bind_and_export.py does.
# With a third argument, also save the repaired file there (never over the delivered .blend).
#   Blender -b --disable-autoexec file.blend --python blend_repair_bone_data.py -- out.glb [repaired.blend]
import bpy, sys
args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
stored = {b.name: (b.matrix_local.copy(), b.length) for b in arm.data.bones}
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for eb in arm.data.edit_bones:
    eb.use_connect = False
# parents first so children are placed in their final frames
order = []
def visit(b):
    order.append(b.name)
    for c in b.children:
        visit(c)
for b in arm.data.bones:
    if b.parent is None:
        visit(b)
for name in order:
    M, length = stored[name]
    eb = arm.data.edit_bones[name]
    eb.matrix = M
    eb.length = length
bpy.ops.object.mode_set(mode='OBJECT')
worst = max(max(abs(v) for r in (arm.data.bones[n].matrix_local - stored[n][0]) for v in r) for n in stored)
print('MATRIX_DRIFT', worst)
ad = arm.animation_data_create()
for t in ad.nla_tracks:
    t.mute = True
act = bpy.data.actions['Slash_1']
ad.action = act
ad.action_slot = act.slots[0]
for f in (1, 13):
    bpy.context.scene.frame_set(f)
    print('SLASH1', f, 'pelvis', [round(v, 4) for v in arm.pose.bones['pelvis'].head], 'foot.L', [round(v, 4) for v in arm.pose.bones['foot.L'].head], 'hand.R', [round(v, 4) for v in arm.pose.bones['hand.R'].head])
ad.action = None
for track in list(ad.nla_tracks):
    ad.nla_tracks.remove(track)
for act in bpy.data.actions:
    track = ad.nla_tracks.new()
    track.name = act.name
    strip = track.strips.new(act.name, int(act.frame_range[0]), act)
    strip.action_frame_start, strip.action_frame_end = act.frame_range
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
                          export_skins=True, export_def_bones=False, export_force_sampling=True, export_frame_step=1,
                          export_apply=False, export_yup=True, export_extras=False, export_anim_slide_to_zero=True)
print('EXPORTED', out)
if len(args) > 1:
    for t in list(ad.nla_tracks):
        ad.nla_tracks.remove(t)
    ad.action = bpy.data.actions['Idle']
    bpy.ops.wm.save_as_mainfile(filepath=args[1], copy=True)
    print('SAVED', args[1])
