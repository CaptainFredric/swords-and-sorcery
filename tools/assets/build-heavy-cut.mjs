// The heavy third cut of an ordinary chain, seen from outside: from wherever the cut before it left the sword (out on the
// right after the backhand, low on the left after the forehand), up over the top in one gathering rise, and straight
// down through the aim with a step in behind it, home to the stance as the chain restarts. One clip a side:
// Chop_From_Right and Chop_From_Left, the chain's own clock from the third strike's slot (SWORD_CHAIN.starts[2]) on.
//
// It takes the place of two authored clips played one into the other (Slash_2_to_3 and Slash_3): the sword wandered at
// the top of its raise, stood still, then crossed the whole cut in four frames, 37 degrees to the left of the aim.
//
//   node tools/assets/build-heavy-cut.mjs [--check]     (--check: say what the clips do, write nothing)
import { fileURLToPath } from 'node:url';
import { apply, worldMatrices } from '../../scripts/lib/glbPose.mjs';
import { CHOP, CHOP_SEC } from '../../client/game/swordChainPresentation.mjs';
import { keyed } from '../../client/game/chivalryChain.mjs';
import { BLADE, FLAT, FPS, add, column, dot, id, idle, lerp, lowest, model, mul, off, place, poseAt, qinv, qmul, qrot, quatOf, slerp, smooth, solve, stand, sub, unit, up, writeSidecarClip } from './lib/knightSolver.mjs';

const DEG = Math.PI / 180;
// the blade by its rise from level ahead (past 90: tipped back over his head) and how far round to the right that plane is
const bladeAt = (rise, round) => { const c = -Math.cos(rise * DEG), r = round * DEG; return [-c * Math.sin(r), Math.sin(rise * DEG), c * Math.cos(r)]; };
const turnOf = (w, name) => { const x = column(w, name, 0); return Math.atan2(-x[2], x[0]) / DEG; }; // to his left

/** Where a clip's frame has him, as the tracks below take it. */
function from(clip, time) {
  const pose = poseAt(clip, time), w = worldMatrices(model, pose), q = quatOf(w[id('socket_sword')]), blade = qrot(q, BLADE);
  // (which way each elbow lies off the line from its shoulder to its hand)
  const pole = (side) => { const a = place(w, `upper_arm.${side}`), e = place(w, `forearm.${side}`), h = place(w, `hand.${side}`), way = unit(sub(h, a)); return off(sub(e, a), way); };
  const pitch = up(w, 'pelvis'), yaw = turnOf(w, 'pelvis');
  return { pose, hips: place(w, 'pelvis'), yaw, twist: turnOf(w, 'chest') - yaw, pitch, bend: up(w, 'chest') - pitch - stand.spine - stand.chest,
    hilt: place(w, 'socket_sword'), rise: Math.asin(blade[1]) / DEG, round: Math.atan2(blade[0], -blade[2]) / DEG, flat: qrot(q, FLAT), poleR: pole('R'), poleL: pole('L'),
    handL: place(w, 'hand.L'), footL: place(w, 'foot.L'), footR: place(w, 'foot.R') };
}
const END = CHOP_SEC, S = stand;
// Seconds from the slot's start: 0.36 is the contact. Metres, degrees; yaw and twist to his left.
const common = {
  hips: [[0.24, [0.01, 1.03, -0.01], 0.4], [0.3, [0.01, 0.99, -0.15]], [0.36, [0, 0.9, -0.33]], [0.43, [0, 0.855, -0.39], 0.4], [0.5, [0, 0.89, -0.32]], [0.58, [0, 0.99, -0.12]], [END, S.at]],
  yaw: [[0.24, -14], [0.36, 7], [0.44, 12], [0.56, 5], [END, 0]],
  twist: [[0.24, -20], [0.36, 11], [0.44, 18], [0.56, 5], [END, 0]],
  pitch: [[0.24, -7], [0.3, -1], [0.36, 7], [0.44, 11], [0.52, 8], [END, S.pitch]],
  bend: [[0.24, -4], [0.3, 6], [0.36, 22], [0.44, 33], [0.52, 25], [END, 0]],
  hilt: [[0.22, [0.29, 2.09, 0.1], 0.5], [0.265, [0.245, 2.1, 0.0]], [0.31, [0.17, 1.9, -0.55]], [0.36, [0.1, 1.47, -0.99]], [0.41, [0.06, 1.13, -1.03]], [0.46, [0.06, 0.96, -0.92], 0.5], [0.52, [0.16, 0.91, -0.66]], [0.58, [0.37, 0.88, -0.28]], [END, S.hilt]],
  rise: [[0.215, 122], [0.24, 124], [0.27, 104], [0.3, 66], [0.33, 27], [0.36, 0], [0.4, -20], [0.44, -36], [0.48, -40], [0.54, -41], [END, -41]],
  round: [[0.215, 14], [0.27, 5], [0.33, 0], [0.44, 0], [0.5, 14], [0.57, 70], [END, 122]],
  flat: [[0.22, [-1, 0, 0.1]], [0.44, [-1, 0, 0]], [0.54, [-0.95, -0.2, 0.2]], [END, S.flat]],
  poleR: [[0.22, [1, -0.1, -0.7]], [0.36, [0.8, -0.7, 0]], [0.46, [0.8, -0.9, 0.5]], [END, S.poleR]],
  // (the free hand up toward the man as the sword goes back, flung down and behind with the blow)
  handL: [[0.24, [-0.27, 1.52, -0.5], 0.3], [0.36, [-0.48, 1.22, -0.1]], [0.45, [-0.52, 1.06, 0.06], 0.4], [0.56, [-0.4, 1.12, -0.2]], [END, S.handL]],
  poleL: [[0.24, [-1, -0.7, 0.2]], [0.4, [-1, -0.3, 0.8]], [END, S.poleL]],
  // (the left foot picked up as the sword tips over, planted with the blow)
  footL: [[0.27, [-0.26, 0.3, -0.3]], [0.35, [-0.24, 0.193, -0.5], 0], [0.455, [-0.24, 0.193, -0.5], 0], [0.55, [-0.26, 0.265, -0.24]], [0.63, S.footL, 0], [END, S.footL]],
  footR: [[0.2, S.footR], [END, S.footR]],
};
const raise = {
  Chop_From_Right: { start: from('Slash_2', 0.467), hips: [[0.12, [-0.03, 0.995, -0.12]]], yaw: [[0.12, -22]], twist: [[0.12, -30]], pitch: [], bend: [[0.12, 14]],
    hilt: [[0.09, [0.72, 1.66, 0.05]], [0.16, [0.5, 1.98, 0.11]]], rise: [[0.08, 40], [0.15, 92]], round: [[0.08, 80], [0.15, 44]], flat: [[0.1, [-0.7, 0.2, 0.7]]], poleR: [[0.12, [0.9, -0.5, -0.4]]],
    handL: [[0.13, [-0.12, 1.38, -0.52]]], footL: (s) => [[0.15, s.footL, 0]], footR: () => [] },
  Chop_From_Left: { start: from('Slash_1', 0.467), hips: [[0.12, [0.06, 0.995, -0.12]]], yaw: [[0.12, 8]], twist: [[0.12, -4]], pitch: [], bend: [[0.12, 14]],
    hilt: [[0.08, [-0.22, 1.32, -0.68]], [0.15, [0.08, 1.8, -0.32]]], rise: [[0.08, 22], [0.15, 80]], round: [[0.08, -36], [0.15, -6]], flat: [[0.1, [-0.85, -0.3, 0.4]]], poleR: [[0.12, [1, -0.5, -0.3]]],
    handL: [[0.13, [-0.32, 1.42, -0.3]]], footL: (s) => [[0.15, s.footL, 0]], footR: (s) => [[0.1, [0.345, 0.225, -0.1]]] },
};
const TRACKS = Object.fromEntries(Object.entries(raise).map(([clip, r]) => {
  const own = (name) => (typeof r[name] === 'function' ? r[name](r.start) : r[name] ?? []), first = (name) => r.start[name];
  return [clip, Object.fromEntries(Object.keys(common).map((name) => [name, [[0, first(name)], ...own(name), ...common[name]]]))];
}));

// The upper arm swung to its place without rolling over on itself: the solver rolls it with the elbow's bend, and an arm
// raised overhead took its pauldron round with it and showed the plate's dark inside. The forearm takes the turn instead,
// and neither the elbow nor the hand moves. (Below 0: rolled the other way, which keeps the plate on top of the shoulder
// while the sword is up, not hung behind it.)
const ROLL_KEPT = { R: [[0.02, 0], [0.12, -0.42], [0.27, -0.42], [0.345, 0], [END, 0]], L: [[0, 0], [END, 0]] };
function unrolled(pose, time) {
  for (const side of ['R', 'L']) {
    const arm = id(`upper_arm.${side}`), fore = id(`forearm.${side}`), rest = idle[arm].r, rel = qmul(qinv(rest), pose[arm].r);
    const twist = unit([0, rel[1], 0, rel[3]]), swing = qmul(rel, qinv(twist)), now = unit(qmul(rest, qmul(swing, slerp([0, 0, 0, 1], twist, keyed(ROLL_KEPT[side], time)))));
    pose[fore] = { ...pose[fore], r: unit(qmul(qmul(qinv(now), pose[arm].r), pose[fore].r)) };
    pose[arm] = { ...pose[arm], r: now };
    const plate = id(`pauldron.${side}`); pose[plate] = { ...pose[plate], r: slerp(idle[plate].r, now, 0.8) }; // (the game turns it again: pauldronFollow)
  }
  return pose;
}

export function chopPose(clip, time, bare = false) {
  const at = (name) => keyed(TRACKS[clip][name], time), yaw = at('yaw'), twist = at('twist'), bend = at('bend');
  const k = { ...S, at: at('hips'), yaw, twist, pitch: at('pitch'), spine: S.spine + bend / 2, chest: S.chest + bend / 2, head: S.head - 0.55 * bend, look: Math.max(-58, Math.min(58, -0.9 * (yaw + twist))),
    hilt: at('hilt'), blade: bladeAt(at('rise'), at('round')), flat: at('flat'), poleR: at('poleR'), handL: at('handL'), poleL: at('poleL'), footL: at('footL'), footR: at('footR') };
  let pose = solve(k);
  for (let pass = 0; pass < 4 && time > 0.03 && time < END - 0.03; pass += 1) {
    const L = Math.max(0, 0.003 - lowest(pose, ['Boot.L'])), R = Math.max(0, 0.003 - lowest(pose, ['Boot.R']));
    if (Math.max(L, R) < 0.002) break;
    k.footL = [k.footL[0], k.footL[1] + L, k.footL[2]]; k.footR = [k.footR[0], k.footR[1] + R, k.footR[2]];
    pose = solve(k);
  }
  pose = unrolled(pose, time);
  if (bare) return pose;
  // the stance it comes home to, bone for bone
  if (time > END / 2) { const w = smooth((END - time) / 0.1); return w >= 1 ? pose : pose.map((x, i) => ({ t: lerp(idle[i].t, x.t, w), r: slerp(idle[i].r, x.r, w), s: x.s })); }
  // the follow-through it leaves: what that frame has that the solver would not is let go as the sword comes up, each
  // bone's own turn (an arm's in the world: the backhand ends with it rolled half round on itself, and unwinding that
  // joint by joint folded the elbow and dipped the sword)
  const keep = 1 - smooth(time / LET_GO);
  if (keep <= 0) return pose;
  const was = LEAVING[clip] ??= leaving(clip), out = pose.map((x) => ({ t: [...x.t], r: x.r, s: x.s })), solved = worldMatrices(model, pose);
  for (let i = 0; i < out.length; i += 1) { out[i].r = unit(qmul(pose[i].r, slerp([0, 0, 0, 1], was.own[i], keep))); out[i].t = add(pose[i].t, mul(was.moved[i], keep)); }
  for (const name of ARMS) {
    const want = qmul(quatOf(solved[id(name)]), slerp([0, 0, 0, 1], was.world[name], keep)), parent = quatOf(worldMatrices(model, out)[model.parent[id(name)]]);
    out[id(name)].r = unit(qmul(qinv(parent), want));
  }
  return out;
}
const LET_GO = 0.17, LEAVING = {}, ARMS = ['R', 'L'].flatMap((side) => [`upper_arm.${side}`, `forearm.${side}`, `hand.${side}`]);
function leaving(clip) {
  const was = raise[clip].start.pose, bare = chopPose(clip, 0, true), a = worldMatrices(model, was), b = worldMatrices(model, bare);
  return { own: was.map((x, i) => qmul(qinv(bare[i].r), x.r)), moved: was.map((x, i) => sub(x.t, bare[i].t)), world: Object.fromEntries(ARMS.map((name) => [name, qmul(qinv(quatOf(b[id(name)])), quatOf(a[id(name)]))])) };
}
export const TIMES = [...new Set([...Array.from({ length: Math.ceil(END * FPS * 2) }, (_, f) => +(f / FPS / 2).toFixed(5)), CHOP.contact, END])].sort((a, b) => a - b);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const joint = (w, a, b) => Math.acos(Math.max(-1, Math.min(1, dot(column(w, a, 1), column(w, b, 1))))) / DEG, f = (v) => v.map((x) => x.toFixed(2).padStart(5)).join(' ');
  for (const clip of Object.keys(raise)) {
    const poses = TIMES.map((t) => chopPose(clip, t)); let last = null;
    console.log(clip);
    TIMES.forEach((t, i) => {
      const w = worldMatrices(model, poses[i]), hilt = place(w, 'socket_sword'), tip = apply(w[id('socket_sword')], [0, 0, -1.18]), blade = qrot(quatOf(w[id('socket_sword')]), BLADE), moved = (n, v) => (last ? Math.round(Math.hypot(...v.map((x, c) => x - last[n][c])) * 100) : 0);
      console.log(`${t.toFixed(3)} hilt ${f(hilt)} tip ${f(tip)} moved ${moved('hilt', hilt)}/${moved('tip', tip)} rise ${(Math.asin(blade[1]) / DEG).toFixed(0)} heading ${(Math.atan2(blade[0], -blade[2]) / DEG).toFixed(0)} elbow R${joint(w, 'upper_arm.R', 'forearm.R').toFixed(0)} L${joint(w, 'upper_arm.L', 'forearm.L').toFixed(0)} wrist R${joint(w, 'forearm.R', 'hand.R').toFixed(0)} knees ${joint(w, 'thigh.L', 'shin.L').toFixed(0)}/${joint(w, 'thigh.R', 'shin.R').toFixed(0)}`);
      last = { hilt, tip };
    });
    if (!process.argv.includes('--check')) writeSidecarClip({ clip, duration: END, times: TIMES, poses, source: 'authored by tools/assets/build-heavy-cut.mjs' });
  }
}
