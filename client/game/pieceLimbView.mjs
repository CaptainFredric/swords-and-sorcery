// The limbs of a Disasterpiece (shared/src/pieceLimbs.mjs) as they are thrown: his body in each blow, the streak the fist
// or the boot leaves in the air, and what comes off whoever it meets. disasterpieceView.mjs has the rest of him.
import * as THREE from 'three';
import { LIMBS } from '../../shared/src/pieceLimbs.mjs';
import { POSES, between, flip, hand, pose, snap } from './disasterpieceFilm.mjs';
import { ELEMENT_LOOKS } from './elementKit.mjs';
import { LAID_OVER } from '../worlds/fireKit.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const GUARDED = hand([-0.24, 0.08, -0.34], [0.3, 0.9, -0.25], [0.6, 0, 0.9]), LOOSE = hand([-0.56, -0.02, 0.02], [-0.3, 0.55, -0.5], [0.6, 0.5, 0.6]);

// from: how he winds up for it; to: with it landing; spin: how far round he goes for it (turns; + to his left)
const BLOWS = Object.freeze({
  // the right fist, straight through
  flamePunch: { from: pose(GUARDED, hand([0.44, -0.08, 0.16], [-0.1, 0.35, -1], [-0.8, 0.5, 0]), { twist: -0.55, crouch: 0.28, lean: 0.1, look: 0.2 }),
    to: pose(hand([-0.34, -0.14, -0.02], [0.2, 0.6, -0.8], [0.8, 0.3, 0.3]), hand([0.27, 0.3, -0.7], [-0.02, 0.12, -1], [-0.3, 1, 0]), { twist: 0.5, tilt: -0.1, crouch: 0.24, lean: 0.3, nod: 0.05 }) },
  // the left, from by his knee and up past his chin
  coldRise: { from: pose(hand([-0.3, -0.52, -0.02], [0.05, -0.6, -0.8], [0.7, 0.3, 0.6]), flip(GUARDED), { twist: 0.5, tilt: -0.24, crouch: 0.66, lean: 0.34, nod: -0.1 }),
    to: pose(hand([-0.1, 0.5, -0.42], [0.05, 1, -0.15], [0.1, 0.15, 1]), hand([0.36, -0.2, 0.06], [-0.2, 0.4, -0.9], [-0.8, 0.4, 0.2]), { twist: -0.5, tilt: 0.12, crouch: 0.02, lean: -0.26, nod: -0.3 }), rise: 0.2 },
  // the right boot, all the way round, and he leans away from it
  galeRound: { from: pose(GUARDED, null, { crouch: 0.3, lean: 0.24, legs: [0, -0.1, 0, 1.0, -1.8, -0.2] }), to: pose(LOOSE, null, { lean: -0.42, tilt: -0.42, nod: 0.12, crouch: 0.08, legs: [-0.12, -0.12, 0.1, 1.5, -0.06, -0.35] }), spin: 1, clip: 'Idle', rise: 0.12 },
  // and the left, the other way, quicker
  boltRound: { from: pose(GUARDED, null, { lean: 0.3, legs: [1.1, -1.9, -0.2, 0.5, -0.9, 0] }), to: pose(LOOSE, null, { lean: -0.4, tilt: 0.42, nod: 0.12, legs: [1.55, -0.04, -0.35, 0.3, -1.2, -0.2] }), spin: -1, clip: 'Air', rise: 0.3 },
  // the same boot, out ahead of him, and all of him behind it
  boltDash: { from: pose(GUARDED, null, { lean: 0.2, legs: [1.3, -1.9, -0.1, 0.4, -1.1, 0] }), to: pose(hand([-0.5, -0.12, 0.2], [-0.35, 0.2, 0.7], [0.6, 0.6, 0.3]), hand([0.3, -0.02, -0.28], [-0.3, 0.9, -0.2], [-0.6, 0, 0.9]), { lean: -0.72, twist: -0.3, nod: 0.45, legs: [1.72, -0.03, -0.3, 0.85, -2.0, -0.2] }), clip: 'Air', rise: 0.34 },
  // his right shoulder, and the whole of the plate behind it
  barge: { from: pose(POSES.chest.L, POSES.chest.R, { crouch: 0.5, lean: 0.2, twist: 0.1, nod: 0.2 }), to: pose(POSES.chest.L, hand([0.12, 0.0, -0.3], [-0.8, 0.5, -0.1], [0, 0.1, 1]), { twist: 1.0, look: 0.1, lean: 0.72, tilt: -0.12, crouch: 0.22, nod: -0.05, legs: [-0.62, -0.12, 0.35, 0.8, -0.75, 0] }), clip: 'Idle' },
});
/** What his body is doing `since` a blow was begun: { body, only, up, spin, clip, time }, or null when it is his own again. was: what the one before left him in ({ body, only }). */
export function limbShown(id, since, was = null) {
  const blow = BLOWS[id], rule = LIMBS.moves[id]; if (!blow || since < 0) return null;
  const s = rule.startup, over = since - s, hold = 0.1, only = over < 0 ? Math.max(smooth(since / (s * 0.4)), was?.only ?? 0) : 1 - smooth((over - hold) / (rule.recovery * 0.95));
  if (only <= 0.001 && over > 0) return null;
  const wound = smooth(since / (s * 0.45)), start = was?.body ? between(was.body, blow.from, wound) : blow.from;
  const go = smooth((since / s - 0.4) / 0.6), body = over < 0 ? between(start, blow.to, go) : between(blow.to, blow.from, 0.35 * smooth((over - hold) / rule.recovery));
  // (round with it, and a little past, and square again)
  const round = blow.spin ? 2 * Math.PI * blow.spin * smooth(Math.min(1, since / s) * 0.94 + 0.06 * clamp01(over / 0.1)) : 0;
  return { body, only, up: (blow.rise ?? 0) * Math.sin(Math.PI * clamp01(since / (s + rule.recovery * 0.7))), spin: round, move: id, ...(blow.clip ? { clip: blow.clip, time: blow.clip === 'Air' ? 0.3 : 0.4 } : {}) };
}

// --- the streak -------------------------------------------------------------------------------------------------------
const ENDS = Object.freeze({ 'arm.R': ['forearm.R', 'hand.R'], 'arm.L': ['forearm.L', 'hand.L'], 'leg.L': ['shin.L', 'foot.L'], 'leg.R': ['shin.R', 'foot.R'], chest: ['chest', 'upper_arm.R'] });
const KEPT = 56, LASTS = 0.26, STEPS = 4, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function swept(p, q, middle, t) {
  const a = Math.atan2(p.x - middle.x, p.z - middle.z), r = Math.hypot(p.x - middle.x, p.z - middle.z), far = Math.hypot(q.x - middle.x, q.z - middle.z); let turn = Math.atan2(q.x - middle.x, q.z - middle.z) - a; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
  const at = a + turn * t, reach = r + (far - r) * t; return new THREE.Vector3(middle.x + Math.sin(at) * reach, p.y + (q.y - p.y) * t, middle.z + Math.cos(at) * reach);
}
export class LimbTrail {
  constructor(instance, parent) {
    const bone = (name) => instance.root.getObjectByName(name) ?? instance.root.getObjectByName(name.replace('.', ''));
    this.root = instance.root; this.ends = Object.fromEntries(Object.entries(ENDS).map(([part, names]) => [part, names.map(bone)]));
    this.geometry = new THREE.BufferGeometry(); this.at = new THREE.BufferAttribute(new Float32Array(KEPT * 6), 3).setUsage(THREE.DynamicDrawUsage); this.form = new THREE.BufferAttribute(new Float32Array(KEPT * 4), 2).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.at); this.geometry.setAttribute('form', this.form);
    this.geometry.setIndex(Array.from({ length: KEPT - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    this.material = new THREE.ShaderMaterial({ ...LAID_OVER, side: THREE.DoubleSide, uniforms: { body: { value: new THREE.Color() }, light: { value: new THREE.Color() } },
      vertexShader: 'attribute vec2 form; varying vec2 vF; void main(){ vF=form; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      // (form.x: across it, 0 at the elbow or the knee, 1 at the fist or the boot; form.y: how fresh it is)
      fragmentShader: 'varying vec2 vF; uniform vec3 body, light; void main(){ float k=vF.y*vF.y, edge=smoothstep(0.,1.,vF.x); float a=k*(.16+.84*edge*edge)*.8; if(a<.01) discard; vec3 c=mix(body,light,smoothstep(.72,1.,vF.x)*k); gl_FragColor=vec4(c*a,a*.4); }' });
    this.mesh = new THREE.Mesh(this.geometry, this.material); this.mesh.name = 'LimbTrail'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; parent.add(this.mesh); this.held = []; this.of = null;
  }
  /** move: the blow he is in (its id), or null; since: how long he has been; now: seconds. */
  set(move, since, now) {
    const rule = move ? LIMBS.moves[move] : null, on = rule && since > rule.startup * 0.42 && since < rule.startup + 0.1;
    if (on && this.of !== move) { this.held = []; const look = ELEMENT_LOOKS[rule.element]; this.material.uniforms.body.value.setHex(look.body); this.material.uniforms.light.value.setHex(look.light); this.of = move; }
    if (!on) this.of = null;
    if (on) {
      const [root, end] = this.ends[rule.limb]; root?.getWorldPosition(_a); end?.getWorldPosition(_b);
      if (root && end) {
        const out = _b.clone().sub(_a), one = { a: _a.clone().lerp(_b, 0.2), b: _b.clone().addScaledVector(out, rule.all ? 0.85 : 0.4), at: now }, last = this.held[0];
        // (round with him, not across: what is between two moments of it lies on the way his boot really went)
        if (last && rule.all) { this.root.getWorldPosition(_c); for (let i = 1; i < STEPS; i += 1) this.held.unshift({ a: swept(last.a, one.a, _c, i / STEPS), b: swept(last.b, one.b, _c, i / STEPS), at: last.at + (now - last.at) * i / STEPS }); }
        this.held.unshift(one); if (this.held.length > KEPT) this.held.length = KEPT;
      }
    }
    this.held = this.held.filter((h) => now - h.at < LASTS);
    const n = this.held.length; this.mesh.visible = n > 1; if (n < 2) return;
    this.held.forEach((h, i) => { this.at.setXYZ(i * 2, h.a.x, h.a.y, h.a.z); this.at.setXYZ(i * 2 + 1, h.b.x, h.b.y, h.b.z); const fresh = 1 - (now - h.at) / LASTS; this.form.setXY(i * 2, 0, fresh); this.form.setXY(i * 2 + 1, 1, fresh); });
    this.at.needsUpdate = true; this.form.needsUpdate = true; this.geometry.setDrawRange(0, (n - 1) * 6);
  }
  /** Where the fist, the boot or the shoulder of that blow is now. */
  endOf(move, into) { return this.ends[LIMBS.moves[move]?.limb]?.[1]?.getWorldPosition(into) ?? null; }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
