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
  // Subtle weathered plank grain & edge vignette
  ctx.fillStyle = 'rgba(70, 50, 32, 0.08)';
  for (let y = 16; y < height; y += 22) ctx.fillRect(0, y, width, 3);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, width - 10, height - 10);
  // Small iron tack dots in the four corners
  ctx.fillStyle = '#332b24';
  for (const [cx, cy] of [[18, 18], [width - 18, 18], [18, height - 18], [width - 18, height - 18]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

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

// A taut rope segment connecting point a to point b (a slender 4-sided faceted chord).
function addGuyRope(builder, a, b, radius, color) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  // Pick a perpendicular axis
  const rx = Math.abs(uy) < 0.9 ? 0 : 1, ry = Math.abs(uy) < 0.9 ? 1 : 0, rz = 0;
  let sx = uy * rz - uz * ry, sy = uz * rx - ux * rz, sz = ux * ry - uy * rx;
  const sl = Math.hypot(sx, sy, sz) || 1;
  sx /= sl; sy /= sl; sz /= sl;
  const tx = uy * sz - uz * sy, ty = uz * sx - ux * sz, tz = ux * sy - uy * sx;
  const ring = (p) => [
    [p[0] + sx * radius, p[1] + sy * radius, p[2] + sz * radius],
    [p[0] + tx * radius, p[1] + ty * radius, p[2] + tz * radius],
    [p[0] - sx * radius, p[1] - sy * radius, p[2] - sz * radius],
    [p[0] - tx * radius, p[1] - ty * radius, p[2] - tz * radius],
  ];
  const ra = ring(a), rb = ring(b);
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    builder.quad(ra[i], rb[i], rb[k], ra[k], color);
  }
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
  const metalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.45,
    metalness: 0.72,
  });
  const interiorMat = new THREE.MeshBasicMaterial({
    color: 0x090807,
    side: THREE.DoubleSide,
  });
  disposables.push(canvasMat, woodMat, metalMat, interiorMat);

  const rand = seededRandom(7731);
  const beigeMain = 0xd6c7a3;
  const beigePanel = 0xc9b994;
  const beigeShade = 0xbbae89;
  const beigeTrim = 0x988765;
  const hemDark = 0x7c6f53;
  const ropeColor = 0x6f5b40;

  for (const tent of tents) {
    const tGroup = new THREE.Group();
    tGroup.name = `standby-tent-${tent.id}`;
    tGroup.position.set(tent.x, tent.y ?? 0, tent.z);
    // Tent local +Z is outward doorway direction; movement yaw=0 faces -Z, so rotate by facing + PI.
    tGroup.rotation.y = (tent.facing ?? 0) + Math.PI;

    const canvas = new FacetBuilder();
    const wood = new FacetBuilder();
    const metal = new FacetBuilder();
    const dark = new FacetBuilder();

    // Segmented canvas roof slopes (stitched panel rhythm catches late-afternoon sun naturally)
    const panels = 3;
    for (let i = 0; i < panels; i++) {
      const z0 = -hd + (d.depth * i) / panels;
      const z1 = -hd + (d.depth * (i + 1)) / panels;
      const leftTone = i % 2 === 0 ? beigeMain : beigePanel;
      const rightTone = i % 2 === 0 ? beigeShade : shadeColor(beigePanel, 0.93);
      canvas.quad([-hw, eave, z1], [-hw, eave, z0], [0, peak, z0], [0, peak, z1], leftTone);
      canvas.quad([hw, eave, z0], [hw, eave, z1], [0, peak, z1], [0, peak, z0], rightTone);
      // Lower vertical canvas skirts with dark reinforced ground hem strip
      canvas.quad([-hw, 0.16, z1], [-hw, 0.16, z0], [-hw, eave, z0], [-hw, eave, z1], shadeColor(rightTone, 0.95));
      canvas.quad([-hw, 0, z1], [-hw, 0, z0], [-hw, 0.16, z0], [-hw, 0.16, z1], hemDark);
      canvas.quad([hw, 0.16, z0], [hw, 0.16, z1], [hw, eave, z1], [hw, eave, z0], shadeColor(rightTone, 0.89));
      canvas.quad([hw, 0, z0], [hw, 0, z1], [hw, 0.16, z1], [hw, 0.16, z0], hemDark);
    }

    // Overhanging canvas eaves extending cleanly proud of the sidewalls & gable ends
    const ov = 0.16;
    const ovZ = 0.14;
    const slopeDrop = (peak - eave) * (ov / hw);
    canvas.quad([-hw - ov, eave - slopeDrop, hd + ovZ], [-hw - ov, eave - slopeDrop, -hd - ovZ], [-hw, eave, -hd - ovZ], [-hw, eave, hd + ovZ], beigeTrim);
    canvas.quad([hw + ov, eave - slopeDrop, -hd - ovZ], [hw + ov, eave - slopeDrop, hd + ovZ], [hw, eave, hd + ovZ], [hw, eave, -hd - ovZ], shadeColor(beigeTrim, 0.9));
    // Drip valance edge along both eaves
    canvas.quad([-hw - ov, eave - slopeDrop - 0.1, hd + ovZ], [-hw - ov, eave - slopeDrop - 0.1, -hd - ovZ], [-hw - ov, eave - slopeDrop, -hd - ovZ], [-hw - ov, eave - slopeDrop, hd + ovZ], hemDark);
    canvas.quad([hw + ov, eave - slopeDrop - 0.1, -hd - ovZ], [hw + ov, eave - slopeDrop - 0.1, hd + ovZ], [hw + ov, eave - slopeDrop, hd + ovZ], [hw + ov, eave - slopeDrop, -hd - ovZ], hemDark);

    // Rear closed gable wall (with matching dark ground hem)
    canvas.quad([-hw, 0.16, -hd], [hw, 0.16, -hd], [hw, eave, -hd], [-hw, eave, -hd], shadeColor(beigeMain, 0.85));
    canvas.quad([-hw, 0, -hd], [hw, 0, -hd], [hw, 0.16, -hd], [-hw, 0.16, -hd], hemDark);
    canvas.tri([-hw, eave, -hd], [hw, eave, -hd], [0, peak, -hd], shadeColor(beigeMain, 0.88));

    // Front gable wall STRICTLY coplanar & non-overlapping in z = +hd (prevents z-fighting!).
    canvas.quad([-hw, 0, hd], [-dw, 0, hd], [-dw, eave, hd], [-hw, eave, hd], beigeMain);
    canvas.quad([dw, 0, hd], [hw, 0, hd], [hw, eave, hd], [dw, eave, hd], beigeShade);
    const jamb = eave + (peak - eave) * (hw - dw) / hw;
    canvas.tri([-hw, eave, hd], [-dw, eave, hd], [-dw, jamb, hd], beigeMain);
    canvas.tri([dw, eave, hd], [hw, eave, hd], [dw, jamb, hd], beigeShade);
    const over = dw * (peak - dh) / (peak - eave);
    canvas.tri([-over, dh, hd], [over, dh, hd], [0, peak, hd], beigeTrim);
    canvas.tri([-dw, eave, hd], [0, peak, hd], [-dw, dh, hd], beigeTrim);
    canvas.tri([dw, eave, hd], [dw, dh, hd], [0, peak, hd], beigeTrim);

    // Tied-back gathered canvas entrance flaps (proud of z = +hd so zero overlap with front gable!)
    const fz = hd + 0.055;
    for (const side of [-1, 1]) {
      const inner = side * (dw - 0.06);
      const outer = side * (dw + 0.24);
      const pinch = side * (dw + 0.06);
      canvas.tri([inner, dh - 0.05, fz], [outer, dh - 0.1, fz], [pinch, 1.05, fz + 0.04], shadeColor(beigeTrim, side < 0 ? 1.02 : 0.94));
      canvas.tri([pinch, 1.05, fz + 0.04], [outer, 0.04, fz], [side * (dw - 0.02), 0.04, fz + 0.02], shadeColor(beigePanel, side < 0 ? 0.98 : 0.9));
      // Rope tie-back strap cinched around each gathered flap
      wood.block({ cx: side * (dw + 0.08), cy: 1.01, cz: fz + 0.04, sx: 0.22, sy: 0.065, sz: 0.08, chamfer: 0.015, jitter: 0, color: ropeColor, rand });
    }

    // Matte pitch-dark interior pocket concealing the control swap (shaped strictly inside the A-frame!).
    const inZ = hd - 0.12;
    const inHw = hw - 0.08;
    const inEave = eave - 0.04;
    const inPeak = peak - 0.1;
    dark.quad([-inHw, 0.02, -hd + 0.08], [inHw, 0.02, -hd + 0.08], [inHw, inEave, -hd + 0.08], [-inHw, inEave, -hd + 0.08], 0x090807);
    dark.tri([-inHw, inEave, -hd + 0.08], [inHw, inEave, -hd + 0.08], [0, inPeak, -hd + 0.08], 0x090807);
    dark.quad([-inHw, 0.02, inZ], [-inHw, 0.02, -hd + 0.08], [-inHw, inEave, -hd + 0.08], [-inHw, inEave, inZ], 0x090807);
    dark.quad([inHw, 0.02, -hd + 0.08], [inHw, 0.02, inZ], [inHw, inEave, inZ], [inHw, inEave, -hd + 0.08], 0x090807);
    dark.quad([-inHw, inEave, inZ], [-inHw, inEave, -hd + 0.08], [0, inPeak, -hd + 0.08], [0, inPeak, inZ], 0x090807);
    dark.quad([inHw, inEave, -hd + 0.08], [inHw, inEave, inZ], [0, inPeak, inZ], [0, inPeak, -hd + 0.08], 0x090807);
    dark.quad([-inHw, 0.03, hd - 0.08], [inHw, 0.03, hd - 0.08], [inHw, 0.03, -hd + 0.08], [-inHw, 0.03, -hd + 0.08], 0x060504);
    dark.quad([-inHw, 0.02, 0.15], [inHw, 0.02, 0.15], [inHw, inEave, 0.15], [-inHw, inEave, 0.15], 0x060504);
    dark.tri([-inHw, inEave, 0.15], [inHw, inEave, 0.15], [0, inPeak, 0.15], 0x060504);

    // Timber doorway posts, rear king-post, ridge pole, threshold duckboard slats & iron finials
    const signage = standbyTentSignage(tent);
    const postTop = signage.header ? dh + 0.92 : dh + 0.16;
    for (const px of [-dw - 0.06, dw + 0.06]) {
      wood.prism({ cx: px, cy: 0, cz: hd + 0.05, radiusBottom: 0.075, radiusTop: 0.062, height: postTop, sides: 6, color: P.timberDark, rand });
      metal.prism({ cx: px, cy: postTop, cz: hd + 0.05, radiusBottom: 0.072, radiusTop: 0.02, height: 0.12, sides: 6, color: P.iron, rand });
      // Ground base plinth block grounding each jamb post
      wood.block({ cx: px, cy: 0, cz: hd + 0.05, sx: 0.18, sy: 0.1, sz: 0.18, chamfer: 0.015, jitter: 0, color: P.timber, rand });
    }
    wood.prism({ cx: 0, cy: 0, cz: -hd - 0.04, radiusBottom: 0.08, radiusTop: 0.06, height: peak + 0.18, sides: 6, color: P.timberDark, rand });
    metal.prism({ cx: 0, cy: peak + 0.18, cz: -hd - 0.04, radiusBottom: 0.07, radiusTop: 0.02, height: 0.12, sides: 6, color: P.iron, rand });
    // Projecting ridge beam with front & rear end caps
    wood.block({ cx: 0, cy: peak - 0.04, cz: 0, sx: 0.13, sy: 0.13, sz: d.depth + 0.42, chamfer: 0.02, jitter: 0, color: P.timber, rand });
    // Doorway lintel beam + iron corner straps
    wood.block({ cx: 0, cy: dh, cz: hd + 0.05, sx: d.doorWidth + 0.28, sy: 0.13, sz: 0.13, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
    for (const sx of [-dw - 0.04, dw + 0.04]) {
      metal.block({ cx: sx, cy: dh - 0.02, cz: hd + 0.12, sx: 0.14, sy: 0.18, sz: 0.03, chamfer: 0, jitter: 0, color: P.iron, rand });
    }
    // Timber duckboard entrance mat right across the threshold (flat, walkable, non-solid)
    for (let s = 0; s < 3; s++) {
      wood.block({ cx: 0, cy: 0, cz: hd + 0.08 + s * 0.16, sx: d.doorWidth - 0.08, sy: 0.026, sz: 0.12, chamfer: 0.008, jitter: 0, color: shadeColor(P.timber, 0.95 + (s % 2) * 0.1), rand });
    }

    // Staked guy ropes along both sides & rear gable (gives an authentic pitched-camp silhouette!)
    const stakeOut = 0.72;
    for (const side of [-1, 1]) {
      for (const zOff of [-hd + 0.25, 0, hd - 0.25]) {
        const eavePt = [side * (hw + ov - 0.02), eave - slopeDrop - 0.02, zOff];
        const pegPt = [side * (hw + stakeOut), 0.18, zOff];
        addGuyRope(wood, eavePt, pegPt, 0.014, ropeColor);
        wood.block({ cx: side * (hw + stakeOut + 0.03), cy: 0, cz: zOff, sx: 0.07, sy: 0.24, sz: 0.07, rotY: 0.3, chamfer: 0.01, jitter: 0, color: P.timberDark, rand });
      }
    }
    for (const rx of [-0.95, 0.95]) {
      const eavePt = [rx, eave + (peak - eave) * (1 - Math.abs(rx) / hw) * 0.85, -hd - 0.02];
      const pegPt = [rx * 1.15, 0.18, -hd - 0.72];
      addGuyRope(wood, eavePt, pegPt, 0.014, ropeColor);
      wood.block({ cx: pegPt[0], cy: 0, cz: pegPt[2], sx: 0.07, sy: 0.24, sz: 0.07, chamfer: 0.01, jitter: 0, color: P.timberDark, rand });
    }

    // Framed wooden backing rail & iron brackets anchoring the STANDBY, SPELLBLADE header placard
    if (signage.header) {
      const hy = dh + 0.62;
      wood.block({ cx: 0, cy: hy - 0.25, cz: hd + 0.06, sx: 2.48, sy: 0.5, sz: 0.065, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
      for (const bx of [-0.82, 0.82]) {
        metal.block({ cx: bx, cy: hy - 0.26, cz: hd + 0.095, sx: 0.08, sy: 0.52, sz: 0.03, chamfer: 0, jitter: 0, color: P.iron, rand });
      }
    }

    const cMesh = facetMesh(canvas, canvasMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-canvas` });
    const wMesh = facetMesh(wood, woodMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-frame` });
    const mMesh = facetMesh(metal, metalMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-hardware` });
    const dMesh = facetMesh(dark, interiorMat, { castShadow: false, receiveShadow: false, name: `${tent.id}-interior` });
    disposables.push(cMesh.geometry, wMesh.geometry, mMesh.geometry, dMesh.geometry);
    tGroup.add(cMesh, wMesh, mMesh, dMesh);

    // Weathered painted signage boards (lit naturally by the scene sun & sky, strictly canonical wording!)
    if (signage.header) {
      const tex = createPlacardTexture(signage.header, { width: 640, height: 112, fontSize: 44 });
      if (tex) {
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
        const geo = new THREE.PlaneGeometry(2.35, 0.42);
        const sign = new THREE.Mesh(geo, mat);
        sign.name = `${tent.id}-header-sign`;
        sign.position.set(0, dh + 0.62, hd + 0.115);
        tGroup.add(sign);
        disposables.push(tex, mat, geo);
      }
    }
    if (signage.door) {
      const tex = createPlacardTexture(signage.door, { width: 320, height: 88, fontSize: 44, bg: '#e3d5b2' });
      if (tex) {
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
        const geo = new THREE.PlaneGeometry(1.05, 0.28);
        const sign = new THREE.Mesh(geo, mat);
        sign.name = `${tent.id}-door-sign`;
        sign.position.set(0, dh + 0.08, hd + 0.14);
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
