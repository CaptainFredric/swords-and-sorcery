import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SiegePoseMotion } from './siegePoseMotion.mjs';
import { DragOonRenderer } from './DragOonRenderer.mjs';
import { FightFlightRenderer } from './FightFlightRenderer.mjs';

test('SiegePoseMotion absorbs local 30 Hz timer jitter without freeze frames or jumps at 60 Hz', () => {
  const motion = new SiegePoseMotion();
  const packets = [];
  let delivery = 0;
  for (let i = 0; i < 90; i++) {
    // Realistic browser setInterval jitter around 33.33ms
    const jitter = [0.002, 0.011, -0.004, 0.014, 0.001][i % 5];
    delivery = Math.max(i / 30 + jitter, delivery + 0.005);
    packets.push({
      delivery,
      time: 1 + i / 30,
      pose: {
        id: 'drag-1',
        x: 0,
        y: (i / 30) * 1.2,
        z: -(i / 30) * 6.0,
        heading: 3.12 - (i * 0.02),
        chassisPitch: 0.05,
        chassisRoll: 0.02,
      },
    });
  }

  let latest = null;
  let prevZ = null;
  let freezes = 0;
  let maxStep = 0;
  for (let t = 0; t < 2.7; t += 1 / 60) {
    while (packets[0]?.delivery <= t) {
      latest = packets.shift();
      motion.push(latest.pose, latest.time, 0);
    }
    if (!latest) continue;
    const now = latest.time + (t - latest.delivery);
    const { pose } = motion.sample(now, { local: true, frozen: false, dt: 1 / 60 });
    if (prevZ != null) {
      const step = prevZ - pose.z;
      assert.ok(step >= -1e-8, `carriage pulled backward (${step})`);
      if (t > 0.1 && step < 1e-4) freezes += 1;
      maxStep = Math.max(maxStep, step);
    }
    prevZ = pose.z;
  }
  assert.equal(freezes, 0, 'no 30 Hz stall frames should occur under timer jitter');
  assert.ok(maxStep < (6.0 / 60) * 1.22, `step size stayed bounded: ${maxStep}`);
});

test('SiegePoseMotion wraps angles cleanly across +/-pi and resets on teleport', () => {
  const motion = new SiegePoseMotion();
  motion.push({ id: 'm1', x: 0, y: 0, z: 0, heading: 3.12, pitch: -3.10 }, 1.0);
  motion.push({ id: 'm1', x: 1, y: 2, z: -3, heading: -3.12, pitch: 3.10 }, 1.04);
  const { pose } = motion.sample(1.02 + 1 / 30, { local: true, angleFields: ['heading', 'pitch'] });
  assert.ok(pose.x > 0.2 && pose.x < 0.8);
  assert.ok(pose.y > 0.4 && pose.y < 1.6);
  assert.ok(Math.abs(pose.heading) > 3.1, `wrapped heading stayed near pi, got ${pose.heading}`);
  assert.ok(Math.abs(pose.pitch) > 3.05, `wrapped pitch stayed near pi, got ${pose.pitch}`);

  // Teleport (>4m) clears stale interpolation immediately
  motion.push({ id: 'm1', x: 25, y: 0, z: 0, heading: 0, pitch: 0 }, 2.0);
  const snapped = motion.sample(2.0, { local: true });
  assert.equal(snapped.pose.x, 25);
});

test('DragOonRenderer and FightFlightRenderer interpolate mesh positions between 30 Hz snapshots', () => {
  const scene = new THREE.Scene();
  const drag = new DragOonRenderer(scene);
  drag.update(1.0, { id: 'd1', x: 0, y: 0, z: 0, heading: 0, cannonYaw: 0, cannonPitch: 0, wheelRolls: [0] }, 1 / 60, { snapshotTime: 1.0, local: true });
  drag.update(1.07, { id: 'd1', x: 0, y: 0, z: -0.4, heading: 0.1, cannonYaw: 0, cannonPitch: 0, wheelRolls: [0.6] }, 1 / 60, { snapshotTime: 1.0 + 1 / 30, local: true });
  assert.ok(drag.root.position.z < -0.1 && drag.root.position.z > -0.39, `DRAG-OON interpolated cleanly: z=${drag.root.position.z}`);
  assert.ok(drag.presentationData.z === drag.root.position.z);
  drag.dispose();

  const flight = new FightFlightRenderer(scene);
  flight.update(1.0, { id: 'f1', position: { x: 0, y: 2, z: 0 }, x: 0, y: 2, z: 0, heading: 0, runPitch: 0, crossbowYaw: 0, crossbowPitch: 0 }, [], 1.0, [], null, null, { local: true, dt: 1 / 60 });
  flight.update(1.07, { id: 'f1', position: { x: 0.5, y: 2.3, z: -0.5 }, x: 0.5, y: 2.3, z: -0.5, heading: 0.2, runPitch: 0.1, crossbowYaw: 0.1, crossbowPitch: 0 }, [], 1.0 + 1 / 30, [], null, null, { local: true, dt: 1 / 60 });
  assert.ok(flight.group.position.x > 0.1 && flight.group.position.x < 0.45, `Flight interpolated cleanly: x=${flight.group.position.x}`);
  assert.equal(flight.presentationData.x, flight.group.position.x);
  flight.dispose();
});
