// The Siege Skills, performed in the Workshop. Each one shows what its Skill does in a match: the Spellblade in the
// machine's own seat, the machine doing it, and real rivals it is done to. Written like the Armory's ultimates
// (showcaseSheets.mjs): pure, time in, poses and cues out; SiegeWorkshopPerformance.mjs makes them real. Nothing is
// simulated: who is struck, and when, is written down here, and no match state is ever touched.
//
// Everything is in the turntable's frame: the machine rests at the origin facing +Z (the open range), +X its left, up
// +Y, metres and seconds. A rival faces the machine at heading 0. Rivals come in from the far end of the range, so
// nobody ever stands inside a machine, and nobody is there before the Skill or after it.
//
// A demonstration: {
//   machine, seconds, moment (what someone who asked for less motion is shown, held still),
//   frames: [[from, [x0, y0, z0, x1, y1, z1]], ...]   what the camera keeps in view, and from when
//   pose(t): where the machine is: { x, y, z, pitch (nose down +), yaw, roll, gone }
//   clips(t): the machine's own authored clips now: [{ name, age, loop }]
//   aim(t):   { yaw, pitch } of what it aims (the DRAG-OON's cannons, FIGHT-AND-FLIGHT's crossbow)
//   rider(t): { off: { plan, x, y, z, heading } } when he is not in the seat
//   rivals:   (the third is one of ours) [(t) => null (not there) or { x, z, lift, heading, tumble, plan, death, reactions, burning, chill }]
//   shots:    [{ at, flight, kind, from (a named part), to: [x, y, z] }]    bolts, each from the muzzle it leaves
//   spells:   [{ at, until, spell, by, to }]                                a rival's own spell in flight
//   fist(t), harpoon(t), fire(t): the parts and fire that leave the machine (see the functions below)
//   mark(t):  Narrow to One's lock on a rival: { rival, held }
//   cues:     [{ at, type, ... }]                                          what each moment brings
// }

import { clipAt, keyed } from './tour/tourFights.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t));
export const smooth = (t) => { const u = clamp01(t); return u * u * (3 - 2 * u); };
const between = (t, a, b) => clamp01((t - a) / (b - a));
const TAU = Math.PI * 2;
// a knight's own running pace: a path walked faster or slower strides to match
const RUN_PACE = 5.6;
const WALK_PACE = 1.7;
// how far into his fall a thrown knight is as he lands
const THROWN_FALL = 0.5;

/** Where a path ([[t, x, z], ...], straight at a steady pace between points) is at t, and how fast it is going. */
function along(path, t) {
  if (t <= path[0][0]) return { x: path[0][1], z: path[0][2], speed: 0 };
  for (let i = 1; i < path.length; i += 1) {
    const [t0, x0, z0] = path[i - 1], [t1, x1, z1] = path[i];
    if (t > t1) continue;
    const u = between(t, t0, t1);
    return { x: x0 + (x1 - x0) * u, z: z0 + (z1 - z0) * u, speed: Math.hypot(x1 - x0, z1 - z0) / Math.max(0.01, t1 - t0) };
  }
  const last = path[path.length - 1];
  return { x: last[1], z: last[2], speed: 0 };
}

/**
 * A knight in a demonstration. from: when he comes in; path: where he goes; clips: what he does when he is not on the
 * move ([[t, clip, options]]); blows: when he is struck; thrown: { at, over, x, z, lift, lean } off his feet; dies: when;
 * burning, chilled: [from, to]; heading: turned from facing the machine.
 */
export function knight({ from = 0, until = Infinity, path, clips = [[0, 'Idle', { loop: true }]], blows = [], thrown = null, dies = null, burning = null, chilled = null, heading = 0, gait = null }) {
  return (t) => {
    if (t < from || t > until) return null;
    const at = along(path, t);
    let { x, z } = at, lift = 0, tumble = 0;
    let plan = clipAt(clips, t);
    if (at.speed > 0.05 && (!thrown || t < thrown.at) && (dies === null || t < dies)) {
      const walk = gait === 'walk' || (gait === null && at.speed < 2.6);
      const pace = at.speed / (walk ? WALK_PACE : RUN_PACE);
      plan = { clip: walk ? 'Walk' : 'Run', time: (t - from) * pace, loop: true, rate: pace };
    }
    if (thrown && t >= thrown.at) {
      const u = between(t, thrown.at, thrown.at + thrown.over), out = 1 - (1 - u) ** 2;
      const start = along(path, thrown.at);
      x = start.x + (thrown.x - start.x) * out;
      z = start.z + (thrown.z - start.z) * out;
      lift = Math.sin(Math.PI * u) * (thrown.lift ?? 0.9);
      const lean = thrown.lean ?? 1.15;
      tumble = keyed([[0, 0], [0.45, lean * 0.62], [0.96, lean], [1.4, 0]], (t - thrown.at) / thrown.over);
      if (u < 0.97) plan = { clip: 'Air', time: t - thrown.at, loop: true };
    }
    const falls = dies === null ? null : thrown ? Math.max(dies, thrown.at + thrown.over * 0.97) : dies;
    const dead = falls !== null && t >= falls;
    // (thrown, he comes down already falling: he does not get to his feet to do it)
    if (dead) plan = { clip: 'Death', time: t - falls + (thrown ? THROWN_FALL : 0), loop: false };
    return {
      x, z, lift, tumble, plan, heading: typeof heading === 'function' ? heading(t) : heading,
      death: dead ? { age: t - falls, push: { x: 0, z: 1 } } : null,
      reactions: blows.filter((b) => t >= b && t < b + 1.2).map((b) => ({ kind: 'hit', at: b, push: { x: 0, z: 1 }, strength: 1 })),
      burning: Boolean(burning && t >= burning[0] && t < burning[1]),
      chill: chilled && t >= chilled[0] && t < chilled[1] ? 1 : 0,
    };
  };
}

const still = () => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 });
const held = (name, age = 0) => ({ name, age });

// --- SO-FIST-ICATION --------------------------------------------------------------------------------------------------
const RAM = '01_Ram_Strike_Full_Cycle', RAM_ROLL = '04_Carriage_Roll_And_Banners';
// (the stroke leaves the carriage at 0.68 s of its clip and is out at 0.88: SO_FIST_TIMING)
const RAM_RELEASE = 0.68, RAM_OUT = 0.88;
const FIST_REST = [0, 1.04, 1.48];

// Long Arm to the Jaw: the fist fired off down the range at 23 m/s, a rival met with it, and the carriage driven out
// to it to take it back.
const LONG = Object.freeze({ wind: 0.9, loose: 0.9 + RAM_RELEASE, speed: 23, foeZ: 8.2, drive: 3.0, reach: 4.9, seated: 5.05, seconds: 6.4 });
// (its knuckles are 1.2 m ahead of its coupling)
const LONG_FROM = 1.4, LONG_MET = LONG.foeZ - 1.5;
const LONG_HIT = LONG.loose + (LONG_MET - LONG_FROM) / LONG.speed;
const FIST_FLOOR = 0.5, LONG_REST = LONG_MET - 0.6, LONG_DRIVE = LONG_REST - FIST_REST[2];
const longArm = {
  machine: 'soFist', seconds: LONG.seconds, moment: LONG_HIT + 0.12,
  frames: [[0, [-1.5, 0, -3.4, 1.5, 2.5, 9.4]], [LONG_HIT + 0.5, [-1.5, 0, -1.6, 1.5, 2.5, 10.6]]],
  pose: (t) => ({ ...still(), z: LONG_DRIVE * smooth(between(t, LONG.drive, LONG.reach)), x: t < LONG.loose && t > LONG.wind ? Math.sin(t * 70) * 0.012 : 0 }),
  clips: (t) => [
    held(RAM, t < LONG.loose + 0.2 ? Math.max(0, t - LONG.wind) : Math.min(4, RAM_OUT + (t - LONG.loose - 0.2) * 2)),
    ...(t > LONG.drive && t < LONG.reach ? [{ name: RAM_ROLL, age: (t - LONG.drive) * 1.6, loop: true }] : []),
  ],
  // the fist, once it has left the ram (where its coupling is; it rolls about its own middle)
  fist(t) {
    if (t < LONG.loose || t >= LONG.seated) return null;
    if (t < LONG_HIT) return { x: 0, y: FIST_REST[1], z: LONG_FROM + (t - LONG.loose) * LONG.speed, spin: 0 };
    // what it met takes the pace out of it: it drops, rolls back a little and lies there, until the ram is brought to it
    const fall = t - LONG_HIT, roll = 1 - (1 - between(fall, 0, 0.9)) ** 2;
    const dropped = Math.max(FIST_FLOOR, FIST_REST[1] + 1.2 * fall - 9.8 * fall * fall);
    const lifted = smooth(between(t, LONG.reach - 0.2, LONG.seated));
    return {
      x: 0, y: dropped + (FIST_REST[1] - dropped) * lifted, z: LONG_MET + (LONG_REST - LONG_MET) * roll,
      spin: -TAU * roll, down: fall > 0.35 && lifted < 0.05,
    };
  },
  rivals: [knight({
    path: [[0, 0, 11.4], [0.55, 0, LONG.foeZ]], clips: [[0, 'Guard', { hold: 0.6 }]],
    blows: [LONG_HIT], thrown: { at: LONG_HIT, over: 0.75, x: 0.2, z: 11.2, lift: 1.1 }, dies: LONG_HIT,
  })],
  cues: [
    { at: LONG.wind, type: 'steam', part: 'Launch_Mechanism' },
    { at: LONG.loose, type: 'steam', part: 'Armored_Fist', count: 8 },
    { at: LONG_HIT, type: 'crash', point: [0, 1.15, LONG.foeZ - 0.4], sound: 'ram' },
    { at: LONG_HIT + 0.42, type: 'dust', point: [0, 0.05, LONG_REST] },
    { at: LONG.seated, type: 'clang', point: [0, 1.04, LONG_DRIVE + FIST_REST[2]] },
  ],
};

// Beat to the Punch: it rolls up on a rival, overloads its engine, and backs off hard as they charge it; the fist goes
// by itself as they come into its reach.
const BEAT = Object.freeze({ up: 0.95, over: 1.0, back: 1.75, stop: 2.75, seconds: 5.0 });
const BEAT_FAR = 3.1, BEAT_STROKE = 2.86, BEAT_FOE = 3.55;
const beat = {
  machine: 'soFist', seconds: BEAT.seconds, moment: BEAT_STROKE + 0.12,
  frames: [[0, [-1.5, 0, -3.4, 1.5, 2.5, 8.2]]],
  pose(t) {
    const shaking = t > BEAT.over && t < BEAT.back ? between(t, BEAT.over, BEAT.back) : 0;
    return { ...still(), z: BEAT_FAR * smooth(between(t, 0, BEAT.up)) - BEAT_FAR * smooth(between(t, BEAT.back, BEAT.stop)), x: Math.sin(t * 74) * 0.028 * shaking };
  },
  clips: (t) => [
    held(RAM, t < BEAT_STROKE - 0.2 ? Math.min(0.5, Math.max(0, t - BEAT.over) * 0.5) : Math.min(4, RAM_RELEASE + (t - BEAT_STROKE + 0.2))),
    ...(t < BEAT.up || (t > BEAT.back && t < BEAT.stop) ? [{ name: RAM_ROLL, age: t < BEAT.up ? t * 1.6 : 40 - (t - BEAT.back) * 2.4, loop: true }] : []),
  ],
  rivals: [knight({
    from: 0.1, path: [[0.1, 0, 12.5], [1.1, 0, 8.4], [1.6, 0, 8.4], [BEAT_STROKE, 0, BEAT_FOE]],
    clips: [[0, 'Idle', { loop: true }]],
    blows: [BEAT_STROKE], thrown: { at: BEAT_STROKE, over: 0.78, x: -0.2, z: 7.4, lift: 1.25 }, dies: BEAT_STROKE,
  })],
  cues: [
    { at: BEAT.over, type: 'steam', part: 'Launch_Mechanism', count: 6 },
    { at: BEAT.over + 0.35, type: 'steam', part: 'Launch_Mechanism', count: 8 },
    { at: BEAT.back, type: 'dust', point: [0, 0.05, 5.4] },
    { at: BEAT_STROKE, type: 'crash', point: [0, 1.15, BEAT_FOE - 0.35], sound: 'ram' },
  ],
};

// HELLping Hand: a rival taken in the gauntlet and crushed for four seconds; then the same hand, open, throws one of
// ours up and over.
const HELP = Object.freeze({ open: 0.2, close: 1.55, shut: 2.2, crush: 2.4, free: 6.2, allyIn: 6.9, step: 8.0, throw: 8.55, land: 9.65, seconds: 10.6 });
const HAND_AT = 2.62;
const hellpingFoe = knight({
  path: [[0, 0.1, 9.6], [1.3, 0.05, 3.55]], clips: [[0, 'Slash_1', { rate: 0.6, hold: null }], [1.3, 'Slash_1', { rate: 0.7 }]],
  blows: [HELP.close + 0.45, 3.1, 3.9, 4.7, 5.5], dies: HELP.free,
});
const hellping = {
  machine: 'soFist', seconds: HELP.seconds, moment: 4.0,
  frames: [[0, [-1.5, 0, -3.4, 1.5, 2.5, 6.0]], [HELP.allyIn - 0.4, [-1.5, 0, -2.0, 1.5, 4.9, 8.6]]],
  pose: still,
  clips(t) {
    const phases = [
      [0, '11_HELLping_Hand_Open_Wide', HELP.open], [HELP.close, '12_HELLping_Hand_Enemy_Capture_Close', HELP.close],
      [HELP.crush + 0.15, '13_HELLping_Hand_Sustained_Crush_4s', HELP.crush + 0.15],
      [HELP.allyIn, '18_HELLping_Hand_Vault_AltA_TwoFinger_9Stages', HELP.throw - 1.13],
    ];
    // let go: the same opening, quicker
    if (t >= HELP.free && t < HELP.allyIn) return [{ name: '11_HELLping_Hand_Open_Wide', age: Math.min(1, (t - HELP.free) * 4) }];
    // and done: it folds shut again, as it does in a match
    if (t >= HELP.land) return [{ name: '11_HELLping_Hand_Open_Wide', age: Math.max(0, 1 - (t - HELP.land) * 1.4) }];
    const [, name, start] = phases.filter(([at]) => t >= at).at(-1);
    return [{ name, age: Math.max(0, t - start) }];
  },
  rivals: [
    (t) => {
      const pose = hellpingFoe(t);
      const grip = smooth(between(t, HELP.close + 0.25, HELP.shut)) * (1 - smooth(between(t, HELP.free, HELP.free + 0.3)));
      if (t < HELP.close + 0.25 || t >= HELP.free + 0.3) {
        if (t >= HELP.free + 0.3) pose.z = 3.2;
        return pose;
      }
      // held: off his feet in the palm, shaken by each squeeze
      const squeeze = t > HELP.crush && t < HELP.free ? Math.max(0, Math.sin((t - HELP.crush) * TAU / 0.8)) : 0;
      return {
        ...pose, x: 0.05 * (1 - grip) + Math.sin(t * 41) * 0.012 * squeeze, z: 3.55 + (HAND_AT + 0.42 - 3.55) * grip, lift: 0.32 * grip,
        tumble: 0.1 * grip + 0.05 * squeeze, plan: t < HELP.free ? { clip: 'Stagger', time: 0.18 + 0.1 * squeeze, loop: false } : pose.plan, death: t < HELP.free ? null : pose.death,
      };
    },
    null,
    // one of ours (the third of the cast, in our colours): runs up, steps into the palm, and is thrown clear over
    (t) => {
      if (t < HELP.allyIn) return null;
      const run = between(t, HELP.allyIn, HELP.step), up = between(t, HELP.step, HELP.step + 0.3), fly = between(t, HELP.throw, HELP.land);
      const base = { x: -0.02, heading: Math.PI, tumble: 0, death: null, reactions: [], burning: false, chill: 0 };
      if (t < HELP.step) return { ...base, heading: 0, x: -2.2 * (1 - run), z: 7.4 + (3.5 - 7.4) * run, lift: 0, plan: { clip: 'Run', time: t, loop: true, rate: 0.95 } };
      if (t < HELP.throw) return { ...base, heading: Math.PI * smooth(up), z: 3.5 - 0.62 * smooth(up), lift: 0.86 * smooth(up), plan: { clip: 'Crouch_Idle', time: t - HELP.step, loop: true } };
      const landed = t >= HELP.land;
      return {
        ...base, z: 2.88 + 4.2 * fly, lift: landed ? 0 : 0.86 * (1 - fly) + 4 * 2.6 * fly * (1 - fly),
        plan: landed ? (t < HELP.land + 0.42 ? { clip: 'Land_Recovery', time: t - HELP.land, loop: false } : { clip: 'Idle', time: t, loop: true })
          : t < HELP.throw + 0.35 ? { clip: 'Jump_Start', time: t - HELP.throw, loop: false } : { clip: 'Air', time: t, loop: true },
      };
    },
  ],
  cues: [
    { at: HELP.close + 0.45, type: 'clang', point: [0, 1.2, HAND_AT + 0.4] },
    ...[3.1, 3.9, 4.7, 5.5].map((at) => ({ at, type: 'crushed', point: [0, 1.25, HAND_AT + 0.4] })),
    { at: HELP.free + 0.35, type: 'dust', point: [0, 0.05, 3.3] },
    { at: HELP.throw, type: 'steam', part: 'Armored_Fist', count: 5 },
    { at: HELP.land, type: 'land', point: [0, 0.02, 7.08] },
  ],
};

// Finger Flick: a rival who came too close, flicked off down the range by one steel finger.
const FLICK_AT = 0.95, FLICK_HIT = FLICK_AT + 0.68;
const flick = {
  machine: 'soFist', seconds: 4.4, moment: FLICK_HIT + 0.1,
  frames: [[0, [-1.5, 0, -3.4, 1.5, 3.0, 8.6]]],
  pose: still,
  clips: (t) => [held('23_Finger_Flick_Single_Target_Strike', Math.max(0, t - FLICK_AT))],
  rivals: [knight({
    path: [[0, 0.1, 9.4], [1.3, 0.05, 3.75]], clips: [[0, 'Slash_1', { rate: 0.6 }], [1.3, 'Slash_1', { rate: 0.7 }]],
    blows: [FLICK_HIT], thrown: { at: FLICK_HIT, over: 1.0, x: 0.1, z: 8.6, lift: 2.0, lean: 1.3 }, dies: FLICK_HIT,
  })],
  cues: [{ at: FLICK_HIT, type: 'crash', point: [0, 1.45, 3.45], sound: 'ram' }, { at: FLICK_HIT + 0.98, type: 'dust', point: [0.1, 0.05, 8.6] }],
};

// --- BI-BYE-LLISTA ----------------------------------------------------------------------------------------------------
const UPPER = '09_BiBye_Mobile_Shot1_Fire', HEAVY = '21_BiBye_Delayed_Shot2_Release_And_Recoil', BOW_ROLL = '08_BiBye_Wheel_Roll_Forward';
// (the upper bolt is loosed 0.24 s into its clip, the heavy one 0.08 s into its own)
const UPPER_LOOSE = 0.24, HEAVY_LOOSE = 0.08;

// Cold, How Touching: the rival steps out of the bolt's way, and it bursts as it passes all the same: chilled through,
// they can only wade on.
const COLD = Object.freeze({ fire: 1.0, flight: 0.42, burstZ: 8.0, seconds: 5.0 });
const COLD_BURST = COLD.fire + COLD.flight;
const cold = {
  machine: 'biBye', seconds: COLD.seconds, moment: COLD_BURST + 0.15,
  frames: [[0, [-2.2, 0, -2.2, 2.2, 3.1, 9.6]]],
  pose: still,
  clips: (t) => [held(UPPER, Math.max(0, t - COLD.fire + UPPER_LOOSE))],
  aim: () => ({ yaw: 0, pitch: -0.2 }),
  shots: [{ at: COLD.fire, flight: COLD.flight, kind: 'frost', from: 'small_bolt_muzzle', to: [0.15, 1.25, COLD.burstZ] }],
  rivals: [knight({
    path: [[0, 0.1, 12.6], [0.72, 0.1, 8.7], [COLD_BURST - 0.02, -1.35, 8.1], [COLD_BURST + 0.5, -1.35, 8.1], [COLD.seconds, -0.7, 5.9]],
    blows: [COLD_BURST], chilled: [COLD_BURST, 99], gait: null,
  })],
  cues: [
    { at: COLD_BURST, type: 'burst', spell: 'frostfire', point: [0.15, 1.2, COLD.burstZ], radius: 2.4 },
  ],
};

// Bolt to the Occasion: still rolling, it looses the heavy bolt first, clean through one rival, then the frost bolt
// into the next.
const OCC = Object.freeze({ heavy: 1.25, heavyFlight: 0.2, frost: 2.75, frostFlight: 0.28, seconds: 5.4 });
const OCC_ROLL = [[0, 0], [2.2, 2.0], [3.3, 2.4], [OCC.seconds, 2.4]];
const OCC_A = OCC.heavy + OCC.heavyFlight, OCC_B = OCC.frost + OCC.frostFlight;
const occasion = {
  machine: 'biBye', seconds: OCC.seconds, moment: OCC_A + 0.08,
  frames: [[0, [-2.2, 0, -1.6, 2.2, 3.1, 11.2]]],
  pose: (t) => ({ ...still(), z: keyed(OCC_ROLL, t) }),
  clips: (t) => [
    held(HEAVY, Math.max(0, t - OCC.heavy + HEAVY_LOOSE)),
    held(UPPER, Math.max(0, t - OCC.frost + UPPER_LOOSE)),
    ...(t < 3.2 ? [{ name: BOW_ROLL, age: keyed(OCC_ROLL, t) / 1.9, loop: true }] : []),
  ],
  shots: [
    // (it goes through him and on down the range)
    { at: OCC.heavy, flight: OCC.heavyFlight, kind: 'heavy', from: 'main_bolt_muzzle', to: [0, 1.3, 9.2], through: 6 },
    { at: OCC.frost, flight: OCC.frostFlight, kind: 'frost', from: 'small_bolt_muzzle', to: [-1.0, 1.25, 8.7] },
  ],
  rivals: [
    knight({
      path: [[0, 0, 13], [0.7, 0, 9.4]], clips: [[0, 'Guard', { hold: 0.6 }]],
      blows: [OCC_A], thrown: { at: OCC_A, over: 0.6, x: 0.4, z: 11.8, lift: 0.7 }, dies: OCC_A,
    }),
    knight({
      from: 0.6, path: [[0.6, -1.6, 14], [1.6, -1.6, 9.6], [2.2, -1.6, 9.6], [2.9, -1.05, 8.9]], clips: [[0, 'Idle', { loop: true }], [OCC_B, 'Stagger']],
      blows: [OCC_B], chilled: [OCC_B, 99], dies: OCC_B + 0.75,
    }),
  ],
  cues: [
    { at: OCC_A, type: 'crash', point: [0, 1.3, 9.2], sound: 'ram' },
    { at: OCC_B, type: 'burst', spell: 'frostfire', point: [-1.0, 1.2, 8.7], radius: 2.0 },
  ],
};

// Look Around and Find Out: two rush it from different sides, and the great bow comes round and round and clears them
// both off it. Then it stops, and both bolts go into the one who got up. (The turn's own times: biByeSweep.mjs.)
const TURN = Object.freeze({ at: 0.9, open: 1.04, loop: 1.2, turns: 3, settle: 0.4, seconds: 6.8 });
const TURN_KEYS = [[0, 0], [0.26, -Math.PI / 6], [0.45, Math.PI / 3], [0.68, Math.PI], [0.86, 4.45], [TURN.open, 6.14]];
const TURN_STOPS = TURN.at + TURN.open + (TURN.turns * TAU - 6.14) / (TAU / TURN.loop);
const TURN_FIRE = TURN_STOPS + TURN.settle + 0.15;
const turned = (t) => (t < TURN.at + TURN.open ? keyed(TURN_KEYS, t - TURN.at)
  : Math.min(TURN.turns * TAU, 6.14 + (t - TURN.at - TURN.open) * (TAU / TURN.loop)));
// when a limb of the bow (this far round ahead of its middle) comes by a bearing for the nth time
const BOW_LEAD = 0.85;
const swept = (x, z, nth) => {
  const bearing = ((Math.atan2(x, z) - BOW_LEAD) % TAU + TAU) % TAU + nth * TAU;
  let t = TURN.at + 0.45;
  while (turned(t) < bearing && t < TURN_STOPS) t += 0.005;
  return t;
};
const FRONT = [0.1, 3.05], SIDE = [-2.75, 1.35];
const SWEPT_A = swept(...FRONT, 0), SWEPT_B = swept(...SIDE, 1);
const TURN_HIT = TURN_FIRE + 0.17;
const lookAround = {
  machine: 'biBye', seconds: TURN.seconds, moment: SWEPT_A + 0.12,
  frames: [[0, [-4.4, 0, -2.4, 2.4, 3.1, 8.8]]],
  pose: still,
  clips: (t) => [held(HEAVY, Math.max(0, t - TURN_FIRE + HEAVY_LOOSE)), held(UPPER, Math.max(0, t - TURN_FIRE + UPPER_LOOSE))],
  aim: (t) => ({ turn: turned(t), lower: smooth(between(t, TURN.at, TURN.at + 0.26)) * (1 - smooth(between(t, TURN_STOPS, TURN_STOPS + TURN.settle))) }),
  shots: [
    { at: TURN_FIRE, flight: 0.17, kind: 'heavy', from: 'main_bolt_muzzle', to: [0.3, 1.25, 7.6], through: 6 },
    { at: TURN_FIRE + 0.12, flight: 0.2, kind: 'frost', from: 'small_bolt_muzzle', to: [0.3, 1.2, 7.6] },
  ],
  rivals: [
    knight({
      path: [[0, 0.1, 11.5], [SWEPT_A - 0.08, ...FRONT]], blows: [SWEPT_A, TURN_HIT],
      clips: [[0, 'Idle', { loop: true }], [SWEPT_A + 0.6, 'Stagger', { rate: 0.55 }], [SWEPT_A + 1.7, 'Guard', { hold: 0.6 }]],
      thrown: { at: SWEPT_A, over: 0.65, x: 0.3, z: 7.6, lift: 0.9 }, dies: TURN_HIT, chilled: [TURN_HIT + 0.15, 99],
    }),
    knight({
      from: 0.3, path: [[0.3, -7.2, 8.0], [SWEPT_B - 0.08, ...SIDE]], blows: [SWEPT_B], clips: [[0, 'Idle', { loop: true }]],
      heading: (t) => -0.65 - 0.45 * smooth(between(t, SWEPT_B - 0.6, SWEPT_B - 0.1)),
      thrown: { at: SWEPT_B, over: 0.65, x: -3.7, z: 4.9, lift: 0.8 }, dies: SWEPT_B,
    }),
  ],
  cues: [
    { at: SWEPT_A, type: 'crash', point: [0.1, 1.2, 2.8], sound: 'ram' },
    { at: SWEPT_B, type: 'crash', point: [-2.5, 1.2, 1.3], sound: 'ram' },
    { at: TURN_HIT, type: 'crash', point: [0.3, 1.25, 7.5], sound: 'ram' },
    { at: TURN_FIRE + 0.32, type: 'burst', spell: 'frostfire', point: [0.3, 1.2, 7.6], radius: 2.0 },
  ],
};

// --- FIGHT-AND-FLIGHT -------------------------------------------------------------------------------------------------
const ROTOR = 'Rotor_Spin_Cycle_1Rev', REPEATER = 'Crossbow_Fire_Loop';
const spin = (t, rate = 4) => ({ name: ROTOR, age: t * rate, loop: true });

// Do Not Stop My Ascension: a rotor-blade dash straight through one rival on nothing but flight charge, up and round
// for height, and then the machine itself, thrown nose first into the next. The rider lets go on the way down.
const ASC = Object.freeze({ lift: 0.35, dash: 1.0, cut: 1.32, out: 1.75, high: 3.0, dive: 3.45, let: 3.75, impact: 4.02, seconds: 7.0 });
const ASC_Y = [[0, 0], [ASC.lift, 0], [ASC.dash, 1.15], [ASC.cut, 0.45], [ASC.out, 1.4], [ASC.high, 5.2], [ASC.dive, 5.4]];
const ASC_Z = [[0, 0], [ASC.lift, 0], [ASC.dash, 0.6], [ASC.cut, 4.3], [ASC.out, 6.6], [ASC.high, 3.0], [ASC.dive, 2.7]];
const ASC_FOE = 7.6;
const ascension = {
  machine: 'fightFlight', seconds: ASC.seconds, moment: ASC.cut,
  frames: [[0, [-1.5, 0, -1.4, 1.5, 3.4, 8.4]], [ASC.out, [-1.7, 0, -0.4, 1.7, 7.0, 10.2]], [ASC.impact + 0.9, [-1.7, 0, 1.0, 1.7, 4.0, 10.2]]],
  pose(t) {
    if (t >= ASC.impact) return { ...still(), y: 0, z: ASC_FOE - 0.5, yaw: 0, pitch: 0 };
    const down = between(t, ASC.dive, ASC.impact) ** 1.7;
    return {
      ...still(),
      y: t < ASC.dive ? keyed(ASC_Y, t) : 5.4 * (1 - down) + 0.35 * down,
      z: t < ASC.dive ? keyed(ASC_Z, t) : 2.7 + (ASC_FOE - 1.6 - 2.7) * down,
      pitch: keyed([[ASC.lift, 0], [ASC.dash, 0.18], [ASC.cut, 0.42], [ASC.out, -0.25], [ASC.high, -0.1], [ASC.dive, 0.35], [ASC.dive + 0.3, 1.5]], t),
      roll: keyed([[ASC.out, 0], [ASC.out + 0.5, 0.3], [ASC.high, 0]], t),
    };
  },
  clips(t) {
    if (t >= ASC.impact) return [held('Destruction_Valkyrie_Dive_Terminal_Shatter_And_Ruin', t - ASC.impact)];
    if (t < ASC.dash) return [spin(t), held('Posture_04_Takeoff_To_Flight', t)];
    if (t < ASC.out) return [spin(t, 6), { name: 'Dash_01_Sustained_Attack_Flight_Loop', age: t - ASC.dash, loop: true }];
    if (t < ASC.dive) return [spin(t), held('Dash_02_Release_Flare_Brake_And_Recovery', t - ASC.out)];
    return [spin(t, 7), held('Posture_07_Terminal_Dive_Pitch', (t - ASC.dive) * 3)];
  },
  rider(t) {
    if (t < ASC.let) return {};
    const u = between(t, ASC.let, ASC.let + 1.05), landed = u >= 1;
    return { off: {
      x: -0.5 - 1.0 * u, z: 4.1 - 2.3 * u, y: landed ? 0 : (1 - u) * 4.3 + 3.2 * u * (1 - u), heading: Math.PI,
      plan: landed ? (t < ASC.let + 1.5 ? { clip: 'Land_Recovery', time: t - ASC.let - 1.05, loop: false } : { clip: 'Idle', time: t, loop: true }) : { clip: 'Air', time: t, loop: true },
    } };
  },
  rivals: [
    knight({
      path: [[0, 0, 9.4], [0.8, 0, 5.0]], clips: [[0, 'Idle', { loop: true }]],
      blows: [ASC.cut], thrown: { at: ASC.cut, over: 0.6, x: 1.1, z: 6.1, lift: 0.5 }, dies: ASC.cut,
    }),
    knight({
      from: 1.6, path: [[1.6, -0.5, 12.6], [2.7, -0.2, ASC_FOE]], clips: [[0, 'Idle', { loop: true }], [ASC.dive, 'Guard', { hold: 0.5 }]],
      blows: [ASC.impact], thrown: { at: ASC.impact, over: 0.7, x: -0.6, z: 9.6, lift: 1.1 }, dies: ASC.impact, burning: [ASC.impact, ASC.impact + 1.6],
    }),
  ],
  cues: [
    { at: ASC.cut, type: 'cut', point: [0, 1.4, 4.9] },
    { at: ASC.impact, type: 'valkyrie', point: [0, 0.5, ASC_FOE - 0.4], radius: 3.4 },
    { at: ASC.let + 1.05, type: 'land', point: [-1.5, 0.02, 1.8] },
  ],
};

// Narrow to One: the first bolt marks a rival, and the crossbow keeps on them while the rider flies where he likes. A
// Guard facing it stops the bolts (and the crossbow waits); flown round to the side, it goes on.
const ONE = Object.freeze({ up: 0.9, lock: 1.15, guard: 1.7, wait: 2.25, again: 3.35, dead: 4.55, seconds: 6.2 });
const ONE_FOE = [0, 6.4];
const onePlace = (t) => {
  // from straight ahead of him round to his flank (the far one: nothing passes between him and the camera)
  const round = smooth(between(t, 1.5, 3.7)) * 1.75;
  const reach = 5.6;
  return { x: Math.sin(round) * reach * 0.62, z: ONE_FOE[1] - Math.cos(round) * reach + 0.4 * round, y: 1.9 * smooth(between(t, 0.15, ONE.up)) };
};
const onePose = (t) => {
  const at = onePlace(t), next = onePlace(t + 0.08);
  const home = smooth(between(t, 5.1, ONE.seconds));
  // he looks where he is going, not at who he is shooting
  const drift = (next.x - at.x) / 0.08;
  return { ...still(), x: at.x, z: at.z, y: at.y * (1 - home), yaw: Math.max(-0.75, Math.min(0.75, -drift * -0.32)) * (1 - home), roll: drift * 0.05, pitch: 0.06 };
};
const oneShots = [];
for (let at = ONE.lock; at < ONE.wait; at += 1 / 7) oneShots.push(at);
for (let at = ONE.again; at < ONE.dead + 0.02; at += 1 / 7) oneShots.push(at);
const oneFiring = (t) => (t >= ONE.lock && t < ONE.wait) || (t >= ONE.again && t < ONE.dead + 0.02);
const narrow = {
  machine: 'fightFlight', seconds: ONE.seconds, moment: 3.9,
  frames: [[0, [-0.9, 0, -0.9, 4.0, 4.6, 8.6]]],
  pose: onePose,
  clips: (t) => [
    spin(t), t < ONE.up ? held('Posture_04_Takeoff_To_Flight', t) : { name: 'Dash_Narrowed_02_Sustained_Hold_Loop', age: t - ONE.up, loop: true },
    ...(oneFiring(t) ? [{ name: REPEATER, age: t - ONE.lock, loop: true }] : []),
  ],
  aim(t) {
    const pose = onePose(t);
    const dx = ONE_FOE[0] - pose.x, dz = ONE_FOE[1] - pose.z;
    const weight = smooth(between(t, 0.7, ONE.lock)) * (1 - smooth(between(t, ONE.dead + 0.2, ONE.dead + 0.7)));
    let yaw = Math.atan2(dx, dz) - pose.yaw;
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    return { yaw: Math.max(-1.2, Math.min(1.2, yaw)) * weight, pitch: -Math.atan2(pose.y + 1.2 - 1.25, Math.hypot(dx, dz)) * weight };
  },
  shots: oneShots.map((at) => ({
    at, flight: 0.14, kind: 'quarrel', from: 'crossbow_muzzle', guarded: at > ONE.guard && at < ONE.wait + 0.1,
    to: at > ONE.guard && at < ONE.wait + 0.1 ? [0, 1.35, ONE_FOE[1] - 0.55] : [ONE_FOE[0], 1.25, ONE_FOE[1]],
  })),
  mark: (t) => (t >= ONE.lock + 0.14 && t < ONE.dead + 0.35 ? { rival: 0, held: t > ONE.wait && t < ONE.again } : null),
  rivals: [knight({
    path: [[0, 0, 11], [0.85, 0, ONE_FOE[1]]],
    clips: [[0, 'Idle', { loop: true }], [ONE.guard - 0.12, 'Guard', { hold: 0.6 }], [ONE.again + 0.14, 'Stagger'], [ONE.again + 0.55, 'Idle', { loop: true }]],
    blows: oneShots.filter((at) => at < ONE.guard || at >= ONE.again).map((at) => at + 0.14), dies: ONE.dead + 0.14,
  })],
  cues: oneShots.map((at) => (at > ONE.guard && at < ONE.wait + 0.1
    ? { at: at + 0.14, type: 'blocked', point: [0, 1.35, ONE_FOE[1] - 0.55] }
    : { at: at + 0.14, type: 'pricked', point: [ONE_FOE[0], 1.3, ONE_FOE[1] - 0.2] })),
};

// Fire Away? I'm Right Here.: hung in the air on flight charge, the repeater never stopping, until both of them are
// down and the charge is gone.
const AWAY = Object.freeze({ up: 1.1, first: 1.3, turn: 2.9, second: 3.05, stop: 4.7, down: 4.95, seconds: 6.6 });
const AWAY_FOES = [[-1.1, 7.0], [1.1, 7.8]];
const awayShots = [];
for (let at = AWAY.first; at < AWAY.stop; at += 1 / 7) if (at < AWAY.turn - 0.05 || at >= AWAY.second) awayShots.push({ at, foe: at < AWAY.turn ? 0 : 1 });
const awayPose = (t) => {
  const y = 2.7 * smooth(between(t, 0.15, AWAY.up)) * (1 - smooth(between(t, AWAY.down, AWAY.seconds - 0.4)));
  return { ...still(), y: y + (y > 1 ? Math.sin(t * 2.6) * 0.06 : 0), z: 0.7 * smooth(between(t, 0.4, 1.4)), pitch: y > 1 ? 0.08 : 0, yaw: keyed([[AWAY.first, -0.14], [AWAY.turn, -0.14], [AWAY.second, 0.12], [AWAY.stop, 0.12], [AWAY.down, 0]], t) };
};
const fireAway = {
  machine: 'fightFlight', seconds: AWAY.seconds, moment: 2.3,
  frames: [[0, [-1.8, 0, -1.2, 1.8, 5.1, 8.8]]],
  pose: awayPose,
  clips: (t) => [
    spin(t), t < AWAY.up ? held('Posture_04_Takeoff_To_Flight', t) : held('Posture_01_Grounded_Idle', 0),
    ...(t >= AWAY.first && t < AWAY.stop ? [{ name: REPEATER, age: t - AWAY.first, loop: true }] : []),
  ],
  aim(t) {
    const pose = awayPose(t), foe = AWAY_FOES[t < AWAY.turn ? 0 : 1];
    const dx = foe[0] - pose.x, dz = foe[1] - pose.z, weight = smooth(between(t, 0.8, AWAY.first)) * (1 - smooth(between(t, AWAY.stop, AWAY.down)));
    return { yaw: (Math.atan2(dx, dz) - pose.yaw) * weight, pitch: -Math.atan2(pose.y, Math.hypot(dx, dz)) * weight };
  },
  shots: awayShots.map(({ at, foe }) => ({ at, flight: 0.18, kind: 'quarrel', from: 'crossbow_muzzle', to: [AWAY_FOES[foe][0], 1.25, AWAY_FOES[foe][1]] })),
  rivals: [
    knight({ path: [[0, -1.4, 11.8], [0.9, ...AWAY_FOES[0]]], blows: awayShots.filter((s) => s.foe === 0).map((s) => s.at + 0.18), dies: AWAY.turn - 0.1 }),
    knight({ from: 0.5, path: [[0.5, 1.6, 13], [1.6, ...AWAY_FOES[1]]], blows: awayShots.filter((s) => s.foe === 1).map((s) => s.at + 0.18), dies: AWAY.stop + 0.05, clips: [[0, 'Idle', { loop: true }], [2.2, 'Idle', { loop: true }]] }),
  ],
  cues: awayShots.map(({ at, foe }) => ({ at: at + 0.18, type: 'pricked', point: [AWAY_FOES[foe][0], 1.3, AWAY_FOES[foe][1] - 0.2] })),
};

// --- DRAG-OON ---------------------------------------------------------------------------------------------------------
// fire(t): the machine as the game's own fire (DragOonFieldEffects.mjs) reads it. Points are in the turntable's frame.

// Raze the Pasture: the fuel spreads through the grass for as long as it is held, and then it is let go.
const RAZE = Object.freeze({ hold: 0.7, spark: 2.7, light: 3.15, seconds: 6.6, centre: [0, 0, 9.0] });
const razeRadius = (t) => 1.0 + 2.1 * smooth(between(t, RAZE.hold, RAZE.spark));
const raze = {
  machine: 'dragOon', seconds: RAZE.seconds, moment: RAZE.light + 0.4,
  frames: [[0, [-2.4, 0, -2.2, 2.4, 3.2, 11.8]]],
  pose: still,
  clips: () => [held('Val_01_Stationary_Rest', 0)],
  aim: (t) => ({ yaw: 0, pitch: -0.1 * smooth(between(t, 0.2, RAZE.hold)) * (1 - smooth(between(t, RAZE.light + 0.6, RAZE.light + 1.2))) }),
  fire: (t) => ({
    raze: t >= RAZE.hold && t < RAZE.light ? { phase: t < RAZE.spark ? 'holding' : 'delay', center: RAZE.centre, radius: razeRadius(t) } : null,
    fields: t >= RAZE.light ? [{ center: RAZE.centre, radius: razeRadius(RAZE.spark), bornAt: RAZE.light, expiresAt: RAZE.seconds - 0.2 }] : [],
  }),
  rivals: [
    knight({ path: [[0, -1.0, 13.4], [0.9, -0.95, 8.6]], clips: [[0, 'Idle', { loop: true }]], burning: [RAZE.light, RAZE.light + 2.0], blows: [RAZE.light, RAZE.light + 0.6], dies: RAZE.light + 1.0 }),
    knight({ from: 0.3, path: [[0.3, 1.1, 14.2], [1.4, 0.9, 9.9]], clips: [[0, 'Idle', { loop: true }]], burning: [RAZE.light + 0.05, RAZE.light + 2.2], blows: [RAZE.light + 0.1, RAZE.light + 0.7], dies: RAZE.light + 1.25 }),
  ],
  cues: [{ at: RAZE.light, type: 'lit', point: [0, 0.3, 9.0], radius: 2.6 }],
};

// Flight Like Hell: off the ground on its own fire, cannons turned straight down, over the top of them, and home.
const HELL = Object.freeze({ leap: 0.7, high: 1.6, over: 3.0, stay: 3.7, home: 5.5, down: 6.3, seconds: 7.2 });
const hellZ = (t) => keyed([[HELL.leap, 0], [HELL.high, 1.0], [HELL.over, 5.6], [HELL.stay, 5.9], [HELL.home, 0.2], [HELL.down, 0]], t);
const hellFirst = 2.35, hellNext = 2.95;
const hell = {
  machine: 'dragOon', seconds: HELL.seconds, moment: 3.0,
  frames: [[0, [-2.4, 0, -2.6, 2.4, 6.2, 10.0]]],
  pose: (t) => ({ ...still(), z: hellZ(t), y: keyed([[HELL.leap, 0], [HELL.high, 3.3], [HELL.stay, 3.3], [HELL.home, 2.6], [HELL.down, 0]], t), pitch: keyed([[HELL.leap, 0], [HELL.high, 0.07], [HELL.over, 0.05], [HELL.stay, -0.06], [HELL.home, -0.04], [HELL.down, 0]], t) }),
  clips: (t) => [
    held('Val_05_Cannons_FlightLikeHell_Down', t < HELL.leap ? 0 : t < HELL.home ? Math.min(0.9, (t - HELL.leap) * 1.2) : Math.min(1.98, 1.38 + (t - HELL.home) * 0.8)),
    held('Val_07_Underside_Shutters_OpenClose', t < HELL.down ? Math.min(0.75, t) : 0.75 + (t - HELL.down)),
  ],
  fire: (t) => ({
    leap: t > 0.15 && t < HELL.leap ? { phase: 'charging', charge: between(t, 0.15, HELL.leap) } : null,
    down: t >= HELL.leap + 0.25 && t < HELL.home - 0.1,
  }),
  rivals: [
    knight({ path: [[0, -0.7, 10.6], [0.9, -1.3, 6.3]], burning: [hellFirst, hellFirst + 2.2], blows: [hellFirst, hellFirst + 0.5], dies: hellFirst + 0.75 }),
    knight({ from: 0.2, path: [[0.2, 1.3, 12.4], [1.3, 1.3, 7.8]], burning: [hellNext, hellNext + 2.2], blows: [hellNext, hellNext + 0.45], dies: hellNext + 0.8 }),
  ],
  cues: [
    { at: HELL.leap, type: 'leap', phase: 'launch', point: [0, 0.1, 0] },
    { at: HELL.down, type: 'leap', phase: 'landing', point: [0, 0.05, 0] },
  ],
};

// Camp Fire: down on its belly, everything shut, and a ring of fire for whoever came to climb it.
const CAMP = Object.freeze({ settle: 0.4, lit: 1.35, burn: 2.0, out: 4.3, seconds: 5.4 });
const camp = {
  machine: 'dragOon', seconds: CAMP.seconds, moment: 2.2,
  frames: [[0, [-3.0, 0, -3.4, 3.0, 3.2, 7.4]]],
  pose: still,
  clips(t) {
    const age = t < CAMP.out ? Math.min(1.1, Math.max(0, t - CAMP.settle)) : Math.min(2.58, 1.9 + (t - CAMP.out));
    return ['Comp_CampFire_Suspension_Stance', 'Comp_Visor_Shutter_Seal', 'Comp_Cannons_Fortified_Tuck'].map((name) => held(name, age));
  },
  fire: (t) => ({ camp: t >= CAMP.lit && t < CAMP.out ? 'lit' : t >= CAMP.settle && t < CAMP.lit ? 'sealed' : t >= CAMP.out && t < CAMP.out + 0.6 ? 'opening' : null }),
  rivals: [knight({
    path: [[0.2, -0.5, 10.4], [CAMP.burn, -0.5, 4.5], [CAMP.burn + 0.35, -0.5, 4.5], [CAMP.burn + 1.5, -0.9, 7.0]],
    heading: (t) => Math.PI * smooth(between(t, CAMP.burn + 0.2, CAMP.burn + 0.45)), clips: [[0, 'Stagger']],
    burning: [CAMP.burn, 99], blows: [CAMP.burn, CAMP.burn + 0.5], dies: CAMP.burn + 1.55,
  })],
  cues: [],
};

// Brimming with Potential: the furnace run far past its mark, the whole hull shaking and venting, and then a spray to
// match.
const BRIM = Object.freeze({ spray: 2.2, stop: 4.3, seconds: 5.8 });
const brim = {
  machine: 'dragOon', seconds: BRIM.seconds, moment: 2.9,
  frames: [[0, [-2.4, 0, -2.8, 2.4, 3.4, 11.4]]],
  pose(t) {
    const strain = smooth(between(t, 0.3, BRIM.spray)) * (1 - smooth(between(t, BRIM.stop, BRIM.seconds - 0.3)));
    return { ...still(), x: Math.sin(t * 61) * 0.016 * strain, y: Math.abs(Math.sin(t * 47)) * 0.014 * strain, roll: Math.sin(t * 39) * 0.005 * strain };
  },
  clips: (t) => [{ name: 'Comp_Brimming_Shutter_Flutter', age: t, loop: true }],
  aim: (t) => ({ yaw: 0, pitch: -0.04 + 0.05 * Math.sin(t * 2.2) }),
  fire: (t) => ({ heat: 100 + 120 * smooth(between(t, 0.1, BRIM.spray)) * (1 - smooth(between(t, BRIM.stop, BRIM.seconds))), brimming: t < BRIM.stop + 0.5, spray: t >= BRIM.spray && t < BRIM.stop }),
  rivals: [
    knight({ path: [[0, -1.5, 13.6], [1.1, -1.5, 9.0]], clips: [[0, 'Idle', { loop: true }], [1.7, 'Guard', { hold: 0.6 }]], burning: [BRIM.spray + 0.45, BRIM.stop + 1.0], blows: [BRIM.spray + 0.45, BRIM.spray + 0.9], dies: BRIM.spray + 1.15 }),
    knight({ from: 0.3, path: [[0.3, 1.4, 14.4], [1.5, 1.4, 9.9]], clips: [[0, 'Idle', { loop: true }], [2.0, 'Guard', { hold: 0.6 }]], burning: [BRIM.spray + 0.55, BRIM.stop + 1.2], blows: [BRIM.spray + 0.6, BRIM.spray + 1.1], dies: BRIM.spray + 1.5 }),
  ],
  cues: [0.5, 1.0, 1.4, 1.75, 2.0].flatMap((at, i) => [{ at, type: 'steam', part: i % 2 ? 'fx_steam_vent_ML' : 'fx_steam_vent_MR', count: 3 + i, spread: 0.9 }]),
};

// --- MEDESCISION ------------------------------------------------------------------------------------------------------
// harpoon(t): the harpoon away from its launcher: { x, y, z (its tip), prongs (0..1), slack } with the rope behind it.

// Don't Take It Out!: in, opened out, and not coming out: dragged along the ground, swung up and slammed down.
const TAKE = Object.freeze({ fire: 0.95, hit: 1.13, open: 1.3, drag: 1.75, near: 3.3, lift: 3.6, top: 4.05, slam: 4.4, seconds: 6.2 });
const TAKE_FAR = 7.6, TAKE_NEAR = 4.7;
const takeAt = (t) => {
  if (t < TAKE.drag) return { x: 0, y: 0, z: TAKE_FAR };
  const z = TAKE_FAR + (TAKE_NEAR - TAKE_FAR) * smooth(between(t, TAKE.drag, TAKE.near));
  if (t < TAKE.lift) return { x: 0, y: 0, z };
  const up = smooth(between(t, TAKE.lift, TAKE.top)), down = between(t, TAKE.top, TAKE.slam) ** 2;
  return { x: -0.9 * smooth(between(t, TAKE.lift, TAKE.slam)), y: 2.3 * up * (1 - down), z: TAKE_NEAR + 1.0 * down };
};
const take = {
  machine: 'medescision', seconds: TAKE.seconds, moment: 2.4,
  frames: [[0, [-1.5, 0, -2.0, 1.4, 3.6, 8.8]]],
  pose: (t) => ({ ...still(), z: 0.06 * Math.sin(t * 40) * (t > TAKE.drag && t < TAKE.near ? 0.12 : 0) }),
  clips: (t) => [
    ...(t >= TAKE.drag && t < TAKE.near ? [held('Anim_Grapple_Fire_Reel', 1.0 + (t - TAKE.drag) * 0.8)] : [held('Val_01_Stationary_Rest', 0)]),
  ],
  harpoon(t) {
    if (t < TAKE.fire || t > TAKE.slam + 0.9) return null;
    if (t < TAKE.hit) return { x: 0, y: 1.66 - 0.35 * between(t, TAKE.fire, TAKE.hit), z: 2.7 + (TAKE_FAR + 0.1 - 2.7) * between(t, TAKE.fire, TAKE.hit), prongs: 0, slack: 0.15 };
    const at = takeAt(t);
    return { rival: 0, x: at.x, y: at.y + 1.28, z: at.z + 0.1, prongs: smooth(between(t, TAKE.hit, TAKE.open)), slack: t < TAKE.drag ? 0.25 * (1 - between(t, TAKE.open, TAKE.drag)) : 0 };
  },
  rivals: [(t) => {
    if (t < TAKE.drag) return knight({ path: [[0, 0, 11.6], [0.75, 0, TAKE_FAR]], clips: [[0, 'Idle', { loop: true }], [TAKE.hit, 'Stagger'], [TAKE.hit + 0.5, 'Stagger', { hold: 0.3 }]], blows: [TAKE.hit, TAKE.open] })(t);
    const at = takeAt(t), dead = t >= TAKE.slam;
    // hauled: leaning back against it, heels dug in
    return {
      x: at.x, z: at.z, lift: at.y, heading: 0, burning: false, chill: 0,
      tumble: t < TAKE.lift ? 0.34 * smooth(between(t, TAKE.drag, TAKE.drag + 0.3)) : keyed([[TAKE.lift, 0.34], [TAKE.top, 0.9], [TAKE.slam, 1.3], [TAKE.slam + 0.4, 0]], t),
      plan: dead ? { clip: 'Death', time: t - TAKE.slam, loop: false } : t < TAKE.lift ? { clip: 'Stagger', time: 0.24 + 0.04 * Math.sin(t * 13), loop: false } : { clip: 'Air', time: t, loop: true },
      death: dead ? { age: t - TAKE.slam, push: { x: 0, z: 1 } } : null, reactions: [],
    };
  }],
  cues: [
    { at: TAKE.fire, type: 'steam', part: 'fx_harpoon_muzzle', count: 4 },
    { at: TAKE.hit, type: 'crash', point: [0, 1.3, TAKE_FAR - 0.25] },
    { at: TAKE.open, type: 'clang', point: [0, 1.3, TAKE_FAR + 0.2] },
    ...[2.0, 2.3, 2.6, 2.9, 3.15].map((at) => ({ at, type: 'dust', point: [0, 0.03, takeAt(at).z] })),
    { at: TAKE.slam, type: 'slam', point: [-0.9, 0.03, TAKE_NEAR + 1.0] },
  ],
};

// Spearer of Bad News: two Fireballs met in the air, a thrust each; then the one who threw them comes on, into the
// barrage.
const NEWS = Object.freeze({ cast1: 0.95, meet1: 1.42, cast2: 1.85, meet2: 2.32, charge: 2.6, reach: 3.35, fall: 4.45, stop: 4.6, seconds: 6.0 });
const NEWS_FAR = 8.2, NEWS_NEAR = 4.35, NEWS_MEET = 4.2;
const newsBeats = [];
for (let at = NEWS.reach + 0.06; at < NEWS.fall; at += 0.12) newsBeats.push(at);
const news = {
  machine: 'medescision', seconds: NEWS.seconds, moment: 3.8,
  frames: [[0, [-1.4, 0, -1.9, 1.4, 2.5, 9.2]]],
  pose: still,
  clips(t) {
    for (const meet of [NEWS.meet1, NEWS.meet2]) if (t >= meet - 0.11 && t < meet + 0.31) return [held('Anim_SpearerOfBadNews_TapIntercept', t - meet + 0.11)];
    if (t >= NEWS.reach - 0.25 && t < NEWS.stop) return [{ name: 'Anim_SpearerOfBadNews_HoldBarrage_Loop', age: t - NEWS.reach + 0.25, loop: true }];
    return [held('Val_01_Stationary_Rest', 0)];
  },
  spells: [
    { at: NEWS.cast1, until: NEWS.meet1, spell: 'fireball', by: 0, to: [0, 1.62, NEWS_MEET] },
    { at: NEWS.cast2, until: NEWS.meet2, spell: 'fireball', by: 0, to: [0, 1.62, NEWS_MEET] },
  ],
  rivals: [knight({
    path: [[0, 0, 11.6], [0.6, 0, NEWS_FAR], [NEWS.charge, 0, NEWS_FAR], [NEWS.reach, 0, NEWS_NEAR]],
    clips: [[0, 'Cast', { rate: 0.9 }], [1.45, 'Cast', { rate: 0.9 }], [2.35, 'Idle', { loop: true }], [NEWS.reach, 'Stagger', { hold: 0.2 }]],
    blows: newsBeats, thrown: { at: NEWS.fall, over: 0.6, x: -0.3, z: 6.6, lift: 0.5 }, dies: NEWS.fall,
  })],
  cues: [
    { at: NEWS.meet1, type: 'snuffed', point: [0, 1.62, NEWS_MEET] }, { at: NEWS.meet2, type: 'snuffed', point: [0, 1.62, NEWS_MEET] },
    ...newsBeats.map((at, i) => ({ at, type: 'speared', point: [(i % 3 - 1) * 0.12, 1.25 + (i % 2) * 0.2, NEWS_NEAR - 0.25] })),
  ],
};

// Infucision: three infusions loaded one after another, and all of them delivered by the one harpoon.
export const INFUCISION_LOADS = Object.freeze([
  { at: 0.55, spell: 'fireball', tint: 0xff6a24 }, { at: 1.35, spell: 'frostfire', tint: 0x7fd6ff }, { at: 2.15, spell: 'gale', tint: 0x7fe39a },
]);
const FUSE = Object.freeze({ fire: 3.2, hit: 3.4, back: 4.1, home: 4.7, seconds: 6.4 });
const FUSE_AT = 7.6;
const fuse = {
  machine: 'medescision', seconds: FUSE.seconds, moment: FUSE.hit + 0.15,
  frames: [[0, [-1.5, 0, -2.0, 1.4, 2.6, 5.4]], [2.6, [-1.5, 0, -1.9, 1.4, 2.8, 9.6]]],
  pose: still,
  clips(t) {
    const load = INFUCISION_LOADS.filter((l) => t >= l.at - 0.1).at(-1);
    return load && t < FUSE.fire - 0.1 ? [held('Anim_Infusion_Pulse_And_Treat', Math.min(1.58, (t - load.at + 0.1) * 2))] : [held('Val_01_Stationary_Rest', 0)];
  },
  // what the reservoirs carry now (each load stays until the harpoon is spent)
  infused: (t) => (t < FUSE.hit ? INFUCISION_LOADS.filter((l) => t >= l.at).map((l) => l.tint) : []),
  harpoon(t) {
    if (t < FUSE.fire || t > FUSE.home) return null;
    const out = between(t, FUSE.fire, FUSE.hit), back = smooth(between(t, FUSE.back, FUSE.home));
    return { x: 0, y: 1.66 - 0.35 * out * (1 - back), z: 2.7 + (FUSE_AT + 0.05 - 2.7) * out * (1 - back), prongs: 0, slack: t < FUSE.hit ? 0.15 : 0.35 * (1 - back), infused: t < FUSE.hit };
  },
  rivals: [knight({
    from: 1.9, path: [[1.9, 0, 12.8], [2.85, 0, FUSE_AT]], clips: [[0, 'Guard', { hold: 0.6 }], [FUSE.hit, 'Stagger']],
    blows: [FUSE.hit, FUSE.hit + 0.3], burning: [FUSE.hit, FUSE.seconds - 0.4], chilled: [FUSE.hit, 99],
    thrown: { at: FUSE.hit + 0.42, over: 0.75, x: -0.4, z: 9.0, lift: 1.3 }, dies: FUSE.hit + 0.42,
  })],
  cues: [
    ...INFUCISION_LOADS.map((l, i) => ({ at: l.at, type: 'loaded', part: ['Medical_Reservoir_R1', 'Medical_Reservoir_R2', 'fx_infucision_breech'][i], tint: l.tint })),
    { at: FUSE.hit, type: 'burst', spell: 'fireball', point: [0, 1.3, FUSE_AT - 0.2], radius: 1.3 },
    { at: FUSE.hit + 0.16, type: 'burst', spell: 'frostfire', point: [0, 1.3, FUSE_AT - 0.2], radius: 1.3 },
    { at: FUSE.hit + 0.42, type: 'dust', point: [0, 0.05, FUSE_AT] },
  ],
};

/** Every demonstration, by Skill. */
export const SIEGE_DEMOS = Object.freeze({
  longArmToTheJaw: longArm, beatToThePunch: beat, hellpingHand: hellping, ramFingerFlick: flick,
  coldHowTouching: cold, boltToTheOccasion: occasion, lookAroundAndFindOut: lookAround,
  doNotStopMyAscension: ascension, narrowToOne: narrow, fireAwayRightHere: fireAway,
  razeThePasture: raze, flightLikeHell: hell, campFire: camp, brimmingWithPotential: brim,
  dontTakeItOut: take, spearerOfBadNews: news, infucision: fuse,
});

/** What the camera keeps in view at t: [x0, y0, z0, x1, y1, z1] in the turntable's frame. */
export function demoFrame(demo, t) {
  let box = demo.frames[0][1];
  for (const [from, next] of demo.frames) if (t >= from) box = next;
  return box;
}
