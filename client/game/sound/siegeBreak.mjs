/**
 * Siege machines coming apart: what each is made of, giving way. A part failing ('part'), the whole machine going
 * ('wreck'), and one shot down reaching the ground ('ground').
 *
 * Every wreck keeps time with its own collapse as it is drawn (the moments are read off the authored clips): the
 * Bi-Bye-llista folds within .6 s; the SO-FIST groans on its axles for a second before it drops; Medescision's tanks
 * come off at 1.05 and its harpoon at 1.6; the Fight and Flight is down in .3 of whatever it met.
 */
import { ring } from './soundRecipes.mjs';

const around = (rand, v, by = .12) => v * (1 + (rand() * 2 - 1) * by);

function materials(rand) {
  const noise = (freq, decay, gain, at = 0, more = {}) => ({ type: 'noise', filter: 'bandpass', q: .8, attack: .002, freq: around(rand, freq), decay, gain, at, ...more });
  const thud = (freq, decay, gain, at = 0) => ({ type: 'tone', wave: 'sine', freq: around(rand, freq, .06), slideTo: Math.max(26, freq * .45), attack: .003, decay, gain, at });
  const iron = (freq, decay, gain, at = 0, partials = 4) => ({ ...ring(rand, around(rand, freq, .05), { decay, gain, partials }), at });
  return {
    noise, thud, iron,
    // a beam parting: its fibres go in a quick ragged run, then the whole of it at once
    crack(at, gain = .6, freq = 1500) {
      const layers = [];
      let t = at;
      for (let i = 0; i < 4; i++) { layers.push(noise(freq * (1.5 - i * .16), .018, gain * (.28 + i * .13), t, { q: 1.3 })); t += (.026 - i * .005) * (.7 + rand() * .6); }
      layers.push(noise(freq, .07, gain, t, { sweepTo: freq * .42 }), noise(freq * .26, .16, gain * .8, t + .004), thud(freq * .085, .2, gain * .75, t));
      return layers;
    },
    // timber under a load it cannot hold: it sticks and slips, faster and faster
    groan(at, span, gain = .2, freq = 420) {
      const layers = [];
      for (let t = 0, step = span * .17; t < span; t += step, step = Math.max(.022, step * .82)) {
        layers.push(noise(freq * (1 + t / span * .5), .045, gain * (.45 + .55 * t / span), at + t, { q: 7, attack: .004 }));
      }
      return layers.slice(0, 14);
    },
    // boards and beams landing on one another, no two alike, and dying away
    tumble(at, span, count, gain = .4) {
      return Array.from({ length: count }, (_, i) => {
        const f = i / count, when = at + span * (f ** 1.25) + rand() * span * .06, hard = gain * 1.5 * (1 - f * .55) * (.75 + rand() * .5);
        return [noise(480 + rand() * 720, .05 + rand() * .05, hard, when, { q: 2.2 }), ...(i % 2 ? [] : [thud(105 + rand() * 70, .11, hard * .9, when)])];
      }).flat();
    },
    // links running out over an edge
    chain: (at, span, count, gain = .14) => Array.from({ length: count }, (_, i) => noise(2900 + rand() * 2200, .022, gain * (.6 + rand() * .5) * (1 - .4 * i / count), at + span * i / count + rand() * .012, { q: 2.6 })),
    // a loose wheel going round on its rim, quicker and lower until it lies flat
    wheel(at, gain = .24) {
      const layers = [];
      for (let t = 0, step = .17, i = 0; i < 9; i++, t += step, step *= .8) layers.push(noise(640 + (i % 2) * 150, .04, gain * (1 - i * .07), at + t, { q: 3 }));
      return layers;
    },
    // canvas going along the weave
    tear: (at, span, gain = .22) => [noise(1700, span * .55, gain, at, { attack: span * .4, sweepTo: 4200, q: 1.1 }),
      ...Array.from({ length: 7 }, (_, i) => noise(2300 + i * 260, .02, gain * .8, at + span * i / 7 + rand() * .01, { q: 1.6 }))],
    steam: (at, hold, decay, gain = .3) => [noise(3000, decay, gain, at, { hold, sweepTo: 1300, q: .9 }), noise(5600, decay * .6, gain * .4, at, { filter: 'highpass', hold: hold * .7 })],
    glass: (at, gain = .16) => [noise(6200, .05, gain, at, { filter: 'highpass' }), ...[0, .03, .075, .14].map((d, i) => iron(2300 + rand() * 1700, .13, gain * (.55 - i * .1), at + d, 2))],
  };
}

const PARTS = {
  'bi-bye-llista': (m, part) => /Wheel/i.test(part)
    ? [...m.crack(0, .5, 1300), m.iron(310, .34, .13, .02), ...m.wheel(.16)]
    : [...m.crack(0, .42, 1700), m.iron(246, .55, .2, .012, 5), m.noise(2100, .2, .2, .03, { sweepTo: 700, q: 3 }), m.thud(88, .24, .45, .1)],
  'so-fist-ication': (m, part) => /Fist/i.test(part)
    ? [m.noise(1900, .08, .5, 0), m.iron(118, 1.1, .34, .004, 5), m.thud(60, .42, .75, .004), ...m.steam(.04, .12, .4, .3), ...m.chain(.22, .5, 9, .16), m.iron(92, .9, .24, .52, 5), m.thud(52, .4, .8, .52)]
    : /Wheel/i.test(part) ? [...m.crack(0, .55, 1100), m.iron(205, .5, .17, .02), ...m.wheel(.18, .28)]
      : [...m.crack(0, .4, 1500), ...m.steam(.02, .3, .55, .36), m.noise(1300, .3, .22, .03, { sweepTo: 420, q: 5 }), m.iron(262, .4, .14, .08)],
  'fight-and-flight': (m, part) => /rotor/i.test(part)
    // the blades strike the frame as they go, further apart and lower as the shaft runs down
    ? [...m.crack(0, .5, 1900), ...[0, .09, .2, .34, .52].flatMap((at, i) => [m.noise(900 - i * 110, .07, .4 - i * .055, .05 + at, { q: 1.4 }), m.thud(122 - i * 10, .1, .4 - i * .06, .05 + at)]), m.iron(540, .5, .13, .06), ...m.tumble(.6, .4, 4, .2)]
    : [...m.crack(0, .5, 1900), ...m.tear(.05, .24, .2), ...m.tumble(.26, .4, 4, .3)],
};

const WRECKS = {
  'bi-bye-llista': (m) => [
    // the great string first: it cracks like a whip and the bow's limbs slap home
    m.noise(3400, .035, .5, 0, { filter: 'highpass' }), { type: 'tone', wave: 'triangle', freq: 640, slideTo: 74, attack: .002, decay: .2, gain: .34, at: .004 },
    ...m.crack(.03, .72, 1250), m.thud(54, .6, .85, .16), m.noise(300, .5, .5, .16, { q: .6 }), ...m.crack(.3, .5, 1600),
    ...m.tumble(.4, .75, 9, .42), ...m.chain(.46, .5, 8, .12), m.iron(172, .7, .14, .42), ...m.wheel(.86, .2)],
  'so-fist-ication': (m, { fist }) => [
    // the boiler goes, the frame takes the load for a second, and then all of it comes down
    m.noise(900, .12, .6, 0), m.thud(66, .4, .6, 0), ...m.steam(.03, .55, .85, .32), ...m.crack(.1, .42, 1300), ...m.groan(.3, .88, 1.25, 300),
    ...m.crack(1.16, .7, 1000), m.thud(44, .85, 1, 1.28), m.noise(240, .6, .62, 1.28, { q: .55 }),
    ...(fist ? [m.iron(74, 1.7, .36, 1.34, 5), m.thud(38, .7, .8, 1.36)] : []), ...m.tumble(1.4, .8, 8, .42), ...m.chain(1.45, .6, 8, .13)],
  'fight-and-flight': (m, { airborne }) => airborne
    // hit in the air: it breaks up there, and is heard again when it lands
    ? [...m.crack(0, .7, 1900), ...m.crack(.12, .45, 2300), ...m.tear(.08, .42, .28), ...[.2, .33, .5].flatMap((at, i) => [m.noise(780 - i * 120, .1, .32 - i * .06, at, { q: 1.2 })]), m.iron(430, .5, .12, .1)]
    : [...m.crack(0, .7, 1800), m.thud(62, .5, .75, .05), ...m.tear(.06, .3, .26), ...m.crack(.17, .5, 2200), ...m.tumble(.28, .8, 9, .4), m.iron(386, .5, .12, .3), ...m.wheel(.7, .15)],
  medescision: (m) => [
    ...m.crack(0, .7, 1400), m.thud(58, .5, .8, .04), ...m.glass(.1, .2), m.noise(330, .4, .5, .05, { q: .6 }), ...m.crack(.24, .42, 1800), ...m.glass(.42, .15), ...m.tumble(.34, .6, 6, .36),
    m.iron(196, .9, .24, 1.05, 5), m.thud(70, .3, .6, 1.05), ...m.glass(1.09, .14), m.iron(262, .6, .2, 1.13), m.thud(80, .3, .6, 1.6), m.iron(338, .6, .2, 1.61), ...m.chain(1.64, .35, 5, .12)],
  // (its own burst tank sounds in dragOonSoundRecipes.mjs; this is the carriage after it)
  'drag-oon': (m) => [...m.crack(.1, .5, 1300), ...m.tumble(.34, .9, 9, .38), ...m.chain(.5, .5, 6, .1), ...m.wheel(.9, .18)],
};

const GROUND = (m) => [...m.crack(0, .75, 1200), m.thud(46, .7, 1, 0), m.noise(260, .5, .7, 0, { q: .55 }), ...m.crack(.13, .5, 1900), ...m.tumble(.2, .9, 10, .45), m.iron(352, .5, .13, .16), ...m.wheel(.62, .18)];

/** stage: 'part' | 'wreck' | 'ground'. part: the component's name. fist: the SO-FIST still had it. airborne: shot down. */
export function siegeBreakRecipe(machine, stage, rand = Math.random, { part = '', fist = true, airborne = false } = {}) {
  const m = materials(rand);
  const layers = stage === 'ground' ? GROUND(m) : stage === 'part' ? (PARTS[machine] ?? PARTS['bi-bye-llista'])(m, part) : (WRECKS[machine] ?? WRECKS['bi-bye-llista'])(m, { fist, airborne });
  return { tag: `siege-${stage}`, layers, reverb: stage === 'part' ? .2 : .36 };
}

/** What an event breaks, if anything: { machine, stage, id, part }. */
export function siegeBreakOf(event) {
  const id = event.machineId ?? event.ballistaId;
  switch (event.type) {
    case 'bibyeComponentFailed': return { machine: 'bi-bye-llista', stage: 'part', id, part: event.componentId ?? '' };
    case 'bibyeDestroyed': return { machine: 'bi-bye-llista', stage: 'wreck', id };
    case 'soFistComponentDestroyed': return { machine: 'so-fist-ication', stage: 'part', id, part: event.componentId ?? '' };
    // (its wheels and its drive say it only in the blow that finished them)
    case 'soFistDamaged': return event.health === 0 && !['hull', 'Fist'].includes(event.componentId) ? { machine: 'so-fist-ication', stage: 'part', id, part: event.componentId ?? '' } : null;
    case 'soFistDestroyed': return { machine: 'so-fist-ication', stage: 'wreck', id };
    case 'fightFlightRotorDestroyed': return { machine: 'fight-and-flight', stage: 'part', id, part: 'rotor' };
    case 'fightFlightBraceDestroyed': return { machine: 'fight-and-flight', stage: 'part', id, part: 'brace' };
    case 'fightFlightDestroyed': return { machine: 'fight-and-flight', stage: 'wreck', id };
    case 'siegeWreckGroundImpact': return { machine: 'fight-and-flight', stage: 'ground', id };
    case 'dragOonDestroyed': return { machine: 'drag-oon', stage: 'wreck', id };
    case 'medescision': return event.kind === 'wrecked' ? { machine: 'medescision', stage: 'wreck', id } : null;
    default: return null;
  }
}
