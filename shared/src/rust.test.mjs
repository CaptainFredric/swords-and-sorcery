import test from 'node:test';
import assert from 'node:assert/strict';
import { RUST, brokenOff, lackingIntegrity, balanceCapacity, cleanRust, guardCapacity, rust, rustCracks, rustedCooldown } from './rust.mjs';
import { STAGGER, addStagger, freshStagger } from './stagger.mjs';
import { recordUse } from './practiceRecast.mjs';

const knight = () => ({ alive: true, health: 100, maxHealth: 100, guardStamina: 100, stagger: freshStagger() });

test('a blow on the body takes as much from the most he can have as it took from what he had', () => {
  const k = knight(); k.health -= 34;
  const lost = rust(k, { taken: 34, part: 'slam' });
  assert.equal(lost.health, 34); assert.equal(k.maxHealth, 66); assert.equal(k.health, 66);
  assert.ok(guardCapacity(k) < 100 && k.guardStamina === guardCapacity(k));
  assert.ok(balanceCapacity(k) < STAGGER.max && k.stagger.max === balanceCapacity(k));
});

test('caught on the guard, it is the guard that rusts, and no health is lost for good', () => {
  const k = knight(); rust(k, { paid: 44, part: 'caught' });
  assert.equal(k.maxHealth, 100); assert.ok(guardCapacity(k) < 85);
});

test('however often he is struck, every part keeps its floor', () => {
  const k = knight(); for (let i = 0; i < 30; i += 1) { k.health = 40; rust(k, { taken: 34, paid: 44, part: 'slam' }); }
  assert.equal(k.maxHealth, 100 * RUST.healthFloor);
  assert.equal(guardCapacity(k), 100 * RUST.guard.floor);
  assert.equal(balanceCapacity(k), STAGGER.max * RUST.balance.floor);
  assert.equal(rustCracks(k), 3);
  assert.ok(rustedCooldown(k) < 1.5);
});

test('struck too often and still standing, the Dash button breaks off, once, until a new life', () => {
  const k = knight(), broke = []; for (let i = 0; i < 6; i += 1) broke.push(rust(k, { paid: 20, taken: 5, part: 'slam' }).broke ?? null);
  assert.deepEqual(broke.filter(Boolean), ['dash']); assert.equal(broke.indexOf('dash'), 3);
  assert.ok(brokenOff(k, 'dash') && !brokenOff(k, 'spell') && lackingIntegrity(k) === 1);
  cleanRust(k); assert.ok(!brokenOff(k, 'dash') && lackingIntegrity(k) === 0);
});

test('a rusted balance breaks sooner, and rusted skills come back later', () => {
  const k = knight(); for (let i = 0; i < 6; i += 1) rust(k, { taken: 30, part: 'slam' });
  assert.equal(addStagger(k.stagger, 60, 1), true);
  recordUse(k, 'dash', 10, 2, false);
  assert.ok(Math.abs(k.dashReadyAt - (10 + 2 * rustedCooldown(k))) < 1e-9);
  cleanRust(k); recordUse(k, 'dash', 20, 2, false); assert.equal(k.dashReadyAt, 22);
});
