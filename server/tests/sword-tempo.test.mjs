// The sword's two tempos (SWORD_TEMPO): a tap is a quick cut, a press held is a full one. The server's rules and the
// arms ahead of them (LocalSwordChain) are given the same button and must swing the same cuts at the same moments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { GAME } from '../../shared/src/constants.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { SWORD_TEMPO, guardBlockCost } from '../../shared/src/combat.mjs';
import { LocalSwordChain } from '../../client/game/localSwordChain.mjs';

const T = 10, DT = 1 / 60;
function duel(more = {}) {
  const room = new Room({ code: 'TEMP', mode: GAME_MODES.DUEL });
  room.state = 'PLAYING';
  room.world = { floors: [{ center: [0, -0.1, 0], size: [100, 0.2, 100], y: 0 }], solids: [], ramps: [], abyssY: -30, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }] };
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100, yaw: 0, pitch: 0 });
  Object.assign(b, more);
  // (the foe held where he stands, square in the aim, however he is shoved)
  const place = () => { Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, { x: 0, y: 0, z: -1.85 }); Object.assign(a.velocity, { x: 0, y: 0, z: 0 }); Object.assign(b.velocity, { x: 0, y: 0, z: 0 }); };
  place();
  return { room, a, b, place };
}
// presses: [down at, up at] pairs (seconds from T); the contacts each side counts, and every event
function play(presses, seconds, { apart = false, more, late = 0 } = {}) {
  const { room, a, b, place } = duel(more), arms = new LocalSwordChain(), mine = [], served = [], events = [];
  const button = presses.flatMap(([down, up]) => [[down, true], [up, false]]);
  const sent = [...button], felt = [...button];
  let landed = 0, was = null, key = null;
  for (let frame = 0; frame <= seconds * 60; frame += 1) {
    const now = T + frame * DT;
    while (felt.length && T + felt[0][0] <= now) { const [at, down] = felt.shift(); arms[down ? 'press' : 'release'](T + at); }
    const chain = arms.step(now);
    if (chain && chain.key !== key) { key = chain.key; was = 0; }
    if (chain && chain.landed > was) { mine.push(+(now - T).toFixed(2)); was = chain.landed; }
    while (sent.length && T + sent[0][0] + late <= now) { const [at, down] = sent.shift(); applyRoomCommand(room, a, { type: 'attack', down, clientTime: T + at }, now); }
    place(); if (apart) b.position.x = 30;
    stepRoom(room, DT, now);
    const count = a.attackLanded ?? 0;
    if (count > 0 && `${a.attackKey}:${count}` !== landed) { served.push(+(now - T).toFixed(2)); landed = `${a.attackKey}:${count}`; }
    events.push(...room.events.splice(0));
  }
  return { mine, served, events, a, b, room };
}
const close = (one, other, within, what) => { assert.equal(one.length, other.length, `${what}: ${one} / ${other}`); one.forEach((t, i) => assert.ok(Math.abs(t - other[i]) <= within, `${what}: ${one} / ${other}`)); };
const tapping = (n, every, held = 0.08) => Array.from({ length: n }, (_, i) => [i * every, i * every + held]);

test('tapped, the cuts come sooner and follow sooner than held ones', () => {
  const quick = play(tapping(12, 0.2), 2.2, { apart: true }).served, full = play([[0, 2.2]], 2.2, { apart: true }).served;
  assert.ok(quick[0] < 0.34 && full[0] >= 0.4, `${quick[0]} / ${full[0]}`);
  assert.ok(quick[1] - quick[0] < 0.54 && full[1] - full[0] > 0.68);
  assert.ok(quick.length > full.length, `${quick} / ${full}`);
});

test('the arms and the server swing the same cuts at the same moments, whatever the button does', () => {
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 40; round += 1) {
    const presses = []; let t = 0;
    while (t < 3) { const held = random() < 0.65 ? 0.04 + random() * 0.12 : 0.24 + random() * 0.9; presses.push([t, t + held]); t += held + 0.06 + random() * 0.5; }
    for (const late of [0, 0.06]) {
      const { mine, served } = play(presses, 4.5, { apart: true, late });
      close(mine, served, 0.035 + late, `round ${round}, ${late} late: ${JSON.stringify(presses)}`);
    }
  }
});

test('a quick cut is lighter: less damage, half the cost to a guard, half the shove', () => {
  const hit = (held) => play([[0, held]], 1).events.find((e) => e.type === 'swordHit');
  const tap = play([[0, 0.08]], 1), hold = play([[0, 0.4]], 1);
  assert.equal(hit(0.08).quick, true); assert.ok(!hit(0.4).quick);
  const took = (s) => 100 - s.b.health;
  assert.ok(took(tap) <= SWORD_TEMPO.damage && took(tap) >= GAME.swordGlance, String(took(tap)));
  assert.ok(took(hold) > took(tap) + 2, `${took(hold)} / ${took(tap)}`);
  const guard = { guarding: true, guardHeld: true, guardStartedAt: 0, yaw: Math.PI, input: { yaw: Math.PI, pitch: 0, forward: 0, right: 0 } };
  const paid = (held) => { const s = play([[0, held]], 0.5, { more: guard }); assert.ok(s.events.some((e) => e.type === 'block'), JSON.stringify(s.events.map((e) => e.type))); return 100 - s.b.guardStamina; };
  assert.ok(Math.abs(paid(0.4) - guardBlockCost()) < 0.6, String(paid(0.4)));
  assert.ok(Math.abs(paid(0.08) - guardBlockCost() * SWORD_TEMPO.weight) < 0.6, String(paid(0.08)));
});

test('a snapshot tells the chain by when it truly began, and its clock by its pace', () => {
  const { room, a } = play([[0, 0.08]], 0.2);
  const shown = serializeSnapshot(room, T + 0.2).players.find((p) => p.id === 'a');
  assert.equal(shown.attackPace, SWORD_TEMPO.quickPace);
  assert.equal(shown.attackKey, T);
  assert.ok(shown.attackStartedAt > T);
  assert.equal(a.attackQuick, true);
});
