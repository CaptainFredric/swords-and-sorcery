import * as THREE from 'three';
import { STANDBY_TENT_DIMENSIONS, standbyTentRoofAt, standbyTentSignage } from '../../../shared/sim/standbyTents.mjs';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, seededRandom, shadeColor } from './facetKit.mjs';

// Modest, mundane beige wedge-shaped military tent renderer for the Standby / Travel Tent gag.
// Entry tent signage: "STANDBY, SPELLBLADE" + "ENTER".
// Exit tent signage: "EXIT" only (never "STANDOUT, SPELLBLADE").

// Painted boards. The words are fitted to the board (a phone without Georgia falls back to a wider serif, which ran
// into the border), drawn large, and kept sharp at a slant.
function createPlacardTexture(text, { width, height, bg }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  // Subtle weathered plank grain
  ctx.fillStyle = 'rgba(70, 50, 32, 0.1)';
  for (let y = height * 0.18; y < height; y += height * 0.21) ctx.fillRect(0, y, width, height * 0.024);
  const edge = height * 0.075;
  ctx.strokeStyle = '#473628';
  ctx.lineWidth = edge;
  ctx.strokeRect(edge / 2, edge / 2, width - edge, height - edge);

  ctx.fillStyle = '#1e1712';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const face = (size) => `bold ${size}px Georgia, "Times New Roman", serif`;
  const room = width - edge * 5;
  let size = height * 0.72;
  ctx.font = face(size);
  const wide = ctx.measureText(text).width;
  if (wide > room) ctx.font = face(size *= room / wide);
  ctx.fillText(text, width / 2, height / 2 + size * 0.05);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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
  const eave = d.eave;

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
    vertexColors: true,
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
  const tieColor = 0x9a8560;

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

    // Canvas roof in stitched panels, carried a little past both gables, with a drip valance along the eaves
    const panels = 4;
    const ov = 0.16;
    const ovZ = 0.16;
    const slopeDrop = (peak - eave) * (ov / hw);
    const roofEnd = hd + ovZ;
    for (let i = 0; i < panels; i++) {
      const z0 = -roofEnd + (roofEnd * 2 * i) / panels;
      const z1 = -roofEnd + (roofEnd * 2 * (i + 1)) / panels;
      const leftTone = i % 2 === 0 ? beigeMain : beigePanel;
      const rightTone = i % 2 === 0 ? beigeShade : shadeColor(beigePanel, 0.93);
      const lip = eave - slopeDrop;
      canvas.quad([-hw, eave, z1], [0, peak, z1], [0, peak, z0], [-hw, eave, z0], leftTone);
      canvas.quad([hw, eave, z0], [0, peak, z0], [0, peak, z1], [hw, eave, z1], rightTone);
      canvas.quad([-hw - ov, lip, z1], [-hw, eave, z1], [-hw, eave, z0], [-hw - ov, lip, z0], beigeTrim);
      canvas.quad([hw + ov, lip, z0], [hw, eave, z0], [hw, eave, z1], [hw + ov, lip, z1], shadeColor(beigeTrim, 0.9));
      canvas.quad([-hw - ov, lip - 0.1, z1], [-hw - ov, lip, z1], [-hw - ov, lip, z0], [-hw - ov, lip - 0.1, z0], hemDark);
      canvas.quad([hw + ov, lip - 0.1, z0], [hw + ov, lip, z0], [hw + ov, lip, z1], [hw + ov, lip - 0.1, z1], hemDark);
    }
    // Upright side walls in the same rhythm, over a dark reinforced ground hem
    for (let i = 0; i < panels; i++) {
      const z0 = -hd + (d.depth * i) / panels;
      const z1 = -hd + (d.depth * (i + 1)) / panels;
      const tone = i % 2 === 0 ? beigeShade : shadeColor(beigePanel, 0.93);
      canvas.quad([-hw, 0.16, z1], [-hw, eave, z1], [-hw, eave, z0], [-hw, 0.16, z0], shadeColor(tone, 0.95));
      canvas.quad([-hw, 0, z1], [-hw, 0.16, z1], [-hw, 0.16, z0], [-hw, 0, z0], hemDark);
      canvas.quad([hw, 0.16, z0], [hw, eave, z0], [hw, eave, z1], [hw, 0.16, z1], shadeColor(tone, 0.89));
      canvas.quad([hw, 0, z0], [hw, 0.16, z0], [hw, 0.16, z1], [hw, 0, z1], hemDark);
    }

    // Rear closed gable wall (with matching dark ground hem)
    canvas.quad([hw, 0.16, -hd], [-hw, 0.16, -hd], [-hw, eave, -hd], [hw, eave, -hd], shadeColor(beigeMain, 0.85));
    canvas.quad([hw, 0, -hd], [-hw, 0, -hd], [-hw, 0.16, -hd], [hw, 0.16, -hd], hemDark);
    canvas.tri([hw, eave, -hd], [-hw, eave, -hd], [0, peak, -hd], shadeColor(beigeMain, 0.88));

    // Front gable wall, every piece beside the next in the one plane z = +hd (none over another: that flickers). The
    // doorway is a clear rectangle under the roof line: no canvas crosses it at any height a Spellblade walks at.
    const jamb = standbyTentRoofAt(dw);
    canvas.quad([-hw, 0, hd], [-dw, 0, hd], [-dw, eave, hd], [-hw, eave, hd], beigeMain);
    canvas.quad([dw, 0, hd], [hw, 0, hd], [hw, eave, hd], [dw, eave, hd], beigeShade);
    canvas.tri([-hw, eave, hd], [-dw, eave, hd], [-dw, jamb, hd], beigeMain);
    canvas.tri([dw, eave, hd], [hw, eave, hd], [dw, jamb, hd], beigeShade);
    canvas.quad([-dw, dh, hd], [dw, dh, hd], [dw, jamb, hd], [-dw, jamb, hd], beigeTrim);
    canvas.tri([-dw, jamb, hd], [dw, jamb, hd], [0, peak, hd], beigePanel);

    // The door flaps, tied back outside the posts: each a fold of canvas gathered at the waist by a rope and let fall
    for (const side of [-1, 1]) {
      const at = (x, y, z) => [side * x, y, hd + z];
      const inner = dw + 0.2;
      const outer = dw + 0.5;
      const top = (x) => standbyTentRoofAt(x) - 0.1;
      const fold = (a, b, c, e, tone) => (side > 0 ? canvas.quad(a, b, c, e, tone) : canvas.quad(b, a, e, c, tone));
      const waist = 1.02;
      const mid = (inner + outer) / 2 - 0.05;
      const light = shadeColor(beigePanel, side < 0 ? 1.04 : 0.96);
      const shade = shadeColor(beigeTrim, side < 0 ? 1.06 : 0.98);
      fold(at(mid - 0.05, waist, 0.13), at(mid + 0.08, waist, 0.02), at(outer, top(outer), 0.02), at(mid, top(mid), 0.1), light);
      fold(at(mid - 0.12, waist, 0.02), at(mid - 0.05, waist, 0.13), at(mid, top(mid), 0.1), at(inner, top(inner), 0.02), shade);
      fold(at(mid, 0.03, 0.15), at(outer - 0.04, 0.03, 0.02), at(mid + 0.08, waist, 0.02), at(mid - 0.05, waist, 0.13), light);
      fold(at(inner - 0.02, 0.03, 0.02), at(mid, 0.03, 0.15), at(mid - 0.05, waist, 0.13), at(mid - 0.12, waist, 0.02), shade);
      wood.block({ cx: side * (mid - 0.02), cy: waist - 0.035, cz: hd + 0.075, sx: 0.17, sy: 0.07, sz: 0.15, chamfer: 0.02, jitter: 0, color: tieColor, rand, bottom: true });
    }

    // The interior: canvas in shadow just inside the doorway, falling away to black. The black is a hanging dark at
    // z = d.darkness in the entry tent; whoever walks through it is gone from outside view, and only then does the swap
    // happen.
    const skin = 0.05;
    const inHw = hw - skin;
    const roofIn = (x) => standbyTentRoofAt(x) - skin * 1.4;
    const inFront = hd - 0.02;
    const ring = [[-inHw, 0.03], [-inHw, roofIn(inHw)], [0, roofIn(0)], [inHw, roofIn(inHw)], [inHw, 0.03]];
    const depths = [inFront, hd - 0.3, hd - 0.62, d.darkness];
    const gloom = [0x3b3326, 0x1f1b14, 0x100e0b, 0x060504];
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i];
        const [bx, by] = ring[(i + 1) % ring.length];
        const a0 = [ax, ay, depths[k]]; const b0 = [bx, by, depths[k]];
        const a1 = [ax, ay, depths[k + 1]]; const b1 = [bx, by, depths[k + 1]];
        dark.triBlend(a0, b0, b1, gloom[k], gloom[k], gloom[k + 1]);
        dark.triBlend(a0, b1, a1, gloom[k], gloom[k + 1], gloom[k + 1]);
      }
    }
    const black = gloom[3];
    const back = -hd + 0.06;
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      dark.quad([ax, ay, d.darkness], [bx, by, d.darkness], [bx, by, back], [ax, ay, back], black);
    }
    // (the exit has no hanging dark: nobody vanishes there, and a third-person camera follows its Spellblade out from
    // inside, where it would see nothing but black; unless it is `hung` all the same, to be looked at from in front)
    for (const z of tent.role === 'exit' && !tent.hung ? [back] : [d.darkness, back]) {
      dark.quad([-inHw, 0.03, z], [inHw, 0.03, z], [inHw, roofIn(inHw), z], [-inHw, roofIn(inHw), z], black);
      dark.tri([-inHw, roofIn(inHw), z], [inHw, roofIn(inHw), z], [0, roofIn(0), z], black);
    }

    // Timber doorway posts just outside the opening, rear king-post, ridge pole, lintel, threshold slats & iron finials
    const signage = standbyTentSignage(tent);
    const board = { y: peak + 0.13, w: 2.5, h: 0.46 }; // the entry's header rests across the ridge pole's end
    const px = dw + 0.1;
    const postTop = signage.header ? board.y + board.h + 0.05 : jamb + 0.2;
    for (const side of [-1, 1]) {
      wood.prism({ cx: side * px, cy: 0, cz: hd + 0.09, radiusBottom: 0.08, radiusTop: 0.066, height: postTop, sides: 6, color: P.timberDark, rand });
      metal.prism({ cx: side * px, cy: postTop, cz: hd + 0.09, radiusBottom: 0.076, radiusTop: 0.02, height: 0.12, sides: 6, color: P.iron, rand });
      wood.block({ cx: side * (px + 0.02), cy: 0, cz: hd + 0.09, sx: 0.2, sy: 0.1, sz: 0.2, chamfer: 0.015, jitter: 0, color: P.timber, rand });
      metal.block({ cx: side * px, cy: dh - 0.03, cz: hd + 0.175, sx: 0.15, sy: 0.17, sz: 0.03, chamfer: 0, jitter: 0, color: P.iron, rand, bottom: true });
    }
    wood.prism({ cx: 0, cy: 0, cz: -hd - 0.08, radiusBottom: 0.08, radiusTop: 0.06, height: peak + 0.14, sides: 6, color: P.timberDark, rand });
    metal.prism({ cx: 0, cy: peak + 0.14, cz: -hd - 0.08, radiusBottom: 0.07, radiusTop: 0.02, height: 0.12, sides: 6, color: P.iron, rand });
    wood.block({ cx: 0, cy: peak - 0.03, cz: 0, sx: 0.13, sy: 0.13, sz: d.depth + 0.5, chamfer: 0.02, jitter: 0, color: P.timber, rand, bottom: true });
    wood.block({ cx: 0, cy: dh, cz: hd + 0.09, sx: d.doorWidth + 0.44, sy: 0.12, sz: 0.13, chamfer: 0.02, jitter: 0, color: P.timberDark, rand, bottom: true });
    for (let s = 0; s < 3; s++) {
      wood.block({ cx: 0, cy: 0, cz: hd + 0.06 + s * 0.17, sx: d.doorWidth - 0.08, sy: 0.026, sz: 0.13, chamfer: 0.008, jitter: 0, color: shadeColor(P.timber, 0.95 + (s % 2) * 0.1), rand });
    }

    // Staked guy ropes along both sides and off the rear corners
    const stakeOut = 0.48;
    const eaveY = eave - slopeDrop;
    const stake = (x, z, out) => {
      wood.block({ cx: x, cy: 0, cz: z, sx: 0.07, sy: 0.24, sz: 0.07, rotY: out, chamfer: 0.01, jitter: 0, color: P.timberDark, rand });
    };
    for (const side of [-1, 1]) {
      for (const z of [-hd + 0.25, 0, hd - 0.25]) {
        addGuyRope(wood, [side * (hw + ov), eaveY - 0.02, z], [side * (hw + stakeOut), 0.18, z], 0.014, ropeColor);
        stake(side * (hw + stakeOut + 0.03), z, 0.3);
      }
      addGuyRope(wood, [side * 0.8, standbyTentRoofAt(0.8), -roofEnd], [side * 0.95, 0.18, -hd - 0.75], 0.014, ropeColor);
      stake(side * 0.95, -hd - 0.78, 0);
    }

    // Painted boards on their own timber backing, facing out only: the back of a board is a board
    const sign = (text, name, { y, w, h, z, bg, frame }) => {
      wood.block({ cx: 0, cy: y - frame, cz: hd + z, sx: w + frame * 2, sy: h + frame * 2, sz: 0.05, chamfer: 0, jitter: 0, color: P.timberDark, rand, bottom: true });
      const pixels = 384;
      const tex = createPlacardTexture(text, { width: Math.round(pixels * w), height: Math.round(pixels * h), bg });
      if (!tex) return;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0 });
      const geo = new THREE.PlaneGeometry(w, h);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `${tent.id}-${name}`;
      mesh.position.set(0, y + h / 2, hd + z + 0.032);
      tGroup.add(mesh);
      disposables.push(tex, mat, geo);
    };
    if (signage.header) {
      sign(signage.header, 'header-sign', { ...board, z: 0.19, bg: '#d6c6a2', frame: 0.04 });
    }
    if (signage.door) sign(signage.door, 'door-sign', { y: dh + 0.02, w: 0.92, h: 0.27, z: 0.185, bg: '#e3d5b2', frame: 0.02 });

    const cMesh = facetMesh(canvas, canvasMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-canvas` });
    const wMesh = facetMesh(wood, woodMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-frame` });
    const mMesh = facetMesh(metal, metalMat, { castShadow: true, receiveShadow: true, name: `${tent.id}-hardware` });
    const dMesh = facetMesh(dark, interiorMat, { castShadow: false, receiveShadow: false, name: `${tent.id}-interior` });
    disposables.push(cMesh.geometry, wMesh.geometry, mMesh.geometry, dMesh.geometry);
    tGroup.add(cMesh, wMesh, mMesh, dMesh);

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
