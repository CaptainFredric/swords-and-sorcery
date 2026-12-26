// A mode's standard on its pole, for the Chronicles (chronicleStand.mjs): the cloth, the metal and the emblem it wears
// everywhere else (battle.css and modeHeraldry.mjs), hung from a crossbar and stirring a little.
import * as THREE from 'three';
import { FacetBuilder, KIT_PALETTE as P, seededRandom } from '../worlds/kit/facetKit.mjs';
import { MODE_HERALDRY } from './modeHeraldry.mjs';

const WIDE = 0.66, LONG = 0.86, ACROSS = 10, DOWN = 14, CELL = 512;

/** The colours a mode wears, as the stylesheet has them. */
function coloursOf(mode) {
  const probe = document.createElement('i');
  probe.dataset.heraldry = mode;
  probe.style.display = 'none';
  document.body.append(probe);
  const style = getComputedStyle(probe), of = (name) => style.getPropertyValue(`--${name}`).trim() || '#8a2922';
  const colours = { cloth: of('cloth'), deep: of('cloth-deep'), light: of('cloth-light'), metal: of('metal'), bright: of('metal-light') };
  probe.remove();
  return colours;
}

async function clothPicture(mode) {
  const c = coloursOf(mode), canvas = document.createElement('canvas'), w = canvas.width = CELL, h = canvas.height = Math.round(CELL * LONG / WIDE), g = canvas.getContext('2d');
  // cut to two tails; outside them there is nothing
  const cut = (inset) => { g.beginPath(); g.moveTo(inset, inset * 0.6); g.lineTo(w - inset, inset * 0.6); g.lineTo(w - inset, h - inset * 1.6); g.lineTo(w / 2, h * 0.84 - inset * 0.55); g.lineTo(inset, h - inset * 1.6); g.closePath(); };
  const wash = g.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, c.light); wash.addColorStop(0.35, c.cloth); wash.addColorStop(1, c.deep);
  cut(0); g.fillStyle = c.metal; g.fill();
  cut(13); g.fillStyle = wash; g.fill();
  cut(32); g.strokeStyle = c.metal; g.lineWidth = 5; g.stroke();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="336" height="336" fill="none" stroke="${c.bright}" color="${c.bright}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${MODE_HERALDRY[mode].emblem}</svg>`;
  const emblem = new Image();
  emblem.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await emblem.decode();
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10; g.shadowOffsetY = 5;
  g.drawImage(emblem, w / 2 - 168, h * 0.4 - 168, 336, 336);
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  return { picture, metal: c.metal };
}

/** { object, update(t), dispose() }: t in seconds, the cloth's own. */
export async function buildStandard(mode) {
  const { picture, metal } = await clothPicture(mode), object = new THREE.Group(), pole = new FacetBuilder(), brass = new FacetBuilder(), rand = seededRandom(41);
  pole.prism({ cx: 0, cy: -0.14, cz: -0.035, radiusBottom: 0.019, radiusTop: 0.016, height: 1.2, sides: 7, color: P.timber, rand });
  pole.block({ cx: 0, cy: 0.945, cz: -0.012, sx: WIDE + 0.08, sy: 0.026, sz: 0.026, chamfer: 0.006, jitter: 0, color: P.timber, rand, bottom: true });
  for (const side of [-1, 1]) brass.lump({ cx: side * (WIDE / 2 + 0.05), cy: 0.958, cz: -0.012, rx: 0.025, ry: 0.025, rz: 0.025, color: metal, rand });
  brass.prism({ cx: 0, cy: 1.05, cz: -0.035, radiusBottom: 0.034, radiusTop: 0.034, height: 0.018, sides: 7, color: metal, rand });
  brass.prism({ cx: 0, cy: 1.068, cz: -0.035, radiusBottom: 0.03, radiusTop: 0.003, height: 0.11, sides: 4, color: metal, rand });
  for (const [b, metalness, roughness] of [[pole, 0, 0.8], [brass, 0.5, 0.4]]) {
    const mesh = new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness }));
    mesh.castShadow = true;
    object.add(mesh);
  }
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, LONG, ACROSS, DOWN), new THREE.MeshStandardMaterial({ map: picture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.92 }));
  cloth.position.set(0, 0.945 - LONG / 2, 0.012);
  cloth.castShadow = true;
  object.add(cloth);
  const at = cloth.geometry.attributes.position, still = Float32Array.from(at.array);
  const update = (t) => {
    for (let i = 0; i < at.count; i += 1) {
      const x = still[i * 3], fall = 0.5 - still[i * 3 + 1] / LONG; // (0 at the crossbar, 1 at the tails)
      at.setZ(i, (Math.sin(x * 11 + t * 1.5) * 0.016 + Math.sin(fall * 5 - t * 1.9 + x * 3) * 0.022) * fall);
    }
    at.needsUpdate = true;
    cloth.geometry.computeVertexNormals();
  };
  update(0);
  return { object, update, dispose: () => { picture.dispose(); object.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } };
}
