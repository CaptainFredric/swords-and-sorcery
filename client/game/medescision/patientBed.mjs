import * as THREE from 'three';
import { PATIENT_RECLINE } from '../DragOonOccupantPose.mjs';

// Medescision's bed with a patient in it, the same in a match (MedescisionView) and in Castle Chronicles
// (afflictionCarriage): its mattress is built flat, and a knight is longer than it is, so its back is raised under him
// (a back rest and a pillow, built here out of the bed's own cloth and timber); he lies against that; and the straps
// are belts drawn over him from one side of the mattress to the other.
// Lengths in the cradle's own frame: x across it, y up, z toward its foot; its locator stands at z 0, 6 cm up.

export const PATIENT_PELVIS = 1.0568; // the Spellblade's hips over his boots
export const REST_ANGLE = Math.PI / 2 - PATIENT_RECLINE; // the back rest's rise: his own
const MATTRESS = 0.22;      // the top of the mattress
const HINGE = 0.1;          // where the back rest leaves it, under his hips
const REST = Object.freeze({ long: 0.86, wide: 0.76, thick: 0.09 });
const PILLOW = Object.freeze({ long: 0.27, wide: 0.5, thick: 0.12 });
const HIPS = Object.freeze({ up: 0.15, along: 0.05 }); // his hips from the locator

const _x = new THREE.Vector3(1, 0, 0), _turn = new THREE.Quaternion(), _hips = new THREE.Vector3();

// a block with its edges taken off: wide (x), thick (y, standing on 0), long (z, from 0 back toward -z)
function block(wide, thick, long, edge, round = 0.04) {
  const w = wide / 2 - edge, l = long / 2 - edge, r = Math.min(round, w, l), shape = new THREE.Shape();
  shape.moveTo(-w + r, -l); shape.lineTo(w - r, -l); shape.lineTo(w, -l + r); shape.lineTo(w, l - r);
  shape.lineTo(w - r, l); shape.lineTo(-w + r, l); shape.lineTo(-w, l - r); shape.lineTo(-w, -l + r); shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * edge, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 1, curveSegments: 1 });
  return geometry.rotateX(-Math.PI / 2).translate(0, edge, -long / 2);
}

// every corner of `geometry` painted with one place in the carriage's own picture
function painted(geometry, uv) {
  const at = geometry.attributes.uv;
  for (let i = 0; i < at.count; i += 1) at.setXY(i, uv.x, uv.y);
  return geometry;
}

// the colour a mesh's picture has at its topmost face over (x, z), in its own frame
function colourOver(geometry, x, z) {
  const { position, uv } = geometry.attributes, index = geometry.index, count = index ? index.count : position.count, at = (k) => (index ? index.getX(k) : k);
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], found = { y: -Infinity, uv: new THREE.Vector2() };
  for (let t = 0; t + 2 < count; t += 3) {
    const c = [at(t), at(t + 1), at(t + 2)]; c.forEach((i, k) => p[k].fromBufferAttribute(position, i));
    const [a, b, d] = p, area = (b.x - a.x) * (d.z - a.z) - (d.x - a.x) * (b.z - a.z);
    if (Math.abs(area) < 1e-9) continue;
    const u = ((x - a.x) * (d.z - a.z) - (d.x - a.x) * (z - a.z)) / area, v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const y = a.y + u * (b.y - a.y) + v * (d.y - a.y);
    if (y > found.y) { found.y = y; found.uv.set(0, 0); c.forEach((i, k) => { const w = [1 - u - v, u, v][k]; found.uv.x += uv.getX(i) * w; found.uv.y += uv.getY(i) * w; }); }
  }
  return found.uv;
}

/** The raised back and its pillow, in the bed `cradle` (its mesh). */
export function raiseBedBack(cradle) {
  if (!cradle?.isMesh || !cradle.geometry.attributes.uv) return null;
  const cloth = colourOver(cradle.geometry, 0.05, 0.22), rail = cradle.getObjectByName('Loading_Rail_L'), timber = colourOver((rail ?? cradle).geometry, 0.002, 0.1);
  const rest = new THREE.Group(); rest.name = 'Patient_Rest';
  rest.position.set(0, MATTRESS, HINGE); rest.rotation.x = REST_ANGLE;
  const add = (geometry, uv, name, parent = rest) => { const mesh = new THREE.Mesh(painted(geometry, uv), cradle.material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  add(block(REST.wide, REST.thick, REST.long, 0.018), cloth, 'Patient_Rest_Back').position.y = -REST.thick;
  add(block(REST.wide + 0.03, 0.03, REST.long, 0.006, 0.01), timber, 'Patient_Rest_Board').position.y = -REST.thick - 0.03;
  add(block(PILLOW.wide, PILLOW.thick, PILLOW.long, 0.035, 0.06), cloth, 'Patient_Rest_Pillow').position.set(0, -0.02, -REST.long + PILLOW.long + 0.01);
  // held up by a prop at either side, foot on the frame
  const top = new THREE.Vector3(0, -REST.thick - 0.03, -REST.long * 0.78).applyAxisAngle(_x, REST_ANGLE), long = top.y - 0.005;
  const props = new THREE.Group(); props.name = 'Patient_Rest_Props'; props.position.set(0, MATTRESS, HINGE); cradle.add(props);
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.04, long, 0.05), timber, 'Patient_Rest_Prop', props).position.set(side * 0.33, long / 2, top.z);
  cradle.add(rest);
  return rest;
}

/**
 * Where a knight lies in the bed (asked before he is posed): against its raised back, hips on the mattress. bed: its locator
 * (world); up, along: the carriage's, along toward the bed's foot; body: the carriage's turn (facing its foot).
 */
export function layInBed({ animator, bed, up, along, body, cape = true }) {
  const turn = body.clone().multiply(_turn.setFromAxisAngle(_x, PATIENT_RECLINE));
  const place = bed.clone().sub(_hips.set(0, PATIENT_PELVIS, 0).applyQuaternion(turn)).addScaledVector(up, HIPS.up).addScaledVector(along, HIPS.along);
  if (animator) {
    // (his cape is under him: down the raised back, then along the mattress)
    const rise = Math.sin(REST_ANGLE), run = Math.cos(REST_ANGLE);
    const down = along.clone().multiplyScalar(run).addScaledVector(up, -rise), normal = up.clone().multiplyScalar(run).addScaledVector(along, rise);
    animator.seatRest = cape ? { y: bed.y - 0.08, back: { point: bed.clone().addScaledVector(up, -0.06).addScaledVector(along, HINGE).toArray(), normal: normal.toArray(), down: down.toArray(), forward: along.toArray() } } : null;
    animator.seatHands = null;
  }
  return { position: place, quaternion: turn };
}

// the least line drawn tight over `points` ([x, y], any order) from `from` to `to`
function tight(points, from, to) {
  const line = [];
  for (const p of [from, ...points.filter(([x]) => x > from[0] && x < to[0]).sort((a, b) => a[0] - b[0]), to]) {
    while (line.length > 1) {
      const [a, b] = line.slice(-2);
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) break;
      line.pop();
    }
    line.push(p);
  }
  return line;
}
const heightOn = (line, x) => {
  for (let i = 1; i < line.length; i += 1) if (x <= line[i][0]) {
    const [a, b] = [line[i - 1], line[i]], u = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * u;
  }
  return line.at(-1)[1];
};

/**
 * One strap as a belt drawn over him. built: the strap as modelled (an arch from x 0 to 1; its picture is used).
 * points: his surface, in the strap's own frame. at: where along the bed it lies (its own z).
 */
export function beltGeometry(built, points, at, { wide = 0.085, thick = 0.014, clear = 0.012 } = {}) {
  const leather = colourOver(built, 0.2, 0.01), brass = colourOver(built, 0.5, 0.01);
  // (each edge follows him where it lies, so on a sloping chest the belt slopes with it)
  const EDGE = [-0.012, 0], END = [1.012, 0], SPAN = 28;
  const lines = [-1, 1].map((side) => tight(points.filter((p) => Math.abs(p[2] - at - side * wide / 4) < wide / 4 + 0.012).map((p) => [p[0], p[1] + clear]), EDGE, END));
  const z = [at - wide / 2, at + wide / 2], rows = [];
  for (let i = 0; i <= SPAN; i += 1) {
    const x = EDGE[0] + (END[0] - EDGE[0]) * i / SPAN;
    rows.push([x, ...lines.map((line) => heightOn(line, x))]);
  }
  rows.unshift([EDGE[0], -0.05, -0.05]); rows.push([END[0], -0.05, -0.05]); // (tucked down beside the mattress)
  const position = [], uv = [];
  const face = (a, b, c, d, paint) => { for (const p of [a, b, c, a, c, d]) { position.push(...p); uv.push(paint.x, paint.y); } };
  // outward from the belt's run, so it is as thick on his sides as over the top of him
  const out = rows.map((row, i) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], dx = b[0] - a[0], dy = (b[1] + b[2] - a[1] - a[2]) / 2, long = Math.hypot(dx, dy) || 1;
    return [-dy / long, dx / long];
  });
  const strip = (from, to, depth, paint, spread = 0, lift = 0) => {
    const corner = (i, s, k) => [rows[i][0] + out[i][0] * (lift + k * depth), rows[i][1 + s] + out[i][1] * (lift + k * depth), z[s] + (s ? spread : -spread)];
    for (let i = from; i < to; i += 1) {
      face(corner(i, 0, 1), corner(i, 1, 1), corner(i + 1, 1, 1), corner(i + 1, 0, 1), paint);
      face(corner(i, 0, 0), corner(i + 1, 0, 0), corner(i + 1, 1, 0), corner(i, 1, 0), paint);
      face(corner(i, 1, 0), corner(i + 1, 1, 0), corner(i + 1, 1, 1), corner(i, 1, 1), paint);
      face(corner(i, 0, 1), corner(i + 1, 0, 1), corner(i + 1, 0, 0), corner(i, 0, 0), paint);
    }
    for (const [i, way] of [[from, 0], [to, 1]]) {
      const q = [corner(i, 0, 0), corner(i, 1, 0), corner(i, 1, 1), corner(i, 0, 1)];
      face(...(way ? q.reverse() : q), paint);
    }
  };
  strip(0, rows.length - 1, thick, leather);
  const middle = (rows.length - 1) / 2;
  strip(Math.floor(middle) - 1, Math.ceil(middle) + 1, thick, brass, 0.012, thick * 0.6); // its buckle
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

/** Where along the bed (the cradle's z) each strap crosses him: under his pauldrons, over his lap, over his shins. */
export const BELTS = Object.freeze({ Restraint_Strap_Chest: -0.13, Restraint_Strap_Waist: 0.17, Restraint_Strap_Legs: 0.66 });
