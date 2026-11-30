import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleExhaustSurfaceContact, interpolateScorchPoints } from './dragOonScorch.mjs';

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
