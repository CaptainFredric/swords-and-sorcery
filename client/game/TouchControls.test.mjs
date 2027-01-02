import { ICONS } from '../ui/icons.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TouchControls } from './TouchControls.mjs';
import { InputController } from './InputController.mjs';
import { planOneHitTeleport } from '../../shared/src/oneHitTrajectory.mjs';
import { LocalHost } from '../network/LocalHost.mjs';
import { TutorialSession } from '../tutorial/TutorialSession.mjs';
import { onMill } from '../../shared/worlds/greenerOpening.mjs';

// DOM event plumbing only. Gesture and controller code are the production implementations.
class Node extends EventTarget {
  constructor() {
    super(); this.children = []; this.dataset = {}; this.hidden = false; this.clientWidth = 800; this.clientHeight = 600;
    const classes = new Set();
    this.classList = {
      add(...c) { c.forEach((x) => classes.add(x)); },
      remove(...c) { c.forEach((x) => classes.delete(x)); },
      toggle(c, force) {
        const on = force !== undefined ? Boolean(force) : !classes.has(c);
        if (on) classes.add(c); else classes.delete(c);
        return on;
      },
      contains(c) { return classes.has(c); },
    };
    this.style = { setProperty() {}, removeProperty() {} }; this.nodes = new Map();
  }
  append(node) { this.children.push(node); }
  setAttribute(k, v) { this.attributes ??= new Map(); this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes?.get(k) ?? null; }
  replaceWith() {}
  remove() {}
  querySelector(selector) {
    if (!this.nodes.has(selector)) {
      const node = new Node();
      const action = selector.match(/data-action="(\w+)"/)?.[1];
      if (action) {
        node.dataset.action = action;
        // Match actual DOM closest(): an ordinary button is not the flight rail.
        node.closest = selector => selector === '[data-action]' ? node : null;
      }
      this.nodes.set(selector, node);
    }
    return this.nodes.get(selector);
  }
}
function setup(local, { orientation } = {}) {
  const doc = new EventTarget();
  doc.createElement = () => new Node();
  doc.querySelector = () => null;
  doc.createRange = () => ({ createContextualFragment: () => new Node() });
  globalThis.document = doc;
  globalThis.window = new EventTarget();
  if (orientation) window.matchMedia = () => orientation;
  const element = new Node();
  const calls = [];
  const socket = Object.fromEntries(['cast', 'castPreparedSpell', 'selectPreparedSpell', 'guard', 'attack', 'dash'].map((id) => [id, (...args) => calls.push([id, ...args])]));
  const input = new InputController(element, socket);
  input.enabled = true;
  const controls = new TouchControls(new Node(), input);
  controls.active = true;
  controls.update(local, 10);
  const send = (type, x = 600, y = 300, { action = 'spell', pointerId = 1, target = controls.buttons[action], pointerType = 'touch', button = 0, ...rest } = {}) => {
    const event = new Event(type);
    for (const [key, value] of Object.entries({ pointerId, pointerType, button, clientX: x, clientY: y, target, ...rest })) Object.defineProperty(event, key, { value });
    controls.layer.dispatchEvent(event);
  };
  return { input, controls, calls, send };
}
function flightRailTarget(controls) {
  controls.flightRail.offsetWidth = 44;
  controls.flightRail.offsetHeight = 140;
  controls.flightRail.getBoundingClientRect = () => ({ left: 100, top: 100, width: 44, height: 140 });
  return { closest: selector => selector === '.touch-flight-rail' ? controls.flightRail : null };
}
const local = { alive: true, spell: 'fireball', preparedSpells: ['fireball', 'frostfire', 'gale'],
  ultimateState: { id: 'chivalry', phase: 'active', until: 19 }, chivalryProjectileReadyAt: 0 };

test('siege controls appear only in real interaction range or while mounted and clear on death', () => {
  const p = { alive: true, spell: 'fireball', position: { x: 0, y: 0, z: 3.1 } };
  const { controls, input, send } = setup(p);
  const b = { id: 'siege', x: 0, y: 0, z: 0, health:650,
    interactRadius:3.2, position: { x: 0, y:0, z: 0 }, mode: 'MOBILE' };
  controls.update(p, 10, { snapshot: { bibyeBallista: b } });
  assert.equal(controls.buttons.interact.hidden, false);
  assert.equal(controls.buttons.deploy.hidden, true);
  controls.update({ ...p, operatingBallistaId: 'siege' }, 10, { snapshot: { bibyeBallista: b } });
  assert.equal(controls.buttons.siegeView.hidden, false);
  assert.equal(controls.buttons.deploy.hidden, false);
  const actions = [];
  input.onAction = (...args) => actions.push(args);
  send('pointerdown', 600, 300, { action: 'siegeView' });
  assert.deepEqual(actions, []);
  send('pointerup', 600, 300, { action: 'siegeView' });
  assert.deepEqual(actions, [['siegeView', true]]);
  controls.update({ ...p, alive: false }, 10, { snapshot: { bibyeBallista: b } });
  assert.equal(controls.buttons.interact.hidden, true);
  assert.equal(controls.buttons.siegeView.hidden, true);
});

test('a mobile Mount tap at the real 3.2m Fight-and-Flight radius names the intended machine',()=>{
  const pilot={alive:true,spell:'fireball',position:{x:3.1,y:0,z:0}};
  const {input,controls,send}=setup(pilot);
  const machine={id:'flight',x:0,y:0,z:0,health:250,rotorHP:100,grounded:true};
  const sent=[];input.socket.send=message=>sent.push(message);
  controls.update(pilot,10,{snapshot:{fightFlight:machine}});
  assert.equal(controls.buttons.interact.hidden,false,
    '3.1m is inside the authoritative range even though old touch UI used 2.5m');
  assert.match(controls.buttons.interact.getAttribute('aria-label'),/Fight-and-Flight/);
  send('pointerdown',600,300,{action:'interact',pointerId:222});
  send('pointerup',600,300,{action:'interact',pointerId:222});
  assert.equal(controls.buttons.interact.dataset.mountTarget,'fight-and-flight');
  assert.deepEqual(sent,[{type:'siegeOperate',machine:'fight-and-flight'}],
    'the mobile Mount button sends exactly one server-validated, targeted boarding request');
  controls.update({...pilot,position:{x:1,y:12,z:0}},10,{snapshot:{fightFlight:machine}});
  assert.equal(controls.buttons.interact.hidden,true,
    'standing on a 12m-high bridge above the same machine is not boarding range');
  controls.update({...pilot,position:{x:1,y:0,z:0}},10,{snapshot:{fightFlight:machine}});
  assert.equal(controls.buttons.interact.hidden,false);
});

test('mobile Mount reach applies the same elevation rule to ballista and ram',()=>{
  const pilot={alive:true,spell:'fireball',position:{x:1,y:12,z:0}};
  const {controls}=setup(pilot);
  const ballista={id:'ballista',x:0,y:0,z:0,mode:'MOBILE',health:650,
    position:{x:0,y:0,z:0},interactRadius:3.2};
  controls.update(pilot,10,{snapshot:{bibyeBallista:ballista}});
  assert.equal(controls.buttons.interact.hidden,true,'no Ballista mount through bridge');
  controls.update({...pilot,position:{x:1,y:0,z:0}},10,{snapshot:{bibyeBallista:ballista}});
  assert.equal(controls.buttons.interact.hidden,false,'ground-level ballista shows Mount');
  assert.equal(controls.buttons.interact.dataset.mountTarget,'bi-bye-llista');
  controls.update({...pilot,alive:false},10,{snapshot:{bibyeBallista:ballista}});
  assert.equal(controls.buttons.interact.dataset.mountTarget,undefined,'dead players have no stale boarding target');
});

test('Restless Day attacker sees a real mobile MOUNT button near either native siege machine',()=>{
  const p={alive:true,spell:'fireball',team:'ATTACKERS',position:{x:15,y:0,z:-74.8}};
  const {input,controls,send}=setup(p);
  const messages=[];input.socket.send=packet=>messages.push(packet);
  const ballista={id:'restless-ballista',x:15,y:0,z:-77,
    position:{x:15,y:0,z:-77},mode:'MOBILE',health:650,
    interactRadius:3.2,team:'ATTACKERS',operatorId:null};
  const ram={id:'restless-ram',x:-4,y:0,z:-76,heading:Math.PI,
    health:1400,team:'ATTACKERS',operatorId:null};
  controls.update(p,10,{snapshot:{mode:'RESTLESS_DAY',bibyeBallista:ballista,soFistication:ram}});
  assert.equal(controls.buttons.interact.hidden,false,'ballista has usable MOUNT button');
  send('pointerdown',650,300,{action:'interact',pointerId:301});
  send('pointerup',650,300,{action:'interact',pointerId:301});
  assert.deepEqual(messages,[{type:'siegeOperate',machine:'bi-bye-llista'}]);
  const onRam={...p,position:{x:-4,y:0,z:-78}};
  controls.update(onRam,10,{snapshot:{mode:'RESTLESS_DAY',bibyeBallista:ballista,soFistication:ram}});
  assert.equal(controls.buttons.interact.hidden,false,'ram also has usable MOUNT button');
  assert.match(controls.buttons.interact.getAttribute('aria-label'),/ram/i);
  controls.dispose();
});

test('mobile tap current and drag alternate send one atomic release intent per gesture', () => {
  const { controls, calls, send } = setup(local);
  send('pointerdown');
  assert.equal(calls.length, 0);
  assert.equal(controls.preparedFan.hidden, false);
  send('pointerup', 603, 303);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), ['castPreparedSpell', 'fireball']);
  send('pointerdown'); send('pointermove', 534, 244); send('pointerup', 534, 244);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].slice(0, 2), ['castPreparedSpell', 'frostfire']);
});

test('mobile drag out, pointer cancel, death, and expiry cancel without changing current', () => {
  for (const ending of ['outside', 'pointercancel', 'death', 'expiry']) {
    const { controls, calls, send } = setup(local);
    send('pointerdown');
    if (ending === 'outside') send('pointerup', 760, 460);
    if (ending === 'pointercancel') send('pointercancel', 534, 244);
    if (ending === 'death') { controls.update({ ...local, alive: false }, 10); send('pointerup', 534, 244); }
    if (ending === 'expiry') { controls.update(local, 19); send('pointerup', 534, 244); }
    assert.deepEqual(calls, [], ending);
    assert.equal(controls.preparedFan.hidden, true);
  }
});

test('mobile startup preselects on release and the ordinary spell button still casts on press', () => {
  const starting = setup({ ...local, ultimateState: { id: 'chivalry', phase: 'startup', commitAt: 10.65 } });
  starting.send('pointerdown'); starting.send('pointerup', 534, 244);
  assert.deepEqual(starting.calls, [['selectPreparedSpell', 'frostfire']]);
  const ordinary = setup({ alive: true, spell: 'fireball' });
  ordinary.send('pointerdown');
  assert.equal(ordinary.calls.length, 1);
  assert.equal(ordinary.calls[0][0], 'cast');
});

test('Spellblade Spell, Jump, Dash, and Sword Technique can look from their own held thumb', () => {
  for (const action of ['spell','jump','dash','technique']) {
    const { input, controls, calls, send } = setup({ alive:true, spell:'fireball', spellReadyAt:0 });
    const finger={action,pointerId:71};
    send('pointerdown',650,320,finger);
    assert.equal(controls.held.get(71),action,action+' claims its own pointer');
    if(action==='spell')assert.equal(calls.filter(c=>c[0]==='cast').length,1,'tap-to-cast stays immediate');
    if(action==='dash')assert.equal(calls.filter(c=>c[0]==='dash').length,1,'Dash fires on press');
    if(action==='jump')assert.equal(controls.jumpHeld,true,'holding Jump still jumps');
    send('pointermove',590,230,{...finger,target:controls.layer});
    assert.ok(input.yaw>0,action+' horizontal drag changes camera bearing');
    assert.ok(input.pitch>0,action+' vertical drag changes camera pitch');
    assert.equal(controls.held.get(71),action,'drag must not transfer action ownership');
    const yaw=input.yaw,pitch=input.pitch;
    send('pointerup',590,230,{...finger,target:controls.layer});
    assert.equal(controls.held.has(71),false,'release clears action ownership');
    assert.equal(controls.aim?.has(71),false,'release clears aim tracker');
    if(action==='jump')assert.equal(controls.jumpHeld,false);
    send('pointermove',540,180,{...finger,target:controls.layer});
    assert.equal(input.yaw,yaw,'released thumb cannot continue looking');
    assert.equal(input.pitch,pitch);
    controls.dispose();
  }
});

test('contextual siege Skill turns with its own touch without duplicating the command', () => {
  const p={alive:true,spell:'fireball',operatingFightFlightId:'f'};
  const {input,controls,send}=setup(p);
  input.mountedFlight=true;
  const packets=[];input.socket.send=message=>packets.push(message);
  controls.update(p,10,{snapshot:{fightFlight:{id:'f',health:250,rotorHP:100,grounded:true}}});
  const finger={action:'siegeSkill',pointerId:72};
  send('pointerdown',700,300,finger);
  send('pointermove',630,240,{...finger,target:controls.layer});
  assert.ok(input.yaw>0&&input.pitch>0,'Skill swipe aims like Guard');
  send('pointerup',630,240,{...finger,target:controls.layer});
  assert.equal(packets.filter(message=>message.type==='siegeSkill').length,1,'Skill still activates once');
  controls.dispose();
});

test('a swipe across the siege Skill button steps the Skill in Practice only; in a match it only aims', () => {
  for (const practice of [false, true]) {
    const p={alive:true,spell:'fireball',operatingFightFlightId:'f'};
    const {input,controls,send}=setup(p);
    input.mountedFlight=true;
    const packets=[];input.socket.send=message=>packets.push(message);
    controls.update(p,10,{practice,snapshot:{fightFlight:{id:'f',health:250,rotorHP:100,grounded:true}}});
    const finger={action:'siegeSkill',pointerId:73};
    const yaw=input.yaw;
    send('pointerdown',700,300,finger);
    send('pointermove',620,302,{...finger,target:controls.layer});
    send('pointerup',620,302,{...finger,target:controls.layer});
    const swaps=packets.filter(message=>message.type==='siegeSkillSwap');
    assert.deepEqual(swaps, practice?[{type:'siegeSkillSwap',dir:-1}]:[], practice?'Practice: the swipe steps to the previous Skill':'a match: no Skill changes');
    assert.equal(packets.filter(message=>message.type==='siegeSkill').length,practice?0:1,practice?'a swap uses nothing':'the press still uses the Skill once');
    if(!practice)assert.notEqual(input.yaw,yaw,'the drag aimed instead');
    controls.dispose();
  }
});

test('child capture transfer does not prematurely release any camera-draggable action', () => {
  for (const action of ['spell','jump','dash','technique']) {
    const {input,controls,send}=setup({alive:true,spell:'fireball'});
    const finger={action,pointerId:75};
    send('pointerdown',650,300,finger);
    send('lostpointercapture',650,300,{...finger,target:controls.buttons[action]});
    assert.equal(controls.held.has(75),true,action+' survives child capture transfer');
    send('pointermove',600,240,{...finger,target:controls.layer});
    assert.ok(input.yaw>0&&input.pitch>0,action+' can still turn after capture transfer');
    send('pointercancel',600,240,{...finger,target:controls.layer});
    assert.equal(controls.held.has(75),false,'genuine cancellation releases '+action);
    controls.dispose();
  }
});

test('prepared spell selection retains its radial swipe without turning the camera', () => {
  const {input,controls,calls,send}=setup(local);
  send('pointerdown',600,300);
  send('pointermove',534,244);
  assert.equal(input.yaw,0);
  assert.equal(input.pitch,0);
  send('pointerup',534,244);
  assert.deepEqual(calls[0].slice(0,2),['castPreparedSpell','frostfire']);
  controls.dispose();
});

test('a held touch stick keeps ordinary movement and requires easing below the Sprint threshold after unlock', () => {
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
  input.touch = controls;
  let unlocked = false;
  const feedback = [];
  input.allowAction = (action, notify = true) => {
    if (action !== 'sprint' || unlocked) return true;
    if (notify) feedback.push(action);
    return false;
  };
  const stick = { target: controls.layer };
  send('pointerdown', 100, 400, stick);
  send('pointermove', 100, 316, stick);
  assert.equal(input.movement().forward, 1);
  assert.equal(input.movement().sprint, false);
  unlocked = true;
  send('pointermove', 100, 310, stick);
  assert.equal(input.movement().sprint, false);
  assert.deepEqual(feedback, ['sprint']);
  send('pointermove', 100, 370, stick);
  assert.ok(input.movement().forward > 0);
  send('pointermove', 100, 316, stick);
  assert.equal(input.movement().sprint, true);
  send('pointerup', 100, 316, stick);
  assert.equal(input.movement().sprint, false);
});

test('an early touch Sprint button gives feedback and never latches until a fresh allowed press', () => {
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
  input.touch = controls;
  let unlocked = false;
  const feedback = [];
  input.allowAction = (action, notify = true) => {
    if (action !== 'sprint' || unlocked) return true;
    if (notify) feedback.push(action);
    return false;
  };
  const button = { action: 'sprint', pointerId: 2 };
  send('pointerdown', 50, 180, button);
  assert.equal(controls.sprintLatched, false);
  unlocked = true;
  send('pointermove', 50, 180, button);
  assert.equal(controls.sprintLatched, false);
  assert.deepEqual(feedback, ['sprint']);
  send('pointerup', 50, 180, button);
  send('pointerdown', 50, 180, button);
  assert.equal(controls.sprintLatched, true);
});

test('one held full stick or Sprint latch earns tutorial stamina milestones while a long take is playing', () => {
  for (const style of ['full-stick','latched']) {
    let now=10;
    const host=new LocalHost({now:()=>now,every:()=>1,cancel:()=>{},later:()=>{}});
    host.startTutorial('You'); const session=new TutorialSession(host); session.start();
    session.stage('stamina'); session.director.resumeAt('sprint-prompt');
    const {input,controls,send}=setup(host.player);
    input.touch=controls; input.allowAction=(action,notify=true)=>session.allows(action,notify);
    const stick={target:controls.layer};
    send('pointerdown',100,400,stick);
    send('pointermove',100,style==='full-stick'?316:370,stick);
    if(style==='latched')send('pointerdown',50,180,{action:'sprint',pointerId:2});
    let recorded=null;
    for(let i=0;i<30*14;i++) {
      host.input(input.movement()); now+=1/30; host.tick(); controls.update(host.player,now);
      if(!recorded&&session.director.cue){recorded=session.director.cue;session.director.beginAudio(recorded);}
    }
    // on the tread mill, by stick or latch alike: held there, and not winded while the take is still going
    assert.ok(onMill(host.player.position)&&host.player.sprinting,style);
    assert.ok(session.ground.shut&&host.player.guardStamina>=10,style);
    // (past it, a bar lasts what a bar lasts)
    session.ground.reset(); host.player.position={x:0,y:0,z:45};
    for(let i=0;i<30*11;i++) { host.input(input.movement()); now+=1/30; host.tick(); controls.update(host.player,now); }
    for(const fact of ['sprint-started','stamina-decreased','sprint-sustained','player-winded'])assert.ok(session.director.facts.has(fact),`${style}: ${fact}`);
    assert.equal(session.director.cue.id,recorded.id,'real take continues without forcing its end');
    if(style==='latched')assert.equal(controls.sprintLatched,true);
    send('pointerup',100,316,stick);
    assert.equal(input.movement().sprint,false);
    assert.equal(controls.sprintLatched,false);
    host.close();
  }
});

test('early held touch Attack and Guard buttons require release and a fresh press', () => {
  for (const action of ['attack', 'guard']) {
    const { input, controls, calls, send } = setup({ alive: true, spell: 'fireball' });
    let unlocked = false;
    const feedback = [];
    input.allowAction = (requested, notify = true) => {
      if (requested !== action || unlocked) return true;
      if (notify) feedback.push(requested);
      return false;
    };
    const button = { action };
    send('pointerdown', 600, 300, button);
    unlocked = true;
    send('pointermove', 610, 300, button);
    assert.deepEqual(calls, []);
    assert.notEqual(input.yaw, 0, 'a denied combat button still permits aiming');
    assert.deepEqual(feedback, [action]);
    send('pointerup', 610, 300, button);
    send('pointerdown', 600, 300, button);
    assert.deepEqual(calls, [[action, true]]);
  }
});

test('ordinary touch stick Sprint and Sprint latch retain their immediate behavior without an action gate', () => {
  const { controls, send } = setup({ alive: true, spell: 'fireball' });
  const stick = { target: controls.layer };
  send('pointerdown', 100, 400, stick); send('pointermove', 100, 316, stick);
  assert.equal(controls.movement().sprint, true);
  send('pointerup', 100, 316, stick);
  send('pointerdown', 50, 180, { action: 'sprint', pointerId: 2 });
  assert.equal(controls.sprintLatched, true);
});

test('early touch Fireball and Dash requests stay quiet through unlock and succeed on a fresh press', () => {
  for (const [action, command] of [['spell', 'cast'], ['dash', 'dash']]) {
    const { input, calls, send } = setup({ alive: true, spell: 'fireball' });
    let unlocked = false;
    input.allowAction = requested => requested !== action || unlocked;
    const button = { action };
    send('pointerdown', 600, 300, button);
    unlocked = true;
    send('pointermove', 610, 300, button); send('pointerup', 610, 300, button);
    assert.deepEqual(calls, []);
    send('pointerdown', 600, 300, button);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], command);
  }
});

test('touch stick release clears a denied Sprint source for the next gesture', () => {
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
  let unlocked = false;
  input.allowAction = action => action !== 'sprint' || unlocked;
  const stick = { target: controls.layer };
  send('pointerdown', 100, 400, stick); send('pointermove', 100, 316, stick);
  assert.equal(controls.movement().sprint, false);
  unlocked = true;
  send('pointerup', 100, 316, stick);
  send('pointerdown', 100, 400, stick); send('pointermove', 100, 316, stick);
  assert.equal(controls.movement().sprint, true);
});

test('a touch look finger placed before Look requires lifting even when unlock precedes its first drag', () => {
  for (const action of [null, 'attack', 'guard']) {
    const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
    let unlocked = false;
    input.allowAction = requested => requested !== 'look' || unlocked;
    const finger = action ? { action } : { target: controls.layer };
    send('pointerdown', 600, 300, finger);
    unlocked = true;
    send('pointermove', 620, 310, finger);
    assert.equal(input.yaw, 0, action ?? 'look area');
    assert.equal(input.pitch, 0, action ?? 'look area');
    send('pointerup', 620, 310, finger);
    send('pointerdown', 600, 300, finger);
    send('pointermove', 620, 310, finger);
    assert.ok(input.yaw < 0, action ?? 'look area');
    assert.ok(input.pitch < 0, action ?? 'look area');
  }
});

test('a touch look permission withdrawal requires a new finger after unlock', () => {
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
  let unlocked = true;
  input.allowAction = action => action !== 'look' || unlocked;
  const finger = { target: controls.layer };
  send('pointerdown', 600, 300, finger);
  send('pointermove', 620, 300, finger);
  const yaw = input.yaw;
  unlocked = false;
  send('pointermove', 640, 300, finger);
  unlocked = true;
  send('pointermove', 660, 300, finger);
  assert.equal(input.yaw, yaw);
  send('pointercancel', 660, 300, finger);
  send('pointerdown', 600, 300, finger);
  send('pointermove', 620, 300, finger);
  assert.ok(input.yaw < yaw);
});

test('a touch stick planted before Walk requires lifting even when unlock precedes its first movement sample', () => {
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
  input.touch = controls;
  let unlocked = false;
  input.allowAction = action => action !== 'move' || unlocked;
  const finger = { target: controls.layer };
  send('pointerdown', 100, 400, finger);
  unlocked = true;
  send('pointermove', 100, 316, finger);
  assert.equal(input.movement().forward, 0);
  assert.equal(input.movement().right, 0);
  assert.equal(input.movement().sprint, false);
  send('pointermove', 100, 400, finger);
  send('pointermove', 156, 400, finger);
  assert.equal(controls.movement().right, 0);
  send('pointerup', 156, 400, finger);
  send('pointerdown', 100, 400, finger);
  send('pointermove', 100, 316, finger);
  assert.equal(input.movement().forward, 1);
  assert.equal(input.movement().sprint, true);
});

test('touch movement permission withdrawal blocks a held stick until release', () => {
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
  let unlocked = true;
  input.allowAction = action => action !== 'move' || unlocked;
  const finger = { target: controls.layer };
  send('pointerdown', 100, 400, finger);
  send('pointermove', 100, 316, finger);
  assert.equal(controls.movement().forward, 1);
  unlocked = false;
  assert.equal(controls.movement().forward, 0);
  unlocked = true;
  assert.equal(controls.movement().forward, 0);
  send('pointerup', 100, 316, finger);
  send('pointerdown', 100, 400, finger);
  send('pointermove', 100, 316, finger);
  assert.equal(controls.movement().forward, 1);
});

test('the touch Menu remains available while opening Look and Walk are locked', () => {
  const { input, send } = setup({ alive: true, spell: 'fireball' });
  input.allowAction = action => !['look', 'move'].includes(action);
  let releases = 0;
  input.releaseFocus = () => releases++;
  const button = { action: 'pause' };
  send('pointerdown', 600, 300, button);
  send('pointerup', 600, 300, button);
  assert.equal(releases, 1);
});

test('mouse pointerdown in TouchControls viewport attacks directly and requests pointer lock without creating touch stick', () => {
  const { input, controls, calls, send } = setup({ alive: true, spell: 'fireball' });
  let pointerLockRequested = false;
  input.requestPointerLock = () => { pointerLockRequested = true; };
  send('pointerdown', 200, 300, { pointerType: 'mouse', button: 0, target: controls.layer });
  assert.equal(pointerLockRequested, true);
  assert.equal(controls.stick, null, 'mouse click does not create a touch stick');
  assert.equal(controls.look, null, 'mouse click does not create a touch look tracker');
  assert.deepEqual(calls, [['attack', true]]);
  send('pointerup', 200, 300, { pointerType: 'mouse', button: 0, target: controls.layer });
  assert.deepEqual(calls, [['attack', true], ['attack', false]]);
});

test('mouse right-click in TouchControls viewport guards directly', () => {
  const { controls, calls, send } = setup({ alive: true, spell: 'fireball' });
  send('pointerdown', 500, 300, { pointerType: 'mouse', button: 2, target: controls.layer });
  assert.deepEqual(calls, [['guard', true]]);
  send('pointerup', 500, 300, { pointerType: 'mouse', button: 2, target: controls.layer });
  assert.deepEqual(calls, [['guard', true], ['guard', false]]);
});

test('mouse click on TouchControls button still activates the button', () => {
  const { controls, calls, send } = setup({ alive: true, spell: 'fireball' });
  send('pointerdown', 600, 300, { action: 'attack', pointerType: 'mouse', button: 0 });
  assert.deepEqual(calls, [['attack', true]]);
  send('pointerup', 600, 300, { action: 'attack', pointerType: 'mouse', button: 0 });
  assert.deepEqual(calls, [['attack', true], ['attack', false]]);
});

test('joystick stays anchored while fullscreen scale and viewport offsets affect touch geometry', () => {
  const { controls, send } = setup({ alive: true, spell: 'fireball' });
  // The game layer is offset and displayed at half its CSS layout size.
  controls.layer.getBoundingClientRect = () => ({ left: 50, top: 30, width: 400, height: 300 });
  const finger = { target: controls.layer };
  send('pointerdown', 130, 255, finger);
  assert.deepEqual({ x: controls.stick.x, y: controls.stick.y }, { x: 160, y: 450 });
  assert.equal(controls.stickBase.style.left, undefined, 'touch never overwrites the CSS ring anchor');
  assert.equal(controls.stickBase.style.top, undefined, 'touch never overwrites the CSS ring anchor');
  send('pointermove', 130, 225, finger);
  assert.ok(controls.movement().forward > 0.5, 'steering uses screen-space thumb movement');
  send('pointerup', 130, 225, finger);
  assert.equal(controls.stick, null);
  assert.equal(controls.stickBase.style.left, undefined);
  assert.equal(controls.stickBase.style.top, undefined);
});

test('left-side swipes still move even above the former 35% dead strip', () => {
  const { controls, send } = setup({ alive: true, spell: 'fireball' });
  const finger = { target: controls.layer };
  send('pointerdown', 125, 120, finger);
  assert.deepEqual({ x: controls.stick.x, y: controls.stick.y }, { x: 125, y: 120 });
  send('pointermove', 125, 70, finger);
  assert.ok(controls.movement().forward > 0.8, 'a swipe near the visible ring must steer');
  send('pointerup', 125, 70, finger);
  assert.equal(controls.movement().forward, 0);
  send('pointerdown', 125, 420, finger);
  send('pointermove', 125, 370, finger);
  assert.ok(controls.movement().forward > 0, 'lower-left movement remains unchanged');
  globalThis.window.dispatchEvent(new Event('blur'));
  assert.ok(controls.stick, 'transient browser blur while visible must not discard a held stick');
  assert.ok(controls.movement().forward > 0, 'movement survives a non-hidden Android system overlay');
  globalThis.document.hidden = true;
  globalThis.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(controls.stick, null, 'backgrounding the app releases the held stick');
  assert.equal(controls.movement().forward, 0);
});

test('touches on the displayed ring work directly and can recover a lost pointer release', () => {
  const { controls, send } = setup({ alive: true, spell: 'fireball' });
  const ring = { closest: (selector) => selector === '.touch-stick' ? controls.stickBase : null };
  send('pointerdown', 120, 112, { target: ring, pointerId: 15 });
  send('pointermove', 120, 62, { target: ring, pointerId: 15 });
  assert.ok(controls.movement().forward > 0.7);
  // No pointerup arrived for the first finger. A fresh touch on the visible
  // joystick must not remain inert because a stale pointer ID owns the stick.
  send('pointerdown', 118, 120, { target: ring, pointerId: 16 });
  assert.equal(controls.stick.id, 16);
  send('pointermove', 118, 68, { target: ring, pointerId: 16 });
  assert.ok(controls.movement().forward > 0.7);
  send('pointerup', 118, 68, { target: ring, pointerId: 16 });
  assert.equal(controls.stick, null);
  assert.equal(controls.movement().forward, 0);
});

test('a held joystick still updates and releases when browser sends events beyond its overlay', () => {
  const { controls, send } = setup({ alive: true, spell: 'fireball' });
  send('pointerdown', 118, 460, { target: controls.layer, pointerId: 26 });
  const outside = {};
  const windowPointer = (type, x, y) => {
    const event = new Event(type);
    for (const [key, value] of Object.entries({
      pointerId: 26, pointerType: 'touch', clientX: x, clientY: y, target: outside,
    })) Object.defineProperty(event, key, { value });
    globalThis.window.dispatchEvent(event);
  };
  windowPointer('pointermove', 118, 405);
  assert.ok(controls.movement().forward > 0.8, 'off-layer drag should still move');
  windowPointer('pointerup', 118, 405);
  assert.equal(controls.stick, null, 'off-layer release must not strand the joystick');
  assert.equal(controls.movement().forward, 0);
});

test('near-edge touch starts neutral and steers without moving the visual ring', () => {
  const { controls, send } = setup({ alive: true, spell: 'fireball' });
  const finger = { target: controls.layer };
  send('pointerdown', 10, 12, finger);
  assert.deepEqual({ x: controls.stick.x, y: controls.stick.y }, { x: 10, y: 12 },
    'record the actual touch, without snapping it to a 66px anchor');
  assert.equal(controls.stickBase.style.left, undefined);
  assert.equal(controls.stickBase.style.top, undefined);
  assert.equal(controls.movement().forward, 0);
  assert.equal(controls.movement().right, 0);
  send('pointermove', 10, 0, finger);
  assert.ok(controls.movement().forward > 0, 'movement follows the actual touch delta');
  send('pointerup', 10, 0, finger);
  assert.equal(controls.movement().forward, 0);
});

test('fullscreen layout temporarily reporting zero dimensions never teleports the joystick', () => {
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' });
  input.touch = controls;
  // Reproduces the geometry the old clamp mishandled: x/y were forced to (66,66).
  controls.layer.clientWidth = 0;
  controls.layer.clientHeight = 0;
  controls.layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 });
  const ring = { closest: (selector) => selector === '.touch-stick' ? controls.stickBase : null };
  send('pointerdown', 118, 475, { target: ring, pointerId: 33 });
  assert.equal(controls.stickBase.style.left, undefined, 'ring left remains defined exclusively by CSS');
  assert.equal(controls.stickBase.style.top, undefined, 'ring top remains defined exclusively by CSS');
  assert.equal(input.movement().forward, 0, 'touching alone does not propel the player');
  send('pointermove', 118, 420, { target: ring, pointerId: 33 });
  assert.ok(input.movement().forward > 0.9, 'steering does not depend on valid layer dimensions');
  assert.equal(input.movement().right, 0);
  send('pointerup', 118, 420, { target: ring, pointerId: 33 });
  assert.equal(input.movement().forward, 0, 'release restores neutral movement');
  assert.equal(controls.stickBase.style.left, undefined);
  assert.equal(controls.stickBase.style.top, undefined);
});

test('a portrait transition cancels held look without applying the old finger displacement', () => {
  const orientation = new EventTarget();
  const { input, controls, send } = setup({ alive: true, spell: 'fireball' }, { orientation });
  send('pointerdown', 600, 300, { target: controls.layer });
  const yaw = input.yaw;
  orientation.dispatchEvent(new Event('change'));
  send('pointermove', 200, 400, { target: controls.layer });
  assert.equal(input.yaw, yaw);
  assert.equal(controls.look, null);
  controls.orientationQuery.removeEventListener('change', controls.onOrientationChange);
});

test('joystick survives a layer resize during the same drag without reversing or jumping', () => {
  const { controls, send } = setup({ alive: true, spell: 'fireball' });
  const finger = { target: controls.layer };
  send('pointerdown', 120, 460, finger);
  send('pointermove', 120, 430, finger);
  const before = controls.movement().forward;
  assert.ok(before > 0);
  controls.layer.clientWidth = 400;
  controls.layer.clientHeight = 0;
  controls.layer.getBoundingClientRect = () => ({ left: 10, top: 80, width: 400, height: 0 });
  send('pointermove', 120, 410, finger);
  assert.ok(controls.movement().forward > before, 'screen-space delta survives layout changes');
  assert.equal(controls.stickBase.style.top, undefined);
  send('pointercancel', 120, 410, finger);
  assert.equal(controls.movement().forward, 0);
});

test('opt-in mobile touch diagnostics report gesture state without intercepting controls', () => {
  const previousLocation = globalThis.location;
  globalThis.location = { search: '?touchDebug=1' };
  try {
    const { controls, send } = setup({ alive: true, spell: 'fireball' });
    assert.ok(controls.touchDebug, 'diagnostic readout is present only when requested');
    const finger = { target: controls.layer };
    send('pointerdown', 120, 430, finger);
    send('pointermove', 120, 380, finger);
    assert.ok(controls.movement().forward > 0.5);
    assert.match(controls.touchDebug.textContent, /held 1/);
    const raw = /raw F(-?\d+\.\d+)/.exec(controls.touchDebug.textContent);
    assert.ok(raw && Number(raw[1]) > 0.5, 'diagnostics show the actual nonzero movement strength');
    send('pointerup', 120, 380, finger);
    assert.equal(controls.movement().forward, 0);
    assert.match(controls.touchDebug.textContent, /held 0/);
  } finally {
    globalThis.location = previousLocation;
  }
});


test('View upward swipe zooms once without also toggling or turning; cancelled gestures do nothing',()=>{
 const p={alive:true,position:{x:0,z:0},operatingBallistaId:'siege'}, {controls,input,send}=setup(p), actions=[];
 controls.update(p,10,{snapshot:{bibyeBallista:{id:'siege',position:{x:0,z:0},mode:'MOBILE'}}});
 input.onAction=(...args)=>actions.push(args);const yaw=input.yaw,pitch=input.pitch;
 send('pointerdown',600,300,{action:'siegeView'});send('pointermove',602,250,{action:'siegeView'});
 assert.deepEqual(actions,[['siegeZoom',true]]);
 send('pointerup',602,250,{action:'siegeView'});assert.equal(actions.length,1);assert.equal(input.yaw,yaw);assert.equal(input.pitch,pitch);
 send('pointerdown',600,300,{action:'siegeView'});send('pointercancel',600,300,{action:'siegeView'});assert.equal(actions.length,1);
 send('pointerdown',600,300,{action:'siegeView'});controls.reset();send('pointerup',600,300,{action:'siegeView'});assert.equal(actions.length,1);
});

test('resizing the touch layer during a slow look cannot create an aim jump',()=>{
 const {input,controls,send}=setup({alive:true,spell:'fireball'});
 let rect={left:0,top:0,width:800,height:600};controls.layer.getBoundingClientRect=()=>rect;
 const pointer={target:controls.layer};send('pointerdown',600,300,pointer);send('pointermove',604,300,pointer);
 const before=input.yaw;rect={left:0,top:0,width:1000,height:650};send('pointermove',604,300,pointer);
 assert.equal(input.yaw,before);send('pointermove',600,300,pointer);assert.ok(Math.abs(input.yaw)<1e-9);
});

test('mounted ram Charge accepts independent stick and held button sources with hysteresis', () => {
  const p={alive:true,spell:'fireball',position:{x:0,y:0,z:3.1},operatingRamId:'ram'};
  const {controls,send}=setup(p),stick={target:controls.layer,pointerId:1},button={action:'sprint',pointerId:2};
  send('pointerdown',100,400,stick);send('pointermove',100,348,stick);
  assert.equal(controls.movement().sprint,true,'strong forward push charges alone');
  for(const y of [349,350,351,350,349]){send('pointermove',100,y,stick);assert.equal(controls.movement().sprint,true,'threshold noise retains charge');}
  send('pointerdown',50,180,button);send('pointermove',100,370,stick);
  assert.equal(controls.movement().sprint,true,'button holds charge after stick eases');
  send('pointermove',100,344,stick);send('pointerup',50,180,button);
  assert.equal(controls.movement().sprint,true,'stick holds charge after button release');
  send('pointermove',100,370,stick);assert.equal(controls.movement().sprint,false);
  send('pointerdown',50,180,button);send('pointerup',100,370,stick);
  assert.equal(controls.movement().sprint,true,'button charges without stick');
  send('pointercancel',50,180,button);assert.equal(controls.movement().sprint,false);
});

test('ram gestures clear across dismount, death and orientation; old pointers cannot restore Charge',()=>{
  for(const end of ['dismount','death','orientation']){
    const orientation=new EventTarget(),p={alive:true,spell:'fireball',position:{x:0,y:0,z:3.1},operatingRamId:'ram'};
    const {controls,send}=setup(p,{orientation}),stick={target:controls.layer};
    send('pointerdown',100,400,stick);send('pointermove',100,344,stick);
    send('pointerdown',50,180,{action:'sprint',pointerId:2});
    if(end==='orientation')orientation.dispatchEvent(new Event('change'));
    else controls.update({...p,alive:end!=='death',operatingRamId:null},10);
    send('pointermove',100,340,stick);
    assert.equal(controls.movement().sprint,false,end);
    assert.equal(controls.movement().forward,0,end);
  }
});

test('two held Charge pointers remain independent and ordinary on-foot Sprint keeps its threshold',()=>{
 const p={alive:true,spell:'fireball',position:{x:0,y:0,z:3.1},operatingRamId:'ram'};
 const {controls,send}=setup(p);
 send('pointerdown',50,180,{action:'sprint',pointerId:2});send('pointerdown',50,180,{action:'sprint',pointerId:3});
 send('pointercancel',50,180,{action:'sprint',pointerId:2});assert.equal(controls.movement().sprint,true);
 send('pointerup',50,180,{action:'sprint',pointerId:3});assert.equal(controls.movement().sprint,false);
 controls.update({...p,operatingRamId:null},10);const stick={target:controls.layer};
 send('pointerdown',100,400,stick);send('pointermove',100,316,stick);assert.equal(controls.movement().sprint,true);
 send('pointermove',100,324,stick);assert.equal(controls.movement().sprint,true,'on foot hysteresis holds near threshold');
 send('pointermove',100,334,stick);assert.equal(controls.movement().sprint,false,'easing below release threshold cancels sprint');
});

test('cancelled look or View fingers cancel precision view while ordinary finger release preserves it',()=>{
 const {controls,input,send}=setup({alive:true,spell:'fireball'});let cancelled=0;input.onAimCancelled=()=>cancelled++;
 const look={target:controls.layer};send('pointerdown',650,230,look);send('pointerup',660,230,look);assert.equal(cancelled,0);
 send('pointerdown',650,230,look);send('pointercancel',660,230,look);assert.equal(cancelled,1);
 send('lostpointercapture',660,230,look);assert.equal(cancelled,1);
 const prior=cancelled;send('pointerdown',650,230,{action:'attack',pointerId:3});send('pointercancel',660,230,{action:'attack',pointerId:3});assert.equal(cancelled,prior+1);assert.equal(input.attackHeld,false);
 controls.reset();assert.ok(cancelled>1);
});

test('Inspection flight uses held rise/descend, independent look, and clears interrupted gestures',()=>{
 const {controls,send,input,calls}=setup({alive:true,spell:'fireball'});
 controls.setInspectionFlight(true);
 send('pointerdown',650,300,{action:'crouch',pointerId:9});
 assert.equal(controls.movement().crouch,true);
 send('pointerdown',700,200,{action:'jump',pointerId:10});
 assert.equal(controls.movement().jump,true);
 send('pointercancel',650,300,{action:'crouch',pointerId:9});
 assert.equal(controls.movement().crouch,false);
 send('pointerup',700,200,{action:'jump',pointerId:10});
 assert.equal(controls.movement().jump,false,'flight rise has no jump pulse after release');
 controls.reset();assert.equal(controls.movement().crouch,false);
 controls.setInspectionFlight(false);
 send('pointerdown',650,300,{action:'crouch',pointerId:11});send('pointerup',650,300,{action:'crouch',pointerId:11});
 assert.equal(controls.movement().crouch,true,'ordinary crouch still toggles');
 assert.deepEqual(calls,[]);input.dispose();
});

test('mouse clicks on interface controls do not also attack while touch focus is active',()=>{
 const {input,calls}=setup({alive:true,spell:'fireball'});
 const event=new Event('mousedown');
 Object.defineProperties(event,{button:{value:0},target:{value:{closest:()=>({tagName:'BUTTON'})}}});
 document.dispatchEvent(event);assert.deepEqual(calls,[]);
 const canvas=new Event('mousedown');Object.defineProperties(canvas,{button:{value:0},target:{value:{closest:()=>null}}});
 document.dispatchEvent(canvas);assert.deepEqual(calls,[['attack',true]]);
 input.dispose();
});

test('Gale shapes upward/downward during gather while its held thumb leaves the view where it was', () => {
  const {input,controls,calls,send}=setup({alive:true,spell:'gale',spellReadyAt:0});
  const modes=[];input.selectGaleMode=mode=>{modes.push(mode);return true;};
  let turns=0;input.turn=()=>turns++;
  send('pointerdown',600,300);
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'GALE');
  send('pointermove',602,262);
  assert.equal(controls.galeIndicator.classList.contains('active'), true);
  assert.equal(controls.galeBurstCapsule.classList.contains('selected'), true);
  assert.equal(controls.galeModeLabel.textContent, 'GALE · BURST');
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'GALE', 'button maintains compact label');

  send('pointermove',603,260);
  send('pointermove',600,300);
  assert.equal(controls.galeBurstCapsule.classList.contains('selected'), false);
  assert.equal(controls.galeSustainedCapsule.classList.contains('selected'), false);
  assert.equal(controls.galeModeLabel.textContent, 'GALE · BALANCED');

  send('pointermove',601,339);
  assert.equal(controls.galeSustainedCapsule.classList.contains('selected'), true);
  assert.equal(controls.galeModeLabel.textContent, 'GALE · SUSTAINED');

  send('pointerup',601,339);
  assert.equal(calls.filter(c=>c[0]==='cast').length,1);
  assert.deepEqual(modes,['burst','balanced','sustained']);
  assert.equal(turns, 0, 'swiping the Gale thumb up or down never turns the camera');
  assert.equal(controls.galeGesture,null);
  assert.equal(controls.galeIndicator.classList.contains('active'), false);
});

test('cancelled Gale swipe clears ownership and a fresh tap keeps balanced casting',()=>{
  const {input,controls,calls,send}=setup({alive:true,spell:'gale',spellReadyAt:0});
  const modes=[];input.selectGaleMode=mode=>{modes.push(mode);return true;};
  send('pointerdown',600,300);send('pointercancel',600,300);
  assert.equal(controls.galeIndicator.classList.contains('active'), false);
  send('pointermove',600,240);assert.deepEqual(modes,[]);
  send('pointerdown',600,300,{pointerId:2});send('pointerup',600,300,{pointerId:2});
  assert.equal(calls.filter(c=>c[0]==='cast').length,2);
  assert.equal(controls.galeGesture,null);
});

test('Coreflagration equips with compact label CORE, coreflagration class, and casts on touch', () => {
  const {input,controls,calls,send}=setup({alive:true,spell:'coreflagration',spellReadyAt:0});
  assert.equal(controls.buttons.spell.dataset.spell, 'coreflagration');
  assert.equal(controls.buttons.spell.classList.contains('coreflagration'), true);
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'CORE');
  send('pointerdown',600,300);
  send('pointerup',600,300);
  assert.equal(calls.filter(c=>c[0]==='cast').length, 1);
});
test('touch siege Skill sends one authoritative command and leaves personal Ultimate alone',()=>{
 const {input,controls,calls,send}=setup({local:{alive:true,operatingRamId:'ram',position:{x:0,y:0,z:0}}});input.socket.send=m=>calls.push(m);
 controls.update({alive:true,operatingRamId:'ram',position:{x:0,y:0,z:0}},10,{snapshot:{soFistication:{id:'ram',skill:{id:'beatToThePunch',phase:'idle',readyAt:0}}}});
 assert.equal(controls.buttons.attack.dataset.icon,'ram');
 assert.equal(controls.buttons.siegeSkill.dataset.icon,'beatToThePunch');
 assert.equal(controls.buttons.siegeSkill.hidden,false);send('pointerdown',800,100,{action:'siegeSkill'});send('pointerup',800,100,{action:'siegeSkill'});
 assert.deepEqual(calls,[{type:'siegeSkill'}]);controls.reset();assert.equal(controls.held.size,0);
});

test('mobile Valkyrie requires intentional simultaneous holding of Dash and Ultimate; Ultimate alone never synthesizes Dash', () => {
  const flightPlayer = {
    alive: true,
    operatingFightFlightId: 'flight-1',
    ultimate: 'chivalry',
    prowess: 100,
    position: { x: 0, y: 0, z: 0 },
  };
  const flightMachine = {
    id: 'flight-1',
    health: 100,
    rotorHP: 100,
    grounded: false,
    terminalDive: null,
    terminalDiveSpent: false,
    flightCharge: 90,
    skill: { id: 'doNotStopMyAscension', phase: 'active', activeUntil: null },
  };
  const { input, controls, send } = setup(flightPlayer);
  input.mountedFlight = true;

  const flightEvents = [];
  input.flightDash = (down, source) => flightEvents.push(['dash', down, source]);
  input.flightUltimate = (down, source) => flightEvents.push(['ultimate', down, source]);

  // 1. Initial eligible state
  controls.update(flightPlayer, 10, { snapshot: { fightFlight: flightMachine } });
  assert.equal(controls.valkyrieEligible, true);
  flightMachine.skill.id='fireAwayImRightHere';
  controls.update(flightPlayer,10,{snapshot:{fightFlight:flightMachine}});
  assert.equal(controls.valkyrieEligible,false,'Fire Away no longer grants the terminal chord');
  flightMachine.skill.id='doNotStopMyAscension';
  controls.update(flightPlayer,10,{snapshot:{fightFlight:flightMachine}});
  assert.equal(controls.valkyrieEligible,true);

  // Press Ultimate touch button ALONE: MUST NOT synthesize Dash!
  send('pointerdown', 750, 400, { action: 'ultimate', pointerId: 42 });
  assert.deepEqual(flightEvents, [
    ['ultimate', true, 'touch:42'],
  ]);
  flightEvents.length = 0;

  // Press Dash touch button simultaneously with a second finger
  send('pointerdown', 650, 400, { action: 'dash', pointerId: 43 });
  assert.deepEqual(flightEvents, [
    ['dash', true, 'touch:43'],
  ]);
  flightEvents.length = 0;

  // 2. Release Dash before commitment: releases Dash while Ultimate stays held
  send('pointerup', 650, 400, { action: 'dash', pointerId: 43 });
  assert.deepEqual(flightEvents, [
    ['dash', false, 'touch:43'],
  ]);
  flightEvents.length = 0;

  // Release Ultimate
  send('pointerup', 750, 400, { action: 'ultimate', pointerId: 42 });
  assert.deepEqual(flightEvents, [
    ['ultimate', false, 'touch:42'],
  ]);
  flightEvents.length = 0;

  // 3. Pointer cancellation test
  send('pointerdown', 750, 400, { action: 'ultimate', pointerId: 44 });
  send('pointerdown', 650, 400, { action: 'dash', pointerId: 45 });
  flightEvents.length = 0;

  // Pointer cancel (e.g. system gesture / palm rejection)
  send('pointercancel', 750, 400, { action: 'ultimate', pointerId: 44 });
  assert.deepEqual(flightEvents, [
    ['ultimate', false, 'touch:44'],
  ]);
  flightEvents.length = 0;
  send('pointercancel', 650, 400, { action: 'dash', pointerId: 45 });
  assert.deepEqual(flightEvents, [
    ['dash', false, 'touch:45'],
  ]);
  flightEvents.length = 0;

  // 4. Pilot death while holding
  send('pointerdown', 750, 400, { action: 'ultimate', pointerId: 46 });
  send('pointerdown', 650, 400, { action: 'dash', pointerId: 47 });
  flightEvents.length = 0;

  flightPlayer.alive = false;
  controls.update(flightPlayer, 13, { snapshot: { fightFlight: flightMachine } });
  assert.ok(flightEvents.some(([act, down]) => act === 'dash' && down === false));
  assert.ok(flightEvents.some(([act, down]) => act === 'ultimate' && down === false));
  flightEvents.length = 0;

  // 5. Document hidden / focus loss test
  flightPlayer.alive = true;
  controls.update(flightPlayer, 14, { snapshot: { fightFlight: flightMachine } });
  send('pointerdown', 750, 400, { action: 'ultimate', pointerId: 48 });
  send('pointerdown', 650, 400, { action: 'dash', pointerId: 49 });
  flightEvents.length = 0;

  globalThis.document.hidden = true;
  globalThis.window.dispatchEvent(new Event('blur'));
  assert.ok(flightEvents.some(([act, down]) => act === 'dash' && down === false));
  assert.ok(flightEvents.some(([act, down]) => act === 'ultimate' && down === false));
  globalThis.document.hidden = false;
});

test('Fight-and-Flight discrete hop, continuous Rise and Lower, and multi-touch isolation', () => {
  const flightPlayer = {
    alive: true,
    operatingFightFlightId: 'flight-1',
    ultimate: 'sunder',
    prowess: 50,
    position: { x: 0, y: 0, z: 0 },
  };
  const flightMachine = {
    id: 'flight-1',
    health: 100,
    rotorHP: 100,
    grounded: true,
  };
  const { input, controls, send } = setup(flightPlayer);
  input.mountedFlight = true;
  let hopSent = 0;
  input.flightHop = () => { hopSent++; };

  controls.update(flightPlayer, 10, { snapshot: { fightFlight: flightMachine } });

  // Only quick release sends Hop; pressing by itself cannot Hop.
  send('pointerdown', 700, 400, { action: 'jump', pointerId: 10 });
  assert.equal(hopSent, 0);
  const mov1 = controls.movement();
  assert.equal(mov1.jump, false);
  send('pointerup', 700, 400, { action: 'jump', pointerId: 10 });
  assert.equal(hopSent, 1);

  // The spring-centered rail replaces both legacy Rise / Lower buttons.
  const rail = flightRailTarget(controls);
  send('pointerdown', 120, 120, { target: rail, pointerId: 11 });
  assert.equal(controls.movement().flightRise, true);
  assert.equal(controls.movement().flightLower, false);
  send('pointermove', 120, 170, { target: rail, pointerId: 11 });
  assert.equal(controls.movement().flightRise, false, 'center is neutral while held');
  send('pointermove', 120, 220, { target: rail, pointerId: 11 });
  assert.equal(controls.movement().flightLower, true);
  send('pointercancel', 120, 220, { target: rail, pointerId: 11 });
  assert.equal(controls.movement().flightLower, false, 'cancellation springs back to neutral');
  assert.equal(controls.flightRail.dataset.intent, 'neutral');

  // 4. Multi-touch on Sword/Attack: releasing one pointer does not cancel if another still holds
  const attacks = [];
  const origSetAttack = input.setAttack.bind(input);
  input.setAttack = (down, source) => { attacks.push([down, source]); origSetAttack(down, source); };
  send('pointerdown', 700, 500, { action: 'attack', pointerId: 21 });
  assert.deepEqual(attacks, [[true, 'touch:21']]);
  attacks.length = 0;

  send('pointerdown', 700, 500, { action: 'attack', pointerId: 22 });
  assert.deepEqual(attacks, [[true, 'touch:22']]);
  attacks.length = 0;

  // Release pointer 21: pointer 22 is still holding!
  send('pointerup', 700, 500, { action: 'attack', pointerId: 21 });
  assert.deepEqual(attacks, [[false, 'touch:21']]);
  // inputController still has touch:22 in attackSources, so attackHeld remains true!
  assert.equal(input.attackHeld, true);
  attacks.length = 0;

  // Release pointer 22: now all sources released
  send('pointerup', 700, 500, { action: 'attack', pointerId: 22 });
  assert.deepEqual(attacks, [[false, 'touch:22']]);
  assert.equal(input.attackHeld, false);
});

test('mobile MENU opens the arena pause through the runtime action, then releases focus',()=>{
  const {controls,input,send}=setup({alive:true,spell:'fireball'});
  const actions=[],focus=[];
  input.onAction=(...args)=>actions.push(args);
  input.releaseFocus=()=>focus.push('released');
  send('pointerdown',38,24,{action:'pause',pointerId:42});
  assert.deepEqual(actions,[],'do not pause on pointerdown');
  send('pointerup',38,24,{action:'pause',pointerId:42});
  assert.deepEqual(actions,[['pause',true]],'MENU invokes the exact arena pause action');
  assert.deepEqual(focus,['released']);
  controls.dispose();
});
test('cancelled MENU pointer cannot open pause and a subsequent tap still works',()=>{
  const {controls,input,send}=setup({alive:true,spell:'fireball'});
  let pauses=0;
  input.onAction=(action,down)=>{if(action==='pause'&&down)pauses++;};
  input.releaseFocus=()=>{};
  send('pointerdown',38,24,{action:'pause',pointerId:30});
  send('pointercancel',38,24,{action:'pause',pointerId:30});
  assert.equal(pauses,0);
  send('pointerdown',38,24,{action:'pause',pointerId:31});
  send('pointerup',38,24,{action:'pause',pointerId:31});
  assert.equal(pauses,1);
  controls.dispose();
});
test('mounted flight retains working independent climb, bolt, view, dash and pause controls',()=>{
  const p={alive:true,spell:'fireball',team:'ATTACKERS',position:{x:0,y:0,z:0},operatingFightFlightId:'machine'};
  const {controls,input,send}=setup(p);
  input.mountedFlight=true;input.touch=controls;
  const calls=[],actions=[];
  input.socket.send=m=>calls.push(m);
  input.onAction=(...args)=>actions.push(args);
  input.releaseFocus=()=>{};
  controls.update(p,10,{snapshot:{fightFlight:{id:'machine',health:250,rotorHP:100,grounded:false,ammo:14,skill:{phase:'idle',readyAt:0}}}});
  const rail=flightRailTarget(controls);
  send('pointerdown',120,120,{target:rail,pointerId:15});
  assert.equal(controls.movement().flightRise,true);
  assert.equal(input.movement().flightRise,true, 'Rise reaches the production InputController');
  send('pointerup',120,120,{target:rail,pointerId:15});
  assert.equal(input.movement().flightRise,false);
  send('pointerdown',600,300,{action:'siegeWeapon',pointerId:16});
  send('pointerup',600,300,{action:'siegeWeapon',pointerId:16});
  assert.ok(calls.some(x=>x.type==='fightFlightFire'&&x.down===true));
  assert.ok(calls.some(x=>x.type==='fightFlightFire'&&x.down===false));
  send('pointerdown',600,300,{action:'siegeView',pointerId:17});
  send('pointerup',600,300,{action:'siegeView',pointerId:17});
  assert.deepEqual(actions.filter(x=>x[0]==='siegeView'),[['siegeView',true]]);
  send('pointerdown',600,300,{action:'dash',pointerId:18});
  send('pointerup',600,300,{action:'dash',pointerId:18});
  assert.ok(calls.some(x=>x.type==='flightDash'&&x.down===true));
  assert.ok(calls.some(x=>x.type==='flightDash'&&x.down===false));
  send('pointerdown',38,24,{action:'pause',pointerId:19});
  send('pointerup',38,24,{action:'pause',pointerId:19});
  assert.ok(actions.some(x=>x[0]==='pause'));
  controls.dispose();
});

test('Bolt swipe never creates a phantom Hop; repeater stays held until release',()=>{
  const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},operatingFightFlightId:'flight'};
  const {controls,input,send}=setup(p);
  input.mountedFlight=true;input.touch=controls;
  const sent=[];input.socket.send=m=>sent.push(m);
  controls.update(p,10,{snapshot:{fightFlight:{id:'flight',health:250,rotorHP:100,grounded:false,ammo:18}}});
  // Physical element rectangle, not captured pointer target: the thumb slides
  // from the wide Bolt face into the Jump face directly above it.
  controls.buttons.jump.getBoundingClientRect=()=>({left:610,right:680,top:160,bottom:228});
  send('pointerdown',640,275,{action:'siegeWeapon',pointerId:75});
  assert.deepEqual(sent,[{type:'fightFlightFire',down:true}]);
  send('pointermove',645,245,{action:'siegeWeapon',pointerId:75});
  assert.equal(sent.some(x=>x.type==='flightHop'),false,'crossing empty gutter does not jump');
  send('pointermove',645,208,{action:'siegeWeapon',pointerId:75});
  send('pointermove',645,200,{action:'siegeWeapon',pointerId:75});
  assert.equal(sent.filter(x=>x.type==='flightHop').length,0,'crossing onto Jump never substitutes for a genuine Jump tap');
  assert.equal(sent.some(x=>x.type==='fightFlightFire'&&x.down===false),false,
    'Bolt continues firing while thumb is on Jump');
  assert.equal(input.flightFireSources.size,1);
  assert.equal(controls.movement().flightRise,false,'Bolt finger cannot silently engage climb');
  send('pointerup',645,200,{action:'siegeWeapon',pointerId:75});
  assert.deepEqual(sent.at(-1),{type:'fightFlightFire',down:false});
  assert.equal(controls.buttons.jump.classList.contains('pressed'),false);
  controls.dispose();
});

test('Bolt swipe cancellation, a new pointer, and non-Bolt drags stay independent',()=>{
  const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},operatingFightFlightId:'flight'};
  const {controls,input,send}=setup(p);
  input.mountedFlight=true;input.touch=controls;
  const sent=[];input.socket.send=m=>sent.push(m);
  controls.update(p,10,{snapshot:{fightFlight:{id:'flight',health:250,rotorHP:100,grounded:false,ammo:18}}});
  controls.buttons.jump.getBoundingClientRect=()=>({left:610,right:680,top:160,bottom:228});
  send('pointerdown',640,280,{action:'attack',pointerId:20});
  send('pointermove',640,190,{action:'attack',pointerId:20});
  send('pointerup',640,190,{action:'attack',pointerId:20});
  assert.equal(sent.filter(x=>x.type==='flightHop').length,0,'Sword aim does not synthesize Hop');
  send('pointerdown',640,280,{action:'siegeWeapon',pointerId:21});
  send('pointermove',640,194,{action:'siegeWeapon',pointerId:21});
  send('pointercancel',640,194,{action:'siegeWeapon',pointerId:21});
  assert.equal(sent.filter(x=>x.type==='flightHop').length,0,'a cancelled Bolt drag is never Hop');
  assert.equal(input.flightFireSources.size,0,'pointercancel releases the repeater');
  send('pointerdown',640,280,{action:'siegeWeapon',pointerId:22});
  send('pointermove',640,194,{action:'siegeWeapon',pointerId:22});
  assert.equal(sent.filter(x=>x.type==='flightHop').length,0,'a second Bolt finger also cannot cause Hop');
  controls.reset();
  assert.equal(input.flightFireSources.size,0);
  assert.equal(controls.jumpHeld,false);
  controls.dispose();
});

test('flight rail cannot retain input across mount loss, focus reset or another pointer', () => {
  const p = { alive: true, spell: 'fireball', position: {x:0,y:0,z:0}, operatingFightFlightId: 'flight' };
  const { input, controls, send } = setup(p);
  input.mountedFlight = true;
  input.touch = controls;
  controls.update(p, 10, { snapshot: { fightFlight: { id:'flight', health:250, rotorHP:100, grounded:true } } });
  const rail = flightRailTarget(controls);
  send('pointerdown',120,120,{target:rail,pointerId:51});
  send('pointerdown',120,220,{target:rail,pointerId:52});
  assert.equal(controls.movement().flightRise, true, 'second finger cannot seize flight rail');
  send('pointerup',120,220,{target:rail,pointerId:52});
  assert.equal(controls.movement().flightRise, true, 'unrelated lift cannot stop held rise');
  controls.reset();
  assert.equal(input.movement().flightRise, false);
  send('pointermove',120,120,{target:rail,pointerId:51});
  assert.equal(input.movement().flightRise,false,'old pointer cannot restore a cancelled climb');
  send('pointerdown',120,120,{target:rail,pointerId:53});
  controls.update({...p, operatingFightFlightId:null}, 10);
  input.mountedFlight = false;
  assert.equal(controls.movement().flightRise,false,'dismount clears flight gesture');
});


test('the existing joystick communicates charge approach without a second yellow sliding tab',()=>{
 const {controls,send}=setup({alive:true,spell:'fireball',position:{x:0,y:0,z:0}});
 const writes=[];
 controls.motionGuide.style.setProperty=(name,value)=>writes.push([name,value]);
 send('pointerdown',110,400,{target:controls.layer,pointerId:77});
 send('pointermove',110,350,{target:controls.layer,pointerId:77});
 assert.equal(controls.motionGuide.classList.contains('approaching'),true,
   'thumb near the rim indicates charge intent');
 assert.equal(controls.motionGuide.dataset.motion,'idle',
   'client thumb intent never claims authoritative Sprint');
 assert.equal(writes.some(([name])=>name==='--motion-push'),false,
   'the removed independent detent is never driven');
 send('pointermove',160,400,{target:controls.layer,pointerId:77});
 assert.equal(controls.motionGuide.classList.contains('approaching'),false,
   'sideways steering is not a forward push');
 send('pointerup',160,400,{target:controls.layer,pointerId:77});
 assert.equal(controls.motionGuide.classList.contains('approaching'),false);
 controls.dispose();
});

test('mounted Sheathe in Steel: visible only when legal, shows STEEL and WARD, hides on illegal spell or destroyed machine', () => {
  let castCalls = 0;
  let usePreparedCalls = [];
  const { controls, input, send } = setup({
    alive: true,
    spell: 'steel',
    spellReadyAt: 0,
    operatingFightFlightId: 'faf_1',
    position: { x: 0, y: 0, z: 0 },
  });
  input.cast = () => { castCalls++; };
  input.usePreparedSpell = (id) => { usePreparedCalls.push(id); };

  const snapshotAlive = {
    fightFlight: { id: 'faf_1', health: 250, mode: 'AIRBORNE', rotorHP: 100 },
  };

  // 1. Mounted with base steel: visible, STEEL label, ready
  controls.update({ alive: true, spell: 'steel', spellReadyAt: 0, operatingFightFlightId: 'faf_1' }, 10, { snapshot: snapshotAlive });
  assert.equal(controls.layer.classList.contains('mounted-steel-available'), true);
  assert.equal(controls.buttons.spell.hidden, false);
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'STEEL');
  assert.equal(controls.buttons.spell.classList.contains('fist'), false, 'Never shows FIST while mounted');
  assert.equal(controls.buttons.spell.classList.contains('cooling'), false);

  // Pressing spell invokes cast
  send('pointerdown', 10, 10, { target: controls.buttons.spell, pointerId: 80 });
  send('pointerup', 10, 10, { target: controls.buttons.spell, pointerId: 80 });
  assert.equal(castCalls, 1);

  // 2. Active ward: shows WARD and steel-ward-active pulse
  const snapshotWard = {
    fightFlight: { id: 'faf_1', health: 250, mode: 'AIRBORNE', rotorHP: 100, siegeSteel: { state: 'active', protectionUntil: 15 } },
  };
  controls.update({ alive: true, spell: 'steel', spellReadyAt: 20, operatingFightFlightId: 'faf_1' }, 10, { snapshot: snapshotWard });
  assert.equal(controls.buttons.spell.classList.contains('steel-ward-active'), true);
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'WARD');
  assert.equal(controls.buttons.spell.getAttribute('aria-disabled'), 'true');

  // 3. Cooling state: shows STEEL with cooldown timer
  controls.update({ alive: true, spell: 'steel', spellReadyAt: 14.5, operatingFightFlightId: 'faf_1' }, 10, { snapshot: snapshotAlive });
  assert.equal(controls.buttons.spell.classList.contains('cooling'), true);
  assert.equal(controls.buttons.spell.classList.contains('steel-ward-active'), false);
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'STEEL');
  assert.equal(controls.buttons.spell.querySelector('.touch-timer').textContent, '5');

  // 4. Machine destroyed: hides spell button
  const snapshotDestroyed = {
    fightFlight: { id: 'faf_1', health: 0, mode: 'DESTROYED', rotorHP: 0 },
  };
  controls.update({ alive: true, spell: 'steel', spellReadyAt: 0, operatingFightFlightId: 'faf_1' }, 10, { snapshot: snapshotDestroyed });
  assert.equal(controls.layer.classList.contains('mounted-steel-available'), false);
  assert.equal(controls.buttons.spell.hidden, true);

  // 5. Mounted with Fireball (illegal mounted spell): hidden
  controls.update({ alive: true, spell: 'fireball', spellReadyAt: 0, operatingFightFlightId: 'faf_1' }, 10, { snapshot: snapshotAlive });
  assert.equal(controls.layer.classList.contains('mounted-steel-available'), false);
  assert.equal(controls.buttons.spell.hidden, true);

  // 6. Chivalry prepared spells containing steel: exposed and casts steel on tap
  const chivalryState = {
    alive: true,
    spell: 'fireball',
    ultimate: 'chivalry',
    ultimateState: { id: 'chivalry', phase: 'active', until: 30 },
    preparedSpells: ['fireball', 'steel', 'gale'],
    operatingFightFlightId: 'faf_1',
  };
  controls.update(chivalryState, 10, { snapshot: snapshotAlive });
  assert.equal(controls.layer.classList.contains('mounted-steel-available'), true);
  assert.equal(controls.buttons.spell.hidden, false);
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'STEEL');

  send('pointerdown', 10, 10, { target: controls.buttons.spell, pointerId: 81 });
  send('pointerup', 10, 10, { target: controls.buttons.spell, pointerId: 81 });
  assert.deepEqual(usePreparedCalls, ['steel']);
});

test('Flight input safety: slider release, pointer cancellation, and lost pointer capture neutralize ascent immediately and call onInputsReleased', () => {
  const p = { alive: true, spell: 'steel', position: { x: 0, y: 0, z: 0 }, operatingFightFlightId: 'faf_safety' };
  const { input, controls, send } = setup(p);
  input.mountedFlight = true;
  input.touch = controls;
  let releasedCalls = 0;
  input.onInputsReleased = () => { releasedCalls++; };

  controls.update(p, 10, {
    snapshot: { fightFlight: { id: 'faf_safety', health: 250, rotorHP: 100, grounded: false, ammo: 18 } }
  });
  const rail = flightRailTarget(controls);

  // 1. Slider release: hold Rise, then pointerup
  send('pointerdown', 120, 120, { target: rail, pointerId: 101 });
  assert.equal(controls.movement().flightRise, true);
  assert.equal(controls.flightRail.dataset.intent, 'rise');

  send('pointerup', 120, 120, { target: rail, pointerId: 101 });
  assert.equal(controls.movement().flightRise, false, 'slider release immediately clears flightRise');
  assert.equal(controls.flightRail.dataset.intent, 'neutral');
  assert.equal(releasedCalls, 1, 'slider release invokes onInputsReleased');

  // 2. Pointer cancellation: hold Rise, then pointercancel
  send('pointerdown', 120, 120, { target: rail, pointerId: 102 });
  assert.equal(controls.movement().flightRise, true);
  assert.equal(controls.flightRail.dataset.intent, 'rise');

  send('pointercancel', 120, 120, { target: rail, pointerId: 102 });
  assert.equal(controls.movement().flightRise, false, 'pointercancel immediately clears flightRise');
  assert.equal(controls.flightRail.dataset.intent, 'neutral');
  assert.equal(releasedCalls, 2, 'pointer cancellation invokes onInputsReleased');

  // 3. Lost pointer capture: hold Rise, then lostpointercapture
  send('pointerdown', 120, 120, { target: rail, pointerId: 103 });
  assert.equal(controls.movement().flightRise, true);
  assert.equal(controls.flightRail.dataset.intent, 'rise');

  send('lostpointercapture', 120, 120, { target: rail, pointerId: 103 });
  assert.equal(controls.movement().flightRise, false, 'lostpointercapture immediately clears flightRise');
  assert.equal(controls.flightRail.dataset.intent, 'neutral');
  assert.equal(releasedCalls, 3, 'lost pointer capture invokes onInputsReleased');
});

test('Practice Tools cancels held vehicle gestures without an operate, reset or eject command',()=>{
 for(const field of ['operatingFightFlightId','operatingBallistaId','operatingRamId']){
  const p={alive:true,spell:'steel',position:{x:0,y:0,z:0},[field]:'machine'};
  const {controls,input,send}=setup(p);input.touch=controls;controls.buttons.practiceTools.hidden=false;
  input.mountedFlight=field==='operatingFightFlightId';input.mountedRam=field==='operatingRamId';
  const messages=[];input.socket.send=m=>messages.push(m);
  let opened=0;input.onAction=(action)=>{if(action==='practiceTools')opened++;};
  send('pointerdown',600,300,{action:'interact',pointerId:91});
  messages.length=0;
  send('pointerdown',30,78,{action:'practiceTools',pointerId:92});
  send('pointerup',30,78,{action:'practiceTools',pointerId:92});
  assert.equal(opened,1);assert.equal(p[field],'machine');
  assert.equal(messages.some(m=>m.type==='siegeOperate'||m.type.startsWith('practice')),false);
  assert.equal(messages.some(m=>m.type==='flightEject'&&!m.cancel),false,'held Eject cancels rather than releasing into ejection');
  send('pointerup',600,300,{action:'interact',pointerId:91});
  assert.equal(messages.some(m=>m.type==='flightEject'&&!m.cancel),false,'stale lift cannot eject from inside menu');
  controls.dispose();
 }
});

test('Flight Dash sends on touch-down, remains held off-button, and releases on lift',()=>{
 const p={alive:true,spell:'steel',prowess:100,position:{x:0,y:0,z:0},operatingFightFlightId:'f'};
 const {input,controls,send}=setup(p);
 input.mountedFlight=true;input.touch=controls;
 const sent=[];input.socket.send=packet=>sent.push(packet);
 controls.update(p,10,{snapshot:{fightFlight:{id:'f',health:250,rotorHP:100,grounded:false}}});
 send('pointerdown',710,205,{action:'dash',pointerId:71});
 assert.deepEqual(sent,[{type:'flightDash',down:true}],
   'a ready mounted Dash begins on the initial touch, without waiting for move/up');
 assert.equal(input.flightDashSources.has('touch:71'),true);
 send('pointermove',530,110,{target:controls.layer,pointerId:71});
 assert.deepEqual(sent,[{type:'flightDash',down:true}],
   'sliding the same holding finger away maintains Dash without a second request');
 assert.equal(input.flightDashSources.has('touch:71'),true);
 send('pointerup',530,110,{target:controls.layer,pointerId:71});
 assert.deepEqual(sent,[{type:'flightDash',down:true},{type:'flightDash',down:false}]);
 assert.equal(input.flightDashSources.size,0);
 controls.dispose();
});

test('sliding an existing finger onto Dash never activates it; a fresh tap does',()=>{
 for(const mounted of [false,true]){
  const p={alive:true,spell:'fireball',prowess:100,position:{x:0,y:0,z:0},
    ...(mounted?{operatingFightFlightId:'f'}:{})};
  const {input,controls,calls,send}=setup(p);
  input.touch=controls;
  const sent=[];
  if(mounted){
   input.mountedFlight=true;
   input.socket.send=packet=>sent.push(packet);
   controls.update(p,10,{snapshot:{fightFlight:{id:'f',health:250,rotorHP:100,grounded:false}}});
  }
  // A gesture started in the look region belongs to look even when its
  // physical path crosses the Dash button.
  send('pointerdown',525,250,{target:controls.layer,pointerId:80});
  send('pointermove',710,205,{target:controls.buttons.dash,pointerId:80});
  assert.equal(sent.length,0);
  assert.equal(calls.filter(([action])=>action==='dash').length,0);
  // Even a duplicate pointerdown with that already-owned ID must not steal
  // ownership (some embedded touch browsers can synthesize duplicate events).
  send('pointerdown',710,205,{action:'dash',pointerId:80});
  assert.equal(sent.length,0);
  assert.equal(calls.filter(([action])=>action==='dash').length,0);
  send('pointerup',710,205,{target:controls.layer,pointerId:80});
  send('pointerdown',710,205,{action:'dash',pointerId:81});
  if(mounted){
   assert.deepEqual(sent,[{type:'flightDash',down:true}]);
   send('pointercancel',750,210,{target:controls.layer,pointerId:81});
   assert.deepEqual(sent,[{type:'flightDash',down:true},{type:'flightDash',down:false}]);
  }else{
   assert.equal(calls.filter(([action])=>action==='dash').length,1,
     'ordinary Spellblade Dash also executes on press rather than release');
   send('pointerup',750,210,{target:controls.layer,pointerId:81});
   assert.equal(calls.filter(([action])=>action==='dash').length,1);
  }
  controls.dispose();
 }
});

test('held flight Dash aims off its button without releasing propulsion or another finger',()=>{
 const p={alive:true,spell:'steel',prowess:100,position:{x:0,y:0,z:0},operatingFightFlightId:'f'};
 const {input,controls,send}=setup(p);input.mountedFlight=true;input.touch=controls;
 const messages=[];input.socket.send=m=>messages.push(m);
 controls.update(p,10,{snapshot:{fightFlight:{id:'f',health:250,rotorHP:100,grounded:false}}});
 send('pointerdown',720,200,{action:'dash',pointerId:61});
 send('pointermove',560,120,{action:'dash',target:controls.layer,pointerId:61});
 assert.ok(input.yaw>0&&input.pitch>0,'the captured Dash finger can turn and look upward off button');
 assert.equal(input.flightDashSources.has('touch:61'),true);
 send('pointerdown',700,300,{action:'siegeWeapon',pointerId:62});
 send('pointercancel',560,120,{action:'dash',target:controls.layer,pointerId:61});
 assert.equal(input.flightDashSources.size,0);
 assert.equal(input.flightFireSources.has('touch:62'),true,'canceling Dash leaves a different held Bolt alone');
 const yaw=input.yaw;send('pointermove',450,80,{action:'dash',target:controls.layer,pointerId:61});
 assert.equal(input.yaw,yaw,'canceled pointer cannot keep steering');
 send('pointerup',700,300,{action:'siegeWeapon',pointerId:62});
 assert.equal(messages.filter(m=>m.type==='flightDash'&&m.down).length,1);
 assert.equal(messages.filter(m=>m.type==='flightDash'&&!m.down).length,1);
 controls.dispose();
});

test('Ram and Flight mounts work with no Ballista in the world',()=>{
 for(const [kind,property]of [['Ram','operatingRamId'],['Flight','operatingFightFlightId']]){
  const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},[property]:'mounted-machine'};
  const {controls}=setup(p);
  assert.doesNotThrow(()=>controls.update(p,10,{snapshot:{
    bibyeBallista:null,
    ...(kind==='Flight'?{fightFlight:{id:'mounted-machine',rotorHP:100,health:250,grounded:true}}:{})
  }}),kind+' needs no Ballista');
  assert.equal(controls.buttons.deploy.hidden,true,kind+' cannot show Ballista Deploy');
  controls.dispose();
 }
});

test('Bi-Bye-llista real pointer events keep the one Skill control and server-confirmed mode icons',()=>{
 const p={alive:true,spell:'fireball',operatingBallistaId:'siege',position:{x:0,y:0,z:0}};
 const {controls,input,send}=setup(p);
 const messages=[];input.socket.send=m=>messages.push(m);input.mountedBallista=true;
 const b={id:'siege',position:{x:0,z:0},health:500,mode:'MOBILE',weaponFocus:'UPPER',
  mainBoltLoaded:true,state:'LOADED',smallBoltReadyAt:0,coupling:'INDEPENDENT',
  skill:{id:'boltToTheOccasion',phase:'idle',readyAt:0}};
 const update=()=>controls.update(p,10,{snapshot:{bibyeBallista:b}});
 update();
 assert.equal(controls.layer.classList.contains('touch-ballista'),true);
 assert.equal(controls.buttons.attack.dataset.icon,'boltI');
 assert.equal(controls.buttons.deploy.dataset.icon,'boltII');
 assert.equal(controls.buttons.deploy.querySelector('span').textContent,'HEAVY');
 assert.equal(controls.buttons.siegeSkill.dataset.icon,'boltToTheOccasion');
 send('pointerdown',550,100,{action:'deploy',pointerId:81});
 send('pointerup',550,100,{action:'deploy',pointerId:81});
 assert.deepEqual(messages.pop(),{type:'bibyeToggleDeploy'});
 assert.equal(controls.buttons.deploy.querySelector('span').textContent,'HEAVY','a local tap cannot claim deployment');
 b.mode='DEPLOYING';update();
 assert.equal(controls.buttons.deploy.getAttribute('aria-disabled'),'true');
 const before=messages.length;
 send('pointerdown',550,100,{action:'deploy',pointerId:82});
 send('pointerup',550,100,{action:'deploy',pointerId:82});
 assert.equal(messages.length,before,'transitional input is not sent');
 b.mode='DEPLOYED';update();
 assert.equal(controls.buttons.attack.dataset.icon,'boltI');
 assert.equal(controls.buttons.siegeBoth.hidden,false,'UPPER exposes ordinary coupled volley');
 assert.equal(controls.buttons.siegeBoth.dataset.volley,'coupled');
 send('pointerdown',550,100,{action:'siegeBoth',pointerId:80});
 send('pointerup',550,100,{action:'siegeBoth',pointerId:80});
 assert.equal(messages.pop().type,'bibyeCoupledFire');
 b.weaponFocus='MAIN';update();
 assert.equal(controls.buttons.attack.dataset.icon,'boltBoth','MAIN changes the primary face, not its action');
 assert.equal(controls.buttons.attack.querySelector('span').textContent,'BOTH');
 assert.equal(controls.buttons.siegeBoth.hidden,true);
 b.weaponFocus='UPPER';update();
 assert.equal(controls.buttons.deploy.dataset.icon,'ballistaWheel');
 assert.equal(controls.buttons.deploy.querySelector('span').textContent,'MOBILE');
 assert.equal(controls.buttons.siegeWeapon.hidden,false);
 send('pointerdown',550,100,{action:'siegeWeapon',pointerId:83});
 send('pointerup',550,100,{action:'siegeWeapon',pointerId:83});
 assert.deepEqual(messages.pop(),{type:'bibyeWeaponFocus'});
 send('pointerdown',550,100,{action:'siegeSkill',pointerId:84});
 send('pointerup',550,100,{action:'siegeSkill',pointerId:84});
 assert.deepEqual(messages.pop(),{type:'siegeSkill'});
 assert.equal(controls.buttons.siegeSkill.dataset.icon,'boltToTheOccasion','tap alone does not prime UI');
 b.skill.phase='primed';update();
 assert.equal(controls.buttons.siegeSkill.dataset.icon,'boltII');
 assert.equal(controls.buttons.siegeBoth.dataset.icon,'boltBoth');
 assert.equal(controls.buttons.siegeBoth.hidden,false);
 send('pointerdown',550,100,{action:'siegeBoth',pointerId:85});
 send('pointerup',550,100,{action:'siegeBoth',pointerId:85});
 assert.deepEqual(messages.pop(),{type:'bibyeCombinedFire'});
 b.skill.boltIReleasedAt=10;update();
 assert.equal(controls.buttons.siegeBoth.hidden,true,'inter-shot preparation blocks BOTH');
 assert.equal(controls.buttons.siegeSkill.dataset.icon,'boltToTheOccasion');
 b.skill.id='coldHowTouching';b.skill.phase='idle';update();
 assert.equal(controls.buttons.siegeSkill.dataset.icon,'frostBolt');
 // Cold strengthens Bolt I, but it does not disable the independent ordinary
 // coupled mechanism. Keep the mobile carousel matched to the server command.
 assert.equal(controls.buttons.siegeBoth.hidden,false);
 assert.equal(controls.buttons.siegeBoth.dataset.volley,'coupled');
 send('pointerdown',550,100,{action:'siegeBoth',pointerId:86});
 send('pointerup',550,100,{action:'siegeBoth',pointerId:86});
 const coldCoupled=messages.pop();
 assert.equal(coldCoupled.type,'bibyeCoupledFire');
 assert.ok(Number.isFinite(coldCoupled.yaw)&&Number.isFinite(coldCoupled.pitch),
   'Cold preserves the actual coupled command aim, not just its action name');
});

test('ram Raise/Lower hold pitch; swiping outward changes ONLY that pointer to lift',()=>{
  const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},operatingRamId:'ram'};
  const {input,controls,send}=setup(p);input.mountedRam=true;input.touch=controls;
  controls.update(p,10,{snapshot:{soFistication:{id:'ram',health:1400,
    components:{Fist:{health:500}},skill:{id:'beatToThePunch',phase:'idle',readyAt:0}}}});
  send('pointerdown',650,240,{action:'jump',pointerId:110});
  let state=input.movement();
  assert.equal(state.ramPitchUp,true);
  assert.equal(state.ramRaise,false);
  assert.equal(state.jump,false,'Raise cannot become a personal Hop');
  send('pointermove',650,220,{target:controls.layer,pointerId:110});
  assert.equal(input.movement().ramPitchUp,true,'small drift keeps pitch');
  send('pointermove',650,165,{target:controls.layer,pointerId:110});
  state=input.movement();
  assert.equal(state.ramRaise,true,'outward swipe lifts upper assembly');
  assert.equal(state.ramPitchUp,false);
  send('pointermove',720,95,{target:controls.buttons.interact,pointerId:110});
  assert.equal(input.movement().ramRaise,true,'off-button holding keeps original pointer');
  send('pointerup',720,95,{target:controls.layer,pointerId:110});
  assert.equal(input.movement().ramRaise,false);
  assert.equal(input.movement().ramPitchUp,false);
  send('pointerdown',650,240,{action:'crouch',pointerId:111});
  assert.equal(input.movement().ramPitchDown,true);
  assert.equal(input.movement().crouch,false);
  send('pointermove',650,305,{target:controls.layer,pointerId:111});
  assert.equal(input.movement().ramLower,true);
  assert.equal(input.movement().ramPitchDown,false);
  send('pointercancel',650,305,{target:controls.layer,pointerId:111});
  assert.equal(input.movement().ramLower,false);
  controls.dispose();
});

test('ram simultaneous hydraulic fingers remain independent; reset releases both',()=>{
  const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},operatingRamId:'ram'};
  const {input,controls,send}=setup(p);input.mountedRam=true;input.touch=controls;
  send('pointerdown',620,200,{action:'jump',pointerId:120});
  send('pointerdown',630,340,{action:'crouch',pointerId:121});
  assert.equal(input.movement().ramPitchUp,true);
  assert.equal(input.movement().ramPitchDown,true);
  send('pointermove',620,155,{target:controls.layer,pointerId:120});
  assert.equal(input.movement().ramRaise,true);
  assert.equal(input.movement().ramPitchDown,true);
  send('pointerup',630,340,{target:controls.layer,pointerId:121});
  assert.equal(input.movement().ramPitchDown,false);
  assert.equal(input.movement().ramRaise,true);
  controls.reset();
  assert.equal(input.movement().ramRaise,false);
  assert.equal(input.movement().ramPitchUp,false);
  controls.dispose();
});

test('overlapping customized Leave never steals a Raise press or ejects the operator',()=>{
  const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},operatingRamId:'ram'};
  const {input,controls,send}=setup(p);input.mountedRam=true;input.touch=controls;
  const messages=[];input.socket.send=m=>messages.push(m);
  controls.buttons.jump.getBoundingClientRect=()=>({left:580,right:690,top:150,bottom:290});
  controls.buttons.crouch.getBoundingClientRect=()=>({left:580,right:690,top:310,bottom:430});
  // The topmost DOM element is the misplaced Leave button, but the finger
  // is physically inside Raise's customized rectangle.
  send('pointerdown',630,220,{action:'interact',pointerId:130});
  assert.equal(input.movement().ramPitchUp,true);
  assert.equal(input.movement().jump,false);
  send('pointermove',630,170,{action:'interact',pointerId:130,target:controls.layer});
  assert.equal(input.movement().ramRaise,true);
  send('pointerup',630,170,{action:'interact',pointerId:130,target:controls.layer});
  assert.equal(input.movement().ramRaise,false);
  assert.equal(messages.some(m=>m.type==='siegeOperate'),false,'Raise cannot dismount');
  controls.dispose();
});

test('ram sliding over Raise/Lower from a look gesture never acquires either hydraulic control',()=>{
 const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},operatingRamId:'ram'};
 const {controls,input,send}=setup(p);
 input.mountedRam=true;input.touch=controls;
 controls.update(p,10,{snapshot:{soFistication:{id:'ram',health:1400,
   components:{Fist:{health:500}},skill:{id:'beatToThePunch',phase:'idle',readyAt:0}}}});
 send('pointerdown',550,250,{target:controls.layer,pointerId:112});
 send('pointermove',650,175,{target:controls.buttons.jump,pointerId:112});
 assert.equal(input.movement().ramRaise,false);
 assert.equal(input.movement().ramPitchUp,false);
 assert.equal(input.movement().crouch,false);
 send('pointerup',650,175,{target:controls.layer,pointerId:112});
 controls.dispose();
});

test('one customized charge stick expands bidirectionally only for actual Beat authorization',()=>{
 const p={alive:true,spell:'fireball',position:{x:0,y:0,z:0},operatingRamId:'ram'};
 const {controls,input,send}=setup(p);input.mountedRam=true;input.touch=controls;
 const snapshot=available=>({soFistication:{id:'ram',health:1400,pressure:47,
   drivePressure:47,reverseChargeAvailable:available,charging:available,
   chargeDirection:available?-1:0,components:{Fist:{health:500}},
   skill:{id:'beatToThePunch',phase:available?'primed':'cooldown',readyAt:0}}});
 controls.update(p,10,{snapshot:snapshot(false)});
 assert.equal(controls.stickBase.classList.contains('reverse-charge-available'),false);
 controls.update(p,10,{snapshot:snapshot(true)});
 assert.equal(controls.stickBase.classList.contains('reverse-charge-available'),true);
 assert.equal(controls.stickShell.getAttribute('viewBox'),'0 0 112 212');
 send('pointerdown',120,400,{target:controls.layer,pointerId:137});
 send('pointermove',120,480,{target:controls.layer,pointerId:137});
 assert.ok(input.movement().forward<-.9,'the existing stick maps its lower channel to reverse');
 assert.equal(input.movement().sprint,true,'Skill unlocks actual backward charging input');
 controls.update(p,11,{snapshot:snapshot(false)});
 assert.equal(controls.stickBase.classList.contains('reverse-charge-available'),false);
 assert.equal(controls.stickShell.getAttribute('viewBox'),'0 0 112 162');
 assert.equal(input.movement().sprint,false,
   'expiration immediately withdraws reverse charge without a new finger event');
 assert.ok(input.movement().forward<0,'regular slow reverse remains available');
 send('pointerup',120,480,{target:controls.layer,pointerId:137});
 assert.equal(input.movement().forward,0);
 controls.dispose();
});

function valkyrieFlightFixture(){
 const p={alive:true,operatingFightFlightId:'flight-rune',ultimate:'chivalry',
   prowess:100,position:{x:0,y:4,z:0}};
 const m={id:'flight-rune',health:250,rotorHP:100,grounded:false,
   terminalDive:null,terminalDiveSpent:false,flightCharge:90,
   skill:{id:'doNotStopMyAscension',phase:'active',activeUntil:100}};
 const env=setup(p);
 env.input.mountedFlight=true;env.input.touch=env.controls;
 env.controls.layer.getBoundingClientRect=()=>({left:0,top:0,width:800,height:600});
 const positions={
  jump:[718,420],ultimate:[718,340],dash:[636,420],siegeSkill:[636,340],
 };
 for(const [action,[x,y]]of Object.entries(positions))
  env.controls.buttons[action].getBoundingClientRect=()=>({
   left:x-28,top:y-28,width:56,height:56,right:x+28,bottom:y+28});
 const update=()=>env.controls.update(p,10,{snapshot:{fightFlight:m}});
 update();
 return {...env,p,m,positions,update};
}

test('Dagaz overlays actual Flight buttons, diagonal return, stem and single crossbar',()=>{
 const e=valkyrieFlightFixture();
 assert.equal(e.controls.valkyrieEligible,true);
 assert.equal(e.controls.valkyrieStencil.hidden,false);
 assert.equal(e.controls.valkyrieStencil.classList.contains('ready'),true);
 const points=e.controls.valkyrieGeometry?.points;
 assert.deepEqual(points.slice(0,5),[
  [718,420],[718,340],[636,420],[636,340],[718,420]]);
 assert.equal(points.length,10,'five rune waypoints, diagonal return, stem and one crossbar');
 assert.deepEqual(points[5],[677,380]);
 assert.ok(points[6][1]<340,'the vertical stem ends above the upper button gap');
 assert.equal(points[7][1],points[9][1],'the final sweep stays horizontal');
 assert.notDeepEqual(points[7],points[9],'there is no closed halo');
 assert.equal(e.controls.valkyrieStencil.querySelector('svg').getAttribute('viewBox'),'0 0 800 600');
 e.controls.dispose();
});

test('one REAL continuous Dagaz pointer draws all stages and sends exactly one terminal command',()=>{
 const e=valkyrieFlightFixture();
 const sent=[];e.input.socket.send=message=>sent.push(message);
 const points=e.controls.valkyrieGeometry.points;
 e.send('pointerdown',points[0][0],points[0][1],{action:'jump',pointerId:243});
 assert.ok(e.controls.ritual,'first touch is captured at the actual Jump button');
 assert.equal(e.controls.held.size,0,'rune does not also press an ordinary button');
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  for(const t of [.2,.4,.6,.8,1]){
   e.send('pointermove',a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,
     {target:e.controls.layer,pointerId:243});
  }
  assert.equal(e.controls.ritual?.index,i,'checkpoint '+i+' reached');
 }
 assert.equal(e.controls.ritual.completed,true);
 assert.equal(e.controls.valkyrieStencil.classList.contains('complete'),true);
 assert.deepEqual(sent,[],'drawing alone cannot spend Chivalry');
 e.send('pointerup',points.at(-1)[0],points.at(-1)[1],{
   target:e.controls.layer,pointerId:243});
 assert.equal(e.controls.ritual,null);
 assert.deepEqual(sent,[{type:'flightTerminalRitual'}],
   'only finger release authorizes the single terminal command');
 e.controls.dispose();
});


test('left-first horizontal sweep arms the same Valkyrie and cancellation cannot commit',()=>{
 const e=valkyrieFlightFixture(),sent=[];
 e.input.socket.send=m=>sent.push(m);
 const points=e.controls.valkyrieGeometry.reversePoints;
 const draw=(id)=>{
   e.send('pointerdown',points[0][0],points[0][1],{action:'jump',pointerId:id});
   for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i];
     for(const t of [.25,.5,.75,1])e.send('pointermove',
       a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,
       {target:e.controls.layer,pointerId:id});
   }
   assert.equal(e.controls.ritual?.variant,'left-first');
   assert.equal(e.controls.ritual?.completed,true);
   assert.deepEqual(sent,[]);
 };
 draw(402);
 e.send('pointercancel',points.at(-1)[0],points.at(-1)[1],{target:e.controls.layer,pointerId:402});
 assert.equal(e.controls.ritual,null);
 assert.deepEqual(sent,[],'a canceled completed gesture must never spend the Ultimate');
 draw(403);
 e.send('pointerup',points.at(-1)[0],points.at(-1)[1],{target:e.controls.layer,pointerId:403});
 assert.deepEqual(sent,[{type:'flightTerminalRitual'}]);
 e.controls.dispose();
});

test('a grounded Fight-and-Flight with active Ascension and full Chivalry may draw Valkyrie',()=>{
 const e=valkyrieFlightFixture(),sent=[];
 e.input.socket.send=m=>sent.push(m);
 e.m.grounded=true;e.m.y=0;e.p.position.y=0;e.update();
 assert.equal(e.controls.valkyrieEligible,true,'airborne status is no longer a prerequisite');
 assert.equal(e.controls.valkyrieReason,'READY');
 const [x,y]=e.controls.valkyrieGeometry.points[0];
 e.send('pointerdown',x,y,{action:'jump',pointerId:403});
 assert.ok(e.controls.ritual);
 e.send('pointercancel',x,y,{target:e.controls.layer,pointerId:403});
 assert.deepEqual(sent,[]);
 e.controls.dispose();
});

test('unequipped/uncosted rune stays faint and cannot steal ordinary Jump',()=>{
 const e=valkyrieFlightFixture();
 const sent=[];e.input.socket.send=message=>sent.push(message);
 e.m.skill.phase='idle';e.update();
 assert.equal(e.controls.valkyrieEligible,false);
 assert.equal(e.controls.valkyrieStencil.hidden,false,'equipped Ascension reveals faint guide');
 assert.equal(e.controls.valkyrieStencil.classList.contains('unready'),true);
 e.send('pointerdown',718,420,{action:'jump',pointerId:245});
 assert.ok(e.controls.ritual,'visible unready guide accepts a drawn trace');
 assert.deepEqual(sent,[],'even an unready preview does not send terminal commands');
 e.send('pointerup',718,420,{action:'jump',pointerId:245});
 assert.deepEqual(sent,[{type:'flightHop'}],'ordinary short Jump is preserved');
 e.m.skill.id='fireAwayImRightHere';e.update();
 assert.equal(e.controls.valkyrieStencil.hidden,true,'other Skills have no Valkyrie guide');
 e.controls.dispose();
});

test('button relocation reprojects Dagaz and aborts stale incomplete traces safely',()=>{
 const e=valkyrieFlightFixture(),sent=[];
 e.input.socket.send=m=>sent.push(m);
 e.send('pointerdown',718,420,{action:'jump',pointerId:251});
 assert.ok(e.controls.ritual);
 // The left-handed user moves only Jump in the Flight editor.
 e.controls.buttons.jump.getBoundingClientRect=()=>({
   left:44,top:366,width:56,height:56,right:100,bottom:422});
 e.controls.applyLayout(e.controls.layouts);
 assert.equal(e.controls.ritual,null,'moving the buttons must cancel a stale gesture');
 assert.deepEqual(e.controls.valkyrieGeometry.points[0],[72,394]);
 assert.deepEqual(e.controls.valkyrieGeometry.points[1],[718,340],
   'other controls keep their actual positions');
 e.send('pointerup',718,420,{target:e.controls.layer,pointerId:251});
 assert.equal(sent.some(m=>m.type==='flightTerminalRitual'),false);
 e.controls.dispose();
});

test('Jump lights under the finger while the rune is visible, and goes out on lift or cancel',()=>{
 const e=valkyrieFlightFixture(),[x,y]=e.controls.valkyrieGeometry.points[0];
 const lit=()=>e.controls.buttons.jump.classList.contains('pressed');
 for(const end of ['pointerup','pointercancel']){
  e.send('pointerdown',x,y,{action:'jump',pointerId:611});
  assert.equal(lit(),true,'the press shows on the button');
  e.send(end,x,y,{target:e.controls.layer,pointerId:611});
  assert.equal(lit(),false,end+' puts it out');
 }
 e.controls.dispose();
});

test('a brief actual Jump tap remains a Jump even while the eligible rune is visible',()=>{
 const e=valkyrieFlightFixture(),sent=[];
 e.input.socket.send=m=>sent.push(m);
 e.send('pointerdown',718,420,{action:'jump',pointerId:248});
 e.send('pointerup',718,420,{action:'jump',pointerId:248});
 assert.deepEqual(sent,[{type:'flightHop'}]);
 e.controls.dispose();
});

test('visible but unready Dagaz visibly tracks every part of a human swipe without spending Chivalry',()=>{
 const e=valkyrieFlightFixture(),sent=[];e.input.socket.send=m=>sent.push(m);
 e.m.skill.phase='idle';e.p.prowess=45;e.update();
 const points=e.controls.valkyrieGeometry.points;
 e.send('pointerdown',points[0][0],points[0][1],{action:'jump',pointerId:302});
 assert.ok(e.controls.ritual,'tracing must not require having already activated Ascension');
 let previous=0;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  // A real finger does not hit every waypoint with pixel-perfect accuracy.
  for(const t of [.2,.43,.72,1]){
   const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
   const offset=t===1?0:4;
   e.send('pointermove',a[0]+dx*t-dy/len*offset,
    a[1]+dy*t+dx/len*offset,{pointerId:302,target:e.controls.layer});
  }
  const progress=Number(e.controls.valkyrieInk.style.strokeDasharray.split(' ')[0]);
  assert.ok(progress>previous,'stroke must illuminate continuously at checkpoint '+i);
  assert.match(e.controls.valkyrieStatus.textContent,/TRACE|CHIVALRY|ASCENSION/);
  previous=progress;
 }
 assert.equal(e.controls.ritual.completed,true,'the complete gesture may be drawn as a preview');
 assert.equal(previous,1);
 assert.deepEqual(sent,[],'unready complete geometry cannot bypass the authoritative host');
 assert.match(e.controls.valkyrieStatus.textContent,/ACTIVATE ASCENSION/);
 e.send('pointerup',points.at(-1)[0],points.at(-1)[1],{pointerId:302,target:e.controls.layer});
 assert.equal(e.controls.ritual,null);
 assert.ok(Number(e.controls.valkyrieInk.style.strokeDasharray.split(' ')[0])>.99,
   'completion glow remains visible immediately after release');
 e.controls.dispose();
});

test('Dagaz retains progress after accidental off-path thumb movement and resumes in order',()=>{
 const e=valkyrieFlightFixture(),points=e.controls.valkyrieGeometry.points;
 const events=[];e.input.socket.send=m=>events.push(m);
 e.send('pointerdown',points[0][0],points[0][1],{action:'jump',pointerId:303});
 const a=points[0],b=points[1];
 e.send('pointermove',a[0]+(b[0]-a[0])*.5,a[1]+(b[1]-a[1])*.5,
   {pointerId:303,target:e.controls.layer});
 const before=e.controls.ritual.index+e.controls.ritual.segmentProgress;
 assert.ok(before>.1);
 e.send('pointermove',10,10,{pointerId:303,target:e.controls.layer});
 assert.ok(e.controls.ritual,'off-path sample must not permanently invalidate a trace');
 assert.ok(e.controls.ritual.index+e.controls.ritual.segmentProgress>=before);
 e.send('pointermove',b[0],b[1],{pointerId:303,target:e.controls.layer});
 assert.equal(e.controls.ritual.index,1,'pointer should recover on the intended next checkpoint');
 assert.equal(events.length,0);
 e.send('pointercancel',b[0],b[1],{pointerId:303,target:e.controls.layer});
 e.controls.dispose();
});

test('browser implicit child pointer-capture transfer does not cancel a held Dagaz finger',()=>{
 const e=valkyrieFlightFixture(),points=e.controls.valkyrieGeometry.points,sent=[];
 e.input.socket.send=m=>sent.push(m);
 e.send('pointerdown',points[0][0],points[0][1],{action:'jump',pointerId:432});
 assert.ok(e.controls.ritual);
 // Native pointer capture moves from the pressed child to the layer;
 // losing the child's implicit capture bubbles through the layer.
 e.send('lostpointercapture',points[0][0],points[0][1],{
   target:e.controls.buttons.jump,pointerId:432});
 assert.ok(e.controls.ritual,'implicit capture transfer must NOT release the rune');
 const a=points[0],b=points[1];
 e.send('pointermove',a[0]+(b[0]-a[0])*.5,a[1]+(b[1]-a[1])*.5,{
   target:e.controls.layer,pointerId:432});
 assert.ok(Number(e.controls.valkyrieInk.style.strokeDasharray.split(' ')[0])>.01,
   'first real pointermove must illuminate the path after transfer');
 e.send('lostpointercapture',b[0],b[1],{target:e.controls.layer,pointerId:432});
 assert.equal(e.controls.ritual,null,'loss of the layer\'s own capture terminates gesture');
 assert.deepEqual(sent,[],'neither event may synthesize an Ultimate or Dash');
 e.controls.dispose();
});

test('forgiving Dagaz gestures light only the authored stencil, not a freehand finger blob',()=>{
 const e=valkyrieFlightFixture(),points=e.controls.valkyrieGeometry.points;
 e.send('pointerdown',points[0][0],points[0][1],
   {action:'jump',pointerId:801});
 e.send('pointermove',points[1][0],points[1][1],
   {target:e.controls.layer,pointerId:801});
 const before=e.controls.ritual.index;
 e.send('pointermove',10,10,{target:e.controls.layer,pointerId:801});
 assert.ok(e.controls.ritual.index>=before,
   'stray travel preserves the forgiving completed checkpoints');
 assert.equal(e.controls.valkyrieInk.getAttribute('d'),
   e.controls.valkyrieGeometry.path,
   'visible progress is constrained to the canonical Dagaz/crossbar only');
 assert.doesNotMatch(e.controls.valkyrieStencil.innerHTML,/touch-valkyrie-finger/,
   'no raw touch-trail SVG may paint outside the intended rune');
 e.controls.dispose();
});

test('dragging the held Full Gale + Full Lightning Ultimate thumb steers 3D teleport and releases the final look', () => {
  const {input,controls,send}=setup({
    alive:true,spell:'gale',ultimate:'one_hit_of_wonders',
    oneHitInfusions:{gale:2,lightning:2},prowess:100,
  });
  const sent=[];
  input.socket.ultimate=message=>sent.push({kind:'ultimate',message});
  input.socket.oneHitRelease=message=>sent.push({kind:'release',message});
  const finger={action:'ultimate',pointerId:73};
  send('pointerdown',590,320,finger);
  assert.equal(input.ultimateGesture,'charge','the actual Ultimate button is held');
  assert.equal(controls.held.get(73),'ultimate');
  // On real Android a button first captures its pointer, then the GAME
  // layer takes ownership. This bubbling CHILD lostcapture is NOT pointerup.
  send('lostpointercapture',590,320,{...finger,target:controls.buttons.ultimate});
  assert.equal(input.ultimateGesture,'charge','capture transfer must not prematurely teleport');
  assert.equal(sent.length,1,'no release on child lostpointercapture');
  assert.ok(controls.aim.has(73),'the same held thumb has an aim tracker');

  // Equipped Full Lightning permits LOOK immediately, even before the
  // held-state acknowledgment. There is no locked first swipe to throw away.
  input.touch=controls;
  send('pointermove',590,240,finger);
  assert.ok(input.pitch>.25,'initial drag is visible before the first snapshot');
  input.disasterThreeDAim=true;
  send('pointermove',635,90,finger);
  assert.ok(input.pitch>.6,'upward drag can aim at a point IN THE AIR');
  assert.ok(input.yaw<-.22,'sideways drag changes the azimuth');
  const pitch=input.pitch,yaw=input.yaw;
  send('pointerup',635,90,finger);
  assert.deepEqual(sent.map(s=>s.kind),['ultimate','release']);
  assert.deepEqual(sent[1].message,{cancel:false,yaw,pitch},
    'atomic release sends the FINAL directional 3D target to the host');
  assert.equal(controls.aim.has(73),false);
  assert.equal(controls.held.has(73),false);
});

test('Full Lightning WITHOUT Gale allows held-thumb free swipe and vertical view but ground-only teleport',()=>{
  const {input,controls,send}=setup({
    alive:true,spell:'fireball',ultimate:'one_hit_of_wonders',
    oneHitInfusions:{fire:0,frost:0,gale:0,lightning:2,steel:0},prowess:100,
  });
  input.touch=controls; // Production GameRuntime binds the same two objects.
  const sent=[];
  input.socket.ultimate=arg=>sent.push(['start',arg]);
  input.socket.oneHitRelease=arg=>sent.push(['release',arg]);
  const finger={action:'ultimate',pointerId:97};
  assert.equal(controls.fullLightningEquipped,true);
  assert.equal(input.disasterThreeDAim,false,'no server acknowledgment is necessary');
  send('pointerdown',630,350,finger);
  send('pointermove',690,90,finger);
  assert.ok(input.yaw<-.25,'held Ultimate thumb turns horizontally without Gale');
  assert.ok(input.pitch>.8,'held Ultimate thumb looks up without Gale');
  // Push the thumb further, all the way overhead, before any state packet.
  send('pointermove',690,-180,finger);
  assert.ok(Math.abs(input.pitch-Math.PI/2)<1e-9,
    'Full Lightning-only camera can look vertically even during initial ack latency');
  const actualYaw=input.yaw,actualPitch=input.pitch;
  // The aiming freedom never grants Full Gale's vertical MOVEMENT.
  const world={floors:[{center:[0,-.1,0],size:[200,.2,200],y:0}],solids:[]};
  const plan=planOneHitTeleport({origin:{x:0,y:0,z:0},
    yaw:actualYaw,pitch:actualPitch,allowVertical:false,holdSec:1.5,world});
  assert.equal(plan.legal,true);
  assert.equal(plan.grounded,true);
  assert.equal(plan.end.y,0,'the teleport remains ground-bound');
  send('pointerup',690,-180,finger);
  assert.deepEqual(sent.map(([kind])=>kind),['start','release']);
  assert.deepEqual(sent[1][1],{cancel:false,yaw:actualYaw,pitch:actualPitch},
    'the release packet preserves the last freely swiped direction');
});

test('Full Lightning with held Ultimate supports a separate look finger in addition to its own thumb',()=>{
  const {input,controls,send}=setup({alive:true,ultimate:'one_hit_of_wonders',
    oneHitInfusions:{gale:0,lightning:2},prowess:100});
  input.touch=controls;
  input.socket.ultimate=()=>{};
  input.socket.oneHitRelease=()=>{};
  const held={action:'ultimate',pointerId:98};
  send('pointerdown',650,390,held);
  send('pointerdown',600,270,{target:controls.layer,pointerId:99});
  assert.equal(controls.look.id,99,'second finger is an independent camera trackpad');
  send('pointermove',750,140,{target:controls.layer,pointerId:99});
  assert.ok(input.yaw<-.5&&input.pitch>.5);
  assert.equal(controls.held.get(98),'ultimate','second-finger look never releases teleport');
  send('pointerup',750,140,{target:controls.layer,pointerId:99});
  send('pointerup',650,390,held);
});

test('ordinary Ultimates cannot rotate from their button, and a cancelled Gale drag never teleports', () => {
  const {input,controls,send}=setup({alive:true,spell:'fireball',ultimate:'sunder',prowess:100});
  const releases=[];
  input.socket.ultimate=()=>{};
  input.socket.oneHitRelease=message=>releases.push(message);
  const button={action:'ultimate',pointerId:88};
  send('pointerdown',650,300,button);
  send('pointermove',530,100,button);
  assert.equal(input.yaw,0);
  assert.equal(input.pitch,0,'only an ACTUAL Full Gale Lightning charge can aim from the Ultimate thumb');
  send('pointerup',530,100,button);
  assert.deepEqual(releases,[{cancel:false,yaw:0,pitch:0}]);

  input.disasterThreeDAim=true;
  send('pointerdown',650,300,button);
  send('pointermove',650,95,button);
  assert.ok(input.pitch>.8);
  send('pointercancel',650,95,button);
  assert.equal(releases.at(-1).cancel,true,
    'a system pointer cancellation is not permission to teleport');
  assert.equal(controls.held.has(88),false);
  assert.equal(input.ultimateGesture,null);
});

test('real layer capture loss cancels the held teleport, unlike child capture transfer',()=>{
  const {input,controls,send}=setup({alive:true,spell:'gale',ultimate:'one_hit_of_wonders',prowess:100});
  const releases=[];
  input.socket.ultimate=()=>{};
  input.socket.oneHitRelease=arg=>releases.push(arg);
  const finger={action:'ultimate',pointerId:89};
  send('pointerdown',600,320,finger);
  send('lostpointercapture',600,320,{...finger,target:controls.buttons.ultimate});
  assert.equal(releases.length,0);
  send('lostpointercapture',600,320,{...finger,target:controls.layer});
  assert.deepEqual(releases,[{cancel:true,yaw:0,pitch:0}]);
  assert.equal(controls.held.has(89),false);
});

test('mobile Ballista Sweep shows the spell-style countdown from authoritative shared recovery',()=>{
 const p={alive:true,spell:'fireball',operatingBallistaId:'ballista',position:{x:0,y:0,z:0}};
 const {controls}=setup(p);
 const b={id:'ballista',x:0,y:0,z:0,health:500,mode:'MOBILE',state:'LOADED',
   skill:{id:'lookAroundAndFindOut',phase:'idle',readyAt:28},
   sweepHeavyReadyAt:14,smallBoltReadyAt:0,mainBoltLoaded:true};
 const snapshot={snapshot:{bibyeBallista:b}};
 assert.match(controls.layer.innerHTML,/data-action="siegeSweep"[^]*?<i class="touch-cooldown"><\/i><b class="touch-timer"><\/b>/,
   'SWEEP carries a real overlay and numeric timer, not just a status label');
 controls.update(p,10,snapshot);
 const button=controls.buttons.siegeSweep;
 assert.equal(button.classList.contains('cooling'),true);
 assert.equal(button.querySelector('.touch-timer').textContent,'4');
 assert.match(button.getAttribute('aria-label'),/4 seconds cooldown/);
 controls.update(p,12.5,snapshot);
 assert.equal(button.querySelector('.touch-timer').textContent,'1.5');
 controls.update(p,14,snapshot);
 assert.equal(button.classList.contains('cooling'),false);
 assert.equal(button.querySelector('.touch-timer').textContent,'');
 assert.match(button.getAttribute('aria-label'),/Sweep ready/);
 // Unmounting removes the stale cooldown tint.
 controls.update({...p,operatingBallistaId:null},14,{snapshot:{bibyeBallista:b}});
 assert.equal(button.classList.contains('cooling'),false);
 controls.dispose();
});

test('mobile mounted Jump only Hops on release; a hold becomes Rise at 170ms without a Hop',()=>{
 const pilot={alive:true,operatingFightFlightId:'ff',ultimate:'sunder',prowess:0,
   position:{x:0,y:0,z:0}};
 const {controls,input,send}=setup(pilot);
 input.mountedFlight=true;input.touch=controls;
 let hops=0;input.flightHop=()=>hops++;
 controls.update(pilot,5,{snapshot:{fightFlight:{id:'ff',health:250,rotorHP:100,grounded:true}}});
 send('pointerdown',730,420,{action:'jump',pointerId:808});
 assert.equal(hops,0,'a mere touch never commits a Hop');
 assert.equal(controls.movement().jump,false,'mounted Jump never sends the legacy desktop jump channel');
 assert.equal(controls.movement().flightRise,false,'initial touch does not rise or Hop');
 controls.flightJumpDownAt=performance.now()-135;
 assert.equal(controls.movement().flightRise,false,'a short possible tap remains neutral');
 controls.flightJumpDownAt=performance.now()-185;
 assert.equal(controls.movement().flightRise,true,'same held Jump now asks for powered ascent');
 assert.equal(input.movement().flightRise,true,'authoritative input packet carries the rise intent');
 assert.equal(hops,0,'a sustained hold never emits even an initial Hop');
 send('pointercancel',730,420,{action:'jump',pointerId:808,target:controls.layer});
 assert.equal(controls.movement().flightRise,false,'lost/cancelled finger ends powered ascent');
 assert.equal(controls.flightJumpDownAt,null);
 assert.equal(hops,0,'cancelled holds must never turn into Hop');
 controls.dispose();
});
test('held Jump takes vertical precedence over joystick Lower only until it is released',()=>{
 const pilot={alive:true,operatingFightFlightId:'ff',ultimate:'sunder',prowess:0,
   position:{x:0,y:0,z:0}};
 const {controls,input,send}=setup(pilot);input.mountedFlight=true;input.touch=controls;
 input.flightHop=()=>{};
 controls.update(pilot,5,{snapshot:{fightFlight:{id:'ff',health:250,rotorHP:100,grounded:false}}});
 controls.flightLowerHeld=true;
 send('pointerdown',730,420,{action:'jump',pointerId:810});
 assert.equal(controls.movement().flightLower,true);
 controls.flightJumpDownAt=performance.now()-185;
 assert.equal(controls.movement().flightRise,true);
 assert.equal(controls.movement().flightLower,false,'one motor never receives opposing Rise/Lower');
 send('pointerup',730,420,{action:'jump',pointerId:810});
 assert.equal(controls.movement().flightRise,false);
 assert.equal(controls.movement().flightLower,true,'joystick lower takes over on release');
 controls.dispose();
});


test('Fight-and-Flight Jump drag steers camera while held and does not Hop on release',()=>{
 const p={alive:true,position:{x:0,y:0,z:0},
  operatingFightFlightId:'ff',ultimate:'sunder',prowess:20};
 const {controls,input,send}=setup(p);input.mountedFlight=true;
 let hops=0;input.flightHop=()=>hops++;
 controls.update(p,5,{snapshot:{fightFlight:{id:'ff',health:250,rotorHP:100,grounded:false}}});
 const startYaw=input.yaw,startPitch=input.pitch;
 send('pointerdown',735,375,{action:'jump',pointerId:820});
 send('pointermove',661,344,{action:'jump',pointerId:820});
 assert.notEqual(input.yaw,startYaw,'held Jump swipe must turn the camera horizontally');
 assert.notEqual(input.pitch,startPitch,'held Jump swipe must pitch the camera');
 assert.equal(controls.flightJumpDragged,true);
 controls.flightJumpDownAt=performance.now()-210;
 assert.equal(controls.movement().flightRise,true);
 send('pointerup',661,344,{action:'jump',pointerId:820});
 assert.equal(hops,0,'steering and holding Jump must not issue a Hop on release');
 assert.equal(controls.movement().flightRise,false);
 controls.dispose();
});
test('short, stationary flight Jump release emits exactly one Hop; cancellation does not',()=>{
 const p={alive:true,position:{x:0,y:0,z:0},operatingFightFlightId:'ff'};
 const {controls,input,send}=setup(p);input.mountedFlight=true;
 const calls=[];input.flightHop=()=>calls.push('hop');
 controls.update(p,5,{snapshot:{fightFlight:{id:'ff',health:250,rotorHP:100,grounded:true}}});
 send('pointerdown',734,374,{action:'jump',pointerId:821});
 assert.equal(calls.length,0);
 send('pointerup',734,374,{action:'jump',pointerId:821});
 assert.deepEqual(calls,['hop']);
 send('pointerdown',734,374,{action:'jump',pointerId:822});
 send('pointercancel',734,374,{action:'jump',pointerId:822,target:controls.layer});
 assert.deepEqual(calls,['hop']);
 controls.dispose();
});


test('Flight Jump look remains available even when an Ascension rune guide is visible',()=>{
 const e=valkyrieFlightFixture(),sent=[];
 e.input.socket.send=m=>sent.push(m);
 const start=e.controls.valkyrieGeometry.points[0];
 e.send('pointerdown',start[0],start[1],{action:'jump',pointerId:886});
 assert.ok(e.controls.ritual,'the rune guide may initially recognize Jump');
 const before=e.input.yaw;
 e.send('pointermove',start[0]-145,start[1]+6,
  {action:'jump',pointerId:886});
 assert.equal(e.controls.ritual,null,'off-rune Jump drag yields to ordinary look');
 assert.notEqual(e.input.yaw,before,'the same finger turns the view without releasing Jump');
 e.controls.flightJumpDownAt=performance.now()-210;
 assert.equal(e.controls.movement().flightRise,true);
 e.send('pointerup',start[0]-145,start[1]+6,
  {action:'jump',pointerId:886});
 assert.equal(sent.some(m=>m.type==='flightHop'),false,
  'a camera-dragged Jump is not a tap-Hop, even with the rune guide');
 e.controls.dispose();
});

test('DRAG-OON Operator touch controls cover Spray, Steam, Leap charge + Rise, Camp Fire 4 states, Flight suspension, Rite, evac & clean restoration',()=>{
 const db = {
  id: 'dg-touch-1', kind: 'dragoon', mode: 'ACTIVE', health: 1800, maxHealth: 2200,
  fuel: 80, fuelMax: 100, heat: 25, grounded: true,
  skill: { id: 'flightLikeHell', phase: 'idle', readyAt: 0 },
  leap: null, leapReadyAt: 0, steamReadyAt: 0, campFireReadyAt: 0,
  infusions: { tiers: { gale: 2 }, counts: { gale: 2 } },
  campFire: null, flightLikeHell: null, rite: null,
  riteCommitments: {}, riteStatus: { eligible: false, committedCount: 0, participantCount: 3 },
  components: { Cannons: { health: 480 }, Drive: { health: 540 } },
 };
 const p = {
  id: 'op-t', alive: true, spell: 'fireball', ultimate: 'chivalry', prowess: 100,
  position: { x: 0, y: 0, z: 0 }, operatingDragOonId: 'dg-touch-1',
 };
 const { controls, input, send } = setup(p);
 input.mountedDragOon = true;
 const sent = [];
 input.socket.send = (m) => sent.push(m);
 controls.socket = input.socket;

 controls.update(p, 10, { snapshot: { machines: [db] } });
 assert.equal(controls.layer.classList.contains('touch-dragoon'), true);
 assert.equal(controls.layer.classList.contains('touch-dragoon-operator'), true);
 assert.equal(controls.buttons.attack.hidden, false);
 assert.equal(controls.buttons.attack.querySelector('span').textContent, 'SPRAY');
 assert.equal(controls.buttons.guard.querySelector('span').textContent, 'STEAM');
 assert.equal(controls.buttons.jump.querySelector('span').textContent, 'LEAP');
 assert.equal(controls.buttons.crouch.querySelector('span').textContent, 'CAMP');
 assert.equal(controls.buttons.siegeSkill.querySelector('span').textContent, 'FLIGHT');
 assert.equal(controls.buttons.siegeSkill.getAttribute('aria-disabled'), 'true', 'Flight Like Hell unavailable while grounded');
 assert.equal(controls.buttons.ultimate.dataset.icon, 'riteOfAscension', 'Mobile Rite uses bespoke Rite of Ascension icon');
 assert.equal(controls.buttons.spell.hidden, true);
 assert.equal(controls.buttons.dash.hidden, true);
 assert.equal(controls.buttons.technique.hidden, true);

 // Held Leap charges -> pointercancel cleanly sends release down:false so Leap never sticks
 send('pointerdown', 600, 300, { action: 'jump', pointerId: 901 });
 assert.ok(sent.some(m => m.type === 'dragOonLeap' && m.down === true));
 assert.equal(controls.movement().jump, true);
 send('pointercancel', 600, 300, { action: 'jump', pointerId: 901, target: controls.layer });
 assert.ok(sent.some(m => m.type === 'dragOonLeap' && m.down === false));
 assert.equal(controls.movement().jump, false);

 // Leap charging percentage display
 db.leap = { phase: 'charging', charge: 0.68 };
 controls.update(p, 10.2, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.jump.querySelector('span').textContent, '68%');
 assert.equal(controls.buttons.jump.classList.contains('charging'), true);

 // Airborne + Full Gale + Flight Like Hell -> Jump shows RISE, Skill shows BURNING vs PAUSED
 db.leap = null; db.grounded = false;
 db.flightLikeHell = { active: true, sessionActive: true };
 controls.update(p, 10.5, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.jump.querySelector('span').textContent, 'RISE');
 assert.equal(controls.buttons.siegeSkill.querySelector('span').textContent, 'BURNING');
 db.flightLikeHell = { active: false, sessionActive: true };
 controls.update(p, 10.7, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.siegeSkill.querySelector('span').textContent, 'PAUSED');
 assert.equal(controls.buttons.siegeSkill.classList.contains('skill-suspended'), true);
 assert.equal(controls.buttons.crouch.getAttribute('aria-disabled'), 'true', 'Camp Fire unavailable while airborne');
 assert.equal(controls.buttons.crouch.classList.contains('is-disabled'), true);
 assert.equal(controls.buttons.crouch.hidden, false, 'Camp Fire keeps its control position while airborne');
 assert.equal(controls.buttons.jump.getAttribute('aria-disabled'), 'true', 'Leap unavailable midair without active Full Gale Rise');
 db.skill = { id: 'razeThePasture', phase: 'idle', readyAt: 0 };
 db.flightLikeHell = null;
 controls.update(p, 10.8, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.siegeSkill.getAttribute('aria-disabled'), 'true', 'Raze the Pasture unavailable while airborne');

 // Camp Fire: open -> LIT -> OUT (extinguished-sealed still tappable!) -> OPENING
 db.grounded = true; db.flightLikeHell = null;
 db.campFire = { active: true, sealed: true, flamesActive: true };
 controls.update(p, 11, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.crouch.querySelector('span').textContent, 'LIT');
 db.campFire = { active: true, sealed: true, flamesActive: false };
 controls.update(p, 11.2, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.crouch.querySelector('span').textContent, 'OUT');
 assert.equal(controls.buttons.crouch.getAttribute('aria-disabled'), 'false', 'extinguished Camp Fire remains reopenable');
 send('pointerdown', 180, 180, { action: 'crouch', pointerId: 902 });
 assert.ok(sent.some(m => m.type === 'dragOonCampFire'));
 send('pointerup', 180, 180, { action: 'crouch', pointerId: 902 });
 db.campFire = { active: true, sealed: true, flamesActive: false, reopeningAt: 12.1 };
 controls.update(p, 11.4, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.crouch.querySelector('span').textContent, 'OPENING');

 // Hidden buttons never intercept touch input (e.g. hidden Dash)
 const dashTapCount = sent.length;
 send('pointerdown', 400, 300, { action: 'dash', pointerId: 903 });
 assert.equal(controls.held.has(903), false, 'hidden dash button cannot capture pointer');
 assert.equal(sent.length, dashTapCount);

 // Leaving DRAG-OON restores ordinary Spellblade controls cleanly, and reboarding restores bespoke Rite SVG
 input.mountedDragOon = false;
 controls.update({ ...p, operatingDragOonId: null }, 13, { snapshot: { machines: [] } });
 assert.equal(controls.layer.classList.contains('touch-dragoon'), false);
 assert.equal(controls.buttons.attack.querySelector('span').textContent, 'ATTACK');
 assert.equal(controls.buttons.jump.querySelector('span').textContent, 'JUMP');
 assert.equal(controls.buttons.crouch.querySelector('span').textContent, 'CROUCH');
 assert.equal(controls.buttons.spell.hidden, false);
 assert.equal(controls.buttons.ultimate.dataset.icon, 'chivalry');
 input.mountedDragOon = true;
 db.skill = { id: 'flightLikeHell', phase: 'idle', readyAt: 0 };
 controls.update(p, 13.2, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.ultimate.dataset.icon, 'riteOfAscension');
 assert.ok(controls.buttons.ultimate.querySelector('svg')?.innerHTML?.includes(ICONS.riteOfAscension.slice(0, 60)), 'Reboarding restores actual riteOfAscension SVG paths');
 controls.dispose();
});

test('DRAG-OON Passenger touch hides operator weapons/stick, keeps equipped spell, enforces Camp Fire aperture seal, and preserves Steel',()=>{
 const db = {
  id: 'dg-pax-1', kind: 'dragoon', mode: 'ACTIVE', health: 1900, maxHealth: 2200,
  fuel: 90, fuelMax: 100, heat: 30, grounded: true,
  skill: { id: 'flightLikeHell', phase: 'idle', readyAt: 0 },
  campFire: null, rite: null,
  riteCommitments: {}, riteStatus: { eligible: false, committedCount: 0, participantCount: 2 },
 };
 const pax = {
  id: 'pax-t', alive: true, spell: 'frostfire', spellReadyAt: 0, ultimate: 'chivalry', prowess: 100,
  position: { x: 0, y: 0, z: 0 }, aboardDragOonId: 'dg-pax-1', dragOonStation: 0,
 };
 const { controls, input, calls, send } = setup(pax);
 input.aboardDragOon = true;
 controls.socket = input.socket;

 controls.update(pax, 10, { snapshot: { machines: [db] } });
 assert.equal(controls.layer.classList.contains('touch-dragoon-passenger'), true);
 assert.equal(controls.stickBase.hidden, true);
 assert.equal(controls.buttons.attack.hidden, true);
 assert.equal(controls.buttons.guard.hidden, true);
 assert.equal(controls.buttons.jump.hidden, true);
 assert.equal(controls.buttons.crouch.hidden, true);
 assert.equal(controls.buttons.siegeSkill.hidden, true);
 assert.equal(controls.buttons.spell.hidden, false);
 assert.equal(controls.buttons.spell.dataset.spell, 'frostfire');
 assert.equal(controls.buttons.spell.getAttribute('aria-disabled'), 'false');

 send('pointerdown', 600, 300, { action: 'spell', pointerId: 910 });
 send('pointerup', 600, 300, { action: 'spell', pointerId: 910 });
 assert.ok(calls.some(c => c[0] === 'cast'), 'open aperture allows passenger equipped spell cast');

 // Camp Fire sealed blocks Frostfire while preserving Sheathe in Steel!
 db.campFire = { active: true, sealed: true, flamesActive: true };
 controls.update(pax, 10.2, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.spell.querySelector('span').textContent, 'SEALED');
 assert.equal(controls.buttons.spell.getAttribute('aria-disabled'), 'true');
 const callsBeforeSealed = calls.length;
 send('pointerdown', 600, 300, { action: 'spell', pointerId: 911 });
 send('pointerup', 600, 300, { action: 'spell', pointerId: 911 });
 assert.equal(calls.length, callsBeforeSealed, 'sealed aperture refuses non-Steel spell cast');

 controls.update({ ...pax, spell: 'steel' }, 10.4, { snapshot: { machines: [db] } });
 assert.equal(controls.buttons.spell.dataset.spell, 'steel');
 assert.equal(controls.buttons.spell.getAttribute('aria-disabled'), 'false');
 send('pointerdown', 600, 300, { action: 'spell', pointerId: 912 });
 send('pointerup', 600, 300, { action: 'spell', pointerId: 912 });
 assert.equal(calls.length, callsBeforeSealed + 1, 'Sheathe in Steel still casts inside sealed Camp Fire');
 controls.dispose();
});

test('Mounting & leaving DRAG-OON across all roles cleanly restores Dash, Sprint, Technique, Gauntlet, and Weapon controls', () => {
  const db = {
    id: 'dg-rest-1', kind: 'dragoon', mode: 'ACTIVE', health: 2200, maxHealth: 2200,
    fuel: 100, fuelMax: 100, heat: 0, grounded: true,
    skill: { id: 'flightLikeHell', phase: 'idle', readyAt: 0 },
    campFire: null, rite: null,
    riteCommitments: {}, riteStatus: { eligible: false, committedCount: 0, participantCount: 1 },
  };
  const basePlayer = {
    id: 'rest-p', alive: true, spell: 'fireball', spellReadyAt: 0, dashReadyAt: 0,
    technique: 'whirl_wind', swordTechniqueReadyAt: 0, ultimate: 'sunder', prowess: 40,
    position: { x: 0, y: 0, z: 0 },
  };
  const { controls, input, calls, send } = setup(basePlayer);
  controls.socket = input.socket;
  controls.setGauntletButton(true);
  controls.applyLayout({ onFoot: { dash: { x: 0.14, y: -0.22 } } });

  // 1. Enter DRAG-OON Operator -> hidden controls stay unreachable
  input.mountedDragOon = true;
  controls.update({ ...basePlayer, operatingDragOonId: 'dg-rest-1' }, 10, { snapshot: { machines: [db] } });
  for (const hidden of ['dash', 'sprint', 'gauntlet', 'technique', 'spell']) {
    assert.equal(controls.buttons[hidden].hidden, true, `Operator hides ${hidden}`);
  }

  // 2. Exit Operator -> On Foot (Dash/Sprint/Technique/Gauntlet/Spell all restored & Dash fires!)
  input.mountedDragOon = false;
  controls.update({ ...basePlayer }, 11, { snapshot: { machines: [db] } });
  for (const restored of ['attack', 'guard', 'dash', 'jump', 'crouch', 'sprint', 'spell', 'ultimate', 'technique', 'gauntlet', 'siegeView']) {
    assert.equal(controls.buttons[restored].hidden, false, `Exiting Operator must unhide ${restored}`);
  }
  assert.equal(controls.layer.classList.contains('gauntlet-on'), true, 'Gauntlet setting preserved after DRAG-OON exit');
  assert.equal(controls.buttons.attack.querySelector('span').textContent, 'ATTACK');
  assert.equal(controls.buttons.guard.querySelector('span').textContent, 'GUARD');
  assert.equal(controls.buttons.jump.querySelector('span').textContent, 'JUMP');
  assert.equal(controls.buttons.crouch.querySelector('span').textContent, 'CROUCH');
  assert.equal(controls.buttons.technique.querySelector('span').textContent, 'CUT');
  assert.equal(controls.buttons.spell.dataset.spell, 'fireball');

  const preDash = calls.length;
  send('pointerdown', 620, 320, { action: 'dash', pointerId: 951 });
  send('pointerup', 620, 320, { action: 'dash', pointerId: 951 });
  assert.ok(calls.slice(preDash).some((c) => c[0] === 'dash'), 'Restored Dash button activates Dash');

  const origTechnique = input.technique.bind(input);
  const origGauntlet = input.gauntlet.bind(input);
  const actions = [];
  input.socket.gauntlet = (...args) => actions.push(['socket.gauntlet', ...args]);
  input.socket.technique = (...args) => actions.push(['socket.technique', ...args]);
  input.technique = (active, source) => { actions.push(['technique', active, source]); return origTechnique(active, source); };
  input.gauntlet = (...args) => { actions.push(['gauntlet', ...args]); return origGauntlet(...args); };

  const preTech = actions.length;
  send('pointerdown', 610, 320, { action: 'technique', pointerId: 952 });
  send('pointerup', 610, 320, { action: 'technique', pointerId: 952 });
  assert.ok(actions.slice(preTech).some((c) => c[0] === 'technique' && c[1] === true), 'Restored Technique button activates Whirl/Riposte');

  const preFist = actions.length;
  send('pointerdown', 600, 320, { action: 'gauntlet', pointerId: 953 });
  send('pointerup', 600, 320, { action: 'gauntlet', pointerId: 953 });
  assert.ok(actions.slice(preFist).some((c) => c[0] === 'gauntlet'), 'Restored Gauntlet button activates Fist');

  // 3. Board as Passenger during SEALED Camp Fire -> then Leave On Foot -> all weapon + movement controls restored!
  input.aboardDragOon = true;
  db.campFire = { active: true, sealed: true, flamesActive: true };
  controls.update({ ...basePlayer, aboardDragOonId: 'dg-rest-1', dragOonStation: 1 }, 12, { snapshot: { machines: [db] } });
  assert.equal(controls.stickBase.hidden, true);
  assert.equal(controls.buttons.attack.hidden, true);
  assert.equal(controls.buttons.spell.querySelector('span').textContent, 'SEALED');

  input.aboardDragOon = false;
  controls.update({ ...basePlayer }, 13, { snapshot: { machines: [db] } });
  assert.equal(controls.stickBase.hidden, false, 'Leaving Passenger restores movement joystick');
  for (const restored of ['attack', 'guard', 'dash', 'jump', 'crouch', 'sprint', 'spell', 'ultimate', 'technique', 'gauntlet']) {
    assert.equal(controls.buttons[restored].hidden, false, `Leaving Passenger must restore ${restored}`);
  }
  assert.notEqual(controls.buttons.spell.querySelector('span').textContent, 'SEALED', 'Leaving sealed Passenger clears SEALED label');
  assert.equal(controls.buttons.spell.getAttribute('aria-disabled'), 'false');

  const preSpell = calls.length;
  send('pointerdown', 600, 300, { action: 'spell', pointerId: 954 });
  send('pointerup', 600, 300, { action: 'spell', pointerId: 954 });
  assert.ok(calls.slice(preSpell).some((c) => c[0] === 'cast'), 'Restored Spell casts normally on foot');

  // 4. Death while operating DRAG-OON -> Respawn on foot + previewEditMode roundtrip + Practice remount
  input.mountedDragOon = true;
  controls.update({ ...basePlayer, operatingDragOonId: 'dg-rest-1' }, 14, { snapshot: { machines: [db] } });
  input.mountedDragOon = false;
  controls.update({ ...basePlayer, alive: false, operatingDragOonId: null }, 15, { snapshot: { machines: [db] } });
  assert.equal(controls.layer.classList.contains('touch-dragoon'), false, 'Death clears touch-dragoon class');
  controls.update({ ...basePlayer, alive: true, operatingDragOonId: null }, 16, { snapshot: { machines: [db] } });
  assert.equal(controls.buttons.dash.hidden, false, 'Respawn restores Dash');
  assert.equal(controls.buttons.sprint.hidden, false, 'Respawn restores Sprint');

  // Direct previewEditMode('dragOon') -> previewEditMode(null) leaves no leaked hidden controls
  controls.previewEditMode('dragOon');
  assert.equal(controls.buttons.dash.hidden, true);
  controls.previewEditMode(null);
  assert.equal(controls.buttons.dash.hidden, false, 'Exiting previewEditMode restores Dash');

  // Verify Dash custom user layout rule wasn't erased across transitions
  assert.equal(controls.layouts.onFoot?.dash?.x, 0.14);
  controls.dispose();
});

test('Medescision on touch: Skill labels, LEAVE & VIEW in Siege Blades + Practice, MOUNT on foot, and full stick without handbrake', () => {
  const p = { alive: true, spell: 'fireball', position: { x: 0, y: 0, z: 0 }, operatingMedescisionId: 'med1' };
  const { input, controls, send } = setup(p);
  input.touch = controls;
  const med = { id: 'med1', x: 0, y: 0, z: 0, health: 600, maxHealth: 600, mode: 'MOBILE', skillId: 'dontTakeItOut', grounded: true, handbrake: false,
    harpoon: { state: 'ready' }, spearer: {}, supply: 220, charge: 100, leapIn: 0, leapTotal: 1.8 };
  controls.update(p, 10, { snapshot: { mode: 'SIEGE_BLADES', medescisions: [med] } });
  const label = (action) => controls.buttons[action].querySelector('span').textContent;
  assert.equal(label('siegeSkill'), 'NO HOOK', 'Don\'t Take It Out! waits on a hook');
  assert.ok(controls.buttons.siegeSkill.classList.contains('med-blocked'), 'and looks it');
  assert.equal(label('attack'), 'HARPOON');
  assert.equal(label('sprint'), 'BRAKE');
  assert.equal(controls.buttons.interact.hidden, false, 'Siege Blades allows dismounting Medescision');
  assert.equal(controls.buttons.siegeView.hidden, false, 'Medescision exposes Gunner/3P VIEW toggle on touch');
  controls.update(p, 10, { snapshot: { mode: 'SIEGE_BLADES', medescisions: [{ ...med, harpoon: { state: 'embedded', winding: false } }] } });
  assert.equal(label('siegeSkill'), 'PRONGS', 'hooked: ready to open its prongs');
  controls.update(p, 10, { snapshot: { mode: 'PRACTICE', medescisions: [med] } });
  assert.equal(controls.buttons.interact.hidden, false, 'Practice lets the operator step down');
  // Standing on foot beside an empty Medescision shows MOUNT targeting medescision
  const onFoot = { alive: true, spell: 'fireball', position: { x: 0, y: 0, z: -2.5 } };
  controls.update(onFoot, 10, { snapshot: { mode: 'PRACTICE', medescision: { ...med, operatorId: null } } });
  assert.equal(controls.buttons.interact.hidden, false, 'on foot beside Medescision shows MOUNT');
  assert.equal(label('interact'), 'MOUNT');
  assert.equal(controls.buttons.interact.dataset.mountTarget, 'medescision');
  // Switch back mounted to test stick + handbrake independence
  controls.update(p, 10, { snapshot: { mode: 'PRACTICE', medescisions: [med] } });
  // the stick pushed to its edge drives; it does not pull the handbrake
  const stick = { target: controls.layer };
  send('pointerdown', 100, 400, stick);
  send('pointermove', 100, 330, stick);
  assert.equal(input.movement().forward, 1);
  assert.equal(input.movement().sprint, false, 'full forward is full speed');
  send('pointerup', 100, 330, stick);
  send('pointerdown', 600, 300, { action: 'sprint', pointerId: 4 });
  assert.equal(input.movement().sprint, true, 'BRAKE held: the handbrake');
  send('pointerup', 600, 300, { action: 'sprint', pointerId: 4 });
  assert.equal(input.movement().sprint, false);
});

test('tutorial hides the Sword Technique button, gates technique input, and restores both in Practice and matches', () => {
  const { controls, input } = setup({ id: 'p1', alive: true, technique: 'rigid_riposte', spell: 'fireball' });
  const local = { id: 'p1', alive: true, technique: 'rigid_riposte', spell: 'fireball', ultimate: 'chivalry', prowess: 0 };
  controls.update(local, 10, { practice: false, snapshot: { tutorial: true, mode: 'PRACTICE' } });
  assert.equal(controls.buttons.technique.hidden, true, 'technique button is hidden during tutorial');
  assert.equal(controls.buttons.attack.hidden, false, 'unrelated on-foot buttons remain visible');

  controls.update(local, 10.1, { practice: true, snapshot: { tutorial: false, mode: 'PRACTICE' } });
  assert.equal(controls.buttons.technique.hidden, false, 'technique button restores outside tutorial');

  const sent = [];
  input.socket.technique = (held) => sent.push(held);
  input.tutorialActive = true;
  input.technique(true, 'KeyX');
  input.technique(true, 'binding');
  assert.deepEqual(sent, [], 'keybinds cannot activate Sword Technique during tutorial');

  input.tutorialActive = false;
  input.technique(true, 'KeyX');
  assert.deepEqual(sent, [true], 'Sword Technique keybind activates normally outside tutorial');
  input.technique(false, 'KeyX');
});

test('Restless Day mobile touch exposes interact for taking, placing, and retrieving siege ladders', () => {
  const local = { id: 'att-1', team: 'ATTACKERS', alive: true, spell: 'fireball', position: { x: -10, y: 0, z: -68 }, restlessCarrying: null };
  const { controls, input, send } = setup(local);
  input.touch = controls;
  const messages = [];
  input.socket.send = (m) => messages.push(m);
  const label = () => controls.buttons.interact.querySelector('span').textContent;

  controls.update(local, 10, {
    snapshot: {
      mode: 'RESTLESS_DAY',
      modeState: {
        phase: 0,
        ladders: [{ id: 'ladder-a', state: 'available', wall: null, position: { x: -10, y: 0, z: -68 } }],
      },
    },
  });
  assert.equal(controls.buttons.interact.hidden, false, 'LADDER button appears beside available ladder');
  assert.equal(label(), 'LADDER');
  assert.equal(controls.buttons.interact.dataset.mountTarget, undefined);
  send('pointerdown', 600, 300, { action: 'interact', pointerId: 71 });
  send('pointerup', 600, 300, { action: 'interact', pointerId: 71 });
  assert.deepEqual(messages, [{ type: 'siegeOperate' }]);

  const carryingAway = { ...local, position: { x: -8, y: 0, z: -50 }, restlessCarrying: 'ladder-a' };
  controls.update(carryingAway, 11, {
    snapshot: {
      mode: 'RESTLESS_DAY',
      modeState: { phase: 0, ladders: [{ id: 'ladder-a', state: 'carrying', wall: null, position: { x: -8, y: 1.4, z: -50 } }] },
    },
  });
  assert.equal(controls.buttons.interact.hidden, false);
  assert.equal(label(), 'DROP');
  assert.ok(controls.layer.classList.contains('restless-carrying'));

  const carryingAtWall = { ...local, position: { x: -6, y: 0, z: -31 }, restlessCarrying: 'ladder-a' };
  controls.update(carryingAtWall, 12, {
    snapshot: {
      mode: 'RESTLESS_DAY',
      modeState: { phase: 0, ladders: [{ id: 'ladder-a', state: 'carrying', wall: null, position: { x: -6, y: 1.4, z: -31 } }] },
    },
  });
  assert.equal(label(), 'PLACE');

  const atDeployedTop = { ...local, position: { x: -6, y: 6, z: -24 }, restlessCarrying: null };
  controls.update(atDeployedTop, 13, {
    snapshot: {
      mode: 'RESTLESS_DAY',
      modeState: { phase: 1, ladders: [{ id: 'ladder-a', state: 'deployed', wall: 0, position: { x: -6, y: 0, z: -31 } }] },
    },
  });
  assert.equal(controls.buttons.interact.hidden, false);
  assert.equal(label(), 'TAKE');
  controls.dispose();
});

test('a mounted Skill button drains over its real cooldown, Practice ∞ or not (not the yard\'s short reload)',()=>{
 const p={alive:true,spell:'fireball',operatingBallistaId:'bow',position:{x:0,y:0,z:0}},{controls}=setup(p);
 // the yard: Bolt II reloads in its 0.3 s gate, the Skill still has 12 of its 24 s to run
 const b={id:'bow',x:0,y:0,z:0,health:650,mode:'DEPLOYED',mainBoltLoaded:true,reloadSec:.3,
   skill:{id:'boltToTheOccasion',phase:'idle',readyAt:22}};
 const shades=(button)=>{const seen={};button.style.setProperty=(k,v)=>{seen[k]=Number(v);};return seen;};
 const seen=shades(controls.buttons.siegeSkill),shade=()=>seen['--cooldown'];
 controls.update(p,10,{snapshot:{mode:'PRACTICE',bibyeBallista:b}});
 assert.ok(Math.abs(shade()-.5)<1e-6,'half its cooldown left: half shaded');
 controls.update(p,16,{snapshot:{mode:'PRACTICE',bibyeBallista:b}});
 assert.ok(Math.abs(shade()-.25)<1e-6,'and draining');
 // Medescision's Skill shades over its own cooldown too
 const m={alive:true,spell:'fireball',operatingMedescisionId:'med',position:{x:0,y:0,z:0}},rig=setup(m);
 const med={id:'med',x:0,y:0,z:0,health:400,mode:'ACTIVE',skillId:'dontTakeItOut',harpoon:{state:'ready',entrenchIn:5}};
 const medSeen=shades(rig.controls.buttons.siegeSkill);
 rig.controls.update(m,10,{snapshot:{mode:'PRACTICE',medescisions:[med]}});
 assert.ok(medSeen['--cooldown']>0,'Don\'t Take It Out! shades while it cools');
});

test('holding the gold cap while arming leaves the realm for a deliberate second pull',()=>{
  const local={alive:true,grounded:true,spell:'fireball',ultimate:'chivalry',ultimateState:{id:'chivalry',phase:'active',startedAt:0,until:30,champion:{spent:{}}}};
  const {input,controls,send}=setup(local);
  input.touch=controls;
  const stick={target:controls.layer};
  send('pointerdown',100,400,stick);
  send('pointermove',100,344,stick);
  assert.equal(input.movement().sprint,false);
  send('pointermove',100,316,stick);
  assert.equal(input.movement().sprint,true);
  assert.equal(input.movement().realmSprint,false);
  local.ultimateState.champion.exemplifyArmed=true;
  controls.update(local,10);
  assert.equal(input.movement().realmSprint,false);
  assert.equal(controls.plungeOffered,true);
  assert.equal(controls.buttons.spell.dataset.face,'projectedBlade:BLADE');
  send('pointermove',100,270,stick);
  assert.equal(input.movement().realmSprint,true);
  send('pointermove',100,316,stick);
  assert.equal(input.movement().realmSprint,false);
  assert.equal(input.movement().sprint,true);
  send('pointerup',100,316,stick);
});

test('a right tap exits the realm while a look drag or cancelled touch keeps travelling',()=>{
  const champion = {spent:{sprint:true},act:{kind:'sprint',at:9,until:20}};
  const local = {alive:true,grounded:true,spell:'fireball',ultimate:'chivalry',
    ultimateState:{id:'chivalry',phase:'active',startedAt:0,until:30,champion}};
  const {controls,send,calls} = setup(local);
  const target = controls.layer;
  send('pointerdown',620,300,{target});
  send('pointermove',705,280,{target});
  send('pointerup',620,300,{target});
  send('pointerdown',620,300,{target});
  send('pointercancel',620,300,{target});
  assert.equal(calls.filter(([id])=>id==='attack').length,0);
  send('pointerdown',620,300,{target});
  send('pointerup',623,299,{target});
  assert.deepEqual(calls.filter(([id])=>id==='attack'),[['attack',true],['attack',false]]);
});
