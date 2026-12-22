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

## V2.2 candidate in the game

What I checked: Gemini's `MEDESCISION_v2.2_Asset_Candidate.zip` (SHA-256 3f0ffbe0…). The master (c9443c92…) and
LOD (2f01e33e…) match the hashes Gemini gave. I ran both in Castleward through the lab (Model: V2.2 candidate).
Gemini has since produced V2.2b, a rear-clearance revision. It sits in the Gemini tab, and I have not downloaded or
checked it.

**Verdict.** V2.2 does what the brief asked of the extraction assembly. The launcher is smaller, lower and forward over
the front axle. The barbed head and windlass are visible, one glowing conduit runs along the cradle rail to the
breech, and it is 5.14 m long. It now reads as a rescue carriage with a harpoon at the front, and less as a car with a
gun. At play distance the barrel still reads as a gun barrel, and the conduit does not read at 20 m. I would take it
as the working model once its rear flank is settled (V2.2b, or the pitch floor below).

| Check | Result |
| --- | --- |
| Locators (measured in the game) | Match Gemini's table: elevation pivot [0, 1.49, 1.66], tether origin [0, 1.48, 2.32], operator seat [0, 1.48, −1.56], cradle [0, 1.20, 0.04], release [±1.75, 0, 0.08], axles at +1.52 and −1.42 (wheelbase 2.94), operator exit −2.88 |
| Visible vs simulated tether origin | Within 0.01 m across the aim range (V2.1: 0.06 m); the visible bore lies on the simulated aim |
| Rig contract | Every V2.1 node name is present. The only additions are the two chassis mesh primitives. Master and LOD have identical nodes and clips (20), and no track targets a missing node. Both Spearer aliases exist beside the Spewer names, so nothing breaks |
| Master vs LOD | Same rig and clips, same three materials. The LOD only saves 16% (20,448 to 17,064 triangles), so it is not yet a useful LOD |
| Riders | Patient and operator fit (side, front, rear, above, play distance) |
| Loading clip | `Anim_Patient_Loading_Full_Sequence`, 3.2 s. Now played as a cue on admission, rails and straps only (the suspension dip would move the launcher); `Anim_Bed_Open_Load_Close` plays the same way on discharge. While it plays the visible muzzle stays within 0.01 m of the simulated one |
| Slopes | Not judged: the carriage does not pitch with the ground in the sim, and cannot climb Castleward's only drivable ramp |

**Provisional.** The V2.2 entry in the sim (`MEDESCISION_MODELS['v2.2']`) is lab-only and waits on Codex's definitive
offsets. Codex's audit and my in-game measurements agree. At rest the launcher muzzle is 0.11 m up and 0.72 m
forward of the pitch pivot (Y 1.49, Z 1.66), and the cable origin is 0.01 m down and 0.66 m forward. The entry
launches and tethers from the cable origin; keeping the two apart is the next step, once the offsets are agreed. Its
wheelbase (2.94) and pitch floor are gameplay decisions, taken only for the lab. V2.1's own table also changed: its
release point now follows `patient_release_left` (the game's left, side −1.75), where it had been +1.75 (the right).

**Aim clearance.** Ray tests from the elevation pivot along the barrel and round its edge, out to the head's tip,
against the GLB's own meshes and proxies for both riders, every 2° of yaw and pitch. On V2.2 the head:

- clears everything ahead and broadside down to −20°;
- meets the front wheels below −18° to −10° between 75° and 115°;
- meets the loading rails below −16° to −4° between 128° and 138°;
- needs about 0° at the 140° stop.

It does not reach the patient above those pitches. The two sides were measured separately, every 2°, and match to
within the 1° step; the floor uses the higher of the two at each yaw. Highest blocked pitch + 1°, by yaw:

| Yaw | 74 | 78 | 82 | 86 | 90 | 94 | 98 | 102 | 106 | 110 | 114 | 118 | 122-126 | 128 | 130 | 132 | 134 | 136 | 138 | 140 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Floor (°), each side | −20 | −18 | −15 | −12 | −12 | −11 | −10 | −11 | −12 | −13 | −16 | −20 | −20 | −19 | −16 | −8 | −7 | −7 | −6 | −1 | Gemini proposed holding pitch at +12° or more beyond 110°, which
would take most of the rear flank away. Instead the sim now has a measured smooth floor for V2.2 (`rearPitch`). The
head lifts as it comes round rather than stopping. 9,809 poses at or above the floor were clear. V2.1 has no floor:
its head only meets its own hull at −20°, at ±30° and ±140°.

The floor is a proposal for a lab mode, not a gameplay limit. The full yaw range (±140°) is kept on both models.
Crossing the rear flank, the head rises as fast as the floor does (up to 9° in one step between 130° and 132°). It
lifts rather than stops, and that lift has not been smoothed.

Not tested: open prongs on the launcher (the game opens them only on the flying head), the thrust extension, the open
loading rail, and contacts within 0.5 m of the pivot (the breech sitting in its turntable).

For V2.2b or the next pass:

1. Clear the rear flank in geometry if it can be done without losing the bed. Otherwise the floor above stands.
2. Make the conduit read at 20 m: thicker, or a brighter emissive band.
3. A real LOD (around half the triangles).
4. Keep the loading clip's rail and strap tracks separate from the suspension dip, so the game can play the loading without moving the launcher.

## V3 (Gemini, December 2026): reviewed 2026-12-08, lab only

Package `MEDESCISION_v3_Package.zip` (SHA-256 566483df…c981, matches Gemini's table). Master 11,384 tris, LOD 6,608,
68 nodes, 18 clips (the stray `Spewer` clips are gone). Manifest and Gemini's four-view render are in
`docs/design/medescision-v3/`. Installed as `client/assets/props/medescision/medescision-v3-{master,lod}.glb`, model id
`'v3'`, selectable in the lab (Model: V3 candidate). V2.2 stays the model in Siege and for Dr. Mal Practice.

| Check | Result |
| --- | --- |
| Locators | seat, cradle, pivot, muzzle, cable origin, release, entry/exit identical to V2.2 (within 1 cm), so V3 uses V2.2's table |
| Length | 5.11 m supplied (V2.2: 5.14 m). The runtime 0.85 shortening applies once, as to V2.2: not shortened twice |
| Operator and cradle | ~~seat cushion 1.22 m, cradle top 1.26 m, rails 1.36 m: the seat is level with the bed, never above it (kept as designed)~~ **Wrong** (corrected 2026-12-09): 1.22 and 1.26 were bounding-box edges, the chair's foot and the cradle's headrest bump. Measured as surfaces, the cushion is at 1.42 and the mattress at 1.14: the chair was 28 cm above the bed. See "Seat height" below |
| Seat back | built as an open cage, so the runtime cage cut-out is skipped for V3 |
| Muzzle and tether | `fx_harpoon_muzzle` 0.72 m ahead / 0.11 m above the pivot, `fx_tether_origin` 0.66 m ahead / 0.01 m below, as V2.2. The sim launches and tethers from the cable origin, and the renderer draws thrusts from it: they agree |
| Launcher scale | the launcher used to sit under the length-shortened chassis and was sheared as it turned (shorter broadside than ahead); the sim split the difference (muzzle reach ×0.925). Now the turntable is moved back but never scaled, and the sim uses the true muzzle reach: drawn and simulated launcher agree at every yaw (all models) |
| Spearer excursion | the drawn head darted out at most 4.2 m; the sim's thrust reaches 6 m. The drawn excursion now follows the room's thrust to its full reach |
| **Launcher clearance** | **fails.** The ballista's limbs reach 0.9 m either side of the bore (V2.2's launcher: 0.17 m), at 1.57–1.66 m. Turned past ~84°, the rear limb lies along the cradle at the patient's helmet height. Tested two ways: triangle tests of the launcher against the carriage and rider volumes (`blocked` from 84° to 140° at every pitch; V2.2 clear to 130°), and in the game with a patient aboard at 90°: the limb passes through the patient's head (`medescision-v3/v3-broadside-limb-through-patient.jpg`) |

V3 replaces V2.2 only after a V3.1 that keeps the limbs clear of a lying Spellblade at every yaw: limbs whose tips sit
at least 1.95 m up when turned over the cradle, a span of no more than ±0.55 m, or limbs that fold back while the bore
is turned past 70°. Its pitch floor table is V2.2's until re-measured.

## V3.1 (Gemini, December 2026): reviewed 2026-12-08, the default until V3.2

Package master 11,444 tris (767 KB, SHA-256 887fa350…737e), LOD 6,668 (505 KB, 6f265ccd…07ce), 68 nodes, the same 18
clips as V3. Manifest and Gemini's renders are in `docs/design/medescision-v31/`. Installed as
`client/assets/props/medescision/medescision-v3.1-{master,lod}.glb`, model id `'v3.1'`.

| Check | Result |
| --- | --- |
| Locators | identical to V2.2 and V3 (seat, cradle, pivot, muzzle, cable origin, exit, release), so the same table (`V3_RIG`) |
| Limbs | pulled in to ±0.48 m (V3: ±0.9 m) |
| Clearance at its own length | Gemini's audit: 1,368 yaw/pitch poses, a patient capsule, no intrusion, closest 1.4 cm. Ours (the launcher swept against the carriage and both riders every 10°): only the loading rail at 140° and −20°, a pitch the floor table already forbids there |
| Clearance as drawn in the game | the knight in the cradle is drawn full length while the carriage is shortened (×0.85) and the turntable moved back 25 cm, so every model's launcher comes a few centimetres into a lying patient at some poses. Inside the allowed aim (the pitch floor), the deepest is: **V2.2 5.5 cm** (housing, ahead, raised 30°); **V3.1 6.4 cm** (winch drum, turned 140°, raised 30°), 4.2 cm or less elsewhere; **V3 23 cm**. V3.1 is on a par with the model it replaces |
| In the lab | loads, draws its own cage back, plays its clips; capture `v31-in-game-side.jpg` |

So V3.1 is the model a carriage is built as (`MEDESCISION_DEFAULT_MODEL`: Siege, Dr. Mal Practice and a Practice
spawn). V2.1, V2.2 and V3 stay selectable in the lab. Going back is that one constant.

The few centimetres every model shares are the runtime shortening's, not V3.1's: fixing them means drawing the patient
shortened with the bed, or the cradle a few centimetres lower, and that is a decision for later.

Switching exposed one handling difference: V2.2's and V3.1's shorter wheelbase (2.50 m against V2.1's 2.69 m) turned
the same lock tighter, so full lock at top speed slid into a spin where V2.1 held (Siege's V2.2 carriage had done this
all along). The steering now works on the wheelbase it was tuned and approved on (`BODY.steerWheelbase`), for every
model.

## Seat height (2026-12-09): the operator's chair was above the cradle

The ruling is that the operator's chair is never higher than the patient's cradle. V3 and V3.1 broke it and the V3
review above said they did not: it read bounding boxes (the chair mesh's lowest point, 1.22; the cradle's highest,
1.26) as the cushion and the mattress. Measured by casting straight down through the V3.1 master at the
`seat_operator` and `seat_patient_cradle` positions: the chair stands on the rear deck lid (y 1.23, a 2 cm lid over
the hollow chassis, floor 0.91) with its cushion at **1.42**; the mattress is at **1.14** along almost all its length
(1.26 only at the headrest bump, 1.01 at the foot). Gemini kept `seat_operator` at 1.48 because our V3 brief told it
to keep the locators.

Until V3.2 (`medescision-v32-brief.md`) builds it low, the game fixes it at load for V3 and V3.1
(`MedescisionRenderer #sinkOperatorStation`):

- the deck lid's four triangles round the chair are cut out and replaced by a frame round a well, walled with the
  deck's own planks down to the chassis floor;
- the chair, wheel, crank, lever, `seat_operator`, `fp_camera` and `dmg_operator_station` go down
  `MEDESCISION_STATION_DROP` (0.38 m), the chair's foot set into the floor: cushion **1.04**, 10 cm under the mattress;
- the room's seat goes down the same (`V3_RIG.seat` 1.10), so the sim and the drawing agree;
- `server/tests/medescision-seat-height.test.mjs` casts down through the GLBs and fails if the cushion (after the
  drop) is not at least 8 cm under the mattress, or the rig's seat not 5 cm under its cradle, for V3, V3.1 and
  whichever is the default.

Found on the way, both shown up by the lower chair:

- your own body on the Medescision was released from its seated pose and rebuilt every frame (`RemotePlayers` let go
  of mounted poses for every machine but this one), so it never settled and its cape was reset to hang straight down
  each frame;
- the seated operator's cape, left hanging from his shoulders, went straight down through the seat and out under the
  carriage. On an open seat it is now laid down his back to the seat and up the inside of the chair back
  (`foldClothOnSeat`), and the tabard in front rests on the seat instead of the ground.

V2.2 (lab only) has the same fault, less of it: cushion 1.32 against a mattress at 1.14 to 1.24. It is left as built.


## V3.2 (Gemini, December 2026): reviewed 2026-12-09, now the default

Built at game length (no runtime shortening, no station sink: `lengthScale` 1, `stationDrop` 0), the operator's chair
in a walled well below the bed (`medescision-v32-brief.md`). Master 777 KB (SHA-256 23fa230b…), LOD 515 KB (aee47c9b…).
Manifest and Gemini's renders are in `docs/design/medescision-v32/`. Model id `'v3.2'`, its own rig table.

Measured ourselves, not taken from the manifest: `scripts/audit-medescision-model.mjs` casts down through the GLB and
sweeps the launcher (every 2° of yaw and pitch) against the carriage and both knights as the game seats them, read
from the running game by `scripts/medescision-seated-knights.mjs` (headless; it also writes eleven close views).

| Check | Result |
| --- | --- |
| Seat | cushion **1.03**, mattress **1.14**: the chair 11 cm under the bed (`medescision-seat-height.test.mjs`) |
| Launcher against its carriage | clear at every aim |
| Launcher against the patient | past 128° of traverse, unless raised (first clear pitch 130° −6°, 132° −2°, 136° 8°, 140° 10°): `rearPitch` |
| Operator | hands on the crank and lever; no other contact (the chair, the reservoirs and the well clear) |
| Patient | no contact with the carriage; the straps clear him by 3.6 cm (knees) to 4.8 cm (chest), measured exactly in the page |

What it took in the game, beyond the model:

- **The patient lies.** He wore DRAG-OON's seated passenger pose tipped back 1.1 rad, knees and head half a metre up,
  through the straps. He now has his own pose (`DragOonOccupantPose` `Lying_Restrained_Patient`): back raised like a
  hospital bed, knees drawn up (thighs 45° up, shins 60° down, toes up; lying straight he is 1.9 m on a 1.54 m mattress,
  his helmet in the bulkhead and his boots off the foot), hands resting on his thighs by IK, hips 8 cm toward the foot.
- **The straps close over him.** Built as flat 0.4 m arches, they are fitted to his surface two seconds after he is
  strapped in: slid up to 12 cm along the bed, then raised in one round arch (45 cm easing) until the band's real
  underside (sampled over its faces, which span up to 19 cm between vertices) clears him by 4 cm, its legs stretching
  up from the rails; narrowed to a strap's 8 cm (17 cm bands climbing half a metre read as boards). Put back as built
  when he leaves. Measuring only vertex columns had left the leg strap 0.7 mm off his knee.
- **His cape lies under him.** Riders the view seats are now placed before they are posed (`RemotePlayers`
  `seatInMachine`), so his cloth is settled where he is drawn; before, it settled on an upright knight and was turned
  with him, straight down through the bed.
- **The operator's cape** folds down his back and forward along the seat at exact segment lengths, to the seat's front
  edge (`foldClothOnSeat`), not through the chair back; his hands hold the crank and lever, elbows bent down.
- **A harpoon bug** shown up by V3.2's taller launcher: a shot that crossed a ledge's edge within one step bit where its
  path came down to the terrace's height, in the air short of the face, so the ledge vault never found the lip. It now
  bites where the path first comes over the terrace.

There is no scabbard through the bed or the seat well: the Spellblade's breastplate carries 253 vertices no triangle
uses, 0.8 m under his hips, and sampling every vertex read them as one. Knights are now sampled from what their
triangles draw (\`MedescisionView knightSurface\`, shared by the strap fit and \`medescision-seated-knights.mjs\`). The
audit does not apply V3.1's runtime sink, so its V3.1 operator figures mean nothing.

Captures: `docs/design/medescision-v32/v32-in-game-bed-{above,side}.jpg`.
