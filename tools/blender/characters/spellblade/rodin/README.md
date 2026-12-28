# Rodin Spellblade

This pipeline makes the Spellblade from the creator's Hyper3D Rodin model of the canonical concept
(`assets/source/rodin/`). It keeps everything the game relies on from the armour kit: the 27-bone rig, all fifteen
third-person actions and eight first-person actions, the sockets, the review cameras and the part names. Only the body
changes, and the actions are refitted to its proportions.

It replaces the armour kit (`../kit/`). The kit matched the concept's parts one by one but stayed blocky; Rodin's model
reads as the concept itself: the helmet's T visor and crest, the scarf, the long banner with the formerly baked trident (now replaced at runtime by Grimoirelee), the heavy
sword with its red gem.

## Run it

From the repository root, with a Blender 4.5 binary:

```sh
BLENDER=/path/to/blender tools/blender/characters/spellblade/rodin/build.sh
```

It writes both sources in `../source/` and the emblem cape textures in `client/assets/heraldry/`, working in
`artifacts/rodin/` (git-ignored). The kit sources it starts from are read from git at a fixed commit, so the build does
not depend on the current sources. Then build and validate as the source README describes (`../build.py`, the GLB
validators, `scripts/test-spellblade-*.py`).

## The game's body (`build_body.sh`)

What the game ships is the sculpt's own armour on production's skeleton, built with one command (about 20 seconds):

```
BLENDER=/path/to/blender tools/blender/characters/spellblade/rodin/build_body.sh --install
```

It fits the sculpt to the rig as `build.sh` does, then (`RODIN_PLATES=1`, `plates.py`) keeps the sculpt's own plates,
rigid on one bone each over a dark undersuit, instead of the remodelled arms and joints. `scripts/splice-spellblade-body.mjs`
puts that armour into the GLB from before the rebuild: the skeleton, the 112 clips, the book sword, the cloth, the flag and
the rune are that file's own, so no swing, arc or socket changes. It refuses a body whose bones rest anywhere else. It
turns each boot whole to stand flat, toe a little out, as high as the soles the clips were planted on; those had
leaned (the right toe 6 cm up), so `scripts/lib/spellbladeSoles.mjs` turns the feet's keys where a clip would now press
a flat toe into the ground. The motion sidecar's clips had the same done once (`scripts/seat-spellblade-motion-soles.mjs`). `scripts/splice-spellblade-fp-arms.mjs` then dresses the
first-person arms: the same gauntlets, cuffs and wrists, and from there to the shoulder clean plates of their own in the
same colours (`scripts/lib/spellbladeFpArmPlates.mjs`; the sculpt's painted ones are a smear half a metre from the eye),
on their own rig, clips, sword and rune. `helmet.py` forges the helmet from closed, bevelled, exactly mirrored plates to the concept's shape (the light a line round
steel cheeks); `plates.py` also mirrors the sword vambrace's whole half over its torn one and gives the ribs beside each arm
to the trunk; `shoulders.py` builds what the sculpt never had under a raised arm (whole quilted sleeves with a ball at the
shoulder, a closed padded trunk, the left flank mirrored from the right) and clears the torn cloth off the arms, ribs and
pauldrons; `legs.py` parts the left knee and ankle along the plates' own edges, each piece wholly one bone's over a padded
sleeve that bends, and makes the right leg below the thigh from the left one mirrored (the sculpt's right boot was twisted
and torn); `scripts/lib/spellbladeCloth.mjs` cleans the production cape and tabard, and `spellbladeHeadLevel.mjs` holds the
head level in the clips he stands and walks in; all their
numbers are read off this sculpt. Without `--install` nothing tracked is written. After it: look
at a full set of poses (the audit passed a body with half its plates missing), then
`scripts/audit-spellblade-model.mjs --record` and the two pinned hashes the tests name.

## Third person (`build_source.py`)

1. **Fit** (`fit.py`). Rodin's mesh is turned to face +Y and scaled so its hips sit at the pelvis height (×1.064, 2.05 m
   tall). Every bone keeps its production rest orientation and moves its rest head onto Rodin's joint; a pose turns each
   bone onto Rodin's limb, and the mesh is unposed from that pose into the rest (inverse linear blend skinning). The
   actions store rotations about the same orientations, so they play the new body as they played the kit.
   - **Weights** come from Rodin's autorigged file by vertex index (both files hold one mesh), mapped onto the 27 bones.
     Around the shoulders (within 24 cm of a shoulder joint, fading out by 40 cm) Blender's bone heat replaces them:
     Rodin's tore the armpits open whenever an arm rose.
   - **The sword** is rigid on `hand.R`. It is found by growing from the blade's core through connected vertices inside
     a cylinder about the blade's centreline and a slab in the blade's plane, which takes in the guard's quillons; the
     knee the sword passes in Rodin's pose lies off that plane and stays with the leg, and the fill never climbs into
     the gauntlet's cuff (vertices Rodin weighted to the forearm). The centreline runs through the midpoints of the
     blade's cross-sections: the blade is 22 cm wide, and an axis fitted to its clipped core leaned 7° toward one edge.
   - **The hand.** Its pose lays the kit sword's axis, measured in the hand, onto that centreline, so every action
     points Rodin's sword where it pointed the kit's. Its spin about that axis stays nearest Rodin's own wrist (9.9°
     away): laying the kit blade's width as well had twisted the wrist 36° and pinched it in every action. The sword
     turns in the fist instead, 35° about its centreline (`parts.turn_sword`, once it is its own part), so its flat
     lies where the kit's lay: the edge leads every cut, and first person sees the flat as the kit framed it.
   - **Rest lift.** Rodin's sword reaches 1.36 m from the wrist (the kit's 1.04 m), so at the kit's rest its tip sank
     below the floor, which the validators reject. The hand's rest is turned up 13° and every `hand.R` key is turned
     back by the same rotation (a fixed quaternion product: exact for keys and handles), so no pose changes.
   - **Sockets.** `socket_sword` moves onto Rodin's grip, `socket_sorcery` onto the open left palm; the kit's palm rune
     (`SorceryAccent`) rides with it.
2. **Parts** (`parts.py`). The game finds parts by name (the sword's finish and stowed copy, cloth dye, the banner's
   emblem, the cockpit hiding all but the gauntlets), so each face goes to one part:
   - `HeroSword`: the sword alone. Rodin fused the fist onto the guard over a stub of leather grip; the fist, that stub
     and the fingers lying over the guard (dark leather: the sword's brass and steel are never that dark) stay with
     `Gauntlet.R`. Rodin's own blade, a flat slab 22 cm across with a pale tan guard, is then replaced by the forged
     sword (`forge.py`) on the same grip axis, guard, flat and reach (1.30 m from the guard): a ridged blade with
     bevelled edges, a short ricasso and a long chisel point; a straight brass guard with blocked, pyramid-capped ends;
     a diamond frame over the blade's root holding a red gem proud on both faces; dark leather between brass collars,
     and a faceted brass pommel below the fist. Its colours are nine swatches painted into the atlas's one free square
     (`SWATCH_REGION`, checked free at build time; painted by `look.py` after the lift), so it stays in `GameBody`, with
     its sky reflection and Steel sheen, at no extra draw call. 139 faces in place of Rodin's 2,112.
   - `TabardBack`: the cape. Below 1.35 m it hangs free of the body as one surface, found by cutting the mesh there and
     keeping the red component behind the body.
   - `TabardFront`: the front tabard, found the same way below the belt (1.0 m).
   - The helmet: everything above 1.63 m, plus the visor and rim below that inside the helmet's footprint. `Visor` is the
     glass Rodin's emissive map marks, `Crest` the red plume, `HelmetJaw` the guard below the eyes, `HelmetShell` the rest.
   - Everything else by the bone that carries most of it: `Breastplate`, `Pauldron`, `Gauntlet`, `Greave`, `Boot`.

   Weight fixes come with the split:
   - **Joints** (`rigid.py`). Each elbow and knee has a cop, a bone with its lower limb's rest on its upper limb that
     turns half as far as the lower limb (`elbow.L/R`, `knee.L/R`; `pauldronFollow.mjs` turns them in game, and
     `bake_pauldrons` keys them into every action). The part of a vertex's weight the two limb bones share equally
     goes to the cop, so a bending joint keeps its depth instead of pinching in: linear skinning averages two bones'
     transforms, half the turn taken whole does not. Rodin's own gradients stay. Two stronger fixes were measured and
     dropped: narrowing the gradients toward rigid plates (Rodin's armour has little but plate, so the bends' stretch
     moved, harder, onto the plates the bands crossed: 10–14 % of plate edges stretched past a quarter across all
     fifteen actions, against Rodin's 3–7 %), and cutting elbows and knees apart over padding (the least stretch of
     all, but Rodin's irregular triangles left ragged, torn-looking edges at every cut).
   - **Pauldrons** (`rigid.py`, `segments.py`). Each pauldron is one plate on a bone of its own (`pauldron.L/R`: its
     upper arm's rest, on the clavicle) that follows its arm part of the way, as `client/game/pauldronFollow.mjs`
     turns it in game (0.6, rising to 0.95 for an arm raised overhead). Rodin had the left plate half on the arm and
     the right a fifth, so the two moved differently and an arm raised overhead slid out from under its plate. The
     plate is the shoulder's faces from 12 cm inside the joint down to its rim (24 and 20 cm down the arm). Its edge
     with the collar is cut (an edge split), so it lifts with its arm without dragging the collar, and a dark padded
     shoulder on the clavicle fills what opens; its rim stays joined to the arm it rides. Both halves of a vertex
     Rodin split along a UV seam move as one.
   - **The helmet** is wholly the head's, to its very edge (Rodin had its lower half on the chest, so a turned head
     sheared the visor, dragged the collar and shoulders with it, and read as stuck to the neck). Nothing else rides the
     head: the body's head and neck weights go to the chest. It turns over the collar on its own, up to 47 degrees in
     Dash, and a dark gorget (`add_neck`: from inside the collar up into the helmet, following its opening and closed at
     the top) rides chest, neck and head and fills whatever opens between them. In game the head also takes part of the
     knight's aim pitch (`lookTurns`).
   - **The sword fist's own bone.** The hand bone's joint is out in the palm and the clips turn it a long way, so a fist
     fixed to it hung off the side of its cuff. The splice puts a bone `fist.R` on the grip (`scripts/lib/spellbladeFist.mjs`,
     from the `grip` `hands.py` leaves on the gauntlet), which carries the glove, its fingers and the wrist's padding, and
     `client/game/swordFist.mjs` slides it round the grip to face the forearm, last thing every frame. The sword stays
     on the hand bone. The first-person arms keep theirs as built; the motion sidecar's skeleton has the bone too
     (`scripts/seat-spellblade-motion-soles.mjs`).
   - **The waist** bends only above the belt (`WAIST`), so the belt and its buckle keep their shape in a deep bow.
   - **The shoulders, upper arms, chest, buckle and scarf** (`armour.py`), built as the helmet is: flat facets of one colour
     with a pale chamfer on the real folds, from corners read off the sculpt's own plates, in place of its dented casts and
     their painted light. The right shoulder is drawn and the left is its mirror image. The scarf is the sculpt's, cut into
     flat folds, and all of it is the Breastplate's: part of it was in each Pauldron mesh, and fell off with the plate
     (`client/game/rustWear.mjs`). The rest of him below the shoulders is `limbs.py`'s.
   - **The forearms, waist, belt, pouches, trousers, shins, knees and boots** (`limbs.py`), in the same flat facets and the
     same atlas texels. The left leg is drawn and the right is its copy (`legs.py`). The trousers are one closed pair, cut by
     rays to where the old layers stood, and belong to the `Undersuit`: a plate that comes off or rusts leaves them on. Two
     lames close the waist where the sculpt had torn straps. `tuck` draws the padding in under every plate, and the splice
     does the same for the game's dark core (`tuckInside`, `rideWaist` in `scripts/lib/spellbladeCloth.mjs`). Still the
     sculpt's: the ribbed suit at his sides, back and elbows.
   - **The hands** (`hands.py`), remodelled. Rodin's hands were lumps: the spell hand one frozen cup, the sword hand a
     fist sculpted round the guard, beside the grip rather than round it, and the rig had one bone per hand. Both are
     cut away at the wrist and rebuilt as plate gauntlets: every finger three overlapping steel lames over a dark
     glove, each lame rigid on a bone of its own (`finger_<index|middle|ring|little>_<1|2|3>` and `thumb_<1|2|3>`,
     per side; a positive turn about a lame's x curls it toward the palm); the back of the hand one plate with a
     raised knuckle guard and a padded heel, on the hand bone; and a flared, brass-rimmed cuff on the forearm over the
     cut, sized from the vambrace's own surface. The sword hand is built round the forged sword's real grip (lengthened
     to 15 cm so four fingers fit between its collars), where the forearm meets it: the palm against the grip on the
     elbow's side, the knuckles over it, the fingers wrapped round its far side from the guard down, the thumb locked
     over them. Its fingers curl in six short lames each, spread a little wider than their bones, and its back is stepped,
     so it reads as the same gauntlet as the spell hand's; both carry the studded knuckle guard. The spell hand is open and cupped, its fingers splayed. Their colours are Rodin's own gauntlet texels.
     Each lame wraps right round its finger's lower corners, so from the palm (first person's magic hand at rest is palm
     up, showing its rune) every finger reads as plate framing a narrow strip of the glove's leather.
   - **Elbows and knees** (`joints.py`), remodelled as articulated plate. Rodin's were one continuous skinned surface:
     the poleyn, its wing, the strap above and the band below (at the elbow, the vambrace's rim) all lay across the
     joint, so a deep bend crumpled the poleyn, crossed the straps and folded the inside of the elbow through itself,
     and no weighting of that surface helps (above). Each joint is cut out between two cuts across its limbs and built
     again from rigid pieces, each on one bone:
     - a padded ball under the plates, in three overlapping shells (on the upper limb, the cop, the lower limb);
     - the cop's plate where Rodin's was: the poleyn, a faceted lozenge ridged down its middle, rimmed, its lames
       under its two ends (each on its limb, sliding out from beneath it as the knee bends); at the elbow a couter;
     - on the knee's outer side the poleyn's fan, on its inner side a plain boss, both on the cop and centred on the
       hinge, so they turn in their own plane over the ball's sides;
     - a ring over each cut, rigid on its limb: at the knee the leather strap above and the pale band below, at the
       elbow a band above and the vambrace's pale rim below.
     Every shell, plate and lame is a surface of revolution about the joint's hinge, so turned about the hinge it stays
     on its own surface: pieces on neighbouring bones slide over and under one another and never part or pass through,
     and nothing is skinned across the joint (blending the cop with the limbs shrank a padded sleeve by 18 % at 100°,
     30 % at 130°, and left the plates standing off it). The hinge is square to both limbs: the normal of their plane
     where the rest pose is bent (the left elbow, 74°), the actions' own bend axis squared to them where it is straight.
     Sizes come from the limb itself, measured before the cut: each ring from the cannon's reach in sixteen directions
     round it, the ball from where the cuts lie, the poleyn from where Rodin's own plate was. Colours are the leg's own
     texels: the steel, the pale rims, the strap's leather, two dark slates for the padding's quilting.
     `client/game/spellHand.mjs` turns the spell hand's fingers in game: open to throw a spell, a fist to clench,
     sprint or dash, closed on the hilt in two-handed strikes.
   - The cape and tabard move onto the tabard chains that the runtime's spring cloth drives (Rodin had the cape on the
     chest, so leaning into a dash swung it out like a plank): the anchor bone above, blending onto the first cloth bone
     just below the cut and onto the second around the middle.
   - The cape's chain hangs from the chest, where its top is (`hang_from`). The kit hung it from the waist, so a lean
     carried the cape's top away from the chain's swing and tore the band between them (15.8 cm in Dash). Each action's
     keys for it are re-taken on every frame, so it turns in the world as authored; the spring cloth turns it about
     its parent's axes, whichever bone that is.

   Split edges keep one set of weights and Rodin's own normals, so no seam opens.
3. **Motion** (`motion.py`).
   - **Rest:** the rest skeleton and mesh are lifted 2.7 cm so the rest model stands on the floor.
   - **Feet:** each pelvis height key of every standing action (and Death, which falls back pivoting on its feet) is
     re-planted so the lower sole touches the floor. The key and its handles move together, so loop seams keep their
     values and slopes. At mid-swing in Run the knee bends a little more (20°), so the returning boot clears 7 cm: Rodin's
     thigh is shorter and his shin longer than the kit's.
   - **Sword and floor:** with the longer sword and a forearm 39 % longer than the kit's, the kit's poses put the blade
     through the floor (up to 48 cm in Cast). Each hand key whose pose sinks it turns the grip by the least angle that
     clears it, about the axis that raises the blade's lowest point, and a key is added wherever it still dips between
     keys. Keys that clear are left as authored. The largest turns are in Stagger (33°), Dash (31°) and Death's first
     key (30°).
   - **Sword and body:** any frame where the blade still passes through the body or off hand gets the kit's
     follow-through search (one smoothing arm key, the smallest that clears it without speeding the blade up).
   - **Sword and face** (`clear_face`): `GuardCut_1`'s forehand brought the guard up through the visor (frames 14 to
     19; the kit's own blade cut through its breastplate and right pauldron there). The sword arm swings forward from
     the shoulder, out from the helmet's middle through the sword hand, by the least angle that keeps the blade 3 cm
     from the helmet (16.7°), eased in and out over the span and keyed every half frame, so the cut keeps its line and
     only passes clear. No action's blade now meets the body or the floor.
4. **Look** (`look.py`). Rodin's one material becomes the materials the runtime looks for:
   - `GameBody`: every armour part and the sword. `plateEnvironment.mjs` gives this material a soft sky to reflect and
     raises its metalness by 1.25, so its metalness is cut to a sixth here; `steelSheen.mjs` hardens it in game.
   - `CapeBanner`: the cape, on the same atlas (no extra bytes); `emblemBanner.mjs` swaps its map for an emblem's.
   - `VisorGlow`: the visor glass, glowing with its own painted colour; `SorceryAccent` stays on the palm rune.

   The diffuse is lifted for the game's light (`rgb^0.8 × 1.12`): Rodin painted shading into it, which read muddy and
   dark under a hemisphere and sun. Textures are WebP (`EXT_texture_webp`), the diffuse at 1024 px, metal-roughness at
   256 px. Rodin's normal map is dropped: nine texels in ten tilted the surface by under 2.6°.

## First person (`fp_arms.py`)

(The older build's way. What the game ships now is `build_body.sh`'s: see "The game's body" above.)

First person keeps its own rig, camera and camera-tuned actions; only the meshes change, so both views share one look:
the gauntlets and sword are the third-person ones, drawn at one scale. Each vertex is carried from the third-person rest
into the first-person rest through its bones. The sword hand and sword go by the transform that carries the kit's own
third-person sword onto its first-person one (fitted on the kit's two meshes: the grip turned 31° and the sword drawn at
83 %); the left hand goes bone to bone at that same 83 %, so the two hands match; the upper arm and forearm at 83 %
across the bone and stretched along it to the first-person rig's lengths. The sockets and palm rune move with their
hands. Rodin's blade is longer and broader than the kit's, so in two swings it crossed the open off hand: there the
left arm drops out of its path by the least turn that clears it, eased in and out (`clear_off_hand`: 35° over frames
12.5 to 17.6 of `Slash_1`, 5° over the first frames of `Slash_2`).

The gauntlets' finger bones come across with their hands (the same carry, so the first-person fist closes round the
first-person grip as the third-person one does), with their weights unchanged.

## Emblems (`emblems.py`)

An earned emblem replaces the trident on the back banner. Each emblem texture is the atlas with only the cape kept:
the trident found on the cape's outer face (each texel placed back on the cloth, across and down), painted out by
diffusing the surrounding cloth into it, and the emblem drawn where it was, in the trident's colour for a one-colour
mark. Everything outside the cape's islands is flat grey, so each texture is about 35 KB. Rodin modelled the trident in relief (up to 3 cm off the cloth), so under an emblem its outline still
shows faintly in the light. Laying the relief flat was tried and smeared the default trident's paint, which every
knight wears, so the relief stays. Marks: Seize Thy Slayer from
`client/assets/heraldry/seize-thy-slayer.png`, St. Perry's shield from `emblem-st-perry-the-plain.png` (keyed from its
earlier cape texture).

## Checks on this source

- **Validators:** rig and model (`build.py`), both GLB validators, the first-person sword visibility check, and
  `scripts/test-spellblade-source.py`, `test-spellblade-motion.py` and `test-spellblade-combat-presentation.py` pass.
- **Budgets:** third person 30,074 triangles (target 35,000), 1.66 MB GLB (2.5 MB), 0.75 MB gzipped (the static
  server test allows 0.8 MB); first person 9,378 triangles and 0.52 MB.
- **Bytes:** `tools/blender/common/gltf_quantize.py` stores normals, texture coordinates and skin weights as normalized
  integers (`KHR_mesh_quantization`, read natively by three.js). Positions stay floats.

### Institutional Grimoirelee after the 2026 insignia approval

The official mark is `client/assets/heraldry/grimoirelee.svg`. On live pre-promotion models, the app paints the **front and default back** with `client/game/grimoireleeCloth.mjs` using the cloth geometry's UV atlas; earned back-banner textures still take precedence. `emblems.py` also regenerates `grimoirelee-cape.jpg` from the exact master when building a new source. Historical Trident structural node names are left intact for rig/socket compatibility.
