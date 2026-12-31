import { BoltTrails } from './championBolt.mjs';
import { ChampionArcs } from './championArc.mjs';
import { CHAMPION_LIGHT, CHIVALRY_GOLD, ELEMENT_LIGHT, PROWESS_LIGHT, chivalryGlow, chivalryRing, cutMark, warmChivalryLights } from './chivalryBlade.mjs';
import { NUMBERS, damageNumberPalette, numberScale, placeNumber, popScale, withCarry } from './damageNumbers.mjs';
import { WebbedGround, Trenches } from './brokenGround.mjs';
import { FallShaft, SwallowingHole } from './abyssPit.mjs';
import { AirWake } from './airWake.mjs';
import { webReach } from '../../shared/src/rupture.mjs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { appUrl } from '../appUrl.mjs';
import { impactWorldPresentation, sampleTrailSegment, transientScale } from './effectTrail.mjs';
import { puffTexture, starTexture, windStreakTexture } from './softTextures.mjs';
import {
  GALE_VOLUME, createWindConeMaterial, createWindRibbonMaterial, createWindWaveMaterial, createWindWispMaterial, galeVolumeAt, windConeGeometry,
  windRibbonGeometry, windWaveGeometry, windWispGeometry,
} from './galeVolume.mjs';
import { SPELLS } from '../../shared/src/spells.mjs';
import { createGaleOrb } from './galeOrb.mjs';
import { everywhere } from './viewLayers.mjs';
import { createBlastFrontMaterial, createElementalOrb } from './elementalOrb.mjs';
import { chillPresentation, elementalProfile, gatherEnvelope } from './elementalVfxModel.mjs';
import { LIGHT_POOL_SIZE, LightPool } from './lightPool.mjs';
import { createConductDischarge, updateConductAppearance } from './ConductVisuals.mjs';
import { HealShimmers } from '../worlds/healShimmer.mjs';
import { BodyFire, FireBurst, warmFireKit, wingsMesh } from '../worlds/fireKit.mjs';
import { CONJURED } from '../../shared/src/spells.mjs';
import { warmBladeShards } from './obsidianBlade.mjs';
import { warmVortexTrail } from './vortexBlade.mjs';
import { Blast, GroundSkin, IceBurst, warmElementKit } from './elementKit.mjs';
import { SpellFires, boltFire } from './spellFires.mjs';

const MAX_TRANSIENTS = 260;
const DAMAGE_NUMBER_BASE_SCALE = 1.22;

// how each spell looks: fire is orange and throws embers; frost is ice-blue and throws shards
const SPELL_LOOKS = Object.freeze({
  fireball: { core: 0xffe0a3, emissive: 0xff641c, shell: 0xff7a2a, heart: 0xffe6a8, light: 0xff6b24, bits: [0xffb13b, 0xff6328], flash: 0xff8a2b, burst: 0xffd18a, ring: 0xff9a3c, cloud: 0x6b5a4c },
  coreflagration: { core: 0xfff4d0, emissive: 0xff4800, shell: 0xff5a18, heart: 0xfff0b0, light: 0xff6a1e, bits: [0xff9a28, 0x483224], flash: 0xffc870, burst: 0xff8a30, ring: 0xff7820, cloud: 0x4a3c32 },
  cannonize: { core: 0xfff4d2, emissive: 0xffa02c, shell: 0xffc25a, heart: 0xfff2cc, light: 0xffa040, bits: [0x4a4542, 0xffc25a], flash: 0xffd9a0, burst: 0xffe3b0, ring: 0xffcf80, cloud: 0xb8aea0 },
  frostfire: { core: 0xe9fcff, emissive: 0x3fb8ff, shell: 0x86dcff, heart: 0xf4fdff, light: 0x5cc8ff, bits: [0xd9f6ff, 0x7fd0ff], flash: 0x8fdcff, burst: 0xe6fbff, ring: 0x7fd6ff, cloud: 0xdff4ff },
  // wind: white air with the faintest sage in it, never an elemental green
  gale: { core: 0xf4f7f2, emissive: 0xdfe8dc, shell: 0xe8efe6, heart: 0xffffff, light: 0xe2ebe0, bits: [0xf2f5ef, 0xd8e2d4], flash: 0xe8f0e6, burst: 0xf5f8f3, ring: 0xdbe5d8, cloud: 0xe9eee6 },
});
// (what a Ballet throws in ice is drawn as Frostfire, at its own size)
const drawnAs = (spell) => CONJURED[spell]?.cold ? 'frostfire' : spell;
const lookFor = (spell) => SPELL_LOOKS[drawnAs(spell)] ?? SPELL_LOOKS.fireball;

// A crescent ribbon in the XY plane, centred on the origin: width swells to its middle and tapers to both points;
// vertex brightness is hottest on the outer (cutting) edge and fades toward the tips.
function crescentGeometry({ radius, width, arc, segments }) {
  const positions = [];
  const colors = [];
  const indices = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const angle = -arc / 2 + arc * t;
    const swell = Math.sin(Math.PI * t);
    const inner = radius - width * swell;
    const tip = Math.pow(swell, 0.6);
    positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    colors.push(tip, tip * 0.96, tip * 0.86);
    positions.push(Math.cos(angle) * inner, Math.sin(angle) * inner, 0);
    colors.push(tip * 0.55, tip * 0.4, tip * 0.18);
    if (i < segments) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  // the middle of the cutting edge sits on the origin, so the slash passes through the point of impact
  geometry.translate(-radius, 0, 0);
  return geometry;
}

// Shared authored mesh; instances are cloned into each projectile. A faceted stone keeps it visible if the asset fails.
let coreflagrationAssetPromise = null;
function createCoreflagrationOrb() {
  const group = new THREE.Group();
  const fallbackGeometry = new THREE.IcosahedronGeometry(0.31, 0);
  const fallbackMaterial = new THREE.MeshStandardMaterial({ color: 0x342822, emissive: 0x803014, emissiveIntensity: 0.6, flatShading: true });
  const fallback = new THREE.Mesh(fallbackGeometry, fallbackMaterial);
  group.add(fallback);
  // The ground about it cracks open to exactly as far as it will reach, from the moment it lies there (nothing of it
  // waits for the model to load). It lies on the ground under the core, not at the core's own height.
  const warning = new GroundSkin('fire', { radius: SPELLS.coreflagration.radius, skin: 'fuse', lift: 0.03, seed: Math.random() * 9 });
  warning.mesh.visible = false;
  group.add(warning.mesh);
  let model = null;
  let ring = null;
  let wake = null;
  let mixer = null;
  let clips = [];
  let activePhase = null;
  let action = null;
  group.userData.setGround = (drop) => { warning.mesh.position.y = -drop; };
  group.userData.corePhase = 'airborne';
  group.userData.coreProgress = 0;
  group.userData.setCorePhase = (phase, progress) => {
    group.userData.corePhase = phase;
    group.userData.coreProgress = progress;
    if (mixer && activePhase !== phase) {
      mixer.stopAllAction();
      const clip = clips.find(c => c.name.startsWith(phase === 'armed' ? '02_' : '01_'));
      action = clip ? mixer.clipAction(clip) : null;
      if (action) {
        action.reset().setLoop(phase === 'armed' ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = phase === 'armed';
        action.play();
      }
      activePhase = phase;
    }
    if (ring) {
      // The authored warning contains opaque flame spikes. Keep the ball's animation,
      // but use the cracking ground instead, so the short fuse stays readable.
      ring.visible = false;
    }
    if (wake) wake.visible = phase !== 'armed';
    warning.mesh.visible = phase === 'armed';
  };
  group.userData.update = (t) => {
    const armed = group.userData.corePhase === 'armed';
    const progress = Math.max(0, Math.min(1, group.userData.coreProgress));
    if (mixer && action) {
      // Sample authored phases using presentation time. Countdown duration follows the authoritative fuse.
      mixer.setTime(armed ? Math.min(0.999, progress) * action.getClip().duration : t);
    } else {
      fallback.rotation.set(t * 0.8, t * 2.4, t * 1.6);
      fallback.scale.setScalar(1 + Math.sin(t * (armed ? 30 : 12)) * (armed ? 0.045 : 0.025));
    }
    if (armed) {
      // Visibly charge the core as detonation nears: incandescent heat and energetic vibration
      fallbackMaterial.emissiveIntensity = 0.6 + 1.8 * progress;
      fallbackMaterial.emissive.setHex(progress > 0.65 ? 0xffb040 : 0xd84814);
      warning.update({ time: t, left: 1, spread: 0.2 + 0.8 * progress });
      if (model) {
        const pulse = 1 + (progress > 0.35 ? Math.sin(t * (24 + progress * 24)) * (0.04 + 0.05 * progress) : 0);
        model.scale.setScalar(pulse);
      }
    }
    // The authored ring is a warning of the actual radius, never an expanding decorative hitbox.
    if (ring) ring.visible = false;
    if (!armed && model) model.scale.setScalar(1);
  };
  group.userData.dispose = () => {
    mixer?.stopAllAction();
    if (model) mixer?.uncacheRoot(model);
    fallbackGeometry.dispose();
    fallbackMaterial.dispose();
    warning.dispose();
  };
  coreflagrationAssetPromise ??= new Promise((resolve) => new GLTFLoader().load(
    appUrl('/client/assets/props/coreflagration/coreflagration-core.glb'), (gltf) => resolve(gltf),
    undefined, () => resolve(null),
  ));
  coreflagrationAssetPromise.then((asset) => {
    if (!asset || !group.parent) return;
    model = asset.scene.clone(true);
    clips = asset.animations;
    mixer = new THREE.AnimationMixer(model);
    ring = model.getObjectByName('Eruption_Threat_Ring');
    wake = model.getObjectByName('Airborne_Flame_Wake');
    group.remove(fallback);
    group.add(model);
    group.userData.setCorePhase(group.userData.corePhase, group.userData.coreProgress);
  });
  return group;
}

// a random direction thrown out of a struck face: about `away` (horizontal-ish, toward the striker) if given, else
// anywhere over the upper half; `lift` raises it
function throwDirection(away, lift = 0.6) {
  const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * lift + 0.2, Math.random() - 0.5);
  if (away) dir.add(new THREE.Vector3(away.x, 0, away.z).normalize().multiplyScalar(1.2));
  return dir.normalize();
}

// a grain of grit, a splinter or a blade of grass reaching the ground: one low skip, then it lies where it fell
function settleOnFloor(transient) {
  const { mesh, velocity } = transient;
  mesh.position.y = transient.floorY;
  if (velocity.y < -0.9) {
    velocity.set(velocity.x * 0.35, -velocity.y * 0.22, velocity.z * 0.35);
    return;
  }
  velocity.set(0, 0, 0);
  transient.gravity = 0;
  transient.spin = null;
}

const smoothly = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// everything of a great Sunder's abyss and its wake once over, so that no shader of theirs is built as it is first wanted
function warmAbyss() {
  const all = new THREE.Group(), hole = new SwallowingHole({ x: 0, y: 0, z: 0 }), shaft = new FallShaft(all), wake = new AirWake(all);
  const web = { from: Math.PI, reach: Array(40).fill(1.6) }, webbed = new WebbedGround({ x: 0, y: 0, z: 0 }, web, [0, 2, 4].map((a) => ({ dir: { x: Math.sin(a), z: Math.cos(a) }, length: 1.6, core: 1, level: 0 })), { pit: true });
  all.add(hole.group, webbed.group); all.traverse((o) => { o.visible = true; o.frustumCulled = false; }); void shaft; void wake;
  return all;
}

export class Effects {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.projectiles = new Map();
    this.gathers = new Set();
    this.chilledBodies = new Map();
    this.transients = [];
    this.heals = new HealShimmers(scene);
    this.boltTrails = new BoltTrails(scene); this.championArcs = new ChampionArcs(scene);
    this.fires = new SpellFires(scene); // the flames, wisps and sparks of thrown spells
    this.marks = []; // what blasts leave on the ground, going (#groundMark)
    this.bursts = []; // blasts of the fire kit under way (fireBurst)
    this.burning = new Map(); // the fire on each burning body (afflict)
    this.basicMaterials = new Map();

    this.emberGeometry = new THREE.BoxGeometry(0.035, 0.035, 0.11);
    this.emberMaterials = [
      new THREE.MeshBasicMaterial({ color: 0xffb13b }),
      new THREE.MeshBasicMaterial({ color: 0xff6328 }),
    ];
    this.sparkGeometry = new THREE.BoxGeometry(0.025, 0.025, 0.11);
    this.flashGeometry = new THREE.OctahedronGeometry(0.055, 0);
    this.impactFlashGeometry = new THREE.OctahedronGeometry(0.22, 0);
    this.impactRingGeometry = new THREE.TorusGeometry(0.28, 0.025, 4, 16);
    this.dashGeometry = new THREE.PlaneGeometry(0.018, 0.18);
    this.chipGeometry = new THREE.BoxGeometry(0.05, 0.02, 0.04);
    // the slash: a crescent of light, thick in the middle and tapering to points, hottest along its edge
    this.slashGeometry = crescentGeometry({ radius: 0.62, width: 0.16, arc: 2.3, segments: 28 });
    this.slashMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.hotSparkGeometry = new THREE.BoxGeometry(0.035, 0.035, 0.17);
    // wind: a streak of air (two crossed ribbons, so it reads from any side), running along its own z with its soft
    // head forward (softTextures: the streak's v runs from its tail to its head)
    this.windStreakGeometry = (() => {
      const a = new THREE.PlaneGeometry(0.05, 1.1).rotateX(Math.PI / 2);
      const b = new THREE.PlaneGeometry(0.05, 1.1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
      const merged = new THREE.BufferGeometry();
      const join = (name, size) => merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array([...a.attributes[name].array, ...b.attributes[name].array]), size));
      join('position', 3);
      join('uv', 2);
      merged.setIndex([...a.index.array, ...[...b.index.array].map((i) => i + a.attributes.position.count)]);
      a.dispose();
      b.dispose();
      return merged;
    })();
    this.windMaterial = new THREE.MeshBasicMaterial({
      map: windStreakTexture(), color: 0xf1f5ef, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    // the body of a gust (galeVolume.mjs: a cone of moving air and ribbons twisting round it; shapes made per spell),
    // a breath of air at the hand, a puff of dust (tinted by what the ground is made of) and a blade of grass torn loose
    this.windConeMaterial = createWindConeMaterial();
    this.windRibbonMaterial = createWindRibbonMaterial();
    this.windWaveMaterial = createWindWaveMaterial();
    this.windWispMaterial = createWindWispMaterial();
    this.windShapes = new Map();
    // gusts still blowing (a body each, following its caster), until they are spent
    this.gustBodies = [];
    this.windPuffMaterial = new THREE.SpriteMaterial({ map: puffTexture(), color: 0xf4f7f2, transparent: true, opacity: 0.4, depthWrite: false });
    this.dustMaterials = new Map(Object.entries({ stone: 0xd9d4c8, grass: 0xc2c29a, earth: 0xc9b390 }).map(([surface, color]) => [
      surface, new THREE.SpriteMaterial({ map: puffTexture(), color, transparent: true, opacity: 0.34, depthWrite: false }),
    ]));
    this.grassGeometry = new THREE.PlaneGeometry(0.025, 0.09);
    this.grassMaterials = [0x7f9a4a, 0x9bb25c].map((color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));

    this.dashMaterial = new THREE.MeshBasicMaterial({
      color: 0xb9eaff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.blastGeometry = new THREE.IcosahedronGeometry(0.5, 2);
    this.groundRingGeometry = new THREE.RingGeometry(0.8, 1, 40);
    this.blastFrontGeometry = new THREE.SphereGeometry(1, 24, 12);
    this.shardGeometry = new THREE.BoxGeometry(0.04, 0.04, 0.2);
    this.moteGeometry = new THREE.BoxGeometry(0.03, 0.03, 0.03);
    this.flameGeometry = new THREE.OctahedronGeometry(0.1, 0);
    this.spellMaterials = new Map();
    this.elementalMistMaterials = new Map();
    // every brief light of the fight, from a fixed few (lightPool.mjs: no shader rebuilt mid-fight)
    this.lights = new LightPool(LIGHT_POOL_SIZE, () => {
      const light = everywhere(new THREE.PointLight(0xffffff, 0, 1, 2));
      this.scene.add(light);
      return light;
    });
    this.afflictionCarry = new Map();
    this.damageNumberScale = 1;
    this.setDensity(1);

  }

  // a spell's own materials, made once (projectile core and shell, blast, rings, cloud)
  #spellMaterials(as) {
    const spell = drawnAs(as);
    if (this.spellMaterials.has(spell)) return this.spellMaterials.get(spell);
    const look = lookFor(spell);
    const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    const materials = {
      core: new THREE.MeshStandardMaterial({ color: look.core, emissive: look.emissive, emissiveIntensity: 5.2, roughness: 0.18, metalness: 0.05 }),
      shell: glow(look.shell, 0.31),
      blast: glow(look.shell, 0.5),
      // fire you could not see through: the billows of a fireball (drawn solid, so a bright sky cannot wash them out)
      billow: new THREE.MeshBasicMaterial({ color: spell === 'frostfire' ? look.shell : 0xff5a14, transparent: true, opacity: 0.85, depthWrite: false }),
      ember: new THREE.MeshBasicMaterial({ color: spell === 'frostfire' ? look.shell : 0xc9300c, transparent: true, opacity: 0.8, depthWrite: false }),
      heart: glow(look.heart, 0.85),
      // the blast's reach along the ground: a faint pressure wave, not a painted circle
      ring: new THREE.MeshBasicMaterial({ color: look.ring, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      // what it leaves on the ground for a moment: scorched earth, or a rime of frost
      mark: new THREE.MeshBasicMaterial({ color: spell === 'frostfire' ? 0xd9f3ff : 0x1c130c, transparent: true, opacity: spell === 'frostfire' ? 0.3 : 0.42, depthWrite: false }),
      cloud: new THREE.MeshBasicMaterial({ color: look.cloud, transparent: true, opacity: spell === 'frostfire' ? 0.28 : 0.32, depthWrite: false }),
      bits: look.bits.map((color) => new THREE.MeshBasicMaterial({ color })),
    };
    this.spellMaterials.set(spell, materials);
    return materials;
  }

  #elementalMist(spell) {
    if (!this.elementalMistMaterials.has(spell)) {
      this.elementalMistMaterials.set(spell, new THREE.SpriteMaterial({
        map: puffTexture(), color: spell === 'frostfire' ? 0xe4f6fa : 0x756d67,
        transparent: true, opacity: spell === 'frostfire' ? 0.2 : 0.18, depthWrite: false,
      }));
    }
    return this.elementalMistMaterials.get(spell);
  }

  /** Provider is sampled each frame: { origin, direction }. Casts track the live palm and aim. */
  spellGather(spell, provider, { gatherSec = SPELLS[spell]?.gatherSec ?? 0.3, share = 1 } = {}) {
    if (typeof provider !== 'function' || !(gatherSec > 0)) return null;
    const profile = elementalProfile(spell, share);
    const orb = createElementalOrb(spell);
    const light = this.lights.hold(lookFor(spell).light, 2.4);
    const motes = [];
    const materials = this.#spellMaterials(spell);
    for (let i = 0; i < 7; i += 1) {
      const mote = new THREE.Mesh(profile.frost ? this.shardGeometry : this.flameGeometry, materials.bits[i % 2]);
      mote.scale.setScalar(profile.frost ? 0.5 : 0.4);
      orb.add(mote);
      motes.push(mote);
    }
    this.scene.add(orb);
    const gather = { orb, provider, age: 0, duration: gatherSec, light, motes, profile };
    this.gathers.add(gather);
    const cancel = () => {
      if (!this.gathers.delete(gather)) return;
      this.lights.release(light);
      orb.removeFromParent();
      // Motes borrow cached materials and geometry; remove before disposing owned orb resources.
      motes.forEach((mote) => orb.remove(mote));
      orb.userData.dispose();
    };
    gather.cancel = cancel;
    const handle = { cancel, get alive() { return Boolean(orb.parent); } };
    this.#updateGather(gather, 0);
    return handle;
  }

  #updateGather(gather, dt) {
    gather.age += dt;
    if (gather.age >= gather.duration) { gather.cancel(); return; }
    const pose = gather.provider();
    if (!pose?.origin) { gather.cancel(); return; }
    gather.orb.position.set(pose.origin.x, pose.origin.y, pose.origin.z);
    if (pose.direction) {
      const dir = new THREE.Vector3(pose.direction.x, pose.direction.y, pose.direction.z);
      if (dir.lengthSq() > 1e-8) gather.orb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
    }
    const envelope = gatherEnvelope(gather.age, gather.duration);
    gather.orb.scale.setScalar(envelope.scale * (gather.profile.cannon ? 0.35 + 0.25 * gather.profile.size : 1));
    gather.orb.userData.update(gather.age);
    if (gather.light) {
      gather.light.light.position.copy(gather.orb.position);
      gather.light.light.intensity = (gather.profile.frost ? 2.5 : 5) * envelope.light;
    }
    gather.motes.forEach((mote, i) => {
      const angle = i * Math.PI * 2 / gather.motes.length + gather.age * (gather.profile.frost ? -3 : 7);
      const reach = 0.18 + (1 - envelope.progress) * (0.14 + i % 3 * 0.045);
      mote.position.set(Math.cos(angle) * reach, Math.sin(angle) * reach, Math.sin(angle * 1.5) * reach * 0.4);
      mote.rotation.set(angle * 0.5, angle, angle * 0.8);
    });
  }

  // a brief burst of light where a spell breaks
  #flashLight(point, color, intensity, life, distance) {
    this.lights.flash(point, color, intensity, life, distance);
  }

  // how many of a burst's particles to make, by the render quality chosen (setDensity): fewer on Smooth, where an
  // older phone draws each one as a draw of its own; never none
  #many(count) {
    return Math.max(1, Math.round(count * this.density));
  }

  /** How dense the purely cosmetic particles are (1: as authored; Balanced and Smooth fewer), and how many may live. */
  setDensity(density = 1) {
    this.density = Math.max(0.25, Math.min(1, density));
    this.maxTransients = Math.round(MAX_TRANSIENTS * this.density);
    this.fires.density = this.density;
  }

  #basicMaterial(color) {
    if (!this.basicMaterials.has(color)) this.basicMaterials.set(color, new THREE.MeshBasicMaterial({ color }));
    return this.basicMaterials.get(color);
  }

  #addTransient(mesh, {
    velocity = new THREE.Vector3(),
    life = 0.2,
    expand = 0,
    shrink = false,
    gravity = 0,
    spin = null,
    parent = this.scene,
    fade = false,
    drag = 0,
    // tick(age): called each frame (a shader's uniforms, say); own: the transient owns its material (disposed with it);
    // ownGeometry: and its geometry
    tick = null,
    own = false,
    ownGeometry = false,
    essential = false, // Keep actual rupture seams ahead of throwaway dust at low mobile VFX budgets.
    // floorY: the ground under it; it comes to rest there (a skip, then still) instead of falling on through
    floorY = null,
    // fadeTail: a fade only over its last this-many seconds (whole until then); scaleBy(): a factor on its size, each frame
    fadeTail = 0,
    scaleBy = null,
    // onEnd: what else to let go of as it goes
    onEnd = null,
  } = {}) {
    parent.add(mesh);
    if (fade) {
      mesh.material = mesh.material.clone();
      mesh.userData.baseOpacity = mesh.material.opacity ?? 1;
    }
    this.transients.push({
      mesh,
      parent,
      velocity,
      life,
      maxLife: life,
      age: 0,
      expand,
      shrink,
      gravity,
      spin,
      fade,
      drag,
      tick,
      own,
      ownGeometry,
      essential,
      floorY,
      fadeTail,
      scaleBy,
      onEnd,
      baseScale: mesh.scale.clone(),
    });
    while(this.transients.length>this.maxTransients){
      const disposable=this.transients.findIndex(t=>!t.essential);
      if(disposable<0)break; // Keep live damage readouts and rupture seams ahead of cosmetic particles.
      this.#removeTransient(this.transients.splice(disposable,1)[0]);
    }
    return mesh;
  }

  #removeTransient(transient) {
    if (!transient) return;
    transient.life = 0; // Evicted numbers must not absorb subsequent hits into an invisible tally.
    transient.parent?.remove(transient.mesh);
    transient.onEnd?.();
    // fading transients own their material (cloned); textures such as damage numbers are cached and shared
    if (transient.fade || transient.own) transient.mesh.material.dispose();
    if (transient.ownGeometry) transient.mesh.geometry.dispose();
  }

  #cameraFlash(color = 0xffd68a, life = 0.1, scale = 1) {
    const mesh = new THREE.Mesh(this.flashGeometry, this.#basicMaterial(color));
    mesh.scale.setScalar(scale);
    mesh.position.set(-0.22, -0.18, -0.52);
    this.#addTransient(mesh, {
      parent: this.camera,
      velocity: new THREE.Vector3(0, 0.16, -0.08),
      life,
      expand: 3.2,
      shrink: true,
      spin: new THREE.Vector3(5, 7, 3),
    });
  }

  #dashStreaks() {
    for (let i = 0; i < 7; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const mesh = new THREE.Mesh(this.dashGeometry, this.dashMaterial);
      mesh.position.set(side * (0.22 + Math.random() * 0.25), (Math.random() - 0.5) * 0.5, -0.52 - Math.random() * 0.08);
      mesh.rotation.z = side * (0.08 + Math.random() * 0.28);
      this.#addTransient(mesh, {
        parent: this.camera,
        velocity: new THREE.Vector3(side * 0.9, 0, 0),
        life: 0.12 + Math.random() * 0.04,
        shrink: true,
      });
    }
  }

  // (sounds are played by the SoundEngine; these are the first-person flashes)
  swordSwing() {}
  swordHit() {}
  block() { this.#cameraFlash(0xffd38a, 0.09, 0.8); }
  guardBreak() { this.#cameraFlash(0xff744d, 0.14, 1.15); }
  /** The palm lights up as a spell begins to gather. */
  castFlash(spell = 'fireball') { this.#cameraFlash(lookFor(spell).flash, 0.08, 0.58); }
  dash() { this.#dashStreaks(); }
  /** A champion's Dash: the way he went, lit (championBolt.mjs). place: () => his feet in the world. */
  bolt(place, { mine = false } = {}) { this.boltTrails.begin(place); const at = place?.(); if (at) this.#flashLight(new THREE.Vector3(at.x, at.y + 1, at.z), CHAMPION_LIGHT.base, mine ? 3 : 6, 0.3, 7); if (mine) this.#boltRush(); }
  /** The cut of a champion's first of a thing, gone from him (championArc.mjs). */
  championArc(event, late = 0) { this.championArcs.begin(event, late); this.#flashLight(new THREE.Vector3(event.point.x + event.way.x, event.point.y, event.point.z + event.way.z), CHAMPION_LIGHT.tip, 9, 0.3, 11); }
  // ...and what goes by me as I go: long streaks of it, gold and violet, at the edges of the view and never over the aim
  #boltRush() {
    for (let i = 0, n = this.#many(18); i < n; i += 1) {
      const a = i / n * Math.PI * 2 + Math.random() * 0.3, out = 0.34 + Math.random() * 0.22, mesh = new THREE.Mesh(this.dashGeometry, this.#basicMaterial(i % 3 ? CHAMPION_LIGHT.base : CHAMPION_LIGHT.tip));
      mesh.position.set(Math.cos(a) * out * 1.5, Math.sin(a) * out, -0.6); mesh.rotation.z = a - Math.PI / 2; mesh.scale.set(0.7 + Math.random() * 0.6, 0.9 + Math.random() * 1.2, 1);
      this.#addTransient(mesh, { parent: this.camera, velocity: new THREE.Vector3(Math.cos(a) * 1.5, Math.sin(a), 0), life: 0.16 + Math.random() * 0.14, shrink: true });
    }
  }
  flightDash() {
    // A restrained rush of peripheral air at the *start* of a real flying
    // run. Uses pooled geometry/material, respects the particles preference,
    // and deliberately leaves the reticle and central aiming view clear.
    for(let i=0,n=this.#many(9);i<n;i++){
      const side=i%2===0?-1:1;
      const mesh=new THREE.Mesh(this.dashGeometry,this.dashMaterial);
      mesh.scale.set(.7+Math.random()*.55,1.3+Math.random()*.85,1);
      mesh.position.set(side*(.38+Math.random()*.22),(Math.random()-.5)*.65,-.55-Math.random()*.10);
      mesh.rotation.z=side*(.10+Math.random()*.24);
      this.#addTransient(mesh,{
        parent:this.camera,
        velocity:new THREE.Vector3(side*(1.0+Math.random()*.5),0,0),
        life:.18+Math.random()*.10,shrink:true,
      });
    }
  }

  wallClang(point) {
    this.sparks(point, 0xffd48a, 14);
  }

  // Ordinary aircraft component hits are steel-grey contact dust, not
  // the long orange wood splinters or orange spark filaments.
  flightComponentHit(point) {
    if(!point)return;
    for(let i=0,n=this.#many(3);i<n;i++)
      this.#dust(point,{size:.35+Math.random()*.3,rise:.18,life:.24,
        color:i%2?0x666c70:0x464f53});
  }

  // A destroyed Flight component gives a modest pressure pop, not the
  // orange, elongated sparks used by ordinary sword-on-metal contacts.
  flightComponentBreak(point) {
    if(!point)return;
    for(let i=0,n=this.#many(6);i<n;i++){
      const angle=i*Math.PI*2/Math.max(1,n);
      this.#dust(point,{size:.55+Math.random()*.3,
        rise:.45+Math.random()*.45,life:.28+Math.random()*.17,
        color:i%2===0?0xd25029:0xa63d28,
        velocity:new THREE.Vector3(Math.cos(angle)*1.15,.6,Math.sin(angle)*1.15)});
    }
    for(let i=0,n=this.#many(4);i<n;i++)
      this.#dust(point,{size:.65+Math.random()*.3,rise:.9,life:.8,
        color:i%2?0x55514d:0x383a3a});
  }

  // a puff of dust off the ground, drifting up and spreading as it thins
  // (velocity: where it is thrown, if not straight up)
  #dust(point, { size = 1, rise = 0.8, life = 0.6, color = 0x9a8a72, velocity = null } = {}) {
    this.dustGeometry ??= new THREE.IcosahedronGeometry(0.14, 0);
    this.dustMaterials ??= new Map();
    if (!this.dustMaterials.has(color)) this.dustMaterials.set(color, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42, depthWrite: false }));
    const puff = new THREE.Mesh(this.dustGeometry, this.dustMaterials.get(color));
    puff.position.set(point.x + (Math.random() - 0.5) * 0.2, point.y + 0.05, point.z + (Math.random() - 0.5) * 0.2);
    puff.scale.setScalar(size);
    this.#addTransient(puff, { velocity: velocity ?? new THREE.Vector3((Math.random() - 0.5) * 0.5, rise, (Math.random() - 0.5) * 0.5), life, expand: 2.4, fade: true, drag: 2.5 });
  }

  /**
   * Steam off something hot meeting ice (the menu round's Slush): a few pale puffs rising and spreading from about
   * `point`, `spread` metres across. Restrained: a puff, never a cloud (fewer at a lower particle density).
   */
  steam(point, { count = 6, spread = 0.5, rise = 1.3 } = {}) {
    // (a soft puff, not the faceted dust: steam drawn as dust read as hard white hexagons hanging over the heap)
    this.steamMaterial ??= new THREE.SpriteMaterial({ map: puffTexture(), color: 0xeef5f8, transparent: true, opacity: 0.32, depthWrite: false });
    for (let i = 0; i < this.#many(count); i += 1) {
      const puff = new THREE.Sprite(this.steamMaterial);
      puff.position.set(point.x + (Math.random() - 0.5) * spread, point.y + Math.random() * 0.3, point.z + (Math.random() - 0.5) * spread);
      puff.scale.setScalar(0.3 + Math.random() * 0.25);
      this.#addTransient(puff, {
        velocity: new THREE.Vector3((Math.random() - 0.5) * 0.35, rise * (0.7 + Math.random() * 0.6), (Math.random() - 0.5) * 0.35),
        life: 0.8 + Math.random() * 0.5, expand: 2.4, fade: true, drag: 2.5,
      });
    }
  }

  /**
   * A very heavy blow into the ground at `point` (the Armory's Sunder): the ground's own shock, low and brief. A ring
   * of dust driven out along it, and a dull ring of pressure running out over it; no light and no colour of its own.
   */
  groundShock(point, { radius = 2.6 } = {}) {
    const at = { x: point.x, y: point.y, z: point.z };
    for (let i = 0, n = this.#many(16); i < n; i += 1) {
      const angle = (i / n) * Math.PI * 2 + Math.random() * 0.25;
      const speed = radius * (2.2 + Math.random() * 0.8);
      this.#dust(at, { size: 1.3 + Math.random() * 0.6, life: 0.55 + Math.random() * 0.2, velocity: new THREE.Vector3(Math.cos(angle) * speed, 0.35 + Math.random() * 0.4, Math.sin(angle) * speed) });
    }
    const ring = new THREE.Mesh(this.groundRingGeometry, new THREE.MeshBasicMaterial({ color: 0x8c7b62, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.set(at.x, at.y + 0.03, at.z);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.setScalar(0.3);
    this.#addTransient(ring, { life: 0.34, expand: (radius / 0.3 - 1) / 0.34, fade: true });
    ring.material.dispose();
  }

  /**
   * A Sundering blade driven into the ground: broken stone thrown up and a burst of dust where it struck; then each
   * fissure runs out along the ground at `speed` as a trench torn open behind its head (brokenGround.mjs), and stays torn
   * a while before it closes. Each is drawn as it hurts: its core (the first `core` metres) a wide cut between heaved
   * lips of turf, hot at the bottom, in a glow as wide as it catches (`width`); beyond, the trailing crack a hairline as
   * narrow as it catches (`trailWidth`). steel: a Steel-infused Disaster's (1 Half, 2 Full: white heat, held to the end).
   * fissures: [{ dir: {x, z}, length, core }] (as the host planned them; without a core, the whole of it is core).
   */
  /** Somebody has Endhance by them: what may come of it is drawn a few frames where nobody sees it (far under everything), so that the card has met it. Once. */
  meetAbyss() {
    if (this.metAbyss || !this.warmAbyss) return;
    this.metAbyss = true; const all = this.warmAbyss, group = new THREE.Group(); group.position.y = -400; all.traverse((o) => { o.visible = true; }); group.add(all); let frames = 0;
    this.#addTransient(group, { life: 3, essential: true, tick: () => { if ((frames += 1) > 5) group.visible = false; } });
  }
  /** Ground a great Sunder broke that will not bear everyone: who is on any of its shockwaves now (WebbedGround.tread), by whose it is. */
  tread(ownerId, feet) { const set = this.pits?.get(ownerId); if (set) for (const pit of set) pit.webbed.tread(feet); }
  /** ...its time over, and all of its shockwaves falling in. */
  caveIn(ownerId) {
    const set = this.pits?.get(ownerId); if (!set?.size) return null;
    let firstAt = null;
    for (const pit of set) {
      firstAt ??= pit.at;
      pit.webbed.close();
      pit.trenches.activeSec = Math.min(pit.trenches.activeSec, pit.webbed.age ?? 0);
      for (const other of this.webs) if (Math.hypot(other.group.position.x - pit.at.x, other.group.position.z - pit.at.z) < pit.webbed.longest) { other.close(); other.trenches.activeSec = Math.min(other.trenches.activeSec, other.age ?? 0); }
      for (let i = 0, n = this.#many(12); i < n; i += 1) { const a = i * 2.4, r = 1.5 + 5 * Math.sqrt((i + 0.5) / n); this.#dust({ x: pit.at.x + Math.cos(a) * r, y: pit.at.y, z: pit.at.z + Math.sin(a) * r }, { size: 1.5, rise: 1.2, life: 0.9 }); }
    }
    return firstAt;
  }
  /** ...and letting somebody through, at `point`. */
  swallow(ownerId, point) {
    const set = this.pits?.get(ownerId); if (set) for (const pit of set) pit.webbed.letGo(point.x, point.z);
    const hole = new SwallowingHole(point);
    this.#addTransient(hole.group, { life: hole.life, essential: true, onEnd: () => hole.dispose(), tick: (age) => hole.update(age) });
    for (let i = 0, n = this.#many(12); i < n; i += 1) { const a = i / n * Math.PI * 2; this.#dust({ x: point.x + Math.cos(a) * 1.2, y: point.y, z: point.z + Math.sin(a) * 1.2 }, { size: 1.2, rise: 1.5, life: 0.7 }); }
    this.sparks({ x: point.x, y: point.y + 0.1, z: point.z }, 0xff7a26, 12);
  }
  /** A jagged rock shard trailing behind Great Sunder's whirling blade. */
  sunderRock(point, velocity) {
    const geo = new THREE.DodecahedronGeometry(0.22, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0x6b5647 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(point.x, point.y, point.z);
    const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: 0xff6a24 }));
    mesh.add(ember);
    // Low torn-earth dust puff when the shard rips off near the ground
    if (point.y < 1.05) this.#dust({ x: point.x, y: Math.max(0.05, point.y - 0.15), z: point.z }, { size: 0.9, rise: 0.65, life: 0.42 });
    const flatSpeed = Math.hypot(velocity.x, velocity.z) || 1;
    const tx = velocity.x / flatSpeed, tz = velocity.z / flatSpeed;
    let puffed = false;
    this.#addTransient(mesh, {
      life: 0.48,
      onEnd: () => { geo.dispose(); mat.dispose(); ember.geometry.dispose(); ember.material.dispose(); },
      tick: (age) => {
        const x = point.x + velocity.x * age, y = Math.max(0.25, point.y + velocity.y * age), z = point.z + velocity.z * age;
        mesh.position.set(x, y, z);
        mesh.rotation.set(age * 11, age * 8.5, age * 6);
        if (!puffed && age >= 0.1) {
          puffed = true;
          this.#dust({ x: x - tx * 0.18, y: Math.max(0.08, y - 0.08), z: z - tz * 0.18 }, { size: 0.55, rise: 0.3, life: 0.28 });
        }
      },
    });
  }
  /** The ground heaved outward from a sword driven into it, and whoever was close with it. */
  drivenBack(point, reach, { size = 1 } = {}) {
    for (let i = 0, n = this.#many(26); i < n; i += 1) { const a = i / n * Math.PI * 2 + Math.random() * 0.2, speed = reach * (1.9 + Math.random() * 0.8); this.#dust({ x: point.x + Math.cos(a) * 0.7, y: point.y, z: point.z + Math.sin(a) * 0.7 }, { size: (1.3 + Math.random() * 0.8) * size, life: 0.6 + Math.random() * 0.2, velocity: new THREE.Vector3(Math.cos(a) * speed, 0.5 + Math.random() * 0.5, Math.sin(a) * speed) }); }
  }
  /** Translucent royal violet-gold dome & crest ring for Paragone's Royal Aegis ward. */
  royalAegis(point, reach = 4.2, { duration = 0.85, startup = false } = {}) {
    const group = new THREE.Group();
    group.position.set(point.x, point.y, point.z);
    const domeMat = new THREE.MeshBasicMaterial({ color: startup ? 0x8f5ce6 : 0xb57aff, transparent: true, opacity: startup ? 0.14 : 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const dome = new THREE.Mesh(this.blastFrontGeometry, domeMat);
    dome.position.y = 0.9;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd873, transparent: true, opacity: startup ? 0.45 : 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.groundRingGeometry, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(dome, ring);
    const life = Math.max(0.28, duration);
    const peakDome = domeMat.opacity, peakRing = ringMat.opacity;
    this.#addTransient(group, {
      life,
      onEnd: () => { domeMat.dispose(); ringMat.dispose(); },
      tick: (age) => {
        const u = Math.min(1, age / life);
        const pop = 1 - Math.pow(1 - Math.min(1, u / 0.18), 3);
        const fade = u < 0.72 ? 1 : 1 - (u - 0.72) / 0.28;
        const r = reach * (startup ? 0.52 + 0.14 * pop : 0.35 + 0.65 * pop);
        dome.scale.set(r, r * 0.58, r);
        ring.scale.setScalar(reach * (startup ? 0.56 + 0.2 * Math.sin(u * Math.PI) : 0.3 + 0.7 * pop));
        domeMat.opacity = peakDome * fade * (startup ? 0.85 + 0.15 * Math.sin(age * 9) : 1);
        ringMat.opacity = peakRing * fade;
      },
    });
  }
  /** Translucent elemental barrier pulse for Disasterpiece's Elemental Shell (colored from his carried elements). */
  elementalShell(point, reach = 3.8, { duration = 0.45, colors = [0x9cf0ff] } = {}) {
    const bodyColor = colors[0] ?? 0x9cf0ff;
    const ringColor = colors[1] ?? bodyColor;
    const group = new THREE.Group();
    group.position.set(point.x, point.y, point.z);
    const domeMat = new THREE.MeshBasicMaterial({ color: bodyColor, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const dome = new THREE.Mesh(this.blastFrontGeometry, domeMat);
    dome.position.y = 0.9;
    const ringMat = new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.groundRingGeometry, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    group.add(dome, ring);
    const life = Math.max(0.22, duration);
    this.#addTransient(group, {
      life,
      onEnd: () => { domeMat.dispose(); ringMat.dispose(); },
      tick: (age) => {
        const u = Math.min(1, age / life);
        const expand = 1 - Math.pow(1 - Math.min(1, u / 0.26), 3);
        const fade = 1 - u * u;
        const r = reach * (0.3 + 0.7 * expand);
        dome.scale.set(r, r * 0.56, r);
        ring.scale.setScalar(r);
        domeMat.opacity = 0.2 * fade;
        ringMat.opacity = 0.55 * fade;
      },
    });
  }
  /** Brief directional ripple ring where a projectile or rock shard shatters against an active ward. */
  wardRipple(point, center, color = 0xffd873) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.groundRingGeometry, mat);
    ring.position.set(point.x, point.y, point.z);
    if (center) {
      const dx = point.x - center.x, dy = point.y - (center.y + 1.0), dz = point.z - center.z;
      if (dx * dx + dy * dy + dz * dz > 1e-4) ring.lookAt(point.x + dx, point.y + dy, point.z + dz);
    }
    this.#addTransient(ring, {
      life: 0.26,
      onEnd: () => { mat.dispose(); },
      tick: (age) => {
        const u = Math.min(1, age / 0.26);
        ring.scale.setScalar(0.35 + u * 1.15);
        mat.opacity = 0.75 * (1 - u);
      },
    });
  }

  rupture(origin, fissures, { speed = 8.5, lastsSec = 2.5, width = 0.55, trailWidth = 0.4, steel = 0, web = null, floor = null, pit = null } = {}) {
    // the ground stays torn (no sprinting over it for anyone but whoever split it) until every fissure has stopped and
    // `lastsSec` more has passed: for that long the crack is seen to be live (a dull ember light in it, the torn
    // strip either side of it); then it settles and fades, and is only ground again
    const at = { x: origin.x, y: origin.y, z: origin.z };
    const stones = [this.#basicMaterial(0x6d655a), this.#basicMaterial(0x8e8574), this.#basicMaterial(0x4f4a43)];
    for (let i = 0, n = this.#many(16); i < n; i += 1) {
      const mesh = new THREE.Mesh(this.chipGeometry, stones[i % 3]);
      mesh.position.set(at.x, at.y + 0.05, at.z);
      mesh.scale.setScalar(1.4 + Math.random() * 1.6);
      const dir = new THREE.Vector3(Math.random() - 0.5, 0.6 + Math.random() * 0.8, Math.random() - 0.5).normalize();
      this.#addTransient(mesh, { velocity: dir.multiplyScalar(2.5 + Math.random() * 3), life: 0.6 + Math.random() * 0.4, gravity: 14, spin: new THREE.Vector3(10, 7, 8) });
    }
    for (let i = 0, n = this.#many(6); i < n; i += 1) this.#dust(at, { size: 1.6, rise: 1.1, life: 0.9 });
    this.#flashLight({ x: at.x, y: at.y + 0.3, z: at.z }, 0xffb070, 3, 0.18, 5);
    // a rupture opened on ground another is still glowing on takes its light over (the cracks stay; the light does not
    // pile up into a blaze under a held Sunder)
    const here = { x: at.x, z: at.z, superseded: false };
    this.ruptureGlows = (this.ruptureGlows ?? []).filter((other) => {
      if (Math.hypot(other.x - here.x, other.z - here.z) < 1.5) other.superseded = true;
      return !other.superseded && !other.done;
    });
    this.ruptureGlows.push(here);
    const trenches = new Trenches(at, fissures, { speed, lastsSec, width, trailWidth, steel: steel >= 1, held: steel >= 2, density: this.#many(20) / 20 });
    if (web) {
      // (a great one: the ground between them too, with dust going up all along the breaking edge of it)
      const webbed = new WebbedGround(at, web, fissures, { speed, lastsSec, steel: steel >= 1, floor, pit: Boolean(pit) });
      webbed.trenches = trenches; (this.webs ??= new Set()).add(webbed);
      const entry = pit ? { webbed, trenches, at } : null;
      if (entry) { this.pits ??= new Map(); let set = this.pits.get(pit); if (!set) this.pits.set(pit, set = new Set()); set.add(entry); }
      let puffAt = 0;
      this.#addTransient(webbed.group, { life: webbed.life, essential: true, onEnd: () => { webbed.dispose(); this.webs.delete(webbed); if (entry) { const set = this.pits?.get(pit); set?.delete(entry); if (set && !set.size) this.pits.delete(pit); } }, tick: (age) => {
        webbed.update(age);
        const d = age * speed; if (d > webbed.longest || age < puffAt) return;
        puffAt = age + 0.05;
        for (let i = 0, n = this.#many(4); i < n; i += 1) { const a = Math.random() * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); if (d < webReach(web, x, z)) this.#dust({ x: at.x + x * d, y: at.y, z: at.z + z * d }, { size: 1.3, rise: 0.9, life: 0.55 }); }
      } });
    }
    const crowd = fissures.length > 6 ? 0.5 : 1;
    let handedOverAt = null, dustAt = 0, sparkAt = 0;
    this.#addTransient(trenches.group, {
      life: trenches.life, essential: true, onEnd: () => { here.done = true; trenches.dispose(); },
      tick: (age) => {
        if (here.superseded) handedOverAt ??= age;
        trenches.update(age, handedOverAt === null ? 1 : Math.max(0, 1 - (age - handedOverAt) / 0.3));
        if (age >= trenches.activeSec) here.done = true;
        // at each running head: in the core, heavy dust and a spit of embers; out on the trailing crack, a little dust
        const d = age * speed, dust = age >= dustAt, spark = age >= sparkAt;
        if (d > trenches.longest || !(dust || spark)) return;
        if (dust) dustAt = age + 0.07;
        if (spark) sparkAt = age + 0.13;
        for (const fissure of fissures) {
          if (d > fissure.length || Math.random() > crowd) continue;
          const head = { x: at.x + fissure.dir.x * d, y: at.y, z: at.z + fissure.dir.z * d }, inCore = d <= (fissure.core ?? fissure.length);
          if (dust && (inCore || Math.random() < 0.5)) this.#dust(head, inCore ? { size: 1.25, rise: 1.0, life: 0.6 } : { size: 0.55, rise: 0.45, life: 0.4 });
          if (spark && inCore) this.sparks({ x: head.x, y: head.y + 0.05, z: head.z }, steel ? 0xe8f2ff : 0xff9a40, 3);
        }
      },
    });
  }

  /**
   * A Sundering blow landing on a body, its weight made visible without a ring: hot sparks driven down off the plate,
   * broken plate and grit thrown out under it, and dust knocked up round the struck knight's feet (`feet`: where he
   * stands) as the blow drives him into the ground. (The ordinary burst is drawn too, heavy: hitBurst.)
   */
  sunderStrike(point, dir, { feet = null } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const push = new THREE.Vector3(dir?.x ?? 0, 0, dir?.z ?? 0);
    if (push.lengthSq() < 1e-6) push.set(0, 0, 1);
    push.normalize();
    for (let i = 0, n = this.#many(14); i < n; i += 1) {
      const spark = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial(i % 2 ? 0xffb060 : 0xffe2a8));
      spark.position.copy(at);
      const velocity = new THREE.Vector3((Math.random() - 0.5) * 3, -(2.5 + Math.random() * 3.5), (Math.random() - 0.5) * 3).addScaledVector(push, 1 + Math.random() * 1.5);
      spark.lookAt(at.clone().add(velocity));
      this.#addTransient(spark, { velocity, life: 0.22 + Math.random() * 0.2, shrink: true, gravity: 9, drag: 1.6 });
    }
    const stones = [this.#basicMaterial(0x5a5651), this.#basicMaterial(0x7d766a)];
    for (let i = 0, n = this.#many(8); i < n; i += 1) {
      const chip = new THREE.Mesh(this.chipGeometry, stones[i % 2]);
      chip.position.copy(at);
      chip.scale.setScalar(1.2 + Math.random());
      const velocity = push.clone().multiplyScalar(1.5 + Math.random() * 2).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.6 + Math.random() * 1.8, (Math.random() - 0.5) * 3));
      this.#addTransient(chip, { velocity, life: 0.55 + Math.random() * 0.3, gravity: 14, spin: new THREE.Vector3(9, 11, 7), shrink: true });
    }
    if (feet) for (let i = 0, n = this.#many(4); i < n; i += 1) this.#dust({ x: feet.x, y: feet.y + 0.05, z: feet.z }, { size: 1.2, rise: 0.5, life: 0.55 });
    this.#flashLight(at, 0xff9a50, 2.6, 0.12, 4);
  }

  /**
   * Rust coming off a knight Sunder has bitten into: brown and orange scales lifting off the plate all round him and
   * turning over as they fall to the ground, in a breath of red dust. `much`: 0..1, how much came away.
   */
  rustFlakes(body, much = 1) {
    const tones = [0x7a3a16, 0xb5622a, 0x4c2410, 0xd08a48].map((tone) => this.#basicMaterial(tone));
    for (let i = 0, n = this.#many(Math.round(7 + 15 * much)); i < n; i += 1) {
      const a = Math.random() * Math.PI * 2, scale = new THREE.Mesh(this.chipGeometry, tones[i % 4]);
      scale.position.set(body.x + Math.sin(a) * 0.36, body.y + 0.5 + Math.random() * 1.15, body.z + Math.cos(a) * 0.36);
      scale.scale.set(1 + Math.random() * 1.3, 0.25, 0.8 + Math.random());
      scale.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.#addTransient(scale, { velocity: new THREE.Vector3(Math.sin(a) * (0.6 + Math.random()), 0.5 + Math.random() * 1.1, Math.cos(a) * (0.6 + Math.random())), life: 0.8 + Math.random() * 0.6, gravity: 5.5, drag: 1.4, spin: new THREE.Vector3(6 + Math.random() * 6, 5, 7), floorY: body.y });
    }
    for (let i = 0, n = this.#many(3); i < n; i += 1) this.#contactPuff({ x: body.x, y: body.y + 0.7 + i * 0.35, z: body.z }, 0x9a4f22, { size: 0.42, rise: 0.12, life: 0.7 });
  }

  /**
   * Timber struck: long pale slivers torn out of it (and a breath of sawdust). floorY: the ground under the blow, where
   * they come to rest; away: the way out of the struck face (toward whoever struck it), if known.
   */
  splinters(point, count = 10, { floorY = null, away = null } = {}) {
    this.splinterGeometry ??= new THREE.BoxGeometry(0.018, 0.018, 0.12);
    const materials = [this.#basicMaterial(0x8a6a44), this.#basicMaterial(0xc4a476)];
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const mesh = new THREE.Mesh(i % 3 ? this.splinterGeometry : this.chipGeometry, materials[i % 2]);
      mesh.position.set(point.x, point.y, point.z);
      mesh.scale.setScalar(0.7 + Math.random() * 0.6);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      const dir = throwDirection(away, 0.7);
      this.#addTransient(mesh, { velocity: dir.multiplyScalar(2 + Math.random() * 2.5), life: 0.55 + Math.random() * 0.35, gravity: 9, spin: new THREE.Vector3(9, 6, 7), floorY, shrink: floorY === null });
    }
    this.#contactPuff(point, 0xc9b48f, { size: 0.28, rise: 0.15, life: 0.45, velocity: away ? throwDirection(away, 0.2).multiplyScalar(0.6) : null });
  }

  /**
   * Stone struck: flakes of it knocked off (grey, tumbling, coming to rest on the ground under it) and a little
   * powdered stone off the face. Drawn with the sparks, not instead of them.
   */
  stoneChips(point, count = 6, { floorY = null, away = null } = {}) {
    const materials = [this.#basicMaterial(0x8e897d), this.#basicMaterial(0xb7b2a5)];
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const mesh = new THREE.Mesh(this.chipGeometry, materials[i % 2]);
      mesh.position.set(point.x, point.y, point.z);
      mesh.scale.setScalar(0.6 + Math.random() * 0.9);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const dir = throwDirection(away, 0.55);
      this.#addTransient(mesh, { velocity: dir.multiplyScalar(1.6 + Math.random() * 2.2), life: 0.6 + Math.random() * 0.35, gravity: 11, spin: new THREE.Vector3(11, 8, 9), floorY, shrink: floorY === null });
    }
    this.#contactPuff(point, 0xd3cec2, { size: 0.3, rise: 0.1, life: 0.5, velocity: away ? throwDirection(away, 0.15).multiplyScalar(0.5) : null });
  }

  // a soft puff of whatever the ground (or wall) is made of: a sprite, one material per colour, faded out as it spreads
  #contactPuff(point, color, { size = 0.3, rise = 0.3, life = 0.5, velocity = null, expand = 1.9, drag = 3 } = {}) {
    this.contactDustMaterials ??= new Map();
    if (!this.contactDustMaterials.has(color)) {
      this.contactDustMaterials.set(color, new THREE.SpriteMaterial({ map: puffTexture(), color, transparent: true, opacity: 0.3, depthWrite: false }));
    }
    const puff = new THREE.Sprite(this.contactDustMaterials.get(color));
    puff.position.set(point.x + (Math.random() - 0.5) * 0.12, point.y + 0.06, point.z + (Math.random() - 0.5) * 0.12);
    puff.scale.setScalar(size);
    const v = velocity ? velocity.clone() : new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3);
    v.y += rise;
    this.#addTransient(puff, { velocity: v, life, expand, fade: true, drag });
  }

  /** How many effects are alive, as a share of what the budget allows (footfalls give way to the fight's own). */
  effectLoad() {
    return this.transients.length / Math.max(1, this.maxTransients);
  }

  /**
   * A foot coming down (groundContact.footfallPlan): a low puff of the ground's own dust left behind the heel, on
   * grass at a run a blade flicked up, on a dry road or paving at a sprint two grains of grit. back: the way the
   * knight came from (the puff drifts that way), if known.
   */
  footfall(point, plan, { back = null } = {}) {
    if (!plan) return;
    const behind = back ? new THREE.Vector3(back.x, 0, back.z).normalize() : null;
    for (let i = 0; i < plan.puffs; i += 1) {
      const drift = behind ? behind.clone().multiplyScalar(0.35 + Math.random() * 0.25) : null;
      if (drift) { drift.x += (Math.random() - 0.5) * 0.25; drift.z += (Math.random() - 0.5) * 0.25; }
      this.#contactPuff(point, plan.color, { size: plan.size * (0.85 + Math.random() * 0.3), rise: plan.rise, life: plan.life, velocity: drift });
    }
    for (let i = 0; i < plan.blades; i += 1) {
      const blade = new THREE.Mesh(this.grassGeometry, this.grassMaterials[i % 2]);
      blade.position.set(point.x + (Math.random() - 0.5) * 0.15, point.y + 0.04, point.z + (Math.random() - 0.5) * 0.15);
      blade.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      const fling = new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8);
      if (behind) fling.addScaledVector(behind, 0.6);
      this.#addTransient(blade, { velocity: fling, life: 0.7, gravity: 6, drag: 1.2, spin: new THREE.Vector3(8, 10, 5), floorY: point.y + 0.01 });
    }
    this.#grit(point, plan.grit, plan.contact === 'stone' ? 0xa8a397 : 0x8f7656, { speed: 1.1, up: 1.3 });
  }

  /**
   * A knight coming down hard (groundContact.landingPlan): a low ring of dust thrown out round the feet along the
   * ground, grit or grass kicked up, and after a heavy one a slow pall of finer dust that hangs and settles back.
   */
  landing(point, plan) {
    if (!plan) return;
    const ring = this.#many(plan.ring);
    for (let i = 0; i < ring; i += 1) {
      const angle = (i / ring) * Math.PI * 2 + Math.random() * 0.5;
      const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const at = { x: point.x + out.x * 0.25, y: point.y, z: point.z + out.z * 0.25 };
      this.#contactPuff(at, plan.color, { size: plan.size * (0.8 + Math.random() * 0.4), rise: 0.12 + Math.random() * 0.15, life: 0.55 + Math.random() * 0.2,
        velocity: out.multiplyScalar(plan.radius * (1.9 + Math.random() * 0.6)), expand: 2.5, drag: 3.6 });
    }
    for (let i = 0, n = this.#many(plan.blades); i < n; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const blade = new THREE.Mesh(this.grassGeometry, this.grassMaterials[i % 2]);
      blade.position.set(point.x + Math.cos(angle) * 0.3, point.y + 0.04, point.z + Math.sin(angle) * 0.3);
      blade.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      this.#addTransient(blade, { velocity: new THREE.Vector3(Math.cos(angle) * 1.4, 1.5 + Math.random() * 1.2, Math.sin(angle) * 1.4), life: 0.9, gravity: 6, drag: 1.1,
        spin: new THREE.Vector3(8, 10, 5), floorY: point.y + 0.01 });
    }
    this.#grit(point, plan.grit, plan.contact === 'stone' ? 0xa8a397 : 0x8f7656, { speed: 1.8, up: 2.2 });
    // the settling pall: a few broad, faint puffs rising slowly, spreading, and sinking back as they thin
    for (let i = 0, n = this.#many(plan.settle); i < n; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const at = { x: point.x + Math.cos(angle) * 0.5, y: point.y + 0.05, z: point.z + Math.sin(angle) * 0.5 };
      this.#contactPuff(at, plan.color, { size: plan.size * 1.6, rise: 0.35, life: 1.3 + Math.random() * 0.4,
        velocity: new THREE.Vector3(Math.cos(angle) * 0.5, 0, Math.sin(angle) * 0.5), expand: 2.8, drag: 1.8 });
    }
  }

  /**
   * Something built coming down onto the ground (a barricade broken, a palisade felled): dust thrown out along the line
   * where it landed, broken pieces of it kicked up and falling back, and a slow pall that hangs a moment and settles.
   * from/to: the ends of that line on the ground; material: 'timber' | 'stone' | 'iron'; weight 0..1.
   */
  structureCollapse({ from, to, material = 'timber', weight = 1 }) {
    if (!from || !to) return;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const along = length > 1e-3 ? { x: (to.x - from.x) / length, z: (to.z - from.z) / length } : { x: 1, z: 0 };
    const color = material === 'timber' ? 0xc4ab86 : 0xcfc8ba;
    const n = this.#many(Math.round(Math.min(14, 4 + length * 1.4) * (0.5 + 0.5 * weight)));
    for (let i = 0; i < n; i += 1) {
      const t = (i + Math.random()) / n;
      const at = { x: from.x + (to.x - from.x) * t, y: from.y, z: from.z + (to.z - from.z) * t };
      // out to either side of the line, along the ground
      const side = i % 2 ? 1 : -1;
      const out = new THREE.Vector3(-along.z * side, 0, along.x * side).multiplyScalar(1.6 + Math.random() * 1.4);
      this.#contactPuff(at, color, { size: 0.5 + Math.random() * 0.3, rise: 0.3 + Math.random() * 0.3, life: 0.8 + Math.random() * 0.3, velocity: out, expand: 2.6, drag: 2.8 });
    }
    const mid = { x: (from.x + to.x) / 2, y: from.y + 0.2, z: (from.z + to.z) / 2 };
    if (material === 'timber') this.splinters(mid, Math.round(10 * weight), { floorY: from.y });
    else this.stoneChips(mid, Math.round(8 * weight), { floorY: from.y });
    for (let i = 0, k = this.#many(Math.round(2 + 3 * weight)); i < k; i += 1) {
      const t = Math.random();
      const at = { x: from.x + (to.x - from.x) * t, y: from.y + 0.1, z: from.z + (to.z - from.z) * t };
      this.#contactPuff(at, color, { size: 0.9, rise: 0.45, life: 1.6 + Math.random() * 0.5, velocity: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6), expand: 2.6, drag: 1.4 });
    }
  }

  /** Grit and dust sifting down off something lifted or shaken (a portcullis winched up out of its slot). */
  sift(from, to, { count = 10 } = {}) {
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const t = Math.random();
      const at = { x: from.x + (to.x - from.x) * t, y: from.y, z: from.z + (to.z - from.z) * t };
      const grain = new THREE.Mesh(this.chipGeometry, this.#basicMaterial(i % 2 ? 0x8a8478 : 0x6d665b));
      grain.scale.setScalar(0.4 + Math.random() * 0.3);
      grain.position.set(at.x, at.y, at.z);
      this.#addTransient(grain, { velocity: new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.5 * Math.random(), (Math.random() - 0.5) * 0.3), life: 1.1, gravity: 9, spin: new THREE.Vector3(6, 5, 4), floorY: to.floorY ?? null, shrink: to.floorY == null });
      if (i % 3 === 0) this.#contactPuff({ x: at.x, y: at.y - 0.3, z: at.z }, 0xbdb6a8, { size: 0.35, rise: -0.25, life: 0.9, expand: 2.2, drag: 1.5 });
    }
  }

  // grains of the ground kicked up and falling back onto it
  #grit(point, count, color, { speed = 1.2, up = 1.4 } = {}) {
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const grain = new THREE.Mesh(this.chipGeometry, this.#basicMaterial(color));
      grain.scale.setScalar(0.45 + Math.random() * 0.35);
      grain.position.set(point.x, point.y + 0.04, point.z);
      const v = new THREE.Vector3(Math.cos(angle) * speed * (0.5 + Math.random() * 0.5), up * (0.6 + Math.random() * 0.5), Math.sin(angle) * speed * (0.5 + Math.random() * 0.5));
      this.#addTransient(grain, { velocity: v, life: 0.75, gravity: 11, spin: new THREE.Vector3(9, 7, 8), floorY: point.y + 0.01 });
    }
  }

  /**
   * A sword landing on a body, drawn the way the blade went: a crescent of light through the contact, across the view
   * along the cut's own travel and curving round the attacker's side; a white-hot flash; hot sparks thrown on along
   * the cut and off the struck plate; a few chips of armour. strike: the cut (0 forehand, 1 backhand, 2 the heavy
   * chop); dir: attacker to victim on the ground; travel: the blade's way at the contact (hitFeel cutTravel; without
   * it the cut's usual way is assumed); from: the attacker's chest, which side the arc curves round. A glancing blow
   * (low quality) is smaller and quicker: the blade skating off rather than biting in. No ring: the blow is the cut.
   */
  // (thrust: a stab, straight in: a ring where it went, for there is no cut's crescent. crescent: false where the blade
  // draws its own line, cutTrail.mjs: the arc stood beside the blow, a forearm's length from where the sword went)
  hitBurst(point, dir, { strike = 0, heavy = false, quality = 1, travel = null, from = null, thrust = false, crescent = true, ring = true } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const push = new THREE.Vector3(dir?.x ?? 0, 0, dir?.z ?? 0);
    if (push.lengthSq() < 1e-6) push.set(0, 0, 1);
    push.normalize();
    const big = heavy || strike >= 2;
    const bite = 0.55 + 0.45 * Math.max(0, Math.min(1, Number.isFinite(quality) ? quality : 1));
    const side = new THREE.Vector3(-push.z, 0, push.x);
    // the cut's way through the body (world): the server's blade's, or its usual way for the cut
    const way = travel ? new THREE.Vector3(travel.x, travel.y, travel.z).normalize()
      : strike >= 2 ? new THREE.Vector3(0, -1, 0) : side.clone().multiplyScalar(strike === 1 ? -1 : 1).add(new THREE.Vector3(0, strike === 1 ? 0.25 : -0.25, 0)).normalize();

    // the crescent, in the view's plane: its middle on the contact, its tangent along the cut as seen
    this.camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const seen = Math.atan2(way.dot(up), way.dot(right));
    const size = (big ? 1.25 : 1) * bite;
    const arc = new THREE.Mesh(this.slashGeometry, this.slashMaterial);
    arc.quaternion.copy(this.camera.quaternion);
    // (the crescent's middle is its +x, its tangent there +y: turned so the tangent is the cut, curving round the
    // attacker's side of it)
    let theta = seen - Math.PI / 2;
    const toward = from ? new THREE.Vector3(from.x, from.y + 1.2, from.z).sub(at) : push.clone().negate();
    const normal = new THREE.Vector2(Math.cos(theta), Math.sin(theta));
    if (normal.x * toward.dot(right) + normal.y * toward.dot(up) > 0) theta += Math.PI;
    arc.rotateZ(theta);
    arc.scale.setScalar(size);
    const radial = right.clone().multiplyScalar(Math.cos(theta)).add(up.clone().multiplyScalar(Math.sin(theta)));
    arc.position.copy(at).addScaledVector(radial, -0.62 * size);
    if (thrust) { if (ring) this.#groundRing(at, 0xffdc8a, 0.5 * bite, true); }
    else if (crescent) this.#addTransient(arc, { life: (big ? 0.2 : 0.15) * bite, expand: 1.6, fade: true });

    const core = new THREE.Mesh(this.impactFlashGeometry, this.#basicMaterial(0xfff4dc));
    core.position.copy(at);
    core.scale.setScalar((big ? 0.75 : 0.5) * bite);
    this.#addTransient(core, { life: 0.09, expand: 3.2, shrink: true, spin: new THREE.Vector3(4, 6, 3) });

    // sparks: most thrown on along the cut (the edge dragging through the plate), the rest off the plate, back at the
    // attacker and up; the heavy chop's driven down and out
    for (let i = 0, n = this.#many(Math.round((big ? 30 : 18) * bite)); i < n; i += 1) {
      const spark = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial(i % 3 ? 0xffcf6a : 0xfff3c4));
      spark.position.copy(at);
      const along = i % 4 !== 0;
      const velocity = along
        ? way.clone().multiplyScalar(2.5 + Math.random() * 4).add(push.clone().multiplyScalar(0.4 + Math.random() * 1.4))
          .add(new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.3) * 1.6, (Math.random() - 0.5) * 1.6))
        : push.clone().multiplyScalar(-(0.8 + Math.random() * 1.8)).add(side.clone().multiplyScalar((Math.random() - 0.5) * 3))
          .add(new THREE.Vector3(0, 0.8 + Math.random() * 2.6, 0));
      spark.lookAt(at.clone().add(velocity));
      this.#addTransient(spark, { velocity, life: 0.2 + Math.random() * 0.22, shrink: true, gravity: 9, drag: 2.2 });
    }
    for (let i = 0, n = this.#many(Math.round((big ? 7 : 4) * bite)); i < n; i += 1) {
      const chip = new THREE.Mesh(this.chipGeometry, this.#basicMaterial(i % 2 ? 0x55585c : 0x8a8f94));
      chip.position.copy(at);
      const velocity = push.clone().multiplyScalar(1.2 + Math.random() * 1.8).addScaledVector(way, 1 + Math.random())
        .add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 2, (Math.random() - 0.5) * 2.4));
      this.#addTransient(chip, { velocity, life: 0.5 + Math.random() * 0.3, gravity: 14, spin: new THREE.Vector3(9, 11, 7), shrink: true });
    }
    // (a light on the plate for an instant: what makes the hit land in a dim yard)
    this.#flashLight(at, 0xffd9a0, (big ? 2.2 : 1.4) * bite, 0.07, 3);
  }

  /** The killing blow: dust knocked up round the feet as the body goes down, and embers rising off it (no ring). */
  killBurst(point) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const feet = { x: at.x, y: at.y - 1.15, z: at.z };
    for (let i = 0, n = this.#many(6); i < n; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
      this.#dust(feet, { size: 1.1, rise: 0.4, life: 0.6, velocity: new THREE.Vector3(Math.cos(angle) * 1.6, 0.3, Math.sin(angle) * 1.6) });
    }
    for (let i = 0, n = this.#many(24); i < n; i += 1) {
      const ember = new THREE.Mesh(this.emberGeometry, this.emberMaterials[i % 2]);
      ember.position.set(at.x + (Math.random() - 0.5) * 0.6, at.y - 0.4 + Math.random() * 0.8, at.z + (Math.random() - 0.5) * 0.6);
      this.#addTransient(ember, { velocity: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.8), life: 0.6 + Math.random() * 0.5, shrink: true, spin: new THREE.Vector3(3, 4, 5) });
    }
  }

  /**
   * Steel meeting steel on a guard, where the blades met: a flat flash, and sparks, most thrown back off the guard at
   * the attacker, some scraped on along the cut's way (`travel`, hitFeel cutTravel). A parry: brighter, and a thin
   * white glint drawn along the caught blade's line for an instant. A broken guard (`heavy`): more of everything.
   */
  blockBurst(point, dir, { heavy = false, parry = false, frost = false, travel = null } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const push = new THREE.Vector3(dir?.x ?? 0, 0, dir?.z ?? 0);
    if (push.lengthSq() < 1e-6) push.set(0, 0, 1);
    push.normalize();
    const way = travel ? new THREE.Vector3(travel.x, travel.y, travel.z).normalize() : null;
    const color = parry ? 0xbff4ff : frost ? 0x79cfff : 0xfff0c8;
    const flash = new THREE.Mesh(this.impactFlashGeometry, this.#basicMaterial(color));
    flash.position.copy(at);
    flash.scale.setScalar(parry ? 0.7 : heavy ? 0.6 : 0.45);
    this.#addTransient(flash, { life: parry ? 0.14 : 0.08, expand: parry ? 4.5 : 3, shrink: true, spin: new THREE.Vector3(5, 3, 6) });
    for (let i = 0, n = this.#many((heavy || parry ? 24 : 14)); i < n; i += 1) {
      const spark = new THREE.Mesh(this.sparkGeometry, this.#basicMaterial(i % 2 ? color : frost ? 0xe8fbff : 0xffd27a));
      spark.position.copy(at);
      // (one in three scraped on along the cut, the rest back off the guard toward the attacker)
      const velocity = way && i % 3 === 0
        ? way.clone().multiplyScalar(2.5 + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5))
        : push.clone().multiplyScalar(-(1.5 + Math.random() * 3)).add(new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 3.5, (Math.random() - 0.5) * 5));
      spark.lookAt(at.clone().add(velocity));
      this.#addTransient(spark, { velocity, life: 0.2 + Math.random() * 0.2, shrink: true, gravity: 9, drag: 2 });
    }
    if (parry) {
      // the glint: the caught blade's line lit for an instant
      const glint = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial(0xffffff));
      glint.position.copy(at);
      glint.lookAt(at.clone().add(way ?? push.clone().cross(new THREE.Vector3(0, 1, 0))));
      glint.scale.set(0.6, 0.6, 9);
      this.#addTransient(glint, { life: 0.09, shrink: true });
      this.#flashLight(at, 0xcfefff, 2.2, 0.08, 3.5);
    }
  }

  /**
   * Spells & Chivalry's automatic parry: the blow struck down by the light on the guard, not by a hand that saw it
   * coming. A gold flash where it was met and a ring of light standing across the way it came, wide enough to be seen
   * from anywhere in the fight. `close`: my own, a sword's length from my eyes (a thinner ring, no flash to fill the view).
   */
  automaticParry(point, { close = false } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    if (!close) {
      const flash = new THREE.Mesh(this.impactFlashGeometry, this.#basicMaterial(0xffe6a6));
      flash.position.copy(at); flash.scale.setScalar(0.8);
      this.#addTransient(flash, { life: 0.12, expand: 4, shrink: true, spin: new THREE.Vector3(3, 6, 5) });
    }
    this.#groundRing(at, 0xffd277, close ? 0.5 : 0.8, true);
    this.#groundRing(at, 0x8bf4ff, close ? 0.3 : 0.5, true);
    this.#flashLight(at, 0xffdf9a, 3, 0.14, 5);
  }

  /**
   * The ground torn up under Spells & Chivalry's stab, along the whole of its reach: `from` the knight's eyes, `way` the
   * aim, `reach` metres. Each piece goes up as the point passes over it. Nothing where the stab is well off the ground.
   */
  stabScour(from, way, reach) {
    const go = new THREE.Vector3(way.x, way.y, way.z).normalize(), side = new THREE.Vector3(-go.z, 0, go.x).normalize();
    for (let i = 0, n = this.#many(24); i < n; i += 1) {
      const far = 1.3 + (reach - 1.3) * (i + Math.random() * 0.8) / n, at = new THREE.Vector3(from.x, from.y, from.z).addScaledVector(go, far), ground = this.groundBelow?.(at);
      if (!Number.isFinite(ground) || at.y - ground > 2.4) continue;
      at.y = ground; at.addScaledVector(side, (Math.random() - 0.5) * 0.35);
      const flung = go.clone().setY(0).multiplyScalar(2.2 + Math.random() * 2.6).addScaledVector(side, (i % 2 ? 1 : -1) * (0.7 + Math.random() * 1.3));
      if (i % 3 === 0) { this.#dust(at, { size: 0.35 + 0.4 * far / reach, life: 0.36 + Math.random() * 0.16, color: 0xb8a280, velocity: flung.clone().multiplyScalar(0.6).setY(0.7 + Math.random() * 0.6) }); continue; }
      const chip = new THREE.Mesh(this.chipGeometry, this.#basicMaterial([0x6d5a41, 0x8d7550, PROWESS_LIGHT.base][i % 5 === 0 ? 2 : i % 2])); chip.position.copy(at); chip.position.y += 0.05; chip.scale.setScalar(0.5 + Math.random() * 0.8);
      this.#addTransient(chip, { velocity: flung.multiplyScalar(1.2).setY(2 + Math.random() * 2.2), life: 0.4 + Math.random() * 0.2, gravity: 13, spin: new THREE.Vector3(9, 7, 11), shrink: true, floorY: ground });
    }
    // ...and as the light goes out of the air it was in, embers of it left there, going on a little and down
    let left = this.#many(16); const start = new THREE.Vector3(from.x, from.y, from.z);
    this.#addTransient(new THREE.Object3D(), { life: 0.3, tick: (age) => {
      for (; left > 0 && age > 0.12 + 0.01 * (left % 12); left -= 1) {
        const ember = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial(left % 3 ? 0xff8a1a : 0xffd08a)), far = 1 + (reach - 1) * Math.random();
        ember.position.copy(start).addScaledVector(go, far).add(new THREE.Vector3((Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.14 - 0.25 * (1 - far / reach), (Math.random() - 0.5) * 0.14)); ember.scale.setScalar(0.45 + Math.random() * 0.4);
        this.#addTransient(ember, { velocity: go.clone().multiplyScalar(0.8 + Math.random() * 1.6).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.8)), life: 0.35 + Math.random() * 0.4, shrink: true, gravity: 1.6 });
      }
    } });
  }

  /** Under a Spells & Chivalry spin (at the eyes, `from`): dust drawn up off the ground after the blade as it comes round to `way`, over `seconds`. */
  spinScour(from, way, seconds) {
    const count = this.#many(26), aim = Math.atan2(-way.x, -way.z), eye = new THREE.Vector3(from.x, from.y, from.z); let made = 0;
    this.#addTransient(new THREE.Object3D(), { life: seconds + 0.05, tick: (age) => {
      for (; made < count && made / count <= age / seconds; made += 1) {
        const turn = aim + (1 - made / count) * Math.PI * 2, out = new THREE.Vector3(-Math.sin(turn), 0, -Math.cos(turn)), on = new THREE.Vector3(-out.z, 0, out.x), at = eye.clone().addScaledVector(out, 1.5 + Math.random() * 0.5), ground = this.groundBelow?.(at);
        if (!Number.isFinite(ground) || at.y - ground > 2.4) continue;
        at.y = ground; const flung = on.multiplyScalar(2.4).addScaledVector(out, 1.6 + Math.random() * 1.4);
        if (made % 3 === 0) { this.#dust(at, { size: 0.24 + Math.random() * 0.2, life: 0.4 + Math.random() * 0.2, color: 0xb8a280, velocity: flung.multiplyScalar(0.6).setY(0.6 + Math.random() * 0.5) }); continue; }
        const chip = new THREE.Mesh(this.chipGeometry, this.#basicMaterial(made % 4 ? 0x6d5a41 : 0x8d7550)); chip.position.copy(at); chip.position.y += 0.05; chip.scale.setScalar(0.5 + Math.random() * 0.8);
        this.#addTransient(chip, { velocity: flung.setY(1.8 + Math.random() * 2), life: 0.4 + Math.random() * 0.2, gravity: 13, spin: new THREE.Vector3(9, 7, 11), shrink: true, floorY: ground });
      }
    } });
  }

  /**
   * One of Spells & Chivalry's strikes landing on someone, each in its own way, over the ordinary burst of a cut: one
   * flash at the point, and the shape of the blow. The stab goes in and out: sparks off
   * a forge, driven out of their back along the thrust, and some thrown back. The slash leaves its mark standing across them in the element, and throws its embers after
   * the blade. The spin rakes round: a gold mark, and a fan of sparks flung the way it was going.
   * strike: 'stab' | 'slash' | 'spin'; way: the way the blade was going (a unit vector); element: the slash's;
   * close: struck by my own hand (smaller, or it fills the view).
   */
  chivalryHit(point, { strike = 'stab', way = { x: 0, y: 0, z: -1 }, element = 'fire', close = false, first = true, champion = false } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z), go = new THREE.Vector3(way.x, way.y, way.z).normalize(), size = close ? 0.78 : 1;
    const look = champion ? CHAMPION_LIGHT : strike === 'slash' ? ELEMENT_LIGHT[element] ?? ELEMENT_LIGHT.fire : strike === 'stab' ? PROWESS_LIGHT : CHIVALRY_GOLD;
    const eye = this.camera.getWorldPosition(new THREE.Vector3()), toEye = eye.clone().sub(at).normalize();
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ color: look.tip, map: starTexture(), transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    // (stood off the plate toward whoever is looking, or the half of it is inside them)
    flash.position.copy(at).addScaledVector(toEye, 0.35); flash.renderOrder = 17;
    const wide = (strike === 'slash' ? 2.5 : strike === 'stab' ? 1.5 : 1.6) * size * (first ? 1 : 0.6);
    this.#addTransient(flash, { life: 0.17, own: true, essential: true, tick: (age) => { const u = Math.min(1, age / 0.17); flash.scale.setScalar(wide * (0.45 + 0.55 * Math.sin(Math.min(1, u * 2.4) * Math.PI / 2))); flash.material.opacity = 1 - u * u; } });
    // (one flare of light to a strike, however many it goes through)
    if (first) this.#flashLight(at, look.base, strike === 'slash' ? 9 : 6, 0.16, 6);
    if (strike === 'stab') {
      // (the blade of light goes through them and out of their back by itself, chivalryBlade.mjs: here it is only the blow)
      this.#forgeSparks(at.clone().addScaledVector(go, 0.3), go, this.#many(close ? 16 : 22)); if (!close) this.#forgeSparks(at.clone().addScaledVector(go, -0.15), go.clone().negate(), this.#many(8), 0.6);
    } else {
      const slash = strike === 'slash';
      this.#cutMark(at, go, look, { long: (slash ? 1.75 : 1.2) * size, tall: slash ? 1.5 : 1, life: slash ? 0.3 : 0.2 });
    }
    // what is thrown on: out of their back, or after the blade
    const spread = strike === 'stab' ? 1.1 : strike === 'spin' ? 2.4 : 3, count = this.#many((strike === 'slash' ? 26 : 18) * (close ? 0.8 : 1));
    for (let i = 0; i < count; i += 1) {
      const spark = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial(i % 3 ? look.base : look.tip));
      const velocity = go.clone().multiplyScalar((strike === 'stab' ? 7 : 5) + Math.random() * 6).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.35) * spread, (Math.random() - 0.5) * spread));
      spark.position.copy(at).addScaledVector(go, strike === 'stab' ? 0.35 : 0); spark.lookAt(spark.position.clone().add(velocity)); spark.scale.set(1.2, 1.2, 1.7);
      this.#addTransient(spark, { velocity, life: 0.22 + Math.random() * 0.24, shrink: true, gravity: 7, drag: 2.6 });
    }
  }

  // sparks as they come off hot iron under the hammer: long thin ones, white going to orange, falling, and slow to go out
  #forgeSparks(at, go, count, force = 1) {
    for (let i = 0; i < count; i += 1) {
      const spark = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial([0xfff3d6, 0xffb347, 0xff7a1a][i % 3])), open = 1.2 + Math.random() * 3.2, a = Math.random() * Math.PI * 2;
      const velocity = go.clone().multiplyScalar((4 + Math.random() * 9) * force).add(new THREE.Vector3(Math.cos(a) * open, Math.sin(a) * open * 0.8 + 1, Math.sin(a * 1.7) * open).multiplyScalar(force));
      spark.position.copy(at); spark.lookAt(spark.position.clone().add(velocity)); spark.scale.set(0.5, 0.5, 1.2 + Math.random() * 1.4);
      this.#addTransient(spark, { velocity, life: 0.3 + Math.random() * 0.4, shrink: true, gravity: 9, drag: 2.2 });
    }
  }

  // the mark a cut leaves standing in the air across whoever it met, along `go`: drawn in a frame or two, then thinning
  #cutMark(at, go, look, { long, tall, life }) {
    const toEye = this.camera.getWorldPosition(new THREE.Vector3()).sub(at).normalize();
    const across = go.clone().addScaledVector(toEye, -go.dot(toEye)); if (across.lengthSq() < 1e-4) across.set(1, 0, 0); across.normalize();
    // (its face to whoever is looking, and stood off the plate toward them)
    const facing = new THREE.Matrix4().makeBasis(across, toEye.clone().cross(across), toEye);
    for (const [i, material] of [chivalryGlow(look.base, THREE.NormalBlending), chivalryGlow(new THREE.Color(look.tip).lerp(new THREE.Color(0xffffff), 0.6), THREE.NormalBlending)].entries()) {
      const mark = new THREE.Mesh(this.chivalryMarkGeometry ??= cutMark(0.16), material), wide = tall * (i ? 0.45 : 1.15);
      mark.renderOrder = 16 + i; mark.position.copy(at).addScaledVector(toEye, 0.4); mark.quaternion.setFromRotationMatrix(facing);
      this.#addTransient(mark, { life, own: true, essential: true, tick: (age) => {
        const u = Math.min(1, age / life);
        mark.scale.set(long * Math.min(1, 0.35 + age / 0.05), wide * (1 - u) ** 0.7, 1); mark.material.opacity = 1 - u ** 3;
      } });
    }
  }

  /**
   * An elemental slash's spell let into whoever it cut (`element`, shared/src/chivalryElements.mjs), going `dir` across
   * the ground: a lick of flame, a crack of ice, a whirl of air, a hammering or a jolt.
   */
  elementalCut(point, dir, element, { spell = 'fireball' } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    if (spell === 'coreflagration' && element === 'fire') {
      // (rock, not only flame: molten pieces of the core knocked off them, dark ones among them, falling)
      this.fireBurst('vortex', at, { radius: 0.9, power: 0.45 });
      for (let i = 0, n = this.#many(16); i < n; i += 1) {
        const rock = new THREE.Mesh(this.chipGeometry, this.#basicMaterial(i % 3 === 0 ? 0x2a1d18 : i % 2 ? 0xff6a1e : 0xffb347));
        rock.position.copy(at); rock.scale.setScalar(0.6 + Math.random() * 0.8);
        const velocity = new THREE.Vector3((dir?.x ?? 0) * 2.6 + (Math.random() - 0.5) * 4.6, 1.6 + Math.random() * 3.4, (dir?.z ?? 0) * 2.6 + (Math.random() - 0.5) * 4.6);
        this.#addTransient(rock, { velocity, life: 0.55 + Math.random() * 0.35, gravity: 13, spin: new THREE.Vector3(9, 7, 11), shrink: true });
      }
    }
    else if (element === 'fire') this.fireBurst('fireball', at, { radius: 0.85, power: 0.4 });
    else if (element === 'frost') this.impact(at, { spell: 'frostfire', radius: 1.15 });
    else if (element === 'steel') {
      // (hammered: a second mark struck down across the first, and iron splinters)
      this.steelGlint(at, dir, { strength: 1, scale: 1.35, ring: false }); this.#cutMark(at, new THREE.Vector3(0.18, -1, 0), ELEMENT_LIGHT.steel, { long: 1.35, tall: 1.5, life: 0.26 });
      for (let i = 0, n = this.#many(12); i < n; i += 1) {
        const shard = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial(i % 2 ? 0xf4f9ff : 0x9fb4c8)), velocity = new THREE.Vector3((dir?.x ?? 0) * 3 + (Math.random() - 0.5) * 6, Math.random() * 4, (dir?.z ?? 0) * 3 + (Math.random() - 0.5) * 6);
        shard.position.copy(at); shard.scale.set(1.8, 1.8, 2.1); shard.lookAt(at.clone().add(velocity));
        this.#addTransient(shard, { velocity, life: 0.35 + Math.random() * 0.25, gravity: 11, drag: 1.4, shrink: true });
      }
    }
    else if (element === 'lightning') {
      // (down into them from a sword's length overhead. Not out of the sky, and nobody is frozen by the cold either: both
      // are All-Natural Disaster's)
      const from = { x: at.x - (dir?.x ?? 0) * 0.5 + (Math.random() - 0.5) * 0.5, y: at.y + 2.1, z: at.z - (dir?.z ?? 0) * 0.5 + (Math.random() - 0.5) * 0.5 };
      this.elementalArc(from, at); this.sparks(at, 0xffdf63, 12); this.#groundRing(at, 0xffcb32, 0.5, true); this.#flashLight(at, 0xffdf63, 6, 0.12, 5); }
    else {
      const way = new THREE.Vector3(dir?.x ?? 0, 0.12, dir?.z ?? 1).normalize();
      this.#galeStreaks(at.clone().addScaledVector(way, -1.2), way, { halfAngleDeg: 18, pressureHalfAngleDeg: 30, pressureReach: 4.2 }, 12, 1.6);
      // (and a whirl of it winding up round them, thin and close, as they are thrown out of it)
      const mid = { x: at.x + (dir?.x ?? 0) * 0.25, z: at.z + (dir?.z ?? 0) * 0.25 };
      for (let i = 0; i < 4; i += 1) {
        const hoop = new THREE.Mesh(this.galeHoopGeometry ??= chivalryRing(0.13, 32), chivalryGlow(i % 2 ? 0xb9f2cf : 0x5fc48f, THREE.NormalBlending)), wait = i * 0.05, turn = i * 1.9;
        this.#addTransient(hoop, { life: 0.36 + wait, own: true, essential: true, tick: (age) => {
          const u = Math.max(0, Math.min(1, (age - wait) / 0.36));
          hoop.visible = age >= wait; hoop.position.set(mid.x, at.y - 1 + i * 0.4 + 0.5 * u, mid.z);
          hoop.rotation.set(0.32 * Math.cos(turn + age * 16), age * 16, 0.32 * Math.sin(turn + age * 16)); hoop.scale.setScalar(0.4 + (0.24 + 0.07 * i) * (1 - (1 - u) ** 2)); hoop.material.opacity = 0.75 * (1 - u * u);
        } });
      }
    }
  }

  /**
   * More Prowess to You: what was theirs, drawn out of them in sparks and gone, one after another, into the one who
   * struck (`into`: () => a point, followed as they move). Gold, as the meter is (colors: stamina is its own bar's blue).
   */
  prowessTaken(from, into, { amount = 20, colors = [0xffb03a, 0xffe3a0] } = {}) {
    const start = new THREE.Vector3(from.x, from.y, from.z), count = this.#many(Math.round(8 + Math.min(40, amount) * 0.5));
    this.#groundRing(start, colors[0], 0.7, true);
    this.#flashLight(start, colors[0], 4, 0.18, 4.5);
    for (let i = 0; i < count; i += 1) {
      const mote = new THREE.Mesh(this.impactFlashGeometry, this.#basicMaterial(colors[i % 3 ? 0 : 1]));
      const a = i / count * Math.PI * 2, out = new THREE.Vector3(Math.cos(a) * 0.7, 0.35 + (i % 4) * 0.22, Math.sin(a) * 0.7), size = 0.05 + (i % 3) * 0.018;
      const goal = new THREE.Vector3(), wait = i / count * 0.22, over = 0.42, at = start.clone();
      mote.position.copy(start); mote.scale.setScalar(size);
      this.#addTransient(mote, { life: wait + over, tick: (age) => {
        const u = Math.max(0, Math.min(1, (age - wait) / over)), end = into?.() ?? null;
        at.copy(start).addScaledVector(out, Math.sin(Math.min(1, u * 1.25) * Math.PI) * (1 - u * 0.4));
        if (end) at.lerp(goal.set(end.x, end.y, end.z), u * u * (3 - 2 * u));
        mote.position.copy(at); mote.scale.setScalar(size * (0.4 + 0.6 * Math.min(1, u * 5)) * (1 - Math.max(0, u - 0.8) * 4));
      } });
    }
  }

  /** The lightning an elemental slash sends on to the next one along: a bolt from one body to the other, there and gone. */
  elementalArc(from, to) {
    const bolt = createConductDischarge(from, to, { stout: 0.4 });
    this.#addTransient(bolt, { life: 0.32, tick: (age) => updateConductAppearance(bolt, age),
      onEnd: () => { for (const mesh of bolt.children) { mesh.geometry.dispose(); mesh.material.dispose(); } } });
    this.sparks(to, 0xffdf63, 16);
    this.#flashLight(new THREE.Vector3(to.x, to.y, to.z), 0xffdf63, 6, 0.14, 5);
  }

  /**
   * Gale Garner lets go: a body of moving air, not a mark on the ground. A translucent cone of wind (its pressure) with
   * a denser heart inside it, both white streaked with pale sage and billowing, their front racing out from the hand
   * and the air behind it rushing on; ribbons of air twisting out round it; a breath of air bursting from the hand;
   * streaks of wind rushing past; and dust (and on grass, torn blades) blown along the ground wherever the gust runs
   * low over it. origin/direction: where it leaves and which way (unit); cone: its reach and angles
   * (shared/src/spells.mjs), so what is seen is where it pushes. ground: { groundAt(x, z, y) → the floor's height there
   * or null, surfaceAt(x, z, y) → 'stone' | 'grass' | 'earth' }; without it, no dust.
   */
  galeBlast(origin, direction, cone, { groundAt = null, surfaceAt = null, thin = 1 } = {}) {
    const from = new THREE.Vector3(origin.x, origin.y, origin.z);
    const dir = new THREE.Vector3(direction.x, direction.y, direction.z).normalize();
    const spread = (cone.pressureHalfAngleDeg * Math.PI) / 180;

    // the body of the gust: its pressure (wide, faint), its heart (narrower, denser), the ribbons round it, the wavy
    // lines and the wisps, each playing out over the gust's life (galeVolumeAt) and rolling further out as it goes. All
    // of it is one body that stays at its caster's hand and turns with their aim while the gust blows (the handle's
    // follow()); what it blows loose (streaks, dust, grass) flies free
    const shapes = this.#windShapes(cone);
    const gust = new THREE.Group();
    gust.position.copy(from);
    gust.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    this.scene.add(gust);
    const bodyLife = cone.lastsSec + 0.08;
    const playback = GALE_VOLUME.life / bodyLife;
    const body = (geometry, material, length, { opacity, swirl = null, near = null, haze = null, rim = null, lag = 1 }) => {
      lag = Math.min(1, lag);
      const mesh = new THREE.Mesh(geometry, material.clone());
      mesh.rotateZ(Math.random() * Math.PI * 2);
      mesh.scale.setScalar(length);
      mesh.frustumCulled = false;
      const u = mesh.material.uniforms;
      u.uOpacity.value = opacity * thin;
      if (swirl !== null) u.uSwirl.value = swirl;
      if (near !== null) u.uNear.value = near;
      if (haze !== null) u.uHaze.value = haze;
      if (rim !== null) u.uRimFill.value = rim;
      this.#addTransient(mesh, {
        parent: gust,
        life: bodyLife * lag,
        own: true,
        // rolling out: longer and wider as it goes
        expand: GALE_VOLUME.spread / (bodyLife * lag),
        tick: (age) => {
          const at = galeVolumeAt(age / lag * playback);
          if (u.uHead) u.uHead.value = at.head;
          if (u.uTime) u.uTime.value = age;
          if (u.uFront) u.uFront.value = at.front;
          if (u.uTurb) u.uTurb.value = at.turbulence;
          u.uFade.value = at.fade;
        },
      });
    };
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    // the pressure's sides filled out with a soft wall of air, green toward its edge
    body(shapes.pressure, this.windConeMaterial, cone.pressureReach * 0.95, { opacity: 0.5, swirl: 0.25, near: 0.2, rim: 0.55, lag: 1.12 });
    body(shapes.heart, this.windConeMaterial, cone.reach, { opacity: 0.8, swirl: 0.45, near: 0.12, haze: 0.14, rim: 0.25 });
    body(pick(shapes.ribbons), this.windRibbonMaterial, cone.reach * 1.2, { opacity: 0.75 });
    // wavy lines of wind, white and green, rippling out along the sides; and wisps curling out through it
    body(pick(shapes.waves), this.windWaveMaterial, cone.pressureReach * 0.9, { opacity: 0.8, lag: 1.08 });
    body(pick(shapes.wisps), this.windWispMaterial, cone.pressureReach * 0.85, { opacity: 0.85, lag: 1.15 });
    const born = performance.now() / 1000;
    const turned = new THREE.Quaternion();
    const handle = {
      cancel() { gust.removeFromParent(); },
      /** Keep the gust at its caster's hand and along their aim (eased, so it sways with the arm rather than jumps). */
      follow(origin, direction) {
        if (!gust.parent) return;
        gust.position.set(origin.x, origin.y, origin.z);
        const way = new THREE.Vector3(direction.x, direction.y, direction.z);
        if (way.lengthSq() < 1e-8) return;
        turned.setFromUnitVectors(new THREE.Vector3(0, 0, 1), way.normalize());
        gust.quaternion.slerp(turned, 0.35);
      },
      get alive() { return Boolean(gust.parent) && performance.now() / 1000 - born < bodyLife; },
    };
    this.gustBodies.push({ gust, until: born + bodyLife });
    // more wind keeps leaving the hand while the gust blows
    for (const delay of [cone.lastsSec * 0.28, cone.lastsSec * 0.58]) {
      setTimeout(() => {
        if (!gust.parent) return;
        const at = gust.getWorldPosition(new THREE.Vector3());
        const way = new THREE.Vector3(0, 0, 1).applyQuaternion(gust.quaternion);
        this.#galeStreaks(at, way, cone, 6, 0.8);
      }, delay * 1000);
    }

    // a breath of air bursting from the hand
    const breath = new THREE.Sprite(this.windPuffMaterial);
    breath.position.copy(from).addScaledVector(dir, 0.5);
    breath.scale.setScalar(0.5);
    this.#addTransient(breath, { velocity: dir.clone().multiplyScalar(4), life: 0.26, expand: 5, fade: true, drag: 3 });

    this.#galeStreaks(from, dir, cone, 16, 1);
    // what it blows off the ground: only where the pressure reaches down to it
    const along = new THREE.Vector3(dir.x, 0, dir.z);
    if (!groundAt || along.lengthSq() < 1e-4) return handle;
    along.normalize();
    const across = new THREE.Vector3(-along.z, 0, along.x);
    for (let i = 0; i < 18; i += 1) {
      const d = 1 + Math.random() * cone.pressureReach * 0.8;
      const wide = Math.tan(spread) * d * 0.7;
      const x = from.x + dir.x * d + across.x * (Math.random() - 0.5) * 2 * wide;
      const z = from.z + dir.z * d + across.z * (Math.random() - 0.5) * 2 * wide;
      const floor = groundAt(x, z, from.y);
      const low = from.y + dir.y * d - (floor ?? -Infinity);
      if (floor === null || low > Math.tan(spread) * d + 0.5 || low < -0.5) continue;
      const surface = surfaceAt?.(x, z, floor) ?? 'earth';
      const strength = 1 - d / (cone.pressureReach + 1);
      const puff = new THREE.Sprite(this.dustMaterials.get(surface) ?? this.dustMaterials.get('earth'));
      puff.position.set(x, floor + 0.12 + Math.random() * 0.2, z);
      puff.scale.setScalar(0.35 + Math.random() * 0.25);
      const velocity = along.clone().multiplyScalar((3 + Math.random() * 4) * (0.5 + strength)).add(new THREE.Vector3(0, 0.5 + Math.random() * 1.1, 0));
      this.#addTransient(puff, { velocity, life: 0.7 + Math.random() * 0.5, expand: 2.2, fade: true, drag: 2.4 });
      // on grass, a few blades torn loose and tumbling off with it
      if (surface === 'grass' && i % 2 === 0) {
        const blade = new THREE.Mesh(this.grassGeometry, this.grassMaterials[i % 4 === 0 ? 0 : 1]);
        blade.position.set(x, floor + 0.08, z);
        blade.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
        const fling = along.clone().multiplyScalar((4 + Math.random() * 4) * (0.5 + strength)).add(new THREE.Vector3(0, 1.4 + Math.random() * 1.6, 0));
        this.#addTransient(blade, { velocity: fling, life: 0.8 + Math.random() * 0.4, gravity: 4.5, drag: 1.6, spin: { x: 9 * Math.random(), y: 12, z: 7 * Math.random() } });
      }
    }
    return handle;
  }

  /**
   * Compile the shaders of effects first seen mid-fight (a gust's air, streaks, dust and grass; a Gale's ball), where
   * the browser allows off the frame, so the first of them does not stall one. `scene`: where they will be drawn.
   */
  warm(renderer, scene = this.scene) {
    const group = new THREE.Group();
    const shapes = this.#windShapes(SPELLS.gale.cone);
    group.add(new THREE.Mesh(shapes.heart, this.windConeMaterial));
    group.add(new THREE.Mesh(shapes.ribbons[0], this.windRibbonMaterial));
    group.add(new THREE.Mesh(shapes.waves[0], this.windWaveMaterial));
    group.add(new THREE.Mesh(shapes.wisps[0], this.windWispMaterial));
    // (the Gale ball in the palm shares its shaders with this one, kept so they stay built: ready for the first hand)
    this.warmGaleOrb ??= createGaleOrb();
    group.add(this.warmGaleOrb);
    // (and so with a thrown spell's orb and the blast of its breaking: each is made and let go one by one, and three.js
    // lets a shader go with the last thing that used it, so a Blister Ballet's ember a revolution built them again
    // every time; one of each kept here, they are never let go)
    this.warmOrbs ??= ['fireball', 'frostfire'].map((spell) => createElementalOrb(spell));
    for (const orb of this.warmOrbs) group.add(orb);
    this.warmBlast ??= new THREE.Mesh(this.blastFrontGeometry, createBlastFrontMaterial('fireball'));
    group.add(this.warmBlast);
    this.warmFires ??= warmFireKit();
    group.add(this.warmFires);
    this.warmElements ??= warmElementKit();
    group.add(this.warmElements);
    this.warmIce ??= new IceBurst({ radius: 0.01, count: 1 });
    group.add(this.warmIce.mesh);
    this.warmVortex ??= warmVortexTrail();
    group.add(this.warmVortex);
    this.warmChivalry ??= warmChivalryLights();
    group.add(this.warmChivalry);
    this.warmBolt ??= this.boltTrails.warm(); group.add(this.warmBolt); this.warmArc ??= this.championArcs.warm(); group.add(this.warmArc);
    this.warmShards ??= warmBladeShards(); group.add(this.warmShards);
    this.warmAbyss ??= warmAbyss(); group.add(this.warmAbyss);
    group.add(new THREE.Sprite(this.windPuffMaterial));
    group.add(new THREE.Mesh(this.windStreakGeometry, this.windMaterial));
    group.add(new THREE.Sprite(this.dustMaterials.get('earth')));
    group.add(new THREE.Mesh(this.grassGeometry, this.grassMaterials[0]));
    return (renderer.compileAsync?.(group, this.camera, scene) ?? Promise.resolve(renderer.compile(group, this.camera, scene))).catch(() => {});
  }

  // streaks of wind: most sweep out low and to either side (from the hand, wind rushing past on the left and right and
  // skimming the ground, not a burst of sparks), a few down its heart further out; fast and stretched, spent toward
  // the edge of the pressure. `scale`: how bright
  #galeStreaks(from, dir, cone, count, scale) {
    const up = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    const lift = new THREE.Vector3().crossVectors(side, dir).normalize();
    const heart = (cone.halfAngleDeg * Math.PI) / 180;
    const spread = (cone.pressureHalfAngleDeg * Math.PI) / 180;
    const off = (angle, around) => dir.clone().multiplyScalar(Math.cos(angle))
      .addScaledVector(side, Math.sin(angle) * Math.cos(around))
      .addScaledVector(lift, Math.sin(angle) * Math.sin(around)).normalize();
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const outer = i < count * 0.75;
      const angle = outer ? spread * (0.4 + 0.6 * Math.random()) : heart * (0.15 + 0.4 * Math.random());
      // round the gust from its right (0) through below it (-pi/2) to its left (pi): mostly the sides, some low
      const around = outer ? (i % 3 === 2 ? -Math.PI / 2 : i % 3 === 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.1 : Math.random() * Math.PI * 2;
      const way = off(angle, around);
      const at = outer ? 0.9 + Math.random() * 1.4 : 1.8 + Math.random() * 1.6;
      const speed = 16 + Math.random() * 8;
      const streak = new THREE.Mesh(this.windStreakGeometry, this.windMaterial);
      streak.position.copy(from).addScaledVector(way, at);
      streak.lookAt(streak.position.clone().add(way));
      streak.scale.set(1, 1, 1.3 + Math.random() * 1.3);
      const left = Math.max(0.6, cone.pressureReach - at);
      this.#addTransient(streak, { velocity: way.multiplyScalar(speed), life: (left / speed) * (0.45 + Math.random() * 0.35), fade: true, drag: 1.2 });
      streak.material.opacity = streak.userData.baseOpacity = (outer ? 0.34 : 0.22) * scale;
    }
  }

  // the gust's shapes for a cone of these angles: its pressure's shell, its heart's, and a few sets of ribbons
  #windShapes(cone) {
    const key = `${cone.halfAngleDeg}/${cone.pressureHalfAngleDeg}`;
    let shapes = this.windShapes.get(key);
    if (!shapes) {
      const heart = Math.tan((cone.halfAngleDeg * Math.PI) / 180);
      shapes = {
        pressure: windConeGeometry(Math.tan((cone.pressureHalfAngleDeg * Math.PI) / 180)),
        heart: windConeGeometry(heart),
        ribbons: [0, 1, 2].map(() => windRibbonGeometry(heart)),
        waves: [0, 1, 2].map(() => windWaveGeometry(Math.tan((cone.pressureHalfAngleDeg * Math.PI) / 180))),
        wisps: [0, 1, 2].map(() => windWispGeometry(Math.tan((cone.pressureHalfAngleDeg * Math.PI) / 180))),
      };
      this.windShapes.set(key, shapes);
    }
    return shapes;
  }

  /** A Gale gathering in someone's hand: wisps of air drawn in to it, turning as they come. */
  galeGather(pointOrProvider, { gatherSec = SPELLS.gale.gatherSec } = {}) {
    const provider = typeof pointOrProvider === 'function' ? pointOrProvider : () => ({ origin: pointOrProvider });
    const initial = provider();
    if (!initial?.origin) return null;
    const wisps = [];
    const at = new THREE.Vector3(initial.origin.x, initial.origin.y, initial.origin.z);
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const wisp = new THREE.Mesh(this.windStreakGeometry, this.windMaterial);
      wisp.position.copy(at);
      wisp.scale.set(1, 1, 0.3);
      wisps.push(wisp);
      this.#addTransient(wisp, {
        life: gatherSec, fade: true,
        tick: (age) => {
          const pose = provider();
          if (!pose?.origin) { wisp.visible = false; return; }
          const progress = Math.min(1, age / Math.max(0.001, gatherSec));
          const reach = 0.65 * (1 - progress) + 0.08;
          const turn = angle + progress * 1.4;
          const offset = new THREE.Vector3(Math.cos(turn) * reach, Math.sin(turn) * reach * 0.45, Math.sin(turn * 1.7) * reach * 0.4);
          if (pose.direction) {
            const way = new THREE.Vector3(pose.direction.x, pose.direction.y, pose.direction.z);
            if (way.lengthSq() > 1e-8) offset.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way.normalize()));
          }
          const palm = new THREE.Vector3(pose.origin.x, pose.origin.y, pose.origin.z);
          wisp.position.copy(palm).add(offset);
          wisp.lookAt(palm);
        },
      });
    }
    const owner = this;
    return {
      get alive() { return wisps.some((wisp) => Boolean(wisp.parent)); },
      cancel() {
        for (let i = owner.transients.length - 1; i >= 0; i -= 1) {
          if (!wisps.includes(owner.transients[i].mesh)) continue;
          owner.#removeTransient(owner.transients[i]);
          owner.transients.splice(i, 1);
        }
      },
    };
  }

  /**
   * A blow on hardened plate: a white glint on the armour and sparks skating off it, as many and as bright as the
   * plate is still strong (`strength` 0..1: fresh plate throws a shower, worn plate a few). `ring`: a flash of light
   * round it (not for sparks seen from inside the helm).
   */
  steelGlint(point, dir, { strength = 1, ring = true, scale = 1 } = {}) {
    const s = Math.max(0.1, Math.min(1, strength));
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const away = new THREE.Vector3(dir?.x ?? 0, 0, dir?.z ?? 0);
    if (away.lengthSq() < 1e-6) away.set(0, 0, 1);
    away.normalize();
    const flash = new THREE.Mesh(this.impactFlashGeometry, this.#basicMaterial(0xeef5ff));
    flash.position.copy(at);
    flash.scale.setScalar((0.25 + 0.4 * s) * scale);
    this.#addTransient(flash, { life: 0.07 + 0.07 * s, expand: 4, shrink: true, spin: new THREE.Vector3(3, 7, 4) });
    const count = Math.round(4 + 14 * s);
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const spark = new THREE.Mesh(this.sparkGeometry, this.#basicMaterial(i % 3 === 0 ? 0xffe9b8 : i % 2 ? 0xdfe9f4 : 0xffffff));
      spark.position.copy(at);
      spark.scale.setScalar(scale);
      const fling = (0.5 + 0.8 * s) * scale;
      const velocity = away.clone().multiplyScalar(-(1 + Math.random() * 2.2) * fling)
        .add(new THREE.Vector3((Math.random() - 0.5) * 4.5 * fling, Math.random() * 3 * fling, (Math.random() - 0.5) * 4.5 * fling));
      spark.lookAt(at.clone().add(velocity));
      this.#addTransient(spark, { velocity, life: 0.12 + Math.random() * (0.1 + 0.12 * s), shrink: true, gravity: 8 * scale, drag: 2.4 });
    }
    if (ring && s > 0.35) this.#groundRing(at, 0xd9e6f2, 0.3 + 0.35 * s, true);
  }

  /**
   * A Steel dash ram landing at `point`, going `dir` (across the ground): the hardened plate's glint and blue-white
   * sparks at the contact, as strong as the ram (hardened plate met too: a second, smaller glint off it); and with
   * `feet` (where the one met stands, on the ground) a little dust kicked from under them the way they were thrown.
   * No burst of its own, no ring: the spectacle is the bodies'. `close`: the rammer's own view, the contact a forearm
   * from the eyes: the glint smaller there, or it would fill the view.
   */
  steelRam(point, dir, { strength = 1, feet = null, steel = false, close = false } = {}) {
    const scale = close ? 0.5 : 1;
    this.steelGlint(point, dir, { strength, ring: false, scale });
    if (steel) this.steelGlint(point, { x: -(dir?.x ?? 0), z: -(dir?.z ?? 0) }, { strength: strength * 0.7, ring: false, scale: 0.8 * scale });
    if (!feet) return;
    const way = new THREE.Vector3(dir?.x ?? 0, 0, dir?.z ?? 0);
    if (way.lengthSq() < 1e-6) way.set(0, 0, 1);
    way.normalize();
    for (let i = 0, n = this.#many(5); i < n; i += 1) {
      const velocity = way.clone().multiplyScalar(0.8 + Math.random() * 1.4)
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.25 + Math.random() * 0.4, (Math.random() - 0.5) * 0.9));
      this.#dust(feet, { size: 0.8 + Math.random() * 0.5, life: 0.45 + Math.random() * 0.2, velocity });
    }
  }

  /**
   * A blow on my own hardened plate, seen from inside the helm: sparks thrown up across the bottom of the view on the
   * side it came from. `from`: the way to whoever struck (world, across the ground).
   */
  steelSparksInView(from, strength = 1) {
    const eye = this.camera.getWorldPosition(new THREE.Vector3());
    const forward = this.camera.getWorldDirection(new THREE.Vector3());
    const side = new THREE.Vector3(from?.x ?? forward.x, 0, from?.z ?? forward.z);
    if (side.lengthSq() < 1e-6) side.copy(forward);
    side.normalize();
    const at = eye.clone().addScaledVector(forward, 0.5).addScaledVector(side, 0.18).add(new THREE.Vector3(0, -0.3, 0));
    this.steelGlint(at, { x: -side.x, z: -side.z }, { strength, ring: false, scale: 0.3 });
  }

  /** Scale floating damage numbers around the boosted default size (user setting). */
  setDamageNumberScale(scale = 1) {
    const n = Number(scale);
    this.damageNumberScale = Number.isFinite(n) ? Math.max(0.5, Math.min(2.5, n)) : 1;
  }

  /** Subtle directional puncture glint + fine sparks for Spearer of Bad News thrusts. */
  spearerHit(point, dir = null, { machine = false, steel = false } = {}) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) return;
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const forward = new THREE.Vector3(dir?.x ?? 0, dir?.y ?? 0, dir?.z ?? 0);
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();

    const flashColor = steel || machine ? 0xd9ebff : 0xffe4b3;
    const sparkColors = steel || machine ? [0xdcecff, 0xffe4ad] : [0xffe7bd, 0xffb76b];

    const flash = new THREE.Mesh(this.flashGeometry, this.#basicMaterial(flashColor));
    flash.position.copy(at);
    flash.scale.setScalar(machine ? 1.15 : 0.95);
    this.#addTransient(flash, { life: 0.085, expand: 3.4, shrink: true, spin: new THREE.Vector3(4, 6, 3) });

    const ringMat = new THREE.MeshBasicMaterial({
      color: flashColor,
      transparent: true,
      opacity: machine ? 0.56 : 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.impactRingGeometry, ringMat);
    ring.position.copy(at);
    ring.lookAt(this.camera.getWorldPosition(new THREE.Vector3()));
    ring.scale.setScalar(machine ? 0.34 : 0.25);
    this.#addTransient(ring, { life: 0.13, expand: 3.8, fade: true });
    ringMat.dispose();

    // a hard four-pointed star where the point went in, gone in a blink
    for (const [size, turn] of [[machine ? 1.5 : 1.2, 0.2], [machine ? 0.95 : 0.75, 0.98]]) {
      const star = new THREE.Sprite(this.punctureMaterial ??= new THREE.SpriteMaterial({ map: starTexture(), color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
      star.position.copy(at); star.scale.setScalar(size); star.material.rotation = turn;
      this.#addTransient(star, { life: 0.11, shrink: true, expand: 1.5 });
    }
    // and a spray thrown on through, out of the far side of it
    const count = machine ? 9 : 7;
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const spark = new THREE.Mesh(this.sparkGeometry, this.#basicMaterial(sparkColors[i % sparkColors.length]));
      spark.position.copy(at);
      spark.scale.setScalar(machine ? 0.95 : 0.8);
      const velocity = forward.clone().multiplyScalar(i % 3 ? 3.2 + Math.random() * 3.4 : -(1.4 + Math.random() * 1.8))
        .add(new THREE.Vector3((Math.random() - 0.5) * 3.2, 0.35 + Math.random() * 1.9, (Math.random() - 0.5) * 3.2));
      spark.lookAt(at.clone().add(velocity));
      this.#addTransient(spark, {
        velocity,
        life: 0.12 + Math.random() * 0.09,
        shrink: true,
        gravity: 6.5,
        drag: 2.2,
      });
    }
  }

  // a flat ring of light expanding from a point (at the feet unless upright)
  #groundRing(at, color, scale = 1, upright = false) {
    const ring = new THREE.Mesh(this.impactRingGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.set(at.x, upright ? at.y : at.y - 1.15, at.z);
    ring.rotation.x = upright ? 0 : Math.PI / 2;
    if (upright) ring.lookAt(this.camera.getWorldPosition(new THREE.Vector3()));
    ring.scale.setScalar(scale);
    this.#addTransient(ring, { life: 0.32, expand: 7, fade: true });
    ring.material.dispose();
  }

  /**
   * A damage number that pops and rises off the body; or, for hits that keep coming from one source (source: what
   * dealt it), one total that climbs where it stands (damageNumbers.mjs placeNumber).
   */
  damageNumber(point, amount, { heavy = false, foe = null, ongoing = false, steel = 0, source = null } = {}) {
    // (the exact amount dealt: a total sums these and only what it says is rounded, so fractional ticks add up true)
    const dealt = Number(amount);
    if (!(dealt > 0)) return;
    const steelBucket = Math.round(Math.max(0, Math.min(1, Number(steel) || 0)) * 20) / 20;
    const now = performance.now() / 1000;
    const column = this.numberColumns ??= new Map();
    const carries = this.numberCarries ??= new Map();
    const standing = (column.get(foe) ?? []).filter((n) => n.transient.life > 0 && n.transient.mesh.parent);
    // (a tick too small to show yet, waiting for the next of its kind)
    const carry = carries.get(foe);
    const exact = withCarry(carry, { value: dealt, at: now, ongoing, source });
    if (carry && (exact !== dealt || !(now - carry.at <= NUMBERS.joinSec))) carries.delete(foe);
    const placed = placeNumber(standing, { value: exact, at: now, ongoing, source });
    const value = placed.value;
    if (placed.join) {
      // (the total climbs where it stands: it stops rising, pops when what it says changes, and holds a while longer)
      const last = standing.at(-1);
      const rose = value !== last.value;
      last.total = placed.total;
      last.value = value;
      last.at = now;
      if (rose) {
        last.poppedAt = now;
        last.transient.mesh.material.map = this.#numberTexture(value, heavy || value >= 40, steelBucket);
      }
      last.transient.velocity.set(0, 0, 0);
      last.transient.life = Math.max(last.transient.life, NUMBERS.holdSec + NUMBERS.fadeSec);
      last.transient.maxLife = Math.max(last.transient.maxLife, last.transient.life);
      return;
    }
    if (!(value >= 1)) {
      // (under half a point: nothing to show yet, but kept for the next tick of the same source)
      if (foe != null && placed.tally) carries.set(foe, { total: exact, at: now, ongoing, source });
      return;
    }
    const size = numberScale(this.camera.getWorldPosition(new THREE.Vector3()).distanceTo(point))
      * DAMAGE_NUMBER_BASE_SCALE * (this.damageNumberScale ?? 1);
    for (const [i, number] of standing.entries()) {
      if (i < placed.drop) number.transient.life = Math.min(number.transient.life, 0.05);
      else {
        number.transient.mesh.position.y += NUMBERS.step * size;
        number.transient.life = Math.min(number.transient.life, NUMBERS.hurried);
      }
    }
    const material = new THREE.SpriteMaterial({ map: this.#numberTexture(value, heavy, steelBucket), transparent: true, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(point.x, point.y + 0.35 * size, point.z);
    sprite.scale.set((heavy ? 0.86 : 0.66) * size, (heavy ? 0.43 : 0.33) * size, 1);
    sprite.renderOrder = 10;
    // (one that may become a total barely rises and holds whole until it fades; a blow pops and rises off the body)
    const record = { value, total: placed.total, at: now, ongoing, source, tally: placed.tally, poppedAt: -Infinity };
    this.#addTransient(sprite, placed.tally
      ? { velocity: new THREE.Vector3(0, 0.22 * size, 0), life: NUMBERS.holdSec + NUMBERS.fadeSec, essential: true, drag: 4, fade: true, fadeTail: NUMBERS.fadeSec, scaleBy: () => popScale(performance.now() / 1000 - record.poppedAt) }
      : { velocity: new THREE.Vector3(0, 0.9 * size, 0), life: NUMBERS.life, essential: true, drag: 1.2, fade: true, expand: 0.25 });
    const transient = this.transients.at(-1);
    if (foe != null && transient?.mesh === sprite) column.set(foe, [...standing.slice(placed.drop), Object.assign(record, { transient })]);
    material.dispose();
  }

  #numberTexture(value, heavy, steel = 0) {
    const key = `${value}:${heavy}:${steel}`;
    this.numberTextures ??= new Map();
    if (this.numberTextures.has(key)) return this.numberTextures.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 80;
    const g = canvas.getContext('2d');
    const palette = damageNumberPalette(steel, heavy);
    g.font = `${heavy ? 62 : 52}px "IM Fell English SC", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = palette.stroke;
    g.strokeText(String(value), 80, 42);
    const grad = g.createLinearGradient(0, 18, 0, 64);
    grad.addColorStop(0, palette.top);
    grad.addColorStop(0.5, palette.mid);
    grad.addColorStop(1, palette.bottom);
    g.fillStyle = grad;
    g.fillText(String(value), 80, 42);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.numberTextures.set(key, texture);
    return texture;
  }

  sparks(point, color = 0xffbd6b, count = 10) {
    const material = this.#basicMaterial(color);
    for (let i = 0, n = this.#many(count); i < n; i += 1) {
      const mesh = new THREE.Mesh(this.sparkGeometry, material);
      mesh.position.set(point.x, point.y, point.z);
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize();
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.#addTransient(mesh, {
        velocity: dir.multiplyScalar(3 + Math.random() * 3),
        life: 0.24 + Math.random() * 0.18,
        shrink: true,
        gravity: 8,
        spin: new THREE.Vector3(5, 7, 4),
      });
    }
  }

  /**
   * A spell breaking. Fire: a swelling fireball out toward its reach, a shock ring along the ground, smoke, embers and
   * a flash of light. Frost: a burst of ice shards, a frost ring and cold mist.
   */
  /**
   * A spell breaking at `point` with its reach `radius`. ground: the height of the ground under it, if known; the
   * blast's wave runs along the ground (and leaves a mark there) only when the ground is within its reach.
   */
  coreContact(point, radius = SPELLS.coreflagration.radius) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const front = new THREE.Mesh(this.blastFrontGeometry, createBlastFrontMaterial('fireball'));
    front.position.copy(at);
    front.scale.setScalar(radius * 0.08);
    this.#addTransient(front, { life: 0.16, own: true,
      tick: age => { front.material.uniforms.uFade.value = Math.sin(Math.PI * Math.min(1, age / 0.16)) * 0.55; },
      expand: (0.7 / 0.08 - 1) / 0.16 });
    this.fires.spray(point, 16, { tints: [0xffd27a, 0xff5a18], speed: 5, life: 0.35, floor: point.y - 0.3 });
    this.fires.gobs('core', point, 5, { speed: 3.4, size: 0.24, floor: point.y - 0.3 });
    this.#flashLight(point, 0xff9a38, 11, 0.12, radius * 1.5);
  }

  /** A siege-engine terminal impact, not an enlarged ordinary Fireball.
   * The authoritative event owns damage, range and cover. Every mesh below
   * only makes that single impact legible, at the selected particle density. */
  valkyrieDetonation(point,{radius=8,condition=.5,ground=null}={}){
    if(!point||![point.x,point.y,point.z].every(Number.isFinite))return;
    const reach=Math.max(2,Math.min(13,radius));
    const power=Math.max(0,Math.min(1,condition));
    // Gold and rose billows, broad and quick, and the Valkyrie herself: a pair of wings of light thrown open over the
    // crash, that break up into feathers. The pressure front below is the honest damage-radius cue.
    const wings=wingsMesh(),w=wings.material.uniforms;
    wings.position.set(point.x,point.y+.6,point.z);w.size.value=(1.6+reach*.36)*(.8+.3*power);
    this.#addTransient(wings,{life:1.75,own:true,essential:true,velocity:new THREE.Vector3(0,.5,0),tick:(age)=>{
      w.open.value=1-(1-Math.min(1,age/.34))**3;w.shed.value=Math.max(0,Math.min(1,(age-.62)/1.1));
      w.fade.value=Math.min(1,age/.07)*(1-Math.max(0,(age-1.2)/.55));
    }});
    this.fireBurst('valkyrie',point,{radius:reach*.62,power:.55+.6*power});
    this.#pressureFront(point,reach);
    this.#flashLight(point,0xffcf8a,48+30*power,.28,reach*2.6);
    this.#cameraFlash(0xffe2b0,.09,.6);
    // The craft comes apart in dull fragments of iron and timber, tumbling: no long bright streaks.
    for(let i=0,n=this.#many(Math.round(10+9*power));i<n;i++){
      const a=i*2.399963,speed=reach*(.45+(i%5)*.09);
      const chip=new THREE.Mesh(this.impactFlashGeometry,this.#basicMaterial(i%3===0?0x6b4b34:i%3===1?0x34312f:0x4b4a4c));
      chip.position.set(point.x+Math.cos(a)*.2,point.y+.2,point.z+Math.sin(a)*.2);
      chip.scale.set(.34+.12*(i%3),.2,.5+.1*(i%4));
      this.#addTransient(chip,{life:.7+.12*(i%5),gravity:13,shrink:true,floorY:Number.isFinite(ground)?ground+.05:null,
        velocity:new THREE.Vector3(Math.cos(a)*speed,4+2.6*((i*.618)%1),Math.sin(a)*speed),
        spin:new THREE.Vector3(7,5,6)});
    }
    if(Number.isFinite(ground)&&point.y-ground<reach){
      this.groundShock({x:point.x,y:ground,z:point.z},{radius:reach});
    }
  }

  /** One blast from the fire kit, in a look of its own (fireLooks.mjs). */
  fireBurst(look,point,{radius=3,power=1,low=false}={}){
    if(!point||![point.x,point.y,point.z].every(Number.isFinite))return;
    const burst=new FireBurst(look,{radius,power,flat:low,density:Math.max(.35,Math.min(1,this.density??1))});
    burst.group.position.set(point.x,point.y,point.z);
    this.scene.add(burst.group);this.bursts.push(burst);
    while(this.bursts.length>8)this.bursts.shift().dispose();
  }

  // the thin front that measures a blast's real reach
  #pressureFront(point,radius,spell='fireball',life=.28){
    const front=new THREE.Mesh(this.blastFrontGeometry,createBlastFrontMaterial(spell));
    front.position.set(point.x,point.y,point.z);front.scale.setScalar(radius*.12);
    this.#addTransient(front,{life,expand:(1/.12-1)/life,own:true,
      tick:(age)=>{front.material.uniforms.uFade.value=Math.sin(Math.PI*Math.min(1,age/life));}});
  }

  // what a blast leaves on the ground for a moment. left(u): how much of it there is, u from 0 to 1 over its life
  #groundMark(skin, point, ground, radius, life) {
    if (!Number.isFinite(ground) || point.y - ground < -0.2 || point.y - ground > radius) return;
    const mark = new GroundSkin(skin === 'frost' ? 'frost' : 'fire', { radius: Math.max(0.2, radius), skin, lift: 0.035, seed: Math.random() * 9 });
    mark.mesh.position.set(point.x, ground, point.z); mark.life = life; mark.age = 0;
    mark.update({ time: 0, left: 1, spread: 0.3 });
    this.scene.add(mark.mesh); this.marks.push(mark);
    while (this.marks.length > 8) this.marks.shift().dispose();
  }
  // ice breaking out of a point (gone with the other blasts)
  #iceBurst(point, radius, count, floor = null) {
    const ice = new IceBurst({ radius, count: Math.max(4, Math.round(count * (0.5 + 0.5 * this.density))), floor: Number.isFinite(floor) ? floor - point.y : null });
    ice.mesh.position.set(point.x, point.y, point.z);
    this.scene.add(ice.mesh); this.bursts.push(ice);
    while (this.bursts.length > 10) this.bursts.shift().dispose();
  }

  /** A knight being mended (or not): the green shimmer round him (healShimmer.mjs). */
  healing(id,position,on,dt,options){this.heals.show(id,position,on,dt,options);}

  /** Infucision's harpoon giving up what it carried, on the one it struck: each element in its own way. */
  infusionDelivered(point,loads=[],{ally=false,dir=null}={}){
    if(!point||![point.x,point.y,point.z].every(Number.isFinite))return;
    const chest={x:point.x,y:point.y+1.1,z:point.z},kinds=new Set(loads);
    this.#flashLight(chest,ally?0x8dffb4:0xfff0c8,9,.2,5);
    this.#contactPuff(chest,ally?0xb9f7cd:0xe6efe2,{size:.5,rise:.6,life:.45});
    // (an ally is helped: motes of what helped them rise round them. An enemy's Fire bursts: physicBurst)
    const rising=(tints,n=14)=>{for(let i=0,k=this.#many(n);i<k;i++){const a=i*2.399963,r=.45+.25*((i*.618)%1);
      this.fires.spark({x:point.x+Math.cos(a)*r,y:point.y+.1+.9*((i*.381)%1),z:point.z+Math.sin(a)*r},{x:-Math.sin(a)*.9,y:1.9+1.3*((i*.27)%1),z:Math.cos(a)*.9},{tint:tints[i%tints.length],life:.6+.4*((i*.53)%1),half:.022,gravity:0,drag:1.2,long:.07});}};
    const thrown=(tints,n,speed)=>this.fires.spray(chest,n,{tints,speed,life:.6,half:.026,gravity:7});
    if(ally)rising([0xe9ffe9,0x8dffb4],18);
    if(kinds.has('fire')&&ally)rising([0xffd28a,0xff8a3d]);
    if(kinds.has('frost')&&!ally){this.#iceBurst(chest,1.35,20);this.fireBurst('frostfire',chest,{radius:1.3,power:.4});this.#groundMark('frost',{...point,y:point.y+.1},point.y,1.8,1.8);}
    if(kinds.has('frost'))for(let i=0,n=this.#many(ally?7:14);i<n;i++){const a=i*2.399963;
      this.#frostMote({x:chest.x+Math.cos(a)*.35,y:chest.y+.5*Math.sin(i*1.7),z:chest.z+Math.sin(a)*.35},new THREE.Vector3(Math.cos(a)*1.6,.5,Math.sin(a)*1.6),.5);}
    if(kinds.has('gale')){
      const gust=new Blast('gale',{radius:ally?1.5:3,ground:true,life:ally?.5:.42,strength:ally?.8:1.6});gust.mesh.position.set(point.x,point.y+.05,point.z);gust.mesh.frustumCulled=false;this.scene.add(gust.mesh);this.bursts.push(gust);
      this.groundShock(point,{radius:ally?1.3:2.2});for(let i=0,n=this.#many(5);i<n;i++){const a=i*Math.PI*.4;
      this.#contactPuff({x:point.x+Math.cos(a)*.5,y:point.y+.3+i*.25,z:point.z+Math.sin(a)*.5},0xe4f2e6,{size:.4,rise:1.6,life:.5,velocity:new THREE.Vector3(-Math.sin(a)*2.4,1.2,Math.cos(a)*2.4)});}}
    if(kinds.has('steel')){this.steelGlint(chest,dir??{x:0,z:1},{strength:1,ring:!ally,scale:1});if(ally)rising([0xffffff,0xc3cbd6]);else thrown([0xffffff,0xaab4c2],16,4.5);}
    if(kinds.has('spark')){if(ally)rising([0xf0eaff,0xb9a4ff]);else{thrown([0xffffff,0xcdbcff,0x9b7dff],26,6.5);this.#flashLight(chest,0xb9a4ff,16,.16,6);}}
  }

  /** Infucision's Fire going off: a great burst of plain fire, with the green of the vial it came in at its heart and in its glass. */
  physicBurst(point,{radius=3,ground=null}={}){
    if(!point||![point.x,point.y,point.z].every(Number.isFinite))return;
    const on=Number.isFinite(ground)&&point.y-ground<radius?ground:null;
    this.fireBurst('fireball',point,{radius:radius*.95,power:1.3});
    this.fireBurst('physic',point,{radius:radius*.34,power:.5});
    // (and a second roll of it, close to the ground, out to the edge of what it hurts)
    if(on!==null)this.fireBurst('fireball',{x:point.x,y:on+.1,z:point.z},{radius:radius*1.05,power:.7,low:true});
    this.#pressureFront(point,radius,'fireball',.34);
    this.fires.spray(point,40,{tints:[0xfff3c4,0xffb03a,0xff6a1e,0x9df0a0],speed:radius*2.7,up:1.2,floor:on,half:.03,life:.8});
    this.#groundMark('scorch',point,ground,radius*.8,2);
    this.#flashLight(point,0xff8a3a,46,.42,radius*3.4);
    for(let i=0,n=this.#many(14);i<n;i++){
      const a=i*2.399963,shard=new THREE.Mesh(this.shardGeometry,this.#basicMaterial(i%3?0xc9ffe0:0x7fe8a6));
      shard.position.set(point.x,point.y,point.z);shard.scale.setScalar(.5+.35*((i*.618)%1));
      const speed=radius*(1.1+.7*((i*.381)%1));
      this.#addTransient(shard,{life:.4+.05*(i%4),gravity:11,shrink:true,floorY:Number.isFinite(ground)?ground+.03:null,
        velocity:new THREE.Vector3(Math.cos(a)*speed,2.2+2*((i*.27)%1),Math.sin(a)*speed),spin:new THREE.Vector3(6,8,5)});
    }
  }

  /** A core going off in the ground: not a ball of flame but the ground opening, a column of molten fire straight up
   *  out of it, gobs of rock thrown wide and trailing fire, and cracks left glowing as they cool. */
  coreEruption(point, radius = SPELLS.coreflagration.radius, ground = null) {
    const on = Number.isFinite(ground) && point.y - ground < radius ? ground : null, foot = on ?? point.y;
    const presentation = impactWorldPresentation(this.camera.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(point.x, point.y, point.z)));
    if (presentation.cameraFlash) this.#cameraFlash(SPELL_LOOKS.coreflagration.flash, 0.09, 0.75);
    this.#flashLight(point, 0xff7a24, 44, 0.42, radius * 3.4);
    this.#pressureFront(point, radius, 'coreflagration', 0.3);
    this.fireBurst('core', { x: point.x, y: foot + 0.15, z: point.z }, { radius: radius * 0.86, power: 1.1, low: on !== null });
    this.fires.plume('core', { x: point.x, y: foot + 0.1, z: point.z }, { height: radius * 1.05, wide: radius * 0.34 });
    this.fires.gobs('core', { x: point.x, y: foot, z: point.z }, 9, { speed: 7.5, size: 0.34, floor: on });
    this.fires.spray(point, 34, { tints: [0xffe0a0, 0xff8a28, 0xff4a14], speed: radius * 3.2, up: 1.35, floor: on, half: 0.028, life: 0.75 });
    this.#groundMark('cooling', point, ground, radius, 1.7);
    const stone = this.#basicMaterial(0x332820);
    for (let i = 0, n = this.#many(9); i < n; i++) {
      const a = i * 2.39996, chip = new THREE.Mesh(this.impactFlashGeometry, stone);
      chip.position.set(point.x, foot + 0.2, point.z); chip.scale.setScalar(0.4 + 0.5 * ((i * 0.618) % 1));
      this.#addTransient(chip, { life: 0.6 + (i % 3) * 0.12, shrink: true, gravity: 15, floorY: on === null ? null : on + 0.05,
        velocity: new THREE.Vector3(Math.cos(a) * 3.6, 4.4 + (i % 3) * 1.1, Math.sin(a) * 3.6), spin: new THREE.Vector3(8, 5, 7) });
    }
  }

  impact(point, { spell = 'fireball', radius = 2.6, ground = null, share = 1 } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const profile = elementalProfile(spell, share);
    const materials = this.#spellMaterials(spell);
    const look = lookFor(spell);
    const presentation = impactWorldPresentation(this.camera.getWorldPosition(new THREE.Vector3()).distanceTo(at));
    if (presentation.cameraFlash && profile.size >= 0.85) this.#cameraFlash(look.flash, 0.08, 0.65);
    this.#flashLight(point, look.light, (profile.frost ? 12 : 27) * profile.size * profile.strength, 0.22, radius * 2.8);
    const growth = (from, to, life) => (to / from - 1) / life;

    // A sparse thin pressure front measures the actual burst reach. Dense heat remains in its heart.
    if (presentation.showWorldBurst) {
      const front = new THREE.Mesh(this.blastFrontGeometry, createBlastFrontMaterial(spell));
      front.position.copy(at);
      front.scale.setScalar(radius * 0.12);
      this.#addTransient(front, {
        life: profile.blastLife, expand: growth(radius * 0.12, radius, profile.blastLife), own: true,
        tick: (age) => { front.material.uniforms.uFade.value = Math.sin(Math.PI * Math.min(1, age / profile.blastLife)); },
      });
      const flash = new THREE.Mesh(this.impactFlashGeometry, this.#basicMaterial(profile.core));
      flash.position.copy(at);
      flash.scale.setScalar(profile.size * presentation.worldScale * (spell === 'coreflagration' ? 1.35 : 1));
      this.#addTransient(flash, { life: 0.07, expand: 3.5, shrink: true });
    }
    const heart = new THREE.Mesh(this.blastGeometry, materials.heart);
    heart.position.copy(at);
    heart.scale.setScalar(radius * 0.14);
    this.#addTransient(heart, { life: 0.1, expand: 5, fade: true });

    // the body of it: Fireball's flame rolling out to most of its reach, a Ballet's quick and pale, Frostfire's cold and
    // blue with ice breaking out of its heart (embers and motes are too small and too many for a blast of their own)
    if (presentation.showWorldBurst) {
      const small = profile.size < 0.85, look = profile.frost ? 'frostfire' : profile.cannon ? 'cannon' : spell === 'fireball' ? 'fireball' : 'vortex';
      if (profile.size >= 0.5) this.fireBurst(look, point, { radius: radius * 0.8, power: small && !profile.cannon ? 0.1 : profile.cannon ? 0.6 + 0.6 * share : profile.frost ? 0.5 : 0.7 });
      if (profile.frost) this.#iceBurst(point, Math.max(0.5, radius * 0.7), 7 + 15 * profile.size, ground);
    }
    if (profile.cannon && presentation.showWorldBurst) this.#cannonLanding(at, ground, radius, share);
    this.fires.spray(point, 6 + 24 * profile.size, { tints: profile.frost ? [0xffffff, 0x9fe0ff, 0x6fc4ff] : spell === 'fireball' ? [0xffe0a0, 0xffa03a, 0xff5a1c] : [0xfff4c8, 0xffc45a],
      speed: radius * (profile.frost ? 2.4 : 3), floor: Number.isFinite(ground) ? ground : null, half: profile.frost ? 0.016 : 0.022, life: profile.frost ? 0.55 : 0.5, gravity: profile.frost ? 5 : 9 });
    if (profile.size >= 0.5) this.#groundMark(profile.frost ? 'frost' : 'scorch', point, ground, radius * (profile.frost ? 0.72 : 0.62), profile.frost ? 1.5 : 1.7);

    // Ground pressure clears quickly and never becomes a solid painted danger disc.
    const drop = Number.isFinite(ground) ? point.y - ground : Infinity;
    if (presentation.showRings && drop >= -0.2 && drop < radius) {
      const groundReach = Math.sqrt(Math.max(0, radius * radius - Math.max(0, drop) ** 2));
      const wave = new THREE.Mesh(this.groundRingGeometry, materials.ring);
      wave.position.set(point.x, ground + 0.025, point.z);
      wave.rotation.x = -Math.PI / 2;
      wave.scale.setScalar(Math.max(0.05, groundReach * 0.12));
      this.#addTransient(wave, { life: 0.21, expand: growth(Math.max(0.05, groundReach * 0.12), Math.max(0.05, groundReach), 0.21), fade: true });
      wave.material.opacity = wave.userData.baseOpacity = 0.09 * profile.size;
    }

    for (let i = 0, n = this.#many(profile.smokeCount); i < n; i += 1) {
      const mist = new THREE.Sprite(this.#elementalMist(profile.frost ? 'frostfire' : 'fireball'));
      mist.position.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * radius * 0.35, Math.random() * 0.3, (Math.random() - 0.5) * radius * 0.35));
      mist.scale.setScalar(radius * (profile.frost ? 0.25 : spell === 'coreflagration' ? 0.22 : 0.18));
      const smokeLife = spell === 'coreflagration' ? 0.35 : profile.frost ? 0.6 : 0.8;
      this.#addTransient(mist, { life: smokeLife, velocity: new THREE.Vector3((Math.random() - 0.5) * 0.4, profile.frost ? 0.1 : 0.7, (Math.random() - 0.5) * 0.4), expand: 1.4, fade: true, drag: 1.3 });
    }
  }

  // a cannonball landing: the earth thrown up round it, clods and dust, and its halo let go to float off up by itself
  #cannonLanding(at, ground, radius, share) {
    const low = Number.isFinite(ground) && at.y - ground < radius * 0.7;
    if (low) {
      this.fires.gobs('cannon', { x: at.x, y: ground, z: at.z }, 5 + 7 * share, { speed: 5 + 3 * share, floor: ground, size: 0.16 + 0.14 * share });
      const clod = this.clodGeometry ??= new THREE.DodecahedronGeometry(0.12, 0), dirt = this.clodMaterial ??= new THREE.MeshStandardMaterial({ color: 0x5b4630, roughness: 1, flatShading: true });
      for (let i = 0, n = this.#many(10 + 16 * share); i < n; i += 1) {
        const a = i * 2.39996, out = (0.9 + 1.5 * Math.random()) * radius * 0.9, bit = new THREE.Mesh(clod, dirt);
        bit.position.set(at.x, ground + 0.15, at.z); bit.rotation.set(a, a * 2, 0); bit.scale.setScalar(0.5 + 1.3 * Math.random() * (0.6 + 0.6 * share));
        this.#addTransient(bit, { life: 0.75 + 0.35 * Math.random(), velocity: new THREE.Vector3(Math.cos(a) * out, 4 + 5 * Math.random() * (0.6 + 0.6 * share), Math.sin(a) * out), gravity: 14, shrink: true });
      }
    }
    for (let i = 0, n = this.#many(8 + 8 * share); i < n; i += 1) {
      const a = i * 2.39996, puff = new THREE.Sprite(this.#elementalMist('fireball'));
      puff.position.set(at.x + Math.cos(a) * 0.4, low ? ground + 0.3 : at.y, at.z + Math.sin(a) * 0.4); puff.scale.setScalar(radius * 0.3);
      this.#addTransient(puff, { life: 0.9 + 0.5 * Math.random(), velocity: new THREE.Vector3(Math.cos(a) * radius * 1.6, 0.6 + 0.6 * Math.random(), Math.sin(a) * radius * 1.6), expand: 1.7, fade: true, drag: 2.4 });
    }
    const halo = new THREE.Mesh(this.haloGeometry ??= new THREE.TorusGeometry(0.17, 0.02, 6, 26), new THREE.MeshBasicMaterial({ color: 0xffdf8e, transparent: true }));
    halo.position.copy(at); halo.position.y += 0.4; halo.rotation.x = Math.PI / 2 + 0.16; halo.scale.setScalar(1.2 + 1.2 * share);
    this.#addTransient(halo, { life: 1.6, velocity: new THREE.Vector3(0, 1.7, 0), fade: true, own: true });
  }

  /** Cannonize let go at `point` along `way`: the muzzle's flare, and its smoke thrown forward and left hanging. close: from behind it, my own. */
  cannonSmoke(point, way, share = 1, { close = false } = {}) {
    const from = close ? 1.6 : 0.3, at = new THREE.Vector3(point.x + way.x * from, point.y + way.y * from, point.z + way.z * from), k = 0.5 + 0.5 * share;
    this.fireLaunch(at, { x: way.x * 20, y: way.y * 20, z: way.z * 20 }, 0.7 + 0.8 * share);
    for (let i = 0, n = this.#many(close ? 5 : 9); i < n; i += 1) {
      const puff = new THREE.Sprite(this.#elementalMist('fireball')), side = () => (Math.random() - 0.5) * 2.4 * k;
      puff.position.copy(at); puff.scale.setScalar(0.35 + 0.4 * k * Math.random());
      this.#addTransient(puff, { life: 0.5 + 0.5 * Math.random(), velocity: new THREE.Vector3(way.x * (2 + 5 * Math.random()) + side(), way.y * 4 + 0.5 + side() * 0.4, way.z * (2 + 5 * Math.random()) + side()), expand: 2, fade: true, drag: 3 });
    }
  }

  /**
   * A Vortex's fire leaving the spin (at `point`, going `velocity`): a quick flare where it left and a few sparks
   * thrown on ahead, bigger for the fire's own than for an ember.
   */
  fireLaunch(point, velocity, size = 0.5, { frost = false } = {}) {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const flare = new THREE.Mesh(this.impactFlashGeometry, this.#basicMaterial(frost ? 0xe6fbff : 0xffd28a));
    flare.position.copy(at);
    flare.scale.setScalar(0.25 + 0.5 * size);
    this.#addTransient(flare, { life: 0.07 + 0.05 * size, expand: 5, shrink: true, spin: new THREE.Vector3(4, 6, 3) });
    this.#flashLight(point, frost ? 0x7fd0ff : 0xff8a3c, 4 + 12 * size, 0.14, 4);
    const way = new THREE.Vector3(velocity?.x ?? 0, velocity?.y ?? 0, velocity?.z ?? 0);
    if (way.lengthSq() > 1e-6) way.normalize();
    for (let i = 0; i < Math.round(2 + 6 * size); i += 1) {
      const spark = new THREE.Mesh(this.sparkGeometry, this.#basicMaterial(frost ? (i % 2 ? 0xd9f6ff : 0x8fd6ff) : i % 2 ? 0xffb347 : 0xff7a2a));
      spark.position.copy(at);
      const fling = way.clone().multiplyScalar(3 + Math.random() * 4).add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3));
      this.#addTransient(spark, { velocity: fling, life: 0.16 + Math.random() * 0.14, shrink: true, gravity: 6, spin: new THREE.Vector3(5, 7, 4) });
    }
  }

  /**
   * A Blister Ballet taking hold, about the knight at `point`: one short punch of light, a ring of sparks thrown
   * outward and a breath of glow that is gone in a moment (never a cloud: whoever stands near is still plain to see).
   * mine: my own (the view flashes with it).
   */
  vortexIgnite(point, { mine = false, element = 'fire' } = {}) {
    const [light, flash, hot, pale] = { fire: [0xff9a44, 0xffb768, 0xffb347, 0xfff0c4], frost: [0x7fd0ff, 0xbfeaff, 0x9fdcff, 0xf3feff], gale: [0xd8f2e4, 0xe8f6e8, 0xcfe8d2, 0xfbfff8] }[element];
    const at = new THREE.Vector3(point.x, point.y, point.z);
    this.#flashLight(point, light, element === 'fire' ? 36 : 20, 0.3, 9);
    if (mine) this.#cameraFlash(flash, 0.12, 1.1);
    // (a low roll of flame off his feet, thrown out under the blade)
    if (element === 'fire') this.fireBurst('vortex', { x: point.x, y: point.y - 1, z: point.z }, { radius: 1.7, power: 0.3, low: true });
    for (let i = 0, n = this.#many(26); i < n; i += 1) {
      const angle = (i / 26) * Math.PI * 2 + Math.random() * 0.2;
      const spark = new THREE.Mesh(this.hotSparkGeometry, this.#basicMaterial(i % 3 ? hot : pale));
      spark.position.copy(at);
      const velocity = new THREE.Vector3(Math.cos(angle) * (5 + Math.random() * 3), 0.6 + Math.random() * 2.2, Math.sin(angle) * (5 + Math.random() * 3));
      spark.lookAt(at.clone().add(velocity));
      this.#addTransient(spark, { velocity, life: 0.24 + Math.random() * 0.18, shrink: true, gravity: 7, drag: 2 });
    }
  }

  #createProjectile(spell = 'fireball', share = 1) {
    const profile = elementalProfile(spell, share);
    const group = spell === 'coreflagration' ? createCoreflagrationOrb() : createElementalOrb(spell);
    // (its glow from the fight's few lights: none to spare, and it flies unlit)
    const light = this.lights.hold(lookFor(spell).light, 5 * profile.size);
    group.scale.setScalar(profile.size);
    this.scene.add(group);
    return { spell: drawnAs(spell), fire: boltFire(spell, profile), group, light, profile, phase: Math.random() * Math.PI * 2, lastPosition: null, trailCarry: 0 };
  }

  // a mote of frost shed along a bolt's path or off a chilled body: small, pale, drifting
  #frostMote(point, velocity = new THREE.Vector3(), life = 0.35) {
    const materials = this.#spellMaterials('frostfire');
    const mesh = new THREE.Mesh(this.moteGeometry, materials.bits[Math.random() < 0.5 ? 0 : 1]);
    mesh.position.set(point.x + (Math.random() - 0.5) * 0.08, point.y + (Math.random() - 0.5) * 0.08, point.z + (Math.random() - 0.5) * 0.08);
    this.#addTransient(mesh, { velocity, life: life + Math.random() * 0.15, shrink: true, gravity: 0.6, spin: new THREE.Vector3(2, 3, 2) });
  }

  /**
   * What an affliction looks like on a body, called every frame: flames licking up while it burns, frost drifting off
   * it while it is chilled (chill 0..1, fading as it thaws).
   */
  afflict(id, position, { burning = false, chill = 0, lying = false } = {}, dt = 0.016) {
    if (burning && position) {
      let fire = this.burning.get(id);
      if (!fire) {
        fire = { body: new BodyFire('fireball', { tongues: Math.max(9, this.#many(18)), puffs: 5 }), age: 0, level: 0 };
        this.scene.add(fire.body.group);
        this.burning.set(id, fire);
      }
      Object.assign(fire, { fed: true, lying });
      fire.body.group.position.set(position.x, position.y, position.z);
    }
    const cold = chillPresentation(chill);
    let body = this.chilledBodies.get(id);
    if (!position || cold.opacity <= 0.002) {
      if (body) { body.group.removeFromParent(); body.material.dispose(); this.chilledBodies.delete(id); }
      body = null;
    } else {
      if (!body) {
        const group = new THREE.Group();
        const material = new THREE.MeshBasicMaterial({ color: 0xe3faff, transparent: true, opacity: cold.opacity, depthWrite: false });
        // Frost adheres as discontinuous pale crystals, unlike Steel's continuous cyan armour.
        for (let i = 0; i < 8; i += 1) {
          const shard = new THREE.Mesh(this.shardGeometry, material);
          const angle = i * 2.4;
          shard.position.set(Math.cos(angle) * 0.27, 0.5 + i % 4 * 0.3, Math.sin(angle) * 0.27);
          shard.rotation.set(angle * 0.3, angle, angle * 0.6);
          shard.scale.set(1.7, 1.7, 1.25);
          group.add(shard);
        }
        this.scene.add(group);
        body = { group, material };
        this.chilledBodies.set(id, body);
      }
      body.group.position.set(position.x, position.y, position.z);
      body.material.opacity = cold.opacity;
      body.group.scale.set(cold.scale, 1, cold.scale);
    }
    if (!position || (!burning && cold.opacity <= 0.002)) {
      this.afflictionCarry.delete(id);
      return;
    }
    const carry = this.afflictionCarry.get(id) ?? { frost: 0, mist: 0 };
    const elapsed = Math.max(0, Math.min(0.1, dt));
    const around = () => ({ x: position.x + (Math.random() - 0.5) * 0.5, y: position.y + 0.35 + Math.random() * 1.3, z: position.z + (Math.random() - 0.5) * 0.5 });
    if (cold.opacity > 0.002) {
      carry.frost += elapsed * cold.dustRate;
      while (carry.frost >= 1) {
        carry.frost -= 1;
        this.#frostMote(around(), new THREE.Vector3((Math.random() - 0.5) * 0.2, -0.3 - Math.random() * 0.3, (Math.random() - 0.5) * 0.2), 0.4);
      }
      carry.mist += elapsed * cold.mistRate;
      if (carry.mist >= 1) {
        carry.mist -= 1;
        const mist = new THREE.Sprite(this.#elementalMist('frostfire'));
        mist.position.set(position.x, position.y + 0.35, position.z);
        mist.scale.setScalar(0.42 * cold.scale);
        this.#addTransient(mist, { life: 0.45, fade: true, expand: 0.8, velocity: new THREE.Vector3(0, -0.08, 0) });
        mist.material.opacity = mist.userData.baseOpacity = cold.opacity * 0.6;
      }
    }
    this.afflictionCarry.set(id, carry);
  }

  syncProjectiles(projectiles) {
    const seen = new Set();
    for (const p of projectiles) {
      seen.add(p.id);
      let effect = this.projectiles.get(p.id);
      if (!effect) {
        effect = this.#createProjectile(p.spell, p.share);
        if (p.spell === 'cannonize') effect.swells = effect.group.scale.x;
        // (off a blade it starts a hand's breadth from the eye, and a core that near is a wall: it swells as it goes)
        if (p.thrownAt) effect.swells = effect.group.scale.x;
        this.projectiles.set(p.id, effect);
      }

      const next = { x: p.position.x, y: p.position.y, z: p.position.z };
      if (effect.spell === 'coreflagration') {
        const armed = p.corePhase === 'armed';
        const duration = (p.detonateAt ?? 0) - (p.armedAt ?? 0);
        if (armed && effect.coreArmedAt !== p.armedAt) { effect.coreArmedAt = p.armedAt; effect.coreArmedPhaseStart = effect.phase; }
        const progress = armed && duration > 0 ? Math.max(0, Math.min(1, (effect.phase - (effect.coreArmedPhaseStart ?? effect.phase)) / duration)) : 0;
        effect.group.userData.setCorePhase?.(armed ? 'armed' : 'airborne', progress);
        effect.armed = armed;
        if (armed) { effect.lastPosition = null; effect.group.quaternion.identity(); const under = this.groundBelow?.(next); effect.group.userData.setGround?.(Number.isFinite(under) ? next.y - under : 0); }
        else if (p.velocity) effect.group.lookAt(effect.group.position.clone().add(new THREE.Vector3(p.velocity.x, p.velocity.y, p.velocity.z)));
      }
      if (effect.lastPosition) {
        const trail = sampleTrailSegment(effect.lastPosition, next, {
          spacing: effect.profile.trailSpacing / this.density,
          carry: effect.trailCarry,
          maxSamples: effect.profile.maxTrailSamples,
        });
        effect.trailCarry = trail.carry;
        this.fires.shed(effect.fire, trail.points, p.velocity, effect.profile.size);
      }

      effect.velocity = p.velocity;
      effect.group.position.set(next.x, next.y, next.z);
      // a bolt points along its flight
      if (effect.spell === 'frostfire' && p.velocity) effect.group.lookAt(next.x + p.velocity.x, next.y + p.velocity.y, next.z + p.velocity.z);
      effect.lastPosition = next;
    }

    for (const [id, effect] of this.projectiles) {
      if (!seen.has(id)) {
        this.lights.release(effect.light);
        this.scene.remove(effect.group);
        effect.group.userData.dispose();
        this.projectiles.delete(id);
      }
    }
  }

  update(dt) {
    this.boltTrails.update(dt, this.camera); this.championArcs.update(dt);
    const nowSec = performance.now() / 1000;
    for (let i = this.gustBodies.length - 1; i >= 0; i -= 1) {
      if (nowSec < this.gustBodies[i].until) continue;
      this.gustBodies[i].gust.removeFromParent();
      this.gustBodies.splice(i, 1);
    }
    // the fire on burning bodies: it takes quickly, and dies down where they stood once they are out
    for (const [id, fire] of this.burning) {
      fire.age += dt;
      fire.level = fire.fed ? Math.min(1, fire.level + dt / 0.15) : fire.level - dt / 0.35;
      fire.fed = false;
      if (fire.level <= 0) { fire.body.dispose(); this.burning.delete(id); continue; }
      fire.body.update({ age: fire.age, level: fire.level, ...(fire.lying ? { height: 0.35, radius: 0.75 } : { height: 1.45, radius: 0.3 }) });
    }
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) if (!this.bursts[i].update(dt)) this.bursts.splice(i, 1)[0].dispose();
    this.lights.update(dt);
    for (const gather of this.gathers) this.#updateGather(gather, dt);
    for (const effect of this.projectiles.values()) {
      effect.phase += dt;
      effect.group.userData.update(effect.phase);
      if (effect.swells) { const out = Math.min(1, (effect.phase - (effect.leftAt ??= effect.phase)) / 0.16); effect.group.scale.setScalar(effect.swells * (0.22 + 0.78 * out)); if (out === 1) effect.swells = 0; }
      if (effect.light) {
        effect.light.light.position.copy(effect.group.position);
        effect.light.light.intensity = (effect.profile.frost ? 4.8 : 6.8 + Math.sin(effect.phase * 12) * 1.2) * effect.profile.size ** 2;
      }
    }

    this.fires.update(dt, this.camera, [...this.projectiles.values()].filter((e) => !e.armed).map((e) => ({ kind: e.fire, position: e.group.position, velocity: e.velocity, size: e.profile.size, phase: e.phase })));
    for (let i = this.marks.length - 1; i >= 0; i -= 1) {
      const mark = this.marks[i]; mark.age += dt; const u = mark.age / mark.life;
      if (u >= 1) { this.marks.splice(i, 1)[0].dispose(); continue; }
      mark.update({ time: mark.age, left: (1 - u) ** 1.2, spread: Math.min(1.2, 0.3 + mark.age * 6) });
    }

    for (let i = this.transients.length - 1; i >= 0; i -= 1) {
      const transient = this.transients[i];
      transient.life -= dt;
      transient.age += dt;
      transient.mesh.position.addScaledVector(transient.velocity, dt);
      transient.velocity.y -= transient.gravity * dt;
      if (transient.drag) transient.velocity.multiplyScalar(Math.exp(-transient.drag * dt));
      if (transient.fade) transient.mesh.material.opacity = transient.mesh.userData.baseOpacity * Math.max(0, transient.fadeTail > 0 ? Math.min(1, transient.life / transient.fadeTail) : transient.life / transient.maxLife);
      transient.tick?.(transient.age);
      if (transient.floorY !== null && transient.mesh.position.y < transient.floorY) settleOnFloor(transient);

      const scale = transientScale(transient.age, transient.maxLife, transient.expand, transient.shrink);
      transient.mesh.scale.copy(transient.baseScale).multiplyScalar(scale * (transient.scaleBy?.() ?? 1));

      if (transient.spin) {
        transient.mesh.rotation.x += transient.spin.x * dt;
        transient.mesh.rotation.y += transient.spin.y * dt;
        transient.mesh.rotation.z += transient.spin.z * dt;
      }

      if (transient.life <= 0) {
        this.#removeTransient(transient);
        this.transients.splice(i, 1);
      }
    }
  }
}
