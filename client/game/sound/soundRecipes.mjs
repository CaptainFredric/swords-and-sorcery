// Recipes for the synthesized combat sounds. Pure data (no Web Audio), so the shape of each sound can be tested:
// every call varies a little (pitch, partial balance, decay) so repeated hits never sound machine-identical.
//
// A recipe is a list of layers the SoundEngine plays at once:
//   noise:  filtered noise burst   { type: 'noise', filter, freq, q, sweepTo?, attack, decay, gain }
//   tone:   pitched oscillator     { type: 'tone', wave, freq, slideTo?, attack, decay, gain }
//   ring:   metallic partials      { type: 'ring', partials: [{ freq, gain, decay, attack? }] }
// any layer may start late by `at` seconds; plus `reverb` (0..1 send to the courtyard) and `hall` (to the long hall).

export function jitter(rand, amount) {
  return 1 + (rand() - 0.5) * 2 * amount;
}

// inharmonic ratios of a struck steel plate (a bell-ish, clangy spectrum)
const PLATE = Object.freeze([1, 1.47, 2.09, 2.76, 3.93, 5.4]);

export function ring(rand, base, { decay = 0.45, gain = 0.2, partials = PLATE.length, bright = 1 } = {}) {
  return {
    type: 'ring',
    partials: PLATE.slice(0, partials).map((ratio, i) => ({
      freq: base * ratio * jitter(rand, 0.012),
      gain: gain * Math.pow(0.72, i) * (i > 2 ? bright : 1) * jitter(rand, 0.15),
      decay: decay * Math.pow(0.78, i) * jitter(rand, 0.12),
    })),
  };
}

/**
 * A sword landing on an armoured body. strike: combo index (0, 1, 2 = the heavy third strike); kill: the blow slew.
 */
export function swordHitRecipe(rand = Math.random, { strike = 0, kill = false, quality = 1, impact = 0, quick = false } = {}) {
  const heavy = strike >= 2 && !quick || kill;
  const base = (heavy ? 430 : 560 - strike * 50) * jitter(rand, 0.06);
  const q = Math.max(0, Math.min(1, Number.isFinite(quality) ? quality : 1));
  const crash = Math.max(0, Math.min(1, Number(impact) || 0));
  // a clean cut bites; a glancing one skates across the plate with a scrape and less of a thump
  const bite = (0.35 + 0.65 * q) * (quick ? 0.7 : 1);
  const layers = [
    // the crack of contact
    { type: 'noise', filter: 'highpass', freq: 2600 * jitter(rand, 0.1), q: 0.7, attack: 0.001, decay: 0.035, gain: 0.55 * (0.6 + 0.4 * q) },
    // plate and mail crunching under the edge
    { type: 'noise', filter: 'bandpass', freq: 1100 * jitter(rand, 0.15), q: 1.3, sweepTo: 520, attack: 0.002, decay: 0.11, gain: 0.5 * bite },
    // the weight of the body behind the armour (heavier when the two crashed together)
    { type: 'tone', wave: 'sine', freq: 150 * jitter(rand, 0.08), slideTo: 52, attack: 0.002, decay: heavy ? 0.2 : 0.12, gain: (heavy ? 0.9 : 0.7) * bite * (1 + 0.35 * crash) },
    // steel ringing out
    ring(rand, base, { decay: heavy ? 0.6 : 0.38, gain: heavy ? 0.2 : 0.16, bright: 0.8 }),
  ];
  if (q < 0.6) {
    // the edge sliding off: a bright scrape that falls away (a genuinely glancing blow, the low end of the range)
    layers.push({ type: 'noise', filter: 'bandpass', freq: 3400 * jitter(rand, 0.1), q: 2.2, sweepTo: 1800, attack: 0.004, decay: 0.09 + 0.08 * (1 - q), gain: 0.28 * (1 - q) + 0.08 });
  }
  if (crash > 0.3) layers.push({ type: 'noise', filter: 'lowpass', freq: 260, q: 0.6, attack: 0.002, decay: 0.12, gain: 0.35 * crash });
  if (heavy) layers.push({ type: 'tone', wave: 'sine', freq: 72, slideTo: 38, attack: 0.004, decay: 0.32, gain: 0.8 });
  if (kill) {
    // a low toll under the killing blow
    layers.push(ring(rand, 196 * jitter(rand, 0.02), { decay: 1.7, gain: 0.16, partials: 5, bright: 0.6 }));
    layers.push({ type: 'noise', filter: 'lowpass', freq: 420, q: 0.5, attack: 0.003, decay: 0.45, gain: 0.45 });
  }
  return { layers, reverb: kill ? 0.5 : heavy ? 0.32 : 0.22 };
}

/**
 * A blow taken on a raised guard: the edges meet with a sharp TING, slide a finger's width with a scrape, and the
 * braced arm behind the guard takes the weight (a short clank and a thump under the ring); then it rings off the
 * courtyard walls. Each block meets the blade at a slightly different point, so no two ring quite alike. `heavy`: two
 * full swings meeting (the menu round's big exchanges); a guard that breaks has its own sound (guardBreakRecipe).
 */
export function blockRecipe(rand = Math.random, { heavy = false } = {}) {
  const base = (heavy ? 420 : [760, 840, 920][Math.floor(rand() * 3)]) * jitter(rand, 0.06);
  const echo = 0.11 + rand() * 0.03;
  const layers = [
    // the edges meet: a hard, very short click with a glint above it
    { type: 'noise', filter: 'highpass', freq: 4800 * jitter(rand, 0.1), q: 0.9, attack: 0.0005, decay: 0.012, gain: 0.62 },
    { type: 'ring', partials: [{ freq: 5600 * jitter(rand, 0.05), gain: 0.08, decay: 0.05 }, { freq: 7300 * jitter(rand, 0.05), gain: 0.05, decay: 0.03 }] },
    // the TING
    ring(rand, base, { decay: heavy ? 0.75 : 0.62, gain: 0.28, bright: 1.35 }),
    // the edges slide along each other
    { type: 'noise', filter: 'bandpass', freq: 3400 * jitter(rand, 0.1), q: 3.2, sweepTo: 1700, attack: 0.004, decay: 0.075, gain: 0.24, at: 0.006 },
    // the weight of the blow stopped by a braced arm: the blades' own clank, and a thump behind them
    ring(rand, base * 0.41, { decay: 0.2, gain: 0.14, partials: 3, bright: 0.7 }),
    { type: 'tone', wave: 'triangle', freq: 260, slideTo: 130, attack: 0.001, decay: 0.06, gain: 0.3 },
    { type: 'tone', wave: 'sine', freq: 150 * jitter(rand, 0.06), slideTo: 62, attack: 0.002, decay: 0.12, gain: 0.35 },
    // and back off the walls, softer
    { ...ring(rand, base, { decay: 0.35, gain: 0.07, partials: 4, bright: 1.1 }), at: echo },
  ];
  if (heavy) layers.push({ type: 'noise', filter: 'lowpass', freq: 600, q: 0.6, attack: 0.002, decay: 0.3, gain: 0.55 });
  return { layers, reverb: heavy ? 0.5 : 0.42, hall: 0.18 };
}

/**
 * A guard broken: PER-CUNK. A bright crack as the blow lands; then, a beat later, the guard caves (a low clang of
 * plate driven into plate, a crunch and a thud as the arm gives way); then a rattle of mail and buckles as he
 * staggers, and the courtyard throws it all back.
 */
export function guardBreakRecipe(rand = Math.random) {
  const give = 0.03 + rand() * 0.012;
  const low = 185 * jitter(rand, 0.05);
  const layers = [
    // PER: the blow lands on the guard
    { type: 'noise', filter: 'highpass', freq: 3000 * jitter(rand, 0.1), q: 0.8, attack: 0.0006, decay: 0.022, gain: 0.65 },
    ring(rand, 540 * jitter(rand, 0.05), { decay: 0.32, gain: 0.2, bright: 1.25 }),
    // CUNK: the guard caves in
    { ...ring(rand, low, { decay: 1.15, gain: 0.28, partials: 6, bright: 0.95 }), at: give },
    { type: 'noise', filter: 'bandpass', freq: 1050 * jitter(rand, 0.1), q: 1.4, sweepTo: 260, attack: 0.003, decay: 0.24, gain: 0.72, at: give },
    { type: 'tone', wave: 'triangle', freq: 190, slideTo: 88, attack: 0.002, decay: 0.11, gain: 0.34, at: give },
    { type: 'tone', wave: 'sine', freq: 96 * jitter(rand, 0.05), slideTo: 40, attack: 0.003, decay: 0.3, gain: 0.66, at: give },
    { type: 'noise', filter: 'lowpass', freq: 520, q: 0.6, attack: 0.004, decay: 0.34, gain: 0.4, at: give },
  ];
  // the rattle of mail and buckles
  for (let i = 0; i < 3; i += 1) {
    const fade = 1 - i * 0.2;
    layers.push({
      type: 'ring',
      at: give + 0.09 + i * (0.055 + rand() * 0.04),
      partials: [
        { freq: 2300 + rand() * 1600, gain: 0.045 * fade, decay: 0.06 + rand() * 0.04 },
        { freq: 3600 + rand() * 1800, gain: 0.03 * fade, decay: 0.04 + rand() * 0.03 },
      ],
    });
  }
  return { layers, reverb: 0.55, hall: 0.24 };
}

/**
 * A sword drawn from its scabbard, for the moment a fight is joined: steel hissing along the throat of the sheath,
 * quicker as it comes, then the point clears it and the blade sings.
 */
export function unsheatheRecipe(rand = Math.random) {
  const clear = 0.36 + rand() * 0.05;
  const base = 1480 * jitter(rand, 0.04);
  return {
    layers: [
      // the draw: steel on the scabbard's throat, rising as the blade speeds up
      { type: 'noise', filter: 'bandpass', freq: 1900 * jitter(rand, 0.08), q: 2.2, sweepTo: 6200, attack: clear * 0.85, decay: 0.12, gain: 0.34 },
      { type: 'noise', filter: 'highpass', freq: 5200, q: 0.8, attack: clear * 0.9, decay: 0.08, gain: 0.12 },
      // the leather and wood of the sheath, low beneath it
      { type: 'noise', filter: 'lowpass', freq: 520, q: 0.7, attack: 0.05, decay: clear * 0.7, gain: 0.16 },
      // the point clears: a click, then the SHING
      { type: 'noise', filter: 'highpass', freq: 3800, q: 0.9, attack: 0.0008, decay: 0.02, gain: 0.4, at: clear },
      { ...ring(rand, base, { decay: 1.3, gain: 0.16, bright: 1.3 }), at: clear },
      { type: 'tone', wave: 'sine', freq: base * 2.02, slideTo: base * 2.06, attack: 0.004, decay: 0.9, gain: 0.05, at: clear },
    ],
    reverb: 0.4,
    hall: 0.15,
  };
}

/**
 * A clean parry: the blow caught dead on the guard's edge. A hard, bright catch (two edges striking square), the blades
 * binding for an instant (a short grinding scrape as one pushes the other aside), and then the guard's steel left
 * singing high over it, a clean ring with no thump of a braced arm under it (nothing gave way: that is a block's).
 */
export function parryRecipe(rand = Math.random) {
  const sing = 1240 * jitter(rand, 0.03);
  return {
    layers: [
      // the catch
      { type: 'noise', filter: 'highpass', freq: 5200 * jitter(rand, 0.08), q: 1, attack: 0.0004, decay: 0.014, gain: 0.7 },
      { type: 'ring', partials: [{ freq: 6400 * jitter(rand, 0.04), gain: 0.1, decay: 0.07 }, { freq: 8100 * jitter(rand, 0.04), gain: 0.06, decay: 0.05 }] },
      // the bind: edge grinding on edge as the blow is turned aside
      { type: 'noise', filter: 'bandpass', freq: 2600 * jitter(rand, 0.1), q: 4.5, sweepTo: 4200, attack: 0.003, decay: 0.06, gain: 0.3, at: 0.008 },
      // the guard singing on
      ring(rand, sing, { decay: 1.25, gain: 0.24, bright: 1.35 }),
      { ...ring(rand, sing * 1.5, { decay: 0.7, gain: 0.08, partials: 3, bright: 1.2 }), at: 0.012 },
    ],
    reverb: 0.48,
    hall: 0.16,
  };
}

/**
 * A sword cutting air, as the cut it is (0 the forehand, falling from the high right: its rush falls; 1 the backhand,
 * rising from the low left: its rush rises; 2 the heavy chop: a deeper, wider rush with the weight of both arms behind
 * it). The blade's edge whistles thinly along the top of each.
 */
export function swingRecipe(rand = Math.random, { strike = 0, quick = false } = {}) {
  // (a quick cut: a short, light flick of the same air, with no weight behind it)
  if (quick) {
    const at = 700 * jitter(rand, 0.08), [from, to] = strike === 1 ? [at, at * 4] : [at * 3.4, at * 1.2];
    return { layers: [
      { type: 'noise', filter: 'bandpass', freq: from, q: 1.7, sweepTo: to, attack: 0.03, decay: 0.09, gain: 0.34 },
      { type: 'noise', filter: 'bandpass', freq: from * 2.2, q: 7, sweepTo: to * 2.2, attack: 0.03, decay: 0.05, gain: 0.09, at: 0.01 },
    ], reverb: 0.06 };
  }
  const heavy = strike === 2;
  const low = (heavy ? 300 : 460) * jitter(rand, 0.08);
  const [from, to] = strike === 1 ? [low, low * 4.6] : strike === 2 ? [low * 2.6, low * 0.9] : [low * 3.6, low * 1.15];
  const layers = [
    // the rush of air past the blade
    { type: 'noise', filter: 'bandpass', freq: from, q: 1.5, sweepTo: to, attack: heavy ? 0.07 : 0.05, decay: heavy ? 0.2 : 0.15, gain: heavy ? 0.55 : 0.42 },
    // the edge's whistle over it
    { type: 'noise', filter: 'bandpass', freq: from * 2.4, q: 7, sweepTo: to * 2.4, attack: 0.05, decay: 0.08, gain: 0.08, at: 0.02 },
  ];
  // (the chop: the arms and the body behind it, a low push of air)
  if (heavy) layers.push({ type: 'noise', filter: 'lowpass', freq: 220, q: 0.7, attack: 0.06, decay: 0.18, gain: 0.32 });
  return { layers, reverb: 0.08 };
}

// Heavy steel struck: a CLANG (never a chord: anything in tune with itself, a fifth, an octave, notes running up, chimes,
// and the playtest heard that as "way too cheery" for a blow). The hard tick of contact, and then many notes at once with none of them in tune with
// another, the low ones each split in two so that they waver and rasp. Struck well under the parry's bright TING
// (parryRecipe) and over in half its time: a blow landing, not one turned aside. (Noise swept down and pushed until it
// broke up was tried for these; it was heard as "a tray or some plastic being crushed". Steel rings.)
const CLANG = Object.freeze([1, 1.41, 1.9, 2.34, 2.76, 3.61, 4.27, 5.4, 6.73, 8.6, 11.2]);
const clang = (rand, base, { at = 0, gain = 0.2, decay = 0.55, partials = CLANG.length } = {}) => [
  { type: 'noise', filter: 'highpass', freq: 2600 * jitter(rand, 0.08), q: 0.7, attack: 0.0004, decay: 0.014, gain: Math.min(1.2, gain * 4), at },
  { type: 'ring', at, partials: CLANG.slice(0, partials).flatMap((ratio, i) => {
    const freq = base * ratio * jitter(rand, 0.012), note = { freq, gain: gain * Math.min(0.8 + i * 0.07, 1.42 - i * 0.09) * jitter(rand, 0.12), decay: decay * ratio ** -0.4 * jitter(rand, 0.1), attack: 0.0008 };
    return i < 2 ? [note, { ...note, freq: freq * 1.031, gain: note.gain * 0.6 }] : [note];
  }) },
];
// ...and coming back off the walls: the same clang again, and again, each time fainter and with less of its edge.
const echoing = (struck, off = [[0.16, 0.42, 7], [0.33, 0.21, 5], [0.51, 0.1, 4]]) => {
  const steel = struck.findLast((layer) => layer.type === 'ring');
  return [...struck, ...off.map(([after, share, notes]) => (
    { ...steel, at: steel.at + after, partials: steel.partials.slice(0, notes).map((note) => ({ ...note, gain: note.gain * share, attack: 0.006 })) }))];
};
// A CRACK: air split, all of it in the first few thousandths of a second and nearly all of it bright; then the rip of it,
// falling away. It has to stand alone to be heard as one: whatever comes with it comes in just behind.
const crack = (rand, at, gain = 1, rip = 0.07) => [
  { type: 'noise', filter: 'highpass', freq: 1500 * jitter(rand, 0.08), q: 0.6, attack: 0.0002, decay: 0.011, gain: 2.9 * gain, at },
  { type: 'noise', filter: 'bandpass', freq: 3300 * jitter(rand, 0.1), q: 0.6, attack: 0.0003, decay: 0.032, gain: 2.2 * gain, at },
  { type: 'noise', filter: 'bandpass', freq: 1250 * jitter(rand, 0.08), q: 0.7, attack: 0.0003, decay: 0.026, gain: 1.75 * gain, at },
  { type: 'noise', filter: 'highpass', freq: 2900, q: 0.6, sweepTo: 1700, attack: 0.002, decay: rip, gain: 0.5 * gain, at: at + 0.004 },
];
// A storm let out of a sword. Close thunder is not one clap but the air giving way in a great many places, each heard as it
// arrives: the flash first, all at once; the weight of it a few thousandths of a second behind; a gap (the steel of a
// blow that lands is heard in it); and then the rest of it, breaking and rolling, each new piece darker than the last
// while none of them slides. Nothing here is a machine's: no saw or square wave, no hum, and above all nothing that
// falls in pitch (a saw swept from 6 kHz to 190 Hz was heard as "too future techno, like the zip sound").
//
// Each piece of it: [filter, from, to, q, at, attack, hold, decay (to -40 dB), loudness], in Hz and ms. The loudness is what is to be
// heard: a narrow, low band of noise has far less in it than a wide, high one, and is made up for it here. (`front`: how loud
// its first thirtieth of a second is, against the rest.)
const storm = (rand, pieces, { level = 0.5, front = level, loose = 0 } = {}) => pieces.map(([filter, freq, sweepTo, q, at, attack, hold, decay, loud]) => {
  const wide = Math.min(1, (filter === 'bandpass' ? 1.57 * freq / q : 1.1 * freq) / 22050), off = at > 5 ? loose : 0;
  const by = off ? jitter(rand, 0.08) : 1;
  return { type: 'noise', filter, freq: freq * by, q: filter === 'bandpass' ? q : 0.5, sweepTo: sweepTo * by, attack: attack / 1000, hold: hold / 1000, decay: decay / 500 * (off ? jitter(rand, 0.18) : 1),
    gain: loud * (at < 30 ? front : level) / Math.sqrt(wide) * (off ? jitter(rand, 0.13) : 1), at: Math.max(0, at / 1000 * (off ? jitter(rand, 0.05) : 1)) };
});
const BP = 'bandpass', LP = 'lowpass';
const STORM = Object.freeze([
  // the flash: KRRRAK, everything over 2 kHz in it gone by the thirtieth millisecond
  [LP, 11000, 11000, 0, 0, 0.15, 0.7, 5, 0.83], [BP, 2850, 2850, 0.65, 0.3, 0.2, 1.8, 12, 1], [BP, 6100, 5600, 0.85, 0.8, 0.2, 0.8, 7, 0.41], [BP, 1450, 1350, 0.75, 1.4, 0.3, 3, 19, 0.79],
  [BP, 3400, 3300, 0.8, 5.7, 0.15, 0.9, 8, 0.46], [BP, 1260, 1260, 0.75, 7.3, 0.2, 0.6, 9, 0.29], [BP, 1850, 1850, 0.65, 10.1, 0.3, 1.6, 13, 0.49], [BP, 4100, 3800, 0.9, 16.8, 0.2, 0.5, 7, 0.25], [BP, 1120, 970, 0.6, 19.5, 0.5, 1.2, 13, 0.36],
  // the CRASH: broad, and as heavy as it is loud
  [LP, 3200, 2500, 0, 2, 0.6, 16, 84, 0.85], [BP, 1900, 1600, 0.6, 3, 0.5, 9, 46, 0.6], [BP, 590, 510, 0.65, 1.5, 0.7, 5, 49, 0.72], [BP, 315, 280, 0.75, 3, 1.5, 8, 92, 0.8], [LP, 235, 185, 0, 5, 2.5, 12, 155, 0.63], [BP, 170, 145, 0.8, 12, 4, 15, 210, 0.49], [BP, 390, 350, 0.75, 23, 2, 4, 76, 0.29],
  // the sky coming down after it: GRRRAK
  [BP, 520, 430, 0.65, 71, 1.1, 4, 73, 0.46], [BP, 1250, 1060, 0.7, 73.8, 0.3, 1, 14, 0.26], [BP, 235, 195, 0.75, 78, 5, 17, 205, 0.62], [BP, 760, 700, 0.65, 79.5, 0.4, 1.5, 20, 0.28], [BP, 1520, 1370, 0.8, 88.1, 0.3, 0.5, 11, 0.16], [LP, 170, 135, 0, 92, 9, 22, 325, 0.53],
  [BP, 880, 720, 0.7, 117, 0.7, 2, 39, 0.28], [BP, 650, 570, 0.75, 130.2, 0.5, 2, 35, 0.22],
  // ...rrrmmm: rolling off, in surges, never evenly
  [BP, 330, 270, 0.85, 156, 3, 11, 180, 0.38], [BP, 830, 710, 0.75, 207, 0.7, 1, 24, 0.12], [LP, 205, 155, 0, 213, 12, 24, 345, 0.46], [BP, 465, 375, 0.75, 274, 2, 5, 91, 0.23], [BP, 510, 450, 0.7, 286, 0.9, 2, 41, 0.11],
  [BP, 185, 145, 0.85, 339, 14, 17, 342, 0.36], [LP, 155, 110, 0, 467, 24, 25, 420, 0.27], [BP, 280, 220, 0.75, 584, 8, 8, 185, 0.16],
]);
// The blade it came out of, shuddering: five notes that belong to no chord, begun together and gone at once, and far
// too quiet to be taken for a blow landing.
const shudder = (rand, notes, { at = 0, gain = 1, decay = 0.09 } = {}) => notes.map((freq, i) => ({ type: 'tone', wave: 'sine', freq: freq * jitter(rand, 0.02), attack: 0.0004, decay: decay * (1 - i * 0.17), gain: 0.115 * (1 - i * 0.19) * gain, at }));
// A whip: it whistles up as the end of it gathers speed, and then the one CRACK of it, and that slapping back.
const whip = (rand, at, { up = 0.12, top = 4600, gain = 1 } = {}) => {
  const over = at + up;
  return [
    { type: 'noise', filter: 'bandpass', freq: 380 * jitter(rand, 0.06), q: 2.6, sweepTo: top, attack: up * 0.86, decay: up * 0.14, gain: 1.9 * gain, at },
    { type: 'noise', filter: 'bandpass', freq: 300, q: 1, sweepTo: 900, attack: up * 0.7, decay: up * 0.6, gain: 0.8 * gain, at },
    ...crack(rand, over, gain, 0.09),
    { type: 'noise', filter: 'bandpass', freq: 2100 * jitter(rand, 0.08), q: 0.9, sweepTo: 900, attack: 0.0005, decay: 0.06, gain: 1.5 * gain, at: over + 0.001 },
    { type: 'tone', wave: 'triangle', freq: 420, slideTo: 130, attack: 0.0006, decay: 0.05, gain: 0.6 * gain, at: over },
    { type: 'noise', filter: 'bandpass', freq: 1700, q: 0.8, attack: 0.001, decay: 0.05, gain: 0.5 * gain, at: over + 0.085 },
  ];
};

/**
 * Spells & Chivalry's strikes through the air (shared/src/combat.mjs kinds): each falls, hard, and has weight under it.
 * The stab: a thunderstorm let out of the sword (storm), whether or not anyone is there to be hit. The elemental slash: the heavy
 * cut, the steel ringing in it, with the spell in hand (`element`, chivalryElements.mjs). The spin: a whip, swung round
 * him and cracked, hit or miss (the clang is the landing's).
 */
/** The storm boom behind Paragone's follow-up strikes (slash and spin): flash and crash without the long rolling tail. */
export function championBoomRecipe(rand = Math.random) {
  return { layers: storm(rand, STORM.slice(0, 20), { front: 1, level: 0.62, loose: 1 }), hall: 0.16 };
}

export function chivalryStrikeRecipe(rand = Math.random, { strike = 'stab', element = 'fire', champion = false, arc = false } = {}) {
  // (a champion's: every one of them comes with the storm; but the flash and the crash of it, not all of its rolling, or
  // the next would be lost in it)
  if (champion && strike === 'spin' && !arc) {
    const rush = (freq, sweepTo, at, attack, decay, gain) => ({
      type: 'noise', filter: 'bandpass', q: 0.72, freq: freq * jitter(rand, 0.04), sweepTo, at, attack, decay, gain,
    });
    return { layers: [rush(185, 85, 0, 0.055, 0.44, 0.92 * 0.6), rush(390, 140, 0.035, 0.08, 0.36, 0.85 * 0.6),
      rush(740, 210, 0.105, 0.035, 0.28, 0.48 * 0.6)], panPath: [[0, -0.76], [0.14, 0.85], [0.32, -0.58], [0.48, 0]], reverb: 0.22 };
  }
  if (champion && strike !== 'stab') {
    const own = chivalryStrikeRecipe(rand, { strike, element });
    return { ...own, layers: [...storm(rand, STORM.slice(0, 20), { front: 1, level: 0.62, loose: 1 }), ...own.layers.map((layer) => (layer.gain ? { ...layer, gain: layer.gain * 0.6 } : layer))], hall: 0.16 };
  }
  if (strike === 'spin') {
    return { layers: [
      ...whip(rand, 0, { up: 0.075, top: 2600, gain: 0.55 }),
      ...whip(rand, 0.075, { up: 0.135 }),
      // the air it drags round after it
      { type: 'noise', filter: 'bandpass', freq: 560 * jitter(rand, 0.06), q: 0.9, sweepTo: 300, attack: 0.05, decay: 0.3, gain: 0.55, at: 0.12 },
    ], reverb: 0.26 };
  }
  if (strike === 'stab') {
    return { layers: [...storm(rand, STORM, { front: 1.15, level: 0.7, loose: 1 }), ...shudder(rand, [438, 731, 1187, 2043, 3269], { at: 0.004 })], reverb: 0.24, hall: 0.2 };
  }
  const cut = swingRecipe(rand, { strike: 2 });
  const spell = {
    fire: [
      { type: 'noise', filter: 'lowpass', freq: 520 * jitter(rand, 0.08), q: 0.8, sweepTo: 1500, attack: 0.03, decay: 0.34, gain: 0.5 },
      { type: 'noise', filter: 'bandpass', freq: 1900 * jitter(rand, 0.1), q: 0.9, sweepTo: 700, attack: 0.02, decay: 0.26, gain: 0.2, at: 0.02 },
    ],
    frost: [
      { type: 'noise', filter: 'highpass', freq: 4200, q: 0.8, sweepTo: 2200, attack: 0.01, decay: 0.26, gain: 0.2 },
      // (ice under load, giving)
      { type: 'noise', filter: 'bandpass', freq: 940 * jitter(rand, 0.06), q: 5, sweepTo: 300, attack: 0.02, decay: 0.24, gain: 0.5 },
      ...[0.02, 0.06, 0.085, 0.14].map((at) => ({ type: 'noise', filter: 'bandpass', freq: 2300 * jitter(rand, 0.25), q: 2.2, attack: 0.0005, decay: 0.02, gain: 0.42, at })),
    ],
    gale: [
      { type: 'noise', filter: 'bandpass', freq: 420 * jitter(rand, 0.08), q: 1, sweepTo: 1500, attack: 0.05, decay: 0.4, gain: 0.55 },
    ],
    steel: [
      { type: 'noise', filter: 'lowpass', freq: 170, q: 0.8, attack: 0.03, decay: 0.24, gain: 0.45 },
      { ...ring(rand, 520, { decay: 0.6, gain: 0.12, bright: 0.8 }), at: 0.02 },
    ],
    lightning: [
      { type: 'noise', filter: 'bandpass', freq: 420 * jitter(rand, 0.08), q: 0.7, sweepTo: 340, attack: 0.004, decay: 0.24, gain: 0.8 },
      ...[0.01, 0.05, 0.085, 0.13].map((at) => ({ type: 'noise', filter: 'highpass', freq: 3600 * jitter(rand, 0.15), q: 0.9, attack: 0.0005, decay: 0.02, gain: 0.3, at })),
    ],
  }[element] ?? [];
  // (as heavy as the two either side of it)
  const body = [{ type: 'tone', wave: 'sine', freq: 104 * jitter(rand, 0.04), slideTo: 38, attack: 0.03, decay: 0.28, gain: 0.32 }, ...clang(rand, 505, { at: 0.02, gain: 0.055, decay: 0.4, partials: 8 })];
  return { layers: [...cut.layers, ...body, ...spell], reverb: 0.2 };
}

/**
 * One of Spells & Chivalry's strikes landing on someone, over the ordinary sound of the hit (Effects.chivalryHit and
 * elementalCut are what is seen). All of them are steel on steel first (clang), and
 * the last of it echoes. The stab: struck, and struck again, lower,
 * as the blade bursts out of their back. The spin: one enormous CLANG as the edge comes round into them, and the whole yard
 * giving it back. The slash: one great clang, and the spell going into them, each its own way: a sear, rock breaking, ice going to
 * pieces, air winding round them, two blows of a hammer, a crack of lightning; the spell itself is still to land on
 * whoever is behind.
 */
export function chivalryHitRecipe(rand = Math.random, { strike = 'slash', element = 'fire', spell = 'fireball' } = {}) {
  if (strike === 'stab') {
    return { layers: [
      ...clang(rand, 590, { gain: 0.2, decay: 0.5 }),
      { type: 'tone', wave: 'sine', freq: 128 * jitter(rand, 0.05), slideTo: 44, attack: 0.002, decay: 0.16, gain: 0.5 },
      // out of their back
      ...echoing(clang(rand, 430, { at: 0.062, gain: 0.28, decay: 1.15 })),
      { type: 'tone', wave: 'sine', freq: 96 * jitter(rand, 0.05), slideTo: 34, attack: 0.002, decay: 0.34, gain: 0.7, at: 0.062 },
    ], reverb: 0.5, hall: 0.3 };
  }
  if (strike === 'spin') {
    return { layers: [
      ...crack(rand, 0, 0.7, 0.05),
      ...echoing(clang(rand, 470, { gain: 0.38, decay: 1.35 }), [[0.2, 0.6, 9], [0.41, 0.36, 7], [0.64, 0.2, 5]]),
      // (a second plate of it, struck with the first: it makes the one blow broad)
      ...clang(rand, 655, { at: 0.004, gain: 0.2, decay: 0.6, partials: 8 }),
      { type: 'tone', wave: 'sine', freq: 150 * jitter(rand, 0.05), slideTo: 42, attack: 0.001, decay: 0.26, gain: 0.95 },
    ], reverb: 0.6, hall: 0.42 };
  }
  const landed = elementLanding(rand, element, spell);
  const struck = clang(rand, 500, { gain: 0.17, decay: 0.95 });
  // (the hammer's second blow is the one that echoes)
  return { layers: [...(element === 'steel' ? struck : echoing(struck)), ...landed.layers], reverb: 0.46, hall: 0.26 };
}

/**
 * Spells & Chivalry taken up. First (`ultimateStarted`) a great piece of steel begins to strain, air is dragged in to it and a
 * storm a long way off is suddenly not: it grows by getting thicker and nearer, never by climbing. Then nothing, for the
 * blink before it takes hold. Then (`ready`) the seal of it breaks, smaller than the stab, which is the storm itself.
 */
export function chivalryRiseRecipe(rand = Math.random, { ready = false } = {}) {
  if (ready) {
    return { layers: [
      ...storm(rand, [
        [LP, 9000, 9000, 0, 0, 0.2, 0.6, 5, 0.45], [BP, 2650, 2300, 0.75, 0.4, 0.3, 0.8, 12, 0.5], [BP, 1650, 1500, 0.7, 0, 0.3, 1, 15, 0.5], [BP, 720, 650, 0.65, 0.8, 0.5, 3, 38, 0.52], [BP, 340, 290, 0.75, 2, 1.5, 5, 85, 0.56],
        [LP, 205, 160, 0, 4, 3, 8, 160, 0.42], [BP, 450, 380, 0.7, 43, 2, 3, 86, 0.24], [BP, 980, 860, 0.7, 61, 0.5, 1, 24, 0.17], [LP, 180, 140, 0, 95, 10, 20, 300, 0.32], [BP, 300, 250, 0.75, 170, 6, 10, 170, 0.2],
      ], { front: 1, level: 0.6, loose: 1 }),
      ...shudder(rand, [483, 847, 1391], { at: 0.002, gain: 0.7, decay: 0.12 }),
    ], reverb: 0.26, hall: 0.2 };
  }
  return { layers: [
    ...storm(rand, [
      [BP, 420, 400, 0.75, 0, 1, 4, 73, 0.3], [LP, 165, 165, 0, 12, 350, 185, 75, 0.36], [BP, 325, 305, 0.7, 47, 310, 157, 75, 0.3], [BP, 790, 840, 0.65, 106, 370, 64, 60, 0.22], [BP, 1550, 1500, 0.65, 245, 260, 38, 50, 0.15],
      [BP, 245, 225, 0.75, 291, 90, 15, 150, 0.26], [BP, 465, 440, 0.7, 377, 88, 13, 110, 0.22], [BP, 180, 165, 0.8, 459, 48, 28, 70, 0.3], [BP, 2350, 2200, 0.65, 498, 67, 10, 30, 0.11], [BP, 580, 540, 0.7, 559, 18, 6, 26, 0.22], [BP, 1350, 1230, 0.75, 587, 0.8, 1, 16, 0.16],
    ]).map((layer) => ({ ...layer, decay: layer.decay * 0.5 })),
    // (the steel straining: the same groan three times, no higher the last time than the first)
    ...shudder(rand, [347, 609, 1031], { at: 0.003, gain: 0.8, decay: 0.24 }), ...shudder(rand, [382, 667, 1139], { at: 0.218, gain: 0.5, decay: 0.12 }), ...shudder(rand, [379, 672, 1146], { at: 0.487, gain: 0.7, decay: 0.09 }),
  ], reverb: 0.12 };
}

/** ...and the spell of the slash, going into them. */
function elementLanding(rand, element, spell) {
  if (element === 'frost') {
    const layers = [
      { type: 'noise', filter: 'highpass', freq: 3600, q: 0.8, attack: 0.0006, decay: 0.045, gain: 0.6 },
      { type: 'noise', filter: 'bandpass', freq: 1250 * jitter(rand, 0.06), q: 2.4, sweepTo: 480, attack: 0.001, decay: 0.1, gain: 0.5 },
      { type: 'tone', wave: 'triangle', freq: 330, slideTo: 110, attack: 0.001, decay: 0.1, gain: 0.3 },
      // the cold breathing out of it
      { type: 'noise', filter: 'highpass', freq: 6200, q: 0.7, sweepTo: 3800, attack: 0.05, decay: 0.5, gain: 0.09, at: 0.08 },
    ];
    // (and the pieces: heavy, broken ice coming down, not glass ringing)
    for (let i = 0; i < 8; i += 1) layers.push({ type: 'noise', filter: 'bandpass', freq: (2700 - i * 260) * jitter(rand, 0.14), q: 3.2, attack: 0.0006, decay: 0.022 + i * 0.004, gain: 0.5 - i * 0.045, at: 0.03 + 0.042 * i ** 1.15 + rand() * 0.012 });
    layers.push({ type: 'tone', wave: 'sine', freq: 120, slideTo: 42, attack: 0.002, decay: 0.22, gain: 0.4 });
    return { layers: louder(layers, 1.8), reverb: 0.34, hall: 0.1 };
  }
  if (element === 'gale') {
    const layers = [{ type: 'noise', filter: 'lowpass', freq: 700, q: 0.7, sweepTo: 160, attack: 0.003, decay: 0.2, gain: 0.6 }];
    // (round and up, three times, quicker each time)
    for (const [i, at] of [0, 0.13, 0.235].entries()) layers.push({ type: 'noise', filter: 'bandpass', freq: (420 + i * 230) * jitter(rand, 0.06), q: 2.6, sweepTo: 1500 + i * 700, attack: 0.045 - i * 0.008, decay: 0.15 - i * 0.015, gain: 0.72 - i * 0.12, at });
    layers.push({ type: 'noise', filter: 'highpass', freq: 3800, q: 0.7, attack: 0.08, decay: 0.3, gain: 0.1, at: 0.2 });
    return { layers: louder(layers, 2.4), reverb: 0.26 };
  }
  if (element === 'steel') {
    // (struck, and struck again, the second lower and harder)
    return { layers: [
      { type: 'tone', wave: 'sine', freq: 170 * jitter(rand, 0.04), slideTo: 60, attack: 0.001, decay: 0.13, gain: 0.5 },
      ...echoing(clang(rand, 385, { at: 0.11, gain: 0.21, decay: 1.1 })),
      { type: 'tone', wave: 'sine', freq: 130 * jitter(rand, 0.04), slideTo: 40, attack: 0.001, decay: 0.24, gain: 0.75, at: 0.11 },
    ], reverb: 0.36, hall: 0.12 };
  }
  if (element === 'lightning') {
    const layers = [
      { type: 'noise', filter: 'highpass', freq: 2400, q: 0.7, attack: 0.0004, decay: 0.05, gain: 0.8 },
      { type: 'noise', filter: 'bandpass', freq: 3100 * jitter(rand, 0.08), q: 1.6, sweepTo: 620, attack: 0.001, decay: 0.2, gain: 0.5, at: 0.012 },
      { type: 'tone', wave: 'sawtooth', freq: 1500 * jitter(rand, 0.08), slideTo: 180, attack: 0.001, decay: 0.11, gain: 0.13 },
      // the roll of it after
      { type: 'noise', filter: 'lowpass', freq: 240, q: 0.7, sweepTo: 80, attack: 0.02, decay: 0.55, gain: 0.55, at: 0.05 },
    ];
    for (const at of [0.07, 0.105, 0.17, 0.26]) layers.push({ type: 'noise', filter: 'highpass', freq: 4300 * jitter(rand, 0.15), q: 0.9, attack: 0.0005, decay: 0.018, gain: 0.32 - at * 0.7, at: at + rand() * 0.015 });
    return { layers: louder(layers, 1.6), reverb: 0.32, hall: 0.14 };
  }
  const core = spell === 'coreflagration', layers = [
    { type: 'noise', filter: 'highpass', freq: 4400, q: 0.8, attack: 0.001, decay: 0.05, gain: 0.34 },
    { type: 'noise', filter: 'lowpass', freq: core ? 620 : 950, q: 0.7, sweepTo: 180, attack: 0.004, decay: 0.32, gain: 0.7 },
    { type: 'tone', wave: 'sine', freq: core ? 82 : 118, slideTo: core ? 34 : 46, attack: 0.003, decay: core ? 0.36 : 0.22, gain: core ? 0.8 : 0.55 },
    // the hiss of it going into the steel
    { type: 'noise', filter: 'bandpass', freq: 5400, q: 1.1, sweepTo: 2100, attack: 0.02, decay: 0.42, gain: 0.2, at: 0.04 },
  ];
  // (embers snapping; or the rock of the core, broken off them and coming down)
  for (let i = 0; i < 6; i += 1) {
    const at = 0.06 + i * (core ? 0.075 : 0.045) + rand() * 0.03;
    layers.push(core ? { type: 'noise', filter: 'bandpass', freq: (760 - i * 60) * jitter(rand, 0.2), q: 3.4, attack: 0.001, decay: 0.045, gain: 0.5 - i * 0.05, at }
      : { type: 'noise', filter: 'bandpass', freq: 2900 * jitter(rand, 0.3), q: 3, attack: 0.001, decay: 0.018, gain: 0.26 - i * 0.03, at });
  }
  return { layers, reverb: 0.3, hall: core ? 0.14 : 0.06 };
}

// (thin, high sounds brought up to be heard through the blow they come with)
const louder = (layers, by) => layers.map((layer) => (layer.type === 'ring' ? { ...layer, partials: layer.partials.map((p) => ({ ...p, gain: p.gain * by })) } : { ...layer, gain: layer.gain * by }));

/** The gauntlet and harness shifting as an attack commits: a subtle, immediate tension in the grip and plate before the blade cuts air. */
export function attackWindupRecipe(rand = Math.random, { strike = 0 } = {}) {
  const pitch = jitter(rand, 0.06);
  const heavy = strike >= 2;
  return {
    layers: [
      // leather grip tightening and glove friction
      { type: 'noise', filter: 'bandpass', freq: (950 + strike * 100) * pitch, sweepTo: 600 * pitch, q: 1.3, attack: 0.003, decay: 0.055, gain: heavy ? 0.18 : 0.14 },
      // faint chink of arm plate sliding as the wrist cocks
      ring(rand, (heavy ? 1900 : 2500) * pitch, { decay: 0.035, gain: 0.022, partials: 2, bright: 0.4 }),
    ],
    reverb: 0.02,
  };
}

/** The gauntlet thrown: a short, low rush of a fist through the air (no blade to sing). */
export function gauntletSwingRecipe(rand = Math.random) {
  const low = 280 * jitter(rand, 0.08);
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: low, q: 1.2, sweepTo: low * 2.6, attack: 0.025, decay: 0.09, gain: 0.34 },
      // the plate of the arm shifting as it goes
      ring(rand, 1900 * jitter(rand, 0.06), { decay: 0.05, gain: 0.03, partials: 2 }),
    ],
    reverb: 0.05,
  };
}

/**
 * The gauntlet landing: guarded, steel on steel (a dull knock, no ring to speak of); on the body, a heavy thud into
 * plate with a short clank, lighter than a sword's bite.
 */
export function gauntletHitRecipe(rand = Math.random, { guarded = false } = {}) {
  if (guarded) {
    return {
      layers: [
        { type: 'noise', filter: 'bandpass', freq: 1500 * jitter(rand, 0.08), q: 1.4, attack: 0.001, decay: 0.03, gain: 0.34 },
        ring(rand, 610 * jitter(rand, 0.05), { decay: 0.16, gain: 0.1, partials: 3, bright: 0.8 }),
        { type: 'tone', wave: 'sine', freq: 130, slideTo: 70, attack: 0.002, decay: 0.08, gain: 0.26 },
      ],
      reverb: 0.1,
    };
  }
  return {
    layers: [
      // the knuckles of the gauntlet on plate
      { type: 'noise', filter: 'bandpass', freq: 900 * jitter(rand, 0.1), q: 1.1, attack: 0.001, decay: 0.035, gain: 0.46 },
      ring(rand, 470 * jitter(rand, 0.06), { decay: 0.14, gain: 0.1, partials: 3, bright: 0.7 }),
      // and the weight of it: a thud through the body
      { type: 'tone', wave: 'sine', freq: 110 * jitter(rand, 0.06), slideTo: 52, attack: 0.002, decay: 0.14, gain: 0.5 },
      { type: 'noise', filter: 'lowpass', freq: 240, q: 0.6, attack: 0.002, decay: 0.08, gain: 0.34 },
    ],
    reverb: 0.1,
  };
}

/** The spell's key pressed while it cools and nothing is in reach: a dull, quiet no. */
export function deniedRecipe() {
  return {
    layers: [
      { type: 'noise', filter: 'lowpass', freq: 520, q: 0.8, attack: 0.002, decay: 0.05, gain: 0.22 },
      { type: 'tone', wave: 'triangle', freq: 190, slideTo: 150, attack: 0.002, decay: 0.07, gain: 0.12 },
    ],
    reverb: 0.02,
  };
}

/** Steel on stone. */
/**
 * The cleanest contact there is (a blow caught dead centre, a spell square on): a short, hard bite of steel laid over the
 * blow's own sound, a little higher than it. Precision, not a jackpot (its notes are out of tune with each other on
 * purpose: a fifth apart, they chimed).
 */
export function preciseRecipe(rand = Math.random) {
  const base = 1750 * jitter(rand, 0.04);
  return {
    layers: [
      { type: 'noise', filter: 'highpass', freq: 3600, q: 0.8, attack: 0.0005, decay: 0.012, gain: 0.24 },
      { type: 'noise', filter: 'bandpass', freq: 1500 * jitter(rand, 0.06), q: 1.6, sweepTo: 700, attack: 0.0008, decay: 0.04, gain: 0.2 },
      { type: 'ring', partials: [{ freq: base, gain: 0.05, decay: 0.07 }, { freq: base * 1.37, gain: 0.035, decay: 0.05 }, { freq: base * 2.63, gain: 0.015, decay: 0.03 }] },
    ],
    reverb: 0.1,
  };
}

/** The blade biting timber: a hard wooden thunk and a split of wood, a little ring off the steel. */
export function woodThunkRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 1400 * jitter(rand, 0.12), q: 1.2, attack: 0.001, decay: 0.04, gain: 0.55 },
      { type: 'tone', wave: 'triangle', freq: 190 * jitter(rand, 0.08), slideTo: 110, attack: 0.001, decay: 0.12, gain: 0.55 },
      { type: 'noise', filter: 'lowpass', freq: 520, q: 0.6, attack: 0.002, decay: 0.1, gain: 0.45 },
      ring(rand, 1200 * jitter(rand, 0.05), { decay: 0.16, gain: 0.05, partials: 3 }),
    ],
    reverb: 0.25,
  };
}

/** The blade taken by something soft (a hedge, canvas, straw): a muffled thump and a rustle, no ring. */
export function softStrikeRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 2600 * jitter(rand, 0.15), q: 0.6, sweepTo: 1400, attack: 0.004, decay: 0.16, gain: 0.3 },
      { type: 'noise', filter: 'lowpass', freq: 420, q: 0.5, attack: 0.003, decay: 0.1, gain: 0.4 },
    ],
    reverb: 0.15,
  };
}

// what a struck surface is, for its sound and what flies off it
export function strikeSurface(material) {
  if (material === 'timber' || material === 'wood') return 'wood';
  if (material === 'hedge' || material === 'cloth' || material === 'straw') return 'soft';
  return 'stone';
}

/**
 * A Steel-infused All-Natural Disaster landing: a hammer on an anvil under the ground breaking. The struck bar (a hard
 * tick, then a high bright ring over a deep one that hangs on), and, for Full Steel, a second lower bar and the weight
 * of the stone going up.
 */
export function disasterAnvilRecipe(rand = Math.random, { full = false } = {}) {
  const layers = [
    { type: 'noise', filter: 'highpass', freq: 3200, q: 0.8, attack: 0.0005, decay: 0.035, gain: 0.7 },
    ring(rand, 1180 * jitter(rand, 0.03), { decay: full ? 1.5 : 1.1, gain: 0.26, partials: 6, bright: 1.25 }),
    ring(rand, 446 * jitter(rand, 0.03), { decay: full ? 1.9 : 1.3, gain: 0.22, partials: 5, bright: 0.9 }),
    { type: 'tone', wave: 'sine', freq: 96, slideTo: 38, attack: 0.002, decay: full ? 0.6 : 0.4, gain: 0.9 },
    { type: 'noise', filter: 'lowpass', freq: 520, q: 0.6, attack: 0.004, decay: full ? 0.55 : 0.32, gain: 0.55 },
  ];
  if (full) {
    layers.push(ring(rand, 262 * jitter(rand, 0.03), { decay: 2.2, gain: 0.2, partials: 4, bright: 0.7 }));
    layers.push({ type: 'noise', filter: 'bandpass', freq: 900, q: 0.7, attack: 0.02, decay: 0.7, gain: 0.3, at: 0.05 });
  }
  return { layers, reverb: full ? 0.5 : 0.4 };
}

/**
 * Shocking Conduct. `discharge`: the whole of what a knight carried going into them as their own blow is stopped (a
 * crack, a torn buzz falling away); otherwise the status taking hold (a short dry snap).
 */
export function conductShockRecipe(rand = Math.random, { discharge = false, share = 1 } = {}) {
  const weight = 0.5 + 0.5 * Math.max(0, Math.min(1, share));
  if (!discharge) return { layers: [
    { type: 'noise', filter: 'highpass', freq: 4200, q: 0.9, attack: 0.0005, decay: 0.03, gain: 0.45 * weight },
    { type: 'tone', wave: 'sawtooth', freq: 1900 * jitter(rand, 0.1), slideTo: 700, attack: 0.001, decay: 0.07, gain: 0.12 * weight },
  ], reverb: 0.15 };
  return { layers: [
    { type: 'noise', filter: 'highpass', freq: 3000, q: 0.7, attack: 0.0005, decay: 0.05, gain: 0.8 * weight },
    { type: 'tone', wave: 'sawtooth', freq: 120 * jitter(rand, 0.05), slideTo: 55, attack: 0.002, decay: 0.34, gain: 0.3 * weight },
    { type: 'noise', filter: 'bandpass', freq: 2400 * jitter(rand, 0.1), q: 2.2, sweepTo: 900, attack: 0.004, decay: 0.3, gain: 0.5 * weight, at: 0.02 },
    { type: 'tone', wave: 'square', freq: 61, attack: 0.002, decay: 0.26, gain: 0.12 * weight, at: 0.01 },
  ], reverb: 0.3 };
}

/** One brass coin on brass, or a good many (each its own call): a bright clink and the wobble after it. */
export function coinClinkRecipe(rand = Math.random) {
  const note = 3650 * jitter(rand, 0.09);
  return { layers: [
    { type: 'noise', filter: 'highpass', freq: 6200, q: 0.8, attack: 0.0005, decay: 0.012, gain: 0.3 },
    { type: 'ring', partials: [{ freq: note, gain: 0.16, decay: 0.22 }, { freq: note * 1.52, gain: 0.1, decay: 0.16 }, { freq: note * 2.31, gain: 0.05, decay: 0.1 }] },
    { type: 'ring', partials: [{ freq: note * 1.03, gain: 0.07, decay: 0.12 }, { freq: note * 1.57, gain: 0.04, decay: 0.08 }], at: 0.09 + rand() * 0.05 },
  ], reverb: 0.22 };
}

/** The same coin, sent: a hard thump of air out of the slot and a whine going away with it. */
export function coinShotRecipe(rand = Math.random) {
  return { layers: [
    { type: 'noise', filter: 'lowpass', freq: 900, q: 0.8, sweepTo: 160, attack: 0.001, decay: 0.16, gain: 0.9 },
    { type: 'tone', wave: 'sine', freq: 170 * jitter(rand, 0.05), slideTo: 48, attack: 0.001, decay: 0.2, gain: 0.6 },
    { type: 'ring', partials: [{ freq: 4100 * jitter(rand, 0.04), gain: 0.12, decay: 0.3 }, { freq: 6200 * jitter(rand, 0.04), gain: 0.06, decay: 0.2 }] },
    { type: 'noise', filter: 'bandpass', freq: 5200, q: 5, sweepTo: 1500, attack: 0.002, decay: 0.2, gain: 0.35 },
  ], reverb: 0.35 };
}

export function wallClangRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'highpass', freq: 2200, q: 0.7, attack: 0.001, decay: 0.05, gain: 0.6 },
      ring(rand, 820 * jitter(rand, 0.05), { decay: 0.5, gain: 0.2, bright: 1.1 }),
      { type: 'noise', filter: 'lowpass', freq: 380, q: 0.5, attack: 0.002, decay: 0.12, gain: 0.4 },
    ],
    reverb: 0.35,
  };
}

/**
 * The blow you take, heard from inside the helm: the edge biting the plate (a hard crack), the plate clanking round you,
 * a thud in the chest, the mail shaking, and the breath knocked out of you. Heavier blows (`heavy`, or a big `amount`)
 * land deeper, with a low whump under them.
 */
export function hurtRecipe(rand = Math.random, { heavy = false, amount = 25 } = {}) {
  const weight = Math.max(0.8, Math.min(1.2, 0.7 + (Number(amount) || 0) / 60));
  const layers = [
    // the edge biting the plate
    { type: 'noise', filter: 'bandpass', freq: 2200 * jitter(rand, 0.12), q: 1.4, attack: 0.0008, decay: 0.03, gain: 0.5 * weight },
    // the plate round you clanking, a dull ring and a brighter one over it
    ring(rand, 250 * jitter(rand, 0.06), { decay: 0.24, gain: 0.15, partials: 5, bright: 0.7 }),
    ring(rand, 610 * jitter(rand, 0.06), { decay: 0.1, gain: 0.07, partials: 3 }),
    // the weight of it in the chest, and the muffled knock through the padding
    { type: 'tone', wave: 'sine', freq: 124 * jitter(rand, 0.05), slideTo: 42, attack: 0.002, decay: heavy ? 0.34 : 0.24, gain: 0.95 * weight },
    { type: 'noise', filter: 'lowpass', freq: 650 * jitter(rand, 0.1), q: 0.8, attack: 0.002, decay: 0.18, gain: 0.7 * weight },
    // the breath knocked out
    { type: 'noise', filter: 'bandpass', freq: 950 * jitter(rand, 0.1), q: 1.1, sweepTo: 480, attack: 0.01, decay: 0.13, gain: 0.14, at: 0.025 },
  ];
  // the mail shaking
  for (let i = 0; i < 5; i += 1) {
    layers.push({ type: 'ring', at: 0.02 + rand() * 0.11, partials: [{ freq: 3600 + rand() * 2400, gain: 0.028, decay: 0.035 + rand() * 0.03 }] });
  }
  if (heavy) {
    layers.push({ type: 'tone', wave: 'sine', freq: 62, slideTo: 34, attack: 0.004, decay: 0.36, gain: 0.7 });
    layers.push({ type: 'noise', filter: 'lowpass', freq: 300, q: 0.6, attack: 0.003, decay: 0.28, gain: 0.45 });
  }
  return { layers, reverb: 0.1 };
}

/** A fireball bursting: a deep boom that rolls out, and the fire crackling after it. */
export function fireballImpactRecipe(rand = Math.random) {
  const layers = [
    // A clean initial ignition crack, then the displaced air and low-body
    // boom, with short embers continuing after the pressure front moves on.
    { type: 'noise', filter: 'highpass', freq: 4900, q: 0.8, attack: 0.001, decay: 0.048, gain: 0.28 },
    { type: 'noise', filter: 'lowpass', freq: 1100 * jitter(rand, 0.1), q: 0.6, sweepTo: 160, attack: 0.004, decay: 0.75, gain: 0.75 },
    { type: 'tone', wave: 'sine', freq: 92, slideTo: 32, attack: 0.004, decay: 0.55, gain: 0.8 },
    { type: 'noise', filter: 'highpass', freq: 2800, q: 0.6, attack: 0.002, decay: 0.25, gain: 0.26 },
    { type: 'noise', filter: 'bandpass', freq: 800, q: 1.2, sweepTo: 310, at: 0.19, attack: .04, decay: .45, gain: .17 },
  ];
  for (let i = 0; i < 6; i += 1) {
    layers.push({ type: 'noise', filter: 'bandpass', freq: 3000 * jitter(rand, 0.3), q: 3, at: 0.12 + i * 0.07 + rand() * 0.05, attack: 0.001, decay: 0.02, gain: 0.12 * (1 - i / 7) });
  }
  return { layers, reverb: 0.45, hall: 0.2 };
}

/** Coreflagration detonating: a sharp ignition crack, a deep heavy sub-drop, roaring flame and scattering incandescent fragments. */
export function coreflagrationImpactRecipe(rand = Math.random) {
  const layers = [
    { type: 'noise', filter: 'lowpass', freq: 1400 * jitter(rand, 0.08), q: 0.7, sweepTo: 130, attack: 0.003, decay: 0.82, gain: 1.0 },
    { type: 'tone', wave: 'sine', freq: 76, slideTo: 24, attack: 0.003, decay: 0.68, gain: 0.95 },
    { type: 'noise', filter: 'highpass', freq: 3200, q: 0.7, attack: 0.001, decay: 0.18, gain: 0.45 },
    { type: 'noise', filter: 'bandpass', freq: 650, q: 1.8, sweepTo: 220, attack: 0.002, decay: 0.32, gain: 0.5 },
  ];
  for (let i = 0; i < 7; i += 1) {
    layers.push({ type: 'noise', filter: 'bandpass', freq: 2800 * jitter(rand, 0.25), q: 3.2, at: 0.1 + i * 0.06 + rand() * 0.04, attack: 0.001, decay: 0.025, gain: 0.15 * (1 - i / 8) });
  }
  return { layers, reverb: 0.46, hall: 0.22 };
}

/** Frostfire breaking: ice shattering, its shards ringing as they scatter, a cold hiss after. */
export function frostImpactRecipe(rand = Math.random) {
  const layers = [
    // Compression of heavy ice, sharp fracture, then glass-like fragments
    // and a much longer aspirated cold front.
    { type: 'noise', filter: 'bandpass', freq: 720, q: 1.7, at: 0, attack: .01, decay: .16, gain: .15, sweepTo: 360 },
    { type: 'noise', filter: 'highpass', freq: 4200, q: 0.8, at: .024, attack: 0.001, decay: 0.06, gain: 0.49 },
    { type: 'tone', wave: 'sine', freq: 140, slideTo: 60, attack: 0.003, decay: 0.2, gain: 0.44 },
    { type: 'noise', filter: 'bandpass', freq: 5200, q: 1.2, sweepTo: 2600, at: .055, attack: 0.01, decay: 0.61, gain: 0.2 },
    { type: 'noise', filter: 'highpass', freq: 6700, q: .75, at: .21, attack: .025, decay: .56, gain: .065, sweepTo: 3400 },
  ];
  for (let i = 0; i < 7; i += 1) {
    layers.push({ type: 'ring', at: rand() * 0.18, partials: [{ freq: 2400 + rand() * 3200, gain: 0.05, decay: 0.12 + rand() * 0.15 }, { freq: 4000 + rand() * 3000, gain: 0.03, decay: 0.08 }] });
  }
  return { layers, reverb: 0.4, hall: 0.18 };
}

// --- the menu round's Slush (client/menu/tour): a knight frozen, melted down, scooped up and drunk ------------------

/** Ice closing over a knight: a run of small glassy cracks, quickening, over a low creak; a clear ting as it sets. */
export function freezeRecipe(rand = Math.random, { seconds = 0.45 } = {}) {
  const layers = [
    { type: 'noise', filter: 'bandpass', freq: 1400, q: 2.5, sweepTo: 600, attack: 0.05, decay: seconds, gain: 0.12 },
    { type: 'tone', wave: 'triangle', freq: 96, slideTo: 72, attack: 0.04, decay: seconds * 0.9, gain: 0.08 },
  ];
  for (let i = 0; i < 11; i += 1) {
    // the cracks come faster as the ice closes
    const at = seconds * (1 - (1 - i / 11) ** 1.6) + rand() * 0.02;
    layers.push({ type: 'noise', filter: 'highpass', freq: 3000 + rand() * 3500, q: 0.9, at, attack: 0.001, decay: 0.015 + rand() * 0.02, gain: 0.08 + rand() * 0.06 });
    if (i % 3 === 0) layers.push({ type: 'ring', at, partials: [{ freq: 3200 + rand() * 2800, gain: 0.025, decay: 0.08 + rand() * 0.06 }] });
  }
  layers.push({ type: 'ring', at: seconds, partials: [{ freq: 2650 * jitter(rand, 0.04), gain: 0.07, decay: 0.45 }, { freq: 5400 * jitter(rand, 0.04), gain: 0.035, decay: 0.22 }] });
  return { layers, reverb: 0.3, hall: 0.1 };
}

/** Fire on ice: a hard sizzle as it lands, a hiss of steam running on while the statue goes soft. */
export function meltHissRecipe(rand = Math.random, { seconds = 1 } = {}) {
  const layers = [
    { type: 'noise', filter: 'highpass', freq: 3600, q: 0.7, sweepTo: 2200, attack: 0.01, decay: seconds, gain: 0.26 },
    { type: 'noise', filter: 'bandpass', freq: 6200, q: 1.4, attack: 0.004, decay: 0.25, gain: 0.18 },
  ];
  // the sizzle: little spits through the hiss
  for (let i = 0; i < 9; i += 1) {
    layers.push({ type: 'noise', filter: 'bandpass', freq: 2400 + rand() * 3000, q: 4, at: rand() * seconds * 0.8, attack: 0.001, decay: 0.02 + rand() * 0.02, gain: 0.08 });
  }
  return { layers, reverb: 0.2 };
}

/** The statue giving way: a soft wet slump, chunks of ice knocking down into it, a last slosh. */
export function slushCollapseRecipe(rand = Math.random) {
  const layers = [
    { type: 'noise', filter: 'lowpass', freq: 420, q: 0.9, attack: 0.03, decay: 0.32, gain: 0.42 },
    { type: 'tone', wave: 'sine', freq: 82, slideTo: 48, attack: 0.02, decay: 0.28, gain: 0.3 },
    { type: 'noise', filter: 'bandpass', freq: 900, q: 1.2, sweepTo: 500, at: 0.08, attack: 0.02, decay: 0.3, gain: 0.2 },
    // the slosh as it settles
    { type: 'noise', filter: 'bandpass', freq: 700, q: 2, sweepTo: 1100, at: 0.42, attack: 0.03, decay: 0.18, gain: 0.14 },
  ];
  for (let i = 0; i < 6; i += 1) {
    const at = 0.04 + rand() * 0.38;
    layers.push({ type: 'noise', filter: 'bandpass', freq: 1800 + rand() * 2200, q: 3, at, attack: 0.001, decay: 0.03, gain: 0.08 + rand() * 0.05 });
    layers.push({ type: 'ring', at, partials: [{ freq: 1900 + rand() * 1800, gain: 0.02, decay: 0.06 }] });
  }
  return { layers, reverb: 0.22 };
}

/**
 * A vesselful scooped up: its rim scraped through the slush (brass rings a little; a pail knocks) and a wet gather.
 * last: the last of it scraped up off the ground, a longer scrape after.
 */
export function scoopRecipe(rand = Math.random, { kind = 'cup', last = false } = {}) {
  const pewter = kind !== 'pail';
  return {
    layers: [
      ...(last ? [{ type: 'noise', filter: 'bandpass', freq: pewter ? 2100 : 1100, q: 3, sweepTo: pewter ? 2900 : 1500, at: 0.12, attack: 0.03, decay: 0.22, gain: 0.12 }] : []),
      { type: 'noise', filter: 'bandpass', freq: pewter ? 2600 : 1300, q: 2.2, sweepTo: pewter ? 1700 : 900, attack: 0.02, decay: 0.2, gain: 0.16 },
      { type: 'noise', filter: 'lowpass', freq: 650, q: 1.1, at: 0.05, attack: 0.02, decay: 0.2, gain: 0.26 },
      { type: 'noise', filter: 'bandpass', freq: 1200, q: 2.5, sweepTo: 800, at: 0.15, attack: 0.01, decay: 0.12, gain: 0.12 },
      pewter
        ? { type: 'ring', at: 0.01, partials: [{ freq: 1480 * jitter(rand, 0.03), gain: 0.03, decay: 0.25 }, { freq: 3900 * jitter(rand, 0.03), gain: 0.015, decay: 0.12 }] }
        : { type: 'tone', wave: 'sine', freq: 190, slideTo: 150, at: 0.01, attack: 0.002, decay: 0.07, gain: 0.12 },
    ],
    reverb: 0.15,
  };
}

/** The vessel taken from his belt, or put back: a pewter clink, or the knock of a little wooden pail. */
export function vesselRecipe(rand = Math.random, { kind = 'cup' } = {}) {
  if (kind === 'pail') {
    return {
      layers: [
        { type: 'tone', wave: 'sine', freq: 230 * jitter(rand, 0.05), slideTo: 180, attack: 0.002, decay: 0.08, gain: 0.32 },
        { type: 'noise', filter: 'bandpass', freq: 1100, q: 2, attack: 0.001, decay: 0.04, gain: 0.2 },
        { type: 'ring', at: 0.02, partials: [{ freq: 980 * jitter(rand, 0.05), gain: 0.04, decay: 0.12 }] },
      ],
      reverb: 0.12,
    };
  }
  return {
    layers: [
      { type: 'noise', filter: 'highpass', freq: 3000, q: 0.8, attack: 0.001, decay: 0.012, gain: 0.16 },
      { type: 'ring', partials: [{ freq: 1720 * jitter(rand, 0.03), gain: 0.12, decay: 0.32 }, { freq: 4300 * jitter(rand, 0.03), gain: 0.06, decay: 0.16 }, { freq: 6900 * jitter(rand, 0.03), gain: 0.024, decay: 0.08 }] },
    ],
    reverb: 0.14,
  };
}

/** What was left in the vessel, tipped out onto the ground: a small wet splat. */
export function splashRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'lowpass', freq: 900, q: 1, attack: 0.005, decay: 0.12, gain: 0.38 },
      { type: 'noise', filter: 'bandpass', freq: 2200 * jitter(rand, 0.15), q: 1.5, at: 0.02, attack: 0.002, decay: 0.08, gain: 0.16 },
      { type: 'noise', filter: 'bandpass', freq: 1500, q: 3, at: 0.11 + rand() * 0.04, attack: 0.002, decay: 0.03, gain: 0.08 },
    ],
    reverb: 0.12,
  };
}

/** A knight in plate going down flat on the ground: a heavy thump, and his armour settling with a short rattle. */
export function armourFallRecipe(rand = Math.random) {
  const layers = [
    { type: 'noise', filter: 'lowpass', freq: 380, q: 0.9, attack: 0.004, decay: 0.24, gain: 0.5 },
    { type: 'tone', wave: 'sine', freq: 74, slideTo: 44, attack: 0.003, decay: 0.22, gain: 0.34 },
  ];
  for (let i = 0; i < 5; i += 1) {
    const at = 0.03 + i * 0.045 + rand() * 0.03;
    layers.push({ type: 'ring', at, partials: [{ freq: 900 + rand() * 900, gain: 0.03 - i * 0.004, decay: 0.07 }, { freq: 2400 + rand() * 1400, gain: 0.015, decay: 0.04 }] });
  }
  return { layers, reverb: 0.18 };
}

/** A lick of the burn a Fireball leaves: a small flare and a crackle. */
export function burnLickRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 900 * jitter(rand, 0.2), q: 1, sweepTo: 1800, attack: 0.02, decay: 0.14, gain: 0.3 },
      { type: 'noise', filter: 'bandpass', freq: 3200 * jitter(rand, 0.3), q: 3, at: 0.03 + rand() * 0.04, attack: 0.001, decay: 0.02, gain: 0.14 },
      { type: 'noise', filter: 'bandpass', freq: 2600 * jitter(rand, 0.3), q: 3, at: 0.09 + rand() * 0.05, attack: 0.001, decay: 0.02, gain: 0.1 },
    ],
    reverb: 0.12,
  };
}

/** Where a sound sits: pan (-1 left .. 1 right) and loudness, from the listener's position and facing. */
export function spatialize(listener, yaw, source) {
  if (!listener || !source) return { pan: 0, gain: 1 };
  const dx = source.x - listener.x;
  const dz = source.z - listener.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.5) return { pan: 0, gain: 1 };
  // camera right for this yaw (three.js: forward is (-sin, -cos))
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const pan = Math.max(-1, Math.min(1, ((dx * rightX + dz * rightZ) / distance) * 0.85));
  const gain = Math.max(0.12, Math.min(1, 6 / (distance + 3)));
  return { pan, gain };
}

/** Layered under the blow that slays: a low toll, a boom and a long tail in the courtyard. */
export function killRecipe(rand = Math.random) {
  return {
    layers: [
      ring(rand, 196 * jitter(rand, 0.02), { decay: 1.8, gain: 0.18, partials: 5, bright: 0.6 }),
      { type: 'noise', filter: 'lowpass', freq: 420, q: 0.5, attack: 0.003, decay: 0.5, gain: 0.5 },
      { type: 'tone', wave: 'sine', freq: 70, slideTo: 32, attack: 0.004, decay: 0.45, gain: 0.85 },
    ],
    reverb: 0.55,
  };
}

/**
 * Gathering a spell in the palm (release: seconds until it flies). Fire roars up into the hand and leaves with a
 * whoomp; frost draws in a cold hiss and glassy tones, and leaves with a crack of ice.
 */
export function castRecipe(rand = Math.random, { spell = 'fireball', release = 0.3 } = {}) {
  // the Gale's breath drawn in (its release, the whoosh, is played as it goes: galeReleaseRecipe)
  if (spell === 'gale') return galeGatherRecipe(rand, { seconds: release });
  if (spell === 'cannonize') return cannonLoadRecipe(rand, { release });
  if (spell === 'frostfire') {
    return {
      layers: [
        { type: 'noise', filter: 'bandpass', freq: 2400 * jitter(rand, 0.1), q: 2, sweepTo: 5200, attack: 0.18, decay: 0.16, gain: 0.3 },
        {
          type: 'ring',
          partials: [
            { freq: 1568 * jitter(rand, 0.02), gain: 0.05, decay: 0.5, attack: 0.15 },
            { freq: 2349 * jitter(rand, 0.02), gain: 0.04, decay: 0.45, attack: 0.18 },
            { freq: 3136 * jitter(rand, 0.02), gain: 0.03, decay: 0.35, attack: 0.2 },
          ],
        },
        { type: 'noise', filter: 'highpass', freq: 3600, q: 0.8, at: release, attack: 0.002, decay: 0.05, gain: 0.35 },
        { type: 'tone', wave: 'sine', freq: 220, slideTo: 110, at: release, attack: 0.003, decay: 0.08, gain: 0.25 },
      ],
      reverb: 0.3,
      hall: 0.12,
    };
  }
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 300 * jitter(rand, 0.1), q: 1.1, sweepTo: 1400, attack: 0.12, decay: 0.2, gain: 0.45 },
      { type: 'noise', filter: 'highpass', freq: 4000, q: 0.5, attack: 0.05, decay: 0.25, gain: 0.12 },
      { type: 'tone', wave: 'sine', freq: 180, slideTo: 90, attack: 0.02, decay: 0.25, gain: 0.3 },
      { type: 'noise', filter: 'lowpass', freq: 700, q: 0.7, sweepTo: 240, at: release, attack: 0.01, decay: 0.2, gain: 0.45 },
      { type: 'tone', wave: 'sine', freq: 120, slideTo: 55, at: release, attack: 0.005, decay: 0.16, gain: 0.4 },
    ],
    reverb: 0.2,
  };
}

/** A champion's Dash: the air knocked aside as he goes, and the weight of him in it. No whistle, no zip. */
export function boltRecipe(rand = Math.random) {
  return { layers: [...storm(rand, STORM.slice(8, 14), { front: 0.55, level: 0.5 }),
    { type: 'noise', filter: 'lowpass', freq: 900 * jitter(rand, 0.08), q: 0.6, attack: 0.012, decay: 0.32, gain: 0.7 },
    { type: 'noise', filter: 'bandpass', freq: 420 * jitter(rand, 0.08), q: 0.8, attack: 0.05, decay: 0.4, gain: 0.4, at: 0.05 },
    { type: 'tone', wave: 'sine', freq: 74 * jitter(rand, 0.05), attack: 0.004, decay: 0.24, gain: 0.5 }], reverb: 0.2 };
}

/** A short burst of armoured speed. */
export function dashRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 700 * jitter(rand, 0.1), q: 0.9, sweepTo: 2600, attack: 0.02, decay: 0.16, gain: 0.45 },
      { type: 'tone', wave: 'sine', freq: 120, slideTo: 60, attack: 0.005, decay: 0.1, gain: 0.35 },
    ],
    reverb: 0.1,
  };
}

/**
 * Sheathe in Steel: the magic hand clenches (leather and mail drawing tight), the plate settles hard (a restrained
 * CHINK over a short low KLANG of the whole harness), and a thin shimmer runs with the glint over the steel.
 */
export function steelCallRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 900 * jitter(rand, 0.1), q: 1.2, attack: 0.004, decay: 0.07, gain: 0.22 },
      { ...ring(rand, 1850 * jitter(rand, 0.03), { decay: 0.16, gain: 0.2, partials: 4, bright: 1.2 }), at: 0.012 },
      { ...ring(rand, 520 * jitter(rand, 0.03), { decay: 0.38, gain: 0.11, partials: 5, bright: 0.8 }), at: 0.035 },
      { ...ring(rand, 4300 * jitter(rand, 0.05), { decay: 0.34, gain: 0.045, partials: 3 }), at: 0.08 },
    ],
    reverb: 0.12,
  };
}

/** More Prowess to You, laid on the hands: a low hollow draw and a dry rasp along the steel, primed to siphon. */
export function prowessCallRecipe(rand = Math.random) {
  return {
    layers: [
      // air pulled inward across the edge: resonant bandpass sweeping down into a tight throat
      { type: 'noise', filter: 'bandpass', freq: 2400 * jitter(rand, 0.08), sweepTo: 520, q: 3.1, attack: 0.06, decay: 0.34, gain: 0.14 },
      // low taut suction drone settling under the hand
      { type: 'tone', wave: 'triangle', freq: 220 * jitter(rand, 0.02), slideTo: 118, attack: 0.05, decay: 0.38, gain: 0.12 },
      { type: 'tone', wave: 'sine', freq: 110 * jitter(rand, 0.02), slideTo: 74, attack: 0.04, decay: 0.42, gain: 0.14, at: 0.03 },
      // subtle cold metallic rasp of the blade waking
      { type: 'noise', filter: 'highpass', freq: 3100 * jitter(rand, 0.1), q: 1.4, attack: 0.03, decay: 0.18, gain: 0.055, at: 0.06 },
    ],
    reverb: 0.2,
  };
}

// one beat of a heart, felt more than heard: the two dull knocks of it, and the armour they are heard through
const heartbeat = (rand, at, hard = 1) => [[0, 1], [0.15, 0.72]].flatMap(([after, k]) => [
  { type: 'tone', wave: 'sine', freq: 92 * jitter(rand, 0.04), slideTo: 41, attack: 0.004, decay: 0.15, gain: 0.5 * k * hard, at: at + after },
  { type: 'noise', filter: 'lowpass', freq: 260 * jitter(rand, 0.1), q: 0.8, attack: 0.002, decay: 0.06, gain: 0.55 * k * hard, at: at + after },
]);

/** Let Life Loose, on its key: one hard beat, a breath torn in, and the harness thrown forward with it. */
export function lifeLooseRecipe(rand = Math.random) {
  return {
    layers: [
      ...heartbeat(rand, 0, 1.25),
      { type: 'noise', filter: 'bandpass', freq: 620 * jitter(rand, 0.08), sweepTo: 1500, q: 0.9, attack: 0.16, decay: 0.2, gain: 0.3, at: 0.1 },
      { type: 'noise', filter: 'lowpass', freq: 900 * jitter(rand, 0.1), sweepTo: 170, q: 0.7, attack: 0.01, decay: 0.42, gain: 0.5, at: 0.36 },
      { ...ring(rand, 430 * jitter(rand, 0.04), { decay: 0.2, gain: 0.07, partials: 5, bright: 0.7 }), at: 0.37 },
    ],
    reverb: 0.12,
  };
}

/** ...and a sprint that has gone on past the end of the stamina: the heart that is paying for it. low: 0..1, how little is left. */
export function lifeSpentRecipe(rand = Math.random, { low = 0 } = {}) {
  return { layers: heartbeat(rand, 0, 0.75 + 0.45 * low), reverb: 0.05 };
}

/** ...and a blow landed while it still takes: the wind knocked out of somebody, and drawn in by somebody else. lost: it was mine. */
export function staminaTakenRecipe(rand = Math.random, { lost = false } = {}) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: (lost ? 1500 : 480) * jitter(rand, 0.08), sweepTo: lost ? 260 : 1700, q: 1.1, attack: lost ? 0.01 : 0.07, decay: 0.24, gain: 0.34 },
      { type: 'noise', filter: 'lowpass', freq: 420 * jitter(rand, 0.1), sweepTo: 140, q: 0.8, attack: 0.004, decay: 0.16, gain: 0.42 },
      { type: 'tone', wave: 'sine', freq: (lost ? 120 : 74) * jitter(rand, 0.04), slideTo: lost ? 48 : 104, attack: 0.012, decay: 0.22, gain: 0.26 },
    ],
    reverb: 0.08,
  };
}

/** More Prowess to You, and what it drains. mine: siphoned out of the foe and pulled into my own hands; lost: wrenched out of mine. */
export function prowessTakenRecipe(rand = Math.random, { lost = false } = {}) {
  const from = lost ? 540 : 180;
  const to = lost ? 92 : 420;
  const noiseFrom = lost ? 2600 : 420;
  const noiseTo = lost ? 340 : 2800;
  return {
    layers: [
      // heavy pressurized vacuum draw (sweeps down when drained away, pulls tight upward when siphoned in)
      { type: 'noise', filter: 'bandpass', freq: noiseFrom * jitter(rand, 0.08), sweepTo: noiseTo, q: 2.8, attack: 0.03, decay: 0.46, gain: 0.2 },
      // core siphon body bending pitch with the flow
      { type: 'tone', wave: 'sawtooth', freq: from * 0.5 * jitter(rand, 0.015), slideTo: to * 0.5, attack: 0.04, decay: 0.42, gain: 0.09 },
      { type: 'tone', wave: 'sine', freq: from * jitter(rand, 0.015), slideTo: to, attack: 0.035, decay: 0.48, gain: 0.16, at: 0.02 },
      // deep hollow sub-throb as the Prowess leaves its vessel
      { type: 'tone', wave: 'sine', freq: (lost ? 140 : 88) * jitter(rand, 0.03), slideTo: lost ? 48 : 132, attack: 0.02, decay: 0.36, gain: 0.2 },
      // dry grit trailing off the siphon
      { type: 'noise', filter: 'lowpass', freq: lost ? 580 : 1100, sweepTo: lost ? 180 : 460, q: 1.1, attack: 0.04, decay: 0.4, gain: 0.14, at: 0.08 },
      // taut crisp snap at the seal (no bright chime)
      { type: 'noise', filter: 'highpass', freq: 2900 * jitter(rand, 0.1), q: 1.2, attack: 0.004, decay: 0.075, gain: 0.09, at: lost ? 0.02 : 0.36 },
    ],
    reverb: 0.22,
  };
}

/**
 * A blow landing on Sheathed in Steel, as hard as the plate still is (`strength` 0..1, sliding evenly between):
 * fresh, a bright ringing KLANG; half worn, a shorter TANG with the edge scraping off; nearly gone, a dull clunk, more
 * body than ring. `local`: my own plate, heard from inside it: punchier (a harder crack, a thump in the chest, less of
 * the courtyard) than what anyone else hears of it.
 */
export function steelClangRecipe(rand = Math.random, { strength = 1, local = false } = {}) {
  const s = Math.max(0, Math.min(1, Number.isFinite(strength) ? strength : 1));
  const base = (420 + 780 * s) * jitter(rand, 0.05);
  const punch = local ? 1.25 : 1;
  const layers = [
    // the strike on the plate
    { type: 'noise', filter: 'highpass', freq: (2200 + 2800 * s) * jitter(rand, 0.1), q: 0.8, attack: 0.0005, decay: 0.01 + 0.02 * s, gain: (0.35 + 0.35 * s) * punch },
    // the plate ringing: long and bright when fresh, short and dark when worn
    ring(rand, base, { decay: 0.14 + 0.8 * s * s, gain: 0.12 + 0.16 * s, bright: 0.5 + 0.9 * s }),
    // the weight behind it: a clunk, most of the sound once the plate is worn
    { type: 'noise', filter: 'lowpass', freq: 700 + 500 * s, q: 0.7, attack: 0.002, decay: 0.07 + 0.05 * (1 - s), gain: (0.2 + 0.4 * (1 - s)) * punch },
    { type: 'tone', wave: 'sine', freq: 160 * jitter(rand, 0.06), slideTo: 70, attack: 0.002, decay: 0.09, gain: (0.25 + 0.3 * (1 - s)) * punch },
  ];
  // fresh plate sings a glint above the ring
  if (s > 0.55) layers.push({ type: 'ring', partials: [{ freq: 5200 * jitter(rand, 0.06), gain: 0.05 * s, decay: 0.25 * s }, { freq: 6900 * jitter(rand, 0.06), gain: 0.03 * s, decay: 0.16 * s }] });
  // the edge scraping off it: loudest half worn (a TANG with a scrape)
  const scrape = 4 * s * (1 - s);
  if (scrape > 0.2) layers.push({ type: 'noise', filter: 'bandpass', freq: 3200 * jitter(rand, 0.1), q: 2.4, sweepTo: 1400, attack: 0.004, decay: 0.12, gain: 0.26 * scrape, at: 0.006 });
  // inside the helm: a thump in the chest
  if (local) layers.push({ type: 'tone', wave: 'sine', freq: 88 * jitter(rand, 0.05), slideTo: 44, attack: 0.003, decay: 0.16, gain: 0.45 });
  return { layers, reverb: local ? 0.14 : 0.22 + 0.12 * s };
}

/** A quick follow-on blow on the plate (a second within a clang's ring): a small tick, never another full clang. */
export function steelTickRecipe(rand = Math.random, { strength = 1 } = {}) {
  const s = Math.max(0, Math.min(1, Number.isFinite(strength) ? strength : 1));
  return {
    layers: [
      ring(rand, (700 + 700 * s) * jitter(rand, 0.06), { decay: 0.06 + 0.08 * s, gain: 0.05, partials: 3, bright: 0.8 }),
      { type: 'noise', filter: 'bandpass', freq: 2400, q: 1.4, attack: 0.001, decay: 0.02, gain: 0.08 },
    ],
    reverb: 0.1,
  };
}

/**
 * A Steel dash ram: a hardened knight slammed bodily into another. THUNK -> KLANG -> rattle. At the contact a very
 * short, hard plate-on-plate crack and the plates' crunch; under it the armoured body's THUD (the mass of it); over it
 * a struck-steel KLANG (the reward: brief, strong, more armour than handbell, gone in about half a second); then the
 * victim's harness rattling as it is thrown back, and a little scrape as the two come apart.
 *
 * kind: 'body' (the full ram), 'guard' (braced: a flatter, broader clash of plate on a guard, the body's thud cut short;
 * `broken`, it caves in), 'steel' (hardened plate on hardened plate: a double crack and two resonances a little apart,
 * beating: denser and more metallic, not louder). strength: the ram's (0..1): full plate rings longest and hits
 * deepest; worn plate is mostly the collision. heard: 'near' (anyone else, from where it happened), 'rammer' (my own:
 * inside the helm, harder and drier), 'victim' (on me: more of the body blow and the rattle of my own harness).
 */
export function steelRamRecipe(rand = Math.random, { strength = 1, kind = 'body', broken = false, heard = 'near' } = {}) {
  const s = Math.max(0, Math.min(1, Number.isFinite(strength) ? strength : 1));
  const guard = kind === 'guard';
  const steel = kind === 'steel';
  const rammer = heard === 'rammer';
  const victim = heard === 'victim';
  const crackGain = (0.42 + 0.22 * s) * (rammer ? 1.25 : 1);
  const thudGain = (0.45 + 0.4 * s) * (guard ? 0.55 : 1) * (victim ? 1.3 : 1) * (steel ? 0.85 : 1);
  const bellGain = (0.1 + 0.13 * s) * (guard ? 0.8 : 1) * (victim ? 0.85 : 1) * (steel ? 0.82 : 1);
  // (the KLANG's length: -40 dB at about half of it)
  const bellDecay = (0.36 + 0.54 * s) * (guard ? 0.7 : 1);
  const base = (500 + 230 * s) * jitter(rand, 0.05);
  const layers = [
    // the crack: plate meeting plate, over in a hundredth of a second
    { type: 'noise', filter: 'highpass', freq: 3000 * jitter(rand, 0.1), q: 0.8, attack: 0.0004, decay: 0.013, gain: crackGain },
    // the plates' crunch, mid-weighted (the physical part of it)
    { type: 'noise', filter: 'bandpass', freq: 1350 * jitter(rand, 0.08), q: 1.2, attack: 0.001, decay: 0.05, gain: 0.38 + 0.1 * s },
    ring(rand, 1180 * jitter(rand, 0.05), { decay: 0.09, gain: 0.15, partials: 6, bright: 1.15 }),
    // THUNK: the armoured body's weight behind it
    { type: 'tone', wave: 'sine', freq: 98 * jitter(rand, 0.05), slideTo: 40, attack: 0.002, decay: guard ? 0.12 : 0.22, gain: thudGain },
    { type: 'noise', filter: 'lowpass', freq: 320, q: 0.7, attack: 0.002, decay: guard ? 0.08 : 0.14, gain: thudGain * 0.65 },
    // KLANG: struck steel, the reward (an armour's ring, not a bell's: its upper modes damped)
    { ...ring(rand, base, { decay: bellDecay, gain: bellGain, partials: 6, bright: 0.9 + 0.35 * s }), at: 0.004 },
    { ...ring(rand, base * 2.71, { decay: bellDecay * 0.45, gain: bellGain * 0.32, partials: 3, bright: 1.1 }), at: 0.004 },
  ];
  if (steel) {
    // hardened on hardened: a second crack a breath later, and a second resonance a little apart from the first, the
    // two beating against each other
    layers.push({ type: 'noise', filter: 'highpass', freq: 4200 * jitter(rand, 0.1), q: 0.9, attack: 0.0004, decay: 0.01, gain: crackGain * 0.7, at: 0.0045 });
    layers.push({ ...ring(rand, base * 1.028, { decay: bellDecay * 0.95, gain: bellGain * 0.9, partials: 6, bright: 1.2 }), at: 0.006 });
    layers.push({ type: 'ring', at: 0.004, partials: [{ freq: 4650 * jitter(rand, 0.04), gain: 0.05 * s, decay: 0.3 * s + 0.05 }, { freq: 4790 * jitter(rand, 0.04), gain: 0.04 * s, decay: 0.28 * s + 0.05 }] });
  } else if (s > 0.5) {
    // fresh plate sings a glint over the ring
    layers.push({ type: 'ring', at: 0.004, partials: [{ freq: 5100 * jitter(rand, 0.06), gain: 0.04 * s, decay: 0.22 * s }] });
  }
  if (guard) {
    // a guard taking it: a broad, flat clash of plate on plate (they stopped me), and the braced arm behind it
    layers.push({ type: 'noise', filter: 'bandpass', freq: 880 * jitter(rand, 0.08), q: 0.9, attack: 0.001, decay: 0.07, gain: 0.5 });
    layers.push(ring(rand, 760 * jitter(rand, 0.05), { decay: 0.32, gain: 0.13, partials: 5, bright: 1.1 }));
    layers.push({ type: 'tone', wave: 'triangle', freq: 260, slideTo: 130, attack: 0.001, decay: 0.06, gain: 0.3 });
    if (broken) {
      // and it caves in
      const give = 0.03 + rand() * 0.01;
      layers.push({ ...ring(rand, 185 * jitter(rand, 0.05), { decay: 0.9, gain: 0.22, partials: 6, bright: 0.95 }), at: give });
      layers.push({ type: 'noise', filter: 'bandpass', freq: 1050 * jitter(rand, 0.1), q: 1.4, sweepTo: 260, attack: 0.003, decay: 0.22, gain: 0.55, at: give });
      layers.push({ type: 'tone', wave: 'sine', freq: 96 * jitter(rand, 0.05), slideTo: 40, attack: 0.003, decay: 0.26, gain: 0.5, at: give });
    }
  }
  // the harness thrown back: an irregular rattle of plate and buckles, thinning
  const rattles = victim ? 6 : 4;
  for (let i = 0; i < rattles; i += 1) {
    const at = 0.045 + i * (0.028 + rand() * 0.03);
    const fade = (1 - i / (rattles + 1)) * (victim ? 1.4 : 1) * (guard ? 0.7 : 1);
    layers.push({
      type: 'ring', at,
      partials: [
        { freq: 1900 + rand() * 2200, gain: 0.05 * fade, decay: 0.035 + rand() * 0.04 },
        { freq: 3300 + rand() * 2000, gain: 0.03 * fade, decay: 0.025 + rand() * 0.03 },
      ],
    });
    layers.push({ type: 'noise', filter: 'bandpass', freq: 2600 * jitter(rand, 0.2), q: 2.2, attack: 0.001, decay: 0.018, gain: 0.08 * fade, at });
  }
  // the two coming apart: a short scrape of steel along steel
  layers.push({ type: 'noise', filter: 'bandpass', freq: 2900 * jitter(rand, 0.1), q: 2.4, sweepTo: 1300, attack: 0.006, decay: 0.16, gain: 0.1 * (0.4 + 0.6 * s), at: 0.08 });
  // inside my own helm: the jolt in my chest
  if (rammer || victim) layers.push({ type: 'tone', wave: 'sine', freq: 84 * jitter(rand, 0.05), slideTo: 42, attack: 0.003, decay: 0.16, gain: victim ? 0.5 : 0.38 });
  // (a little of the courtyard: a ram should be heard once, not ring round the walls)
  return { layers, reverb: rammer || victim ? 0.12 : 0.16 + 0.06 * s, hall: rammer || victim ? 0 : 0.04 };
}

// the high, soft notes of wind chimes stirring (a pentatonic handful, so any few of them sit together)
const CHIMES = Object.freeze([1568, 1760, 2093, 2349, 2637, 3136]);

/**
 * Gale Garner gathering: a calm breath of air drawn in (a soft wind swelling, rising a little in pitch), delicate wind
 * chimes stirring in it, and a light run of wooden notes climbing under them (a little xylophone, struck softly).
 * `seconds`: how long the gather lasts.
 */
export function galeGatherRecipe(rand = Math.random, { seconds = 0.5 } = {}) {
  const chimes = [];
  for (let i = 0; i < 5; i += 1) {
    chimes.push({
      ...ring(rand, CHIMES[Math.floor(rand() * CHIMES.length)], { decay: 1.1 + rand() * 0.6, gain: 0.03 + rand() * 0.015, partials: 3, bright: 0.7 }),
      at: rand() * seconds * 0.85,
    });
  }
  // the wooden notes: a bar's clear fundamental with its bright fourth harmonic, short, climbing the scale
  const first = Math.floor(rand() * 2);
  for (let i = 0; i < 3; i += 1) {
    const freq = CHIMES[first + i] / 2;
    chimes.push({
      type: 'ring',
      at: seconds * (0.12 + i * 0.24) + rand() * 0.02,
      partials: [{ freq, gain: 0.05, decay: 0.22 }, { freq: freq * 3.93, gain: 0.018, decay: 0.07 }],
    });
  }
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 380 * jitter(rand, 0.08), q: 0.9, sweepTo: 950, attack: seconds * 0.85, decay: 0.2, gain: 0.2 },
      { type: 'noise', filter: 'highpass', freq: 2600, q: 0.6, attack: seconds * 0.7, decay: 0.15, gain: 0.045 },
      ...chimes,
    ],
    reverb: 0.25,
    hall: 0.1,
  };
}

/**
 * Gale Garner let go: an abrupt, heavy WHOOSH. A rush of air falling in pitch, the weight of it (a low roar and a
 * thump you feel), a hiss at its edge, and the air it leaves still tumbling after.
 */
export function galeReleaseRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 2100 * jitter(rand, 0.1), q: 0.8, sweepTo: 240, attack: 0.004, decay: 0.5, gain: 0.8 },
      { type: 'noise', filter: 'lowpass', freq: 620, q: 0.6, sweepTo: 120, attack: 0.006, decay: 0.42, gain: 0.72 },
      { type: 'tone', wave: 'sine', freq: 84 * jitter(rand, 0.06), slideTo: 36, attack: 0.003, decay: 0.3, gain: 0.7 },
      { type: 'noise', filter: 'highpass', freq: 4200, q: 0.7, attack: 0.002, decay: 0.12, gain: 0.18 },
      // the air it leaves tumbling after it
      { type: 'noise', filter: 'bandpass', freq: 700 * jitter(rand, 0.1), q: 1.1, sweepTo: 380, attack: 0.05, decay: 0.45, gain: 0.22, at: 0.12 },
    ],
    reverb: 0.28,
  };
}

// --- Sunder All That Rusts and balance ---------------------------------------------------------------------------

/**
 * The brace into Sunder: a sudden drop (the floor falling out from under the moment: a deep note plunging, the air
 * rushing down after it), over by the time the brace takes hold, leaving a breath of silence for the bell
 * (sunderDongRecipe, at the commit).
 */
export function sunderDropRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'tone', wave: 'sine', freq: 190 * jitter(rand, 0.03), slideTo: 30, attack: 0.008, decay: 0.46, gain: 0.95 },
      { type: 'tone', wave: 'triangle', freq: 380 * jitter(rand, 0.03), slideTo: 60, attack: 0.008, decay: 0.38, gain: 0.16 },
      // the air rushing down after it
      { type: 'noise', filter: 'bandpass', freq: 2600, q: 1.1, sweepTo: 170, attack: 0.02, decay: 0.42, gain: 0.34 },
      // and the harness drawn tight under it
      { type: 'noise', filter: 'lowpass', freq: 240, q: 0.7, attack: 0.015, decay: 0.38, gain: 0.45 },
    ],
    reverb: 0.25,
  };
}

// a great bell's partials, as ratios of its strike note: the hum an octave below, the minor-third tierce, the
// quint, the nominal an octave above, and the bright ones over it (with how long each rings, relative)
const BELL = Object.freeze([
  [0.5, 0.12, 1.35], [1, 0.18, 1.1], [1.19, 0.12, 0.95], [1.51, 0.08, 0.7], [2, 0.2, 0.85], [2.66, 0.08, 0.5], [4.01, 0.06, 0.32], [5.34, 0.035, 0.22], [6.73, 0.025, 0.16], [8.25, 0.015, 0.12],
]);

/**
 * Sunder taken hold: DONG. One great bell struck once (the clapper's knock, a low thump under it, and the bell
 * ringing on through the first seconds of it), heard across the field.
 */
export function sunderDongRecipe(rand = Math.random) {
  const strikeNote = 110 * jitter(rand, 0.01);
  return {
    layers: [
      { type: 'noise', filter: 'highpass', freq: 1900, q: 0.8, attack: 0.0006, decay: 0.03, gain: 0.5 },
      { type: 'tone', wave: 'sine', freq: 74, slideTo: 42, attack: 0.002, decay: 0.3, gain: 0.6 },
      { type: 'ring', partials: BELL.map(([ratio, gain, decay]) => ({ freq: strikeNote * ratio * jitter(rand, 0.004), gain: gain * jitter(rand, 0.08), decay: 3.2 * decay, attack: 0.003 })) },
      // the clapper's metal, a moment of it
      ring(rand, 1250 * jitter(rand, 0.04), { decay: 0.18, gain: 0.07, partials: 3, bright: 0.6 }),
    ],
    reverb: 0.55,
    hall: 0.4,
  };
}

/** A great Sunder's sword dragged round through the ground (`seconds` of it): steel grinding on stone, rising as it quickens, over the earth it turns up. */
export function swordDragRecipe(rand = Math.random, { seconds = 0.85 } = {}) {
  const grind = (freq, sweepTo, q, gain, at = 0) => ({ type: 'noise', filter: 'bandpass', freq: freq * jitter(rand, 0.05), q, sweepTo, attack: seconds * 0.55, decay: seconds * 0.5, gain, at });
  const layers = [grind(620, 1500, 3.5, 0.5), grind(1900, 4200, 6, 0.2, 0.05), { type: 'noise', filter: 'lowpass', freq: 260, q: 0.6, attack: seconds * 0.4, decay: seconds * 0.6, gain: 0.6 },
    ring(rand, 540 * jitter(rand, 0.03), { decay: seconds, gain: 0.05, partials: 3, bright: 0.5 })];
  // (what the point catches on)
  for (let i = 0; i < 12; i += 1) layers.push({ type: 'noise', filter: 'bandpass', freq: 900 + rand() * 2400, q: 3, attack: 0.001, decay: 0.03 + rand() * 0.03, gain: 0.12 + rand() * 0.22, at: seconds * Math.sqrt((i + rand()) / 12) });
  return { layers, reverb: 0.25 };
}

/** Under a Sundering blow: the low-frequency weight of it (a deep whump and the air it moves), laid under the hit. */
export function sunderForceRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'tone', wave: 'sine', freq: 72 * jitter(rand, 0.06), slideTo: 30, attack: 0.002, decay: 0.42, gain: 1.0 },
      { type: 'noise', filter: 'lowpass', freq: 300, q: 0.6, attack: 0.002, decay: 0.3, gain: 0.7 },
      { type: 'noise', filter: 'bandpass', freq: 900, q: 0.8, attack: 0.001, decay: 0.08, gain: 0.3 },
    ],
    reverb: 0.3,
  };
}

/**
 * A Sundering slam into the ground: the weight of it (a hard crack, a deep thud) and the rock giving way under it (a
 * crunch, then rubble crumbling and stones skittering down, thinning out, and the low grumble of it settling). No
 * ring: the iron rings only on a knight (sunderRingRecipe).
 */
export function groundSlamRecipe(rand = Math.random, { weight = 1 } = {}) {
  const layers = [
    { type: 'noise', filter: 'highpass', freq: 2200, q: 0.7, attack: 0.0004, decay: 0.03, gain: 0.7 },
    { type: 'tone', wave: 'sine', freq: 92 * jitter(rand, 0.05), slideTo: 34, attack: 0.002, decay: 0.55, gain: 0.95 },
    { type: 'noise', filter: 'lowpass', freq: 360, q: 0.7, attack: 0.002, decay: 0.42, gain: 0.7 },
    // the rock giving way
    { type: 'noise', filter: 'bandpass', freq: 850 * jitter(rand, 0.1), q: 1.3, sweepTo: 280, attack: 0.003, decay: 0.3, gain: 0.55, at: 0.008 },
    { type: 'noise', filter: 'lowpass', freq: 220, q: 0.5, attack: 0.08, decay: 0.8, gain: 0.32, at: 0.05 },
    // a gravelly bed under the falling stones
    { type: 'noise', filter: 'bandpass', freq: 1600, q: 0.9, sweepTo: 700, attack: 0.03, decay: 0.7, gain: 0.16, at: 0.05 },
  ];
  // (a lighter blow, a Plunge's, breaks less of it: fewer stones, and the rumble under them smaller)
  if (weight < 1) for (const layer of layers.slice(1)) { layer.gain *= weight; layer.decay *= 0.6 + 0.4 * weight; }
  const stones = Math.round(24 * weight);
  for (let i = 0; i < stones; i += 1) {
    layers.push({
      type: 'noise', filter: 'bandpass', freq: 500 + rand() * 2600, q: 2 + rand() * 3, attack: 0.001, decay: 0.03 + rand() * 0.07,
      gain: (0.55 - i * 0.017) * (0.6 + rand() * 0.4), at: 0.05 + Math.pow(i / stones, 1.5) * 0.9 + rand() * 0.03,
    });
  }
  return { layers, reverb: 0.45 * weight, hall: 0.25 * weight };
}

// the inharmonic modes of a struck bar of iron (an anvil's clang)
const ANVIL = Object.freeze([[1, 0.24, 1.6], [2.76, 0.2, 1.3], [5.4, 0.14, 1.0], [8.93, 0.08, 0.7], [13.34, 0.04, 0.45]]);

/**
 * A Sundering blow on a knight: iron struck like an anvil, ringing on, its bright ting riding over it (laid over the
 * blow's own sound and its weight). light: the ground's rupture catching them, a smaller, shorter ring.
 */
/** Cracks running up a sword from its point: a run of small sharp ticks, each a little higher, and the steel complaining under them. */
export function bladeCrackRecipe(rand = Math.random) {
  const ticks = Array.from({ length: 9 }, (_, i) => ({ type: 'noise', filter: 'bandpass', freq: (1500 + 330 * i) * jitter(rand, 0.12), q: 3, attack: 0.0005, decay: 0.028 + 0.02 * rand(), gain: 0.75 - 0.045 * i, at: 0.03 + 0.034 * i + 0.014 * rand() }));
  return { layers: [...ticks, { ...ring(rand, 540 * jitter(rand, 0.04), { decay: 0.32, gain: 0.12, partials: 5, bright: 0.9 }), at: 0.03 }], reverb: 0.28 };
}

/** All of the steel coming off it at once, and falling; or (glass) the black glass, thinner and brighter. */
export function bladeShedRecipe(rand = Math.random, { glass = false } = {}) {
  const k = glass ? 1.7 : 1, falling = Array.from({ length: 9 }, (_, i) => ({ ...ring(rand, (glass ? 1350 : 760) * jitter(rand, 0.4), { decay: glass ? 0.1 : 0.16, gain: 0.09 - 0.005 * i, partials: 3 }), at: 0.16 + 0.062 * i + 0.05 * rand() }));
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 1900 * k, q: 0.9, attack: 0.0005, decay: 0.08, gain: 0.95 }, { type: 'noise', filter: 'highpass', freq: 2600 * k, q: 0.7, attack: 0.0005, decay: 0.22, gain: 0.4, at: 0.015 },
    { ...ring(rand, (glass ? 980 : 430) * jitter(rand, 0.04), { decay: 0.5, gain: 0.18, partials: 6, bright: 1 }), at: 0.005 }, ...falling,
  ], reverb: 0.35 };
}

/** Ground going from under somebody: stone grinding on stone, lower and louder the nearer it is to letting go (share: 0..1). */
export function groundSinksRecipe(rand = Math.random, { share = 0.5 } = {}) {
  const k = Math.max(0, Math.min(1, share)), knocks = Array.from({ length: 4 }, (_, i) => ({ type: 'noise', filter: 'bandpass', freq: 760 * jitter(rand, 0.35), q: 2.2, attack: 0.001, decay: 0.05, gain: 0.35 + 0.5 * k, at: 0.05 + i * 0.09 * jitter(rand, 0.3) }));
  return { layers: [{ type: 'noise', filter: 'bandpass', freq: 330 * jitter(rand, 0.1), q: 0.9, sweepTo: 210, attack: 0.06, decay: 0.5, gain: 0.9 + 1.3 * k }, { type: 'tone', wave: 'triangle', freq: 96 * jitter(rand, 0.06), slideTo: 70, attack: 0.05, decay: 0.45, gain: 0.4 + 0.4 * k }, ...knocks], reverb: 0.2 };
}
/** ...and letting go: the slab breaking, and what was on it going a long way down. */
export function groundOpensRecipe(rand = Math.random) {
  const stones = Array.from({ length: 8 }, (_, i) => ({ type: 'noise', filter: 'bandpass', freq: (1250 - 105 * i) * jitter(rand, 0.15), q: 2.4, attack: 0.001, decay: 0.07, gain: 0.8 * (1 - i / 10), at: 0.12 + i * 0.13 + i * i * 0.012 }));
  return { layers: [{ type: 'noise', filter: 'bandpass', freq: 880, q: 0.7, sweepTo: 300, attack: 0.0005, decay: 0.32, gain: 2.4 }, { type: 'tone', wave: 'triangle', freq: 190 * jitter(rand, 0.04), slideTo: 58, attack: 0.001, decay: 0.6, gain: 1 }, { type: 'noise', filter: 'lowpass', freq: 640, q: 0.6, sweepTo: 140, attack: 0.03, decay: 1.3, gain: 1.3, at: 0.05 }, ...stones], reverb: 0.5 };
}
/** The air cut so hard it stays open (a slam that met no ground): the crack of it, the rush going out, and then all of it coming back in and shutting. rushSec: when that is. */
export function airWakeRecipe(rand = Math.random, { rushSec = 0.34 } = {}) {
  const j = jitter(rand, 0.04);
  return { layers: [
    { type: 'noise', filter: 'highpass', freq: 2200, q: 0.7, attack: 0.0004, decay: 0.05, gain: 1.1 },
    { type: 'noise', filter: 'bandpass', freq: 1300 * j, q: 0.8, sweepTo: 360, attack: 0.008, decay: 0.36, gain: 2.3 },
    { type: 'tone', wave: 'triangle', freq: 210 * j, slideTo: 76, attack: 0.002, decay: 0.3, gain: 0.75 },
    // (coming back: rising into it, and stopped dead)
    { type: 'noise', filter: 'bandpass', freq: 380, q: 1, sweepTo: 1500, attack: 0.2, decay: 0.05, gain: 1.7, at: rushSec },
    { type: 'noise', filter: 'bandpass', freq: 700 * j, q: 0.8, attack: 0.0005, decay: 0.09, gain: 1.6, at: rushSec + 0.24 },
    { type: 'tone', wave: 'triangle', freq: 150 * j, slideTo: 62, attack: 0.001, decay: 0.22, gain: 0.8, at: rushSec + 0.24 },
  ], reverb: 0.3 };
}

export function greatBlowRecipe(rand = Math.random) {
  // the blow a great Sunder was all for: the crack of it, the body of it (kept where a small speaker can still give it), then
  // the ground dropping away under that, a beat later, and going on
  const j = jitter(rand, 0.03);
  const layers = [
    { type: 'noise', filter: 'highpass', freq: 1800, q: 0.7, attack: 0.0003, decay: 0.06, gain: 1.5 },
    { type: 'noise', filter: 'bandpass', freq: 620, q: 0.6, sweepTo: 320, attack: 0.001, decay: 0.42, gain: 3.4 },
    { type: 'tone', wave: 'triangle', freq: 240 * j, slideTo: 84, attack: 0.001, decay: 0.34, gain: 1.3 },
    { type: 'tone', wave: 'square', freq: 118 * j, slideTo: 58, attack: 0.001, decay: 0.3, gain: 0.42 },
    { type: 'tone', wave: 'sine', freq: 78 * j, slideTo: 30, attack: 0.004, decay: 0.95, gain: 0.8, at: 0.045 },
    { type: 'tone', wave: 'triangle', freq: 104 * j, slideTo: 52, attack: 0.004, decay: 0.75, gain: 0.75, at: 0.05 },
    { type: 'noise', filter: 'lowpass', freq: 900, q: 0.6, sweepTo: 220, attack: 0.004, decay: 1.0, gain: 1.4, at: 0.045 },
    // and rolling off in every direction
    { type: 'noise', filter: 'lowpass', freq: 240, q: 0.5, attack: 0.25, decay: 1.7, gain: 0.7, at: 0.12 },
    { type: 'noise', filter: 'bandpass', freq: 1500, q: 0.7, sweepTo: 520, attack: 0.02, decay: 1.0, gain: 1.2, at: 0.06 },
  ];
  for (let i = 0; i < 22; i += 1) layers.push({ type: 'noise', filter: 'bandpass', freq: 320 + rand() * 1500, q: 2 + rand() * 2, attack: 0.001, decay: 0.05 + rand() * 0.1, gain: 1.1 * (1 - i / 30) * (0.6 + rand() * 0.4), at: 0.14 + (i / 22) ** 1.3 * 1.1 + rand() * 0.04 });
  return { layers, reverb: 0.6, hall: 0.5 };
}
/** A Cannonize gathering: iron set down in iron, and a low breath rising under it until it goes. */
export function cannonLoadRecipe(rand = Math.random, { release = 0.55 } = {}) {
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 420, q: 1.6, attack: 0.001, decay: 0.09, gain: 0.7 },
    { type: 'tone', wave: 'triangle', freq: 150, slideTo: 92, attack: 0.001, decay: 0.12, gain: 0.45 },
    { ...ring(rand, 610, { decay: 0.2, gain: 0.07, partials: 3, bright: 0.6 }), at: 0.004 },
    { type: 'tone', wave: 'triangle', freq: 70, slideTo: 128, attack: release * 0.8, decay: 0.08, gain: 0.08, at: 0.08 },
    { type: 'noise', filter: 'lowpass', freq: 180, q: 0.7, sweepTo: 420, attack: release * 0.8, decay: 0.08, gain: 0.14, at: 0.08 },
  ], reverb: 0.12 };
}

/** A Cannonize let go (share 0..1: how much Prowess went into it): a muzzle-loader fired in a castle yard. The crack of
 * it, all at once; the boom, which is most of it and drops as it goes; and its report coming back off one wall after another. */
export function cannonFireRecipe(rand = Math.random, { share = 1 } = {}) {
  const j = jitter(rand, 0.04), k = 0.42 + 0.24 * share, up = 1.4 - 0.4 * share, long = 0.55 + 0.45 * share;
  const layers = [
    // the crack: every pitch at once, and gone
    { type: 'noise', filter: 'lowpass', freq: 7000, q: 0.4, attack: 0.0002, decay: 0.028, gain: 3.4 * k },
    { type: 'noise', filter: 'bandpass', freq: 1300, q: 0.5, sweepTo: 420, attack: 0.0004, decay: 0.13, gain: 4.4 * k },
    // the boom: a hard low thump with grit in it, dropping, kept where a small speaker can give it as well
    { type: 'noise', filter: 'lowpass', freq: 620 * up, q: 0.8, sweepTo: 110, attack: 0.001, decay: 0.5 * long, gain: 3.6 * k },
    { type: 'tone', wave: 'square', freq: 132 * up * j, slideTo: 46, attack: 0.001, decay: 0.24 * long, gain: 0.55 * k },
    { type: 'tone', wave: 'triangle', freq: 168 * up * j, slideTo: 50, attack: 0.001, decay: 0.42 * long, gain: 1.35 * k },
    { type: 'tone', wave: 'sine', freq: 74 * up * j, slideTo: 27, attack: 0.012, decay: 0.95 * long, gain: 0.6 * k, at: 0.02 },
    // the air going back in after it
    { type: 'noise', filter: 'lowpass', freq: 380, q: 0.5, sweepTo: 120, attack: 0.05, decay: 1.5 * long, gain: 1.3 * k, at: 0.06 },
  ];
  // and off the walls: each duller, softer and longer than the last
  [[0.17, 0.5, 700], [0.33, 0.36, 480], [0.56, 0.25, 340], [0.86, 0.17, 250]].forEach(([at, much, freq], i) => layers.push(
    { type: 'noise', filter: 'lowpass', freq, q: 0.6, sweepTo: freq * 0.4, attack: 0.008 + 0.012 * i, decay: 0.34 + 0.16 * i, gain: 3.2 * much * k * (0.5 + 0.5 * share), at: at + rand() * 0.02 },
    { type: 'tone', wave: 'triangle', freq: 96 * up, slideTo: 44, attack: 0.012, decay: 0.26 + 0.1 * i, gain: 0.8 * much * k * (0.5 + 0.5 * share), at }));
  return { layers, reverb: 0.35, hall: 0.25 + 0.3 * share };
}
/** ...and landing. */
export function cannonHitRecipe(rand = Math.random, { share = 1 } = {}) {
  const base = groundSlamRecipe(rand, { weight: 0.45 + 0.75 * share }), k = 0.6 + 0.4 * share;
  return { ...base, layers: [...base.layers,
    { type: 'noise', filter: 'bandpass', freq: 640, q: 0.6, sweepTo: 220, attack: 0.001, decay: 0.3, gain: 1.6 * k },
    { type: 'tone', wave: 'triangle', freq: 170 * jitter(rand, 0.04), slideTo: 60, attack: 0.001, decay: 0.3, gain: 0.8 * k },
    ring(rand, 392, { decay: 0.7, gain: 0.12 * k, partials: 3, bright: 0.6 }),
  ] };
}
/** ...and the breath before it, drawn in over `seconds` and cut off: the quiet the blow falls into. */
export function greatBreathRecipe(rand = Math.random, { seconds = 0.34 } = {}) {
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 260, q: 1.1, sweepTo: 1500 * jitter(rand, 0.05), attack: seconds * 0.92, decay: seconds * 0.08, gain: 0.55 },
    { type: 'tone', wave: 'triangle', freq: 70, slideTo: 190, attack: seconds * 0.92, decay: seconds * 0.08, gain: 0.22 },
  ], reverb: 0.1 };
}
export function sunderRingRecipe(rand = Math.random, { light = false } = {}) {
  const base = (light ? 360 : 285) * jitter(rand, 0.04);
  const scale = light ? 0.55 : 1;
  const ring = light ? 0.5 : 1;
  return {
    layers: [
      { type: 'ring', partials: ANVIL.map(([ratio, gain, decay]) => ({ freq: base * ratio * jitter(rand, 0.01), gain: gain * scale * jitter(rand, 0.12), decay: decay * ring * jitter(rand, 0.1) })) },
      { type: 'ring', partials: [{ freq: 2150 * jitter(rand, 0.03), gain: 0.13 * scale, decay: 2.6 * ring }, { freq: 3380 * jitter(rand, 0.03), gain: 0.06 * scale, decay: 1.8 * ring }] },
      { type: 'noise', filter: 'highpass', freq: 3000, q: 0.7, attack: 0.0004, decay: 0.02, gain: 0.35 * scale },
    ],
    reverb: 0.4,
    hall: 0.22,
  };
}

/**
 * The sword drawn (the tutorial's first draw): the blade's run up the scabbard's throat, then a small clean ring as it
 * clears (at `clearSec`), bright and brief: a knight's steel, not a cymbal.
 */
export function swordDrawRecipe(rand = Math.random, { clearSec = 0.16 } = {}) {
  const pitch = jitter(rand, 0.015);
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 2300 * pitch, sweepTo: 5600 * pitch, q: 5, attack: 0.03, decay: clearSec - 0.02, gain: 0.07 },
      { type: 'noise', filter: 'bandpass', freq: 7200, q: 2.5, attack: 0.001, decay: 0.025, gain: 0.05, at: clearSec },
      { type: 'ring', at: clearSec, partials: [
        { freq: 2960 * pitch, gain: 0.045, decay: 0.55 },
        { freq: 4410 * pitch, gain: 0.03, decay: 0.38 },
        { freq: 6230 * pitch, gain: 0.016, decay: 0.24 },
        { freq: 1490 * pitch, gain: 0.014, decay: 0.7 },
      ] },
    ],
    reverb: 0.16,
  };
}

/**
 * The magic hand raised, its rune waking: soft and cool, a little uncanny (two glassy tones a few hertz apart, so they
 * beat, a fifth over them, and a breath of air turning down through it). Quiet: the palm, not the spell.
 */
export function palmRevealRecipe(rand = Math.random, { quick = false } = {}) {
  const base = 660 * jitter(rand, 0.01), length = quick ? 0.5 : 1.3;
  return {
    layers: [
      { type: 'tone', wave: 'sine', freq: base, slideTo: base * 1.035, attack: quick ? 0.06 : 0.28, decay: length, gain: 0.045 },
      { type: 'tone', wave: 'sine', freq: base * 1.011, slideTo: base * 1.04, attack: quick ? 0.08 : 0.34, decay: length, gain: 0.035 },
      { type: 'tone', wave: 'sine', freq: base * 1.5, attack: quick ? 0.1 : 0.45, decay: length * 0.8, gain: 0.016, at: quick ? 0.03 : 0.12 },
      { type: 'tone', wave: 'triangle', freq: base / 2, slideTo: base / 2 * 0.97, attack: quick ? 0.08 : 0.4, decay: length, gain: 0.02 },
      { type: 'noise', filter: 'bandpass', freq: 3400, sweepTo: 1700, q: 6, attack: quick ? 0.05 : 0.3, decay: length * 0.7, gain: 0.018 },
    ],
    reverb: 0.5,
    hall: 0.3,
  };
}

/**
 * A fissure running: a gravelly crackle and a low grumble as it goes; the grumble only while its core is splitting
 * (the first `coreSeconds`), the crackle thinning to small ticks out along the trailing crack.
 */
export function ruptureRunRecipe(rand = Math.random, { seconds = 0.7, coreSeconds = seconds } = {}) {
  const layers = [
    { type: 'noise', filter: 'lowpass', freq: 260, q: 0.6, attack: 0.05, decay: coreSeconds, gain: 0.45 },
  ];
  for (let i = 0; i < 7; i += 1) {
    const at = (i / 7) * seconds + rand() * 0.04;
    const trail = at > coreSeconds;
    layers.push({ type: 'noise', filter: 'bandpass', freq: (trail ? 1900 : 1100) + rand() * 1400, q: 3, attack: 0.001, decay: trail ? 0.02 : 0.03, gain: (0.18 + rand() * 0.12) * (trail ? 0.45 : 1), at });
  }
  return { layers, reverb: 0.3 };
}

/** Balance lost: plate clattering as the knight stumbles, a heavy step caught, the breath knocked out. */
export function staggerBreakRecipe(rand = Math.random) {
  const layers = [
    { type: 'tone', wave: 'sine', freq: 110 * jitter(rand, 0.06), slideTo: 48, attack: 0.002, decay: 0.3, gain: 0.8 },
    { type: 'noise', filter: 'lowpass', freq: 500, q: 0.6, attack: 0.003, decay: 0.22, gain: 0.5 },
    { type: 'noise', filter: 'bandpass', freq: 900, q: 1.2, sweepTo: 420, attack: 0.01, decay: 0.16, gain: 0.18, at: 0.05 },
  ];
  for (let i = 0; i < 4; i += 1) {
    layers.push({ type: 'ring', at: 0.04 + i * (0.06 + rand() * 0.05), partials: [
      { freq: 1900 + rand() * 1800, gain: 0.05 * (1 - i * 0.18), decay: 0.07 },
      { freq: 3200 + rand() * 1600, gain: 0.03 * (1 - i * 0.18), decay: 0.05 },
    ] });
  }
  return { layers, reverb: 0.4, hall: 0.16 };
}

/** Near the break: the harness creaking under strain, low, like a held breath (my own balance only). */
export function staggerStrainRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'tone', wave: 'sine', freq: 58, slideTo: 52, attack: 0.02, decay: 0.2, gain: 0.5 },
      { type: 'noise', filter: 'bandpass', freq: 520 * jitter(rand, 0.1), q: 6, sweepTo: 440, attack: 0.03, decay: 0.2, gain: 0.08 },
    ],
    reverb: 0.1,
  };
}

/** The meter full: a restrained brass note, once (it is ready, not shouting). */
export function ultimateReadyRecipe(rand = Math.random) {
  const base = 392 * jitter(rand, 0.01);
  return {
    layers: [
      { type: 'ring', partials: [{ freq: base, gain: 0.07, decay: 1.1 }, { freq: base * 2.01, gain: 0.035, decay: 0.8 }, { freq: base * 3.02, gain: 0.015, decay: 0.5 }] },
      { type: 'tone', wave: 'sine', freq: base / 2, attack: 0.05, decay: 0.9, gain: 0.08 },
    ],
    reverb: 0.35,
  };
}

/** Something picked up off the ground: a book's pages run under a thumb, or a shield taken by its strap. */
export function findTakenRecipe(rand = Math.random, { shield = false } = {}) {
  if (shield) return { layers: [{ type: 'noise', filter: 'bandpass', freq: 700 * jitter(rand, 0.1), q: 1.2, sweepTo: 340, attack: 0.004, decay: 0.1, gain: 0.4 }, { type: 'tone', wave: 'sine', freq: 128, slideTo: 74, attack: 0.003, decay: 0.13, gain: 0.45 }, { ...ring(rand, 480 * jitter(rand, 0.05), { decay: 0.22, gain: 0.05, partials: 3, bright: 0.5 }), at: 0.05 }], reverb: 0.15 };
  const layers = [];
  let t = 0;
  for (let i = 0; i < 11; i += 1) { layers.push({ type: 'noise', filter: 'bandpass', freq: (2300 + i * 130) * jitter(rand, 0.12), q: 1.1, at: t, attack: 0.002, decay: 0.018 + rand() * 0.012, gain: 0.13 + 0.09 * Math.sin(i / 10 * Math.PI) }); t += 0.021 + rand() * 0.012; }
  layers.push({ type: 'noise', filter: 'lowpass', freq: 420, q: 0.7, at: t + 0.05, attack: 0.002, decay: 0.07, gain: 0.5 });
  return { layers, reverb: 0.12 };
}

/** A helm let down on a pillow; `over`, the case shaken out at the end of it. */
export function pillowRecipe(rand = Math.random, { over = false } = {}) {
  const layers = [{ type: 'noise', filter: 'lowpass', freq: over ? 1300 : 620, q: 0.5, attack: 0.02, decay: over ? 0.12 : 0.24, gain: 0.42 }, { type: 'noise', filter: 'bandpass', freq: 1700 * jitter(rand, 0.1), q: 0.7, at: 0.05, attack: 0.03, decay: 0.16, gain: 0.08 }];
  if (over) for (let i = 1; i < 4; i += 1) layers.push({ type: 'noise', filter: 'bandpass', freq: 900 * jitter(rand, 0.2), q: 0.7, at: i * 0.09, attack: 0.006, decay: 0.06, gain: 0.28 - i * 0.05 });
  return { layers, reverb: 0.08 };
}

/** The brace broken before it took hold: the harness slackening, a dull clank. */
export function ultimateFizzleRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 800, q: 1.5, sweepTo: 280, attack: 0.005, decay: 0.25, gain: 0.3 },
      ring(rand, 210 * jitter(rand, 0.05), { decay: 0.25, gain: 0.1, partials: 3, bright: 0.6 }),
    ],
    reverb: 0.25,
  };
}

// --- Blister Ballet ------------------------------------------------------------------------------------------------

/**
 * The Vortex lit: a breath drawn up into flame (a rush of air rising with the turn as it gathers, a low note climbing
 * under it), done as the spin takes hold. `seconds`: how long the startup lasts.
 */
export function vortexIgniteRecipe(rand = Math.random, { seconds = 0.9 } = {}) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 260 * jitter(rand, 0.06), q: 1.1, sweepTo: 2300, attack: seconds * 0.85, decay: 0.16, gain: 0.3 },
      { type: 'tone', wave: 'sine', freq: 120 * jitter(rand, 0.03), slideTo: 380, attack: seconds * 0.8, decay: 0.18, gain: 0.16 },
      { type: 'noise', filter: 'highpass', freq: 3400, q: 0.6, attack: seconds * 0.9, decay: 0.1, gain: 0.05 },
    ],
    reverb: 0.2,
  };
}

/**
 * The star at the sword's point: the Vortex's own signature. A bright crystalline TING (a hard glassy strike high
 * up), its twinkle a breath later (a second, higher note, as a star catches the light twice), and a short magical
 * resonance under them that rings on a moment. Made to be unmistakable beside everything else in a fight; nothing
 * else in the game uses it.
 */
export function vortexStarRecipe(rand = Math.random) {
  const note = 2637 * jitter(rand, 0.006);
  const strike = (freq, gain, decay, at = 0) => ({
    type: 'ring', at,
    partials: [
      { freq, gain, decay },
      { freq: freq * 2.004, gain: gain * 0.55, decay: decay * 0.6 },
      { freq: freq * 2.99, gain: gain * 0.3, decay: decay * 0.4 },
      { freq: freq * 4.23, gain: gain * 0.14, decay: decay * 0.25 },
    ],
  });
  return {
    layers: [
      // the strike itself: a glassy tick
      { type: 'noise', filter: 'highpass', freq: 7000, q: 0.7, attack: 0.0005, decay: 0.018, gain: 0.3 },
      strike(note, 0.3, 0.75),
      // the twinkle: the same star, a fifth up, a breath later, and once more, fainter
      { type: 'noise', filter: 'highpass', freq: 8000, q: 0.7, attack: 0.0005, decay: 0.012, gain: 0.16, at: 0.085 },
      strike(note * 1.498, 0.2, 0.6, 0.085),
      strike(note * 2.0, 0.1, 0.45, 0.17),
      // the resonance under it: a soft bell an octave and more below, swelling a little and ringing on
      { type: 'ring', partials: [{ freq: note / 3, gain: 0.1, decay: 0.9, attack: 0.02 }, { freq: note / 2, gain: 0.07, decay: 0.7, attack: 0.02 }] },
      { type: 'tone', wave: 'sine', freq: note / 6, attack: 0.03, decay: 0.5, gain: 0.07 },
    ],
    reverb: 0.5,
    hall: 0.25,
  };
}

/** The fire catching as the spin takes hold: a soft, heavy whoomph. */
export function vortexCatchRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'lowpass', freq: 900 * jitter(rand, 0.08), q: 0.6, sweepTo: 220, attack: 0.02, decay: 0.42, gain: 0.55 },
      { type: 'tone', wave: 'sine', freq: 112 * jitter(rand, 0.04), slideTo: 54, attack: 0.01, decay: 0.34, gain: 0.5 },
      { type: 'noise', filter: 'bandpass', freq: 1700, q: 0.9, sweepTo: 700, attack: 0.03, decay: 0.3, gain: 0.16 },
    ],
    reverb: 0.3,
  };
}

/**
 * One turn of the burning blade: the edge cutting the air as it comes round (a short rising rush) and the flame
 * fluttering after it. Played once a turn, so the spin has a beat rather than a roar. `rate`: how fast it is turning
 * (radians a second): faster, the rush is shorter, higher and a little quieter (many turns a second must not become
 * one unbroken noise); slower, it is longer, lower and heavier.
 */
export function vortexWhooshRecipe(rand = Math.random, { rate = 2 * Math.PI * 3.25 } = {}) {
  const turns = Math.max(1.5, Math.min(5, rate / (2 * Math.PI)));
  const pace = turns / 3.25;
  const low = 430 * pace ** 0.6 * jitter(rand, 0.1);
  const length = 1 / Math.max(0.75, pace);
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: low, q: 1.5, sweepTo: low * 3.6, attack: 0.07 * length, decay: 0.11 * length, gain: 0.3 / pace ** 0.5 },
      { type: 'noise', filter: 'lowpass', freq: 340 * jitter(rand, 0.1), q: 0.7, attack: 0.05 * length, decay: 0.13 * length, gain: 0.2 / pace },
    ],
    reverb: 0.06,
  };
}

/**
 * A Vortex's fire let go. `size` (beside a Fireball: an ember 0.45, the fire's own 0.9): an ember is a small spit; the
 * larger are real launches, lower and fuller, with a thump of air behind them.
 */
export function emberRecipe(rand = Math.random, { size = 0.45 } = {}) {
  const weight = Math.max(0, Math.min(1, (size - 0.45) / 0.45));
  const layers = [
    { type: 'noise', filter: 'bandpass', freq: (1300 - 500 * weight) * jitter(rand, 0.12), q: 1.2, sweepTo: 480 - 200 * weight, attack: 0.004, decay: 0.1 + 0.1 * weight, gain: 0.3 + 0.12 * weight },
    { type: 'tone', wave: 'triangle', freq: (560 - 240 * weight) * jitter(rand, 0.08), slideTo: 210 - 90 * weight, attack: 0.003, decay: 0.09 + 0.07 * weight, gain: 0.1 + 0.06 * weight },
  ];
  if (weight > 0.2) {
    // the air it pushes, and the roar of it going
    layers.push({ type: 'tone', wave: 'sine', freq: 120 * jitter(rand, 0.06), slideTo: 55, attack: 0.004, decay: 0.16, gain: 0.34 * weight });
    layers.push({ type: 'noise', filter: 'lowpass', freq: 520, q: 0.6, sweepTo: 200, attack: 0.01, decay: 0.2, gain: 0.26 * weight });
  }
  return { layers, reverb: 0.1 + 0.08 * weight };
}

/**
 * A Vortex's fire bursting. An ember: a short crack and puff. The larger: a real burst, with a low thump under the
 * crack, the fire's own the heaviest (still a size down from a Fireball's roar).
 */
export function emberImpactRecipe(rand = Math.random, { size = 0.45 } = {}) {
  const weight = Math.max(0, Math.min(1, (size - 0.45) / 0.45));
  const layers = [
    { type: 'noise', filter: 'highpass', freq: 2200 * jitter(rand, 0.1), q: 0.7, attack: 0.001, decay: 0.04, gain: 0.3 + 0.12 * weight },
    { type: 'noise', filter: 'lowpass', freq: (700 + 300 * weight) * jitter(rand, 0.1), q: 0.6, sweepTo: 240 - 90 * weight, attack: 0.004, decay: 0.2 + 0.16 * weight, gain: 0.42 + 0.2 * weight },
    { type: 'tone', wave: 'sine', freq: (130 - 40 * weight) * jitter(rand, 0.06), slideTo: 60 - 22 * weight, attack: 0.003, decay: 0.14 + 0.16 * weight, gain: 0.3 + 0.45 * weight },
  ];
  // the flame breaking up after it
  if (weight > 0.2) layers.push({ type: 'noise', filter: 'bandpass', freq: 1500 * jitter(rand, 0.1), q: 0.9, sweepTo: 600, attack: 0.02, decay: 0.24, gain: 0.14 * weight, at: 0.03 });
  return { layers, reverb: 0.2 + 0.1 * weight };
}

/**
 * A Vortex's blade clipping stone as it comes round: a short bright SHING of steel skating off it and a knock, lighter
 * and quicker than a blade stopped dead (wallClangRecipe): the spin goes on.
 */
export function vortexScrapeRecipe(rand = Math.random) {
  const note = 1450 * jitter(rand, 0.12);
  return {
    layers: [
      { type: 'noise', filter: 'highpass', freq: 3000 * jitter(rand, 0.1), q: 0.7, attack: 0.001, decay: 0.03, gain: 0.34 },
      { type: 'noise', filter: 'bandpass', freq: 3800 * jitter(rand, 0.1), q: 2.4, sweepTo: 2200, attack: 0.003, decay: 0.11, gain: 0.2 },
      ring(rand, note, { decay: 0.3, gain: 0.13, partials: 4, bright: 0.85 }),
      { type: 'tone', wave: 'sine', freq: 190 * jitter(rand, 0.08), slideTo: 90, attack: 0.002, decay: 0.07, gain: 0.3 },
    ],
    reverb: 0.25,
  };
}

/** The burning blade biting a body as it comes round: a sword's cut with the fire's hiss on it. */
export function vortexCutRecipe(rand = Math.random) {
  const cut = swordHitRecipe(rand, { strike: 0, quality: 0.9 });
  cut.layers.push({ type: 'noise', filter: 'highpass', freq: 3800 * jitter(rand, 0.1), q: 0.8, attack: 0.004, decay: 0.12, gain: 0.16 });
  return cut;
}

/** The Vortex run out: the spin winding down (a rush falling away) and the fire guttering. */
export function vortexEndRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 1600 * jitter(rand, 0.08), q: 1.1, sweepTo: 240, attack: 0.03, decay: 0.6, gain: 0.44 },
      { type: 'tone', wave: 'sine', freq: 300 * jitter(rand, 0.04), slideTo: 90, attack: 0.02, decay: 0.55, gain: 0.2 },
      { type: 'noise', filter: 'lowpass', freq: 420, q: 0.6, attack: 0.05, decay: 0.45, gain: 0.3, at: 0.1 },
    ],
    reverb: 0.2,
  };
}

/**
 * Whirl Like the Wind: a 360-degree aerodynamic spinning swoosh of rushing air,
 * accompanied by the thin whistling ring of the circling blade edge.
 * When rising on Gale Garner, an ascending wind draft carries the whoosh upward.
 */
export function whirlSpinRecipe(rand = Math.random, { revolution = 0, gale = false } = {}) {
  const baseFreq = (460 + Math.min(220, revolution * 35)) * jitter(rand, 0.08);
  const sweepEnd = (gale ? baseFreq * 3.4 : baseFreq * 2.2) * jitter(rand, 0.06);
  const whistle = (2600 + Math.min(600, revolution * 80)) * jitter(rand, 0.07);
  const layers = [
    // The rushing centrifugal swoosh of air
    { type: 'noise', filter: 'bandpass', freq: baseFreq, q: 1.4, sweepTo: sweepEnd, attack: 0.03, decay: 0.28, gain: 0.52 },
    // Blade edge whistling through the arc
    { type: 'noise', filter: 'bandpass', freq: whistle, q: 6.5, sweepTo: whistle * 1.3, attack: 0.04, decay: 0.22, gain: 0.14, at: 0.02 },
    // Low rotational air displacement
    { type: 'noise', filter: 'lowpass', freq: 220, q: 0.8, attack: 0.02, decay: 0.26, gain: 0.32 },
  ];
  if (gale) {
    // Rising draft: high airy lift rush
    layers.push({ type: 'noise', filter: 'bandpass', freq: 1100 * jitter(rand, 0.08), q: 2.2, sweepTo: 3400, attack: 0.05, decay: 0.32, gain: 0.38, at: 0.03 });
  }
  return { layers, reverb: 0.14 };
}

/**
 * Rigid Riposte - Stance Start / Twinkle:
 * A subtle, crystalline star glint chime catching the blade tip near the start of the brace,
 * anchored by the quiet metallic ring of poised steel.
 */
export function riposteTwinkleRecipe(rand = Math.random) {
  const chime = 4200 * jitter(rand, 0.04);
  return {
    layers: [
      // Delicate silvery star chime
      { type: 'ring', partials: [
        { freq: chime, gain: 0.18, decay: 0.26 },
        { freq: chime * 1.33, gain: 0.12, decay: 0.22 },
        { freq: chime * 1.78, gain: 0.08, decay: 0.18 },
        { freq: chime * 2.25, gain: 0.05, decay: 0.14 },
      ]},
      // Unsheathe / blade alignment glint
      { type: 'noise', filter: 'highpass', freq: 5600 * jitter(rand, 0.08), q: 2.2, attack: 0.001, decay: 0.03, gain: 0.24 },
      // Subtle metallic body ring
      ring(rand, 1180, { decay: 0.35, gain: 0.11, partials: 3, bright: 1.2 }),
    ],
    reverb: 0.22,
    hall: 0.1,
  };
}

/**
 * Spells & Chivalry turning a blow aside by itself, under the parry's own ring: steel slammed shut across it. A short
 * hard clang, and the weight of it taken.
 */
export function automaticParryRecipe(rand = Math.random) {
  return {
    layers: [
      ...clang(rand, 700, { gain: 0.1, decay: 0.32, partials: 8 }),
      { type: 'tone', wave: 'sine', freq: 165 * jitter(rand, 0.05), slideTo: 58, attack: 0.001, decay: 0.15, gain: 0.6 },
    ],
    reverb: 0.26,
  };
}

/**
 * Rigid Riposte - Forward Stab:
 * A subtle slight whoosh as the blade thrusts forward through air. Focused, clean, not heavy.
 */
export function riposteThrustRecipe(rand = Math.random) {
  const low = 520 * jitter(rand, 0.08);
  return {
    layers: [
      // Subtle aerodynamic thrust rush
      { type: 'noise', filter: 'bandpass', freq: low, q: 1.8, sweepTo: low * 2.4, attack: 0.02, decay: 0.16, gain: 0.34 },
      // Fine blade edge hiss
      { type: 'noise', filter: 'bandpass', freq: 3400 * jitter(rand, 0.06), q: 6.0, sweepTo: 2200, attack: 0.015, decay: 0.11, gain: 0.12, at: 0.01 },
    ],
    reverb: 0.08,
  };
}

/**
 * Rigid Riposte - Specialized Parry:
 * The signature parry sound when Rigid Riposte intercepts an incoming strike:
 * An uncompromising, unyielding steel impact with a distinctive singing chime and long golden sustain.
 */
export function rigidRiposteParryRecipe(rand = Math.random) {
  const sing = 1480 * jitter(rand, 0.03);
  return {
    layers: [
      // The sharp rigid clash
      { type: 'noise', filter: 'highpass', freq: 6400 * jitter(rand, 0.06), q: 1.2, attack: 0.0003, decay: 0.016, gain: 0.85 },
      // Solid steel bind (no give)
      { type: 'noise', filter: 'bandpass', freq: 3200 * jitter(rand, 0.08), q: 5.0, sweepTo: 4800, attack: 0.002, decay: 0.08, gain: 0.42, at: 0.005 },
      // Unyielding blade singing high
      ring(rand, sing, { decay: 1.55, gain: 0.32, bright: 1.45 }),
      { ...ring(rand, sing * 1.5, { decay: 0.95, gain: 0.14, partials: 4, bright: 1.3 }), at: 0.008 },
      // Star shimmer overtone
      { type: 'ring', partials: [
        { freq: 4950 * jitter(rand, 0.03), gain: 0.11, decay: 0.45 },
        { freq: 7420 * jitter(rand, 0.03), gain: 0.06, decay: 0.32 },
      ], at: 0.004 },
    ],
    reverb: 0.52,
    hall: 0.22,
  };
}

/**
 * Bi-Bye-llista "A Sharp Turn" mechanical turning and spinning sound:
 * Rapid gear teeth ratchet chattering, heavy pivot torque, and the aerodynamic whir
 * of the massive bow assembly spinning 360 degrees.
 */
export function bibyeSharpTurnRecipe(rand = Math.random) {
  return {
    layers: [
      // Carriage pivot thud and torque rush
      { type: 'noise', filter: 'bandpass', freq: 420 * jitter(rand, 0.08), q: 1.2, sweepTo: 220, attack: 0.005, decay: 0.38, gain: 0.65 },
      { type: 'tone', wave: 'sine', freq: 110 * jitter(rand, 0.04), slideTo: 45, attack: 0.004, decay: 0.28, gain: 0.55 },
      // Mechanical ratchet spinning clicks
      ...Array.from({ length: 11 }, (_, i) => ({
        type: 'noise', filter: 'highpass', freq: (2100 + (i % 3) * 350) * jitter(rand, 0.05),
        q: 1.5, attack: 0.001, decay: 0.022, gain: 0.26 * (1 - i / 18), at: 0.025 + i * 0.035,
      })),
      // Spinning bow arms air whoosh
      { type: 'noise', filter: 'bandpass', freq: 1150 * jitter(rand, 0.08), q: 2.2, sweepTo: 2400, attack: 0.02, decay: 0.36, gain: 0.42, at: 0.03 },
      // Metallic gear tooth resonance
      ring(rand, 520, { decay: 0.48, gain: 0.16, partials: 4 }),
    ],
    reverb: 0.28,
  };
}

// Rigid Riposte, landed: a thrust, not a cut. The point punches through plate in one sharp instant (a hard, narrow
// crack and a short metallic tick), and the whole lunging body arrives behind it (a deep, quick thud), then a brief,
// darker ring than a cut's: the steel driven in rather than drawn across. A grazing thrust skates off the plate.
export function riposteHitRecipe(rand = Math.random, { clean = true } = {}) {
  const bite = clean ? 1 : 0.6;
  const layers = [
    // the point's punch through the plate
    { type: 'noise', filter: 'highpass', freq: 3200 * jitter(rand, 0.08), q: 0.9, attack: 0.0008, decay: 0.022, gain: 0.7 * bite },
    { type: 'tone', wave: 'triangle', freq: 1900 * jitter(rand, 0.05), slideTo: 900, attack: 0.001, decay: 0.03, gain: 0.22 * bite },
    // plate and mail giving way round it (narrower and shorter than a cut's crunch)
    { type: 'noise', filter: 'bandpass', freq: 850 * jitter(rand, 0.1), q: 2.2, sweepTo: 420, attack: 0.002, decay: 0.07, gain: 0.45 * bite },
    // the lunging body arriving behind the point
    { type: 'tone', wave: 'sine', freq: 120 * jitter(rand, 0.06), slideTo: 44, attack: 0.002, decay: 0.16, gain: 0.95 },
    { type: 'noise', filter: 'lowpass', freq: 300, q: 0.6, attack: 0.002, decay: 0.1, gain: 0.4 },
    // the steel driven in: a short, dark ring
    ring(rand, 380 * jitter(rand, 0.04), { decay: 0.32, gain: 0.14, bright: 0.55 }),
  ];
  if (!clean) layers.push({ type: 'noise', filter: 'bandpass', freq: 3000 * jitter(rand, 0.1), q: 2, sweepTo: 1600, attack: 0.004, decay: 0.12, gain: 0.2 });
  return { layers, reverb: 0.26 };
}

/**
 * A blow the shield takes: the board's knock and the low boom behind it, its steel face ringing short over them. Lower
 * and rounder than a sword's Guard (blockRecipe), so a knight hears which of the two it was. share: how near it is to
 * giving way (1 fresh, 0 gone): a worn one cracks.
 */
export function shieldHitRecipe(rand = Math.random, { share = 1, heavy = false } = {}) {
  const worn = 1 - Math.max(0, Math.min(1, share));
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 1500 * jitter(rand, 0.1), q: 1.1, attack: 0.001, decay: 0.035, gain: 0.5 },
      { type: 'tone', wave: 'triangle', freq: 205 * jitter(rand, 0.07), slideTo: 105, attack: 0.001, decay: 0.14, gain: 0.55 },
      { type: 'tone', wave: 'sine', freq: (heavy ? 88 : 112) * jitter(rand, 0.06), slideTo: 44, attack: 0.002, decay: heavy ? 0.26 : 0.18, gain: 0.6 },
      ring(rand, 470 * jitter(rand, 0.06), { decay: 0.26, gain: 0.15, partials: 5, bright: 0.95 }),
      ...(worn > 0.45 ? [
        { type: 'noise', filter: 'bandpass', freq: 2300 * jitter(rand, 0.15), q: 2.4, attack: 0.001, decay: 0.03, gain: 0.5 * worn, at: 0.03 + rand() * 0.02 },
        { type: 'noise', filter: 'bandpass', freq: 1700 * jitter(rand, 0.15), q: 2.4, attack: 0.001, decay: 0.045, gain: 0.4 * worn, at: 0.075 + rand() * 0.03 },
      ] : []),
    ],
    reverb: 0.28,
  };
}

/** A shield giving way: the boards splitting one after another, its steel tearing, the pieces coming down. */
export function shieldBreakRecipe(rand = Math.random) {
  const cracks = [0, 0.028, 0.07, 0.13].map((at, i) => ({ type: 'noise', filter: 'bandpass', freq: (2100 - i * 320) * jitter(rand, 0.12), q: 1.7, attack: 0.001, decay: 0.05 + i * 0.012, gain: 0.75 - i * 0.1, at }));
  const falling = [0.34, 0.46, 0.55, 0.71].map((at) => ({ ...ring(rand, 620 * jitter(rand, 0.35), { decay: 0.13, gain: 0.07, partials: 3 }), at: at + rand() * 0.05 }));
  return {
    layers: [
      ...cracks, ...falling,
      { type: 'tone', wave: 'sine', freq: 92, slideTo: 38, attack: 0.002, decay: 0.32, gain: 0.7 },
      { ...ring(rand, 290 * jitter(rand, 0.05), { decay: 0.6, gain: 0.2, partials: 6, bright: 1 }), at: 0.01 },
      { type: 'noise', filter: 'lowpass', freq: 700, q: 0.6, attack: 0.004, decay: 0.26, gain: 0.45, at: 0.02 },
    ],
    reverb: 0.4,
  };
}

/** A knight rusting through where he stands (rustedToDust.mjs): it creeps up him, ticking and groaning, is still, and a stiff wind takes him. */
export function rustThroughRecipe(rand = Math.random) {
  const ticks = Array.from({ length: 11 }, (_, i) => ({ type: 'noise', filter: 'bandpass', freq: (1500 + 1900 * rand()), q: 3.2, attack: 0.001, decay: 0.022 + rand() * 0.03, gain: 0.16 + 0.03 * i, at: 0.05 + 0.8 * (i / 11) ** 0.8 + rand() * 0.03 }));
  return {
    layers: [
      ...ticks,
      { type: 'tone', wave: 'sawtooth', freq: 74 * jitter(rand, 0.06), slideTo: 118, attack: 0.18, decay: 0.55, gain: 0.07, at: 0.12 },
      { type: 'noise', filter: 'bandpass', freq: 380, q: 0.8, sweepTo: 1500, attack: 0.3, decay: 0.75, gain: 0.5, at: 1.02 },
      { type: 'noise', filter: 'highpass', freq: 3600, q: 0.6, attack: 0.25, decay: 0.7, gain: 0.13, at: 1.14 },
    ],
    reverb: 0.3,
  };
}

/** A knight taken up in light (ascent.mjs): a chord opening as it fills him, and a breath of air after it. how: 'giver' (slow, whole) or 'taken' (quick). */
export function ascentRecipe(rand = Math.random, { how = 'giver' } = {}) {
  const slow = how === 'giver' ? 1 : 0.6, root = 392 * jitter(rand, 0.01);
  const chord = [1, 1.25, 1.5, 2, 2.5, 3].map((k, i) => ({ type: 'tone', wave: 'sine', freq: root * k, slideTo: root * k * 1.012, attack: 0.16 * slow + i * 0.05 * slow, decay: (1.5 - i * 0.12) * slow, gain: 0.13 / (1 + i * 0.35), at: i * 0.11 * slow }));
  return {
    layers: [
      ...chord,
      { type: 'noise', filter: 'bandpass', freq: 900, q: 0.7, sweepTo: 4200, attack: 0.7 * slow, decay: 0.8 * slow, gain: 0.16, at: 0.5 * slow },
      ...Array.from({ length: 7 }, (_, i) => ({ type: 'tone', wave: 'sine', freq: 2100 + 2200 * rand(), attack: 0.002, decay: 0.12 + rand() * 0.16, gain: 0.025, at: slow * (0.9 + i * 0.14 + rand() * 0.06) })),
    ],
    reverb: 0.55,
  };
}

/** The glass and everything on it coming down with me (ui/rustView.mjs shatterHud). */
export function glassFallsRecipe(rand = Math.random) {
  const bits = Array.from({ length: 13 }, (_, i) => ({ type: 'tone', wave: 'sine', freq: 2300 + 3600 * rand(), attack: 0.001, decay: 0.05 + rand() * 0.13, gain: 0.05 + rand() * 0.05, at: 0.2 + 0.95 * (i / 13) + rand() * 0.06 }));
  return {
    layers: [
      { type: 'noise', filter: 'highpass', freq: 3100, q: 0.7, attack: 0.001, decay: 0.16, gain: 0.55 },
      { type: 'noise', filter: 'bandpass', freq: 1900 * jitter(rand, 0.1), q: 1.6, attack: 0.001, decay: 0.07, gain: 0.5, at: 0.015 },
      { type: 'tone', wave: 'sine', freq: 130, slideTo: 48, attack: 0.002, decay: 0.2, gain: 0.4 }, ...bits,
    ],
    reverb: 0.3,
  };
}

/** A shield driven into somebody: a door shut on him. kind: 'body', 'guard' or 'steel', what it met. */
export function shieldBashRecipe(rand = Math.random, { kind = 'body' } = {}) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 980 * jitter(rand, 0.08), q: 0.9, attack: 0.001, decay: 0.06, gain: 0.7 },
      { type: 'tone', wave: 'sine', freq: 118 * jitter(rand, 0.05), slideTo: 42, attack: 0.002, decay: 0.24, gain: 0.85 },
      { type: 'tone', wave: 'triangle', freq: 240 * jitter(rand, 0.05), slideTo: 120, attack: 0.001, decay: 0.1, gain: 0.45 },
      { ...ring(rand, 540 * jitter(rand, 0.05), { decay: kind === 'body' ? 0.4 : 0.6, gain: kind === 'body' ? 0.17 : 0.26, partials: 6, bright: 1.05 }), at: 0.003 },
    ],
    reverb: 0.3,
  };
}

/** The sword thrown: the arm's heave, and a thin whistle going away from him. draw: how far back it was, 0..1. */
export function swordThrowRecipe(rand = Math.random, { draw = 0 } = {}) {
  const k = 0.75 + 0.4 * draw;
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 420 * jitter(rand, 0.08), q: 1, sweepTo: 2300, attack: 0.012, decay: 0.13, gain: 0.55 * k },
      { type: 'noise', filter: 'lowpass', freq: 260, q: 0.7, attack: 0.008, decay: 0.12, gain: 0.35 * k },
      { type: 'noise', filter: 'bandpass', freq: 3900 * jitter(rand, 0.05), q: 9, sweepTo: 2100, attack: 0.04, decay: 0.34, gain: 0.16 * k, at: 0.05 },
      { ...ring(rand, 1850 * jitter(rand, 0.03), { decay: 0.4, gain: 0.05, partials: 3, bright: 1.2 }), at: 0.03 },
    ],
    reverb: 0.14,
  };
}

/** A shield thrown: a heavy thing let go, then the air chopped by its turning. */
export function shieldThrowRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'noise', filter: 'bandpass', freq: 520 * jitter(rand, 0.1), q: 0.9, sweepTo: 1500, attack: 0.02, decay: 0.16, gain: 0.5 },
      ...[0.1, 0.23, 0.36, 0.49].map((at, i) => ({ type: 'noise', filter: 'bandpass', freq: 760 * jitter(rand, 0.06), q: 2.2, sweepTo: 1100, attack: 0.03, decay: 0.07, gain: 0.3 - i * 0.06, at })),
    ],
    reverb: 0.12,
  };
}

/** A shield come back to the hand, or set down on the ground (`down`): leather and wood, or a heavy foot of iron. */
export function shieldTakenRecipe(rand = Math.random, { down = false } = {}) {
  return {
    layers: [
      { type: 'tone', wave: 'triangle', freq: (down ? 120 : 210) * jitter(rand, 0.06), slideTo: down ? 58 : 130, attack: 0.001, decay: down ? 0.18 : 0.09, gain: 0.6 },
      { type: 'noise', filter: 'lowpass', freq: down ? 460 : 1200, q: 0.7, attack: 0.002, decay: down ? 0.12 : 0.06, gain: 0.5 },
      { ...ring(rand, (down ? 340 : 760) * jitter(rand, 0.05), { decay: down ? 0.3 : 0.14, gain: 0.08, partials: 4 }), at: 0.006 },
    ],
    reverb: down ? 0.3 : 0.14,
  };
}

/** Riding one: it comes down under him and grinds away over the stones, slower and slower. */
export function shieldSlideRecipe(rand = Math.random) {
  return {
    layers: [
      { type: 'tone', wave: 'triangle', freq: 170 * jitter(rand, 0.06), slideTo: 90, attack: 0.001, decay: 0.12, gain: 0.5 },
      { type: 'noise', filter: 'bandpass', freq: 2100 * jitter(rand, 0.06), q: 0.8, sweepTo: 640, attack: 0.05, decay: 1.25, gain: 0.34, at: 0.03 },
      { type: 'noise', filter: 'bandpass', freq: 420, q: 0.8, sweepTo: 190, attack: 0.04, decay: 1.15, gain: 0.32, at: 0.03 },
    ],
    reverb: 0.16,
  };
}
