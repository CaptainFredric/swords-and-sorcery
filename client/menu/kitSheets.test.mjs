import test from 'node:test';
import assert from 'node:assert/strict';
import { KIT_SHEETS, RANGE_TURN, infusionsAt, onLine } from './kitSheets.mjs';
import { clearShowcaseShot, showcaseShot } from './showcaseSheets.mjs';
import { SPELLS } from '../../shared/src/spells.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { CASTLEWARD } from '../../shared/worlds/castleward.mjs';

// The kit's cards performed on somebody: that each is done at the game's own pace, to a rival who is really where it
// lands, and that the camera sees it. How it looks is for the eye, in the Armory.

const cue = (id, type) => KIT_SHEETS[id].cues.find((c) => c.type === type);
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const spot = ([x, z]) => ({ x, z });

test('nobody stands inside anybody, and nobody jumps from place to place', () => {
  for (const [id, sheet] of Object.entries(KIT_SHEETS)) {
    let last = null;
    for (let t = 0; t < sheet.duration; t += 1 / 60) {
      const hero = sheet.hero(t), at = { x: hero.x ?? 0, z: hero.z ?? 0 };
      const rivals = sheet.rivals.map((play) => play(t));
      rivals.forEach((rival, i) => {
        if (rival.hidden) return;
        assert.ok(away(at, rival) > 0.55, `${id} rival ${i} ${away(at, rival).toFixed(2)} m off at ${t.toFixed(2)}`);
        const was = last?.rivals[i];
        if (was && !was.hidden) assert.ok(away(was, rival) < 0.35, `${id} rival ${i} jumps at ${t.toFixed(2)}`);
      });
      if (last) assert.ok(away(last.at, at) < 0.3, `${id} he jumps at ${t.toFixed(2)}`);
      last = { at, rivals };
    }
  }
});

test('a spell is gathered for as long as the game gathers it, and arrives where its rival is as he is struck', () => {
  for (const id of ['fireball', 'frostfire', 'coreflagration']) {
    const shot = cue(id, 'shoot');
    assert.ok(Math.abs(shot.at - cue(id, 'gather').at - SPELLS[id].gatherSec) < 1e-9, `${id} gathered`);
    const met = shot.at + (Math.hypot(shot.to[0], shot.to[2]) - 0.6) / SPELLS[id].speed;
    const struck = KIT_SHEETS[id].rivals[0](met + 0.05);
    assert.ok(struck.reactions.length, `${id} strikes him`);
    assert.ok(away(struck, { x: shot.to[0], z: shot.to[2] }) < 0.8, `${id} strikes him where he is`);
  }
  assert.ok(Math.abs(cue('coreflagration', 'erupt').at - cue('coreflagration', 'shoot').at - SPELLS.coreflagration.core.fuseSec) < 0.3, 'the second burst on its fuse');
  assert.ok(KIT_SHEETS.frostfire.rivals[0](3.5).chill && !KIT_SHEETS.frostfire.rivals[0](3.5).death, 'chilled, and still coming');
  assert.ok(KIT_SHEETS.fireball.rivals[0](2.5).death, 'burned down');
});

test('Line of Conduct: the second one is caught by the wire it leaves, while the wire is there', () => {
  const [bolt, first, second] = ['conduct', 'shock', 'shock'].map((type, i) => KIT_SHEETS.line_of_conduct.cues.filter((c) => c.type === type)[i === 2 ? 1 : 0]);
  assert.ok(first.at - bolt.at < 0.1 && second.at - bolt.at > 0.3 && second.at - bolt.at < 1);
  const met = KIT_SHEETS.line_of_conduct.rivals[1](second.at);
  const along = met.x * onLine(1)[0] + met.z * onLine(1)[1];
  assert.ok(away(met, spot(onLine(along))) < 0.4, 'on the line itself');
});

test('the Techniques at the game\'s own times: the blow met as he braces, the point home while it is live, the turns at their pace', () => {
  const riposte = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte, start = cue('rigid_riposte', 'riposte').at;
  assert.ok(cue('rigid_riposte', 'parry').at < start + riposte.activeFrom);
  const hit = cue('rigid_riposte', 'pierce').at - start;
  assert.ok(hit > riposte.activeFrom && hit < riposte.activeUntil);
  const turns = KIT_SHEETS.whirl_wind.cues.filter((c) => c.type === 'whirl');
  for (let i = 1; i < turns.length; i += 1) assert.ok(Math.abs(turns[i].at - turns[i - 1].at - SWORD_TECHNIQUE_CONTRACTS.whirl_wind.revolutionSeconds) < 1e-9);
  // one from each side of him
  const [a, b] = KIT_SHEETS.whirl_wind.rivals.map((play) => play(turns[0].at));
  assert.ok(a.x * b.x + a.z * b.z < 0);
});

test('One Hit of Wonders: all five elements whole before it comes down, and it comes down on both', () => {
  const blow = cue('one_hit_of_wonders', 'disaster');
  assert.deepEqual(infusionsAt(0), { fire: 0, frost: 0, gale: 0, lightning: 0, steel: 0 });
  assert.deepEqual(infusionsAt(blow.at), { fire: 2, frost: 2, gale: 2, lightning: 2, steel: 2 });
  for (const play of KIT_SHEETS.one_hit_of_wonders.rivals) assert.ok(play(blow.at + 0.02).death || play(blow.at + 1.2).death);
});

test('the camera goes round whatever stands between it and them, at any screen\'s shape, and no further', () => {
  // (the Armory's stage: where he stands, and which way its frame lies)
  const world = ([x, z]) => [-1 + x * 0.83 - z * 0.55, 5.5 + x * 0.55 + z * 0.83];
  const look = [-1.2, 4];
  const well = CASTLEWARD.solids.find((s) => s.id === 'market-well');
  const over = (shot, [x, z]) => {
    for (let s = 0; s < 0.94; s += 0.01) {
      const at = [shot.camera[0] + (x - shot.camera[0]) * s, shot.camera[2] + (z - shot.camera[2]) * s];
      if (Math.abs(at[0] - well.center[0]) < well.size[0] / 2 && Math.abs(at[1] - well.center[2]) < well.size[2] / 2) return true;
    }
    return false;
  };
  for (const [id, { framing }] of Object.entries(KIT_SHEETS)) {
    for (const aspect of [1.2, 1.65, 2.1]) {
      const { points, ...options } = framing.shots[0];
      const spots = points.map(([x, z, reach]) => [...world([x, z]), reach]);
      const shot = clearShowcaseShot(spots, look, { aspect, clear: [0.06, 0.94], ...options }, CASTLEWARD.solids);
      for (const at of spots) assert.ok(!over(shot, at), `${id} at ${aspect}: the well is in the way`);
    }
  }
  // nothing in the way: the shot it was asked for
  const open = [[0, 0, 0.8], [3, 0, 0.8]];
  assert.deepEqual(clearShowcaseShot(open, look, {}, []), showcaseShot(open, look));
  assert.ok(Math.abs(Math.hypot(...onLine(3)) - 3) < 1e-9 && RANGE_TURN > Math.PI / 2);
});

test('the shields: where one is thrown, falls and is taken up is one unbroken way, and what is aimed at him meets it', () => {
  const { hero, rivals, beats, cues } = KIT_SHEETS.heater;
  let last = null;
  for (let t = beats.toss; t < beats.taken; t += 1 / 120) {
    const { loose } = hero(t).shield;
    assert.ok(loose, 'off his arm from the throw until he has it back');
    if (last) assert.ok(Math.hypot(...loose.position.map((v, i) => v - last[i])) < 0.3, `it jumps at ${t.toFixed(2)}`);
    last = loose.position;
  }
  const picking = hero(beats.taken);
  assert.ok(Math.hypot(picking.x - last[0], picking.z - last[2]) < 1.35, 'near enough to take it up, as the game has it');
  assert.equal(picking.shield.loose, null);
  assert.equal(hero(beats.blow).shield.stance, 'raised');
  assert.equal(hero(beats.ram).shield.stance, 'bash');
  assert.ok(rivals[1](beats.ram + 0.02).reactions.length, 'and the bash lands');
  assert.ok(cues.every((c, i) => !i || c.at >= cues[i - 1].at));
  const wall = KIT_SHEETS.pavise;
  assert.equal(wall.hero(wall.beats.first).shield.stance, 'raised');
  assert.equal(wall.hero(wall.beats.second).shield.loose.mode, 'planted');
  assert.ok(wall.hero(wall.beats.second).crouch > 0.4, 'behind it');
});
