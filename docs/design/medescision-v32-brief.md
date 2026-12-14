# Medescision: change request (V3.2)

For Gemini. Build V3.2 from V3.1. V3.1's look and launcher are good. This pass fixes where the two knights sit, and
builds the carriage at the length the game actually uses.

## How to read this brief

- **The rulings (section 1) are fixed.** Each has its reason, so you can tell when something else would break one.
- **Everything else is our best measurement or suggestion, not an order.** If a number here is wrong against the
  model, if two requests conflict, or if a different solution makes the carriage better, change it, and list each
  change with a line on why. Don't quietly follow an instruction that breaks a ruling. That is what went wrong last
  time: our V3 brief said to keep `seat_operator` where it was, V3 and V3.1 did, and the driver ended up 28 cm above
  the patient.
- **Measure surfaces, not bounding boxes.** Heights here are taken by casting straight down onto the surface a knight
  sits or lies on. Our own V3 review got this wrong: it read the chair mesh's lowest point and the cradle's highest
  point as the cushion and the mattress, and called them level when they were 28 cm apart.

## 1. Rulings

1. **The operator's chair is never higher than the patient's cradle.** The cushion top sits below the mattress top.
   The patient is why the machine exists; the one saving them sits lower, and the launcher turns back over both.
2. **The operator's back is visible from behind.** An open, slatted back like V3.1's, not a solid one: the game's
   camera sits behind and above the chair.
3. **Nothing passes through either knight**, whether part of the carriage or the launcher at any aim the game allows.
   The only exceptions are the chair under the operator and the mattress under the patient (volumes in section 3).
4. **It reads as a medical carriage**, not an automobile, and the harpoon doesn't read as a gun. Keep V3.1's look.

## 2. Build it at the game's length

The game draws every Medescision 15% shorter along its length than it is supplied (×0.85 in z: V3.1's 5.11 m plays
as 4.35 m). The knights are not shortened. So everything a knight touches is in a different place in the game from
in your file, and clearances that pass in your file fail in the game.

Build V3.2 at the length the game uses, so your file and the game match 1:1:

- **Every z ×0.85**, x and y unchanged: the body, the cradle, the rails, the deck, the locators. Overall length about
  4.35 m. Axles at **+1.29 and −1.21** (wheelbase 2.50).
- **Wheels stay round**: radii as V3.1 (front 0.546, rear 0.626), only their positions move.
- **The launcher keeps its true size.** Move the turntable with the carriage (`Harpoon_Elevation_Mount` to
  [0, 1.49, 1.41]), but don't shorten the launcher itself: it turns, and a launcher shortened in z would be distorted
  as it turns. Its own offsets from the pivot (muzzle, cable origin) stay as V3.1's.
- Locators at the new length, for checking: `seat_patient_cradle` [0, 1.20, 0.03], `patient_release_left`
  [1.75, 0, 0.07], `exit_operator_rear` [0, 0, −2.45], `fx_tether_origin` [0, 1.48, 1.97].

If you think this is the wrong call, say so. The fallback is to keep V3.1's length and convert every knight
measurement below back (z ÷ 0.85).

## 3. Where the two knights are (measured in the game, at the game's length)

Both are the game's Spellblade, about 1.9 m tall in armour. Taken in the game from V3.1 with the operator's station
sunk (see section 4). Coordinates are the carriage's: +z forward, +x the carriage's left, y up from the ground.

**Operator, seated** (`seat_operator` at [0, 1.10, −1.33], his pelvis on it):

| Part | Where |
| --- | --- |
| Seat (pelvis) | y 1.10, z −1.33 |
| Knees | z −0.82 to −0.89, tops at y 1.21 |
| Shins and boots | reach forward to z −0.67, down to y 0.49, x ±0.49 |
| Helmet | y 1.53 to 1.92 (crest 2.01), z −1.40 to −1.01 |
| Eye line | about y 1.65, 0.55 m above `seat_operator` |
| Cape | lies down his back to the cushion, then up the inside of the chair back |

**Patient, lying back** (`seat_patient_cradle` at [0, 1.20, 0.03]; his pelvis at y 1.34):

| Part | Where |
| --- | --- |
| On the mattress | from y 1.14 |
| Head | raised: helmet y 1.57 to 1.93, z −0.73 to −0.24 |
| Knees | raised to about y 1.8 near z 0.25 |
| Feet | to about z 0.8 |
| Width | x ±0.5, but his right arm hangs over the side to x −0.9, hand at y 1.24 |

Put simple proxies of these two in your scene (boxes are fine) and check against them.

## 4. The operator's station

What V3.1 does, measured: the chair stands on a 2 cm rear deck lid at y 1.23 over a hollow chassis (floor y 0.91).
Its cushion top is at **y 1.42**; the mattress top is at **y 1.14** along nearly all its length (1.26 at the headrest
bump, 1.01 at the foot). The cushion is 28 cm above the mattress, which breaks ruling 1.

Until V3.2 arrives the game fakes the fix. It cuts the lid open round the chair into a walled well and stands the
whole station 0.38 m lower: cushion top **1.04**, `seat_operator` **1.10**. That's the target. Build it properly:

- **Cushion top at most y 1.04**, 10 cm under the mattress top. `seat_operator` about 6 cm above the cushion
  (y 1.10), at x 0. Its z can move if that helps the legs fit (now −1.33 at the new length); tell us where it ends up.
- **The chair stands in a real well** in the rear deck, walled down to a floor, not on top of the lid.
- **Somewhere for his legs.** This is the hard part, and V3.1 doesn't have it. Seated, his knees reach z −0.82 at
  y 1.21 and his boots z −0.67 down to y 0.49. In V3.1 at the new length, the bulkhead between the chair and the
  cradle sits at z −0.79 to −0.98, from y 1.20 up, and the cradle's head end starts at z −0.93 with its floor at
  y 0.91. So his knees end up under the bulkhead and in the head end of the cradle, and his boots below the chassis
  floor. Choose what works best and tell us. Some options:
  - a footwell under the bulkhead and the cradle's head end, open down to about y 0.45 between the rear wheels;
  - a raised footboard he rests his feet on (give its height and z: we'll pose his legs to it);
  - moving the chair back, or the bulkhead and the cradle's head end forward. The patient's helmet starts at
    z −0.73, so there is about 20 cm at the head end of the cradle that the patient doesn't use.
- **Controls** (wheel, crank, lever) go down with the chair so his hands reach them.
- **Chair back**: open and slatted (ruling 2), its inner face about 0.3 m behind `seat_operator` (V3.1: 0.29 to
  0.34 m). The game folds his cape up the inside of it. A back about 0.75 m above the cushion, as V3.1's, hides most
  of the fold; it's fine to see some of it through the slats.
- `fp_camera`: the game doesn't use it at the moment (it plays from a chase camera behind and above). Put it at his
  eye, about 0.55 m above `seat_operator`.

## 5. Keep from V3.1

- Look, materials (the body atlas plus the two infusion materials, low metalness), wheel radii.
- Every node name, pivot and clip name, so the game's code keeps working. If you have to rename or add one, list it.
- The launcher and its clearance. Run V3.1's audit again at the new length: ±140° yaw, −20° to +72° pitch, with the
  patient capsule shortened to match (segment [0, 1.4, −0.72] to [0, 1.4, 0.76], radius 0.3). Also report the
  launcher's closest approach to the patient proxy from section 3 at any aim. His raised head and knees stand above
  the capsule.

## Deliverables

- `medescision-v3.2-master.glb` and `medescision-v3.2-lod.glb` (about half the triangles), with the same nodes and
  clips. The `.blend`.
- The manifest in V3.1's format, with every locator at the new length.
- **A checks table**, each one measured as a surface or a real distance:
  - the cushion top and the mattress top, and the difference between them;
  - the closest distance from the carriage to each knight proxy (the chair and the mattress excepted);
  - the launcher audit.
- **A changes table**: everything you did differently from this brief, and why.
- Side renders in neutral light, V3.1 (at its game length) and V3.2 at the same scale, with both knight proxies in
  place and a horizontal line through the mattress top. Also one rear three-quarter render.
- A short list of anything you couldn't do, and why.
