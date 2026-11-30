// Exhaust-ray surface contact solver, terrain-material scorch styles, and
// continuous trail interpolation for Flight Like Hell and Rite of Ascension.
import * as THREE from 'three';
import { segmentAabbHit, surfaceHeightAt } from '../../shared/src/collision.mjs';
import { groundContactAt } from './groundContact.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const SCORCH_MATERIAL_STYLES = Object.freeze({
  grass: Object.freeze({
    ember: 0xff621a,
    char: 0x16140c,
    brightness: 0.72,
    widthScale: 1.06,
    stretch: 1.45,
    life: 5.2,
  }),
  earth: Object.freeze({
    ember: 0xff5a14,
    char: 0x15110d,
    brightness: 0.76,
    widthScale: 1.0,
    stretch: 1.4,
    life: 5.4,
  }),
  stone: Object.freeze({
    ember: 0xff7a26,
    char: 0x121317,
    brightness: 0.68,
    widthScale: 0.92,
    stretch: 1.32,
    life: 4.8,
  }),
  timber: Object.freeze({
    ember: 0xff6b1c,
    char: 0x130b06,
    brightness: 0.80,
    widthScale: 0.98,
    stretch: 1.38,
    life: 5.8,
  }),
});

let cachedScorchTrailTex = null;

export function createScorchTrailTexture() {
  if (cachedScorchTrailTex) return cachedScorchTrailTex;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;

  const cx = 64;
  const cy = 64;
  // Soft irregular multi-lobe soot/ash body with translucent core (<= 0.62 alpha)
  // so Castleward stone and High Grounds timber grain remain visible underneath.
  g.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.21;
    const rad = 24 + (i % 5) * 4.5;
    const dist = 10 + (i % 4) * 5.2;
    const px = cx + Math.cos(a) * dist * 0.78;
    const py = cy + Math.sin(a) * dist * 1.12;
    const grad = g.createRadialGradient(px, py, 2, px, py, rad);
    grad.addColorStop(0, 'rgba(210, 195, 185, 0.44)');
    grad.addColorStop(0.55, 'rgba(130, 120, 112, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(px, py, rad, 0, Math.PI * 2);
    g.fill();
  }
  const core = g.createRadialGradient(cx, cy, 3, cx, cy, 48);
  core.addColorStop(0, 'rgba(255, 245, 232, 0.62)');
  core.addColorStop(0.45, 'rgba(205, 190, 178, 0.34)');
  core.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = core;
  g.beginPath();
  g.ellipse(cx, cy, 42, 54, 0, 0, Math.PI * 2);
  g.fill();

  // Longitudinal exhaust streaks & heat-crackle veins
  g.lineWidth = 1.8;
  g.strokeStyle = 'rgba(255, 230, 200, 0.42)';
  for (let i = 0; i < 10; i++) {
    const sx = cx + ((i - 4.5) * 4.2);
    const sy0 = cy - 28 + (i % 3) * 6;
    const sy1 = cy + 28 - (i % 2) * 8;
    g.beginPath();
    g.moveTo(sx, sy0);
    g.quadraticCurveTo(sx + ((i % 2 ? 1 : -1) * 4.5), cy, sx + ((i % 3) - 1) * 2.5, sy1);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedScorchTrailTex = tex;
  return tex;
}

function estimateFloorNormal(x, y, z, world) {
  const eps = 0.25;
  const hx0 = surfaceHeightAt(x - eps, z, y + 0.5, world);
  const hx1 = surfaceHeightAt(x + eps, z, y + 0.5, world);
  const hz0 = surfaceHeightAt(x, z - eps, y + 0.5, world);
  const hz1 = surfaceHeightAt(x, z + eps, y + 0.5, world);
  const dhx = (hx0 !== null && hx1 !== null && Math.abs(hx1 - hx0) < 0.45) ? (hx1 - hx0) / (2 * eps) : 0;
  const dhz = (hz0 !== null && hz1 !== null && Math.abs(hz1 - hz0) < 0.45) ? (hz1 - hz0) / (2 * eps) : 0;
  const len = Math.hypot(-dhx, 1, -dhz) || 1;
  return { x: -dhx / len, y: 1 / len, z: -dhz / len };
}

/**
 * Casts an active exhaust ray against solid obstacles first (so roofs, bridges,
 * and walls block hidden floors beneath), then resolves floor/ramp crossing height
 * and terrain surface material.
 */
export function sampleExhaustSurfaceContact(origin, dir, maxDist, world) {
  if (!origin || !dir || !(maxDist > 0.1)) return null;
  const len = Math.hypot(dir.x ?? 0, dir.y ?? 0, dir.z ?? 0);
  if (len < 1e-4) return null;
  const dx = dir.x / len;
  const dy = dir.y / len;
  const dz = dir.z / len;
  const end = [origin.x + dx * maxDist, origin.y + dy * maxDist, origin.z + dz * maxDist];
  const start = [origin.x, origin.y, origin.z];

  let bestSolidHit = null;
  let bestSolid = null;
  for (const solid of world?.solids ?? []) {
    const hit = segmentAabbHit(start, end, solid);
    if (hit && (!bestSolidHit || hit.t < bestSolidHit.t)) {
      bestSolidHit = hit;
      bestSolid = solid;
    }
  }

  const maxFloorDist = bestSolidHit ? bestSolidHit.t * maxDist : maxDist;
  const steps = 8;
  let prevDist = 0;
  for (let i = 1; i <= steps; i++) {
    const tDist = (i / steps) * maxFloorDist;
    const px = origin.x + dx * tDist;
    const py = origin.y + dy * tDist;
    const pz = origin.z + dz * tDist;
    const prevY = origin.y + dy * prevDist;
    const sh = world ? surfaceHeightAt(px, pz, Math.max(prevY, py) + 0.45, world) : 0;
    if (sh !== null && py <= sh + 0.04) {
      let lo = prevDist;
      let hi = tDist;
      for (let k = 0; k < 4; k++) {
        const mid = (lo + hi) * 0.5;
        const mx = origin.x + dx * mid;
        const my = origin.y + dy * mid;
        const mz = origin.z + dz * mid;
        const msh = world ? surfaceHeightAt(mx, mz, Math.max(origin.y, my) + 0.45, world) : 0;
        if (msh !== null && my <= msh + 0.02) hi = mid;
        else lo = mid;
      }
      const hx = origin.x + dx * hi;
      const mz = origin.z + dz * hi;
      const hy = world ? (surfaceHeightAt(hx, mz, Math.max(origin.y, origin.y + dy * hi) + 0.45, world) ?? 0) : 0;
      const normal = world ? estimateFloorNormal(hx, hy, mz, world) : { x: 0, y: 1, z: 0 };
      const material = world ? (groundContactAt(world, hx, mz, hy) ?? 'earth') : 'earth';
      return {
        point: { x: hx, y: hy, z: mz },
        normal,
        dist: hi,
        material,
        kind: 'floor',
      };
    }
    prevDist = tDist;
  }

  if (bestSolidHit) {
    let [nx, ny, nz] = bestSolidHit.normal ?? [0, 1, 0];
    // Guarantee normal faces back toward nozzle origin
    if (nx * dx + ny * dy + nz * dz > 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const nLen = Math.hypot(nx, ny, nz) || 1;
    const pt = bestSolidHit.point;
    return {
      point: { x: pt[0], y: pt[1], z: pt[2] },
      normal: { x: nx / nLen, y: ny / nLen, z: nz / nLen },
      dist: bestSolidHit.t * maxDist,
      material: 'stone',
      kind: ny / nLen > 0.65 ? 'roof' : 'wall',
    };
  }

  return null;
}

/**
 * Generates smoothly spaced intermediate scorch stamps between successive contact samples,
 * aligning orientation to travel direction while snapping gently to sloped ramps.
 */
export function interpolateScorchPoints(prevContact, nextContact, world, { spacing = 0.46, maxSteps = 8 } = {}) {
  if (!nextContact) return [];
  if (!prevContact) {
    return [{
      ...nextContact,
      yaw: Math.random() * Math.PI * 2,
      fresh: true,
    }];
  }
  const dx = nextContact.point.x - prevContact.point.x;
  const dy = nextContact.point.y - prevContact.point.y;
  const dz = nextContact.point.z - prevContact.point.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 7.5 || Math.abs(dy) > 2.4) {
    // Crossing across discontinuity (ledge/gap): start clean rather than smearing across chasm!
    return [{
      ...nextContact,
      yaw: Math.random() * Math.PI * 2,
      fresh: true,
    }];
  }
  if (dist < 0.24) return [];

  const steps = clamp(Math.ceil(dist / spacing), 1, maxSteps);
  const travelAngle = Math.atan2(dx, dz);
  const stamps = [];
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const sx = prevContact.point.x + dx * f;
    const sz = prevContact.point.z + dz * f;
    let sy = prevContact.point.y + dy * f;
    let normal = nextContact.normal;
    if (nextContact.kind === 'floor' && world) {
      const sh = surfaceHeightAt(sx, sz, sy + 0.55, world);
      if (sh !== null && Math.abs(sh - sy) < 0.7) {
        sy = sh;
        normal = estimateFloorNormal(sx, sy, sz, world);
      }
    }
    stamps.push({
      point: { x: sx, y: sy, z: sz },
      normal,
      material: nextContact.material ?? 'earth',
      kind: nextContact.kind ?? 'floor',
      yaw: travelAngle + (Math.random() - 0.5) * 0.22,
      fresh: true,
    });
  }
  return stamps;
}
