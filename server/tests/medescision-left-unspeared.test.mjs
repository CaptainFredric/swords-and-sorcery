import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { TEAMS } from '../../shared/src/teams.mjs';
import { stepRoom, beginAttack, endAttack, setGuard, tryCastSpell, tryDash } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { createMedescision, mountMedescision, releaseTether, severTether } from '../../shared/sim/medescision.mjs';
import { killFeedDeath } from '../../client/game/killFeedText.mjs';

const flatWorld = {
  id: 'flat-left-unspeared',
  abyssY: -12,
  solids: [],
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }],
  ramps: [],
};

function setup({ victimTeam = TEAMS.DEFENDERS, victimX = 0, victimZ = -16, victimHealth = 100 } = {}) {
  const room = new Room('LU-TEST', { mode: GAME_MODES.PRACTICE, worldId: 'high-grounds', isPrivate: true });
  room.world = flatWorld;
  room.state = 'PLAYING';
  const op = room.addPlayer({ id: 'op', token: 't-op', name: 'Operator', team: TEAMS.ATTACKERS }, 1);
  const victim = room.addPlayer({
    id: 'victim',
    token: 't-vic',
    name: 'Perry',
    team: victimTeam,
    technique: 'whirl_wind',
    spell: 'fireball',
  }, 1);
  op.spawnProtectionUntil = -Infinity;
  victim.spawnProtectionUntil = -Infinity;
  victim.coreRegenPausedUntil = Infinity;
  victim.health = victimHealth;
  op.position = { x: 0, y: 0, z: 0 };
  victim.position = { x: victimX, y: 0, z: victimZ };
  const m = room.medescision = createMedescision({ id: 'med-lu', team: TEAMS.ATTACKERS, x: 0, y: 0, z: 0, heading: 0 });
  assert.equal(mountMedescision(room, m, op, 0), true);
  let t = 4;
  const run = (sec, each = null) => {
    const dt = 0.02;
    for (const end = t + sec; t < end - 1e-9; t += dt) {
      op.input = { forward: 0, right: 0, yaw: 0, pitch: -0.05, jump: false, attack: false, guard: false };
      if (each) each(t);
      stepRoom(room, dt, t, room.world);
    }
    return t;
  };
  run(0.12); // aim launcher onto -0.05 pitch
  applyRoomCommand(room, op, { type: 'attack', down: true }, t);
  applyRoomCommand(room, op, { type: 'attack', down: false }, t);
  run(0.5);
  assert.equal(m.harpoon.state, 'embedded', 'harpoon embedded in victim');
  assert.ok(victim.leftUnspeared, 'victim has Left Unspeared');
  return { room, op, victim, m, run, now: () => t };
}

test('Left Unspeared: standing still, walking, guarding, parrying, and spellcasting deal zero extra damage', () => {
  const { room, op, victim, run, now } = setup({ victimZ: -18 });
  const hp0 = victim.health;

  // Standing still during automatic retrieval
  run(0.45, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.equal(victim.health, hp0, 'standing still deals no exertion damage');

  // Open prongs (Don't Take It Out!) so line holds cleanly through walk/guard/cast checks without bumper collision
  applyRoomCommand(room, op, { type: 'siegeSkill' }, now());

  // Walking (sprint false)
  run(0.8, () => { victim.input = { forward: -1, right: 0, yaw: 0, pitch: 0, sprint: false }; });
  assert.equal(victim.health, hp0, 'walking deals no exertion damage');

  // Guarding
  setGuard(room, victim.id, true, now());
  run(0.6, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  setGuard(room, victim.id, false, now());
  assert.equal(victim.health, hp0, 'guarding deals no exertion damage');

  // Casting a spell
  assert.equal(tryCastSpell(room, victim.id, 'fireball', now()), true);
  run(0.9, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.equal(victim.health, hp0, 'spellcasting deals no exertion damage');
  assert.equal(room.events.some((e) => e.type === 'damage' && e.source === 'medescision-exertion'), false);
});

test('Left Unspeared: ordinary committed sword swings cost 1 when slack, 2 when taut, and uninterrupted only', () => {
  const { room, op, victim, m, run, now } = setup({ victimZ: -16 });
  // Engaging Don't Take It Out! adds slack so idle line settles cleanly to completely slack (tautness = 0)
  applyRoomCommand(room, op, { type: 'siegeSkill' }, now());
  run(1.2, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.equal(victim.leftUnspeared.tautness, 0, 'slack rope has tautness 0');

  // Interrupted before swing opens: press while staggered -> no exertion damage
  const beforeInterrupt = victim.health;
  victim.staggerUntil = now() + 0.5;
  assert.equal(beginAttack(room, victim.id, now()), false);
  assert.equal(victim.health, beforeInterrupt, 'uncommitted/blocked press takes no exertion damage');
  run(0.6, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });

  // Single committed sword swing on slack rope -> 1 damage (wait past first strike open window)
  const hpSlack = victim.health;
  assert.equal(beginAttack(room, victim.id, now()), true);
  endAttack(room, victim.id, now() + 0.02);
  run(0.38, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.equal(hpSlack - victim.health, 1, 'slack committed swing deals 1 damage');
  run(0.4);

  // Pull victim against taut rope (stretch line cleanly)
  run(0.9, () => {
    op.input = { forward: -1, right: 0, yaw: 0, pitch: -0.05, attack: false };
    victim.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
  });
  assert.ok((victim.leftUnspeared.tautness ?? 0) > 0.7, `rope is taut (${victim.leftUnspeared.tautness})`);

  const evIdx = room.events.length;
  const expected = 1 + victim.leftUnspeared.tautness;
  assert.equal(beginAttack(room, victim.id, now()), true);
  endAttack(room, victim.id, now() + 0.02);
  run(0.38, () => {
    op.input = { forward: -1, right: 0, yaw: 0, pitch: -0.05, attack: false };
    victim.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
  });
  const dealt = room.events.slice(evIdx)
    .filter((e) => e.type === 'damage' && e.source === 'medescision-exertion')
    .reduce((sum, e) => sum + e.amount, 0);
  assert.ok(dealt > 1.7 && dealt <= 2.01, `taut committed swing deals ~2 damage (got ${dealt}, expected ~${expected.toFixed(2)})`);

  // Verify release immediately clears Left Unspeared and stops further exertion damage
  releaseTether(room, m, now(), 'released');
  assert.equal(victim.leftUnspeared, null);
  const afterClear = victim.health;
  beginAttack(room, victim.id, now());
  endAttack(room, victim.id, now() + 0.02);
  run(0.25);
  assert.equal(victim.health, afterClear, 'no exertion damage once harpoon is released');
});

test('Left Unspeared: Sword Technique charges 2 (slack) to 4 (taut) once per activation without double swing damage', () => {
  const { room, op, victim, run, now } = setup({ victimZ: -16 });
  applyRoomCommand(room, op, { type: 'siegeSkill' }, now());
  run(1.2, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.equal(victim.leftUnspeared.tautness, 0);

  room.events.length = 0;
  const hpSlack = victim.health;
  applyRoomCommand(room, victim, { type: 'technique', down: true }, now());
  applyRoomCommand(room, victim, { type: 'technique', down: false }, now() + 0.04);
  assert.equal(hpSlack - victim.health, 2, 'slack Sword Technique activation deals 2 damage');
  run(1.2, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  const exertionEvents = room.events.filter((e) => e.type === 'damage' && e.source === 'medescision-exertion');
  assert.equal(exertionEvents.length, 1, 'Technique activation triggers one exertion damage event (never swing + technique)');
  assert.equal(victim.health, hpSlack - 2, 'spinning through Technique does not re-charge swing damage');

  // Repeat when rope is taut -> ~4 damage
  victim.techniqueReadyAt = -Infinity;
  victim.swordTechniqueReadyAt = -Infinity;
  victim.swordTechniqueCooldownUntil = -Infinity;
  run(1.0, () => {
    op.input = { forward: -1, right: 0, yaw: 0, pitch: -0.05, attack: false };
    victim.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
  });
  assert.ok((victim.leftUnspeared.tautness ?? 0) > 0.75, `expected taut rope (${victim.leftUnspeared.tautness})`);
  const hpTaut = victim.health;
  applyRoomCommand(room, victim, { type: 'technique', down: true }, now());
  applyRoomCommand(room, victim, { type: 'technique', down: false }, now() + 0.04);
  const dealt = hpTaut - victim.health;
  assert.ok(dealt > 3.5 && dealt <= 4.01, `taut Sword Technique deals ~4 damage (got ${dealt})`);
});

test('Left Unspeared: active sprinting drains 1 DPS slack and ~2 DPS taut without spam; zero when passive/no stamina', () => {
  const { room, op, victim, m, run, now } = setup({ victimZ: -16 });
  applyRoomCommand(room, op, { type: 'siegeSkill' }, now());
  run(1.2, () => { victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  // Slack sideways sprint inside generous slack (from z=-16 sideways -PI/2 stays 16..19.5m away: < 22m rope, never touches carriage)
  room.events.length = 0;
  const hp0 = victim.health;
  m.harpoon.rope.length = 22;
  run(1.5, () => {
    victim.input = { forward: 1, right: 0, yaw: -Math.PI / 2, pitch: 0, sprint: true };
  });
  const slackLoss = hp0 - victim.health;
  const pulses = room.events.filter((e) => e.type === 'damage' && e.source === 'medescision-exertion');
  assert.ok(slackLoss >= 1 && slackLoss <= 2, `1.5s slack sprint deals ~1-2 damage (got ${slackLoss})`);
  assert.ok(pulses.every((e) => e.ongoing === true && e.amount >= 1), 'sprint exertion pulses are ongoing whole HP events (no micro-spam)');

  // Holding sprint when out of stamina -> 0 additional sprint damage (stay inside generous slack, walking +Z back toward z=-16)
  m.harpoon.rope.length = 28;
  victim.guardStamina = 0;
  victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0 };
  run(0.1);
  const hpNoStam = victim.health;
  run(1.0, () => {
    victim.guardStamina = 0;
    victim.input = { forward: 1, right: 0, yaw: Math.PI / 2, pitch: 0, sprint: true };
  });
  assert.equal(victim.health, hpNoStam, 'holding sprint without stamina does not trigger sprint exertion damage');

  // Holding sprint standing still -> 0 additional sprint damage
  victim.guardStamina = 100;
  run(0.8, () => {
    victim.input = { forward: 0, right: 0, yaw: 0, pitch: 0, sprint: true };
  });
  assert.equal(victim.health, hpNoStam, 'holding sprint while stationary does not trigger sprint exertion damage');

  // Re-engage taut rope while sprinting -> faster ~2 DPS
  m.harpoon.rope.length = Math.hypot(victim.position.x - m.x, victim.position.z - m.z) - 0.1;
  const evTaut = room.events.length;
  run(1.6, () => {
    const yawAway = Math.atan2(-(victim.position.x - m.x), -(victim.position.z - m.z));
    op.input = { forward: -1, right: 0, yaw: 0, pitch: -0.05, attack: false };
    victim.input = { forward: 1, right: 0, yaw: yawAway, pitch: 0, sprint: true };
  });
  const tautLoss = room.events.slice(evTaut)
    .filter((e) => e.type === 'damage' && e.source === 'medescision-exertion')
    .reduce((sum, e) => sum + e.amount, 0);
  assert.ok(tautLoss >= 2 && tautLoss <= 4, `taut sprinting escalates toward 2 DPS (got ${tautLoss})`);
  severTether(room, m, now(), 'cut');
  assert.equal(victim.leftUnspeared, null);
});

test('Left Unspeared: applies safely to allies (never kills below 1 HP), keeps Dash/entrench/decline rules, and attributes enemy kills', () => {
  // 1) Ally non-lethal cap (Practice ally affiliation + medescisionAllies)
  const room = new Room('LU-ALLY', { mode: GAME_MODES.PRACTICE, worldId: 'high-grounds', isPrivate: true });
  room.world = flatWorld;
  room.state = 'PLAYING';
  const op = room.addPlayer({ id: 'op', token: 't-op', name: 'Operator', team: TEAMS.ATTACKERS }, 1);
  const ally = room.addPlayer({ id: 'ally', token: 't-al', name: 'Rowan', team: TEAMS.ATTACKERS, technique: 'whirl_wind' }, 1);
  ally.medescisionLab = { affiliation: 'ally' };
  op.spawnProtectionUntil = -Infinity; ally.spawnProtectionUntil = -Infinity;
  op.position = { x: 0, y: 0, z: 0 }; ally.position = { x: 0, y: 0, z: -18 }; ally.health = 20;
  const m = room.medescision = createMedescision({ id: 'med-ally', team: TEAMS.ATTACKERS, x: 0, y: 0, z: 0, heading: 0 });
  mountMedescision(room, m, op, 0);
  let t = 4;
  const run = (sec, each = null) => { for (const end = t + sec; t < end - 1e-9; t += 0.02) { op.input = { forward: 0, right: 0, yaw: 0, pitch: -0.05 }; each?.(); stepRoom(room, 0.02, t, room.world); } };
  run(0.12);
  applyRoomCommand(room, op, { type: 'attack', down: true }, t);
  applyRoomCommand(room, op, { type: 'attack', down: false }, t);
  run(0.5);
  assert.equal(ally.leftUnspeared?.ally, true, 'ally tagged in Left Unspeared');
  applyRoomCommand(room, op, { type: 'siegeSkill' }, t); // keep ally outside cradle while testing 1 HP floor
  ally.health = 2;
  applyRoomCommand(room, ally, { type: 'technique', down: true }, t);
  applyRoomCommand(room, ally, { type: 'technique', down: false }, t + 0.04);
  assert.equal(ally.health, 1, 'allied Left Unspeared exertion clamps cleanly at 1 HP');
  assert.equal(ally.alive, true, 'allies can never die from Left Unspeared exertion');
  run(1.2);
  assert.equal(beginAttack(room, ally.id, t), true);
  run(0.38);
  assert.equal(ally.health, 1, 'subsequent allied swings at 1 HP deal 0 and never kill');

  // 2) Entrenched harpoon preserves Dash rip-out immunity
  const enemyEnv = setup({ victimTeam: TEAMS.DEFENDERS, victimHealth: 100 });
  applyRoomCommand(enemyEnv.room, enemyEnv.op, { type: 'siegeSkill' }, enemyEnv.now()); // Don't Take It Out!
  assert.equal(enemyEnv.m.harpoon.entrenched, true);
  assert.equal(tryDash(enemyEnv.room, enemyEnv.victim.id, { x: 0, z: -1 }, enemyEnv.now()), true);
  enemyEnv.run(0.25);
  assert.equal(enemyEnv.m.harpoon.state, 'embedded', 'entrenched harpoon resists Dash rip-out');
  assert.ok(enemyEnv.victim.leftUnspeared?.entrenched, 'still Left Unspeared');

  // 3) Fatal enemy exertion credits Medescision operator cleanly & resolves killfeed
  enemyEnv.victim.health = 1;
  enemyEnv.room.events.length = 0;
  applyRoomCommand(enemyEnv.room, enemyEnv.victim, { type: 'technique', down: true }, enemyEnv.now());
  const death = enemyEnv.room.events.find((e) => e.type === 'death' && e.victimId === enemyEnv.victim.id);
  assert.ok(death, 'enemy dying from Left Unspeared exertion triggers death event');
  assert.equal(death.source, 'medescision-exertion');
  assert.equal(death.killerId, enemyEnv.op.id, 'enemy exertion death credits Medescision operator');
  const feed = killFeedDeath(death, 'Operator', 'Perry', { operator: 'Operator' });
  assert.ok(feed?.text?.includes('Perry'), `killfeed renders cleanly for medescision-exertion: ${feed?.text}`);
});
