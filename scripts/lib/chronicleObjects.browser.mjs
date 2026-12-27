// The Chronicles' shelves: a picture of every object in it, on one sheet, each built exactly as its page shows it
// (client/menu/chronicleStand.mjs). Run in a page of the game by scripts/render-chronicle-objects.mjs.
import * as THREE from 'three';
import { CHRONICLE_ENTRIES, CHRONICLE_SHEET } from '/client/menu/chronicles.mjs';
import { buildExhibit, seat } from '/client/menu/chronicleStand.mjs';
import { FindKit } from '/client/worlds/edgeFindModels.mjs';
import { SiegeWorkshopScene } from '/client/menu/SiegeWorkshopScene.mjs';
import { createSpellbladeAsset } from '/client/game/SpellbladeAssets.mjs';

// how each is stood for its picture: turned, tipped
const POSED = { longsword: [0.5, 0, -0.7], heater: [-0.35, 0.1, 0], pavise: [-0.35, 0.1, 0], pillow: [0.2, 0.6, 0] };

export async function paint() {
  const { columns, rows, cell } = CHRONICLE_SHEET, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  if (CHRONICLE_ENTRIES.length > columns * rows) throw new Error('Chronicles shelf has run out of cells');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(1);
  renderer.setSize(cell * 2, cell * 2);
  const sheet = document.createElement('canvas'); sheet.width = columns * cell; sheet.height = rows * cell;
  const g = sheet.getContext('2d'), knight = await createSpellbladeAsset({ kind: 'thirdPerson' }), missing = [];
  const yard = new SiegeWorkshopScene(new THREE.Scene(), { effects: () => null, camera: new THREE.PerspectiveCamera() }), kit = new FindKit();
  for (const [i, entry] of CHRONICLE_ENTRIES.entries()) {
    const scene = new THREE.Scene(), holder = new THREE.Group(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
    scene.add(holder, new THREE.HemisphereLight(0xe8eefc, 0x7d6a55, 2.3));
    const sun = new THREE.DirectionalLight(0xffe6bf, 3.2); sun.position.set(-2, 3, 4); scene.add(sun);
    // (steel and soot want more light than leather and gilt)
    renderer.toneMapping = THREE.LinearToneMapping;
    renderer.toneMappingExposure = ['machine', 'sword'].includes(entry.shows) ? 1.7 : 1;
    const exhibit = await buildExhibit(entry, { kit, machine: (id) => yard.loadAuthored(id), knight: () => knight.root });
    if (!exhibit) { missing.push(entry.id); continue; }
    seat(exhibit, holder);
    const [yaw, tip, roll] = POSED[entry.id] ?? [exhibit.turns ? 0 : 0.35, 0.12, 0];
    holder.rotation.set(exhibit.leans ?? tip, exhibit.faces + (entry.shows === 'mode' ? -0.15 : yaw), 0, 'XYZ');
    const tilt = new THREE.Group(); tilt.rotation.z = roll; scene.add(tilt); tilt.add(holder);
    camera.position.set(0, 0.25, 3.7); camera.lookAt(0, 0, 0);
    for (const wait of [0, 60]) { await new Promise((r) => { setTimeout(r, wait); }); renderer.render(scene, camera); }
    // as large as its cell will take
    const from = document.createElement('canvas'); from.width = from.height = cell * 2; const f = from.getContext('2d', { willReadFrequently: true }); f.drawImage(renderer.domElement, 0, 0);
    const { data } = f.getImageData(0, 0, cell * 2, cell * 2); let [x0, y0, x1, y1] = [cell * 2, cell * 2, 0, 0];
    for (let y = 0; y < cell * 2; y += 1) for (let x = 0; x < cell * 2; x += 1) if (data[(y * cell * 2 + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < x0 || y1 < y0) throw new Error(`Blank Chronicles icon: ${entry.id}`);
    const side = Math.max(x1 - x0, y1 - y0, 40) + 14, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, cx - side / 2, cy - side / 2, side, side, (i % columns) * cell, Math.floor(i / columns) * cell, cell, cell);
    exhibit.dispose();
  }
  return { picture: sheet.toDataURL('image/png').split(',')[1], missing, pictured: CHRONICLE_ENTRIES.map((e) => e.id) };
}
