import * as THREE from 'three';
import { appUrl } from '../appUrl.mjs';
import { DEFAULT_EMBLEM, emblemChoice } from '../../shared/src/heraldry.mjs';
import { grimoireleeClothTexture } from './grimoireleeCloth.mjs';
import { sewEmblem } from './emblemCloth.mjs';

// Institutional Grimoirelee is on the *front* tabard always. The back carries
// Grimoirelee by default or the player's unlocked/equipped personal herald.
// Painted into the cape's own UV atlas so skinned cape folds and dye remain intact, and sewn on at run time
// (emblemCloth.mjs) so an emblem shows on whatever cape the knight's present body has.
// The model's legacy Trident node names are deliberately not modified.
const marks = new Map(); // url -> its pixels
const sewn = new WeakMap(); // cape atlas -> (geometry -> (mark url -> texture))

const pixelsOf = (image, width = image.width, height = image.height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, width, height);
  return { canvas, context, pixels: context.getImageData(0, 0, width, height) };
};

function markPixels(url) {
  if (!marks.has(url)) {
    marks.set(url, new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => { const { pixels } = pixelsOf(image); resolve({ data: pixels.data, width: pixels.width, height: pixels.height }); };
      image.onerror = () => { marks.delete(url); reject(new Error(`Emblem failed to load: ${url}`)); };
      image.src = appUrl(url);
    }));
  }
  return marks.get(url);
}

function emblemTexture(url, { mesh, base }) {
  if (!sewn.has(base)) sewn.set(base, new WeakMap());
  const byGeometry = sewn.get(base);
  if (!byGeometry.has(mesh.geometry)) byGeometry.set(mesh.geometry, new Map());
  const byMark = byGeometry.get(mesh.geometry);
  if (!byMark.has(url)) {
    const made = markPixels(url).then((mark) => {
      const { canvas, context, pixels } = pixelsOf(base.image);
      const g = mesh.geometry;
      const place = sewEmblem(pixels.data, canvas.width, {
        position: g.attributes.position.array, normal: g.attributes.normal.array, uv: g.attributes.uv.array, index: g.index?.array ?? null,
      }, mark, { flipY: base.flipY });
      if (!place) throw new Error('The cape has no cloth to carry an emblem');
      context.putImageData(pixels, 0, 0);
      const texture = new THREE.CanvasTexture(canvas);
      for (const key of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'anisotropy', 'channel']) texture[key] = base[key];
      return texture;
    });
    made.catch(() => byMark.delete(url)); // (tried again the next time it is worn)
    byMark.set(url, made);
  }
  return byMark.get(url);
}

export function createEmblemBanner(root) {
  const fronts = [], banners = [];
  let disposed = false;
  root.traverse((object) => {
    if (!object.isMesh || !['TabardFront', 'TabardBack'].includes(object.name)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      // Rodin's front cloth uses GameBody; its cape uses CapeBanner.
      // The kit uses KitBanner on both. Cloth dye already isolated both materials
      // per Spellblade, so replacing a front map cannot repaint armor.
      const supported = object.name === 'TabardFront'
        ? ['GameBody', 'KitBanner']
        : ['CapeBanner', 'KitBanner'];
      if (!supported.includes(material?.name) || !material.map) continue;
      const record = { mesh: object, material, base: material.map };
      if (object.name === 'TabardFront') fronts.push(record);
      else banners.push(record);
    }
  });

  // No player-earned emblem may alter the institutional sign on the front.
  for (const front of fronts) {
    grimoireleeClothTexture(front.mesh, front.base).then((texture) => {
      if (!disposed) front.material.map = texture;
    }).catch(() => {});
  }

  let wanted = null;
  const defaultBack = (banner, id) => {
    if (banner.material.userData.grimoireleeBaked) {
      banner.material.map = banner.base;
      return;
    }
    grimoireleeClothTexture(banner.mesh, banner.base).then((texture) => {
      if (!disposed && wanted === id) banner.material.map = texture;
    }).catch(() => {});
  };
  return {
    set(id) {
      if (disposed) return;
      const emblem = emblemChoice(id);
      if (emblem.id === wanted) return;
      wanted = emblem.id;
      for (const banner of banners) {
        if (emblem.id === DEFAULT_EMBLEM || !emblem.mark) {
          defaultBack(banner, emblem.id);
          continue;
        }
        emblemTexture(emblem.mark, banner).then((texture) => {
          if (!disposed && wanted === emblem.id) banner.material.map = texture;
        }).catch((error) => console.warn(`Could not sew on ${emblem.name}`, error));
      }
    },
    dispose() {
      disposed = true;
      for (const banner of [...fronts, ...banners]) banner.material.map = banner.base;
    },
  };
}
