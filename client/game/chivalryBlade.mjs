// The light on the sword through Spells & Chivalry's chain (chivalryChain.mjs), in both views, on the chain's own clock:
//   the stab    the knight's Prowess: the steel heats from the guard up as he coils, goes white as he thrusts, and the
//               blade itself is drawn out (hotBlade.mjs: the real blade's own shape) as far as the stab really reaches
//               (CHIVALRY_STRIKES). The arm and the sword go no further than they ever do: this is what carries the point
//               the rest of the way, and how someone backing away sees what is about to catch them. Then it goes out from
//               the guard on, and the steel under it cools through orange back to steel
//   the slash   the spell in hand gathers along the blade as it is wound up, the cut draws a wide arc of it, and as it
//               crosses the aim a crescent of it is thrown off the edge, with the spell itself (castFromBlade)
//               (the slash's blade and the spin's are hot too, in their own colours, and drawn out as far as each of them cuts)
//   the spin    a ribbon of gold and cyan right round the knight, with a streak of cyan going round opposite the
//               blade (the dust it draws up: Effects.spinScour)
// Each is there for its strike and gone. Only that knight's sword.
import * as THREE from 'three';
import { CHAMPION } from '../../shared/src/champion.mjs';
import { spinHeading } from './chivalryChain.mjs';
import { CHIVALRY_STRIKES, ELEMENTAL_SLASH, SPIN, STAB, SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { bladeSpell, elementalSlash, slashSpell } from '../../shared/src/chivalryElements.mjs';
import { spellFor } from '../../shared/src/spells.mjs';
import { shaftTexture, starTexture } from './softTextures.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';
import { bladeShape, drawOut, hotMetal } from './hotBlade.mjs';
import { createWhirlBlade, whirlRibbonTexture } from './whirlBlade.mjs';

const [C1, C2, C3] = SWORD_STRIKE_TIMES;
/** What each light is made of: the ribbon's edge, its body and the wake it dies into. */
export const CHIVALRY_GOLD = Object.freeze({ tip: 0xffcf5c, base: 0xffa024, wake: 0x2fb4cc });
/** A champion of Stabborn's (shared/src/champion.mjs): gold inside violet, whichever strike it is and whatever spell goes with it. */
export const CHAMPION_LIGHT = Object.freeze({ tip: 0xffc548, base: 0x8a35ff, wake: 0x5a16c8 });
/** Prowess: amber, the colour its meter burns (playability.css), between Fireball's red and Lightning's yellow. */
export const PROWESS_LIGHT = Object.freeze({ tip: 0xffd07a, base: 0xff9a26, wake: 0xa8480a });
export const ELEMENT_LIGHT = Object.freeze({
  fire: Object.freeze({ tip: 0xffb347, base: 0xff5a12, wake: 0x9c1c06 }),
  frost: Object.freeze({ tip: 0xc9f4ff, base: 0x54c8ff, wake: 0x2566b8 }),
  gale: Object.freeze({ tip: 0xe4ffef, base: 0x8fe0b2, wake: 0x55a07d }),
  steel: Object.freeze({ tip: 0xffffff, base: 0xcfe0ee, wake: 0x6d869c }),
  lightning: Object.freeze({ tip: 0xfff08a, base: 0xffc414, wake: 0xa06a0a }),
  life: Object.freeze({ tip: 0xff8a72, base: 0xff2a1c, wake: 0x7a0c0c }), // (Let Life Loose, while it still takes)
  endhanced: Object.freeze({ tip: 0xdcc8ff, base: 0x7a35f0, wake: 0x2e1070 }), // (Endhance, with a full measure kept by)
  prowess: PROWESS_LIGHT, // (More Prowess to You, waiting for its blow)
});

// how long each thing thrown off the blade is seen for (seconds)
const TEAR_SEC = 0.07, WAVE_SEC = 0.36, LANCE_SEC = 0.4;
/** How fast a slash's crescent goes (m/s): with the spell it was cast with, or on a little way and out, if it carries none away. */
const waveSpeed = (spell) => { const { speed, kind } = spellFor(spell); return speed ?? (kind === 'cone' ? 20 : kind === 'line' ? 34 : 7); };

// the most a slash or a spin draws the blade out by (times its own length; my own arms' sword is close to my eyes, and
// any longer fills the view)
const LONGEST = 2.4, LONGEST_IN_VIEW = 2;

const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/**
 * The lights `time` seconds into the chain: { ribbon ('stab' | 'slash' | 'spin' | null), lance (0..1, how far of its way
 * it is thrown), lanceTail (0..1, how far its near end has followed), lanceLight (0..1), torn (seconds since it broke from
 * the steel), wave (seconds since the slash threw its crescent; null when none is out), gyre (0..1: the streak opposite the spinning blade), charge (0..1: the light along the blade: Prowess for the stab, then the element),
 * gathered (0..1: how far up the blade from the guard it has come), heat (0..1: how hot the steel itself is, cooling after
 * each blow), stretch (0..1: how far the slash and the spin have drawn it out) }.
 * strikes: how many were struck, for a chain let go: none past those is lit. Pure.
 */
export function chivalryLights(time, strikes = Infinity) {
  const out = { ribbon: null, lance: 0, lanceTail: 0, lanceLight: 0, torn: 0, charge: 0, heat: 0, stretch: 0, gathered: 1, wave: null, gyre: 0 };
  if (!Number.isFinite(time) || time < 0) return out;
  const spin = CHIVALRY_STRIKES[SPIN];
  if (time >= C1 - 0.14 && time <= C1 + 0.04) out.ribbon = 'stab';
  else if (strikes > 1 && time >= C2 - 0.15 && time <= C2 + 0.17) out.ribbon = 'slash';
  else if (strikes > 2 && time >= C3 - spin.early && time <= C3 + spin.late + 0.04) out.ribbon = 'spin';
  const stab = CHIVALRY_STRIKES[STAB], since = time - (C1 - stab.early);
  // (out in three frames, held as long as it can still catch anyone, then gone after its own point)
  if (since >= 0 && since < LANCE_SEC) { const held = stab.early + stab.live; out.torn = since; out.lance = 1 - (1 - Math.min(1, since / TEAR_SEC)) ** 2; out.lanceTail = smooth((since - held) / 0.2); out.lanceLight = 1 - smooth((since - held) / (LANCE_SEC - held)); }
  const outFor = (from, life) => (time >= from && time < from + life ? time - from : null);
  if (strikes > 1) out.wave = outFor(C2, WAVE_SEC);
  if (strikes > 2) { out.gyre = smooth((time - (C3 - spin.early)) / 0.08) * (1 - smooth((time - (C3 - 0.06)) / 0.16)); }
  out.charge = Math.max(smooth((time - (C1 - 0.3)) / 0.16) * (1 - smooth((time - (C1 + 0.02)) / 0.16)), (strikes > 1 ? smooth((time - SWORD_CHAIN.starts[1]) / 0.28) : 0) * (1 - smooth((time - (C2 + 0.12)) / 0.2)));
  // the steel: heated from the guard up as he coils, white as it goes, and cooling behind it
  const blow = (from, full, to, gone) => smooth((time - from) / (full - from)) * (1 - smooth((time - to) / (gone - to)));
  out.heat = Math.max(0.62 * blow(C1 - 0.3, C1 - 0.12, C1 - 0.09, C1 + 0.03), blow(C1 - stab.early - 0.03, C1 - stab.early, C1 + 0.1, SWORD_CHAIN.starts[1] + 0.02),
    strikes > 1 ? blow(SWORD_CHAIN.starts[1], C2 - 0.12, C2 + 0.1, C2 + 0.42) : 0, strikes > 2 ? blow(C3 - spin.early - 0.04, C3 - 0.16, C3 + 0.1, C3 + 0.46) : 0);
  out.stretch = Math.max(strikes > 1 ? blow(C2 - 0.16, C2 - 0.05, C2 + 0.08, C2 + 0.24) : 0, strikes > 2 ? blow(C3 - spin.early, C3 - 0.12, C3 + 0.08, C3 + 0.26) : 0);
  out.metal = time < SWORD_CHAIN.starts[1] ? 'prowess' : time < C3 - spin.early - 0.04 || strikes < 3 ? 'element' : 'gold';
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
// a streak going round to the right, 1 m out, its head at -z (drawn to a point: it was a slab with a square front) and `long` radians of it behind: standing, so it is seen edge on
const streak = (long, tall) => sheets([arc(30, 0, long, (a) => [[-1, 0], [-0.2, 0.7], [0, 1], [0.2, 0.7], [1, 0]].map(([up, b]) => [-Math.sin(a), up * tall * Math.min(1, a / 0.55) ** 0.8 * (1 - 0.7 * a / long), -Math.cos(a), b * (1 - a / long) ** 1.3]))]);
// a band standing right round the knight, seen from outside, turned away in a hard upright edge at either side: this
// has it go out as it turns edge on
const thinning = (material) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFromEye;').replace('#include <project_vertex>', '#include <project_vertex>\nvFromEye = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFromEye;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(0.12, 0.75, abs(dot(normalize(cross(dFdx(vFromEye), dFdy(vFromEye))), normalize(vFromEye))));\n#include <opaque_fragment>');
  };
  return material;
};
// a slash's crescent is two sheets, and only the standing one bends round to such an edge: the one lying along the cut
// is seen nearly edge on from his own eyes, and is left as it is
const thinningUpright = (material) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFromEye;\nvarying vec3 vOwn;').replace('#include <project_vertex>', '#include <project_vertex>\nvFromEye = mvPosition.xyz; vOwn = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFromEye;\nvarying vec3 vOwn;')
      .replace('#include <opaque_fragment>', 'float turned = abs(dot(normalize(cross(dFdx(vFromEye), dFdy(vFromEye))), normalize(vFromEye)));\nfloat lies = step(0.5, abs(normalize(cross(dFdx(vOwn), dFdy(vOwn))).y));\ndiffuseColor.a *= max(lies, smoothstep(0.05, 0.55, turned));\n#include <opaque_fragment>');
  };
  return material;
};
const glow = (color, blending = THREE.AdditiveBlending) => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false });
const light = (color, kind, blending = THREE.AdditiveBlending) => new THREE.MeshBasicMaterial({ color, map: typeof document === 'undefined' ? null : shaftTexture(kind), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending, toneMapped: false });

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
  const kept = new THREE.Group(), ring = cutMark(0.01), sheet = shaft(0.1);
  for (const blending of [THREE.NormalBlending, THREE.AdditiveBlending]) kept.add(new THREE.Mesh(ring, glow(0xffffff, blending)), new THREE.Mesh(sheet, light(0xffffff, 'shaft', blending)));
  // (the bands that go out as they turn edge on are a shader of their own, with the ribbon's picture and without)
  const band = thinning(glow(0xffffff)); band.map = typeof document === 'undefined' ? null : whirlRibbonTexture();
  kept.add(new THREE.Mesh(ring, thinning(glow(0xffffff))), new THREE.Mesh(ring, thinningUpright(glow(0xffffff))), new THREE.Mesh(ring, band));
  kept.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: typeof document === 'undefined' ? null : starTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  kept.add(new THREE.Mesh(ring, hotMetal()));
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
  // (measured with the sword the right way about, however he has it just now: looseSword.mjs)
  const hold = instance?.animator?.swordHold, reversed = hold?.reversed ?? 0;
  if (reversed > 0) hold.reverse(0);
  const line = drawnBlade(instance, socket, blade), shape = bladeShape(instance, socket, line, PAST_GUARD);
  if (reversed > 0) hold.reverse(reversed);
  const ribbon = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.2, line });
  ribbon.mesh.name = 'ChivalryRibbon';
  const lance = new THREE.Group(); lance.name = 'ChivalryLance'; lance.visible = false;
  // the blade itself, white-hot: laid on the steel (heated, and drawn out a little by the slash and the spin), and drawn
  // out of it by the stab all the way to where that ends
  const steelHot = new THREE.Mesh(shape.geometry, hotMetal()), lanceBody = new THREE.Mesh(shape.geometry.clone(), hotMetal());
  steelHot.name = 'ChivalrySteel'; steelHot.userData.long = shape.long; steelHot.position.copy(shape.foot); steelHot.quaternion.copy(shape.turn); steelHot.visible = false; socket?.add?.(steelHot);
  const lanceHeart = new THREE.Mesh(shaft(0.62), light(PROWESS_LIGHT.base, 'shaft'));
  // a glint where the stab ends: from behind the sword, looking down its length, the lance itself is hardly seen
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ color: PROWESS_LIGHT.tip, map: typeof document === 'undefined' ? null : starTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glint.frustumCulled = false; glint.renderOrder = 16;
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
  for (const mesh of [steelHot, lanceBody, lanceHeart, sheath, heart]) { mesh.frustumCulled = false; mesh.renderOrder = 15; }
  // the slash and the spin are wider than the steel: a second ribbon, out past the point
  const wide = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.26, line: { foot: line.foot.clone().lerp(line.tip, 0.55), tip: line.foot.clone().lerp(line.tip, 1.3) }, strength: 0.38, pinch: 0.07 });
  wide.mesh.name = 'ChivalryArc';
  // (the others lie in the plane of the cut: looked at along it there is nothing of them to see. This one stands up out
  // of it, at the point, as tall as a hand's length)
  const stand = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.24, line: { foot: line.tip.clone().addScaledVector(line.flat, -0.23), tip: line.tip.clone().addScaledVector(line.flat, 0.23) }, strength: 1.1, pinch: 0.07 });
  stand.mesh.name = 'ChivalryBand'; thinning(stand.mesh.material);
  // a champion's strikes leave their mark: the way the blade went hangs in the air after it, and there is a burst of light
  // about the blade itself as it goes
  const trace = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: over ? 0.55 : 0.8, line: { foot: line.foot.clone().lerp(line.tip, 0.3), tip: line.foot.clone().lerp(line.tip, 1.45) }, strength: over ? 0.5 : 0.8, pinch: 0.1 });
  trace.mesh.name = 'ChivalryTrace'; trace.tint({ tip: CHAMPION_LIGHT.tip, base: CHAMPION_LIGHT.base, wake: CHAMPION_LIGHT.wake });
  const burst = new THREE.Sprite(new THREE.SpriteMaterial({ color: CHAMPION_LIGHT.base, map: typeof document === 'undefined' ? null : starTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const burstHeart = new THREE.Sprite(burst.material.clone()); burstHeart.material.color.setHex(CHAMPION_LIGHT.tip);
  for (const each of [burst, burstHeart]) { each.name = 'ChivalryBurst'; each.visible = false; each.frustumCulled = false; each.renderOrder = 14; trailParent?.add?.(each); }
  // Solid, socket-bound extension. Unlike the lance it has no independent
  // flight, glowing core, particles or tail.
  const projection = new THREE.Mesh(shape.geometry.clone(), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `attribute vec3 look; varying vec3 bevel;
      void main(){ bevel=look; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 bevel;
      void main(){
        vec3 violet = mix(vec3(.14,.012,.55),vec3(.54,.09,1.),bevel.x);
        gl_FragColor=vec4(mix(violet,vec3(1.,.91,.61),smoothstep(.57,.79,bevel.x)),1.);
        #include <colorspace_fragment>
      }`,
  }));
  projection.name = 'ParagonePoint';
  projection.frustumCulled = false;
  projection.visible = false;
  trailParent?.add(projection);
  let struck = null, goneAt = -Infinity, stabAt = null;
  const ribbons = [ribbon, wide, stand, trace];
  // what is thrown off the blade goes on through the world, wherever the knight turns after it
  const thrown = new THREE.Group(); thrown.name = 'ChivalryThrown'; thrown.visible = false; trailParent?.add?.(thrown);
  const piece = (geometry, materials) => { const group = new THREE.Group(); for (const material of materials) { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 15; group.add(mesh); } group.visible = false; thrown.add(group); return group; };
  const waveBody = thinningUpright(glow(0xffffff, THREE.NormalBlending)), waveHeart = thinningUpright(glow(0xffffff));
  const wave = piece(crescent(0.8, 0.52), [waveBody, waveHeart]);
  const gyreLight = thinning(glow(0x4fd6ee, THREE.NormalBlending)), gyreHeart = thinning(glow(0xbff6ff)), gyre = piece(streak(2.3, 0.16), [gyreLight, gyreHeart]);
  // (where each was let go from, and which way, in the world)
  const out = { wave: null };
  const letGo = (name, since) => {
    if (since === null) { out[name] = null; return null; }
    if (!out[name] && end) { const eye = end(new THREE.Vector3(), 0); out[name] = { eye, way: end(new THREE.Vector3(), 1).sub(eye).normalize() }; }
    return out[name];
  };
  // (the thrown group lies on the world's own axes, whatever it hangs from)
  const settle = () => { const parent = thrown.parent; if (!parent) return; parent.updateWorldMatrix(true, false); thrown.matrixAutoUpdate = false; thrown.matrix.copy(parent.matrixWorld).invert(); thrown.updateMatrixWorld(true); };
  const showThrown = (now, spell, element, time, champion) => {
    const flown = letGo('wave', now.wave);
    thrown.visible = Boolean(flown || (end && now.gyre > 0.01));
    if (!thrown.visible) return;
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
      gyre.position.y -= over ? 0.5 : 0.34; gyre.scale.set(1.55, over ? 0.75 : 1.55, 1.55);
      gyreLight.color.setHex(champion ? CHAMPION_LIGHT.base : 0x4fd6ee); gyreHeart.color.setHex(champion ? CHAMPION_LIGHT.tip : 0xbff6ff);
      gyreLight.opacity = 0.85 * now.gyre; gyreHeart.opacity = 0.5 * now.gyre;
    }
    settle();
  };
  // how many times its own length the blade is drawn out to, for its point to be `reach` metres from his eyes: where
  // the server's cut ends (never so far that it is no longer a sword)
  const drawnTo = (reach) => {
    if (!end || !socket) return 1.4;
    socket.localToWorld(_grip.copy(line.foot)); socket.localToWorld(_tip.copy(line.tip)); end(_from, 0);
    const long = _tip.distanceTo(_grip); _way.copy(_tip).sub(_grip).divideScalar(long || 1); _from.sub(_grip);
    const nearest = _from.dot(_way), short = _from.lengthSq() - nearest * nearest;
    return THREE.MathUtils.clamp((nearest + Math.sqrt(Math.max(0, reach * reach - short))) / long, 1.15, over ? LONGEST_IN_VIEW : LONGEST);
  };
  let shown = null;

  return {
    ribbons: ribbons.map((each) => each.mesh), thrown,
    lance, projection, charge, steel: steelHot,
    /** The steel's tip as it is drawn, in the world: where a spell comes off it. */
    tip: (target = new THREE.Vector3()) => (socket ? socket.localToWorld(target.copy(line.tip)) : null),
    /** time: seconds into the chain (null: no chain), who: { spell, preparedSpells }, the knight's own; strikes: how many were struck, once let go;
     *  weather: the element a Disaster of all five has left for the next cut (weatheredBlade.mjs), lit on the steel; share: how much of that light there is. */
    set(time, who, timeSec, { dt = null, strikes = Infinity, weather = null, share = 1 } = {}) {
      const now = chivalryLights(time ?? NaN, strikes), champion = Boolean(who?.ultimateState?.champion), element = champion ? CHAMPION_LIGHT : ELEMENT_LIGHT[elementalSlash(slashSpell(who)).id];
      const gold = champion ? CHAMPION_LIGHT : CHIVALRY_GOLD, prowess = champion ? CHAMPION_LIGHT : PROWESS_LIGHT;
      // (a champion's chain hurries through the blow and lingers after it: what is thrown off it goes at its own speed)
      const stabbing = champion && time != null && time >= C1 - CHIVALRY_STRIKES[STAB].early && time < SWORD_CHAIN.starts[1];
      if (!stabbing) stabAt = null;
      else stabAt ??= timeSec;
      if (champion) {
        now.wave = null; // the travelling front arrives from the authority
        now.lanceLight = 0;
        if (now.ribbon === 'stab') now.ribbon = null;
      }
      projection.visible = Boolean(socket && projection.parent && stabbing && timeSec - stabAt < CHAMPION.projectionSec);
      if (champion && now.ribbon && now.ribbon !== struck) goneAt = timeSec; struck = now.ribbon; const since = champion ? timeSec - goneAt : Infinity;
      // (white-gold for as long as he is hit by it to see, then out through violet)
      if (champion && since < 0.55) { now.heat = Math.max(now.heat, 1 - smooth((since - 0.16) / 0.39)); now.gathered = 1; now.charge = Math.max(now.charge, 1 - smooth((since - 0.2) / 0.35)); }
      trace.set(champion && Boolean(now.ribbon), timeSec, { dt, interrupted: time === null && since > 1 });
      burst.visible = burstHeart.visible = Boolean(socket) && since < 0.42;
      if (burst.visible) {
        socket.localToWorld(_grip.copy(line.foot)); socket.localToWorld(_tip.copy(line.tip)); _from.copy(_grip).lerp(_tip, 0.7); burst.parent?.worldToLocal(_from);
        const u = since / 0.42, lit = Math.min(1, since / 0.035) * (1 - smooth(u)), size = (over ? 0.9 : 1.9) * (0.5 + 0.9 * (1 - (1 - u) ** 3));
        burst.position.copy(_from); burstHeart.position.copy(_from); burst.scale.setScalar(size); burstHeart.scale.setScalar(size * 0.5); burst.material.opacity = (over ? 0.55 : 0.8) * lit; burstHeart.material.opacity = 0.6 * lit;
      }
      showThrown(now, bladeSpell(who), element, time, champion);
      if (now.ribbon && now.ribbon !== shown) { for (const more of [wide, stand]) { more.reset(); more.tint(now.ribbon === 'slash' ? (champion ? ELEMENT_LIGHT[elementalSlash(slashSpell(who)).id] : element) : gold); } ribbon.reset(); ribbon.tint(now.ribbon === 'slash' ? element : now.ribbon === 'stab' ? prowess : gold); }
      if (now.ribbon) shown = now.ribbon;
      ribbon.set(Boolean(now.ribbon), timeSec, { dt, interrupted: time === null });
      for (const more of [wide, stand]) more.set(now.ribbon === 'slash' || now.ribbon === 'spin', timeSec, { dt, interrupted: time === null });
      const waiting = weather && now.charge < 0.6 ? ELEMENT_LIGHT[weather] : null, lift = waiting ? (0.6 + 0.12 * Math.sin(timeSec * 5)) * share : now.charge;
      charge.visible = lift > 0.01;
      // (the element swells on the steel as the slash comes round with it)
      const swell = waiting || now.prowess ? 1 : 1 + 0.9 * now.charge * smooth(((time ?? 0) - (C2 - 0.3)) / 0.26);
      charge.scale.set(swell, sheathed * (waiting ? 1 : 0.3 + 0.7 * now.gathered), swell);
      const lit = waiting ?? (now.prowess ? prowess : element);
      sheath.material.color.setHex(lit.base); heart.material.color.setHex(lit.tip);
      // (the steel under it is hot already: this is only the glow about it, where there is no weather to show)
      const about = waiting || champion ? 1 : 1 - 0.75 * now.heat;
      // (a champion's is round the hot steel and not over it: gold inside violet)
      sheath.renderOrder = champion && !waiting ? 14 : 15;
      sheath.material.opacity = 0.9 * lift * about; heart.material.opacity = 0.8 * lift * about * (0.8 + 0.2 * Math.sin(timeSec * 31));
      steelHot.visible = now.heat > 0.01;
      if (steelHot.visible) {
        const metal = now.metal === 'element' ? element : now.metal === 'gold' ? gold : prowess, { uniforms } = steelHot.material;
        uniforms.base.value.setHex(metal.base); uniforms.tip.value.setHex(metal.tip); uniforms.heat.value = now.heat; uniforms.front.value = now.prowess ? 1.25 * now.gathered : 1.25;
        const longer = now.stretch > 0 ? drawnTo(CHIVALRY_STRIKES[now.metal === 'gold' ? SPIN : ELEMENTAL_SLASH].reach) - 1 : 0;
        steelHot.scale.set(1.08 + 0.95 * now.stretch, shape.long * (1 + longer * now.stretch), 1.5 + 0.7 * now.stretch);
      }
      lance.visible = Boolean(socket && lance.parent) && now.lanceLight > 0.01;
      if (!lance.visible && !projection.visible) return;
      socket.localToWorld(_grip.copy(line.foot)); socket.localToWorld(_tip.copy(line.tip));
      // (all of it in the frame the lance hangs in: it leaves the guard along the steel, and bends the little there is
      // between the way the sword points and the aim)
      lance.parent.updateWorldMatrix(true, false); lance.parent.worldToLocal(_grip); lance.parent.worldToLocal(_tip);
      _way.copy(_tip).sub(_grip).normalize();
      if (end) lance.parent.worldToLocal(end(_from, CHIVALRY_STRIKES[STAB].reach)); else _from.copy(_grip).addScaledVector(_way, 2.6);
      if (!champion) _from.sub(_tip).multiplyScalar(now.lance).add(_tip);
      socket.getWorldQuaternion(_q).multiply(shape.turn).premultiply(_aim.copy(lance.parent.getWorldQuaternion(_aim)).invert());
      // (it swells as it goes, and is drawn thin as it dies)
      // (from inside the helm it is turned to show its flat: along the aim it is seen so nearly end on)
      if (over && end) lance.parent.worldToLocal(end(_eye, 0)).sub(_tip).cross(_way).normalize(); else _eye.set(1, 0, 0).applyQuaternion(_q);
      if (projection.visible) {
        // Start inside the enhanced steel, ending precisely at the aim endpoint.
        _tip.lerp(_grip, 0.18);
        drawOut(shape, projection.geometry, { foot: _tip, along: _way, point: _from, across: _eye, broad: 1.85, thick: 1.6 });
        return;
      }
      const kick = Math.exp(-now.torn / 0.07), thin = 1 - 0.55 * smooth(now.lanceTail);
      drawOut(shape, lanceBody.geometry, { foot: _grip, along: _way, point: _from, across: _eye, broad: (over ? 4 : 3.2) * (1 + 0.45 * kick) * thin, thick: 2.2 * thin });
      const { uniforms } = lanceBody.material;
      uniforms.base.value.setHex(prowess.base); uniforms.tip.value.setHex(prowess.tip); lanceHeart.material.color.setHex(prowess.base); glint.material.color.setHex(prowess.tip);
      uniforms.heat.value = 0.35 + 0.65 * now.lanceLight; uniforms.strength.value = Math.min(1, now.lanceLight * 1.6); uniforms.tail.value = -0.2 + 1.15 * now.lanceTail;
      const far = _from.distanceTo(_grip);
      lanceHeart.position.copy(_grip); lanceHeart.quaternion.setFromUnitVectors(UP, _way.copy(_from).sub(_grip).normalize());
      lanceHeart.scale.set(1 + 0.7 * kick, far * 1.02, 1 + 0.7 * kick); lanceHeart.material.opacity = 0.7 * now.lanceLight * (1 - now.lanceTail);
      glint.position.copy(_from); glint.scale.setScalar((over ? 0.4 : 0.5) * (0.6 + 0.9 * kick)); glint.material.opacity = 0.8 * now.lanceLight * now.lance;
    },
    reset() { for (const each of ribbons) each.reset(); projection.visible = lance.visible = charge.visible = steelHot.visible = thrown.visible = burst.visible = burstHeart.visible = false; out.wave = null; shown = struck = stabAt = null; goneAt = -Infinity; },
    dispose() {
      for (const each of ribbons) each.dispose(); thrown.removeFromParent();
      for (const group of [wave, gyre]) for (const mesh of group.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
      for (const each of [burst, burstHeart]) { each.removeFromParent(); each.material.dispose(); } projection.removeFromParent(); projection.geometry.dispose(); projection.material.dispose(); lance.removeFromParent(); charge.removeFromParent(); steelHot.removeFromParent();
      for (const mesh of [steelHot, lanceBody, lanceHeart, sheath, heart]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      glint.material.dispose();
    },
  };
}
