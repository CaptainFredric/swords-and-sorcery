// The light on the sword through Spells & Chivalry's chain (chivalryChain.mjs), in both views, on the chain's own clock:
//   the stab    the knight's Prowess: amber, gathered up the steel from the guard as he coils, and thrown on past the
//               point as a blade of light, as far as the stab really reaches (CHIVALRY_STRIKES). The arm and the sword
//               go no further than they ever do: this is what carries the point the rest of the way, and how someone
//               backing away sees what is about to catch them. As it leaves the steel it bursts outward: a flash at the
//               point, and rings of light driven on along the thrust
//   the slash   the spell in hand gathers along the blade as it is wound up, the cut draws a wide arc of it, and as it
//               crosses the aim a crescent of it is thrown off the edge, with the spell itself (castFromBlade)
//   the spin    a ribbon of gold and cyan right round the knight, with a streak of cyan going round opposite the
//               blade, and a ring thrown outward as it lands
// Each is there for its strike and gone. Only that knight's sword.
import * as THREE from 'three';
import { spinHeading } from './chivalryChain.mjs';
import { CHIVALRY_STRIKES, SPIN, STAB, SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { bladeSpell, elementalSlash, slashSpell } from '../../shared/src/chivalryElements.mjs';
import { spellFor } from '../../shared/src/spells.mjs';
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

// how long each thing thrown off the blade is seen for (seconds)
const BURST_SEC = 0.24, WAVE_SEC = 0.36, RING_SEC = 0.34;
/** How fast a slash's crescent goes (m/s): with the spell it was cast with, or on a little way and out, if it carries none away. */
const waveSpeed = (spell) => { const { speed, kind } = spellFor(spell); return speed ?? (kind === 'cone' ? 20 : kind === 'line' ? 34 : 7); };

const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/**
 * The lights `time` seconds into the chain: { ribbon ('stab' | 'slash' | 'spin' | null), lance (0..1, how far of its way
 * it is thrown), lanceLight (0..1), burst, wave, ring (seconds since the stab burst past its point, the slash threw its
 * crescent, the spin its ring; null when none is out), gyre (0..1: the streak opposite the spinning blade), charge (0..1: the light along the blade: Prowess for the stab, then the element),
 * gathered (0..1: how far up the blade from the guard it has come) }.
 * strikes: how many were struck, for a chain let go: none past those is lit. Pure.
 */
export function chivalryLights(time, strikes = Infinity) {
  const out = { ribbon: null, lance: 0, lanceLight: 0, charge: 0, gathered: 1, burst: null, wave: null, ring: null, gyre: 0 };
  if (!Number.isFinite(time) || time < 0) return out;
  const spin = CHIVALRY_STRIKES[SPIN];
  if (time >= C1 - 0.14 && time <= C1 + 0.04) out.ribbon = 'stab';
  else if (strikes > 1 && time >= C2 - 0.15 && time <= C2 + 0.17) out.ribbon = 'slash';
  else if (strikes > 2 && time >= C3 - spin.early && time <= C3 + spin.late + 0.04) out.ribbon = 'spin';
  const stab = CHIVALRY_STRIKES[STAB], since = time - (C1 - stab.early);
  if (since >= 0 && since < 0.3) { out.lance = smooth(since / stab.early); out.lanceLight = Math.min(1, since / 0.03) * (1 - smooth((since - 0.13) / 0.17)); }
  const outFor = (from, life) => (time >= from && time < from + life ? time - from : null);
  out.burst = outFor(C1 - stab.early + 0.02, BURST_SEC);
  if (strikes > 1) out.wave = outFor(C2, WAVE_SEC);
  if (strikes > 2) { out.ring = outFor(C3, RING_SEC); out.gyre = smooth((time - (C3 - spin.early)) / 0.08) * (1 - smooth((time - (C3 - 0.06)) / 0.16)); }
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
// light with its own fall-off, laid down as rows of points across it: rows [[x, y, z, brightness], ...], all as long
function sheets(list) {
  const position = [], shade = [], index = [];
  for (const rows of list) {
    const across = rows[0].length, first = position.length / 3;
    for (const row of rows) for (const [x, y, z, a] of row) { position.push(x, y, z); shade.push(1, 1, 1, a); }
    for (let i = 0; i < rows.length - 1; i += 1) for (let j = 0; j < across - 1; j += 1) { const a = first + i * across + j; index.push(a, a + 1, a + across, a + across, a + 1, a + across + 1); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 4)); geometry.setIndex(index);
  return geometry;
}
const arc = (steps, from, to, row) => Array.from({ length: steps + 1 }, (_, i) => row(from + (to - from) * i / steps));
// a ring in the plane across +y, 1 m out: brightest on its line, gone `wide` either side of it
const ringSheet = (wide, steps = 40) => sheets([arc(steps, 0, Math.PI * 2, (a) => [[1 - wide, 0], [1, 1], [1 + wide * 0.45, 0]].map(([r, b]) => [Math.cos(a) * r, 0, Math.sin(a) * r, b]))]);
// a slash's crescent, flying toward -z with its edge ahead, 1 m from its middle to its edge: one sheet lying along the
// cut, thick in its middle and drawn out to nothing at either horn, and one standing across it, so it is seen from anywhere
function crescent(thick, tall) {
  const horn = (a) => Math.max(0, Math.cos(a / WIDE * Math.PI / 2)), WIDE = 1.25;
  const edge = (a, back = 0, up = 0) => [Math.sin(a) * 1.15, up, -Math.cos(a) + back];
  return sheets([
    arc(28, -WIDE, WIDE, (a) => [[-0.05, 0], [0, 1], [0.35, 0.5], [1, 0]].map(([d, b]) => [...edge(a, d * thick * horn(a)), b * Math.min(1, horn(a) * 3)])),
    arc(28, -WIDE, WIDE, (a) => [[-1, 0], [-0.25, 0.6], [0, 1], [0.25, 0.6], [1, 0]].map(([d, b]) => [...edge(a, 0, d * tall * horn(a)), b * Math.min(1, horn(a) * 3)])),
  ]);
}
// a streak going round to the right, 1 m out, its head at -z and `long` radians of it behind: standing, so it is seen edge on
const streak = (long, tall) => sheets([arc(30, 0, long, (a) => [[-1, 0], [-0.2, 0.7], [0, 1], [0.2, 0.7], [1, 0]].map(([up, b]) => [-Math.sin(a), up * tall * (1 - 0.5 * a / long), -Math.cos(a), b * Math.min(1, a * 8) * (1 - a / long) ** 1.3]))]);
const glow = (color, blending = THREE.AdditiveBlending) => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false });
const TEXTURES = { ghost: () => ghostBladeTexture() };
const light = (color, kind, blending = THREE.AdditiveBlending) => new THREE.MeshBasicMaterial({ color, map: typeof document === 'undefined' ? null : TEXTURES[kind]?.() ?? shaftTexture(kind), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false });

/**
 * Where the blade is drawn in the grip's own frame: { foot, tip, flat (across its flat) }, from its mesh (the arms' sword is turned a few degrees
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
  if (!(far > 0.7) || far - near < 0.4) return { flat: new THREE.Vector3(Math.abs(aim.x) < 0.6 ? 1 : 0, Math.abs(aim.x) < 0.6 ? 0 : 1, 0), foot: aim.clone().multiplyScalar(0.25), tip: aim.clone().multiplyScalar(blade.length) };
  // (and which way its flat faces: across the blade, the way it is thinnest)
  const middle = mean(found), across = new THREE.Vector3(1, 0, 0); let thin = Infinity;
  for (const axis of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]) {
    if (Math.abs(axis.dot(aim)) > 0.6) continue;
    axis.addScaledVector(aim, -axis.dot(aim)).normalize();
    const reach = Math.max(...found.map(({ at }) => Math.abs(v.copy(at).sub(middle).dot(axis))));
    if (reach < thin) { thin = reach; across.copy(axis); }
  }
  return { foot: mean(foot), tip: mean(tip), flat: across };
}
/** What a strike's landing is drawn with (Effects.chivalryHit): a cut's mark, 2 m long along x and drawn out to a point at either end; a ring about y; and their light. */
export const cutMark = (tall) => sheets([arc(24, -1, 1, (x) => [[-1, 0], [-0.3, 0.8], [0, 1], [0.3, 0.8], [1, 0]].map(([up, b]) => [x, up * tall * (1 - x * x) ** 1.5, 0, b * Math.min(1, (1 - Math.abs(x)) * 4)]))]);
export { glow as chivalryGlow, ringSheet as chivalryRing };

/** One of each kind of light a chain throws, kept so their shaders stay built (Effects.warm): the first stab stalled on them. */
export function warmChivalryLights() {
  const kept = new THREE.Group(), ring = ringSheet(0.3, 6), sheet = shaft(0.1);
  for (const blending of [THREE.NormalBlending, THREE.AdditiveBlending]) kept.add(new THREE.Mesh(ring, glow(0xffffff, blending)), new THREE.Mesh(sheet, light(0xffffff, 'shaft', blending)));
  kept.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: typeof document === 'undefined' ? null : starTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  return kept;
}
const UP = new THREE.Vector3(0, 1, 0), _grip = new THREE.Vector3(), _tip = new THREE.Vector3(), _way = new THREE.Vector3(), _q = new THREE.Quaternion(), _eye = new THREE.Vector3(), _from = new THREE.Vector3(), _aim = new THREE.Quaternion(), _roll = new THREE.Quaternion(), AHEAD = new THREE.Vector3(0, 0, -1);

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
  // the slash and the spin are wider than the steel: a second ribbon, out past the point
  const wide = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.26, line: { foot: line.foot.clone().lerp(line.tip, 0.55), tip: line.foot.clone().lerp(line.tip, 1.3) }, strength: 0.38 });
  wide.mesh.name = 'ChivalryArc';
  // (the others lie in the plane of the cut: looked at along it there is nothing of them to see. This one stands up out
  // of it, at the point, as tall as a hand's length)
  const stand = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.24, line: { foot: line.tip.clone().addScaledVector(line.flat, -0.23), tip: line.tip.clone().addScaledVector(line.flat, 0.23) }, strength: 1.1, pinch: 0.07 });
  stand.mesh.name = 'ChivalryBand';
  const ribbons = [ribbon, wide, stand];
  // what is thrown off the blade goes on through the world, wherever the knight turns after it
  const thrown = new THREE.Group(); thrown.name = 'ChivalryThrown'; thrown.visible = false; trailParent?.add?.(thrown);
  const piece = (geometry, materials) => { const group = new THREE.Group(); for (const material of materials) { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 15; group.add(mesh); } group.visible = false; thrown.add(group); return group; };
  const waveBody = glow(0xffffff, THREE.NormalBlending), waveHeart = glow(0xffffff);
  const wave = piece(crescent(0.8, 0.52), [waveBody, waveHeart]);
  const burstLight = glow(PROWESS_LIGHT.tip), rings = [piece(ringSheet(0.42), [burstLight]), piece(ringSheet(0.42), [burstLight])];
  const ringLight = glow(CHIVALRY_GOLD.base, THREE.NormalBlending), ring = piece(ringSheet(0.24, 64), [ringLight]);
  const gyreLight = glow(0x4fd6ee, THREE.NormalBlending), gyreHeart = glow(0xbff6ff), gyre = piece(streak(2.3, 0.16), [gyreLight, gyreHeart]);
  const flash = new THREE.Sprite(glint.material.clone()); flash.frustumCulled = false; flash.renderOrder = 16; flash.visible = false; thrown.add(flash);
  // (where each was let go from, and which way, in the world)
  const out = { burst: null, wave: null, ring: null };
  const letGo = (name, since) => {
    if (since === null) { out[name] = null; return null; }
    if (!out[name] && end) { const eye = end(new THREE.Vector3(), 0); out[name] = { eye, way: end(new THREE.Vector3(), 1).sub(eye).normalize() }; }
    return out[name];
  };
  // (the thrown group lies on the world's own axes, whatever it hangs from)
  const settle = () => { const parent = thrown.parent; if (!parent) return; parent.updateWorldMatrix(true, false); thrown.matrixAutoUpdate = false; thrown.matrix.copy(parent.matrixWorld).invert(); thrown.updateMatrixWorld(true); };
  const showThrown = (now, spell, element, time) => {
    const burst = letGo('burst', now.burst), flown = letGo('wave', now.wave), round = letGo('ring', now.ring);
    thrown.visible = Boolean(burst || flown || round || (end && now.gyre > 0.01));
    if (!thrown.visible) return;
    for (const [i, hoop] of rings.entries()) {
      const u = burst ? (now.burst - i * 0.045) / (BURST_SEC - 0.045) : -1;
      hoop.visible = u >= 0 && u < 1;
      if (!hoop.visible) continue;
      const far = 1 - (1 - u) ** 2, { reach, steel } = CHIVALRY_STRIKES[STAB];
      hoop.position.copy(burst.eye).addScaledVector(burst.way, steel - 0.15 + (reach - steel + 0.15) * far * (i ? 1 : 0.45));
      hoop.quaternion.setFromUnitVectors(UP, burst.way); hoop.scale.setScalar((i ? 0.09 : 0.14) + (i ? 0.26 : 0.42) * far);
      burstLight.opacity = 0.95 * (1 - smooth(now.burst / BURST_SEC));
    }
    flash.visible = Boolean(burst) && now.burst < 0.14;
    if (flash.visible) { const u = now.burst / 0.14; flash.position.copy(burst.eye).addScaledVector(burst.way, CHIVALRY_STRIKES[STAB].steel); flash.scale.setScalar(0.5 + 1.1 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2)); flash.material.opacity = 1 - u * u; }
    wave.visible = Boolean(flown);
    if (flown) {
      const u = now.wave / WAVE_SEC, flies = Boolean(spell);
      wave.position.copy(flown.eye).addScaledVector(flown.way, 1.1 + (flies ? waveSpeed(spell) : 5) * now.wave); wave.position.y -= 0.12;
      // (along the aim, and tipped as the cut was: up toward the right)
      wave.quaternion.copy(_aim.setFromUnitVectors(AHEAD, flown.way)).multiply(_roll.setFromAxisAngle(AHEAD, -0.24));
      wave.scale.setScalar((flies ? 1.15 : 0.9) + 1.1 * smooth(u * 1.4));
      const lit = Math.min(1, 0.4 + now.wave / 0.03) * (1 - smooth((u - 0.35) / 0.65));
      waveBody.color.setHex(element.base); waveHeart.color.setHex(element.tip);
      waveBody.opacity = 0.95 * lit; waveHeart.opacity = 0.8 * lit;
    }
    gyre.visible = Boolean(end) && now.gyre > 0.01;
    if (gyre.visible) {
      // (it goes with him, half a turn from the blade)
      end(gyre.position, 0); end(_way, 1).sub(gyre.position);
      gyre.rotation.set(0, -Math.atan2(_way.x, -_way.z) - (spinHeading(time) + 180) * Math.PI / 180, 0);
      gyre.position.y -= 0.34; gyre.scale.setScalar(1.55);
      gyreLight.opacity = 0.85 * now.gyre; gyreHeart.opacity = 0.5 * now.gyre;
    }
    ring.visible = Boolean(round);
    if (round) {
      const u = now.ring / RING_SEC, far = 1 - (1 - u) ** 2;
      ring.position.copy(round.eye); ring.position.y -= 0.6; ring.scale.setScalar(1.25 + 1.75 * far);
      ringLight.color.setHex(CHIVALRY_GOLD.base).lerp(_wake, smooth(u)); ringLight.opacity = 0.85 * (1 - smooth(u));
    }
    settle();
  };
  const _wake = new THREE.Color(CHIVALRY_GOLD.wake);
  let shown = null;

  return {
    ribbons: ribbons.map((each) => each.mesh), thrown,
    lance, charge,
    /** The steel's tip as it is drawn, in the world: where a spell comes off it. */
    tip: (target = new THREE.Vector3()) => (socket ? socket.localToWorld(target.copy(line.tip)) : null),
    /** time: seconds into the chain (null: no chain), who: { spell, preparedSpells }, the knight's own; strikes: how many were struck, once let go;
     *  weather: the element a Disaster of all five has left for the next cut (weatheredBlade.mjs), lit on the steel. */
    set(time, who, timeSec, { dt = null, strikes = Infinity, weather = null } = {}) {
      const now = chivalryLights(time ?? NaN, strikes), element = ELEMENT_LIGHT[elementalSlash(slashSpell(who)).id];
      showThrown(now, bladeSpell(who), element, time);
      if (now.ribbon && now.ribbon !== shown) { for (const more of [wide, stand]) { more.reset(); more.tint(now.ribbon === 'slash' ? element : CHIVALRY_GOLD); } ribbon.reset(); ribbon.tint(now.ribbon === 'slash' ? element : now.ribbon === 'stab' ? PROWESS_LIGHT : CHIVALRY_GOLD); }
      if (now.ribbon) shown = now.ribbon;
      ribbon.set(Boolean(now.ribbon), timeSec, { dt, interrupted: time === null });
      for (const more of [wide, stand]) more.set(now.ribbon === 'slash' || now.ribbon === 'spin', timeSec, { dt, interrupted: time === null });
      const waiting = weather && now.charge < 0.6 ? ELEMENT_LIGHT[weather] : null, lift = waiting ? 0.6 + 0.12 * Math.sin(timeSec * 5) : now.charge;
      charge.visible = lift > 0.01;
      // (the element swells on the steel as the slash comes round with it)
      const swell = waiting || now.prowess ? 1 : 1 + 0.9 * now.charge * smooth(((time ?? 0) - (C2 - 0.3)) / 0.26);
      charge.scale.set(swell, sheathed * (waiting ? 1 : 0.3 + 0.7 * now.gathered), swell);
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
    reset() { for (const each of ribbons) each.reset(); lance.visible = charge.visible = thrown.visible = false; out.burst = out.wave = out.ring = null; shown = null; },
    dispose() {
      for (const each of ribbons) each.dispose(); thrown.removeFromParent(); flash.material.dispose();
      for (const group of [wave, ring, gyre, ...rings]) for (const mesh of group.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
      lance.removeFromParent(); charge.removeFromParent();
      for (const mesh of [lanceBody, lanceHeart, sheath, heart]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      glint.material.dispose();
    },
  };
}
