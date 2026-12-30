import { CANNONIZE, cannonShare } from '../../shared/src/cannonize.mjs';
import * as THREE from 'three';

// The spell a knight carries, small, over his open palm in place of the plain crystal (SorceryVolume.mjs): each a shape
// and a colour of its own, so it is told at a glance. Whose hand shows it: his own to himself always; to everybody
// else only once he has cast it in this life (player.spellSeen), and until then they see the plain crystal.
const lathe = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 6);
const flame = () => lathe([[0, -0.075], [0.052, -0.03], [0.046, 0.02], [0.02, 0.075], [0, 0.135]]);
const merged = (parts) => { // (positions and normals only: small enough to do here)
  const at = [], up = [];
  for (const part of parts) {
    const g = part.index ? part.toNonIndexed() : part; at.push(...g.attributes.position.array); up.push(...g.attributes.normal.array);
    if (g !== part) g.dispose(); part.dispose();
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); whole.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
  return whole;
};
const ring = (radius, thick, x, z) => new THREE.TorusGeometry(radius, thick, 4, 14).rotateX(x).rotateZ(z);
const spike = (length, x, z, y = 0) => new THREE.OctahedronGeometry(1, 0).scale(0.02, length, 0.018).translate(0, length * 0.55, 0).rotateX(x).rotateZ(z).translate(0, y, 0);
const crown = () => merged([ring(0.07, 0.013, Math.PI / 2, 0).translate(0, -0.045, 0), ...Array.from({ length: 5 }, (_, i) => {
  const a = i / 5 * Math.PI * 2; return new THREE.ConeGeometry(0.036, 0.12, 4).translate(Math.cos(a) * 0.07, 0.012, Math.sin(a) * 0.07);
})]);
function bolt() {
  const s = new THREE.Shape([[0.012, 0.13], [-0.05, 0.005], [-0.008, 0.005], [-0.028, -0.105], [0.05, 0.035], [0.008, 0.035], [0.045, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)));
  const blade = () => new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }).translate(0, 0, -0.01);
  return merged([blade(), blade().rotateY(Math.PI / 2)]); // (two crossed: a bolt from every side)
}

// body: what is seen first (a little sheer); heart: what burns within or beside it. spin: turns a second.
const LOOKS = Object.freeze({
  fireball: { color: 0xff6a1e, glow: 0xff4a08, heart: 0xffd766, spin: 0.25, body: flame, core: () => flame().scale(0.5, 0.55, 0.5).translate(0, -0.02, 0) },
  coreflagration: { color: 0xc4261a, glow: 0xa81408, heart: 0xffb648, spin: 0.35, body: () => merged([ring(0.088, 0.009, 1.2, 0.35), ring(0.088, 0.009, 1.9, -0.5)]), core: () => new THREE.IcosahedronGeometry(0.052, 0) },
  frostfire: { color: 0xdaf3ff, glow: 0x6cbcf0, heart: 0xff7a2a, spin: 0.12, body: () => merged([spike(0.085, 0, 0.75, -0.03), spike(0.085, 0, -0.75, -0.03), spike(0.075, 0.8, 0, -0.03), spike(0.075, -0.8, 0, -0.03)]), core: () => flame().scale(0.6, 0.8, 0.6) },
  gale: { color: 0xe6f2e6, glow: 0x86a894, heart: 0xffffff, spin: 0.9, body: () => merged([ring(0.085, 0.008, 1.35, 0.2).translate(0, 0.055, 0), ring(0.06, 0.008, 1.5, -0.2), ring(0.034, 0.008, 1.4, 0.15).translate(0, -0.05, 0)]), core: null },
  steel: { color: 0xaebccb, glow: 0x46586c, heart: 0xeef6ff, spin: 0.14, body: () => new THREE.CylinderGeometry(0.078, 0.078, 0.026, 6).rotateX(Math.PI / 2), core: () => new THREE.CylinderGeometry(0.034, 0.034, 0.04, 6).rotateX(Math.PI / 2) },
  line_of_conduct: { color: 0xffe14a, glow: 0xe8b400, heart: 0xffffff, spin: 0.2, body: bolt, core: null },
  more_prowess: { color: 0xffbe3c, glow: 0xc87800, heart: 0xfff0b0, spin: 0.22, body: crown, core: () => new THREE.OctahedronGeometry(0.03, 0).translate(0, 0.01, 0) },
  let_life_loose: { color: 0xe02a24, glow: 0xa80c10, heart: 0xff9a8a, spin: 0.1, body: () => lathe([[0, -0.08], [0.044, -0.062], [0.06, -0.022], [0.04, 0.03], [0.012, 0.085], [0, 0.12]]), core: () => new THREE.OctahedronGeometry(0.02, 0).translate(0.02, -0.03, 0.03) },
  endhance: { color: 0xb58cff, glow: 0x5c22c8, heart: 0xf0e4ff, spin: 0.16, body: () => merged([new THREE.BoxGeometry(0.02, 0.125, 0.008).translate(0, -0.03, 0), new THREE.BoxGeometry(0.075, 0.014, 0.016).translate(0, 0.036, 0), new THREE.BoxGeometry(0.014, 0.05, 0.014).translate(0, 0.066, 0)]), core: () => ring(0.05, 0.006, Math.PI / 2, 0).translate(0, -0.075, 0) },
  // (solid iron, and as big as the Prowess there is to make it of: spellSize)
  cannonize: { solid: true, color: 0x57504c, glow: 0x1c1006, heart: 0xffd27a, spin: 0.2, body: () => new THREE.IcosahedronGeometry(0.062, 1), core: () => ring(0.056, 0.007, Math.PI / 2, 0).translate(0, 0.098, 0) },
});
const UP = new THREE.Vector3(0, 1, 0), _at = new THREE.Vector3(), _size = new THREE.Vector3(), _turn = new THREE.Quaternion(), _spin = new THREE.Quaternion();
const shapes = new Map(); // (shared by every hand, and kept)
const shape = (spell, part) => { const key = `${spell} ${part}`; if (!shapes.has(key)) shapes.set(key, LOOKS[spell][part]?.() ?? null); return shapes.get(key); };

export const handSpellLook = (spell) => (Object.hasOwn(LOOKS, spell ?? '') ? LOOKS[spell] : null);
/** What a hand seen by `viewerId` holds: the spell, or null for the plain crystal. */
export const spellInHand = (player, own) => (own || player?.spellSeen === player?.spell ? player?.spell ?? null : null);

/** How big it is drawn there: a Cannonize by the Prowess it would be made of. */
export const spellSize = (player) => (player?.spell !== 'cannonize' ? 1 : (player.prowess ?? 0) < CANNONIZE.least ? 0.6 : 0.8 + 0.7 * cannonShare(player.prowess));

/** The spell over a palm: { set(spell), update(time, size), shown }. `material`: the crystal's own, tinted by set(). */
export function createHandSpell(root, material) {
  const plain = { color: material.color.getHex(), glow: material.emissive.getHex() };
  const heart = material.clone(); heart.opacity = 1; heart.emissiveIntensity = 1.1;
  const group = new THREE.Group(), body = new THREE.Mesh(undefined, material), core = new THREE.Mesh(undefined, heart);
  group.name = 'HandSpell'; group.visible = false; core.renderOrder = -1; group.add(core, body); root.add(group);
  let spell = null;
  return {
    get shown() { return spell !== null; },
    /** Whether it is a solid thing, not light: nothing of the crystal's shows about it. */
    get solid() { return Boolean(spell && LOOKS[spell].solid); },
    set(next) {
      const look = handSpellLook(next), id = look ? next : null;
      if (id === spell) return;
      spell = id; group.visible = Boolean(look);
      material.color.setHex(look?.color ?? plain.color); material.emissive.setHex(look?.glow ?? plain.glow);
      if (!look) return;
      body.geometry = shape(id, 'body');
      const inner = shape(id, 'core'); core.visible = Boolean(inner); if (inner) core.geometry = inner;
      heart.color.setHex(look.heart); heart.emissive.setHex(look.heart);
    },
    update(time, size = 1) {
      if (!spell) return;
      // (upright, however the hand is turned: a flame stands)
      root.matrixWorld.decompose(_at, _turn, _size);
      group.quaternion.copy(_turn.invert()).multiply(_spin.setFromAxisAngle(UP, time * LOOKS[spell].spin * Math.PI * 2)); group.scale.setScalar(Math.max(0.001, size));
    },
    dispose() { heart.dispose(); },
  };
}
