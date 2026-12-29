import * as THREE from 'three';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';
import { GESTURES, gesturePose } from '../game/spellbladeGestures.mjs';
import { RENOWNER_REST, renownerStance, stanceAt } from '../../shared/worlds/renownerGeometry.mjs';
import { renownerCoinGeometry } from './renownerFigure.mjs';

// A judgment, staged before the Renowner in the Court of Merit: what he does, what the knight before him does, where the
// coins go and where it is watched from, for each beat of the scene the host is playing (shared/sim/renownerJudgments.mjs).
// It knows only the beat and when it began. The knight here is an actor in the player's own cloth, not the player: the
// player's controls are locked, and he may already be dead, which the scene will get to.
//
// The court's own space: the Renowner stands at z 16.2 facing -z, the knight before him on the dais facing +z.

const DAIS = 0.8, SEAT = 1.4, HOME_Z = 13.3, ASIDE = 1.55, STATUE_Z = 16.2;
const COINS = 420, COIN_R = 0.115, COIN_THICK = 0.026, CELL = 0.19;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const seg = (t, a, b) => smooth((t - a) / (b - a));
const mix = (a, b, k) => a + (b - a) * k;
const D = Math.PI / 180;

/** The ground of the dais, its seat and its stairs, under a point. */
export function courtGround(x, z) {
  if (z >= 14.5 && Math.abs(x) <= 4.5) return SEAT;
  if (z >= 13.5 && Math.abs(x) <= 2) return DAIS + Math.ceil((z - 13.5) * 3) * 0.2;
  if (z >= 12) return DAIS;
  if (z >= 10.5) return Math.ceil((z - 10.5) / 1.5 * 4) * 0.2;
  return 0;
}

// ------------------------------------------------------------------------------------------------ what he does
const s = (turn, swing, pitch, roll, distance, height, lean) => ({ turn: turn * D, swing: swing * D, pitch: pitch * D, roll: roll * D, distance, height, lean });
const HELD = -0.16;                       // the top of the downstroke, where a raised sword waits
const raised = (t, over = 1.1) => renownerStance('downstroke', Math.min(HELD, mix(-1.05, HELD, t / over)));
const falling = (t) => renownerStance('downstroke', Math.min(0.5, HELD + t));
const drawnAside = (t) => renownerStance('coin', Math.min(0, -1.05 + t));
// the flat of the blade on one shoulder and then, over his bowed head, on the other
const TAPS = [
  [0, s(0, 0, 40, 90, 1.0, 2.9, 0.02)], [0.5, s(6, 0, -47, 90, 1.2, 2.3, 0.54)], [0.68, s(6, 0, -51, 90, 1.2, 2.28, 0.56)],
  [0.95, s(0, 0, -34, 90, 1.2, 2.42, 0.5)], [1.2, s(-6, 0, -51, 90, 1.2, 2.28, 0.56)], [1.36, s(-6, 0, -47, 90, 1.2, 2.3, 0.54)], [1.7, s(-3, 0, -26, 90, 1.1, 2.6, 0.34)],
];
// down like an execution, and stopped with a hand's breadth to spare
const SPARED = [[0, renownerStance('downstroke', HELD)], [0.2, s(0, 0, -38, 0, 1.2, 2.34, 0.54)], [0.27, s(0, 0, -42, 0, 1.2, 2.32, 0.55)], [0.4, s(0, 0, -40, 0, 1.2, 2.33, 0.54)], [1.15, s(0, 0, -40, 0, 1.2, 2.33, 0.54)], [1.4, s(0, 0, -16, 40, 1.1, 2.7, 0.36)]];
const kickAt = (t, at, rate = 9) => (t >= at ? Math.exp(-(t - at) * rate) : 0);
const rest = () => ({ ...RENOWNER_REST });
/** Leaning back a little from what he has just fired. */
const kicked = (stance, k) => ({ ...stance, lean: stance.lean - k * 0.09, height: stance.height + k * 0.04 });
const pays = (t, more = 0) => ({ stance: kicked(drawnAside(1.05 + t), more * 0.25 * Math.sin(t * 34)), rest: { hatch: seg(t, 0, 0.25) * (1 + 0.05 * more * Math.sin(t * 41)), tray: seg(t, 0.05, 0.3), nod: 0.3 } });

const HE = {
  SWORD_RAISE: (t, d) => ({ stance: raised(t, Math.min(1.1, d)), rest: { nod: 0.22 } }),
  KNIGHTING: (t) => ({ stance: stanceAt(TAPS, t), rest: { nod: 0.3 }, settle: 0.4 }),
  SWORD_FEINT: (t) => ({ stance: stanceAt(SPARED, t), rest: { nod: 0.3 }, settle: 0.02 }),
  REWARD_COIN: (t) => ({ ...pays(t), settle: 0.45 }),
  REWARD_FLOOD: (t) => ({ ...pays(t, seg(t, 0.3, 0.6)), settle: 0.45 }),
  // (and over the heap of it, with every solemnity, he is knighted)
  COIN_DELUGE: (t) => (t < 1.9 ? pays(t + 2.8, 1) : { stance: stanceAt(TAPS.map(([at, pose]) => [at, { ...pose, pitch: pose.pitch + 0.03 }]), t - 1.9), rest: { nod: 0.35, hatch: 1 - seg(t, 1.9, 2.3) }, settle: 0.35 }),
  SOLEMN_JUDGMENT: (t) => ({ stance: rest(), rest: { nod: 0.34 * seg(t, 0.2, 0.9), look: Math.sin(t * 1.6) * 0.06 }, settle: 0.6 }),
  // (the slot opened with all due ceremony, on nothing)
  NO_REWARD: (t) => ({ stance: drawnAside(1.05), rest: { nod: 0.3, hatch: seg(t, 0.45, 0.85) * (1 - seg(t, 2.05, 2.13)), tray: seg(t, 0.7, 1.0) * (1 - seg(t, 2.2, 2.6)) }, settle: 0.5 }),
  CONSOLATION_COIN: (t) => ({ stance: drawnAside(1.05), rest: { hatch: 0.5 * seg(t, 0.15, 0.4) * (1 - seg(t, 1.0, 1.2)), tray: seg(t, 0.35, 0.6), nod: 0.3 }, settle: 0.55 }),
  CONSOLATION_REACTION: (t) => ({ stance: drawnAside(1.05), rest: { tray: 1 - seg(t, 0, 0.4), nod: 0.24 }, settle: 0.4, home: 1.0 }),
  SWORD_EXECUTION: (t) => ({ stance: falling(t), rest: { nod: 0.1 }, settle: 0.02 }),
  SWORD_EVADED: (t) => ({ stance: falling(t), rest: { nod: 0.1 }, settle: 0.02 }),
  SWORD_RESET: (t) => ({ stance: renownerStance('downstroke', 0.5 + t * 0.7), rest: { nod: 0.05 }, settle: 0.2 }),
  LATE_COIN: (t) => ({ stance: drawnAside(1.05), rest: { hatch: 0.5 * seg(t, 0.3, 0.5) * (1 - seg(t, 1.2, 1.4)), tray: seg(t, 0.4, 0.7), nod: 0.3 }, settle: 0.6 }),
  I_HAVE_SURPASSED_JUDGEMENT: (t) => ({ stance: rest(), rest: { nod: 0.16 * seg(t, 1.2, 1.7), look: 0.22 }, settle: 1.3 }),
  RECEIVE_COMPENSATION: (t) => ({ stance: drawnAside(t), rest: { hatch: seg(t, 0.5, 1.0), nod: 0.3 }, settle: 0.4 }),
  COIN_PRESENTED: (t) => ({ stance: drawnAside(t), rest: { hatch: seg(t, 0.45, 0.95), nod: 0.26 }, settle: 0.4 }),
  COIN_EXECUTION: (t) => ({ stance: kicked(drawnAside(1.05), kickAt(t, 0.1)), rest: { hatch: 1 + kickAt(t, 0.1) * 0.25, tray: -0.5 * kickAt(t, 0.1), nod: 0.26 - kickAt(t, 0.1) * 0.2 } }),
  COIN_OFFERED: (t) => ({ stance: drawnAside(1.05), rest: { hatch: 1, tray: 0.35 * seg(t, 0.1, 0.4), nod: 0.32 } }),
  COIN_RECLAIMED: (t) => ({ stance: drawnAside(1.05), rest: { hatch: 1 - seg(t, 0.42, 0.52), tray: mix(0.35, -1, seg(t, 0.05, 0.3)) * (1 - seg(t, 0.8, 1.3)), nod: 0.32 }, home: 1.1 }),
  CLAIM_REWARD: (t) => ({ stance: drawnAside(1.05), rest: { hatch: 1 - seg(t, 1.5, 2.0), nod: 0.26 }, home: 2.0 }),
  SWORD_AFTERTHOUGHT: (t) => ({ stance: renownerStance('downstroke', t < 0.4 ? mix(-1.05, HELD, smooth(t / 0.4)) : Math.min(0.5, HELD + t - 0.4) + Math.max(0, t - 1.5) * 0.7), rest: { nod: 0.08 }, settle: 0.1 }),
  NOTHING_FURTHER: (t) => ({ stance: rest(), rest: { nod: 0.2 }, settle: 1.0 }),
};
HE.COIN_EVADED = HE.COIN_EXECUTION; HE.COIN_RETALIATION = HE.COIN_EXECUTION; HE.SWORD_EVADED_AGAIN = HE.SWORD_AFTERTHOUGHT;

/** What the Renowner does `t` seconds into a beat that lasts `d`: an act for RenownerModel.court. */
export function renownerAct(cue, t, d = 2) {
  const act = (HE[cue] ?? HE.NOTHING_FURTHER)(t, d);
  // (home: from then on he goes back to his rest, the blade before the slot)
  if (act.home !== undefined && t > act.home) return { key: `${cue}:home`, stance: rest(), rest: { nod: 0.2 }, settle: 0.8 };
  return { ...act, key: cue === 'COIN_DELUGE' && t >= 1.9 ? 'COIN_DELUGE:knighted' : cue };
}

// ------------------------------------------------------------------------------------------- what the knight does
const idle = { clip: 'Idle', loop: true, time: 0 }, kneel = { clip: 'Low_Crouch', loop: true, time: 0 };
const played = (kind, t, from = 0, variant = 0.9) => { const { seconds } = GESTURES[kind], age = t - from; return age < 0 || age > seconds ? [] : [gesturePose({ kind, age, seconds, variant })]; };
const looks = (pitch, yaw = 0) => [{ bone: 'neck', axis: [1, 0, 0], angle: pitch * 0.35 }, { bone: 'head', axis: [1, 0, 0], angle: pitch * 0.65 }, { bone: 'head', axis: [0, 1, 0], angle: yaw }];
const bows = (k) => [{ bone: 'spine', axis: [1, 0, 0], angle: -0.42 * k }, { bone: 'chest', axis: [1, 0, 0], angle: -0.26 * k }, { bone: 'head', axis: [1, 0, 0], angle: -0.2 * k }];
/** A hand held out, palm up, for whatever is coming to him. */
const asks = (k, low = 0) => [{ turns: [], weight: k, hands: [{ side: 'L', at: [-0.12, -0.36 - low, -0.46], aim: [0.1, 0.05, -1], palm: [0.1, 1, 0.1], open: true }] }];
const AWAY = (side) => side * Math.PI / 2;
/** Out from under it, fast, to one side: how far (0..1) and turned how much. */
const springs = (t, at) => ({ k: seg(t, at, at + 0.3), turned: seg(t, at - 0.06, at + 0.04) * (1 - seg(t, at + 0.34, at + 0.6)), on: t > at - 0.04 && t < at + 0.42 });
const dodge = (t, at, from, side) => {
  const { k, turned, on } = springs(t, at);
  return { x: mix(from.x, side * ASIDE, k), yaw: AWAY(side) * turned, plan: on ? { clip: 'Dash', time: Math.max(0, t - at) * 1.15, loop: false } : idle, extra: looks(0.2 * (1 - turned)) };
};
// (thrown off his feet, down the steps of the dais and on to the floor)
const shot = (t, at, from) => {
  if (t < at) return { plan: idle, extra: looks(0.15), gestures: asks(1) };
  const since = t - at, k = 1 - (1 - clamp01(since / 0.62)) ** 2, z = mix(from.z, from.z - 3.9, k), arc = since < 0.62 ? 0.75 * Math.sin(Math.PI * clamp01(since / 0.62)) ** 0.8 : 0;
  return { z, lift: mix(courtGround(from.x, from.z), courtGround(from.x, z), smooth(k * 1.2)) + arc - courtGround(from.x, z), plan: { clip: 'Death', time: Math.min(since * 1.5, 1.9), loop: false }, death: { age: since * 1.4, push: { x: 0, z: -1 } } };
};
const cloven = (t, at) => (t < at ? { plan: idle, extra: looks(0.35) } : { z: HOME_Z - 0.95 * seg(t, at, at + 0.55), plan: { clip: 'Death', time: Math.min(t - at, 1.9), loop: false }, death: { age: t - at, push: { x: 0, z: -1 } } });
const comesBack = (t, from, d = 0.95) => (t < d && Math.abs(from.x) > 0.2
  ? { x: mix(from.x, 0, clamp01(t / d)), yaw: -Math.sign(from.x) * AWAY(1) * (1 - seg(t, d - 0.3, d)) * seg(t, 0, 0.15), plan: { clip: 'Walk', loop: true, time: 0, rate: 1.05 } }
  : { x: 0, plan: idle });

const KNIGHT = {
  SWORD_RAISE: (t) => ({ x: 0, plan: idle, extra: [...bows(seg(t, 0.05, 0.35) * (1 - seg(t, 0.6, 0.9))), ...looks(0.5 * seg(t, 0.7, 1.1))] }),
  KNIGHTING: (t) => ({ plan: kneel, extra: looks(-0.35) }),
  // (sure of nothing, and then not dead)
  SWORD_FEINT: (t) => ({ plan: t < 0.1 ? idle : kneel, extra: looks(t < 0.75 ? -0.5 : mix(-0.5, 0.55, seg(t, 0.75, 1.05)), Math.sin(t * 46) * 0.05 * seg(t, 0.12, 0.2) * (1 - seg(t, 0.6, 0.9))),
    gestures: t > 0.08 && t < 1.0 ? [{ turns: [], weight: seg(t, 0.08, 0.2) * (1 - seg(t, 0.75, 1.0)), hands: [{ side: 'L', at: [-0.05, 0.2, -0.2], aim: [0.9, 0.25, -0.2], palm: [0, 0.9, -0.4], open: true }] }] : [] }),
  REWARD_COIN: (t) => ({ plan: idle, extra: looks(-0.35 * (1 - seg(t, 1.1, 1.5))), gestures: asks(seg(t, 0.15, 0.45) * (1 - seg(t, 1.5, 1.85)), 0.1) }),
  REWARD_FLOOD: (t) => ({ plan: idle, extra: looks(0.05), gestures: played('emote:boast', t, 0.25) }),
  COIN_DELUGE: (t) => ({ plan: t < 0.35 ? idle : kneel, extra: looks(mix(-0.2, 0.7, seg(t, 0.4, 1.0))), sunk: 0.62 * seg(t, 0.5, 1.5),
    gestures: [{ turns: [], weight: seg(t, 0.3, 0.6), hands: [{ side: 'L', at: [-0.24, 0.34 + 0.05 * Math.sin(t * 13) * (1 - seg(t, 1.5, 2.2)), -0.16], aim: [-0.1, 1, -0.15], palm: [0, 0.1, -1], open: true }] }] }),
  SOLEMN_JUDGMENT: (t) => ({ x: 0, plan: idle, extra: [...bows(seg(t, 0.1, 0.5) * (1 - seg(t, 0.9, 1.3))), ...looks(0.4 * seg(t, 1.0, 1.4))] }),
  NO_REWARD: (t) => { const peers = seg(t, 1.1, 1.5) * (1 - seg(t, 2.08, 2.2)); return { plan: idle, z: HOME_Z + 0.3 * peers, extra: [...bows(peers), ...looks(-0.1 * (1 - peers), 0.25 * peers)], gestures: asks(seg(t, 0.3, 0.6) * (1 - seg(t, 2.1, 2.5))) }; },
  CONSOLATION_COIN: (t) => ({ x: 0, plan: idle, extra: looks(-0.3), gestures: asks(1, 0.08) }),
  CONSOLATION_REACTION: (t) => ({ plan: idle, coin: true, extra: looks(mix(-0.42, 0.12, seg(t, 1.3, 1.7))), gestures: [{ turns: [], weight: 1, hands: [{ side: 'L', at: [-0.06, mix(-0.4, -0.2, seg(t, 0, 0.6)), mix(-0.46, -0.36, seg(t, 0, 0.6))], aim: [0.2, 0.35, -1], palm: [0.15, 1, 0.45], open: true }] }] }),
  SWORD_EXECUTION: (t) => cloven(t, 0.24),
  SWORD_EVADED: (t, d, from, side) => dodge(t, 0.05, from, side),
  SWORD_EVADED_AGAIN: (t, d, from, side) => dodge(t, 0.44, from, -side),
  COIN_EVADED: (t, d, from, side) => dodge(t, 0.04, from, side),
  // (he takes his time over it, and one more look at the thing that missed)
  I_HAVE_SURPASSED_JUDGEMENT: (t) => ({ plan: idle, extra: looks(0.1), gestures: t < 2.75 ? played('emote:laugh', t, 0.3) : played('emote:boast', t, 2.75) }),
  RECEIVE_COMPENSATION: (t, d, from) => { const walk = comesBack(t, from); return { ...walk, extra: bows(seg(t, 1.0, 1.3) * (1 - 0.7 * seg(t, 1.6, 2.0))), gestures: t > 1.0 ? asks(seg(t, 1.1, 1.5)) : [] }; },
  CLAIM_REWARD: (t, d, from) => { const walk = comesBack(t, from); return { ...walk, extra: looks(0.35 * seg(t, 1.0, 1.4)), gestures: t > 0.95 ? asks(seg(t, 1.0, 1.4)) : [] }; },
  COIN_PRESENTED: (t) => ({ x: 0, plan: idle, extra: [...bows(0.7 * seg(t, 0.5, 0.8) * (1 - seg(t, 1.0, 1.4))), ...looks(-0.1)], gestures: asks(seg(t, 0.8, 1.2)) }),
  COIN_OFFERED: (t) => ({ z: HOME_Z + 0.32 * seg(t, 0.6, 1.1), plan: idle, extra: [...bows(0.55 * seg(t, 0.7, 1.2)), ...looks(-0.15)], gestures: asks(1, 0.1) }),
  COIN_RECLAIMED: (t) => ({ z: HOME_Z + 0.32 * (1 - seg(t, 0.7, 1.1)), plan: idle, extra: bows(0.55 * (1 - seg(t, 0.35, 0.6))), gestures: t < 0.6 ? asks(1 - seg(t, 0.35, 0.6), 0.1) : played('emote:challenge', t, 0.62) }),
  SWORD_AFTERTHOUGHT: (t) => (t < 0.64 ? { plan: idle, extra: looks(0.35), gestures: asks(1 - seg(t, 0.3, 0.5)) } : cloven(t, 0.64)),
  NOTHING_FURTHER: (t) => ({ plan: idle, extra: looks(0.12), gestures: played('emote:refuse', t, 0.15) }),
};
KNIGHT.SWORD_RESET = (t) => cloven(t + 1.6, 0.24);
KNIGHT.LATE_COIN = (t) => cloven(t + 2.9, 0.24);
KNIGHT.COIN_EXECUTION = KNIGHT.COIN_RETALIATION = (t, d, from) => shot(t, 0.16, from);

/** What the knight does `t` seconds into a beat, from where he stood as it began: { x, z, yaw (from facing him), ... }. */
export const knightAct = (cue, t, d, from, side) => ({ x: from.x, z: from.z, yaw: 0, lift: 0, sunk: 0, plan: idle, ...(KNIGHT[cue] ?? KNIGHT.NOTHING_FURTHER)(t, d, from, side) });

// ------------------------------------------------------------------------------------------------ where from
// each from the knight's place as the beat began (x) or, following him, now (at.x); `way`: the side he jumps to
// He is judged from below: the whole of him, crest to plinth, stands over the knight in every shot that has him in it.
const SHOTS = {
  wide: () => ({ from: [3.9, 1.8, 6.9], look: [0, 3.2, 15.4] }),
  side: () => ({ from: [8.3, 2.5, 16.0], look: [0, 3.0, 14.2] }),
  // out in front, where a jump aside is seen for one
  aside: (x, way) => ({ from: [way * 1.5, 1.75, 7.4], look: [way * 0.4, 3.0, 15.0] }),
  face: (x) => (Math.abs(x) > 0.5 ? { from: [x + Math.sign(x) * 1.7, 2.35, 15.4], look: [x + Math.sign(x) * 0.1, 1.98, 13.2] } : { from: [2.75, 2.35, 14.75], look: [0.1, 1.98, 13.2] }),
  slot: () => ({ from: [3.1, 1.9, 8.4], look: [0.1, 3.05, 15.6] }),
  pay: () => ({ from: [3.7, 1.95, 8.5], look: [0, 2.95, 15.2] }),
  // (over the reward and past the slot: what is coming, and to whom)
  thrown: () => ({ from: [8.0, 2.6, 6.2], look: [0, 2.85, 13.6] }),
};
const WATCH = { SWORD_RAISE: 'wide', KNIGHTING: 'side', SWORD_FEINT: 'side', REWARD_COIN: 'pay', REWARD_FLOOD: 'pay', COIN_DELUGE: 'pay', SOLEMN_JUDGMENT: 'wide', NO_REWARD: 'slot', CONSOLATION_COIN: 'slot', CONSOLATION_REACTION: 'face',
  SWORD_EXECUTION: 'side', SWORD_EVADED: 'aside', SWORD_RESET: 'side', LATE_COIN: 'slot', I_HAVE_SURPASSED_JUDGEMENT: 'face', RECEIVE_COMPENSATION: 'pay', COIN_PRESENTED: 'slot', COIN_EXECUTION: 'thrown', COIN_RETALIATION: 'thrown',
  COIN_EVADED: 'aside', COIN_OFFERED: 'slot', COIN_RECLAIMED: 'slot', CLAIM_REWARD: 'face', SWORD_AFTERTHOUGHT: 'side', SWORD_EVADED_AGAIN: 'aside', NOTHING_FURTHER: 'pay' };

// ------------------------------------------------------------------------------------------------ what is heard
const HEARD = { SWORD_EXECUTION: [['swing', 0], ['blow', 0.24]], SWORD_EVADED: [['swing', 0], ['clang', 0.26]], SWORD_FEINT: [['swing', 0]], KNIGHTING: [['tap', 0.62], ['tap', 1.24]], NO_REWARD: [['hatch', 0.5], ['hatch', 2.1]], CONSOLATION_COIN: [['coin', 0.5]], LATE_COIN: [['coin', 0.62]],
  COIN_PRESENTED: [['hatch', 0.5]], RECEIVE_COMPENSATION: [['hatch', 0.55]], COIN_EXECUTION: [['shot', 0.1], ['blow', 0.16]], COIN_RETALIATION: [['shot', 0.1], ['blow', 0.16]], COIN_EVADED: [['shot', 0.1], ['clang', 0.34]], COIN_OFFERED: [['coin', 0.2]], COIN_RECLAIMED: [['coin', 0.2], ['hatch', 0.5]],
  SWORD_AFTERTHOUGHT: [['swing', 0.4], ['blow', 0.64]], SWORD_EVADED_AGAIN: [['swing', 0.4], ['clang', 0.68]], REWARD_COIN: [0, 1, 2, 3, 4].map((i) => ['coin', 0.3 + i * 0.16]), REWARD_FLOOD: Array.from({ length: 16 }, (_, i) => ['coin', 0.25 + i * 0.15]), COIN_DELUGE: [...Array.from({ length: 14 }, (_, i) => ['coin', i * 0.12]), ['tap', 2.55], ['tap', 3.15]] };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _look = new THREE.Vector3();

export class JudgmentStage {
  /** onSound(kind): something worth hearing just happened. */
  constructor(parent, renowner, { onSound = null } = {}) {
    Object.assign(this, { parent, renowner, onSound });
    this.group = new THREE.Group();
    this.group.name = 'judgment-stage';
    parent.add(this.group);
    this.gold = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.36, metalness: 0.45 });
    this.coinGeometry = renownerCoinGeometry(COIN_R);
    this.mesh = new THREE.InstancedMesh(this.coinGeometry, this.gold, COINS);
    Object.assign(this.mesh, { name: 'renowner-coins', count: 0, castShadow: true, receiveShadow: true, frustumCulled: false });
    this.group.add(this.mesh);
    this.held = new THREE.Mesh(this.coinGeometry, this.gold);
    this.held.name = 'the-coin';
    this.held.visible = false;
    // the streak a coin leaves when it is not being given but sent
    this.streak = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.07, 1, 6, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.streak.visible = false;
    this.group.add(this.streak);
    this.coins = [];
    this.heap = new Map();
    this.from = { x: 0, z: HOME_Z };
    this.at = { x: 0, z: HOME_Z };
  }

  #enter() {
    if (this.actor || this.loading) return;
    this.loading = createSpellbladeAsset({ kind: 'thirdPerson' }).then((instance) => {
      if (!instance || this.disposed) { instance?.dispose(); return; }
      this.actor = instance;
      this.holder = new THREE.Group();
      this.holder.name = 'judged-knight';
      this.holder.add(instance.root);
      instance.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.group.add(this.holder);
      instance.sockets.sorcery?.add(this.held);
    }).catch((error) => console.warn('The judged knight did not appear', error));
  }

  /** The knight's own cloth and banner. */
  dress({ cloth = 'crimson', emblem = 'grimoirelee' } = {}) {
    if (!this.actor || this.worn === `${cloth}:${emblem}`) return;
    this.worn = `${cloth}:${emblem}`;
    this.actor.setCloth(cloth);
    this.actor.setEmblem?.(emblem);
  }

  /** ceremony: the host's ({ id, cue, cueAt, endsAt }) or null; side: which way this wave's knight jumps (1, -1). */
  update(now, ceremony, dt, { cosmetics, side = 1, reward = 1 } = {}) {
    if (!ceremony) {
      if (this.id) this.#clear();
      return null;
    }
    this.#enter();
    this.dress(cosmetics);
    if (this.id !== ceremony.id) { this.#clear(); this.id = ceremony.id; this.group.visible = true; }
    const { cue } = ceremony, t = Math.max(0, now - ceremony.cueAt);
    // (no scene plays a beat twice running; a ceremony held for a dropped connection moves its clock, and is the same beat)
    if (cue !== this.cue) {
      this.cue = cue;
      this.from = { ...this.at };
      this.told = new Set();
      this.paid = 0;
    }
    this.t = t;
    this.way = cue === 'SWORD_EVADED_AGAIN' ? -side : side;
    const act = knightAct(cue, t, 2, this.from, side);
    this.at = { x: act.x, z: act.z };
    this.#pose(act, now, dt);
    this.#pour(cue, t, dt, reward, act);
    for (const [i, [kind, at]] of (HEARD[cue] ?? []).entries()) if (t >= at && !this.told.has(i)) { this.told.add(i); if (t < at + 0.4) this.onSound?.(kind); }
    return renownerAct(cue, t);
  }

  #pose(act, now, dt) {
    if (!this.actor) return;
    const { holder, actor } = this;
    holder.visible = true;
    holder.position.set(act.x, courtGround(act.x, act.z) + act.lift - act.sunk, act.z);
    holder.rotation.y = Math.PI + act.yaw;
    actor.animator.setCharacter(act.gestures?.length ? { gestures: act.gestures } : null);
    actor.animator.apply({ ...act.plan, motion: { extra: act.extra ?? [], death: act.death ?? null, reactions: [], now, yaw: holder.rotation.y } }, dt);
    this.held.visible = Boolean(act.coin);
    this.held.position.set(0, 0.03, 0);
    this.held.scale.setScalar(0.75);
  }

  // -------------------------------------------------------------------------------------------------- the coins
  #coin(kind, at, velocity) {
    if (this.coins.length >= COINS) return null;
    const coin = { kind, p: at.clone(), v: velocity, spin: new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 16), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), age: 0, still: false };
    this.coins.push(coin);
    return coin;
  }

  /** Coins let go so as to come down round (x, z), scattered over `spread`. */
  #toss(count, [x, z], spread, seconds = 0.5) {
    const mouth = this.renowner.mouth(_p).clone();
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread, tx = x + Math.cos(a) * r, tz = Math.min(14.95, z + Math.sin(a) * r), air = seconds * (0.85 + Math.random() * 0.3), at = mouth.clone();
      at.x += (Math.random() - 0.5) * 0.44; at.y += (Math.random() - 0.3) * 0.18;
      this.#coin('paid', at, new THREE.Vector3((tx - at.x) / air, (courtGround(tx, tz) - at.y) / air + 4.9 * air, (tz - at.z) / air));
    }
  }

  #pour(cue, t, dt, reward, act) {
    // (how many should have come by now)
    const due = (count) => { const n = Math.max(0, Math.floor(count) - this.paid); this.paid += n; return n; };
    if (cue === 'REWARD_COIN') this.#toss(due(seg(t, 0.25, 1.1) * mix(6, 26, clamp01(reward))), [0, 14.1], 0.5);
    else if (cue === 'REWARD_FLOOD') this.#toss(due(seg(t, 0.2, 2.7) * 150), [0, 13.75], 1.0);
    else if (cue === 'COIN_DELUGE') this.#toss(due(clamp01(t / 1.9) * 260), [this.at.x, HOME_Z + 0.05], 0.5, 0.42);
    else if (['CONSOLATION_COIN', 'LATE_COIN'].includes(cue)) { if (t > 0.45 && due(1)) { this.#toss(1, [0.1, 14.05], 0.1, 0.62); } }
    else if (cue === 'COIN_OFFERED') { if (t > 0.12 && due(1)) this.offered = this.#coin('tray', this.renowner.mouth(_p), new THREE.Vector3()); }
    else if (['COIN_EXECUTION', 'COIN_RETALIATION', 'COIN_EVADED'].includes(cue) && t > 0.1 && due(1) && t < 0.6) this.#fire(cue !== 'COIN_EVADED', act);
    if (cue === 'CONSOLATION_REACTION' && this.coins.length) { const last = this.coins.at(-1); if (last.kind === 'paid' && !last.kept) { last.kept = true; this.coins.pop(); } }
    if (cue === 'COIN_RECLAIMED' && this.offered && t > 0.46) { this.coins = this.coins.filter((c) => c !== this.offered); this.offered = null; }
    this.#move(Math.min(0.05, dt), cue, t);
  }

  /** One coin, at the speed of a crossbow bolt and then some. */
  #fire(hits, act) {
    const mouth = this.renowner.mouth(_p).clone(), to = hits ? new THREE.Vector3(this.from.x, courtGround(this.from.x, this.from.z) + 1.25, this.from.z) : new THREE.Vector3(this.from.x, 1.3, 4);
    const along = to.clone().sub(mouth), reach = along.length();
    along.divideScalar(reach);
    this.streak.visible = true;
    this.streak.position.copy(mouth).addScaledVector(along, reach / 2);
    this.streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), along);
    this.streak.scale.set(1, 1, reach);
    this.streakLeft = 0.22;
    const coin = this.#coin('sent', hits ? to.clone() : mouth, hits ? new THREE.Vector3(0.7, 3.4, 1.2) : along.multiplyScalar(44));
    if (coin && hits) coin.kind = 'spent';
  }

  #height(x, z) {
    return (this.heap.get(`${Math.round(x / CELL)},${Math.round(z / CELL)}`) ?? 0);
  }

  // where a coin comes to rest: on the lowest of the cells about it, so that a heap of them slopes
  #lay(coin) {
    let i = Math.round(coin.p.x / CELL), j = Math.round(coin.p.z / CELL);
    for (let n = 0; n < 8; n += 1) {
      const here = this.heap.get(`${i},${j}`) ?? 0;
      let best = null, low = here - 0.13;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = this.heap.get(`${i + a},${j + b}`) ?? 0; if (h < low) { low = h; best = [a, b]; } }
      if (!best) break;
      i += best[0]; j += best[1];
    }
    const key = `${i},${j}`, h = this.heap.get(key) ?? 0;
    coin.p.set((i + (Math.random() - 0.5) * 0.9) * CELL, 0, (j + (Math.random() - 0.5) * 0.9) * CELL);
    coin.p.y = courtGround(coin.p.x, coin.p.z) + h + COIN_THICK / 2;
    this.heap.set(key, h + (h > 0 ? 0.055 : 0.03));
    const tilt = Math.min(0.7, h * 1.6);
    coin.r.set(-Math.PI / 2 + (Math.random() - 0.5) * tilt, (Math.random() - 0.5) * tilt, Math.random() * 6);
    coin.still = true;
  }

  #move(dt, cue, t) {
    if (this.streakLeft > 0) { this.streakLeft -= dt; this.streak.material.opacity = Math.max(0, this.streakLeft / 0.22); this.streak.visible = this.streakLeft > 0; }
    this.coins.forEach((coin, i) => {
      if (coin.kind === 'tray') {
        // (it sits in the tray, and goes where the tray does)
        const tip = this.renowner.nodes.tray;
        const slide = cue === 'COIN_RECLAIMED' ? seg(t, 0.12, 0.42) : 0, drop = cue === 'COIN_OFFERED' ? seg(t, 0.12, 0.42) : 1;
        this.renowner.group.updateWorldMatrix(true, true);
        coin.p.set(0.06, 0.05 + 0.14 * (1 - drop), mix(0.29, 0.0, Math.max(slide, 1 - drop)));
        tip.localToWorld(coin.p);
        coin.r.set(-Math.PI / 2 - tip.rotation.x, 0, 0.5);
        if (this.parent.matrixWorld) this.parent.worldToLocal(coin.p);
      } else if (!coin.still) {
        coin.age += dt;
        coin.v.y -= 9.8 * dt;
        coin.p.addScaledVector(coin.v, dt);
        coin.r.x += coin.spin.x * dt; coin.r.y += coin.spin.y * dt; coin.r.z += coin.spin.z * dt;
        const floor = courtGround(coin.p.x, coin.p.z) + this.#height(coin.p.x, coin.p.z);
        if (coin.p.y <= floor + COIN_THICK && coin.v.y < 0) {
          if (Math.abs(coin.v.y) < 1.1 || coin.bounced > 1) this.#lay(coin);
          else { coin.bounced = (coin.bounced ?? 0) + 1; coin.p.y = floor + COIN_THICK; coin.v.y *= -0.32; coin.v.x *= 0.42; coin.v.z *= 0.42; coin.spin.multiplyScalar(0.6); }
        }
      }
      this.mesh.setMatrixAt(i, _m.compose(coin.p, _q.setFromEuler(_e.copy(coin.r)), _s.set(1, 1, 1)));
    });
    this.mesh.count = this.coins.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Where the judgment is watched from now. A narrow screen stands further back. */
  frame(camera) {
    const following = this.cue === 'CLAIM_REWARD' ? this.at.x : this.from.x;
    const shot = SHOTS[WATCH[this.cue] ?? 'wide'](following, this.way ?? 1), push = 0.07 * smooth((this.t ?? 0) / 3);
    _look.fromArray(shot.look);
    // (whoever is thrown is followed a little)
    if (this.cue === 'COIN_EXECUTION' || this.cue === 'COIN_RETALIATION') { _look.z -= 1.7 * seg(this.t, 0.16, 0.7); _look.y -= 0.2 * seg(this.t, 0.3, 0.8); }
    camera.position.fromArray(shot.from).sub(_look).multiplyScalar((1.06 - push) * Math.max(1, Math.min(1.7, 1.45 / Math.max(0.5, camera.aspect)))).add(_look);
    camera.lookAt(_look);
    // (what is said about it is written across the foot of the screen: everything a little higher than its middle)
    camera.rotateX(-0.06);
  }

  #clear() {
    this.id = null; this.cue = null; this.offered = null;
    this.coins.length = 0; this.heap.clear();
    this.mesh.count = 0;
    this.streak.visible = false; this.streakLeft = 0;
    this.held.visible = false;
    this.from = { x: 0, z: HOME_Z }; this.at = { ...this.from };
    this.group.visible = false;
    this.actor?.animator.reset?.();
  }

  dispose() {
    this.disposed = true;
    this.group.removeFromParent();
    this.held.removeFromParent();
    this.actor?.dispose();
    this.mesh.dispose();
    this.coinGeometry.dispose();
    this.gold.dispose();
    this.streak.geometry.dispose();
    this.streak.material.dispose();
  }
}
