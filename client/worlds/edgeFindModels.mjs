// Edge of Victory's finds, drawn (shared/src/edgeFinds.mjs names them): books for Techniques and spells, a shield as
// itself, a pillow, and four keepsakes for the ultimates: a candle that will not stop spinning, a pair of scales with
// an opinion, a portrait, and a sum nobody finished. Each is a few merged pieces, made once and shared.
import * as THREE from 'three';
import { FacetBuilder, KIT_PALETTE as P, seededRandom, shadeColor } from './kit/facetKit.mjs';
import { edgeFind } from '../../shared/src/edgeFinds.mjs';
import { ShieldBody } from '../game/shieldView.mjs';

/** The colour a find is known by: on its book, on the map, on its label. */
export const FIND_TINTS = Object.freeze({
  fireball: '#d8743a', coreflagration: '#c9452c', frostfire: '#7fc4de', gale: '#7fc7a4', steel: '#aeb4b8', line_of_conduct: '#a98be0', more_prowess: '#f0a63c', let_life_loose: '#e2463a', endhance: '#9a6fe0', cannonize: '#d9a253', heater: '#c9a45c', pavise: '#a9824e',
  to_the_point: '#c9b07a', whirl_wind: '#c9b07a', rigid_riposte: '#c9b07a',
  vortex: '#f0b04a', sunder: '#c8783c', one_hit_of_wonders: '#e4d6af', chivalry: '#f1d98a', pillow: '#efe6d2',
});
const COVERS = { fireball: '#7c2a1c', coreflagration: '#5a1712', frostfire: '#24506a', gale: '#2f5c48', steel: '#4a4f54', line_of_conduct: '#43306e', more_prowess: '#4d1f3d', let_life_loose: '#3b1013', endhance: '#2c1c4e', cannonize: '#39332f', to_the_point: '#6a4526', whirl_wind: '#7b2530', rigid_riposte: '#27395c' };
const FOILS = { fireball: '#f2b45e', coreflagration: '#ff9a4a', frostfire: '#dff4fb', gale: '#d6f0df', steel: '#e8ecee', line_of_conduct: '#e9dcff', more_prowess: '#ffc766', let_life_loose: '#ff8272', endhance: '#d9bfff', cannonize: '#ffd98a' };

const canvasOf = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};
const wrap = (g, text, width) => text.split(' ').reduce((lines, word) => { const last = lines.at(-1), next = last ? `${last} ${word}` : word; if (last && g.measureText(next).width > width) lines.push(word); else lines[Math.max(0, lines.length - 1)] = next; return lines; }, ['']);

// a cover: worn leather, a foil rule, the title as large as it will go, and what sort of book it is at the foot
function coverTexture(what, foot) {
  const { title } = edgeFind(what), foil = FOILS[what] ?? '#e6c777';
  return canvasOf(320, 432, (g, w, h) => {
    g.fillStyle = COVERS[what]; g.fillRect(0, 0, w, h);
    const rand = seededRandom(title.length * 31);
    for (let i = 0; i < 900; i += 1) { g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,240,210,0.045)'; g.fillRect(rand() * w, rand() * h, 2 + rand() * 9, 1 + rand() * 3); }
    g.strokeStyle = foil; g.lineWidth = 5; g.strokeRect(20, 20, w - 40, h - 40); g.lineWidth = 1.6; g.strokeRect(30, 30, w - 60, h - 60);
    g.fillStyle = foil; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = what === 'steel' ? 46 : 58, lines; // (its straps cross the cover above and below the title)
    do { size -= 2; g.font = `600 ${size}px Georgia, 'Times New Roman', serif`; lines = wrap(g, title, w - 84); } while (size > 24 && (lines.length * size * 1.12 > h - 170 || lines.some((l) => g.measureText(l).width > w - 84)));
    lines.forEach((l, i) => g.fillText(l, w / 2, h * 0.43 + (i - (lines.length - 1) / 2) * size * 1.12));
    g.fillRect(w / 2 - 34, h - 104, 68, 2.5);
    g.font = "italic 21px Georgia, 'Times New Roman', serif"; g.fillText(foot, w / 2, h - 72);
  });
}

const material = (options) => new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.04, ...options });
/** What every find is made of: made on first use, shared by all of them, dropped with them. */
export class FindKit {
  constructor() { this.made = new Map(); this.materials = new Set(); }
  #once(key, make) { if (!this.made.has(key)) this.made.set(key, make()); return this.made.get(key); }
  matte() { return this.#once('matte', () => this.#keep(material({ vertexColors: true }))); }
  metal() { return this.#once('metal', () => this.#keep(material({ vertexColors: true, metalness: 0.55, roughness: 0.38 }))); }
  #keep(m) { this.materials.add(m); return m; }
  facet(key, build) { return this.#once(`facet:${key}`, () => { const b = new FacetBuilder(); build(b, seededRandom(key.length * 977 + 5)); return b.geometry(); }); }
  picture(key, texture, options = {}) { return this.#once(`picture:${key}`, () => this.#keep(material({ map: texture(), ...options }))); }
  geometry(key, make) { return this.#once(`geometry:${key}`, make); }
  glow(key, color, opacity = 0.9) { return this.#once(`glow:${key}`, () => this.#keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))); }
  dispose() { for (const m of this.materials) { m.map?.dispose(); m.dispose(); } for (const g of this.made.values()) if (g.isBufferGeometry) g.dispose(); this.made.clear(); this.materials.clear(); }
}

const mesh = (geometry, mat, parent, at = [0, 0, 0]) => { const m = new THREE.Mesh(geometry, mat); m.position.set(...at); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
const W = 0.46, H = 0.62, D = 0.11;

// a board of a book, its corners cut by `cut` (one title takes this literally)
const outline = (cut, w = W, h = H) => { const s = new THREE.Shape(), [x, y] = [w / 2, h / 2]; [[x - cut, -y], [x, -y + cut], [x, y - cut], [x - cut, y], [-x + cut * 0.3, y], [-x, y - cut * 0.3], [-x, -y + cut * 0.3], [-x + cut * 0.3, -y]].forEach(([a, b], i) => s[i ? 'lineTo' : 'moveTo'](a, b)); return s; };
const boardGeometry = (cut) => new THREE.ExtrudeGeometry(outline(cut), { depth: 0.022, bevelEnabled: false });
const faceGeometry = (cut) => { const g = new THREE.ShapeGeometry(outline(cut)), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5); return g; };

function flameGeometry(kit) {
  return kit.geometry('flame', () => { const g = new THREE.SphereGeometry(0.07, 10, 8), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const y = p.getY(i) / 0.07, k = y > 0 ? 1 - y * 0.85 : 1; p.setXYZ(i, p.getX(i) * k, y > 0 ? y * 0.2 : y * 0.06, p.getZ(i) * k); } g.translate(0, 0.06, 0); return g; });
}

function singedCorner(kit, spin) {
  const drop = flameGeometry(kit), spark = kit.geometry('ember', () => new THREE.OctahedronGeometry(0.011));
  const tongues = [0, 1, 2].map((i) => {
    const x = W / 2 - [0.115, 0.036, 0][i], y = H / 2 - [0.012, 0.008, 0.09][i];
    const flame = mesh(drop, kit.glow('singed', 0xff7216, 0.9), spin, [x, y, D / 2]);
    const ember = mesh(spark, kit.glow('ember', 0xffbd47), spin);
    flame.castShadow = flame.receiveShadow = ember.castShadow = ember.receiveShadow = false;
    return { flame, ember };
  });
  return (t) => {
    spin.rotation.y = 0.65 * Math.sin(t * 0.7);
    tongues.forEach(({ flame, ember }, i) => {
      const phase = t * (13 + i) + i * 2, rise = (t * 0.95 + i / 3) % 1;
      flame.scale.set(0.48, (i === 1 ? 0.58 : 0.38) + 0.1 * Math.sin(phase) + 0.045 * Math.sin(phase * 2.4), 0.5);
      flame.rotation.z = 0.2 * Math.sin(phase * 0.6) - 0.14;
      ember.position.copy(flame.position);
      ember.position.x += 0.04 * Math.sin(phase * 0.37) * rise;
      ember.position.y += 0.05 + rise * 0.21;
      ember.scale.setScalar(Math.sin(Math.PI * rise));
    });
  };
}

function book(kit, what, root) {
  const technique = edgeFind(what).kind === 'technique', cut = what === 'whirl_wind' ? 0.12 : 0.012;
  const face = kit.picture(`cover:${what}`, () => coverTexture(what, technique ? 'a Technique' : 'a spell'));
  const leather = kit.picture(`leather:${what}`, () => null, { color: shadeColor(new THREE.Color(COVERS[what]).getHex(), 0.8), map: null });
  const spin = new THREE.Group(); root.add(spin);
  const boards = kit.geometry(`board:${cut}`, () => boardGeometry(cut)), faces = kit.geometry(`face:${cut}`, () => faceGeometry(cut));
  const pages = kit.geometry(`pages:${cut}`, () => new THREE.ExtrudeGeometry(outline(cut, W - 0.05, H - 0.05), { depth: D - 0.03, bevelEnabled: false }));
  const back = mesh(boards, leather, spin, [0, 0, -D / 2 - 0.011]), front = new THREE.Group(); spin.add(front);
  const hinge = what === 'rigid_riposte' ? W / 2 : -W / 2;
  front.position.set(hinge, 0, D / 2 - 0.011);
  mesh(boards, leather, front, [-hinge, 0, 0]);
  mesh(faces, face, front, [-hinge, 0, 0.0235]);
  const rear = mesh(faces, leather, back, [0, 0, -0.0015]); rear.rotation.y = Math.PI;
  mesh(pages, kit.picture('paper', () => null, { color: 0xe9dfc4, map: null, roughness: 0.95 }), spin, [what === 'rigid_riposte' ? -0.012 : 0.012, 0, -D / 2 + 0.012]);
  mesh(kit.facet('spine', (b, rand) => { b.block({ cx: 0, cy: -H / 2, cz: 0, sx: 0.03, sy: H, sz: D + 0.024, chamfer: 0.008, jitter: 0, color: 0xffffff, rand, shade: 0 }); }), leather, spin, [hinge, 0, 0]);
  if (what === 'fireball') return singedCorner(kit, spin);
  if (what === 'steel') mesh(kit.facet('straps', (b, rand) => { for (const y of [-0.235, 0.265]) { b.block({ cx: 0, cy: y - 0.035, cz: 0, sx: W + 0.05, sy: 0.07, sz: D + 0.06, chamfer: 0.008, jitter: 0, color: 0x9aa1a6, rand }); for (const x of [-0.16, 0.16]) b.block({ cx: x, cy: y - 0.018, cz: 0, sx: 0.036, sy: 0.036, sz: D + 0.085, chamfer: 0.008, jitter: 0, color: 0xc8cdd0, rand }); } b.block({ cx: W / 2 + 0.02, cy: -0.05, cz: 0, sx: 0.05, sy: 0.11, sz: 0.1, chamfer: 0.01, jitter: 0, color: 0x6b7176, rand }); }), kit.metal(), spin);
  // each keeps still in its own way
  const settle = { to_the_point: (t) => { spin.rotation.z = -t * 1.9; spin.rotation.y = 0.35 * Math.sin(t * 0.5); spin.position.y = 0.06 * Math.sin(t * 1.9); },
    rigid_riposte: (t) => {
      const u = (t % 5) / 5, bow = u < 0.3 ? Math.sin(u / 0.3 * Math.PI) : 0;
      spin.rotation.y = 0.5 * Math.sin(t * 0.4);
      spin.rotation.x = bow * 0.75;
      front.rotation.y = bow * 0.72;
    },
    whirl_wind: (t) => { spin.rotation.y = t * 1.5 + Math.sin(t * 1.5) * 0.7; },
    steel: () => { spin.position.y = -0.36; spin.rotation.set(-0.12, 0, 0); },
    gale: (t) => { front.rotation.y = -0.35 - 0.3 * Math.abs(Math.sin(t * 2.3)) - 0.12 * Math.sin(t * 9); spin.rotation.y = 0.45 * Math.sin(t * 0.7); spin.rotation.z = 0.1 * Math.sin(t * 1.3); },
    coreflagration: (t) => { spin.rotation.y = 0.6 * Math.sin(t * 0.6); spin.scale.setScalar(1 + 0.05 * Math.max(0, Math.sin(t * 2.4)) ** 3); },
    more_prowess: (t) => { const u = (t % 3.4) / 3.4; spin.rotation.y = 0.5 * Math.sin(t * 0.5); spin.rotation.x = u < 0.35 ? -Math.sin(u / 0.35 * Math.PI) * 0.4 : 0; }, // (it bows)
    let_life_loose: (t) => { const u = (t % 1.5) / 1.5, beat = Math.max(0, Math.sin(Math.min(1, u * 5) * Math.PI)) + 0.6 * Math.max(0, Math.sin(Math.max(0, Math.min(1, u * 5 - 1)) * Math.PI)); spin.rotation.y = 0.55 * Math.sin(t * 0.7); spin.scale.setScalar(1 + 0.07 * beat); }, // (its heart is going)
    endhance: (t) => { const u = (t % 2.6) / 2.6, fall = u < 0.18 ? (u / 0.18) ** 2 : 1; spin.position.y = 0.3 * (u < 0.18 ? 1 - fall : Math.max(0, (u - 0.6) / 0.4) ** 1.5); spin.rotation.y = 0.4 * Math.sin(t * 0.6); spin.rotation.z = u >= 0.18 && u < 0.4 ? 0.07 * Math.sin(u * 90) * (0.4 - u) / 0.22 : 0; }, // (it comes down, and is felt)
    cannonize: (t) => { const u = (t % 3) / 3, kick = u < 0.06 ? u / 0.06 : Math.max(0, 1 - (u - 0.06) / 0.3) ** 2; spin.position.z = -0.22 * kick; spin.rotation.x = 0.3 * kick; spin.rotation.y = 0.45 * Math.sin(t * 0.6); }, // (it goes off, and kicks)
    line_of_conduct: (t) => { const jolt = (t % 2.3) < 0.14 ? Math.sin(t * 95) * 0.09 : 0; spin.rotation.y = 0.7 * Math.sin(t * 0.6); spin.rotation.z = jolt; spin.position.y = Math.abs(jolt) * 0.6; } }[what];
  return settle ?? ((t) => { spin.rotation.y = 0.65 * Math.sin(t * 0.7); });
}

function candle(kit, root) {
  const spin = new THREE.Group(); root.add(spin);
  mesh(kit.facet('chamberstick', (b, rand) => {
    b.prism({ cx: 0, cy: -0.36, cz: 0, radiusBottom: 0.2, radiusTop: 0.27, height: 0.05, sides: 12, color: P.brass, rand });
    b.prism({ cx: 0, cy: -0.31, cz: 0, radiusBottom: 0.05, radiusTop: 0.07, height: 0.1, sides: 8, color: P.brassDark, rand });
    b.prism({ cx: 0, cy: -0.21, cz: 0, radiusBottom: 0.1, radiusTop: 0.11, height: 0.03, sides: 10, color: P.brass, rand });
    for (let i = 0; i < 8; i += 1) { const a = i / 8 * Math.PI * 2; b.block({ cx: 0.33 + Math.cos(a) * 0.075, cy: -0.33 + Math.sin(a) * 0.075, cz: 0, sx: 0.045, sy: 0.045, sz: 0.03, chamfer: 0.008, jitter: 0, color: P.brass, rand }); }
  }), kit.metal(), spin);
  mesh(kit.facet('wax', (b, rand) => {
    b.prism({ cx: 0, cy: -0.18, cz: 0, radiusBottom: 0.078, radiusTop: 0.07, height: 0.4, sides: 10, color: 0xf1e6c8, rand, shade: 0.04 });
    // (the wax has run out sideways, as it would)
    for (let i = 0; i < 5; i += 1) { const a = i * 1.26; b.lump({ cx: Math.cos(a) * 0.068, cy: 0.16 - i * 0.045, cz: Math.sin(a) * 0.068, rx: 0.036, ry: 0.05 + i * 0.012, rz: 0.036, color: 0xf6eed6, rand }); }
    b.block({ cx: 0, cy: 0.22, cz: 0, sx: 0.012, sy: 0.05, sz: 0.012, chamfer: 0.002, jitter: 0, color: 0x2a211b, rand });
  }), kit.matte(), spin);
  const drop = flameGeometry(kit);
  const flame = new THREE.Group(); flame.position.y = 0.25; spin.add(flame);
  for (const [key, color, k] of [['outer', 0xff7a1e, 1], ['inner', 0xffd98a, 0.6]]) { const m = mesh(drop, kit.glow(key, color, 0.95), flame); m.scale.setScalar(k); m.castShadow = m.receiveShadow = false; }
  const flip = (u) => 2 * Math.PI * THREE.MathUtils.smoothstep(u, 0, 1);
  return (t) => {
    // Complete a turn about one axis before the next takes over, easing through the handoff.
    const phase = (t / 1.6) % 2;
    spin.rotation.set(flip(phase), t * 9, flip(phase - 1), 'YXZ');
    spin.position.y = 0.05 * Math.sin(t * 1.6);
    flame.rotation.x = 0.55 + 0.1 * Math.sin(t * 17);
    flame.scale.y = 1 + 0.12 * Math.sin(t * 23);
  };
}

function scales(kit, root) {
  const tag = kit.picture('pound', () => canvasOf(128, 80, (g, w, h) => { g.fillStyle = '#e9dcb8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a5c36'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); g.fillStyle = '#3a2718'; g.font = "700 46px Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1 lb', w / 2, h / 2 + 3); }), { side: THREE.DoubleSide });
  mesh(kit.facet('scale-stand', (b, rand) => {
    b.prism({ cx: 0, cy: -0.72, cz: 0, radiusBottom: 0.3, radiusTop: 0.22, height: 0.08, sides: 10, color: P.brassDark, rand });
    b.prism({ cx: 0, cy: -0.64, cz: 0, radiusBottom: 0.045, radiusTop: 0.032, height: 1.18, sides: 8, color: P.brass, rand });
    b.lump({ cx: 0, cy: 0.58, cz: 0, rx: 0.06, ry: 0.07, rz: 0.06, color: P.brass, rand });
  }), kit.metal(), root);
  const beam = new THREE.Group(); beam.position.y = 0.46; root.add(beam);
  mesh(kit.facet('scale-beam', (b, rand) => { b.block({ cx: 0, cy: -0.02, cz: 0, sx: 1.2, sy: 0.045, sz: 0.05, chamfer: 0.012, jitter: 0, color: P.brass, rand }); for (const x of [-0.6, 0.6]) b.lump({ cx: x, cy: 0, cz: 0, rx: 0.04, ry: 0.04, rz: 0.04, color: P.brassDark, rand }); }), kit.metal(), beam);
  const pan = kit.facet('scale-pan', (b, rand) => { b.prism({ cx: 0, cy: -0.46, cz: 0, radiusBottom: 0.14, radiusTop: 0.24, height: 0.05, sides: 12, color: P.brass, rand }); for (let i = 0; i < 3; i += 1) { const a = i / 3 * Math.PI * 2 + 0.5, w = 0.006, [x, z] = [Math.cos(a) * 0.23, Math.sin(a) * 0.23]; b.quad([x - w, -0.42, z], [x + w, -0.42, z], [w, 0, 0], [-w, 0, 0], P.brassDark); b.quad([x + w, -0.42, z], [x - w, -0.42, z], [-w, 0, 0], [w, 0, 0], P.brassDark); } });
  const pans = [-1, 1].map((side) => { const g = new THREE.Group(); root.add(g); mesh(pan, kit.metal(), g); const label = mesh(kit.geometry('tag', () => new THREE.PlaneGeometry(0.17, 0.106)), tag, g, [0, -0.5, 0.235]); label.rotation.x = -0.2; return { g, side }; });
  mesh(kit.facet('feathers', (b, rand) => { for (let i = 0; i < 26; i += 1) { const a = rand() * 6.3, r = Math.sqrt(rand()) * 0.19, up = -0.4 + rand() * (0.24 - r * 0.7); b.lump({ cx: Math.cos(a) * r, cy: up, cz: Math.sin(a) * r, rx: 0.075, ry: 0.022, rz: 0.03, color: shadeColor(0xf4f0e6, 0.9 + rand() * 0.12), rand }); } }), kit.matte(), pans[0].g);
  const sword = mesh(kit.facet('little-sword', (b, rand) => {
    b.block({ cx: 0, cy: 0, cz: 0, sx: 0.075, sy: 0.62, sz: 0.022, chamfer: 0.01, jitter: 0, color: 0xc9ced2, rand }); b.block({ cx: 0, cy: 0.62, cz: 0, sx: 0.045, sy: 0.07, sz: 0.02, chamfer: 0.014, jitter: 0, color: 0xdfe3e6, rand });
    b.block({ cx: 0, cy: -0.05, cz: 0, sx: 0.27, sy: 0.055, sz: 0.05, chamfer: 0.012, jitter: 0, color: P.brass, rand }); b.block({ cx: 0, cy: -0.2, cz: 0, sx: 0.036, sy: 0.15, sz: 0.036, chamfer: 0.008, jitter: 0, color: P.crimson, rand }); b.lump({ cx: 0, cy: -0.23, cz: 0, rx: 0.04, ry: 0.04, rz: 0.04, color: P.brass, rand });
  }), kit.metal(), pans[1].g, [-0.06, -0.33, 0]);
  sword.rotation.set(0.25, 0.4, 1.25);
  // the sword's side is down as far as it goes; now and then the feathers try
  return (t) => { root.rotation.y = 0.35 * Math.sin(t * 0.35); const hope = Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.1, a = -(0.44 - hope); beam.rotation.z = a; for (const { g, side } of pans) g.position.set(side * 0.6 * Math.cos(a), 0.46 + side * 0.6 * Math.sin(a), 0); };
}

// a portrait of a Spellblade by an admirer: himself, in all five of the elements at once
const portrait = () => canvasOf(384, 480, (g, w, h) => {
  const rand = seededRandom(424), skies = [['#e2762f', '#8c2415'], ['#a7dcec', '#2d5f80'], ['#9ad0a8', '#2f6a4e'], ['#c3a6ff', '#3c2a78'], ['#c4c9cc', '#565d63']];
  skies.forEach(([light, dark], i) => {
    const a = -Math.PI / 2 + (i - 0.5) / 5 * Math.PI * 2, b = a + Math.PI * 2 / 5, c = g.createRadialGradient(w / 2, h * 0.5, 20, w / 2, h * 0.5, h * 0.7);
    c.addColorStop(0, light); c.addColorStop(1, dark); g.fillStyle = c; g.beginPath(); g.moveTo(w / 2, h * 0.5); g.arc(w / 2, h * 0.5, h, a, b); g.fill();
    // (brushwork: strokes out from the middle in its own colours)
    for (let k = 0; k < 90; k += 1) { const u = a + rand() * (b - a), r = 40 + rand() * h * 0.6; g.strokeStyle = rand() < 0.5 ? light : dark; g.globalAlpha = 0.35; g.lineWidth = 3 + rand() * 9; g.beginPath(); g.moveTo(w / 2 + Math.cos(u) * r, h / 2 + Math.sin(u) * r); g.quadraticCurveTo(w / 2 + Math.cos(u + 0.1) * (r + 30), h / 2 + Math.sin(u + 0.1) * (r + 30), w / 2 + Math.cos(u + (i === 2 ? 0.35 : 0.06)) * (r + 60), h / 2 + Math.sin(u + 0.06) * (r + 60)); g.stroke(); }
    g.globalAlpha = 1;
  });
  g.strokeStyle = '#fff6c9'; g.lineWidth = 6; g.lineJoin = 'round'; for (const pts of [[[52, 300], [92, 330], [70, 352], [120, 396]], [[36, 226], [72, 246], [56, 262], [92, 292]]]) { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }
  // the sitter: cape, plate, helm, and a sword held up a good deal higher than anyone holds one
  const poly = (fill, pts) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
  poly('#8c1f22', [[150, 190], [236, 190], [330, 452], [290, 470], [92, 470], [70, 440]]); poly('#5f1418', [[150, 190], [176, 190], [128, 470], [92, 470], [70, 440]]);
  poly('#6d7680', [[146, 206], [238, 206], [252, 262], [226, 356], [158, 356], [132, 262]]); poly('#98a3ad', [[152, 210], [194, 210], [190, 350], [164, 350], [140, 262]]); poly('#c89c50', [[150, 344], [234, 344], [232, 364], [152, 364]]);
  poly('#59626b', [[160, 362], [190, 362], [184, 470], [150, 470]]); poly('#717b85', [[196, 362], [228, 362], [242, 470], [206, 470]]);
  for (const [x, s] of [[136, -1], [248, 1]]) { g.fillStyle = '#8d98a2'; g.beginPath(); g.ellipse(x, 218, 32, 24, s * 0.3, 0, 7); g.fill(); g.strokeStyle = '#c89c50'; g.lineWidth = 5; g.stroke(); }
  poly('#7d8791', [[252, 214], [276, 200], [292, 116], [270, 108], [250, 178]]);
  poly('#e6ecf0', [[272, 104], [286, 104], [290, 8], [280, -6], [270, 8]]); poly('#c89c50', [[252, 100], [306, 100], [306, 112], [252, 112]]);
  poly('#8b96a0', [[162, 132], [192, 112], [224, 132], [228, 182], [194, 202], [158, 182]]); poly('#4b535c', [[164, 154], [222, 154], [220, 170], [166, 170]]); poly('#7ef0ff', [[172, 158], [214, 158], [213, 166], [173, 166]]);
  poly('#a5262a', [[186, 114], [200, 114], [226, 74], [208, 60], [190, 82]]);
  // light on him from wherever suits him
  g.globalAlpha = 0.25; g.fillStyle = '#fff3c4'; g.beginPath(); g.ellipse(192, 160, 90, 130, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  g.fillStyle = '#f5e6bd'; g.font = "italic 24px Georgia, serif"; g.fillText('me', w - 62, h - 22);
});

function painting(kit, root) {
  const hung = new THREE.Group(); hung.rotation.x = -0.12; hung.position.y = 0.14; root.add(hung);
  mesh(kit.facet('gilt', (b, rand) => { for (const [x, y, w, h] of [[0, 0.52, 0.94, 0.11], [0, -0.63, 0.94, 0.11], [-0.415, -0.52, 0.11, 1.04], [0.415, -0.52, 0.11, 1.04]]) { b.block({ cx: x, cy: y, cz: 0, sx: w, sy: h, sz: 0.09, chamfer: 0.03, jitter: 0, color: P.brass, rand }); } for (const x of [-0.42, 0.42]) for (const y of [-0.575, 0.575]) b.lump({ cx: x, cy: y, cz: 0.02, rx: 0.085, ry: 0.085, rz: 0.06, color: 0xdcb566, rand }); }), kit.metal(), hung);
  mesh(kit.geometry('canvas', () => new THREE.PlaneGeometry(0.76, 1.06)), kit.picture('portrait', portrait, { roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }), hung, [0, 0, 0.012]);
  mesh(kit.facet('easel', (b, rand) => { b.block({ cx: 0, cy: -0.6, cz: -0.05, sx: 0.86, sy: 1.15, sz: 0.03, chamfer: 0.01, jitter: 0, color: P.timberDark, rand }); }), kit.matte(), hung);
  mesh(kit.facet('easel-legs', (b, rand) => { for (const x of [-0.32, 0.32]) b.block({ cx: x, cy: -0.92, cz: 0.02, sx: 0.06, sy: 0.6, sz: 0.06, chamfer: 0.01, jitter: 0, color: P.timber, rand }); b.block({ cx: 0, cy: -0.92, cz: -0.32, sx: 0.06, sy: 1.2, sz: 0.06, chamfer: 0.01, jitter: 0, color: P.timberDark, rand }); b.block({ cx: 0, cy: -0.5, cz: 0.05, sx: 0.98, sy: 0.055, sz: 0.12, chamfer: 0.01, jitter: 0, color: P.timber, rand }); }), kit.matte(), root);
  return (t) => { root.rotation.y = 0.4 * Math.sin(t * 0.3); };
}

const sum = () => canvasOf(640, 400, (g, w, h) => {
  g.fillStyle = '#26352e'; g.fillRect(0, 0, w, h);
  const rand = seededRandom(77);
  for (let i = 0; i < 60; i += 1) { g.fillStyle = `rgba(220,230,220,${0.015 + rand() * 0.03})`; g.beginPath(); g.ellipse(rand() * w, rand() * h, 40 + rand() * 90, 8 + rand() * 24, -0.3, 0, 7); g.fill(); }
  const chalk = (path, width = 7, color = '#eef0e6') => { g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; for (const k of [0, 1]) { g.globalAlpha = k ? 0.35 : 0.9; g.beginPath(); for (const line of path) line.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + k * 2, y + k * 2)); g.stroke(); } g.globalAlpha = 1; };
  // a sword, a book, a shield
  chalk([[[78, 268], [78, 108], [90, 84], [102, 108], [102, 268]], [[54, 268], [126, 268]], [[90, 268], [90, 316]], [[82, 322], [98, 322]]]);
  chalk([[[150, 184], [184, 218]], [[184, 184], [150, 218]]], 9, '#f2c879');
  chalk([[[214, 132], [270, 148], [326, 132], [326, 262], [270, 278], [214, 262], [214, 132]], [[270, 148], [270, 278]], [[228, 168], [256, 175]], [[228, 196], [256, 203]], [[284, 175], [312, 168]], [[284, 203], [312, 196]]]);
  chalk([[[352, 201], [388, 201]], [[370, 183], [370, 219]]], 9, '#f2c879');
  chalk([[[412, 130], [496, 130], [496, 206], [454, 284], [412, 206], [412, 130]], [[454, 130], [454, 284]], [[412, 186], [496, 186]]]);
  chalk([[[518, 190], [552, 190]], [[518, 214], [552, 214]]], 9, '#f2c879');
  chalk([[[576, 164], [580, 142], [600, 134], [620, 146], [620, 166], [600, 186], [600, 214]], [[600, 240], [600, 243]]], 11, '#f7e9b0');
  g.fillStyle = 'rgba(238,240,230,0.85)'; g.font = "italic 25px Georgia, serif"; g.fillText('show your working', 218, 356); g.fillText('(see over)', 498, 356);
  g.font = "italic 20px Georgia, serif"; g.globalAlpha = 0.5; g.fillText('= 4', 60, 46); g.fillText('= a mess', 150, 46); g.globalAlpha = 1; chalk([[[54, 40], [98, 38]], [[146, 40], [236, 37]]], 3);
});

function chalkboard(kit, root) {
  const board = new THREE.Group(); board.rotation.x = -0.1; board.position.y = 0.12; root.add(board);
  mesh(kit.facet('board-frame', (b, rand) => { for (const [x, y, w, h] of [[0, 0.4, 1.36, 0.075], [0, -0.475, 1.36, 0.075], [-0.645, -0.42, 0.075, 0.84], [0.645, -0.42, 0.075, 0.84]]) b.block({ cx: x, cy: y, cz: 0, sx: w, sy: h, sz: 0.07, chamfer: 0.012, jitter: 0, color: P.timber, rand }); b.block({ cx: 0, cy: -0.42, cz: -0.02, sx: 1.26, sy: 0.84, sz: 0.02, chamfer: 0.004, jitter: 0, color: P.timberDark, rand }); b.block({ cx: 0, cy: -0.5, cz: 0.07, sx: 1.0, sy: 0.025, sz: 0.09, chamfer: 0.006, jitter: 0, color: P.timber, rand }); b.block({ cx: 0.22, cy: -0.475, cz: 0.08, sx: 0.09, sy: 0.024, sz: 0.024, chamfer: 0.006, jitter: 0, color: 0xf3f1e6, rand }); b.block({ cx: -0.2, cy: -0.475, cz: 0.075, sx: 0.15, sy: 0.045, sz: 0.06, chamfer: 0.01, jitter: 0, color: 0x8a6f52, rand }); }), kit.matte(), board);
  mesh(kit.geometry('slate', () => new THREE.PlaneGeometry(1.24, 0.8)), kit.picture('sum', sum, { roughness: 0.96 }), board, [0, 0, 0.012]);
  mesh(kit.facet('board-legs', (b, rand) => { for (const x of [-0.56, 0.56]) { b.block({ cx: x, cy: -0.92, cz: 0.05, sx: 0.06, sy: 0.6, sz: 0.06, chamfer: 0.01, jitter: 0, color: P.timber, rand }); b.block({ cx: x, cy: -0.92, cz: -0.3, sx: 0.06, sy: 1.05, sz: 0.06, chamfer: 0.01, jitter: 0, color: P.timberDark, rand }); } }), kit.matte(), root);
  return (t) => { root.rotation.y = 0.35 * Math.sin(t * 0.3 + 1); };
}

/** A pillow's shape: plump in the middle, pinched at its corners. `full`: 1 stuffed, 0 a case with nothing in it. */
export function pillowGeometry(full = 1, w = 0.62, d = 0.42) {
  const g = new THREE.BoxGeometry(1, 1, 1, 14, 2, 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 1) {
    const [u, v] = [p.getX(i) * 2, p.getZ(i) * 2], side = Math.sign(p.getY(i)), plump = (1 - u ** 4) * (1 - v ** 4), ears = 1 + 0.09 * (Math.abs(u * v)) ** 3 - 0.05 * (1 - Math.abs(u * v));
    p.setXYZ(i, u * w / 2 * ears, side * (0.012 + 0.1 * full * Math.max(0, plump) ** 0.6) + (1 - full) * 0.02 * Math.sin(u * 5 + v * 3), v * d / 2 * ears);
    uv.setXY(i, u * 0.5 + 0.5, v * 0.5 + 0.5);
  }
  g.computeVertexNormals();
  return g;
}
export const pillowTexture = () => canvasOf(256, 176, (g, w, h) => { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#7f94ad'; for (let x = 12; x < w; x += 26) { g.fillRect(x, 0, 5, h); g.fillRect(x + 8, 0, 1.5, h); } g.strokeStyle = 'rgba(120,96,62,0.5)'; g.lineWidth = 3; g.setLineDash([7, 5]); g.strokeRect(9, 9, w - 18, h - 18); });
function pillow(kit, root) {
  const m = mesh(kit.geometry('pillow', () => pillowGeometry(1)), kit.picture('ticking', pillowTexture, { roughness: 0.95 }), root, [0, -0.72, 0]);
  m.rotation.set(0, 0.5, 0);
  // (it breathes: it looks as if it has been waiting for him)
  return (t) => { m.scale.y = 1 + 0.06 * Math.sin(t * 1.5); };
}

const FORMS = { candle, scales, painting, chalkboard, pillow };
// how high each stands off the ground at its middle; the keepsakes stand on their own feet
const STANDS = { book: 0.98, shield: 0.98, candle: 1.08, scales: 0.74, painting: 0.94, chalkboard: 0.94, pillow: 0.84 };

/** One find, to be put at its place: { group, update(t), top, dispose() }. */
export function makeFind(kit, what) {
  const found = edgeFind(what), group = new THREE.Group(), body = new THREE.Group();
  group.name = `find-${what}`;
  group.add(body);
  body.position.y = STANDS[found.form];
  let settle, shield = null;
  if (found.form === 'book') settle = book(kit, what, body);
  else if (found.form === 'shield') { shield = new ShieldBody(what, body); shield.group.scale.setScalar(what === 'pavise' ? 0.62 : 0.8); settle = (t) => { body.rotation.y = t * 0.55; body.position.y = STANDS.shield + 0.05 * Math.sin(t * 2); }; }
  else settle = FORMS[found.form](kit, body);
  // a low stone under what floats, with a ring of its own colour let into it
  if (['book', 'shield', 'candle'].includes(found.form)) {
    mesh(kit.facet('plinth', (b, rand) => { b.prism({ cx: 0, cy: 0, cz: 0, radiusBottom: 0.42, radiusTop: 0.36, height: 0.12, sides: 8, color: P.stoneDark, rand }); b.prism({ cx: 0, cy: 0.12, cz: 0, radiusBottom: 0.3, radiusTop: 0.28, height: 0.04, sides: 8, color: P.stone, rand }); }), kit.matte(), group).castShadow = false;
    const ring = mesh(kit.geometry('ring', () => new THREE.TorusGeometry(0.2, 0.018, 5, 24).rotateX(Math.PI / 2)), kit.picture(`ring:${what}`, () => null, { color: FIND_TINTS[what], emissive: new THREE.Color(FIND_TINTS[what]), emissiveIntensity: 0.7, map: null }), group, [0, 0.165, 0]);
    ring.castShadow = false;
  }
  return { group, what, top: { book: 1.45, shield: 1.6, candle: 1.62, scales: 1.55, painting: 1.85, chalkboard: 1.62, pillow: 0.55 }[found.form], update: settle,
    unstoppable: what === 'vortex',
    legged: ['scales', 'painting', 'chalkboard'].includes(found.form),
    /** Whoever is reading it is `way` off (a yaw): a book keeps its cover to them, since the title is the best part. */
    face: found.form === 'book' ? (way, dt) => { const off = way - body.rotation.y; body.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 4); } : null, dispose() { shield?.dispose(); } };
}
