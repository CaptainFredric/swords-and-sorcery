import { CASTLEWARD } from '../../shared/worlds/castleward.mjs';
import { attachCastlewardTerrainSkirts } from './castlewardTerrain.mjs';

const WORLD_RENDERER_KEYS = Object.freeze({
  'castleward': 'castleward',
  'shattered-keep': 'shattered-keep',
  'ruined-keep': 'ruined-keep',
  'greener-pastures': 'greener-pastures',
  'bastion-breach': 'bastion-breach',
  'blackbell-foundry': 'blackbell-foundry',
  'outerworks': 'outerworks',
  'high-grounds': 'high-grounds',
  'restless-day': 'restless-day',
  'court-of-merit': 'court-of-merit',
  'standing-ground': 'standing-ground',
  'cold-shoulder': 'cold-shoulder',
});


export function rendererKeyForWorld(worldId) {
  const key = WORLD_RENDERER_KEYS[worldId];
  if (!key) throw new Error(`Unsupported world renderer: ${worldId}`);
  return key;
}

export function createWorldRenderer(worldId, scene, rendererTypes) {
  const key = rendererKeyForWorld(worldId);
  const Renderer = rendererTypes?.[key];
  if (typeof Renderer !== 'function') throw new Error(`Renderer type unavailable: ${key}`);
  const renderer = new Renderer(scene);
  if (key === 'castleward') attachCastlewardTerrainSkirts(renderer, CASTLEWARD);
  return renderer;
}
