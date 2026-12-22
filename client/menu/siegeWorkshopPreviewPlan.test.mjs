import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SO_FIST_V26 } from '../../scripts/assemble-so-fist-v26.mjs';
import { DRAG_OON_ASSETS } from '../worlds/DragOonRenderer.mjs';
import { SIEGE_SKILL_OPTIONS } from '../../shared/src/siegeLoadout.mjs';
import { SIEGE_DEMOS, demoFrame } from './siegeWorkshopPreviewPlan.mjs';

const MACHINES = {
  soFist: ['longArmToTheJaw', 'beatToThePunch', 'hellpingHand', 'ramFingerFlick'],
  biBye: ['coldHowTouching', 'boltToTheOccasion', 'lookAroundAndFindOut'],
  fightFlight: ['doNotStopMyAscension', 'narrowToOne', 'fireAwayRightHere'],
  medescision: ['dontTakeItOut', 'spearerOfBadNews', 'infucision'],
  dragOon: ['razeThePasture', 'flightLikeHell', 'campFire', 'brimmingWithPotential'],
};
// the hull of each machine, as it rests: how far it reaches forward of its middle, less the arm it strikes with
const NOSE = { soFist: 1.5, biBye: 2.6, medescision: 1.9, dragOon: 3.4 };
const every = (demo, look, step = 1 / 30) => { for (let t = 0; t < demo.seconds; t += step) look(t); };
const each = Object.entries(SIEGE_DEMOS);

// the names in the models the Workshop really loads (SiegeWorkshopScene's own list)
const scene = readFileSync(new URL('./SiegeWorkshopScene.mjs', import.meta.url), 'utf8');
const inModel = (url, file = readFileSync(new URL(`../..${url.split('?')[0]}`, import.meta.url))) => {
  const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  return { nodes: json.nodes.map((n) => n.name), clips: (json.animations ?? []).map((a) => a.name) };
};
const models = Object.fromEntries(Object.keys(MACHINES).map((id) => {
  const url = id === 'dragOon' ? DRAG_OON_ASSETS.master : scene.match(new RegExp(`\\b${id}: '(/client/assets[^']+\\.glb[^']*)'`))?.[1];
  assert.ok(url, `the Workshop's own model for ${id}`);
  const found = inModel(url);
  if (id === 'soFist') {
    // (Git holds the hand in parts, and the whole file is put together when the game is served: read it from the parts)
    const { glb } = SO_FIST_V26, url = scene.match(/SO_FIST_ARGON_V26='([^']+)'/)[1];
    assert.equal(url.split('?')[0], `/${glb.output}`);
    const part = (i) => readFileSync(new URL(`../../${glb.directory}/${glb.stem}.part${String(i).padStart(2, '0')}`, import.meta.url));
    const hand = inModel(url, Buffer.concat(Array.from({ length: glb.parts }, (_, i) => part(i))));
    found.nodes.push(...hand.nodes);
    found.clips.push(...hand.clips);
  }
  return [id, found];
}));

test('every Siege Skill of every machine has its own demonstration', () => {
  assert.deepEqual(Object.keys(SIEGE_DEMOS).sort(), Object.values(MACHINES).flat().sort());
  // (the game's own list: a Skill added there needs one here)
  for (const [machine, skills] of Object.entries(SIEGE_SKILL_OPTIONS)) for (const skill of skills) assert.ok(MACHINES[machine]?.includes(skill), `${skill} is never shown`);
  for (const [machine, skills] of Object.entries(MACHINES)) for (const skill of skills) assert.equal(SIEGE_DEMOS[skill].machine, machine);
  for (const [skill, demo] of each) {
    assert.ok(demo.seconds > 3 && demo.seconds < 12, `${skill} is over in good time`);
    assert.ok(demo.moment > 0 && demo.moment < demo.seconds, `${skill} has a moment that says it`);
  }
});

test('a demonstration plays only clips, and works only parts, its machine has', () => {
  for (const [skill, demo] of each) {
    const { nodes, clips } = models[demo.machine];
    const asked = new Set();
    every(demo, (t) => demo.clips(t).forEach((layer) => asked.add(layer.name)));
    for (const name of asked) assert.ok(clips.includes(name), `${skill}: ${demo.machine} has no clip ${name}`);
    for (const part of [...demo.cues.map((c) => c.part), ...(demo.shots ?? []).map((s) => s.from)].filter(Boolean)) {
      assert.ok(nodes.includes(part), `${skill}: ${demo.machine} has no part ${part}`);
    }
  }
});

test('nobody stands inside a machine, and nobody is there before or after', () => {
  for (const [skill, demo] of each) {
    let met = 0;
    every(demo, (t) => {
      const machine = demo.pose(t);
      for (const rival of demo.rivals.filter(Boolean)) {
        const pose = rival(t);
        if (!pose) continue;
        met += 1;
        for (const key of ['x', 'z', 'lift', 'heading', 'tumble']) assert.ok(Number.isFinite(pose[key]), `${skill}: ${key} at ${t}`);
        assert.ok(pose.plan?.clip, `${skill}: a rival with nothing to do at ${t}`);
        // (over his head is fine, and so is being held in the hand)
        const nose = NOSE[demo.machine];
        if (nose && machine.y < 1 && pose.lift < 0.3) assert.ok(pose.z > machine.z + nose + 0.35 || Math.abs(pose.x - machine.x) > 2.4, `${skill}: a rival inside the machine at ${t.toFixed(2)} (${pose.z.toFixed(2)})`);
      }
    });
    assert.ok(met > 0, `${skill} is done to somebody`);
  }
});

test('nothing goes off by itself: every blast, blow and cut lands on somebody or says what made it', () => {
  // (what a cue does to the machine alone, or to the ground it stands on)
  const own = new Set(['steam', 'dust', 'land', 'leap', 'slam', 'loaded', 'clang', 'snuffed', 'lit']);
  for (const [skill, demo] of each) for (const cue of demo.cues) {
    assert.ok(cue.at >= 0 && cue.at < demo.seconds, `${skill}: ${cue.type} is within it`);
    assert.ok(cue.part || cue.point?.every(Number.isFinite), `${skill}: ${cue.type} is somewhere`);
    if (own.has(cue.type)) continue;
    const near = Math.min(...demo.rivals.filter(Boolean).map((rival) => {
      const pose = rival(cue.at) ?? rival(cue.at + 0.02);
      return pose ? Math.hypot(pose.x - cue.point[0], pose.z - cue.point[2]) : Infinity;
    }));
    assert.ok(near < (cue.radius ?? 0) + 1.6, `${skill}: ${cue.type} at ${cue.at.toFixed(2)} is ${near.toFixed(1)} m from anybody`);
  }
});

test('the camera is told where to look, and the machine and everyone in it are there', () => {
  for (const [skill, demo] of each) every(demo, (t) => {
    const [x0, y0, z0, x1, y1, z1] = demoFrame(demo, t);
    assert.ok(x1 > x0 && y1 > y0 && z1 > z0);
    const { x, y, z } = demo.pose(t);
    assert.ok([x, y, z].every(Number.isFinite), `${skill}: the machine at ${t}`);
    assert.ok(x > x0 - 0.6 && x < x1 + 0.6 && y < y1 && z > z0 - 0.6 && z < z1 + 0.6, `${skill}: the machine is out of the picture at ${t.toFixed(2)}`);
  }, 1 / 10);
});

test('Bolt to the Occasion fires the heavy bolt before the frost one; Narrow to One waits out a Guard', () => {
  assert.deepEqual(SIEGE_DEMOS.boltToTheOccasion.shots.map((s) => s.kind), ['heavy', 'frost']);
  assert.ok(SIEGE_DEMOS.boltToTheOccasion.shots[0].at < SIEGE_DEMOS.boltToTheOccasion.shots[1].at);
  const shots = SIEGE_DEMOS.narrowToOne.shots.map((s) => s.at);
  assert.ok(Math.max(...shots.slice(1).map((at, i) => at - shots[i])) > 0.8, 'it stops while they guard');
});

test('Beat to the Punch backs off before it goes in; the Long Arm leaves its fist down the range and fetches it', () => {
  const beat = SIEGE_DEMOS.beatToThePunch, long = SIEGE_DEMOS.longArmToTheJaw;
  let most = -Infinity, back = 0, away = 0, end = null;
  every(beat, (t) => { const { z } = beat.pose(t); most = Math.max(most, z); back = Math.max(back, most - z); });
  every(long, (t) => { end = long.fist(t); if (end) away = Math.max(away, end.z); });
  assert.ok(back > 1, 'it reverses');
  assert.ok(away > 4, 'the fist flies');
  assert.equal(end, null, 'and is back on the ram');
});
