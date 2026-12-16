// Pure helpers for the tour's props (tourProps.mjs), kept apart from three.js so they can be tested on their own.

// The pieces of a knight's armour: each a part of him a smith would make whole (the helm, the cuirass, the hips, each
// pauldron, upper arm, gauntlet, thigh, greave and boot, the cape, the tabard), and his sword. Which of them a bone
// moves, by its name; null if the name says nothing (a bone a new model brings: whatever it hangs from says then).
const NAMED = [
  [/^(socketsword|herosword|sword)/, 'sword'], [/^cape/, 'cape'], [/^tabard/, 'tabard'],
  [/^(head|neck|crest|plume|jaw|visor|helm)/, 'helm'], [/^(chest|spine|clavicle|shoulder)/, 'cuirass'],
  [/^pauldron/, 'pauldron'], [/^upperarm/, 'arm'],
  [/^(forearm|elbow|hand|wrist|palm|finger|thumb|index|middle|ring|little|pinky|socketsorcery)/, 'forearm'],
  [/^(thigh|upperleg)/, 'thigh'], [/^(shin|calf|knee|lowerleg)/, 'greave'], [/^(foot|toe|ankle|heel)/, 'boot'],
  [/^(pelvis|hips?)/, 'hips'],
];
const SIDED = new Set(['pauldron', 'arm', 'forearm', 'thigh', 'greave', 'boot']);
export function chunkOf(boneName) {
  const name = String(boneName).replace(/[.\s_]/g, '').toLowerCase();
  const piece = NAMED.find(([is]) => is.test(name))?.[1] ?? null;
  if (!SIDED.has(piece)) return piece;
  return piece + (/l$/.test(name) ? 'L' : 'R');
}

/** The piece a bone moves, from its own name or the nearest bone above it that has one. */
export function chunkOfBone(bone) {
  for (let at = bone; at; at = at.parent) {
    const chunk = chunkOf(at.name ?? '');
    if (chunk) return chunk;
  }
  return 'hips';
}

// How the pieces hold together as he goes. Whole: eight big ones you could count from across a field (the helm, the
// body, two arms, two legs, the cape, the sword).
const WHOLE = Object.freeze({
  helm: 'helm', cuirass: 'body', hips: 'body', tabard: 'body', cape: 'cape', sword: 'sword',
  pauldronL: 'armL', armL: 'armL', forearmL: 'armL', pauldronR: 'armR', armR: 'armR', forearmR: 'armR',
  thighL: 'legL', greaveL: 'legL', bootL: 'legL', thighR: 'legR', greaveR: 'legR', bootR: 'legR',
});
// where a big piece may come in two as well: the elbow or the knee
const BREAKS = Object.freeze([
  { forearmL: 'gauntletL' }, { forearmR: 'gauntletR' }, { greaveL: 'shinL', bootL: 'shinL' }, { greaveR: 'shinR', bootR: 'shinR' },
]);

// The ways he may go: `heap` (he drops where he stood, in his big pieces), `scatter` (every plate for itself, thrown
// all round), `blown` (his big pieces, in one direction, very much further than the occasion called for).
export const FALLS = Object.freeze({ heap: 0.45, scatter: 0.25, blown: 0.3 });
export function pickFall(random = Math.random) {
  let roll = random();
  for (const [manner, share] of Object.entries(FALLS)) { roll -= share; if (roll < 0) return manner; }
  return 'heap';
}

/** Which piece each chunk of him goes with, this time: whole, but for one or two joints that give; or all apart. */
export function piecesFor(manner, random = Math.random) {
  if (manner === 'scatter') return Object.fromEntries(Object.keys(WHOLE).map((chunk) => [chunk, chunk === 'tabard' ? 'hips' : chunk]));
  const pieces = { ...WHOLE };
  const joints = [...BREAKS];
  for (let left = 1 + Math.floor(random() * 2); left > 0; left -= 1) Object.assign(pieces, joints.splice(Math.floor(random() * joints.length), 1)[0]);
  return pieces;
}

// a triangle (corners with a = how far along the cut's axis) split at `cut`: [the triangles below it, those above]
export function splitAt(corners, cut) {
  const mixCorner = (a, b, t) => ({
    p: a.p.map((x, k) => x + (b.p[k] - x) * t),
    uv: a.uv && a.uv.map((x, k) => x + (b.uv[k] - x) * t),
    c: a.c && a.c.map((x, k) => x + (b.c[k] - x) * t),
    a: a.a + (b.a - a.a) * t,
  });
  const side = (below) => {
    const out = [];
    for (let i = 0; i < 3; i += 1) {
      const a = corners[i];
      const b = corners[(i + 1) % 3];
      const inA = below ? a.a <= cut : a.a > cut;
      const inB = below ? b.a <= cut : b.a > cut;
      if (inA) out.push(a);
      if (inA !== inB) out.push(mixCorner(a, b, (cut - a.a) / (b.a - a.a)));
    }
    const fan = [];
    for (let i = 1; i + 1 < out.length; i += 1) fan.push([out[0], out[i], out[i + 1]]);
    return fan;
  };
  return [side(true), side(false)];
}
