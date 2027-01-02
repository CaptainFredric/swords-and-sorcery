import { carriedBack } from '../worlds/greenerOpening.mjs';
import { ceilingAbove, ladderSurfaceAt, resolvePlayerWorld, surfaceHeightAt, segmentAabbHit } from './collision.mjs';
import { CROUCH, postureOf, roomToStand } from './body.mjs';
import { EDGE_LEFT, edgeLimitPoint, edgeResolve } from './edgeBoundary.mjs';
import { tailwindStep } from './tailwind.mjs';
import { SHIELD_SLIDE } from './shield.mjs';
import { PLUNGE } from './plunge.mjs';
import { CHAMPION_FIRSTS, CHAMPION_AIR, CHAMPION_BOLT_SLAM } from './champion.mjs';

export const MOVEMENT = Object.freeze({
  runSpeed: 7.5,
  jumpImpulse: 7.2,
  gravity: 18,
  playerRadius: 0.45,
  dashDistance: 5,
  // (a dash thrown as a flip, dashFlip.mjs, carries this much further in the same time)
  flipCarry: 1.15,
  dashDuration: 0.18,
  dashCooldown: 5,
});

// Shoves from outside the body (a blow, a blast, a gust of wind): they carry it on top of its own steps and die
// away, quickly on the ground (the feet dig in) and slowly in the air (there is nothing to stop it), and a wall takes
// what is driven into it. Current tuning. Server and client share this, so a shove moves a body the same on both.
export const IMPULSE = Object.freeze({ groundDecay: 6, airDecay: 1.1, rest: 0.05 });

/** Shove a body: `push` (m/s) is added to its outside impulse (across the ground) and its velocity (upward). */
export function shoveBody(state, push) {
  if (!state || !push) return state;
  state.impulse = { x: (state.impulse?.x ?? 0) + (push.x ?? 0), z: (state.impulse?.z ?? 0) + (push.z ?? 0) };
  if ((push.y ?? 0) !== 0) {
    state.velocity.y += push.y;
    if (push.y > 0) state.grounded = false;
  }
  return state;
}

/**
 * Throw a body (a Gale driven into the ground under it): as a shove across the ground, but upward it is a launch, not
 * a nudge: a fall under way is caught first, and it leaves the body rising no faster than `maxUp` (m/s).
 */
export function launchBody(state, push, maxUp = Infinity) {
  if (!state || !push) return state;
  state.impulse = { x: (state.impulse?.x ?? 0) + (push.x ?? 0), z: (state.impulse?.z ?? 0) + (push.z ?? 0) };
  const up = push.y ?? 0;
  if (up > 0) {
    state.velocity.y = Math.max(state.velocity.y, Math.min(maxUp, Math.max(0, state.velocity.y) + up));
    state.grounded = false;
  } else if (up < 0) {
    state.velocity.y += up;
  }
  return state;
}

// Sprint is a locomotion state of its own (not just a faster run) so later modifiers, debuffs and animation can
// key off it. It spends the same stamina pool the guard uses, slowly, so sprinting in costs blocking power.
export const SPRINT = Object.freeze({
  speed: 11,
  // stamina per second while sprinting: a full bar lasts 10 s of sprint (a block costs 35)
  staminaPerSec: 10,
  // a winded Spellblade can sprint again once the bar has recovered this far
  restartStamina: 25,
  // sprinting means heading forward: at least this share of the stick pointing ahead (diagonals allowed)
  forwardShare: 0.3,
  // an armoured body builds up to sprint speed and runs off the extra speed when the sprint ends
  accelSec: 0.5,
  decelSec: 0.3,
});

// longest horizontal move resolved against walls in one go (well under the thinnest wall plus a body radius)
export const MAX_COLLISION_STEP = 0.3;

export function createMovementState(position = { x: 0, y: 0, z: 0 }) {
  return {
    position: { ...position },
    velocity: { x: 0, y: 0, z: 0 },
    grounded: true,
    flight: false,
    jumpHeld: false,
    dashUntil: -Infinity,
    dashReadyAt: 0,
    dashDir: { x: 0, z: -1 },
    dashBolt: false,
    sprinting: false,
    // 0 = run speed, 1 = full sprint speed; rises while sprinting, falls after
    sprintBlend: 0,
    // multiplier for future slows and hastes; 1 = unmodified
    speedScale: 1,
    // spinning in a Blister Ballet: { speed, fallGravity, maxFall } (shared/src/ultimates.mjs ultimateWhirl), else null
    whirl: null,
    // shoves from outside, dying away (IMPULSE)
    impulse: { x: 0, z: 0 },
    // the posture (body.mjs): a crouched body is shorter, slower, and stands only when there is room
    crouched: false,
  };
}

/**
 * Whether the Spellblade sprints this tick. Pure, so the server (authoritative, real stamina) and the client
 * (prediction, last known stamina) decide the same way.
 * @param {{wantsSprint:boolean, forward:number, right:number, grounded:boolean, stamina:number,
 *          sprinting:boolean, blocked:boolean, crouched:boolean}} args  blocked: guarding, attacking, casting or
 *          staggered; a crouched knight never sprints (crouching ends one, and none begins crouched)
 */
export function resolveSprint({ wantsSprint, forward = 0, right = 0, grounded = true, stamina = 0, sprinting = false, blocked = false, crouched = false }) {
  if (!wantsSprint || blocked || crouched || !(stamina > 0)) return false;
  const f = Math.max(-1, Math.min(1, forward));
  const r = Math.max(-1, Math.min(1, right));
  const magnitude = Math.hypot(f, r);
  if (magnitude < 0.2 || f < SPRINT.forwardShare * magnitude) return false;
  // already sprinting: keep going (even through a jump) until the bar is empty
  if (sprinting) return true;
  return grounded && stamina >= SPRINT.restartStamina;
}

export function locomotionSpeed(state) {
  const blend = Math.max(0, Math.min(1, Number(state.sprintBlend) || 0));
  // eased out: quick to get going, slower to reach the top end
  // Shaken suppresses ONLY the sprint advantage; ordinary walking remains unchanged.
  const shaken = state.shaken;
  const elapsed = shaken ? Math.max(0, (state.shakenNow ?? shaken.at) - shaken.at) : 3;
  const recovery = Math.min(1, elapsed / 3);
  const shakenFactor = shaken ? Math.max(0, Math.min(1, 1 - (shaken.severity ?? 1) * (1 - recovery))) : 1;
  const eased = (1 - (1 - blend) * (1 - blend)) * shakenFactor;
  // (spinning in a Blister Ballet, the pace is the spin's own: state.whirl, shared/src/ultimates.mjs;
  // as the champion of Stabborn, both stride and sprint step up to state.championMove)
  const base = state.whirl
    ? state.whirl.speed
    : state.championMove
      ? state.championMove.runSpeed + (state.championMove.sprintSpeed - state.championMove.runSpeed) * eased
      : MOVEMENT.runSpeed + (SPRINT.speed - MOVEMENT.runSpeed) * eased;
  const scale = Number.isFinite(state.speedScale) ? Math.max(0, state.speedScale) : 1;
  return base * scale;
}

/** Advance the sprint build-up: toward 1 while sprinting and moving, back toward 0 otherwise. */
export function stepSprintBlend(blend, sprinting, moving, dt) {
  const current = Math.max(0, Math.min(1, Number(blend) || 0));
  if (!moving) return 0;
  if (sprinting) return Math.min(1, current + dt / SPRINT.accelSec);
  return Math.max(0, current - dt / SPRINT.decelSec);
}

export function tryStartDash(state, direction, nowSec, { flip = false, carry = 1, bolt = false } = {}) {
  if (nowSec < state.dashReadyAt) return false;
  if (bolt && Number.isFinite(direction.y) && Math.abs(direction.y) > 1e-4) {
    const mag = Math.hypot(direction.x, direction.y, direction.z) || 1;
    state.dashDir = { x: direction.x / mag, y: direction.y / mag, z: direction.z / mag };
  } else {
    const mag = Math.hypot(direction.x, direction.z) || 1;
    state.dashDir = { x: direction.x / mag, z: direction.z / mag };
  }
  state.dashUntil = nowSec + MOVEMENT.dashDuration;
  state.dashFlip = Boolean(flip);
  state.dashBolt = Boolean(bolt);
  // (a shield bash on a full bar carries further: shield.mjs)
  state.dashCarry = carry;
  state.dashReadyAt = nowSec + MOVEMENT.dashCooldown;
  return true;
}

/** Shared prediction/authority: a boundary projection may never put the
 * knight inside a castle wall after the ordinary collision pass. */
function edgeSafeProjectedPosition(prior, proposed, world, height, left = null) {
  if (left) return proposed;
  if (!world?.edgeBoundary) return proposed;
  const legal=edgeLimitPoint(proposed,world.edgeBoundary.center,
    world.edgeBoundary.radius,MOVEMENT.playerRadius);
  // (well inside the ring there was nothing to project: where the ordinary collision left him is where he is)
  if(legal.x===proposed.x&&legal.z===proposed.z)return proposed;
  const checked=resolvePlayerWorld(legal,MOVEMENT.playerRadius,world.solids??[],height);
  const pathBlocked=(world.solids??[]).some(box=>{
    const hit=segmentAabbHit([prior.x,prior.y+.9,prior.z],
      [legal.x,legal.y+.9,legal.z],box);
    return hit && hit.t>.001 && hit.t<.999;
  });
  if(Math.hypot(checked.x-legal.x,checked.z-legal.z)<.025&&!pathBlocked)return legal;
  // A wall behind a convex ring segment is still a wall; stop this substep,
  // allowing the next input tick to choose a legal inward/tangential route.
  return {...prior,y:proposed.y};
}

export function movePlayer(previous, input, dt, nowSec, world) {
  const state = {
    ...previous,
    position: { ...previous.position },
    worldContacts: [],
    velocity: { ...previous.velocity },
    dashDir: { ...previous.dashDir },
    impulse: { x: previous.impulse?.x ?? 0, z: previous.impulse?.z ?? 0 },
    crouched: Boolean(previous.crouched),
    flight: input.flight !== undefined ? Boolean(input.flight) : Boolean(previous.flight),
  };

  if (state.flight) {
    const f = Math.max(-1, Math.min(1, input.forward ?? 0));
    const r = Math.max(-1, Math.min(1, input.right ?? 0));
    const yaw = input.yaw ?? 0;
    const pitch = input.pitch ?? 0;
    const speed = (input.sprint ? 20 : 8) * (state.speedScale ?? 1);

    const fx = -Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * Math.cos(pitch);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const up = Number(Boolean(input.jump)) - Number(Boolean(input.crouch));

    state.velocity.x = (fx * f + rx * r) * speed;
    state.velocity.y = (fy * f + up) * speed;
    state.velocity.z = (fz * f + rz * r) * speed;

    const prior={...state.position};
    state.position.x += state.velocity.x * dt;
    state.position.y += state.velocity.y * dt;
    state.position.z += state.velocity.z * dt;
    if(world.edgeBoundary)state.position=edgeSafeProjectedPosition(prior,state.position,
      world,postureOf(state).height,previous.edgeLeft);
    state.grounded = false;
    return state;
  }

  // the posture: down at once when asked (feet on the ground), up only when asked and there is room over the head
  const machinePinned = Boolean(previous.underMachinePin && nowSec <= previous.underMachinePin.until);
  const crouchPressed = Boolean(input.crouch) && !state.crouchHeld;
  state.crouchHeld = Boolean(input.crouch);
  state.plungeLanded = null;
  state.boltSlam = null;
  // (a ride begun off a held Jump goes on by itself: Crouch, Guard, or pulling back, steps off it)
  if (state.slide?.own && (crouchPressed || input.guard || (input.forward ?? 0) < -0.3)) {
    state.slide = null;
    state.slideReadyAt = nowSec + SHIELD_SLIDE.again;
  }
  const wantsCrouch = Boolean(input.crouch) || machinePinned || Boolean(state.slide?.own);
  if (wantsCrouch && !state.crouched && (state.grounded || machinePinned)) {
    state.crouched = true;
    // out of a sprint with a shield on the arm (state.canSlide), he goes down onto it and rides it (shield.mjs)
    if (state.canSlide && state.sprinting && !machinePinned && (state.sprintBlend ?? 0) >= SHIELD_SLIDE.minBlend
      && nowSec >= (state.slideReadyAt ?? -Infinity)) {
      const way = Math.hypot(state.velocity.x, state.velocity.z) || 1;
      state.slide = { at: nowSec, speed: SHIELD_SLIDE.speed, x: state.velocity.x / way, z: state.velocity.z / way };
    }
  }
  else if (!wantsCrouch && state.crouched && roomToStand(state.position, MOVEMENT.playerRadius, world)) state.crouched = false;
  if (state.crouched) state.sprinting = false;

  const inDash = nowSec < state.dashUntil;
  if (state.slide && (inDash || !state.crouched || !state.canSlide || state.slide.speed < SHIELD_SLIDE.ends)) {
    state.slide = null;
    state.slideReadyAt = nowSec + SHIELD_SLIDE.again;
  }
  // Crouch in the air, with enough of it under him: the Plunge (plunge.mjs). state.canPlunge: whether he is free to.
  if (state.plunge && (inDash || state.grounded || !state.canPlunge)) state.plunge = null;
  if (crouchPressed && state.canPlunge && !state.plunge && !state.grounded && !state.slide && !inDash) {
    const under = surfaceHeightAt(state.position.x, state.position.z, state.position.y, world);
    if (under === null || state.position.y - under >= PLUNGE.least) state.plunge = { at: nowSec, from: state.position.y };
  }
  // Tailwind (a Gale infusion from an ally's carriage): the next jump or dash carries further, then a slow fall
  const tw = previous.tailwind ? tailwindStep(previous.tailwind, {
    jumpPressed: Boolean(input.jump) && !state.jumpHeld && state.grounded && !state.crouched,
    inDash, dashUntil: state.dashUntil, grounded: state.grounded, falling: (state.velocity.y ?? 0) <= 0,
  }, nowSec) : null;
  if (previous.tailwind) state.tailwind = tw.tailwind;
  // Rigid Riposte is a committed 5.7 m thrust, not an ordinary Dash. Integrate
  // its exact time-window displacement through the SAME horizontal collision
  // substeps, ramps, ground and Edge boundary that resolve all player movement.
  // Partially covered authoritative ticks move only their fraction of 5.7 m.
  const technique = previous.swordTechnique;
  const lunge = technique?.contract?.kind === 'riposte' && technique.phase !== 'recovery'
    ? technique.contract : null;
  const thrustFrom = (technique?.initialStartedAt ?? nowSec) + (lunge?.activeFrom ?? 0);
  const thrustUntil = (technique?.initialStartedAt ?? nowSec) + (lunge?.activeUntil ?? 0);
  const thrustOverlap = lunge ? Math.max(0, Math.min(nowSec, thrustUntil) - Math.max(nowSec - dt, thrustFrom)) : 0;
  if (!inDash && thrustOverlap > 0 && dt > 0) {
    const speed = lunge.lungeDistance * thrustOverlap / ((lunge.activeUntil - lunge.activeFrom) * dt);
    const yaw = technique.lungeYaw ?? previous.yaw ?? 0;
    state.velocity.x = -Math.sin(yaw) * speed + state.impulse.x;
    state.velocity.z = -Math.cos(yaw) * speed + state.impulse.z;
    state.sprintBlend = 0;
  } else if (inDash) {
    const dashSpeed = MOVEMENT.dashDistance / MOVEMENT.dashDuration * (tw?.dash ?? 1) * (state.dashFlip ? MOVEMENT.flipCarry : state.dashCarry ?? 1);
    state.velocity.x = state.dashDir.x * dashSpeed;
    state.velocity.z = state.dashDir.z * dashSpeed;
    if (state.dashBolt && Number.isFinite(state.dashDir.y)) {
      const vy = state.dashDir.y * dashSpeed;
      // Keep upward bolts snappy enough to vault walls/sieges without firing the knight into space.
      state.velocity.y = vy > 0 ? Math.min(vy, CHAMPION_AIR.upSpeed) : vy;
      if (state.dashDir.y > 0.05) state.grounded = false;
    }
  } else if (state.slide) {
    // riding the shield: it runs on the way it was going, the look bending it round a little, slower all the while
    const wantX = -Math.sin(input.yaw ?? 0), wantZ = -Math.cos(input.yaw ?? 0);
    const now = Math.atan2(state.slide.x, state.slide.z), want = Math.atan2(wantX, wantZ);
    const off = Math.atan2(Math.sin(want - now), Math.cos(want - now));
    const turned = now + Math.max(-SHIELD_SLIDE.turn * dt, Math.min(SHIELD_SLIDE.turn * dt, off));
    const speed = Math.max(0, state.slide.speed - (state.grounded ? SHIELD_SLIDE.drag * dt : 0));
    state.slide = { ...state.slide, x: Math.sin(turned), z: Math.cos(turned), speed };
    state.sprintBlend = 0;
    const pace = speed * (Number.isFinite(state.speedScale) ? Math.max(0, state.speedScale) : 1);
    state.velocity.x = state.slide.x * pace + state.impulse.x;
    state.velocity.z = state.slide.z * pace + state.impulse.z;
  } else {
    const f = Math.max(-1, Math.min(1, input.forward ?? 0));
    const r = Math.max(-1, Math.min(1, input.right ?? 0));
    state.sprintBlend = stepSprintBlend(state.sprintBlend, state.sprinting, Math.hypot(f, r) > 0.01, dt);
    // how much of a run the input asks for: a key or a full stick is all of it, a stick part-way (or a bot easing
    // off) is part of it; two keys at once point the way between them without going any faster
    const length = Math.hypot(f, r);
    const over = Math.max(1, length);
    const nf = f / over;
    const nr = r / over;
    const sin = Math.sin(input.yaw ?? 0);
    const cos = Math.cos(input.yaw ?? 0);
    const fx = -sin;
    const fz = -cos;
    const rx = cos;
    const rz = -sin;
    const speed = locomotionSpeed(state) * (state.crouched ? CROUCH.speed : 1) * (state.plunge ? PLUNGE.drift : 1)
      * (machinePinned ? (previous.underMachinePin.speedScale ?? 0.45) : 1);
    const extrude = machinePinned && previous.underMachinePin?.escapeDir
      ? previous.underMachinePin.extrudeSpeed ?? 2.4
      : 0;
    // its own steps, and whatever shoved it on top
    let stepX = (fx * nf + rx * nr) * speed;
    let stepZ = (fz * nf + rz * nr) * speed;
    if (world?.edgeBoundary && previous.edgeLeft) {
      // (left outside too long: his feet take him, by the door)
      const way = previous.edgeLeft.way;
      if (way) { stepX = way.x * EDGE_LEFT.ledSpeed; stepZ = way.z * EDGE_LEFT.ledSpeed; }
    } else if (world?.edgeBoundary) {
      // Edge of Victory: toward the ring his own stride fails him. Only the part of it that would take him out.
      const ex = state.position.x - world.edgeBoundary.center.x, ez = state.position.z - world.edgeBoundary.center.z;
      const far = Math.hypot(ex, ez) || 1, outward = (stepX * ex + stepZ * ez) / far;
      if (outward > 0) {
        const lost = outward * (1 - edgeResolve(state.position, world.edgeBoundary));
        stepX -= lost * ex / far;
        stepZ -= lost * ez / far;
      }
    }
    state.velocity.x = stepX + state.impulse.x
      + (extrude ? previous.underMachinePin.escapeDir.x * extrude : 0);
    state.velocity.z = stepZ + state.impulse.z
      + (extrude ? previous.underMachinePin.escapeDir.z * extrude : 0);
  }
  // the shove dies away: fast with feet on the ground, slowly in the air
  const fade = Math.exp(-dt * (state.grounded ? IMPULSE.groundDecay : IMPULSE.airDecay));
  state.impulse.x *= fade;
  state.impulse.z *= fade;
  if (Math.hypot(state.impulse.x, state.impulse.z) < IMPULSE.rest) state.impulse = { x: 0, z: 0 };

  const jumpPressed = Boolean(input.jump) && !state.jumpHeld;
  state.jumpHeld = Boolean(input.jump);
  // (crouched, there is no jump: the knight stands first)
  // (riding a shield, he can: it comes up with him)
  if (jumpPressed && state.grounded && (!state.crouched || state.slide)) {
    state.velocity.y = MOVEMENT.jumpImpulse * (tw?.jump ?? 1);
    state.grounded = false;
    // (off a sprint with a shield on the arm: kept held, he comes down onto it and rides)
    state.hopRun = Boolean(state.canSlide && !state.slide && state.sprinting && (state.sprintBlend ?? 0) >= SHIELD_SLIDE.minBlend);
  }
  // Once a 3D upward bolt ends, bleed excess launch speed so a single dash vaults cleanly instead of rocketing upward.
  const wasInDash = (previous.dashUntil ?? -Infinity) > nowSec - dt;
  if (!inDash && wasInDash && previous.dashBolt) {
    if (state.velocity.y > CHAMPION_AIR.exitUp) {
      state.velocity.y = CHAMPION_AIR.exitUp;
    } else if (!state.grounded && Number.isFinite(previous.dashDir?.y) && previous.dashDir.y < CHAMPION_BOLT_SLAM.minDirY && state.boltSlamAt !== previous.dashUntil) {
      state.boltDive = { speed: Math.max(0, -state.velocity.y), until: nowSec + CHAMPION_BOLT_SLAM.diveGraceSec, dashUntil: previous.dashUntil };
    }
  }
  if (!inDash && state.dashBolt) state.dashBolt = false;
  if (state.plunge) {
    const hung = (nowSec - state.plunge.at) / PLUNGE.hangSec;
    state.velocity.y = hung < 1 ? 1.2 * (1 - hung) : -PLUNGE.fall;
  } else if (!state.grounded && !(inDash && state.dashBolt && Number.isFinite(state.dashDir.y))) {
    // a spinning knight (state.whirl) falls slowly, and no faster than its `maxFall`; rising is as ever (it is no flight)
    const whirl = state.whirl ?? null;
    const champFloat = !whirl && state.championMove && state.velocity.y <= 0 ? CHAMPION_AIR.fallGravity : 1;
    state.velocity.y -= MOVEMENT.gravity * (whirl && state.velocity.y <= 0 ? whirl.fallGravity : champFloat) * dt;
    if (whirl) state.velocity.y = Math.max(state.velocity.y, -whirl.maxFall);
    // (a Gale Ballet drawn in close, with Jump held: its wind bears him up for as long as there is lift in it)
    if (whirl?.rise) state.velocity.y = Math.max(state.velocity.y, Math.min(whirl.rise.speed, state.velocity.y + (MOVEMENT.gravity + whirl.rise.accel) * dt));
    // (a Tailwind's fall: gentle, and no faster than its own limit; the gravity already taken is given partly back)
    else if (tw?.fall && state.velocity.y <= 0) {
      state.velocity.y += MOVEMENT.gravity * (1 - tw.fall.gravity) * dt;
      state.velocity.y = Math.max(state.velocity.y, -tw.fall.maxFall);
    }
  }

  const beforeY = state.position.y;
  // Sub-step horizontal travel so no single step can carry the body through a thin wall (a dash covers about
  // 0.9 m per 30 Hz server tick; walls and lips are 0.3-0.5 m thick).
  const travelX = state.velocity.x * dt;
  // (on a turning tread, the ground goes the other way: shared/worlds/greenerOpening.mjs)
  const travelZ = (state.velocity.z + (world.treads && previous.grounded && state.grounded ? carriedBack(world, state.position, state.velocity.z) : 0)) * dt;
  const substeps = Math.max(1, Math.ceil(Math.hypot(travelX, travelZ) / MAX_COLLISION_STEP));
  const startX = state.position.x;
  const startZ = state.position.z;
  for (let i = 0; i < substeps; i += 1) {
    const prior={...state.position};
    state.position.x += travelX / substeps;
    state.position.z += travelZ / substeps;
    const wanted={...state.position};
    state.position = resolvePlayerWorld(state.position, MOVEMENT.playerRadius, world.solids ?? [], postureOf(state).height);
    // Constrain *each* collision sweep subdivision. A fast dash cannot step outside
    // the legal disk and skip across its edge before the authoritative correction.
    if (world.edgeBoundary) state.position = edgeSafeProjectedPosition(prior,state.position,
      world,postureOf(state).height,previous.edgeLeft);
    if(previous.worldImpact){
      const dx=state.position.x-wanted.x,dz=state.position.z-wanted.z,length=Math.hypot(dx,dz);
      if(length>1e-5){
        const normal={x:dx/length,z:dz/length};
        const solid=(world.solids??[]).find(b=>{const placed=resolvePlayerWorld(wanted,MOVEMENT.playerRadius,[b],postureOf(state).height);return Math.hypot(placed.x-wanted.x,placed.z-wanted.z)>1e-8;});
        if(solid)state.worldContacts.push({id:solid.id,material:solid.material,normal,externalSpeed:Math.max(0,-(previous.impulse?.x??0)*normal.x-(previous.impulse?.z??0)*normal.z)});
      }
    }
  }
  // a wall takes what a shove drives into it
  if (state.impulse.x || state.impulse.z) {
    const wanted = Math.hypot(travelX, travelZ);
    const went = Math.hypot(state.position.x - startX, state.position.z - startZ);
    if (wanted > 1e-6 && went < wanted * 0.5) state.impulse = { x: state.impulse.x * 0.3, z: state.impulse.z * 0.3 };
  }
  const leap = state.championLeap;
  if (leap && nowSec < leap.until + CHAMPION_FIRSTS.jump.hang && !state.dashBolt) {
    const progress = Math.max(0, Math.min(1,(nowSec-leap.at)/CHAMPION_FIRSTS.jump.free));
    const y = leap.groundY + CHAMPION_FIRSTS.jump.height*progress*(2-progress);
    state.velocity.y = Math.max(0, (y-state.position.y)/dt);
  }
  state.position.y += state.velocity.y * dt;
  // a head that rises into the underside of a solid stops there (a ceiling), rather than being found inside it on the
  // next step and thrown out through its side (collision.mjs ceilingAbove)
  if (state.velocity.y > 0) {
    const height = postureOf(state).height;
    const ceiling = ceilingAbove(state.position, MOVEMENT.playerRadius, world.solids ?? [], beforeY + height, state.position.y + height);
    if (ceiling !== null) {
      state.position.y = ceiling - height - 1e-4;
      state.velocity.y = 0;
    }
  }

  const ground = surfaceHeightAt(state.position.x, state.position.z, Math.max(beforeY, state.position.y), world);
  // A grounded knight must follow an actual declining ramp. Previously, any
  // downhill step left the feet above the new surface, marked the body airborne,
  // and induced repeated gravity/landing corrections along long slopes.
  // This is limited to a small supported drop: real ledges, broken bridges,
  // knockback launches and jumps remain airborne.
  const downhillContact = previous.grounded && !jumpPressed && state.velocity.y <= 0
    && ground !== null && beforeY >= ground
    && beforeY - ground <= 0.65;
  let impactDownSpeed = 0;
  if (ground !== null && (state.position.y <= ground || downhillContact) && state.velocity.y <= 0) {
    impactDownSpeed = -state.velocity.y;
    state.position.y = ground;
    state.velocity.y = 0;
    state.grounded = true;
    state.ejectionFallExempt = false;
  } else {
    // Deployed siege ladders are steep (~49 deg): jumping into one mid-air must grab
    // onto the rungs instead of phasing straight underneath/through the ladder plane.
    const ladderHit = ladderSurfaceAt(state.position.x, state.position.z, world);
    const bodyHeight = postureOf(state).height;
    let caughtLadder = false;
    if (ladderHit && ladderHit.y > state.position.y && ladderHit.y <= state.position.y + bodyHeight + 0.25) {
      const prevLadder = ladderSurfaceAt(startX, startZ, world);
      const enteredFromFront = !prevLadder || prevLadder.y <= beforeY + 0.9;
      const droppedOntoRung = state.velocity.y <= 0 && beforeY >= ladderHit.y - 0.85;
      if (enteredFromFront || droppedOntoRung) {
        state.position.y = ladderHit.y;
        state.velocity.y = 0;
        state.grounded = true;
        state.ejectionFallExempt = false;
        caughtLadder = true;
      }
    }
    if (!caughtLadder && (ground === null || state.position.y > ground + 0.001)) {
      state.grounded = false;
    }
  }

  if (state.grounded && state.plunge) {
    state.plungeLanded = { at: nowSec, drop: Math.max(0, state.plunge.from - state.position.y) };
    state.plunge = null;
  }
  if (state.boltDive && nowSec > state.boltDive.until) state.boltDive = null;
  if (state.grounded) {
    const midBoltDown = inDash && state.dashBolt && Number.isFinite(state.dashDir?.y) && state.dashDir.y < CHAMPION_BOLT_SLAM.minDirY;
    if (midBoltDown && state.boltSlamAt !== state.dashUntil && impactDownSpeed >= CHAMPION_BOLT_SLAM.minDownSpeed) {
      state.boltSlam = { downSpeed: impactDownSpeed, dirY: state.dashDir.y };
      state.boltSlamAt = state.dashUntil;
      state.boltDive = null;
    } else if (!previous.grounded && state.boltDive && state.boltSlamAt !== state.boltDive.dashUntil) {
      const diveSpeed = Math.max(impactDownSpeed, state.boltDive.speed * 0.75);
      if (diveSpeed >= CHAMPION_BOLT_SLAM.minDownSpeed) {
        state.boltSlam = { downSpeed: diveSpeed, dirY: null };
        state.boltSlamAt = state.boltDive.dashUntil;
      }
      state.boltDive = null;
    }
  }
  if (state.grounded && !previous.grounded) {
    const pace = Math.hypot(state.velocity.x, state.velocity.z);
    if (state.hopRun && input.jump && !input.guard && state.canSlide && !state.slide && !inDash && pace > SHIELD_SLIDE.ends && nowSec >= (state.slideReadyAt ?? -Infinity)) {
      state.crouched = true;
      state.sprinting = false;
      state.slide = { at: nowSec, speed: SHIELD_SLIDE.speed, x: state.velocity.x / pace, z: state.velocity.z / pace, own: true };
    }
    state.hopRun = false;
  }

  if (state.slide) {
    // downhill gives it speed; a wall takes it
    const went = Math.hypot(state.position.x - startX, state.position.z - startZ);
    if (Math.hypot(travelX, travelZ) > 1e-6 && went < Math.hypot(travelX, travelZ) * 0.5) state.slide.speed = 0;
    else if (state.grounded && previous.grounded) state.slide.speed = Math.min(SHIELD_SLIDE.most, state.slide.speed + Math.max(0, beforeY - state.position.y) * SHIELD_SLIDE.downhill);
  }

  return state;
}
