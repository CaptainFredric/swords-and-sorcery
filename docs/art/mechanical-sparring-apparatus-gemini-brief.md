# Mechanical Sparring Apparatus — Gemini / Blender Rigging & Animation Brief

**Source files (copied locally, unrigged single-mesh Rodin GLBs):**
- PBR (`13.82 MB`, `30,000` tris): `assets/source/rodin/mechanical-sparring-apparatus/mechanical-sparring-apparatus-pbr.glb`
  - Embedded textures: `texture_diffuse`, `texture_normal`, `texture_metallic-texture_roughness` (`2048×2048` PNG).
- Shaded (`6.30 MB`, `30,000` tris): `assets/source/rodin/mechanical-sparring-apparatus/mechanical-sparring-apparatus-shaded.glb`
- Multi-angle visual inspection sheet: `rodin_review_preview.png` (bottom row).

## Verified Geometry & Scale
- Node/mesh: single node `model`, single mesh `model` (`30,000` triangles).
- Bounds (metres, `+Y` up):
  - `min`: `[-0.758, 0.000, -0.584]`
  - `max`: `[+0.759, 1.905, +0.583]`
  - Height: **`1.905 m`** (human-scale, grounded flush at `y = 0`).
  - Footprint: **`1.516 m × 1.167 m`**.

## Parts to Separate & Pivot
1. **`Base_Stand`** (static): four-foot braced wooden stand + lower iron brackets, grounded at `y = 0`.
2. **`Rotate_Socket`** (yaw pivot at central post axis `x = 0, z = 0`): circular iron-bound timber rotating socket + upper central post.
3. **`Torso`** (child of `Rotate_Socket`, slight pitch/roll flex pivot at collar base): padded burgundy chest target + timber barrel core + iron helm cap.
4. **`Arm_L` / `Arm_R`** (children of `Torso`, shoulder pin pivots at upper round pin joints): upper wooden arm segments.
5. **`Forearm_L` / `Forearm_R`** (children of `Arm_L` / `Arm_R`, elbow pin pivots): padded burgundy sparring forearms/mitts.

## Requested Animation Clips
- `Idle_Ready` (loop): gentle mechanical sway / arm settle.
- `Sweep_Horizontal_L` / `Sweep_Horizontal_R`: deterministic rotational sweep on `Rotate_Socket` for practicing *Guard* / *Parry* timing.
- `Strike_Alt_L` / `Strike_Alt_R`: alternating padded arm swing with clear wind-up, strike, and follow-through (good for *Rigid Riposte* interception practice).
- `Hit_React_Front` / `Hit_React_Side`: springy knockback recoil + brief wobble settle on `Torso` & arms.
- `Parried_Recoil`: snappy rotational bounce-back when a strike is parried or cleanly blocked.
- `Break_Collapse` (optional): wooden pin slip / slump for defeated Practice dummy state.

## Export Targets
- Preserve original PBR materials/UVs (`2048×2048` textures or downscaled `1024×1024` for mobile web target under ~4–6 MB).
- Export game-ready GLB with embedded clips and clean hierarchy (`Base_Stand`, `Rotate_Socket`, `Torso`, `Arm_L`, `Forearm_L`, `Arm_R`, `Forearm_R`).
