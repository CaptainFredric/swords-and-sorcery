#!/usr/bin/env node
// node scripts/medescision-rescue-compare.mjs [--pace current|swift|brisk|haul|spared|field] [--hp 35] [--model v2.1|v2.2] [--json out.json]
//
// SCRIPTED CHECK, not human play. A real Practice room in Castleward, stepped by the room's own step at 50 Hz; every
// participant acts only through input and command messages (wire.mjs), no positions are placed after the start and
// nothing aims for anyone: the operator steers toward waypoints and points the launcher at where the ally is now,
// the way a player looks and clicks. The same enemy and the same pressure in every case.
//
// The case: an ally is down to 35 HP at the east end of the yard's long lane, just hit (the regeneration delay has
// restarted), and has just broken off from the enemy Spellblade 4 m away. The enemy holds that ground: it chases anyone within 9 m of it,
// swings when in reach, and throws a real Fireball every 3 s at whatever it is after within 18 m. Medescision waits
// 22 m back down the lane. Compared:
//   retreat     the ally runs back down the lane on foot, waits out the regeneration delay, heals, runs back
//   rescue      the carriage drives up, spears the ally, backs off reeling, treats on the move, returns
//   jumpExit    as rescue, but the ally Jumps out of the cradle 2 s after being laid in it
//   miss        as rescue, but the first harpoon is aimed 0.16 rad wide and misses
//   badApproach as rescue, but the operator drives right up to the fight before firing
// Recorded for each: the ally's health through time, what natural regeneration and the treatment each gave, damage
// taken and from what, whether they lived, where they went, and when they were back in the fight (on foot within
// 4 m of where they stood) and with how much health.
import { Room } from '../shared/sim/Room.mjs';
import { stepRoom } from '../shared/sim/combat.mjs';
import { applyRoomCommand } from '../shared/sim/wire.mjs';
import { MEDESCISION, medescisionMuzzle } from '../shared/sim/medescision.mjs';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const pace = args.includes('--pace') ? args[args.indexOf('--pace') + 1] : 'current';
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const startHp = args.includes('--hp') ? Number(args[args.indexOf('--hp') + 1]) : 35;
const model = args.includes('--model') ? args[args.indexOf('--model') + 1] : 'v2.1';

const DT = 0.02, LIMIT = 45;
const FIGHT = { x: 18, z: -5 }, ENEMY_AT = { x: 22, z: -5 }, CARRIAGE_AT = { x: -4, z: -6 }, SAFE = { x: -9, z: -6 };
const LEASH = 9, REACH = 2.3, SWING_EVERY = 0.75, FIREBALL_EVERY = 3, FIREBALL_RANGE = 18;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function setUp() {
  const room = new Room('RESCUE', { mode: 'PRACTICE', worldId: 'castleward' });
  const op = room.addPlayer({ id: 'op', token: 't', name: 'Rowan' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, room.world);
  const clock = { t: 4 };
  const cmd = (who, message) => applyRoomCommand(room, who, message, clock.t);
  op.spawnProtectionUntil = 0;
  op.position = { x: CARRIAGE_AT.x, y: 0, z: CARRIAGE_AT.z + 1 }; op.yaw = -Math.PI / 2; // facing east down the lane
  const lab = (action, extra = {}) => cmd(op, { type: 'medescision', action, ...extra });
  return { room, op, clock, cmd, lab };
}

function run(kind) {
  const { room, op, clock, cmd, lab } = setUp();
  const rescue = kind !== 'retreat';
  // the carriage, built in the lane facing the fight (the lab builds it on clear ground ahead of the operator)
  op.position = { x: CARRIAGE_AT.x - 5, y: 0, z: CARRIAGE_AT.z }; op.yaw = -Math.PI / 2;
  if (rescue) {
    if (lab('spawn').rejected) throw Error('could not build the carriage');
    if (lab('selectPace', { pace }).rejected) throw Error('unknown pace ' + pace);
    if (lab('selectModel', { model }).rejected) throw Error('unknown model ' + model);
    const m0 = room.medescision; op.position = { x: m0.x, y: 0, z: m0.z + 2 };
    if (lab('mount').rejected) throw Error('could not mount');
  } else {
    op.position = { x: SAFE.x - 6, y: 0, z: SAFE.z }; // (the operator stays out of it)
  }
  // the ally and the enemy, driven by hand (lab targets with 'manual' motion take input like anyone)
  const spawn = (affiliation, health) => { lab('spawnTarget', { affiliation, health, motion: 'manual' }); return [...room.players.values()].filter(p => p.medescisionLab).at(-1); };
  if (!rescue) { lab('spawn'); } // (a carriage is needed for lab targets; in retreat it is parked away and unused)
  const ally = spawn('ally', startHp), enemy = spawn('enemy', 100);
  if (!rescue) { const m = room.medescision; m.x = SAFE.x - 14; m.z = SAFE.z + 30; }
  ally.position = { x: FIGHT.x, y: 0, z: FIGHT.z }; ally.yaw = Math.PI / 2;
  enemy.position = { x: ENEMY_AT.x, y: 0, z: ENEMY_AT.z }; enemy.yaw = Math.PI / 2;
  ally.lastDamageAt = clock.t; // just hit: natural regeneration starts over from now

  const t0 = clock.t;
  const log = { kind, pace: rescue ? pace : null, samples: [], events: [], fireballs: 0, swings: 0 };
  const acc = { regen: 0, treatment: 0, harpoon: 0, enemy: 0 };
  let lastHealth = ally.health, lastHealed = 0, patientSince = null, nextSwing = 0, nextFireball = t0 + 1.2, firstShot = true;
  // the ally's plan and the operator's are separate: each acts on what they see
  let allyPhase = rescue ? 'toCarriage' : 'flee', opPhase = 'approach';
  let back = null, died = null, minHealth = ally.health, farthest = 0, harpoonHits = 0;
  const say = (what) => log.events.push({ t: +(clock.t - t0).toFixed(2), what });
  const send = (who, fields) => cmd(who, { type: 'input', seq: (who.lastInputSeq ?? 0) + 1, forward: 0, right: 0, yaw: who.yaw ?? 0, pitch: 0, jump: false, sprint: false, ...fields });
  const press = (who, type) => { cmd(who, { type, down: true }); cmd(who, { type, down: false }); };

  for (; clock.t < t0 + LIMIT; clock.t += DT) {
    const m = room.medescision, now = clock.t, rel = now - t0;
    // --- the enemy: holds the fight, chases what comes near, swings in reach, throws Fireballs
    if (enemy.alive) {
      const candidates = [];
      if (ally.alive && !ally.medescisionPatientOf) candidates.push({ at: ally.position, kind: 'ally' });
      if (rescue && m && m.mode !== 'DESTROYED') candidates.push({ at: { x: m.x, y: 0.9, z: m.z }, kind: 'carriage' });
      const near = candidates.filter(c => flat(c.at, FIGHT) < LEASH + 3).sort((a, b) => flat(a.at, enemy.position) - flat(b.at, enemy.position))[0];
      const goal = near ? near.at : ENEMY_AT;
      const d = flat(goal, enemy.position), yaw = yawTo(enemy.position, goal);
      const reach = near?.kind === 'carriage' ? REACH + 1.2 : REACH;
      const inLeash = flat(enemy.position, FIGHT) < LEASH || flat(goal, FIGHT) < LEASH;
      send(enemy, { forward: d > reach * 0.85 && (inLeash || !near) && d > 0.6 ? 1 : 0, yaw, pitch: near?.kind === 'carriage' ? -0.3 : -0.05 });
      if (near && d < reach && now >= nextSwing) { press(enemy, 'attack'); nextSwing = now + SWING_EVERY; log.swings++; }
      // the Fireball: at what it is after, else at the ally or the carriage if in range
      const shotAt = near?.at ?? (ally.alive && !ally.medescisionPatientOf && flat(ally.position, enemy.position) < FIREBALL_RANGE ? ally.position : null)
        ?? (rescue && m && m.mode !== 'DESTROYED' && flat(m, enemy.position) < FIREBALL_RANGE ? { x: m.x, y: 0.9, z: m.z } : null);
      if (shotAt && now >= nextFireball && flat(shotAt, enemy.position) > 3.5) {
        const from = { x: enemy.position.x, y: enemy.position.y + 1.5, z: enemy.position.z }, to = { x: shotAt.x, y: (shotAt.y ?? 0) + 1, z: shotAt.z };
        const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l = Math.hypot(dx, dy, dz);
        const id = 'rescue-fireball-' + (++log.fireballs);
        room.projectiles.set(id, { id, ownerId: enemy.id, spell: 'fireball', position: from, velocity: { x: dx / l * 24, y: dy / l * 24, z: dz / l * 24 }, bornAt: now });
        nextFireball = now + FIREBALL_EVERY;
      }
    }
    // --- the ally
    const toFight = flat(ally.position, FIGHT);
    if (ally.alive && !ally.medescisionPatientOf && !ally.leftUnspeared) {
      if (allyPhase === 'flee') {
        send(ally, { forward: 1, sprint: true, yaw: yawTo(ally.position, SAFE) });
        if (flat(ally.position, SAFE) < 1.5) { allyPhase = 'recover'; say('reached safety'); }
      } else if (allyPhase === 'recover') {
        send(ally, { forward: 0, yaw: Math.PI / 2 });
        if (ally.health >= 90) { allyPhase = 'return'; say('healed to 90, heading back'); }
      } else if (allyPhase === 'toCarriage') {
        // the same first move as a retreat (sprint away down the lane), toward the carriage, then wait to be taken
        const d = m ? flat(ally.position, m) : 99;
        send(ally, { forward: d > 13 ? 1 : 0, sprint: d > 13, yaw: m ? yawTo(ally.position, m) : -Math.PI / 2 });
      } else {
        send(ally, { forward: toFight > 1 ? 1 : 0, sprint: toFight > 6, yaw: yawTo(ally.position, FIGHT) });
      }
    } else if (ally.alive) {
      // speared or lying in the cradle: no input, except the early exit
      const jump = kind === 'jumpExit' && patientSince != null && now - patientSince > 2 && ally.medescisionPatientOf;
      send(ally, { jump: Boolean(jump) });
    }
    // --- the operator
    if (rescue && m && m.operatorId === op.id) {
      const muzzle = medescisionMuzzle(m);
      const allyChest = { x: ally.position.x, y: ally.position.y + 1.0, z: ally.position.z };
      const aimYaw = yawTo(muzzle, allyChest) + (kind === 'miss' && firstShot ? 0.16 : 0);
      const aimPitch = Math.atan2(allyChest.y - muzzle.y, flat(allyChest, muzzle)) + 0.02;
      const toward = (goal, speed = 1) => ({ forward: speed, right: Math.max(-1, Math.min(1, -wrap(yawTo(m, goal) - m.heading) * 2.5)) });
      const stop = () => ({ forward: m.speed > 0.4 ? -0.6 : m.speed < -0.4 ? 0.6 : 0, right: 0 });
      let drive = stop(), fire = false;
      const standOff = kind === 'badApproach' ? 5.5 : 15;
      if (opPhase === 'approach') {
        const d = flat(m, ally.position);
        drive = d > standOff + 1.5 ? toward(ally.position, d > standOff + 6 ? 1 : 0.5) : stop();
        if (d <= standOff + 1.5 && Math.abs(m.speed) < 1.2) { opPhase = 'aim'; say('stopped ' + d.toFixed(1) + ' m from the ally'); }
      } else if (opPhase === 'aim') {
        const aimed = Math.abs(wrap(m.heading + m.aim.yaw - aimYaw)) < 0.03 && Math.abs(m.aim.pitch - aimPitch) < 0.05;
        if (m.harpoon.state === 'ready' && aimed && ally.alive) { fire = true; firstShot = false; say('fired'); opPhase = 'flight'; }
        if (flat(m, ally.position) > MEDESCISION.range - 3) drive = toward(ally.position, 0.5);
      } else if (opPhase === 'flight') {
        if (m.harpoon.state === 'embedded') {
          const onAlly = m.harpoon.attach?.id === ally.id;
          say('embedded in ' + (onAlly ? 'the ally' : m.harpoon.attach?.kind));
          if (onAlly) opPhase = 'reel'; else { press(op, 'guard'); opPhase = 'aim'; say('let the line go; reloading'); }
        } else if (m.harpoon.state !== 'launched') { opPhase = 'aim'; say('missed; reloading'); }
      } else if (opPhase === 'reel') {
        drive = { forward: -1, right: 0 }; // backing off down the lane, winding in
        if (m.patient?.id === ally.id) { opPhase = 'carry'; patientSince = now; say('laid in the cradle at ' + ally.health.toFixed(0) + ' HP'); }
        else if (m.harpoon.state !== 'embedded') { opPhase = 'aim'; say('the line came free (' + m.harpoon.state + ')'); }
      } else if (opPhase === 'carry') {
        // treat on the move: back off down the lane out of the enemy's reach, then come back up it
        if (m.patient && flat(m, FIGHT) < 22) drive = { forward: -1, right: 0 };
        else if (!m.patient && flat(m, FIGHT) > 14) drive = toward(FIGHT, 0.7);
        else drive = stop();
      }
      send(op, { ...drive, yaw: aimYaw, pitch: aimPitch, attack: opPhase === 'reel' });
      if (fire) press(op, 'attack');
    }
    stepRoom(room, DT, now, room.world);
    // --- bookkeeping: what changed the ally's health this tick, and why
    if (ally.alive) {
      const inCradle = m?.patient?.id === ally.id;
      const treat = inCradle ? Math.max(0, m.patient.healed - lastHealed) : 0;
      lastHealed = inCradle ? m.patient.healed : 0;
      const delta = ally.health - lastHealth;
      if (delta > 0) { const t = Math.min(delta, treat); acc.treatment += t; acc.regen += delta - t; }
      else if (delta < 0) {
        const harpooned = room.events.some(e => e.kind === 'harpoonEmbedded' && e.targetId === ally.id && e.at >= now - 1e-9);
        if (harpooned) { acc.harpoon -= delta; harpoonHits++; } else acc.enemy -= delta;
      }
      lastHealth = ally.health; minHealth = Math.min(minHealth, ally.health);
      farthest = Math.max(farthest, flat(ally.position, FIGHT));
    } else if (died === null) {
      died = +(now - t0).toFixed(2);
      const harpooned = room.events.some(e => e.kind === 'harpoonEmbedded' && e.targetId === ally.id && e.at >= now - 1e-9);
      say('the ally died' + (harpooned ? ', to the harpoon' : '')); break;
    }
    if (allyPhase === 'toCarriage' && patientSince != null && !ally.medescisionPatientOf) {
      allyPhase = 'return';
      say(`left the cradle (${room.events.filter(e => e.kind === 'treatmentEnded').at(-1)?.reason}) at ${ally.health.toFixed(0)} HP`);
    }
    if (!back && rel > 1 && allyPhase === 'return' && flat(ally.position, FIGHT) < 4) { back = { t: +rel.toFixed(2), health: Math.round(ally.health) }; say('back in the fight'); break; }
    if (Math.round(rel / DT) % 25 === 0) log.samples.push({ t: +rel.toFixed(1), hp: Math.round(ally.health), x: +ally.position.x.toFixed(1), state: ally.medescisionPatientOf ? 'cradle' : ally.leftUnspeared ? 'speared' : 'foot', allyPhase, opPhase, hull: rescue && room.medescision ? Math.round(room.medescision.health) : null });
  }
  const m = room.medescision;
  return { ...log, survived: died === null, died, back, minHealth: Math.round(minHealth), farthest: +farthest.toFixed(1),
    gained: { regen: Math.round(acc.regen), treatment: Math.round(acc.treatment) }, lost: { harpoon: Math.round(acc.harpoon), enemy: Math.round(acc.enemy) },
    hull: rescue && m ? { left: Math.round(m.health), of: m.maxHealth, hits: room.events.filter(e => e.kind === 'hullHit').length } : null,
    enemyHealth: Math.round(enemy.health) };
}

const kinds = ['retreat', 'rescue', 'jumpExit', 'miss', 'badApproach'];
const results = kinds.map(run);
console.log(`SCRIPTED comparison (sim, real room step and input commands, Castleward lane), pace: ${pace}, model: ${model}, ally starts at ${startHp} HP`);
console.log('case         survived  back in fight          lowest  regen  treatment  harpoon  enemy   farthest  hull');
for (const r of results) {
  const back = r.back ? `${r.back.t.toFixed(1).padStart(5)} s at ${String(r.back.health).padStart(3)} HP` : r.died != null ? `died at ${r.died} s` : 'not by ' + LIMIT + ' s';
  console.log(`${r.kind.padEnd(12)} ${String(r.survived).padEnd(9)} ${back.padEnd(22)} ${String(r.minHealth).padStart(5)}  ${String(r.gained.regen).padStart(5)}  ${String(r.gained.treatment).padStart(9)}  ${String(r.lost.harpoon).padStart(7)}  ${String(r.lost.enemy).padStart(5)}  ${String(r.farthest).padStart(6)} m  ${r.hull ? `${r.hull.left}/${r.hull.of} (${r.hull.hits} hits)` : '-'}`);
}
for (const r of results) console.log(`\n${r.kind}: ` + r.events.map(e => `${e.t}s ${e.what}`).join('; '));
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ pace, startHp, results }, null, 1));
