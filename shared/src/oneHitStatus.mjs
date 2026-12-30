// All-Natural Disaster: what the blow leaves behind. Pure rules for its statuses and its ground field; the room
// (shared/sim/combat.mjs) is what applies them, on the server and in the local host alike.
//
// The grounded blow leaves one field where it landed. It is strongest as it lands and runs down evenly to nothing
// over four seconds; everything it does is scaled by what is left of it, so a knight can see it fading and know what
// stepping into it now would cost:
//   every field: Shaken recovers more slowly inside it, and HP lost inside it takes Guard stamina with it;
//   Full Frost:  it chills whoever stands in it, less and less;
//   Full Lightning: touching it passes on Shocking Conduct, by how much of the knight is in it;
//   Full Fire keeps its own burning ground (the room's burn zones), which licks less as it dies down.
//
// Statuses, each decaying over the same four seconds:
//   Shocking Conduct: a potential of up to 12 HP held by the knight who was struck. Their own next melee blow that
//     would really land is stopped before it does and the potential left is discharged into them instead.
//   Blustered: the knight's fighting facing (sword, guard) turns only so fast; the look itself is never slowed.
import { ONE_HIT_STATUS_SECONDS } from './oneHitInfusions.mjs';
import { ONE_HIT_FIRST_INFUSION_DAMAGE } from './oneHitOfWondersRules.mjs';
import { wakeContact } from './oneHitTrail.mjs';
import { pieceAura } from './disasterpiece.mjs';

export const ONE_HIT_FIELD = Object.freeze({
  seconds: ONE_HIT_STATUS_SECONDS,   // a field of a blow with no infusions
  perElementSec: 0.3,      // and this much longer for every distinct element the blow carried (Half or Full: one)
  vertical: 1.25,          // feet within this of the field's ground are in it
  bodyRadius: 0.4,         // a knight's own breadth, for how much of them is inside
  frostDepth: 0.35,        // the slow at the heart of a fresh Frost field (the direct hit's own)
  frostLingerSec: 0.6,     // a chill picked up in the field lasts this long after the last contact
  shakenStep: 0.15,        // similarly, a newly entering knight gets only deeper Shaken, never infinite reapplications
  airSeconds: 1.15,       // a midair termination loses pressure much faster than broken ground
  trailSeconds: 2.4,      // a trail in the air, counted from when the last of it is laid
  trailPerElementSec: 0.25,
  airPerElementSec: 0.08, // still brief when fully infused: at most 1.55 seconds
});

// What is gathering round him as he charges is at work the whole time on whoever stands in it, each element by its own
// means, and every one of them well under what the Disaster itself leaves (by stage: none, Half, Full). It is close to him
// and gone as they step out of it: held for ever it is a place not to stand, not a way to win.
export const ONE_HIT_CHARGE_AURA = Object.freeze({
  radius:1.9,bodyRadius:.35,vertical:1.6,
  fullSec:2.5,fadeSec:12.0,                          // stays full through wind-up & initial aim, then degrades over 12s (Steel ward does NOT decay)
  fire:Object.freeze([0,1,2]),everySec:.6,          // a lick this often (the burning ground: 3 every half second)
  frostDepth:Object.freeze([0,.16,.24]),frostSeconds:.6,
  galeSeverity:Object.freeze([0,.38,.55]),
  conductPotential:Object.freeze([0,4,6]),
});

/** Strength remaining in the passive charge aura (1 through `fullSec`, then linear fade to 0 over `fadeSec`). Steel's ward is independent. */
export function oneHitAuraLeft(state, nowSec, rules = ONE_HIT_CHARGE_AURA) {
  if (state?.piece) return pieceAura(state.piece, nowSec);
  if (!state || state.id !== 'one_hit_of_wonders' || state.phase !== 'startup') return 0;
  const startedAt = Number.isFinite(state.startedAt) ? state.startedAt : nowSec;
  const age = Math.max(0, nowSec - startedAt);
  if (age <= rules.fullSec) return 1;
  return Math.max(0, 1 - (age - rules.fullSec) / rules.fadeSec);
}

export const ONE_HIT_CONDUCT = Object.freeze({
  potential: ONE_HIT_FIRST_INFUSION_DAMAGE.lightning, // 12
  seconds: ONE_HIT_STATUS_SECONDS,
});

export const ONE_HIT_BLUSTER = Object.freeze({
  seconds: ONE_HIT_STATUS_SECONDS,
  turnRate: 1.05,          // fresh wind: ~60 degrees/s body rotation; the camera stays unrestricted.
  free: 0.05,              // below this much of it left, the facing is the look again
  knockback: 2.5,          // Half Gale's shove, as a share of the plain blow's (about a metre and three quarters, not 0.7)
});

// Steel takes nothing extra from a Guard (the Disaster's own 40 for a guarded blow is all a Guard pays).
export const ONE_HIT_STEEL = Object.freeze({
  // the radial fracture: arms all the way round, evenly (Half), more and further (Full)
  arms: Object.freeze({ 1: Object.freeze({ count: 8, reach: 6.2 }), 2: Object.freeze({ count: 12, reach: 7.6 }) }),
  fissureShaken: Object.freeze({ core: 0.8, trail: 0.5 }),
});

// Fire's first infusion is reach: a wider blow that also goes up, and a sword wave that catches a body's breadth
// further out on every side. (It is no burn: only Full Fire's ground burns.)
export const ONE_HIT_REACH = Object.freeze({
  radius: 3.4, up: 2.6, down: 2.6,                       // the ordinary grounded blow
  fire: Object.freeze({ radius: 4.6, up: 3.5 }),         // with Fire
  frontExtension: 0.32, // a broad, smoothly forward-expanded impact, not a cone that erases the sides/back
  wave: 0.9, waveFire: 1.85,                              // how near the travelling wave's line a body's middle must be
  terminal: 2.2, terminalFire: 4.0,                      // where the wave ends: its landing gust, or Fire's explosion
});

// Frost's first infusion is time: the decisive contact stays open this much longer for a knight it has not yet met.
export const ONE_HIT_FROST_LINGER_SEC = 0.3;

// Fire and Gale together: the shove is by where the struck knight stood in the blast. From its heart they are thrown
// the whole way; at its edge only this share of it, so that what is thrown tends to come down inside the fire.
export const ONE_HIT_FIRE_GALE = Object.freeze({ edgeShare: 0.1 });

/** How many distinct elements a blow carries (a Half or a Full stage is one). */
export function distinctElements(tiers = {}) {
  return ['fire', 'frost', 'gale', 'lightning', 'steel'].filter((element) => Number(tiers[element] ?? 0) >= 1).length;
}

/** How long every persistent field of a blow with these stages lasts: four seconds, and 0.3 more for each element. */
export function fieldSeconds(tiers = {}, rules = ONE_HIT_FIELD) {
  return rules.seconds + rules.perElementSec * distinctElements(tiers);
}

/** Short, free-floating residual pressure, never as long as damaged ground. */
export function airFieldSeconds(tiers = {}, rules = ONE_HIT_FIELD) {
  return rules.airSeconds + rules.airPerElementSec * distinctElements(tiers);
}

/** The trail left in the air behind a wave or a lightning step: longer than a gust, shorter than broken ground. */
export function trailSeconds(tiers = {}, rules = ONE_HIT_FIELD) {
  return tiers.steel === 2 ? fieldSeconds(tiers) : rules.trailSeconds + rules.trailPerElementSec * distinctElements(tiers);
}

/** The grounded blow's reach for these stages: { radius, up, down } about where it landed. */
export function groundReach(tiers = {}, rules = ONE_HIT_REACH) {
  return (tiers.fire ?? 0) >= 1 ? { radius: rules.fire.radius, up: rules.fire.up, down: rules.down } : { radius: rules.radius, up: rules.up, down: rules.down };
}

/**
 * The ground slam's continuous, forward-biased radial boundary. Retain the
 * entire original circle; add up to 32% reach toward the Spellblade's REAL
 * fighting facing at the moment the blade strikes the ground. Diagonal
 * directions receive a smooth part of that extension; sideways and backward
 * stay at base radius. The same pure rule drives impact damage, lingering
 * Frost, Full Fire ground damage, status fields and visible ground marks.
 *
 * Yaw zero faces world -Z (Castleward's combat-facing convention).
 * A missing yaw keeps legacy circular aerial-wave endpoints circular.
 */
export function groundFootprintRadius(radius,yaw,dx,dz,rules=ONE_HIT_REACH){
  if(!Number.isFinite(yaw))return radius;
  const distance=Math.hypot(dx,dz);
  if(distance<1e-8)return radius*(1+rules.frontExtension);
  const facing=(-Math.sin(yaw)*dx-Math.cos(yaw)*dz)/distance;
  const forward=Math.max(0,facing);
  return radius*(1+rules.frontExtension*forward*forward);
}

/** True when a target's feet fall inside this particular landed footprint. */
export function groundFootprintContains(origin,point,radius,yaw,padding=0){
  const dx=point.x-origin.x,dz=point.z-origin.z;
  return Math.hypot(dx,dz)<=groundFootprintRadius(radius,yaw,dx,dz)+padding;
}

/** For drawing: warp a location in the original circular footprint to its
 * actual outward-expanded position, keeping the center and winding fixed. */
export function groundFootprintWarp(x,z,radius,yaw){
  const rim=groundFootprintRadius(radius,yaw,x,z);
  const scale=radius>0?rim/radius:1;
  return {x:x*scale,z:z*scale};
}

/**
 * 3D terminal blast, biased along the actual projectile direction (including
 * upward/downward shots). This is the same soft 32% forward expansion as a
 * grounded slam, except a flying burst has no privileged ground plane.
 * A perpendicular or rearward target retains the old radius.
 */
export function directionalBlastRadius(radius,direction,dx,dy,dz,rules=ONE_HIT_REACH) {
  if(!direction)return radius;
  const distance=Math.hypot(dx,dy,dz);
  const length=Math.hypot(direction.x??0,direction.y??0,direction.z??0);
  if(distance<1e-8||length<1e-8)return radius;
  const facing=((direction.x??0)*dx+(direction.y??0)*dy+(direction.z??0)*dz)/(distance*length);
  return radius*(1+rules.frontExtension*Math.max(0,facing)**2);
}

/** Both kinds of terminal blast use their real 3D distance, not a flat
 * circle projected onto the floor. A ground hit extends in its travel yaw;
 * a free-air hit extends along the complete 3D travel vector. */
export function terminalBlastRadius(radius,yaw,direction,air,dx,dy,dz){
  return air
    ?directionalBlastRadius(radius,direction,dx,dy,dz)
    :groundFootprintRadius(radius,yaw,dx,dz);
}
export function terminalBlastContains(origin,point,radius,yaw,direction,air,padding=0){
  const dx=point.x-origin.x,dy=point.y-origin.y,dz=point.z-origin.z;
  return Math.hypot(dx,dy,dz)<=terminalBlastRadius(radius,yaw,direction,air,dx,dy,dz)+padding;
}

/** Fire + Gale: the share of the shove a knight struck `distance` from the heart of a blast of `radius` is given. */
export function fireGaleShove(distance, radius, rules = ONE_HIT_FIRE_GALE) {
  const out = clamp01(distance / Math.max(radius, 1e-6));
  return rules.edgeShare + (1 - rules.edgeShare) * (1 - out);
}

const clamp01 = (value) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

/** What is left of a field at `nowSec` (1 as it lands, 0 once it has run down). */
export function fieldStrength(field, nowSec) {
  if (!field) return 0;
  const until=field.until??field.bornAt+ONE_HIT_FIELD.seconds;
  if(!(until>field.bornAt)||nowSec>=until)return 0;
  // Full Steel stabilizes the entire RESIDUAL FIELD, rather than merely
  // improving a Steel-only status. Fire, Frost, Gale, Lightning, Shaken and
  // the Guard-stamina cost remain at their initial field strength until the
  // unchanged, explicit expiration. Already-afflicted enemies keep their
  // individual normal status timers; this does not freeze their clocks.
  if(field.steelLocked||field.tiers?.steel===2)return 1;
  // A moving Gale wave writes its trail progressively. It keeps its normal
  // strength during flight; the entire path then dissipates toward its expiry.
  if(field.trail){
    const fadeFrom=field.activeAt??field.bornAt;
    return nowSec<=fadeFrom?1:
      clamp01(1-(nowSec-fadeFrom)/Math.max(.001,until-fadeFrom));
  }
  return clamp01(1-(nowSec-field.bornAt)/(until-field.bornAt));
}

/**
 * How much of a knight standing at `position` (feet) is in the field (0: clear of it; 1: wholly inside): their own
 * breadth against its rim, on its ground.
 */
export function fieldContact(field, position, rules = ONE_HIT_FIELD) {
  if (!field || !position) return 0;
  if(field.trail)return wakeContact(field,position);
  if(!field.air&&Math.abs(position.y - field.position.y)>rules.vertical)return 0;
  const dx=position.x-field.position.x,dy=position.y-field.position.y,dz=position.z-field.position.z;
  const distance=field.air?Math.hypot(dx,dy,dz):Math.hypot(dx,dz);
  const rim=field.air
    ?directionalBlastRadius(field.radius,field.direction,dx,dy,dz)
    :groundFootprintRadius(field.radius,field.yaw,dx,dz);
  return clamp01((rim + rules.bodyRadius - distance) / (2 * rules.bodyRadius));
}

/** Shaken's clock inside a field: it recovers at only (1 - strength) of its pace, so its start is carried forward. */
export function shakenHeldBack(shaken, strength, dt) {
  if (!shaken || !(strength > 0) || !(dt > 0)) return shaken;
  return { ...shaken, at: shaken.at + dt * clamp01(strength) };
}

/** The Guard stamina HP lost inside a field takes with it: the damage, by what is left of the field. */
export function fieldGuardLoss(damageTaken, strength) {
  return Math.max(0, damageTaken) * clamp01(strength);
}

/** Full Fire's burning ground: what one lick does as the fire dies down (never less than a single point). */
export function burnZoneLick(strength, full = 3) {
  return Math.max(1, Math.round(full * clamp01(strength)));
}

/** The slow a Frost field gives a knight in it now: the direct hit's, by what is left of the field and of them in it. */
export function fieldFrostDepth(strength, contact, rules = ONE_HIT_FIELD) {
  return rules.frostDepth * clamp01(strength) * clamp01(contact);
}

/**
 * The frost slow after a new one is offered: a deeper one replaces a shallower or spent one; a shallower one never
 * shortens or weakens what is already there.
 */
export function mergeFrostSlow(existing, offered, nowSec) {
  if (!offered || !(offered.depth > 0)) return existing ?? null;
  const live = existing && nowSec < existing.until ? existing : null;
  if (!live) return offered;
  const depth = live.depth ?? ONE_HIT_FIELD.frostDepth;
  if (offered.depth > depth + 1e-9) return { until: Math.max(live.until, offered.until), depth: offered.depth };
  // the same chill kept up by standing in it: it lasts on, no deeper
  if (Math.abs(offered.depth - depth) <= 1e-9) return { ...live, until: Math.max(live.until, offered.until) };
  return live;
}

/** How fast a knight moves under a frost slow (1: unhindered). */
export function frostSlowScale(slow, nowSec) {
  if (!slow || nowSec >= slow.until) return 1;
  return 1 - (slow.depth ?? ONE_HIT_FIELD.frostDepth);
}

/** Shocking Conduct's potential left at `nowSec`. */
export function conductRemaining(status, nowSec, rules = ONE_HIT_CONDUCT) {
  if (!status) return 0;
  return Math.max(0, status.initial * clamp01(1 - (nowSec - status.at) / (status.seconds??rules.seconds)));
}

/** A direct Lightning-infused hit: the whole potential, from now. */
export function directConduct(sourceId, nowSec, rules = ONE_HIT_CONDUCT) {
  return { at: nowSec, initial: rules.potential, sourceId };
}

/**
 * The status after another is offered: only a stronger one (by what is left of each now) takes its place.
 */
export function mergeConduct(existing, offered, nowSec) {
  if (!offered || !(offered.initial > 0)) return existing ?? null;
  return conductRemaining(offered, nowSec) > conductRemaining(existing, nowSec) + 1e-9 ? offered : existing ?? null;
}

/**
 * A Full Lightning field touching a knight: the Conduct it would pass on (or null). By what is left of the field and
 * how much of the knight is in it. It is live ground: for as long as they stand in it they are kept charged to what is
 * left of it, and if they discharge it into themselves it charges them again.
 */
export function fieldConduct(field, targetId, contact, nowSec) {
  const strength = fieldStrength(field, nowSec);
  const share = clamp01(contact);
  if (!(strength > 0) || !(share > 0)) return null;
  (field.conducted ??= {})[targetId] = Math.max(share, field.conducted[targetId] ?? 0);
  return { at: nowSec, initial: ONE_HIT_CONDUCT.potential * strength * share, sourceId: field.ownerId, fieldId: field.id };
}

/** How much of Blustered is left (1 as it lands, 0 when the wind has left them). */
export function blusterSeverity(status, nowSec, rules = ONE_HIT_BLUSTER) {
  if (!status) return 0;
  return clamp01(status.severity ?? 1) * clamp01(1 - (nowSec - status.at) / (status.seconds ?? rules.seconds));
}

/**
 * What a gust of Gale Garner leaves on whoever stands in it (`bluster`: its { severity, seconds }; `wind`: how much of
 * it reaches them, 0..1): kept up for as long as they stand in it, running down once they are out. Never in place of a
 * worse one.
 */
export function gustBluster(status, bluster, wind, sourceId, nowSec) {
  const severity = clamp01(bluster?.severity ?? 0) * clamp01(wind);
  if (!(severity > ONE_HIT_BLUSTER.free) || severity <= blusterSeverity(status, nowSec) + 1e-6) return status ?? null;
  return { at: nowSec, severity, seconds: bluster.seconds, sourceId };
}

/**
 * Gale's lasting field offers Blustered continuously but with decaying
 * strength. Contact depth matters; a grazing footfall gives less resistance
 * than standing in the center. A directly inflicted, stronger Blustered
 * effect is never weakened by a lesser aura, and leaving the aura allows
 * the remaining effect to decay normally.
 */
export function galeFieldBluster(status,field,contact,nowSec){
  if(!(field?.tiers?.gale>=1)||!(contact>0))return status??null;
  const offer=fieldStrength(field,nowSec)*clamp01(contact);
  const old=blusterSeverity(status,nowSec);
  if(offer<=old+0.012)return status??null;
  return {at:nowSec,severity:offer,sourceId:field.ownerId,fieldId:field.id};
}

/**
 * A Blustered knight's fighting facing this tick: it turns toward where they look by at most the status's turn rate
 * (slowest when fresh, freeing up as it fades). The look itself (`wanted`, the camera's own yaw) is not touched.
 */
export function blusteredFacing(current, wanted, status, dt, nowSec, rules = ONE_HIT_BLUSTER) {
  if (!Number.isFinite(wanted)) return current;
  const severity = blusterSeverity(status, nowSec, rules);
  if (severity <= rules.free || !Number.isFinite(current)) return wanted;
  let delta = (wanted - current) % (2 * Math.PI);
  if (delta > Math.PI) delta -= 2 * Math.PI;
  if (delta < -Math.PI) delta += 2 * Math.PI;
  const most = (rules.turnRate / severity) * Math.max(0, dt);
  if (Math.abs(delta) <= most) return wanted;
  return current + Math.sign(delta) * most;
}

/** The radial fracture's arms for a Steel tier: evenly all the way round (rupture.mjs's rule shape). */
export function steelFractureRules(base, tier, rules = ONE_HIT_STEEL) {
  const shape = rules.arms[tier >= 2 ? 2 : 1];
  const arms = Array.from({ length: shape.count }, (_, i) => Object.freeze({ angle: (360 / shape.count) * i, reach: shape.reach }));
  return { ...base, arms, count: shape.count, reach: shape.reach };
}
