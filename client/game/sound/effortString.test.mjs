import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EFFORT_STEP_TAGS, EFFORT_STRING, EffortString } from './effortString.mjs';
import { VOICE_TAGS, linesFor, recordedTakes, validateVoiceLines, voiceLine } from './voiceLines.mjs';
import { VOICE_LINES, VoiceDirector } from './voiceRules.mjs';
import { VoiceBank } from './VoiceBank.mjs';
import { LAST_EFFORT, alignPhase, bestEntry, spokenFrame, strainCourse, voiceTrack } from './voiceSplice.mjs';
import { VoiceWatch, WATCH } from './voiceWatch.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../assets/voice/manifest.json', import.meta.url), 'utf8'));
const always = () => 0;

test('the five efforts are one string, in order: each step its own recorded line', () => {
  const lines = EFFORT_STEP_TAGS.map((tag) => linesFor('k', [tag]).map((say) => say.line));
  assert.deepEqual(lines, [['attackEffortHuff'], ['attackEffortGrunt'], ['attackEffortBark'], ['attackEffortHa'], ['drawnOutEffort']]);
  for (const [id] of lines) assert.ok(recordedTakes(manifest.lines).has(id), `${id} can be heard`);
  // (the fifth is the head of the drawn-out effort, said as a stretch of its one take: no line of its own)
  assert.ok(EFFORT_STRING.headSec > 0.8 && EFFORT_STRING.headSec < manifest.lines.drawnOutEffort[0].seconds);
  for (const gone of ['effortFive', 'lastEffort']) assert.equal(voiceLine(gone), undefined, `${gone} is not a line any more`);
  assert.equal(VOICE_TAGS.lastEffortDeath, undefined);
});

test('two knights trading blows climb the string together, whoever swings; it rests once done', () => {
  const string = new EffortString({ rand: always });
  const heard = [];
  // a and b alternate, then a swings twice running: every blow says the next step
  [['a', 'b', 0], ['b', 'a', 0.7], ['a', 'b', 1.3], ['a', 'b', 1.9], ['b', 'a', 2.6]].forEach(([who, foe, at]) => {
    const step = string.next(who, foe, at);
    string.said(who, foe, at, step);
    heard.push([who, step]);
  });
  assert.deepEqual(heard, [['a', 1], ['b', 2], ['a', 3], ['a', 4], ['b', 5]]);
  // done: that pair is quiet for a while, then may begin again
  assert.equal(string.next('a', 'b', 3.2), 0);
  assert.equal(string.next('a', 'b', 2.6 + EFFORT_STRING.restSec + 0.1), 1);
  // another pair is its own string
  assert.equal(string.next('a', 'c', 3.3), 1);
});

test('a lull ends a string before its top; a blow that was not heard does not climb it; nobody in reach, no string', () => {
  const string = new EffortString({ rand: always });
  string.said('a', 'b', 0, string.next('a', 'b', 0));
  assert.equal(string.next('b', 'a', 0.5), 2);
  // (not heard: the mouth was busy) the next blow still asks for the second
  assert.equal(string.next('a', 'b', 1.0), 2);
  string.said('a', 'b', 1.0, 2);
  assert.equal(string.next('b', 'a', 1.0 + EFFORT_STRING.gapSec + 0.1), 0, 'lapsed, and resting');
  assert.equal(string.next('a', null, 20), 0);
  // a fresh exchange does not always begin one (a failed roll waits a while)
  const rare = new EffortString({ rand: () => 0.99 });
  assert.equal(rare.next('a', 'b', 0), 0);
  assert.equal(rare.next('a', 'b', 1), 0);
});

test('a last stand is a swing at a foe with almost nothing left: the plain HIYAAAH; falling soon after it may turn it, once', () => {
  const string = new EffortString();
  assert.ok(string.lastStand(EFFORT_STRING.lastStandHealth, 'b'));
  assert.ok(!string.lastStand(EFFORT_STRING.lastStandHealth + 1, 'b'));
  assert.ok(!string.lastStand(10, null), 'at nobody: no stand');
  assert.deepEqual(linesFor('a', ['lastStandSwing']).map((say) => say.line), ['effort']);
  assert.equal(LAST_EFFORT.from, 'effort');
  string.stood('a', 10);
  assert.ok(string.fellAfterStand('a', 10 + EFFORT_STRING.lastStandSec - 0.1));
  assert.ok(!string.fellAfterStand('a', 10.5), 'spent');
  string.stood('a', 20);
  assert.ok(!string.fellAfterStand('a', 20 + EFFORT_STRING.lastStandSec + 0.1), 'too long after');
});

// the game's own takes, as the WAV fallbacks (16-bit mono), to read and splice as the bank does
function readWav(name) {
  const bytes = readFileSync(new URL(`../../assets/voice/${name}.wav`, import.meta.url));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12, rate = 0, data = null;
  while (at < bytes.length) {
    const id = bytes.toString('ascii', at, at + 4), size = view.getUint32(at + 4, true);
    if (id === 'fmt ') rate = view.getUint32(at + 12, true);
    if (id === 'data') data = Float32Array.from({ length: size / 2 }, (_, i) => view.getInt16(at + 8 + i * 2, true) / 32768);
    at += 8 + size + (size % 2);
  }
  return { data, rate };
}
const hiyaaah = readWav('effort-1'), drawnOut = readWav('drawn-out-effort-1');
const asBuffer = ({ data, rate }) => ({ duration: data.length / rate, sampleRate: rate, numberOfChannels: 1, getChannelData: () => data });

test('a take is read for its pitch and loudness: a pure tone is found at its pitch, silence is not voiced', () => {
  const rate = 22050, tone = Float32Array.from({ length: rate }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 220 * i / rate));
  const track = voiceTrack(tone, rate);
  const mid = track.hz[Math.floor(track.hz.length / 2)];
  assert.ok(Math.abs(mid - 220) < 4, `220 Hz read as ${mid}`);
  assert.ok(voiceTrack(new Float32Array(rate), rate).hz.every((hz) => hz === 0));
  // the HIYAAAH falls from about 320 Hz to about 160 Hz across its shout, as recorded
  const shout = voiceTrack(hiyaaah.data, hiyaaah.rate);
  const at = (sec) => shout.hz[spokenFrame(shout, sec)];
  assert.ok(at(0.3) > 260 && at(0.3) < 360, `${at(0.3)} Hz at 0.3 s`);
  assert.ok(at(0.7) > 140 && at(0.7) < 220, `${at(0.7)} Hz at 0.7 s`);
});

test('the HIYAAAH turns into the drawn-out effort at the point that matches where it had got to', () => {
  const from = voiceTrack(hiyaaah.data, hiyaaah.rate), into = voiceTrack(drawnOut.data, drawnOut.rate);
  for (const sec of [0.1, 0.25, 0.4, 0.6, 0.75, Infinity]) {
    const entry = bestEntry(from, sec, into, LAST_EFFORT);
    assert.ok(entry.sec >= LAST_EFFORT.entry[0] && entry.sec <= LAST_EFFORT.entry[1] + 0.02, `${sec}: entered at ${entry.sec}`);
    const a = from.hz[spokenFrame(from, sec)], b = into.hz[spokenFrame(into, entry.sec)];
    const apart = Math.abs(12 * Math.log2(b / a));
    // (the effort's strain sits between about 255 and 410 Hz: the HIYAAAH's low end is met as near as it can be)
    assert.ok(apart < (a < 240 ? 6.5 : 2), `${sec}: ${a.toFixed(0)} Hz into ${b.toFixed(0)} Hz (${apart.toFixed(1)} st)`);
  }
  // the course from there: the strain to its end, then the breath running out
  assert.deepEqual(strainCourse(0.3), [[0.3, 1.08], [2.29, 2.8]]);
  assert.deepEqual(strainCourse(1.07), [[2.29, 2.8]]);
});

test('the turn is lined up to the period: the wave it goes into is in step with the one it leaves', () => {
  const rate = 22050, wave = (phase) => Float32Array.from({ length: rate }, (_, i) => Math.sin(2 * Math.PI * 200 * i / rate + phase));
  const a = wave(0), b = wave(1.3);
  const lag = alignPhase(a, 4000, b, 4000, 600, Math.round(rate / 200));
  // b runs 1.3 rad ahead: lined up, it is read that much later... or a period earlier
  const shifted = (4000 + lag) / rate * 2 * Math.PI * 200 + 1.3, there = 4000 / rate * 2 * Math.PI * 200;
  assert.ok(Math.abs(Math.sin(shifted) - Math.sin(there)) < 0.05 && Math.abs(Math.cos(shifted) - Math.cos(there)) < 0.05, `lag ${lag}`);
});

// a bank whose takes are the game's own, on a clock that is set by hand: what it plays, and how, is written down
function strainBank() {
  const played = [];
  const engine = {
    onReady() {}, running: true, now: 0,
    playBuffer(buffer, options) {
      const handle = { buffer, options, stops: [], places: [], stop(fade, when) { handle.stops.push([fade, when]); }, place(where) { handle.places.push(where); } };
      played.push(handle);
      return handle;
    },
  };
  const bank = new VoiceBank(engine, { director: new VoiceDirector({ rand: () => 0 }), timbre: null });
  bank.takes.set('effort', [asBuffer(hiyaaah)]);
  bank.takes.set('drawnOutEffort', [asBuffer(drawnOut)]);
  bank.takes.set('jump', [asBuffer(hiyaaah)]);
  return { bank, engine, played };
}

test('falling mid-HIYAAAH: it fades out as the drawn-out effort comes in over it, from the matched point, then the breath', () => {
  const { bank, engine, played } = strainBank();
  assert.ok(bank.say('effort', { speaker: 'k', force: true }));
  const shout = played[0];
  engine.now = 0.35;
  const turned = bank.strain('k');
  assert.ok(turned?.sounding, 'turned while it was sounding');
  const [strain, breath] = played.slice(1);
  const at = 0.35 + LAST_EFFORT.leadSec;
  // the HIYAAAH: faded over the crossfade, from the moment the effort begins
  assert.deepEqual(shout.stops, [[LAST_EFFORT.crossfadeSec, at]]);
  assert.equal(strain.options.at, at);
  assert.equal(strain.options.attack, LAST_EFFORT.crossfadeSec);
  assert.ok(Math.abs(strain.options.offset - turned.enter) < 1e-9 && turned.enter > LAST_EFFORT.entry[0] - 0.01 && turned.enter < LAST_EFFORT.entry[1] + 0.02);
  // (what it matched was where the HIYAAAH had got to)
  assert.ok(Math.abs(turned.matched - (0.35 + LAST_EFFORT.leadSec - 0.005) * shout.options.rate) < 0.03, `matched ${turned.matched}`);
  // then the breath running out, joined with a short crossfade, and eased out at its end
  assert.equal(breath.options.offset, LAST_EFFORT.course[1][0]);
  assert.ok(Math.abs(breath.options.at - (strain.options.at + strain.options.duration - LAST_EFFORT.joinSec)) < 1e-9);
  assert.equal(breath.options.release, LAST_EFFORT.endEaseSec);
  // at the same rate and place as the HIYAAAH, at the effort's own level
  assert.equal(strain.options.rate, shout.options.rate);
  assert.ok(Math.abs(strain.options.gain - shout.options.gain / VOICE_LINES.effort.gain * VOICE_LINES.drawnOutEffort.gain) < 1e-9);
  // he is saying the effort now: one stop ends it all; nothing else is cut over it
  assert.equal(bank.speakingLine('k'), 'drawnOutEffort');
  bank.cut('k');
  assert.deepEqual([strain.stops.length, breath.stops.length], [1, 1]);
});

test('falling just after the HIYAAAH: the effort comes in on its own; long after, or after any other line, nothing', () => {
  let { bank, engine, played } = strainBank();
  bank.say('effort', { speaker: 'k', force: true });
  engine.now = played[0].buffer.duration / played[0].options.rate + 0.2;
  const turned = bank.strain('k');
  assert.ok(turned && !turned.sounding);
  assert.deepEqual(played[0].stops, [], 'nothing left to fade');
  assert.equal(played[1].options.attack, LAST_EFFORT.attackSec);
  ({ bank, engine, played } = strainBank());
  bank.say('effort', { speaker: 'k', force: true });
  engine.now = 1.1 + LAST_EFFORT.afterSec + 0.2;
  assert.equal(bank.strain('k'), null, 'too long after: his fall is his own');
  ({ bank, engine, played } = strainBank());
  bank.say('jump', { speaker: 'k', force: true });
  engine.now = 0.2;
  assert.equal(bank.strain('k'), null, 'only a HIYAAAH turns');
  assert.equal(strainBank().bank.strain('k'), null, 'saying nothing: nothing to turn');
});

test('the fifth effort is the drawn-out effort\'s head: a stretch of the take, eased out at its end', () => {
  const { bank, played } = strainBank();
  assert.ok(bank.say('drawnOutEffort', { speaker: 'k', force: true, span: [0, EFFORT_STRING.headSec] }));
  assert.equal(played[0].options.offset, 0);
  assert.ok(Math.abs(played[0].options.duration * played[0].options.rate - EFFORT_STRING.headSec) < 1e-9);
  assert.equal(played[0].options.release, LAST_EFFORT.endEaseSec);
});

test('the declarations hold', () => {
  assert.deepEqual(validateVoiceLines({ manifest }).errors, []);
});

test('efforts for injury and jumps; the AHHHAAAAAAHH on catching fire and on defeat', () => {
  const said = (tags) => linesFor('k', tags).map((say) => say.line);
  assert.ok(said(['hurt']).includes('attackEffortHuff'));
  assert.ok(!said(['hurt']).some((id) => ['attackEffortGrunt', 'attackEffortBark', 'attackEffortHa'].includes(id)), 'effort I alone is for injury');
  // a jump offers one of the four (they are one family), any of them
  const jumped = new Set();
  for (let i = 0; i < 40; i += 1) {
    const offered = linesFor('k', ['jump'], { rand: () => (i + 0.5) / 40 }).map((say) => say.line).filter((id) => /^attackEffort/.test(id));
    assert.equal(offered.length, 1);
    jumped.add(offered[0]);
  }
  assert.deepEqual([...jumped].sort(), ['attackEffortBark', 'attackEffortGrunt', 'attackEffortHa', 'attackEffortHuff']);
  assert.equal(said(['jump'])[0], 'jump', 'his own jump grunt first');
  assert.ok(said(['fireReaction']).includes('stubbedToe'));
  assert.ok(said(['death']).includes('stubbedToe'));
});

test('Do not stand in that: walking away from a field he just made, or after looking at one a while', () => {
  const said = (tags) => linesFor('k', tags).map((say) => say.line);
  assert.deepEqual(said(['hazardLeftBehind']), ['doNotStandInThat']);
  assert.deepEqual(said(['hazardWatched']), ['doNotStandInThat']);
  const field = { position: { x: 0, z: 0 }, radius: 3.5, ownerId: 'a', until: 100 };
  const knight = (id, x, z, extra = {}) => ({ id, alive: true, position: { x, y: 0, z }, velocity: { x: 0, y: 0, z: 0 }, yaw: 0, health: 100, ...extra });
  const tagsOf = (out) => out.filter((o) => /^hazard/.test(o.tags[0])).map((o) => [o.speaker, o.tags[0]]);
  // he casts it standing in it, then walks off: said once he is clear of it and still going
  let watch = new VoiceWatch();
  assert.deepEqual(tagsOf(watch.step(1, [knight('a', 1, 0)], { oneHitFields: [field] })), []);
  assert.deepEqual(tagsOf(watch.step(2, [knight('a', 5, 0, { velocity: { x: 3, y: 0, z: 0 }, yaw: Math.PI / 2 })], { oneHitFields: [field] })), []);
  assert.deepEqual(tagsOf(watch.step(3, [knight('a', 7, 0, { velocity: { x: 3, y: 0, z: 0 }, yaw: -Math.PI / 2 })], { oneHitFields: [field] })), [['a', 'hazardLeftBehind']]);
  assert.deepEqual(tagsOf(watch.step(4, [knight('a', 9, 0, { velocity: { x: 3, y: 0, z: 0 }, yaw: -Math.PI / 2 })], { oneHitFields: [field] })), [], 'once a field');
  // standing still beside it is not walking away; one cast from afar never stood near it
  watch = new VoiceWatch();
  watch.step(1, [knight('a', 1, 0)], { oneHitFields: [field] });
  assert.deepEqual(tagsOf(watch.step(2, [knight('a', 7, 0, { yaw: -Math.PI / 2 })], { oneHitFields: [field] })), []);
  // somebody looking at it from outside (yaw 0 faces -z): watched long enough, said once
  watch = new VoiceWatch();
  const looker = (at) => watch.step(at, [knight('b', 0, 10)], { oneHitFields: [field] });
  assert.deepEqual(tagsOf(looker(1)), []);
  assert.deepEqual(tagsOf(looker(1 + WATCH.hazardWatched.watchSec - 0.1)), []);
  assert.deepEqual(tagsOf(looker(1 + WATCH.hazardWatched.watchSec)), [['b', 'hazardWatched']]);
  assert.deepEqual(tagsOf(looker(10)), []);
  // a glance away starts the count again
  watch = new VoiceWatch();
  watch.step(1, [knight('b', 0, 10)], { oneHitFields: [field] });
  watch.step(2, [knight('b', 0, 10, { yaw: Math.PI })], { oneHitFields: [field] });
  assert.deepEqual(tagsOf(watch.step(1 + WATCH.hazardWatched.watchSec + 0.5, [knight('b', 0, 10)], { oneHitFields: [field] })), []);
});
