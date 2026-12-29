import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientClothWind } from './clothWind.mjs';

const knight = (id, x, z, extra = {}) => ({
  id,
  alive: true,
  team: 'blue',
  yaw: 0,
  position: { x, y: 0, z },
  velocity: { x: 0, y: 0, z: 0 },
  ...extra,
});

const speedOf = (w) => Math.hypot(w.x, w.z);

test('dead players and missing snapshots produce zero ambient wind', () => {
  const dead = { ...knight('me', 0, 0), alive: false };
  const snap = { players: [dead], oneHitFields: [{ position: { x: 0, y: 0, z: 0 }, tiers: { gale: 2 }, radius: 5 }] };
  assert.deepEqual(ambientClothWind(dead, snap, 1), { x: 0, y: 0, z: 0, flutter: 0, heroWave: 0 });
  assert.deepEqual(ambientClothWind(knight('me', 0, 0), null, 1), { x: 0, y: 0, z: 0, flutter: 0, heroWave: 0 });
});

test('Blister Ballet Gale form drives constant strong flutter on both caster and nearby knights', () => {
  const dancer = knight('dancer', 0, 0, {
    team: 'red',
    ultimateState: { id: 'vortex', element: 'gale', phase: 'active', commitAt: 0 },
  });
  const near = knight('near', 4, 0, { team: 'blue' });
  const far = knight('far', 20, 0, { team: 'blue' });
  const snap = { players: [dancer, near, far] };

  const selfWind = ambientClothWind(dancer, snap, 2);
  const nearWind = ambientClothWind(near, snap, 2);
  const farWind = ambientClothWind(far, snap, 2);

  assert.ok(selfWind.flutter >= 0.9, `caster flutter=${selfWind.flutter}`);
  assert.ok(speedOf(selfWind) > 5, `caster breeze=${speedOf(selfWind)}`);
  assert.ok(nearWind.flutter >= 0.5, `nearby flutter=${nearWind.flutter}`);
  assert.ok(speedOf(nearWind) > 2.5, `nearby breeze=${speedOf(nearWind)}`);
  assert.equal(farWind.flutter, 0);
  assert.equal(speedOf(farWind), 0);
});

test('sent-out Blister Ballet Gale tornado (balletStorms) and tornadoGrip flutter capes strongly', () => {
  const me = knight('me', 3, 0);
  const snap = {
    players: [me],
    balletStorms: [{ position: { x: 0, y: 0, z: 0 }, radius: 2.5, height: 6 }],
  };
  const nearStorm = ambientClothWind(me, snap, 2);
  assert.ok(nearStorm.flutter > 0.6, `near storm flutter=${nearStorm.flutter}`);
  assert.ok(speedOf(nearStorm) > 4, `near storm breeze=${speedOf(nearStorm)}`);

  const gripped = knight('me', 50, 0, { tornadoGrip: 0.8 });
  const gripWind = ambientClothWind(gripped, { players: [gripped] }, 2);
  assert.ok(gripWind.flutter >= 0.9, `gripped flutter=${gripWind.flutter}`);
});

test('All-Natural Disaster Gale fields, waves, charges, projectiles, and active Gale gusts all add breeze', () => {
  const me = knight('me', 0, 0);

  const fieldWind = ambientClothWind(me, {
    players: [me],
    oneHitFields: [{ position: { x: 2, y: 0, z: 0 }, radius: 5, tiers: { gale: 1 } }],
  }, 5);
  assert.ok(fieldWind.flutter > 0.4 && speedOf(fieldWind) > 2);

  const waveWind = ambientClothWind(me, {
    players: [me],
    oneHitWaves: [{ position: { x: 0, y: 0, z: 2 }, direction: { x: 0, z: -1 }, tiers: { gale: 2 } }],
  }, 5);
  assert.ok(waveWind.flutter > 0.5 && waveWind.z < -2);

  const chargeWind = ambientClothWind(me, {
    players: [me, knight('caster', 2, 0, { team: 'red', ultimateState: { id: 'one_hit_of_wonders', phase: 'startup', preparedTiers: { gale: 1 } } })],
  }, 5);
  assert.ok(chargeWind.flutter > 0.4 && speedOf(chargeWind) > 2);

  const projWind = ambientClothWind(me, {
    players: [me],
    projectiles: [{ spell: 'gale', position: { x: 1, y: 0.5, z: 0 }, velocity: { x: 15, y: 0, z: 0 } }],
  }, 5);
  assert.ok(projWind.flutter > 0.4 && projWind.x > 3);

  const gustWind = ambientClothWind(me, {
    players: [me, knight('caster', 2.5, 0, { team: 'red', gale: { mode: 'balanced', bornAt: 4.5, until: 6 } })],
  }, 5);
  assert.ok(gustWind.flutter > 0.4 && speedOf(gustWind) > 2);
});

test('nearby opponents add subtle wake and duel presence flutter, stronger than stationary allies', () => {
  const me = knight('me', 0, 0, { team: 'blue' });
  const stillFoe = knight('foe', 2, 0, { team: 'red' });
  const runningFoe = knight('foe2', 2, 0, { team: 'red', velocity: { x: 11, y: 0, z: 0 } });
  const stillAlly = knight('ally', 2, 0, { team: 'blue' });

  const foeWind = ambientClothWind(me, { players: [me, stillFoe] }, 1);
  const runFoeWind = ambientClothWind(me, { players: [me, runningFoe] }, 1);
  const allyWind = ambientClothWind(me, { players: [me, stillAlly] }, 1);

  assert.ok(foeWind.flutter > 0.1);
  assert.ok(foeWind.flutter > allyWind.flutter, 'opponent presence should flutter slightly more than an ally');
  assert.ok(runFoeWind.flutter > foeWind.flutter, 'moving opponent wake should add extra flutter');
  assert.ok(runFoeWind.x > 1, 'opponent wake pushes along their velocity');
});

test('Spells & Chivalry drives an exaggerated vertical wave behind the knight instead of a rigid tailwind', () => {
  const active = knight('me', 0, 0, {
    yaw: 0,
    ultimateState: { id: 'chivalry', phase: 'active', until: 15 },
  });
  const startup = knight('me', 0, 0, {
    yaw: 0,
    ultimateState: { id: 'chivalry', phase: 'startup', commitAt: 2 },
  });
  const turned = knight('me', 0, 0, {
    yaw: Math.PI / 2,
    ultimateState: { id: 'chivalry', phase: 'active', until: 15 },
  });
  const observer = knight('other', 3, 0, { team: 'red' });
  const wActive = ambientClothWind(active, { players: [active, observer] }, 1);
  const wStartup = ambientClothWind(startup, { players: [startup] }, 1);
  const wTurned = ambientClothWind(turned, { players: [turned] }, 1);

  assert.ok(wActive.heroWave >= 0.99, `active heroWave=${wActive.heroWave}`);
  assert.ok(wActive.z > 4.5 && wActive.z < 6.8, `steady float breeze for clean sine wave: z=${wActive.z}`);
  assert.ok(wActive.flutter <= 0.25, `low lateral noise keeps sine wave clean: flutter=${wActive.flutter}`);
  assert.ok(wStartup.heroWave > 0.7 && wStartup.heroWave < wActive.heroWave, `startup ramps below active: ${wStartup.heroWave}`);
  assert.ok(wTurned.x > 4.5 && wTurned.x < 6.8, `facing -X (yaw=PI/2) drifts behind toward +X: ${JSON.stringify(wTurned)}`);
  const wNoSnap = ambientClothWind(active, null, 1);
  assert.ok(wNoSnap.heroWave >= 0.99, `heroWave still activates even if snapshot is temporarily absent`);
});

test('active Gale-infused or venting DRAG-OON adds outflow wind and all outputs stay strictly clamped', () => {
  const me = knight('me', 3, 0);
  const dragon = {
    kind: 'dragoon',
    position: { x: 0, y: 0, z: 0 },
    infusions: { tiers: { gale: 2 } },
    flightLikeHell: { active: true },
  };
  const dragonWind = ambientClothWind(me, { players: [me], machines: [dragon] }, 1);
  assert.ok(dragonWind.flutter > 0.25 && speedOf(dragonWind) > 2);

  // Stack many wind sources at once to verify hard clamps prevent glitchy runaway forces
  const crowded = {
    players: [
      me,
      knight('d1', 3, 0, { team: 'red', ultimateState: { id: 'vortex', element: 'gale', phase: 'active' } }),
      knight('d2', 3, 0.2, { team: 'red', ultimateState: { id: 'vortex', element: 'gale', phase: 'active' } }),
    ],
    balletStorms: [
      { position: { x: 3, y: 0, z: 0 }, radius: 4, height: 6 },
      { position: { x: 3, y: 0, z: 0.1 }, radius: 4, height: 6 },
    ],
    oneHitWaves: [
      { position: { x: 3, y: 0, z: 0 }, direction: { x: 1, z: 0 }, tiers: { gale: 2 } },
      { position: { x: 3, y: 0, z: 0 }, direction: { x: 1, z: 0 }, tiers: { gale: 2 } },
    ],
    machines: [dragon],
  };
  const extreme = ambientClothWind(me, crowded, 1);
  assert.ok(speedOf(extreme) <= 12.5 + 1e-6, `horizontal speed must clamp to 12.5, got ${speedOf(extreme)}`);
  assert.ok(extreme.y <= 3 && extreme.y >= -2);
  assert.ok(extreme.flutter <= 1 && extreme.flutter >= 0);
});
