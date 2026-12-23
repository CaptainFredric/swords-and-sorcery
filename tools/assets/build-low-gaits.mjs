// Low to the ground: the knight's crouch (still, and creeping) and his crawl. Authored by where his hands, knees, feet
// and hilt are and solved onto the shipped skeleton, as the crawling slam is (build-disaster-crawl.mjs), and kept in the
// same motion sidecar.
//
//   node tools/assets/build-low-gaits.mjs [--check]     (--check: say what the clips do, write nothing)
//
// The knight faces -z, +x is his right, metres, the floor at y = 0. In both gaits a limb on the ground goes straight back
// at the pace the clip is played for (LOW_GAITS, client/game/spellbladeMotion.mjs), so what is planted stays planted.
import { LOW_GAITS } from '../../client/game/spellbladeMotion.mjs';
import { FPS, lowest, poseAt, smooth, solve, stand, writeSidecarClip } from './lib/knightSolver.mjs';

const TAU = Math.PI * 2, sin = (p) => Math.sin(p * TAU), cos = (p) => Math.cos(p * TAU);
// a limb's place in its stride: on the ground from `front` to `back` for the first half, then lifted and brought forward
function stride(phase, front, back, lift) {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.5) return { z: front + (back - front) * p * 2, y: 0, up: 0 };
  const s = (p - 0.5) * 2, e = s + Math.sin(TAU * s) * -0.06;
  return { z: back + (front - back) * (e * e * (3 - 2 * e) * 0.7 + e * 0.3), y: lift * Math.sin(Math.PI * s) ** 0.8, up: Math.sin(Math.PI * s) };
}
const CLEAR = ['Boot.L', 'Boot.R', 'Greave.L', 'Greave.R', 'Breastplate', 'Gauntlet.L', 'Gauntlet.R', 'HelmetJaw', 'HeroSword'];
// whatever still goes into the floor is lifted out of it, each by its own limb
function settle(k, tabards = null, down = 0) {
  let pose = solve(k, tabards, down);
  for (let pass = 0; pass < 6; pass += 1) {
    const sink = (...names) => Math.max(0, 0.004 - lowest(pose, names));
    const L = sink('Boot.L'), R = sink('Boot.R'), body = sink('Breastplate', 'Greave.L', 'Greave.R', 'HelmetJaw'), hand = sink('Gauntlet.L'), fist = sink('Gauntlet.R'), sword = sink('HeroSword');
    if (Math.max(L, R, body, hand, fist, sword) < 0.002) break;
    const lift = (v, by) => [v[0], v[1] + by, v[2]];
    k.footL = lift(k.footL, L); k.footR = lift(k.footR, R); k.at = lift(k.at, body * 0.8); k.handL = lift(k.handL, hand); k.hilt = lift(k.hilt, Math.max(fist, sword * 0.7)); k.blade = lift(k.blade, sword * 0.5);
    pose = solve(k, tabards, down);
  }
  return pose;
}

// ---- the crouch: the hips down between the heels, the back long and low over the front knee, the sword held ready at
// his right with its point toward whoever is coming, the spell hand up before his chest
const low = {
  ...stand, at: [0.02, 0.53, 0.12], pitch: 38, yaw: -8, roll: 0, spine: 9, chest: 3, neck: -12, head: -30, look: 8,
  handL: [-0.2, 0.78, -0.62], poleL: [-1, -0.7, 0.2], fingersL: [0.15, 0.55, -0.85], palmL: [0.35, -0.75, -0.55],
  hilt: [0.44, 0.62, -0.3], poleR: [1, 0.1, 0.9], blade: [-0.12, 0.16, -1], flat: [1, 0.2, 0],
  footL: [-0.24, 0.185, -0.26], kneeL: [-0.45, 0.1, -1], toesL: stand.toesL, soleL: stand.soleL,
  footR: [0.27, 0.23, 0.42], kneeR: [0.75, -0.1, -1], toesR: [0.12, -0.75, -0.65], soleR: [-0.05, 0.65, -0.75],
};
function crouchIdle(p) {
  const b = sin(p), c = cos(p);
  return settle({ ...low, at: [low.at[0] + 0.006 * c, low.at[1] + 0.008 * b, low.at[2]], chest: low.chest - 1.6 * b, head: low.head + 1.2 * b, look: low.look + 2 * c,
    handL: [low.handL[0], low.handL[1] + 0.012 * b, low.handL[2]], hilt: [low.hilt[0], low.hilt[1] + 0.01 * b, low.hilt[2]], blade: [low.blade[0] + 0.02 * c, low.blade[1] + 0.02 * b, -1] });
}
function crouchWalk(p) {
  const half = LOW_GAITS.Low_Creep.stride / 2, L = stride(p, -half - 0.02, half - 0.02, 0.17), R = stride(p + 0.5, -half - 0.02, half - 0.02, 0.17);
  // the heel comes up as the foot is left behind, and stays up until it is carried through
  const toes = (s, side) => { const h = Math.max(smooth((s.z - 0.12) / 0.35), s.up * smooth((s.z + 0.3) / 0.4)); const t = stand[`toes${side}`], o = stand[`sole${side}`]; return { t: [t[0], t[1] - h * 0.75, t[2] + h * 0.3], o: [o[0], o[1] - h * 0.3, o[2] - h * 0.55], h }; };
  const l = toes(L, 'L'), r = toes(R, 'R'), sway = cos(p), bob = Math.cos(p * 2 * TAU + 0.6);
  return settle({ ...low, at: [0.025 * -sin(p + 0.0), 0.56 - 0.018 * bob, 0.06], pitch: 43, yaw: 9 * sway, roll: 3 * -sin(p), spine: 8, chest: 2, twist: -15 * sway, neck: -14, head: -34, look: 4 * sway,
    handL: [-0.24, 0.74 + 0.02 * bob, -0.58 + 0.09 * sway], hilt: [0.45, 0.6 + 0.02 * bob, -0.24 - 0.07 * sway], blade: [-0.1 + 0.05 * sway, 0.12, -1],
    footL: [-0.17, 0.185 + L.y + l.h * 0.05, L.z], toesL: l.t, soleL: l.o, kneeL: [-0.35, 0.1, -1],
    footR: [0.19, 0.185 + R.y + r.h * 0.05, R.z], toesR: r.t, soleR: r.o, kneeR: [0.4, 0.1, -1] });
}

// ---- the crawl: flat out, an elbow and the opposite knee drawn up together, then the other pair, the body slung between
const prone = poseAt('AllNatural_Lightning_Faceplant_PopUp', 0.4); // (how its tabards lie)
const flat = { toes: [0, -0.3, 0.95], sole: [0, 0.95, 0.3] };
function crawl(p) {
  const s = LOW_GAITS.AllNatural_Crawl_Loop.stride, L = stride(p, -0.98, -0.98 + s, 0.11), R = stride(p + 0.5, -1.0, -1.0 + s, 0.08);
  // (a knee goes with the opposite hand: the foot is drawn up as that hand reaches, and pushes as it pulls)
  const fL = stride(p + 0.5, 0.58, 0.58 + s, 0.05), fR = stride(p, 0.58, 0.58 + s, 0.05), w = cos(p);
  const out = (f) => smooth((1.02 - f.z) / 0.42); // how far a knee is drawn up, and so out to the side
  const a = out(fL), b = out(fR);
  return settle({ ...stand, at: [0.035 * -w, 0.3, 0.2], pitch: 82, yaw: 9 * w, roll: 9 * w, spine: -8, chest: -14, twist: -16 * w, neck: -12, head: -36, look: 6 * w,
    handL: [-0.3 - 0.03 * L.up, 0.1 + L.y, L.z], poleL: [-1, 0.25, 0.35], fingersL: [0.12, 0.12 + 0.3 * L.up, -1], palmL: [0.15, -1, -0.12],
    hilt: [0.42 + 0.04 * R.up, 0.17 + R.y, R.z + 0.05], poleR: [1, 0.3, 0.4], blade: [0.1 - 0.05 * w, -0.05 + 0.05 * R.up, -1], flat: [0, 1, -0.05],
    footL: [-0.24 - 0.2 * a, 0.17 + fL.y, fL.z], kneeL: [-1, 0.05 - 0.25 * a, -0.5 * a], toesL: [-0.35 * a, -0.3, 0.95], soleL: flat.sole,
    footR: [0.24 + 0.2 * b, 0.17 + fR.y, fR.z], kneeR: [1, 0.05 - 0.25 * b, -0.5 * b], toesR: [0.35 * b, -0.3, 0.95], soleR: flat.sole }, prone, 1);
}

const CLIPS = [['Low_Crouch', 2.4, crouchIdle], ['Low_Creep', LOW_GAITS.Low_Creep.duration, crouchWalk], ['AllNatural_Crawl_Loop', LOW_GAITS.AllNatural_Crawl_Loop.duration, crawl]];
for (const [clip, duration, pose] of CLIPS) {
  const n = Math.round(duration * FPS), times = Array.from({ length: n + 1 }, (_, i) => (i * duration) / n), poses = times.map((t, i) => pose(i === n ? 0 : t / duration));
  console.log(clip, poses.length, 'frames; lowest', Math.min(...poses.map((x) => lowest(x, CLEAR))).toFixed(3));
  if (!process.argv.includes('--check')) writeSidecarClip({ clip, duration, times, poses, source: 'authored by tools/assets/build-low-gaits.mjs' });
}
