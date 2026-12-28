import test from 'node:test';
import assert from 'node:assert/strict';
import { machineGaugeView, machineGaugeNumber } from './machineGaugeView.mjs';

const ram = () => ({ id: 'ram-1', health: 1400, maxHealth: 1400, pressure: 72,
  ramElevPitch: Math.PI / 6, fistMounted: true, components: { Fist: { health: 500, maxHealth: 500 } } });
const operator = { id: 'pilot', alive: true, operatingRamId: 'ram-1' };
const view = b => machineGaugeView(operator, { soFistication: b });

test('ram gauge derives numerical fills, pressure and pitch from snapshot', () => {
  const b = ram();
  assert.deepEqual([view(b).health, view(b).maxHealth, view(b).percent], [1400, 1400, 100]);
  assert.deepEqual(view(b).pressure, { value: 72, max: 100, percent: 72 });
  assert.equal(Math.round(view(b).pitch), 30);
  b.health = 350; b.components.Fist.health = 175; b.pressure = 16;
  assert.equal(view(b).percent, 25);
  assert.equal(view(b).component.percent, 35);
  assert.equal(view(b).component.state, 'attached');
  assert.equal(view(b).pressure.percent, 16);
  assert.equal(machineGaugeNumber(30.01), '31');
});

test('fist launch, ground recovery, return and destruction never magically restore health', () => {
  const b = ram();
  b.components.Fist.health = 127;
  b.fistMounted = false;
  b.detachedFist = { state: 'flying' };
  assert.equal(view(b).component.state, 'detached');
  assert.equal(view(b).context, 'FIST IN FLIGHT');
  b.detachedFist.state = 'resting';
  assert.match(view(b).context, /COLLECT/);
  b.detachedFist.state = 'recovering';
  assert.match(view(b).context, /RECOVERING/);
  b.detachedFist.state = 'abyss';
  assert.match(view(b).context, /RETURN HOME/);
  b.detachedFist = null; b.fistMounted = true;
  assert.equal(view(b).component.state, 'attached');
  assert.equal(view(b).component.health, 127);
  b.components.Fist.health = 0; b.fistMounted = false;
  assert.equal(view(b).component.state, 'destroyed');
  assert.match(view(b).context, /DESTROYED/);
});

test('machine gauge is scoped to the mounted machine and its real cap', () => {
  const b = ram();
  assert.equal(machineGaugeView({ ...operator, operatingRamId: 'other' }, { soFistication: b }), null);
  assert.equal(machineGaugeView({ ...operator, alive: false }, { soFistication: b }), null);
  b.health = 0;
  assert.equal(view(b), null);
  const ballista = { id: 'bb', health: 317, maxHealth: 650, mode: 'MOBILE' };
  const bv = machineGaugeView({ alive: true, operatingBallistaId: 'bb' }, { bibyeBallista: ballista });
  assert.equal(bv.title, 'BI-BYE-LLISTA');
  assert.equal(bv.health, 317);
  assert.equal(bv.component, null);
  const flight = { id: 'ff', health: 180, maxHealth: 250, rotorHP: 44, maxRotorHP: 120 };
  const fv = machineGaugeView({ alive: true, operatingFightFlightId: 'ff' }, { fightFlight: flight });
  assert.equal(fv.component.maxHealth, 120);
  assert.equal(fv.component.percent, 44 / 120 * 100);
  flight.rotorHP = 0;
  assert.equal(machineGaugeView({ alive: true, operatingFightFlightId: 'ff' }, { fightFlight: flight }).context, 'ROTOR DESTROYED');
});

test('flight side arches expose separate 100HP brace values, live steel and destruction',()=>{
 const p={alive:true,operatingFightFlightId:'ff'};
 const m={id:'ff',health:270,maxHealth:300,rotorHP:65,
   braceLHP:20,braceRHP:100,
   componentSteel:{braceL:{calledAt:2,fullUntil:7,struck:false},
     braceR:{calledAt:-30,fullUntil:-25,struck:true}}};
 let g=machineGaugeView(p,{fightFlight:m},3);
 assert.deepEqual([g.braces.left.health,g.braces.left.maxHealth,g.braces.left.percent],[20,100,20]);
 assert.deepEqual([g.braces.right.health,g.braces.right.maxHealth,g.braces.right.percent],[100,100,100]);
 assert.equal(g.braces.left.steel,1);assert.equal(g.braces.right.steel,0);
 assert.equal(g.component.label,'ROTOR','the rotor keeps its own integrity indicator');
 m.braceLHP=0;
 g=machineGaugeView(p,{fightFlight:m},8);
 assert.equal(g.braces.left.state,'destroyed');
 assert.equal(g.braces.left.percent,0);
 assert.equal(g.braces.right.state,'attached','one arch never borrows health from the other');
 assert.equal(g.braces.right.health,100);
});


test('ballista has actual independent HP indicators for all six wheels and four outriggers',()=>{
 const components=Object.fromEntries(
  [...['FL','FR','ML','MR','RL','RR'].map(id=>'Wheel_'+id),
   ...['FL','FR','RL','RR'].map(id=>'Stabilizer_'+id)]
   .map(id=>[id,{health:id==='Wheel_RL'?20:id==='Stabilizer_FR'?0:
     id.startsWith('Wheel')?120:150,maxHealth:id.startsWith('Wheel')?120:150}]));
 const b={id:'bb',health:317,maxHealth:650,mode:'MOBILE',components};
 const g=machineGaugeView({alive:true,operatingBallistaId:'bb'}, {bibyeBallista:b});
 assert.equal(g.component,null,'do not replace primary hull health with a component');
 assert.deepEqual(g.parts.wheels.map(p=>p.id),
  ['Wheel_FL','Wheel_FR','Wheel_ML','Wheel_MR','Wheel_RL','Wheel_RR']);
 assert.deepEqual(g.parts.stabilizers.map(p=>p.id),
  ['Stabilizer_FL','Stabilizer_FR','Stabilizer_RL','Stabilizer_RR']);
 const rear=g.parts.wheels.find(p=>p.id==='Wheel_RL');
 assert.equal(rear.health,20);assert.equal(rear.maxHealth,120);
 assert.equal(rear.state,'critical');
 const rig=g.parts.stabilizers.find(p=>p.id==='Stabilizer_FR');
 assert.equal(rig.health,0);assert.equal(rig.percent,0);assert.equal(rig.state,'destroyed');
 assert.equal(g.parts.stabilizers.find(p=>p.id==='Stabilizer_RL').percent,100);
 components.Wheel_RL.health=0;
 const newer=machineGaugeView({alive:true,operatingBallistaId:'bb'}, {bibyeBallista:b});
 assert.equal(newer.parts.wheels.find(p=>p.id==='Wheel_RL').state,'destroyed');
 assert.equal(g.parts.wheels.find(p=>p.id==='Wheel_RL').health,20,
  'old presentation snapshot remains independent and cannot heal/break other wheels');
});

test('machine gauge surfaces Sunder corrosion, missing max HP tail, and scaled attack percent', () => {
  const b = { id: 'bb', health: 300, maxHealth: 520, baseMaxHealth: 650, mode: 'MOBILE', rust: { health: 130, worn: 3.5, componentShare: 0 } };
  const g = machineGaugeView({ alive: true, operatingBallistaId: 'bb' }, { bibyeBallista: b });
  assert.equal(g.corroded, true);
  assert.equal(g.baseMaxHealth, 650);
  assert.ok(Math.abs(g.corrodedPct - 20) < 0.01);
  assert.ok(Math.abs(g.barPercent - (300 / 650) * 100) < 0.01);
  assert.equal(g.attackPct, 68);
  assert.equal(g.context, 'CORRODED · 68% DMG');

  // Fight & Flight repeater stays more resistant at full wear
  const f = { id: 'ff', health: 200, maxHealth: 225, baseMaxHealth: 250, rotorHP: 90, rust: { health: 25, worn: 3.5, componentShare: 0 } };
  const fg = machineGaugeView({ alive: true, operatingFightFlightId: 'ff' }, { fightFlight: f });
  assert.equal(fg.corroded, true);
  assert.equal(fg.attackPct, 82);
  assert.equal(fg.context, 'CORRODED · 82% DMG');

  // Whole machine shows no corrosion strip or label
  const whole = { id: 'bb2', health: 650, maxHealth: 650, mode: 'MOBILE' };
  const wg = machineGaugeView({ alive: true, operatingBallistaId: 'bb2' }, { bibyeBallista: whole });
  assert.equal(wg.corroded, false);
  assert.equal(wg.corrodedPct, 0);
  assert.equal(wg.context, '');
});
