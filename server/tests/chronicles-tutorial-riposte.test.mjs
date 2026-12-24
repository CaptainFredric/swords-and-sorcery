import test from 'node:test';
import assert from 'node:assert/strict';
import { AFFLICTIONS } from '../../client/ui/afflictionView.mjs';
import { BLADE } from '../../shared/src/blade.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { beginSwordTechnique, stepSwordTechnique, techniqueInterception } from '../../shared/sim/swordTechnique.mjs';
import { requestSwordTechnique } from '../../shared/sim/swordTechniqueLive.mjs';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom, tryDash } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { createSoFistication } from '../../shared/sim/soFistication.mjs';

const DT = 1 / 60;
const FLAT = {
  floors: [{ id: 'f', center: [0, -0.1, 0], size: [120, 0.2, 120], y: 0 }],
  ramps: [],
  solids: [],
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }],
  abyssY: -10,
};

function setupRiposteRoom({ offset = 0, z = -6.0, walkRight = 0, dashOut = false, airborne = false, wall = null, siege = null, bodyRad = null } = {}) {
  const room = new Room('RIP1', { mode: 'FFA', worldId: 'castleward' });
  const a = room.addPlayer({ id: 'a', token: 'a', name: 'A', technique: 'rigid_riposte' }, 0);
  const b = room.addPlayer({ id: 'b', token: 'b', name: 'B' }, 0);
  room.startMatch(10);
  let t = 10;
  while (room.state !== 'PLAYING') { t += DT; stepRoom(room, DT, t, FLAT); }
  room.world = wall ? { ...FLAT, solids: [wall] } : FLAT;
  a.spawnProtectionUntil = 0;
  b.spawnProtectionUntil = 0;
  for (let s = 0; s < 3; s++) {
    t += DT;
    a.position = { x: 0, y: airborne ? 0.5 : 0, z: 0 };
    a.yaw = 0;
    a.grounded = !airborne;
    a.velocity = { x: 0, y: 0, z: 0 };
    a.input = { yaw: 0, pitch: 0, forward: 0, right: 0 };
    b.position = { x: offset, y: airborne ? 0.5 : 0, z };
    b.yaw = 0;
    b.grounded = !airborne;
    b.velocity = { x: 0, y: 0, z: 0 };
    b.input = { yaw: 0, pitch: 0, forward: 0, right: 0 };
    stepRoom(room, DT, t, room.world);
  }
  a.position = { x: 0, y: airborne ? 0.5 : 0, z: 0 };
  a.yaw = 0;
  a.grounded = !airborne;
  b.position = { x: offset, y: airborne ? 0.5 : 0, z };
  b.grounded = !airborne;
  b.health = 200;
  b.maxHealth = 200;
  if (siege) {
    room.soFistication = siege;
    room.machines.set(siege.id, siege);
  }
  room.events.length = 0;
  const orig = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte;
  a.swordTechnique = null;
  applyRoomCommand(room, a, { type: 'technique', down: true }, t);
  if (a.swordTechnique && bodyRad != null) a.swordTechnique.contract = { ...orig, bodyContactRadius: bodyRad };
  const t0 = t;
  let dashed = false;
  for (let i = 0; i < Math.round(0.65 / DT); i++) {
    t += DT;
    a.input = { yaw: 0, pitch: 0, forward: 0, right: 0 };
    b.input = { yaw: 0, pitch: 0, forward: 0, right: walkRight };
    if (dashOut && !dashed && t >= t0 + 0.16) { tryDash(room, 'b', { x: 1, z: 0 }, t); dashed = true; }
    stepRoom(room, DT, t, room.world);
  }
  const hitEv = room.events.find((e) => e.type === 'swordTechniqueHit');
  const worldEv = room.events.find((e) => e.type === 'swordTechniqueWorld');
  return {
    dmg: 200 - b.health,
    clean: hitEv?.clean ?? null,
    hit: Boolean(hitEv),
    worldHit: Boolean(worldEv),
    ramTotalHp: siege
      ? (siege.health ?? 0) + Object.values(siege.components ?? {}).reduce((s, c) => s + (c?.health ?? 0), 0)
      : null,
  };
}

test('1. Castle Chronicles: all 14 affliction descriptions match approved wording exactly', () => {
  const expected = {
    inDenial: 'You have been slain. This may be disputed for as long as you remain within the flames of one who has transcended the whims of war.',
    inDisgrace: 'What glory you have attained shall go up in flames. For every wound you suffer within the flames, you lose Prowess rather than gain it.',
    leftUnspeared: 'A harpoon remains embedded within you. Strenuous movements aggravate the wound, particularly while the tether is taut.',
    conduct: 'Your next sword or gauntlet strike shall be conducted against you instead. The charge dissipates with time.',
    blustered: 'You may look around freely, but your body turns more slowly to follow your gaze. This effect gradually wears off.',
    shaken: 'Your footing has betrayed you. You cannot sprint at your usual pace, and lingering within the field of All-Natural Disaster prolongs your recovery.',
    staggered: 'You have been thrown off balance. Until you regain your composure, you cannot attack, Guard, cast spells or Dash.',
    frozen: 'You are held in place. What you had begun shall resume when the ice breaks, but until then, you can neither move nor begin another action.',
    burning: 'You continue to suffer damage until the flames have had their fill.',
    chilled: 'The cold impedes your movement. Your usual swiftness returns as you thaw.',
    frostbound: 'The frost of All-Natural Disaster impedes your movement. So long as you linger upon its frozen ground, the cold may yet retain its hold on you.',
    tornGround: 'The ground beneath you has been torn asunder. You cannot sprint until you find firmer footing.',
    rupture: 'Every wound you suffer here also diminishes your Guard Stamina. The ruptured ground affords you little respite, delaying your recovery from Shaken.',
    lackingIntegrity: 'Your quality of life has certainly degraded. You are lacking integrity in all fields of knighthood: Health, Guard, balance and skill. Should it worsen, something may well fall off. A new life restores it.',
  };
  // Medescision's two healing entries came later (Dec 23) and are held to being there, not to a wording
  const healing = ['medicine', 'underTreatment'];
  assert.deepEqual(Object.keys(AFFLICTIONS).sort(), [...Object.keys(expected), ...healing].sort());
  for (const id of healing) assert.ok(AFFLICTIONS[id].description?.length > 20, `${id} is described`);
  for (const [id, text] of Object.entries(expected)) {
    assert.equal(AFFLICTIONS[id].description, text, `${id} description must match approved wording`);
  }
});

test('2a. Tutorial blocks authoritative Sword Technique activation and Practice/FFA restores it', () => {
  const room = new Room('TUT1', { mode: 'PRACTICE', worldId: 'greener-pastures' });
  room.localTutorial = true;
  const a = room.addPlayer({ id: 'a', token: 'a', name: 'A', technique: 'rigid_riposte' }, 0);
  room.startMatch(10);
  let t = 10;
  while (room.state !== 'PLAYING') { t += DT; stepRoom(room, DT, t, room.world); }
  assert.equal(room.localTutorial, true);
  assert.equal(requestSwordTechnique(room, a.id, true, t), false, 'tutorial forbids technique activation');
  applyRoomCommand(room, a, { type: 'technique', down: true }, t);
  assert.equal(a.swordTechnique, null, 'wire command cannot start technique during tutorial');

  room.localTutorial = false;
  assert.equal(requestSwordTechnique(room, a.id, true, t + 1), true, 'Practice outside tutorial restores technique');
  assert.ok(a.swordTechnique, 'technique begins cleanly outside tutorial');
});

test('3. Rigid Riposte contract preserved and offensive/defensive tolerances improve reliability without loosening walls or ordinary swings', () => {
  const c = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte;
  assert.equal(c.braceFrom, 0);
  assert.equal(c.braceUntil, 0.22);
  assert.equal(c.activeFrom, 0.22);
  assert.equal(c.activeUntil, 0.48);
  assert.equal(c.recovery, 0.35);
  assert.equal(c.lungeDistance, 5.7);
  assert.deepEqual(c.damage, { clean: 24, grazing: 20 });
  assert.equal(c.cooldown, 10);
  assert.ok(c.bodyContactRadius >= 0.16 && c.bodyContactRadius <= 0.20);
  assert.ok(c.interceptRadius >= 0.14 && c.interceptRadius <= 0.18);
  assert.equal(BLADE.radius, 0.08, 'ordinary sword collision radius remains 0.08m');
  assert.equal(SWORD_TECHNIQUE_CONTRACTS.whirl_wind.bodyContactRadius, undefined);

  // Direct hit stays clean (24)
  const center = setupRiposteRoom({ offset: 0, z: -6.0 });
  assert.equal(center.dmg, 24);
  assert.equal(center.clean, true);

  // Slight off-center hits (-0.54 and +0.72 at z=-6) caught by expanded tolerance qualify as grazing (20), missed by 0.08 baseline
  for (const off of [-0.54, 0.72]) {
    const base = setupRiposteRoom({ offset: off, z: -6.0, bodyRad: 0.08 });
    const revised = setupRiposteRoom({ offset: off, z: -6.0 });
    assert.equal(base.dmg, 0, `baseline 0.08 misses at lateral offset ${off}`);
    assert.equal(revised.dmg, 20, `revised catches as grazing at lateral offset ${off}`);
    assert.equal(revised.clean, false, 'extra-tolerance hit is grazing, not clean');
  }

  // Far lateral offset clearly outside path still misses
  assert.equal(setupRiposteRoom({ offset: -0.62, z: -6.0 }).dmg, 0);
  assert.equal(setupRiposteRoom({ offset: 0.85, z: -6.0 }).dmg, 0);

  // Opponent walking sideways slightly off-center (x=-0.50 + walk right or x=-0.56 walking slightly away): test steady offset where Dash avoids it
  assert.equal(setupRiposteRoom({ offset: 0, z: -5.5, dashOut: true }).dmg, 0, 'deliberate Dash escapes Riposte');

  // Wall cover still blocks; adjacent wall at x=-0.55 does not trigger false wall snag due to Spellblade tolerance
  const covered = setupRiposteRoom({ offset: 0, z: -6.0, wall: { id: 'cover', center: [0, 1, -2.5], size: [4, 2, 0.2] } });
  assert.equal(covered.dmg, 0);
  assert.equal(covered.worldHit, true);

  const nearWall = setupRiposteRoom({ offset: 0.45, z: -6.0, wall: { id: 'side', center: [-0.55, 1, -3.5], size: [0.2, 2, 6] } });
  assert.equal(nearWall.dmg, 24);

  // Airborne Riposte catches slightly off-center aerial target that 0.08 missed
  assert.equal(setupRiposteRoom({ airborne: true, offset: -0.54, z: -5.8, bodyRad: 0.08 }).dmg, 0);
  assert.equal(setupRiposteRoom({ airborne: true, offset: -0.54, z: -5.8 }).dmg, 20);

  // Siege machine solid collision still connects cleanly
  const ram = createSoFistication({ id: 'ram1', x: 0, y: 0, z: -5.5, heading: 0 });
  const initialTotal = ram.health + Object.values(ram.components).reduce((s, x) => s + x.health, 0);
  const siegeRes = setupRiposteRoom({ offset: 99, siege: ram });
  assert.equal(siegeRes.worldHit, true);
  assert.ok(siegeRes.ramTotalHp < initialTotal, `Riposte damaged siege ram (${initialTotal} -> ${siegeRes.ramTotalHp})`);

  // Defensive brace interception: 0.16m defensive tolerance catches dy=0.20m above brace tip (missed by 0.08m), misses far over (0.30m) & outside brace window
  const pose = { position: { x: 0, y: 0, z: 0 }, yaw: 0, eye: { x: 0, y: 1.55, z: 0 } };
  const braceY = 1.589;
  const incNear = { base: { x: -1, y: braceY + 0.20, z: -1.6 }, tip: { x: 1, y: braceY + 0.20, z: -1.6 }, radius: BLADE.radius };
  const incProj = { base: { x: 0, y: braceY + 0.17, z: -2.5 }, tip: { x: 0, y: braceY + 0.17, z: -0.8 }, radius: 0.05 };
  const incOver = { base: { x: -1, y: braceY + 0.30, z: -1.6 }, tip: { x: 1, y: braceY + 0.30, z: -1.6 }, radius: BLADE.radius };
  const actBase = { contract: { ...c, interceptRadius: 0.08 }, startedAt: 0, intercepted: false };
  const actRev = { contract: c, startedAt: 0, intercepted: false };
  assert.equal(techniqueInterception(actBase, incNear, pose, FLAT, 0.15), null);
  assert.ok(techniqueInterception(actRev, incNear, pose, FLAT, 0.15), 'revised brace intercepts slightly wider sword arc');
  assert.equal(techniqueInterception(actRev, incNear, pose, FLAT, 0.16), null, 'only one interception per brace');
  const actProjBase = { contract: { ...c, interceptRadius: 0.08 }, startedAt: 0, intercepted: false };
  const actProjRev = { contract: c, startedAt: 0, intercepted: false };
  assert.equal(techniqueInterception(actProjBase, incProj, pose, FLAT, 0.15), null);
  assert.ok(techniqueInterception(actProjRev, incProj, pose, FLAT, 0.15), 'revised brace intercepts slightly offset projectile');
  const actLate = { contract: c, startedAt: 0, intercepted: false };
  assert.equal(techniqueInterception(actLate, incOver, pose, FLAT, 0.15), null, 'high strike still passes unintercepted');
  assert.equal(techniqueInterception(actLate, incNear, pose, FLAT, 0.25), null, 'after brace window expires');
});
