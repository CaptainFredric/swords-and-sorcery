import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// The whole meadow built, as the page builds it: a world that throws half-way is drawn as an empty sky, and says nothing.
test('Greener Pastures builds whole: its farmyard, its office, and every board with its words on it', async (t) => {
  const context = new Proxy({}, { get: (own, key) => (key in own ? own[key] : () => {}), set: (own, key, value) => { own[key] = value; return true; } });
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context, width: 0, height: 0, style: {} }) };
  t.after(() => { globalThis.document = before; });
  const { GreenerPasturesRenderer } = await import('./GreenerPasturesRenderer.mjs');
  const { GREENER_SIGNS } = await import('./greenerSigns.mjs');
  const { GREENER_PASTURES, GREENER_ROUTE } = await import('../../shared/worlds/greenerPastures.mjs');
  const world = new GreenerPasturesRenderer(new THREE.Scene());
  const words = world.posters.map((board) => board.userData.text);
  for (const text of ['TATTLE ON YOU', "IT'S OKAY TO HAVE FEELINGS", ...Object.values(GREENER_SIGNS).map((sign) => sign.text)]) {
    assert.equal(words.filter((said) => said === text).length, 1, text);
  }
  assert.equal(words.length, Object.keys(GREENER_SIGNS).length + 2);

  const at = (id) => world.posters.find((board) => board.name === `greener-pastures-${id}`).position;
  const { finalStand, entrance } = GREENER_ROUTE;
  // a player running up looks down -z: their left is -x
  assert.ok(at('dependent').x < entrance.x && Math.abs(at('dependent').x - entrance.x) < 4.5, 'DEPENDENT? is just left of the door');
  assert.ok(at('walkIn').x > entrance.x && Math.abs(at('walkIn').x - entrance.x) < 4.5, 'WALK IN just right of it');
  for (const id of ['challenged', 'tell']) assert.ok(at(id).z > finalStand.z + 25 && Math.abs(at(id).x - 34) < 13, `${id} is passed on the way in`);
  const bin = GREENER_PASTURES.solids.find((solid) => solid.id === 'complaint-bin');
  assert.ok(at('thickSkins').x === bin.center[0] && at('thickSkins').y > bin.center[1] + bin.size[1] / 2, 'its arrow points down at the bin');

  // every farmyard roof has something drawn at the height it is stood on
  const position = world.group.children.filter((mesh) => mesh.isMesh).map((mesh) => mesh.geometry.attributes.position);
  for (const pad of GREENER_ROUTE.steading.pads) {
    const drawn = position.some(({ array }) => { for (let i = 0; i < array.length; i += 3) {
      if (array[i] >= pad.minX - 0.4 && array[i] <= pad.maxX + 0.4 && array[i + 2] >= pad.minZ - 0.4 && array[i + 2] <= pad.maxZ + 0.4 && Math.abs(array[i + 1] - pad.y) < 0.12) return true;
    } return false; });
    assert.ok(drawn, `${pad.id}: something is drawn at ${pad.y} m`);
  }

  // both broken-bridge gag signs are mounted cleanly outside the central jump lane
  assert.ok(world.bridgeGagSigns?.waterUnderBridge, 'waterUnderBridge gag sign exists');
  assert.ok(world.bridgeGagSigns?.getOverIt, 'getOverIt gag sign exists');
  assert.ok(world.bridgeGagSigns.waterUnderBridge.position.x < 29, 'waterUnderBridge stays left of the jump lane');
  assert.ok(world.bridgeGagSigns.getOverIt.position.x > 35, 'getOverIt stays right of the jump lane');
  assert.equal(world.group.getObjectByName('greener-pastures-waterUnderBridge')?.userData?.text, 'WATER UNDER THE BRIDGE?');
  assert.equal(world.group.getObjectByName('greener-pastures-getOverIt')?.userData?.text, 'GET OVER IT!');
});
