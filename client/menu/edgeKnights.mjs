// How many knights each of Edge of Victory's battlefields holds, in words (the numbers are the worlds' own).
import { edgeCapacity } from '../../shared/sim/edgeOfVictory.mjs';
import { getWorld } from '../../shared/worlds/registry.mjs';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const held = (worldId) => { try { return edgeCapacity(getWorld(worldId)); } catch { return 12; } };
export const edgeKnights = (worldId) => { const word = WORDS[held(worldId)] ?? String(held(worldId)); return word[0].toUpperCase() + word.slice(1); };
export const edgeRivals = (worldId) => WORDS[held(worldId) - 1] ?? String(held(worldId) - 1);
