"""The rebuild's last Blender step: the parts blend lifted onto its soles, baked for the game's light, and its armour
exported alone (no clips, no cloth motion: scripts/splice-spellblade-body.mjs puts it on production's skeleton).

    blender <parts.blend> --background --factory-startup --python-exit-code 1 --python export_body.py -- --work <dir> --out <file.glb>
"""
import argparse
import json
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[5]
sys.path.insert(0, str(ROOT))
from tools.blender.characters.spellblade.rodin.look import build_look  # noqa: E402
from tools.blender.characters.spellblade.rodin.motion import lift_rest  # noqa: E402

parser = argparse.ArgumentParser()
parser.add_argument("--work", type=Path, required=True)
parser.add_argument("--out", type=Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])

objects = [o for o in bpy.data.collections["SpellbladeExport"].all_objects if o.type in ("MESH", "ARMATURE")]
rig = bpy.data.objects["SpellbladeRig"]
print("LIFT", lift_rest(rig, [o for o in objects if o.type == "MESH"]))
print("LOOK", json.dumps(build_look(args.work)))
bpy.ops.object.select_all(action="DESELECT")
for obj in objects:
    obj.hide_set(False)
    obj.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(filepath=str(args.out), export_format="GLB", use_selection=True, export_animations=False,
                          export_skins=True, export_apply=True, export_morph=False, export_yup=True,
                          export_cameras=False, export_lights=False, export_reset_pose_bones=True, export_extras=True,
                          export_image_format="JPEG", export_jpeg_quality=92)
