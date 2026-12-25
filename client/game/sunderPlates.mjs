import * as THREE from 'three';

// What Sunder All That Rusts does to the sword that does it: jagged plates of rusted iron torn up out of the ground and
// held to the blade by nothing you can see, their points swept toward its own, with the heat showing in the gaps
// between them and the steel. They fly in as Sunder takes hold, ride a little loose while it lasts (they knock and
// settle), start off the blade with every blow and are drawn back, and are flung away when it is over.
//
// Built in the sword's own frame (thrownSwordView.mjs swordFrom): its point at the origin, its hilt behind it (+z), its
// width across x. Two draws a sword. Looks only: the reach and the blow are the sword's own.

const N = 30;
const GATHER = 0.34, SCATTER = 0.42;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const noise = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };

let shard = null, iron = null, seam = null;
// a broken plate: a long, flat, lopsided splinter, its point at -z
function shardGeometry() {
  if (shard) return shard;
  const ring = [[-0.42, 0.34], [-0.5, -0.02], [-0.2, -0.5], [0.04, -1], [0.3, -0.42], [0.5, 0.1], [0.24, 0.5], [-0.12, 0.42]], positions = [], colors = [];
  const top = [0.03, 0.5, -0.08], bottom = [-0.02, -0.5, 0.02];
  const face = (a, b, c, tone) => { for (const p of [a, b, c]) { positions.push(...p); colors.push(tone[0], tone[1], tone[2]); } };
  const rust = [[0.34, 0.15, 0.07], [0.12, 0.09, 0.075], [0.23, 0.115, 0.065], [0.09, 0.075, 0.07]];
  ring.forEach(([x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length], a = [x, (i % 3 - 1) * 0.11, z], b = [nx, ((i + 1) % ring.length % 3 - 1) * 0.11, nz];
    face(top, b, a, rust[i % 4]); face(bottom, a, b, rust[(i + 1) % 4]);
  });
  shard = new THREE.BufferGeometry();
  shard.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shard.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shard.computeVertexNormals();
  return shard;
}
const ironOf = () => (iron ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.28, flatShading: true, side: THREE.DoubleSide }));
const seamOf = () => (seam ??= new THREE.MeshBasicMaterial({ color: 0xff6a1c, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));

// where each plate rides: down both edges, the largest a third of the way from the point; a few across the flats
function layOut(length, half) {
  const plates = [];
  for (let i = 0; i < N; i += 1) {
    const flat = i >= 18, side = i % 2 ? 1 : -1, row = flat ? Math.floor((i - 18) / 2) / 6 : Math.floor(i / 2) / 9;
    const along = length * (flat ? 0.14 + row * 0.8 : 0.035 + row * 0.86) + (noise(i, 1) - 0.5) * 0.045;
    const heft = (flat ? 0.6 : 0.62 + 0.6 * Math.sin(Math.PI * Math.min(1, along / length * 1.25 + 0.12))) * (0.8 + 0.42 * noise(i, 2));
    plates.push({
      at: flat ? [(noise(i, 3) - 0.5) * half * 0.9, side * 0.02, along] : [side * (half + 0.012 + 0.02 * noise(i, 3)), (noise(i, 4) - 0.5) * 0.014, along],
      turn: flat ? [side * 0.06, (noise(i, 5) - 0.5) * 0.7, side > 0 ? 0 : Math.PI] : [(noise(i, 5) - 0.5) * 0.3, -side * (0.34 + 0.34 * noise(i, 6)), (noise(i, 7) - 0.5) * 0.5],
      size: flat ? [0.075 * heft, 0.03, 0.15 * heft] : [0.08 * heft, 0.05 * (0.7 + 0.5 * noise(i, 8)), 0.15 * heft],
      out: flat ? [0, side, 0] : [side, (noise(i, 9) - 0.5) * 0.7, 0.15],
      late: noise(i, 10) * 0.4, rate: 5 + noise(i, 11) * 6, phase: noise(i, 12) * 6.28,
    });
  }
  return plates;
}

/** The plates for one sword. length: of its blade; half: half its width. The group goes in the sword's own frame. */
export function createSunderPlates({ length = 0.95, half = 0.034 } = {}) {
  const group = new THREE.Group();
  group.name = 'SunderPlates';
  const plates = layOut(length * 1.14, half);
  const body = new THREE.InstancedMesh(shardGeometry(), ironOf(), N), hot = new THREE.InstancedMesh(shardGeometry(), seamOf(), N);
  for (const mesh of [body, hot]) { mesh.frustumCulled = false; group.add(mesh); }
  body.castShadow = true;
  group.visible = false;
  let on = false, changed = -Infinity, open = 0, pace = 0, last = null;
  return {
    group,
    /** A blow: they start off the blade, and are drawn back. */
    kick(force = 1) { pace = Math.max(pace, 5.5 * force); },
    update(active, timeSec) {
      const dt = last === null ? 0 : Math.max(0, Math.min(0.05, timeSec - last));
      last = timeSec;
      if (active !== on) { on = active; changed = timeSec; }
      const age = Math.max(0, timeSec - changed);
      group.visible = on || age < SCATTER;
      if (!group.visible) return;
      // (the start and the drawing back: a stiff spring, let go)
      for (let left = dt; left > 1e-6; left -= 0.01) { const h = Math.min(left, 0.01); pace += (-260 * open - 19 * pace) * h; open = Math.max(0, open + pace * h); }
      plates.forEach((plate, i) => {
        // (each in its own time, end over end, onto the blade; and off it again, all at once)
        const here = on ? smooth((age / GATHER - plate.late) / (1 - plate.late)) : 1 - age / SCATTER;
        const away = on ? (1 - here) * 0.5 : 0.75 * (1 - here), knock = 0.0035 * Math.sin(timeSec * plate.rate + plate.phase) + open * (0.6 + plate.late) + away;
        _p.set(plate.at[0] + plate.out[0] * knock, plate.at[1] + plate.out[1] * knock, plate.at[2] + plate.out[2] * knock + (on ? 0 : away * 0.3));
        const over = (1 - here) * 5 + open * 9 * (i % 2 ? 1 : -1), shake = 0.05 * Math.sin(timeSec * plate.rate * 1.3 + plate.phase * 2);
        _q.setFromEuler(_e.set(plate.turn[0] + over, plate.turn[1] + shake, plate.turn[2] + shake));
        _s.set(plate.size[0], plate.size[1], plate.size[2]).multiplyScalar(Math.max(1e-4, on ? 0.25 + 0.75 * here : here));
        body.setMatrixAt(i, _m.compose(_p, _q, _s));
        // (the heat behind each: the same plate, a little wider and nearer the steel, so only its rim shows)
        _p.x -= plate.out[0] * (0.009 + knock * 0.35); _p.y -= plate.out[1] * (0.009 + knock * 0.35);
        hot.setMatrixAt(i, _m.compose(_p, _q, _s.set(plate.size[0] * 1.1, plate.size[1] * 0.3, plate.size[2] * 1.04).multiplyScalar(Math.max(1e-4, here * here))));
      });
      body.instanceMatrix.needsUpdate = hot.instanceMatrix.needsUpdate = true;
    },
    dispose() { group.removeFromParent(); body.dispose(); hot.dispose(); },
  };
}

const _aim = new THREE.Vector3(), _wide = new THREE.Vector3(), _across = new THREE.Vector3();
/** ...and hung on a knight's own sword, by its bone (looseSword.mjs). Null for a model without one. */
export function hangSunderPlates(bone) {
  const shape = bone?.userData.sword;
  if (!shape) return null;
  const plates = createSunderPlates({ length: Math.max(0.4, shape.reach - (shape.book ?? 0.1) - 0.02) });
  _aim.fromArray(shape.aim).negate(); _wide.fromArray(shape.wide);
  plates.group.matrix.makeBasis(_wide, _across.crossVectors(_aim, _wide), _aim).multiply(new THREE.Matrix4().makeTranslation(0, 0, -shape.reach));
  plates.group.matrixAutoUpdate = false;
  bone.add(plates.group);
  return plates;
}
