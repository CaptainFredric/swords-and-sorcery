// How long an All-Natural Disaster has the knight's body. The host's action runs on well after the blow (its waves, its
// lockout), but once he has landed it he is a man standing up, and when he walks he walks: held to the action's end he
// slid about in the slam's last pose.
import { CRAWL, lightningArrivalGag } from '../../shared/src/disasterGags.mjs';

export const DISASTER_CLIPS = Object.freeze({
  ground: Object.freeze({ clip: 'AllNatural_Ground_DualSpin_Slam', contact: 0.983, duration: 1.44 }),
  fast: Object.freeze({ clip: 'AllNatural_FastLightning_DualSpin_Slam', contact: 0.6, duration: 0.92 }),
  arrival: Object.freeze({ clip: 'AllNatural_Lightning_Arrival_Slam', contact: 0.19, duration: 0.85 }),
  aerial: Object.freeze({ clip: 'AllNatural_Aerial_Vortex_Wave', contact: 1.1, duration: 1.25 }),
  chargeGround: Object.freeze({ clip: 'AllNatural_Lightning_Charge_Ground', duration: 0.8 }),
  chargeAir: Object.freeze({ clip: 'AllNatural_Lightning_Charge_Air', duration: 0.8 }),
  arrivalGag: Object.freeze({ clip: 'AllNatural_Lightning_Faceplant_PopUp', duration: 1.35 }),
  arrivalGagBack: Object.freeze({ clip: 'AllNatural_Lightning_FlatDrop_PopUp', duration: 1.35 }),
  crawl: Object.freeze({ clip: CRAWL.clip, contact: CRAWL.contact, duration: CRAWL.duration }),
});

/** Where the blow has landed: { since, left } seconds from it and to the end of what is shown of it, or null before. */
export function disasterLanded(player, nowSec) {
  const action = player?.ultimateState;
  if (action?.id !== 'one_hit_of_wonders' || action.phase !== 'active' || !Number.isFinite(action.commitAt)) return null;
  const form = action.oneHit?.form, tiers = action.oneHit?.tiers ?? action.preparedTiers ?? {}, C = DISASTER_CLIPS;
  if (form === 'plunge') return null;
  if (form === 'aerial') {
    if (!action.oneHit.waveLaunched) return null;
    const since = Math.max(0, nowSec - (action.oneHit.waveLaunchedAt ?? nowSec));
    return { since, left: C.aerial.duration - C.aerial.contact - since };
  }
  const since = Math.max(0, nowSec - action.commitAt), teleported = Number.isFinite(action.teleportHoldAt);
  const gag = teleported ? lightningArrivalGag(player, action) : action.gag;
  const shown = gag === 'crawl' ? CRAWL.duration - CRAWL.contact + (teleported ? CRAWL.arrivalLead : 0)
    : gag === 'back' ? C.arrivalGagBack.duration : gag === 'face' ? C.arrivalGag.duration
      : teleported ? C.arrival.duration - C.arrival.contact
        : tiers.lightning >= 1 ? C.fast.duration - C.fast.contact : C.ground.duration - C.ground.contact;
  return { since, left: shown - since, gag: gag || null };
}

/** Whether the body is his again: the blow and its recovery shown, or (moving, a joke aside) up off the floor. */
export function disasterOver(player, nowSec) {
  const landed = disasterLanded(player, nowSec);
  if (!landed) return false;
  if (landed.left <= 1 / 60) return true;
  if (!landed.gag || Math.hypot(player.velocity?.x ?? 0, player.velocity?.z ?? 0) <= 0.8) return false;
  // (scrambling up into a run, rather than sliding along in the getting up)
  const teleported = Number.isFinite(player.ultimateState.teleportHoldAt);
  const upAt = landed.gag === 'crawl' ? CRAWL.downUntil - CRAWL.contact + (teleported ? CRAWL.arrivalLead : 0) : CRAWL.arrivalDownSec;
  return landed.since >= upAt;
}
