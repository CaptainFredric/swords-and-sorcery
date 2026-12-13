import * as THREE from 'three';

// The little physics the menu's debris needs: a handful of rigid pieces falling on flat ground (y = 0). Each piece is
// held up by the points that stick out furthest (a couple of dozen at most), so it comes down on what it really is,
// topples off an edge, and lies flat. No engine and no mesh tests: eight pieces cost a few hundredths of a millisecond.

export const PIECES = Object.freeze({
  gravity: 9.8,
  step: 1 / 120,            // the physics' own step, whatever the frame's
  bounce: 0.28,             // of the speed it lands with, above bounceFrom
  bounceFrom: 1.1,
  friction: 0.55,
  stillFor: 0.25,           // seconds in which it has moved no further
  still: 0.012,             // than this (metres)
  stillTurn: 0.035,         // nor turned more than this (radians): and it is at rest
  longest: 6,               // and after this long on the ground it is at rest whatever it is doing
});

// the ways looked along for the points that stick out: the faces, edges and corners of a cube
const WAYS = [];
for (let x = -1; x <= 1; x += 1) for (let y = -1; y <= 1; y += 1) for (let z = -1; z <= 1; z += 1) {
  if (x || y || z) WAYS.push(new THREE.Vector3(x, y, z).normalize());
}

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _r = new THREE.Vector3();
const _at = new THREE.Vector3();
const _n = new THREE.Vector3();
const _spin = new THREE.Vector3();

/**
 * What a piece (a mesh, or a group of them) rests on: `points`, the corners that stick out furthest every way, in its
 * own turning frame; and how hard it is to turn about each of its axes (for a mass of 1).
 */
export function pieceBody(object) {
  object.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().compose(object.getWorldPosition(new THREE.Vector3()), object.getWorldQuaternion(new THREE.Quaternion()), new THREE.Vector3(1, 1, 1)).invert();
  const far = WAYS.map(() => ({ along: -Infinity, point: new THREE.Vector3() }));
  const box = new THREE.Box3();
  object.traverse((mesh) => {
    const position = mesh.geometry?.attributes?.position;
    if (!position) return;
    _m.multiplyMatrices(inverse, mesh.matrixWorld);
    for (let i = 0; i < position.count; i += 1) {
      _v.fromBufferAttribute(position, i).applyMatrix4(_m);
      box.expandByPoint(_v);
      for (let k = 0; k < WAYS.length; k += 1) {
        const along = _v.dot(WAYS[k]);
        if (along > far[k].along) { far[k].along = along; far[k].point.copy(_v); }
      }
    }
  });
  const points = [];
  for (const { along, point } of far) if (along > -Infinity && !points.some((p) => p.distanceToSquared(point) < 1e-6)) points.push(point);
  const size = box.isEmpty() ? new THREE.Vector3(0.1, 0.1, 0.1) : box.getSize(new THREE.Vector3()).clampScalar(0.08, 10);
  const inertia = new THREE.Vector3(size.y ** 2 + size.z ** 2, size.x ** 2 + size.z ** 2, size.x ** 2 + size.y ** 2).divideScalar(12);
  return { points, inertia, radius: size.length() / 4 };
}

// the body's turn answering a push: the inverse inertia on a world vector
function turnBy(piece, vector) {
  _q.copy(piece.mesh.quaternion).invert();
  vector.applyQuaternion(_q);
  vector.set(vector.x / piece.body.inertia.x, vector.y / piece.body.inertia.y, vector.z / piece.body.inertia.z);
  return vector.applyQuaternion(piece.mesh.quaternion);
}

// a push at a point of it (r from its middle): the piece is moved and turned by it
function push(piece, r, impulse) {
  piece.velocity.add(impulse);
  piece.spin.add(turnBy(piece, _spin.crossVectors(r, impulse)));
}

// how heavy the piece feels there, along `way`
function weightAt(piece, r, way) {
  turnBy(piece, _spin.crossVectors(r, way));
  return 1 / (1 + _spin.cross(r).dot(way));
}

/** One step of one piece. Returns how hard it struck the ground in it (m/s; 0 if it did not). */
export function stepPiece(piece, dt, rules = PIECES) {
  const { mesh, velocity, spin, body } = piece;
  velocity.y -= rules.gravity * dt;
  if (piece.drag > 0) velocity.multiplyScalar(Math.exp(-piece.drag * dt));
  mesh.position.addScaledVector(velocity, dt);
  const turn = spin.length();
  if (turn > 1e-6) mesh.quaternion.premultiply(_q.setFromAxisAngle(_n.copy(spin).divideScalar(turn), turn * dt)).normalize();
  if (piece.flying) return 0;
  let deepest = 0;
  let struck = 0;
  let touching = 0;
  for (const point of body.points) {
    _r.copy(point).applyQuaternion(mesh.quaternion);
    const depth = -(mesh.position.y + _r.y);
    if (depth < -0.002) continue;
    touching += 1;
    deepest = Math.max(deepest, depth);
    const r = _r.clone();
    _at.crossVectors(spin, r).add(velocity);
    if (_at.y >= 0) continue;
    const into = -_at.y;
    struck = Math.max(struck, into);
    const up = new THREE.Vector3(0, 1, 0);
    const lift = into * (1 + (into > rules.bounceFrom ? rules.bounce : 0)) * weightAt(piece, r, up);
    push(piece, r, up.multiplyScalar(lift));
    // the ground drags at it, by no more than it presses
    _at.crossVectors(spin, r).add(velocity).setY(0);
    const slide = _at.length();
    if (slide > 1e-5) {
      const way = _at.clone().divideScalar(-slide);
      push(piece, r, way.multiplyScalar(Math.min(slide * weightAt(piece, r, way), rules.friction * lift)));
    }
  }
  if (deepest > 0) mesh.position.y += deepest * 0.6;
  if (touching) {
    piece.grounded = (piece.grounded ?? 0) + dt;
    // (the grass takes the last of it: a round plate does not rock and roll for ever)
    spin.multiplyScalar(Math.exp(-2.6 * dt));
    velocity.x *= Math.exp(-1.6 * dt);
    velocity.z *= Math.exp(-1.6 * dt);
    // (by where it has got to, not how fast it is going: a piece lying flat still trembles a little on its corners)
    const since = (piece.since ??= { seconds: 0, position: mesh.position.clone(), quaternion: mesh.quaternion.clone() });
    since.seconds += dt;
    let quiet = false;
    if (since.seconds >= rules.stillFor) {
      quiet = since.position.distanceTo(mesh.position) < rules.still && since.quaternion.angleTo(mesh.quaternion) < rules.stillTurn;
      since.seconds = 0;
      since.position.copy(mesh.position);
      since.quaternion.copy(mesh.quaternion);
    }
    if (quiet || piece.grounded > rules.longest) {
      piece.resting = true;
      // and exactly on the ground
      let low = Infinity;
      for (const point of body.points) low = Math.min(low, _r.copy(point).applyQuaternion(mesh.quaternion).y);
      mesh.position.y = -low;
    }
  }
  return struck;
}

/** Pieces low down that lie into one another are eased apart along the ground, so a heap can still be counted. */
export function partPieces(pieces, dt) {
  for (let i = 0; i < pieces.length; i += 1) {
    const a = pieces[i];
    if (a.delay > 0 || a.flying || !a.body) continue;
    for (let j = i + 1; j < pieces.length; j += 1) {
      const b = pieces[j];
      if (b.delay > 0 || b.flying || !b.body || (a.resting && b.resting)) continue;
      _v.subVectors(b.mesh.position, a.mesh.position);
      const reach = (a.body.radius + b.body.radius) * 1.15;
      const apart = _v.length();
      if (apart >= reach || apart < 1e-4) continue;
      _v.y = 0;
      if (_v.lengthSq() < 1e-8) _v.set(1, 0, 0);
      _v.normalize().multiplyScalar((1 - apart / reach) * 14 * dt);
      if (!a.resting) a.velocity.sub(_v);
      if (!b.resting) b.velocity.add(_v);
    }
  }
}
