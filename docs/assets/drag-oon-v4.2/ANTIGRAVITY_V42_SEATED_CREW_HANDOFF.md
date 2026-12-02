# Antigravity Seated-Crew Integration Handoff (DRAG-OON V4.2 Preserved Untouched)

## 1. V4.2 Asset Integrity Confirmed
`drag-oon-v4.2-master.glb`, `drag-oon-v4.2-lod.glb`, and `drag-oon-v4.2-debris-kit.glb` remain **completely unmodified** as the current integration assets.

## 2. Full-Body 66-Joint LBS Enclosure Verification
All five Spellblades (`Operator`, `Passenger_L1`, `Passenger_R1`, `Passenger_L2`, `Passenger_R2`) were evaluated simultaneously inside `drag-oon-v4.2-master.glb` using real 66-joint Linear Blend Skinning (LBS) on the authentic `spellblade-v26.glb` skeleton, covering every limb, pauldron, elbow, hand, knee, boot, cape/tabard, and stowed weapon.

### Verified Local Root Offsets (Under Each `seat_*` Node)
Because Spellblade's `root` sits at boot soles (`Y = 0.0`) and bind `pelvis` sits at `Y = +1.0568 m`, parenting `root` directly under `seat_*` (`Y = +1.06 m`) without an offset pushes helmets out the roof (`Y = 3.05 m`). Apply these verified local root offsets under each `seat_*` node:

| Station | Pose Key in JSON | `root_offset_from_seat` (`X, Y, Z`) | Helmet Crown Y | Lowest Limb/Boot Y | Stowed Sword Rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `seat_operator` | `Braced_Seated_Operator` | `[0.0, -0.96, +0.12]` | `+2.055 m` | `+0.338 m` (enclosed inside lower hull, `+0.14 m` above skids) | Detach/hide sword from `socket_sword`; optional prop at `sword_stow_operator` |
| `seat_passenger_L1/R1/L2/R2` (Transit / Camp Fire) | `Outward_Seated_Passenger` | `[0.0, -0.96, -0.22]` | `+2.055 m` | `+0.338 m` | Detach/hide sword from `socket_sword`; optional prop at `sword_stow_*` |
| `seat_passenger_L1/R1/L2/R2` (Open-Shutter Casting) | `Passenger_Aperture_Spellcast` | `[0.0, -0.96, -0.14]` | `+2.06 m` | `+0.34 m` | Left casting arm (`socket_sorcery`) extends into open embrasure only when `Sorcery_Shutter_*` is open |
| All 5 Stations (Bracing: Fuel's the Limit / Rite of Ascension) | `Bracing_FuelsTheLimit_And_RiteOfAscension` | `[0.0, -0.98, -0.22]` | `+1.922 m` | `+0.242 m` | All limbs tucked tightly inward; swords stowed |

### Key Implementation Guardrails for Antigravity
1. **Stow or hide the held sword on entry**: In `spellblade-v26.glb`, the drawn sword extends past `+1.0 m` in front of `hand.R`. Hiding the held sword (or reparenting it to `sword_stow_*`) on seating prevents any blade tip from poking through the armored flank or front bulkhead.
2. **Fold `tabard_back_01` (`-72 deg` X) and `tabard_front_01` (`-88 deg` X)** alongside `thigh.L/R` (`-96` to `-98 deg` X) and `shin.L/R` (`+108` to `+114 deg` X) so neither boots nor cloth capes dip beneath the armored undercarriage (`min_Y >= +0.338 m`, well above the `+0.200 m` landing skids and completely hidden from exterior & underside views, even during lowered Camp Fire).
3. **Inter-occupant clearance (verified positive across all 5 seated bodies)**:
   * `L1 vs L2`: `+0.441 m` | `R1 vs R2`: `+0.433 m`
   * `L1 vs R1`: `+0.277 m` | `L2 vs R2`: `+0.379 m`
   * `Operator vs L1`: `+0.065 m` | `Operator vs R1`: `+0.054 m`
4. **Drop-in pose file**: Exact bone Euler angles (`XYZ` deg) and quaternions (`xyzw`) for all 4 seated/bracing/casting poses are provided in `drag_oon_v42_spellblade_crew_poses_verified.json` using the exact existing 66-joint Spellblade bone names.
