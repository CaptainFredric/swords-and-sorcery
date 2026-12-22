// Blade-following procedural wind-shear trail for Whirl Like the Wind (1P and 3P).
// Samples the live HeroSword socket (base guard & tip) across revolutions, preserving
// the authored spin direction and mechanics cleanly while fading/terminating on stop.
import * as THREE from 'three';
import { VORTEX_BLADES } from './vortexBlade.mjs';

const MAX_SAMPLES = 54;
const DEFAULT_FADE_SEC = 0.34;
const FLARE_SEC = 0.22;
const FLARE_COLOR = new THREE.Color(0xfff0c8);
const TIP_COLOR = new THREE.Color(0xf2ffff);
const BASE_COLOR = new THREE.Color(0x52e0c8);
const WAKE_COLOR = new THREE.Color(0x16686e);

let cachedWhirlTex = null;

function whirlRibbonTexture() {
  if (cachedWhirlTex) return cachedWhirlTex;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 16;
  const g = canvas.getContext('2d');
  if (!g) return null;
  // U runs across blade span: u=0 is hilt/base (feathered soft), u=1 is sharp tip edge (crisp bright)
  const grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  grad.addColorStop(0.24, 'rgba(255,255,255,0.38)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.94, 'rgba(255,255,255,1.0)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.30)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedWhirlTex = tex;
  return tex;
}

export function createWhirlBlade(
  instance,
  // (strength: how firmly it is drawn, of the wind's own; line: { foot, tip } in the grip's own frame, where the blade is drawn, if not simply along its aim)
  { blade = VORTEX_BLADES.thirdPerson, trailParent = null, fadeSeconds = DEFAULT_FADE_SEC, line = null, strength = 1 } = {},
) {
  const socket = instance?.sockets?.sword ?? instance?.root?.getObjectByName?.('HeroSword') ?? null;
  const parent = trailParent ?? instance?.root ?? null;
  const aim = blade?.aim ?? [0, 1, 0];
  const length = blade?.length ?? 0.94;
  const baseLocal = new THREE.Vector3(aim[0] * 0.10, aim[1] * 0.10, aim[2] * 0.10);
  const tipLocal = new THREE.Vector3(aim[0] * length, aim[1] * length, aim[2] * length);

  if (line) { baseLocal.copy(line.foot); tipLocal.copy(line.tip); }

  const positions = new Float32Array(MAX_SAMPLES * 2 * 3);
  const colors = new Float32Array(MAX_SAMPLES * 2 * 4);
  const uvs = new Float32Array(MAX_SAMPLES * 2 * 2);
  const indices = [];
  for (let i = 0; i < MAX_SAMPLES - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  for (let i = 0; i < MAX_SAMPLES; i++) {
    uvs[i * 4] = 0;
    uvs[i * 4 + 1] = 0.5;
    uvs[i * 4 + 2] = 1;
    uvs[i * 4 + 3] = 0.5;
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('color', colAttr);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);

  const tex = whirlRibbonTexture();
  const material = new THREE.MeshBasicMaterial({
    map: tex,
    vertexColors: true,
    transparent: true,
    opacity: 0.86 * strength,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'WhirlWindTrail';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 14;
  parent?.add?.(mesh);

  const samples = [];
  const tmpBase = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();
  const tmpMidBase = new THREE.Vector3();
  const tmpMidTip = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const pivotEstimate = new THREE.Vector3();

  const tipLight = TIP_COLOR.clone(), baseLight = BASE_COLOR.clone(), wakeLight = WAKE_COLOR.clone();
  let lastTime = null;
  let wasActive = false;
  // a blow turned aside by the blade: the whole ribbon lights, and dies back
  let lit = 0;

  const sampleBladeEndPoints = (outBase, outTip) => {
    if (!socket || !parent) return false;
    outBase.copy(baseLocal);
    outTip.copy(tipLocal);
    socket.localToWorld(outBase);
    socket.localToWorld(outTip);
    parent.worldToLocal(outBase);
    parent.worldToLocal(outTip);
    return Number.isFinite(outTip.x) && Number.isFinite(outBase.x);
  };

  const pushSample = (bx, by, bz, tx, ty, tz, age = 0) => {
    samples.push({ bx, by, bz, tx, ty, tz, age });
    if (samples.length > MAX_SAMPLES) samples.shift();
  };

  const reset = () => {
    samples.length = 0;
    wasActive = false;
    lastTime = null;
    lit = 0;
    geometry.setDrawRange(0, 0);
    mesh.visible = false;
  };

  const set = (active, timeSec = 0, { dt = null, interrupted = false } = {}) => {
    const stepDt = dt != null
      ? Math.max(0.001, Math.min(0.08, dt))
      : (lastTime != null ? Math.max(0.001, Math.min(0.08, timeSec - lastTime)) : 1 / 60);
    lastTime = timeSec;
    lit = Math.max(0, lit - stepDt / FLARE_SEC);
    material.opacity = (0.86 + 0.14 * lit) * strength;

    if (interrupted && samples.length > 0) {
      // Rapidly dissolve interrupted trail cleanly without ghost ribbons hanging mid-air
      for (const s of samples) s.age += stepDt * 3.4;
    } else {
      const decayMult = active ? 1.0 : 1.45;
      for (const s of samples) s.age += stepDt * decayMult;
    }

    while (samples.length > 0 && samples[0].age >= fadeSeconds) {
      samples.shift();
    }

    if (active && !interrupted) {
      if (!wasActive) {
        samples.length = 0;
        wasActive = true;
      }
      if (sampleBladeEndPoints(tmpBase, tmpTip)) {
        const prev = samples[samples.length - 1];
        if (prev) {
          const tipDx = tmpTip.x - prev.tx;
          const tipDy = tmpTip.y - prev.ty;
          const tipDz = tmpTip.z - prev.tz;
          const tipMove = Math.hypot(tipDx, tipDy, tipDz);
          // Insert smooth arc-bridged midpoint when spinning swiftly (> 0.24 m per frame)
          if (tipMove > 0.24 && tipMove < length * 1.9) {
            tmpMidBase.set((prev.bx + tmpBase.x) * 0.5, (prev.by + tmpBase.y) * 0.5, (prev.bz + tmpBase.z) * 0.5);
            pivotEstimate.copy(tmpMidBase);
            tmpMidTip.set((prev.tx + tmpTip.x) * 0.5, (prev.ty + tmpTip.y) * 0.5, (prev.tz + tmpTip.z) * 0.5);
            const curRadius = tmpTip.distanceTo(tmpBase);
            tmpMidTip.sub(pivotEstimate);
            if (tmpMidTip.lengthSq() > 1e-4 && curRadius > 0.1) {
              tmpMidTip.normalize().multiplyScalar(curRadius).add(pivotEstimate);
            } else {
              tmpMidTip.set((prev.tx + tmpTip.x) * 0.5, (prev.ty + tmpTip.y) * 0.5, (prev.tz + tmpTip.z) * 0.5);
            }
            pushSample(tmpMidBase.x, tmpMidBase.y, tmpMidBase.z, tmpMidTip.x, tmpMidTip.y, tmpMidTip.z, prev.age * 0.5);
          } else if (tipMove >= length * 1.9 && tmpBase.distanceToSquared(tmpMidBase.set(prev.bx, prev.by, prev.bz)) > 1) {
            // A view change or respawn can relocate the hand between frames.
            samples.length = 0;
          }
        }
        pushSample(tmpBase.x, tmpBase.y, tmpBase.z, tmpTip.x, tmpTip.y, tmpTip.z);
      }
    } else {
      wasActive = false;
    }

    if (samples.length < 2) {
      geometry.setDrawRange(0, 0);
      mesh.visible = false;
      return;
    }

    mesh.visible = true;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const pi = i * 6;
      positions[pi] = s.bx;
      positions[pi + 1] = s.by;
      positions[pi + 2] = s.bz;
      positions[pi + 3] = s.tx;
      positions[pi + 4] = s.ty;
      positions[pi + 5] = s.tz;

      const life = Math.max(0, 1 - s.age / fadeSeconds);
      const ci = i * 8;
      const tailTaper = Math.pow(life, 1.2);
      // Hilt/base vertex gets cool teal wake; tip vertex gets crisp celadon-white leading edge
      tmpColor.copy(baseLight).lerp(wakeLight, 1 - life);
      colors[ci] = tmpColor.r;
      colors[ci + 1] = tmpColor.g;
      colors[ci + 2] = tmpColor.b;
      colors[ci + 3] = tailTaper * (0.52 + 0.4 * lit);

      tmpColor.copy(tipLight).lerp(baseLight, (1 - life) * 0.55 * (1 - lit)).lerp(FLARE_COLOR, lit * 0.8);
      colors[ci + 4] = tmpColor.r;
      colors[ci + 5] = tmpColor.g;
      colors[ci + 6] = tmpColor.b;
      colors[ci + 7] = tailTaper + (1 - tailTaper) * 0.7 * lit;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    geometry.setDrawRange(0, (samples.length - 1) * 6);
  };

  const dispose = () => {
    parent?.remove?.(mesh);
    geometry.dispose();
    material.dispose();
  };

  return {
    mesh,
    set,
    flare() { lit = 1; },
    /** Another light than the wind's (Spells & Chivalry's ribbons): { tip, base, wake } colours. */
    tint({ tip, base, wake }) { material.toneMapped = false; tipLight.setHex(tip); baseLight.setHex(base); wakeLight.setHex(wake); },
    reset,
    dispose,
    get segmentCount() {
      return Math.max(0, samples.length - 1);
    },
  };
}
