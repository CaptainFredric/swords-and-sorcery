# DRAG-OON Regional Armor & Destructible Assembly Design Specification

> **Status:** Architecture, gameplay & Neon asset specification ONLY. No speculative balance changes, armor HP constants, or runtime regional armor simulation are implemented in code yet.
> **Baseline:** Builds atop V4.2 hull (`2,200` nominal HP, permanent Sheathed in Steel mitigation, existing `dmg_armor_*` anchor locators, and `drag-oon-v4.2-debris-kit.glb`).

---

## 1. Design Goal

Replace DRAG-OON's uniform full-body armor protection with **8 targetable, visibly destructible exterior armored assemblies** that share structural hull damage progression while enforcing **localized loss of innate Sheathed in Steel mitigation** wherever enemy attacks strip away plating.

Players attacking from disciplined flanks, rear arches, or aerial plunges can crack open a specific face, visually blow off its dragon-scale/forged plates, and punish that unarmored breach cleanly — while cooperative allies and **Camp Fire** positioning provide clear counterplay to shield or repair damaged faces.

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
Every region holds a normalized integrity state (`plateHp / plateMaxHp`), visually progressing through:
- **Intact (`> 65%`):** Full metallic sheen, minor scorch scuffs.
- **Damaged (`1%..65%`):** Bent plate seams, localized smoke/sparks (`fx_dmg_*`), flickering Steel glint on impact.
- **Breached / Stripped (`0%`):** Plate detaches using `drag-oon-v4.2-debris-kit.glb` fragments, revealing inner timber framing / glowing iron skeleton.

**Damage Routing:**
1. Incoming hit locates the struck assembly slab (oriented box hit / ray entry point / nearest impact normal face).
2. If that region is **Intact/Damaged (`plateHp > 0`)**:
   - DRAG-OON's perpetual **Sheathed in Steel** Castleward mitigation applies cleanly (`steelMitigate` semantics, full DoT immunity on the armored face).
   - Damage reduces **both** the struck region's `plateHp` (proportional wear) **and** shared nominal Hull HP (`2,200`) at the mitigated rate.
3. Once a region reaches **Breached (`0%`)**:
   - **Per-Region Steel Loss:** Hits entering that breached face **bypass innate Sheathed in Steel mitigation** (taking full `1.0x` direct attack damage directly to shared Hull HP and losing DoT immunity on localized burning pools inside that breached cavity!).
   - An intact nearby region still retains full Steel mitigation — rewarding directional positioning, gunnery aim, and flanking without forcing arbitrary single-plate instant deaths.

---

## 4. Interaction Matrix Across Gameplay Systems

### 4.1 Weapon, Spell & Siege Hit Resolution
* **Swords / Techniques / Sunder / Riposte:** Use exact `findSwordWorldHit` world impact point transformed into DRAG-OON chassis-local `[lx, ly, lz]` coordinates to select the single struck region slab (`orientedBox` face normal tie-breaker so diagonal edge slashes don't split across two plates randomly).
* **Gauntlets & Projectiles (Fireball, Frostfire, Gale, Coreflagration, Chivalry Bolt):** Ballistic impact point + surface normal selects the facing external slab; blast splash resolves strictly along exterior line-of-sight (`blocked` by intact front/flank plates before reaching opposite side or crew!).
* **Melee / Plunge / Aerial Ultimates (Disaster Plunge, Fight-and-Flight Valkyrie Dive):** Impact normal heavily biases `furnaceCrown` (`ny < -0.5` descending from overhead) or struck flank/prow.
* **Siege Attacks (`Bi-Bye-llista`, `So-Fist-ication`, enemy `DRAG-OON`):**
  * Ballista bolts strike exact trajectory face; high kinetic armor-shredding bonus targets external plates cleanly.
  * `So-Fist-ication` ram impacts resolve along horizontal collision normal (`frontHeraldry`, `portSkirt`, `starboardSkirt`, `rearHatch`).
* **Collisions & Self-Landings (`Fuel's the Limit`, Terrain):** Authoritative `selfBlastExempt` still prevents self-damage on underside launch ignition; hard terrain landings stress `bellySkid` only mildly on extreme vertical impacts without randomly stripping flank/roof armor.

### 4.2 Full Steel Infusion & Camp Fire Behavior
* **Cooperative Full Steel Infusion:**
  * Restores/reinforces damaged plating first (prioritizing breached `0%` plates or the lowest-percentage face around the active crew member's station sector), using the established `400` armor-repair reserve pool.
  * Once a breached plate heals above `25%` **Re-Plated Threshold**, the plate visually re-latches (mesh visibility restored cleanly) and innate Steel mitigation resumes on that sector.
* **Camp Fire Settlement (`-0.195 m` stance + shutters closed):**
  * Physically seals lower skirt seam (`portSkirt` & `starboardSkirt` drop flush with ground skids, blocking underside splash bleed under flanks).
  * `Operator_Visor_Shutter` and `Sorcery_Shutter_L1/R1/L2/R2` lock flush into `frontHeraldry` and flank envelopes, boosting frontal/flank splash containment AND accelerating Full Steel field re-plating on settled flanks.

### 4.3 Sub-Component Interactions (`Wheels`, `Cannons`, `Drive`)
* **Armor Shielding Multiplier:** While its covering plate is `> 0%`, sub-components receive normal mitigated pass-through. Once the covering region is breached (`0%`):
  * `portSkirt === 0%` → `Wheel_L1..L4` take `~1.4x` direct sub-component damage multiplier from port hits.
  * `starboardSkirt === 0%` → `Wheel_R1..R4` take `~1.4x` starboard multiplier.
  * `portCannonShroud === 0%` / `starboardCannonShroud === 0%` → `Cannons` take exposed direct damage & elevated spark emission (`fx_dmg_sparks_cannon_L/R`).
  * `furnaceCrown === 0%` or `rearHatch === 0%` → `Drive` suffers exposed thermal & kinetic damage multiplier + venting smoke (`fx_dmg_smoke_furnace`).

### 4.4 Crew Enclosure & Safety Guarantees
* Physical interior enclosure poses (`drag_oon_v42_spellblade_crew_poses_verified.json`) and Camp Fire full seal **never break**; stripped flank plates expose small localized embrasure vulnerability only when shutters are actively open and flanked directly from outside (`splash bleed` capped modestly so occupants still enjoy fortified cover rather than instant death through walls).

---

## 5. Technical Delivery & Runtime Constraints

### 5.1 Master & LOD Visual Parity
* Every detachable armor plate must exist as an identically named node in **both** `drag-oon-master.glb` and `drag-oon-lod.glb`.
* Switching between Master and LOD mid-combat (`DragOonRenderer.mjs`) reads the exact same `m.armorRegions` byte mask and updates plate visibility (` intact / damaged / hidden `) seamlessly with zero frame hiccups or orphaned materials.
* Stripping a plate triggers existing `debris-kit` burst spawns (`Debris_DragonScale_Plate_Large/Small`, `Debris_Cannon_Shroud_Fragment`) in `DragOonFieldEffects.mjs` with zero runtime geometry allocations.

### 5.2 Wire Serialization & Bandwidth Budget
* Encode all `8` regions in snapshot state as a compact fixed **8-byte `armor` array** (or quantized `0..100` integer per slot packed in existing delta snapshots, `< 32` JSON chars / `8` binary bytes per machine) + discrete `dragOonArmorBreached` / `dragOonArmorRepaired` events for crisp sound/debris triggers.
* Adds `< 0.1 KB/s` bandwidth per machine, staying well within M1 performance & snapshot budgets (`~16–18 KB`).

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
