// The recordings of 14 December 2026: what was declared, what was recorded, and when each may be said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VOICE_LINE_LIST, beatsOf, linesFor, validateVoiceLines, voiceLine } from './voiceLines.mjs';
import { VOICE_LINES, VoiceDirector } from './voiceRules.mjs';
import { VoiceMoments } from './voiceMoments.mjs';
import { LOOP, VoiceBank, loopTurn } from './VoiceBank.mjs';
import { ENCOUNTERS, GROUNDED_FEED, VoiceEncounters, conclusionOf } from './voiceEncounters.mjs';
import { LECTURE, VoiceLecture, lectureRoll } from './voiceLecture.mjs';
import { killFeedChoice } from '../killFeedText.mjs';
import { VOICE_LIBRARY } from '../../ui/voiceLibrary.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../assets/voice/manifest.json', import.meta.url), 'utf8'));

// id: [Library description, Flavor text, recordings]: the author's words, to the letter
const PACKET = {
  spinningScissors: ['Occasionally when initiating Cutting Corners against nearby opponents.', 'The dangers of running with scissors have been thoroughly documented. Spinning with them remains under investigation.', 1],
  dontBeSquare: ['Occasionally when catching an opponent in the revolutions of Cutting Corners.', 'He has taken considerable measures to ensure that there are no corners.', 1],
  addressEveryone: ['When initiating Cutting Corners in the presence of several nearby opponents.', 'Everyone within striking distance is cordially addressed.', 1],
  // (no longer 'very rarely': the creator wants it whenever a foe is kept at the point, 14 December)
  didYouGetIt: ['During a sustained barrage of Spearer of Bad News against an opponent.', 'The recipient has yet to acknowledge receipt of the news.', 2],
  tooMuchForHim: ['When an opponent receiving the sustained Spearer of Bad News inquiry succumbs to the barrage.', 'The news was evidently more difficult to bear than anticipated.', 2],
  makeYouHeel: ['When harpooning an enemy and subsequently hauling him toward Medescision.', 'The patient has received a different kind of instruction.', 1],
  notOffHook: ['When an enemy remains tethered to Medescision and is subsequently dragged, swung or pulled out of position.', 'Getting off the hook requires considerably more than an apology.', 1],
  manOverMachine: ['Rarely when an on-foot Spellblade deliberately challenges an enemy-operated siege machine.', 'The advantages of man over machine are about to undergo practical examination.', 1],
  ultimatelyNaught: ['When an Ultimate is brought to a premature or particularly unproductive conclusion.', 'The word "Ultimate" was perhaps a little presumptuous.', 1],
  magicAtHome: ['When an attempted use of magic proves unavailable or unsuccessful.', 'His reserves of magic were apparently a matter of speculation.', 1],
  reconsidering: ['When reconsidering a particularly ill-advised engagement or withdrawing from an announced challenge.', 'His assessment of the situation has undergone a rather sudden revision.', 1],
  trySurviving: ['Occasionally upon committing to a particularly threatening attack, Sword Technique or Masterstroke.', 'Survival is apparently being offered as a personal challenge.', 2],
  gloriousResults: ["Rarely as a match or set approaches its conclusion, regardless of the Spellblade's standing.", 'His glorious conclusion has been announced in advance of the results.', 1],
  renownedHumility: ['Rarely when the Spellblade finds himself obliged to acknowledge an inconvenient contradiction.', 'His humility has encountered an exception.', 1],
  buriedHere: ['Rarely in response to a particularly unfortunate demise.', 'The whereabouts of the deceased have since been clarified.', 1],
  speakShortly: ['Upon a defeat that interrupts the Spellblade before he has finished speaking, or when he anticipates returning to battle.', 'Death has necessitated a brief adjournment.', 1],
  takingToGrave: ['Rarely upon defeat, particularly after an exchange of words with another Spellblade.', 'His commitment to confidentiality has become considerably easier to uphold.', 1],
  youGetTheRest: ['When concluding an encounter by defeating an opponent, particularly one whom the Spellblade has already addressed.', 'The remainder of the explanation is no longer required.', 1],
  youreGrounded: ["You're grounded.", "You're grounded.", 1],
  unlikeOthers: ['Exceptionally rarely during battle. Once begun, the Spellblade continues his explanation regardless of what occurs around him, unless he is defeated.', 'It takes considerably longer to explain how to defeat someone than it does to defeat someone.', 4],
  attackEffortHuff: ['Occasionally during a quick sword or gauntlet attack.', 'A small declaration of martial intent.', 1],
  attackEffortGrunt: ['Occasionally during a committed physical strike.', 'He insists that the effort was necessary.', 1],
  attackEffortBark: ['Occasionally during close-quarters combat.', 'His adversary is spared the explanation.', 1],
  attackEffortHa: ['Occasionally during a short, forceful attack.', 'A remarkably concise expression of disapproval.', 1],
  drawnOutEffort: ['Very rarely during prolonged exertion or an especially drawn-out physical predicament.', 'The exertion appears to have outlasted the maneuver.', 1],
  painfulAssessment: ['Rarely in response to a particularly painful or substantial injury.', 'He has elected to provide an audible assessment of the damage.', 1],
};

test('every recording is declared, recorded, and in the Credits with its author\'s words untouched', () => {
  assert.deepEqual(validateVoiceLines({ manifest }).errors, []);
  const library = JSON.stringify(VOICE_LIBRARY);
  for (const [id, [description, note, takes]] of Object.entries(PACKET)) {
    const line = voiceLine(id);
    assert.ok(line, id);
    assert.equal(line.credits.description, description, id);
    assert.equal(line.credits.note, note, id);
    assert.equal(manifest.lines[id]?.length, takes, `${id}: ${takes} recording(s)`);
    assert.ok(library.includes(JSON.stringify(note).slice(1, -1)), `${id} is in the library`);
  }
  // a grunt is never captioned
  for (const id of Object.keys(PACKET)) if (/Effort|Assessment/.test(id)) assert.equal(voiceLine(id).kind, 'exertion', id);
  // the joke is in the spelling: heal, and then heel
  assert.match(voiceLine('makeYouHeel').text, /heal you\. .* you heel\.$/);
});

test('every phrase of the lecture has its own caption, at its own time', () => {
  const beats = manifest.lines.unlikeOthers.map((take) => take.beats);
  voiceLine('unlikeOthers').parts.forEach((part, i) => {
    assert.equal(beats[i].length, part.beats.length);
    assert.equal(part.beats.map((beat) => beat.words).join(' '), part.words, `part ${i + 1} captions say what it says`);
    for (const beat of part.beats) assert.ok(beat.words.length <= 100, beat.words);
  });
  assert.equal(beatsOf('unlikeOthers', 3).at(-1).words, 'cease.');
});

// ------------------------------------------------------------------------------------------------------------ the news

const stage = ({ rand = () => 0.99 } = {}) => {
  const log = [];
  let speaking = null;
  const world = { odds: true, now: 0, cutOff: false, sustained: 0 };
  const encounters = new VoiceEncounters({
    rand,
    say: (line, speaker, options) => {
      if (!world.odds && !options.earned) return false;
      speaking = line;
      log.push({ line, speaker, ...options, at: world.now });
      const long = line === 'didYouGetIt' && options.part === 1;
      return { delay: options.delay ?? 0, seconds: long ? 4.2 : 0.8, ...(long ? { beats: [0, 0.55, 1.07, 1.59, 2.13, 2.65, 3.17, 3.71] } : {}) };
    },
    raise: (speaker, tags, options) => { log.push({ raised: tags, speaker, ...options }); return false; },
    cut: (speaker) => { log.push({ cut: speaker, at: world.now }); speaking = null; },
    sustain: (speaker, line) => { if (world.cutOff || speaking !== line) return false; world.sustained = world.now; return true; },
    speaking: () => speaking,
  });
  return { log, world, encounters };
};
const carriage = (over = {}) => ({ id: 'm1', operatorId: 'doc', x: 0, z: 0, spearer: { firing: true }, harpoon: {}, ...over });
const field = (over = {}) => ({ roomState: 'PLAYING', players: [{ id: 'doc', alive: true, team: 'A', position: { x: 0, y: 0, z: 0 } }, { id: 'foe', alive: true, team: 'B', position: { x: 0, y: 0, z: -4 } }], medescisions: [carriage()], ...over });
const thrust = (at, over = {}) => ({ type: 'damage', attackerId: 'doc', victimId: 'foe', source: 'medescision-thrust', amount: 2, health: 60, at, ...over });

// the barrage from `from` to `to`, six thrusts a second, the clock running with it
function barrage({ encounters, world }, from, to, snapshot = field()) {
  for (let at = from; at < to; at += 1 / 60) {
    world.now = at;
    if (Math.round((at - from) * 60) % 10 === 0) encounters.damage(thrust(at));
    encounters.step(at, snapshot);
  }
}

test('did you get it: asked once the barrage has settled on somebody, then round and round without a pause for as long as it lasts', () => {
  const s = stage();
  barrage(s, 10, 40);
  const asked = s.log.filter((entry) => entry.line === 'didYouGetIt');
  assert.deepEqual(asked.map((entry) => entry.part), [0, 1], 'once, then the one round of them, never begun again');
  assert.ok(asked[0].at >= 10.8 && asked[0].at < 11.2, `a second of it on the same foe (${asked[0].at})`);
  assert.ok(asked[0].opening && asked[1].earned);
  assert.ok(asked[1].at - asked[0].at < 0.65, 'straight on, in time');
  assert.ok(s.world.sustained > 39.9 && !s.log.some((entry) => entry.cut), 'and kept up to the end');
});

test('cut off by something that matters more, he has lost his thread for that barrage', () => {
  const s = stage();
  barrage(s, 10, 14);
  s.world.cutOff = true; barrage(s, 14, 15); s.world.cutOff = false;
  barrage(s, 15, 20);
  assert.equal(s.log.filter((entry) => entry.line === 'didYouGetIt').length, 2);
  // (and one whose mouth was busy at first asks at a later hit)
  const late = stage();
  late.world.odds = false; barrage(late, 10, 13); late.world.odds = true; barrage(late, 13, 15);
  assert.deepEqual(late.log.filter((entry) => entry.line === 'didYouGetIt').map((entry) => entry.part), [0, 1]);
});

test('it stops as the thrusting does, whatever stopped it', () => {
  const ways = {
    'the button let go, or the Charge run out': (s) => s.encounters.medescision({ type: 'medescision', kind: 'spearerEnded', machineId: 'm1', reason: 'charge' }, { carriage: carriage() }),
    'the seat left': (s) => s.encounters.medescision({ type: 'medescision', kind: 'dismounted', machineId: 'm1', playerId: 'doc' }, { carriage: carriage({ operatorId: null }) }),
    'turned to catching bolts': (s) => s.encounters.step(13.02, field({ medescisions: [carriage({ spearer: { firing: false, active: true, posture: true } })] })),
    'the foe slipping out of it': (s) => s.encounters.step(14.5, field()),
    'the operator felled': (s) => s.encounters.death({ victimId: 'doc', killerId: 'foe', source: 'sword', at: 13.02 }),
  };
  for (const [how, stop] of Object.entries(ways)) {
    const s = stage();
    barrage(s, 10, 13);
    assert.ok(!s.log.some((entry) => entry.cut), how);
    stop(s);
    assert.equal(s.log.filter((entry) => entry.cut === 'doc').length, 1, how);
    s.encounters.step(13.1, field());
    assert.ok(!s.log.slice(s.log.findIndex((entry) => entry.cut)).some((entry) => entry.line), `${how}: and nothing after it`);
  }
});

test('it was too much for him: earned by that foe dying of it, at the end of the question being asked', () => {
  const s = stage();
  barrage(s, 10, 13);
  const asked = s.log.filter((entry) => entry.part === 1).at(-1);
  const fall = s.encounters.death({ victimId: 'foe', killerId: 'doc', source: 'medescision-thrust', at: 13 });
  assert.equal(fall.victor, true, 'nothing else is said over him');
  for (let at = 13; at < 14.5; at += 1 / 60) { s.world.now = at; s.encounters.step(at, field()); }
  const payoff = s.log.find((entry) => entry.line === 'tooMuchForHim');
  assert.ok(payoff?.earned, 'no second roll');
  const into = payoff.at - asked.at;
  assert.ok([0.55, 1.07, 1.59, 2.13, 2.65, 3.17, 3.71].some((mark) => Math.abs(into - mark) < 0.03), `between two questions (${into})`);
  assert.ok(payoff.at - 13 < 0.6, 'at once');
  assert.ok(!s.log.slice(s.log.indexOf(payoff) + 1).some((entry) => entry.line === 'didYouGetIt'), 'and the deceased is asked nothing more');

  // Sometimes after defeating the enemy while asking, he asks "Did you get it?" once more cleanly (without looping).
  const retry = stage({ rand: () => 0.1 });
  barrage(retry, 10, 13);
  const retryFall = retry.encounters.death({ victimId: 'foe', killerId: 'doc', source: 'medescision-thrust', at: 13 });
  assert.equal(retryFall.victor, true);
  for (let at = 13; at < 16.0; at += 1 / 60) { retry.world.now = at; retry.encounters.step(at, field()); }
  const askEntries = retry.log.filter((entry) => entry.line === 'didYouGetIt');
  assert.deepEqual(askEntries.map((e) => e.part), [0, 1, 0], 'asks once more (part 0 only) after kill');
  const hushed = retry.log.find((entry) => entry.cut === 'doc');
  assert.ok(hushed && hushed.at - 13 < 0.6, 'the round stops where the payoff would have come');
  const gap = askEntries.at(-1).at - hushed.at;
  assert.ok(Math.abs(gap - 1) < 0.05, `then a full second of nothing before he asks (${gap})`);
  assert.equal(retry.log.some((entry) => entry.line === 'tooMuchForHim'), false);
  assert.ok(voiceLine('didYouGetIt').rarity < 0.6 && voiceLine('didYouGetIt').cooldown >= 60, 'lowered trigger rate and longer cooldown');
});

test('not for a foe who dies of something else, or of a barrage he was never asked about', () => {
  let s = stage();
  barrage(s, 10, 13);
  assert.equal(s.encounters.death({ victimId: 'foe', killerId: 'other', source: 'sword', at: 13 }).victor, false);
  assert.ok(s.log.some((entry) => entry.cut === 'doc'), 'he stops asking');
  s = stage();
  s.world.odds = false;
  barrage(s, 10, 13);
  const fall = s.encounters.death({ victimId: 'foe', killerId: 'doc', source: 'medescision-thrust', at: 13 });
  assert.equal(fall.victor, false);
  assert.deepEqual(fall.kill, ['spearerKill'], 'a rare remark of its own at most');
});

test('wherever in the round that foe dies, the answer falls between two questions and the asking is cut', () => {
  for (const at of [13, 16.4, 21.05, 27.77]) {
    const s = stage();
    barrage(s, 10, at);
    const from = s.log.find((entry) => entry.part === 1).at;
    s.encounters.death({ victimId: 'foe', killerId: 'doc', source: 'medescision-thrust', at });
    for (let t = at; t < at + 1.5; t += 1 / 60) { s.world.now = t; s.encounters.step(t, field()); }
    const payoff = s.log.find((entry) => entry.line === 'tooMuchForHim');
    assert.ok(payoff && payoff.at - at < 0.75, `${at}: at once`);
    assert.ok(payoff.at - s.world.sustained < 0.05, 'asking right up to it');
    const into = (payoff.at - from) % 4.2;
    assert.ok([0, 0.55, 1.07, 1.59, 2.13, 2.65, 3.17, 3.71, 4.2].some((mark) => Math.abs(into - mark) < 0.03), `${at}: between two questions (${into})`);
    assert.ok(s.log.some((entry) => entry.cut === 'doc'));
  }
});

// the recorded round of them, as a decoder gives it (PCM16 mono or stereo)
function recording(name) {
  const bytes = readFileSync(new URL(`../../assets/voice/${name}.wav`, import.meta.url));
  let at = 12, format = null, data = null;
  while (at + 8 <= bytes.length) {
    const id = bytes.toString('latin1', at, at + 4), size = bytes.readUInt32LE(at + 4);
    if (id === 'fmt ') format = { count: bytes.readUInt16LE(at + 10), rate: bytes.readUInt32LE(at + 12) };
    if (id === 'data') data = bytes.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2);
  }
  const length = data.length / 2 / format.count;
  return { rate: format.rate, channels: Array.from({ length: format.count }, (_, c) => Float32Array.from({ length }, (__, i) => data.readInt16LE((i * format.count + c) * 2) / 32768)) };
}
// the longest quiet stretch in a run of samples (seconds)
function longestQuiet(data, rate, level = 0.03) {
  const block = Math.round(rate * 0.005); let run = 0, most = 0;
  for (let i = 0; i + block <= data.length; i += block) {
    let sum = 0; for (let k = i; k < i + block; k += 1) sum += data[k] ** 2;
    run = Math.sqrt(sum / block) < level ? run + 1 : 0; most = Math.max(most, run);
  }
  return most * 0.005;
}

test('the round of them meets its own beginning with no more of a gap than between any two, whatever silence the decoder put in front', () => {
  const { channels, rate } = recording('did-you-get-it-2'), seconds = VOICE_LINES.didYouGetIt.loops[1];
  for (const silence of [0, 0.048, 0.1]) {
    const decoded = channels.map((data) => { const out = new Float32Array(data.length + Math.round(silence * rate)); out.set(data, Math.round(silence * rate)); return out; });
    const [turn] = loopTurn(decoded, rate, seconds);
    assert.equal(turn.length, Math.round(seconds * rate));
    const twice = new Float32Array(turn.length * 2); twice.set(turn); twice.set(turn, turn.length);
    const within = longestQuiet(turn.subarray(Math.round(0.1 * rate), Math.round(4 * rate)), rate), seam = longestQuiet(twice.subarray(Math.round(4 * rate), Math.round(4.5 * rate)), rate);
    assert.ok(seam > 0.03 && seam <= within + 0.02, `the seam ${seam}s, between questions up to ${within}s`);
    assert.ok(Math.abs(turn.at(-1)) < 1e-6 && Math.abs(turn[0]) < 1e-6, 'and no click');
  }
});

test('kept up, it plays on as one sound; left alone, it ends by itself; cut, it is over', () => {
  const played = [], engine = { running: true, now: 100, onReady: () => {}, duck: () => {}, playBuffer: (buffer, options) => {
    const handle = { buffer, options, kept: [], stop: () => { handle.stopped = true; }, keep: (seconds) => handle.kept.push(engine.now + seconds) };
    played.push(handle); return handle;
  } };
  const bank = new VoiceBank(engine, { director: new VoiceDirector({ rand: () => 0 }), timbre: null });
  const cuts = []; bank.onCut = (speaker, info) => cuts.push(info);
  bank.takes.set('didYouGetIt', [{ duration: 0.78 }, { duration: 4.4 }]);
  bank.takeBeats.set('didYouGetIt', [null, [0, 0.55]]);
  assert.ok(bank.say('didYouGetIt', { speaker: 'doc', part: 0, opening: true }));
  assert.equal(bank.sustain('doc', 'didYouGetIt'), false, 'the single asking does not go round');
  engine.now += 0.6;
  assert.ok(bank.say('didYouGetIt', { speaker: 'doc', part: 1, earned: true })?.loop);
  assert.equal(played[1].options.loop, true);
  assert.equal(cuts.at(-1).wasSentence, false, 'following on from himself is no interruption');
  for (let i = 0; i < 60 * 30; i += 1) { engine.now += 1 / 60; assert.equal(bank.sustain('doc', 'didYouGetIt'), true); }
  assert.equal(played.length, 2, 'one sound throughout');
  assert.ok(played[1].kept.at(-1) > engine.now && played[1].kept.at(-1) <= engine.now + LOOP.leaseSec);
  assert.equal(bank.director.saying('doc', engine.now), 'didYouGetIt');
  bank.cut('doc', 0.09, { done: true });
  assert.ok(played[1].stopped); assert.equal(bank.sustain('doc', 'didYouGetIt'), false);
  // a page put away mid-round: nobody keeps it up, and the sound was already told when to end
  bank.say('didYouGetIt', { speaker: 'doc', part: 1, earned: true });
  engine.now += LOOP.leaseSec + 0.1;
  assert.equal(bank.director.saying('doc', engine.now), null); assert.equal(bank.sustain('doc', 'didYouGetIt'), false);
});

// ---------------------------------------------------------------------------------------------------------- the harpoon

const raisedFor = (s, tag) => s.log.filter((entry) => entry.raised?.includes(tag));
const hook = (s, over = {}) => s.encounters.medescision({ type: 'medescision', kind: 'harpoonEmbedded', machineId: 'm1', targetKind: 'player', targetId: 'foe', ally: false, ...over }, { carriage: carriage(), positionOf: () => ({ x: 0, y: 0, z: -14 }) });
const walk = (s, from, to, { entrenched = false } = {}) => {
  for (let i = 0; i <= 40; i += 1) s.encounters.step(i / 20, field({ medescisions: [carriage({ harpoon: { entrenched } })] }), (id) => (id === 'foe' ? { x: from.x + (to.x - from.x) * i / 40, y: 0, z: from.z + (to.z - from.z) * i / 40 } : { x: 0, y: 0, z: 0 }));
};

test('a harpoon: whoever it is in may ask to have it taken off; never an ally on a rescue line', () => {
  let s = stage();
  hook(s);
  assert.equal(raisedFor(s, 'harpooned')[0].speaker, 'foe');
  const [say] = linesFor('foe', ['harpooned']);
  assert.equal(say.line, 'getThingOff');
  assert.ok(voiceLine('getThingOff').rarity * say.chanceScale >= 0.3, 'a real chance of it');
  s = stage();
  hook(s, { ally: true });
  assert.equal(s.log.length, 0);
});

test('heel once he is really hauled in; off the hook once he is really dragged out of line; one remark a harpoon', () => {
  let s = stage();
  hook(s);
  assert.equal(raisedFor(s, 'hauledIn').length, 0, 'not for the harpoon alone');
  walk(s, { x: 0, z: -14 }, { x: 0, z: -13 });
  assert.equal(raisedFor(s, 'hauledIn').length, 0);
  walk(s, { x: 0, z: -13 }, { x: 0, z: -7 });
  assert.deepEqual(raisedFor(s, 'hauledIn').map((entry) => entry.speaker), ['doc']);
  s = stage();
  hook(s);
  s.encounters.medescision({ type: 'medescision', kind: 'entrenched', machineId: 'm1', targetKind: 'player', targetId: 'foe' }, { carriage: carriage(), positionOf: () => ({ x: 0, y: 0, z: -14 }) });
  walk(s, { x: 0, z: -14 }, { x: 10, z: -14 }, { entrenched: true });
  assert.equal(raisedFor(s, 'draggedOnLine').length, 1);
  assert.equal(raisedFor(s, 'hauledIn').length, 0);
  assert.deepEqual(raisedFor(s, 'prolongedExertion').map((entry) => entry.speaker), ['foe'], 'a long way to be dragged');
});

// ----------------------------------------------------------------------------------------------------- man over machine

const duelling = (z, speed, over = {}) => ({ roomState: 'PLAYING', players: [
  { id: 'man', alive: true, team: 'A', position: { x: 0, y: 0, z }, velocity: { x: 0, y: 0, z: -speed }, ...over },
  { id: 'pilot', alive: true, team: 'B', operatingRamId: 'ram', position: { x: 0, y: 0, z: 0 } }],
machines: [{ id: 'ram', operatorId: 'pilot', x: 0, y: 0, z: 0, health: 100 }] });
const challenge = (s) => {
  s.encounters.raise = (speaker, tags) => { s.log.push({ raised: tags, speaker }); if (tags.includes('machineChallenge')) s.encounters.challenged(speaker, 1); return true; };
  for (let i = 0; i < 12; i += 1) s.encounters.step(i / 10, duelling(12 - i * 0.6, 6));
};

test('man over machine: run at on foot, an enemy in the seat; the one he meant is remembered', () => {
  let s = stage();
  challenge(s);
  assert.equal(raisedFor(s, 'machineChallenge').length, 1);
  // ...and he is the one it defeats
  assert.deepEqual(s.encounters.death({ victimId: 'man', killerId: 'pilot', source: 'sofist', at: 5 }).facts, ['challengeLost']);
  assert.ok(linesFor('man', ['death'], { facts: ['challengeLost'] }).find((say) => say.line === 'defeat').chanceScale > 1, 'he is a knight');
  // felled by anybody else, the machine had nothing to do with it
  s = stage(); challenge(s);
  assert.deepEqual(s.encounters.death({ victimId: 'man', killerId: 'other', source: 'sword', at: 5 }).facts, []);
  // the operator felled, or the machine wrecked: might has made knight
  s = stage(); challenge(s);
  assert.equal(s.encounters.death({ victimId: 'pilot', killerId: 'man', source: 'sword', at: 5 }).victor, true);
  s = stage(); challenge(s);
  assert.equal(s.encounters.machineDestroyed('ram', 'man'), true);
  assert.equal(s.log.at(-1).line, 'victory');
  // backing away from it
  s = stage(); challenge(s);
  for (let i = 0; i < 15; i += 1) s.encounters.step(3 + i / 10, duelling(8 + i * 0.4, -4));
  assert.equal(raisedFor(s, 'challengeAbandoned').length, 1);
  // never from a seat of his own, nor at his own side's machine
  s = stage();
  for (let i = 0; i < 12; i += 1) s.encounters.step(i / 10, duelling(12 - i * 0.6, 6, { operatingBallistaId: 'b' }));
  for (let i = 0; i < 12; i += 1) s.encounters.step(2 + i / 10, duelling(12 - i * 0.6, 6, { team: 'B' }));
  assert.equal(raisedFor(s, 'machineChallenge').length, 0);
});

// --------------------------------------------------------------------------------------------------- the smaller moments

test('a Masterstroke is only for naught when it was: one that hurt somebody, or won its kill, is not', () => {
  const begin = (s) => s.encounters.ultimateBegan('foe', 'sunder', 10, { position: { x: 0, z: 0 }, foes: [{ x: 3, z: 0 }] });
  let s = stage(); begin(s);
  assert.ok(s.encounters.death({ victimId: 'foe', killerId: 'me', source: 'sword', at: 12 }).kill.includes('ultimateThwarted'));
  s = stage(); begin(s);
  s.encounters.damage({ attackerId: 'foe', victimId: 'me', source: 'rupture', amount: 40, health: 50, at: 11 });
  assert.ok(!s.encounters.death({ victimId: 'foe', killerId: 'me', source: 'sword', at: 12 }).kill.includes('ultimateThwarted'));
  s = stage(); begin(s);
  assert.ok(!s.encounters.death({ victimId: 'foe', killerId: 'me', source: 'sword', at: 30 }).kill.includes('ultimateThwarted'), 'a death long after it');
  // his own, run out: judged once whatever it left in the air is down
  s = stage(); begin(s);
  s.encounters.ultimateOver('foe', 14);
  s.encounters.step(15, field());
  assert.equal(raisedFor(s, 'ownUltimateWasted').length, 0);
  s.encounters.step(16.1, field());
  assert.equal(raisedFor(s, 'ownUltimateWasted').length, 1);
});

test('magic fails him when it was really refused: asked for again and again, or broken in the hand', () => {
  const s = stage();
  s.encounters.magicFailed('me', 1);
  s.encounters.magicFailed('me', 1.5);
  assert.equal(s.log.length, 0, 'one hopeful press is nothing');
  s.encounters.magicFailed('me', 2);
  assert.equal(raisedFor(s, 'magicFailed').length, 1);
  s.encounters.magicFailed('me', 9, { broken: true });
  assert.equal(raisedFor(s, 'magicFailed').length, 2);
});

test('humility, a plot already chosen, words already exchanged', () => {
  const s = stage(), here = { x: 0, z: 0 };
  s.encounters.spoken('acceptSaint', 'me', 10, { position: here });
  assert.ok(s.encounters.death({ victimId: 'foe', killerId: 'me', source: 'sword', at: 14 }).kill.includes('boastUpheld'));
  s.encounters.spoken('acceptSaint', 'me', 20, { position: here });
  assert.ok(s.encounters.death({ victimId: 'me', killerId: 'foe', source: 'sword', at: 24 }).fallen.includes('humbled'));
  s.encounters.spoken('goodBurialSpot', 'me', 30, { foe: 'foe', position: here });
  const fall = s.encounters.death({ victimId: 'foe', killerId: 'me', source: 'sword', at: 34 });
  assert.ok(fall.kill.includes('burialKill') && fall.kill.includes('addressedKill'));
  s.encounters.spoken('hackSlash', 'a', 40, { position: here });
  s.encounters.spoken('hackSlash', 'b', 41, { position: here });
  assert.ok(s.encounters.death({ victimId: 'a', killerId: 'b', source: 'sword', at: 45 }).fallen.includes('wordsExchanged'));
  // the words about a spot somebody else chose are never the fallen's
  assert.ok(!Object.keys(voiceLine('buriedHere').triggers).some((tag) => tag === 'death'));
});

test('glorious results: as the end really nears, for whoever is winning and whoever is not, once a match', () => {
  const duel = (a, b, over = {}) => ({ roomState: 'PLAYING', scoreToWin: 5, players: [{ id: 'a', alive: true, kills: a, position: { x: 0, y: 0, z: 0 } }, { id: 'b', alive: true, kills: b, position: { x: 30, y: 0, z: 0 } }], ...over });
  assert.equal(conclusionOf(duel(2, 1), 0).near, false);
  assert.equal(conclusionOf(duel(4, 1), 0).near, true);
  assert.equal(conclusionOf(duel(1, 1, { matchSeconds: 240, matchStartedAt: 0 }), 215).near, true);
  assert.equal(conclusionOf({ roomState: 'PLAYING', players: [], siegeBlades: { format: 'MATCH', matchRounds: 5, roundNumber: 5, scores: {} } }, 0).near, true);
  assert.equal(conclusionOf({ roomState: 'PLAYING', mode: 'PRACTICE', players: [], matchSeconds: null }, 0).near, false);
  const s = stage();
  for (let i = 0; i < 5; i += 1) s.encounters.step(i, duel(4, 1));
  const raised = raisedFor(s, 'conclusionNear');
  assert.deepEqual(raised.map((entry) => [entry.speaker, entry.facts]), [['a', []], ['b', ['losing']]]);
});

test('grounded: only for the three lines of the feed that say so', () => {
  const ids = new Set();
  for (let i = 0; i < 4000; i += 1) for (const killerId of [null, 'k']) {
    const copy = killFeedChoice({ type: 'death', victimId: 'v', killerId, source: 'abyss', at: i / 7 }, killerId ? 'Karl' : null, 'Vera', { mode: 'FFA' });
    if (/grounded perspective/.test(copy?.text ?? '') || copy?.text === 'Karl grounded Vera.') ids.add(copy.id);
    else assert.ok(!GROUNDED_FEED.includes(copy?.id), copy?.text);
  }
  assert.deepEqual([...ids].sort(), [...GROUNDED_FEED].sort());
});

test('a defeat that cut him off: he will speak to them shortly, if there is a return to do it on', () => {
  const fell = (extra, over = {}) => new VoiceMoments().death({ victimId: 'v', killerId: 'k', source: 'sword', at: 10, respawnAt: 13, ...over }, { extra: { nap: true, ...extra } }).fallen;
  assert.equal(fell({ lectureCut: true, victimWasSpeaking: true })[0].line, 'speakShortly');
  const scale = (fallen) => fallen.find((say) => say.line === 'speakShortly')?.chanceScale ?? 0;
  assert.ok(scale(fell({ lectureCut: true })) > scale(fell({ victimWasSpeaking: true })) && scale(fell({ victimWasSpeaking: true })) > scale(fell({})));
  assert.equal(scale(fell({ lectureCut: true }, { decisive: true, respawnAt: null })), 0, 'not at the end of the match');
});

// ---------------------------------------------------------------------------------------------------------- the lecture

function hall({ players = {} } = {}) {
  const played = [], captions = [];
  const engine = { now: 0, running: true, muted: false, levels: {}, onReady() {}, duck() {}, playBuffer(buffer, options) {
    if (!engine.running) return null;
    const handle = { buffer, options, at: engine.now, stopped: null, gain: options.gain, place: ({ gain }) => { handle.gain = gain; }, stop: () => { handle.stopped ??= engine.now; } };
    played.push(handle);
    return handle;
  } };
  const bank = new VoiceBank(engine, { director: new VoiceDirector({ rand: () => 0 }), timbre: null });
  for (const line of VOICE_LINE_LIST) if (manifest.lines[line.id]) { bank.takes.set(line.id, manifest.lines[line.id].map((take) => ({ duration: take.seconds, line: line.id }))); bank.takeBeats.set(line.id, manifest.lines[line.id].map((take) => take.beats ?? null)); }
  const where = { me: 1, foe: 1, ...players };
  const lecture = new VoiceLecture({ voice: bank, place: (id) => ({ pan: 0, gain: where[id], close: id === 'me' }), caption: (said, speaker) => captions.push({ at: engine.now, speaker, text: said?.text ?? null }) });
  const alive = new Set(['me', 'foe', 'other']);
  const run = (until, dt = 0.05) => { while (engine.now < until) { engine.now = Math.min(until, engine.now + dt); lecture.step((id) => alive.has(id)); } };
  const parts = () => played.filter((each) => each.buffer.line === 'unlikeOthers');
  return { bank, engine, lecture, played, captions, where, alive, run, parts };
}

test('the lecture is said from beginning to end, its four recordings in order, a phrase at a time', () => {
  const h = hall();
  h.lecture.begin('foe');
  h.run(80);
  assert.deepEqual(h.parts().map((each) => h.bank.takes.get('unlikeOthers').indexOf(each.buffer)), [0, 1, 2, 3]);
  for (const [i, each] of h.parts().entries()) if (i) assert.ok(each.at >= h.parts()[i - 1].at + h.parts()[i - 1].buffer.duration, 'never over the one before');
  const phrases = h.captions.map((each) => each.text).filter((text, i, all) => text && text !== all[i - 1]);
  assert.deepEqual(phrases, voiceLine('unlikeOthers').parts.flatMap((part) => part.beats.map((beat) => beat.words)));
  assert.equal(h.captions.at(-1).text, null);
  assert.equal(h.lecture.giving('foe'), false);
  assert.equal(h.bank.director.saying('foe', 80), null, 'and he may speak again');
});

test('nothing he or anybody else might say interrupts it; everybody else goes on speaking', () => {
  const h = hall();
  h.lecture.begin('foe');
  h.run(30);
  const loud = [['victory', { cry: true }], ['defeat', { force: true }], ['sunderCall', { cry: true }], ['notRightNow', { force: true }], ['heavyHurt', { force: true }], ['death', { force: true }], ['attackEffortHa', { force: true }], ['tooMuchForHim', { earned: true }]];
  for (const [line, options] of loud) assert.equal(h.bank.say(line, { speaker: 'foe', ...options }), false, `he says no ${line}`);
  // another knight's loudest, including the two that silence others
  assert.ok(h.bank.say('notRightNow', { speaker: 'other', force: true, source: { x: 0, z: 0 } }));
  h.bank.say('silentTreatment', { speaker: 'other', force: true, disruptedSpeaker: 'foe' });
  h.engine.now += 6;
  assert.ok(h.bank.say('victory', { speaker: 'other', cry: true }));
  assert.equal(h.bank.say('whirlLikeAWind', { speaker: 'third', force: true }), false, 'one sentence at a time among the rest, as ever');
  // whatever would cut an ordinary line
  h.bank.cut('foe');
  h.run(70);
  assert.ok(h.parts().every((each) => each.stopped === null || each.stopped >= each.at + each.buffer.duration), 'it was never stopped');
  assert.equal(h.parts().length, 4);
});

test('an ordinary sentence of somebody else\'s is not held up by it', () => {
  const h = hall();
  h.lecture.begin('foe');
  h.run(10);
  assert.ok(h.bank.say('whirlLikeAWind', { speaker: 'other' }));
});

test('only his defeat ends it: at once, for good, and his return does not bring it back', () => {
  const h = hall();
  h.lecture.begin('foe');
  h.run(25);
  assert.equal(h.lecture.end('foe'), true);
  assert.ok(h.parts().at(-1).stopped !== null);
  h.run(120);
  assert.equal(h.parts().length, 2, 'nothing of it after that');
  assert.equal(h.lecture.begin('foe') && h.lecture.given.has('foe'), true);
  h.lecture.reset();
  assert.ok(h.bank.say('speakShortly', { speaker: 'foe', force: true }), 'he may promise to go on');
  // and seen down without a word of it from the host, the same
  const g = hall();
  g.lecture.begin('foe');
  g.run(5);
  g.alive.delete('foe');
  g.run(6);
  assert.equal(g.lecture.giving('foe'), false);
});

test('somebody who walks up hears it from wherever it has got to', () => {
  const h = hall({ players: { foe: 0 } });
  h.lecture.begin('foe');
  h.run(24);
  assert.ok(h.parts().every((each) => each.gain === 0), 'out of earshot: going on, unheard');
  assert.ok(h.captions.every((each) => each.text === null), 'and unwritten');
  h.where.foe = 0.8;
  h.run(25);
  assert.ok(h.parts().at(-1).gain > 0.5);
  assert.match(h.captions.at(-1).text, /considerably more conducive/);
  assert.equal(h.parts().length, 2, 'the same recording, not begun again');
  // the sound off until then: taken up from the middle of the recording
  const g = hall();
  g.engine.running = false;
  g.lecture.begin('foe');
  g.run(10);
  g.engine.running = true;
  g.run(11);
  assert.ok(Math.abs(g.parts()[0].options.offset - 10) < 0.2, String(g.parts()[0].options.offset));
});

test('it is exceptionally rare: the same roll everywhere, once a match for a knight, and not again for a long while', () => {
  const blow = (i, attackerId = 'foe') => ({ type: 'damage', attackerId, victimId: 'me', source: 'sword', amount: 25, at: i * 1.7 });
  const n = 60000;
  let hits = 0;
  for (let i = 0; i < n; i += 1) if (lectureRoll(blow(i)) < VOICE_LINES.unlikeOthers.chance) hits += 1;
  assert.ok(hits > 5 && hits / n < 0.0012, `${hits} in ${n} blows`);
  const h = hall();
  const lucky = Array.from({ length: n }, (_, i) => blow(i)).filter((event) => lectureRoll(event) < VOICE_LINES.unlikeOthers.chance);
  assert.equal(h.lecture.struck(lucky[0], { practice: true }), false, 'never the yard');
  assert.equal(h.lecture.struck({ ...lucky[0], source: 'burn' }), false);
  assert.equal(h.lecture.struck(lucky[0]), true);
  h.lecture.end('foe');
  assert.equal(h.lecture.struck({ ...lucky[0] }), false);
  h.lecture.reset();
  assert.equal(h.lecture.struck({ ...lucky[0], at: lucky[0].at + 0.0001 }), false, 'the next match does not bring it round again at once');
  assert.ok(LECTURE.line === 'unlikeOthers' && VOICE_LINES.unlikeOthers.cooldown >= 1200);
});

test('the Credits play the four of them one after another, and stop when told', () => {
  const h = hall();
  assert.equal(h.bank.preview('unlikeOthers'), true);
  assert.equal(h.parts().length, 4);
  assert.ok(h.parts().every((each, i, all) => !i || each.options.delay > all[i - 1].options.delay + all[i - 1].buffer.duration));
  h.bank.stopPreview();
  assert.ok(h.parts().every((each) => each.stopped !== null));
  assert.ok(h.bank.previewSeconds('unlikeOthers') > 60, 'long enough for its button to offer to stop it');
});

test('the runtime feeds all of it, and the fall is what ends the lecture', () => {
  const runtime = readFileSync(new URL('../GameRuntime.mjs', import.meta.url), 'utf8');
  assert.match(runtime, /const lectureCut = this\.lecture\.end\(event\.victimId\);/);
  assert.match(runtime, /if \(!this\.playing\) this\.lecture\?\.reset\(\);/);
  assert.match(runtime, /this\.encounters\.medescision\(event,/);
  assert.match(runtime, /GROUNDED_FEED\.includes\(copy\.id\)/);
  assert.ok(ENCOUNTERS.news.line === 'didYouGetIt' && ENCOUNTERS.news.payoff === 'tooMuchForHim');
});
