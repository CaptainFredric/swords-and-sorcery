// The All-Natural Disaster's jokes, decided once and the same everywhere (the server, my prediction and every client):
// from who the knight is and when it happened, never from a die each side throws for itself.
//
//   the arrival's (Full Lightning, on the ground): now and then the knight lands on his face or flat on his back
//     instead of slamming. Only how it looks: the strike, its timing and its reach are the same.
//   the crawl: rarely, the whole wind-up is something else. He drops flat like a wounded soldier, drags himself a little
//     way, lifts his sword a hand's breadth by the hilt and pats it on the ground; the disaster answers in full, on the
//     same beat as ever. This one is not only looks: while he is down he IS down (body.mjs: POSTURES.prone), so what
//     passes over a man on the floor passes over him. Neither he nor anyone chooses it.

// How often a Full Lightning ground arrival is a joke instead of the slam. The odds follow the aim the player held: a
// near-instant release (a panicked blink) half the time; otherwise a short aim rarely and a long, greedy charge more
// and more often. (The rates are first guesses, for playtesting.)
export const ARRIVAL_GAG_ODDS = Object.freeze({ tapSec: 0.2, tap: 0.5, base: 0.08, longSec: 3, long: 0.5 });

export const CRAWL = Object.freeze({
  clip: 'AllNatural_Crawl_Pat',
  // an ordinary ground wind-up (no Full Gale; no Lightning, whose shortened wind-up leaves no time to lie down)
  chance: 0.08,
  // the clip's own times (tools/assets/build-disaster-crawl.mjs), seconds: the hilt at its highest, the hilt on the
  // ground (the commit), and standing again
  raised: 0.8, contact: 0.92, duration: 2.05,
  // he is down on the floor between these
  downFrom: 0.2, downUntil: 1.58,
  // an arrival has no wind-up: he is simply there, on the floor, the hilt already up, and pats it down this much later
  arrivalLead: 0.08,
  // how much of a run he manages down there (the wind-up's own slowness, kept until he is up)
  move: 0.35,
  // going anywhere down there he crawls (tools/assets/build-low-gaits.mjs), his sword arm his own only for the pat
  loop: 'AllNatural_Crawl_Loop', patFrom: 0.5, patUntil: 1.16,
  // asked for: crouching as it begins (or this soon after), or as he arrives, he nearly always does it this way
  crouched: 0.9, crouchWithin: 0.2,
  // an arrival on his face or his back: how long he is down there before his legs are any use to him
  arrivalDownSec: 0.75,
});

const finite = (value, fallback) => (Number.isFinite(value) ? value : fallback);
let arrivalOverride = null, crawlOverride = null;
const share = (chance) => (chance === null || chance === undefined ? null : Math.max(0, Math.min(1, Number(chance) || 0)));
/** For previews, captures and tests: 0 never, 1 always; null returns to the real odds. */
export function setLightningArrivalGagChance(chance) { arrivalOverride = share(chance); }
export function setCrawlGagChance(chance) { crawlOverride = share(chance); }

/** An arrival's odds of being a joke, its aim held this long (seconds). */
export function lightningArrivalGagOdds(heldSec) {
  const held = Math.max(0, Number(heldSec) || 0), o = ARRIVAL_GAG_ODDS;
  if (held < o.tapSec) return o.tap;
  const t = Math.min(1, (held - o.tapSec) / (o.longSec - o.tapSec));
  return o.base + (o.long - o.base) * t * t * (3 - 2 * t);
}

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Whether this arrival is a joke, and which: 'face', 'back', 'crawl' or false. Never with Full Gale (its infusion owns
 * the landing). From the player, the commit time and the held aim alone, so every client draws the same knight.
 */
export function lightningArrivalGag(player, action) {
  if (((action?.oneHit?.tiers ?? action?.preparedTiers ?? {}).gale ?? 0) >= 2) return false;
  const commitAt = finite(action?.commitAt, 0);
  const h = hash(`${player?.id ?? ''}:${Math.round(commitAt * 1000)}`);
  // (crouching as he arrived: the host's word, with the action)
  if (action?.crouched && arrivalOverride === null && h / 4294967296 < CRAWL.crouched) return 'crawl';
  const chance = arrivalOverride ?? lightningArrivalGagOdds(commitAt - finite(action?.teleportHoldAt, commitAt));
  if (!(chance > 0)) return false;
  if (!(h / 4294967296 < chance)) return false;
  // which way he lands: evenly between the three (the hash's low end, independent of the odds)
  return ['face', 'back', 'crawl'][h % 3];
}

/** The server's roll as an ordinary ground wind-up begins: whether it is the crawl. */
export function crawlWindup(player, { startedAt, tiers = {}, grounded = true, crouched = false } = {}) {
  if (!grounded || (tiers.gale ?? 0) >= 2 || (tiers.lightning ?? 0) >= 1) return false;
  const chance = crawlOverride ?? (crouched ? CRAWL.crouched : CRAWL.chance);
  return chance > 0 && hash(`crawl:${player?.id ?? ''}:${Math.round(finite(startedAt, 0) * 1000)}`) / 4294967296 < chance;
}

/** Where in the crawl's clip this action is (seconds), or null when it is not one. `action`: the ultimate's state. */
export function crawlClipTime(player, action, nowSec) {
  if (action?.id !== 'one_hit_of_wonders') return null;
  const since = nowSec - finite(action.commitAt, Infinity);
  if (action.gag === 'crawl') {
    if (action.phase === 'startup') {
      // (a held release waits with the hilt up)
      return Math.max(0, Math.min(action.groundRelease ? CRAWL.raised : CRAWL.contact - 1 / 60, CRAWL.contact + since));
    }
    return action.oneHit?.form === 'ground' ? Math.min(CRAWL.duration, CRAWL.contact + Math.max(0, since)) : null;
  }
  if (action.phase !== 'active' || action.oneHit?.form !== 'ground' || !Number.isFinite(action.teleportHoldAt)) return null;
  return lightningArrivalGag(player, action) === 'crawl' ? Math.min(CRAWL.duration, CRAWL.contact - CRAWL.arrivalLead + Math.max(0, since)) : null;
}

/** What he can do about it down there: crawl. (The server's movement and my own prediction read the same intent.) */
export function crawlIntent(input = {}) {
  return { ...input, forward: (input.forward ?? 0) * CRAWL.move, right: (input.right ?? 0) * CRAWL.move, sprint: false, jump: false, dash: false, crouch: false };
}

/** Whether he can only crawl just now: down on the floor, or just landed on his face or his back. */
export function crawlingOnly(player, nowSec) {
  if (crawlingProne(player, nowSec)) return true;
  const action = player?.ultimateState;
  return Boolean(player?.alive) && action?.id === 'one_hit_of_wonders' && action.phase === 'active' && action.oneHit?.form === 'ground' && Number.isFinite(action.teleportHoldAt)
    && nowSec - action.commitAt < CRAWL.arrivalDownSec && ['face', 'back'].includes(lightningArrivalGag(player, action));
}

/** Whether the knight is down on the floor just now (the server's body, and my own as I predict it). */
export function crawlingProne(player, nowSec) {
  if (!player?.alive || player.grounded === false) return false;
  const at = crawlClipTime(player, player.ultimateState, nowSec);
  return at !== null && at >= CRAWL.downFrom && at < CRAWL.downUntil;
}
