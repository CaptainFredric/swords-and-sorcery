// Spells & Chivalry's three strikes as they are shown: the body's turn, the arms' path, the lights on the blade. What
// they do to anyone is the server's (server/tests/chivalry-chain.test.mjs); here, that what is seen goes with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHIVALRY_CHAIN, ELEMENTAL_SLASH, SPIN, STAB, SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { spinAngle } from '../../shared/src/blade.mjs';
import { CHIVALRY_CLIP_SEC, chivalryTurnDegrees, spinHeading } from './chivalryChain.mjs';
import { chivalryLights, drawnBlade } from './chivalryBlade.mjs';
import { ChivalryArms, FP_CHIVALRY_END, chivalryPose } from './fpChivalry.mjs';
import { cutTravel, hitstopSeconds, landsLike } from './hitFeel.mjs';

const [C1, C2, C3] = SWORD_STRIKE_TIMES;
const FRAME = 1 / 60;

test('the spin takes the body round once, from the third strike\'s start, and leaves it facing as it was', () => {
  assert.equal(chivalryTurnDegrees(0), 0);
  assert.equal(chivalryTurnDegrees(SWORD_CHAIN.starts[2] - 0.01), 0);
  assert.ok(Math.abs(Math.abs(chivalryTurnDegrees(CHIVALRY_CLIP_SEC)) % 360) < 1e-6);
  let last = 0;
  for (let t = 0; t <= CHIVALRY_CLIP_SEC; t += FRAME) {
    const turn = Math.abs(chivalryTurnDegrees(t));
    assert.ok(turn >= last - 1e-6, `never back on itself (${t.toFixed(2)})`);
    assert.ok(turn - last < 22, `no jump (${t.toFixed(2)}: ${(turn - last).toFixed(1)} degrees in a frame)`);
    last = turn;
  }
  assert.ok(Math.abs(last - 360) < 1e-6);
  // the blade the clip was made for goes round as the server's does
  for (let t = C3 - 0.3; t < C3 + 0.1; t += FRAME) {
    const apart = ((spinHeading(t) - (spinAngle(t - C3) * 180) / Math.PI) % 360 + 540) % 360 - 180;
    assert.ok(Math.abs(apart) < 1e-6, `at ${t.toFixed(2)}`);
  }
});

test('the first-person arms go through the chain without a jump, and home', () => {
  let last = null;
  for (let t = 0; t <= FP_CHIVALRY_END; t += FRAME) {
    const pose = chivalryPose(t);
    for (const [name, value] of Object.entries(pose)) {
      if (!Array.isArray(value)) continue;
      assert.ok(value.every(Number.isFinite), `${name} at ${t.toFixed(2)}`);
      // (a hand at arm's length, in a frame: a fast cut's worth, never a pop)
      if (last && name === 'wrist') assert.ok(Math.hypot(...value.map((v, i) => v - last.wrist[i])) < 0.2, `the hand at ${t.toFixed(2)}`);
    }
    last = pose;
  }
});

test('let go after the stab, the arms and the blade show nothing of the slash that never came', () => {
  const arms = new ChivalryArms();
  const chain = { variant: CHIVALRY_CHAIN, startedAt: 10 };
  const lit = (t) => chivalryLights(arms.elapsed(t), arms.struck);
  let gold = 0;
  for (let t = 10; t < 11.6; t += FRAME) {
    const over = t >= 10 + SWORD_CHAIN.starts[1] - 1e-9;
    arms.step(t, { chain: over ? null : chain });
    if (!arms.swing) continue;
    const now = lit(t);
    if (now.gold) gold = Math.max(gold, now.charge);
    else assert.ok(now.charge === 0, `no element on the blade at ${(t - 10).toFixed(2)}`);
    if (over) assert.notEqual(now.ribbon, 'slash');
  }
  assert.ok(gold > 0.9, 'the stab itself was lit');
  assert.equal(arms.swing, null, 'and the arms have gone home');
});

test('each strike is lit as it lands: the stab\'s lance, the element along the slash, the spin\'s ribbon', () => {
  assert.equal(chivalryLights(NaN).charge, 0);
  const stab = chivalryLights(C1), slash = chivalryLights(C2), spin = chivalryLights(C3 - 0.1);
  assert.ok(stab.ribbon === 'stab' && stab.gold && stab.lance === 1 && stab.lanceLight > 0.9);
  assert.ok(slash.ribbon === 'slash' && !slash.gold && slash.charge > 0.99 && slash.lanceLight === 0);
  assert.ok(spin.ribbon === 'spin' && spin.charge < 0.01);
  // the element is not on the blade before the slash is committed, nor left there at the end
  assert.equal(chivalryLights(SWORD_CHAIN.starts[1]).charge, 0);
  assert.equal(chivalryLights(CHIVALRY_CLIP_SEC).charge, 0);
  let last = 0;
  for (let t = 0; t < CHIVALRY_CLIP_SEC; t += FRAME) { const { charge } = chivalryLights(t); assert.ok(Math.abs(charge - last) < 0.25, `no flicker at ${t.toFixed(2)}`); last = charge; }
});

// a sword as the models have it: the grip, a wide guard 0.29 m out at most, then the blade's three rings
function sword(rings, off) {
  const at = [];
  const ring = (along, width) => { for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) at.push(x * width + off * along, along, z * width); };
  ring(-0.1, 0.03); ring(0.18, 0.25); ring(0.29, 0.1);
  for (const [along, width] of rings) ring(along, width);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  const mesh = new THREE.Mesh(geometry), root = new THREE.Group(), socket = new THREE.Group();
  mesh.name = 'HeroSword'; socket.position.set(0.3, 1, -0.2); socket.rotation.set(0.4, 1.1, -0.3);
  socket.add(mesh); root.add(socket);
  return { root, socket };
}

test('the light lies along the blade that is drawn, wherever along the sword it begins', () => {
  // (0.454 and 0.40: my arms' sword and the one the body carries. Measured from a fixed 0.45, one was a hair from being
  // missed and the other always was, and the light hung in the air beside the steel)
  for (const from of [0.40, 0.4501, 0.4499, 0.454, 0.5]) {
    const { root, socket } = sword([[from, 0.05], [0.94, 0.05], [1.11, 0.01]], 0.12);
    const { foot, tip } = drawnBlade({ root }, socket, { aim: [0, 1, 0], length: 0.78 });
    assert.ok(Math.abs(foot.y - from) < 1e-5 && Math.abs(foot.x - 0.12 * from) < 1e-5, `the foot of a blade from ${from}: ${foot.toArray()}`);
    assert.ok(Math.abs(tip.y - 1.11) < 1e-5 && Math.abs(tip.x - 0.12 * 1.11) < 1e-5);
  }
  // no blade to measure: the line the hand is aimed by
  const none = drawnBlade({ root: new THREE.Group() }, null, { aim: [0, 2, 0], length: 0.78 });
  assert.ok(Math.abs(none.tip.y - 0.78) < 1e-9);
});

test('how each strike lands: the stab straight in, the slash the heavy one, the spin going on through', () => {
  assert.deepEqual([STAB, ELEMENTAL_SLASH, SPIN].map(landsLike), [0, 2, 1]);
  for (const kind of [0, 1, 2]) assert.equal(landsLike(kind), kind);
  const into = cutTravel(STAB, 0, 0);
  assert.ok(into.z < -0.99, 'along the aim');
  assert.equal(hitstopSeconds({ strike: SPIN }), 0);
  assert.ok(hitstopSeconds({ strike: ELEMENTAL_SLASH }) > 0);
});
