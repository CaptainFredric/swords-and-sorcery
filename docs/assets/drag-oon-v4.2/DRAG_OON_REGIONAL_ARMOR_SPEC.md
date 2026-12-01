# DRAG-OON Regional Armor & Destructible Assembly Design Specification

> **Status:** Architecture, gameplay & Neon asset specification ONLY. No speculative balance changes, armor HP constants, or runtime regional armor simulation are implemented in code yet.
> **Baseline:** Builds atop V4.2 hull (`2,200` nominal HP, permanent Sheathed in Steel mitigation, existing `dmg_armor_*` anchor locators, and `drag-oon-v4.2-debris-kit.glb`).

---

## 1. Design Goal

Replace DRAG-OON's uniform full-body armor protection with **8 targetable, visibly destructible exterior armored assemblies** that share structural hull damage progression while enforcing **localized loss of innate Sheathed in Steel mitigation** wherever enemy attacks strip away plating.

Attacks from a flank, the rear, or above can expose a specific region of the hull. Intact regions continue to receive their existing protection. Cooperative Steel and Camp Fire are candidates for restoring damaged plating through the existing repair economy.

---

## 2. Targetable Armored Assemblies (8 Regions)

Aligned directly onto V4.2's existing `Armor_Damage_Zones` hierarchy (`4.650 x 2.994 x 6.653 m`):

| # | Assembly ID | Anchor / Zone Node (V4.2) | Physical Coverage (Sim-Local Bounds) | Protected Internal Systems |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `frontHeraldry` | `dmg_armor_front_heraldry` | Prow glacis, heraldic bumper, ram nose (`Z: -3.51..-2.05`, `Y: 0.35..2.35`) | `Operator_Visor_Shutter`, front axle hubs, operator frontal arc |
| 2 | `portSkirt` | `dmg_armor_flank_L` | Port armored sidewall, `L1/L2` skirt eaves (`X: -2.32..-1.35`, `Z: -2.1..+2.2`) | `Wheel_L1..L4`, `L1/L2` passenger aperture skirts |
| 3 | `starboardSkirt` | `dmg_armor_flank_R` | Starboard armored sidewall, `R1/R2` skirt eaves (`X: +1.35..+2.32`, `Z: -2.1..+2.2`) | `Wheel_R1..R4`, `R1/R2` passenger aperture skirts |
| 4 | `furnaceCrown` | `dmg_armor_roof_furnace` | Upper boiler cowling, roof spine, manifold cowl (`Y: 2.35..3.00`) | `Drive` core, internal boiler/steam manifold, vertical plunge shield |
| 5 | `rearHatch` | `dmg_armor_rear_brow` | Aft bulkhead, `Rear_Access_Hatch_L/R` shield brow (`Z: +2.05..+3.14`) | Rear boarding ramp gears, `Drive` aft pistons, aft crew zone |
| 6 | `portCannonShroud` | `CannonMount_L` / `fx_dmg_sparks_cannon_L` | Forward-left cannon mantlet & nozzle cowl (`[-1.51, 0.62, -2.70]`) | `Cannons` (`L` nozzles & slew actuator) |
| 7 | `starboardCannonShroud` | `CannonMount_R` / `fx_dmg_sparks_cannon_R` | Forward-right cannon mantlet & nozzle cowl (`[+1.51, 0.62, -2.70]`) | `Cannons` (`R` nozzles & slew actuator) |
| 8 | `bellySkid` | `Underside_Ignition_Assembly` / `fx_launch_explosion` | Armored keel & underside thruster bay (`Y: 0.05..0.55`) | `Ignition_Shutter_L/R`, underside thruster core & Fuel reserve |

*(If Neon prefers `6` assemblies instead of `8`, `portCannonShroud` + `starboardCannonShroud` may merge into a unified `cannonMantlet`, and `bellySkid` can stay fused to `Chassis_Main` with non-detachable skid plating.)*

---

## 3. Core Armor vs. Hull Damage & Steel Mitigation Rules

### 3.1 Dual Integrity Propagation (Shared Hull + Per-Region Steel)
Each region would expose three art states. Gameplay can set the wear thresholds after playtesting.

- **Intact:** Full metallic sheen and light scorch scuffs.
- **Damaged:** Bent seams, localized smoke and sparks, and a Steel glint on impact.
- **Breached:** The plate detaches using the existing debris kit, revealing the inner timber and iron frame.

**Damage Routing:**
1. Incoming hit locates the struck assembly slab (oriented box hit / ray entry point / nearest impact normal face).
2. If that region is **Intact/Damaged (`plateHp > 0`)**:
   - DRAG-OON's perpetual **Sheathed in Steel** Castleward mitigation applies cleanly (`steelMitigate` semantics, full DoT immunity on the armored face).
   - Damage reduces **both** the struck region's `plateHp` (proportional wear) **and** shared nominal Hull HP (`2,200`) at the mitigated rate.
3. Once a region reaches **Breached (`0%`)**:
   - **Per-Region Steel Loss:** Attacks that strike the breached face bypass its innate Sheathed in Steel mitigation. Active Steel wards still follow their own rules. Decide separately whether and how persistent area damage can be assigned to a particular hull region.
   - An intact nearby region still retains full Steel mitigation — rewarding directional positioning, gunnery aim, and flanking without forcing arbitrary single-plate instant deaths.

---

## 4. Interaction Matrix Across Gameplay Systems

### 4.1 Weapon, Spell & Siege Hit Resolution
* **Swords / Techniques / Sunder / Riposte:** Use exact `findSwordWorldHit` world impact point transformed into DRAG-OON chassis-local `[lx, ly, lz]` coordinates to select the single struck region slab (`orientedBox` face normal tie-breaker so diagonal edge slashes don't split across two plates randomly).
* **Gauntlets & Projectiles (Fireball, Frostfire, Gale, Coreflagration, Chivalry Bolt):** Ballistic impact point + surface normal selects the facing external slab; blast splash resolves strictly along exterior line-of-sight (`blocked` by intact front/flank plates before reaching opposite side or crew!).
* **Melee / Plunge / Aerial Ultimates (Disaster Plunge, Fight-and-Flight Valkyrie Dive):** Impact normal heavily biases `furnaceCrown` (`ny < -0.5` descending from overhead) or struck flank/prow.
* **Siege Attacks (`Bi-Bye-llista`, `So-Fist-ication`, enemy `DRAG-OON`):**
  * Ballista bolts use their actual trajectory and struck face. Keep the existing damage rules for the initial evaluation.
  * `So-Fist-ication` ram impacts resolve along horizontal collision normal (`frontHeraldry`, `portSkirt`, `starboardSkirt`, `rearHatch`).
* **Collisions & Self-Landings (`Fuel's the Limit`, Terrain):** Authoritative `selfBlastExempt` still prevents self-damage on underside launch ignition; hard terrain landings stress `bellySkid` only mildly on extreme vertical impacts without randomly stripping flank/roof armor.

### 4.2 Full Steel Infusion & Camp Fire Behavior
* **Cooperative Full Steel Infusion:**
  * Evaluate whether active Steel repairs should restore damaged plating under the existing finite repair reserve and repair caps. Define priority when both the shared hull and a region need repair.
  * If breached armor is eligible for repair, synchronize the visible plate returning with any restoration of innate Steel. Set the repair threshold through playtesting.
* **Camp Fire Settlement (`-0.195 m` stance + shutters closed):**
  * Physically seals lower skirt seam (`portSkirt` & `starboardSkirt` drop flush with ground skids, blocking underside splash bleed under flanks).
  * Keep the existing shutter and aperture rules. Test whether Camp Fire's existing protection for internal repairs would also apply to regional armor.

### 4.3 Sub-Component Interactions (`Wheels`, `Cannons`, `Drive`)
* Keep existing component hit volumes and damage routing for the initial evaluation. Stage distinct visual feedback for exposed wheels, cannon shrouds, and the furnace, using their existing sparks and smoke anchors.
* Test whether a single attack can breach a plate and then strike a component. Any change to component vulnerability or a damage multiplier needs a separate balance decision.

### 4.4 Crew Enclosure & Safety Guarantees
* Preserve seated poses, crew protection, aperture eligibility, Camp Fire sealing, and evacuation across all art states. Exposing the hull does not expose passengers. Any future crew vulnerability requires a separate design and collision contract.

---

## 5. Technical Delivery & Runtime Constraints

### 5.1 Master & LOD Visual Parity
* Every detachable armor plate must exist as an identically named node in **both** `drag-oon-master.glb` and `drag-oon-lod.glb`.
* Switching between Master and LOD mid-combat (`DragOonRenderer.mjs`) reads the exact same `m.armorRegions` byte mask and updates plate visibility (` intact / damaged / hidden `) seamlessly with zero frame hiccups or orphaned materials.
* Stripping a plate triggers existing `debris-kit` burst spawns (`Debris_DragonScale_Plate_Large/Small`, `Debris_Cannon_Shroud_Fragment`) in `DragOonFieldEffects.mjs` with zero runtime geometry allocations.

### 5.2 Wire Serialization & Bandwidth Budget
* Encode all `8` regions in snapshot state as a compact fixed **8-byte `armor` array** (or quantized `0..100` integer per slot packed in existing delta snapshots, `< 32` JSON chars / `8` binary bytes per machine) + discrete `dragOonArmorBreached` / `dragOonArmorRepaired` events for crisp sound/debris triggers.
* Estimate the bandwidth from measured snapshot rate, actual encoding, and expected fleet size. Compare a full fleet with and without regional state before setting the network budget.

### 5.3 Desktop & Mobile Reticle + Compact HUD Targeting
* **World Reticle Feedback (Desktop & Mobile):** When crosshair ray intersects an intact armored face, show crisp metallic riveted-shield reticle pip; when hovering a **Breached (`0%`)** exposed region, pulse amber/crimson weak-point bracket so mobile and desktop players immediately read exposed flanks.
* **HUD Integration:** Embed an 8-segment micro perimeter outline directly around the existing chassis icon inside the `248 x 50 px` compact instrument strip (`gray steel = intact`, `amber cracked = damaged`, `dark hollow gap = breached`) — adding **zero extra HUD boxes or vertical inflation** on mobile screens.

---

## 6. Neon Asset, Pivot & Destruction-Clip Contract

For Neon's next modeling pass (V4.3/V5 armor split):
1. **Split `Chassis_Main_V4_Mesh` cleanly into:**
   - Immutable inner keel/rib core `Chassis_Inner_Skeleton_Mesh` (so stripping every plate leaves an intact structural timber/iron frame, never hollow backfaces or transparent voids!).
   - `8` named detachable exterior armor plate groups (`Armor_FrontHeraldry`, `Armor_PortSkirt`, `Armor_StarboardSkirt`, `Armor_FurnaceCrown`, `Armor_RearHatch`, `Armor_CannonShroud_L`, `Armor_CannonShroud_R`, `Armor_BellySkid`).
2. **Pivot Placement:** Place each detachable plate's node origin at its **surface centroid**, oriented with local **`+Z` outward normal**, enabling runtime blast ejection along local `+Z` or clean swap to damaged jagged rim meshes (`Armor_*_BreachedStub`).
3. **Material Slot Sharing:** Reuse `Mat_Rodin_DragonScale_Chassis` and `Mat_Weathered_Medieval_Forge_Atlas` across all 8 groups (zero additional draw-call materials; stay `<= 60` primitives and `<= 27,000` triangles on LOD).
4. **Clips (`Comp_Armor_Strip_*` optional or procedural):** Detachment prefers deterministic debris-kit bursts + visible inner breached skeleton sub-meshes rather than heavy baked skinning tracks.
