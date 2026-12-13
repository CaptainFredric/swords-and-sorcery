# Spellblade knight polish: digest (2026-11-29 to 2026-12-01)

Swords & Sorcery's playable knight (the Spellblade) went through three passes: motion, then the model, then the face. Four PRs, all merged to `main`. The last merge was `7c77f7c1` (#591) on 2026-12-01.

**Where it ended up:**
- Shipped model `client/assets/characters/spellblade/spellblade.glb`, sha256 `98be28f2776a98a7d9eebdda782865fe164367fb64942bc67df6d9267b5e6785`.
- 38,535 triangles, 26 draws.
- The model audit shows no see-through holes, and its tears equal the baseline.
- `npm test` has the same 33 failures as `main`, all pre-existing and being repaired in the still-open #584. None of them is caused by this work.

## What shipped, in order

### #589: Knight polish (gorget, flanks, helmet, forearm flips)
- **Neck.** A new gorget rings the neck inside the helmet. It replaces the torn teeth of the collar and the loose mirrored collar blades that showed from the follow camera.
- **Flanks.** The sawtooth where dark faces met steel down each side was repainted to plastron steel, from 55 to 140° round the trunk.
- **Helmet.**
  - The lower rim's spikes are trimmed. `--clean-rims` welds the shell and the jaw first, so their interlocking seam isn't cut.
  - A red cap now closes the crest slot.
  - The plume uses one flat red texel.
- **Forearm flips.** The forearm turned 150–180° in a single frame. Two causes, both fixed:
  1. **Half-turn ambiguity in the wrist share.** Fix: take the least-disturbing turn, hold it within 20°, and switch branches at no more than 1800°/s.
  2. **Held keys compounding.** three.js's mixer skips rewriting a bone whose key is unchanged. Fix: restore the share's bones to the clip sample every frame.

### #590: Cast release jolt
- **The fault.** `openCastPalm` swung the spell hand about 120° in about five frames each way, at 50–65° a frame.
- **The fix.** The ramps are widened to phases 0.1–0.5 in and 0.7–1.0 out, and the weight is rate-limited to 8/s.
- **Every blend now carries its branch from frame to frame.** The hand takes one carried turn. The forearm's roll share is driven from the clip's roll, not read off the bent hand.
- **Result.** The peak hand step is 25–32° a frame, which is what the clip alone does.

### #591: Model recheck: chest, flanks, vambraces, face
The user's brief: "Check model again… make sure it's actually good", and then to keep fixing everything the renders showed.

- **Chest beside the plastron (paint).** 198 sliver triangles kept the old black side paint and now take plastron steel (`backplate/flanks.json`).
- **Vambrace bands (paint).** Quads whose two halves were painted different colours made zigzags. Each takes the majority colour of its neighbours (`gauntlet/bands-R.json`, `bands-L.json`: 31 and 40 faces).
- **Flanks behind each arm (geometry).** The backplate is a mirror of the front, and its copies of the side lames were loose islands: 217, 117 and 89 faces.
  - The islands are dropped (`backplate/islands.json`).
  - `--close-flanks` draws a clean band of plate inside the plates, from 100 to 170° round each side.
- **Face (geometry, remade).** The old face was four leftover surfaces at one depth cutting through each other. `--face-plate` rebuilds it after the concept's T visor:
  - a dark backing in the visor's own material;
  - the brow cut along its rim, with a mid-steel band and a closed underside;
  - faceted cheek panels seated under the glow arms;
  - a chin bar, a chamfer and the slot walls.

  It is rigid on the head, so it no longer shears with the neck. What it removes is listed in `tools/blender/characters/spellblade/face/face.json`.
- **Cost.** Flanks +133 triangles, face −268.

## How the model is built

**Script.** Every edit is a step of `scripts/transplant-spellblade-clips.mjs`, driven by JSON face lists that carry face-count guards. `--apply` writes the `.glb`, the `.glb.gz` and `manifest.json`.

**Build order from `main`:**
1. `--flat-faces backplate/flanks.json`
2. `--flat-faces gauntlet/bands-R.json`
3. `--flat-faces gauntlet/bands-L.json`
4. `--drop-faces backplate/islands.json`
5. `--close-flanks`
6. `--face-plate`

A clean rebuild reproduces the GLB byte for byte.

**Two files pin the model hash:** `client/game/biByeOperatorPoses.mjs` and `client/game/spellbladeArgonIntegration.test.mjs`. Bump both on any GLB change.

## Verification standard used

1. Run `scripts/audit-spellblade-model.mjs` and the Spellblade suites.
2. Render a headless-Chrome pose sheet, never the browser pane:
   - Armory turntable at 0, 45, 90, 135, 180 and −90°;
   - helmet close-ups;
   - run, sprint, Cast, Slash_3, GuardCut, Guard and Chivalry;
   - the follow camera.
3. Show before/after against `main` in identical shots.
4. For motion, run a 60 fps frame probe that flags per-bone spikes, with the runtime solve off and on, and keep every frame.

Evidence images are in `docs/evidence/knight-recheck/`.

## Lessons worth keeping
- **DoubleSide dark surfaces.** three.js flips the normal on back faces, so a dark backing lights up brown unless it has inward normals and winding that faces the viewer.
- **Repairing the generated face in place failed five times:** trimming, smoothing, flat repaint, a shrink-wrapped grid and a dark jaw. Remaking it was the fix.
- **Any runtime blend between orientations must carry its branch from frame to frame.** That covers wrapped rolls, slerp hemispheres and shortest-way turns. Narrow ramps had hidden flips by luck.
- **Every runtime bone edit must be restored or touched each frame**, or held mixer keys compound.
- **Check for promotion-bot commits before merging `main` into a branch.** A merge can re-promote an older GLB.

## Left as is / possible next steps
- Hand rolls authored into some technique clips, such as a 152° snap in the Whirl's first frame. They don't read at game distance.
- The visor glow reads smaller at full-body Armory framing and could be made bolder if wanted.
- The wrist needs a source-art re-model. It is a deferred Blender job, not a script fix.
- `main`'s 33 failing tests are #584's job.
