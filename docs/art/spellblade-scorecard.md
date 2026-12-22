# Spellblade concept scorecard

December 22, sign-off: the creator accepted every region on the December 20 rebuild (the concept sculpt's own plates on production's skeleton, the forged helmet and the book sword), judged in the running game in Castleward with its own lights and cloth, standing, from the front, back and both sides. The trim reads a little paler than the concept's warm tan; accepted as it is. The book guard is intended: it matches the book-and-sword emblem. The notes in the rows below describe earlier passes.

November 3: the Spellblade is now the creator's Hyper3D Rodin model of the concept, fitted to the game's rig and actions by `tools/blender/characters/spellblade/rodin/`. Every region below is re-opened for review against the concept on that model.

November 3, after review: the sword is its own part (blade and crossguard, with its own grip and pommel; Rodin had fused the fist onto the guard) and turns in the fist so its flat lies where the kit's did; the sword hand no longer twists the wrist; the helmet and cape seams no longer tear in a dash; first person draws the gauntlets, both hands and the sword at one scale. See `tools/blender/characters/spellblade/rodin/README.md`.

November 3, natural motion pass: the elbows and knees have cops (half-turn joint bones) that keep a bend from pinching in; each pauldron is one plate on a bone of its own that follows its arm, cut free of the collar over a padded shoulder; the helmet turns on its own over a dark gorget (and looks where the knight aims in game); both hands are remodelled as articulated plate gauntlets, the sword hand wrapped round the grip and the spell hand opening, closing and gripping in game; and the sword is forged anew to the weapon sheet. Measured over every frame of all fifteen actions: plate edges stretched past a quarter fall on the arms and pauldrons and hold elsewhere. See `tools/blender/characters/spellblade/rodin/README.md`. The Sword and Arms and gauntlets rows are re-opened for review.

September 25: the Spellblade is now a crisp armour kit built by `tools/blender/characters/spellblade/kit/`. Each piece is measured from the registered concept panels and coloured to match the sheet under the game's own lighting, with wear textures and baked occlusion. It replaces the concept-generated body. The rows below describe the earlier hand-modelled passes, so judge the new model against the concept as a whole.

The canonical sheet (`tools/blender/characters/spellblade/source/references/canonical-spellblade.png`) is the ideal look, not a blueprint. It is painted in perspective and its views disagree slightly (the back view reads about 7.5 heads tall, the front about 6.75), so each region names the view that decides it. Gameplay readability wins a conflict: opponents see the Spellblade at 5 to 20 m, usually moving, and the owner sees only first-person arms.

## Review loop for every pass

1. Render matched sheets and the proportion report:
   `blender --background --factory-startup --python-exit-code 1 --python tools/blender/characters/spellblade/review/compare.py -- --out artifacts/spellblade-review`
   (`--engine CYCLES` where no GPU context exists). Each sheet is concept crop, model, and the concept with the model silhouette traced over it, registered on helmet top and ground.
2. Prove scope: `review/scope_diff.py -- <committed.blend> <working.blend> --expect <objects>` fails when anything outside the named objects changed.
3. Run the source test, build and both GLB validators from the source README, then inspect the candidate in the browser preview at gameplay distance.
4. Update the row below. Only the user moves a row to Accepted.

Cameras and landmark annotations live in `review/concept_views.json`. Ratios are directions for judgment, not pass/fail tolerances.

## Regions

| Region | Deciding view | Status | Notes |
| --- | --- | --- | --- |
| Helmet crown | Helmet detail, front, side | Accepted | Sloped crown planes to a smaller top, brow band, centred brass plate to a point, crest at the back stepping down. |
| Helmet face and cheeks | Helmet detail, front | Accepted | Glyph layout from row scans; lit panels in the lightest steel; open face bottom; 6.64 head-heights. |
| Head scale | Front, side, back | Accepted | 5.6 to 6.2 heads (head scaled 0.88). Concept 6.5 to 7.5; the remainder is kept for readability at distance. |
| Shoulder span | Front, back | Accepted | 0.49 to 0.42 of height (concept about 0.37 to 0.38); arms moved in with their bones. |
| Scarf | Front, side, back | Accepted | Collar plus thicker lower roll with a front V, overlapped by the shoulders, one hanging end; ray-fitted. |
| Back banner | Back, side | Accepted | Straight sides, stepped hem, light border; stands off the back toward the hem for side mass. Length and width unchanged against the concept. |
| Torso depth | Side | Accepted | Breastplate and backplate depth untouched so far; judge again after the banner change. |
| Front tabard | Front | Accepted | Straight sides, stepped hem and border; shortened and narrowed to the concept (hem 0.26 vs 0.28, width 0.15 vs 0.14). |
| Belt and hangers | Front | Accepted | Buckle, diamond and hangers present. |
| Arms and gauntlets | Front | Accepted | Spell hand opened to the cupped pose; brass wrist rims on both vambraces. |
| Legs and boots | Front, boots detail | Accepted | Knees and boots rebuilt; taller toe box and armoured heel plate added. |
| Sword | Weapon detail, front trace | Accepted | Rebuilt: wide bevelled blade, chisel tip, square brass guard with pyramid caps, diamond gem frame, faceted pommel; first person matches. |
| Materials and values | In game | Accepted | Base colors are already dark; the pale look is the bright review lighting. Judge under the game's own lighting before changing materials. |
| Spell hand VFX | Front | Runtime | Glow orb and pixel particles belong to the game effects, not the mesh. |
