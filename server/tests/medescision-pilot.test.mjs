// Dr. Mal Practice's (and every Medescision bot's) pilot: what it does with the carriage's own physics. No help from the
// sim: the same inputs a player has. Scenes built for one decision each, then whole matches on the real arenas through
// scripts/medescision-pilot-trial.mjs (deterministic by seed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { createMedescision, mountMedescision } from '../../shared/sim/medescision.mjs';
import { pilotMedescision } from '../../shared/sim/medescisionPilot.mjs';
import { trial } from '../../scripts/medescision-pilot-trial.mjs';

const SHARP = { reaction: 0.1, lead: 1, error: 0 };

/** A room on a made world with Mal seated in a carriage at `at`, and one foe held where the scene puts them. */
function scene(world, at, foeAt) {
  const room = new Room('PILOT', { mode: 'PRACTICE' });
  room.addPlayer({ id: 'x', token: 't', name: 'X' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, world);
  const mal = room.addServerActor({ id: 'mal', name: 'Mal', actorKind: 'bot', spell: 'steel', ultimate: 'sunder' }, 4);
  const foe = room.players.get('x');
  room.medescisions = new Map();
  const m = createMedescision({ id: 'c', ...at, heading: 0 }, 4); room.medescisions.set(m.id, m);
  mal.position = { ...at }; mountMedescision(room, m, mal, 4);
  const events = [];
  const run = (sec, until = () => false) => {
    let t = room.pilotClock ?? 4;
    for (const end = t + sec; t < end; t += 1 / 30) {
      foe.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; foe.position = { ...foeAt }; foe.grounded = true; foe.health = 100; foe.spawnProtectionUntil = 0; foe.coreRegenPausedUntil = Infinity;
      pilotMedescision(room, mal, m, t, { tuning: SHARP, foes: [foe] });
      stepRoom(room, 1 / 30, t, world);
      for (const e of room.events.splice(0)) if (e.type === 'medescision') events.push(e.kind);
      if (until()) break;
    }
    room.pilotClock = t;
  };
  return { room, m, mal, foe, run, events };
}

test('it vaults: a foe up on a terrace, it hooks the terrace lip and heaves the carriage up onto it', () => {
  for (const rise of [1.5, 2.5]) {
    const world = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }, { id: 'terrace', center: [0, rise - 0.1, -30], size: [40, 0.2, 16], y: rise }],
      ramps: [], solids: [{ id: 'terrace-base', center: [0, (rise - 0.2) / 2, -30], size: [40, rise - 0.2, 16], material: 'stone' }], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
    const s = scene(world, { x: 0, y: 0, z: 0 }, { x: 3, y: rise, z: -32 });
    s.run(12, () => s.m.y > rise - 0.3 && s.m.grounded);
    assert.ok(s.m.y > rise - 0.3, `on top of the ${rise} m terrace: y ${s.m.y.toFixed(2)}`);
    assert.ok(s.events.includes('vaulted'), 'by a vault on the rope: ' + s.events.slice(0, 12).join(' '));
  }
});

test('it drops off a platform onto ground its foe stands on, and never off one into the abyss', () => {
  for (const abyss of [false, true]) {
    const rise = 3, floors = [{ id: 'top', center: [0, rise - 0.1, 0], size: [30, 0.2, 30], y: rise }];
    floors.push(abyss ? { id: 'far', center: [0, -0.1, -60], size: [30, 0.2, 20], y: 0 } : { id: 'below', center: [0, -0.1, -40], size: [60, 0.2, 50], y: 0 });
    const world = { floors, ramps: [], solids: [{ id: 'base', center: [0, (rise - 0.2) / 2, 0], size: [30, rise - 0.2, 30], material: 'stone' }], spawnPoints: [{ x: 0, y: rise, z: 0, yaw: 0 }], abyssY: -20 };
    const s = scene(world, { x: 0, y: rise, z: 5 }, abyss ? { x: 2, y: 0, z: -58 } : { x: 2, y: 0, z: -30 });
    let fell = false, closest = Infinity;
    // (how close it came on the ground below: once its harpoon is set in them it drives off to drag them, and this foe
    // is pinned in place, so where it ends up at the rope's length is chance)
    s.run(14, () => { if (Math.abs(s.m.y) < 0.3) closest = Math.min(closest, Math.hypot(s.m.x - 2, s.m.z + 30)); return (fell = s.m.mode === 'DESTROYED' || s.m.y < -5); });
    assert.equal(fell, false, abyss ? 'held back from the abyss' : 'landed, not lost');
    if (abyss) assert.ok(s.m.y > rise - 0.3, 'still on its platform');
    else assert.ok(Math.abs(s.m.y) < 0.3 && closest < 16, `went down to them: y ${s.m.y.toFixed(2)}, came within ${closest.toFixed(1)} m`);
  }
});

test('whole matches on the real arenas: it never drives itself off High Grounds, and it fights with the whole carriage', () => {
  // (seed 7, Spearer of Bad News, a runner along the cliff with the harpoon in them: this one went over the edge
  // winding in, the brakes alone no match for the rope; now it turns off the edge, stops winding, lets go if it must)
  for (const [skill, seed] of [['spearerOfBadNews', 7], ['dontTakeItOut', 108]]) {
    const r = trial({ world: 'high-grounds', opponent: 'runner', seconds: 45, seed, skill });
    assert.equal(r.fell, false, `${skill} seed ${seed}: ` + JSON.stringify(r));
    assert.ok(r.malTotal > 40, 'and it hurt the runner: ' + r.malTotal);
  }
  const r = trial({ world: 'castleward', opponent: 'runner', seconds: 45, seed: 7, skill: 'dontTakeItOut' });
  assert.equal(r.fell, false);
  assert.ok(r.shotsOn.player >= 2 && r.handbrakeSec > 0 && (r.malDamage['medescision-drag'] ?? 0) > 0, 'hooks them, handbrakes, drags: ' + JSON.stringify(r));
});
