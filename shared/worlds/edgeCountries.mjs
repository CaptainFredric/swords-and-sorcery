// Edge of Victory's own countries, by world id: what the map in the corner and the renderer want to know of each beyond
// the world itself.
import * as standing from './standingGround.mjs';
import * as cold from './coldShoulder.mjs';

const country = (world, m, half, extra = {}) => Object.freeze({ world, half, roads: Object.freeze([...m.ROAD_LINES.map((l) => l.points), m.RING_ROAD]), dwellings: m.DWELLINGS, landmarks: m.LANDMARKS, ...extra });
export const EDGE_COUNTRIES = Object.freeze({
  'standing-ground': country(standing.STANDING_GROUND, standing, standing.STANDING_GROUND_HALF),
  'cold-shoulder': country(cold.COLD_SHOULDER, cold, cold.COLD_SHOULDER_HALF, { mere: cold.MERE }),
});
export const edgeCountry = (id) => (Object.hasOwn(EDGE_COUNTRIES, String(id)) ? EDGE_COUNTRIES[id] : null);
