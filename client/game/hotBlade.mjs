import * as THREE from 'three';

/*
 * The knight's own blade, white-hot. Its shape is cut from whatever sword is in the hand (past its guard), so what lights
 * up, stretches and shoots out for Spells & Chivalry is that sword and not a sign for one: laid on the steel to heat it,
 * or drawn out from it to where a stab ends (chivalryBlade.mjs).
 */

// Each corner of the blade as [across, along, through]: metres either way, and 0 at the guard to 1 at the point.
function cornersOf(instance, socket, line, pastGuard) {
  const up = line.tip.clone().sub(line.foot), long = up.length(); up.normalize();
  const flat = line.flat.clone().addScaledVector(up, -line.flat.dot(up)).normalize(), across = up.clone().cross(flat);
  const corners = [], v = new THREE.Vector3(), triangle = [0, 1, 2].map(() => new THREE.Vector3());
  instance?.root?.updateWorldMatrix?.(true, true);
  if (socket) instance?.root?.traverse?.((mesh) => {
    if (!mesh.isMesh || !/^HeroSword/i.test(mesh.name)) return;
    const { index, attributes: { position } } = mesh.geometry, count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      triangle.forEach((at, k) => socket.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(index ? index.getX(i + k) : i + k, at))));
      if (triangle.some((at) => at.dot(up) < pastGuard)) continue;
      for (const at of triangle) { v.copy(at).sub(line.foot); corners.push([v.dot(across), Math.max(0, v.dot(up) / long), v.dot(flat)]); }
    }
  });
  if (corners.length < 12) {
    // (no blade to be cut from: a plain one, ridged down its middle)
    corners.length = 0;
    const rows = [[0, 0.028], [0.8, 0.022], [1, 0]], at = ([y, w], side) => [[w, y, 0], [0, y, 0.007 * (w > 0)], [-w, y, 0], [0, y, -0.007 * (w > 0)]][side % 4];
    for (let i = 0; i < 2; i += 1) for (let side = 0; side < 4; side += 1) { const [a, b, c, d] = [at(rows[i], side), at(rows[i], side + 1), at(rows[i + 1], side), at(rows[i + 1], side + 1)]; corners.push(a, c, b, b, c, d); }
  }
  return { corners, across, flat, up, long };
}

/** The blade's shape: { geometry (across x, along y from 0 to 1, through z), turn (its lie in the grip's frame), foot, long }. */
export function bladeShape(instance, socket, line, pastGuard = 0.34) {
  const { corners, across, flat, up, long } = cornersOf(instance, socket, line, pastGuard);
  const half = Math.max(1e-3, ...corners.map(([x]) => Math.abs(x))), position = [], look = [], [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (let i = 0; i < corners.length; i += 3) {
    const face = corners.slice(i, i + 3); [a, b, c].forEach((v, k) => v.set(face[k][0], face[k][1] * long, face[k][2]));
    n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
    // (one bevel a little darker than the other: hot as it is, it is still a cut blade)
    const shade = n.x * n.z > 0 ? 1 : 0.8;
    for (const [x, y, z] of face) { position.push(x, y, z); look.push(Math.abs(x) / half, y, shade); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('look', new THREE.Float32BufferAttribute(look, 3));
  return { geometry, turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, flat)), foot: line.foot.clone(), long, half };
}

/**
 * Hot metal: white down its middle, the colour of what heats it toward its edges, and cooling through that colour and a
 * dull red to nothing, when the steel under it is steel again.
 * heat: 0..1; front: how far up from the guard the heat has come; tail: how far up from the guard it has gone out again.
 */
export const hotMetal = () => new THREE.ShaderMaterial({
  uniforms: { heat: { value: 0 }, front: { value: 1.3 }, tail: { value: -1 }, strength: { value: 1 }, base: { value: new THREE.Color(0xff7a14) }, tip: { value: new THREE.Color(0xffc46b) } },
  vertexShader: 'attribute vec3 look; varying vec3 vLook; void main() { vLook = look; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float heat, front, tail, strength; uniform vec3 base, tip; varying vec3 vLook;
    void main() {
      float here = heat * (1.0 - smoothstep(front - 0.22, front, vLook.y));
      float h = here * 1.3 - 0.72 * vLook.x * vLook.x - 0.22 * (1.0 - vLook.y) - (1.0 - vLook.z) * 0.6;
      vec3 c = mix(base * 0.42, base, smoothstep(0.05, 0.4, h));
      c = mix(c, tip, smoothstep(0.4, 0.68, h)); c = mix(c, vec3(1.0, 0.985, 0.94), smoothstep(0.66, 0.95, h));
      gl_FragColor = vec4(c, strength * smoothstep(0.02, 0.4, here) * smoothstep(tail - 0.12, tail + 0.12, vLook.y));
      #include <colorspace_fragment>
    }`,
  transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
});

const _tangent = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _at = new THREE.Vector3(), _bend = new THREE.Vector3();
/**
 * The blade drawn out: from `foot`, leaving it along the steel (`along`), to a point at `point`, all in the frame `out`'s
 * mesh lies in. across: which way it is broad; broad, thick: how many times its own breadth and thickness it swells to.
 */
export function drawOut(shape, out, { foot, along, point, across, broad = 1, thick = 1 }) {
  const from = shape.geometry.getAttribute('position'), to = out.getAttribute('position'), far = point.distanceTo(foot);
  _bend.copy(foot).addScaledVector(along, far * 0.45);
  for (let i = 0; i < from.count; i += 1) {
    // (narrowing all the way, so it is seen to be going away; and its point keeps nearer its own proportions: drawn out with the rest it would be a needle's)
    const y = Math.min(1, from.getY(i)) ** 1.35, w = 1 - y, swell = Math.min(1, y / 0.3), grown = swell * swell * (3 - 2 * swell);
    _tangent.copy(_bend).sub(foot).multiplyScalar(w).addScaledVector(_at.copy(point).sub(_bend), y).normalize();
    _x.copy(across).addScaledVector(_tangent, -across.dot(_tangent)).normalize(); _z.copy(_x).cross(_tangent);
    _at.copy(foot).multiplyScalar(w * w).addScaledVector(_bend, 2 * w * y).addScaledVector(point, y * y)
      .addScaledVector(_x, from.getX(i) * (1.12 + (broad - 1.12) * grown) * (1 - 0.5 * y)).addScaledVector(_z, from.getZ(i) * (1.2 + (thick - 1.2) * grown));
    to.setXYZ(i, _at.x, _at.y, _at.z);
  }
  to.needsUpdate = true;
}
