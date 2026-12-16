# DRAG-OON V4.1 to V4.2 Compatibility Report (For Antigravity)

## Executive Summary
**V4.2 is a 100% drop-in visual refinement for V4.1.** Zero nodes were renamed, removed, or relocated; all 134 node names, all 6 material names, all 6 shared textures, all 21 animation clips (`11 Val_*` + `10 Comp_*`), resting collision bounds (`4.650 x 2.994 x 6.653 m`), and Master/LOD hierarchy parity are preserved identically.

## Integration Contract Verification
* **Nodes**: `134` (exact 1:1 match with V4.1 Master & LOD)
* **Materials**: `6` (`Mat_Rodin_DragonScale_Chassis`, `Mat_Weathered_Medieval_Forge_Atlas`, `Mat_HeatZone_Cannons`, `Mat_HeatZone_UndersideIgnition`, `Mat_HeatZone_FurnaceInterior`, `Mat_HeatZone_SteamVents`)
* **Clips**: `21` (`Val_01`..`Val_11` + `Comp_*` non-overlapping component clips)
* **Full-Geometry Ground Clearance**: Zero regressions. All grounded clips stay strictly `>= +0.0019 m` (Master) / `>= +0.0050 m` (LOD); Camp Fire skids rest at `+0.0050 m`, `Chassis_Main` at `+0.0519 m` (Master) / `+0.0532 m` (LOD).
* **Dual-State Ray-Cast Obstructions (5.0 m)**: `0/6` Fuel Outlets, `0/8` Steam Vents (open), `0/4` Sorcery Apertures (open), `0/8` Steam Vents (Camp Fire lowered), `0/8` Camp Fire Ring origins.

## Artistic Refinements Applied (Geometry Only, Same Pivots)
1. **Rear Exterior**: Added folded-tail overlapping dragon-scale cowl plates, stepped armored haunch buttresses with crimson heraldic tabs, heavily slatted twin doors (`Rear_Access_Hatch_L/R`) with 3 barrel-hinge knuckles per side + central locking bar & latch wheel, and an integral armored cleated ramp (`Rear_Boarding_Ramp`).
2. **Roof & Upper Machinery**: Unified the upper deck with layered dorsal ridge plates and riveted forged-steel/brass furnace exhaust shrouds (max height remains `2.995 m`).
3. **Sorcery Aperture Casemates**: Upgraded all 4 flank embrasure frames to stepped beveled dragon-scale casemates and upgraded `Sorcery_Shutter_Mesh` to two-tier overlapping scale plates with hinge knuckles and locking bolts.
4. **Cannons & 8 Steam Exhaust Vents**: Added scalloped/flared heat-darkened muzzle blast collars + brass thermal cooling rings to `TwinFlamethrower_Mesh`, and riveted brass pressure-flange rings + armored blast-deflector cheeks to all 8 radial steam vents.

## New Companion Assets for Antigravity
1. **Roof-Protrusion Root-Cause Fix (`drag_oon_v42_spellblade_crew_poses.json`)**: `seat_operator` and `seat_passenger_*` sit at `Y = +1.06 m` (hip/pelvis anchor). Because Spellblade's `root` is at boot soles (`Y = 0`) and `pelvis` is at `Y = +1.0568 m`, parenting `root` directly to `seat_*` without an offset lifts the helmet to `Y = 3.05 m` (protruding the `2.99 m` roof). Applying local root offset `[0.0, -1.0568, 0.0]` under `seat_*` with the seated poses in `drag_oon_v42_spellblade_crew_poses.json` keeps all 5 Spellblades cleanly enclosed (`crown Y <= 2.15 m < 2.38 m` interior ceiling).
2. **Destruction Debris Kit (`drag-oon-v4.2-debris-kit.glb`)**: 6 lightweight reusable debris prefabs (`432` tris total, `402.7 KB`) sharing DRAG-OON's `Mat_Weathered_Medieval_Forge_Atlas` and `Mat_HeatZone_Cannons` for **All Abort!** and **Rite of Ascension**: `Debris_DragonScale_Plate_Large`, `Debris_DragonScale_Plate_Small`, `Debris_Wheel_Half_Broken`, `Debris_Sorcery_Shutter_Bent`, `Debris_Cannon_Shroud_Fragment`, `Debris_Steam_Manifold_Pipe`.

## Updated File Sizes & SHA-256 Hashes
* `drag-oon-v4.2-master.glb`: `5,835,628` B (`5.57 MB`) | `60,802` tris | `51` primitives | SHA-256 `8c7c4dbbf08e4f8671a508706663bd14052ac512a605022250738083dcff95c1`
* `drag-oon-v4.2-lod.glb`: `2,024,072` B (`1.93 MB`) | `25,067` tris | `51` primitives | SHA-256 `6e810d89c94cac8ebe00ced2b45e47d231f8fa3ad534e48c05e94da62e5d7945`
* `drag-oon-v4.2-debris-kit.glb`: `412,324` B (`402.7 KB`) | `432` tris | `6` prefabs | SHA-256 `6aa8116ce52c611b426daa9beb5ff358af610c580f0096aab3b4923b528020a1`
