# Medescision model review (Gemini v2)

What I reviewed: `client/assets/props/medescision/medescision-v2-master.glb` (copied from Gemini's v2 pack, with its
LOD), loaded in the real game in the Practice Yard, driven by the prototype, and each of its 17 clips played in
place. Measurements below are from the GLB in its own frame (+z forward, +x its left, metres).

I did not receive a `.blend`; the pack has an import script only, so I cannot check modifiers, rig intent or
unapplied transforms. The pack also preserves the earlier Rodin meshes under `preserved_rodin_originals/`.

## Verdict

It works as a game asset. The hierarchy, pivots and locators are good, every moving part is separate and pivots in
the right place, and the prototype drives it entirely from those nodes. As a design it misses the brief in three
ways: it reads as an early motorcar with a mounted gun, the harpoon is too large and sits over the foot of the bed,
and nothing visible connects the medical reservoirs to the harpoon. The art is a flat-coloured rebuild that lost the
Rodin version's surface quality.

## What is good

- 68 nodes, 13.7k triangles, 3 materials (body atlas, two infusion materials), no skins. Cheap to draw.
- Separate, correctly pivoted parts: four wheels, two steering knuckles, turntable, elevation mount, launcher
  housing, projectile with four hinged prongs, winch drum and crank, loading rails, three restraint straps, four
  reservoirs, operator wheel and levers.
- Useful locators: `seat_operator`, `seat_patient_cradle`, `fx_tether_origin`, `fx_harpoon_muzzle`,
  `fx_harpoon_rest_pos`, `cam_third_person`, `entry_operator_rear`, `exit_operator_rear`, `patient_load_left`,
  `patient_release_left`, and `dmg_*` regions for the engine, operator station and both reservoir banks.
- The cradle fits a Spellblade lying down (checked from above with the real character in it), and the operator's
  seat fits the real character.
- A separate infusion material, so the reservoirs can be tinted by what a prepared harpoon carries. The prototype
  does this.

## Problems

### 1. It reads as an automobile

The silhouette is an open motorcar: a long low chassis on four spoked wheels, a steering wheel on a raked column, an
`Engine_Assembly` with two `Engine_Flywheel` discs under the bed, and `fx_engine_exhaust_L/R` locators. From the side
at play distance there is nothing medieval about it except the wood.

### 2. It is too long

5.72 m overall (z −2.68 to +3.04 with the harpoon home), 2.44 m wide, 2.40 m tall, wheelbase 3.16 m. The brief asks
for 10–12% shorter: 5.05–5.15 m.

### 3. The harpoon is too big and in the way

- Launcher housing 1.35 m long, projectile 1.67 m, turntable 1.06 m across.
- The turntable starts at z 1.13; the cradle ends at z 1.04. The launcher stands over the patient's feet, 1.21–2.15 m
  high against a cradle rail at 1.56 m, so it blocks the bed from the front and its swing passes over the patient.

### 4. The harpoon reads as a machine gun

A boxy housing, a thin barrel and a jacketed breech on a pedestal turret. Nothing shows that it fires a line: the
winch drum is small and separate, there is no visible rope, fairlead or barbed head at rest.

### 5. No medical link to the harpoon

The four reservoirs sit beside the operator (z −1.06 to −1.58), 2.7 m from the breech, with nothing between them.
Infucision's idea, that the harpoon carries treatment, is not visible on the model.

### 6. Naming

Two clips say "Spewer": `Anim_SpewerOfBadNews_TapIntercept` and `Anim_SpewerOfBadNews_HoldBarrage_Loop`. The Skill is
**Spearer of Bad News**.

## Animations

| Clip | Length | Animates | Assessment |
| --- | --- | --- | --- |
| Val_01_Stationary_Rest | 1.0 s | body bob | Fine; the game drives this procedurally |
| Val_02_Drive_And_Engine_Roll | 2.0 s | wheels, flywheels | Wheels correct. Flywheels are a car cue |
| Val_03_Front_Steering_Sweep | 2.0 s | knuckles, steering wheel | Correct pivots |
| Val_04_Harpoon_Turntable_Yaw | 2.0 s | turntable | Correct |
| Val_05_Harpoon_Elevation_Pitch | 2.0 s | elevation mount | Correct |
| Val_06_Harpoon_Launch_Prongs_Retract | 2.2 s | projectile, housing recoil, winch, crank, prongs | Good reference: prongs open −0.91 rad, which the prototype now copies |
| Val_07_SpearerOfBadNews_RapidThrust | 1.2 s | projectile, housing | Reads |
| Val_08_Patient_Loading_And_Restraints | 2.0 s | left rail, straps | Reads up close; straps too thin to see at play distance |
| Val_09/10 Aim poses | 1.0 s | turntable, elevation | Checks only |
| Anim_SpewerOfBadNews_TapIntercept | 0.42 s | projectile, housing, body | Rename. Usable as a recoil layer |
| Anim_SpewerOfBadNews_HoldBarrage_Loop | 0.48 s | projectile, housing, turntable, elevation, body | Rename. The turntable and elevation tracks fight the aim; strip them |
| Anim_Grapple_Fire_Reel | 2.6 s | projectile, housing, winch, crank, prongs | The projectile flies out with no rope; the game draws its own flight and tether |
| Anim_Bed_Open_Load_Close | 2.8 s | both rails, straps | Useful; should play on admission |
| Anim_Infusion_Pulse_And_Treat | 1.6 s | lever, flywheels, reservoir scale, body | Not visible at 11 m: reservoirs are 0.24 m wide and scale slightly |
| Anim_Harpoon_Destruction_Rupture | 1.8 s | launcher parts, body | Reads |
| Anim_Medescision_Full_Destruction | 2.2 s | wheels off, body drops and tilts, rails, straps, reservoirs | Reads. Riders need the game to throw them clear |

The procedural/authored split I used, and recommend keeping:

- **Procedural (from the room's state):** wheel roll, steering, turntable yaw, elevation, launch flight, tether, prong
  opening, thrust offset, winch rotation, reservoir tint. These must follow the server, so clips cannot own them.
- **Authored (event-played):** bed open/load/close, restraints, launch recoil on the housing, infusion pulse,
  harpoon rupture, full destruction.

## Corrective instructions for the next model pass

1. **Shorten to 5.05–5.15 m.** Take about 0.35 m out of the nose ahead of the front axle and about 0.25 m out of the
   gap between the cradle's head and the operator station. Target wheelbase 2.8–2.85 m. Keep the cradle's length;
   it fits.
2. **Shrink the harpoon by 25%.** Housing about 1.0 m, projectile about 1.25 m at rest, turntable about 0.8 m across.
3. **Move it forward and down.** Put the turntable on a low prow bracket over or just ahead of the front axle (pivot
   about z 2.0–2.1, against 1.66 now), with its base below the cradle rail. Leave at least 0.4 m between the foot of
   the cradle and the turntable's edge. The barrel at rest should clear a lying patient's feet.
4. **Make it a harpoon, not a gun.** A visible barbed head with folded prongs at the muzzle at rest. A drum of rope
   on the launcher, or beside it, with the line running through a fairlead to the head. A bow-spring or windlass
   breech rather than a jacketed barrel. No box magazine, no perforated jacket.
5. **Connect the medicine to the harpoon.** Run two brass or copper conduits from the reservoirs along the cradle
   rails to the launcher's breech, using the infusion material, so they glow with the reservoirs. Optionally, a
   small glass chamber at the breech that fills when Infucision is prepared.
6. **Make it a carriage.** Replace the steering wheel with a tiller or lever. Replace the engine and flywheels with a
   drive that fits the world: a wound spring housing, a treadle, or a sorcerous drive under the bed. Hoops for a
   canvas canopy over the cradle, panelled sides carrying the red cross, a high driver's bench at the back. Spoked
   wooden wheels can stay, larger at the rear.
7. **Restore the Rodin surface.** Rebuild from, or retexture to match, `preserved_rodin_originals/`. Do not ship the
   flat-colour atlas. Keep the separate infusion material.
8. **Rename** the two "Spewer" clips to `Anim_SpearerOfBadNews_TapIntercept` and
   `Anim_SpearerOfBadNews_HoldBarrage_Loop`, and remove the turntable and elevation tracks from the barrage loop.
9. **Make the infusion pulse visible.** Larger reservoirs, or an emissive pulse on the conduits, so it reads at 10 m.
10. **Keep every node and locator name.** The prototype finds parts by name. If the launcher moves, move
    `fx_tether_origin`, `fx_harpoon_muzzle` and `fx_harpoon_rest_pos` with it, and tell me the new pivot so the sim's
    `pivot`, `seat`, `cradle` and `wheelbase` follow.
11. **Send the `.blend`.**

## Evidence

Frames from `scripts/medescision-lab-capture.mjs` (`output/medescision-lab/`, and `output/medescision-clips/` for the
clips with a 34° lens). Output is not committed; run the script against a local server to regenerate it.
