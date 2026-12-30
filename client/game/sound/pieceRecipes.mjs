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
/** All five going off together: their bells as one chord, the steel under them, and the air thrown out. */
export function pieceBurstRecipe(rand = Math.random) {
  return { layers: [
    { type: 'tone', wave: 'sine', freq: 118 * about(rand, 0.03), slideTo: 38, attack: 0.002, decay: 0.6, gain: 1.1 },
    { type: 'noise', filter: 'lowpass', freq: 2600, sweepTo: 180, q: 0.7, attack: 0.002, decay: 0.55, gain: 0.95 },
    { type: 'noise', filter: 'bandpass', freq: 700, sweepTo: 2800, q: 0.9, attack: 0.03, decay: 0.4, gain: 0.35 },
    ...STEPS.map((f, i) => ({ type: 'ring', at: i * 0.012, partials: [{ freq: f, gain: 0.17, decay: 1.5 }, { freq: f * 2.003, gain: 0.08, decay: 0.8 }] })),
    { type: 'ring', at: 0.01, partials: [{ freq: 196, gain: 0.3, decay: 1.5 }, { freq: 196 * 2.76, gain: 0.14, decay: 0.9 }] },
  ], reverb: 0.45, hall: 0.3 };
}
/** A plated boot at full run, each a little harder than the last. */
export function pieceStepRecipe(rand = Math.random, { step = 0 } = {}) {
  const k = 0.75 + Math.min(4, step) * 0.09;
  return { layers: [
    { type: 'tone', wave: 'triangle', freq: 104 * about(rand, 0.06), slideTo: 52, attack: 0.001, decay: 0.12, gain: 0.8 * k },
    { type: 'noise', filter: 'lowpass', freq: 700, q: 0.7, attack: 0.001, decay: 0.09, gain: 0.8 * k },
    { type: 'noise', filter: 'bandpass', freq: 2300 * about(rand, 0.08), q: 2, attack: 0.001, decay: 0.05, gain: 0.3 * k, at: 0.012 },
  ], reverb: 0.16 };
}
/** Letters of stone gone through: one crack, and what is left of them coming down. */
export function pieceShatterRecipe(rand = Math.random) {
  return { layers: [
    { type: 'noise', filter: 'highpass', freq: 1700, q: 0.6, attack: 0.0005, decay: 0.09, gain: 0.9 },
    { type: 'noise', filter: 'lowpass', freq: 900, sweepTo: 160, q: 0.8, attack: 0.001, decay: 0.42, gain: 1 },
    { type: 'tone', wave: 'triangle', freq: 150, slideTo: 48, attack: 0.001, decay: 0.24, gain: 0.7 },
    ...Array.from({ length: 9 }, (_, i) => ({ type: 'noise', filter: 'bandpass', freq: 900 + rand() * 2600, q: 3.5, attack: 0.0005, decay: 0.03 + rand() * 0.05, gain: 0.42 * (1 - i / 12), at: 0.05 + i * 0.055 + rand() * 0.03 })),
  ], reverb: 0.25 };
}

// (what each limb is as it goes through the air, and as it lands)
const SWUNG = { fire: [420, 1900, 0.8], frost: [2600, 5200, 1.6], lightning: [900, 3600, 1.4], gale: [260, 1250, 1.1], steel: [180, 620, 0.9] };
const LANDED = { fire: { filter: 'lowpass', freq: 1500, sweepTo: 320, q: 0.7, attack: 0.002, decay: 0.3, gain: 0.75 }, frost: { filter: 'bandpass', freq: 5200, sweepTo: 2200, q: 2.6, attack: 0.0005, decay: 0.2, gain: 0.6 },
  lightning: { filter: 'bandpass', freq: 3200, sweepTo: 600, q: 1, attack: 0.0005, decay: 0.14, gain: 0.85 }, gale: { filter: 'bandpass', freq: 900, sweepTo: 240, q: 0.9, attack: 0.012, decay: 0.38, gain: 0.95 }, steel: { filter: 'bandpass', freq: 1500, q: 1.6, attack: 0.0005, decay: 0.12, gain: 0.5 } };
/** A limb of it thrown, over `seconds`. */
export function pieceLimbRecipe(rand = Math.random, { element = 'fire', seconds = 0.16, round = false } = {}) {
  const [from, to, q] = SWUNG[element] ?? SWUNG.fire, up = seconds * 0.75;
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: from * about(rand, 0.06), sweepTo: to, q, attack: up, decay: round ? 0.2 : 0.1, gain: 0.7 },
    { type: 'noise', filter: 'lowpass', freq: 340, q: 0.7, attack: up, decay: 0.08, gain: 0.45 },
  ], reverb: 0.1 };
}
/** ...and landing: a gauntlet or a boot into plate, and what is in it. */
export function pieceLimbHitRecipe(rand = Math.random, { element = 'fire', full = true, guarded = false } = {}) {
  const k = (full ? 1 : 0.75) * (guarded ? 0.7 : 1), layers = [
    { type: 'tone', wave: 'triangle', freq: 128 * about(rand, 0.06), slideTo: 46, attack: 0.001, decay: 0.16, gain: 0.95 * k },
    { type: 'noise', filter: 'lowpass', freq: 1100, sweepTo: 260, q: 0.8, attack: 0.0005, decay: 0.09, gain: 0.95 * k },
    { type: 'noise', ...LANDED[element], gain: LANDED[element].gain * k },
  ];
  if (guarded || element === 'steel') layers.push({ type: 'ring', partials: [{ freq: 410 * about(rand, 0.04), gain: 0.26, decay: 0.5 }, { freq: 1130, gain: 0.13, decay: 0.3 }, { freq: 2210, gain: 0.07, decay: 0.16 }] });
  return { layers, reverb: 0.2 };
}
/** Endhance: a full measure of Prowess drawn in and shut away, and the note it keeps. */
export function endhancedRecipe(rand = Math.random) {
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 2400, sweepTo: 420, q: 1.3, attack: 0.3, decay: 0.12, gain: 0.55 },
    { type: 'tone', wave: 'triangle', freq: 220, slideTo: 110, attack: 0.3, decay: 0.14, gain: 0.3 },
    { type: 'noise', filter: 'lowpass', freq: 420, q: 0.8, attack: 0.001, decay: 0.16, gain: 1, at: 0.36 },
    { type: 'ring', at: 0.36, partials: [{ freq: 293.66 * about(rand, 0.003), gain: 0.34, decay: 1.7 }, { freq: 440, gain: 0.22, decay: 1.4 }, { freq: 880.6, gain: 0.1, decay: 0.8 }] },
  ], reverb: 0.4, hall: 0.2 };
}
