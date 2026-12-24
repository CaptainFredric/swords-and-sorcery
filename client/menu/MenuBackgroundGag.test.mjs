import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MenuBackgroundGag } from './MenuBackgroundGag.mjs';

const STEP = 1 / 30;
function staged(kind) {
  const gag = new MenuBackgroundGag(new THREE.Scene(), { random: () => 0.5 });
  gag.assetsReady = true;
  gag.trigger(kind);
  return gag;
}

test('the harpoon comes in point first on a cord that can be seen, takes the fallen knight by the middle, and hauls him off', () => {
  const gag = staged('yank');
  const tip = new THREE.Box3().setFromBufferAttribute(gag.harpoonHead.geometry.attributes.position);
  const p = gag.harpoonHead.geometry.attributes.position;
  const wide = Math.max(...Array.from({ length: p.count }, (_, i) => (Math.abs(p.getX(i) - tip.max.x) < 1e-3 ? Math.hypot(p.getY(i), p.getZ(i)) : 0)));
  assert.ok(wide < 1e-3, 'its point is at the end it flies toward (+x)');
  let hooked = false;
  for (let t = 0; t < 8 && gag.active; t += STEP) {
    gag.update(STEP);
    if (!gag.rope.visible) continue;
    gag.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gag.rope);
    assert.ok(Math.abs(box.max.x - gag.harpoonHead.position.x) < 0.1, 'the cord reaches the harpoon');
    assert.ok(Math.abs(box.min.x + 13.5) < 0.1 || gag.harpoonHead.position.x < -13.5, 'from off the right of the screen');
    if (gag.run?.hookedAt != null) {
      hooked = true;
      const into = gag.runnerHolder.position.x - gag.harpoonHead.position.x;
      assert.ok(into > 0.6 && into < 1.4, `in his body, not at his boots (${into.toFixed(2)})`);
    }
  }
  assert.ok(hooked);
  assert.equal(gag.active, false, 'and it is over');
  gag.dispose();
});
