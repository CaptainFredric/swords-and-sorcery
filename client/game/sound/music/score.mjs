// The music of Castleward, written out. Three pieces and four stingers, all in D so they sit with the bell of the keep:
//
//   Decideyard (menus; 'hall'): D dorian, 3/4, slow. A lute and a drone; the melody passes between harp and flute;
//     a choir and a frame drum join in the second strain, and a quiet strain lets it breathe before it comes round.
//   Sheer Stabbornness (fights; 'battle'): D minor, 6/8 at a gallop over the old i-VII-VI-V descent. A drone and the lute always;
//     the drums join once blades are out (intensity 1) with Aden's march, two bars of it, the horn melody and choir when the fight is on (intensity 2).
//     It is recorded, with its own drums (recordedSong.mjs); the notes here play where the recording cannot be had.
//   The Keep Holds (fights, the other half of the time): D minor, 4/4, a march. The lute drives eighths under a drone;
//     march drums and the flute's tune come in once blades are out, the horn doubling it below and the choir on the
//     second strain when the fight is on; a breath of drums alone before it comes round.
//
// Plain data and generators, so tests can check every note; the MusicPlayer turns bars into sound. An event is
//   { inst, midi (or a list for chords), beat (from the bar's start), beats (length), vel 0..1, layer (0-2), pan }
// (and, for a drum, tune: how much higher than its own pitch it is struck).

import { SHEER_STABBORNNESS } from './recordedSong.mjs';

const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToMidi(name) {
  const match = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!match) throw new Error(`Bad note ${name}`);
  const [, letter, accidental, octave] = match;
  return 12 * (Number(octave) + 1) + LETTERS[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
}

export const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** "D5:1 A4:.5 r:.5 | ..." -> bars of { midi (null for a rest), beats }. */
export function parseLine(text) {
  return text.split('|').map((bar) => bar.trim().split(/\s+/).filter(Boolean).map((token) => {
    const [note, beats] = token.split(':');
    return { midi: note === 'r' ? null : noteToMidi(note), beats: Number(beats) };
  }));
}

const voicing = (names) => names.map(noteToMidi);

// lute voicings (bass, fifth, octave, third) and close choir voicings; parallel motion is the medieval sound
export const CHORDS = Object.freeze({
  Dm: { lute: voicing(['D3', 'A3', 'D4', 'F4']), choir: voicing(['D3', 'F3', 'A3']) },
  C: { lute: voicing(['C3', 'G3', 'C4', 'E4']), choir: voicing(['C3', 'E3', 'G3']) },
  G: { lute: voicing(['G2', 'D3', 'G3', 'B3']), choir: voicing(['D3', 'G3', 'B3']) },
  F: { lute: voicing(['F2', 'C3', 'F3', 'A3']), choir: voicing(['C3', 'F3', 'A3']) },
  Am: { lute: voicing(['A2', 'E3', 'A3', 'C4']), choir: voicing(['C3', 'E3', 'A3']) },
  Bb: { lute: voicing(['Bb2', 'F3', 'Bb3', 'D4']), choir: voicing(['D3', 'F3', 'Bb3']) },
  A: { lute: voicing(['A2', 'E3', 'A3', 'C#4']), choir: voicing(['C#3', 'E3', 'A3']) },
  Gm: { lute: voicing(['G2', 'D3', 'G3', 'Bb3']), choir: voicing(['D3', 'G3', 'Bb3']) },
  D: { lute: voicing(['D3', 'A3', 'D4', 'F#4']), choir: voicing(['D3', 'F#3', 'A3']) },
});

export const HALL = Object.freeze({
  name: 'hall',
  bpm: 72,
  beatsPerBar: 3,
  hall: 0.55,
  scale: 'D dorian',
  chords: {
    intro: ['Dm', 'C', 'G', 'Dm'],
    A: ['Dm', 'C', 'Dm', 'G', 'F', 'C', 'Am', 'Dm'],
    B: ['F', 'C', 'Dm', 'Am', 'F', 'G', 'C', 'Dm'],
    rest: ['Dm', 'Dm', 'C', 'Dm'],
  },
  melody: {
    A: parseLine('A4:1 D5:1 E5:1 | E5:1.5 D5:.5 C5:1 | D5:2 A4:1 | B4:1.5 C5:.5 D5:1 | C5:1 A4:1 F4:1 | G4:1 C5:1 E5:1 | D5:1.5 C5:.5 A4:1 | D5:3'),
    B: parseLine('F5:1 E5:.5 D5:.5 C5:1 | E5:1.5 D5:.5 E5:1 | F5:1 A5:1 F5:1 | E5:2 C5:1 | A4:1 C5:1 F5:1 | D5:1.5 B4:.5 G4:1 | G5:1 E5:1 C5:1 | D5:3'),
    A2: parseLine('A4:1 D5:1 E5:1 | E5:1.5 D5:.5 C5:1 | D5:2 A4:1 | B4:1.5 C5:.5 D5:1 | C5:1 A4:1 F4:1 | G4:1 C5:1 E5:1 | D5:1.5 C5:.5 A4:1 | D5:1 A4:1 D4:1'),
  },
});

export const BATTLE = Object.freeze({
  name: 'battle',
  bpm: 252,
  beatsPerBar: 6,
  hall: 0.35,
  scale: 'D minor',
  chords: {
    A: ['Dm', 'C', 'Bb', 'A', 'Dm', 'C', 'Bb', 'A'],
    B: ['Gm', 'Dm', 'Bb', 'A', 'Gm', 'Dm', 'A', 'A'],
  },
  melody: {
    A: parseLine('D5:3 E5:2 F5:1 | E5:3 D5:2 C5:1 | D5:3 Bb4:3 | A4:6 | F5:3 G5:2 A5:1 | G5:3 F5:2 E5:1 | F5:2 E5:1 D5:3 | E5:3 C#5:3'),
    call: parseLine('D4:1 r:1 D4:1 G4:3 | A4:6 | r:6 | r:6 | D4:1 r:1 D4:1 G4:3 | F4:3 A4:3 | A4:6 | r:6'),
  },
});

export const MARCH = Object.freeze({
  name: 'march',
  bpm: 108,
  beatsPerBar: 4,
  hall: 0.4,
  scale: 'D minor',
  chords: {
    intro: ['Dm', 'Dm', 'Bb', 'A'],
    A: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'F', 'Gm', 'A'],
    B: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Gm', 'A'],
    breath: ['Dm', 'Bb', 'C', 'A'],
  },
  melody: {
    A: parseLine('D5:1.5 E5:.5 F5:1 D5:1 | A5:2 G5:1 F5:1 | F5:1.5 E5:.5 D5:1 F5:1 | E5:2 C5:2 | D5:1.5 E5:.5 F5:1 A5:1 | C6:2 A5:1 F5:1 | Bb5:1.5 A5:.5 G5:1 D5:1 | E5:1 C#5:1 A4:2'),
    B: parseLine('A5:1 G5:.5 F5:.5 C5:2 | G5:1 E5:1 C5:1 E5:1 | F5:1.5 E5:.5 D5:2 | D5:1 F5:1 Bb5:2 | A5:1.5 G5:.5 F5:1 A5:1 | G5:2 E5:1 G5:1 | D6:1 Bb5:1 G5:1 Bb5:1 | A5:1 E5:1 C#5:1 A4:1'),
  },
});

export const VIGIL = Object.freeze({
  name: 'vigil',
  bpm: 120,
  beatsPerBar: 4,
  hall: 0.42,
  scale: 'D minor',
  chords: {
    intro: ['Dm', 'Bb', 'C', 'Dm'],
    A: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Gm', 'A', 'Dm'],
    B: ['F', 'C', 'Dm', 'Bb', 'Gm', 'Dm', 'A', 'A'],
    fanfare: ['Dm', 'F', 'C', 'Dm', 'Bb', 'F', 'A', 'Dm'],
    rest: ['Dm', 'Bb', 'C', 'Dm'],
  },
  melody: {
    A: parseLine('D5:1 F5:1 A5:1.5 G5:.5 | F5:1.5 D5:.5 C5:1 E5:1 | F5:2 A5:1 C6:1 | G5:3 E5:1 | D5:1.5 E5:.5 F5:1 A5:1 | Bb5:2 G5:1 D5:1 | E5:1.5 F5:.5 E5:1 C#5:1 | D5:4'),
    B: parseLine('A5:2 F5:1 C5:1 | E5:2 G5:2 | F5:1.5 E5:.5 D5:2 | D5:1 F5:1 Bb5:2 | G5:1.5 A5:.5 Bb5:1 G5:1 | F5:2 D5:2 | E5:2 C#5:2 | E5:4'),
    fanfare: parseLine('D5:1.5 A4:.5 D5:1 F5:1 | A5:2 F5:2 | G5:1.5 E5:.5 C5:1 E5:1 | D5:2 A4:2 | Bb4:1.5 D5:.5 F5:1 Bb5:1 | A5:2 F5:2 | E5:1.5 F5:.5 G5:1 E5:1 | D5:4'),
  },
});

// notes of a parsed melody bar as events
function lineEvents(bar, inst, { vel = 0.8, layer = 0, octave = 0, pan = 0 } = {}) {
  const events = [];
  let beat = 0;
  for (const note of bar) {
    if (note.midi !== null) events.push({ inst, midi: note.midi + octave * 12, beat, beats: note.beats, vel, layer, pan });
    beat += note.beats;
  }
  return events;
}

// an arpeggio over a voicing: steps of `step` beats through `order` (indexes into the voicing)
function arpeggio(chord, order, step, { vel = 0.6, layer = 0, accent = 0.15, pan = -0.25 } = {}) {
  return order.map((index, i) => ({
    inst: 'lute', midi: CHORDS[chord].lute[index], beat: i * step, beats: step * 2, vel: vel + (i === 0 ? accent : 0), layer, pan,
  }));
}

// a chord rolled from the bass up, as a lute player strums slowly
function rolled(chord, beat, { vel = 0.55, spread = 0.06, pan = -0.25, layer = 0 } = {}) {
  return CHORDS[chord].lute.map((midi, i) => ({ inst: 'lute', midi, beat: beat + i * spread, beats: 2, vel: vel * (1 - i * 0.06), layer, pan }));
}

function* hallSection(section, rand, { melody = null, lute = 'arp', choir = false, drum = false, sparkle = false }) {
  const chords = HALL.chords[section];
  const line = melody ? HALL.melody[melody.line] : null;
  for (let i = 0; i < chords.length; i += 1) {
    const chord = chords[i];
    const events = [];
    if (i === 0) {
      // the drone holds the whole strain: D, and the fifth above it unless the strain is resting
      const beats = chords.length * HALL.beatsPerBar + 1;
      events.push({ inst: 'drone', midi: noteToMidi('D2'), beat: 0, beats, vel: 1, layer: 0, pan: 0 });
      if (section !== 'rest') events.push({ inst: 'drone', midi: noteToMidi('A2'), beat: 0, beats, vel: 0.8, layer: 0, pan: 0.1 });
    }
    if (lute === 'arp') events.push(...arpeggio(chord, [0, 1, 2, 3, 2, 1], 0.5));
    else if (lute === 'roll') events.push(...rolled(chord, 0), ...rolled(chord, 2, { vel: 0.35 }).slice(2));
    else if (lute === 'sparse') events.push({ inst: 'lute', midi: CHORDS[chord].lute[0], beat: 0, beats: 3, vel: 0.55, layer: 0, pan: -0.25 });
    if (line) events.push(...lineEvents(line[i], melody.inst, { vel: melody.inst === 'harp' ? 0.85 : 0.8, octave: melody.octave ?? 0, pan: 0.2 }));
    if (choir) events.push({ inst: 'choir', midi: CHORDS[chord].choir, beat: 0, beats: HALL.beatsPerBar + 0.6, vel: 1, layer: 0, pan: 0 });
    if (drum) {
      events.push({ inst: 'dum', beat: 0, beats: 1, vel: 0.55, layer: 0, pan: 0.1 });
      events.push({ inst: 'tek', beat: 1.5, beats: 0.5, vel: 0.4, layer: 0, pan: 0.15 });
      events.push({ inst: 'ghost', beat: 2, beats: 0.5, vel: 0.35, layer: 0, pan: 0.15 });
      if (i % 4 === 3) events.push({ inst: 'tek', beat: 2.5, beats: 0.5, vel: 0.35, layer: 0, pan: 0.15 });
    }
    if (sparkle) {
      // high chord tones, like light catching the water: one or two a bar
      const tones = CHORDS[chord].lute.slice(1);
      const count = 1 + (rand() < 0.45 ? 1 : 0);
      for (let k = 0; k < count; k += 1) {
        const beat = [0, 1, 1.5, 2][Math.floor(rand() * 4)];
        events.push({ inst: 'harp', midi: tones[Math.floor(rand() * tones.length)] + 24, beat, beats: 2, vel: 0.45, layer: 0, pan: 0.35 });
      }
    }
    yield { piece: 'hall', section, index: i, chord, events };
  }
}

/** The hall theme, forever: an introduction, then strains that trade melody between harp and flute. */
export function* hallBars(rand = Math.random) {
  yield* hallSection('intro', rand, { lute: 'arp' });
  for (let pass = 0; ; pass += 1) {
    const lead = pass % 2 === 0 ? 'harp' : 'flute';
    const other = lead === 'harp' ? 'flute' : 'harp';
    yield* hallSection('A', rand, { melody: { line: 'A', inst: lead }, lute: 'arp' });
    yield* hallSection('B', rand, { melody: { line: 'B', inst: other }, lute: 'roll', choir: true, drum: true });
    yield* hallSection('A', rand, { melody: { line: 'A2', inst: lead, octave: lead === 'flute' ? -1 : 0 }, lute: 'arp', choir: true, drum: rand() < 0.5 });
    yield* hallSection('rest', rand, { lute: 'sparse', choir: true, sparkle: true });
  }
}

/**
 * The march (the rhythm is Aden's): two bars, begun on every even one. BIG on 1 and 4 with light taps between, then BIG
 * on 1, 3 and 5, each struck higher than the last, and a roll of three taps to the beat growing into the bar after.
 */
function battleMarch(bar) {
  const events = [];
  const hit = (inst, beat, vel, tune = 1) => events.push({ inst, beat, beats: 1, vel, tune, layer: 1, pan: inst === 'war' ? 0 : 0.2 });
  const big = bar % 2 === 0 ? [0, 3] : [0, 2, 4];
  for (const [k, beat] of big.entries()) {
    const tune = 1 + k * 0.12;
    hit('war', beat, k === 0 ? 0.9 : 0.75, tune);
    hit('dum', beat, 0.55, tune);
    hit('tek', beat, 0.6, tune);
  }
  if (bar % 2 === 0) for (const beat of [1, 2, 4, 5]) hit('ghost', beat, 0.45);
  else for (let k = 0; k < 3; k += 1) hit('tek', 5 + k / 3, 0.3 + k * 0.13);
  return events;
}

function* battleSection(section, rand, { melody = false }) {
  const chords = BATTLE.chords[section];
  for (let i = 0; i < chords.length; i += 1) {
    const chord = chords[i];
    const events = [];
    if (i === 0) {
      const beats = chords.length * BATTLE.beatsPerBar + 2;
      events.push({ inst: 'drone', midi: noteToMidi('D2'), beat: 0, beats, vel: 1.1, layer: 0, pan: 0 });
      events.push({ inst: 'drone', midi: noteToMidi('A2'), beat: 0, beats, vel: 0.8, layer: 0, pan: 0.1 });
    }
    // the gallop: bass, fifth, octave, fifth, third, fifth
    events.push(...arpeggio(chord, [0, 1, 2, 1, 3, 1], 1, { vel: 0.55, accent: 0.2 }));
    // drums once blades are out
    events.push(...battleMarch(i));
    // and when the fight is on: jingles, the horn, the choir
    events.push({ inst: 'jingle', beat: 3, beats: 1, vel: 0.5, layer: 2, pan: -0.3 });
    if (i % 2 === 0) events.push({ inst: 'jingle', beat: 0, beats: 1, vel: 0.4, layer: 2, pan: -0.3 });
    if (melody && section === 'A') events.push(...lineEvents(BATTLE.melody.A[i], 'horn', { vel: 0.8, layer: 2, pan: 0.15 }));
    if (section === 'B') {
      events.push(...lineEvents(BATTLE.melody.call[i], 'horn', { vel: 0.75, layer: 2, pan: 0.15 }));
      events.push({ inst: 'choir', midi: CHORDS[chord].choir, beat: 0, beats: BATTLE.beatsPerBar + 1, vel: 1, layer: 2, pan: 0 });
    }
    yield { piece: 'battle', section, index: i, chord, events };
  }
}

/** The battle theme, forever: A, A with the horn, B (the call), A with the horn. */
export function* battleBars(rand = Math.random) {
  for (;;) {
    yield* battleSection('A', rand, { melody: false });
    yield* battleSection('A', rand, { melody: true });
    yield* battleSection('B', rand, {});
    yield* battleSection('A', rand, { melody: true });
  }
}

function* marchSection(section, rand, { melody = null, horn = false, choir = false, drums = true }) {
  const chords = MARCH.chords[section];
  const line = melody ? MARCH.melody[melody] : null;
  for (let i = 0; i < chords.length; i += 1) {
    const chord = chords[i];
    const events = [];
    if (i === 0) {
      const beats = chords.length * MARCH.beatsPerBar + 2;
      events.push({ inst: 'drone', midi: noteToMidi('D2'), beat: 0, beats, vel: 1, layer: 0, pan: 0 });
      if (section !== 'breath') events.push({ inst: 'drone', midi: noteToMidi('A2'), beat: 0, beats, vel: 0.75, layer: 0, pan: 0.1 });
    }
    // the lute drives eighths: bass, fifth, octave, fifth, third, fifth, octave, fifth (sparser while it breathes)
    if (section === 'breath') events.push({ inst: 'lute', midi: CHORDS[chord].lute[0], beat: 0, beats: 4, vel: 0.6, layer: 0, pan: -0.25 });
    else events.push(...arpeggio(chord, [0, 1, 2, 1, 3, 1, 2, 1], 0.5, { vel: 0.5, accent: 0.18 }));
    if (drums) {
      // the march: the great drum on one and three, the frame drum walking the beat, a roll into every fourth bar
      events.push({ inst: 'war', beat: 0, beats: 2, vel: 0.9, layer: 1, pan: 0 });
      events.push({ inst: 'war', beat: 2, beats: 2, vel: 0.65, layer: 1, pan: 0 });
      for (const [beat, inst, vel] of [[0, 'dum', 0.6], [1, 'tek', 0.5], [2, 'dum', 0.45], [3, 'tek', 0.5]]) {
        events.push({ inst, beat, beats: 1, vel, layer: 1, pan: 0.2 });
      }
      for (const beat of [0.5, 1.5, 2.5]) events.push({ inst: 'ghost', beat, beats: 0.5, vel: 0.3, layer: 1, pan: 0.2 });
      if (i % 4 === 3) {
        for (const [k, beat] of [3, 3.25, 3.5, 3.75].entries()) events.push({ inst: 'tek', beat, beats: 0.25, vel: 0.3 + k * 0.08, layer: 1, pan: 0.2 });
      } else {
        events.push({ inst: 'ghost', beat: 3.5, beats: 0.5, vel: 0.3, layer: 1, pan: 0.2 });
      }
      events.push({ inst: 'jingle', beat: 1, beats: 1, vel: 0.4, layer: 2, pan: -0.3 });
      events.push({ inst: 'jingle', beat: 3, beats: 1, vel: 0.45, layer: 2, pan: -0.3 });
    }
    if (line) {
      events.push(...lineEvents(line[i], 'flute', { vel: 0.85, layer: 1, pan: 0.2 }));
      if (horn) events.push(...lineEvents(line[i], 'horn', { vel: 0.7, layer: 2, octave: -1, pan: -0.15 }));
    }
    if (choir) events.push({ inst: 'choir', midi: CHORDS[chord].choir, beat: 0, beats: MARCH.beatsPerBar + 0.5, vel: 1, layer: 2, pan: 0 });
    yield { piece: 'march', section, index: i, chord, events };
  }
}

/** The march, forever: the lute alone to begin, then the tune, the tune with the horn, the second strain, a breath. */
export function* marchBars(rand = Math.random) {
  yield* marchSection('intro', rand, { drums: false });
  for (;;) {
    yield* marchSection('A', rand, { melody: 'A' });
    yield* marchSection('A', rand, { melody: 'A', horn: true });
    yield* marchSection('B', rand, { melody: 'B', horn: true, choir: true });
    yield* marchSection('breath', rand, {});
  }
}

function* vigilSection(section, rand, { melody = null, horn = false, choir = false, drums = true, sparkle = false }) {
  const chords = VIGIL.chords[section];
  const line = melody ? VIGIL.melody[melody] : null;
  for (let i = 0; i < chords.length; i += 1) {
    const chord = chords[i];
    const events = [];
    if (i === 0) {
      const beats = chords.length * VIGIL.beatsPerBar + 2;
      events.push({ inst: 'drone', midi: noteToMidi('D2'), beat: 0, beats, vel: 1.05, layer: 0, pan: 0 });
      if (section !== 'rest') events.push({ inst: 'drone', midi: noteToMidi('A2'), beat: 0, beats, vel: 0.8, layer: 0, pan: 0.1 });
    }
    // Driving lute arpeggiation (layer 0)
    if (section === 'rest') {
      events.push({ inst: 'lute', midi: CHORDS[chord].lute[0], beat: 0, beats: 4, vel: 0.55, layer: 0, pan: -0.25 });
    } else {
      events.push(...arpeggio(chord, [0, 1, 2, 3, 2, 1, 2, 1], 0.5, { vel: 0.52, accent: 0.15 }));
    }
    // Drums when combat heats up (layer 1)
    if (drums) {
      events.push({ inst: 'war', beat: 0, beats: 2, vel: 0.88, layer: 1, pan: 0 });
      events.push({ inst: 'war', beat: 2, beats: 2, vel: 0.7, layer: 1, pan: 0 });
      for (const [beat, inst, vel] of [[0, 'dum', 0.55], [1, 'tek', 0.45], [2, 'dum', 0.5], [3, 'tek', 0.45]]) {
        events.push({ inst, beat, beats: 1, vel, layer: 1, pan: 0.2 });
      }
      for (const beat of [0.5, 1.5, 2.5, 3.5]) {
        events.push({ inst: 'ghost', beat, beats: 0.5, vel: 0.28, layer: 1, pan: 0.2 });
      }
    }
    // Layer 1 melody: flute
    if (line) {
      events.push(...lineEvents(line[i], 'flute', { vel: 0.82, layer: 1, pan: 0.2 }));
    }
    // Layer 2: horn fanfare, choir, jingles
    if (horn && line) {
      events.push(...lineEvents(line[i], 'horn', { vel: 0.72, layer: 2, octave: -1, pan: -0.15 }));
    }
    if (choir) {
      events.push({ inst: 'choir', midi: CHORDS[chord].choir, beat: 0, beats: VIGIL.beatsPerBar + 0.6, vel: 1.0, layer: 2, pan: 0 });
      events.push({ inst: 'jingle', beat: 1, beats: 1, vel: 0.4, layer: 2, pan: -0.3 });
      events.push({ inst: 'jingle', beat: 3, beats: 1, vel: 0.45, layer: 2, pan: -0.3 });
    }
    if (sparkle) {
      const tones = CHORDS[chord].lute.slice(1);
      const count = 1 + (rand() < 0.5 ? 1 : 0);
      for (let k = 0; k < count; k += 1) {
        const beat = [0, 1, 2, 3][Math.floor(rand() * 4)];
        events.push({ inst: 'harp', midi: tones[Math.floor(rand() * tones.length)] + 24, beat, beats: 2, vel: 0.48, layer: 0, pan: 0.35 });
      }
    }
    yield { piece: 'vigil', section, index: i, chord, events };
  }
}

/** The Sunderer's Vigil, forever: solemn intro, driving flute theme, horn counterpoint, soaring fanfare, and reflection. */
export function* vigilBars(rand = Math.random) {
  yield* vigilSection('intro', rand, { drums: false, sparkle: true });
  for (;;) {
    yield* vigilSection('A', rand, { melody: 'A', drums: true });
    yield* vigilSection('B', rand, { melody: 'B', horn: true, choir: true, drums: true });
    yield* vigilSection('fanfare', rand, { melody: 'fanfare', horn: true, choir: true, drums: true });
    yield* vigilSection('rest', rand, { drums: false, sparkle: true });
  }
}

// THE LAST WING — Flight to the Valkyrie rendition.
// An authentic, heroic Richard Wagner "Ride of the Valkyries" (Walkürenritt) motif,
// rooted in Castleward's D-minor orchestral world. Driven by the galloping 6/8
// brass theme, sweeping string counterpoint, resonant war drums, and gathering choir.
// Six eighth-note pulses to a bar; BPM measures the eighth-note pulse.
export const VALKYRIES=Object.freeze({
 name:'valkyrie',bpm:216,beatsPerBar:6,hall:.46,scale:'D minor',
});
const VALKYRIE_CHORDS=Object.freeze(['Dm','Bb','Gm','A','Dm','C','Bb','A']);
// Wagner's iconic dotted-eighth / sixteenth galloping motif in D minor:
// [pitch, onset eighth, duration eighths].
const VALKYRIE_CALL=Object.freeze([
 [['D4',0,1.5],['F4',1.5,0.5],['A4',2.0,1.0],['D5',3.0,2.0],['A4',5.0,1.0]],
 [['F4',0,1.5],['Bb4',1.5,0.5],['D5',2.0,1.0],['F5',3.0,2.0],['D5',5.0,1.0]],
 [['G4',0,1.5],['Bb4',1.5,0.5],['D5',2.0,1.0],['G5',3.0,2.0],['D5',5.0,1.0]],
 [['C#5',0,1.5],['E5',1.5,0.5],['A4',2.0,1.0],['E5',3.0,2.0],['C#5',5.0,0.95]],
 [['D5',0,1.5],['F5',1.5,0.5],['A5',2.0,1.0],['D6',3.0,2.0],['A5',5.0,1.0]],
 [['C5',0,1.5],['E5',1.5,0.5],['G5',2.0,1.0],['C6',3.0,2.0],['G5',5.0,1.0]],
 [['Bb4',0,1.5],['D5',1.5,0.5],['F5',2.0,1.0],['Bb5',3.0,2.0],['F5',5.0,1.0]],
 [['A4',0,1.5],['C#5',1.5,0.5],['E5',2.0,1.0],['A5',3.0,2.0],['D5',5.0,0.95]],
]);
export function* valkyrieBars(){
 let index=0;
 while(true){
  const i=index++%VALKYRIE_CHORDS.length;
  const chord=VALKYRIE_CHORDS[i],voicing=CHORDS[chord],events=[];
  const lift=i>=4?1.15:1;
  // Sweeping bowed string harmony giving the Wagnerian majesty
  events.push({inst:'strings',midi:voicing.choir,beat:0,beats:5.95,
    vel:.75*lift,layer:0,pan:.10,swell:.58,release:.85,from:.22});
  // Relentless galloping war drums
  events.push({inst:'war',beat:0,beats:.65,vel:i%4===0?.92:.76,layer:0});
  events.push({inst:'dum',beat:1.5,beats:.45,vel:.34,layer:0});
  events.push({inst:'war',beat:3,beats:.6,vel:i>=4?.72:.55,layer:0});
  events.push({inst:'dum',beat:4.5,beats:.45,vel:.36,layer:0});
  if(i>=4)events.push({inst:'war',beat:5.5,beats:.45,vel:.48,layer:0});
  // Rhythmic lute arpeggio driving the pulse
  events.push({inst:'lute',midi:voicing.lute[0],beat:0,beats:1.45,vel:.44,layer:0,pan:-.25});
  events.push({inst:'lute',midi:voicing.lute[1],beat:1.5,beats:1.45,vel:.32,layer:0,pan:-.25});
  events.push({inst:'lute',midi:voicing.lute[2],beat:3,beats:1.45,vel:.42,layer:0,pan:.25});
  events.push({inst:'lute',midi:voicing.lute[3]??voicing.lute[1],beat:4.5,beats:1.45,vel:.34,layer:0,pan:.25});
  // Soaring horn melody
  for(const [pitch,beat,beats] of VALKYRIE_CALL[i])
   events.push({inst:'horn',midi:noteToMidi(pitch),beat,beats,
     vel:(i>=4?.98:.86)*lift,layer:0,pan:-.18});
  // Answering counter-horn in the second strain
  if(i>=4){
   const answer=VALKYRIE_CALL[i].at(-2);
   events.push({inst:'horn',midi:noteToMidi(answer[0])-12,beat:3.0,
     beats:2.8,vel:.56,layer:0,pan:.25});
  }
  // Men's choir swells as the final sacrifice mounts
  if(i===2||i===3||i>=5)
   events.push({inst:'choir',midi:voicing.choir,beat:0,beats:5.9,
     vel:i>=6?.82:.62,layer:0,pan:0,attack:.4,release:.8});
  // Sustained low D pedal through each four-bar phrase
  if(i===0||i===4)
   events.push({inst:'drone',midi:noteToMidi('D2'),beat:0,
     beats:24,vel:1.0,layer:0,pan:0,attack:.8,release:1.3});
  yield {piece:'valkyrie',section:i<4?'last-wing-call':'last-wing-answer',
    index:i,chord,events};
 }
}

export const DRUMS = Object.freeze({
  name: 'drums',
  bpm: 116,
  beatsPerBar: 4,
  hall: 0.34,
  scale: 'D minor',
  chords: {
    intro: ['Dm', 'Dm', 'Bb', 'A'],
    A: ['Dm', 'Dm', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Dm'],
    B: ['F', 'C', 'Bb', 'A', 'Gm', 'Dm', 'A', 'Dm'],
    break: ['Dm', 'Dm', 'Bb', 'A'],
  },
  melody: {
    A: parseLine('D4:1.5 F4:.5 A4:1 D4:1 | F4:1 A4:1 G4:1 F4:1 | E4:1.5 G4:.5 C5:1 G4:1 | A4:1.5 F4:.5 D4:2 | Bb4:1.5 D5:.5 F4:1 Bb4:1 | G4:1 Bb4:1 D5:1 Bb4:1 | A4:1.5 C#5:.5 E5:1 C#5:1 | D5:2 A4:1 D4:1'),
    B: parseLine('F4:1 A4:1 C5:1.5 A4:.5 | G4:1 E4:1 C5:1 G4:1 | Bb4:1.5 F4:.5 D4:1 F4:1 | A4:2 E4:1 C#4:1 | Bb4:1 G4:1 D5:1.5 Bb4:.5 | A4:1 F4:1 D4:2 | C#5:1 A4:1 E5:1 C#5:1 | D5:3 r:1'),
  },
});

export const SIEGE = Object.freeze({
  name: 'siege',
  bpm: 126,
  beatsPerBar: 4,
  hall: 0.38,
  scale: 'D minor',
  chords: {
    intro: ['Dm', 'Dm', 'F', 'A'],
    A: ['Dm', 'F', 'C', 'Dm', 'Bb', 'Gm', 'C', 'A'],
    B: ['Dm', 'Bb', 'F', 'C', 'Gm', 'Dm', 'A', 'Dm'],
    break: ['Dm', 'Bb', 'Gm', 'A'],
  },
  melody: {
    A: parseLine('D5:1 A4:.5 D5:.5 F5:1 D5:1 | F5:1 C5:.5 F5:.5 A5:1 F5:1 | E5:1 G5:1 C6:1 G5:1 | F5:1.5 E5:.5 D5:2 | D5:1 Bb4:1 F5:1 D5:1 | G5:1.5 D5:.5 Bb4:1 D5:1 | G5:1 E5:1 C5:1 E5:1 | E5:1.5 C#5:.5 A4:2'),
    B: parseLine('A5:1.5 F5:.5 D5:1 A5:1 | Bb5:1 F5:1 D5:1 F5:1 | C6:1.5 A5:.5 F5:1 A5:1 | G5:2 E5:1 G5:1 | Bb5:1 G5:1 D5:1.5 G5:.5 | A5:1 F5:1 D5:2 | E5:1 A5:1 C#5:1 E5:1 | D5:2 A4:1 D5:1'),
  },
});

const KETTLE_ROOT = Object.freeze({
  Dm: noteToMidi('D2'), C: noteToMidi('C2'), Bb: noteToMidi('Bb1'),
  A: noteToMidi('A1'), Gm: noteToMidi('G2'), F: noteToMidi('F2'),
});

function* drumsSection(section, { melody = null, choir = false, stringsOn = false, anvil = true }) {
  const chords = DRUMS.chords[section];
  const line = melody ? DRUMS.melody[melody] : null;
  for (let i = 0; i < chords.length; i += 1) {
    const chord = chords[i];
    const root = KETTLE_ROOT[chord] ?? noteToMidi('D2');
    const events = [];
    if (i === 0) {
      const beats = chords.length * DRUMS.beatsPerBar + 2;
      events.push({ inst: 'drone', midi: noteToMidi('D2'), beat: 0, beats, vel: 1.05, layer: 0, pan: 0 });
      if (section !== 'break') events.push({ inst: 'drone', midi: noteToMidi('A2'), beat: 0, beats, vel: 0.78, layer: 0, pan: 0.1 });
    }
    // Always-on war drumming core (layer 0 so calm/intro still thumps!)
    events.push({ inst: 'war', beat: 0, beats: 1.5, vel: 0.96, layer: 0, pan: -0.05 });
    events.push({ inst: 'war', beat: 1.5, beats: 1, vel: 0.68, layer: 0, pan: 0.08 });
    events.push({ inst: 'war', beat: 2.5, beats: 1.25, vel: 0.85, layer: 0, pan: -0.08 });
    events.push({ inst: 'kettle', midi: root, beat: 0, beats: 1, vel: 0.82, layer: 0, pan: -0.25 });
    events.push({ inst: 'kettle', midi: root + 7, beat: 2, beats: 1, vel: 0.68, layer: 0, pan: 0.25 });
    for (const [beat, inst, vel] of [[0, 'dum', 0.62], [0.75, 'tek', 0.45], [1.5, 'dum', 0.56], [2, 'tek', 0.52], [3, 'dum', 0.6], [3.5, 'tek', 0.5]]) {
      events.push({ inst, beat, beats: 0.5, vel, layer: 0, pan: 0.18 });
    }
    if (i % 4 === 3) {
      for (const [k, beat] of [3.0, 3.25, 3.5, 3.75].entries()) {
        events.push({ inst: 'kettle', midi: k % 2 ? root + 7 : root, beat, beats: 0.25, vel: 0.52 + k * 0.12, layer: 0, pan: k % 2 ? 0.3 : -0.3 });
      }
    } else {
      for (const beat of [0.5, 1.25, 2.25, 3.25]) events.push({ inst: 'ghost', beat, beats: 0.25, vel: 0.32, layer: 0, pan: 0.22 });
    }
    if (anvil && (i % 2 === 0 || section === 'break')) {
      events.push({ inst: 'anvil', beat: i % 2 === 0 ? 0 : 2, beats: 0.9, vel: section === 'break' ? 0.72 : 0.5, layer: 1, pan: -0.32 });
    }
    // Hammering lute power-fifths drive layer 1 once blades are out
    if (section !== 'break') {
      events.push(...arpeggio(chord, [0, 1, 0, 1, 2, 1, 0, 1], 0.5, { vel: 0.48, accent: 0.18, layer: 1, pan: -0.25 }));
      events.push({ inst: 'jingle', beat: 1, beats: 0.5, vel: 0.42, layer: 1, pan: -0.32 });
      events.push({ inst: 'jingle', beat: 3, beats: 0.5, vel: 0.48, layer: 1, pan: 0.32 });
    }
    if (line) {
      events.push(...lineEvents(line[i], 'horn', { vel: 0.86, layer: section === 'B' ? 2 : 1, pan: 0.12 }));
      if (section === 'B') events.push(...lineEvents(line[i], 'horn', { vel: 0.55, layer: 2, octave: -1, pan: -0.22 }));
    }
    if (choir) events.push({ inst: 'choir', midi: CHORDS[chord].choir, beat: 0, beats: DRUMS.beatsPerBar + 0.5, vel: 1.05, layer: 2, pan: 0, attack: 0.45, release: 0.7 });
    if (stringsOn) events.push({ inst: 'strings', midi: CHORDS[chord].choir, beat: 0, beats: 3.9, vel: 0.7, layer: 2, swell: 0.5, release: 0.55, from: 0.2, pan: 0.1 });
    yield { piece: 'drums', section, index: i, chord, events };
  }
}

/** Drums of Iron: relentless war-drum match theme with kettle fills, iron anvil accents, horn war-calls, and choir. */
export function* drumsBars() {
  yield* drumsSection('intro', { anvil: true });
  for (;;) {
    yield* drumsSection('A', { melody: 'A', anvil: true });
    yield* drumsSection('B', { melody: 'B', choir: true, stringsOn: true, anvil: true });
    yield* drumsSection('break', { anvil: true });
    yield* drumsSection('A', { melody: 'A', choir: true, anvil: true });
  }
}

function* siegeSection(section, { melody = null, fluteOn = false, choir = false, stringsOn = false }) {
  const chords = SIEGE.chords[section];
  const line = melody ? SIEGE.melody[melody] : null;
  for (let i = 0; i < chords.length; i += 1) {
    const chord = chords[i];
    const root = KETTLE_ROOT[chord] ?? noteToMidi('D2');
    const events = [];
    if (i === 0) {
      const beats = chords.length * SIEGE.beatsPerBar + 2;
      events.push({ inst: 'drone', midi: noteToMidi('D2'), beat: 0, beats, vel: 1.1, layer: 0, pan: 0 });
      events.push({ inst: 'drone', midi: noteToMidi('A2'), beat: 0, beats, vel: 0.82, layer: 0, pan: 0.1 });
    }
    // Propulsive four-on-the-floor war drum & siege anvil cadence
    events.push({ inst: 'war', beat: 0, beats: 1, vel: 0.96, layer: 0, pan: 0 });
    events.push({ inst: 'war', beat: 1, beats: 1, vel: 0.72, layer: 0, pan: 0.08 });
    events.push({ inst: 'war', beat: 2, beats: 1, vel: 0.88, layer: 0, pan: -0.08 });
    events.push({ inst: 'war', beat: 3, beats: 1, vel: 0.76, layer: 0, pan: 0.06 });
    events.push({ inst: 'kettle', midi: root, beat: 0, beats: 0.75, vel: 0.78, layer: 0, pan: -0.22 });
    events.push({ inst: 'kettle', midi: root + 7, beat: 2.5, beats: 0.75, vel: 0.65, layer: 0, pan: 0.22 });
    events.push({ inst: 'anvil', beat: 2, beats: 0.8, vel: i % 2 === 0 ? 0.52 : 0.4, layer: 1, pan: -0.3 });
    for (const [beat, inst, vel] of [[0, 'dum', 0.58], [0.5, 'ghost', 0.3], [1, 'tek', 0.52], [1.5, 'ghost', 0.3], [2, 'dum', 0.56], [2.5, 'ghost', 0.32], [3, 'tek', 0.55]]) {
      events.push({ inst, beat, beats: 0.5, vel, layer: 0, pan: 0.2 });
    }
    if (i % 4 === 3) {
      for (const [k, beat] of [3.25, 3.5, 3.75].entries()) {
        events.push({ inst: 'war', beat, beats: 0.25, vel: 0.55 + k * 0.14, layer: 0, pan: 0 });
      }
    }
    if (section !== 'break') {
      events.push(...arpeggio(chord, [0, 1, 2, 1, 3, 1, 2, 1], 0.5, { vel: 0.54, accent: 0.2, layer: 0, pan: -0.25 }));
      events.push({ inst: 'jingle', beat: 1, beats: 0.5, vel: 0.44, layer: 2, pan: -0.3 });
      events.push({ inst: 'jingle', beat: 3, beats: 0.5, vel: 0.48, layer: 2, pan: 0.3 });
    }
    if (line) {
      events.push(...lineEvents(line[i], 'horn', { vel: 0.86, layer: 1, octave: -1, pan: -0.15 }));
      if (fluteOn) events.push(...lineEvents(line[i], 'flute', { vel: 0.8, layer: 1, pan: 0.22 }));
    }
    if (choir) events.push({ inst: 'choir', midi: CHORDS[chord].choir, beat: 0, beats: SIEGE.beatsPerBar + 0.5, vel: 1.05, layer: 2, pan: 0, attack: 0.45, release: 0.7 });
    if (stringsOn) events.push({ inst: 'strings', midi: CHORDS[chord].choir, beat: 0, beats: 3.9, vel: 0.78, layer: 2, swell: 0.45, release: 0.55, from: 0.22, pan: 0.12 });
    yield { piece: 'siege', section, index: i, chord, events };
  }
}

/** Iron Against Stone: driving siege-engine battle anthem tailored for Siege Blades, Restless Day, and Breakthrough. */
export function* siegeBars() {
  yield* siegeSection('intro', {});
  for (;;) {
    yield* siegeSection('A', { melody: 'A', fluteOn: true });
    yield* siegeSection('B', { melody: 'B', fluteOn: true, choir: true, stringsOn: true });
    yield* siegeSection('break', {});
    yield* siegeSection('B', { melody: 'B', choir: true, stringsOn: true });
  }
}

export const PIECES = Object.freeze({
  hall: { ...HALL, bars: hallBars },
  battle: { ...BATTLE, bars: battleBars, recording: SHEER_STABBORNNESS },
  march: { ...MARCH, bars: marchBars },
  vigil: { ...VIGIL, bars: vigilBars },
  drums: { ...DRUMS, bars: drumsBars },
  siege: { ...SIEGE, bars: siegeBars },
  valkyrie: { ...VALKYRIES, bars: valkyrieBars },
});

// what each arena fights to: one of its pieces per match, the same for everyone in it (more maps, more music)
export const FIGHT_MUSIC = Object.freeze({
  castleward: Object.freeze(['battle', 'march', 'vigil', 'drums', 'siege']),
});

export const MODE_FIGHT_MUSIC = Object.freeze({
  SIEGE_BLADES: Object.freeze(['siege', 'drums', 'battle', 'march']),
  RESTLESS_DAY: Object.freeze(['drums', 'siege', 'vigil', 'march']),
  BREAKTHROUGH: Object.freeze(['siege', 'drums', 'march', 'battle', 'vigil']),
  HIGH_GROUNDS: Object.freeze(['siege', 'drums', 'march', 'battle', 'vigil']),
});

/** The fight piece for a match: chosen by the match itself (its room and start), so a rematch may bring another. */
export function fightPieceFor(snapshot) {
  const pieces = MODE_FIGHT_MUSIC[snapshot?.mode] ?? FIGHT_MUSIC[snapshot?.worldId] ?? FIGHT_MUSIC.castleward;
  const key = `${snapshot?.roomCode ?? ''}:${snapshot?.matchStartedAt ?? 0}`;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return pieces[hash % pieces.length];
}

const n = noteToMidi;

// one-shot phrases (beats at their own tempo)
export const STINGERS = Object.freeze({
  // a worthy challenger: the drum, a low choir and the horn calling D-A-D
  challenge: {
    bpm: 80,
    events: [
      { inst: 'war', beat: 0, beats: 2, vel: 1 },
      { inst: 'drone', midi: n('D2'), beat: 0, beats: 4.5, vel: 1.2, attack: 0.3, release: 1.6 },
      { inst: 'choir', midi: CHORDS.Dm.choir, beat: 0, beats: 4, vel: 1.3, attack: 0.5, release: 1.6 },
      { inst: 'horn', midi: n('D4'), beat: 0.25, beats: 0.45, vel: 0.9 },
      { inst: 'horn', midi: n('A4'), beat: 0.75, beats: 0.45, vel: 0.9 },
      { inst: 'horn', midi: n('D5'), beat: 1.25, beats: 2.2, vel: 1 },
    ],
  },
  // victory: a strummed D major (the bright third after all that minor), the horn rising and a scatter of harp
  victory: {
    bpm: 90,
    events: [
      ...rolled('D', 0, { vel: 0.8, spread: 0.08, pan: -0.2 }),
      { inst: 'horn', midi: n('A4'), beat: 0, beats: 0.33, vel: 0.85 },
      { inst: 'horn', midi: n('D5'), beat: 0.33, beats: 0.33, vel: 0.85 },
      { inst: 'horn', midi: n('F#5'), beat: 0.66, beats: 0.34, vel: 0.9 },
      { inst: 'horn', midi: n('A5'), beat: 1, beats: 2.5, vel: 1 },
      { inst: 'choir', midi: [...CHORDS.D.choir, n('D4')], beat: 0.9, beats: 3.5, vel: 1.2, attack: 0.6, release: 2 },
      ...['D5', 'F#5', 'A5', 'D6'].map((note, i) => ({ inst: 'harp', midi: n(note), beat: 1 + i * 0.16, beats: 2, vel: 0.6, pan: 0.35 })),
    ],
  },
  // Spells & Chivalry taken up: a string swell out of the dark into the light, timed to its cry ("I am the master...
  // of SWORDS & SORCERY!!!": master-call-1). B-flat swells from nothing under "I am the master..." and the held breath
  // after it, the violins climbing into it; D major breaks on "...of SWORDS" (the bright third revealed, after all that
  // minor) with the choir, a scatter of harp and a soft drum; the horn's call comes on "SORCERY!!!", and the strings
  // let go after it. At 60 to the minute a beat is a second. The piece playing steps back under it.
  chivalry: {
    bpm: 60,
    hall: 0.65,
    // (it sounds with the cry, rather than giving way to it as the music does)
    withVoice: true,
    duck: { depth: 0.45, beats: 5.6 },
    events: [
      { inst: 'strings', midi: [n('Bb2'), n('F3'), n('Bb3'), n('D4')], beat: 0, beats: 2.95, vel: 1.6, swell: 2.6, release: 0.25, from: 0.1, pan: -0.15 },
      { inst: 'strings', midi: n('F5'), beat: 0.7, beats: 1.9, vel: 0.9, swell: 1.7, release: 0.2, from: 0.12, pan: 0.2 },
      { inst: 'strings', midi: n('G5'), beat: 2.45, beats: 0.25, vel: 0.85, swell: 0.08, release: 0.06, pan: 0.2 },
      { inst: 'strings', midi: n('A5'), beat: 2.65, beats: 0.25, vel: 0.95, swell: 0.08, release: 0.06, pan: 0.2 },
      { inst: 'strings', midi: [n('D3'), n('A3'), n('D4'), n('F#4'), n('A4')], beat: 2.85, beats: 2.6, vel: 1, swell: 0.3, release: 1.4, pan: -0.15 },
      { inst: 'strings', midi: [n('F#5'), n('A5')], beat: 2.85, beats: 2.5, vel: 0.62, swell: 0.25, release: 1.3, pan: 0.2 },
      { inst: 'choir', midi: CHORDS.D.choir, beat: 2.85, beats: 2.6, vel: 0.85, attack: 0.35, release: 1.4 },
      ...['D5', 'F#5', 'A5', 'D6'].map((note, i) => ({ inst: 'harp', midi: n(note), beat: 2.85 + i * 0.1, beats: 2, vel: 0.5, pan: 0.35 })),
      { inst: 'war', beat: 2.85, beats: 2, vel: 0.4 },
      { inst: 'horn', midi: n('A4'), beat: 2.95, beats: 0.35, vel: 0.6 },
      { inst: 'horn', midi: n('D5'), beat: 4.6, beats: 1.1, vel: 0.75 },
    ],
  },
  // defeat: a low choir and the lute walking down to D
  defeat: {
    bpm: 70,
    events: [
      { inst: 'war', beat: 0, beats: 2, vel: 0.6 },
      { inst: 'choir', midi: CHORDS.Dm.choir, beat: 0, beats: 4, vel: 1.1, attack: 1, release: 2 },
      { inst: 'drone', midi: n('D2'), beat: 0, beats: 4.5, vel: 1, attack: 0.8, release: 2 },
      ...['A3', 'G3', 'F3', 'E3', 'D3'].map((note, i) => ({ inst: 'lute', midi: n(note), beat: 0.5 + i * 0.5, beats: i === 4 ? 3 : 1, vel: 0.7, pan: -0.2 })),
    ],
  },
});
