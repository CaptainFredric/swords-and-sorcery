// A blow met by a guard in a match (swordMeeting.mjs): the two blades touch, in front of the one behind the guard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHIVALRY_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { armIsItsOwn, comesAtGuard, cutDue, cutShare, guardShare, myBladeAt, strokeOf, swordsMeet } from './swordMeeting.mjs';

const place = (x, z, yaw, y = 0) => ({ x, y, z, yaw });
// an arm target's blade in the world: how far a point is from it
function offBlade(target, knight, point) {
  const turn = ([x, y, z]) => { const c = Math.cos(knight.yaw), s = Math.sin(knight.yaw); return [x * c + z * s, y, z * c - x * s]; };
  const grip = turn(target.wrist.map((v, i) => v + target.aim[i] * 0.077 - target.roll[i] * 0.032));
  const from = [grip[0] + knight.x, grip[1] + knight.y, grip[2] + knight.z], along = turn(target.aim);
  const s = Math.max(0, Math.min(0.94, point.reduce((sum, v, i) => sum + (v - from[i]) * along[i], 0)));
  return Math.hypot(...point.map((v, i) => v - from[i] - along[i] * s));
}

test('at any distance and turn a guard takes a blow at, both blades are asked to the same point', () => {
  for (const kind of [0, 1, 2]) for (const gap of [1.4, 1.9, 2.4]) for (const turn of [-0.6, 0, 0.6]) for (const heading of [0, 2.1]) {
    const from = place(3, -2, heading), to = place(3 - Math.sin(heading) * gap, -2 - Math.cos(heading) * gap, heading + Math.PI + turn);
    const met = swordsMeet(strokeOf(kind), from, to), label = `${kind} at ${gap} m, turned ${turn}`;
    assert.ok(offBlade(met.guard, to, met.point) < 0.01, label);
    assert.ok(met.cut && offBlade(met.cut, from, met.point) < 0.01, label);
    assert.ok(Math.hypot(met.point[0] - to.x, met.point[2] - to.z) > 0.4, `${label}: out in front of him`);
  }
});

test('my own cut, seen from inside the helm, is met on my aim and my arms are left alone', () => {
  const met = swordsMeet(strokeOf(0), place(0, 0, 0), place(0, -2, Math.PI), { eye: { height: 1.6, pitch: 0 } });
  assert.equal(met.cut, null);
  assert.ok(Math.abs(met.point[0]) < 0.01 && Math.abs(met.point[1] - 1.6) < 0.01);
});

test('a cut on my own guard comes to my blade as I see it, and across it', () => {
  const me = place(0, 0, 0), him = place(0, -2, Math.PI);
  for (const kind of [0, 1, 2]) for (const pitch of [-0.4, 0, 0.3]) {
    const met = swordsMeet(strokeOf(kind), him, me, { onto: myBladeAt({ height: 1.6, pitch }) });
    assert.ok(Math.abs(met.point[0]) < 0.1 && met.point[2] < -0.6, 'ahead of my eyes');
    assert.ok(offBlade(met.cut, him, met.point) < 0.01);
    // (mine slants up to the left: his point lies to my right)
    assert.ok(met.cut.aim[0] < -0.2 && met.cut.aim[1] > 0.2);
  }
});

test('only a cut on its way at him, from where his guard covers, brings his sword across', () => {
  const him = place(0, -2, Math.PI);
  assert.ok(comesAtGuard(place(0, 0, 0), him));
  assert.ok(!comesAtGuard(place(0, 0, Math.PI), him), 'swinging the other way');
  assert.ok(!comesAtGuard(place(0, 0, 0), place(0, -2, 0)), 'his back to it');
  assert.ok(!comesAtGuard(place(0, 0, 0), place(0, -4, Math.PI)), 'out of reach');
  const cutting = { alive: true, attackActive: true, attackStartedAt: 5, attackCommitted: 1, attackVariant: 0 };
  assert.equal(cutDue(cutting, 5.05), null);
  assert.equal(cutDue(cutting, 5.3).at, 5 + SWORD_STRIKE_TIMES[0]);
  assert.equal(cutDue(cutting, 5 + SWORD_STRIKE_TIMES[1]), null, 'a strike never committed');
  assert.equal(cutDue({ ...cutting, attackPace: 1.5 }, 5.6).at, 5 + 1.5 * SWORD_STRIKE_TIMES[0], 'a slowed chain is met when it lands');
  assert.ok(armIsItsOwn({ attackVariant: CHIVALRY_CHAIN }, 3));
});

test('both arms are there at the contact, and neither is held on to after', () => {
  assert.equal(guardShare(0), 1);
  assert.ok(cutShare(0) > 0.99);
  for (const share of [guardShare, cutShare]) { assert.equal(share(-0.4), 0); assert.equal(share(0.5), 0); }
});

test('between two others the sparks and the ring wait for the swords to be drawn meeting', () => {
  const runtime = readFileSync(new URL('./GameRuntime.mjs', import.meta.url), 'utf8');
  assert.match(runtime, /whenSwordsMeet\(event, show\)/);
  assert.match(runtime, /#asItMeets\(event, \(\) => this\.weapon\.block\(false\)\)/);
  assert.match(runtime, /if \(!involved\) this\.#play\(recipe, met \?\? point, 0\.8\)/);
});
