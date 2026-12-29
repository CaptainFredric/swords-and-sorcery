// Spells & Chivalry's three strikes as they are shown: the body's turn, the arms' path, the lights on the blade. What
// they do to anyone is the server's (server/tests/chivalry-chain.test.mjs); here, that what is seen goes with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHIVALRY_CHAIN, CHIVALRY_STRIKES, ELEMENTAL_SLASH, SPIN, STAB, SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { spinAngle } from '../../shared/src/blade.mjs';
import { CHIVALRY_AGAIN, CHIVALRY_CLIP, CHIVALRY_CLIP_SEC, CHIVALRY_CYCLE, SPIN_TURN_ARMS, chivalryChainPresentation, chivalryTurnDegrees, spinHeading } from './chivalryChain.mjs';
import { SpellbladeComposition } from './spellbladeComposition.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';
import { chivalryLights, createChivalryBlade, cutMark, drawnBlade } from './chivalryBlade.mjs';
import { RemotePlayers } from './RemotePlayers.mjs';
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
    assert.ok(turn - last < 18, `no jump (${t.toFixed(2)}: ${(turn - last).toFixed(1)} degrees in a frame)`);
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

test('held on, the arms go from the spin straight into the next stab: no pause, no jump, no way home between', () => {
  const arms = new ChivalryArms(), wrists = [];
  for (let i = 0; i < Math.round((CHIVALRY_CYCLE + 0.5) / FRAME); i += 1) {
    const t = i * FRAME, startedAt = t < CHIVALRY_CYCLE ? 0 : CHIVALRY_CYCLE;
    const pose = arms.step(10 + t, { chain: { variant: CHIVALRY_CHAIN, startedAt: 10 + startedAt }, guard: 1, held: true });
    wrists.push([t, pose.arm.wrist, pose.arm.blade]);
  }
  const link = wrists.filter(([t]) => t > C3 && t < CHIVALRY_CYCLE + C1 - 0.02);
  link.forEach(([t, wrist, blade], i) => {
    if (!i) return;
    const went = Math.hypot(...wrist.map((v, c) => v - link[i - 1][1][c])), turned = Math.hypot(...blade.map((v, c) => v - link[i - 1][2][c]));
    assert.ok(went < 0.05 && turned < 0.12, `no jump at ${t.toFixed(2)} (${(went * 100).toFixed(1)} cm)`);
    assert.ok(went + turned > 0.004, `no frame shown twice at ${t.toFixed(2)}`);
  });
  // (home is the angled Guard here, the blade up across him: hand and blade are never there between)
  const home = chivalryPose(0, 1).arm, off = (a, b) => Math.hypot(...a.map((v, c) => v - b[c]));
  assert.ok(Math.min(...link.map(([, wrist, blade]) => off(wrist, home.wrist) + off(blade, home.blade))) > 0.4);
  // and let go as the spin comes round, they go home as ever
  const back = new ChivalryArms();
  let last = null;
  for (let t = 0; t < 2.6; t += FRAME) {
    const pose = back.step(10 + t, { chain: t < CHIVALRY_CYCLE ? { variant: CHIVALRY_CHAIN, startedAt: 10 } : null, held: t < 1.95 });
    if (pose && last) assert.ok(Math.hypot(...pose.arm.wrist.map((v, c) => v - last[c])) < 0.2, `at ${t.toFixed(2)}`);
    last = pose?.arm.wrist ?? null;
  }
  assert.equal(back.swing, null);
  assert.equal(chivalryTurnDegrees(CHIVALRY_CYCLE, SPIN_TURN_ARMS), 360);
});

test('held on, the body is shown one unbroken performance from the spin into the next stab, whenever the word of it comes', () => {
  const first = { attackVariant: CHIVALRY_CHAIN, attackStartedAt: 5, attackActive: true, attackCommitted: 3, attackLanded: 0 };
  const done = { ...first, attackActive: false, attackLanded: 3, attackEnd: 'done', attackNext: true, guarding: true };
  const next = { ...first, attackStartedAt: 5 + CHIVALRY_CYCLE, attackCommitted: 1, attackFollows: true, attackLanded: 0, attackEnd: null };
  for (const early of [0, 0.05, 0.1]) {
    let last = null;
    for (let t = 1.503; t < CHIVALRY_CYCLE + 0.7; t += FRAME) {
      const player = t < C3 - early ? first : t < CHIVALRY_CYCLE - early ? done : next;
      const shown = chivalryChainPresentation(player, 5 + t);
      assert.ok(shown && !shown.idle, `shown at ${t.toFixed(2)}`);
      const along = t < CHIVALRY_CYCLE ? t : t - CHIVALRY_CYCLE;
      assert.equal(shown.clip, t < C3 - 1e-9 || along > CHIVALRY_AGAIN.to && along < C3 - 1e-9 ? CHIVALRY_CLIP : CHIVALRY_AGAIN.clip, `at ${t.toFixed(2)}`);
      if (last && last.clip === shown.clip) assert.ok(Math.abs(shown.time - last.time - FRAME) < 1e-6, `the clip goes on at ${t.toFixed(2)}`);
      // (handed from one clip to the other, each says where the other would be: the same moment)
      if (last && last.clip !== shown.clip) assert.ok(Math.abs(shown.meets[last.clip] - last.time - FRAME) < 1e-6, `handed on at ${t.toFixed(2)}`);
      last = shown;
    }
  }
  // the button let go: up into the Guard, as ever
  assert.ok(chivalryChainPresentation({ ...done, attackNext: false }, 5 + 2.05).idle);
});

test('a clip that carries on the one before is compared with it at the same moment, not held back a frame', () => {
  const root = new THREE.Object3D(), pelvis = new THREE.Bone(); pelvis.name = 'pelvis'; root.add(pelvis);
  const line = (name, from) => new THREE.AnimationClip(name, 1, [new THREE.VectorKeyframeTrack('pelvis.position', [0, 1], [from, 0, 0, from + 6, 0, 0])]);
  const steps = (meets) => {
    const body = new SpellbladeComposition(root, [line('One', 0), line('Two', 3)]), xs = [];
    for (let f = 0; f < 40; f += 1) {
      const t = f * FRAME, two = t >= 0.5;
      body.apply({ locomotion: { clip: two ? 'Two' : 'One', time: two ? t - 0.5 : t, actionKey: 1, ...(meets && two ? { meets: { One: t } } : {}) } }, FRAME);
      xs.push(pelvis.position.x);
    }
    return Math.max(...xs.slice(20).map((x, i) => Math.abs(x - xs[i + 19] - 0.1)));
  };
  assert.ok(steps(true) < 1e-6, 'even all the way through');
  assert.ok(steps(false) > 0.01, 'where the ordinary hand-over is not');
});

test('let go after the stab, the arms and the blade show nothing of the slash that never came', () => {
  const arms = new ChivalryArms();
  const chain = { variant: CHIVALRY_CHAIN, startedAt: 10 };
  const lit = (t) => chivalryLights(arms.elapsed(t), arms.struck);
  let prowess = 0;
  for (let t = 10; t < 11.6; t += FRAME) {
    const over = t >= 10 + SWORD_CHAIN.starts[1] - 1e-9;
    arms.step(t, { chain: over ? null : chain });
    if (!arms.swing) continue;
    const now = lit(t);
    if (now.prowess) prowess = Math.max(prowess, now.charge);
    else assert.ok(now.charge === 0, `no element on the blade at ${(t - 10).toFixed(2)}`);
    if (over) assert.notEqual(now.ribbon, 'slash');
  }
  assert.ok(prowess > 0.9, 'the stab itself was lit');
  assert.equal(arms.swing, null, 'and the arms have gone home');
});

test('each strike is lit as it lands: the stab\'s lance, the element along the slash, the spin\'s ribbon', () => {
  assert.equal(chivalryLights(NaN).charge, 0);
  const stab = chivalryLights(C1), slash = chivalryLights(C2), spin = chivalryLights(C3 - 0.1);
  assert.ok(stab.ribbon === 'stab' && stab.prowess && stab.gathered === 1 && stab.lance > 0.98 && stab.lanceLight > 0.9);
  assert.ok(slash.ribbon === 'slash' && !slash.prowess && slash.charge > 0.99 && slash.lanceLight === 0);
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

test('the mark a cut leaves is drawn out to a point at either end, and is nowhere a broken shape', () => {
  const at = cutMark(0.16).getAttribute('position');
  for (let i = 0; i < at.count; i += 1) {
    assert.ok([at.getX(i), at.getY(i), at.getZ(i)].every(Number.isFinite));
    assert.ok(Math.abs(at.getY(i)) <= 0.161 * (1 - at.getX(i) ** 2) ** 1.5 + 1e-6);
  }
});

test('what another knight\'s blade does is shown as it is drawn there, once; with nobody drawn, at once', () => {
  const shown = [], ask = (self, id, at) => RemotePlayers.prototype.asDrawn.call(self, id, at, () => shown.push(id));
  const world = { rigs: new Map([['b', {}]]), playbackClock: 10 };
  ask(world, 'b', 9.9); ask(world, 'gone', 11); assert.deepEqual(shown, ['b', 'gone']);
  ask(world, 'b', 10.2); assert.equal(shown.length, 2); assert.deepEqual(world.meetings.map((m) => m.at), [10.2]);
});

test('the stab\'s blade of light goes to the whole of its reach and never past it, and the lights run the chain through', () => {
  const socket = new THREE.Group(), world = new THREE.Group(), eye = new THREE.Vector3(0, 1.6, 0); world.add(socket); socket.position.set(0.2, 1.3, -0.6);
  const lit = createChivalryBlade({ sockets: { sword: socket }, root: world }, { trailParent: world, end: (v, reach) => v.set(0, 1.6, -reach) });
  const point = new THREE.Vector3(), { reach } = CHIVALRY_STRIKES[STAB]; let furthest = 0;
  for (let t = 0; t < CHIVALRY_CLIP_SEC; t += FRAME) {
    lit.set(t, { spell: 'fireball' }, t, { dt: FRAME });
    if (!lit.lance.visible) continue;
    world.updateMatrixWorld(true);
    for (const mesh of lit.lance.children.filter((each) => each.isMesh && each.visible)) {
      const at = mesh.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i += 1) { const far = mesh.localToWorld(point.fromBufferAttribute(at, i)).distanceTo(eye); assert.ok(Number.isFinite(far)); furthest = Math.max(furthest, far); }
    }
  }
  assert.ok(furthest > reach - 0.05 && furthest < reach + 0.15, `as far as ${furthest.toFixed(2)} m`);
  lit.dispose();
});

test('the slash and the spin draw the blade out to where they really cut', () => {
  const socket = new THREE.Group(), world = new THREE.Group(), eye = new THREE.Vector3(0, 1.6, 0); world.add(socket);
  // (held out ahead of him at the end of his arm, the point away from him)
  socket.position.set(0.1, 1.4, -0.95); socket.quaternion.setFromUnitVectors(new THREE.Vector3(...VORTEX_BLADES.thirdPerson.aim).normalize(), new THREE.Vector3(0, 0, -1));
  const lit = createChivalryBlade({ sockets: { sword: socket }, root: world }, { trailParent: world, end: (v, reach) => v.set(0, 1.6, -reach) });
  for (const [at, kind] of [[C2, ELEMENTAL_SLASH], [C3, SPIN]]) {
    lit.set(at, { spell: 'fireball' }, at, { dt: FRAME }); world.updateMatrixWorld(true);
    const far = lit.steel.localToWorld(new THREE.Vector3(0, 1, 0)).distanceTo(eye);
    assert.ok(Math.abs(far - CHIVALRY_STRIKES[kind].reach) < 0.12, `${kind}: ${far.toFixed(2)} m`);
  }
  lit.dispose();
});

test('the steel heats for each strike and is steel again after: white as the stab goes, cooled before the slash is wound up', () => {
  assert.equal(chivalryLights(0).heat, 0);
  for (const at of [C1, C2, C3]) assert.ok(chivalryLights(at).heat > 0.95, `hot at ${at}`);
  assert.ok(chivalryLights(C1 + 0.25).heat < 0.75, 'cooling');
  assert.equal(chivalryLights(C1).stretch, 0, 'the stab draws it out all the way instead');
  assert.ok(chivalryLights(C2).stretch > 0.95 && chivalryLights(C3).stretch > 0.95);
  assert.equal(chivalryLights(CHIVALRY_CLIP_SEC).heat, 0);
  assert.equal(chivalryLights(C2, 1).heat, chivalryLights(C2, 1).stretch, 'let go after the stab: no more of it');
});
