import { woodThunkRecipe } from './soundRecipes.mjs';
import { gateRecipe } from './atmosphereRecipes.mjs';
import { SINKING_FIELD, TREAD_MILL } from '../../../shared/worlds/greenerOpening.mjs';

// What the opening's ground sounds like (client/tutorial/openingGround.mjs moves it): the field going down, the tread
// mill's planks under whoever runs on it and the pawl that holds what has been wound, and the clunk when it is done.

const jitter = (rand, share) => 1 + (rand() * 2 - 1) * share;
// (a knock every so many metres of tread gone by, a click of the pawl every so much of the gate's rise)
const PLANK_M = 1.55, CLICK = 1 / 26, GROAN_M = 0.3;

/** A plank of the wheel taking a foot and dropping into its place, the axle complaining now and then. */
export function treadRecipe(rand = Math.random, { pace = 11 } = {}) {
  const hard = Math.min(1, pace / 11);
  return {
    layers: [
      { type: 'tone', wave: 'triangle', freq: 128 * jitter(rand, 0.12), slideTo: 74, attack: 0.002, decay: 0.11, gain: 0.5 * hard },
      { type: 'noise', filter: 'bandpass', freq: 820 * jitter(rand, 0.2), q: 1.1, attack: 0.001, decay: 0.045, gain: 0.42 * hard },
      { type: 'noise', filter: 'lowpass', freq: 260, q: 0.7, attack: 0.01, decay: 0.16, gain: 0.34 },
      ...(rand() < 0.4 ? [{ type: 'tone', wave: 'sawtooth', freq: 310 * jitter(rand, 0.25), slideTo: 235, attack: 0.03, decay: 0.16, gain: 0.035 }] : []),
    ],
    reverb: 0.12,
  };
}

/** The pawl dropping into the next tooth. */
export function pawlRecipe(rand = Math.random) {
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 2500 * jitter(rand, 0.12), q: 2, attack: 0.001, decay: 0.02, gain: 0.3 },
    { type: 'tone', wave: 'triangle', freq: 420 * jitter(rand, 0.06), slideTo: 300, attack: 0.001, decay: 0.05, gain: 0.22 },
  ], reverb: 0.18 };
}

/** Earth giving, slowly: a low shudder and roots letting go. */
export function sinkingRecipe(rand = Math.random) {
  return { layers: [
    { type: 'tone', wave: 'sine', freq: 52 * jitter(rand, 0.1), slideTo: 39, attack: 0.09, decay: 0.42, gain: 0.5 },
    { type: 'noise', filter: 'lowpass', freq: 240 * jitter(rand, 0.2), q: 0.6, attack: 0.07, decay: 0.4, gain: 0.5 },
    { type: 'noise', filter: 'bandpass', freq: 1500 * jitter(rand, 0.3), q: 0.7, at: 0.05 + rand() * 0.1, attack: 0.02, decay: 0.12, gain: 0.07 },
  ], reverb: 0.1 };
}

/** The wheel stopping dead: all of its timber at once. */
export function wheelStopRecipe(rand = Math.random) {
  const thunk = woodThunkRecipe(rand);
  return { ...thunk, layers: [...thunk.layers,
    { type: 'tone', wave: 'sine', freq: 78, slideTo: 34, attack: 0.002, decay: 0.5, gain: 0.95 },
    { type: 'noise', filter: 'lowpass', freq: 380, q: 0.7, attack: 0.002, decay: 0.28, gain: 0.7 },
  ], reverb: 0.35 };
}

const passed = (before, now, every) => Math.floor(now / every) > Math.floor(before / every);

/** What is to be heard between one snapshot's opening and the next: [{ recipe, at, gain }]. Pure but for the dice. */
export function openingSounds(before, now, rand = Math.random) {
  if (!before || !now) return [];
  const out = [], wheel = { x: 0, y: TREAD_MILL.crown, z: TREAD_MILL.centerZ }, gate = { x: 0, y: 2, z: TREAD_MILL.gateZ };
  if (now.sunk > before.sunk && passed(before.sunk - 0.02, now.sunk - 0.02, GROAN_M)) out.push({ recipe: sinkingRecipe(rand), at: { x: 0, y: -now.sunk, z: (SINKING_FIELD.slopeZ + SINKING_FIELD.maxZ) / 2 }, gain: 0.9 });
  if (now.turned > before.turned && passed(before.turned, now.turned, PLANK_M)) out.push({ recipe: treadRecipe(rand, { pace: now.pace }), at: wheel, gain: 0.7 });
  if (now.shut && now.wound > before.wound && passed(before.wound, now.wound, CLICK)) out.push({ recipe: pawlRecipe(rand), at: gate, gain: 0.55 });
  if (before.shut && !now.shut) out.push({ recipe: wheelStopRecipe(rand), at: wheel, gain: 1 }, { recipe: gateRecipe(rand), at: gate, gain: 0.6 });
  return out;
}
