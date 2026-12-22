// The crawling slam: the All-Natural Disaster's rarest wind-up. The knight drops flat like a wounded soldier, drags
// himself a little way on one arm, lifts his sword by the hilt, and pats it on the ground; the whole disaster answers.
// Authored here, by where the hands, knees, feet and hilt are, and solved onto the shipped skeleton (two-bone arms and
// legs), so that what should touch the floor does and nothing goes through it. The clip joins the motion sidecar
// (spellblade-motion.glb), which the client lays over the model by bone name; the model itself is not touched.
//
//   node tools/assets/build-disaster-crawl.mjs [--check]     (--check: say what the clip does, write nothing)
//
// The knight faces -z, +x is his right, metres, the floor at y = 0. Contact (CONTACT, the hilt on the ground) is the
// server's commit; shared/src/disasterGags.mjs holds the times and server/tests/disaster-crawl.test.mjs holds the two together.
import { fileURLToPath } from 'node:url';
import { apply, worldMatrices } from '../../scripts/lib/glbPose.mjs';
import { skinnedHeights } from '../../scripts/lib/glbSkin.mjs';
import { CRAWL } from '../../shared/src/disasterGags.mjs';
import { EASE, FPS, TIP, column, dot, id, idle, lerp, lowest, meshes, model, poseAt, slerp, smooth, solve, stand, writeSidecarClip } from './lib/knightSolver.mjs';

const CLIP = CRAWL.clip;

// ---- the performance. Body: pelvis place, its pitch (0 upright, 90 face down) and turn, then how far spine, chest,
// neck and head are turned from the one below (negative: back, up). Hands, feet: where the joint is.
const T = CRAWL;
// lying: flat on his belly, chest up off the ground on his left arm, looking ahead; insteps on the floor
const flatFoot = { toes: [0, -0.3, 0.95], sole: [0, 0.95, 0.3] };
const lying = {
  ...stand, at: [0, 0.285, 0.2], pitch: 83, yaw: 0, roll: 0, spine: -9, chest: -16, neck: -12, head: -34, look: 0,
  handL: [-0.3, 0.1, -0.88], poleL: [-1, 0.1, 0.2], fingersL: [0.1, 0.12, -1], palmL: [0.15, -1, -0.12],
  hilt: [0.5, 0.2, -0.85], poleR: [1, 0.15, 0.3], blade: [0.18, -0.13, -1], flat: [0, 1, -0.13],
  footL: [-0.3, 0.17, 1.05], kneeL: [-1, 0.1, 0], toesL: flatFoot.toes, soleL: flatFoot.sole,
  footR: [0.31, 0.17, 1.05], kneeR: [1, 0.1, 0], toesR: flatFoot.toes, soleR: flatFoot.sole,
};
const feet = { footL: [-0.3, 0.17, 0.88], footR: [0.31, 0.17, 0.88] }, reach = { handL: [-0.27, 0.1, -1.02] };
const side = { blade: [0.95, 0.12, -0.35], flat: [0, 1, 0] }; // (the blade carried round level, not through the floor)
const KEYS = [
  { t: 0, ...stand },
  // the knees go, a hand goes out
  { t: 0.08, ease: 'fall', ...stand, at: [0, 0.82, 0.02], pitch: 28, spine: 8, chest: 2, head: -14, handL: [-0.3, 0.62, -0.62], poleL: [-1, -0.2, 0.3], fingersL: [0, -0.3, -0.95], palmL: [1, -0.2, 0],
    hilt: [0.6, 0.78, -0.3], poleR: [1, 0, 0.6], ...side, footL: [-0.25, 0.22, 0.25], footR: [0.3, 0.22, 0.28], kneeL: [-0.4, 0, -1], kneeR: [0.5, 0, -1] },
  { t: 0.16, ease: 'line', ...lying, at: [0, 0.5, 0.12], pitch: 60, spine: 0, chest: -4, head: -30, handL: [-0.3, 0.11, -0.78], hilt: [0.54, 0.4, -0.68], blade: [0.45, -0.1, -1], flat: [0, 1, -0.1],
    footL: [-0.28, 0.18, 0.72], footR: [0.3, 0.18, 0.75], kneeL: [-0.7, -0.4, -0.7], kneeR: [0.7, -0.4, -0.7] },
  // flat on the floor (and a small bounce of the armour)
  { t: 0.23, ease: 'land', ...lying, spine: -4, chest: -6, head: -26 },
  // one pull: the left hand planted out ahead, the body dragged up to it, the right knee drawn up and pushing
  { t: 0.33, ease: 'smooth', ...lying, ...reach, look: 14, footR: [0.42, 0.17, 0.8] },
  { t: 0.5, ease: 'smooth', ...lying, at: [0.01, 0.295, 0.03], roll: -5, ...reach, ...feet, look: -8, hilt: [0.5, 0.2, -0.95] },
  // the hilt is raised, not very far, with some effort: the point never leaves the floor
  { t: 0.56, ease: 'smooth', ...lying, at: [0.01, 0.29, 0.03], ...reach, ...feet, hilt: [0.5, 0.2, -0.95] },
  { t: T.raised, ease: 'smooth', ...lying, at: [0, 0.295, 0.03], roll: 7, chest: -20, head: -36, look: -12, ...reach, ...feet, hilt: [0.48, 0.68, -0.84], poleR: [1, 0, 0.5], blade: [0.18, -0.61, -1], flat: [0, 1, -0.61] },
  // and brought down
  { t: T.contact, ease: 'fall', ...lying, at: [0, 0.28, 0.03], roll: -2, chest: -13, head: -30, look: -4, ...reach, ...feet, hilt: [0.5, 0.19, -0.95] },
  { t: T.contact + 0.07, ease: 'land', ...lying, at: [0, 0.29, 0.03], chest: -14, head: -34, ...reach, ...feet, hilt: [0.5, 0.225, -0.95] },
  // he watches it go, exactly as he meant it to
  { t: T.contact + 0.2, ease: 'smooth', ...lying, at: [0, 0.285, 0.03], chest: -18, neck: -15, head: -40, look: 4, ...reach, ...feet, hilt: [0.5, 0.195, -0.95] },
  { t: T.contact + 0.42, ease: 'smooth', ...lying, at: [0, 0.285, 0.03], chest: -18, neck: -15, head: -40, look: 9, ...reach, ...feet, hilt: [0.5, 0.195, -0.95] },
  // up: hands under him, the chest first, then a knee, then a foot
  { t: T.contact + 0.6, ease: 'smooth', ...lying, at: [0, 0.44, 0.1], pitch: 64, spine: -6, chest: -10, neck: -4, head: -22, handL: [-0.32, 0.1, -0.68], poleL: [-1, 0.1, 0.5], hilt: [0.52, 0.22, -0.72], poleR: [1, 0.1, 0.5],
    footL: [-0.28, 0.17, 0.68], kneeL: [-0.6, -0.5, -0.7], footR: [0.3, 0.17, 0.62], kneeR: [0.6, -0.5, -0.7] },
  { t: T.contact + 0.8, ease: 'smooth', ...lying, at: [0, 0.66, 0.06], pitch: 36, spine: 2, chest: -4, neck: -4, head: -18, handL: [-0.34, 0.45, -0.42], poleL: [-1, 0, 0.5], fingersL: [0, -0.4, -0.9], palmL: [1, -0.2, 0],
    hilt: [0.58, 0.55, -0.48], poleR: [1, 0, 0.6], ...side, footL: [-0.25, 0.24, 0.5], toesL: [0, -0.8, 0.3], soleL: [0, 0.3, 0.8], kneeL: [-0.3, -0.3, -1],
    footR: [0.29, 0.2, -0.1], toesR: stand.toesR, soleR: stand.soleR, kneeR: [0.35, 0.1, -1] },
  { t: T.contact + 0.98, ease: 'smooth', ...stand, at: [0, 0.94, -0.01], pitch: 12, head: stand.head - 6, hilt: [0.58, 0.88, -0.2], blade: [0.95, -0.3, 0.05], flat: stand.flat, footL: [-0.26, 0.24, 0.1] },
  { t: T.duration, ease: 'smooth', ...stand },
];
const FIELDS = Object.keys(KEYS[0]).filter((k) => k !== 't' && k !== 'ease');
function keyed(time) {
  let i = 0; while (i < KEYS.length - 2 && time > KEYS[i + 1].t) i += 1;
  const a = KEYS[i], b = KEYS[i + 1], w = EASE[b.ease ?? 'smooth'](Math.max(0, Math.min(1, (time - a.t) / (b.t - a.t))));
  return Object.fromEntries(FIELDS.map((k) => [k, lerp(a[k], b[k], w)]));
}

const prone = poseAt('AllNatural_Lightning_Faceplant_PopUp', 0.4); // (how its tabards lie: this clip's lie the same)
export function crawlPose(time) {
  const down = smooth(time / 0.24) * (1 - smooth((time - T.contact - 0.42) / 0.5)), k = keyed(time);
  let pose = solve(k, prone, down);
  // whatever still goes into the floor is lifted out of it: a foot by its foot, a knee or the chest by the body
  for (let pass = 0; pass < 5 && time > 0.03 && time < T.duration - 0.03; pass += 1) {
    const sink = (names) => Math.max(0, 0.004 - lowest(pose, names));
    const L = sink(['Boot.L']), R = sink(['Boot.R']), body = sink(['Breastplate', 'Greave.L', 'Greave.R', 'HelmetJaw']), hand = sink(['Gauntlet.L']), sword = sink(['HeroSword']);
    if (Math.max(L, R, body, hand, sword) < 0.002) break;
    const lift = (v, by) => [v[0], v[1] + by, v[2]];
    k.footL = lift(k.footL, L); k.footR = lift(k.footR, R); k.at = lift(k.at, body * 0.8); k.handL = lift(k.handL, hand); k.hilt = lift(k.hilt, sword * 0.7); k.blade = lift(k.blade, sword * 0.5);
    pose = solve(k, prone, down);
  }
  // the stance itself at both ends, bone for bone (the solve's elbows and knees are its own)
  const w = Math.min(smooth(time / 0.09), smooth((T.duration - time) / 0.22));
  return w >= 1 ? pose : pose.map((x, i) => ({ t: lerp(idle[i].t, x.t, w), r: slerp(idle[i].r, x.r, w), s: x.s }));
}

// ---- what it does, measured on the model
const BODY = ['Boot.L', 'Boot.R', 'Greave.L', 'Greave.R', 'Breastplate', 'Gauntlet.L', 'Gauntlet.R', 'HelmetShell', 'HelmetJaw', 'HeroSword'].filter((n) => meshes.has(n));
// (30 frames a second, and one more on the beat itself: the hilt is down exactly when the server says)
const TIMES = [...new Set([...Array.from({ length: Math.ceil(T.duration * FPS) + 1 }, (_, f) => Math.min(T.duration, f / FPS)), T.contact])].sort((a, b) => a - b);
const poses = TIMES.map(crawlPose);
export function measure() {
  return poses.map((pose, f) => {
    const w = worldMatrices(model, pose), h = skinnedHeights(model, meshes, pose, BODY);
    const crown = Math.max(...BODY.filter((n) => n !== 'HeroSword').map((n) => h[n][1]));
    const bend = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(column(w, a, 1), column(w, b, 1))))) * 180 / Math.PI;
    return { t: +TIMES[f].toFixed(3), low: Object.fromEntries(BODY.map((n) => [n, +h[n][0].toFixed(3)])), crown: +crown.toFixed(2), tip: apply(w[id('socket_sword')], TIP).map((v) => +v.toFixed(3)),
      wristR: +bend('forearm.R', 'hand.R').toFixed(0), wristL: +bend('forearm.L', 'hand.L').toFixed(0), elbowR: +bend('upper_arm.R', 'forearm.R').toFixed(0), elbowL: +bend('upper_arm.L', 'forearm.L').toFixed(0) };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const m of measure()) {
    const under = Object.entries(m.low).filter(([, y]) => y < -0.01).map(([n, y]) => `${n} ${y}`).join(', ');
    console.log(`${m.t.toFixed(2)}  crown ${m.crown}  hilt/tip ${m.tip.join(' ')}  sword low ${m.low.HeroSword}  chest ${m.low.Breastplate}  elbows R${m.elbowR} L${m.elbowL} wrists R${m.wristR} L${m.wristL}  ${under ? `UNDER ${under}` : ''}`);
  }
  if (!process.argv.includes('--check')) writeSidecarClip({ clip: CLIP, duration: T.duration, times: TIMES, poses, source: 'authored by tools/assets/build-disaster-crawl.mjs' });
}
