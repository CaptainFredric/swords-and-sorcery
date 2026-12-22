import * as THREE from 'three';
import { STANDBY_TENT_DIMENSIONS, standbyTentSignage } from '../../../shared/sim/standbyTents.mjs';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, seededRandom, shadeColor } from './facetKit.mjs';

// Modest, mundane beige wedge-shaped military tent renderer for the Standby / Travel Tent gag.
// Entry tent signage: "STANDBY, SPELLBLADE" + "ENTER".
// Exit tent signage: "EXIT" only (never "STANDOUT, SPELLBLADE").

function createPlacardTexture(text, { width = 512, height = 112, bg = '#d6c6a2', border = '#473628', fg = '#1e1712', fontSize = 44 } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, width - 10, height - 10);

  ctx.fillStyle = fg;
  ctx.font = `bold ${fontSize}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Build a group containing all Standby / Travel Tents defined on a world. Returns { group, dispose() }. */
export function buildStandbyTents(tents = []) {
  const group = new THREE.Group();
  group.name = 'standby-travel-tents';
  if (!tents.length) return { group, dispose() {} };

  const disposables = [];
  const d = STANDBY_TENT_DIMENSIONS;
  const hw = d.width * 0.5;
  const hd = d.depth * 0.5;
  const dw = d.doorWidth * 0.5;
  const dh = d.doorHeight;
  const peak = d.height;
  const eave = 1.25;

  const canvasMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.9,
    metalness: 0.0,
  });
  const interiorMat = new THREE.MeshBasicMaterial({
    color: 0x090807,
    side: THREE.DoubleSide,
  });
  disposables.push(canvasMat, woodMat, interiorMat);

  const rand = seededRandom(7731);
  const beigeMain = 0xd2c3a0;
  const beigeShade = 0xbdae8b;
  const beigeTrim = 0x9b8c6a;

  for (const tent of tents) {
    const tGroup = new THREE.Group();
    tGroup.name = `standby-tent-${tent.id}`;
    tGroup.position.set(tent.x, tent.y ?? 0, tent.z);
    // Tent local +Z is outward doorway direction; movement yaw=0 faces -Z, so rotate by facing + PI.
    tGroup.rotation.y = (tent.facing ?? 0) + Math.PI;

    const canvas = new FacetBuilder();
    const wood = new FacetBuilder();
    const dark = new FacetBuilder();

    // Wedge roof slopes (A-frame from eave up to ridge peak) + short vertical canvas skirts
    canvas.quad([-hw, eave, hd], [-hw, eave, -hd], [0, peak, -hd], [0, peak, hd], beigeMain);
    canvas.quad([hw, eave, -hd], [hw, eave, hd], [0, peak, hd], [0, peak, -hd], beigeShade);
    canvas.quad([-hw, 0, hd], [-hw, 0, -hd], [-hw, eave, -hd], [-hw, eave, hd], shadeColor(beigeShade, 0.94));
    canvas.quad([hw, 0, -hd], [hw, 0, hd], [hw, eave, hd], [hw, eave, -hd], shadeColor(beigeShade, 0.88));

    // Rear closed gable wall
    canvas.quad([-hw, 0, -hd], [hw, 0, -hd], [hw, eave, -hd], [-hw, eave, -hd], shadeColor(beigeMain, 0.85));
    canvas.tri([-hw, eave, -hd], [hw, eave, -hd], [0, peak, -hd], shadeColor(beigeMain, 0.88));

    // Front gable wall with genuine open doorway [-dw..dw, 0..dh]
    canvas.quad([-hw, 0, hd], [-dw, 0, hd], [-dw, eave, hd], [-hw, eave, hd], beigeMain);
    canvas.quad([dw, 0, hd], [hw, 0, hd], [hw, eave, hd], [dw, eave, hd], beigeShade);
    // Above the eave each piece ends where the next begins: they share one plane, and where two of them lay over each
    // other their shades flickered through one another as the knight walked past.
    const jamb = eave + (peak - eave) * (hw - dw) / hw;        // the roof's slope where the doorway begins
    canvas.tri([-hw, eave, hd], [-dw, eave, hd], [-dw, jamb, hd], beigeMain);
    canvas.tri([dw, eave, hd], [hw, eave, hd], [dw, jamb, hd], beigeShade);
    // Slight draped canvas lip framing top of doorway, and the piece over the door between its two sides
    const over = dw * (peak - dh) / (peak - eave);
    canvas.tri([-over, dh, hd], [over, dh, hd], [0, peak, hd], beigeTrim);
    canvas.tri([-dw, eave, hd], [0, peak, hd], [-dw, dh, hd], beigeTrim);
    canvas.tri([dw, eave, hd], [dw, dh, hd], [0, peak, hd], beigeTrim);

    // Matte pitch-dark interior pocket concealing the control swap!
    const inZ = hd - 0.12;
    dark.quad([-hw + 0.08, 0.02, -hd + 0.08], [hw - 0.08, 0.02, -hd + 0.08], [hw - 0.08, eave, -hd + 0.08], [-hw + 0.08, eave, -hd + 0.08], 0x090807);
    dark.quad([-hw + 0.08, 0.02, inZ], [-hw + 0.08, 0.02, -hd + 0.08], [-hw + 0.08, eave, -hd + 0.08], [-hw + 0.08, eave, inZ], 0x090807);
    dark.quad([hw - 0.08, 0.02, -hd + 0.08], [hw - 0.08, 0.02, inZ], [hw - 0.08, eave, inZ], [hw - 0.08, eave, -hd + 0.08], 0x090807);
    dark.quad([-hw + 0.08, eave, inZ], [-hw + 0.08, eave, -hd + 0.08], [0, peak - 0.08, -hd + 0.08], [0, peak - 0.08, inZ], 0x090807);
    dark.quad([hw - 0.08, eave, -hd + 0.08], [hw - 0.08, eave, inZ], [0, peak - 0.08, inZ], [0, peak - 0.08, -hd + 0.08], 0x090807);
    // Dark floor mat sealing the interior shadow completely right up to the doorway threshold
    dark.quad([-hw + 0.08, 0.03, hd - 0.08], [hw - 0.08, 0.03, hd - 0.08], [hw - 0.08, 0.03, -hd + 0.08], [-hw + 0.08, 0.03, -hd + 0.08], 0x060504);
    // Dark vertical interior threshold curtain slightly recessed inside doorway
    dark.quad([-hw + 0.08, 0.02, 0.15], [hw - 0.08, 0.02, 0.15], [hw - 0.08, peak - 0.08, 0.15], [-hw + 0.08, peak - 0.08, 0.15], 0x060504);

    // Timber doorway posts, ridge pole, corner stakes
    const signage = standbyTentSignage(tent);
    const postTop = signage.header ? dh + 0.9 : dh + 0.1;
    wood.prism({ cx: -dw - 0.05, cy: 0, cz: hd + 0.04, radiusBottom: 0.07, radiusTop: 0.06, height: postTop, sides: 6, color: P.timberDark, rand });
    wood.prism({ cx: dw + 0.05, cy: 0, cz: hd + 0.04, radiusBottom: 0.07, radiusTop: 0.06, height: postTop, sides: 6, color: P.timberDark, rand });
    wood.prism({ cx: 0, cy: 0, cz: -hd - 0.02, radiusBottom: 0.08, radiusTop: 0.06, height: peak + 0.12, sides: 6, color: P.timberDark, rand });
    wood.block({ cx: 0, cy: peak - 0.05, cz: 0, sx: 0.12, sy: 0.12, sz: d.depth + 0.22, chamfer: 0.02, jitter: 0, color: P.timber, rand });
    wood.block({ cx: 0, cy: dh, cz: hd + 0.04, sx: d.doorWidth + 0.24, sy: 0.12, sz: 0.12, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
    if (signage.header) {
      // Wooden backing rail centered cleanly behind the STANDBY, SPELLBLADE placard.
      wood.block({ cx: 0, cy: dh + 0.62, cz: hd + 0.06, sx: 2.42, sy: 0.48, sz: 0.06, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
    }

    const cMesh = facetMesh(canvas, canvasMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-canvas` });
    const wMesh = facetMesh(wood, woodMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-frame` });
    const dMesh = facetMesh(dark, interiorMat, { castShadow: false, receiveShadow: false, name: `${tent.id}-interior` });
    disposables.push(cMesh.geometry, wMesh.geometry, dMesh.geometry);
    tGroup.add(cMesh, wMesh, dMesh);

    // Painted signage boards (strictly obeys canonical wording!)
    if (signage.header) {
      const tex = createPlacardTexture(signage.header, { width: 640, height: 112, fontSize: 44 });
      if (tex) {
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        const geo = new THREE.PlaneGeometry(2.35, 0.42);
        const sign = new THREE.Mesh(geo, mat);
        sign.name = `${tent.id}-header-sign`;
        sign.position.set(0, dh + 0.62, hd + 0.1);
        tGroup.add(sign);
        disposables.push(tex, mat, geo);
      }
    }
    if (signage.door) {
      const tex = createPlacardTexture(signage.door, { width: 320, height: 88, fontSize: 44, bg: '#e3d5b2' });
      if (tex) {
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        const geo = new THREE.PlaneGeometry(1.05, 0.28);
        const sign = new THREE.Mesh(geo, mat);
        sign.name = `${tent.id}-door-sign`;
        sign.position.set(0, dh + 0.08, hd + 0.12);
        tGroup.add(sign);
        disposables.push(tex, mat, geo);
      }
    }

    group.add(tGroup);
  }

  return {
    group,
    dispose() {
      group.removeFromParent();
      for (const item of disposables) item?.dispose?.();
    },
  };
}
