// What a great Sunder does to the sword that does it (shared/src/greatSunder.mjs). It goes into the ground, and cracks
// run all the way up it, lit from inside: it looks as though it will not last the blow. It comes down, and it is only the
// steel that breaks: that flies off it, and what was under it is black glass with a violet light in its veins. For as long
// as his Sunder lasts, that is his sword. Then it cracks in its turn, comes away, and the sword he knows is there.
//
// How it stands at any moment is `bladeState` (pure); the look of it is in the sword's own material (sunderHeft.mjs
// heavySteel takes the uniforms); what breaks off it is BladeShards. Looks only.
import * as THREE from 'three';
import { GREAT_SUNDER } from '../../shared/src/greatSunder.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const OBSIDIAN = Object.freeze({ vein: 0x9a4dff, runs: 0.34, warns: 1.4, glass: 0x0d0a14, steel: 0xb4b8c0, pieces: 30, gravity: 9.5, life: 1.15 });

/**
 * The great blade `since` seconds after he began, `left` seconds before his Sunder ends:
 * { glass (whether the steel is off it), crack (0..1: how far up it the cracks have run), glow (0..1: the light in them) }.
 */
export function bladeState(since, left = Infinity) {
  const { plantSec, turnSec, blowSec } = GREAT_SUNDER, none = { glass: false, crack: 0, glow: 0 };
  if (!(since >= plantSec) || !(left > 0)) return none;
  if (since >= blowSec) { const crack = smooth(1 - left / OBSIDIAN.warns); return { glass: true, crack, glow: crack }; }
  // (all the way up it at once; bright as it is struck, then brighter and brighter up to the blow)
  const going = smooth((since - turnSec) / (blowSec - turnSec)), struck = Math.exp(-(since - plantSec) * 3.2);
  return { glass: false, crack: smooth((since - plantSec) / OBSIDIAN.runs), glow: Math.min(1, 0.62 + 0.5 * struck + 0.38 * going) };
}

let flake = null;
// a flake of it: flat, broken along one side, a hand's breadth across at size 1
function flakeGeometry() {
  if (flake) return flake;
  const rim = [[-0.5, -0.42], [0.12, -0.55], [0.52, -0.1], [0.3, 0.5], [-0.22, 0.36]], at = [];
  const put = (...ps) => { for (const p of ps) at.push(...p); }, top = rim.map(([x, y]) => [x, y, 0.07]), low = rim.map(([x, y]) => [x * 1.08, y * 1.08, -0.07]);
  rim.forEach((_, i) => { const j = (i + 1) % rim.length; put([0, 0, 0.1], top[i], top[j]); put([0, 0, -0.1], low[j], low[i]); put(top[i], low[i], low[j]); put(top[i], low[j], top[j]); });
  flake = new THREE.BufferGeometry(); flake.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); flake.computeVertexNormals();
  return flake;
}
const coats = {};
const coat = (glass) => (coats[glass] ??= glass
  ? new THREE.MeshStandardMaterial({ color: OBSIDIAN.glass, emissive: OBSIDIAN.vein, emissiveIntensity: 0.025, roughness: 0.2, metalness: 0.1, flatShading: true })
  : new THREE.MeshStandardMaterial({ color: OBSIDIAN.steel, roughness: 0.42, metalness: 0.35, flatShading: true }));

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
/** What has broken off one sword, falling. bone: the sword's own (looseSword.mjs). */
export class BladeShards {
  constructor(bone) { this.bone = bone; this.bursts = []; }
  /** All along the blade at once. glass: the black off the steel, or the steel off the black. few: only chips, as it cracks. */
  burst(timeSec, { glass = false, few = false, random = Math.random } = {}) {
    const shape = this.bone?.userData.sword; if (!shape) return null;
    let scene = this.bone, eye = null, seen = true; for (;;) { if (scene.isCamera) eye = scene; seen &&= scene.visible; if (!scene.parent) break; scene = scene.parent; }
    if (!seen || !scene.isScene) return null;
    this.bone.updateWorldMatrix(true, false);
    const aim = _p.fromArray(shape.aim).clone(), wide = new THREE.Vector3().fromArray(shape.wide), across = new THREE.Vector3().crossVectors(aim, wide), world = this.bone.matrixWorld, turned = this.bone.getWorldQuaternion(new THREE.Quaternion());
    const lies = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wide, aim, across.clone().negate())).premultiply(turned), n = few ? 7 : OBSIDIAN.pieces, r = random;
    const ahead = eye ? new THREE.Vector3(0, 0, -1).applyQuaternion(eye.getWorldQuaternion(new THREE.Quaternion())) : null, floorY = eye ? -Infinity : this.floorY?.() ?? -Infinity;
    const mesh = new THREE.InstancedMesh(flakeGeometry(), coat(glass), n), hard = (few ? 0.55 : 1) * (eye ? 0.55 : 1);
    mesh.name = 'what broke off the blade'; mesh.frustumCulled = false; mesh.castShadow = !eye;
    this.bone.parent?.traverse?.((o) => { if (o.isSkinnedMesh || o.isMesh) mesh.layers.mask = o.layers.mask; }); if (eye) mesh.layers.set(1);
    const pieces = Array.from({ length: n }, (_, i) => {
      const side = i % 2 ? 1 : -1, s = shape.book + 0.04 + (shape.reach - shape.book - 0.06) * ((i + 0.2 + 0.6 * r()) / n), w = (r() - 0.5) * 0.07;
      const at = new THREE.Vector3().addScaledVector(aim, s).addScaledVector(wide, w).addScaledVector(across, side * 0.014).applyMatrix4(world);
      const pace = new THREE.Vector3().addScaledVector(across, side * (0.9 + 1.7 * r())).addScaledVector(wide, w * 22 + (r() - 0.5)).addScaledVector(aim, (r() - 0.35) * 1.2).applyQuaternion(turned).multiplyScalar(hard);
      pace.y += (0.8 + 1.6 * r()) * hard; if (ahead) pace.addScaledVector(ahead, 0.7 + 0.5 * r());
      return { at, pace, size: (few ? 0.028 : 0.05 + 0.045 * r()), spin: [(r() - 0.5) * 22, (r() - 0.5) * 16, (r() - 0.5) * 22], life: OBSIDIAN.life * (0.7 + 0.5 * r()) };
    });
    scene.add(mesh);
    const burst = { mesh, pieces, lies, bornAt: timeSec, floorY }; this.bursts.push(burst); this.#draw(burst, 0);
    return burst;
  }
  #draw({ mesh, pieces, lies, floorY }, age) {
    pieces.forEach((p, i) => {
      const t = Math.min(age, p.life), y = p.at.y + p.pace.y * t - 0.5 * OBSIDIAN.gravity * t * t, down = y < floorY + 0.015;
      if (down) p.downAt ??= t;
      const go = p.downAt ?? t, k = 1 - smooth((age - p.life * 0.72) / (p.life * 0.28));
      _q.setFromEuler(_e.set(p.spin[0] * go, p.spin[1] * go, p.spin[2] * go)).multiply(lies);
      mesh.setMatrixAt(i, _m.compose(_p.set(p.at.x + p.pace.x * go, down ? floorY + 0.015 : y, p.at.z + p.pace.z * go), _q, _s.setScalar(Math.max(1e-4, p.size * k))));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(timeSec) {
    for (const burst of this.bursts) { const age = timeSec - burst.bornAt; if (age >= 0 && age <= OBSIDIAN.life * 1.25) this.#draw(burst, age); else this.#drop(burst); }
    this.bursts = this.bursts.filter((b) => b.mesh.parent);
  }
  #drop({ mesh }) { mesh.removeFromParent(); mesh.dispose(); }
  dispose() { for (const burst of this.bursts) this.#drop(burst); this.bursts = []; }
}
/** One of each, never seen, so that the first of a match does not stop to build its shader. */
export function warmBladeShards() {
  const group = new THREE.Group(); for (const glass of [false, true]) group.add(new THREE.InstancedMesh(flakeGeometry(), coat(glass), 1)); return group;
}
