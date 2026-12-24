// The Disaster's Gale thrown off the ground: he does not hold his sword up and let the wave go from it, he goes round
// and hurls it, and the turn that threw it carries him on past the throw before he has the better of it. The authored
// clip (AllNatural_Aerial_Vortex_Wave) spins him twice, stops with the sword drawn back, and cuts; over it, here, the
// whole of him keeps turning into the cut and out of it.
//
// Drawing only, and worked out from what every player is sent (when it leaves, whether it has), so that all of them see
// the same turn: the wave leaves when, where and as the host has it, and he faces his aim at the moment it does.
import { ONE_HIT_RULES } from '../../shared/src/oneHitOfWondersRules.mjs';
import { disasterWindupSec } from './oneHitCamera.mjs';

const TAU = Math.PI * 2;
export const HURL = Object.freeze({
  // wound up in the air: a third turn runs straight on from the clip's own two, into the cut
  wound: Object.freeze({ turns: 1, seconds: 0.4, bend: 1.15 }),
  // come out of a teleport there is none of the clip's spin: he gathers one of his own while he aims
  arrived: Object.freeze({ turns: 2, bend: 1.4 }),
  rate: 18,                        // (radians a second) how fast he is going round as it leaves him
  slows: 2.2, least: 0.75 * Math.PI, // how the turn dies away, and the least of it there is after the throw
  hold: 0.05,                      // how far past the cut the clip is taken: his arm still out after it
  blend: 0.3,                      // and how long that takes to become a fall
});

const aerial = (action) => action?.id === 'one_hit_of_wonders' && action.phase === 'active' && action.oneHit?.form === 'aerial';

/** When the wave leaves a knight who is winding it up in the air: as the host has it, or will (commitOneHitAttack). */
export function hurlAt(action) {
  if (Number.isFinite(action?.oneHit?.waveAt)) return action.oneHit.waveAt;
  return Math.max(action.commitAt + ONE_HIT_RULES.aerialWaveLeastSec, (action.startedAt ?? action.commitAt - disasterWindupSec(action)) + ONE_HIT_RULES.aerialWaveSec);
}

/** How far round he is from his aim, winding up to the throw (0, or behind it: it comes to 0 as the wave leaves). */
export function hurlWinding(action, nowSec) {
  if (!Number.isFinite(action?.commitAt) || !(action.phase === 'active' ? aerial(action) : (action.preparedTiers?.gale ?? 0) >= 2)) return 0;
  const teleported = Number.isFinite(action.teleportHoldAt), at = hurlAt(action);
  const way = teleported ? HURL.arrived : HURL.wound, seconds = teleported ? at - action.commitAt : way.seconds;
  const u = 1 - (at - nowSec) / Math.max(0.05, seconds);
  return u <= 0 ? 0 : -TAU * way.turns * (1 - Math.min(1, u) ** way.bend);
}

/**
 * The wave gone: { at, left, rate }, how much of a turn he has still to go through, and how fast he is going. Let go
 * early (a second press), he was only part-way round: he comes on through his aim from there.
 */
export function hurlLoosed(action) {
  if (!aerial(action) || !action.oneHit.waveLaunched || !Number.isFinite(action.oneHit.waveLaunchedAt)) return null;
  const at = action.oneHit.waveLaunchedAt, behind = ((-hurlWinding(action, at) % TAU) + TAU) % TAU;
  return { at, left: behind < HURL.least ? behind + TAU : behind, rate: HURL.rate };
}
