import assert from 'node:assert/strict';
import test from 'node:test';
import { BATTLE, battleBars, CHORDS, HALL, hallBars, midiToFreq, noteToMidi, parseLine, STINGERS } from './score.mjs';
import { INSTRUMENT_LEVELS } from './MusicPlayer.mjs';
import { biquad, frameDrum, warDrum } from './instruments.mjs';

const pitchClass = (midi) => ((midi % 12) + 12) % 12;
const classes = (names) => new Set(names.map((name) => pitchClass(noteToMidi(`${name}4`))));
const D_DORIAN = classes(['D', 'E', 'F', 'G', 'A', 'B', 'C']);
// natural minor, plus the raised seventh the A major chord leans on
const D_MINOR = classes(['D', 'E', 'F', 'G', 'A', 'Bb', 'C', 'C#']);

function take(generator, count) {
  const bars = [];
  for (let i = 0; i < count; i += 1) bars.push(generator.next().value);
  return bars;
}

test('note names read as MIDI numbers and frequencies', () => {
  assert.equal(noteToMidi('A4'), 69);
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(noteToMidi('Bb2'), 46);
  assert.equal(noteToMidi('C#4'), 61);
  assert.equal(midiToFreq(69), 440);
  assert.ok(Math.abs(midiToFreq(noteToMidi('D3')) - 146.83) < 0.01, 'the bell of the keep is tuned to this D');
  assert.throws(() => noteToMidi('H2'));
  assert.deepEqual(parseLine('D5:1 r:.5 A4:1.5'), [[{ midi: 74, beats: 1 }, { midi: null, beats: 0.5 }, { midi: 69, beats: 1.5 }]]);
});

test('every written bar fills its meter exactly', () => {
  for (const piece of [HALL, BATTLE]) {
    for (const [name, line] of Object.entries(piece.melody)) {
      line.forEach((bar, i) => {
        const beats = bar.reduce((sum, note) => sum + note.beats, 0);
        assert.equal(beats, piece.beatsPerBar, `${piece.name} ${name} bar ${i + 1}`);
      });
      const chords = name === 'call' ? piece.chords.B : piece.chords.A;
      assert.equal(line.length, chords.length, `${piece.name} ${name} has a bar for every chord`);
    }
  }
});

test('the melodies stay in their modes, and every chord voicing is in the key', () => {
  for (const line of Object.values(HALL.melody)) {
    for (const note of line.flat()) if (note.midi !== null) assert.ok(D_DORIAN.has(pitchClass(note.midi)), `hall note ${note.midi}`);
  }
  for (const line of Object.values(BATTLE.melody)) {
    for (const note of line.flat()) if (note.midi !== null) assert.ok(D_MINOR.has(pitchClass(note.midi)), `battle note ${note.midi}`);
  }
  for (const chord of new Set(Object.values(HALL.chords).flat())) {
    for (const midi of CHORDS[chord].lute) assert.ok(D_DORIAN.has(pitchClass(midi)), `hall chord ${chord}`);
  }
  for (const chord of new Set(Object.values(BATTLE.chords).flat())) {
    for (const midi of CHORDS[chord].lute) assert.ok(D_MINOR.has(pitchClass(midi)), `battle chord ${chord}`);
  }
});

test('most melody downbeats land on a tone of their chord', () => {
  for (const [piece, lines] of [[HALL, ['A', 'B', 'A2']], [BATTLE, ['A']]]) {
    let landed = 0;
    let total = 0;
    for (const name of lines) {
      const chords = name === 'B' ? piece.chords.B : piece.chords.A;
      piece.melody[name].forEach((bar, i) => {
        const first = bar.find((note) => note.midi !== null);
        const tones = new Set(CHORDS[chords[i]].lute.map(pitchClass));
        total += 1;
        if (tones.has(pitchClass(first.midi))) landed += 1;
      });
    }
    assert.ok(landed / total >= 0.85, `${piece.name}: ${landed}/${total} downbeats on chord tones`);
  }
});

test('the hall theme opens, then goes round A, B, A and a resting strain', () => {
  const bars = take(hallBars(() => 0.3), 4 + 8 + 8 + 8 + 4 + 2);
  const sections = bars.map((bar) => bar.section);
  assert.deepEqual(sections.slice(0, 4), ['intro', 'intro', 'intro', 'intro']);
  assert.deepEqual([...new Set(sections.slice(4))], ['A', 'B', 'rest']);
  // intro 0-3, A 4-11, B 12-19, A 20-27, rest 28-31, then round again
  assert.equal(sections[28], 'rest');
  assert.equal(sections[32], 'A', 'and round again');
  // the melody moves from harp to flute between passes
  const leadOf = (bar) => bar.events.find((e) => e.inst === 'harp' || e.inst === 'flute')?.inst;
  assert.equal(leadOf(bars[4]), 'harp');
  assert.equal(leadOf(bars[32]), 'flute');
  for (const bar of bars) {
    for (const event of bar.events) {
      assert.ok(INSTRUMENT_LEVELS[event.inst] > 0, `known instrument ${event.inst}`);
      assert.ok(event.beat >= 0 && event.beat < HALL.beatsPerBar, 'events start inside their bar');
    }
  }
});

test('the battle theme builds in layers: drone and lute always, drums at 1, horn and choir at 2', () => {
  const bars = take(battleBars(() => 0.5), 32);
  assert.deepEqual([...new Set(bars.map((bar) => bar.section))], ['A', 'B']);
  const byLayer = [new Set(), new Set(), new Set()];
  for (const bar of bars) for (const event of bar.events) byLayer[event.layer].add(event.inst);
  assert.deepEqual([...byLayer[0]].sort(), ['drone', 'lute']);
  assert.ok(byLayer[1].has('war') && byLayer[1].has('tek'));
  assert.ok(byLayer[2].has('horn') && byLayer[2].has('choir') && byLayer[2].has('jingle'));
  assert.ok(!bars.slice(0, 8).some((bar) => bar.events.some((e) => e.inst === 'horn')), 'the first strain holds the horn back');
});

test('the battle drums are the march: two bars, BIG on 1 and 4, then on 1, 3 and 5 with a roll into the next', () => {
  const bars = take(battleBars(() => 0.5), 64);
  const beats = (bar, inst) => bar.events.filter((e) => e.inst === inst).map((e) => e.beat);
  for (const [i, bar] of bars.entries()) {
    assert.equal(bar.index % 2, i % 2, 'its first bar always falls on an even one, whatever the section');
    assert.deepEqual(beats(bar, 'war'), i % 2 ? [0, 2, 4] : [0, 3], 'and it never stops');
    assert.deepEqual(beats(bar, 'ghost'), i % 2 ? [] : [1, 2, 4, 5]);
    const big = bar.events.filter((e) => e.inst === 'war').map((e) => e.tune);
    assert.ok(big.every((tune, k) => k === 0 || tune > big[k - 1]), 'each struck higher than the last');
    if (i % 2 === 0) continue;
    const roll = bar.events.filter((e) => e.inst === 'tek' && e.beat >= 5);
    assert.deepEqual(roll.map((e) => Math.round((e.beat - 5) * 3)), [0, 1, 2]);
    assert.ok(roll[2].vel > roll[1].vel && roll[1].vel > roll[0].vel, 'a roll that grows');
  }
});

// a phone's or a laptop's speaker plays next to nothing below some 300 Hz
test('every drum has something in it that a small speaker can play', () => {
  const sampleRate = 24000, energy = (data) => data.reduce((sum, x) => sum + x * x, 0);
  for (const [name, make] of [['war', warDrum], ['dum', (o) => frameDrum('dum', o)]]) {
    const whole = make({ sampleRate, rand: () => 0.5 }), heard = biquad(biquad(whole.slice(), sampleRate, { type: 'highpass', freq: 400 }), sampleRate, { type: 'highpass', freq: 400 });
    assert.ok(energy(heard) / energy(whole) > 0.01, `${name}: ${(energy(heard) / energy(whole)).toFixed(4)}`);
  }
});

test('stingers are short and use known instruments', () => {
  for (const [name, stinger] of Object.entries(STINGERS)) {
    const beat = 60 / stinger.bpm;
    const end = Math.max(...stinger.events.map((e) => (e.beat + e.beats) * beat));
    assert.ok(end > 1.5 && end < 6, `${name} lasts ${end.toFixed(1)} s`);
    for (const event of stinger.events) assert.ok(INSTRUMENT_LEVELS[event.inst] > 0, `${name}: ${event.inst}`);
  }
});

test('the march fills its bars, keeps to D minor, and builds in layers like the gallop', async () => {
  const { MARCH, marchBars, fightPieceFor, FIGHT_MUSIC, PIECES } = await import('./score.mjs');
  for (const [name, line] of Object.entries(MARCH.melody)) {
    line.forEach((bar, i) => assert.equal(bar.reduce((sum, note) => sum + note.beats, 0), MARCH.beatsPerBar, `march ${name} bar ${i + 1}`));
    assert.equal(line.length, MARCH.chords[name].length, `march ${name} has a bar for every chord`);
    for (const note of line.flat()) if (note.midi !== null) assert.ok(D_MINOR.has(pitchClass(note.midi)), `march note ${note.midi}`);
    // the tune's downbeats sit on their chord
    line.forEach((bar, i) => {
      const chord = CHORDS[MARCH.chords[name][i]].lute.map(pitchClass);
      assert.ok(chord.includes(pitchClass(bar[0].midi)), `march ${name} bar ${i + 1} lands on its chord`);
    });
  }
  const bars = take(marchBars(() => 0.5), 4 + 8 + 8 + 8 + 4);
  const intro = bars.slice(0, 4).flatMap((bar) => bar.events);
  assert.ok(intro.every((event) => event.layer === 0), 'it opens on the lute and the drone alone');
  const tune = bars.slice(4, 12).flatMap((bar) => bar.events);
  assert.ok(tune.some((event) => event.inst === 'flute' && event.layer === 1), 'the flute comes in with the drums');
  assert.ok(tune.some((event) => event.inst === 'war' && event.layer === 1));
  const second = bars.slice(20, 28).flatMap((bar) => bar.events);
  assert.ok(second.some((event) => event.inst === 'choir' && event.layer === 2), 'the choir on the second strain, when the fight is on');
  assert.ok(second.some((event) => event.inst === 'horn' && event.layer === 2));
  for (const bar of bars) for (const event of bar.events) assert.ok(event.beat < MARCH.beatsPerBar, 'every note starts inside its bar');
  // each match fights to one of its arena's pieces, the same for everyone in it
  assert.ok(PIECES.march && FIGHT_MUSIC.castleward.includes('march') && FIGHT_MUSIC.castleward.includes('battle') && FIGHT_MUSIC.castleward.includes('vigil') && FIGHT_MUSIC.castleward.includes('siege') && !('drums' in PIECES));
  const picks = new Set();
  for (let start = 0; start < 100; start += 1) picks.add(fightPieceFor({ worldId: 'castleward', roomCode: 'ABCD', matchStartedAt: 1000 + start * 7.3 }));
  assert.deepEqual([...picks].sort(), ['battle', 'march', 'siege', 'vigil'], 'all four fight pieces are heard across matches');
  const match = { worldId: 'castleward', roomCode: 'ROOM', matchStartedAt: 55.5 };
  assert.equal(fightPieceFor(match), fightPieceFor({ ...match }));
  assert.ok(FIGHT_MUSIC.castleward.includes(fightPieceFor({ worldId: 'nowhere' })));
});

test('the vigil theme fills its bars, keeps to D minor, and builds in layers', async () => {
  const { VIGIL, vigilBars, PIECES, FIGHT_MUSIC } = await import('./score.mjs');
  for (const [name, line] of Object.entries(VIGIL.melody)) {
    line.forEach((bar, i) => assert.equal(bar.reduce((sum, note) => sum + note.beats, 0), VIGIL.beatsPerBar, `vigil ${name} bar ${i + 1}`));
    assert.equal(line.length, VIGIL.chords[name].length, `vigil ${name} has a bar for every chord`);
    for (const note of line.flat()) if (note.midi !== null) assert.ok(D_MINOR.has(pitchClass(note.midi)), `vigil note ${note.midi}`);
    line.forEach((bar, i) => {
      const chord = CHORDS[VIGIL.chords[name][i]].lute.map(pitchClass);
      assert.ok(chord.includes(pitchClass(bar[0].midi)), `vigil ${name} bar ${i + 1} lands on its chord`);
    });
  }
  const bars = take(vigilBars(() => 0.5), 4 + 8 + 8 + 8 + 4);
  const intro = bars.slice(0, 4).flatMap((bar) => bar.events);
  assert.ok(intro.every((event) => event.layer === 0), 'intro opens with drone and lute alone');
  const tuneA = bars.slice(4, 12).flatMap((bar) => bar.events);
  assert.ok(tuneA.some((event) => event.inst === 'flute' && event.layer === 1), 'flute and drums lead on strain A');
  assert.ok(tuneA.some((event) => event.inst === 'war' && event.layer === 1));
  const strainB = bars.slice(12, 20).flatMap((bar) => bar.events);
  assert.ok(strainB.some((event) => event.inst === 'horn' && event.layer === 2), 'horn and choir enter on strain B');
  assert.ok(strainB.some((event) => event.inst === 'choir' && event.layer === 2));
  assert.ok(PIECES.vigil && FIGHT_MUSIC.castleward.includes('vigil'));
});

test('Iron Against Stone fills every section continuously, stays in D minor, Drums of Iron is removed, and Practice plays Sheer Stabbornness', async () => {
  const { SIEGE, siegeBars, PIECES, FIGHT_MUSIC, MODE_FIGHT_MUSIC, fightPieceFor } = await import('./score.mjs');
  assert.equal(PIECES.drums, undefined);
  assert.ok(!FIGHT_MUSIC.castleward.includes('drums'));
  for (const list of Object.values(MODE_FIGHT_MUSIC)) assert.ok(!list.includes('drums'));
  assert.equal(fightPieceFor({ mode: 'PRACTICE', worldId: 'castleward', roomCode: 'PRACTICE', matchStartedAt: 0 }), 'battle');
  assert.equal(fightPieceFor({ mode: 'PRACTICE', worldId: 'castleward', roomCode: 'XYZ', matchStartedAt: 42 }), 'battle');
  for (const [name, line] of Object.entries(SIEGE.melody)) {
    line.forEach((bar, i) => assert.equal(bar.reduce((sum, note) => sum + note.beats, 0), SIEGE.beatsPerBar, `${SIEGE.name} ${name} bar ${i + 1}`));
    assert.equal(line.length, SIEGE.chords[name].length, `${SIEGE.name} ${name} has a bar for every chord`);
    for (const note of line.flat()) if (note.midi !== null) assert.ok(D_MINOR.has(pitchClass(note.midi)), `${SIEGE.name} note ${note.midi}`);
    line.forEach((bar, i) => {
      const tones = new Set(CHORDS[SIEGE.chords[name][i]].lute.map(pitchClass));
      const first = bar.find((note) => note.midi !== null);
      assert.ok(tones.has(pitchClass(first.midi)), `${SIEGE.name} ${name} bar ${i + 1} lands on its chord`);
    });
  }
  const bars = take(siegeBars(), 28);
  for (const bar of bars) {
    for (const event of bar.events) {
      assert.ok(INSTRUMENT_LEVELS[event.inst] > 0, `known instrument ${event.inst}`);
      assert.ok(event.beat >= 0 && event.beat < SIEGE.beatsPerBar, `${SIEGE.name} event starts inside bar`);
    }
    assert.ok(bar.events.some((e) => e.inst === 'lute'), `siege ${bar.section} keeps lute pulse alive`);
    assert.ok(bar.events.some((e) => e.inst === 'horn'), `siege ${bar.section} keeps horn voice alive`);
    assert.ok(bar.events.some((e) => e.inst === 'strings'), `siege ${bar.section} keeps strings pad alive`);
  }
  assert.ok(bars.slice(0, 4).some((b) => b.events.some((e) => e.inst === 'war')), 'siege intro drives war drums');
  assert.ok(bars.some((b) => b.events.some((e) => e.inst === 'kettle')), 'siege uses kettle drums');
  assert.ok(bars.some((b) => b.events.some((e) => e.inst === 'anvil')), 'siege uses anvil accents');
  const sbPicks = new Set();
  for (let i = 0; i < 60; i += 1) sbPicks.add(fightPieceFor({ mode: 'SIEGE_BLADES', worldId: 'castleward', roomCode: 'SB', matchStartedAt: i * 11.7 }));
  assert.ok(sbPicks.has('siege') && !sbPicks.has('drums'), 'Siege Blades keeps Iron Against Stone without Drums of Iron');
  assert.ok(MODE_FIGHT_MUSIC.RESTLESS_DAY.includes('siege') && !MODE_FIGHT_MUSIC.RESTLESS_DAY.includes('drums'));
});

test('MusicPlayer reuses pooled panners, disconnects finished sources, resyncs after stalls, and stops its timer on silence', async () => {
  const { MusicPlayer } = await import('./MusicPlayer.mjs');
  const { SoundEngine } = await import('../SoundEngine.mjs');
  let panners = 0;
  let disconnected = 0;
  const ended = [];
  const mkParam = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const mkNode = (isPanner = false) => {
    if (isPanner) panners += 1;
    const node = {
      gain: mkParam(), pan: mkParam(), frequency: mkParam(), detune: mkParam(), Q: mkParam(),
      threshold: mkParam(), knee: mkParam(), ratio: mkParam(), attack: mkParam(), release: mkParam(),
      connect(x) { return x; },
      disconnect() { disconnected += 1; },
      start() {},
      stop() {},
      set onended(fn) { ended.push(fn); },
    };
    return node;
  };
  const ctx = {
    sampleRate: 48000, currentTime: 0, state: 'running', destination: {},
    createGain: () => mkNode(),
    createOscillator: () => mkNode(),
    createBufferSource: () => mkNode(),
    createStereoPanner: () => mkNode(true),
    createBiquadFilter: () => mkNode(),
    createConvolver: () => mkNode(),
    createDynamicsCompressor: () => mkNode(),
    createDelay: () => ({ delayTime: mkParam(), connect(x) { return x; } }),
    createBuffer: (_c, l, sr) => ({ duration: l / sr, getChannelData: () => new Float32Array(l), copyToChannel() {} }),
  };
  const eng = new SoundEngine({ listen: false }).useContext(ctx);
  eng.offline = false;
  const player = new MusicPlayer(eng);
  player.setIntensity(2);
  player.play('siege');
  for (let t = 0; t <= 40; t += 0.25) {
    ctx.currentTime = t;
    player.scheduleUntil(t + 1.2);
    while (ended.length) ended.pop()();
  }
  assert.ok(panners <= 25, `expected pooled panners <= 25 over 40s of siege, got ${panners}`);
  assert.ok(disconnected > 100, `expected finished voices/sources to disconnect, got ${disconnected}`);
  // Simulate a 30-second hitch: scheduler must jump cleanly to currentTime instead of dumping 15 stale bars.
  const beforeBar = player.cue.nextBarAt;
  ctx.currentTime = 80;
  player.scheduleUntil(81.2);
  assert.ok(player.cue.nextBarAt >= 80 && player.cue.nextBarAt > beforeBar + 30, 'resyncs onto clock after stall');
  assert.ok(player.timer !== null, 'timer runs while playing');
  player.play(null);
  assert.equal(player.timer, null, 'timer clears when silenced');
});

test('strings() keeps its oscillators connected after the short rosin noise burst ends', async () => {
  const { strings } = await import('./voices.mjs');
  const mkParam = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const nodes = [];
  const mkNode = (kind) => {
    const n = { kind, gain: mkParam(), frequency: mkParam(), detune: mkParam(), Q: mkParam(), type: '', loop: false, buffer: null, onended: null, stopAt: null, disconnected: false,
      connect(x) { return x; }, disconnect() { this.disconnected = true; }, start() {}, stop(at) { this.stopAt = at; } };
    nodes.push(n);
    return n;
  };
  const ctx = { currentTime: 0, createGain: () => mkNode('gain'), createBiquadFilter: () => mkNode('filter'), createOscillator: () => mkNode('osc'), createBufferSource: () => mkNode('rosin') };
  strings(ctx, {}, { freqs: [146.83, 174.61, 220], start: 1, duration: 3.9, gain: 0.03, noise: {} });
  const rosin = nodes.find((n) => n.kind === 'rosin');
  const oscs = nodes.filter((n) => n.kind === 'osc');
  assert.ok(rosin?.onended, 'rosin cleans itself up when its burst finishes');
  rosin.onended();
  assert.equal(rosin.disconnected, true);
  assert.ok(oscs.every((o) => !o.disconnected), 'string oscillators stay connected through the whole note');
  const oscSentinel = oscs.find((o) => o.onended);
  assert.ok(oscSentinel && oscSentinel.stopAt > 4.5, 'cleanup waits for a full-length oscillator');
  oscSentinel.onended();
  assert.ok(oscs.every((o) => o.disconnected), 'full-length sentinel frees all oscillators at note end');
});

test('Spells & Chivalry taken up: strings swell from B-flat into D major on the cry\'s "...of SWORDS", the horn on "SORCERY"', () => {
  const swell = STINGERS.chivalry;
  assert.equal(swell.bpm, 60);
  assert.equal(swell.withVoice, true);
  const strings = swell.events.filter((event) => event.inst === 'strings');
  assert.ok(strings.length >= 4);
  // the build: B-flat from the first, swelling for most of the cry's first phrase and its breath (0-2.8 s)
  const build = strings.find((event) => event.beat === 0);
  assert.deepEqual([].concat(build.midi).map((m) => m % 12).sort((a, b) => a - b), [2, 5, 10, 10]);
  assert.ok(build.swell > 2);
  // the reveal: a D major chord (the bright third) where master-call-1's "...of SWORDS" begins (2.82 s, +0.05 s delay)
  const reveal = strings.find((event) => [].concat(event.midi).length >= 4 && event.beat > 2);
  assert.ok(Math.abs(reveal.beat - 2.85) < 0.05);
  assert.ok([].concat(reveal.midi).some((m) => m % 12 === 6), 'the major third (F#)');
  assert.ok(swell.events.some((event) => event.inst === 'horn' && Math.abs(event.beat - 4.6) < 0.05), 'the horn on "SORCERY"');
  // brief: over by the end of the cry
  const end = Math.max(...swell.events.map((event) => event.beat + event.beats));
  assert.ok(end < 7);
});

test('Valkyrie is a restrained original D-minor Castleward cue with eight-bar development',async()=>{
 const {PIECES,VALKYRIES,valkyrieBars}=await import('./score.mjs');
 assert.equal(PIECES.valkyrie.bpm,216);
 assert.equal(VALKYRIES.beatsPerBar,6);
 assert.equal(VALKYRIES.scale,'D minor');
 const bars=take(valkyrieBars(),16);
 assert.equal(bars.length,16);
 assert.deepEqual(bars.slice(0,8).map(b=>b.chord),
   ['Dm','Bb','Gm','A','Dm','C','Bb','A']);
 for(const bar of bars){
   assert.ok(bar.events.some(e=>e.inst==='horn'&&e.beat===0),'low brass starts the sacrifice');
   assert.ok(bar.events.some(e=>e.inst==='war'),'war drums supply weight');
   assert.ok(bar.events.some(e=>e.inst==='strings'),'bowed harmonies unify the score');
   assert.ok(bar.events.some(e=>e.inst==='lute'),'Castleward hall timbre persists');
   for(const e of bar.events){
     assert.ok(e.beat>=0&&e.beats>0&&e.beat<6,'event onset stays in the bar');
     assert.ok(e.beat+e.beats<=6.01||e.inst==='drone',
       'only the shared drone sustains beyond the current bar');
     assert.ok(Number.isFinite(e.vel)&&e.vel>0);
     assert.ok(INSTRUMENT_LEVELS[e.inst]>0,'uses known authored synthesis only');
   }
 }
 assert.ok(bars.slice(4,8).some(b=>b.events.some(e=>e.inst==='choir')),
   'voices join the concluding oath');
 assert.deepEqual(bars[0].events,bars[8].events,'eight-bar motif loops without growing state');
});
