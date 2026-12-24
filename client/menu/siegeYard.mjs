// The engineers' yard the siege machines are shown in: a smithy along one side with its hearth lit, a paved court, and
// in the middle of it an oak turntable. The machine stands on the table and turns with it; the yard, and the camera, stay
// where they are. Everything that does not move is one mesh, its colours in its corners, flat as the town's own stone.
//
// Its own frame: the camera looks from +x toward -x, a little along -z; the machines are shown off down -z, so nothing
// here stands in the court or down that side.
import * as THREE from 'three';
import { mergeParts } from '../game/mergeParts.mjs';

const TONES = Object.freeze({
  bed: 0x4a4137, flag: [0x8d8270, 0x998d78, 0x82776a, 0xa3957d], stone: [0x9a8c76, 0xa89a82, 0x8b7f6c, 0xb3a489], cap: 0xbcae92, soot: 0x2a2320,
  oak: [0x7a5433, 0x6b4829, 0x86603c], oakDark: 0x4a311d, iron: 0x3b4147, steel: 0x9aa4ad, brass: 0xc79a3e, slate: [0x5d6470, 0x515863, 0x6a7280],
  straw: 0xc9a95a, coal: 0x1d1b1c, leather: 0x6e3d24, water: 0x3f6470, paper: 0xe3d5b0, red: 0x9d2b26, white: 0xe8dcc0,
});
export const TABLE = Object.freeze({ radius: 2.75, rise: 0.022 });

// a small steady run of chance, so the yard is laid the same every time
const chance = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

class Mason {
  constructor(seed) { this.parts = []; this.rand = chance(seed); }
  of(tone) { return Array.isArray(tone) ? tone[Math.floor(this.rand() * tone.length)] : tone; }
  add(geometry, tone, { at = [0, 0, 0], turn = [0, 0, 0], shade = 0.06 } = {}) {
    const own = geometry.index ? geometry.toNonIndexed() : geometry, n = own.attributes.position.count;
    own.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1)));
    own.computeVertexNormals();
    const c = new THREE.Color(this.of(tone)).multiplyScalar(1 + (this.rand() - 0.5) * 2 * shade), colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) colours.set([c.r, c.g, c.b], i * 3);
    own.setAttribute('color', new THREE.BufferAttribute(colours, 3)); own.deleteAttribute('uv');
    this.parts.push(own); return this;
  }
  box(size, tone, at, turn, options) { return this.add(new THREE.BoxGeometry(...size), tone, { at, turn, ...options }); }
  round([top, bottom, height], sides, tone, at, turn) { return this.add(new THREE.CylinderGeometry(top, bottom, height, sides), tone, { at, turn }); }
  ring([radius, tube], tone, at, turn, sides = 18) { return this.add(new THREE.TorusGeometry(radius, tube, 6, sides), tone, { at, turn }); }
  done(name, material) {
    const mesh = new THREE.Mesh(mergeParts(this.parts), material);
    for (const part of this.parts) part.dispose();
    mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; return mesh;
  }
}

const WALL = Object.freeze({ x: -5.5, from: -2.7, to: 4.5, high: 3.3, thick: 0.6 });
const HEARTH = Object.freeze({ z: 1.0, half: 0.85, high: 1.55 });

function court(m) {
  m.box([12.4, 0.12, 15.4], TONES.bed, [0, -0.085, -2.6]);
  // flags, in courses of uneven length, none quite level with the next
  for (let z = -10.1, row = 0; z < 4.9; row += 1) {
    const deep = 0.86 + m.rand() * 0.34;
    for (let x = -6.1 + m.rand() * 0.6; x < 6;) {
      const wide = 0.8 + m.rand() * 0.75;
      m.box([wide - 0.045, 0.05, deep - 0.045], TONES.flag, [x + wide / 2, -0.03 + m.rand() * 0.012, z + deep / 2], [0, 0, 0], { shade: 0.09 });
      x += wide;
    }
    z += deep;
  }
  // a low wall behind, capped
  for (let x = -5; x < 4.6; x += 0.96) for (const y of [0.2, 0.58]) m.box([0.93, 0.36, 0.42], TONES.stone, [x + (y > 0.4 ? 0.48 : 0), y, 4.75]);
  m.box([10.2, 0.12, 0.56], TONES.cap, [0, 0.83, 4.75]);
}

function smithy(m) {
  const { x, from, to, high, thick } = WALL;
  // the wall, laid in courses round the hearth's mouth
  for (let y = 0, row = 0; y < high - 0.01; y += 0.412, row += 1) for (let z = from + (row % 2 ? -0.42 : 0); z < to - 0.01; z += 0.9) {
    const a = Math.max(from, z), b = Math.min(to, z + 0.9);
    if (b - a < 0.1) continue;
    const inMouth = y < HEARTH.high && b > HEARTH.z - HEARTH.half && a < HEARTH.z + HEARTH.half;
    const pieces = inMouth ? [[a, Math.min(b, HEARTH.z - HEARTH.half)], [Math.max(a, HEARTH.z + HEARTH.half), b]] : [[a, b]];
    for (const [p, q] of pieces) if (q - p > 0.08) m.box([thick - m.rand() * 0.05, 0.395, q - p - 0.025], TONES.stone, [x, y + 0.206, (p + q) / 2]);
  }
  // the hearth: its arch, its bed, the soot over it, and the chimney
  for (let i = 0; i <= 8; i += 1) { const a = Math.PI * i / 8; m.box([0.72, 0.3, 0.36], TONES.cap, [x + 0.05, HEARTH.high - 0.14 + Math.sin(a) * 0.42, HEARTH.z + Math.cos(a) * 0.93], [a - Math.PI / 2, 0, 0]); }
  m.box([0.9, HEARTH.high + 0.5, 1.9], TONES.soot, [x - 0.62, HEARTH.high / 2 + 0.1, HEARTH.z]);
  m.box([1.05, 0.62, 1.66], TONES.stone, [x + 0.12, 0.31, HEARTH.z]);
  m.box([0.95, 0.07, 1.74], TONES.cap, [x + 0.18, 0.65, HEARTH.z]);
  for (let y = 3.3; y < 6; y += 0.42) for (const s of [-1, 1]) m.box([0.95, 0.4, 0.62], TONES.stone, [x - 0.35, y + 0.2, HEARTH.z + s * 0.32]);
  m.box([1.15, 0.14, 1.45], TONES.cap, [x - 0.35, 6.08, HEARTH.z]);
  // its pent roof, slate over oak, on two posts
  const eaves = -3.55, slope = Math.atan2(0.85, eaves - x);
  m.box([2.3, 0.03, to - from + 0.45], TONES.oakDark, [(x + eaves) / 2 + 0.06, 3.515, (from + to) / 2], [0, 0, -slope]);
  for (let i = 0; i < 6; i += 1) for (let z = from - 0.25; z < to + 0.1; z += 0.44) {
    const u = (i + 0.5) / 6; m.box([0.46, 0.045, 0.43], TONES.slate, [x + (eaves + 0.15 - x) * u, 3.94 - 0.85 * u + 0.03, z + 0.22 + (i % 2 ? 0.1 : 0)], [0, 0, -slope + 0.06]);
  }
  for (const z of [from, from + 1.8, HEARTH.z + 1.75, to]) m.box([2.25, 0.13, 0.13], TONES.oakDark, [(x + eaves) / 2 + 0.05, 3.42, z], [0, 0, -slope]);
  m.box([0.2, 0.22, to - from + 0.4], TONES.oak, [eaves, 2.95, (from + to) / 2]);
  for (const z of [from, to]) {
    m.box([0.22, 2.9, 0.22], TONES.oak, [eaves, 1.45, z]).box([0.34, 0.16, 0.34], TONES.cap, [eaves, 0.08, z]).box([0.25, 0.07, 0.25], TONES.iron, [eaves, 2.55, z]);
    const s = z === from ? 1 : -1; m.box([0.12, 0.12, 0.95], TONES.oakDark, [eaves, 2.6, z + s * 0.34], [s * 0.8, 0, 0]);
  }
}

function furnishings(m) {
  const { x } = WALL, face = x + WALL.thick / 2;
  // the bench: a plan held flat under brass, a gear, a mallet; its tools on the board over it
  m.box([0.85, 0.1, 1.7], TONES.oak, [face + 0.5, 0.9, 3.35]);
  for (const dx of [0.16, 0.84]) for (const dz of [-0.72, 0.72]) m.box([0.11, 0.86, 0.11], TONES.oakDark, [face + dx, 0.43, 3.35 + dz]);
  m.box([0.6, 0.012, 0.85], TONES.paper, [face + 0.48, 0.957, 3.1], [0, 0.12, 0]);
  m.box([0.03, 0.02, 0.5], TONES.brass, [face + 0.6, 0.975, 3.05], [0, 0.5, 0]);
  m.ring([0.13, 0.035], TONES.brass, [face + 0.5, 0.985, 3.9], [Math.PI / 2, 0, 0], 12).round([0.045, 0.045, 0.3], 6, TONES.oakDark, [face + 0.3, 1.0, 3.72], [Math.PI / 2, 0, 0.4]);
  m.box([0.05, 1.05, 1.6], TONES.oakDark, [face + 0.04, 1.95, 3.35]);
  for (const [i, tool] of ['hammer', 'tongs', 'saw', 'hammer', 'square'].entries()) {
    const z = 2.72 + i * 0.31, at = face + 0.1;
    m.box([0.03, tool === 'saw' ? 0.62 : 0.56, tool === 'saw' ? 0.12 : 0.035], tool === 'saw' ? TONES.steel : TONES.oak, [at, 1.92, z]);
    if (tool === 'hammer') m.box([0.09, 0.11, 0.22], TONES.iron, [at + 0.01, 2.22, z]);
    if (tool === 'tongs') m.box([0.03, 0.58, 0.035], TONES.iron, [at + 0.02, 1.92, z], [0.16, 0, 0]);
    if (tool === 'square') m.box([0.03, 0.05, 0.26], TONES.brass, [at, 1.66, z - 0.1]);
  }
  // the anvil on its stump, and a bar left on it; the trough it is quenched in; the coal, and a shovel stood in it
  m.round([0.3, 0.34, 0.5], 9, TONES.oakDark, [-3.95, 0.25, -0.05]).box([0.2, 0.14, 0.34], TONES.iron, [-3.95, 0.57, -0.05]).box([0.24, 0.15, 0.62], TONES.iron, [-3.95, 0.71, -0.05]);
  m.add(new THREE.ConeGeometry(0.09, 0.32, 7), TONES.iron, { at: [-3.95, 0.72, 0.4], turn: [Math.PI / 2, 0, 0] });
  m.box([0.55, 0.42, 1.0], TONES.oak, [face + 0.42, 0.21, -0.75]).box([0.43, 0.03, 0.88], TONES.water, [face + 0.42, 0.415, -0.75]);
  for (const dz of [-0.36, 0.36]) m.box([0.58, 0.06, 0.05], TONES.iron, [face + 0.42, 0.3, -0.75 + dz]);
  for (let i = 0; i < 26; i += 1) { const a = m.rand() * 6.3, r = m.rand() * 0.42; m.add(new THREE.DodecahedronGeometry(0.09 + m.rand() * 0.07), TONES.coal, { at: [face + 0.45 + Math.cos(a) * r * 0.8, 0.07 + (0.42 - r) * 0.6, 2.18 + Math.sin(a) * r * 0.55], turn: [m.rand() * 3, m.rand() * 3, 0] }); }
  // a rack of arms, and barrels by it
  for (const y of [0.55, 1.5]) m.box([0.12, 0.09, 1.25], TONES.oak, [face + 0.18, y, -1.98]);
  for (let i = 0; i < 4; i += 1) {
    const z = -2.42 + i * 0.29, lean = [0, 0, 0.09];
    m.round([0.022, 0.022, 2.15], 6, TONES.oak, [face + 0.24, 1.08, z], lean).add(i % 2 ? new THREE.ConeGeometry(0.055, 0.3, 4) : new THREE.BoxGeometry(0.03, 0.3, 0.26), TONES.steel, { at: [face + 0.13, 2.22, z + (i % 2 ? 0 : 0.07)], turn: lean });
  }
  for (const [bx, bz] of [[-5.2, -3.35], [-4.6, -3.6], [-5.05, -4.05]]) { m.round([0.25, 0.25, 0.72], 10, TONES.oak, [bx, 0.36, bz]); for (const y of [0.14, 0.36, 0.58]) m.round([0.268, 0.268, 0.045], 10, TONES.iron, [bx, y, bz]); }
  // the hoist: a jib over the corner of the court, a spare wheel hanging from it
  m.box([0.24, 3.7, 0.24], TONES.oak, [-5.4, 1.85, -5.3]).box([2.0, 0.18, 0.18], TONES.oak, [-4.6, 3.55, -5.3]).box([1.15, 0.12, 0.12], TONES.oakDark, [-4.95, 3.1, -5.3], [0, 0, 0.82]).box([0.7, 0.14, 0.7], TONES.cap, [-5.4, 0.07, -5.3]);
  for (let i = 0; i < 10; i += 1) m.ring([0.045, 0.014], TONES.iron, [-3.8, 3.4 - i * 0.085, -5.3], [0, i % 2 ? Math.PI / 2 : 0, 0], 8);
  m.ring([0.55, 0.075], TONES.oak, [-3.8, 1.98, -5.3], [0, 0.5, 0]).ring([0.62, 0.025], TONES.iron, [-3.8, 1.98, -5.3], [0, 0.5, 0]);
  for (let i = 0; i < 4; i += 1) m.box([0.05, 1.08, 0.05], TONES.oakDark, [-3.8, 1.98, -5.3], [0, 0.5, 0]).parts.at(-1).translate(3.8, -1.98, 5.3).rotateY(-0.5).rotateZ(i * Math.PI / 4).rotateY(0.5).translate(-3.8, 1.98, -5.3);
  m.round([0.11, 0.11, 0.17], 8, TONES.brass, [-3.8, 1.98, -5.3], [Math.PI / 2, 0, -0.5]);
  // straw butts to shoot at, and bales
  for (const z of [-7.4, -9.0]) { m.box([0.55, 0.6, 1.0], TONES.straw, [-5.7, 0.3, z]).round([0.62, 0.62, 0.24], 16, TONES.straw, [-5.45, 1.15, z], [0, 0, Math.PI / 2 - 0.12]); for (const [r, tone, out] of [[0.5, TONES.white, 0.13], [0.34, TONES.red, 0.145], [0.15, TONES.brass, 0.16]]) m.round([r, r, 0.02], 16, tone, [-5.45 + out, 1.15 + out * 0.12, z], [0, 0, Math.PI / 2 - 0.12]); }
  // the shot and the crates, against the low wall
  for (const [cx, cy, cz, s] of [[-3.0, 0.3, 4.15, 0.6], [-2.35, 0.27, 4.2, 0.54], [-2.75, 0.84, 4.16, 0.5]]) { m.box([s, s, s], TONES.oak, [cx, cy, cz], [0, (m.rand() - 0.5) * 0.3, 0]); for (const e of [-1, 1]) m.box([s + 0.03, 0.05, s + 0.03], TONES.oakDark, [cx, cy + e * s * 0.42, cz]); }
  for (const [px, py, pz] of [[-1.5, 0.15, 4.2], [-1.2, 0.15, 4.2], [-1.35, 0.15, 3.94], [-1.35, 0.39, 4.11]]) m.add(new THREE.IcosahedronGeometry(0.16, 1), TONES.stone, { at: [px, py, pz] });
}

function turntable() {
  const m = new Mason(91), { radius, rise } = TABLE;
  // oak boards, cut to the round, over a dark bed of the same
  m.round([radius - 0.02, radius - 0.02, 0.02], 48, TONES.oakDark, [0, rise - 0.016, 0]);
  for (let i = 0, wide = 0.42, n = Math.ceil(radius * 2 / wide); i < n; i += 1) {
    const x = -radius + (i + 0.5) * wide, long = 2 * Math.sqrt(Math.max(0, (radius - 0.03) ** 2 - (Math.abs(x) + wide / 2) ** 2));
    if (long > 0.3) m.box([wide - 0.02, 0.04, long], TONES.oak, [x, rise - 0.02, 0], [0, 0, 0], { shade: 0.12 });
  }
  for (const [r, wide, tone] of [[radius, 0.17, TONES.iron], [radius * 0.52, 0.06, TONES.iron]]) m.add(new THREE.RingGeometry(r - wide, r, 56, 1), tone, { at: [0, rise + 0.004, 0], turn: [-Math.PI / 2, 0, 0] });
  for (let i = 0; i < 24; i += 1) { const a = i / 24 * Math.PI * 2, long = i % 6 ? 0.05 : 0.1; m.box([0.035, 0.012, long], TONES.brass, [Math.sin(a) * (radius - 0.085), rise + 0.008, Math.cos(a) * (radius - 0.085)], [0, a, 0]); }
  return m.done('WorkshopTurntable', new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78, metalness: 0.08 }));
}

const SPARKS = 26;
/** The yard: { group, table, update(dt, still), dispose() }. `table` belongs on what turns the machine. */
export function buildSiegeYard() {
  const group = new THREE.Group(); group.name = 'WorkshopDecor';
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86, metalness: 0.04 });
  const m = new Mason(17); court(m); smithy(m); furnishings(m);
  const built = m.done('WorkshopYard', stone), table = turntable();
  table.castShadow = false;
  group.add(built);
  // the coals, and the bar on the anvil
  const hot = new Mason(5), glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (let i = 0; i < 46; i += 1) hot.add(new THREE.DodecahedronGeometry(0.07 + hot.rand() * 0.06), [0xff7a22, 0xff5512, 0xffa63c, 0x8f2408], { at: [WALL.x + 0.02 + (hot.rand() - 0.5) * 0.6, 0.72 + hot.rand() * 0.09, HEARTH.z + (hot.rand() - 0.5) * 1.3], shade: 0.2 });
  hot.box([0.05, 0.04, 0.5], 0xff8a34, [-3.95, 0.805, -0.1], [0, 0.3, 0]);
  const coals = hot.done('WorkshopCoals', glow); coals.castShadow = coals.receiveShadow = false; group.add(coals);
  // two long banners either side of the hearth
  const cloth = new THREE.MeshStandardMaterial({ color: TONES.red, roughness: 0.92, side: THREE.DoubleSide }), gold = new THREE.MeshStandardMaterial({ color: 0xd8a640, roughness: 0.7, side: THREE.DoubleSide });
  const banners = [HEARTH.z - 1.45, HEARTH.z + 1.42].map((z) => {
    const hang = new THREE.Group(), face = new THREE.Shape([[-0.28, 0], [0.28, 0], [0.28, -1.35], [0, -1.62], [-0.28, -1.35]].map((p) => new THREE.Vector2(...p)));
    hang.add(new THREE.Mesh(new THREE.ShapeGeometry(face), cloth));
    const trim = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.13, -0.55], [0, -0.36], [0.13, -0.55], [0.035, -0.55], [0.035, -1.05], [-0.035, -1.05], [-0.035, -0.55]].map((p) => new THREE.Vector2(...p)))), gold); trim.position.z = 0.006; hang.add(trim);
    hang.position.set(WALL.x + WALL.thick / 2 + 0.05, 2.75, z); hang.rotation.y = Math.PI / 2; group.add(hang); return hang;
  });
  const hearth = new THREE.PointLight(0xff7a2c, 9, 7.5, 1.8); hearth.position.set(WALL.x + 0.85, 1.25, HEARTH.z); group.add(hearth);
  const fill = new THREE.DirectionalLight(0xffe9cc, 1.15); fill.position.set(7, 6, -4); fill.target.position.set(-1, 0.8, 0); group.add(fill, fill.target);
  // sparks going up the chimney's mouth
  const dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.014), new THREE.MeshBasicMaterial({ color: 0xffb552 }), SPARKS), at = new THREE.Object3D(); dots.frustumCulled = false; group.add(dots);
  let time = 0;
  const place = () => {
    for (let i = 0; i < SPARKS; i += 1) {
      const life = (time * (0.32 + (i % 5) * 0.05) + i * 0.381) % 1;
      at.position.set(WALL.x + 0.12 + life * 0.45 + Math.sin(time * 3 + i) * 0.05, 0.78 + life * (0.7 + (i % 4) * 0.2), HEARTH.z + Math.sin(i * 7.7) * 0.6 + Math.sin(time * 2.1 + i * 2) * 0.07);
      at.scale.setScalar((1 - life) * (0.7 + (i % 3) * 0.4)); at.updateMatrix(); dots.setMatrixAt(i, at.matrix);
    }
    dots.instanceMatrix.needsUpdate = true;
  };
  place();
  return {
    group, table,
    update(dt, still = false) {
      if (still) return;
      time += dt; place();
      const flicker = 0.86 + 0.09 * Math.sin(time * 9.1) + 0.05 * Math.sin(time * 23.7 + 1);
      hearth.intensity = 9 * flicker; glow.color.setScalar(0.85 + 0.2 * flicker);
      banners.forEach((hang, i) => { hang.rotation.x = 0.02 + 0.025 * Math.sin(time * 1.1 + i * 1.7); });
    },
    dispose() { for (const root of [group, table]) root.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); dots.dispose(); },
  };
}
