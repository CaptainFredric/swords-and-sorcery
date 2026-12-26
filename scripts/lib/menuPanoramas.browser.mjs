// The front door's button scenes, built from the game's own kit and knights and photographed as long low strips
// (scripts/render-menu-panoramas.mjs runs this in a page of the game and writes what it returns).
// Everything is laid out in metres on one scale: 21.2 m across, x = 0 in the middle, the ground at y = 0.
import * as THREE from 'three';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, kitMaterials, seededRandom, shadeColor } from '/client/worlds/kit/facetKit.mjs';
import { banner, brazier, createBatch, hedgerow, masonry, palisade, sconce, tree } from '/client/worlds/kit/kitPieces.mjs';
import { barrel, crate, pennant, strawBales, weaponRack } from '/client/worlds/kit/kitProps.mjs';
import { skyDome } from '/client/worlds/kit/backdrop.mjs';
import { cloudBank, mountainRange } from '/client/worlds/kit/horizon.mjs';
import { createSpellbladeAsset } from '/client/game/SpellbladeAssets.mjs';
import { resolveSpellbladeAnimationPlan } from '/client/game/spellbladeAnimationPlan.mjs';

export const STRIP = { wide: 21.2, w: 972, h: 168 };
const TALL = STRIP.wide * STRIP.h / STRIP.w, EYE = 34, SUPER = 3;

let renderer = null;
function shoot(scene, camera, w, h) {
  renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(w * SUPER, h * SUPER, false); renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.render(scene, camera);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, 0, w, h);
  return out;
}
const png = (canvas) => canvas.toDataURL('image/png').split(',')[1];

// a camera whose picture is exactly `wide` × `tall` metres where z = 0, its bottom edge at `foot`
function eye({ x = 0, wide = STRIP.wide, tall = TALL, foot = -0.28, lift = 0.7, far = EYE } = {}) {
  const camera = new THREE.PerspectiveCamera(2 * Math.atan(tall / 2 / far) * 180 / Math.PI, wide / tall, 1, 900);
  const y = foot + tall / 2;
  camera.position.set(x, y + lift, far);
  // (looks level, its picture slid down instead, so walls stay upright)
  camera.setViewOffset(wide * 100, tall * 100, 0, lift * 100, wide * 100, tall * 100);
  camera.updateMatrixWorld();
  return camera;
}

function stage({ hemi = [0xe8dcc2, 0x6d5c46, 1.7], sun = [0xffd6a0, 3.1, [-12, 14, 16]] } = {}) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(...hemi));
  const light = new THREE.DirectionalLight(sun[0], sun[1]);
  light.position.set(...sun[2]); light.castShadow = true;
  light.shadow.mapSize.set(4096, 2048);
  Object.assign(light.shadow.camera, { left: -13, right: 13, top: 8, bottom: -8, near: 1, far: 60 });
  light.shadow.bias = -0.0006; light.shadow.normalBias = 0.02;
  scene.add(light, light.target);
  return scene;
}
function lay(scene, batch, materials = kitMaterials()) {
  materials.metal.metalness = 0.3; // (no room round it to mirror)
  for (const [name, builder] of Object.entries(batch)) if (builder?.triangleCount) scene.add(facetMesh(builder, materials[name] ?? materials.stone));
}
function ground(batch, rand, colours, { from = -8, to = 5, step = 0.7 } = {}) {
  for (let x = -14; x < 14; x += step) for (let z = from; z < to; z += step) {
    const c = shadeColor(colours[Math.floor(rand() * colours.length)], 0.92 + rand() * 0.14);
    batch.ground.quad([x, 0, z + step], [x + step, 0, z + step], [x + step, 0, z], [x, 0, z], c);
  }
}
function blade(batch, rand, x, z, h, colour) {
  batch.foliage.tri([x - 0.035, 0, z], [x + 0.035, 0, z], [x + (rand() - 0.5) * 0.14, h, z], colour);
}
function grasses(batch, rand, n, z0, z1) {
  for (let i = 0; i < n; i += 1) blade(batch, rand, -11 + rand() * 22, z0 + rand() * (z1 - z0), 0.12 + rand() * 0.2, shadeColor([P.grass, P.grassLight, P.grassDark][i % 3], 0.9 + rand() * 0.3));
}
// flames that hold still: a hot heart, a cooler tongue, a glow about them
function flame(scene, [x, y, z], size = 1) {
  const cone = (r, h, colour, dz) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r * size, h * size, 7), new THREE.MeshBasicMaterial({ color: colour })); m.position.set(x, y + h * size / 2, z + dz); scene.add(m); };
  cone(0.12, 0.46, 0xff8a2a, 0); cone(0.075, 0.3, 0xffd36a, 0.09); cone(0.035, 0.16, 0xfff6d0, 0.15);
  glow(scene, [x, y + 0.2 * size, z + 0.2], 1.5 * size, '255,170,80', 0.55);
}
function glow(scene, [x, y, z], r, rgb, strength) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, `rgba(${rgb},${strength})`); f.addColorStop(0.4, `rgba(${rgb},${strength * 0.36})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, blending: THREE.AdditiveBlending })); s.position.set(x, y, z); s.scale.set(r * 2, r * 2, 1); scene.add(s);
}
function sky(scene, colours, { snow = 0xf0e4d8, far = 0x8f8a9a, seed = 5, high = 34, cover = 26 } = {}) {
  scene.add(skyDome(colours, 420));
  const clouds = cloudBank({ sky: colours, sun: [-12, 10, -20], radius: 400, cover, seed, warm: 0.7 }); clouds.position.y = -60; scene.add(clouds);
  const range = new FacetBuilder();
  mountainRange({ radius: 260, thickness: 60, foot: -12, height: high, seed, segments: 260, emit: ([a, b, c], share, grain) => range.tri(a, b, c, shadeColor(share > 0.5 + grain * 0.16 ? snow : far, 0.86 + grain * 0.2 + share * 0.12)) });
  scene.add(new THREE.Mesh(range.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })));
}

const actors = new Map();
async function knight({ cloth = 'crimson', dress = null } = {}) {
  const key = JSON.stringify([cloth, dress]);
  if (actors.has(key)) return actors.get(key);
  const one = await createSpellbladeAsset({ kind: 'thirdPerson' });
  one.setCloth?.(cloth);
  one.root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    if (dress && /steel|armou?r|plate/i.test(o.material?.name ?? '')) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(...dress)); }
  });
  actors.set(key, one);
  return one;
}
// where `t` seconds of `state` leaves him, everything that trails settled as it would be
function act(one, state, t, player = {}) {
  one.animator.reset?.();
  const run = (at) => one.animator.apply(resolveSpellbladeAnimationPlan({ state, player: { grounded: true, yaw: 0, velocity: { x: 0, y: 0, z: 0 }, attackStartedAt: 0, ...player }, serverNow: at, localTime: at }), 1 / 30);
  for (let at = state === 'idle' ? t - 4 : Math.max(0, t - 0.5); at < t; at += 1 / 30) run(at);
  run(t);
  one.root.updateMatrixWorld(true);
}

// ------------------------------------------------------------------------------------------------ the scenes
const picture = (scene, camera = eye()) => png(shoot(scene, camera, STRIP.w, STRIP.h));

function duelGround() {
  const scene = stage({ hemi: [0xf0cfae, 0x6a4c44, 1.5], sun: [0xffb877, 3.6, [-14, 9, 12]] }), rand = seededRandom(41), batch = createBatch();
  sky(scene, { zenith: 0x55688f, horizon: 0xf7b36c, below: 0x9a6a55 }, { snow: 0xffd9b0, far: 0x8c6f83, seed: 9, high: 23 });
  ground(batch, rand, [P.earth, 0x96754f, P.earthDark, P.grass], { from: -13 });
  grasses(batch, rand, 150, -4, 1.2);
  // the low wall of the lists, broken where the gate stands, and its colours
  for (const [x, w] of [[-7.3, 7.4], [7.3, 7.4]]) masonry(batch, rand, { center: [x, 0.42, -7], size: [w, 0.84, 0.6] });
  for (const x of [-3.4, 3.4]) { masonry(batch, rand, { center: [x, 0.8, -7], size: [0.8, 1.6, 0.8] }); pennant(batch, rand, { x, y: 1.66, z: -7, height: 1.05, facing: x < 0 ? Math.PI : 0, color: x < 0 ? P.crimson : 0x2c4a78 }); }
  for (const x of [-10.2, -5.6, 5.6, 10.2]) pennant(batch, rand, { x, y: 0.9, z: -7, height: 1.3, facing: 0, color: x < 0 ? P.crimson : 0x2c4a78 });
  lay(scene, batch);
  return picture(scene);
}

async function duelists() {
  const out = {};
  const cast = [{ id: 'left', x: 0, yaw: -Math.PI / 2, cloth: 'crimson' }, { id: 'right', x: 0, yaw: Math.PI / 2, cloth: 'azure', dress: [0.6, 0.66, 0.86] }];
  const FRAMES = 16, wide = 4.2, w = Math.round(wide / STRIP.wide * STRIP.w), h = STRIP.h;
  for (const { id, yaw, cloth, dress } of cast) {
    const one = await knight({ cloth, dress }), scene = stage({ hemi: [0xf2ead8, 0x7a6a58, 2.6], sun: [0xffdcae, 4.4, [-10, 11, 14]] });
    const holder = new THREE.Group(); holder.rotation.y = yaw + (id === 'left' ? 0.32 : -0.32); holder.scale.setScalar(1.2); holder.add(one.root); scene.add(holder);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.ShadowMaterial({ opacity: 0.4 })); shade.rotation.x = -Math.PI / 2; shade.receiveShadow = true; scene.add(shade);
    const sheet = document.createElement('canvas'); sheet.width = w * FRAMES; sheet.height = h; const g = sheet.getContext('2d');
    for (let i = 0; i < FRAMES; i += 1) {
      // he stands ready; then one cut, all the way round and home again
      const t = i / (FRAMES - 1);
      if (i === 0 || i === FRAMES - 1) act(one, 'idle', 5); else act(one, 'attack', t * 0.92, { attackStrike: 0 });
      g.drawImage(shoot(scene, eye({ wide }), w, h), i * w, 0);
    }
    out[id] = png(sheet);
    scene.clear();
  }
  return out;
}

function practiceYard() {
  const scene = stage(), rand = seededRandom(23), batch = createBatch();
  sky(scene, { zenith: 0x6a93bd, horizon: 0xeed4aa, below: 0xa39b86 }, { seed: 3, high: 26 });
  ground(batch, rand, [P.grass, P.grassLight, P.grass, P.earth]);
  grasses(batch, rand, 260, -3, 2);
  for (const [x, z, s] of [[-12, -13, 1.2], [-4.6, -14, 1], [1.6, -15, 1.1], [5.2, -13, 0.95], [10.6, -14, 1.25]]) tree(batch, rand, { x, z, scale: s, kind: 'oak' });
  palisade(batch, rand, { center: [0, 0.7, -5], size: [24, 1.4, 0.3] });
  weaponRack(batch, rand, { x: -9.65, z: -0.9, facing: 0 });
  strawBales(batch, rand, { center: [7.1, 0.42, -1.9], size: [1.7, 0.84, 0.9] });
  barrel(batch, rand, { x: -5.7, z: -1.7 }); crate(batch, rand, { x: 10.2, z: -2.4, turn: 0.3 });
  // a barrel of spare arrows, and the ones that missed
  for (let i = 0; i < 6; i += 1) { const x = -5.85 + i * 0.06; batch.wood.block({ cx: x, cy: 0.7, cz: -1.7 + (i % 2) * 0.1, sx: 0.025, sy: 0.55, sz: 0.025, chamfer: 0, jitter: 0, color: P.timber, rand }); batch.cloth.tri([x - 0.07, 1.18, -1.6], [x + 0.07, 1.18, -1.6], [x, 1.32, -1.6], i % 2 ? P.crimson : P.cream); }
  lay(scene, batch);
  return picture(scene);
}
// the dummy: a post, a bar for arms, a sack for a chest, a pot for a helm, and somebody else's shield
function dummy() {
  const scene = stage(), rand = seededRandom(8), batch = createBatch(), z = -0.4;
  batch.wood.block({ cx: 0, cy: 0, cz: z, sx: 0.13, sy: 1.6, sz: 0.13, chamfer: 0.01, jitter: 0, color: P.timberDark, rand });
  batch.wood.block({ cx: 0, cy: 0, cz: z, sx: 0.8, sy: 0.12, sz: 0.4, chamfer: 0.02, jitter: 0, color: P.timber, rand });
  batch.wood.block({ cx: 0, cy: 1.24, cz: z, sx: 1.36, sy: 0.12, sz: 0.12, chamfer: 0.01, jitter: 0, color: P.timber, rand });
  batch.foliage.lump({ cx: 0, cy: 1.02, cz: z, rx: 0.3, ry: 0.42, rz: 0.24, color: 0xbfa06a, rand, detail: 1, squash: 0.06 });
  batch.cloth.quad([-0.29, 1.0, z + 0.26], [0.29, 0.94, z + 0.26], [0.3, 1.08, z + 0.26], [-0.28, 1.14, z + 0.26], P.crimson);
  batch.foliage.lump({ cx: 0, cy: 1.66, cz: z, rx: 0.2, ry: 0.22, rz: 0.2, color: 0xc9ab74, rand, detail: 1, squash: 0.05 });
  batch.metal.prism({ cx: 0, cy: 1.68, cz: z, radiusBottom: 0.25, radiusTop: 0.13, height: 0.24, sides: 8, color: 0x8d949c, rand });
  // (a face, of sorts)
  for (const s of [-1, 1]) batch.wood.block({ cx: s * 0.075, cy: 1.6, cz: z + 0.2, sx: 0.045, sy: 0.05, sz: 0.03, chamfer: 0, jitter: 0, color: 0x2a1c12, rand });
  batch.wood.prism({ cx: 0.62, cy: 0, cz: 0, radiusBottom: 0, radiusTop: 0, height: 0, sides: 3, color: 0, rand });
  const round = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0x7c2a22, flatShading: true, roughness: 0.8 })); round.rotation.x = Math.PI / 2; round.position.set(0.56, 1.12, z + 0.14); scene.add(round);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), new THREE.MeshStandardMaterial({ color: 0xc89c50, flatShading: true, metalness: 0.5, roughness: 0.4 })); boss.position.set(0.56, 1.12, z + 0.2); scene.add(boss);
  lay(scene, batch);
  const wide = 2.2; return png(shoot(scene, eye({ wide }), Math.round(wide / STRIP.wide * STRIP.w), STRIP.h));
}

const DOOR = { x: 8.35, w: 1.5, h: 2.35 }, LOCKED = { ...DOOR, x: 9.3 };
// a passage wall with a doorway in it, the masonry laid round the opening
function doorway(scene, batch, rand, { lit, colour = P.stone, at: { x, w, h } = DOOR }) {
  const z = -1, left = -12, right = 12, top = 4.2;
  const course = (x0, x1, y0, y1) => masonry(batch, rand, { center: [(x0 + x1) / 2, (y0 + y1) / 2, z], size: [x1 - x0, y1 - y0, 0.6] }, { coping: false, color: colour });
  course(left, x - w / 2 - 0.16, 0, top); course(x + w / 2 + 0.16, right, 0, top); course(x - w / 2 - 0.16, x + w / 2 + 0.16, h + 0.2, top);
  // dressed jambs, a lintel over them, a worn step
  for (const s of [-1, 1]) for (let y = 0; y < h - 0.01; y += h / 5) batch.stone.block({ cx: x + s * (w / 2 + 0.1), cy: y, cz: z + 0.14, sx: 0.26, sy: h / 5 - 0.02, sz: 0.62, color: P.stoneLight, rand, chamfer: 0.04 });
  batch.stone.block({ cx: x, cy: h, cz: z + 0.16, sx: w + 0.62, sy: 0.3, sz: 0.66, color: P.stoneLight, rand, chamfer: 0.05 });
  batch.stone.block({ cx: x, cy: -0.02, cz: z + 0.5, sx: w + 0.5, sy: 0.12, sz: 0.5, color: P.stoneDark, rand });
  ground(batch, rand, [P.paving, shadeColor(P.paving, 0.88), shadeColor(P.paving, 1.07)], { from: -1.4, step: 0.9 });
  for (const at of [-9.4, -5.1]) if (lit || at !== -5.1) flame(scene, sconce(batch, rand, { x: at, y: 1.75, z: z + 0.32, facing: 0 }), lit ? 1 : 0.7);
}
function leaf(batch, rand, { cx, cz, w, h, turn = 0, colour = P.timber, braces = true }) {
  const c = Math.cos(turn), s = Math.sin(turn), put = (b, u, y, out, sx, sy, sz, color) => b.block({ cx: cx + u * c + out * s, cy: y, cz: cz - u * s + out * c, sx, sy, sz, rotY: turn, chamfer: 0.012, jitter: 0, color, rand });
  for (let i = 0; i < 6; i += 1) put(batch.wood, -w / 2 + (i + 0.5) * w / 6, 0.05, 0, w / 6 - 0.015, h - 0.06, 0.09, shadeColor(colour, 0.86 + rand() * 0.3));
  if (braces) for (const y of [0.3, h / 2 - 0.05, h - 0.42]) put(batch.metal, 0, y, 0.06, w * 0.96, 0.13, 0.04, 0x5a5c60);
  if (braces) for (const y of [0.3, h / 2 - 0.05, h - 0.42]) for (let i = 0; i < 5; i += 1) put(batch.metal, -w * 0.42 + i * w * 0.21, y + 0.035, 0.1, 0.06, 0.06, 0.03, 0xa9adb2);
}

function openHall() {
  const scene = stage({ hemi: [0xf0dcb8, 0x6a4c34, 1.35], sun: [0xffc98a, 2.1, [-9, 12, 18]] }), rand = seededRandom(12), batch = createBatch(), { x, w, h } = DOOR;
  doorway(scene, batch, rand, { lit: true });
  // the room beyond: a bright far wall, a table and the ends of its candles, and the light of it falling out over the step
  const lightOf = (color, opacity = 1, blending = THREE.NormalBlending) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1 || blending !== THREE.NormalBlending, opacity, blending, depthWrite: false });
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.5, h + 0.4), new THREE.MeshBasicMaterial({ color: 0xf6b659 })); beyond.position.set(x, h / 2, -2.4); scene.add(beyond);
  for (const [px, py, sx, sy, col] of [[x + 0.1, 0.5, w + 0.4, 1, 0xb8722f], [x + 0.2, 0.98, 1.05, 0.09, 0x6d4020], [x - 0.12, 1.12, 0.07, 0.2, 0xfff2c4], [x + 0.32, 1.15, 0.07, 0.26, 0xfff2c4], [x + 0.55, 1.85, 0.42, 0.72, 0xa8322a]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), new THREE.MeshBasicMaterial({ color: col })); m.position.set(px, py, -2.2 + (sy < 0.3 ? 0.1 : 0)); scene.add(m); }
  leaf(batch, rand, { cx: x + w / 2 + 0.36, cz: -0.32, w: w * 0.96, h, turn: -1.02, colour: 0x7a5334 });
  const spill = new THREE.Shape([[x - w / 2, -0.5], [x + w / 2, -0.5], [x + w / 2 + 0.5, 3], [x - w / 2 - 1.9, 3]].map(([a, b]) => new THREE.Vector2(a, -b)));
  const lit = new THREE.Mesh(new THREE.ShapeGeometry(spill), lightOf(0xff9e3d, 0.5, THREE.AdditiveBlending)); lit.rotation.x = -Math.PI / 2; lit.position.y = 0.1; scene.add(lit);
  glow(scene, [x, 1.2, 0.2], 2.5, '255,176,84', 0.5);
  scene.add(banner(batch, rand, { x: -7.25, y: 2.5, z: -0.62, width: 1.05, height: 1.9, facing: 0 }));
  barrel(batch, rand, { x: -10.3, z: -0.1 }); crate(batch, rand, { x: 10.35, z: 0.2, turn: 0.2 });
  lay(scene, batch);
  return picture(scene);
}
function closedHall() {
  const scene = stage({ hemi: [0x9fb4d6, 0x2f3440, 1.15], sun: [0xa9c0ea, 1.35, [-10, 13, 15]] }), rand = seededRandom(12), batch = createBatch(), { x, w, h } = LOCKED;
  doorway(scene, batch, rand, { lit: false, colour: 0x8b8a86, at: LOCKED });
  // (the dark behind the door, for when it shakes)
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, h + 0.3), new THREE.MeshBasicMaterial({ color: 0x07090d })); dark.position.set(x, h / 2, -1.25); scene.add(dark);
  // cobwebs of moonlight on the flags, and what the last few brought to open it with
  crate(batch, rand, { x: -10.2, z: -0.1, turn: 0.2, stack: true });
  const lean = (px, tilt, build) => { const g = createBatch(); build(g); const group = new THREE.Group(); lay(group, g); group.position.set(px, 0, -0.35); group.rotation.z = tilt; scene.add(group); };
  lean(-6.5, 0.2, (g) => { g.wood.block({ cx: 0, cy: 0, cz: 0, sx: 0.09, sy: 1.75, sz: 0.09, chamfer: 0.01, jitter: 0, color: 0xb08a62, rand }); g.metal.block({ cx: 0.2, cy: 1.4, cz: 0, sx: 0.5, sy: 0.42, sz: 0.05, chamfer: 0.02, jitter: 0, color: 0xd3dce6, rand }); });
  lean(-7.6, -0.26, (g) => { g.metal.block({ cx: 0, cy: 0, cz: 0, sx: 0.07, sy: 1.6, sz: 0.07, chamfer: 0.01, jitter: 0, color: 0xaab4c0, rand }); g.metal.block({ cx: 0.09, cy: 1.55, cz: 0, sx: 0.24, sy: 0.08, sz: 0.07, chamfer: 0.01, jitter: 0, color: 0xaab4c0, rand }); });
  lay(scene, batch);
  return picture(scene);
}
// the door itself, and all that holds it: bars, chains across, and one large lock
function lockedDoor() {
  const scene = stage({ hemi: [0xb6c6e2, 0x3a3f4b, 1.5], sun: [0xc3d4f4, 1.9, [-10, 13, 15]] }), rand = seededRandom(4), batch = createBatch(), { w, h } = DOOR;
  leaf(batch, rand, { cx: 0, cz: -0.78, w, h, colour: 0x5d4231 });
  for (const y of [0.72, 1.62]) { batch.wood.block({ cx: 0, cy: y, cz: -0.6, sx: w + 0.34, sy: 0.17, sz: 0.12, chamfer: 0.02, jitter: 0, color: 0x7b5a3c, rand }); for (const s of [-1, 1]) batch.metal.block({ cx: s * (w / 2 + 0.02), cy: y - 0.05, cz: -0.52, sx: 0.12, sy: 0.27, sz: 0.1, chamfer: 0.01, jitter: 0, color: 0x74787e, rand }); }
  const iron = new THREE.MeshStandardMaterial({ color: 0xaab1ba, metalness: 0.45, roughness: 0.4, flatShading: true });
  const link = new THREE.TorusGeometry(0.085, 0.028, 5, 9);
  for (const s of [-1, 1]) for (let i = 0; i <= 12; i += 1) { const u = i / 12, m = new THREE.Mesh(link, iron); m.position.set((u - 0.5) * (w + 0.1), 1.2 + s * (0.5 - u) * 1.7 - Math.sin(u * Math.PI) * 0.06, -0.46 + (i % 2) * 0.03); m.rotation.set(i % 2 ? 1.1 : 0.1, 0, Math.atan2(-s * 1.7, w)); m.scale.set(1.25, 0.9, 1); scene.add(m); }
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a94e, metalness: 0.4, roughness: 0.38, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.4, 0.16), brass); body.position.set(0, 1.06, -0.3); scene.add(body);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 12, Math.PI), iron); shackle.position.set(0, 1.27, -0.3); scene.add(shackle);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.055, 8), new THREE.MeshBasicMaterial({ color: 0x20160a })); hole.position.set(0, 1.1, -0.21); scene.add(hole);
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.14), hole.material); slot.position.set(0, 1.02, -0.21); scene.add(slot);
  lay(scene, batch);
  const wide = 2.2; return png(shoot(scene, eye({ wide }), Math.round(wide / STRIP.wide * STRIP.w), STRIP.h));
}

// a wheel of the castle's works, face on: teeth, spokes, a hub
function gear({ teeth, colour, spokes = 5, metal = 0.55 }) {
  const shape = new THREE.Shape(), R = 1, r = 0.84, points = [];
  for (let i = 0; i < teeth; i += 1) for (const [k, q] of [[-0.27, r], [-0.17, R], [0.17, R], [0.27, r]]) { const a = (i + k) / teeth * Math.PI * 2; points.push(new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q)); }
  shape.setFromPoints(points);
  for (let i = 0; i < spokes; i += 1) {
    const a0 = (i + 0.13) / spokes * Math.PI * 2, a1 = (i + 0.87) / spokes * Math.PI * 2, hole = new THREE.Path();
    hole.absarc(0, 0, 0.66, a0, a1, false); hole.absarc(0, 0, 0.32, a1 - 0.12, a0 + 0.12, true); hole.closePath(); shape.holes.push(hole);
  }
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffe9c4, 0x4a3524, 1.5));
  const light = new THREE.DirectionalLight(0xffe2b0, 3); light.position.set(-3, 5, 6); scene.add(light);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 5 });
  const material = new THREE.MeshStandardMaterial({ color: colour, metalness: metal, roughness: 0.46, flatShading: true });
  scene.add(new THREE.Mesh(geometry, material));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.3, 8), new THREE.MeshStandardMaterial({ color: shadeColor(colour, 1.25), metalness: metal, roughness: 0.4, flatShading: true })); hub.rotation.x = Math.PI / 2; hub.position.z = 0.2; scene.add(hub);
  const camera = new THREE.OrthographicCamera(-1.08, 1.08, 1.08, -1.08, 0.1, 20); camera.position.z = 6;
  return png(shoot(scene, camera, 168, 168));
}

export async function paintAll(only = null) {
  const out = {}, want = (name) => !only || only.includes(name);
  if (want('duel')) { out['duel-ground'] = duelGround(); const two = await duelists(); out['duel-left'] = two.left; out['duel-right'] = two.right; }
  if (want('practice')) { out['practice-yard'] = practiceYard(); out['practice-dummy'] = dummy(); }
  if (want('open')) out['rooms-open'] = openHall();
  if (want('private')) { out['rooms-private'] = closedHall(); out['rooms-locked-door'] = lockedDoor(); }
  if (want('settings')) { out['gear-brass'] = gear({ teeth: 14, colour: 0xc9974a }); out['gear-iron'] = gear({ teeth: 10, colour: 0x8b929b, spokes: 4 }); }
  return out;
}
