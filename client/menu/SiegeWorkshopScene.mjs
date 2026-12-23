import { FlightEmbers } from '../worlds/flightEmbers.mjs';
import * as THREE from 'three';
import {graftArticulatedFist} from '../worlds/soFistArticulatedHand.mjs';
import { SteadyGltfLoader } from '../worlds/steadyGltfLoader.mjs';
import { appUrl } from '../appUrl.mjs';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';
import { SO_FIST_SCALE } from '../../shared/sim/soFistGeometry.mjs';
import {createFlickThumbRestraint,restrainFlickThumb,createHellpingThumbRestraint,restrainHellpingThumb} from '../worlds/soFistThumbRestraint.mjs';
import { SiegeWorkshopPerformance } from './SiegeWorkshopPerformance.mjs';
import { SIEGE_DEMOS } from './siegeWorkshopPreviewPlan.mjs';
import { DragOonRenderer, DRAG_OON_ASSETS } from '../worlds/DragOonRenderer.mjs';

export const WORKSHOP_POSITION = Object.freeze([14.0, 0, 0.0]);

// Asset paths for canonical lightweight machine previews
const MACHINE_ASSETS = Object.freeze({
  soFist: '/client/assets/props/so-fist-ication/so-fist-ication-elevating-ram.glb?v=bab81d9861a80e83',
  biBye: '/client/assets/props/bibye-ballista/bi-bye-llista-v4.3.glb',
  fightFlight: '/client/assets/props/fight-and-flight/fight-and-flight-v30-sim19p5-dash.glb',
  dragOon: DRAG_OON_ASSETS.master,
  // the carriage the game draws (MedescisionRenderer's default, MEDESCISION_DEFAULT_MODEL)
  medescision: '/client/assets/props/medescision/medescision-v3.2-master.glb',
});
const WORKSHOP_MACHINES = Object.freeze(Object.keys(MACHINE_ASSETS));

// Match gameplay's native transforms. The two metre-based GLBs use unit scale.
// This is the original, SHA-verified Argon donor, reassembled before static
// publishing. Keep the functional hydraulic rig; transfer only articulated
// finger meshes and donor-hand animation tracks, exactly as in gameplay.
const SO_FIST_ARGON_V26='/client/assets/props/so-fist-ication/so-fist-ication-v26.glb?v=6800db7a9dd1bfa6';
const ARGON_HAND_TRACK=/^(?:Armored_Fist|Wrist_Resonator_Ring|Index_[123]|Middle_[123]|Ring_[123]|Pinky_[123]|Thumb_[123]|Palm_Capture_Gate|Secret_Palm_Hatch_[LR]|Rear_Egress_Hatch_[LR])\./;
function graftWorkshopArgonHand(base,donor){
 const target=base.scene.getObjectByName('Armored_Fist');
 const hand=donor.scene.getObjectByName('Armored_Fist');
 const fingers=['Index_1','Index_2','Index_3','Middle_1','Middle_2','Middle_3',
   'Ring_1','Ring_2','Ring_3','Pinky_1','Pinky_2','Pinky_3',
   'Thumb_1','Thumb_2','Thumb_3'];
 const missing=fingers.filter(name=>!hand?.getObjectByName(name));
 const extra=donor.animations.filter(a=>/^(1[1-9]|2[0-6])_/.test(a.name));
 if(!target||!hand||missing.length||extra.length!==16)
   throw Error('Incomplete Argon v26 donor: missing '+missing.join(',')+', clips '+extra.length);
 graftArticulatedFist(target,hand);
 // Donor carriages do NOT have the production hydraulic pivots. Their tracks
 // must never animate the base, wheels, piston, driver or independent lift.
 const handClips=extra.map(clip=>new THREE.AnimationClip(clip.name,clip.duration,
   clip.tracks.filter(track=>ARGON_HAND_TRACK.test(track.name))));
 for(const clip of handClips)
  if(!clip.tracks.length)throw Error('Argon hand clip has no bound tracks: '+clip.name);
 base.animations.push(...handClips);
 return handClips;
}

const AUTHORED_SCALE = { soFist: SO_FIST_SCALE, biBye: 1, fightFlight: 1, dragOon: 1, medescision: 1 };
const REST_YAW = { soFist: Math.PI - .28, biBye: Math.PI - .32, fightFlight: Math.PI - .35, dragOon: Math.PI - .34, medescision: Math.PI - .34 };
const IDLE_CLIP = { biBye: '01_BiBye_LoadedIdle', fightFlight: 'Posture_01_Grounded_Idle' };

// How each machine is turned for its demonstration: side on to the camera, its nose down the open range (away from the
// shed's own walls), so what it does and who it is done to are both in plain view.
const DEMO_YAW = Math.PI + 0.22;
// where it is watched from: the courtyard side and a little behind the machine's shoulder, over the field wall and the
// tourney gate's posts, which stand between the range and the resting view
// (wide, and so near: the hedge along the courtyard stays behind the camera)
const DEMO_VIEW = Object.freeze({ back: Object.freeze([6.2, 1.9, 1.5]), fov: 58 });
// what each machine aims, by part (every one of them has its nose along its own +Z)
const AIMED = Object.freeze({
  dragOon: { yaw: ['CannonMount_L', 'CannonMount_R'], pitch: ['CannonAssembly_L', 'CannonAssembly_R'] },
  fightFlight: { yaw: ['Crossbow_Yaw_Gimbal'], pitch: ['Crossbow_Pitch_Cradle'] },
  biBye: { yaw: [], pitch: ['Upper_Turret_Mount'] },
});
const _up = new THREE.Vector3(0, 1, 0);
const _across = new THREE.Vector3(1, 0, 0);
const _turn = new THREE.Quaternion();

export class SiegeWorkshopScene {
  constructor(parentScene, { effects, camera } = {}) {
    this.parentScene = parentScene;
    this.root = new THREE.Group();
    this.root.name = 'SiegeWorkshop';
    this.root.position.set(...WORKSHOP_POSITION);
    // The yard terrain is at y=0. Keep the apron and its supported preview
    // above that surface so the two depth buffers never compete.
    this.root.position.y += 0.035;
    this.root.visible = false;
    this.parentScene.add(this.root);

    this.activeMachineId = 'soFist';
    // The turntable is for INSPECTION only: the complete staged tableau
    // (machine, opponents, projectiles, impact cues) rotates rigidly together.
    // Skill-specific translation, pitch and articulated GLB clips stay below it.
    this.inspectionPivot = new THREE.Group();
    this.inspectionPivot.name = 'WorkshopInspectionPivot';
    this.root.add(this.inspectionPivot);
    this.machinePivot = new THREE.Group();
    this.machinePivot.name = 'MachinePivot';
    this.knightBounds = new THREE.Box3();
    this.clock = 0;
    this.inspectionPivot.add(this.machinePivot);

    this.currentYaw = REST_YAW.soFist;
    this.targetYaw = this.currentYaw;
    this.currentPitch = 0;
    this.targetPitch = 0;

    this.cache = new Map();
    this.inFlight = new Map();
    this.loadStates = new Map();
    this.firstFrameRendered = new Set();
    this.knightResolved = false;
    this.mixers = new Map();
    this.flickThumbParts=[];
    this.clips = new Map();
    this.previewLayers = null;
    this.wanted = null;
    this.previewClipWarnings = new Set();
    this.loader = new SteadyGltfLoader(undefined, { waits: [400, 1200, 3000] }); // then the Retry button
    this.performance = new SiegeWorkshopPerformance(this, { effects, camera });

    this.#buildEnvironment();
    this.#initFallbacks();
  }

  setVisible(visible) {
    this.root.visible = Boolean(visible);
    if (!visible) this.stopPreview();
    if (visible) {
      // (a machine chosen while the workshop was hidden got only its stand-in: fetch the real one now)
      if (!this.machinePivot.children.length) this.selectMachine(this.activeMachineId);
      else if (!this.cache.has(this.activeMachineId)) this.loadAuthored(this.activeMachineId);
      if (!this.knight && !this.knightLoading) {
        this.knightLoading = createSpellbladeAsset({kind:'thirdPerson'}).then(instance => {
          this.knightResolved = true;
          if (!instance) return;
          if (this.disposed) { instance.dispose(); return; }
          this.knight = instance;
          this.root.add(instance.root);
          instance.root.rotation.y = -0.45;
          instance.setCloth('crimson');
          instance.setEmblem('grimoirelee');
          instance.root.traverse(node => { if (node.isMesh) node.castShadow = true; });
          this.placeKnight();
          // (and the rivals, so a Skill chosen a moment from now starts at once)
          this.performance.prepare(this.activeMachineId);
        }).catch(error => {
          this.knightResolved = true;
          console.warn('Siege Workshop comparison knight unavailable', error);
        });
      }
    }
  }

  #buildEnvironment() {
    const env = new THREE.Group();
    env.name = 'WorkshopDecor';

    // Materials matching Castleward's stone and timber palette
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5a544c, roughness: 0.88, metalness: 0.1 });
    const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x3d3732, roughness: 0.92 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x513a26, roughness: 0.82 });
    const timberDarkMat = new THREE.MeshStandardMaterial({ color: 0x382618, roughness: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2e3338, roughness: 0.5, metalness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb59b58, roughness: 0.4, metalness: 0.8 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6622 });

    // 1. Ground apron (paved stone flagstones for the workshop)
    // Extended demonstration apron: reverse drives and aerial runs need
    // genuine clearance beyond the small resting machine shelter.
    const apronGeo = new THREE.BoxGeometry(13, 0.15, 18);
    const apron = new THREE.Mesh(apronGeo, stoneMat);
    apron.position.set(0, -0.075, -2.5);
    apron.receiveShadow = true;
    env.add(apron);

    // Flagstone grid accents
    for (let x = -3; x <= 3; x += 2) {
      const lineGeo = new THREE.BoxGeometry(0.04, 0.16, 7.6);
      const line = new THREE.Mesh(lineGeo, stoneDarkMat);
      line.position.set(x, -0.07, 0);
      env.add(line);
    }

    // 2. Back stone wall
    const backWallGeo = new THREE.BoxGeometry(8.4, 4.2, 0.6);
    const backWall = new THREE.Mesh(backWallGeo, stoneMat);
    backWall.position.set(0, 2.1, 4.0);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    env.add(backWall);

    // Left flank stone wall
    const flankWallGeo = new THREE.BoxGeometry(0.6, 3.8, 5.0);
    const flankWall = new THREE.Mesh(flankWallGeo, stoneMat);
    flankWall.position.set(-4.0, 1.9, 1.5);
    flankWall.castShadow = true;
    flankWall.receiveShadow = true;
    env.add(flankWall);

    // 3. Timber workshop shelter: heavy timber posts and lintels
    const postGeo = new THREE.BoxGeometry(0.3, 3.6, 0.3);
    const posts = [
      [-3.6, 1.8, 3.6],
      [3.6, 1.8, 3.6],
    ];
    for (const [px, py, pz] of posts) {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(px, py, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      env.add(post);

      // Iron bracket caps
      const bracketGeo = new THREE.BoxGeometry(0.34, 0.1, 0.34);
      const bracket = new THREE.Mesh(bracketGeo, ironMat);
      bracket.position.set(px, 3.4, pz);
      env.add(bracket);
    }

    // Crossbeams
    const beamBackGeo = new THREE.BoxGeometry(7.5, 0.28, 0.28);
    const beamBack = new THREE.Mesh(beamBackGeo, timberDarkMat);
    beamBack.position.set(0, 3.5, 3.6);
    beamBack.castShadow = true;
    env.add(beamBack);

    // Rafters sloping slightly
    for (let rx = -3; rx <= 3; rx += 1.5) {
      const rafterGeo = new THREE.BoxGeometry(0.18, 0.18, 2.6);
      const rafter = new THREE.Mesh(rafterGeo, timberMat);
      rafter.position.set(rx, 3.65, 2.3);
      rafter.castShadow = true;
      env.add(rafter);
    }

    // 4. Engineering workbench & tools (left side)
    const benchTopGeo = new THREE.BoxGeometry(1.6, 0.12, 0.8);
    const benchTop = new THREE.Mesh(benchTopGeo, timberMat);
    benchTop.position.set(-3.0, 0.85, 2.2);
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    env.add(benchTop);

    const benchLegGeo = new THREE.BoxGeometry(0.12, 0.85, 0.12);
    for (const [lx, lz] of [[-3.6, 1.9], [-2.4, 1.9], [-3.6, 2.5], [-2.4, 2.5]]) {
      const leg = new THREE.Mesh(benchLegGeo, timberDarkMat);
      leg.position.set(lx, 0.425, lz);
      leg.castShadow = true;
      env.add(leg);
    }

    // Brass calipers / drafting instruments on the bench
    const caliperGeo = new THREE.BoxGeometry(0.35, 0.03, 0.15);
    const caliper = new THREE.Mesh(caliperGeo, brassMat);
    caliper.position.set(-3.1, 0.93, 2.2);
    env.add(caliper);

    // 5. Forging anvil & hearth (left-rear)
    const anvilBaseGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.55, 8);
    const anvilBase = new THREE.Mesh(anvilBaseGeo, timberDarkMat);
    anvilBase.position.set(-3.2, 0.275, 0.4);
    anvilBase.castShadow = true;
    env.add(anvilBase);

    const anvilTopGeo = new THREE.BoxGeometry(0.55, 0.22, 0.26);
    const anvilTop = new THREE.Mesh(anvilTopGeo, ironMat);
    anvilTop.position.set(-3.2, 0.65, 0.4);
    anvilTop.castShadow = true;
    env.add(anvilTop);

    // Small forge furnace with embers
    const forgeHearthGeo = new THREE.BoxGeometry(1.1, 0.75, 0.9);
    const forgeHearth = new THREE.Mesh(forgeHearthGeo, stoneDarkMat);
    forgeHearth.position.set(-3.3, 0.375, -1.5);
    forgeHearth.castShadow = true;
    forgeHearth.receiveShadow = true;
    env.add(forgeHearth);

    const embersGeo = new THREE.BoxGeometry(0.65, 0.08, 0.5);
    const embers = new THREE.Mesh(embersGeo, emberMat);
    embers.position.set(-3.3, 0.78, -1.5);
    env.add(embers);

    // Warm forge point light
    const forgeLight = new THREE.PointLight(0xff6622, 1.4, 5.5);
    forgeLight.position.set(-3.3, 1.1, -1.5);
    env.add(forgeLight);

    // 6. Stacked ammunition crates tucked cleanly against the back-left corner
    const crateGeo = new THREE.BoxGeometry(0.68, 0.68, 0.68);
    const crate1 = new THREE.Mesh(crateGeo, timberDarkMat);
    crate1.position.set(2.9, 0.34, 3.2);
    crate1.castShadow = true;
    env.add(crate1);

    const crate2 = new THREE.Mesh(crateGeo, timberDarkMat);
    crate2.position.set(2.1, 0.34, 3.25);
    crate2.castShadow = true;
    env.add(crate2);

    const crate3 = new THREE.Mesh(crateGeo, timberDarkMat);
    crate3.position.set(2.5, 1.02, 3.22);
    crate3.castShadow = true;
    env.add(crate3);

    // Spare carriage wheel leaning against post
    const wheelTireGeo = new THREE.TorusGeometry(0.52, 0.06, 8, 20);
    const wheelHubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.16, 8);
    const spareWheel = new THREE.Group();
    spareWheel.add(new THREE.Mesh(wheelTireGeo, ironMat));
    spareWheel.add(new THREE.Mesh(wheelHubGeo, brassMat));
    spareWheel.rotation.x = .16;
    spareWheel.rotation.y = 0.25;
    spareWheel.position.set(-3.4, 0.57, 3.4);
    spareWheel.castShadow = true;
    env.add(spareWheel);

    // Leaning iron axle
    const axleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.8, 8);
    const axle = new THREE.Mesh(axleGeo, ironMat);
    axle.rotation.z = 0.28;
    axle.position.set(-3.6, 0.85, 2.95);
    axle.castShadow = true;
    env.add(axle);

    // Hanging lantern
    const lanternGeo = new THREE.BoxGeometry(0.2, 0.3, 0.2);
    const lantern = new THREE.Mesh(lanternGeo, brassMat);
    lantern.position.set(-2.8, 3.2, 2.3);
    env.add(lantern);

    const lanternLight = new THREE.PointLight(0xffdd88, 1.1, 6.0);
    lanternLight.position.set(0, 3.0, -3.4);
    env.add(lanternLight);
    const openYardLight = new THREE.DirectionalLight(0xffebd3, 1.05);
    openYardLight.position.set(6, 5, -5);
    env.add(openYardLight, openYardLight.target);

    this.root.add(env);
  }

  #initFallbacks() {
    this.fallbacks = new Map();

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x5a636a, roughness: 0.45, metalness: 0.7 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xaa8c4f, roughness: 0.38, metalness: 0.8 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x30363a, roughness: 0.6, metalness: 0.6 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4e3825, roughness: 0.85 });

    // Fallback 1: SO-FIST-ICATION (Elevating ram carriage with piston & gauntlet)
    const soFistFallback = new THREE.Group();
    soFistFallback.name = 'SoFist_Fallback';
    // Carriage chassis
    const chassisGeo = new THREE.BoxGeometry(1.6, 0.45, 2.6);
    const chassis = new THREE.Mesh(chassisGeo, ironMat);
    chassis.position.set(0, 0.55, 0);
    chassis.castShadow = true;
    soFistFallback.add(chassis);
    // 4 Heavy wheels
    for (const [wx, wz] of [[-0.95, -0.9], [0.95, -0.9], [-0.95, 0.9], [0.95, 0.9]]) {
      const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 16);
      const wheel = new THREE.Mesh(wheelGeo, steelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.42, wz);
      wheel.castShadow = true;
      soFistFallback.add(wheel);
    }
    // Elevating hydraulic arm & cylinder
    const cylinderGeo = new THREE.CylinderGeometry(0.18, 0.2, 1.8, 12);
    const cylinder = new THREE.Mesh(cylinderGeo, brassMat);
    cylinder.rotation.x = Math.PI / 3;
    cylinder.position.set(0, 1.15, -0.2);
    cylinder.castShadow = true;
    soFistFallback.add(cylinder);
    // Piston rod
    const pistonGeo = new THREE.CylinderGeometry(0.12, 0.12, 1.4, 12);
    const piston = new THREE.Mesh(pistonGeo, steelMat);
    piston.rotation.x = Math.PI / 3;
    piston.position.set(0, 1.7, -0.5);
    piston.castShadow = true;
    soFistFallback.add(piston);
    // Heavy Armored Fist
    const fistGeo = new THREE.BoxGeometry(0.65, 0.55, 0.85);
    const fist = new THREE.Mesh(fistGeo, ironMat);
    fist.name = 'Armored_Fist';
    fist.position.set(0, 2.2, -0.8);
    fist.castShadow = true;
    soFistFallback.add(fist);
    // Brass knuckle plates
    const knuckleGeo = new THREE.BoxGeometry(0.68, 0.18, 0.2);
    const knuckles = new THREE.Mesh(knuckleGeo, brassMat);
    knuckles.position.set(0, .15, -.35);
    fist.add(knuckles);

    soFistFallback.userData = { isAuthored: false, machineId: 'soFist', motionBounds: new THREE.Box3().setFromObject(soFistFallback) };
    this.fallbacks.set('soFist', soFistFallback);

    // Fallback 2: BI-BYE-LLISTA (Twin-bolt mobile carriage)
    const biByeFallback = new THREE.Group();
    biByeFallback.name = 'BiBye_Fallback';
    // Carriage
    const biChassisGeo = new THREE.BoxGeometry(1.4, 0.38, 2.8);
    const biChassis = new THREE.Mesh(biChassisGeo, woodMat);
    biChassis.position.set(0, 0.52, 0);
    biChassis.castShadow = true;
    biByeFallback.add(biChassis);
    // 6 carriage wheels
    for (const [wx, wz] of [[-0.85, -0.9], [0.85, -0.9], [-0.85, 0], [0.85, 0], [-0.85, 0.9], [0.85, 0.9]]) {
      const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.18, 16);
      const wheel = new THREE.Mesh(wheelGeo, woodMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.38, wz);
      wheel.castShadow = true;
      biByeFallback.add(wheel);
    }
    // Dual outriggers
    for (const sx of [-1.1, 1.1]) {
      const outriggerGeo = new THREE.BoxGeometry(0.4, 0.15, 1.6);
      const outrigger = new THREE.Mesh(outriggerGeo, ironMat);
      outrigger.position.set(sx, 0.3, 0);
      biByeFallback.add(outrigger);
    }
    // Ballista bow assembly & rail
    const railGeo = new THREE.BoxGeometry(0.3, 0.25, 2.4);
    const rail = new THREE.Mesh(railGeo, steelMat);
    rail.position.set(0, 1.05, -0.2);
    rail.castShadow = true;
    biByeFallback.add(rail);
    // Bow limbs (curved steel)
    const bowGeo = new THREE.BoxGeometry(2.4, 0.12, 0.2);
    const bow = new THREE.Mesh(bowGeo, steelMat);
    bow.position.set(0, 1.08, -1.2);
    bow.castShadow = true;
    biByeFallback.add(bow);
    // Two loaded bolts
    const bolt1Geo = new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8);
    const bolt1 = new THREE.Mesh(bolt1Geo, brassMat);
    bolt1.rotation.x = Math.PI / 2;
    bolt1.position.set(-0.08, 1.15, -0.3);
    biByeFallback.add(bolt1);
    const bolt2 = new THREE.Mesh(bolt1Geo, steelMat);
    bolt2.rotation.x = Math.PI / 2;
    bolt2.position.set(0.08, 1.15, -0.3);
    biByeFallback.add(bolt2);

    biByeFallback.userData = { isAuthored: false, machineId: 'biBye', motionBounds: new THREE.Box3().setFromObject(biByeFallback) };
    this.fallbacks.set('biBye', biByeFallback);

    // Fallback 3: FIGHT-AND-FLIGHT (Wearable harness, repeater, twin-sword rotor)
    const flightFallback = new THREE.Group();
    flightFallback.name = 'Flight_Fallback';
    // Stand/mount
    const standGeo = new THREE.CylinderGeometry(0.08, 0.3, 0.8, 8);
    const stand = new THREE.Mesh(standGeo, ironMat);
    stand.position.set(0, 0.4, 0);
    flightFallback.add(stand);
    // Wearable cockpit harness
    const harnessGeo = new THREE.BoxGeometry(0.65, 0.9, 0.55);
    const harness = new THREE.Mesh(harnessGeo, ironMat);
    harness.position.set(0, 1.1, 0);
    harness.castShadow = true;
    flightFallback.add(harness);
    // Crossbow repeater assembly
    const repeaterGeo = new THREE.BoxGeometry(0.35, 0.25, 1.1);
    const repeater = new THREE.Mesh(repeaterGeo, brassMat);
    repeater.position.set(0.35, 1.05, -0.4);
    repeater.castShadow = true;
    flightFallback.add(repeater);
    // Central rotor mast
    const mastGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.7, 8);
    const mast = new THREE.Mesh(mastGeo, steelMat);
    mast.position.set(0, 1.8, 0);
    flightFallback.add(mast);
    // Twin sword blades as rotor
    const rotorBladeGeo = new THREE.BoxGeometry(2.8, 0.04, 0.18);
    const rotorBlade1 = new THREE.Mesh(rotorBladeGeo, steelMat);
    rotorBlade1.position.set(0, 2.15, 0);
    rotorBlade1.castShadow = true;
    flightFallback.add(rotorBlade1);
    const rotorBlade2 = new THREE.Mesh(rotorBladeGeo, steelMat);
    rotorBlade2.position.set(0, 2.22, 0);
    rotorBlade2.rotation.y = Math.PI / 2;
    rotorBlade2.castShadow = true;
    flightFallback.add(rotorBlade2);

    flightFallback.userData = { isAuthored: false, machineId: 'fightFlight', motionBounds: new THREE.Box3().setFromObject(flightFallback) };
    this.fallbacks.set('fightFlight', flightFallback);
  }

  #ensureDragOonPrototype() {
    if (this.fallbacks.has('dragOon')) return this.fallbacks.get('dragOon');
    const holder = new THREE.Group();
    const renderer = new DragOonRenderer(holder);
    renderer.update(0, {
      x: 0, y: 0, z: 0, heading: 0, health: 2200, maxHealth: 2200,
      fuel: 100, fuelMax: 100, heat: 32, infusions: { tiers: { fire: 1 } },
    }, 0);
    const model = renderer.root;
    model.name = 'Fallback_dragOon';
    model.visible = false;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    model.userData = {
      isAuthored: false,
      experimentalPrototype: true,
      machineId: 'dragOon',
      restingBounds: box,
      motionBounds: box,
    };
    this.fallbacks.set('dragOon', model);
    return model;
  }

  selectMachine(id) {
    if (!WORKSHOP_MACHINES.includes(id)) return;
    if (id === 'dragOon') this.#ensureDragOonPrototype();
    const cached = this.cache.get(id);
    const alreadyReady = cached?.userData?.isAuthored && cached.userData.machineId === id;
    if (this.activeMachineId === id && this.machinePivot.children.length === 1 && this.machinePivot.children[0]?.userData?.machineId === id && (alreadyReady || this.inFlight.has(id) || this.loadStates.get(id) === 'error')) {
      this.#notifyState();
      return;
    }
    this.stopPreview();
    this.performance.clearFire();
    this.activeMachineId = id;
    this.currentYaw = REST_YAW[id];
    this.resetRotation();

    // Clear existing model from pivot
    while (this.machinePivot.children.length > 0) {
      this.machinePivot.remove(this.machinePivot.children[0]);
    }

    // Attach cached authored GLTF if ready; otherwise keep hidden fallback bounds for camera framing
    // while static preview holds the viewport until the first authored frame renders.
    if (alreadyReady) {
      this.machinePivot.add(cached);
      this.loadStates.set(id, 'ready');
      this.machinePivot.visible = true;
    } else {
      const fallback = this.fallbacks.get(id);
      if (fallback?.userData?.machineId === id) {
        fallback.visible = false;
        this.machinePivot.add(fallback);
      }
      this.machinePivot.visible = false;
      this.firstFrameRendered.delete(id);
      if (this.root.visible) {
        this.loadAuthored(id);
      }
    }

    this.machinePivot.position.y = 0;
    this.placeKnight();
    this.#notifyState();
  }

  #knightOffset(rest, id = this.activeMachineId) {
    // Camera views from (+6.2, -2.1) relative to workshop center:
    // viewDir = [-0.947, +0.321], screenLeft = [+0.321, +0.947].
    const viewDir = [-0.947, 0.321];
    const screenLeft = [0.321, 0.947];
    const yaw = REST_YAW[id] ?? 0;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let leftExtent = 1.25;
    if (rest) {
      leftExtent = 0;
      for (const x of [rest.min.x, rest.max.x]) {
        for (const z of [rest.min.z, rest.max.z]) {
          const rx = x * c + z * s;
          const rz = -x * s + z * c;
          leftExtent = Math.max(leftExtent, rx * screenLeft[0] + rz * screenLeft[1]);
        }
      }
    }
    const sideDist = Math.min(3.05, leftExtent + 0.72);
    const depthShift = -0.3;
    return [
      screenLeft[0] * sideDist + viewDir[0] * depthShift,
      screenLeft[1] * sideDist + viewDir[1] * depthShift,
    ];
  }

  /** Beside the machine, for its size (and back there after he has ridden it). */
  placeKnight() {
    if (this.performance.riding) return;
    if (!this.knight) return;
    const child = this.machinePivot.children[0];
    const rest = child?.userData.restingBounds ?? child?.userData.motionBounds;
    const [kx, kz] = this.#knightOffset(rest, this.activeMachineId);
    this.knight.root.position.set(kx, 0, kz);
    this.knight.root.rotation.set(0, -0.45, 0);
    this.knight.root.updateWorldMatrix(true, true);
    // The animator establishes the held sword and cape's world transforms
    // before the first measurement. The bind pose can put them at the origin.
    this.knightBounds.makeEmpty();
  }

  presentationBounds() {
    const points = this.performance.frame();
    if (points) {
      const box = new THREE.Box3().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
      return { min: box.min.toArray(), max: box.max.toArray(), points, ...DEMO_VIEW };
    }
    const restBounds = this.machinePivot.children[0]?.userData.restingBounds ?? this.machinePivot.children[0]?.userData.motionBounds;
    this.machinePivot.updateWorldMatrix(true, false);
    // Yaw invariant filming bounds: inspect a rolling chassis, not a jumping
    // one. Rotating a rectangular box must not repeatedly re-fit the camera.
    const bounds = restBounds ? (() => {
      const xx = Math.max(Math.abs(restBounds.min.x), Math.abs(restBounds.max.x));
      const zz = Math.max(Math.abs(restBounds.min.z), Math.abs(restBounds.max.z));
      const radius = Math.hypot(xx, zz) * 0.74;
      return new THREE.Box3(
        new THREE.Vector3(this.root.position.x - radius, this.root.position.y, this.root.position.z - radius),
        new THREE.Vector3(this.root.position.x + radius, this.root.position.y + restBounds.max.y, this.root.position.z + radius));
    })() : new THREE.Box3().setFromObject(this.machinePivot);
    const [kx, kz] = this.#knightOffset(restBounds, this.activeMachineId);
    bounds.union(new THREE.Box3(
      new THREE.Vector3(this.root.position.x + kx - 0.42, this.root.position.y, this.root.position.z + kz - 0.42),
      new THREE.Vector3(this.root.position.x + kx + 0.42, this.root.position.y + 1.85, this.root.position.z + kz + 0.42),
    ));
    if (bounds.isEmpty()) return null;
    return { min: bounds.min.toArray(), max: bounds.max.toArray() };
  }

  loadAuthored(id) {
    const cached=this.cache.get(id);
    if (cached?.userData?.isAuthored && cached.userData.machineId===id) {
      this.loadStates.set(id, 'ready');
      this.#notifyState();
      return Promise.resolve(cached);
    }
    if(cached)this.cache.delete(id);
    if (this.inFlight.has(id)) return this.inFlight.get(id);

    const assetPath = MACHINE_ASSETS[id];
    if (!assetPath) return Promise.resolve(null);
    this.loadStates.set(id, 'loading');
    this.#notifyState();

    const promise = new Promise((resolve) => {
      this.loader.load(
        appUrl(assetPath),
        async (gltf) => {
          if(id==='soFist'){
            // Do not accept an unrelated or stale model as the ram. The actual
            // authored ram must contain its mechanical fist attachment.
            if(!gltf.scene.getObjectByName('Armored_Fist')){
              this.inFlight.delete(id);
              this.loadStates.set(id, 'error');
              console.error('Siege Workshop: incorrect ram model; keeping static preview');
              this.#notifyState();
              resolve(null);return;
            }
            try{
              const donor=await new Promise((resolveDonor,rejectDonor)=>
                this.loader.load(appUrl(SO_FIST_ARGON_V26),resolveDonor,undefined,rejectDonor));
              graftWorkshopArgonHand(gltf,donor);
              this.argonHandInstalled=true;
            }catch(error){
              this.argonHandInstalled=false;
              console.error('Siege Workshop: Argon v26 hand unavailable; no hand preview',error);
            }
          }
          if(this.disposed){this.inFlight.delete(id);resolve(null);return;}
          const model = gltf.scene;
          model.name = `Authored_${id}`;

          // Configure shadows and PBR properties
          model.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.material) {
                child.material.envMapIntensity = 0.8;
                if (id === 'dragOon' && child.material.name === 'Mat_HeatZone_FurnaceInterior') {
                  child.material.emissive?.setHex(0xff4210);
                  child.material.emissiveIntensity = 0.45;
                }
              }
            }
          });

          if (id === 'medescision') {
            // the same calibration the game gives it (MedescisionRenderer): its atlas was painted for neutral light,
            // and a third of it is marked metal, which renders black without much to reflect
            const calibrated = new Set();
            model.traverse((o) => {
              const m = o.isMesh && o.material;
              if (!m || calibrated.has(m) || /Infusion/.test(m.name ?? '') || !m.isMeshStandardMaterial) return;
              calibrated.add(m); m.color.setRGB(1 / 0.727, 1 / 0.671, 1 / 0.474); m.metalness = Math.min(m.metalness, 0.16);
            });
          }
          model.scale.setScalar(AUTHORED_SCALE[id]);
          const resting = new THREE.Box3().setFromObject(model);
          model.position.y -= resting.min.y;
          model.updateMatrixWorld(true);
          const mixer=new THREE.AnimationMixer(model);
          const clip=gltf.animations.find(candidate=>candidate.name===IDLE_CLIP[id]);
          if(clip){mixer.clipAction(clip).play();mixer.update(0);}
          model.updateMatrixWorld(true);
          const restingPoseBox = new THREE.Box3().setFromObject(model);
          const box = restingPoseBox;
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          model.userData = {
            isAuthored: true, machineId: id, argonHand: id==='soFist'&&Boolean(this.argonHandInstalled),
            experimentalPrototype: false,
            restingBounds: restingPoseBox, motionBounds: box,
            bounds: { size: { x: size.x, y: size.y, z: size.z }, center: center.toArray() },
          };
          this.clips.set(id,gltf.animations);
          if(id==='soFist'){
            this.flickThumbParts=createFlickThumbRestraint(model,gltf.animations);
            this.hellpingThumbParts=createHellpingThumbRestraint(model);
          }
          this.mixers.set(id,mixer);
          if(id==='fightFlight')this.flightEmbers=new FlightEmbers(model,this.root);

          this.cache.set(id, model);
          this.inFlight.delete(id);
          this.loadStates.set(id, 'ready');

          // Swap into pivot ONLY if player is still inspecting this machine
          if (this.activeMachineId === id && model.userData.machineId===id) {
            while (this.machinePivot.children.length > 0) {
              this.machinePivot.remove(this.machinePivot.children[0]);
            }
            this.machinePivot.add(model);
            this.machinePivot.visible = true;
            this.placeKnight();
          }
          this.#notifyState();
          resolve(model);
        },
        undefined,
        (err) => {
          this.inFlight.delete(id);
          this.loadStates.set(id, 'error');
          console.warn(`SiegeWorkshop: GLTF asset load error for ${id}; keeping static preview`, err);
          this.#notifyState();
          resolve(null);
        }
      );
    });

    this.inFlight.set(id, promise);
    return promise;
  }

  retryLoad(id = this.activeMachineId) {
    if (!WORKSHOP_MACHINES.includes(id)) return Promise.resolve(null);
    if (this.inFlight.has(id)) return this.inFlight.get(id);
    this.cache.delete(id);
    this.firstFrameRendered.delete(id);
    this.loadStates.set(id, 'loading');
    this.#notifyState();
    return this.loadAuthored(id);
  }

  markFrameRendered() {
    const id = this.activeMachineId;
    if (!this.root.visible || !this.isDisplayingAuthored(id)) return;
    if (!this.knight && !this.knightResolved) return;
    if (this.firstFrameRendered.has(id)) return;
    this.firstFrameRendered.add(id);
    this.#notifyState();
  }

  #notifyState() {
    this.onStateChange?.(this.getActiveModelStatus());
  }

  whenLoaded(id = this.activeMachineId) {
    if (this.cache.has(id)) return Promise.resolve(this.cache.get(id));
    if (this.inFlight.has(id)) return this.inFlight.get(id);
    return this.loadAuthored(id);
  }

  isDisplayingAuthored(id = this.activeMachineId) {
    const child = this.machinePivot.children[0];
    return Boolean(child?.userData?.isAuthored && child.userData.machineId === id);
  }

  getActiveModelStatus() {
    const child = this.machinePivot.children[0];
    const id = this.activeMachineId;
    const isAuthored = this.isDisplayingAuthored(id);
    const experimentalPrototype = Boolean(child?.userData?.experimentalPrototype);
    const loadState = experimentalPrototype ? 'prototype' : isAuthored ? 'ready' : (this.loadStates.get(id) ?? (this.inFlight.has(id) ? 'loading' : 'idle'));
    return {
      id,
      isAuthored,
      experimentalPrototype,
      loadState,
      firstFrameReady: isAuthored && this.firstFrameRendered.has(id),
      childName: child?.name ?? null,
      bounds: child?.userData?.bounds ?? null,
      scale: child?.scale.x ?? null,
      knight: Boolean(this.knight),
      hasMixer: this.mixers.has(id),
      argonHand: Boolean(child?.userData?.argonHand),
    };
  }

  rotate(deltaYaw) {
    // Inspection changes the viewer's yaw, never ends a running demonstration.
    this.targetYaw+=deltaYaw;
  }

  resetRotation() {
    // Reset the inspection angle without restarting the demonstration.
    this.targetYaw=REST_YAW[this.activeMachineId];
    this.targetPitch=0;
    this.currentPitch=0;
  }

  /**
   * Show what a Skill does. Always answered: chosen before the machine or its rivals are here, it begins as soon as they
   * are. false only for a Skill that is not this machine's.
   */
  playPreview(skill) {
    if (SIEGE_DEMOS[skill]?.machine !== this.activeMachineId) return false;
    this.stopPreview();
    this.wanted = skill;
    if (!this.cache.has(this.activeMachineId)) this.loadAuthored(this.activeMachineId);
    this.performance.prepare(this.activeMachineId);
    this.#beginWanted();
    this.onPreviewChange?.(skill);
    return true;
  }

  #beginWanted() {
    const skill = this.wanted;
    if (!skill) return;
    if (this.loadStates.get(this.activeMachineId) === 'error') {
      this.wanted = null;
      this.onPreviewChange?.(null);
      return;
    }
    if (!this.isDisplayingAuthored() || (!this.knight && !this.knightResolved) || !this.performance.prepare(this.activeMachineId)) return;
    this.wanted = null;
    this.targetYaw = DEMO_YAW;
    this.performance.play(skill);
  }

  stopPreview() {
    const running = this.performance.active || Boolean(this.wanted);
    this.wanted = null;
    this.performance.stop();
    this.#rest();
    this.machinePivot.position.set(0, 0, 0);
    this.machinePivot.rotation.set(0, 0, 0);
    if (running) this.targetYaw = REST_YAW[this.activeMachineId];
    this.onPreviewChange?.(null);
  }

  // back to how it stands: its idle clip if it has one, or the start of the one that shows it at rest
  #rest() {
    this.#restoreAim();
    if (!this.previewLayers) return;
    const id = this.previewLayers.machine, mixer = this.mixers.get(id), clips = this.clips.get(id) ?? [];
    this.previewLayers = null;
    if (!mixer) return;
    mixer.stopAllAction();
    const idle = clips.find((c) => c.name === IDLE_CLIP[id]);
    const pose = idle ?? (id === 'soFist' ? clips.find((c) => c.name === '01_Ram_Strike_Full_Cycle') : null);
    if (!pose) return;
    const action = mixer.clipAction(pose).reset().play();
    if (!idle) {
      mixer.setTime(0);
      action.paused = true;
    }
  }

  // the clips a demonstration wants now, each at its own moment, all laid on the machine together
  #layer(layers) {
    const id = this.activeMachineId, clips = this.clips.get(id), mixer = this.mixers.get(id);
    if (!mixer || !clips?.length) return;
    if (this.previewLayers?.machine !== id) {
      mixer.stopAllAction();
      this.previewLayers = { machine: id, playing: new Map() };
    }
    const { playing } = this.previewLayers, wanted = new Set();
    for (const layer of layers) {
      const clip = clips.find((c) => c.name === layer.name);
      if (!clip) {
        const key = `${id}:${layer.name}`;
        if (!this.previewClipWarnings.has(key)) {
          this.previewClipWarnings.add(key);
          console.warn('Siege Workshop: missing authored animation clip', id, layer.name);
        }
        continue;
      }
      wanted.add(layer.name);
      let action = playing.get(layer.name);
      if (!action) {
        action = mixer.clipAction(clip).reset().setLoop(THREE.LoopRepeat, Infinity).play();
        playing.set(layer.name, action);
      }
      action.paused = false;
      action.time = layer.loop ? ((layer.age % clip.duration) + clip.duration) % clip.duration : Math.max(0, Math.min(clip.duration - 0.001, layer.age));
    }
    for (const [name, action] of playing) if (!wanted.has(name)) { action.stop(); playing.delete(name); }
    mixer.update(0);
    if (id === 'soFist') {
      const flick = layers.find((layer) => layer.name.startsWith('23_'));
      if (flick) restrainFlickThumb(this.flickThumbParts, flick.age);
      else if (layers.some((layer) => /HELLping/.test(layer.name))) restrainHellpingThumb(this.hellpingThumbParts);
    }
  }

  // what it aims, turned over the clips as a match turns it: each part is put back before the next frame's clips
  #restoreAim() {
    for (const [node, rest] of this.aimed ?? []) node.quaternion.copy(rest);
    if (this.dropped) this.dropped.node.position.y = this.dropped.y;
    this.dropped = null;
    this.aimed = null;
  }

  #aim(aim) {
    const parts = AIMED[this.activeMachineId];
    if (!aim || !parts) return;
    const model = this.machinePivot.children[0];
    this.aimed = new Map();
    // BI-BYE-LLISTA's whole upper works going round, the great bow lowered to strike (BiByeLlistaRenderer.mjs)
    if (aim.turn !== undefined) {
      for (const [name, axis, angle, drop] of [['Traverse_Mount', _up, aim.turn, 0], ['Elevation_Cradle', _across, 0.435 * aim.lower, 0.22 * aim.lower]]) {
        const node = model.getObjectByName(name);
        if (!node) continue;
        this.aimed.set(node, node.quaternion.clone());
        node.quaternion.multiply(_turn.setFromAxisAngle(axis, angle));
        if (drop) { this.dropped = { node, y: node.position.y }; node.position.y -= drop; }
      }
      return;
    }
    for (const [names, axis, angle] of [[parts.yaw, _up, aim.yaw], [parts.pitch, _across, -aim.pitch]]) for (const name of names) {
      const node = model.getObjectByName(name);
      if (!node) continue;
      if (!this.aimed.has(node)) this.aimed.set(node, node.quaternion.clone());
      node.quaternion.multiply(_turn.setFromAxisAngle(axis, angle));
    }
  }

  update(dt, reducedMotion = false) {
    this.#beginWanted();
    // Inspect on the wheels: there is no root pitch or artificial floor lift.
    const weight = reducedMotion ? 1 : 1 - Math.exp(-dt * (this.performance.active ? 6 : 10));
    this.currentYaw += (this.targetYaw - this.currentYaw) * weight;
    this.currentPitch = 0;
    this.inspectionPivot.rotation.y = this.currentYaw;
    if (!reducedMotion) this.clock += dt;
    this.#restoreAim();
    const wasActive = this.performance.active;
    const pose = this.performance.pose(dt, reducedMotion);
    this.machinePivot.visible = this.isDisplayingAuthored(this.activeMachineId);
    if (pose) {
      this.machinePivot.position.set(pose.x, pose.y, pose.z);
      this.machinePivot.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
      this.#layer(pose.clips);
      this.#aim(pose.aim);
      this.performance.act(dt, reducedMotion);
      this.flightEmbers?.update(dt, this.activeMachineId === 'fightFlight' && this.machinePivot.visible);
      return;
    }
    if (wasActive) this.stopPreview();
    this.performance.settle(dt);
    this.flightEmbers?.update(dt, false);
    if (!reducedMotion) this.mixers.get(this.activeMachineId)?.update(dt);
    if (this.knight) {
      this.knight.animator.apply({ clip: 'Idle', loop: true, time: this.clock }, reducedMotion ? 0 : dt);
      if (this.knightBounds.isEmpty()) {
        this.root.updateMatrixWorld(true);
        this.knightBounds.setFromObject(this.knight.root, true);
      }
    }
  }

  dispose() {
    this.disposed = true;
    this.performance?.dispose();
    this.flightEmbers?.dispose();
    this.knight?.dispose();
    this.root.removeFromParent();
    for (const mixer of this.mixers.values()) mixer.stopAllAction();
    for (const model of this.cache.values()) {
      model.traverse((child) => {
        if (child.isMesh) {
          child.geometry?.dispose?.();
          if (Array.isArray(child.material)) child.material.forEach((m) => m?.dispose?.());
          else child.material?.dispose?.();
        }
      });
    }
    this.cache.clear();
    this.inFlight.clear();
    this.mixers.clear();
    this.clips.clear();
  }
}
