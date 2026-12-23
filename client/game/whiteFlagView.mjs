import * as THREE from 'three';
import { WHITE_FLAG } from '../../shared/src/whiteFlag.mjs';
import { swordFrom } from './thrownSwordView.mjs';

// The white-flag defeat as it is seen (the rules: shared/src/whiteFlag.mjs): the sword let go of, which then lies where
// it fell and has nothing more to do with him; the flag, got out from behind him and carried where the sword was; and
// the waving. His cuts with it are his own sword cuts (spellbladeAnimationPlan.mjs). Only what is drawn.

const DEG = Math.PI / 180, clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/**
 * A white flag on a stick, held in a knight's sword hand (along the blade's line from the grip). update(time) lets it
 * wave. Remove it with dispose().
 */
export function whiteFlag(instance, { aim, size = 1 }) {
  const socket = instance.animator.bone('socket_sword');
  const flag = new THREE.Group();
  flag.name = 'SurrenderFlag';
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.15 * size, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }));
  stick.position.y = 0.575 * size - 0.125;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.62 * size, 0.42 * size, 12, 6), new THREE.MeshStandardMaterial({ color: 0xf4f1e8, emissive: 0x9a978f, emissiveIntensity: 0.55, roughness: 0.95, side: THREE.DoubleSide }));
  cloth.geometry.translate(0.31 * size, 0, 0);
  cloth.position.set(0.012, 1.15 * size - 0.125 - 0.225 * size, 0);
  cloth.castShadow = stick.castShadow = true;
  const rest = Float32Array.from(cloth.geometry.attributes.position.array);
  flag.add(stick, cloth);
  // the stick lies along the blade's line in the socket's frame
  flag.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...aim).normalize());
  socket.add(flag);
  return {
    group: flag,
    update(time) {
      const position = cloth.geometry.attributes.position;
      for (let i = 0; i < position.count; i += 1) {
        const x = rest[i * 3] / size;
        const y = rest[i * 3 + 1] / size;
        position.setZ(i, Math.sin(time * 9 - x * 9 + y * 2) * 0.07 * size * (x / 0.62));
        position.setY(i, (y - (x / 0.62) * 0.05) * size);
      }
      position.needsUpdate = true;
      cloth.geometry.computeVertexNormals();
    },
    dispose() {
      socket.remove(flag);
      flag.traverse((object) => { object.geometry?.dispose?.(); object.material?.dispose?.(); });
    },
  };
}

// his hands with the flag (root space, from the head: +x his right, +y up, -z ahead): the sword's place, empty; behind
// him, at the belt; and up over his head, going from side to side
const HAND = { drop: [0.46, -0.62, -0.3], belt: [0.26, -0.8, 0.2], high: [0.36, 0.2, -0.2] };
/** The waving, and the getting out of the flag: a gesture (spellbladeGestures.mjs) for { act, t } of whiteFlagAct. */
export function flagGesture({ act, t }, clock, share) {
  if (!(share > 0.001)) return null;
  const F = WHITE_FLAG, s = Math.sin(clock * 8.4), sway = act === 'draw' ? smooth((t - F.out - 0.2) / 0.2) : 1;
  const wave = { at: [HAND.high[0] + 0.13 * s * sway, HAND.high[1] - 0.05 * s * s * sway, HAND.high[2]], aim: [0.12 + 0.72 * s * sway, 1, -0.16], palm: [-1, 0.05, 0] };
  let hand = wave, turns = [
    { bone: 'chest', axis: [0, 0, 1], angle: -5 * DEG * s * sway }, { bone: 'head', axis: [0, 0, 1], angle: 6 * DEG * s * sway },
  ];
  if (act === 'draw') {
    const back = smooth((t - F.drop) / (F.out - F.drop)), up = smooth((t - F.out) / (F.up - F.out - 0.02));
    const at = mix(HAND.drop, HAND.belt, back), aim = mix([0.1, -0.4, -1], [-0.45, -0.75, 0.5], back), palm = mix([-0.5, 0.8, 0], [0, 0.1, -1], back);
    // (up round his side, not through him)
    const lift = up * (1 - up) * 4;
    hand = { at: mix(at, wave.at, up).map((v, i) => v + [0.24, 0, -0.1][i] * lift), aim: mix(aim, wave.aim, up).map((v, i) => v + [0.5, 0, 0][i] * lift), palm: mix(palm, wave.palm, up),
      open: t < F.out - 0.06 };
    turns = [...turns, { bone: 'spine', axis: [0, 1, 0], angle: -16 * DEG * back * (1 - up) }, { bone: 'head', axis: [0, 1, 0], angle: -20 * DEG * back * (1 - up) }];
  }
  return { turns, weight: share, hands: [{ side: 'R', ...hand }] };
}

const _a = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
// how the sword comes down: this long, end over end this far, and what it does when it gets there
const FALL = Object.freeze({ sec: 0.42, hop: 0.1, settle: 0.34, thick: 0.05 });

/** One knight's surrender: his flag, and the sword he let go. */
export class WhiteFlagView {
  constructor(scene) { this.scene = scene; this.flag = null; this.sword = null; this.share = 0; this.clock = null; }

  /** doing: whiteFlagAct's answer; ground: how high the floor under him is. The gesture for his hands, or null. */
  update(instance, doing, age, now, ground) {
    const hold = instance?.animator?.swordHold;
    if (!hold?.ready) return null;
    const dt = this.clock === null ? 0 : Math.max(0, Math.min(0.1, now - this.clock));
    this.clock = now;
    if (this.instance !== instance) { this.dispose(); this.instance = instance; }
    if (age >= WHITE_FLAG.drop && !this.sword) this.#letGo(hold, age);
    if (this.sword) this.#fall(age - WHITE_FLAG.drop, ground);
    this.flag ??= whiteFlag(instance, { aim: hold.aim.toArray(), size: 1.3 });
    const shown = smooth((age - WHITE_FLAG.out + 0.06) / 0.16);
    this.flag.group.visible = shown > 0.01;
    this.flag.group.scale.setScalar(Math.max(0.01, shown));
    this.flag.update(now);
    const waving = doing.act === 'draw' || doing.act === 'wave' ? 1 : 0;
    this.share = doing.act === 'draw' ? smooth(age / WHITE_FLAG.drop) : this.share + (waving - this.share) * (1 - Math.exp(-dt * (waving ? 13 : 26)));
    return flagGesture(doing, now, this.share);
  }

  // out of his hand, from just where he had it
  #letGo(hold, age) {
    const made = swordFrom(hold.root);
    if (!made) return;
    hold.away(false);
    hold.bone.updateWorldMatrix(true, false);
    hold.bone.matrixWorld.decompose(_p, _q, _s);
    const group = new THREE.Group();
    group.name = 'DroppedSword';
    for (const { geometry, material } of made.parts) { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; group.add(mesh); }
    const aim = hold.aim.clone().applyQuaternion(_q).normalize(), wide = hold.wide.clone().applyQuaternion(_q).normalize();
    // (its own frame, as thrownSwordView has it: the point at the origin, the hilt behind it along z)
    const frame = (point, across) => { _a.copy(point).negate(); _w.copy(across).addScaledVector(_a, -across.dot(_a)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_w, _c.crossVectors(_a, _w), _a)); };
    const flat = aim.clone().setY(0);
    if (flat.lengthSq() < 0.04) flat.set(0, 0, -1).applyQuaternion(hold.root.getWorldQuaternion(_q));
    flat.normalize();
    this.sword = { group, parts: made.parts, since: age, from: { middle: _p.clone().addScaledVector(aim, made.reach / 2), turn: frame(aim, wide) },
      to: frame(flat, new THREE.Vector3(-flat.z, 0, flat.x)), way: flat, half: made.reach / 2 };
    this.scene.add(group);
  }

  #fall(t, ground) {
    const { group, from, to, way, half } = this.sword, down = clamp01(t / FALL.sec), rest = ground + FALL.thick;
    group.quaternion.slerpQuaternions(from.turn, to, smooth(down * 1.15));
    // (its middle falls; it lands a little ahead of where it was held, and gives one hop)
    const after = clamp01((t - FALL.sec) / FALL.settle), hop = after > 0 && after < 1 ? 4 * after * (1 - after) * FALL.hop : 0;
    _p.copy(from.middle).addScaledVector(way, 0.22 * down);
    _p.y = Math.max(rest, from.middle.y + (rest - from.middle.y) * down * down) + hop;
    if (hop) group.quaternion.multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), hop * 0.9));
    group.position.copy(_p).addScaledVector(_a.set(0, 0, 1).applyQuaternion(group.quaternion), -half);
  }

  dispose() {
    this.flag?.dispose(); this.flag = null;
    if (this.sword) { this.scene.remove(this.sword.group); for (const { geometry } of this.sword.parts) geometry.dispose(); this.sword = null; }
    this.share = 0; this.instance = null;
  }
}
