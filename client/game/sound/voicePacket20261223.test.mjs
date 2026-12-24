// The recordings of 23 December 2026: four for the edge of Edge of Victory, and four for elsewhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linesFor, validateVoiceLines, voiceLine } from './voiceLines.mjs';
import { APART_SEC, VOICE_LINES, VoiceDirector } from './voiceRules.mjs';
import { VoiceBank } from './VoiceBank.mjs';
import { ENCOUNTERS, VoiceEncounters } from './voiceEncounters.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../assets/voice/manifest.json', import.meta.url), 'utf8'));
const PACKET = {
  cantFightAnymore: 'edgeRefusal', lastThingIDo: 'edgeRefusal', outAlive: 'edgeRefusal', sheerMagnitude: 'edgeRefusal',
  restInPieces: 'death', commonMistake: 'counterHit', goodKnight: 'kill', doNotFeast: 'feastAnswer',
};

test('every line of the packet is recorded and offered at its own moment', () => {
  assert.deepEqual(validateVoiceLines({ manifest }).errors, []);
  for (const [id, tag] of Object.entries(PACKET)) {
    assert.equal(manifest.lines[id]?.length, 1, id);
    assert.ok(linesFor('me', [tag]).some((say) => say.line === id), `${id} at ${tag}`);
  }
  assert.equal(voiceLine('doNotFeast').triggers.kill, undefined, 'the answer is only ever an answer');
});

test('"Good knight." and "Good knight? That will not be you." keep their distance, for one knight', () => {
  for (const [first, second] of [['goodKnight', 'killTaunt'], ['killTaunt', 'goodKnight']]) {
    const director = new VoiceDirector({ rand: () => 0 });
    assert.ok(director.consider(first, 'a', 100, { duration: 1 }));
    assert.equal(director.consider(second, 'a', 100 + APART_SEC - 5, { duration: 1 }), null, `${second} soon after ${first}`);
    assert.ok(director.consider(second, 'a', 100 + APART_SEC + 5, { duration: 1 }));
  }
  assert.deepEqual(VOICE_LINES.killTaunt.apart, ['goodKnight']);
});

const stage = ({ players, speaking = () => null, turn = () => true, rand = () => 0.5 }) => {
  const raised = [];
  const talk = new VoiceEncounters({ raise: (id, tags) => turn() && raised.push([id, ...tags]) > 0, speaking, rand });
  const snapshot = { players, scoreToWin: 99 };
  return { raised, talk, at: (now) => talk.step(now, snapshot, (id) => players.find((p) => p.id === id)?.position) };
};
const knight = (id, x, more = {}) => ({ id, alive: true, kills: 0, position: { x, y: 0, z: 0 }, ...more });

test('"Feast your eyes" is heard out, then the nearest foe answers it, once', () => {
  const { raised, talk, at } = stage({ players: [knight('high', 0), knight('far', 20), knight('near', 6), knight('friend', 2, { team: 'x' })].map((p) => (p.id === 'high' ? { ...p, team: 'x' } : p)) });
  talk.spoken(ENCOUNTERS.feast.line, 'high', 10, { seconds: 4 });
  at(13.9);
  assert.deepEqual(raised, [], 'not over him');
  at(14.5);
  assert.deepEqual(raised, [['near', 'feastAnswer']]);
  at(14.6); at(15);
  assert.equal(raised.length, 1);
});

test('an answer waits a moment for its turn to speak, and is not said late; and now and then nobody rises to it', () => {
  const players = [knight('high', 0), knight('foe', 5)];
  let free = false;
  const waiting = stage({ players, turn: () => free });
  waiting.talk.spoken(ENCOUNTERS.feast.line, 'high', 10, { seconds: 4 });
  waiting.at(14.5); free = true; waiting.at(14.9);
  assert.deepEqual(waiting.raised, [['foe', 'feastAnswer']]);
  free = false;
  waiting.talk.spoken(ENCOUNTERS.feast.line, 'high', 30, { seconds: 4 });
  waiting.at(34.5); free = true; waiting.at(37);
  assert.equal(waiting.raised.length, 1, 'too late to be an answer');
  const quiet = stage({ players, rand: () => 0.9 });
  quiet.talk.spoken(ENCOUNTERS.feast.line, 'high', 10, { seconds: 4 });
  quiet.at(14.6);
  assert.deepEqual(quiet.raised, []);
});

test('nobody answers a boaster who has fallen, one out of earshot, a dummy, or one long since finished', () => {
  for (const [why, players, when] of [
    ['fallen', [knight('high', 0, { alive: false }), knight('foe', 5)], 14.5],
    ['out of earshot', [knight('high', 0), knight('foe', ENCOUNTERS.feast.near + 2)], 14.5],
    ['a dummy', [knight('high', 0), knight('foe', 5, { actorKind: 'dummy' })], 14.5],
    ['too late', [knight('high', 0), knight('foe', 5)], 30],
  ]) {
    const { raised, talk, at } = stage({ players });
    talk.spoken(ENCOUNTERS.feast.line, 'high', 10, { seconds: 4 });
    at(when);
    assert.deepEqual(raised, [], why);
  }
});

test('the lines are fetched several at a time, each with its takes in the order listed, and one that fails costs only itself', async () => {
  const lines = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`line${i}`, [{ file: `a-${i}`, beats: [0, i] }, { file: `b-${i}` }]]));
  let open = 0, most = 0;
  const { fetch: realFetch } = globalThis;
  globalThis.fetch = async (url) => {
    if (String(url).includes('manifest')) return { json: async () => ({ lines }) };
    const file = /([ab]-\d+)\./.exec(String(url))[1];
    open += 1; most = Math.max(most, open);
    await new Promise((resolve) => setTimeout(resolve, file.startsWith('a') ? 4 : 1));
    open -= 1;
    return file === 'a-7' ? { ok: false } : { ok: true, arrayBuffer: async () => file };
  };
  try {
    const bank = new VoiceBank({ ctx: { decodeAudioData: async (file) => ({ file, duration: 1 }) }, running: true, now: 0, onReady: (fn) => fn() });
    await bank.ready;
    assert.ok(most >= 4 && most <= 12, `several at once, not all (${most})`);
    assert.equal(bank.takes.size, 40);
    for (let i = 0; i < 40; i += 1) assert.deepEqual(bank.takes.get(`line${i}`).map((take) => take.file), i === 7 ? ['b-7'] : [`a-${i}`, `b-${i}`]);
    assert.deepEqual(bank.takeBeats.get('line3'), [[0, 3], null]);
    assert.deepEqual(bank.takeBeats.get('line7'), [null], 'the beats stay with their take');
  } finally { globalThis.fetch = realFetch; }
});
