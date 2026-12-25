// The light on the sword through Spells & Chivalry's chain (chivalryChain.mjs), in both views, on the chain's own clock:
//   the stab    the knight's Prowess: amber, gathered up the steel from the guard as he coils, and thrown on past the
//               point as a blade of light, as far as the stab really reaches (CHIVALRY_STRIKES). The arm and the sword
//               go no further than they ever do: this is what carries the point the rest of the way, and how someone
//               backing away sees what is about to catch them
//   the slash   the spell in hand gathers along the blade as it is wound up, and the cut draws a ribbon of it
//   the spin    a ribbon of gold and cyan right round the knight
// Each is there for its strike and gone. Only that knight's sword.
import * as THREE from 'three';
import { CHIVALRY_STRIKES, SPIN, STAB, SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { elementalSlash } from '../../shared/src/chivalryElements.mjs';
import { ghostBladeTexture, shaftTexture, starTexture } from './softTextures.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';
import { createWhirlBlade } from './whirlBlade.mjs';

const [C1, C2, C3] = SWORD_STRIKE_TIMES;
/** What each light is made of: the ribbon's edge, its body and the wake it dies into. */
export const CHIVALRY_GOLD = Object.freeze({ tip: 0xffe08a, base: 0xffb02e, wake: 0x2fb4cc });
/** Prowess: amber, the colour its meter burns (playability.css), between Fireball's red and Lightning's yellow. */
export const PROWESS_LIGHT = Object.freeze({ tip: 0xffd07a, base: 0xff9a26, wake: 0xa8480a });
export const ELEMENT_LIGHT = Object.freeze({
  fire: Object.freeze({ tip: 0xffb347, base: 0xff5a12, wake: 0x9c1c06 }),
  frost: Object.freeze({ tip: 0xc9f4ff, base: 0x54c8ff, wake: 0x2566b8 }),
  gale: Object.freeze({ tip: 0xe4ffef, base: 0x8fe0b2, wake: 0x55a07d }),
  steel: Object.freeze({ tip: 0xffffff, base: 0xcfe0ee, wake: 0x6d869c }),
  lightning: Object.freeze({ tip: 0xfff08a, base: 0xffc414, wake: 0xa06a0a }),
  prowess: PROWESS_LIGHT, // (More Prowess to You, waiting for its blow)
});

const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/**
 * The lights `time` seconds into the chain: { ribbon ('stab' | 'slash' | 'spin' | null), lance (0..1, how far of its way
 * it is thrown), lanceLight (0..1), charge (0..1: the light along the blade: Prowess for the stab, then the element),
 * gathered (0..1: how far up the blade from the guard it has come) }.
 * strikes: how many were struck, for a chain let go: none past those is lit. Pure.
 */
export function chivalryLights(time, strikes = Infinity) {
  const out = { ribbon: null, lance: 0, lanceLight: 0, charge: 0, gathered: 1 };
  if (!Number.isFinite(time) || time < 0) return out;
  const spin = CHIVALRY_STRIKES[SPIN];
  if (time >= C1 - 0.14 && time <= C1 + 0.04) out.ribbon = 'stab';
  else if (strikes > 1 && time >= C2 - 0.15 && time <= C2 + 0.17) out.ribbon = 'slash';
  else if (strikes > 2 && time >= C3 - spin.early && time <= C3 + spin.late + 0.04) out.ribbon = 'spin';
  const stab = CHIVALRY_STRIKES[STAB], since = time - (C1 - stab.early);
  if (since >= 0 && since < 0.3) { out.lance = smooth(since / stab.early); out.lanceLight = Math.min(1, since / 0.03) * (1 - smooth((since - 0.13) / 0.17)); }
  out.charge = Math.max(smooth((time - (C1 - 0.3)) / 0.16) * (1 - smooth((time - (C1 + 0.02)) / 0.16)), (strikes > 1 ? smooth((time - SWORD_CHAIN.starts[1]) / 0.28) : 0) * (1 - smooth((time - (C2 + 0.12)) / 0.2)));
  out.prowess = time < C1 + 0.2;
  if (out.prowess) out.gathered = smooth((time - (C1 - 0.3)) / 0.22);
  return out;
}

// light along +y from 0 to 1, soft-edged: two sheets of it crossed, so it is never seen edge on (or one, that is turned
// to face whoever looks)
function shaft(width, sheets = 2) {
  const w = width / 2, geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w, 1, 0, w, 1, 0, 0, 0, -w, 0, 0, w, 0, 1, -w, 0, 1, w], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1], 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7].slice(0, sheets * 6));
  return geometry;
}
// the sword's own outline, straight-edged and coming to a point, from y 0 to 1: two sheets of it crossed
function ghostBlade(width, sheets = 2) {
  const w = width / 2, outline = [[0, 0.8], [0.12, 1], [0.86, 0.86], [1, 0.02]], position = [], uv = [], index = [];
  for (let sheet = 0; sheet < sheets; sheet += 1) for (const [y, wide] of outline) for (const side of [-1, 1]) {
    position.push(...(sheet ? [0, y, side * w * wide] : [side * w * wide, y, 0])); uv.push(side < 0 ? 0 : 1, y);
  }
  for (let sheet = 0; sheet < sheets; sheet += 1) for (let i = 0; i < outline.length - 1; i += 1) { const a = (sheet * outline.length + i) * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index);
  return geometry;
}
const TEXTURES = { ghost: () => ghostBladeTexture() };
const light = (color, kind, blending = THREE.AdditiveBlending) => new THREE.MeshBasicMaterial({ color, map: typeof document === 'undefined' ? null : TEXTURES[kind]?.() ?? shaftTexture(kind), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false });

/**
 * Where the blade is drawn in the grip's own frame: { foot, tip }, from its mesh (the arms' sword is turned a few degrees
 * off the line its hand is aimed by, and light laid along that line hung in the air beside the steel).
 */
// (the guard and its pages end 0.29 m from the grip along either sword; the blade begins at 0.40 or 0.45)
const PAST_GUARD = 0.34;
export function drawnBlade(instance, socket, blade) {
  const aim = new THREE.Vector3(...blade.aim).normalize(), found = [], v = new THREE.Vector3();
  if (socket) {
    instance.root?.updateWorldMatrix?.(true, true);
    instance.root?.traverse?.((mesh) => {
      if (!mesh.isMesh || !/^HeroSword/i.test(mesh.name)) return;
      for (let i = 0; i < mesh.geometry.attributes.position.count; i += 1) {
        socket.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i, v)));
        const along = v.dot(aim); if (along > PAST_GUARD) found.push({ along, at: v.clone() });
      }
    });
  }
  const mean = (list) => list.reduce((sum, { at }) => sum.add(at), new THREE.Vector3()).divideScalar(list.length);
  const far = Math.max(0, ...found.map((p) => p.along)), near = Math.min(far, ...found.map((p) => p.along)), tip = found.filter((p) => p.along > far - 0.06), foot = found.filter((p) => p.along < near + 0.06);
  if (!(far > 0.7) || far - near < 0.4) return { foot: aim.clone().multiplyScalar(0.25), tip: aim.clone().multiplyScalar(blade.length) };
  return { foot: mean(foot), tip: mean(tip) };
}
const UP = new THREE.Vector3(0, 1, 0), _grip = new THREE.Vector3(), _tip = new THREE.Vector3(), _way = new THREE.Vector3(), _q = new THREE.Quaternion(), _eye = new THREE.Vector3();

/**
 * instance: the knight (or the arms) with the sword. trailParent: what the lights are left hanging in: never anything the
 * spin turns, or the ribbon would go round with the blade. end(target, reach): the point `reach` metres from the
 * knight's eyes along his aim, in the world: where the server's stab ends, and the lance with it.
 */
export function createChivalryBlade(instance, { blade = VORTEX_BLADES.thirdPerson, trailParent, end = null, over = false } = {}) {
  const socket = instance?.sockets?.sword ?? instance?.root?.getObjectByName?.('HeroSword') ?? null;
  const line = drawnBlade(instance, socket, blade);
  const ribbon = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.2, line });
  ribbon.mesh.name = 'ChivalryRibbon';
  const lance = new THREE.Group(); lance.name = 'ChivalryLance'; lance.visible = false;
  const lanceBody = new THREE.Mesh(ghostBlade(0.15), light(PROWESS_LIGHT.base, 'ghost', THREE.NormalBlending)), lanceHeart = new THREE.Mesh(shaft(0.3), light(PROWESS_LIGHT.base, 'shaft'));
  // a glint where the stab ends: from behind the sword, looking down its length, the lance itself is hardly seen
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ color: PROWESS_LIGHT.tip, map: typeof document === 'undefined' ? null : starTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glint.position.y = 1; glint.frustumCulled = false; glint.renderOrder = 16;
  lance.add(lanceBody, lanceHeart, glint); trailParent?.add?.(lance);
  // the element on the blade: a sheath of light on the steel, from the guard to a little past the point
  const charge = new THREE.Group(), sheath = new THREE.Mesh(shaft(0.34, 1), light(0xffffff, 'sheath', THREE.NormalBlending)), heart = new THREE.Mesh(shaft(0.12, 1), light(0xffffff, 'sheath'));
  // (turned about the blade to face whoever is looking, a hair off the steel toward them; from inside the helm, laid over
  // it: the thick of the blade hid all but slivers of light that ran through it)
  for (const mesh of [sheath, heart]) mesh.material.depthTest = !over;
  for (const mesh of [sheath, heart]) mesh.onBeforeRender = (renderer, scene, camera) => {
    camera.getWorldPosition(_eye); charge.worldToLocal(_eye);
    const turn = Math.atan2(_eye.x, _eye.z), off = over ? 0 : 0.015;
    mesh.rotation.y = turn; mesh.position.set(Math.sin(turn) * off, 0, Math.cos(turn) * off); mesh.updateMatrixWorld(true);
  };
  charge.name = 'ChivalryCharge'; charge.visible = false; charge.add(sheath, heart);
  _way.copy(line.tip).sub(line.foot);
  charge.quaternion.setFromUnitVectors(UP, _way.clone().normalize()); charge.position.copy(line.foot).addScaledVector(_way, -0.3);
  const sheathed = _way.length() * 1.36;
  socket?.add?.(charge);
  for (const mesh of [lanceBody, lanceHeart, sheath, heart]) { mesh.frustumCulled = false; mesh.renderOrder = 15; }
  let shown = null;

  return {
    ribbon: ribbon.mesh, lance, charge,
    /** time: seconds into the chain (null: no chain), spell: the one in hand; strikes: how many were struck, once let go;
     *  weather: the element a Disaster of all five has left for the next cut (weatheredBlade.mjs), lit on the steel. */
    set(time, spell, timeSec, { dt = null, strikes = Infinity, weather = null } = {}) {
      const now = chivalryLights(time ?? NaN, strikes), element = ELEMENT_LIGHT[elementalSlash(spell).id];
      if (now.ribbon && now.ribbon !== shown) { ribbon.reset(); ribbon.tint(now.ribbon === 'slash' ? element : now.ribbon === 'stab' ? PROWESS_LIGHT : CHIVALRY_GOLD); }
      if (now.ribbon) shown = now.ribbon;
      ribbon.set(Boolean(now.ribbon), timeSec, { dt, interrupted: time === null });
      const waiting = weather && now.charge < 0.6 ? ELEMENT_LIGHT[weather] : null, lift = waiting ? 0.6 + 0.12 * Math.sin(timeSec * 5) : now.charge;
      charge.visible = lift > 0.01;
      charge.scale.set(1, sheathed * (waiting ? 1 : 0.3 + 0.7 * now.gathered), 1);
      const lit = waiting ?? (now.prowess ? PROWESS_LIGHT : element);
      sheath.material.color.setHex(lit.base); heart.material.color.setHex(lit.tip);
      sheath.material.opacity = 0.9 * lift; heart.material.opacity = 0.8 * lift * (0.8 + 0.2 * Math.sin(timeSec * 31));
      lance.visible = Boolean(socket && lance.parent) && now.lanceLight > 0.01;
      if (!lance.visible) return;
      socket.localToWorld(_grip.copy(line.foot)); socket.localToWorld(_tip.copy(line.tip));
      // (from a little back along the blade, so it grows out of the steel and not beyond it, on to where the stab ends)
      const from = _tip.lerp(_grip, 0.2);
      if (end) end(_way, CHIVALRY_STRIKES[STAB].reach).sub(from); else _way.copy(from).sub(_grip).setLength(1.6);
      const left = Math.max(0.3, _way.length()); _way.normalize();
      lance.parent.updateWorldMatrix(true, false);
      lance.position.copy(lance.parent.worldToLocal(_tip));
      lance.quaternion.copy(lance.parent.getWorldQuaternion(_q).invert().multiply(new THREE.Quaternion().setFromUnitVectors(UP, _way)));
      lance.scale.set(1, left * Math.max(0.05, now.lance), 1);
      lanceBody.material.opacity = 0.95 * now.lanceLight; lanceHeart.material.opacity = 0.75 * now.lanceLight;
      glint.scale.set(0.62, 0.62 / lance.scale.y, 1); glint.material.opacity = now.lanceLight * now.lance;
    },
    reset() { ribbon.reset(); lance.visible = charge.visible = false; shown = null; },
    dispose() {
      ribbon.dispose(); lance.removeFromParent(); charge.removeFromParent();
      for (const mesh of [lanceBody, lanceHeart, sheath, heart]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      glint.material.dispose();
    },
  };
}
