import test from 'node:test';
import assert from 'node:assert/strict';
import { RUST, MACHINE_RUST, bladeSnapped, brokenOff, lackingFor, lackingIntegrity, machineLackingFor, machineLackingIntegrity, machineAttackScale, rustedBlade, rustedMachineDamage, rustMachine, balanceCapacity, cleanRust, guardCapacity, rust, rustCracks, rustedBlow, rustedCooldown, rustedSwing, rustedTurn, wornDown } from './rust.mjs';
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

test('it has no floor: every blow wears him further, by less and less, and never to nothing', () => {
  const k = knight(), of = () => [k.maxHealth, guardCapacity(k), balanceCapacity(k), rustedBlow(k), 1 / rustedCooldown(k), 1 / rustedSwing(k), 1 / rustedTurn(k)];
  let was = of(), lost = null;
  for (let i = 0; i < 14; i += 1) {
    rust(k, { taken: 12, paid: 12, part: 'slam' });
    const now = of(), cost = now.map((v, j) => was[j] - v);
    now.forEach((v, j) => { assert.ok(v > 0 && v < was[j], `blow ${i}, part ${j}: ${v} < ${was[j]}`); if (lost && i > 7) assert.ok(cost[j] < lost[j] + 1e-9, `blow ${i}, part ${j} costs less than the last`); });
    was = now; lost = cost;
  }
  assert.ok(k.maxHealth < 25 && guardCapacity(k) < 40, 'well under where it used to stop');
  assert.ok(rustedSwing(k) < 1.3 && rustedTurn(k) < 1.4, 'the sword and the turn, only a little');
  assert.equal(rustCracks(k), 3); assert.equal(lackingIntegrity(k), 1); assert.ok(lackingFor(k) > 3);
  assert.equal(wornDown(100, 20, 100, 0.35), 80);
});

test('button losses use the greatest integrity loss while crack scaling stays at 3.5', () => {
  for (const [loss, dash, technique, tip] of [[0.329,false,false,false], [0.33,true,false,false], [0.659,true,false,false], [0.66,true,true,false], [0.939,true,true,false], [0.94,true,true,true]]) {
    for (const rust of [{ worn: loss * 3.5 }, { health: loss * 75 }, { guard: loss * 90 }]) {
      assert.equal(brokenOff({ rust }, 'dash'), dash);
      assert.equal(brokenOff({ rust }, 'technique'), technique);
      assert.equal(brokenOff({ rust }, 'bladeTip'), tip);
      assert.equal(bladeSnapped({ rust }), tip);
    }
  }
});

test('Dash, Technique, and bladeTip each break once until a new life', () => {
  const k = knight(), broke = []; for (let i = 0; i < 6; i += 1) broke.push(rust(k, { paid: 20, taken: 5, part: 'slam' }).broke ?? null);
  assert.deepEqual(broke.filter(Boolean), ['dash', 'technique', 'bladeTip']);
  assert.equal(broke.indexOf('dash'), 1); assert.equal(broke.indexOf('technique'), 2); assert.equal(broke.indexOf('bladeTip'), 3);
  assert.ok(brokenOff(k, 'dash') && brokenOff(k, 'technique') && bladeSnapped(k) && !brokenOff(k, 'spell') && lackingIntegrity(k) === 1);
  const full = { from: 0.4, to: 2.35, steelTo: 2.35 };
  assert.equal(rustedBlade(k, full).to, RUST.bladeTipTo);
  assert.equal(rustedBlade(k, full).steelTo, RUST.bladeTipTo);
  cleanRust(k); assert.ok(!brokenOff(k, 'dash') && !bladeSnapped(k) && lackingIntegrity(k) === 0);
  assert.equal(rustedBlade(k, full), full);
});

test('a rusted balance breaks sooner, and rusted skills come back later', () => {
  const k = knight(); for (let i = 0; i < 6; i += 1) rust(k, { taken: 30, part: 'slam' });
  assert.equal(addStagger(k.stagger, 60, 1), true);
  recordUse(k, 'dash', 10, 2, false);
  assert.ok(Math.abs(k.dashReadyAt - (10 + 2 * rustedCooldown(k))) < 1e-9);
  cleanRust(k); recordUse(k, 'dash', 20, 2, false); assert.equal(k.dashReadyAt, 22);
});

test('siege machine rust cuts hull and component caps without ever hitting zero', () => {
  const m = { health: 650, maxHealth: 650, components: { Winch: { health: 150, maxHealth: 150 } } };
  const first = rustMachine(m, { taken: 45, part: 'slam', component: m.components.Winch, compKey: 'health' });
  assert.ok(first.healthLost > 0 && first.componentLost > 0);
  assert.equal(m.baseMaxHealth, 650);
  assert.ok(m.maxHealth < 650 && m.maxHealth >= 1);
  assert.ok(m.components.Winch.maxHealth < 150 && m.components.Winch.maxHealth >= 1);
  assert.ok(m.components.Winch.health <= m.components.Winch.maxHealth);
  for (let i = 0; i < 40; i += 1) {
    rustMachine(m, { taken: 90, part: 'slam', component: m.components.Winch, compKey: 'health' });
  }
  assert.ok(m.maxHealth >= 1 && m.components.Winch.maxHealth >= 1);
  assert.equal(machineLackingIntegrity(m), 1);
  assert.ok(machineLackingFor(m) > 1);
});

test('machine weapon rust scales smoothly across melee, winch ballista, and resistant repeater', () => {
  const whole = {};
  assert.equal(rustedMachineDamage(whole, 18, 'winch'), 18);
  assert.equal(rustedMachineDamage(whole, 4, 'repeater', { min: 2 }), 4);

  // At full wear (lack = 1): melee -35%, winch -32%, repeater -18%
  const full = { maxHealth: 650, baseMaxHealth: 650, rust: { health: 0, worn: MACHINE_RUST.fullCracks, componentShare: 0 } };
  assert.ok(Math.abs(machineAttackScale(full, 'melee') - 0.65) < 1e-9);
  assert.ok(Math.abs(machineAttackScale(full, 'winch') - 0.68) < 1e-9);
  assert.ok(Math.abs(machineAttackScale(full, 'repeater') - 0.82) < 1e-9);

  assert.equal(rustedMachineDamage(full, 18, 'winch'), 12);
  assert.equal(rustedMachineDamage(full, 12, 'winch'), 8);
  assert.equal(rustedMachineDamage(full, 85, 'winch'), 58);
  // Fight & Flight repeater resists rust at full wear (4*0.82=3.28->3, 2*0.82=1.64->2)
  assert.equal(rustedMachineDamage(full, 4, 'repeater', { min: 2 }), 3);
  assert.equal(rustedMachineDamage(full, 2, 'repeater', { min: 1 }), 2);

  // Even heavily worn past fullCracks, repeater stays >= min and winch stays >= 1
  const heavy = { maxHealth: 650, baseMaxHealth: 650, rust: { health: 0, worn: MACHINE_RUST.fullCracks * 6, componentShare: 0 } };
  assert.equal(rustedMachineDamage(heavy, 4, 'repeater', { min: 2 }), 2);
  assert.equal(rustedMachineDamage(heavy, 2, 'repeater', { min: 1 }), 1);
  assert.ok(rustedMachineDamage(heavy, 85, 'winch') >= 1 && rustedMachineDamage(heavy, 85, 'winch') < 58);
});
