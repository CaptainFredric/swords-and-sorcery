# Paragone motion studies

[Spell](spell-study.mp4) follows the caster from the opening through retraction. [Paired cuts](fourth-study.mp4) shows the same three strokes from behind and in front. It ends at the handoff to the ordinary thrust.

These are offline 30 fps geometry studies with the Spellblade rig, sword, and animation code. The lighting and materials are simplified. They omit the arena, shader effects including the aura, opponents, network playback and audio. They cannot establish live responsiveness or gameplay camera safety.

The revised pass adds alternate plants and a camera handoff check. The focused command below passed 38 tests.

```
node --test client/game/championRegalia.test.mjs client/game/championView.test.mjs client/game/flurryOrbit.test.mjs client/game/inertialize.test.mjs
```

Live checks still needed include repeated casts with frame-time capture, audio mix, line of sight from stairs and under bridges, the exceptional all-participant shot from both perspectives, and touch combat with multiple opponents.
