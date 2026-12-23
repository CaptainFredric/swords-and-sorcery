// Where my own shield is in my view (metres right, up and ahead of the eye; degrees to the left, and back from upright),
// hold by hold. Tuned from behind the visor, as the arms are: up, its rim sits just under the sight, so what is coming
// can be seen over it; down, it waits at the left; for a cut it is drawn clear of the sword. What it covers is the
// rules' own affair (shared/src/shield.mjs).
const hold = (right, up, ahead, left, back) => Object.freeze({ right, up, ahead, left, back });
export const FP_SHIELD_HOLDS = Object.freeze({
  heater: Object.freeze({
    low: hold(-0.56, -0.56, 0.6, 42, 8),
    swing: hold(-0.68, -0.6, 0.52, 58, 6),
    raised: hold(-0.12, -0.44, 0.66, 5, 5),
    bash: hold(-0.02, -0.36, 0.98, 0, -4),
    slide: hold(0, -0.98, 0.78, 0, -80),
  }),
  pavise: Object.freeze({
    low: hold(-0.95, -0.75, -0.5, 180, 0),
    swing: hold(-0.95, -0.75, -0.5, 180, 0),
    raised: hold(0, -0.78, 0.72, 0, 5),
    bash: hold(0, -0.7, 0.9, 0, 0),
  }),
});
