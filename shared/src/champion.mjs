// The greater Spells & Chivalry: what Endhance (greatSunder.mjs) makes of it. Not a blow, nor a run of them, but somebody
// else: for as long as his hymn lasts he is a champion of Stabborn from before anyone's time. The sword is drawn back, and
// passed over from one side of him to the other; and behind it as it goes by his cape and his visor are purple, and he is
// lit with gold. Until the blade has passed he can be staggered out of it, as out of any ultimate, and keeps his Prowess.
// As it passes, whoever is close is thrown clear of him, unhurt. Then he fights as in any Spells & Chivalry, for longer.
//
// Current tuning (provisional).
export const BAR = 0.66, PHRASE = 4 * BAR;
export const hymnStart = state => state.startedAt + CHAMPION.passSec + CHAMPION.hymnAfter;
export const CHAMPION = Object.freeze({
  spinLeanDeg: 50,
  projectionSec: 0.15,
  slash: Object.freeze({ reach: 9, damage: 14, speed: 24, spread: 17, high: 0.95 }),
  passSec: 2.0,            // the blade goes by, and the bell is rung (before it he has the time to say one thing): from here he is the champion, and cannot be staggered out of becoming him
  freeSec: 3.0,            // his hands and feet are his own again
  activeSec: 1 + 10 * PHRASE, // one second from bell to downbeat
  hymnAfter: 1.0,         // the hymn comes in so long after the blade has passed: as he has himself back
  force: Object.freeze({ reach: 4.2, shove: 11, lift: 3, least: 0.6, height: 1.8 }), // (as greatSunder.mjs's own)
  // Beginning-of-ultimate protection: reduced HP damage during the draw before the bell (still killable & staggerable!)
  startupResist: 0.55,
  // Forced-cutscene awe radius: enemies close enough when Paragone begins are locked into watching his transformation
  gaze: Object.freeze({ reach: 14, height: 6 }),
});

// How he fights: a strike is out the moment it is asked for, and then there is a gap, so that they cannot simply be
// spammed. `paces`: each strike of the chain as a share of an ordinary one's time, from its beginning until it has gone
// by (combat.mjs swiftPace); `every`: from the beginning of one to the beginning of the next, whatever is left over being
// the gap. And he does not dodge: he goes where he is looking, as a bolt, a long way and soon again.
export const CHAMPION_SWING = Object.freeze({ paces: Object.freeze([0.2, 0.2, 0.3]), every: BAR, tap: 0.48, cuts: 3, reach: 2.8, damage: 8, interval: BAR * 3 / 8 });
export const CHAMPION_BOLT = Object.freeze({ carry: 1.9, cooldown: 1.1 }); // (times an ordinary Dash's distance, in the same time; seconds)
// Pace while actively fighting as the champion: faster stride than normal walk (7.5 m/s) and ordinary
// sprint (11 m/s), keeping the bolt Dash meaningful.
export const CHAMPION_MOVE = Object.freeze({ runSpeed: 9.2, sprintSpeed: 11 });
// Vertical cap for 3D bolt dashes so upward bolts vault cleanly over fights without launching into orbit.
// `upSpeed`: max upward velocity during the 0.18s bolt; `exitUp`: max upward velocity kept the instant it ends;
// `fallGravity`: subtle buoyant fall gravity share while airborne as the champion (still grounded, just a hint of grace).
export const CHAMPION_AIR = Object.freeze({ upSpeed: 17, exitUp: 5.5, fallGravity: 0.8 });
// Velocity-scaled ground slam wave when Paragone bolts downward into the ground (deliberately milder than Plunge or Disaster).
export const CHAMPION_BOLT_SLAM = Object.freeze({
  minDownSpeed: 10,             // m/s downward (~11 deg dive at 52.8 m/s bolt speed)
  fullDownSpeed: 50,            // m/s downward (near-vertical bolt)
  minDirY: -0.15,               // must be aiming noticeably downward
  diveGraceSec: 0.55,           // short window if bolt finishes just above the ground
  damage: Object.freeze([5, 12]),
  radius: Object.freeze([2.0, 3.8]),
  core: 0.9,                    // full wave strength inside this radius (m)
  edge: 0.55,                   // share remaining at the rim
  height: 1.6,                  // vertical band above/below the impact point
  guarded: 0.45,                // damage multiplier against raised Guard
  shove: Object.freeze([2.5, 5.5]),
  lift: Object.freeze([0.9, 2.2]),
  stagger: Object.freeze([8, 20]),
});
const lerpPair = ([a, b], t) => a + (b - a) * t;
/** Scaled impact parameters for a downward bolt landing at `downSpeed` m/s, or null if too shallow. */
export function boltSlamForce(downSpeed) {
  const speed = Number(downSpeed) || 0;
  if (speed < CHAMPION_BOLT_SLAM.minDownSpeed) return null;
  const t = Math.max(0, Math.min(1, (speed - CHAMPION_BOLT_SLAM.minDownSpeed) / (CHAMPION_BOLT_SLAM.fullDownSpeed - CHAMPION_BOLT_SLAM.minDownSpeed)));
  const power = Math.sqrt(t);
  return {
    power,
    radius: lerpPair(CHAMPION_BOLT_SLAM.radius, power),
    damage: lerpPair(CHAMPION_BOLT_SLAM.damage, power),
    shove: lerpPair(CHAMPION_BOLT_SLAM.shove, power),
    lift: lerpPair(CHAMPION_BOLT_SLAM.lift, power),
    stagger: lerpPair(CHAMPION_BOLT_SLAM.stagger, power),
  };
}
/** Distance falloff for the bolt slam wave: 1 inside `core`, down to `edge` at `radius`, 0 beyond. */
export function boltSlamShare(far, radius) {
  if (far > radius) return 0;
  return 1 - (1 - CHAMPION_BOLT_SLAM.edge) * Math.max(0, Math.min(1, (far - CHAMPION_BOLT_SLAM.core) / Math.max(1e-3, radius - CHAMPION_BOLT_SLAM.core)));
}
// Extra Mantle HP (purple/gold shield): starts at 45, capped at 85 (no runaway 120 overheal), grows modestly in combat,
// and drains continuously whenever not fighting after the first few moments. In Practice Mode, Paragone keeps his form past 0!
export const CHAMPION_MANTLE = Object.freeze({
  start: 45,
  max: 85,
  perHit: 3,
  perKill: 10,
  graceSec: 3.0,
  idleAfterSec: 1.5,
  idleFloor: 10,
  drainPerSec: 4.5,
  shatterGraceSec: 0.4,
  shatterStaggerSec: 0.45,
});
export function championMantle(player) {
  const champion = championOf(player);
  return champion ? Math.max(0, champion.mantle ?? CHAMPION_MANTLE.start) : 0;
}
export function growChampionMantle(player, kind, nowSec = null) {
  const champion = championOf(player);
  if (!champion || player?.ultimateState?.phase !== 'active') return 0;
  if (Number.isFinite(nowSec)) champion.lastFightAt = nowSec;
  const gain = kind === 'kill' ? CHAMPION_MANTLE.perKill : CHAMPION_MANTLE.perHit;
  const before = Math.max(0, champion.mantle ?? CHAMPION_MANTLE.start);
  const after = Math.min(CHAMPION_MANTLE.max, before + gain);
  champion.mantle = after;
  return after - before;
}
// Option 2 fallback shatter-out curve (legacy/edge-case helper).
export const CHAMPION_SHATTER = Object.freeze({ earlyHp: 50, lateHp: 15, graceSec: 0.4, staggerSec: 0.45 });
export function championShatterHp(player, nowSec) {
  const until = player?.ultimateState?.until ?? nowSec;
  const left = Math.max(0, Math.min(1, (until - nowSec) / CHAMPION.activeSec));
  return Math.round(CHAMPION_SHATTER.lateHp + (CHAMPION_SHATTER.earlyHp - CHAMPION_SHATTER.lateHp) * left);
}
// Time cost paid out of the remaining hymn when triggering any Exemplify power move.
export const EXEMPLIFY_COST = Object.freeze({ jump:1.5, attack:2, dash:2, spell:2.5, technique:3, plunge:3, sprint:3, guard:4 });
export const moveCost = (state, kind, now) => now >= state.until - CHAMPION_EXTEND.finaleLen - 1e-8 ? 0 : EXEMPLIFY_COST[kind];
// Keep fractional credit, but expose only complete phrases to the match.
export const CHAMPION_EXTEND = Object.freeze({
  maxExtraSec: 2 * PHRASE,
  killSec: Object.freeze([3.5, 2.2, 1.4, 0.8, 0.5]),
  hitBaseSec: 0.25, hitDecay: 0.85,
  finaleStart: 32 * BAR, finaleLen: 8 * BAR, barSec: BAR, crossfade: 0.04,
});
export function changeHymn(state, seconds, now) {
  const c = state.champion, zero = hymnStart(state);
  if (now >= state.until - CHAMPION_EXTEND.finaleLen - 1e-8) return 0;
  const next = Math.ceil((now - zero + 0.12) / PHRASE) + 2;
  const balance = c.balance ?? state.until - zero;
  const adjusted = Math.max(Math.min(balance, next * PHRASE), balance + seconds);
  c.balance = adjusted;
  state.until = zero + Math.round(adjusted / PHRASE) * PHRASE;
  return adjusted - balance;
}

export const EXEMPLIFY_ORDER = Object.freeze(['attack', 'dash', 'spell', 'technique', 'plunge', 'jump', 'guard', 'sprint']);
/** Whether the champion is past the bell and immune to modern-day soft debuffs (non-soft stagger/rust still affect him). */
export const championImmune = (player, nowSec) => Boolean(championOf(player))
  && player?.ultimateState?.phase === 'active'
  && nowSec >= player.ultimateState.startedAt + CHAMPION.passSec
  && nowSec < player.ultimateState.until;
/** List of all unspent Exemplify opening moves available right now (free-choice order), or []. */
export function exemplifyAvailable(player, nowSec) {
  const champion = championOf(player);
  if (!champion || player?.ultimateState?.phase !== 'active') return [];
  if (nowSec < player.ultimateState.startedAt + CHAMPION.freeSec || nowSec >= player.ultimateState.until) return [];
  if (championAct(player, nowSec)) return [];
  return EXEMPLIFY_ORDER.filter((kind) => !champion.spent?.[kind]);
}
/** Whether the player has armed Exemplify (pressed Ultimate/Endhance) and is choosing which move to Exemplify next. */
export const exemplifyArmed = (player, nowSec) => Boolean(championOf(player)?.exemplifyArmed) && exemplifyAvailable(player, nowSec).length > 0;
/** Any unspent Exemplify opening move remaining on the Ultimate/Endhance button, or null (prefers plunge if airborne). */
export function nextExemplify(player, nowSec) {
  const open = exemplifyAvailable(player, nowSec);
  if (!open.length) return null;
  if (!player.grounded && open.includes('plunge')) return 'plunge';
  return open[0];
}
/** Variable Plunge hover altitude: keeps higher airborne height (up to maxHeight), or lifts dynamically above ground. */
export function plungeHoverY(groundY, curY, velY = 0, rand = Math.random) {
  const rules = CHAMPION_FIRSTS.plunge;
  const minH = rules.minHeight, maxH = rules.maxHeight ?? 16;
  const curAlt = curY - groundY;
  if (curAlt >= minH) return groundY + Math.min(maxH, curAlt);
  const boost = Math.min(4.2, Math.max(0, velY) * 0.28 + rand() * 3.2);
  return groundY + Math.min(maxH, minH + boost);
}
/** Extend an active champion's remaining hymn time with diminishing returns; returns seconds actually added. */
export function extendChampion(player, kind, nowSec) {
  const champion = championOf(player);
  if (!champion || player?.ultimateState?.phase !== 'active' || nowSec >= player.ultimateState.until) return 0;
  if (nowSec >= player.ultimateState.until - CHAMPION_EXTEND.finaleLen - 1e-8) return 0;
  const used = champion.extended ?? 0;
  const room = CHAMPION_EXTEND.maxExtraSec - used;
  if (room <= 1e-4) return 0;
  let want = 0;
  if (kind === 'kill') {
    const idx = Math.min(CHAMPION_EXTEND.killSec.length - 1, champion.killExtends ?? 0);
    want = CHAMPION_EXTEND.killSec[idx];
    champion.killExtends = (champion.killExtends ?? 0) + 1;
  } else {
    want = CHAMPION_EXTEND.hitBaseSec * Math.pow(CHAMPION_EXTEND.hitDecay, champion.hitExtends ?? 0);
    champion.hitExtends = (champion.hitExtends ?? 0) + 1;
  }
  const added = Math.min(room, want);
  champion.extended = used + added;
  return changeHymn(player.ultimateState, added, nowSec);
}

// Nothing stops a strike of his once it is begun: parried or blocked, it goes on through to whoever else is in its way, and
// he is not shaken out of it. And a Guard has to be square to him to be any use: this much of a circle, before them.
export const CHAMPION_GUARD_DEG = 64;
/** Whether what he is doing with his sword cannot be stopped now. */
export const unstoppable = (player, nowSec) => Boolean(championOf(player)) && player.ultimateState.phase === 'active' && nowSec < player.ultimateState.until && Boolean(player.attackActive || player.attackSweep);

/** Whether a knight's Dash is a bolt: he is the champion, and his body his own again. */
export const boltsNow = (player, nowSec) => Boolean(championOf(player)) && player.ultimateState.phase === 'active' && nowSec >= player.ultimateState.startedAt + CHAMPION.freeSec && nowSec < player.ultimateState.until;

/** The champion a knight is, or is becoming: { yaw } or null. */
export const championOf = (player) => (player?.alive === false ? null : player?.ultimateState?.champion ?? null);

/** ...while he is still becoming him, his body not his own: { since, yaw } or null. */
export function championScene(player, nowSec, rules = CHAMPION) {
  const champion = championOf(player); if (!champion) return null;
  const since = nowSec - player.ultimateState.startedAt;
  return since < rules.freeSec ? { since, yaw: champion.yaw } : null;
}

// The first of each thing he does is Endhanced, once: the first strike, the first Dash, the first spell cast, the first
// Technique. Each has a short scene of its own, which is his alone to watch: nothing harms or moves him while it lasts, and
// nobody else is held up by it. None of them is a new ability: it is the one he has, done as he would do it.
//   attack     the blade carried right across, and the cut of it goes on without him, wide, through all it meets
//   dash       half as far again as his bolt, straight through people, each of whom it cuts and throws aside
//   spell      off the sword, and three of it abreast (what is not thrown is had whole at once)
//   technique  the sword whirled up first; and as he begins it a cut goes out from him the way the Technique goes
// blow: when it is let go; free: when he has himself back; rooted: whether he stands to do it.
export const CHAMPION_FIRSTS = Object.freeze({
  sprint: Object.freeze({ blow:0, enter:.20, free:.42, drain:35, speed:11, damage:18, half:1.5, glint:.3, spacing:1.1, interval:.065, rooted:true }),
  guard: Object.freeze({ blow:0, free:2.85, steer:2.5, jet:.2, cover:2.4, radius:5, height:3, damage:4, interval:.5, blockCost:18, push:11, rooted:false }),
  jump: Object.freeze({ blow:0, free:.78, height:12, hang:.42, rooted:false }),
  attack: Object.freeze({ blow: 0.38, free: 1.24, sequence:Object.freeze([.38,.53,.68,.82,.96,1.1]), rooted: true, arc: Object.freeze({ reach: 12, speed: 30, spread: 50, high: 1.9, damage: 26, guarded: 0.4, shove: 7, lift: 2.6, stagger: 36, from: 0 }) }),
  dash: Object.freeze({ blow: 0, free: 0.78, rooted: false, carry: 2.8, path: Object.freeze({ half: 1.5, high: 1.9, damage: 24, guarded: 0.4, shove: 7.5, lift: 3, stagger: 32 }) }),
  spell: Object.freeze({ blow: 0.46, free: 0.86, rooted: true, speed:24, radius:1.15, splash:3.1, damage:26, edge:12 }),
  technique: Object.freeze({ blow: 0.42, free: 0.42, rooted: true,
    // (a thrust and a throw go one way; a Whirl goes every way)
    arc: Object.freeze({ reach: 12, speed: 34, spread: 14, high: 1.7, damage: 22, guarded: 0.4, shove: 6, lift: 2, stagger: 30, from: 0 }),
    round: Object.freeze({ reach: 6.5, speed: 20, spread: 180, high: 1.7, damage: 22, guarded: 0.4, shove: 7, lift: 2.6, stagger: 30, from: 0 }) }),
  plunge: Object.freeze({ blow: 1.05, find: 0.35, twinkle: 0.75, drop: 1.05, cut: 1.35, free: 1.6, rooted: true, minHeight: 4.4, maxHeight: 16,
    gift:12, impact: Object.freeze({ radius: 5.5, coreRadius: 2.3, damage: 26, edgeDamage: 14, guarded: 0.4, shove: 9.5, lift: 3.4, stagger: 100, height: 2.4 }) }),
});
/** What he is in the middle of, of those: { kind, since, at, until, yaw, ... } or null. */
export function championAct(player, nowSec) {
  const act = championOf(player)?.act; if (!act || player.ultimateState.phase !== 'active' || nowSec >= act.until) return null;
  return { ...act, since: nowSec - act.at };
}
/** Whether his next `kind` of thing is the first of it. */
export function firstLeft(player, kind, nowSec) {
  const champion = championOf(player); if (!champion || champion.spent?.[kind] || player.ultimateState.phase !== 'active') return false;
  return nowSec >= player.ultimateState.startedAt + CHAMPION.freeSec && nowSec < player.ultimateState.until && !championAct(player, nowSec);
}
/** Whether his hands and feet are not his own: becoming him, or in one of those he stands to do. */
export const championRooted = (player, nowSec) => Boolean(championScene(player, nowSec)) || Boolean(CHAMPION_FIRSTS[championAct(player, nowSec)?.kind]?.rooted);
/** What the Endhance in his hand is called now: what he is, once it is kept by or being spent; and what it is, before. */
export const endhanceSaid = (player) => (player?.endhanced || player?.ultimateState?.champion || player?.ultimateState?.great || player?.ultimateState?.piece ? 'ENDHANCED' : 'ENDHANCE');
/** Whether he can no longer be staggered out of it. */
export const championCommitted = (player, nowSec) => player?.ultimateState?.phase === 'active' && Boolean(championScene(player, nowSec) ?? championAct(player, nowSec));
