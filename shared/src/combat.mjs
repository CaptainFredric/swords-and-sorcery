import { CHAMPION_SWING } from './champion.mjs';
// A knight's health comes back once nothing has hurt them for a moment: after `delaySec`, at `perSec`.
export const HEALTH_REGEN = Object.freeze({ delaySec: 6, perSec: 10 });

export const GAME = Object.freeze({
  maxHealth: 100,
  // a sword blow lands for between these: the cleanest for the most, a genuinely glancing one for the least (four
  // clean hits fell a full-health Spellblade; a spell can stand in for one)
  swordDamage: 30,
  swordGlance: 19,
  // a sword blow struck at the elevated level (DAMAGE_LEVELS): above the ordinary curve altogether (Sunder All That
  // Rusts strikes at it; three such blows fell a full-health Spellblade, which no three ordinary ones can)
  swordElevated: 34,
  swordRange: 2.75,
  // the guard's capacity and what a blow costs it are per kind of knight: GUARD_PROFILES below
  parryWindowMs: 180,
  parryStaggerMs: 450,
  guardBreakStaggerMs: 700,
  dashCooldownSec: 5,
});

// Current Spellblade chain timing (tuning, not doctrine): seconds from the chain's start to each strike's contact.
// The server's strike resolution and the first-person presentation both derive from these values.
export const SWORD_STRIKE_TIMES = Object.freeze([0.4, 1.1, 1.8]);

// How the chain is driven: a press starts one with its first strike committed; each later strike is committed at its
// `start` only if the button is still held then, or was pressed again during the strike before it. Letting go
// mid-swing lets that swing finish and commits no more; the chain ends where the next strike would have begun. After
// the last strike's contact, a held (or pressed again) button starts another chain `restart` seconds later. Server
// (shared/sim/combat.mjs) and first-person arms (client WeaponView) run the same rule, for mouse, touch and bots alike.
export const SWORD_CHAIN = Object.freeze({
  starts: Object.freeze([0, 0.72, 1.44]),
  restart: 0.28,
});

// The chain's two forms. Each strike of a chain is one of the sword's three cuts (`kind`: 0 the forehand, high right to
// low left; 1 the backhand, low left rising to high right; 2 the chop, straight down): the blade swept (blade.mjs
// bladeDirection), the contact judged (bladeHeatmap.mjs) and the body drawn by the cut, not by its place in the chain.
// The falling chain opens with the forehand; the rising chain opens with the backhand from the low left and comes back
// down with the forehand. Both end on the chop, and both keep the chain's timing (SWORD_STRIKE_TIMES, SWORD_CHAIN).
export const SWORD_CHAINS = Object.freeze([
  Object.freeze({ id: 'falling', kinds: Object.freeze([0, 1, 2]) }),
  Object.freeze({ id: 'rising', kinds: Object.freeze([1, 0, 2]) }),
  // Spells & Chivalry's own (never one an ordinary chain takes in turn: nextChainVariant)
  Object.freeze({ id: 'chivalry', kinds: Object.freeze([3, 4, 5]) }),
]);

// Spells & Chivalry's chain: three strikes, each with a power of its own, on the ordinary chain's clock.
//   3, the long stab: the blade thrown straight out along the aim, and drawn on past its point: farther than any cut
//      reaches, as narrow as the blade is, and through everyone in line;
//   4, the elemental slash: from the left right across to the right, live the whole way, carrying the spell in hand,
//      through everyone in the arc of it;
//   5, the spin: on round from where the slash ends, once, level: everyone about the knight is cut once, and while it
//      goes round nothing physical comes at them from behind (chivalryParries).
// Each cuts a knight once at most. A Guard, a shield or a ward saves whoever holds it and nobody else; a parry stops the
// stab or the slash there and then (combat.mjs sweepStrike). A wall shelters whoever is behind it from all three.
export const CHIVALRY_CHAIN = 2;
export const STAB = 3;
export const ELEMENTAL_SLASH = 4;
export const SPIN = 5;
export const CHIVALRY_STRIKES = Object.freeze({
  // from: how far out the blade already reaches as it goes live; reach: at the contact (m from the eyes; an ordinary cut
  // goes 2.35: blade.mjs BLADE); steel: how far the sword itself goes (past it there is only light, which no wall stops
  // or rings: it only hides who is behind it). The stab stays out a while (`live`): whoever steps into it is caught too
  [STAB]: Object.freeze({ id: 'stab', early: 0.07, live: 0.1, late: 0.11, from: 0.8, reach: 4.4, steel: 2.35 }),
  [ELEMENTAL_SLASH]: Object.freeze({ id: 'elemental', early: 0.09, live: 0.11, late: 0.11, reach: 2.8, steel: 2.35 }),
  // one whole turn in `turnSec`, crossing the aim at the contact; droopDeg: how far the blade lies below level;
  // leanDeg: the most it leans with the aim; shove: m/s outward
  [SPIN]: Object.freeze({ id: 'spin', early: 0.34, live: 0.11, late: 0.11, reach: 2.8, steel: 2.35, turnSec: 0.45, droopDeg: 9, leanDeg: 20, shove: 3.2 }),
});

/** A strike's stretch about its contact (seconds): live from `early` before it to `live` after; its blade moves until `late`. */
export function strikeSpan(kind, slam = false) {
  if (!slam && CHIVALRY_STRIKES[kind]) return CHIVALRY_STRIKES[kind];
  return slam ? SLAM_SPAN : ORDINARY_SPAN;
}

/** Which cut strike `strike` of a chain of form `variant` is (0 forehand, 1 backhand, 2 chop). */
export function strikeKind(variant, strike) {
  return (SWORD_CHAINS[variant] ?? SWORD_CHAINS[0]).kinds[strike] ?? strike;
}

// Which form a chain takes, decided the same way by the server and by the arms ahead of it (no word needed): each chain
// takes the other form from the one before it, however that one ended (run through, let go, or broken off). So the
// sword never opens the same way twice running: a forehand chain, then one opening with the backhand from the low
// left, then the forehand again, whether the button is held through or pressed afresh (the playtest: "tired of seeing
// the same slash from the right to the left, startup, each and every single time"). The first chain of a life opens
// with the forehand.
export const CHAIN_RUN_GRACE = 0.25;

/** The form of a chain begun at `startAt`, after `previous` ({ variant, restartAt }: the chain before it, or null). */
export function nextChainVariant(previous, startAt) {
  if (!previous || !Number.isInteger(previous.variant)) return 0;
  return previous.variant === 0 ? 1 : 0;
}

// A champion's strikes (champion.mjs): from its beginning until its blade has gone by (SETTLES past the contact) a strike
// takes only a share of an ordinary one's time, and the rest of its time is the gap before the next. The chain's own clock
// is as ever; only its pace changes, twice a strike, so whatever is timed or posed by that clock goes with it.
const SETTLES = 0.11;
// Retiming begins only after the live sweep. Fit three cuts before the next downbeat.
export function recovery(strike, at, pace, zero, quick) {
  const { every, tap, paces } = CHAMPION_SWING;
  const next = (strike + 1) % 3;
  const lead = (SWORD_STRIKE_TIMES[next] - SWORD_CHAIN.starts[next]) * paces[next];
  const contact = quick ? at - SETTLES * pace + tap :
    zero + every * Math.ceil((at + lead + .02 - zero) / every - 1e-8);
  const start = contact + (next ? 0 : every) - lead;
  const span = (SWORD_CHAIN.starts[strike + 1] ?? SWORD_STRIKE_TIMES[2] + SWORD_CHAIN.restart) - SWORD_STRIKE_TIMES[strike] - SETTLES;
  return { pace: (start - at) / span, contact: next ? contact : contact + every - CHAMPION_SWING.cuts * CHAMPION_SWING.interval };
}
/** The pace of the chain's clock in strike `strike` of a champion's chain, before its blade has gone by or after. */
export function swiftPace(strike, settled, base = 1, swing = CHAMPION_SWING) {
  const pace = swing.paces[strike] ?? 1; if (!settled) return base * pace;
  const gone = SWORD_STRIKE_TIMES[strike] + SETTLES, next = SWORD_CHAIN.starts[strike + 1] ?? SWORD_STRIKE_TIMES[2] + SWORD_CHAIN.restart;
  return base * (swing.every - pace * (gone - SWORD_CHAIN.starts[strike])) / (next - gone);
}
/**
 * How far on a champion's chain is, from what is told of it ({ attackStartedAt, attackPace, attackCommitted }) at some
 * moment before `now`: the strike it was told in the middle of may have gone by since, and its gap begun.
 */
export function swiftAge({ attackStartedAt, attackPace = 1, attackCommitted = 1 }, now) {
  const strike = Math.max(0, attackCommitted - 1), age = (now - attackStartedAt) / attackPace, share = CHAMPION_SWING.paces[strike] ?? 1, gone = SWORD_STRIKE_TIMES[strike] + SETTLES;
  if (attackPace >= 1 || !(age > gone)) return age; // (at a pace of 1 or more it is in its gap already)
  return gone + (now - attackStartedAt - attackPace * gone) / swiftPace(strike, true, attackPace / share);
}
/** When strike `strike` of the chain a knight's told of has its contact (a champion's, gone by, at the pace it went by at). */
export function strikeContact(player, strike) {
  const { attackStartedAt, attackPace = 1, attackCommitted = 1 } = player;
  if (!player.ultimateState?.champion || player.attackVariant !== CHIVALRY_CHAIN || attackPace < 1 || strike !== attackCommitted - 1) return attackStartedAt + attackPace * SWORD_STRIKE_TIMES[strike];
  return attackStartedAt + attackPace * (SWORD_STRIKE_TIMES[strike] + SETTLES) - swiftPace(strike, false) * SETTLES;
}
/** When the strike after `spent` of them would begin in a champion's chain: clock { startedAt, pace, settled, base }. */
export function swiftDue({ startedAt, pace, settled, base = 1 }, spent) {
  const next = SWORD_CHAIN.starts[spent] ?? SWORD_STRIKE_TIMES[2] + SWORD_CHAIN.restart; if (settled >= spent) return startedAt + pace * next;
  const gone = SWORD_STRIKE_TIMES[spent - 1] + SETTLES; return startedAt + pace * gone + swiftPace(spent - 1, true, base) * (next - gone);
}

/**
 * What a chain does next, `elapsed` seconds in: { kind: 'land', strike } (a committed strike lands), { kind: 'commit',
 * strike } (the next strike's swing would begin: it is committed if wanted, or the chain ends), or null when nothing is
 * due. chain: { committed, landed } (how many strikes so far; settled: in a champion's, how many have gone by altogether:
 * { kind: 'settle', strike }, and the gap begins).
 */
export function nextChainStep({ committed, landed, settled = Infinity }, elapsed) {
  if (settled < landed) { const at = SWORD_STRIKE_TIMES[landed - 1] + SETTLES; return elapsed + 1e-9 < at ? null : { kind: 'settle', strike: landed - 1, at }; }
  const contact = landed < committed ? SWORD_STRIKE_TIMES[landed] : Infinity;
  const begin = committed < SWORD_STRIKE_TIMES.length ? SWORD_CHAIN.starts[committed] : Infinity;
  const at = Math.min(contact, begin);
  if (!Number.isFinite(at) || elapsed + 1e-9 < at) return null;
  return contact <= begin ? { kind: 'land', strike: landed, at } : { kind: 'commit', strike: committed, at };
}

// Sword contact. A strike is live for a short stretch around its contact, its blade sweeping through the strike's arc
// in the attacker's view (the first two strikes across, the third straight down; shared/src/blade.mjs has the blade
// itself). The first knight the blade passes through takes the blow, unless something solid stops the blade first.
// How cleanly it lands is one thing: how far off the attacker's aim the knight was as the blade met them (blade.mjs,
// AIM_QUALITY): 1 dead centre, 0 clipped by the edge of the swing; a legal hit always lands (swordDamageFor: between
// GAME.swordGlance and GAME.swordDamage). No moment of the swing is sweeter than another.
// How hard two knights meet (their closing speed) is separate: it adds to the physical impact (knockback, pressure
// on a guard, the stagger of a broken one), never to the damage. Current tuning; the server resolves it
// (shared/sim/combat.mjs) and the first-person sweep is timed from the same window.
export const MELEE_CONTACT = Object.freeze({
  // the blade's whole swing around its contact (seconds before, after): how it moves (blade.mjs bladeDirection)
  window: Object.freeze({ early: 0.09, late: 0.11 }),
  // of that, only the driven part can land. A knight is met until `follow` seconds past the contact (the blade about
  // thirty degrees beyond the aim); the world stops the blade only up to the contact (`worldFollow` past it: one step
  // of the sweep). After that the sword is only swinging through, leaning away to the side: it lands on nothing and
  // rings off nothing. (A Sundering slam is driven all the way down: its whole swing is live.)
  follow: 0.045,
  worldFollow: 0.012,
  // which way each strike's blade crosses the arc: +1 from its right to its left, -1 left to right, 0 top to bottom
  // (then Chivalry's: the stab along the aim, the slash and the spin left to right)
  sweep: Object.freeze([1, -1, 0, 0, -1, -1]),
  // closing speed (m/s) that counts as a full-tilt collision, and what it adds at full tilt
  closingFull: 8,
  impactKnockback: 0.6,
  impactGuard: 0.3,
  impactBreakStagger: 0.3,
});

const ORDINARY_SPAN = Object.freeze({ early: MELEE_CONTACT.window.early, live: MELEE_CONTACT.follow, late: MELEE_CONTACT.window.late });
const SLAM_SPAN = Object.freeze({ early: MELEE_CONTACT.window.early, live: MELEE_CONTACT.window.late, late: MELEE_CONTACT.window.late });

/** How hard two bodies met: 0 (standing, or parting) to 1 (a full-tilt collision), from their closing speed. */
export function closingImpact(closingSpeed, contact = MELEE_CONTACT) {
  return Math.max(0, Math.min(1, (Number(closingSpeed) || 0) / contact.closingFull));
}

// A cut's tempo. Every press begins a full cut; let go of at once (a tap), it is snapped into a quick one there and
// then: sooner to land and sooner followed, lighter on whoever it meets. Held, it goes on as the full one. Decided a
// strike at a time, by the press that asked for it, the same way by the server and by the arms ahead of it. Sundering
// slams and Spells & Chivalry's own strikes have only the one tempo. Current tuning (provisional).
export const SWORD_TEMPO = Object.freeze({
  tapSec: 0.18,    // a press let go within this is a tap
  quickPace: 0.72, // a quick cut's share of the time a full one takes
  damage: 24,      // the most a quick cut does (GAME.swordDamage is a full one's; the least is the same)
  weight: 0.5,     // of a full cut's cost to a guard, shove and stagger
});

/** A chain's clock ({ startedAt, pace }) changed to another pace at `at`, so that it is exactly as far on there as it was. */
export function retimeChain({ startedAt, pace = 1 }, at, to) {
  return { startedAt: at - (at - startedAt) / pace * to, pace: to };
}

/** The damage a sword hit of this quality does: a glancing one the least, the cleanest the most. */
export function swordDamageFor(quality, quick = false) {
  const q = Math.max(0, Math.min(1, Number.isFinite(quality) ? quality : 1));
  return Math.round(GAME.swordGlance + ((quick ? SWORD_TEMPO.damage : GAME.swordDamage) - GAME.swordGlance) * q);
}

// The level a blow is struck at, apart from how cleanly it was caught: `normal` follows the contact-quality curve
// (swordDamageFor); `elevated` stands above that curve altogether (GAME.swordElevated), whatever the contact. Nothing
// random decides it: something grants it (today, only Sunder All That Rusts).
export const DAMAGE_LEVELS = Object.freeze({ normal: 'normal', elevated: 'elevated' });

/** A sword blow's damage: by its contact quality at the normal level; the elevated level's own. */
export function swordDamage({ quality, level = DAMAGE_LEVELS.normal, quick = false }) {
  return level === DAMAGE_LEVELS.elevated ? GAME.swordElevated : swordDamageFor(quality, quick);
}

// A blow's physical force, apart from its damage: how cleanly it caught (quality, 0..1) and how hard the two were
// closing (impact, closingImpact: 0..1). The shove, the weight on a guard and the stagger all come from it.
export const MAX_FORCE = Object.freeze({ quality: 1, impact: 1 });

/** How forceful a sword blow was, 0..1: a glancing touch at a standstill a fifth, a clean blow at full tilt all of it. */
export function swordForce({ quality = 1, impact = 0 } = {}) {
  const q = Math.max(0, Math.min(1, quality));
  const i = Math.max(0, Math.min(1, impact));
  return 0.2 + 0.4 * q + 0.4 * i;
}

// Guard stamina, as data. Each kind of knight carries a guard of some capacity, and every sword blow it absorbs costs
// a share of it: a normal blow takes a little over a fifth of a full Spellblade's bar (the fifth breaks it). A future
// class with a heavier or lighter guard, or one that pays more or less per blow, is a new row here, not new guard logic.
export const GUARD_PROFILES = Object.freeze({
  spellblade: Object.freeze({ capacity: 100, blockShare: 0.22 }),
});

/** The guard profile for a kind of knight (the Spellblade's when there is no such kind). */
export function guardProfile(kind) {
  return GUARD_PROFILES[kind] ?? GUARD_PROFILES.spellblade;
}

/** What one automatic parry of Spells & Chivalry's costs its guard: half a block (a group can wear it down). */
export function automaticParryCost(profile = GUARD_PROFILES.spellblade) {
  return guardBlockCost(profile) / 2;
}

/** What one absorbed sword blow costs a guard of this profile. */
export function guardBlockCost(profile = GUARD_PROFILES.spellblade) {
  return Math.round(profile.capacity * profile.blockShare * 100) / 100;
}

export function getSwordStrikeIndex(elapsedSec) {
  let result = -1;
  for (let i = 0; i < SWORD_STRIKE_TIMES.length; i += 1) {
    if (elapsedSec + 1e-9 >= SWORD_STRIKE_TIMES[i]) result = i;
  }
  return result;
}

/**
 * A sword blow on a guard. pressure: how hard it bears on the guard (1 a clean blow at a standstill; a glancing blow
 * less, a full-tilt collision more): it scales what the block costs. impacts: how many blows' worth it lands as (one;
 * a Sundering blow two): the guard pays for each, and it is still one blow.
 */
export function resolveSwordVsGuard({ guarding, guardAgeMs, stamina, profile = GUARD_PROFILES.spellblade, pressure = 1, impacts = 1 }) {
  if (!guarding) return { kind: 'hit', staminaAfter: stamina };
  if (guardAgeMs <= GAME.parryWindowMs) return { kind: 'parry', staminaAfter: stamina };
  const staminaAfter = Math.max(0, stamina - guardBlockCost(profile) * Math.max(0, pressure) * Math.max(1, impacts));
  return { kind: staminaAfter <= 1e-9 ? 'guardBreak' : 'block', staminaAfter };
}

export function isCooldownReady(nowSec, readyAtSec) {
  return nowSec >= readyAtSec;
}
