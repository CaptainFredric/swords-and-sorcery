// The first-person arms' plates: a vambrace and an upper-arm plate built clean, over the sculpt's proportions, for the
// camera that sits half a metre from them. The third-person knight wears the sculpt's own, painted and carved; from the
// eye those were a smear beside the hands' flat facets, torn along the inside of the arm, and unlike left to right.
// So first person keeps the hands, their cuffs and the padded wrists, and between those and the shoulder wears these: the
// hands' own steels, the armour's pale rims, dark padding under them, and a padded ball in the elbow.
import * as THREE from 'three';

const SIDES = 8;
const TAU = Math.PI * 2;
// Each piece is a band round a limb: where it starts and ends along it (0 its joint; 1 the mouth of the cuff, or the
// elbow), its half width there in
// metres, how far its edge stands off, and its colour. `peak` draws the near edge back along the outside of the arm.
export const VAMBRACE = {
  sleeve: { from: 0.02, to: 1.15, r: [0.058, 0.055] },
  plate: { from: 0.18, to: 0.90, r: [0.088, 0.070] },
  ridge: { from: 0.34, to: 0.78, r: [0.0925, 0.0775], facets: [-1, 0, 1] },         // a second plate along the outside
  elbow: { from: 0.12, to: 0.27, r: [0.097, 0.0925], peak: 0.13 },                  // the pale band at the elbow
  strap: { from: 0.84, to: 1.02, r: [0.0785, 0.0765] },                             // and at the wrist, into the cuff
};
export const REREBRACE = {
  sleeve: { from: -0.05, to: 0.98, r: [0.072, 0.056] },
  plate: { from: 0.02, to: 0.76, r: [0.094, 0.086] },
  rim: { from: 0.70, to: 0.80, r: [0.0905, 0.0925] },
};
export const ELBOW = 0.064;   // the padded ball's radius
const EDGE = 0.009;    // how thick a plate's edge looks
const CORE = 0.050;    // and its end is closed in behind that, down into the padding: nothing shows through an open joint
const UNDER = new Set([3, 4, 5]);

/** Flat faces of single texels, in first-person rest space. */
class Plates {
  constructor(swatches) { this.swatches = swatches; this.P = []; this.N = []; this.U = []; this.B = []; this.I = []; }
  face(points, tone, bone, away) {
    const uv = this.swatches[tone];
    if (!uv) throw Error(`The body carries no ${tone} texel`);
    const n = new THREE.Vector3();
    for (let i = 0; i < points.length; i += 1) n.add(points[i].clone().cross(points[(i + 1) % points.length]));
    if (n.dot(away) < 0) { n.negate(); points = [...points].reverse(); }
    n.normalize();
    const at = this.P.length / 3;
    for (const p of points) { this.P.push(...p.toArray()); this.N.push(...n.toArray()); this.U.push(...uv); this.B.push(bone); }
    for (let i = 1; i + 1 < points.length; i += 1) this.I.push(at, at + i, at + i + 1);
  }
}

/** The frame round a limb: along it, and its outside. */
function limbFrame(a, b, outside) {
  const axis = b.clone().sub(a), length = axis.length(); axis.divideScalar(length);
  const out = outside.clone().addScaledVector(axis, -outside.dot(axis)).normalize(), across = axis.clone().cross(out);
  // (a facet faces straight out: its corners stand half a facet to either side)
  const point = (t, k, r) => a.clone().addScaledVector(axis, t * length)
    .addScaledVector(out, r * Math.cos((k - 0.5) * TAU / SIDES)).addScaledVector(across, r * Math.sin((k - 0.5) * TAU / SIDES));
  const facing = (k) => out.clone().multiplyScalar(Math.cos(k * TAU / SIDES)).addScaledVector(across, Math.sin(k * TAU / SIDES));
  return { point, facing, axis };
}

/** One band: its facets, its lips turned in at both ends, and (a part of the way round) its sides. */
function band(out, limb, bone, { from, to, r: [r0, r1], facets = null, peak = 0 }, tone) {
  const { point, facing, axis } = limb;
  const whole = !facets, round = facets ?? Array.from({ length: SIDES }, (_, i) => i);
  const start = (k) => from - (peak ? peak * Math.max(0, Math.cos((k - 0.5) * TAU / SIDES)) ** 2 : 0);
  for (const k of round) {
    const side = facing(k), a0 = point(start(k), k, r0), a1 = point(start(k + 1), k + 1, r0), b0 = point(to, k, r1), b1 = point(to, k + 1, r1);
    out.face([a0, a1, b1, b0], tone((k + SIDES) % SIDES), bone, side);
    for (const [t, r, away] of [[start, r0, axis.clone().negate()], [() => to, r1, axis]]) {
      const ring = (i, r) => point(t(i), i, r), inner = r - EDGE;
      out.face([ring(k, r), ring(k + 1, r), ring(k + 1, inner), ring(k, inner)], 'steelDark', bone, away);
      if (whole) out.face([ring(k, inner), ring(k + 1, inner), ring(k + 1, CORE), ring(k, CORE)], 'padding', bone, away);
    }
  }
  if (!whole) for (const [k, turn] of [[round[0], -1], [round.at(-1) + 1, 1]]) {
    const outward = facing(k - 0.5).cross(axis).multiplyScalar(-turn);
    out.face([point(start(k), k, r0), point(to, k, r1), point(to, k, r1 - EDGE), point(start(k), k, r0 - EDGE)], 'steelDark', bone, outward);
  }
}

function ball(out, centre, axis, across, r, bone) {
  const third = axis.clone().cross(across), rows = 4;
  const at = (i, k) => centre.clone().addScaledVector(axis, r * Math.cos(i * Math.PI / rows))
    .addScaledVector(across, r * Math.sin(i * Math.PI / rows) * Math.cos(k * TAU / SIDES)).addScaledVector(third, r * Math.sin(i * Math.PI / rows) * Math.sin(k * TAU / SIDES));
  for (let i = 0; i < rows; i += 1) for (let k = 0; k < SIDES; k += 1) {
    const face = i === 0 ? [at(0, 0), at(1, k), at(1, k + 1)] : i === rows - 1 ? [at(i, k), at(rows, 0), at(i, k + 1)] : [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
    out.face(face, 'padding', bone, face[0].clone().add(face[1]).sub(centre).sub(centre));
  }
}

const steel = (k) => (UNDER.has(k) ? 'steelDark' : k % 2 ? 'steel' : 'steelLight');
const pale = (k) => (UNDER.has(k) ? 'rimDark' : 'rim');

/** One arm's plates. `shoulder`, `elbow`, `rim` (the cuff's brass one, its points) and `outside` (the back of the hand's side) in first-person rest space. */
export function armPlates({ side, shoulder, elbow, rim, outside, swatches }) {
  const out = new Plates(swatches), dark = () => 'padding';
  const mouth = rim.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(rim.length);
  const fore = limbFrame(elbow, mouth, outside), upper = limbFrame(shoulder, elbow, outside);
  band(out, fore, `forearm.${side}`, VAMBRACE.sleeve, dark);
  band(out, fore, `forearm.${side}`, VAMBRACE.plate, steel);
  band(out, fore, `forearm.${side}`, VAMBRACE.ridge, (k) => (k === 0 ? 'steel' : 'steelLight'));
  band(out, fore, `forearm.${side}`, VAMBRACE.elbow, pale);
  band(out, fore, `forearm.${side}`, VAMBRACE.strap, pale);
  // the cuff's mouth, closed round the strap: its rim's far edge, which is as deep as can be seen into it
  const deep = new Map(), along = (p) => p.clone().sub(mouth).dot(fore.axis);
  for (const p of rim) {
    const d = p.clone().sub(mouth), turn = Math.round(Math.atan2(d.dot(fore.facing(2)), d.dot(fore.facing(0))) * 20 / TAU);
    if (!deep.has(turn) || along(p) > along(deep.get(turn))) deep.set(turn, p);
  }
  const ring = [...deep].sort(([a], [b]) => a - b).map(([, p]) => p), heart = ring.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(ring.length);
  ring.forEach((p, i) => out.face([p, ring[(i + 1) % ring.length], heart], 'padding', `forearm.${side}`, fore.axis.clone().negate()));
  ball(out, elbow, fore.axis, fore.facing(0), ELBOW, `forearm.${side}`);
  band(out, upper, `upper_arm.${side}`, REREBRACE.sleeve, dark);
  band(out, upper, `upper_arm.${side}`, REREBRACE.plate, steel);
  band(out, upper, `upper_arm.${side}`, REREBRACE.rim, pale);
  return { positions: out.P, normals: out.N, uvs: out.U, bones: out.B, indices: out.I };
}
