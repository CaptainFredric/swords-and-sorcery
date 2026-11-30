import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sampleExhaustSurfaceContact, interpolateScorchPoints } from './dragOonScorch.mjs';
import { DragOonFieldEffects } from './DragOonFieldEffects.mjs';
import { getWorld } from '../../shared/worlds/registry.mjs';

const TEST_WORLD = {
  floors: [
    { center: [0, -0.5, 0], size: [60, 1, 60], y: 0, material: 'grass' },
    { center: [0, 3.8, -10], size: [8, 0.4, 8], y: 4.0, material: 'timber' },
  ],
  ramps: [
    { minX: 8, maxX: 16, minZ: -4, maxZ: 4, axis: 'x', startY: 0, endY: 4, material: 'stone' },
  ],
  solids: [
    { center: [0, 2.0, -22], size: [6, 4, 2] },
    { center: [-10, 4.5, 0], size: [4, 0.5, 4] },
  ],
};

test('sampleExhaustSurfaceContact resolves terrain materials and stops at roofs/bridges/walls', () => {
  const grassHit = sampleExhaustSurfaceContact({ x: 0, y: 3, z: 0 }, { x: 0, y: -1, z: 0 }, 8, TEST_WORLD);
  assert.ok(grassHit);
  assert.equal(grassHit.material, 'grass');
  assert.ok(Math.abs(grassHit.point.y) < 0.05);

  // Elevated bridge deck shields floor underneath
  const bridgeHit = sampleExhaustSurfaceContact({ x: 0, y: 7, z: -10 }, { x: 0, y: -1, z: 0 }, 12, TEST_WORLD);
  assert.ok(bridgeHit);
  assert.equal(bridgeHit.material, 'timber');
  assert.ok(Math.abs(bridgeHit.point.y - 4.0) < 0.08, `expected bridge deck y=4.0, got ${bridgeHit.point.y}`);

  // Solid roof overhang shields ground below
  const roofHit = sampleExhaustSurfaceContact({ x: -10, y: 7, z: 0 }, { x: 0, y: -1, z: 0 }, 12, TEST_WORLD);
  assert.ok(roofHit);
  assert.equal(roofHit.kind, 'roof');
  assert.ok(roofHit.point.y >= 4.5, `expected roof obstruction >= 4.5, got ${roofHit.point.y}`);

  // Vertical castle wall stops lateral exhaust and returns facing normal
  const wallHit = sampleExhaustSurfaceContact({ x: 0, y: 2, z: -17 }, { x: 0, y: 0, z: -1 }, 10, TEST_WORLD);
  assert.ok(wallHit);
  assert.equal(wallHit.kind, 'wall');
  assert.ok(wallHit.normal.z > 0.9, `expected wall normal +Z facing nozzle, got ${wallHit.normal.z}`);
});

test('interpolateScorchPoints produces continuous trail segments without bridging large chasms', () => {
  const c0 = { point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, material: 'stone', kind: 'floor' };
  const c1 = { point: { x: 0, y: 0, z: -2.2 }, normal: { x: 0, y: 1, z: 0 }, material: 'stone', kind: 'floor' };
  const segs = interpolateScorchPoints(c0, c1, TEST_WORLD, { spacing: 0.45, maxSteps: 8 });
  assert.ok(segs.length >= 4 && segs.length <= 6, `expected ~5 continuous steps across 2.2m, got ${segs.length}`);
  assert.ok(Math.abs(segs[segs.length - 1].point.z - (-2.2)) < 0.05);

  // Chasm / teleport discontinuity emits only clean fresh contact instead of stretching
  const far = { point: { x: 0, y: 0, z: -14 }, normal: { x: 0, y: 1, z: 0 }, material: 'grass', kind: 'floor' };
  const jump = interpolateScorchPoints(c1, far, TEST_WORLD);
  assert.equal(jump.length, 1);
});

test('exhaust finds narrow platforms within range and stops a trail at a change of surface', () => {
  const deck = { center: [0.5, 1.9, 0], size: [0.18, 0.2, 1], y: 2, material: 'timber' };
  const world = { ...TEST_WORLD, floors: [TEST_WORLD.floors[0], deck] };
  const from = { x: 0, y: 2.5, z: 0 };
  const diagonal = { x: 1, y: -1, z: 0 };
  assert.equal(sampleExhaustSurfaceContact(from, diagonal, 0.65, world), null);
  const upper = sampleExhaustSurfaceContact(from, diagonal, 8, world);
  assert.equal(upper.material, 'timber');
  assert.deepEqual(upper.point, { x: 0.5, y: 2, z: 0 });
  const lower = sampleExhaustSurfaceContact({ x: 0, y: 2.5, z: 0 }, { x: 0, y: -1, z: 0 }, 8, world);
  assert.deepEqual(interpolateScorchPoints(upper, lower, world).map(s => s.point), [lower.point]);
});

test('DragOonFieldEffects emits continuous GPU-instanced scorch trails during moving Flight Like Hell without runtime errors', () => {
  const prevDoc = globalThis.document;
  const noopCtx = new Proxy({}, {
    get: () => () => ({ addColorStop() {} }),
  });
  globalThis.document = {
    createElement: () => ({ width: 64, height: 64, getContext: () => noopCtx }),
  };
  try {
    const scene = new THREE.Scene();
    const fx = new DragOonFieldEffects(scene);
    const world = getWorld('castleward');
    const m = {
      id: 'dg-scorch-live',
      kind: 'dragoon',
      x: 0,
      y: 2.2,
      z: 0,
      heading: 0,
      cannonYaw: 0,
      cannonPitch: -Math.PI / 2,
      health: 2200,
      grounded: false,
      flightLikeHell: { active: true },
      infusions: { tiers: {} },
    };
    let now = 10.0;
    for (let i = 0; i < 12; i++) {
      now += 0.06;
      m.z -= 0.75;
      fx.update({ machines: [m], events: [] }, now, 0.06, null, world);
    }
    assert.ok(fx.scorchDecalPool.items.length >= 6, `expected continuous scorch stamps, got ${fx.scorchDecalPool.items.length}`);
    assert.equal(fx.scorchDecalPool.mesh.count, fx.scorchDecalPool.items.length);
    assert.equal(fx.scorchDecalPool.mesh.visible, true);
    const oldCount = fx.scorchDecalPool.mesh.count;
    for (let i = 0; i < 12; i++) {
      now += 0.06;
      fx.update({ machines: [m], events: [] }, now, 0.06, null, world);
    }
    assert.equal(fx.scorchDecalPool.mesh.count, oldCount, 'hovering should char the retained marks without layering');
    m.y = 30;
    now += 0.06;
    fx.update({ machines: [m], events: [] }, now, 0.06, null, world);
    assert.equal(fx.scorchDecalPool.mesh.count, oldCount, 'exhaust beyond reach should leave existing marks alone');
    fx.dispose();
  } finally {
    globalThis.document = prevDoc;
  }
});
