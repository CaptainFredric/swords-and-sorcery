// Dying, seen from inside the helm, as a short piece of film: the blow lands and jolts the view, the view goes down
// with the body (rolling, tipping back to the sky, a bump as it lands), holds a beat on the ground, then lifts away
// and turns to find whoever did it until the respawn. Purely a camera: nothing here touches state or control.
// Pure (no three.js): time since the death in, a camera out.
//
// World space: +y up; a camera faces (-sin yaw, -cos yaw) on the ground and tips up by pitch.

import { GAME_MODES } from '../../shared/src/modes.mjs';

export const DEATH_CAM = Object.freeze({
  react: 0.12,        // the blow lands: a jolt back before the legs go
  fall: 0.6,          // the view going down with the body
  hold: 0.34,         // a beat on the ground
  lift: 0.85,         // rising away and turning to the killer
  eye: 1.58,          // standing eye height
  low: 0.32,          // eye height lying on the ground
  slide: 0.55,        // how far the body carries along the blow as it falls
  roll: 0.42,         // how far the view rolls over as it goes down (radians)
  // going to dust (death.rusted): out of the helm, and round to where I and the one who did it are both in sight
  out: 0.5, off: 3.5, aside: 1.25, over: 1.95,
  above: 1.75,        // the watching place: this high over the body,
  behind: 0.7,        // and this far back from it, away from the killer
});

/**
 * How a mode shows you your killer. A duel (or a bot, or practice) follows them freely until you are back; anything
 * with teams or objectives (none yet) gets only a glimpse and then holds still, so a death never gives away where the
 * enemy goes next.
 */
export function killerCamPolicy(mode) {
  if ([GAME_MODES.DUEL, GAME_MODES.BOT_DUEL, GAME_MODES.PRACTICE, GAME_MODES.FFA].includes(mode)) return { look: 'follow' };
  // out for the rest of the round, not for a few seconds: the glimpse, then a teammate still fighting
  if (mode === GAME_MODES.SIEGE_BLADES) return { look: 'glimpse', seconds: 0.8, then: 'ally' };
  // (every knight for himself: whoever felled him, and whoever fells them)
  if (mode === GAME_MODES.EDGE_OF_VICTORY) return { look: 'glimpse', seconds: 0.8, then: 'standing' };
  return { look: 'glimpse', seconds: 0.8 };
}

/** How long after the fall the glimpse of the killer is over. */
export const glimpseOver = (policy) =>
  DEATH_CAM.react * 0.5 + DEATH_CAM.fall + DEATH_CAM.hold + DEATH_CAM.lift + (policy?.seconds ?? 0.8);

/** The teammate to watch once I am out: the one being watched while he stands, else the next who does (null: none). */
export function allyToWatch(players, me, watchingId = null) {
  if (!me?.team) return null;
  const standing = (players ?? []).filter((p) => p.id !== me.id && p.team === me.team && p.alive !== false && p.position);
  return standing.find((p) => p.id === watchingId) ?? standing[0] ?? null;
}

/** Whoever comes after (step 1) or before (-1) the one being watched, among those I may watch (theirs: only my own side). */
export function nextToWatch(players, me, watchingId, step = 1, theirs = false) {
  const standing = (players ?? []).filter((p) => p.id !== me?.id && p.alive !== false && p.position && (!theirs || p.team === me?.team));
  if (!standing.length) return null;
  const at = standing.findIndex((p) => p.id === watchingId);
  return standing[at < 0 ? 0 : (at + step + standing.length) % standing.length];
}

/** With no teammates, the knight to watch: the one being watched while they stand, else whoever felled me, else whoever is left. */
export function knightToWatch(players, me, watchingId = null, killerId = null) {
  const standing = (players ?? []).filter((p) => p.id !== me?.id && p.alive !== false && p.position);
  return standing.find((p) => p.id === watchingId) ?? standing.find((p) => p.id === killerId) ?? standing[0] ?? null;
}

export const ALLY_CAM = Object.freeze({ chest: 1.5, machine: 9.5, foot: 4.5, up: 0.12, down: -1.1, turn: 0.7 });
/**
 * Over a teammate's shoulder, turned by my own look: `body` his feet ([x, y, z]), `mounted` whether he is at a machine.
 * My look never takes the view under the ground he stands on, nor a wall between us.
 */
export function allyCamera(body, { yaw = 0, pitch = 0, mounted = false, reach = null } = {}) {
  const c = ALLY_CAM;
  const tip = Math.max(c.down, Math.min(c.up, pitch - 0.22));
  const anchor = [body[0], body[1] + c.chest, body[2]];
  const back = mounted ? c.machine : c.foot;
  const want = [anchor[0] + Math.sin(yaw) * Math.cos(tip) * back, anchor[1] - Math.sin(tip) * back, anchor[2] + Math.cos(yaw) * Math.cos(tip) * back];
  return { position: reach ? clip(reach, anchor, want, 0.3) : want, yaw, pitch: tip, roll: 0 };
}

/** One view turning into another (0: from, 1: to), the short way round. */
export function blendViews(from, to, t) {
  const s = smooth(t);
  return {
    ...to,
    position: from.position.map((v, i) => lerp(v, to.position[i], s)),
    yaw: lerpAngle(from.yaw, to.yaw, s),
    pitch: lerp(from.pitch, to.pitch, s),
    roll: lerp(from.roll ?? 0, to.roll ?? 0, s),
  };
}

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// as far along a straight leg as the walls allow, stopping `margin` short of anything in the way.
// reach(from, to): the free fraction of that segment (1: nothing in the way)
export function clip(reach, from, to, margin) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(d[0], d[1], d[2]);
  if (length < 1e-6) return to;
  const unit = d.map((v) => v / length);
  const free = reach(from, to.map((v, i) => v + unit[i] * margin)) * (length + margin) - margin;
  if (free >= length - 1e-9) return to;
  return from.map((v, i) => v + unit[i] * Math.max(0, free));
}

// from `from` to `to` in two legs, across and then down (or up and then across), each kept clear of the walls:
// a wall stays a good step away however steeply the view is moving. null reach: no walls to mind
function keepClear(reach, from, to, { upFirst = false } = {}) {
  if (!reach) return to;
  if (upFirst) {
    const risen = clip(reach, from, [from[0], to[1], from[2]], 0.12);
    return clip(reach, risen, [to[0], risen[1], to[2]], 0.3);
  }
  const across = clip(reach, from, [to[0], from[1], to[2]], 0.3);
  return clip(reach, across, [across[0], to[1], across[2]], 0.12);
}

/** The yaw and pitch that look from `from` at `to` ([x, y, z]). */
export function lookAt(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/**
 * The camera `age` seconds after I fell.
 *   death: { eye: [x, y, z] (my eye as the blow landed), yaw, pitch, push: [x, z] (the blow's direction, from the
 *            killer toward me; null if unknown), ground (the height I fell to) }
 *   killer: [x, y, z] where they stand now (their feet), or null (the abyss, or nobody)
 *   policy: killerCamPolicy(mode); motion: the camera-motion comfort setting (0..1: how much the view may roll)
 *   seen: for a 'glimpse', where the killer stood when the glimpse ended (the caller keeps it)
 *   rise: how high off the ground I have been taken (death.ascended: ascent.mjs)
 *   reach(from, to): the free fraction of a segment through the world, so the view never ends up inside a wall
 * Returns { position: [x, y, z], yaw, pitch, roll, arms } (arms: 0..1, how much of my own arms is still in view).
 */
export function deathCamera(age, death, killer = null, { policy = { look: 'follow' }, motion = 1, seen = null, reach = null, rise = 0 } = {}) {
  const t = Math.max(0, age);
  const c = DEATH_CAM;
  const push = death.push && Math.hypot(death.push[0], death.push[1]) > 1e-6
    ? (() => { const n = Math.hypot(death.push[0], death.push[1]); return [death.push[0] / n, death.push[1] / n]; })()
    : [Math.sin(death.yaw), Math.cos(death.yaw)];               // unknown: back the way I was facing
  // which way the body rolls: toward the side the blow pushes it, as I was facing
  const right = [Math.cos(death.yaw), -Math.sin(death.yaw)];
  const side = push[0] * right[0] + push[1] * right[1] >= 0 ? 1 : -1;
  const ground = Number.isFinite(death.ground) ? death.ground : death.eye[1] - c.eye;

  if ((death.rusted || death.ascended) && death.feet) return seenOff(t, death, push, right, killer, reach, rise);

  // the jolt, then down: slow to start, quicker as it goes (falling), and a small bump at the bottom
  const jolt = Math.sin(Math.PI * clamp01(t / c.react)) * (t < c.react ? 1 : 0);
  const f = clamp01((t - c.react * 0.5) / c.fall);
  const down = f * f;
  const bump = 0.05 * Math.sin(Math.PI * clamp01((t - c.react * 0.5 - c.fall) / 0.2));
  const carry = c.slide * down + 0.08 * jolt;
  const body = keepClear(reach, death.eye, [death.eye[0] + push[0] * carry, lerp(death.eye[1], ground + c.low, down) + bump, death.eye[2] + push[1] * carry]);
  const fallen = {
    position: body,
    yaw: death.yaw + 0.22 * side * down,
    // tipping back to the sky as the body goes over
    pitch: lerp(death.pitch, 0.4, down) + 0.06 * jolt,
    roll: -side * c.roll * down * clamp01(motion) || 0,
  };
  const arms = 1 - smooth(t / 0.28);

  // then away and round to find them (or, with nobody to find, up over the body looking down at it)
  const liftAt = c.react * 0.5 + c.fall + c.hold;
  const l = smooth((t - liftAt) / c.lift);
  if (l <= 0) return { ...fallen, arms };
  const corpse = [body[0], ground, body[2]];
  let target = null;
  if (killer) {
    const glimpse = policy.look === 'glimpse' && t > liftAt + c.lift + (policy.seconds ?? 0.8);
    target = glimpse && seen ? seen : killer;
  }
  let watch;
  let aim;
  if (target) {
    const away = [corpse[0] - target[0], corpse[2] - target[2]];
    const n = Math.hypot(away[0], away[1]) || 1;
    watch = keepClear(reach, body, [corpse[0] + (away[0] / n) * c.behind, ground + c.above, corpse[2] + (away[1] / n) * c.behind], { upFirst: true });
    aim = lookAt(watch, [target[0], target[1] + 1.2, target[2]]);
  } else {
    watch = keepClear(reach, body, [corpse[0] + push[0] * 0.6, ground + 2.6, corpse[2] + push[1] * 0.6], { upFirst: true });
    aim = { yaw: fallen.yaw, pitch: -1.1 };
  }
  return {
    position: [lerp(body[0], watch[0], l), lerp(body[1], watch[1], l), lerp(body[2], watch[2], l)],
    yaw: lerpAngle(fallen.yaw, aim.yaw, l),
    pitch: lerp(fallen.pitch, aim.pitch, l),
    roll: lerp(fallen.roll, 0, l),
    arms,
  };
}

// I am standing there, rusted through: the view steps back out of me, away from whoever did it, and stays while the wind
// takes me, or goes up with me as the light does. (With nobody to blame, back the way I came.)
function seenOff(t, death, push, right, killer, reach, rise = 0) {
  const c = death.ascended ? { ...DEATH_CAM, off: 4.6, over: 1.5 + rise * 0.35 } : DEATH_CAM, high = death.ascended ? 1 + rise * 0.8 : 0.8, [x, y, z] = death.feet, chest = [x, y + 1.25, z];
  const away = killer ? (() => { const d = [x - killer[0], z - killer[2]], n = Math.hypot(...d) || 1; return [d[0] / n, d[1] / n]; })() : push;
  // (round to the side, or in front of me, where there is a wall or a stall behind: the first way with room to see me;
  // chosen once, and kept)
  const spotAt = (turn) => {
    const s = Math.sin(turn), k = Math.cos(turn), a = [away[0] * k - away[1] * s, away[0] * s + away[1] * k];
    return keepClear(reach, chest, [x + a[0] * c.off - a[1] * c.aside, y + c.over, z + a[1] * c.off + a[0] * c.aside]);
  };
  const room = (at) => Math.hypot(at[0] - x, at[2] - z);
  if (reach && !Number.isFinite(death.turn)) {
    const ways = [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI];
    death.turn = ways.find((turn) => room(spotAt(turn)) > 2.8) ?? ways.reduce((best, turn) => (room(spotAt(turn)) > room(spotAt(best)) ? turn : best));
  }
  const spot = spotAt(death.turn ?? 0);
  const out = smooth(t / c.out), aim = lookAt(spot, [x - away[0] * 0.5, y + high, z - away[1] * 0.5]);
  return {
    position: [0, 1, 2].map((i) => lerp(death.eye[i], spot[i], out)),
    yaw: lerpAngle(death.yaw, aim.yaw, out), pitch: lerp(death.pitch, aim.pitch, out), roll: 0,
    arms: 1 - smooth(t / 0.12),
  };
}

const HOW = Object.freeze({ sword: 'Sword', fireball: 'Fireball', burn: 'Fireball’s burn', frostfire: 'Frostfire', gale: 'Gale Garner', gauntlet: 'Gauntlet', rupture: 'Sunder All That Rusts', vortex: 'Blister Ballet', ember: 'Blister Ballet', vortexFire: 'Blister Ballet', vortexBlaze: 'Blister Ballet', frostMote: 'Blister Ballet', sleet: 'Blister Ballet', hailstone: 'Blister Ballet', ballet_wind: 'Blister Ballet', ballet_tornado: 'Blister Ballet’s tornado', 'fight-flight-terminal': 'Flight to the Valkyrie', 'fight-flight-burning-ground': 'Valkyrie flames', 'dragoon-rite-of-ascension': 'Rite of Ascension blast', 'dragoon-rite-crew': 'Rite of Ascension', 'dragoon-rite-exhaust': 'DRAG-OON inferno exhaust', 'dragoon-all-abort-crew': 'Machine destruction', 'dragoon-all-abort': 'All Abort! blast', 'dragoon-abort': 'All Abort! blast', 'brimming-internal-heat': 'Brimming internal heat', overheat: 'Furnace overpressure', destroy: 'Machine destruction', abyss: 'The fall',
  sword_throw: 'To the Point', plunge: 'Plunging sword', shield_bash: 'Shield bash', shield_throw: 'Thrown shield', shield_slide: 'Shield slide', coreflagration: 'Coreflagration', cannonize: 'Cannonize', line_of_conduct: 'Line of Conduct', electrical_backlash: 'Line of Conduct',
  'wall-impact': 'The wall', 'dragoon-flight-like-hell': 'Flight Like Hell', 'dragoon-rite-of-ascension': 'Rite of Ascension', 'dragoon-rite-exhaust': 'Rite of Ascension', 'fight-flight-terminal': 'Valkyrie Dive', 'dragoon-camp-fire': 'Camp Fire', 'medescision-infucision': 'Infucision', 'medescision-thrust': 'Spearer of Bad News', ram: 'SO-FIST-ICATION' });
// (whatever else a machine or an ultimate does it with goes by the name of the thing itself)
const OF = Object.freeze([[/^one_hit/, 'All-Natural Disaster'], [/^bibye/, 'BI-BYE-LLISTA'], [/^(so-fist|knock-on)/, 'SO-FIST-ICATION'], [/^hellping/, 'HELLping Hand'], [/^medescision/, 'Medescision'], [/^fight-flight/, 'FIGHT-AND-FLIGHT'], [/^dragoon/, 'DRAG-OON'], [/^ballet|^vortex/, 'Blister Ballet']]);

/**
 * What the death card says: who (and how), and how close it was: SLAIN BY ASTRA, 3 HP REMAINING.
 * { name, how, left } (left: '' when nobody felled you).
 */
export function deathCardText({ killerName = null, source = null, killerHealth = null } = {}) {
  const how = HOW[source] ?? OF.find(([kind]) => kind.test(source ?? ''))?.[1] ?? (source ? (source[0].toUpperCase() + source.slice(1)).replaceAll(/[_-]+/g, ' ') : '');
  if (!killerName) {
    if (source === 'siege-machine-lost') return { name: 'MACHINE DESTROYED', how: '', left: '' };
    if (source === 'fight-flight-terminal') return { name: 'ASCENDED', how: 'Valkyrie Dive', left: '' };
    if (source === 'dragoon-rite-of-ascension' || source === 'dragoon-rite-crew') return { name: 'ASCENDED', how: 'Rite of Ascension', left: '' };
    if (source === 'brimming-internal-heat' || source === 'dragoon-overheat') return { name: 'OVERPRESSURE', how: how || 'Brimming internal heat', left: '' };
    if (source === 'dragoon-all-abort-crew' || source === 'dragoon-abort' || source === 'overheat' || source === 'destroy') return { name: 'ALL ABORT!', how: how || 'Machine destruction', left: '' };
    if (typeof source === 'string' && source.startsWith('dragoon')) return { name: 'DRAG-OON', how, left: '' };
    return { name: source === 'abyss' ? 'THE ABYSS' : 'THE FALL', how: HOW.abyss, left: '' };
  }
  const left = !['fight-flight-terminal', 'dragoon-rite-of-ascension'].includes(source) && Number.isFinite(killerHealth) && killerHealth > 0 ? `${Math.ceil(killerHealth)} HP REMAINING` : '';
  return { name: killerName, how, left };
}
