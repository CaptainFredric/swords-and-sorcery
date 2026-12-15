import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EFFORT_STEP_TAGS, EFFORT_STRING, EffortString } from './effortString.mjs';
import { linesFor, recordedTakes, validateVoiceLines, voiceLine } from './voiceLines.mjs';
import { VOICE_LINES } from './voiceRules.mjs';
import { BORROW, borrowedTake } from './VoiceBank.mjs';
import { VoiceWatch, WATCH } from './voiceWatch.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../assets/voice/manifest.json', import.meta.url), 'utf8'));
const always = () => 0;

test('the five efforts are one string, in order: each step its own recorded line', () => {
  const lines = EFFORT_STEP_TAGS.map((tag) => linesFor('k', [tag]).map((say) => say.line));
  assert.deepEqual(lines, [['attackEffortHuff'], ['attackEffortGrunt'], ['attackEffortBark'], ['attackEffortHa'], ['effortFive']]);
  for (const [id] of lines) assert.ok(recordedTakes(manifest.lines).has(id), `${id} can be heard`);
  // (the fifth is the head of the drawn-out effort: no new recording, cut from the one there is)
  assert.equal(voiceLine('effortFive').borrows.line, 'drawnOutEffort');
  assert.equal(manifest.lines.effortFive, undefined);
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

test('a last stand is a swing at a foe with almost nothing left; falling soon after it, once, is his last effort', () => {
  const string = new EffortString();
  assert.ok(string.lastStand(EFFORT_STRING.lastStandHealth, 'b'));
  assert.ok(!string.lastStand(EFFORT_STRING.lastStandHealth + 1, 'b'));
  assert.ok(!string.lastStand(10, null), 'at nobody: no stand');
  assert.deepEqual(linesFor('a', ['lastStandSwing']).map((say) => say.line), ['effort']);
  string.stood('a', 10);
  assert.ok(string.fellAfterStand('a', 10 + EFFORT_STRING.lastStandSec - 0.1));
  assert.ok(!string.fellAfterStand('a', 10.5), 'spent');
  string.stood('a', 20);
  assert.ok(!string.fellAfterStand('a', 20 + EFFORT_STRING.lastStandSec + 0.1), 'too long after');
  assert.deepEqual(linesFor('a', ['lastEffortDeath']).map((say) => say.line), ['lastEffort']);
  // a line of state: it cuts through whatever he was saying as he falls
  assert.equal(VOICE_LINES.lastEffort.interrupts, true);
  assert.deepEqual(voiceLine('lastEffort').borrows, { line: 'drawnOutEffort', spans: [[0, 1.08], [2.29, 2.8]] });
});

test('a borrowed take: its spans joined with a crossfade, eased at both ends, no longer than they are', () => {
  const rate = 1000;
  const source = [Float32Array.from({ length: 3000 }, () => 1)];
  const [one] = borrowedTake(source, rate, [[0, 1.08]]);
  assert.equal(one.length, 1080);
  assert.equal(one[0], 0, 'eased in');
  assert.ok(Math.abs(one.at(-1)) < 0.02, 'eased out');
  assert.equal(one[540], 1);
  const [two] = borrowedTake(source, rate, [[0, 1.08], [2.29, 2.8]]);
  const join = Math.round(BORROW.joinSec * rate);
  assert.equal(two.length, 1080 + 510 - join);
  // equal power through the join: never a hole, never a spike
  for (let k = 1080 - join; k < 1080; k += 1) assert.ok(two[k] > 0.99 && two[k] < 1.42, `${k}: ${two[k]}`);
});

test('the declarations hold: a borrowed line names a real recording and real spans', () => {
  const base = { id: 'testBorrow', kind: 'exertion', text: '(x)', trigger: 'death', section: 'Exertions', credits: { title: 'T', description: 'D', note: 'N' } };
  const problems = (borrows) => validateVoiceLines({ declarations: [{ id: 'src', kind: 'exertion', text: '(s)', trigger: 'death', section: 'Exertions', credits: { title: 'T', description: 'D', note: 'N' } }, { ...base, borrows }] }).errors.join(' | ');
  assert.equal(problems({ line: 'src', spans: [[0, 1]] }), '');
  assert.match(problems({ line: 'nobody', spans: [[0, 1]] }), /borrows from a line/);
  assert.match(problems({ line: 'src', spans: [[1, 0.5]] }), /spans/);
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
