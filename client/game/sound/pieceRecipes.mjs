// What a Disasterpiece sounds like while he shows what he carries (disasterpieceView.mjs); the blows are the Disaster's own.
const STEPS = [587.33, 698.46, 880, 1046.5, 1318.51]; // (each element's bell higher than the last: D, F, A, C, E)
const about = (rand, by) => 1 + (rand() * 2 - 1) * by;

/** An element taken up: a star's twinkle, `step` up from the first (0..4), and what it is made of under it. full: both halves of it. */
export function pieceDingRecipe(rand = Math.random, { step = 0, element = 'fire', full = true } = {}) {
  const f = STEPS[Math.max(0, Math.min(4, step))] * about(rand, 0.004), k = full ? 1 : 0.7;
  const layers = [
    { type: 'ring', partials: [{ freq: f, gain: 0.34 * k, decay: 1.1 }, { freq: f * 2.003, gain: 0.2 * k, decay: 0.7 }, { freq: f * 3.01, gain: 0.1 * k, decay: 0.45 }, { freq: f * 5.4, gain: 0.05 * k, decay: 0.2 }] },
    { type: 'noise', filter: 'highpass', freq: 5200, q: 0.6, attack: 0.0005, decay: 0.03, gain: 0.12 * k },
  ];
  // (the other half of it coming up, an octave over)
  if (full) layers.push({ type: 'ring', at: 0.1, partials: [{ freq: f * 2, gain: 0.26, decay: 1.3 }, { freq: f * 3.99, gain: 0.12, decay: 0.6 }] });
  const under = { fire: { filter: 'lowpass', freq: 520, sweepTo: 1500, q: 0.7, attack: 0.05, decay: 0.42, gain: 0.8 }, frost: { filter: 'bandpass', freq: 4200, sweepTo: 2300, q: 2.4, attack: 0.002, decay: 0.24, gain: 0.5 },
    lightning: { filter: 'bandpass', freq: 2600, sweepTo: 700, q: 1.2, attack: 0.001, decay: 0.16, gain: 0.8 }, gale: { filter: 'bandpass', freq: 380, sweepTo: 1300, q: 1.3, attack: 0.1, decay: 0.36, gain: 0.9 }, steel: { filter: 'bandpass', freq: 1500, sweepTo: 900, q: 3, attack: 0.001, decay: 0.2, gain: 0.5 } }[element];
  if (under) layers.push({ type: 'noise', ...under, gain: under.gain * k });
  if (element === 'steel') layers.push({ type: 'ring', at: 0.01, partials: [{ freq: 311, gain: 0.3, decay: 1.4 }, { freq: 311 * 2.76, gain: 0.16, decay: 0.9 }, { freq: 311 * 5.4, gain: 0.08, decay: 0.5 }] });
  return { layers, reverb: 0.4, hall: 0.2 };
}
/** Fists closed and his feet set: plate shifting, and a low breath of air. */
export function pieceStanceRecipe(rand = Math.random) {
  return { layers: [
    { type: 'noise', filter: 'lowpass', freq: 240, q: 0.8, attack: 0.004, decay: 0.2, gain: 1.1 },
    { type: 'tone', wave: 'triangle', freq: 92 * about(rand, 0.05), slideTo: 58, attack: 0.002, decay: 0.2, gain: 0.5 },
    { type: 'noise', filter: 'bandpass', freq: 1900 * about(rand, 0.06), q: 2.2, attack: 0.001, decay: 0.06, gain: 0.35, at: 0.02 },
    { type: 'noise', filter: 'bandpass', freq: 1300, q: 1.8, attack: 0.001, decay: 0.08, gain: 0.3, at: 0.13 },
  ], reverb: 0.18 };
}
/** The next one gathered in two fists (or between two hands, off the ground), over `seconds`. */
export function pieceGatherRecipe(rand = Math.random, { seconds = 0.3 } = {}) {
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 300, sweepTo: 1700 * about(rand, 0.06), q: 1, attack: seconds * 0.9, decay: seconds * 0.1, gain: 0.6 },
    { type: 'tone', wave: 'triangle', freq: 84, slideTo: 210, attack: seconds * 0.9, decay: seconds * 0.1, gain: 0.2 },
  ], reverb: 0.1 };
}
