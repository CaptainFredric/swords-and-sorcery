# DRAG-OON Animation, Fracture & Catastrophic Destruction Integration Specification (V4.2 Baseline)

> **Scope:** Engineering and Neon asset-handoff specification grounded directly in `drag-oon-v4.2-master.glb`, `drag-oon-v4.2-lod.glb` (`134` nodes, `19` meshes, `51` primitives, `60,802` / `25,067` tris, `21` clips: `11 Val_*` + `10 Comp_*`), and `drag-oon-v4.2-debris-kit.glb` (`6` prefabs).
> **Status:** Design & integration specification only — do not infer unauthored meshes or unbuilt balance mechanics as live.

---

## 1. Existing V4.2 Assets vs. New Asset Work Matrix

To keep Neon's effort focused purely on high-value missing presentation rather than rebuilding functional systems, every animation/destruction area separates what **already works on V4.2 today** from what **genuinely requires new GLB geometry/clips**.

| Area | Already Achievable with V4.2 GLB (`134` nodes / `21` clips) | Requires New Neon Assets / Rig Splits |
| :--- | :--- | :--- |
| **1. Desolation Spray Recoil & Startup** | Procedural `CannonMount_L/R` yaw (`±60°`), `CannonAssembly_L/R` pitch (`-0.45..+0.38`), `Control_Lever_L/R`, additive chassis pitch kick, and heat emission (`Mat_HeatZone_Cannons`). | Separate inner barrel/piston sleeve meshes inside currently single `TwinFlamethrower_Mesh` so barrels reciprocate backward `~0.14 m` on Spray startup/sustain; optional operator hand-to-lever additive grip clip. |
| **2. Fuel's the Limit Launch / Compression / Rebound** | `Val_07_Underside_Shutters_OpenClose` (`Ignition_Shutter_L/R`), procedural `Chassis_Suspension_Body` charge squat (`-0.095 m`), launch fireball (`fx_launch_explosion`), and landing floor impact (`fx_landing_impact`). | Per-corner articulated suspension swing-arms & damper pistons (currently `Wheel_L1..R4` are rigid children of `Chassis_Suspension_Body`) + `Comp_Leap_Charge_Compress` and `Comp_Leap_Landing_BottomOut` (`-0.24 m` clamped bounce). |
| **3. Flight Like Hell Vectoring & Shrouds** | Continuous cannon down-vector (`-90° ± 23°` via `CannonAssembly_L/R`), underside shutter opening (`Val_07`), and landing return tuck. | Deployable lateral aero-deflector louvers along upper deck flanks (`Aero_Flap_L/R`) and dedicated flame-shield heat shroud collar clip (`Comp_Flight_Vector_Lock`). |
| **4. Steam the Team Blast** | **Complete in V4.2:** `Comp_Steam_Vents_Radial_Discharge` drives all `8` `Steam_Shutter_*` hinges independently of suspension pitch/Camp Fire stance, paired with `Mat_HeatZone_SteamVents`. | Optional secondary manifold pressure piston pop + slight high-frequency hood tremor track (`Steam_Manifold_Assembly`) for heavy combat impact readability. |
| **5. Camp Fire Drop, Seal & Reopening** | **Complete in V4.2:** `Comp_CampFire_Suspension_Stance` (`-0.195 m`), `Comp_Visor_Shutter_Seal` (`Operator_Visor_Shutter`), `Comp_Cannons_Fortified_Tuck`, and 4× `Comp_Sorcery_Shutter_*_OpenClose`. | Optional mechanical latch-pin bolts along perimeter skirts (`Skirt_Latch_*`) & glowing internal hearth grate ring visible slightly underneath the lowered chassis skirts. |
| **6. Brimming Overpressure Shudder** | `Comp_Brimming_Shutter_Flutter` (additive flutter on `Steam_Shutter_*`, suppressed during active Steam), `Mat_HeatZone_FurnaceInterior` emissive pulse, grounded Y clamp. | Dedicated boiler relief-valve flap node (`Furnace_Relief_Cap`) on top roof + split glowing expansion seams under `Mat_HeatZone_FurnaceInterior`. |
| **7. Raze the Pasture Priming & Ignition** | `fx_fuel_outlet_L1/L2/R1/R2/RearL/RearR` nozzle locators + client fuel leak & fire ring VFX. | Animated fuel nozzle gate-valves on `Fuel_Outlet_*` (currently static sub-nodes of `Fuel_Outlet_Mesh`) that flip open during hold (`phase: 'holding'`) before snap-shut at ignition (`phase: 'delay'`). |
| **8. Rear Bay Boarding & Exit** | `Comp_Rear_Boarding_Bay_OpenClose` (`Rear_Access_Hatch_L/R`, `Rear_Boarding_Ramp`), `entry_rear`, `exit_rear`, `aisle_rear/mid/front`, `sword_stow_*`. | Animated Spellblade boarding/dismount skeletal clips in `spellblade-v26.glb` stepping `aisle_rear -> seat_*` while staying inside the `1.12 m` aisle and `5.4–6.5 cm` forward clearance envelope. |
| **9. Component Destruction (`Wheels`, `Cannons`, `Drive`)** | Hiding failed `Wheel_L1..R4`, ejecting `drag-oon-v4.2-debris-kit.glb` (`Debris_Wheel_Half_Broken`, `Debris_Cannon_Shroud_Fragment`, `Debris_Steam_Manifold_Pipe`). | Replace clean disappearances with damaged alternate states: jagged broken wheel hub stumps (`Wheel_*_Damaged`), warped split barrel shrouds (`CannonAssembly_*_Damaged`), and exposed fractured `Drive` flywheel/piston cage (`Drive_Damaged`). |
| **10. Crew Recoil / Hit Reaction** | Verified seated/casting/braced poses (`drag_oon_v42_spellblade_crew_poses_verified.json`) + stabilized `0.5 cm` idle sway that preserves full enclosure clearance. | Authored additive hit-flinch & landing compression clips on `spellblade-v26.glb` rigidly clamped to `±1.5 cm` longitudinal travel (Operator stays behind passenger forward boundary). |
| **11. All Abort! & Rite Catastrophic Destruction** | Single atomic explosion + `6`-prefab debris kit bursts + shared `siegeWreck` tilt/burn (`12s`). | Multi-part structural **furnace-breach wreckage**: detachable roof cowling (`dmg_armor_roof_furnace`), blown rear hatch frame (`Rear_Access_*`), exposed ruined molten core (`fx_destruction_core`), and two distinct failure silhouettes (Section 3). |

---

## 2. Procedural + Authored Layering Contract

All runtime additions **must preserve the 4-layer composition order** established in `DRAG_OON_v4.2_RIG_AND_ANIMATION_INTEGRATION.md`:
1. **Layer 1 (Stance & Seals):** Suspension compression (`Comp_CampFire_Suspension_Stance` / `Comp_Leap_Landing_BottomOut`), visor & tuck lock.
2. **Layer 2 (Apertures, Valves & Bay):** `Sorcery_Shutter_*`, `Rear_Boarding_Ramp`, `Ignition_Shutter_L/R`, `Fuel_Outlet_*` valves.
3. **Layer 3 (Active Abilities & Recoil):** `Comp_Steam_Vents_Radial_Discharge`, cannon yaw/pitch + barrel recoil (`CannonMount_L/R` -> `CannonAssembly_L/R`).
4. **Layer 4 (Additive Tremor & Flinches):** `Comp_Brimming_Shutter_Flutter`, cannon recoil jitter, wheel wobble when damaged (`>= 2` wheels broken), grounded Y clamp `>= restY - 0.195 m`.

---

## 3. Furnace-Containment Failure & Catastrophic Wreckage Behavior

To make destruction communicate **how** DRAG-OON died rather than fading out as a single intact box, Neon's destruction pass should split wreckage behavior along its two distinct failure modes:

### 3.1 `All Abort!` — Structural Breach & Internal Boiler Detonation
* **Trigger:** Hull HP hits `0` via enemy attrition, component cascade, or fatal internal thermal runaway.
* **Visual Sequence (`0.0s -> 1.8s` -> Wreck Hold `<= 12s`):**
  1. **Internal Pressure Rupture (`0.0s`):** `Rear_Access_Hatch_L/R` and `Operator_Visor_Shutter` blast violently open (`> 100°` hyper-extension clip `Comp_Wreck_AllAbort_Blowout`); all intact `Sorcery_Shutter_*` shear outward.
  2. **Hull Plate Ejection:** Roof furnace cowling (`dmg_armor_roof_furnace`) and surviving flank armor panels detach upward/outward using `Debris_DragonScale_Plate_Large/Small` and `Debris_Steam_Manifold_Pipe`.
  3. **Settled Wreck State:** Main frame drops onto bent wheel rims/skids tilted `~6°–10°`, blackened chassis material (`Mat_Rodin_DragonScale_Chassis` darkened albedo), with the **exposed cracked boiler grate** faintly pulsing dull ember orange (`fx_dmg_smoke_furnace` rising soot, zero bright white flash).

### 3.2 `Rite of Ascension` — Core Meltdown & Skyward Fragmentation
* **Trigger:** Terminal collective air detonation after full ascent & impact/timer apex.
* **Visual Sequence:**
  1. **Furnace Over-Containment Breach (`-0.25s..0.0s`):** All `Steam_Shutter_*`, `Ignition_Shutter_L/R`, and `Fuel_Outlet_*` blast locks fail; white-hot seam lines glow along upper hull ribs.
  2. **Detonation Core Shatter (`0.0s`):** Center containment (`fx_destruction_core`) ruptures radially outward, launching **both** `CannonAssembly_L/R` shrouds (`Debris_Cannon_Shroud_Fragment`), roof armor, and wheel chunks along ballistic vectors.
  3. **Terminal Crater / Hulled Carcass:** Remaining stripped inner keel/skid cradle crashes to terrain (`surfaceHeightAt`), fractured downward into a hollowed, heat-warped skeleton with smoldering ash rather than an upright lightly-tilted hull.

---

## 4. Mesh & Animation Delivery Targets for Neon

* Preserve all `134` existing node names and `21` existing clip names untouched (`Master` & `LOD` parity mandatory).
* Keep `drag-oon-v4.2-lod.glb` / future `v4.3` LOD triangle count `<= 27,000` triangles (`<= 55` draw-call primitives).
* New `Comp_*` / `Wreck_*` clips must contain **only** channels for their owned sub-nodes (zero unintended `Chassis_Suspension_Body` overrides on shutter clips) so Layer 1–4 composition works out of the box in `DragOonRenderer.mjs`.
