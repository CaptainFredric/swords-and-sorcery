# Medescision: remodel brief (V3)

For Gemini. Build V3 from V2.2. V2.2's size, layout and rig are right; how it looks is not. This pass is about
shape, colour and materials. Keep the rig.

Attached screenshots (in the real game, Castleward, game lighting):

1. `1-v2.2-front-three-quarter.jpg`
2. `2-v2.2-side.jpg`
3. `3-v2.2-rear-three-quarter.jpg`
4. `4-v2.2-launcher-and-bed.jpg`
5. `5-v2.2-above.jpg`
6. `6-play-distance-v2.1.jpg`: how big it is in play (V2.1; V2.2 reads the same)
7. `7-v2.2-driving-view.jpg`: what the player sees while driving; the plank seat back blocks the middle of the screen

## What Medescision is

A battlefield rescue carriage in a low-poly medieval fantasy world of castles, knights and siege machines. The
operator sits high at the back. A wounded ally lies in a cradle in the middle. At the front, a harpoon launcher
fires a barbed head on a rope: it reels allies into the cradle, holds enemies, and pulls the carriage to walls and
machines. Its Skills are **Don't Take It Out!**, **Spearer of Bad News** (a rapid harpoon barrage) and
**Infucision** (the harpoon carries treatment from the reservoirs). It should look like a siege engine built by
field surgeons, not a motorcar with a gun.

## What is wrong with V2.2

1. **The launcher still reads as a machine gun.** A thin barrel with brass rings, a boxy receiver, and a glowing
   cyan tube on top like a scope. At play distance it reads as a gun on a car.
2. **The sides are flat slabs.** Long plain olive panels with no shape. Together with the tall plank-backed seat at
   the rear, the side view is a low box with a board standing up at one end.
3. **The medical identity looks stuck on.** The red-cross markings are small white cards fixed to the panels. They
   look like paper notes and vanish at 10 m.
4. **The wheels are spindly.** Thin rims and many thin spokes, like a bicycle or a 1910 car. They look too weak for
   the machine and turn to noise at a distance.
5. **The bed reads as a coffin.** A dark red quilted tunnel with hoops. It should read as a clean stretcher.
6. **The reservoirs look like glow sticks.** They stand beside the seat, and the one thin conduit to the breech
   doesn't read beyond about 5 m.
7. **The front mudguards look like splintered planks** up close (screenshot 4, bottom left).
8. **Car cues remain:** a steering wheel on a raked column, flywheels, exhaust locators.
9. **Lighting.** The game's light is a warm sun, (0.727, 0.671, 0.474), with no environment map. Anything marked
   metallic renders dark, and about a third of V2.2's atlas is metallic. The game now compensates at load time,
   dividing colour by the sun and capping metalness at 0.16, but author for this: paint brass and iron as colour,
   and keep metalness at 0.2 or below.

## What to make

**Silhouette first.** At 20 m, from the side, three things must read: a harpoon launcher at the front, a stretcher
in the middle, and the operator high at the back. Fewer, larger, more deliberate shapes. Chamfered and faceted to
match the world's low-poly style. No fine rails or wires that alias at a distance.

**The launcher: a harpoon ballista.**

- A short heavy stock in a groove, two torsion bow arms (or a bow-spring), and a thick bowstring drawn back to a
  trigger.
- A large barbed harpoon head at rest at the front, with its prongs folded, clearly a spearhead. It must be the
  brightest, sharpest thing at the front.
- The rope drum (`Winch_Drum`) mounted on the launcher, wound with visible rope. The line runs through a fairlead to
  the head.
- No barrel rings, jacket, box receiver or scope tube.

**Medicine connected to the harpoon.**

- Move the reservoirs toward the cradle's head, or stand them as a rack behind the launcher. Make them larger: glass
  flasks in brass cages.
- Run two thick conduits (about 6–8 cm) along the cradle rails to a glass chamber on the launcher's breech.
- Reservoirs, conduits and chamber all use the infusion materials, so they glow and are tinted together.

**Medical livery, painted.**

- Large ivory side panels with a big red cross painted across each one, readable at 20 m. Same on the rear and
  across the front apron.
- Keep the green as the frame colour, with brass trim at the edges only.
- Optional: a short canvas half-canopy over the cradle's head, if it doesn't hide the patient from the side.

**Body.**

- Shape the sides: a raised rubbing strake, a curved prow under the launcher, a tool chest or stretcher poles slung
  along the flank.
- Smooth curved mudguards, not jagged ones.

**Wheels.**

- Chunky wooden wheels: thick felloes, 8–10 heavy spokes, iron tyres, big hubs with brass caps.
- The rear wheels a little larger than the front.

**The stretcher.**

- A light linen or white canvas mattress on a wooden cot frame, with three wide leather straps
  (`Restraint_Strap_*`). It should be clearly a bed for a wounded knight.
- Keep the loading rails.

**The operator station.**

- A raised driver's bench with a footboard and an **open cage back**: a few iron or wooden bars in a frame, gaps wide
  enough to see through. No solid plank back. The game's camera sits behind and above the seat (screenshot 7): today
  the seat back is a big wooden block in the middle of the player's screen and hides the operator. From that camera
  the player must see their knight's back through the bars, and the launcher beyond.
- Replace the steering wheel with a tiller or two steering levers. Keep the node names; change only the shape.
- Hide or restyle the engine and flywheels as a wound-spring drive housing under the bed, keeping their node names.
- No exhaust.

## What must not change

The game drives the model by node names and locators, and its sim has V2.2's measurements.

1. **Frame and size.** +z forward, +x the model's left, metres. Overall length 5.05–5.15 m. Axles at +1.52 and
   −1.42. Wheel radius as V2.2 unless you tell me the new one.
2. **Locators** (V2.2 values, from the game):

   | Locator | Position |
   | --- | --- |
   | Elevation pivot (`Harpoon_Elevation_Mount`) | [0, 1.49, 1.66] |
   | `fx_tether_origin` | [0, 1.48, 2.32] |
   | `fx_harpoon_muzzle` | 0.11 m up, 0.72 m forward of the pivot |
   | `seat_operator` | [0, 1.48, −1.56] (superseded 2026-12-09: the chair goes below the cradle; see `medescision-v32-brief.md`) |
   | `seat_patient_cradle` | [0, 1.20, 0.04] |
   | `patient_release_left` | 1.75 m to the model's left (+x), z 0.08 |
   | `exit_operator_rear` | z −2.88 |

   If any of these has to move, move the locator with the geometry and send me a table of the new values. Keep
   `fx_tether_origin` (where the rope leaves) distinct from `fx_harpoon_muzzle` (the launcher's mouth).
3. **Every node name in V2.2**, including:
   - `Wheel_FL/FR/RL/RR`, `Steer_Knuckle_FL/FR`;
   - `Harpoon_Turntable`, `Harpoon_Elevation_Mount`, `Harpoon_Launcher_Housing`;
   - `Harpoon_Projectile` and its four hinged prongs;
   - `Winch_Drum` and its crank;
   - `Loading_Rail_L/R`, `Restraint_Strap_Chest/Waist/Legs`;
   - the reservoirs, the operator controls, `Damage_Regions_Group` and every `dmg_*`, `seat_*`, `fx_*`, `cam_*`,
     `entry_*`, `exit_*` and `patient_*` locator.

   Pivots stay where they are.
4. **Every clip name.** The two **Spearer** names are canonical (`Anim_SpearerOfBadNews_TapIntercept`,
   `Anim_SpearerOfBadNews_HoldBarrage_Loop`); the "Spewer" aliases can go. The game plays
   `Anim_Patient_Loading_Full_Sequence` and `Anim_Bed_Open_Load_Close` on rails and straps only. Keep those clips'
   rail and strap tracks separate from any body or suspension motion.
5. **Materials.** One body atlas plus the two separate infusion materials (`Mat_Medescision_Infusion_Primary`,
   `Mat_Medescision_Infusion_Secondary`), which the game tints. Low metalness throughout.
6. **Aim clearance.** The launcher still turns ±140° and pitches −20° to +72°. On V2.2 the head meets the front
   wheels and loading rails low on the rear flank. If you can clear the head round the flank down to about −10°
   without losing the bed, do; otherwise say so.

## Deliverables

- `medescision-v3-master.glb` and a real LOD, `medescision-v3-lod.glb`, at about half the triangles, with the same
  nodes and clips.
- The `.blend`.
- A table of every locator's position, and the wheel radius.
- Four renders in neutral light: side, front three-quarter, rear three-quarter, above. Also one side view shrunk to
  about 120 px wide, to show it still reads at play distance.
- A short list of anything in this brief you could not do, and why.
