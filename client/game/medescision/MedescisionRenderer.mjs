// Draws Medescision from the room's snapshot: Gemini's v2 model (client/assets/props/medescision),
// its wheels, steering, turntable, elevation, winch and prongs driven by the room's state, the harpoon in flight and
// its tether drawn between the muzzle and where it is, and the Spearer of Bad News' thrusts. Its authored clips can
// be played one at a time for inspection (playClip); while one plays, the procedural drive is held off.
import * as THREE from 'three';
import { SteadyGltfLoader } from '../../worlds/steadyGltfLoader.mjs';
import { appUrl } from '../../appUrl.mjs';
import { everywhere } from '../viewLayers.mjs';
import { ramHitMaterial } from '../../worlds/ramHitFlash.mjs';
import { SiegePoseMotion, lerp, lerpAngle } from '../../worlds/siegePoseMotion.mjs';
import { MEDESCISION, MEDESCISION_MODELS } from '../../../shared/sim/medescision.mjs';
import { BODY } from '../../../shared/sim/medescisionBody.mjs';
import { InfusedTrail, SpearLances } from '../../worlds/spearLances.mjs';

const CG_HEIGHT = BODY.tumble.b;

// the room says which model it is (selectModel); each GLB has the same node and locator names
const MODELS = { 'v2.1': '/client/assets/props/medescision/medescision-v2-master.glb', 'v2.2': '/client/assets/props/medescision/medescision-v2.2-master.glb', 'v3': '/client/assets/props/medescision/medescision-v3-master.glb', 'v3.1': '/client/assets/props/medescision/medescision-v3.1-master.glb', 'v3.2': '/client/assets/props/medescision/medescision-v3.2-master.glb' };
const LODS = { 'v2.1': '/client/assets/props/medescision/medescision-v2-lod.glb', 'v2.2': '/client/assets/props/medescision/medescision-v2.2-lod.glb', 'v3': '/client/assets/props/medescision/medescision-v3-lod.glb', 'v3.1': '/client/assets/props/medescision/medescision-v3.1-lod.glb', 'v3.2': '/client/assets/props/medescision/medescision-v3.2-lod.glb' };
const ROPE = 0x3b2f22, ROPE_TAUT = 0x8a6b45, ROPE_ARREST = 0xd9c28a, ROPE_OVERWIND = 0xffb347;
const SPARK_COUNT = 20;
const PRONG_OPEN = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.906)];
const PAYLOAD_TINT = { fire: 0xff7a2a, frost: 0x7fd4ff, gale: 0xbfffe0, steel: 0xd9dde4, spark: 0xd8e25a };

const _helm = new THREE.Quaternion(), HELM_AXIS = new THREE.Vector3(0, 0.173, 0.985).normalize();
const _ground = new THREE.Vector3(), _groundAt = new THREE.Vector3(), _groundTurn = new THREE.Euler(), _foot = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _joltTint = new THREE.Color(0x9e4324);
const _frayTint = new THREE.Color(0xd9c9a8);
const _muzzle = new THREE.Vector3(), _hookAt = new THREE.Vector3(), _hookPrev = new THREE.Vector3(), _hookDir = new THREE.Vector3(), _hookTarget = new THREE.Vector3();
const _segVec = new THREE.Vector3(), _streakDir = new THREE.Vector3(), _muzzleEnd = new THREE.Vector3(), _muzzleRest = new THREE.Vector3(), _fallbackTo = new THREE.Vector3();
const _ropePts = [];
const _sparkMat = new THREE.Matrix4(), _sparkPos = new THREE.Vector3(), _sparkScale = new THREE.Vector3(), _sparkQuat = new THREE.Quaternion(), _sparkDir = new THREE.Vector3(), _sparkColor = new THREE.Color();
export class MedescisionRenderer {
  #cgOffset = new THREE.Vector3();
  constructor(scene, model = 'v2.1') {
    this.scene = scene;
    this.group = everywhere(new THREE.Group());
    this.group.name = 'MedescisionLab';
    this.group.visible = false;
    scene.add(this.group);
    this.holder = new THREE.Group(); // at the carriage's position and heading (the game frame)
    this.group.add(this.holder);
    this.nodes = {}; this.rest = new Map(); this.hitMaterials = []; this.pendingHits = []; this.ready = false; this.shown = null; this.lastLength = 0; this.motion = new SiegePoseMotion();
    // the rope, drawn along the shape the room gives it (the same shape blades and spells meet), slack sagging;
    // thicker than a real cable, so the line between the carriage and what it holds reads at play distance
    this.ropeMat = new THREE.MeshStandardMaterial({ color: ROPE, roughness: 0.85 });
    this.ropeSegs = Array.from({ length: 12 }, () => { const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8, 1, true), this.ropeMat); seg.visible = false; this.group.add(seg); return seg; });
    this.tether = this.ropeSegs[0];
    this.streak = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.16, 1, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.streak.visible = false; this.group.add(this.streak);
    // Bounded instanced spark pool + ground catch ring for arrestor-wire bites & Over-Wind winch friction.
    this.sparkGeo = new THREE.BoxGeometry(0.032, 0.24, 0.032);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending });
    this.cableSparks = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, SPARK_COUNT);
    this.cableSparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cableSparks.frustumCulled = false;
    this.cableSparks.count = 0;
    this.group.add(this.cableSparks);
    this.sparkPool = Array.from({ length: SPARK_COUNT }, () => ({ life: 0, maxLife: 0.3, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hex: 0xffd27a }));
    this.sparkCursor = 0;
    this.sparkEmitAcc = 0;
    this.catchRingGeo = new THREE.RingGeometry(0.28, 0.52, 28);
    this.catchRingGeo.rotateX(-Math.PI / 2);
    this.catchRingMat = new THREE.MeshBasicMaterial({ color: 0xf7d16c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.catchRing = new THREE.Mesh(this.catchRingGeo, this.catchRingMat);
    this.catchRing.visible = false;
    this.group.add(this.catchRing);
    // Spearer of Bad News' lances of light, and what an infused harpoon trails behind it as it flies
    this.lances = new SpearLances(this.group);
    this.trail = new InfusedTrail(this.group);
    this.catchRingAt = null;
    this.wasArresting = false;
    this.wasArrestCaught = false;
    this.#load(MODELS[model] ? model : 'v2.1');
  }

  #load(name, lod = false) {
    const url = (lod ? LODS : MODELS)[name] ?? MODELS['v2.1'];
    this.loading = `${name}${lod ? ':lod' : ''}`;
    new SteadyGltfLoader().load(appUrl(url), (gltf) => { if (this.loading === `${name}${lod ? ':lod' : ''}`) { this.#adopt(gltf); this.loaded = this.loading; } },
      undefined, (error) => console.warn('Medescision model failed to load', error));
  }
  /** Shows the LOD of the room's model instead of its master (inspection only; the room's geometry is the same). */
  useLod(on) { this.lod = Boolean(on); this.loaded = null; }

  // Shorter than supplied (the rig's lengthScale, MEDESCISION_LENGTH_SCALE unless the model is built at game length): the body's parts are scaled
  // along its length; the wheels and steering are only moved in, so the wheels stay round; and the launcher's turntable
  // is only moved back with them, never scaled: it turns, and a turning part under a length-wise scale is sheared (its
  // bore and V3's limbs would shrink by how far round it is turned). So the launcher is its true size at every yaw, as
  // the room's muzzle reach is. (The chassis group itself stays unscaled: its clips bob and roll it.)
  #shorten(model, L) {
    const root = model.getObjectByName('MEDESCISION_Root') ?? model.children[0];
    if (!root || L === 1) return;
    for (const child of root.children) {
      if (/Wheels_And_Steering/.test(child.name)) { for (const w of child.children) w.position.z *= L; continue; }
      if (/Chassis_Suspension_Body/.test(child.name)) {
        for (const part of child.children) { part.position.z *= L; if (!/Harpoon_Turntable/.test(part.name)) part.scale.z *= L; }
        continue;
      }
      child.position.z *= L; child.scale.z *= L;
    }
  }

  #adopt(gltf) {
    if (this.model) { this.stopClip(); this.holder.remove(this.model); if (this.flyer) this.group.remove(this.flyer); this.mixer?.stopAllAction(); }
    this.cueAction?.stop(); this.cueAction = null; // (a cue in progress belongs to the old model's mixer)
    this.nodes = {}; this.rest = new Map(); this.hitMaterials = []; this.pendingHits = []; this.wreck = null; this.clipAction = null;
    const model = gltf.scene;
    model.rotation.y = Math.PI; // the model faces +z; the game's machines face −z at heading 0
    model.traverse((o) => { if (o.name) this.nodes[o.name] = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const rig = MEDESCISION_MODELS[this.loading?.split(':')[0]] ?? MEDESCISION_MODELS['v2.1'];
    this.#shorten(model, rig.lengthScale);
    if (rig.stationDrop > 0) this.#sinkOperatorStation(model, rig.stationDrop); // (before the rest pose is taken)
    for (const o of Object.values(this.nodes)) this.rest.set(o, { p: o.position.clone(), q: o.quaternion.clone(), r: o.rotation.clone() });
    // its infusion reservoirs get their own material, to tint by what a prepared harpoon carries
    this.infusion = [];
    model.traverse((o) => { if (o.isMesh && /Infusion/.test(o.material?.name ?? '')) { o.material = o.material.clone(); this.infusion.push(o.material); } });
    this.baseEmissive = this.infusion.map((m) => m.emissive?.clone());
    // the flying harpoon: cloned before hit-flash instrumentation so its local surface flashes stay independent
    const head = this.nodes.Harpoon_Projectile;
    this.flyer = head.clone(true); this.flyer.visible = false; this.group.add(this.flyer);
    // Game-light calibration & localized hit-flash shader: every struck panel, wheel, mount or harpoon flashes right
    // where a blow lands while preserving Neon's material appearance.
    const classifyHitPart = (obj, forceHarpoon = false) => {
      if (forceHarpoon) return 'harpoon';
      for (let q = obj; q && q !== model; q = q.parent) {
        if (/^Harpoon_Projectile|^Harpoon_Prong/.test(q.name)) return 'harpoon';
        if (/^Harpoon_(Turntable|Elevation_Mount|Launcher_Housing)|^Winch_Drum/.test(q.name)) return 'launcher';
      }
      return 'body';
    };
    const instrument = (root, forceHarpoon = false) => {
      root.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const list = Array.isArray(o.material) ? o.material : [o.material];
        const next = list.map((orig) => {
          if (!orig || this.infusion.includes(orig) || !orig.isMeshStandardMaterial) return orig;
          const m = orig.clone();
          m.color.setRGB(1 / 0.727, 1 / 0.671, 1 / 0.474);
          m.metalness = Math.min(m.metalness, 0.16);
          const component = classifyHitPart(o, forceHarpoon);
          const armored = component === 'harpoon';
          const hit = ramHitMaterial(m, armored, { radius: armored ? 0.36 : 0.56, duration: 0.30, steelCoat: armored });
          this.hitMaterials.push({
            m, o, component, hit, hitTimes: [-Infinity, -Infinity],
            color: m.color.clone(), emission: m.emissive.clone(), intensity: m.emissiveIntensity ?? 0,
          });
          return m;
        });
        o.material = Array.isArray(o.material) ? next : next[0];
      });
    };
    instrument(model, false);
    instrument(this.flyer, true);
    if (!this.loading?.startsWith('v3')) this.#cageSeatBack(); // (V3 and after are built with their own open cage back)
    this.holder.add(model);
    this.model = model;
    // its prongs open the way the authored launch clip opens them: each prong turns −0.906 rad about its own x
    this.flyerProngs = []; this.flyer.traverse((o) => { if (/^Harpoon_Prong_\d+$/.test(o.name)) this.flyerProngs.push([o, o.quaternion.clone()]); });
    // each wheel's foot (its centre straight down to the model's ground, in its parent's frame), and the part that
    // carries it on its spring: the knuckle at the front (it steers it), the wheel itself at the back
    this.wheelFeet = [['Steer_Knuckle_FL', 'Wheel_FL'], ['Steer_Knuckle_FR', 'Wheel_FR'], ['Wheel_RL', null], ['Wheel_RR', null]].map(([carrier, wheel]) => {
      const c = this.nodes[carrier], w = wheel ? this.nodes[wheel] : null;
      if (!c?.parent) return null;
      const centre = c.position.clone(); if (w) centre.add(w.position);
      return { carrier: c, foot: new THREE.Vector3(centre.x, 0, centre.z), travel: 0 };
    }).filter(Boolean);
    this.squat = { x: 0, v: 0 }; this.fallSpeed = 0; this.flywheel = 0;
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = gltf.animations;
    this.ready = true;
  }

  // The operator's seat back was a solid plank board, and from the chase camera it filled the middle of the screen
  // and hid the operator. Until the V3 model (an open cage back, in the remodel brief), its board is cut out of the
  // seat at load and replaced with an iron cage: a frame and a few bars, gaps wide enough to see the knight through.
  // (Seat-local frame: +z forward, so the back is the vertical slab at z < −0.3 rising from the cushion.)
  #cageSeatBack() {
    const seat = this.nodes.Operator_Seat;
    if (!seat?.isMesh || seat.userData.caged) return;
    const g = seat.geometry.index ? seat.geometry.toNonIndexed() : seat.geometry.clone();
    const pos = g.attributes.position, keep = [];
    for (let t = 0; t < pos.count; t += 3) {
      let back = true, top = -Infinity;
      for (let k = 0; k < 3; k++) { if (pos.getZ(t + k) > -0.3) back = false; top = Math.max(top, pos.getY(t + k)); }
      if (!(back && top > 0.55)) keep.push(t);
    }
    if (keep.length === pos.count / 3) return; // (not the board this was written for: leave the model alone)
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const n = attr.itemSize, src = attr.array, dst = new src.constructor(keep.length * 3 * n);
      keep.forEach((t, i) => dst.set(src.subarray(t * n, (t + 3) * n), i * 3 * n));
      out.setAttribute(name, new THREE.BufferAttribute(dst, n, attr.normalized));
    }
    out.computeBoundingBox(); out.computeBoundingSphere();
    seat.geometry = out;
    // dark iron, calibrated for the game's warm light like the atlas (neutral under it, not brown)
    const iron = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 });
    iron.color.setRGB(0.17 / 0.727, 0.165 / 0.671, 0.15 / 0.474);
    const cage = new THREE.Group(); cage.name = 'Operator_Seat_Cage';
    const bar = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), iron); m.position.set(x, y, z); m.castShadow = true; cage.add(m); };
    const z = -0.44, y0 = 0.42, y1 = 1.14, mid = (y0 + y1) / 2, hgt = y1 - y0;
    bar(0.05, hgt, 0.05, -0.44, mid, z); bar(0.05, hgt, 0.05, 0.44, mid, z);       // the posts
    bar(0.93, 0.05, 0.05, 0, y1, z); bar(0.93, 0.04, 0.04, 0, y0 + 0.06, z);        // top rail and bottom rail
    for (const x of [-0.15, 0.15]) bar(0.026, hgt - 0.08, 0.026, x, mid, z);        // two bars: wide gaps between
    bar(0.89, 0.03, 0.03, 0, mid + 0.12, z);                                         // and one cross-bar for the shoulders
    seat.add(cage);
    seat.userData.caged = true;
  }

  // The operator's chair is never higher than the patient's cradle (the user's ruling). V3 and V3.1 were built with it
  // higher: the chair stands on the rear deck, a 2 cm lid at y 1.23 over the hollow chassis, so its cushion (y 1.42) is
  // 28 cm above the mattress (1.14). Until a model is built with it low (docs/design/medescision-v32-brief.md), the lid
  // is cut open round the chair into a well down to the chassis floor (y 0.91), walled with the deck's own planks, and
  // the whole station (chair, wheel, crank, lever, seat and camera locators) stands the rig's stationDrop lower, the
  // chair's foot set into the floor: the cushion at 1.04, 10 cm under the mattress. The room's seat goes down by the same
  // (V3_RIG). (The seated knight's boots, 0.42 m under his hips, go down into the floor with it, under his knees.)
  // (Model space, before the length-wise shortening: +z forward, +x the model's left.)
  #sinkOperatorStation(model, drop) {
    const hole = { x: 0.5, back: -2.03, front: -1.12 }, top = 1.23, floor = 0.91;
    let mesh = null; // (the chassis' body-atlas part: a node of several materials loads as a group of meshes)
    model.traverse((o) => { if (!mesh && o.isMesh && /Body_Atlas/.test(o.material?.name ?? '') && (o.name === 'Chassis_Main' || o.parent?.name === 'Chassis_Main')) mesh = o; });
    if (!mesh || mesh.userData.sunk) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const pos = g.attributes.position, uv = g.attributes.uv, keep = [], lid = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    for (let t = 0; t < pos.count; t += 3) {
      a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1); c.fromBufferAttribute(pos, t + 2);
      const area = n.crossVectors(b.clone().sub(a), c.clone().sub(a)).length() / 2, y = (a.y + b.y + c.y) / 3;
      // the lid: its two big flat faces (each 1.5 m by 1.1 m, two triangles), nothing else that size at that height
      if (area > 0.5 && Math.abs(n.normalize().y) > 0.99 && y > 1.195 && y < 1.24) lid.push(t); else keep.push(t);
    }
    // (not the deck this was measured on: leave the model alone rather than cut the wrong thing)
    if (lid.length !== 4) { console.warn('Medescision: rear deck not as measured; the operator station is left as built'); return; }
    // the deck's planks, as its top face maps them (an affine map from x, z to the atlas), for the new faces
    const t0 = lid.find((t) => pos.getY(t) > 1.22);
    const P = [0, 1, 2].map((k) => [pos.getX(t0 + k), pos.getZ(t0 + k)]), U = [0, 1, 2].map((k) => [uv.getX(t0 + k), uv.getY(t0 + k)]);
    const det = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
    const plank = (x, z) => { const s = ((x - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (z - P[0][1])) / det, r = ((P[1][0] - P[0][0]) * (z - P[0][1]) - (x - P[0][0]) * (P[1][1] - P[0][1])) / det;
      return [U[0][0] + s * (U[1][0] - U[0][0]) + r * (U[2][0] - U[0][0]), U[0][1] + s * (U[1][1] - U[0][1]) + r * (U[2][1] - U[0][1])]; };
    const ox = Math.max(...P.map((p) => Math.abs(p[0]))), zs = P.map((p) => p[1]), oBack = Math.min(...zs), oFront = Math.max(...zs);
    const add = []; // [x, y, z, nx, ny, nz, u, v] per vertex, three per triangle, wound to face their normal
    const quad = (q, normal, uvOf) => {
      for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
        const [p, q1, q2] = tri.map((v) => new THREE.Vector3(...v)), facing = new THREE.Vector3().crossVectors(q1.clone().sub(p), q2.clone().sub(p)).dot(new THREE.Vector3(...normal)) > 0;
        for (const v of facing ? tri : [tri[0], tri[2], tri[1]]) add.push([...v, ...normal, ...uvOf(v)]);
      }
    };
    const onDeck = (v) => plank(v[0], v[2]), unfolded = (v) => plank(v[0], v[2] + (top - v[1])); // walls: the planks carried down
    // the lid that is left: a frame round the well (left, right, behind and in front of it)
    quad([[hole.x, top, oBack], [ox, top, oBack], [ox, top, oFront], [hole.x, top, oFront]], [0, 1, 0], onDeck);
    quad([[-ox, top, oBack], [-hole.x, top, oBack], [-hole.x, top, oFront], [-ox, top, oFront]], [0, 1, 0], onDeck);
    quad([[-hole.x, top, oBack], [hole.x, top, oBack], [hole.x, top, hole.back], [-hole.x, top, hole.back]], [0, 1, 0], onDeck);
    quad([[-hole.x, top, hole.front], [hole.x, top, hole.front], [hole.x, top, oFront], [-hole.x, top, oFront]], [0, 1, 0], onDeck);
    // the well's four walls, from the lid down to the chassis floor, facing in
    quad([[hole.x, top, hole.back], [hole.x, top, hole.front], [hole.x, floor, hole.front], [hole.x, floor, hole.back]], [-1, 0, 0], unfolded);
    quad([[-hole.x, top, hole.back], [-hole.x, top, hole.front], [-hole.x, floor, hole.front], [-hole.x, floor, hole.back]], [1, 0, 0], unfolded);
    quad([[-hole.x, top, hole.back], [hole.x, top, hole.back], [hole.x, floor, hole.back], [-hole.x, floor, hole.back]], [0, 0, 1], unfolded);
    quad([[-hole.x, top, hole.front], [hole.x, top, hole.front], [hole.x, floor, hole.front], [-hole.x, floor, hole.front]], [0, 0, -1], unfolded);
    const out = new THREE.BufferGeometry(), count = keep.length * 3 + add.length;
    for (const [name, attr] of Object.entries(g.attributes)) {
      const k = attr.itemSize, src = attr.array, dst = new Float32Array(count * k);
      keep.forEach((t, i) => dst.set(src.subarray(t * k, (t + 3) * k), i * 3 * k));
      const from = { position: 0, normal: 3, uv: 6 }[name];
      add.forEach((v, i) => { if (from == null) return; dst.set(v.slice(from, from + k), (keep.length * 3 + i) * k); });
      out.setAttribute(name, new THREE.BufferAttribute(dst, k, attr.normalized));
    }
    out.computeBoundingBox(); out.computeBoundingSphere();
    mesh.geometry = out; mesh.userData.sunk = true;
    // the station stands on the well's floor (its clips only turn the wheel, crank and lever: none moves a part)
    for (const name of ['Operator_Seat', 'Operator_Steering_Column', 'Operator_Winch_Crank', 'Operator_Infusion_Lever', 'seat_operator', 'fp_camera', 'dmg_operator_station'])
      if (this.nodes[name]) this.nodes[name].position.y -= drop;
  }

  get clipNames() { return (this.clips ?? []).map((c) => c.name); }
  playClip(name) {
    if (!this.ready) return false;
    this.stopClip();
    const clip = this.clips.find((c) => c.name === name);
    if (!clip) return false;
    this.clipAction = this.mixer.clipAction(clip); this.clipAction.reset().play();
    return true;
  }
  stopClip() {
    if (!this.clipAction) return;
    this.clipAction.stop(); this.mixer.stopAllAction(); this.clipAction = null;
    for (const [o, t] of this.rest) { o.position.copy(t.p); o.quaternion.copy(t.q); }
    this.fittedFor = null; // (the straps are laid over a patient again: MedescisionView)
  }

  /** A restrained mechanical cue from the authored clips, over the live drive: only the loading rails and the
   *  restraint straps move, so aim, wheels and the muzzle stay the room's ('load' on admission, 'discharge'). */
  cue(kind) {
    if (!this.ready || this.clipAction) return false;
    const name = kind === 'load' ? (this.clips.find((c) => c.name === 'Anim_Patient_Loading_Full_Sequence') ?? this.clips.find((c) => c.name === 'Anim_Bed_Open_Load_Close'))
      : this.clips.find((c) => c.name === 'Anim_Bed_Open_Load_Close');
    if (!name) return false;
    const tracks = name.tracks.filter((tr) => /^(Loading_Rail_[LR]|Restraint_Strap_\w+)\./.test(tr.name));
    if (!tracks.length) return false;
    this.cueAction?.stop();
    const clip = new THREE.AnimationClip(name.name + ':cue', name.duration, tracks);
    this.cueAction = this.mixer.clipAction(clip); this.cueAction.setLoop(THREE.LoopOnce, 1); this.cueAction.clampWhenFinished = false;
    this.cueAction.reset().play();
    return true;
  }

  /** Lays the closed restraint straps over the patient who lies in the cradle (points: his surface, world): each strap's
   *  arch is built for a body lying flat (0.4 m high), and a Spellblade lies back with his head and knees raised,
   *  and he lies on a raised back with his arms at his sides, up to 0.55 m above the mattress, so closed it would pass
   *  through him. Each strap slides along the bed (up to 12 cm) to where he is lowest under it, then rises over him in
   *  one smooth arch, each column's underside clearing him by 4 cm, its feet staying on the rails; fitStraps(null)
   *  puts them back as built. */
  fitStraps(points) {
    for (const name of ['Restraint_Strap_Chest', 'Restraint_Strap_Waist', 'Restraint_Strap_Legs']) {
      const strap = this.nodes[name], r0 = strap && this.rest.get(strap);
      if (!strap?.isMesh || !r0) continue;
      strap.userData.builtGeometry ??= strap.geometry;
      const built = strap.userData.builtGeometry;
      strap.position.copy(r0.p);
      if (!points) { if (strap.geometry !== built) { strap.geometry.dispose(); strap.geometry = built; } continue; }
      // in the strap's own frame as it rests closed (its rest pose, whatever the cue is doing)
      strap.parent.updateWorldMatrix(true, false); // (where the carriage is now, as he was just placed in it)
      const closed = new THREE.Matrix4().compose(r0.p, r0.q, strap.scale);
      const toStrap = new THREE.Matrix4().multiplyMatrices(strap.parent.matrixWorld, closed).invert();
      const pos = built.attributes.position, box = new THREE.Box3().setFromBufferAttribute(pos);
      // along the strap in 1 cm bins: the band's underside in each (the lowest of its faces there, sampled over its
      // triangles: the low-poly band runs one face 19 cm across from a leg's top, so its vertices alone do not say), and
      // his top under it. Its legs (faces down to its feet, the lowest 15 cm, fixed on the rails) stretch up to it.
      const FEET = box.min.y + 0.15, BIN = 0.01, bins = Math.ceil((box.max.x - box.min.x) / BIN) + 1;
      const bin = (x) => Math.max(0, Math.min(bins - 1, Math.round((x - box.min.x) / BIN)));
      const index = built.index, corners = index ? index.count : pos.count, corner = (k) => (index ? index.getX(k) : k);
      const underside = (y) => {
        const under = new Float32Array(bins).fill(Infinity);
        for (let t = 0; t + 2 < corners; t += 3) {
          const a = corner(t), b = corner(t + 1), c = corner(t + 2), n = 8;
          if (Math.min(pos.getY(a), pos.getY(b), pos.getY(c)) < FEET) continue; // (a leg: it stretches up to the band)
          for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
            const w = n - u - v, py = (y(a) * w + y(b) * u + y(c) * v) / n;
            const k = bin((pos.getX(a) * w + pos.getX(b) * u + pos.getX(c) * v) / n); under[k] = Math.min(under[k], py);
          }
        }
        return under;
      };
      const half = (box.max.z - box.min.z) / 2 + 0.03, mid = (box.max.z + box.min.z) / 2, v = new THREE.Vector3(), local = [];
      for (const p of points) { v.fromArray(p).applyMatrix4(toStrap); if (v.x > box.min.x - 0.05 && v.x < box.max.x + 0.05 && Math.abs(v.z - mid) < half + 0.13 && v.y > FEET) local.push(v.clone()); }
      const topAt = (dz) => {
        const top = new Float32Array(bins).fill(-Infinity);
        for (const v of local) if (Math.abs(v.z - mid - dz) < half) { const k = bin(v.x); for (const kk of [k - 1, k, k + 1]) if (kk >= 0 && kk < bins) top[kk] = Math.max(top[kk], v.y); }
        return top;
      };
      // what each bin needs to rise for the underside to clear him by 4 cm, eased out 45 cm either side as one round
      // arch (narrower, the band's faces, up to 19 cm between vertices, fell short between them, and pass after pass
      // drew it up into a spike over his knees)
      const CLEAR = 0.04, SPREAD = Math.round(0.45 / BIN);
      const need = (top, under) => Array.from(top, (t, k) => (Number.isFinite(t) && Number.isFinite(under[k]) ? Math.max(0, t + CLEAR - under[k]) : 0));
      const arch = (needs) => {
        const lift = new Float32Array(bins);
        needs.forEach((n, c) => { if (n <= 0) return; for (let k = Math.max(0, c - SPREAD); k < Math.min(bins, c + SPREAD); k++) lift[k] = Math.max(lift[k], n * 0.5 * (1 + Math.cos(Math.PI * (k - c) / SPREAD))); });
        return lift;
      };
      // slid along the bed (up to 12 cm) to where he is lowest under it, off his chin and pauldrons
      const built0 = underside((i) => pos.getY(i));
      let best = null;
      for (let dz = -0.12; dz <= 0.1201; dz += 0.03) {
        const top = topAt(dz), cost = Math.max(0, ...need(top, built0)) + Math.abs(dz) * 0.2;
        if (!best || cost < best.cost) best = { dz, top, cost };
      }
      strap.position.add(new THREE.Vector3(0, 0, best.dz).applyQuaternion(r0.q));
      // raised until it clears him: each pass lifts by what the last left short (the faces between vertices bend with
      // them, so one pass can fall a little short), until nowhere is short by a millimetre
      const lift = new Float32Array(bins), lifted = (i) => pos.getY(i) + (pos.getY(i) >= FEET ? lift[bin(pos.getX(i))] : 0);
      let short = 0;
      for (let pass = 0; pass < 6; pass++) {
        const needs = need(best.top, pass ? underside(lifted) : built0);
        short = Math.max(0, ...needs); if (short < 0.001) break;
        arch(needs).forEach((l, k) => { lift[k] += l; });
      }
      strap.userData.fit = { dz: best.dz, lift: Math.max(0, ...lift), short }; // (for the lab and audits)
      const geometry = built.clone(), out = geometry.attributes.position;
      // (and narrowed to a strap's width, 8 cm: built 17 cm wide for a flat arch, a band that has to climb half a
      // metre beside him reads as a board standing up from the rail)
      for (let i = 0; i < out.count; i++) { out.setY(i, lifted(i)); out.setZ(i, mid + (out.getZ(i) - mid) * 0.48); }
      out.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      if (strap.geometry !== built) strap.geometry.dispose();
      strap.geometry = geometry;
    }
  }

  // Suspension, as drawn. The room tilts the whole carriage about its centre of gravity and stands it on its lowest
  // contact; on the flat that left the high side's wheels in the air and the low side's sunk into the ground as it
  // leaned. Here each wheel is carried on its spring to the ground under it (the plane of the ground the room says it
  // stands on: its slope under the carriage), within its travel; in the air they hang a little; over on a side or its
  // roof, they rest. A landing squats the body onto them, as fast as it came down, and it rides back up on its springs.
  #suspension(state, s, dt) {
    const feet = this.wheelFeet; if (!feet?.length) return;
    const body = this.nodes.Chassis_Suspension_Body, bodyRest = body && this.rest.get(body);
    // the landing: a damped spring (k 240, c 20: settles in about a quarter of a second), kicked by the fall speed
    if (!state.grounded) this.fallSpeed = Math.max(0, -(state.velocity?.y ?? 0));
    else if (this.wasAirborne && this.fallSpeed > 2) this.squat.v += Math.min(1.8, this.fallSpeed * 0.16);
    this.wasAirborne = !state.grounded;
    const q = this.squat; q.v += (-240 * q.x - 20 * q.v) * dt; q.x = Math.max(-0.04, Math.min(0.14, q.x + q.v * dt));
    if (body && bodyRest) body.position.y = bodyRest.p.y - q.x;
    const settled = state.grounded && !state.overturned;
    if (settled) {
      _ground.set(0, 1, 0).applyEuler(_groundTurn.set(state.groundPitch ?? 0, s.heading, -(state.groundRoll ?? 0), 'YXZ'));
      _groundAt.set(s.x, s.y, s.z);
    }
    const k = 1 - Math.exp(-dt * 30);
    for (const w of feet) {
      // (positive: the foot stands that far over the ground; the spring drops the wheel to it, or takes it up off it)
      let want = 0.06; // in the air: hanging on its springs
      if (settled) { w.carrier.parent.localToWorld(_foot.copy(w.foot)); want = Math.max(-0.1, Math.min(0.16, _foot.sub(_groundAt).dot(_ground))); }
      else if (state.grounded) want = 0;
      w.travel += (want - w.travel) * k;
      // (the wheels hang from their own group, not the body: the body's squat leaves them where they are)
      w.carrier.position.y -= w.travel;
    }
  }

  /** Records a server impact event so matching chassis, launcher, or harpoon meshes flash at the struck spot. */
  hit(event) {
    if (!event || event.type !== 'medescision') return;
    if (!['hullHit', 'launcherHit', 'harpoonHit'].includes(event.kind)) return;
    const at = Number.isFinite(event.at) ? event.at : (this.lastServerNow ?? 0);
    this.pendingHits.push({ kind: event.kind, point: event.point ?? null, at });
    if (this.pendingHits.length > 24) this.pendingHits.shift();
  }

  /** A named locator's world position (seat_operator, seat_patient_cradle, fx_tether_origin, ...). */
  locator(name, out = new THREE.Vector3()) {
    const n = this.nodes[name];
    return n ? n.getWorldPosition(out) : null;
  }

  update(rawState, nowSec, dt, options = {}) {
    const want = `${rawState?.model ?? 'v2.1'}${this.lod ? ':lod' : ''}`;
    if (rawState && want !== this.loaded && want !== this.loading) this.#load(rawState.model ?? 'v2.1', this.lod);
    if (!rawState || !this.ready) { this.group.visible = false; this.shown = null; this.motion.reset(); return; }
    this.group.visible = true;
    // Interpolate between received authoritative poses with the shared presentation
    // clock so 30 Hz terrain height, turning and velocity changes never snap or sawtooth.
    this.motion.push(rawState, options.snapshotTime ?? nowSec, rawState.revision ?? 0);
    const sampled = this.motion.sample(nowSec, {
      local: options.local ?? true,
      frozen: options.frozen ?? false,
      dt,
      fields: ['lift', 'wheelRoll', 'steer', 'speed'],
      angleFields: ['heading', 'pitch', 'roll'],
    });
    const state = sampled.pose ?? rawState;
    const pa = sampled.a?.aim ?? state.aim, pb = sampled.b?.aim ?? state.aim;
    const aimYaw = pa && pb ? lerpAngle(pa.yaw, pb.yaw, sampled.alpha ?? 0) : state.aim.yaw;
    const aimPitch = pa && pb ? lerp(pa.pitch, pb.pitch, sampled.alpha ?? 0) : state.aim.pitch;
    const s = {
      x: state.x,
      y: state.y,
      z: state.z,
      heading: state.heading,
      aimYaw,
      aimPitch,
      roll: state.wheelRoll,
      steer: state.steer,
      pitch: state.pitch ?? 0,
      tilt: state.roll ?? 0,
      lift: state.lift ?? 0,
    };
    this.shown = s;
    this.holder.position.set(s.x, s.y, s.z);
    // its heading, then how it sits on the ground under its wheels (nose up is +x here; left side up is −z)
    this.holder.rotation.order = 'YXZ';
    this.holder.rotation.y = s.heading; this.holder.rotation.x = s.pitch;
    // wrecked: the authored full destruction, once, held on its last frame (rebuilt: back to the live drive)
    if (state.mode === 'DESTROYED' && !this.wreck) {
      const clip = this.clips.find((c) => /Full_Destruction/.test(c.name));
      if (clip) { this.stopClip(); this.wreck = this.mixer.clipAction(clip); this.wreck.setLoop(THREE.LoopOnce, 1); this.wreck.clampWhenFinished = true; this.wreck.reset().play(); this.clipAction = this.wreck; }
    } else if (state.mode !== 'DESTROYED' && this.wreck) { this.wreck = null; this.stopClip(); }
    // a hit on the hull: a short jolt about its long axis, over in a third of a second
    if (state.hullHitAt != null && state.hullHitAt !== this.lastHullHit) { this.lastHullHit = state.hullHitAt; this.joltAt = nowSec; }
    const jolt = this.joltAt != null ? Math.max(0, 1 - (nowSec - this.joltAt) / 0.32) : 0;
    this.holder.rotation.z = -s.tilt + Math.sin(jolt * 19) * 0.03 * jolt;
    // turned about its centre of gravity (CG_HEIGHT over its wheels, `lift` higher tipped onto a corner or a side), as
    // the host turns its seats, launcher and rope (medescisionPoint)
    this.holder.updateMatrix();
    const cg = this.#cgOffset.set(0, CG_HEIGHT, 0).applyQuaternion(this.holder.quaternion);
    this.holder.position.set(s.x - cg.x, s.y + CG_HEIGHT + s.lift - cg.y, s.z - cg.z);
    if (this.clipAction) { this.mixer.update(dt); this.holder.updateMatrixWorld(true); this.#harpoonAndTether(state, nowSec); this.#updateArrestorFx(state, nowSec, dt); return; }
    if (this.cueAction?.isRunning()) this.mixer.update(dt);
    else if (this.cueAction) { this.cueAction.stop(); this.cueAction = null; for (const n of ['Loading_Rail_L', 'Loading_Rail_R', 'Restraint_Strap_Chest', 'Restraint_Strap_Waist', 'Restraint_Strap_Legs']) { const o = this.nodes[n], r0 = this.rest.get(o); if (o && r0) o.quaternion.copy(r0.q); } }
    const N = this.nodes, set = (name, fn) => { const n = N[name], r = n && this.rest.get(n); if (n && r) { n.position.copy(r.p); n.rotation.copy(r.r); fn(n); } };
    // wheels roll about their axles; the front knuckles steer (a right turn is −y in the model's frame)
    for (const w of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) set(w, (n) => { n.rotation.x += s.roll; });
    for (const kn of ['Steer_Knuckle_FL', 'Steer_Knuckle_FR']) set(kn, (n) => { n.rotation.y -= s.steer; });
    // its springs: every wheel reaches for the ground under it, the body settles onto them on landing
    this.#suspension(state, s, dt);
    // the engine's flywheels turn with the drive (idling over when it stands); the operator's wheel turns with the
    // front wheels (a right turn is clockwise as he sees it: about the column, +z in its own frame)
    this.flywheel = (this.flywheel + dt * (3 + Math.abs(state.speed ?? 0) * 1.6)) % (Math.PI * 2);
    for (const fw of ['Engine_Flywheel_L', 'Engine_Flywheel_R']) set(fw, (n) => { n.rotation.x += this.flywheel; });
    set('Operator_Steering_Wheel', (n) => { n.quaternion.multiply(_helm.setFromAxisAngle(HELM_AXIS, s.steer * 2.4)); });
    // the launcher: turntable in yaw (positive is to its left), the elevation mount in pitch
    set('Harpoon_Turntable', (n) => { n.rotation.y += s.aimYaw; });
    // out of action, the launcher droops on its mount whatever the operator asks of it
    const down = state.launcher?.downFor > 0;
    set('Harpoon_Elevation_Mount', (n) => { n.rotation.x -= down ? -0.3 : s.aimPitch; });
    // Spearer of Bad News: the head darts out along the bore and back, as far as the room's thrust went (up to its full
    // reach, where the sim's thrust starts: the cable origin, fx_tether_origin, as medescisionMuzzle)
    const flash = state.spearer?.flash;
    if (flash && flash.kind === 'thrust') this.thrustAt = nowSec;
    const thrust = this.thrustAt != null ? Math.max(0, 1 - (nowSec - this.thrustAt) / 0.12) : 0;
    // (the head shows in the launcher when it is home; while a lost one is replaced the launcher is empty)
    const lost = state.harpoon.state === 'reloading' && ['severed', 'destroyed', 'loose'].includes(state.harpoon.reloadKind);
    const reachTip = flash?.point ? Math.max(0, Math.min(MEDESCISION.spearer.thrust.reach, this.locator('fx_tether_origin', _muzzle).distanceTo(_hookAt.set(flash.point.x, flash.point.y, flash.point.z)))) : 2.2;
    if (flash && flash.kind === 'thrust') this.thrustReach = reachTip;
    // a lost harpoon's replacement slides home along the bore as it is made ready (hidden for the first moment)
    const progress = lost && state.harpoon.reloadTotal > 0 ? 1 - state.harpoon.reloadIn / state.harpoon.reloadTotal : 1;
    set('Harpoon_Projectile', (n) => {
      n.position.z += Math.sin(thrust * Math.PI) * (this.thrustReach ?? 2.2) - (1 - progress) * 0.9;
      n.visible = (lost ? progress > 0.15 : true) && (state.harpoon.state === 'ready' || state.harpoon.state === 'reloading' || state.spearer?.active);
    });
    // the winch drum turns with the line paid out or taken in
    const length = state.harpoon.length ?? 0;
    set('Winch_Drum', (n) => { this.drum = (this.drum ?? 0) + (length - this.lastLength) / 0.22; n.rotation.x += this.drum; });
    this.lastLength = length;
    // a vibration while the barrage runs; a harder one braced in the interception posture
    if (state.spearer?.active) set('Harpoon_Launcher_Housing', (n) => { n.position.x += Math.sin(nowSec * 90) * (state.spearer.posture ? 0.014 : state.spearer.preparing ? 0.01 : 0.006); });
    if (state.overwind || state.harpoon?.arresting) {
      const amp = state.overwind ? 0.016 : state.harpoon?.arrestCaught ? 0.013 : 0.008;
      set('Winch_Drum', (n) => { n.position.y += Math.sin(nowSec * 115) * amp; });
    }
    // a prepared Infucision tints the reservoirs by what it carries (its base medical green otherwise)
    const kinds = state.prepared?.properties ?? [];
    // (several loads: the reservoirs share them out, each glowing with one; more loads, a brighter pulse)
    const tintFor = (i) => state.prepared ? (PAYLOAD_TINT[kinds[i % Math.max(1, kinds.length)]] ?? 0x5dffa0) : null;
    this.infusion.forEach((mat, i) => { if (!mat.emissive) return; const tint = tintFor(i); if (tint) { mat.emissive.setHex(tint); mat.emissiveIntensity = 1 + 0.25 * kinds.length + Math.sin(nowSec * 6) * 0.3; } else if (this.baseEmissive[i]) mat.emissive.copy(this.baseEmissive[i]); });
    this.lastServerNow = nowSec;
    this.holder.updateMatrixWorld(true);
    this.#updateHitFlash(state, nowSec);
    this.#harpoonAndTether(state, nowSec, thrust, flash);
    this.#newThrusts(state);
    this.lances.update(dt);
    this.trail.update(dt, this.flyer.visible ? this.flyer.position : null, this.flyer.visible ? state.harpoon.loads : state.prepared?.properties, state.harpoon.state === 'ready' ? this.locator('fx_tether_origin', this.breech ??= new THREE.Vector3()) : null);
    this.#updateArrestorFx(state, nowSec, dt);
  }

  // a lance for each thrust the room has made since the last frame (told apart by their numbers)
  #newThrusts(state) {
    const recent = state.spearer?.recent ?? [], last = this.lastThrust ?? recent.at(-1)?.seq ?? 0;
    for (const t of recent) if (t.seq > last && t.point) this.lances.thrust(this.locator('fx_tether_origin', new THREE.Vector3()), new THREE.Vector3(t.point.x, t.point.y, t.point.z));
    if (recent.length) this.lastThrust = Math.max(last, recent.at(-1).seq); else this.lastThrust ??= 0;
  }

  #updateHitFlash(state, nowSec) {
    if (!this.hitMaterials.length) return;
    for (const ev of this.pendingHits) {
      const targetComp = ev.kind === 'launcherHit' ? 'launcher' : ev.kind === 'harpoonHit' ? 'harpoon' : 'body';
      const point = ev.point ? new THREE.Vector3(ev.point.x, ev.point.y, ev.point.z) : null;
      for (const entry of this.hitMaterials) {
        if (entry.component !== targetComp && !(ev.kind === 'hullHit' && entry.component === 'body')) continue;
        const slot = entry.hitTimes[0] <= entry.hitTimes[1] ? 0 : 1;
        entry.hitTimes[slot] = Math.min(ev.at, nowSec);
        if (point) entry.hit.uRamHitFrom.value[slot].copy(entry.o.worldToLocal(point.clone()));
        else entry.hit.uRamHitFrom.value[slot].set(0, 0, 0);
      }
    }
    this.pendingHits.length = 0;
    const joltPulse = this.joltAt != null ? Math.max(0, 1 - (nowSec - this.joltAt) / 0.22) : 0;
    const wrecked = state.mode === 'DESTROYED';
    for (const entry of this.hitMaterials) {
      entry.hit.uRamHitAge.value = entry.hitTimes.map((t) => (nowSec - t >= 0 && nowSec - t < 0.30 ? nowSec - t : -1));
      if (joltPulse > 0 && !wrecked && !entry.hit.uRamHitAge.value.some((a) => a >= 0)) {
        entry.m.emissive.copy(entry.emission).lerp(_joltTint, 0.38 * joltPulse);
        entry.m.emissiveIntensity = entry.intensity + 0.35 * joltPulse;
      } else {
        entry.m.emissive.copy(entry.emission);
        entry.m.emissiveIntensity = entry.intensity;
      }
    }
  }

  #harpoonAndTether(state, nowSec, thrust = 0, flash = null) {
    const h = state.harpoon;
    const muzzle = this.locator('fx_tether_origin', _muzzle);
    const out = h.position && ['launched', 'embedded', 'retracting'].includes(h.state);
    this.flyer.visible = Boolean(out);
    for (const seg of this.ropeSegs) seg.visible = false;
    if (out) {
      const at = _hookAt.set(h.position.x, h.position.y, h.position.z);
      const prev = h.rope?.length > 1 ? _hookPrev.set(h.rope.at(-2).x, h.rope.at(-2).y, h.rope.at(-2).z) : muzzle;
      const dir = _hookDir.subVectors(at, prev); const d = dir.length();
      this.flyer.position.copy(at);
      if (d > 1e-3) this.flyer.lookAt(_hookTarget.addVectors(at, dir));
      for (const [prong, rest] of this.flyerProngs) prong.quaternion.copy(rest).multiply(PRONG_OPEN[h.prongs ? 1 : 0]);
      // the rope along the room's shape for it, from the launcher's own cable origin (a loose shot has none)
      const nPts = h.rope?.length ?? 0;
      if (nPts > 0) {
        while (_ropePts.length < nPts) _ropePts.push(new THREE.Vector3());
        _ropePts[0].copy(muzzle);
        for (let i = 1; i < nPts; i++) _ropePts[i].set(h.rope[i].x, h.rope[i].y, h.rope[i].z);
        const taut = (h.tension ?? 0) > 40;
        const overwind = Boolean(state.overwind);
        const arresting = Boolean(h.arresting);
        // a rope near its end frays pale; Over-Wind glows amber and an airborne arrestor catch sings taut steel-gold
        const worn = h.ropeMax ? 1 - Math.max(0, Math.min(1, h.ropeHealth / h.ropeMax)) : 0;
        const baseColor = overwind ? ROPE_OVERWIND : arresting ? ROPE_ARREST : taut ? ROPE_TAUT : ROPE;
        this.ropeMat.color.setHex(baseColor).lerp(_frayTint, Math.max(0, worn - 0.4) / 0.6);
        if (overwind) {
          this.ropeMat.emissive.setHex(0xb85c00);
          this.ropeMat.emissiveIntensity = 0.85;
        } else if (arresting) {
          this.ropeMat.emissive.setHex(0x6b5220);
          this.ropeMat.emissiveIntensity = h.arrestCaught ? 0.9 : 0.55;
        } else {
          this.ropeMat.emissive.setHex(0x000000);
          this.ropeMat.emissiveIntensity = 0;
        }
        const pulse = (overwind || h.arrestCaught) ? (1 + 0.09 * Math.sin(nowSec * 46)) : 1;
        const radial = (overwind ? 1.42 : arresting ? (h.arrestCaught ? 1.38 : 1.18) : 1) * pulse;
        for (let i = 1; i < nPts && i <= this.ropeSegs.length; i++) {
          const a = _ropePts[i - 1], b = _ropePts[i], seg = this.ropeSegs[i - 1];
          const l = _segVec.subVectors(b, a).length();
          if (l < 1e-4) continue;
          seg.visible = true; seg.position.addVectors(a, b).multiplyScalar(0.5); seg.scale.set(radial, l, radial);
          seg.quaternion.setFromUnitVectors(_upAxis, _segVec.multiplyScalar(1 / l));
        }
      }
    }
    // a white smear along the bore for a thrust, or out to the projectile it met
    let streakTo = null;
    if (flash?.kind === 'thrust' && flash.point) (this.thrustPoint ??= new THREE.Vector3()).set(flash.point.x, flash.point.y, flash.point.z);
    if (thrust > 0) {
      if (this.thrustPoint) streakTo = this.thrustPoint;
      else {
        this.locator('fx_harpoon_muzzle', _muzzleEnd);
        this.locator('fx_harpoon_rest_pos', _muzzleRest);
        streakTo = _fallbackTo.subVectors(_muzzleEnd, _muzzleRest).normalize().multiplyScalar(4).add(muzzle);
      }
    }
    if (flash?.kind === 'intercept' && flash.point) { this.interceptAt = nowSec; (this.interceptPoint ??= new THREE.Vector3()).set(flash.point.x, flash.point.y, flash.point.z); }
    const ic = this.interceptAt != null ? Math.max(0, 1 - (nowSec - this.interceptAt) / 0.15) : 0;
    if (ic > 0 && this.interceptPoint) streakTo = this.interceptPoint;
    const fade = Math.max(thrust, ic);
    this.streak.visible = Boolean(streakTo && fade > 0);
    if (this.streak.visible) {
      const d = _streakDir.subVectors(streakTo, muzzle).length();
      this.streak.position.addVectors(muzzle, streakTo).multiplyScalar(0.5);
      this.streak.scale.set(1, d, 1);
      if (d > 1e-5) this.streak.quaternion.setFromUnitVectors(_upAxis, _streakDir.multiplyScalar(1 / d));
      this.streak.material.opacity = 0.55 * fade;
    }
  }

  #spawnSpark(x, y, z, vx, vy, vz, maxLife, hex) {
    const sp = this.sparkPool[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_COUNT;
    sp.life = maxLife; sp.maxLife = maxLife;
    sp.x = x; sp.y = y; sp.z = z;
    sp.vx = vx; sp.vy = vy; sp.vz = vz;
    sp.hex = hex;
  }

  #updateArrestorFx(state, nowSec, dt) {
    const h = state.harpoon ?? {};
    const arresting = Boolean(h.arresting && h.state === 'embedded' && h.position);
    const caught = Boolean(arresting && h.arrestCaught);
    const overwind = Boolean(state.overwind && h.state === 'embedded');

    // Trigger anchor burst & expanding ground ring on catch transitions (visible to all observers).
    if ((arresting && !this.wasArresting) || (caught && !this.wasArrestCaught)) {
      const p = h.position;
      if (p) {
        const count = caught && !this.wasArrestCaught ? 12 : 7;
        const speed = caught && !this.wasArrestCaught ? 6.5 : 4.2;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + (nowSec * 3.1) % 1;
          const sp = speed * (0.65 + 0.6 * ((i * 37) % 10) / 10);
          this.#spawnSpark(p.x, p.y + 0.08, p.z, Math.cos(a) * sp, 2.2 + sp * 0.45, Math.sin(a) * sp, 0.28 + 0.14 * ((i % 3) / 2), caught ? 0xffe08a : 0xffb84d);
        }
        this.catchRing.position.set(p.x, p.y + 0.05, p.z);
        this.catchRingAt = nowSec;
      }
    }
    this.wasArresting = arresting;
    this.wasArrestCaught = caught;

    // Continuous friction sparks at the strained winch drum while Over-Wind or arrestor catch runs.
    if ((overwind || arresting) && h.state === 'embedded') {
      const rate = overwind ? 26 : caught ? 20 : 12;
      this.sparkEmitAcc += dt * rate;
      if (this.sparkEmitAcc >= 1) {
        const muzzle = this.locator('fx_tether_origin', _muzzle);
        const hex = overwind ? 0xff9f38 : 0xf7d882;
        while (this.sparkEmitAcc >= 1) {
          this.sparkEmitAcc -= 1;
          const a = (this.sparkCursor * 2.399) + nowSec * 11;
          this.#spawnSpark(
            muzzle.x, muzzle.y, muzzle.z,
            Math.cos(a) * 2.6 + (state.velocity?.x ?? 0) * 0.25,
            1.6 + Math.abs(Math.sin(a)) * 2.0,
            Math.sin(a) * 2.6 + (state.velocity?.z ?? 0) * 0.25,
            0.22,
            hex
          );
        }
      }
    } else {
      this.sparkEmitAcc = 0;
    }

    // Step active instanced sparks (gravity + stretch along velocity).
    let active = 0;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const sp = this.sparkPool[i];
      if (sp.life <= 0) continue;
      sp.life -= dt;
      if (sp.life <= 0) continue;
      sp.vy -= 14 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      const k = sp.life / sp.maxLife;
      const speed = Math.hypot(sp.vx, sp.vy, sp.vz) || 1;
      _sparkDir.set(sp.vx / speed, sp.vy / speed, sp.vz / speed);
      _sparkQuat.setFromUnitVectors(_upAxis, _sparkDir);
      _sparkPos.set(sp.x, sp.y, sp.z);
      _sparkScale.set(0.75 * k + 0.2, Math.max(0.35, speed * 0.22) * (0.5 + 0.5 * k), 0.75 * k + 0.2);
      _sparkMat.compose(_sparkPos, _sparkQuat, _sparkScale);
      this.cableSparks.setMatrixAt(active, _sparkMat);
      this.cableSparks.setColorAt(active, _sparkColor.setHex(sp.hex).multiplyScalar(0.55 + 0.75 * k));
      active++;
    }
    this.cableSparks.count = active;
    if (active > 0) {
      this.cableSparks.instanceMatrix.needsUpdate = true;
      if (this.cableSparks.instanceColor) this.cableSparks.instanceColor.needsUpdate = true;
    }

    // Expanding ground catch ring pulse.
    if (this.catchRingAt != null) {
      const age = nowSec - this.catchRingAt;
      if (age >= 0 && age < 0.38) {
        const k = age / 0.38;
        const ease = 1 - (1 - k) * (1 - k);
        this.catchRing.visible = true;
        this.catchRing.scale.setScalar(0.6 + 2.8 * ease);
        this.catchRingMat.opacity = 0.78 * (1 - k);
      } else {
        this.catchRing.visible = false;
        this.catchRingAt = null;
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.lances.dispose();
    this.trail.dispose();
    this.ropeMat?.dispose?.();
    for (const seg of this.ropeSegs ?? []) seg.geometry?.dispose?.();
    this.streak?.geometry?.dispose?.();
    this.streak?.material?.dispose?.();
    this.sparkGeo?.dispose?.();
    this.sparkMat?.dispose?.();
    this.catchRingGeo?.dispose?.();
    this.catchRingMat?.dispose?.();
  }
}
