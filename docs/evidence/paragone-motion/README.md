# Paragone motion studies

[Spell](spell-study.mp4) follows the caster from the opening through retraction. [Paired cuts](fourth-study.mp4) shows the same three strokes from behind and in front. It ends at the handoff to the ordinary thrust.

These are offline 30 fps geometry studies with the Spellblade rig, sword, and animation code. The lighting and materials are simplified. They omit the arena, shader effects including the aura, opponents, network playback and audio. They cannot establish live responsiveness or gameplay camera safety.

[Side view](side-study.mp4) isolates the lift and the open-book guard. This view samples 32 poses per second and plays them at 30 fps. The main study keeps the 100 ms cut. The eighteen points extend along the existing damage corridor. Each paired slash settles on a distinct diameter before the next transfer.

The focused command below passed 40 tests.

```
node --test client/game/championRegalia.test.mjs client/game/championView.test.mjs client/game/flurryOrbit.test.mjs client/game/inertialize.test.mjs
```

Live checks still needed include repeated casts with frame-time capture, audio mix, line of sight from stairs and under bridges, the exceptional all-participant shot from both perspectives, and touch combat with multiple opponents.
