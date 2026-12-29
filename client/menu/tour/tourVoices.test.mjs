import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGHTS, FIGHT_POOL } from './tourFights.mjs';
import { VOICE_TAGS, linesFor, voiceLine } from '../../game/sound/voiceLines.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../assets/voice/manifest.json', import.meta.url), 'utf8'));
// a steady sequence standing in for Math.random
const draws = (n) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);

test('the menu round ends a fight in different words: one recorded line each time, chosen by share, from its moment', () => {
  for (const [moment, least] of [['tourBested', 5], ['tourSurrender', 3]]) {
    assert.ok(VOICE_TAGS[moment]?.cry, moment + ': one line, always (the cue\'s own chance says whether)');
    const said = new Set();
    for (const r of draws(200)) {
      const lines = linesFor('tour-spellblade', [moment], { rand: () => r });
      assert.equal(lines.length, 1);
      said.add(lines[0].line);
    }
    assert.ok(said.size >= least, `${moment}: ${[...said].join(', ')}`);
    for (const id of said) {
      assert.ok(manifest.lines[id]?.length, id + ': an existing recording, nothing new');
      assert.equal(voiceLine(id).kind, 'sentence');
    }
  }
});

test('the fights that spoke one fixed line now raise their moment, at the same beat and with the same chance', () => {
  const all = [...FIGHTS, ...Object.values(FIGHT_POOL).flatMap((make) => make(() => 0.5))];
  const voiced = Object.fromEntries(all.map((fight) => [fight.id, fight.cues.filter((cue) => cue.type === 'voice')]));
  assert.deepEqual(voiced.fireball.map((c) => [c.at, c.moment, c.chance]), [[11.45, 'tourBested', 0.5]]);   // (once the flapping is over)
  assert.deepEqual(voiced.whirlwind.map((c) => [c.at, c.moment, c.chance]), [[7.9, 'tourBested', 0.5]]);
  assert.deepEqual(voiced.whiteFlag.map((c) => [c.at, c.moment, c.chance]), [[9.75, 'tourSurrender', 0.6]]);
  // and nothing in a real match raises them
  for (const path of ['../../game/GameRuntime.mjs', '../../game/sound/voiceMoments.mjs', '../../game/sound/voiceWatch.mjs', '../../game/sound/voiceScenes.mjs', '../../main.mjs']) {
    assert.doesNotMatch(readFileSync(new URL(path, import.meta.url), 'utf8'), /tourBested|tourSurrender/, path);
  }
});
