import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { appUrl } from '../appUrl.mjs';
import { DrapedCloth } from './kit/drapedCloth.mjs';
import { RENOWNER_ATTACKS, RENOWNER_BLADE_TIP, RENOWNER_FRONT, RENOWNER_MOUTH, renownerBladeAt, renownerStance } from '../../shared/worlds/renownerGeometry.mjs';

const ASSET = '/client/assets/props/rightful-renowner/Rightful_Renowner_GameReady_PBR.glb?v=2a9e73a7b5991757';
const CYCLE = '01_Knighting_And_Dispense_Cycle';
const IDLE = '02_Idle_Pose';
const OPEN = '06_Dispense_Open_Pose';
const CLOTH = '/client/assets/props/rightful-renowner/renowner-cloth.webp';
const ease = (value) => THREE.MathUtils.smoothstep(value, 0, 1);

function release(root) {
  const materials = new Set();
  const textures = new Set();
  root.traverse(node => {
    node.geometry?.dispose();
    for (const mat of [node.material].flat().filter(Boolean)) materials.add(mat);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    texture.source?.data?.close?.();
  }
}

// Rigid joints in the authored rig are separate meshes, so a shoulder and
// elbow can aim at a new shared hilt without reskinning the original asset.
function aimJoint(joint, end, target) {
  const start = joint.getWorldPosition(new THREE.Vector3());
  const from = end.getWorldPosition(new THREE.Vector3()).sub(start).normalize();
  const to = target.clone().sub(start).normalize();
  const rotation = new THREE.Quaternion().setFromUnitVectors(from, to)
    .multiply(joint.getWorldQuaternion(new THREE.Quaternion()));
  joint.quaternion.copy(joint.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(rotation));
  joint.updateWorldMatrix(false, true);
}

export class RenownerModel {
  constructor(parent, position, { yaw = Math.PI, scale = 1, swordScale = 1, carpet = true } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Rightful Renowner';
    this.group.position.fromArray(position);
    this.group.rotation.y = yaw;
    this.group.scale.setScalar(scale);
    this.scale = scale;
    parent.add(this.group);
    this.ready = Promise.all([new GLTFLoader().loadAsync(appUrl(ASSET)), new THREE.TextureLoader().loadAsync(appUrl(CLOTH)).catch(() => null)]).then(([{scene, animations}, cloth]) => {
      if (this.disposed) {
        cloth?.dispose();
        release(scene);
        return false;
      }
      this.model = scene;
      this.nodes = new Map();
      scene.traverse(node => {
        this.nodes.set(node.name, node);
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      this.nodes.get('Renowner_Interaction_Carpet').visible = carpet;
      this.sword = this.nodes.get('Renowner_Sword');
      // Two tiny disconnected scan fragments hang below the original blade.
      // Keep the actual blade, fuller, guard, grip and pommel from the GLB.
      const geometry = this.sword.geometry;
      const positions = geometry.getAttribute('position');
      const indices = geometry.index.array;
      const clean = [];
      for (let i = 0; i < indices.length; i += 3) {
        const triangle = [indices[i], indices[i + 1], indices[i + 2]];
        if (!triangle.every(index => positions.getY(index) < -1.49 && positions.getZ(index) < -.08)) clean.push(...triangle);
      }
      geometry.setIndex(clean);
      this.sword.scale.setScalar(swordScale);
      // (the scan's wrists are open shells: a dark joint in each, seen only when he bends them)
      this.joint = new THREE.MeshStandardMaterial({ color: 0x2b2926, roughness: 0.7, metalness: 0.3 });
      for (const side of ['L', 'R']) {
        const to = this.nodes.get(`Renowner_Wrist_${side}`).position, core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, to.length() * 1.1, 8), this.joint);
        core.name = `renowner-forearm-core-${side}`;
        core.position.copy(to).multiplyScalar(0.55);
        core.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().normalize());
        this.nodes.get(`Renowner_Forearm_${side}`).add(core);
      }
      for (const side of ['L', 'R']) for (const [part, radius] of [['Wrist', 0.135], ['Elbow', 0.13]]) {
        const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), this.joint);
        ball.name = `renowner-joint-${part}-${side}`;
        this.nodes.get(`Renowner_${part}_${side}`).add(ball);
      }
      this.swordScale = swordScale;
      this.arms = ['L', 'R'].map(side =>
        ['Shoulder', 'Elbow', 'Wrist'].map(part => this.nodes.get(`Renowner_${part}_${side}`)));
      this.clips = new Map(animations.map(clip => [clip.name, clip.tracks.map(track => {
        const [name, property] = track.name.split('.');
        const mirrorName = name.replace(/_([LR])$/, (_, side) => side === 'L' ? '_R' : '_L');
        return { node: this.nodes.get(name), mirrored: this.nodes.get(mirrorName),
          property, interpolate: track.createInterpolant() };
      })]));
      this.group.add(scene);
      this.torso = this.nodes.get('Renowner_Torso_And_Head');
      this.sample(IDLE, 0);
      if (cloth) this.#dress(cloth);
      return true;
    }).catch(error => {
      console.error('Rightful Renowner asset failed to load', error);
      return false;
    });
  }

  // His cloth, cut from his own banner: a cape where he had only its stone fastening, and the banners on the plinth
  // hung clear of it instead of painted on. What is under each keeps the plain red of its lining.
  #dress(map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const cloth = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 });
    this.clothMaterial = cloth;
    this.#line(this.nodes.get('Renowner_Pedestal_Base'));
    const gravity = 9.8 / this.scale, q = new THREE.Vector3(), back = new THREE.Matrix4(), turned = new THREE.Matrix4();
    // (the plinth's ledge, and the stone plate on his back)
    const clearOfPlinth = (p) => {
      if (p.y > 2.06 || Math.abs(p.x) > 0.84 || Math.abs(p.z) > 0.86) return;
      const dx = 0.84 - Math.abs(p.x), dz = 0.86 - Math.abs(p.z);
      if (dx < dz) p.x = Math.sign(p.x || 1) * 0.84; else p.z = Math.sign(p.z || -1) * 0.86;
    };
    this.capeFrame = () => { this.group.updateWorldMatrix(true, true); turned.copy(this.group.matrixWorld).invert().multiply(this.torso.matrixWorld); back.copy(turned).invert(); };
    const cape = new DrapedCloth(this.group, cloth, {
      columns: 9, rows: 14, across: 0.86, length: 1.95, width: (v) => 1 + v * 0.26, gravity, wind: [0.35, 0, -0.9], name: 'renowner-cape',
      pins: (u, out) => out.set((u - 0.5) * 0.84, 1.34 - (u - 0.5) ** 2 * 0.5, -0.66 + (u - 0.5) ** 2 * 0.5).applyMatrix4(turned),
      keepOut: (p) => {
        q.copy(p).applyMatrix4(back);
        if (q.y > -0.15 && Math.abs(q.x) < 0.62) {
          const plate = Math.abs(q.x) < 0.4 ? -0.80 + Math.max(0, q.y - 0.7) * 0.18 : -0.62;
          if (q.z > plate) { q.z = plate; p.copy(q).applyMatrix4(turned); }
        }
        clearOfPlinth(p);
      },
    });
    const banner = (name, across, length, seed, place) => new DrapedCloth(this.group, cloth, {
      columns: 5, rows: 9, across, length, gravity, seed, wind: [0, 0, 0], name, ...place });
    const flat = (at, along, top, half, out) => ({
      pins: (u, o) => o.set(at[0] + along[0] * (u - 0.5) * half * 2, top, at[1] + along[1] * (u - 0.5) * half * 2),
      keepOut: (p) => { const d = (p.x - at[0]) * out[0] + (p.z - at[1]) * out[1]; if (d < 0) { p.x -= d * out[0]; p.z -= d * out[1]; } },
      wind: [out[0] * 0.5 + out[1] * 0.25, 0, out[1] * 0.5 + out[0] * 0.25],
    });
    this.cloths = [cape,
      banner('renowner-banner-back', 0.655, 1.36, 1.7, flat([0, -0.86], [-1, 0], 1.965, 0.327, [0, -1])),
      banner('renowner-banner-left', 0.48, 1.18, 3.1, flat([-0.845, -0.05], [0, 1], 1.80, 0.24, [-1, 0])),
      banner('renowner-banner-right', 0.48, 1.18, 4.6, flat([0.845, -0.05], [0, -1], 1.80, 0.24, [1, 0]))];
  }

  // the painted-on banner behind the cloth: its emblem would show double whenever the cloth lifts
  #line(base) {
    const geometry = base.geometry, at = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), index = [...geometry.index.array];
    const inside = (v) => { const x = at.getX(v), y = at.getY(v), z = at.getZ(v);
      return (z < -0.66 && Math.abs(x) < 0.3 && y > 0.98 && y < 1.93) || (Math.abs(x) > 0.66 && Math.abs(z + 0.05) < 0.235 && y > 0.86 && y < 1.76); };
    let red = null, least = Infinity;
    for (let i = 0; i < at.count; i += 1) { const d = Math.hypot(at.getX(i) - 0.2, at.getY(i) - 1.72, at.getZ(i) + 0.8); if (d < least) { least = d; red = i; } }
    // (its corners are made its own first: a corner shared with the stone beside it would drag the stone's picture along)
    const [u, v] = [uv.getX(red), uv.getY(red)], own = new Map();
    for (let i = 0; i < index.length; i += 3) {
      if (![0, 1, 2].every((k) => inside(index[i + k]))) continue;
      for (let k = 0; k < 3; k += 1) {
        const old = index[i + k];
        if (!own.has(old)) own.set(old, at.count + own.size);
        index[i + k] = own.get(old);
      }
    }
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const size = attribute.itemSize, grown = new attribute.array.constructor((at.count + own.size) * size);
      grown.set(attribute.array.subarray(0, at.count * size));
      for (const [old, next] of own) for (let k = 0; k < size; k += 1) grown[next * size + k] = name === 'uv' ? [u, v][k] : attribute.array[old * size + k];
      geometry.setAttribute(name, new THREE.BufferAttribute(grown, size, attribute.normalized));
    }
    geometry.setIndex(index);
  }

  #clothe(now) {
    if (!this.cloths) return;
    this.capeFrame();
    for (const cloth of this.cloths) cloth.update(now);
  }

  // One pose never jumps to the next: whatever he was doing when `key` changed is let go of over `seconds`.
  #from(key, now, seconds) {
    if (this.poseKey !== key) {
      this.poseKey = key;
      this.left = { at: now, seconds, nodes: [...this.#posed()].map((node) => [node, node.position.clone(), node.quaternion.clone()]) };
    }
    const k = this.left ? ease((now - this.left.at) / this.left.seconds) : 1;
    if (k >= 1 || k < 0) return;
    for (const [node, position, quaternion] of this.left.nodes) {
      node.position.lerpVectors(position, node.position, k);
      node.quaternion.slerpQuaternions(quaternion, node.quaternion, k);
    }
  }

  #posed() {
    this.posedNodes ??= new Set([...this.clips.values()].flat().map((track) => track.node));
    return this.posedNodes;
  }

  sample(clip, time, mirror = false) {
    const wrist = this.arms[mirror ? 0 : 1][2];
    if (this.sword.parent !== wrist) wrist.add(this.sword);
    for (const {node, mirrored, property, interpolate} of this.clips.get(clip)) {
      const value = interpolate.evaluate(Math.max(0, time));
      const target = (mirror ? mirrored : node)[property];
      if (!mirror) target.fromArray(value);
      else if (property === 'quaternion') target.set(value[0], -value[1], -value[2], value[3]);
      else target.set(-value[0], value[1], value[2]);
    }
  }

  mouth(out = new THREE.Vector3()) {
    return this.group.localToWorld(out.fromArray(RENOWNER_MOUTH));
  }

  poseBlade(grip, tip) {
    const sword = this.sword;
    this.group.updateWorldMatrix(true, true);
    const rootRotation = this.group.getWorldQuaternion(new THREE.Quaternion());
    const direction = tip.clone().sub(grip).normalize();
    const axis = new THREE.Vector3(...RENOWNER_BLADE_TIP).normalize();
    const orientation = new THREE.Quaternion().setFromUnitVectors(axis,
      direction.applyQuaternion(rootRotation.clone().invert())).premultiply(rootRotation);
    const swordRotation = sword.getWorldQuaternion(new THREE.Quaternion()).invert();
    const wristRotations = this.arms.map(([, ,wrist]) => swordRotation.clone()
      .multiply(wrist.getWorldQuaternion(new THREE.Quaternion())));
    const wristTargets = this.arms.map(([, ,wrist]) => sword.worldToLocal(wrist.getWorldPosition(new THREE.Vector3()))
      .multiplyScalar(this.scale * this.swordScale).applyQuaternion(orientation).add(grip));

    this.arms.forEach(([shoulder, elbow, wrist], i) => {
      const target = wristTargets[i];
      const joint = shoulder.getWorldPosition(new THREE.Vector3());
      const mid = elbow.getWorldPosition(new THREE.Vector3());
      const hand = wrist.getWorldPosition(new THREE.Vector3());
      const first = joint.distanceTo(mid), second = mid.distanceTo(hand);
      const axis = target.clone().sub(joint);
      const reach = Math.max(0.01, axis.length());
      axis.divideScalar(reach);
      const bend = mid.sub(joint);
      bend.addScaledVector(axis, -bend.dot(axis)).normalize();
      const distance = Math.min(reach, first + second - 0.001);
      const along = (distance ** 2 + first ** 2 - second ** 2) / (2 * distance);
      const elbowTarget = joint.addScaledVector(axis, along)
        .addScaledVector(bend, Math.sqrt(Math.max(0, first ** 2 - along ** 2)));
      aimJoint(shoulder, elbow, elbowTarget);
      aimJoint(elbow, wrist, target);
      wrist.quaternion.copy(wrist.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(orientation).multiply(wristRotations[i]));
    });
    sword.position.copy(sword.parent.worldToLocal(grip.clone()));
    sword.quaternion.copy(sword.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(orientation));
  }

  courtPose(pitch, side = 0) {
    this.sample(CYCLE, 2.8);
    const grip = this.group.localToWorld(new THREE.Vector3(0, 2.96, .74));
    const length = Math.hypot(...RENOWNER_BLADE_TIP);
    const direction = new THREE.Vector3(Math.sin(side) * Math.cos(pitch),
      Math.sin(pitch), Math.cos(side) * Math.cos(pitch));
    const tip = this.group.localToWorld(new THREE.Vector3(0, 2.96, .74).addScaledVector(direction, length));
    this.poseBlade(grip, tip);
  }

  courtStrike(progress, alternate) {
    this.courtPose(THREE.MathUtils.lerp(.35, -.95, progress), alternate ? -.12 : .12);
  }

  court(now, ceremony, alternate = false) {
    if (!this.model) return;
    this.#courtPose(now, ceremony, alternate);
    this.#clothe(now);
  }

  #courtPose(now, ceremony, alternate) {
    if (!ceremony) {
      // A continuous, outward presentation with a slow dip over each shoulder.
      const clock = Math.max(0, now);
      const phase = clock % 6;
      const side = Math.floor(clock / 6) % 2 === 0 ? .22 : -.22;
      const dip = Math.sin(Math.PI * Math.min(1, phase / 6)) ** 2;
      this.courtPose(.25 - dip * .70, side * dip);
      return;
    }
    const t = Math.max(0, now - ceremony.startedAt);
    const side = alternate ? -.22 : .22;
    switch (ceremony.cue) {
      case 'SWORD_RAISE':
        this.courtPose(THREE.MathUtils.lerp(.05, .35, ease(t / 1.1)));
        break;
      case 'KNIGHTING': {
        const dip = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 1.1) / 1.2)));
        this.courtPose(.35 - .8 * dip, side * dip);
        break;
      }
      case 'SWORD_EXECUTION':
        this.courtStrike(ease((t - 1.7) / .25), alternate);
        break;
      case 'SWORD_EVADED':
      case 'I_HAVE_SURPASSED_JUDGEMENT':
        this.courtStrike(ease((t - 1.8) / .25), alternate);
        break;
      case 'SWORD_RESET': {
        const progress = ease((t - (t < 5.2 ? 3 : 5.2)) / 1.8);
        this.courtStrike(1 - progress, alternate);
        break;
      }
      case 'REWARD_COIN': this.sample(CYCLE, 4.20 + (t - 2.3) * 1.05, alternate); break;
      case 'CONSOLATION_COIN': this.sample(OPEN, 0.65 + t - 2.1); break;
      case 'CONSOLATION_REACTION': this.sample(OPEN, 1.3); break;
      case 'RECEIVE_COMPENSATION': this.sample(OPEN, (t - 7) * 0.48); break;
      case 'COIN_RETALIATION': this.sample(OPEN, 1.18 + (t - 9.3)); break;
      case 'LATE_COIN': this.sample(OPEN, t - 4.8); break;
      default: this.sample(IDLE, 0);
    }
    if (['REWARD_COIN','CONSOLATION_COIN','CONSOLATION_REACTION','RECEIVE_COMPENSATION',
      'COIN_RETALIATION','LATE_COIN','SOLEMN_JUDGMENT','NO_REWARD'].includes(ceremony.cue)) {
      // courtPose samples the original arms, so preserve the dispenser channels.
      const parts = ['Renowner_Dispenser_Hatch','Renowner_Dispenser_Tray','Renowner_Token'];
      const transforms = parts.map(name => { const n=this.nodes.get(name);return [n,n.position.clone(),n.quaternion.clone()]; });
      this.courtPose(.25);
      for (const [node,position,rotation] of transforms) { node.position.copy(position);node.quaternion.copy(rotation); }
    }
  }

  restless(now, renowner) {
    this.group.visible = (renowner?.health ?? 1) > 0;
    this.group.rotation.y = RENOWNER_FRONT;
    if (!this.model || !this.group.visible) return;
    this.#restlessPose(now, renowner);
    this.#clothe(now);
  }

  // (the figure turns on a planted plinth: to whoever he is about to strike, a little ahead of the blow)
  #facing(now, yaw) {
    const want = Math.atan2(Math.sin(yaw - RENOWNER_FRONT), Math.cos(yaw - RENOWNER_FRONT));
    const dt = Math.min(0.1, Math.max(0, now - (this.facedAt ?? now)));
    this.facedAt = now;
    const off = Math.atan2(Math.sin(want - (this.faces ?? want)), Math.cos(want - (this.faces ?? want)));
    this.faces = (this.faces ?? want) + off * (1 - Math.exp(-dt * 7));
    return this.faces;
  }

  #restlessPose(now, renowner) {
    const attack = renowner?.attack, faces = this.#facing(now, renowner?.yaw ?? RENOWNER_FRONT), torso = this.torso;
    const turn = (y, x = 0, z = 0) => torso.quaternion.setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    if (!attack) {
      // watching: his weight shifts, his chest fills, he looks a little one way and then the other
      this.sample(IDLE, 0);
      turn(faces + Math.sin(now * 0.43) * 0.07 + Math.sin(now * 0.17 + 1) * 0.05, Math.sin(now * 0.9) * 0.012, Math.sin(now * 0.43 + 0.6) * 0.012);
      torso.position.y += Math.sin(now * 0.9) * 0.008;
      this.#from('idle', now, 0.55);
      return;
    }
    const t = now - attack.contactAt, since = now - attack.startedAt;
    if (attack.type === 'coin') {
      // he draws the blade aside from the slot and leans over to see it done; each coin kicks
      this.sample(OPEN, Math.min(1.3, since * 1.25));
      const kick = RENOWNER_ATTACKS.coin.shots.reduce((sum, at) => sum + (t >= at ? Math.exp(-(t - at) * 13) : 0), 0);
      const over = ease(since / 0.7) * (1 - ease((t - 0.55) / 0.35));
      const aside = over * 0.62;
      turn(faces * (1 - over * 0.6) + aside, over * 0.13 - kick * 0.10);
      const { a, b } = renownerBladeAt({ position: renowner.position, yaw: RENOWNER_FRONT + faces * (1 - over * 0.6) }, { turn: aside * 1.5, pitch: -Math.PI / 2 + over * 0.42, distance: 0.75, height: 2.8 + over * 0.25 });
      this.poseBlade(new THREE.Vector3(...a), new THREE.Vector3(...b));
      const tray = this.nodes.get('Renowner_Dispenser_Tray'), hatch = this.nodes.get('Renowner_Dispenser_Hatch');
      tray.position.z += kick * 0.05;
      hatch.rotation.x -= kick * 0.22;
      this.#from(`coin${attack.startedAt}`, now, 0.25);
      return;
    }
    // the blow: wound up to in most of a second from the blade at rest (point down before him), then the server's own
    // blade to the inch for as long as it can meet anyone
    const first = renownerStance(attack.type, -1), wound = ease((since - 0.06) / 0.72), stance = t > -0.2 ? renownerStance(attack.type, t) : {
      turn: first.turn * wound, pitch: -Math.PI / 2 + (first.pitch + Math.PI / 2) * wound,
      distance: 0.75 + (first.distance - 0.75) * wound, height: 2.8 + (first.height - 2.8) * wound };
    this.sample(IDLE, 0);
    const { a, b } = renownerBladeAt(renowner, stance);
    // (into the overhead blow with his back; out of the spin leaning away from the blade)
    const lean = attack.type === 'sweep' ? 0.07 * ease((t + 0.4) / 0.4) : -0.12 * wound * (1 - ease((t + 0.14) / 0.2)) + 0.20 * ease((t + 0.14) / 0.3);
    turn(t > -0.2 ? renowner.yaw - RENOWNER_FRONT + stance.turn : faces + stance.turn, lean);
    this.poseBlade(new THREE.Vector3(...a), new THREE.Vector3(...b));
    this.#from(`${attack.type}${attack.startedAt}`, now, 0.3);
  }

  dispose() {
    this.disposed = true;
    this.group.removeFromParent();
    for (const cloth of this.cloths ?? []) cloth.dispose();
    this.clothMaterial?.map?.dispose();
    this.clothMaterial?.dispose();
    if (this.model) release(this.model);
  }
}
