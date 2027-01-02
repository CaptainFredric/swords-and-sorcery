import { edgeInside, edgeLimitPoint, edgeNextRing } from '../src/edgeBoundary.mjs';
import { takeFind } from './edgeFinds.mjs';
import { machinesAbout } from './edgeOfVictory.mjs';
import { edgeDuelOf } from './edgeDuels.mjs';
import { findSwordWorldHit, surfaceHeightAt } from '../src/collision.mjs';
import { beginAttack, endAttack, setGuard, tryCastSpell, tryDash, tryUltimate, releaseOneHitCharge } from './combat.mjs';
import { SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../src/combat.mjs';
import { boutHold, boutOf, distanceIn, lesson, nextContactAt, observe, readOf, showsFight } from './botJudgment.mjs';
import { PROWESS } from '../src/prowess.mjs';
import { ultimateStartup, vortexing } from '../src/ultimates.mjs';
import { spellFor } from '../src/spells.mjs';
import { SHIELD_THROW } from '../src/shield.mjs';
import { postureOf } from '../src/body.mjs';
import { steelStrength } from '../src/steel.mjs';
import { botProfile, nextCycledSpell } from './botBehavior.mjs';
import { botSkill, reactionDelay } from './botSkill.mjs';
import { wayToward, standingNear } from './botNav.mjs';
import { peaceHolds } from './peace.mjs';
import { TEAMS, areAllies, areEnemies } from '../src/teams.mjs';
import { highGroundsBotGoal } from './highGroundsMode.mjs';
import {modeCall} from './modeRuntime.mjs';
import { activeHitboxThreat } from './activeHitboxThreat.mjs';

const MELEE_RANGE = 2.25;
const FIREBALL_RANGE = 11;
const DEFENSE_THREAT_RANGE = 3.1;
const THINK_INTERVAL_SEC = 0.18;
// a foe's sword reaches this far (its blade's length and a body's thickness): inside it, its swing can land; a knight
// stepping back gets out of it at about this speed (m/s)
const FOE_REACH = 2.8;
const BACKSTEP_SPEED = 3.2;
// a foe open to a blow is swung at from this far (its blade reaches further than the ordinary, careful MELEE_RANGE)
const PUNISH_RANGE = 2.6;
// a parry: the guard raised this long before the blade it saw coming arrives (within the parry window either side of
// it), and held this long
const PARRY = Object.freeze({ lead: 0.1, hold: 0.32, most: 0.8 });
// between exchanges it steps off to about here, and circles; waiting a raised guard out, it stands at the blade's edge
const BREATH_RANGE = Object.freeze([3.3, 4.2]);
const SIEGE = Object.freeze({ range: [2.7, 3.2], maxSec: 1.5, breaking: 3 });
// its guard stopped a blow: the answer comes within this long, or not at all
const COUNTER_SEC = 0.4;
// a foe opening ground from here on is run down, with this much stamina kept back
const CHASE = Object.freeze({ from: 3.8, opening: 1.5, reserve: 35 });
// how much further off than its ordinary reach a foe coming in may be when it begins the swing that meets them
const MEET_RANGE = 3.6;
// stepping out of a swing's reach: held until a moment after its blow would have landed
const SPACE_AFTER_SEC = 0.15;
// backing off to heal: until its health is back to this, or its foe is upon it, or this long has passed
const RETREAT = Object.freeze({ healed: 70, upon: 2.6, maxSec: 12, ahead: 15 });
// a spell coming at it: slipped if it will pass this near, this soon
const DODGE = Object.freeze({ near: 1.2, soonSec: 0.7 });
// a Gale's push carries a foe this far: a drop within it behind them is worth a gust
const GALE_DROP = 4;
// spinning in a Vortex, a bot holds the blade's emphasis within `blade` metres of its foe and the fire's from `fire`
const VORTEX_STEER = Object.freeze({ blade: 3.2, fire: 5.5 });
// how near a foe must be for a bot to call its ultimate
const ULTIMATE_RANGE = 5;
const AVOID_PROBE_RANGE = 1.65;
const AVOID_DURATION_SEC = 0.62;
const PROGRESS_SAMPLE_SEC = 0.7;
const MIN_PROGRESS_METERS = 0.3;
const ESCAPE_DURATION_SEC = 0.7;

const BOT_SPRINT_DISTANCE = 9;
const BOT_SPRINT_STAMINA_RESERVE = 45;
// how much above its reserve a winded bot waits for before it sprints again
const BOT_SPRINT_RECOVERY = 25;

// When its foe falls, a bot does not keep hacking at the body or rush on as if someone still stood there. It lets
// the attack go (a swing already under way still lands), looks at the fallen a moment to be sure, steps back, then
// turns to find the next foe, or, with nobody to fight, walks the middle of the arena until someone is back. It is
// short: never a long gloat to be punished for, and a foe who comes at it in the meantime is answered at once.
// Each pause over a body is a little different (how long it looks, whether it steps back or aside first, where it
// wanders, which way it looks about), so the pattern reads as behaviour rather than a routine. Current tuning.
export const POST_KILL = Object.freeze({
  confirm: Object.freeze([0.3, 0.65]),     // seconds looking at the body
  settle: Object.freeze([0.45, 0.8]),      // then easing away from it
  // how it first moves as it looks: stands still, steps back, or steps aside (shares of the time, in that order)
  styles: Object.freeze([0.45, 0.3, 0.25]),
  step: 0.55,                              // that step, as much of a run as it asks (a short, quick step)
  threat: 3.5,                             // metres: a live foe this close ends it early
  walk: 0.4,                               // walking away from the body (as much of a run as it asks)
  patrolRadius: 4,                         // metres around the arena's middle it wanders while nobody is there
  patrolWalk: Object.freeze([0.38, 0.52]), // how fast it walks meanwhile
  patrolRest: Object.freeze([0.5, 1.5]),   // and how long it stands and looks about at each spot
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// the foes a bot fights: players (connected and alive) unless it is told otherwise (a bot against a bot, in a test)
function foesOf(room, actor, targetKinds = ['human']) {
  if (room.policy?.teamMode && actor.team) {
    return [...room.players.values()].filter((player) => (
      player !== actor
      && areEnemies(room, actor, player)
      && (player.actorKind !== 'human' || player.connected)
      && player.alive
    ));
  }
  return [...room.players.values()].filter((player) => (
    player !== actor
    && targetKinds.includes(player.actorKind)
    && (player.actorKind !== 'human' || player.connected)
    && player.alive
  ));
}

function distance2d(a, b) {
  return Math.hypot(b.position.x - a.position.x, b.position.z - a.position.z);
}

function nearestHuman(room, actor, targetKinds) {
  let best = null;
  let bestDistance = Infinity;
  for (const human of foesOf(room, actor, targetKinds)) {
    const distance = distance2d(actor, human);
    if (distance < bestDistance) {
      best = human;
      bestDistance = distance;
    }
  }
  return best;
}

function yawToward(from, to) {
  const dx = to.position.x - from.position.x;
  const dz = to.position.z - from.position.z;
  return Math.atan2(-dx, -dz);
}

// where a spell thrown now should go: at the foe, or (lead) where they are heading by the time it gets there, with
// the thrower's own scatter (aimError)
function spellAim(from, to, skill, random, speed = 24) {
  let target = to;
  if (skill.lead > 0 && to.velocity) {
    const flight = distance2d(from, to) / speed;
    target = { ...to, position: { x: to.position.x + to.velocity.x * flight * skill.lead, y: to.position.y, z: to.position.z + to.velocity.z * flight * skill.lead } };
  }
  const aim = aimDirection(from, target);
  if (!(skill.aimError > 0)) return aim;
  const turn = (random() * 2 - 1) * skill.aimError;
  const lift = (random() * 2 - 1) * skill.aimError * 0.5;
  const c = Math.cos(turn);
  const sn = Math.sin(turn);
  const x = aim.x * c + aim.z * sn;
  const z = -aim.x * sn + aim.z * c;
  const y = aim.y + lift;
  const n = Math.hypot(x, y, z) || 1;
  return { x: x / n, y: y / n, z: z / n };
}

function aimDirection(from, to) {
  const dx = to.position.x - from.position.x;
  // (at the middle of the body as it stands or crouches, from the casting hand)
  const dy = (to.position.y + postureOf(to).center) - (from.position.y + postureOf(from).eye - 0.1);
  const dz = to.position.z - from.position.z;
  const magnitude = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / magnitude, y: dy / magnitude, z: dz / magnitude };
}

function ensureAi(actor, nowSec, random, skill) {
  if (actor.ai) {
    actor.ai.avoidUntil ??= -Infinity;
    actor.ai.avoidDirection ??= actor.ai.strafeDirection ?? 1;
    actor.ai.progressSampleAt ??= nowSec;
    actor.ai.progressSamplePosition ??= { x: actor.position.x, z: actor.position.z };
    actor.ai.escapeUntil ??= -Infinity;
    return actor.ai;
  }
  actor.ai = {
    targetId: null,
    postKill: null,
    patrol: null,
    nextThinkAt: nowSec,
    nextDefensiveDecisionAt: nowSec + reactionDelay(skill, random),
    guardUntil: -Infinity,
    attackReleaseAt: -Infinity,
    strafeDirection: random() < 0.5 ? -1 : 1,
    avoidDirection: random() < 0.5 ? -1 : 1,
    avoidUntil: -Infinity,
    progressSampleAt: nowSec,
    progressSamplePosition: { x: actor.position.x, z: actor.position.z },
    escapeUntil: -Infinity,
  };
  return actor.ai;
}

function releaseExpiredActions(room, actor, ai, nowSec) {
  if (actor.attackHeld && nowSec >= ai.attackReleaseAt) endAttack(room, actor.id, nowSec);
  if (actor.guarding && nowSec >= ai.guardUntil) setGuard(room, actor.id, false, nowSec);
}

function considerDefense(room, actor, target, distance, ai, nowSec, random, aggression, profile, skill) {
  const read = readOf(ai, target.id);
  // a parry it decided on: its guard goes up just before the blade it saw coming arrives
  if (Number.isFinite(ai.parryAt)) {
    if (nowSec < ai.parryAt) return;
    ai.parryAt = null;
    if (!actor.guarding && !swingCommitted(actor) && setGuard(room, actor.id, true, nowSec)) ai.guardUntil = nowSec + PARRY.hold;
    return;
  }
  if (nowSec < ai.nextDefensiveDecisionAt) return;
  ai.nextDefensiveDecisionAt = nowSec + reactionDelay(skill, random);

  // The canonical Spellblade anticipates visibly ACTIVE damage volumes,
  // including moving Gale waves and a Vortex blade. This runs on the same
  // finite reaction clock as any other decision, not future button reads.
  if(skill.activeRead){
    // Scan every VISIBLE enemy threat, not only the selected dueling target:
    // a second human can throw a wave into a Shared Practice encounter.
    const kinds=['human','bot'];
    const danger=foesOf(room,actor,kinds)
      .map(foe=>activeHitboxThreat(room,actor,foe,nowSec)).filter(Boolean)
      .sort((a,b)=>({wave:0,rupture:1,vortex:2,disaster:3,field:4}[a.kind]??5)-
                   ({wave:0,rupture:1,vortex:2,disaster:3,field:4}[b.kind]??5))[0]??null;
    if(danger){
      ai.hazardUntil=nowSec+.52;
      ai.hazardDirection={x:danger.x,z:danger.z};
      ai.hazardKind=danger.kind;
      if((danger.kind==='wave'||danger.kind==='vortex'||danger.kind==='disaster'||danger.kind==='rupture')&&
         random()<skill.dodge&&tryDash(room,actor.id,danger,nowSec))
        return;
      // A blade already spinning or a sword wave crossing your feet is
      // better escaped than parried into its next revolution.
      if(danger.kind!=='field')return;
    }
  }

  // a spell coming at it: slipped aside
  // (having been hit from afar lately, it watches for the next one)
  const dodge = Math.min(0.85, skill.dodge + lesson(read, 'shot', nowSec, skill, 2) * 0.5);
  if (dodge > 0 && dodgeSpell(room, actor, target, ai, nowSec, random, { ...skill, dodge })) return;

  const threatened = distance <= DEFENSE_THREAT_RANGE && target.attackActive;
  if (!threatened || actor.guarding) return;
  const contact = nextContactAt(target, nowSec);
  // its own swing under way: a knight who will not trade a blow it loses lets it go when the foe's lands first
  if (actor.attackActive || actor.attackHeld) {
    const mine = nextContactAt(actor, nowSec) ?? (actor.attackHeld ? nowSec + SWORD_STRIKE_TIMES[0] : null);
    if (contact === null || (mine !== null && mine <= contact) || opening(target, nowSec)) return;
    // (decided once for each blow it sees coming; a foe who has been winning the trades makes it think better of them)
    if (ai.yieldFor !== contact) {
      ai.yieldFor = contact;
      ai.yields = random() < Number(skill.yields) + lesson(read, 'traded', nowSec, skill, 2) * 0.6;
    }
    if (!ai.yields) return;
    endAttack(room, actor.id, nowSec);
    ai.attackReleaseAt = -Infinity;
  }

  // (a guard about to break is no guard at all)
  const spent = (actor.guardStamina ?? 0) < skill.guardFloor;
  // a parry: timed to the strike it can see coming (when that swing began, and which strike of it is next)
  // (the more of them it has taken lately, the better it knows when they land)
  const parry = Math.min(PARRY.most, skill.parry + lesson(read, 'struck', nowSec, skill) * 0.3);
  if (!spent && contact !== null && parry > 0 && random() < parry && contact - PARRY.lead >= nowSec) {
    ai.parryAt = contact - PARRY.lead + (random() * 2 - 1) * (skill.timing ?? 0);
    return;
  }
  // out of the swing's reach instead, if it can get there before the blade does
  const clear = contact !== null && (FOE_REACH + 0.3 - distance) / BACKSTEP_SPEED < contact - nowSec;
  if (clear && (spent || (skill.spacing > 0 && random() < skill.spacing))) {
    ai.spaceUntil = contact + SPACE_AFTER_SEC;
    return;
  }
  if (spent) return;
  const ready = Math.min(0.97, profile.guard * skill.guard + lesson(read, 'struck', nowSec, skill) * 0.35);
  if (random() < ready * aggression && setGuard(room, actor.id, true, nowSec)) {
    ai.guardUntil = nowSec + 0.24 + random() * 0.28;
    // (and held until the blow it went up for has come, by one who can tell)
    if (contact !== null && random() < (skill.finish ?? 0)) ai.guardUntil = Math.max(ai.guardUntil, contact + 0.12);
  }
}

// a swing of its own still to land (one whose strikes have all landed is over in all but name)
function swingCommitted(actor) {
  return Boolean(actor.attackActive) && (actor.attackNextStrike ?? 0) < (actor.attackCommitted ?? 0);
}

// mid-chain, just before its next strike would begin: is there anything left in it? A foe gone out of reach, or behind
// a guard that is not about to give, and one who judges it well lets the button go there
function considerChain(room, actor, target, distance, ai, nowSec, random, skill) {
  if (!actor.attackActive || !actor.attackHeld || !(skill.finish > 0)) return;
  const next = SWORD_CHAIN.starts[actor.attackCommitted ?? 0];
  if (!Number.isFinite(next)) return;
  const begins = actor.attackStartedAt + (actor.attackPace ?? 1) * next;
  if (nowSec < begins - 0.12 || nowSec >= begins || ai.judgedChain === begins) return;
  ai.judgedChain = begins;
  if (random() >= skill.finish) return;
  const read = readOf(ai, target.id);
  const gone = distanceIn(actor, target, distance, SWORD_STRIKE_TIMES[0], skill.measure) > FOE_REACH + 0.2;
  const walled = target.guarding && read.guardSeenAt !== null && nowSec - read.guardSeenAt > skill.reaction[0]
    && read.stoppedRun < SIEGE.breaking && !opening(target, nowSec);
  if (!gone && !walled) return;
  endAttack(room, actor.id, nowSec);
  ai.attackReleaseAt = -Infinity;
  ai.breathUntil = nowSec + (gone ? 0 : 0.25 + (skill.breath?.[0] ?? 0));
}

export { nextContactAt };

// a foe's spell in flight that will pass close by, soon: a dash aside, across its path (when the dash is ready)
function dodgeSpell(room, actor, foe, ai, nowSec, random, skill) {
  for (const projectile of room.projectiles?.values?.() ?? []) {
    if (projectile.ownerId !== foe.id || !projectile.velocity) continue;
    const rx = actor.position.x - projectile.position.x;
    const rz = actor.position.z - projectile.position.z;
    const vx = projectile.velocity.x;
    const vz = projectile.velocity.z;
    const speed2 = vx * vx + vz * vz;
    if (speed2 < 1e-6) continue;
    const t = (rx * vx + rz * vz) / speed2;
    if (t <= 0 || t > DODGE.soonSec) continue;
    const miss = Math.hypot(rx - vx * t, rz - vz * t);
    if (miss > DODGE.near || random() >= skill.dodge) continue;
    const speed = Math.sqrt(speed2);
    // across its path, to the side it would already pass (or its own circling side if dead on)
    const side = Math.sign(-vz * rx + vx * rz) || ai.strafeDirection || 1;
    if (tryDash(room, actor.id, { x: (-vz / speed) * side, z: (vx / speed) * side }, nowSec)) return true;
  }
  return false;
}

// Ordinary projectiles now leave along the current authoritative aim. Keep a gathered spell trained on the
// target's body as it moves, including its height, using the same hand to body direction used to start the cast.
function aimGatheredProjectile(actor, target, skill = null) {
  if (!['fireball', 'frostfire'].includes(actor.pendingSpell?.spell)) return;
  const direction = skill?.lead > 0 ? spellAim(actor, target, { ...skill, aimError: 0 }, Math.random) : aimDirection(actor, target);
  actor.yaw = Math.atan2(-direction.x, -direction.z);
  actor.pitch = Math.asin(Math.max(-1, Math.min(1, direction.y)));
  actor.input = { ...actor.input, yaw: actor.yaw, pitch: actor.pitch };
}

// a foe reeling (a parry, a broken guard or balance) or bracing into an ultimate: worth a dash to reach
function reeling(foe, nowSec) {
  return (foe.staggerUntil ?? -Infinity) > nowSec || Boolean(ultimateStartup(foe, nowSec));
}

// a foe open to a blow: reeling, gathering a spell, or between chains (their last one spent, the next not yet able to
// begin: as plain as the recovery of their third strike)
function opening(foe, nowSec) {
  return reeling(foe, nowSec) || Boolean(foe.pendingSpell)
    || (!foe.attackActive && !foe.guarding && (foe.attackRestartAt ?? -Infinity) > nowSec + 0.15);
}

// a drop behind a foe, along the way a gust from `actor` would push them: within a Gale's carry
function dropBehind(actor, foe, world) {
  if (!world?.floors?.length) return false;
  const dx = foe.position.x - actor.position.x;
  const dz = foe.position.z - actor.position.z;
  const length = Math.hypot(dx, dz) || 1;
  for (let d = 1; d <= GALE_DROP; d += 1) {
    const x = foe.position.x + (dx / length) * d;
    const z = foe.position.z + (dz / length) * d;
    const ground = surfaceHeightAt(x, z, foe.position.y + 0.5, world);
    if (ground === null || ground < foe.position.y - DROP_TOO_FAR) return true;
  }
  return false;
}

function chooseCombatIntent(room, actor, target, distance, ai, nowSec, random, aggression, profile, skill = botSkill(actor), peaceful = false, world = room.world) {
  // (a guard up for a blow that has been turned is let go at once to answer the opening it made: a parry followed up)
  const read = readOf(ai, target.id);
  // (a Bot Duel's rival is where a newcomer first meets a knight: there its courtesy is kept, not merely likely (the mode's
  // newcomerCourtesy); a Practice drill fights a knight standing to watch it as it always has)
  const duelCourtesy = room.courtesy === true && target.actorKind === 'human';
  // (its guard has just stopped a blow: decided once for each, whether it answers)
  const justStopped = nowSec - read.answeredAt < COUNTER_SEC;
  if (justStopped && ai.counterFor !== read.answeredAt) {
    ai.counterFor = read.answeredAt;
    ai.counters = random() < (skill.counter ?? 0);
  }
  const countering = justStopped && ai.counters && !peaceful && distance <= PUNISH_RANGE && profile.sword;
  const followUp = actor.guarding && !peaceful && ((skill.punish > 0 && opening(target, nowSec) && distance <= PUNISH_RANGE) || countering);
  if ((actor.guarding && !followUp) || actor.attackActive || actor.attackHeld || actor.pendingSpell) return;
  // going round something to reach its foe: nothing to throw at, nothing to dash at, until it is round
  if (ai.goingRound && !profile.flee) return;
  // the opening peace: it starts nothing (a ward against a foe coming at it is no attack)
  if (peaceful) {
    if (profile.ward && shouldHarden(room, actor, target, distance, nowSec, wardReadyAt(actor, ai, profile))) callWard(room, actor, ai, profile, target, nowSec);
    return;
  }
  // backing off to heal: it starts nothing (turning to throw a spell would turn it back toward its foe)
  const retreating = nowSec < (ai.retreatUntil ?? -Infinity);
  const open = opening(target, nowSec);

  // a kind that runs (Sir Runs-a-Lot): away and across when pressed, with a dash to the side, never a blow
  if (profile.flee) {
    if (distance < RUNNER.closeCall && random() < profile.dash * aggression) {
      // running (its back to its foe): on along the way it runs; facing them (caught): aside
      const toward = aimDirection(actor, target);
      const facing = { x: -Math.sin(actor.yaw), z: -Math.cos(actor.yaw) };
      if (facing.x * toward.x + facing.z * toward.z < 0) tryDash(room, actor.id, facing, nowSec);
      else dashAside(room, actor, target, ai, nowSec);
    }
    return;
  }

  // a swordsman with a full prowess meter calls its ultimate as a fight is joined (a foe close, not already reeling
  // itself), never at nothing
  // (a better knight calls it when it will tell: a foe reeling or low, or a moment's opening)
  const telling = !skill.smartUltimate || open || (target.health ?? 100) <= 50 || (!target.guarding && !target.attackActive);
  if (profile.sword && !retreating && telling && (actor.prowess ?? 0) >= PROWESS.full && !actor.ultimateState && distance <= ULTIMATE_RANGE) {
    if (tryUltimate(room, actor.id, nowSec)) return;
  }

  // a kind that carries a ward (Sheathe in Steel) hardens as a fight begins, never at nothing
  if (profile.ward && shouldHarden(room, actor, target, distance, nowSec, wardReadyAt(actor, ai, profile))) {
    if (callWard(room, actor, ai, profile, target, nowSec)) return;
  }

  // one with no sword answers an opening with a spell, if it has one ready: that is what its guard was for
  const castNow = !profile.sword && profile.spells && open && nowSec >= (actor.spellReadyAt ?? 0) && random() < Math.max(0.3, skill.punish ?? 0);
  // a kind that keeps its distance slips aside and away when a foe gets inside it
  if (!castNow && profile.keepRange && distance < profile.keepRange[0] - 1.5 && random() < profile.dash * aggression) {
    dashAside(room, actor, target, ai, nowSec);
    return;
  }

  const patient = circling(read, distance, nowSec) && !open && !countering;
  // a swordsman lunges in from just beyond reach, to close to the blade
  if (!patient && !retreating && profile.lunge && distance >= profile.lunge[0] && distance <= profile.lunge[1] && random() < 0.45 * aggression) {
    const direction = aimDirection(actor, target);
    if (tryDash(room, actor.id, { x: direction.x, z: direction.z }, nowSec)) return;
  }
  // an opening a dash away: a better knight closes on it at once
  if (!retreating && skill.punish > 0 && profile.sword && reeling(target, nowSec) && distance > MELEE_RANGE && distance <= 5.5 && random() < skill.punish) {
    const direction = aimDirection(actor, target);
    if (tryDash(room, actor.id, { x: direction.x, z: direction.z }, nowSec)) return;
  }

  // a raised guard: a patient knight answers it with a spell, which a guard does not stop
  const projectile = profile.spells && ['fireball', 'frostfire'].includes(actor.spell);
  const answerGuard = skill.patience > 0 && target.guarding && !open && projectile && nowSec >= (actor.spellReadyAt ?? 0) && random() < skill.patience;
  // (a squire now and then swings from just out of reach)
  const reach = (open && skill.punish > 0 || countering ? PUNISH_RANGE : MELEE_RANGE) + (skill.mistakes > 0 && random() < skill.mistakes ? 0.7 : 0);
  // where they will be when the blow would land: not begun at a foe already on their way out, begun in good time at
  // one on their way in (having swung at nothing lately makes it judge the better)
  const measure = Math.min(1, (skill.measure ?? 0) + lesson(read, 'whiffed', nowSec, skill, 2) * 0.4);
  const then = distanceIn(actor, target, distance, SWORD_STRIKE_TIMES[0], measure);
  // Meet their return with a single cut, or throw across the space they left.
  const returning = distance - then > 0.45 && lesson(read, 'withdrawal', nowSec, skill, 1.8) > 0.35;
  const inReach = (returning && distance < 4 && then <= FOE_REACH - 0.25) || then <= FOE_REACH && (distance <= reach || (measure >= 0.5 && distance <= MEET_RANGE && then <= MELEE_RANGE * 0.9));
  // (and one who will not trade does not begin a swing into a blow already on its way that lands first)
  const incoming = skill.yields && distance <= FOE_REACH ? nextContactAt(target, nowSec) : null;
  const wary = Number(skill.yields) + lesson(read, 'traded', nowSec, skill, 2);
  const losing = incoming !== null && incoming < nowSec + SWORD_STRIKE_TIMES[0] && !open && (wary >= 1 || random() < wary);
  // (a courteous step off holds though the foe still reels from the blow before it)
  const resting = nowSec < (ai.breathUntil ?? -Infinity) && ((!open && !countering) || (ai.courteousRest && !showsFight(read, nowSec, { walking: false })));
  const waiting = !open && !countering && waitsOut(target, ai, read, nowSec, random, skill);
  if (!retreating && !answerGuard && !losing && !resting && !waiting && profile.sword && inReach) {
    if (beginAttack(room, actor.id, nowSec)) {
      // (held a whole chain, or as long as it likes before deciding again; a foe left open, pressed to the end)
      const [least, spread] = open ? [1.9, 0.3] : skill.chain;
      ai.attackReleaseAt = nowSec + least + random() * spread;
      const fighting = showsFight(read, nowSec, { walking: !duelCourtesy });
      // (one, unhurried, at a foe who has not raised a hand; in a duel, even reeling from the last, they are not pressed,
      // and by a courteous knight, the Squire's or the Knight's, always)
      const courteous = !fighting && ((duelCourtesy && (skill.courtesy ?? 0) >= 0.5) || random() < (skill.courtesy ?? 0));
      // how long an exchange it means this to be (one blow where a guard has just given it the moment, or at a guard
      // it means to wear down; one, unhurried, at a foe who has not raised a hand), then a step off before the next
      if (skill.bout && ((duelCourtesy && courteous) || !reeling(target, nowSec))) {
        // On a crowded Edge field leave slightly more space between bot
        // exchanges. No truce, damage modifiers or hesitation in the last duel.
        const eased = room.edgeOfVictory && target.actorKind === 'bot'
          && !edgeDuelOf(room.edgeOfVictory, actor.id)
          && foesOf(room, actor, ['bot', 'human']).length > 1 && random() < 0.32;
        const strikes = countering || target.guarding || courteous || returning || eased ? 1 : open ? 3 : boutOf(skill, random);
        ai.attackReleaseAt = Math.min(ai.attackReleaseAt, nowSec + boutHold(strikes));
        const [rest, more] = skill.breath ?? [0, 0];
        // (and a step off after it: in a duel a long one, time for a newcomer to find their guard)
        const held = fighting ? 0 : (duelCourtesy ? 3.5 : 1.3) * (skill.courtesy ?? 0);
        ai.breathUntil = nowSec + boutHold(strikes) + rest + random() * more + held + (eased ? 0.25 : 0);
        ai.courteousRest = duelCourtesy && courteous;
      }
    }
    return;
  }

  // (a Gale, to a knight who knows its worth, is for a foe with a drop behind them; otherwise only now and then)
  // (one that turns through its spells judges the next in turn, never the one last in its hand)
  const galeWorth = profile.spellCycle || actor.spell !== 'gale' || !(skill.edgeGale > 0) || dropBehind(actor, target, world) || random() >= skill.edgeGale;
  // (a foe who has not raised a hand is not thrown at from across the yard: now and then, by one with any courtesy; in
  // a duel never, by a courteous knight, the Squire's or the Knight's: a chance drawn at every thought soon gives way)
  const courtesy = skill.courtesy ?? 0;
  const unfair = !showsFight(read, nowSec, { walking: !duelCourtesy })
    && ((duelCourtesy && courtesy >= 0.5) || random() >= 1 - courtesy * 0.8);
  if (!retreating && profile.spells && galeWorth && !unfair && (answerGuard || waiting || castNow || (patient && distance > 3.3 && !target.attackActive) || random() < 0.42 * aggression)) {
    // one that turns through its spells casts the next in turn that can reach (a Gale only from close by)
    const spell = profile.spellCycle ? nextCycledSpell(profile.spellCycle, ai.lastSpell, distance, (id) => castRange(spellFor(id))) : actor.spell;
    // (Let Life Loose is for one out of breath, who can afford it)
    const worthIt = spell !== 'let_life_loose' || ((actor.guardStamina ?? 0) < 25 && (actor.health ?? 0) > 55);
    if (spell && worthIt && distance <= castRange(spellFor(spell))) {
      const carried = actor.spell;
      actor.spell = spell;
      // A line of lightning is instant: aim where the opponent actually is.
      // Physical bolts travel at different speeds, and are led accordingly.
      const payload=spellFor(spell);
      const aimed=payload.kind==='line'?aimDirection(actor,target):
        spellAim(actor,target,skill,random,payload.speed??(payload.kind==='shield'?SHIELD_THROW.speed:24));
      if (tryCastSpell(room, actor.id, aimed, nowSec)) {
        ai.lastSpell = spell;
        // and has it back sooner than a knight would
        if (profile.spellCooldown) actor.spellReadyAt = nowSec + (actor.spellReadyAt - nowSec) * profile.spellCooldown;
        return;
      }
      if (!profile.spellCycle) actor.spell = carried;
    }
  }

  // (a kind that keeps its distance dashes in only from well beyond it)
  if (!patient && !retreating && distance > (profile.keepRange ? profile.keepRange[1] + 2 : 5) && random() < profile.dash * aggression) {
    const direction = aimDirection(actor, target);
    tryDash(room, actor.id, { x: direction.x, z: direction.z }, nowSec);
  }
}

// a guard raised in front of it: decided once each time one goes up, whether it waits it out at the blade's edge (a
// while), or goes at it; having had its blows stopped or turned lately makes it the likelier to wait
function waitsOut(target, ai, read, nowSec, random, skill) {
  if (!target.guarding || read.guardSeenAt === null || nowSec - read.guardSeenAt < skill.reaction[0]) return nowSec < (ai.siegeUntil ?? -Infinity) && target.guarding;
  // (nearly through it: pressed home)
  if (read.stoppedRun >= SIEGE.breaking) return false;
  if (!read.guardPlan) {
    const patient = (skill.siege ?? 0) + Math.max(lesson(read, 'stopped', nowSec, skill), lesson(read, 'turned', nowSec, skill, 2)) * 0.4;
    read.guardPlan = random() < patient ? 'wait' : 'press';
    if (read.guardPlan === 'wait') ai.siegeUntil = nowSec + SIEGE.maxSec * (0.6 + random() * 0.4);
  }
  if (read.guardPlan === 'wait' && nowSec >= ai.siegeUntil) read.guardPlan = 'press';
  return read.guardPlan === 'wait';
}

// a better knight, low and with its foe well ahead, backs off to let its health come back (RETREAT); caught, it fights
function considerRetreat(actor, foe, distance, ai, nowSec, skill) {
  if (!(skill.retreat > 0)) return;
  const backing = nowSec < (ai.retreatUntil ?? -Infinity);
  if (backing) {
    const caught = distance <= RETREAT.upon && (foe.attackActive || foe.pendingSpell);
    if ((actor.health ?? 100) >= RETREAT.healed || caught) {
      ai.retreatUntil = -Infinity;
      // (caught, it fights for a while before it tries again)
      if (caught) ai.retreatAgainAt = nowSec + 4;
    }
    return;
  }
  const low = (actor.health ?? 100) <= skill.retreat && (foe.health ?? 100) >= (actor.health ?? 100) + RETREAT.ahead;
  if (low && distance > RETREAT.upon && nowSec >= (ai.retreatAgainAt ?? -Infinity)) ai.retreatUntil = nowSec + RETREAT.maxSec;
}

// a dash aside (and a little away) from a foe: the way it is already circling
function dashAside(room, actor, target, ai, nowSec) {
  const direction = aimDirection(actor, target);
  const side = ai.strafeDirection || 1;
  tryDash(room, actor.id, { x: -direction.x * 0.4 - direction.z * side, z: -direction.z * 0.4 + direction.x * side }, nowSec);
}

// Mr. Melee's judgment of when to harden (from what it can see): its Steel ready and not already on, and a fight about
// to begin: a foe close and swinging, or closing fast, or all but in reach; or a spell gathering in a foe's hand close
// by, or one of theirs already on its way to it
const HARDEN = Object.freeze({ near: 3.4, reach: 2.5, closing: 2, spellNear: 8, projectileNear: 7 });

// when a kind's ward is ready: one that only carries the ward keeps it in its spell's place (the spell's own clock); one
// that also throws spells keeps it on a clock of its own
function wardReadyAt(actor, ai, profile) {
  return profile.spells ? ai.wardReadyAt ?? -Infinity : actor.spellReadyAt ?? 0;
}

// call the ward. For a kind that also throws spells, it is called beside them: the spell it carries and that spell's
// clock are left exactly as they were, and the ward waits out a knight's full cooldown on its own
function callWard(room, actor, ai, profile, target, nowSec) {
  const carried = actor.spell;
  const ready = actor.spellReadyAt;
  if (profile.spells) actor.spellReadyAt = -Infinity;
  actor.spell = profile.ward;
  const called = tryCastSpell(room, actor.id, aimDirection(actor, target), nowSec);
  if (profile.spells) {
    if (called) ai.wardReadyAt = nowSec + spellFor(profile.ward).cooldownSec;
    actor.spellReadyAt = ready;
    actor.spell = carried;
  }
  return called;
}

function shouldHarden(room, actor, target, distance, nowSec, readyAt = actor.spellReadyAt ?? 0) {
  if (nowSec < readyAt || steelStrength(actor.steel, nowSec) > 0.15) return false;
  const dx = target.position.x - actor.position.x;
  const dz = target.position.z - actor.position.z;
  const length = Math.hypot(dx, dz) || 1;
  // how fast the foe is coming (their own motion toward it)
  const closing = -(((target.velocity?.x ?? 0) * dx + (target.velocity?.z ?? 0) * dz) / length);
  if (distance <= HARDEN.near && (target.attackActive || closing > HARDEN.closing || distance <= HARDEN.reach)) return true;
  if (target.pendingSpell && distance <= HARDEN.spellNear) return true;
  for (const projectile of room.projectiles?.values?.() ?? []) {
    if (projectile.ownerId !== target.id) continue;
    const px = actor.position.x - projectile.position.x;
    const pz = actor.position.z - projectile.position.z;
    const away = Math.hypot(px, pz);
    const toward = (projectile.velocity.x * px + projectile.velocity.z * pz) / (away || 1);
    if (away <= HARDEN.projectileNear && toward > 0) return true;
  }
  return false;
}

// how near a foe must be for a spell to be worth it: a Fireball carries; a Gale is felt only near its heart
function castRange(spell) {
  return spell.kind === 'cone' ? spell.cone.reach : FIREBALL_RANGE;
}

// how far a knight could run along a heading before something stops it (m, up to `reach`): a solid at knee or chest
// height, or the ground falling away (a drop of more than a storey, or none at all)
const DROP_TOO_FAR = 2.5;

function openRun(actor, yaw, world, reach = 8) {
  const dx = -Math.sin(yaw);
  const dz = -Math.cos(yaw);
  let clear = reach;
  for (const height of [0.4, 0.9]) {
    const hit = world?.solids?.length
      ? findSwordWorldHit([actor.position.x, actor.position.y + height, actor.position.z], [dx, 0, dz], reach, world.solids)
      : null;
    if (hit) clear = Math.min(clear, hit.distance);
  }
  if (world?.floors?.length) {
    for (let d = 1; d < clear; d += 1) {
      const ground = surfaceHeightAt(actor.position.x + dx * d, actor.position.z + dz * d, actor.position.y + 0.1, world);
      if (ground === null || ground < actor.position.y - DROP_TOO_FAR) return d - 0.5;
    }
  }
  return clear;
}

function forwardLaneBlocked(actor, yaw, world) {
  if (!world?.solids?.length) return false;
  const direction = [-Math.sin(yaw), 0, -Math.cos(yaw)];
  const origin = [actor.position.x, actor.position.y + 0.9, actor.position.z];
  return Boolean(findSwordWorldHit(origin, direction, AVOID_PROBE_RANGE, world.solids));
}

function resetProgressSample(actor, ai, nowSec) {
  ai.progressSampleAt = nowSec;
  ai.progressSamplePosition = { x: actor.position.x, z: actor.position.z };
}

function detectStuckMovement(actor, ai, nowSec, wantsMeaningfulMovement) {
  if (nowSec < ai.escapeUntil) return;
  if (!wantsMeaningfulMovement) {
    resetProgressSample(actor, ai, nowSec);
    return;
  }
  if (nowSec - ai.progressSampleAt < PROGRESS_SAMPLE_SEC) return;

  const progress = Math.hypot(
    actor.position.x - ai.progressSamplePosition.x,
    actor.position.z - ai.progressSamplePosition.z,
  );
  resetProgressSample(actor, ai, nowSec);
  if (progress >= MIN_PROGRESS_METERS) return;

  ai.strafeDirection *= -1;
  ai.avoidDirection = ai.strafeDirection;
  ai.avoidUntil = -Infinity;
  ai.escapeUntil = nowSec + ESCAPE_DURATION_SEC;
}

// Sir Runs-a-Lot, pressed: it turns and runs this far off straight away from its foe, to one side and then the other,
// at a sprint while it has the breath (at 35 degrees a sprint still outruns a knight at a run, not one at a sprint);
// inside `caught` it faces its foe instead, so its guard is up where the blow is
// (lines: the angles off straight away it weighs; farFromMiddle: this far out from the arena's middle, it bends fully
// back toward it; within nearMiddle it pays the middle no mind; closeCall: inside this it spends its dash, along the
// way it is running)
const RUNNER = Object.freeze({
  fleeOffDeg: 35, caught: 2.2, zigSec: [1.6, 3.4], lines: Object.freeze([35, 60, 90, 115]), nearMiddle: 7, farFromMiddle: 16,
  closeCall: 3.2,
});

// the open middle of an arena: the middle of where knights spawn (worked out once per world)
const MIDDLES = new WeakMap();
function arenaMiddle(world) {
  if (!world?.spawnPoints?.length) return { x: 0, z: 0 };
  let middle = MIDDLES.get(world);
  if (!middle) {
    const n = world.spawnPoints.length;
    middle = {
      x: world.spawnPoints.reduce((sum, p) => sum + p.x, 0) / n,
      z: world.spawnPoints.reduce((sum, p) => sum + p.z, 0) / n,
    };
    MIDDLES.set(world, middle);
  }
  return middle;
}

function updateMovement(actor, target, distance, ai, aggression, world, nowSec, profile, way = null, skill = botSkill(actor)) {
  let yaw = yawToward(actor, way ? { position: way } : target);
  actor.yaw = yaw;
  actor.pitch = 0;
  let pitch = 0;
  let held = { attack: false, guard: false };
  let fleeing = false;

  let forward = distance > MELEE_RANGE * 0.85 ? Math.max(0.45, aggression) : 0;
  let right = 0;
  if (distance < 7) right = ai.strafeDirection * (distance <= MELEE_RANGE ? profile.footwork ?? 0.55 : 0.32) * aggression;
  if (way) {
    // no straight way to its foe: round by the waypoints, at a run
    forward = 1;
    right = 0;
  } else if (profile.keepRange) {
    // a kind that keeps its distance: in when too far, out when too near, across in between (a runner runs across)
    const [near, far] = profile.keepRange;
    if (profile.flee) {
      // a runner makes you chase: it circles across your line at a distance, and when you press it, it turns and runs
      // off at an angle, cutting back the other way every few seconds (a zig-zag, never a straight retreat)
      if (!(nowSec < (ai.zigUntil ?? -Infinity))) {
        ai.strafeDirection = -(ai.strafeDirection || 1);
        const [shortest, longest] = RUNNER.zigSec;
        ai.zigUntil = nowSec + shortest + ((Math.abs(Math.sin(nowSec * 12.9898)) * 43758.5453) % 1) * (longest - shortest);
      }
      // caught: a foe in reach and swinging; it turns to face the blow (and guards: considerDefense)
      const caught = distance <= RUNNER.caught && target.attackActive;
      if (distance < near && !caught) {
        // away from the foe (yaw + half a turn), bent off to the side it is cutting toward; a wall or a drop that way,
        // and it cuts back the other way at once (and if both are shut, straight across its foe's line)
        // (it looks for open ground ahead, not just the next step, and the further it is from the open middle of the
        // arena the more it bends back toward it: it runs loops round its foe rather than into a corner)
        const heading = (side, off) => yaw + Math.PI - side * off * (Math.PI / 180);
        const side = ai.strafeDirection || 1;
        const middle = arenaMiddle(world);
        const outX = middle.x - actor.position.x;
        const outZ = middle.z - actor.position.z;
        const out = Math.hypot(outX, outZ) || 1;
        const pull = Math.max(0, Math.min(1, (out - RUNNER.nearMiddle) / (RUNNER.farFromMiddle - RUNNER.nearMiddle)));
        let chosen = [side, RUNNER.fleeOffDeg];
        let best = -Infinity;
        for (const off of RUNNER.lines) {
          for (const way of [side, -side]) {
            const h = heading(way, off);
            const room = openRun(actor, h, world);
            const inward = (-Math.sin(h) * outX - Math.cos(h) * outZ) / out;
            const score = Math.min(room, 8) / 8 * 2 - (room < 3 ? 3 : 0) + inward * pull * 1.5
              + (way === side ? 0.3 : 0) - (off - RUNNER.fleeOffDeg) / 100;
            if (score > best) { best = score; chosen = [way, off]; }
          }
        }
        if (chosen[0] !== side) {
          ai.strafeDirection = chosen[0];
          ai.zigUntil = nowSec + RUNNER.zigSec[0];
        }
        yaw = heading(...chosen);
        actor.yaw = yaw;
        forward = 1;
        right = 0;
        fleeing = true;
      } else {
        forward = distance > far ? 0.6 : caught ? -0.6 : 0;
        right = ai.strafeDirection;
      }
    } else {
      forward = distance > far ? 0.75 : distance < near ? -0.8 : 0;
      right = ai.strafeDirection * 0.6;
    }
  }
  // out of a swing's reach it saw coming (spacing), and back in after it: never standing in it
  const spacing = !way && nowSec < (ai.spaceUntil ?? -Infinity) && distance < FOE_REACH + 0.3;
  if (spacing) {
    forward = -0.9;
    right = ai.strafeDirection * 0.35;
  }
  if(skill.activeRead&&nowSec<(ai.hazardUntil??-Infinity)&&!way&&ai.hazardDirection){
    // Preserve the camera-facing target while moving in a physically
    // meaningful direction away from the active volume (or across a wave).
    const h=ai.hazardDirection,fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    forward=clamp(h.x*fx+h.z*fz,-1,1);
    right=clamp(h.x*Math.cos(yaw)-h.z*Math.sin(yaw),-1,1);
  }
  // backing off to heal: away from its foe, at a run, across and away rather than straight back
  const retreating = !way && !profile.flee && nowSec < (ai.retreatUntil ?? -Infinity);
  if (retreating) {
    yaw += Math.PI - (ai.strafeDirection || 1) * 0.5;
    actor.yaw = yaw;
    forward = 1;
    right = 0;
    fleeing = true;
  }
  const read = readOf(ai, target.id);
  const swordplay = !way && !profile.flee && !profile.keepRange && !spacing && !fleeing;
  if (swordplay && !opening(target, nowSec)) {
    if (circling(read, distance, nowSec) && !actor.attackActive) {
      forward = distance < 3.2 ? -0.6 : distance > 4.5 ? 0.35 : 0;
      right = (ai.strafeDirection || 1) * 0.82;
    } else if (nowSec < (ai.breathUntil ?? -Infinity) && !actor.attackActive && distance < BREATH_RANGE[1] + 1) {
      // between exchanges: off to a sword and a half, circling, its eyes on them
      forward = distance < BREATH_RANGE[0] ? -0.75 : distance > BREATH_RANGE[1] ? 0.4 : 0;
      right = (ai.strafeDirection || 1) * 0.55;
    } else if (target.guarding && read.guardPlan === 'wait' && distance < SIEGE.range[1] + 1.5) {
      // a guard waited out, at the blade's edge, going round it
      forward = distance < SIEGE.range[0] ? -0.5 : distance > SIEGE.range[1] ? 0.5 : 0;
      right = (ai.strafeDirection || 1) * 0.75;
    } else if (distance > 3.6 && distance < 14) {
      // coming in on a foe who throws: across their line as well as down it
      const shy = Math.max(lesson(read, 'shot', nowSec, skill, 2), target.pendingSpell ? skill.measure ?? 0 : 0);
      if (shy > 0) right = (ai.strafeDirection || 1) * Math.max(Math.abs(right), 0.35 + 0.5 * shy);
    }
  }
  // a drop at its back and a foe in front: round, toward the open middle, and never a step back
  if (!way && distance < 4.5 && mindsItsBack(actor, target, ai, world, nowSec, skill)) {
    const middle = arenaMiddle(world);
    const side = Math.cos(yaw) * (middle.x - actor.position.x) - Math.sin(yaw) * (middle.z - actor.position.z);
    ai.strafeDirection = side >= 0 ? 1 : -1;
    right = ai.strafeDirection;
    forward = Math.max(0.15, forward);
  }
  if ((actor.guarding || actor.attackActive) && !spacing) forward = Math.min(forward, 0.28);
  // (a kind that keeps its distance uses the moment a foe reels to have it back: its guard down, and away)
  if (profile.keepRange && !profile.flee && !actor.pendingSpell && reeling(target, nowSec) && distance < profile.keepRange[0]) {
    if (actor.guarding && ai.guardUntil > nowSec + 0.02) ai.guardUntil = nowSec;
    forward = -1;
  }
  // spinning in a Vortex: straight at its foe, to keep them inside the blade, looking at them (its embers go there)
  const spinning = !way && !profile.flee && Boolean(vortexing(actor, nowSec));
  if (spinning) {
    forward = distance > 1.3 ? 1 : 0.2;
    right = ai.strafeDirection * 0.2;
    pitch = Math.asin(Math.max(-1, Math.min(1, aimDirection(actor, target).y)));
    actor.pitch = pitch;
    // and steers it by how far off they are: the blade up close, the fire from further off, balanced between
    // (the guard's button is the blade's, the attack's the fire's: ultimates.mjs vortexEmphasisWanted)
    held = { guard: distance <= VORTEX_STEER.blade, attack: distance >= VORTEX_STEER.fire };
  }

  const escapeExpired = ai.escapeUntil !== -Infinity && nowSec >= ai.escapeUntil;
  if (escapeExpired) {
    ai.escapeUntil = -Infinity;
    resetProgressSample(actor, ai, nowSec);
  }

  const priorInput = actor.input ?? { forward: 0, right: 0 };
  const wantsMeaningfulMovement = distance > MELEE_RANGE * 0.85
    && (priorInput.forward > 0.4 || Math.abs(priorInput.right) > 0.4);
  if (!escapeExpired) detectStuckMovement(actor, ai, nowSec, wantsMeaningfulMovement);

  if (nowSec < ai.escapeUntil) {
    forward = actor.guarding || actor.attackActive ? 0 : -0.18;
    right = ai.strafeDirection * 0.92;
  } else {
    const blocked = forward > 0 && forwardLaneBlocked(actor, yaw, world);
    if (blocked && nowSec >= ai.avoidUntil) {
      ai.avoidDirection = ai.strafeDirection || ai.avoidDirection || 1;
      ai.avoidUntil = nowSec + AVOID_DURATION_SEC;
    }
    if (nowSec < ai.avoidUntil) {
      forward = Math.min(forward, 0.24);
      right = ai.avoidDirection * 0.88;
    }
  }

  // close long gaps at a sprint, but keep enough stamina in reserve to block when the fight starts. Run down to that
  // reserve, it walks until it has its breath back: sprinting again the moment the bar edges over the reserve would
  // spend each tick of it and restart the wait before stamina returns, pinning the bot at the reserve
  // (a foe who keeps opening ground is run down, unless they are turning on it or it is too badly hurt to want to)
  const fleeingFoe = !way && !spacing && !fleeing && !circling(read, distance, nowSec) && !profile.flee && !profile.keepRange && distance > CHASE.from && !target.attackActive
    && distanceIn(actor, target, distance, 1) - distance > CHASE.opening && (actor.health ?? 100) > 30;
  if (fleeingFoe && !(nowSec < (ai.chaseUntil ?? -Infinity)) && !(nowSec < (ai.chaseAgainAt ?? -Infinity))) {
    ai.chaseAgainAt = nowSec + 0.8;
    const want = (skill.chase ?? 0) + Math.max(lesson(read, 'whiffed', nowSec, skill), lesson(read, 'shot', nowSec, skill, 2)) * 0.4;
    if (Math.abs(Math.sin(nowSec * 78.233 + actor.position.x * 12.9898) * 43758.5453) % 1 < want) ai.chaseUntil = nowSec + 1.1;
  }
  const chasing = fleeingFoe && nowSec < (ai.chaseUntil ?? -Infinity);
  if (chasing) { forward = 1; right *= 0.5; }
  const reserve = chasing ? Math.min(CHASE.reserve, skill.sprintReserve ?? CHASE.reserve) : skill.sprintReserve ?? BOT_SPRINT_STAMINA_RESERVE;
  const stamina = actor.guardStamina ?? 0;
  if (stamina <= reserve) ai.winded = true;
  else if (stamina >= reserve + BOT_SPRINT_RECOVERY) ai.winded = false;
  const sprint = forward > 0.4
    && (distance > BOT_SPRINT_DISTANCE || fleeing || chasing)
    && stamina > reserve && !ai.winded
    && nowSec >= ai.escapeUntil
    && nowSec >= ai.avoidUntil;

  // a bot never walks itself off a ledge: a drop ahead the way it is moving, and it circles the other way, or stops
  // (a blow or a gust can still send it over)
  if (dropAhead(actor, yaw, forward, right, world)) {
    right = -right;
    ai.strafeDirection = -(ai.strafeDirection || 1);
    if (dropAhead(actor, yaw, forward, right, world)) {
      forward = Math.min(0, forward);
      right = 0;
      if (dropAhead(actor, yaw, forward, right, world)) forward = 0;
    }
  }

  actor.input = {
    forward: clamp(forward, -1, 1),
    right: clamp(right, -1, 1),
    jump: false,
    sprint,
    yaw,
    pitch,
    ...held,
  };
}

// whether a blow from this foe would carry it over something, and it has noticed (looked for a few times a second)
function mindsItsBack(actor, foe, ai, world, nowSec, skill) {
  if (!(skill.footing > 0) || !Number.isFinite(world?.abyssY)) return false;
  if (nowSec >= (ai.backLookAt ?? -Infinity)) {
    ai.backLookAt = nowSec + 0.35 + (1 - skill.footing) * 0.9;
    ai.dropAtBack = dropBehind(foe, actor, world);
  }
  return Boolean(ai.dropAtBack);
}

// a fall ahead of a body moving with this input: a stride or two that way, no ground (or ground far below) anywhere
// under a body's width (a crack narrower than a knight is no fall), and no wall first
const LEDGE = Object.freeze({ probes: Object.freeze([0.8, 1.5]), fall: 2, halfWidth: 0.35 });

function dropAhead(actor, yaw, forward, right, world) {
  if (!world?.floors?.length) return false;
  const x = -Math.sin(yaw) * forward + Math.cos(yaw) * right;
  const z = -Math.cos(yaw) * forward - Math.sin(yaw) * right;
  const length = Math.hypot(x, z);
  if (length < 0.1) return false;
  const [dx, dz] = [x / length, z / length];
  const { y } = actor.position;
  for (const reach of LEDGE.probes) {
    const px = actor.position.x + dx * reach;
    const pz = actor.position.z + dz * reach;
    const wall = (world.solids ?? []).some((s) => s.center[1] - s.size[1] / 2 < y + 1 && s.center[1] + s.size[1] / 2 > y + 0.3
      && Math.abs(px - s.center[0]) < s.size[0] / 2 && Math.abs(pz - s.center[2]) < s.size[2] / 2);
    if (wall) return false;
    // (ground above the feet there is a climb ahead, not a fall: any floor up to a storey up counts)
    const footing = [0, -LEDGE.halfWidth, LEDGE.halfWidth].some((side) => {
      const ground = surfaceHeightAt(px - dz * side, pz + dx * side, y + 3, world);
      return ground !== null && ground >= y - LEDGE.fall;
    });
    if (!footing) return true;
  }
  return false;
}

// the fallen foe's body, and how long the bot takes over it (see POST_KILL)
function beginPostKill(room, actor, fallen, ai, nowSec, random) {
  const confirm = POST_KILL.confirm[0] + random() * (POST_KILL.confirm[1] - POST_KILL.confirm[0]);
  const settle = POST_KILL.settle[0] + random() * (POST_KILL.settle[1] - POST_KILL.settle[0]);
  const roll = random();
  const style = roll < POST_KILL.styles[0] ? 'still' : roll < POST_KILL.styles[0] + POST_KILL.styles[1] ? 'back' : 'aside';
  ai.postKill = {
    body: { x: fallen.position.x, z: fallen.position.z },
    confirmUntil: nowSec + confirm,
    until: nowSec + confirm + settle,
    style,
    // a step lasts a moment at the start of the look; aside goes left or right
    stepUntil: nowSec + 0.18 + random() * 0.12,
    side: random() < 0.5 ? -1 : 1,
    walk: POST_KILL.walk * (0.9 + random() * 0.25),
  };
  ai.targetId = null;
  ai.patrol = null;
  // no more pressure on the body: the button is let go (a swing already under way still lands)
  if (actor.attackHeld) endAttack(room, actor.id, nowSec);
  ai.attackReleaseAt = -Infinity;
  if (actor.guarding) setGuard(room, actor.id, false, nowSec);
}

// a live foe close enough to matter (it ends the pause over a body at once)
function threatNear(room, actor, targetKinds) {
  const foe = nearestHuman(room, actor, targetKinds);
  return foe && distance2d(actor, foe) <= POST_KILL.threat ? foe : null;
}

// over the body: a look at it, then a step back and a turn toward whoever is left (or the arena's middle)
function postKillMovement(room, actor, ai, nowSec, targetKinds) {
  const body = { position: { x: ai.postKill.body.x, z: ai.postKill.body.z } };
  const next = nearestHuman(room, actor, targetKinds);
  const pk = ai.postKill;
  if (nowSec < pk.confirmUntil) {
    // looking down at it: from where it stands, or after a quick step back or aside
    const stepping = nowSec < pk.stepUntil && pk.style !== 'still';
    const forward = stepping && pk.style === 'back' ? -POST_KILL.step : 0;
    const right = stepping && pk.style === 'aside' ? pk.side * POST_KILL.step : 0;
    actor.input = { forward, right, jump: false, sprint: false, yaw: yawToward(actor, body), pitch: -0.25 };
    return;
  }
  // then a walk away from it, toward whoever is left (or the arena's middle)
  const toward = next ?? { position: { x: 0, z: 0 } };
  actor.input = { forward: pk.walk, right: 0, jump: false, sprint: false, yaw: yawToward(actor, toward), pitch: 0 };
}

// nobody to fight (the foe is down and not back yet): walk the middle of the arena, not the body or a spawn
function patrol(actor, ai, nowSec, random, world) {
  const here = actor.position;
  // at a spot: stand a moment and look about, then on to the next
  if (ai.patrol?.restUntil > nowSec) {
    const { lookFrom, restFrom, scan, scanRate } = ai.patrol;
    const look = lookFrom + Math.sin((nowSec - restFrom) * scanRate) * scan;
    actor.input = { forward: 0, right: 0, jump: false, sprint: false, yaw: look, pitch: 0 };
    actor.yaw = look;
    return;
  }
  const arrived = ai.patrol && Math.hypot(ai.patrol.x - here.x, ai.patrol.z - here.z) < 1.2;
  if (arrived && !ai.patrol.rested) {
    const rest = POST_KILL.patrolRest[0] + random() * (POST_KILL.patrolRest[1] - POST_KILL.patrolRest[0]);
    // it looks about one way or the other, more or less widely
    const scan = (random() < 0.5 ? -1 : 1) * (0.45 + random() * 0.5);
    Object.assign(ai.patrol, { rested: true, restFrom: nowSec, restUntil: nowSec + rest, lookFrom: actor.yaw, scan, scanRate: 1.2 + random() * 0.8 });
    actor.input = { forward: 0, right: 0, jump: false, sprint: false, yaw: actor.yaw, pitch: 0 };
    return;
  }
  const stale = !ai.patrol || arrived || nowSec > ai.patrol.until
    || forwardLaneBlocked(actor, yawToward(actor, { position: ai.patrol }), world);
  if (stale) {
    const angle = random() * Math.PI * 2;
    const reach = POST_KILL.patrolRadius * (0.35 + 0.65 * random());
    const walk = POST_KILL.patrolWalk[0] + random() * (POST_KILL.patrolWalk[1] - POST_KILL.patrolWalk[0]);
    ai.patrol = { x: Math.cos(angle) * reach, z: Math.sin(angle) * reach, until: nowSec + 6, walk };
  }
  const yaw = yawToward(actor, { position: ai.patrol });
  actor.input = { forward: ai.patrol.walk, right: 0, jump: false, sprint: false, yaw, pitch: 0 };
  actor.yaw = yaw;
}

/**
 * Decision hierarchy for team objective matches:
 * objective -> immediate danger -> useful ally support -> enemy pursuit -> reposition
 */
function selectTeamGoal(room, actor, ai, nowSec) {
  if(room.mode==='RESTLESS_DAY'){
    const goalPos=modeCall(room,'botGoal',actor);
    const enemy=foesOf(room,actor,['human','bot'])
      .filter(p=>distance2d(actor,p)<6.5&&Math.abs((p.position?.y??0)-(actor.position?.y??0))<=2.6)
      .sort((a,b)=>distance2d(actor,a)-distance2d(actor,b))[0]??null;
    return {target:enemy,goalPos,holdRing:false};
  }
  if (room.mode === 'HIGH_GROUNDS') {
    const goalPos = highGroundsBotGoal(room, actor);
    const enemy = foesOf(room, actor)
      .filter(p => distance2d(actor, p) < 9 && Math.abs((p.position?.y ?? 0) - (actor.position?.y ?? 0)) <= 3.5)
      .sort((a,b) => distance2d(actor,a) - distance2d(actor,b))[0] ?? null;
    return { target: enemy, goalPos, holdRing: Boolean(goalPos) };
  }
  if (!room.policy?.teamMode || !room.objectiveState || room.objectiveState.completed) {
    return { target: null, goalPos: null, holdRing: false };
  }

  const enemies = foesOf(room, actor);
  const activeObj = room.objectiveState.objectives[room.objectiveState.index];
  if (!activeObj) return { target: null, goalPos: null, holdRing: false };
  const objPos = activeObj.position;
  const rivalIndex = actor.rivalIndex ?? 0;
  const teamOffset = actor.team === TEAMS.DEFENDERS ? 0.9 : 0.0;
  // Role-based spatial spread inside the objective ring so teammates never stack on the exact same point
  const angle = (rivalIndex * 2.09 + teamOffset) % (2 * Math.PI);
  const spreadRadius = rivalIndex === 0 ? Math.min(1.6, activeObj.radius * 0.3) : Math.min(activeObj.radius * 0.68, 3.6);
  let goalPos = {
    x: objPos.x + Math.sin(angle) * spreadRadius,
    y: objPos.y,
    z: objPos.z + Math.cos(angle) * spreadRadius,
  };

  // World-specific tactical positioning, approach lanes, and defensive retreats
  if (typeof room.world?.tactics?.getTacticalGoal === 'function') {
    const tactical = room.world.tactics.getTacticalGoal({
      actor,
      rivalIndex,
      objectiveState: room.objectiveState,
      activeObj,
      enemies,
      defaultGoal: goalPos,
      disengageTarget: () => { ai.targetId = null; },
      nowSec,
    });
    if (tactical) goalPos = tactical;
  }


  const allies = [...room.players.values()].filter((p) => p !== actor && p.alive && areAllies(room, actor, p) && (p.actorKind !== 'human' || p.connected));
  const distToObj = distance2d(actor, { position: objPos });
  const allyInRing = allies.some((a) => distance2d(a, { position: objPos }) <= activeObj.radius - 0.3);

  // Disengage check first: drop distant fleeing enemies when the objective needs attention
  if (ai.targetId) {
    const currentTarget = room.players.get(ai.targetId);
    if (currentTarget && currentTarget.alive) {
      const targetDistFromObj = distance2d(currentTarget, { position: objPos });
      const objectiveNeedsAttention = (actor.team === TEAMS.DEFENDERS && (room.objectiveState.attackersCount > 0 || room.objectiveState.progress > 0.05))
        || (actor.team === TEAMS.ATTACKERS && room.objectiveState.progress < 1);
      if (objectiveNeedsAttention && targetDistFromObj > activeObj.radius + 6.5 && distance2d(actor, currentTarget) > 3.8) {
        ai.targetId = null;
      }
    }
  }

  // Objective ring anchoring and contesting:
  // - Attackers: if inside ring, HOLD the ring to keep capturing and prevent decay!
  //              if outside and no attacker in ring, rush to capture!
  const inRing = distToObj <= activeObj.radius;
  const isClosestTeammate = !allies.some((a) => distance2d(a, { position: objPos }) < distToObj);
  const attackerNeedsRing = actor.team === TEAMS.ATTACKERS
    && (inRing || room.objectiveState.attackersCount === 0 || !allyInRing || rivalIndex === 0);

  // - Defenders: if attackers are capturing (attackersCount > 0):
  //              if in ring, stay and contest!
  //              if outside and no defender contesting, rush into ring!
  const defenderNeedsRing = actor.team === TEAMS.DEFENDERS && room.objectiveState.attackersCount > 0
    && (inRing || room.objectiveState.defendersCount === 0 || distToObj <= activeObj.radius + 6.0);

  const holdRing = attackerNeedsRing || defenderNeedsRing;

  const pickDistributedTarget = (candidates) => {
    if (!candidates.length) return null;
    const markedIds = new Set(
      (room.teamMarks ?? [])
        .filter((m) => m.team === actor.team && m.kind === 'enemy' && m.expiresAt > nowSec)
        .map((m) => m.targetId),
    );
    let best = null;
    let bestScore = Infinity;
    for (const foe of candidates) {
      const d = distance2d(actor, foe);
      const alliesOnFoe = allies.filter((a) => a.ai?.targetId === foe.id || distance2d(a, foe) <= 2.4).length;
      const markedBonus = markedIds.has(foe.id) ? -4.5 : 0;
      const crowdPenalty = alliesOnFoe * 3.2;
      const score = d + crowdPenalty + markedBonus;
      if (score < bestScore) {
        bestScore = score;
        best = foe;
      }
    }
    return best;
  };

  // 1. Immediate self-defense: enemy right in melee reach (<= 2.8m)
  const immediate = enemies.filter((e) => distance2d(actor, e) <= 2.8);
  if (immediate.length) return { target: pickDistributedTarget(immediate), goalPos, holdRing };

  // 2. Ring duty (capturing or contesting)
  if (holdRing) {
    // Attack enemies inside or contesting the capture circle
    const enemiesInRing = enemies.filter((e) => distance2d(e, { position: objPos }) <= activeObj.radius + 0.8);
    if (enemiesInRing.length) {
      return { target: pickDistributedTarget(enemiesInRing), goalPos, holdRing: true };
    }
    // If inside ring and no enemies are inside the ring:
    if (inRing) {
      // Engage anyone who reaches into melee from the edge
      const edgeEnemy = enemies.find((e) => distance2d(actor, e) <= 2.8);
      if (edgeEnemy) return { target: edgeEnemy, goalPos, holdRing: true };
      // Otherwise hold ground in the ring! Do not chase enemies outside!
      return { target: null, goalPos, holdRing: true };
    }
    // Outside ring: rush straight to goalPos in ring
    return { target: null, goalPos, holdRing: true };
  }

  // 3. Team-marked enemy near the objective or ally
  const markedEnemies = enemies.filter((e) => (room.teamMarks ?? []).some((m) => m.team === actor.team && m.kind === 'enemy' && m.targetId === e.id && m.expiresAt > nowSec)
    && distance2d(e, { position: objPos }) <= activeObj.radius + 10.0);
  if (markedEnemies.length) return { target: markedEnemies[0], goalPos, holdRing: false };

  // 4. Useful Ally Support: help an ally fighting nearby (< 11m), prioritizing human teammates
  for (const ally of [...allies].sort((a, b) => (a.actorKind === 'human' ? -1 : 1) - (b.actorKind === 'human' ? -1 : 1))) {
    const enemyFightingAlly = enemies.filter((e) => distance2d(ally, e) <= 3.8 && distance2d(actor, e) <= 11.0);
    if (enemyFightingAlly.length) return { target: pickDistributedTarget(enemyFightingAlly), goalPos, holdRing: false };
  }

  // 5. Enemies inside or contesting the objective zone
  const enemiesAtObj = enemies.filter((e) => distance2d(e, { position: objPos }) <= activeObj.radius + 3.5);
  if (enemiesAtObj.length) {
    return { target: pickDistributedTarget(enemiesAtObj), goalPos, holdRing: false };
  }

  // 6. Flankers / vanguards engage enemies approaching the objective within a disciplined leash
  const leash = rivalIndex === 0 ? activeObj.radius + 5.5 : activeObj.radius + 10.0;
  const nearbyEnemies = enemies.filter((e) => distance2d(e, { position: objPos }) <= leash);
  if (nearbyEnemies.length) {
    return { target: pickDistributedTarget(nearbyEnemies), goalPos, holdRing: false };
  }

  // 7. No immediate enemies: proceed to capture or defend objective
  return { target: null, goalPos, holdRing: false };
}

/**
 * Every bot's decisions for this tick. actorKinds: who is played (bots; the Practice Yard's fighting dummies);
 * targetKinds: who they fight (players; a bot against a bot in a test); aggression: how readily they press (the
 * yard's opponents press less). How well each plays is its own (botSkill.mjs); the room's opening peace (peace.mjs)
 * holds every one of them off a fight until it ends.
 */
/**
 * Edge's opponents remain ordinary Castleward bots. Between encounters they
 * seek actual world pickups and move inward before the boundary overtakes
 * them; no stat boost, navigation teleport or new combat system.
 */
export function edgeBotGoal(room, actor, targetKinds = ['human','bot'], nowSec = 0) {
  const edge=room.edgeOfVictory;
  if(!edge||!actor?.alive)return null;
  // (resting: he lies where he is until he is up)
  if(actor.resting)return {...actor.position,purpose:'rest'};
  // (in a duel's own ring there is the one thing to do)
  if(edgeDuelOf(edge,actor.id))return null;
  const {center,radius}=edge;
  const rivals=[...room.players.values()].filter(p=>p.id!==actor.id && p.alive &&
    targetKinds.includes(p.actorKind) && (p.actorKind!=='human'||p.connected));
  if(rivals.some(p=>Math.hypot(p.position.x-actor.position.x,p.position.z-actor.position.z)<6))return null;
  const distance=Math.hypot(actor.position.x-center.x,actor.position.z-center.z);
  // a wide field's next ring is marked well before it closes: they start for it in time, as anyone would
  const rules=edge.config??{},elapsed=nowSec-(edge.startedAt??nowSec);
  const next=rules.sight?edgeNextRing(elapsed,rules.stages,center):null;
  if(next&&elapsed>next.closesAt-6){
    const dx=actor.position.x-next.center.x,dz=actor.position.z-next.center.z,out=Math.hypot(dx,dz);
    if(out>next.radius-2){const to=Math.max(0,next.radius-6)/Math.max(.01,out);
      return {...standingNear(room.world,{x:next.center.x+dx*to,y:0,z:next.center.z+dz*to}),purpose:'inward'};}
  }
  if(distance>radius-2.2){
    return {x:center.x+(actor.position.x-center.x)/Math.max(.01,distance)*Math.max(0,radius-4),
      y:actor.position.y,z:center.z+(actor.position.z-center.z)/Math.max(.01,distance)*Math.max(0,radius-4),
      purpose:'inward'};
  }
  // what they would go out of their way for: a spell or an ultimate where they have none (a pavise they would set down
  // and forget), and a pillow when they are hurt and nobody is about. A Technique's book means nothing to them.
  const near=rivals.reduce((least,p)=>Math.min(least,Math.hypot(p.position.x-actor.position.x,p.position.z-actor.position.z)),Infinity);
  const wants=p=>p.kind==='rest'?(actor.health<55&&near>20):p.kind==='ultimate'?!actor.ultimate:p.kind==='spell'&&!actor.spell&&p.what!=='pavise';
  let pickup=null,least=Infinity;
  for(const p of edge.pickups??[]){
    if(!p.available||!wants(p)||!edgeInside(p.position,center,radius,1)||!(rules.sight||Math.abs(p.position.y-actor.position.y)<1.2))continue;
    const far=Math.hypot(p.position.x-actor.position.x,p.position.z-actor.position.z);
    if(far<least){least=far;pickup=p;}
  }
  if(pickup && least<(rules.forage??12) && !(rules.sight && near<18)) {
    if(pickup.kind==='rest'&&least<1.2)takeFind(room,actor,pickup,nowSec);
    return {...pickup.position,purpose:'pickup'};
  }
  // with a field full of rivals nobody goes looking for one: the fewer are left, the further off a fight is worth it
  if(!rules.sight||near<Math.max(rules.wary??0,rules.sight*(1-rivals.length/(rules.defaultCompetitors??12))))return null;
  // nobody in sight: on to the next place worth going to, inside the ring to come (each has its own way round them)
  let roam=actor.edgeRoam;
  const ring=next??{center,radius};
  // (there, he stops a while and looks about him before going on)
  if(roam&&!roam.rests&&Math.hypot(roam.x-actor.position.x,roam.z-actor.position.z)<1.2)roam.rests=roam.until=nowSec+4+(roam.turn*5+(actor.rivalIndex??0)*3)%8;
  if(!roam||nowSec>roam.until||!edgeInside(roam,ring.center,ring.radius,3)){
    // (a stretch further round their own side of it, in or out: across the middle only as the ring brings them)
    const turn=(roam?.turn??(actor.rivalIndex??0)*5)+1,way=(actor.rivalIndex??0)%4===3&&radius<rules.stages[0].radius*.8?-1:1;
    const angle=Math.atan2(actor.position.z-ring.center.z,actor.position.x-ring.center.x)+way*(.3+.25*((turn*5)%7)/7),reach=ring.radius*(.45+.45*((turn*7)%11)/11);
    // (a point named off a map may lie in a tree or on a bank: the clear place nearest it is where they make for)
    roam=actor.edgeRoam={...standingNear(room.world,{x:ring.center.x+Math.cos(angle)*reach,y:0,z:ring.center.z+Math.sin(angle)*reach}),turn,until:nowSec+40};
  }
  return {...roam,purpose:'roam'};
}

// Reconsider a fight at intervals. Being human is neither a lure nor a
// deterrent. Prefer an open fight to piling into someone else's melee.
function edgeOpponent(room, actor, current, kinds, now, skill) {
  const edge = room.edgeOfVictory;
  const duel = edgeDuelOf(edge, actor.id);
  const valid = p => p?.alive && kinds.includes(p.actorKind) && (p.actorKind !== 'human' || p.connected);
  if (duel) {
    const partner = room.players.get(duel.pair.find(id => id !== actor.id));
    if (valid(partner)) return partner;
  }
  const ai = actor.ai;
  if (valid(current) && (now < ai.reviewAt || actor.attackActive || actor.pendingSpell)) return current;
  ai.reviewAt = now + 0.24 + skill.reaction[0];
  const pressure = new Map();
  for (const other of room.players.values()) {
    const id = other.ai?.targetId;
    const mark = id && room.players.get(id);
    if (other !== actor && other.alive && mark && distance2d(other, mark) < 7)
      pressure.set(id, (pressure.get(id) ?? 0) + 1);
  }
  let best = null, lowest = Infinity;
  for (const foe of foesOf(room, actor, kinds)) {
    const gap = distance2d(actor, foe);
    const vertical = Math.abs(foe.position.y - actor.position.y);
    const recent = now - (edge.blows?.get(`${foe.id}>${actor.id}`) ?? -Infinity);
    const threat = gap < 3.8 && vertical < 1.8 && foe.attackActive;
    const score = gap + Math.max(0, vertical - 1.2) * 2
      + Math.min(3, pressure.get(foe.id) ?? 0) * (threat ? 0.4 : 2.5)
      - (foe === current ? 1.25 : 0) - (threat ? 3 : 0)
      - Math.max(0, 3 - recent) * 1.4;
    if (score < lowest) { best = foe; lowest = score; }
  }
  return best;
}

// A short circling step instead of following a habitual hit-and-run attack.
// Commit once per withdrawal, leaving a window to pursue a genuine retreat.
function readFootwork(actor, foe, distance, ai, skill, profile, now, random) {
  const read = observe(actor, foe, distance, ai, now);
  const exit = read.notes.withdrawal;
  if (!exit || !profile.sword || profile.keepRange || profile.flee) return;
  if (exit.at !== read.consideredExit) {
    read.consideredExit = exit.at;
    const learned = lesson(read, 'withdrawal', now, skill, 1.8);
    if (random() < Math.min(0.96, learned * 1.45)) {
      read.circleFrom = now + reactionDelay(skill, random);
      read.circleUntil = read.circleFrom + 0.55 + learned * 0.55;
    }
  }
}

function circling(read, distance, now) {
  return distance < 6.2 && now >= read.circleFrom && now < read.circleUntil;
}

export function stepBotControllers(
  room,
  nowSec,
  world = room.world,
  { random = Math.random, actorKinds = ['bot'], targetKinds = room.edgeOfVictory ? ['human', 'bot'] : ['human'], aggression = 1 } = {},
) {
  if (room.state !== 'PLAYING') return;
  const allowedKinds = new Set(actorKinds);
  const peaceful = peaceHolds(room, nowSec, { isPlayer: (actor) => Boolean(actor) && targetKinds.includes(actor.actorKind) });

  for (const actor of room.players.values()) {
    // (Practice's Squire Lowe Lee is a dummy no controller plays: practiceAlly.mjs walks him)
    // (unaware: he has not noticed there is anyone to fight: client/tutorial/IgnoranceDuel.mjs)
    if (!allowedKinds.has(actor.actorKind) || actor.practiceAlly || actor.unaware || !actor.alive || room.inspectionFrozenActors?.has(actor.id)) continue;
    // Machine AI owns mounted pilots and their ordinary foot navigation
    // back to an intact, unoccupied machine. Regular foot combat resumes
    // when their assigned machine is destroyed or unavailable.
    if ((actor.operatingBallistaId || actor.operatingRamId || actor.operatingFightFlightId || actor.operatingMedescisionId || actor.operatingDragOonId || actor.aboardDragOonId) ||
        (actor.practiceSiegeOperator && actor.siegeAi?.phase === 'remount') ||
        actor.practiceSiegeOperator?.machine === 'valkyrie') continue;
    const skill = botSkill(actor);
    const aggressionScale = clamp(aggression * skill.aggression, 0.1, 1);
    const ai = ensureAi(actor, nowSec, random, skill);
    releaseExpiredActions(room, actor, ai, nowSec);
    if (room.edgeOfVictory) {
      const goal=edgeBotGoal(room,actor,targetKinds,nowSec);
      if(goal){
        ai.targetId = null;
        const waypoint=wayToward(world,actor,{position:goal},ai,nowSec,undefined,machinesAbout(room,actor))??goal;
        const edge=room.edgeOfVictory;
        // (held inside the ring only once he is in it: from outside, the way in goes by doors that are outside too)
        const legal=edgeInside(actor.position,edge.center,edge.radius,1.1)?edgeLimitPoint(waypoint,edge.center,edge.radius,1.1):waypoint;
        const distance=Math.hypot(actor.position.x-goal.x,actor.position.z-goal.z);
        if(distance>.85){
          actor.input.yaw=yawToward(actor,{position:legal});
          actor.yaw=actor.input.yaw;
          actor.input.forward=1;actor.input.right=0;
          actor.input.sprint=distance>5 && goal.purpose!=='roam' && (actor.guardStamina??100)>BOT_SPRINT_STAMINA_RESERVE;
          actor.input.jump=false;
        }else{
          actor.input.forward=0;actor.input.right=0;actor.input.sprint=false;
        }
        continue;
      }
    }

    // A mode may drive a bot's own hands this tick (a siege ladder lifted, carried, set up; a ladder burnt from the
    // wall): the same inputs and interactions a player has, never a teleport. True: its inputs are set.
    if(modeCall(room,'botAct',actor,nowSec,{ai,world,wayToward,tryCastSpell,beginAttack,endAttack}))continue;
    // Dedicated modes can reserve a bot's hands for a physical objective.
    // Use the existing pathfinder and movement input, not a teleport or a
    // separate movement system. This also prevents melee/cast AI from
    // silently bypassing the carrier's server-side equipment restrictions.
    if(modeCall(room,'botOccupation',actor)==='carry'){
      if(actor.attackHeld)endAttack(room,actor.id,nowSec);
      if(actor.guarding)setGuard(room,actor.id,false,nowSec);
      const destination=modeCall(room,'botGoal',actor);
      if(destination){
        if(!ai.carryProgressAt||nowSec-ai.carryProgressAt>=0.75){
          if(ai.carryProgressPos&&Math.hypot(actor.position.x-ai.carryProgressPos.x,actor.position.z-ai.carryProgressPos.z)<0.35
            &&Math.hypot(actor.position.x-destination.x,actor.position.z-destination.z)>1.2){
            ai.avoidDirection=-(ai.avoidDirection||1);
            ai.carrySteerUntil=nowSec+0.95;
          }
          ai.carryProgressAt=nowSec;
          ai.carryProgressPos={x:actor.position.x,z:actor.position.z};
        }
        const route=wayToward(world,actor,{position:destination},ai,nowSec);
        const aim=route??destination;
        const clearing=(ai.carrySteerUntil??-Infinity)>nowSec;
        actor.input.yaw=clearing?(destination.z>actor.position.z?Math.PI:0):yawToward(actor,{position:aim});
        actor.yaw=actor.input.yaw;
        actor.input.forward=clearing?0.45:(Math.hypot(actor.position.x-destination.x,actor.position.z-destination.z)>1?1:0);
        actor.input.right=clearing?(ai.avoidDirection||1)*0.85:0;
        actor.input.jump=false;actor.input.sprint=false;
      }else{
        actor.input.forward=0;actor.input.right=0;actor.input.sprint=false;
      }
      continue;
    }

    const teamGoal = selectTeamGoal(room, actor, ai, nowSec);
    let target = ai.targetId ? room.players.get(ai.targetId) : null;
    if (target && room.policy?.teamMode && areAllies(room, actor, target)) {
      target = null;
      ai.targetId = null;
    }
    // its foe has just fallen: stop, be sure, and move on (POST_KILL)
    if (target && !target.alive && !ai.postKill) beginPostKill(room, actor, target, ai, nowSec, random);
    if (ai.postKill) {
      const threat = threatNear(room, actor, targetKinds);
      if (nowSec >= ai.postKill.until || threat) {
        ai.postKill = null;
        ai.nextThinkAt = Math.max(ai.nextThinkAt, nowSec + (threat ? 0 : THINK_INTERVAL_SEC));
      } else {
        if (actor.attackHeld) endAttack(room, actor.id, nowSec);
        postKillMovement(room, actor, ai, nowSec, targetKinds);
        actor.yaw = actor.input.yaw;
        continue;
      }
    }
    if (room.edgeOfVictory) {
      target = edgeOpponent(room, actor, target, targetKinds, nowSec, skill);
      if (target?.id !== ai.targetId) {
        ai.parryAt = null;
        ai.chaseUntil = ai.routeCheckAt = -Infinity;
      }
      ai.targetId = target?.id ?? null;
    } else if (room.mode === 'RESTLESS_DAY' || room.mode === 'HIGH_GROUNDS') {
      target = teamGoal.target;
      ai.targetId = target?.id ?? null;
    } else if (room.policy?.teamMode && room.objectiveState && !room.objectiveState.completed) {
      target = teamGoal.target;
      ai.targetId = target?.id ?? null;
    } else if (!target || (!room.policy?.teamMode && !targetKinds.includes(target.actorKind)) || (target.actorKind === 'human' && !target.connected) || !target.alive) {
      target = teamGoal.target ?? nearestHuman(room, actor, targetKinds);
      ai.targetId = target?.id ?? null;
    } else if (teamGoal.target && teamGoal.target !== target) {
      target = teamGoal.target;
      ai.targetId = target.id;
    }

    // Release held All-Natural Disaster charges (Full/Half Lightning or grounded hold) so bots never stall forever.
    const uState = actor.ultimateState;
    if (uState?.id === 'one_hit_of_wonders' && uState.phase === 'startup') {
      const teleport = Number.isFinite(uState.teleportHoldAt) && !uState.teleportReleased;
      const partial = Number.isFinite(uState.partialLightningHoldAt) && !uState.partialLightningReleased;
      const ground = Boolean(uState.groundRelease);
      const releaseAt = teleport ? uState.teleportHoldAt + 0.38
        : partial ? (uState.partialLightningReadyAt ?? uState.startedAt) + 0.02
        : ground ? uState.groundRelease.readyAt
        : Infinity;
      if ((teleport || partial || ground) && nowSec >= releaseAt) {
        const aim = target?.alive ? aimDirection(actor, target) : null;
        const yaw = aim ? Math.atan2(-aim.x, -aim.z) : (actor.input?.yaw ?? actor.yaw);
        const pitch = aim ? Math.asin(Math.max(-1, Math.min(1, aim.y))) : (actor.input?.pitch ?? actor.pitch);
        releaseOneHitCharge(room, actor.id, nowSec, { yaw, pitch });
        continue;
      }
    }

    if (!target) {
      // The Restless Day monument and gates are not humanoid foes: attacking
      // bots must swing at their shared structure collisions instead of idling.
      if(room.mode==='RESTLESS_DAY'&&actor.team===TEAMS.ATTACKERS){
        const phase=room.restlessDay?.phase??0;
        const gateId=phase===0?'outer-gate':'inner-gate';
        const gateZ=phase===0?-24:22;
        if(phase<2&&(room.structures?.entities?.[gateId]?.health??0)>0
          &&Math.abs(actor.position.x)<=3.2&&Math.abs(actor.position.z-gateZ)<=3.8&&actor.position.y<2){
          const gateTarget={position:{x:0,y:0,z:gateZ}};
          const distance=Math.abs(actor.position.z-gateZ);
          ai.patrol=null;
          actor.input.yaw=yawToward(actor,gateTarget);actor.yaw=actor.input.yaw;
          actor.input.forward=distance>2.6?1:0;actor.input.right=0;actor.input.sprint=false;
          if(distance<=3.6&&!actor.attackHeld&&nowSec>=(ai.nextThinkAt??0)&&beginAttack(room,actor.id,nowSec)){
            ai.attackReleaseAt=nowSec+1.95;
            ai.nextThinkAt=nowSec+2.1;
          }
          continue;
        }
        if(phase>=2&&room.structures?.entities?.['rightful-renowner']?.health>0){
          const monument={position:room.restlessDay.renowner.position};
          const distance=distance2d(actor,monument);
          if(distance<5.5){
            ai.patrol=null;
            actor.input.yaw=yawToward(actor,monument);actor.yaw=actor.input.yaw;
            actor.input.forward=distance>3.35?1:0;actor.input.right=0;actor.input.sprint=false;
            if(distance<4.7&&!actor.attackHeld&&nowSec>=(ai.nextThinkAt??0)&&beginAttack(room,actor.id,nowSec)){
              ai.attackReleaseAt=nowSec+1.95;
              ai.nextThinkAt=nowSec+2.2;
            }
            continue;
          }
        }
      }
      if (teamGoal.goalPos) {
        ai.patrol = null;
        // A bot standing directly *under* a canopy site has not arrived.
        // High Grounds goal arrival is truly 3D; otherwise it idles beneath
        // capture decks despite never entering their vertical capture slab.
        const dist = room.mode === 'HIGH_GROUNDS'
          ? Math.hypot(actor.position.x-teamGoal.goalPos.x,
              actor.position.y-teamGoal.goalPos.y,actor.position.z-teamGoal.goalPos.z)
          : distance2d(actor, { position: teamGoal.goalPos });
        const ladder = room.mode==='RESTLESS_DAY'
          ?room.restlessDay?.ladders?.find(l=>l.state==='deployed'&&
            Math.abs(actor.position.x-l.position.x)<2.5&&
            Math.abs(actor.position.z-l.position.z)<12) : null;
        const closeEnough = teamGoal.holdRing ? dist <= 2.2
          : (ladder && actor.team === TEAMS.ATTACKERS && actor.position.y < 1) ? dist <= 0.45 : dist <= 1.2;
        if (!closeEnough) {
          if (!ai.goalProgressAt || nowSec - ai.goalProgressAt >= 0.9) {
            if (ai.goalProgressPos && Math.hypot(actor.position.x - ai.goalProgressPos.x, actor.position.z - ai.goalProgressPos.z) < 0.35 && dist > 2.2) {
              ai.avoidDirection = -(ai.avoidDirection || 1);
              ai.goalSteerUntil = nowSec + 0.85;
              ai.routeCheckAt = -Infinity;
            }
            ai.goalProgressAt = nowSec;
            ai.goalProgressPos = { x: actor.position.x, z: actor.position.z };
          }
          // Once at a deployed ladder, take its actual incline directly: planar
          // navigation otherwise treats the solid wall as a route to avoid.
          const way = ladder&&actor.team===TEAMS.ATTACKERS&&actor.position.z<teamGoal.goalPos.z
            ?teamGoal.goalPos:wayToward(world, actor, { position: teamGoal.goalPos }, ai, nowSec);
          const aimAt = way ?? teamGoal.goalPos;
          const steering = (ai.goalSteerUntil ?? -Infinity) > nowSec;
          actor.input.yaw = yawToward(actor, { position: aimAt });
          actor.yaw = actor.input.yaw;
          actor.input.forward = steering ? 0.5 : 1;
          actor.input.right = steering ? (ai.avoidDirection || 1) * 0.85 : 0;
          actor.input.sprint = !steering && ((dist > BOT_SPRINT_DISTANCE && (actor.guardStamina ?? 100) > BOT_SPRINT_STAMINA_RESERVE) || (Boolean(room.overtime) && dist > 2.0));
        } else {
          actor.input.forward = 0;
          actor.input.right = 0;
          actor.input.sprint = false;
          const enemies = foesOf(room, actor);
          const nearestEnemy = enemies.length ? enemies.reduce((closest, e) => distance2d(actor, e) < distance2d(actor, closest) ? e : closest, enemies[0]) : null;
          const faceYaw = nearestEnemy ? yawToward(actor, nearestEnemy) : (actor.team === TEAMS.ATTACKERS ? 0 : Math.PI);
          actor.input.yaw = faceYaw;
          actor.yaw = faceYaw;
        }
        if (actor.attackHeld) endAttack(room, actor.id, nowSec);
        if (actor.guarding) setGuard(room, actor.id, false, nowSec);
        continue;
      }
      patrol(actor, ai, nowSec, random, world);
      ai.avoidUntil = -Infinity;
      ai.escapeUntil = -Infinity;
      resetProgressSample(actor, ai, nowSec);
      if (actor.attackHeld) endAttack(room, actor.id, nowSec);
      if (actor.guarding) setGuard(room, actor.id, false, nowSec);
      continue;
    }
    ai.patrol = null;

    const profile = botProfile(actor);
    const distance = distance2d(actor, target);
    // (a runner pressed runs its own way; any other kind that cannot run straight at its foe goes round)
    const pressed = profile.flee && distance < (profile.keepRange?.[0] ?? 0);
    const way = pressed ? null : wayToward(world, actor, target, ai, nowSec);
    ai.goingRound = Boolean(way);
    readFootwork(actor, target, distance, ai, skill, profile, nowSec, random);
    considerRetreat(actor, target, distance, ai, nowSec, skill);
    updateMovement(actor, target, distance, ai, aggressionScale, world, nowSec, profile, way, skill);
    if (teamGoal.holdRing && room.objectiveState) {
      const activeObj = room.objectiveState.objectives[room.objectiveState.index];
      if (activeObj) {
        const myDist = distance2d(actor, { position: activeObj.position });
        const targetDist = distance2d(target, { position: activeObj.position });
        if (myDist <= activeObj.radius && targetDist > activeObj.radius) {
          if (myDist > activeObj.radius - 0.7 || distance > 2.6) {
            actor.input.forward = Math.min(0, actor.input.forward);
            actor.input.sprint = false;
          }
        }
      }
    }
    considerChain(room, actor, target, distance, ai, nowSec, random, skill);
    considerDefense(room, actor, target, distance, ai, nowSec, random, aggressionScale, profile, skill);
    aimGatheredProjectile(actor, target, skill);

    // an opening is answered at once by a knight who punishes it; otherwise it thinks at its own pace
    const punishNow = profile.sword && distance <= PUNISH_RANGE && !peaceful && ((skill.punish > 0 && opening(target, nowSec))
      || (skill.counter > 0 && nowSec - readOf(ai, target.id).answeredAt < COUNTER_SEC && ai.counterFor !== readOf(ai, target.id).answeredAt));
    if (nowSec < ai.nextThinkAt && !punishNow) continue;
    ai.nextThinkAt = nowSec + (skill.think ?? THINK_INTERVAL_SEC);
    chooseCombatIntent(room, actor, target, distance, ai, nowSec, random, aggressionScale, profile, skill, peaceful, world);
    aimGatheredProjectile(actor, target, skill);
  }
}
