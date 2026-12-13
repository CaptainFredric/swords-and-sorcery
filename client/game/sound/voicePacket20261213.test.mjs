import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { voiceLine } from './voiceLines.mjs';
import { VoiceMoments, lullAfterKills } from './voiceMoments.mjs';
import { SCENES, VoiceScenes } from './voiceScenes.mjs';

// The lines of 13 December: St. Perry's sainthood, and "Unleash, Perry!"; and the lull "Now, where was I?" waits for.

const manifest = JSON.parse(readFileSync(new URL('../../assets/voice/manifest.json', import.meta.url), 'utf8'));
const runtime = readFileSync(new URL('../GameRuntime.mjs', import.meta.url), 'utf8');

test('both are declared in the creator’s own words, and honestly unrecorded (so silent) until he records them', () => {
  assert.equal(voiceLine('unleashPerry').text, 'Unleash, Perry!');
  assert.deepEqual(voiceLine('sainthood').parts, ["NO! HOW DID YOU GET THAT! I musn't allow you to revoke my sainthood!", 'Prepare for the Perry!']);
  assert.equal(voiceLine('sainthood').parts.join(' '), voiceLine('sainthood').text);
  for (const id of ['unleashPerry', 'sainthood']) if (!manifest.lines[id]) assert.ok(!voiceLine(id).coming, id + ' needs only a recording');
});

const rig = (allow = () => true) => {
  const said = [];
  const scenes = new VoiceScenes({ say: (line, speaker, o = {}) => { if (!allow(line)) return false; said.push(`${speaker}:${line}#${o.part}`); return { seconds: 4, delay: 0 }; }, free: () => true });
  return { scenes, said };
};
const me = (over = {}) => ({ id: 'me', alive: true, yaw: 0, position: { x: 0, y: 0, z: 0 }, emblem: 'grimoirelee', team: null, ...over });
const saint = (over = {}) => ({ id: 'foe', alive: true, yaw: Math.PI, position: { x: 0, y: 0, z: -6 }, emblem: SCENES.sainthood.emblem, team: null, ...over });

test('the sainthood: objected to on seeing the herald on another knight, the Perry only on really parrying them', () => {
  const { scenes, said } = rig();
  scenes.step(10, [me(), saint()]);
  assert.deepEqual(said, ['me:sainthood#0'], 'the herald’s bearer has nothing to object to');
  scenes.parried({ defenderId: 'me', attackerId: 'foe', at: 12 });
  assert.equal(said.length, 1, 'not over his own objection');
  scenes.parried({ defenderId: 'me', attackerId: 'other', at: 15 });
  assert.equal(said.length, 1, 'nor for anybody else’s blade');
  scenes.parried({ defenderId: 'me', attackerId: 'foe', at: 16 });
  assert.deepEqual(said, ['me:sainthood#0', 'me:sainthood#1']);
  scenes.step(17, [me(), saint()]); scenes.parried({ defenderId: 'me', attackerId: 'foe', at: 18 });
  assert.equal(said.length, 2, 'once a match for each such foe');
  scenes.reset(); scenes.step(30, [me(), saint()]);
  assert.equal(said.length, 3, 'a new match');
});

test('no objection to a teammate, a herald behind him, far off, or fallen; and no Perry once it has lapsed', () => {
  for (const [why, a, b] of [['team', me({ team: 'x' }), saint({ team: 'x' })], ['behind', me({ yaw: Math.PI }), saint()], ['far', me(), saint({ position: { x: 0, y: 0, z: -14 } })], ['fallen', me(), saint({ alive: false })], ['another herald', me(), saint({ emblem: 'grimoirelee' })]]) {
    const { scenes, said } = rig();
    scenes.step(10, [a, b]);
    assert.deepEqual(said, [], why);
  }
  const { scenes, said } = rig();
  scenes.step(10, [me(), saint()]);
  scenes.step(11, [me(), saint({ alive: false })]); scenes.parried({ defenderId: 'me', attackerId: 'foe', at: 16 });
  assert.equal(said.length, 1);
  assert.match(runtime, /event\.type === 'parry'\) this\.scenes\.parried\(event\)/);
});

test('“Unleash, Perry!” is for a Perry, let go of at speed, and never anybody else', () => {
  const moments = new VoiceMoments({ rand: () => 0 });
  const lines = (name, speed) => moments.unleashed('op', name, speed).flat().map((say) => `${say.speaker}:${say.line}`);
  assert.deepEqual(lines('Perry', 14), ['op:unleashPerry']);
  assert.deepEqual(lines('Sir Perry', 14), ['op:unleashPerry']);
  assert.deepEqual(lines('Basil', 14), []);
  assert.deepEqual(lines('Perrywinkle', 14), []);
  assert.deepEqual(lines('Perry', 3), [], 'set down, not unleashed');
});

test('“Now, where was I?” waits until the fighting has stopped, and is dropped if it never does', () => {
  assert.equal(lullAfterKills({ at: 10 }, 11), 'wait');
  assert.equal(lullAfterKills({ at: 10 }, 11.8), 'say');
  assert.equal(lullAfterKills({ at: 10, busyAt: 11.5 }, 12), 'wait', 'a blow since');
  assert.equal(lullAfterKills({ at: 10, busyAt: 11.5 }, 12.75), 'say');
  assert.equal(lullAfterKills({ at: 10, busyAt: 16.9 }, 17.1), 'drop');
});
