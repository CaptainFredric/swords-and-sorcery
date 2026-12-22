// Restrained procedural motion for the first-person view, layered over the authored first-person clips:
// stride bob and arm pump driven by distance travelled, sprint build-up and run-off inertia, turn sway, landing
// and damage impulses, guard/parry recoil and eased field of view. Pure (no three.js), so it runs in node tests.
//
// Weapon offsets are in camera space (+x right, +y up, +z toward the viewer). Camera offsets are small and
// purely visual: aim always comes from the input yaw/pitch, never from these.

import { MOVEMENT, SPRINT } from '../../shared/src/movement.mjs';

export const FP_MOTION = Object.freeze({
  baseFov: 78,
  sprintFov: 6,        // extra degrees at full sprint speed
  dashFov: 10,
  // metres per footfall: the authored Run clip lands 2.9 steps/s at 7.5 m/s, Sprint 3.5 steps/s at 11 m/s
  runStep: 2.62,
  sprintStep: 3.12,
  // neutral hands sit a little lower and wider than the authored pose, keeping the sightline clear
  neutralDrop: 0.045,
  neutralSpread: 0.12,
  // the resting sword hand: the wrist flexed and the forearm turned so the fist closes on the grip under the guard
  // (the authored pose kinks the wrist into the cuff); the magic hand rests a little lower, clear of the sightline
  swordWristFlex: 0.3,
  swordForearmTurn: -0.45,
  // the blade leans across to the left, its flat to the eye: the grip reads as held, not stacked
  swordWristLean: 0.3,
  // Turn and raise the resting sword arm so the thumb and wrapped fingers are visible below the guard.
  swordGripRoll: 136 * Math.PI / 180,
  swordGripLift: 0.28,
  swordGripOut: -0.10,
  swordGripTilt: 2 * Math.PI / 180,
  magicArmDrop: 0.12,
  // the magic hand turned a little outward, open and ready, instead of a clawed fist seen from above
  magicForearmTwist: 0.4,
  // the guard's old nudges, kept at nothing: the held Guard is placed by the arm solver now (fpGuardPose.mjs), the
  // sword low on the right with the blade raised across toward the magic hand, clear of the crosshair
  guardInward: 0,
  guardDrop: 0.0,
  guardAcross: 0.0,
  guardBlendRate: 14,  // how quickly the arm comes in and goes back (per second)
});

// A damped spring toward a target. Impulses add velocity. Stable for any frame time (sub-stepped).
export class Spring {
  constructor(stiffness = 120, damping = 18) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.value = 0;
    this.velocity = 0;
    this.target = 0;
  }

  impulse(amount) {
    this.velocity += amount;
  }

  step(dt) {
    let remaining = Math.max(0, Math.min(0.1, dt));
    while (remaining > 1e-6) {
      const h = Math.min(1 / 120, remaining);
      const accel = this.stiffness * (this.target - this.value) - this.damping * this.velocity;
      this.velocity += accel * h;
      this.value += this.velocity * h;
      remaining -= h;
    }
    return this.value;
  }
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function wrapAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

const AXES = ['x', 'y', 'z', 'rx', 'ry', 'rz'];

function springSet(stiffness, damping) {
  return Object.fromEntries(AXES.map((axis) => [axis, new Spring(stiffness, damping)]));
}

export class FirstPersonMotion {
  constructor() {
    // lagging response to turning and acceleration (soft: the arms have mass) and hard impacts (stiffer, settles fast)
    this.lag = springSet(75, 15);
    this.impact = springSet(260, 24);
    this.camera = { y: new Spring(200, 24), pitch: new Spring(170, 20), roll: new Spring(170, 20) };
    this.stride = 0;            // footfalls travelled
    this.sprint = 0;            // 0 run .. 1 full sprint, from real ground speed
    this.lastSpeed = 0;
    this.lastYaw = null;
    this.lastPitch = null;
    this.moving = 0;
    this.concurrentWeight = 0;
    this.carriage = 1;          // relaxed stride carriage, restrained while concurrent actions own the arms
    this.neutral = 1;           // how much of the relaxed neutral offset applies (fades out for actions)
    this.fov = FP_MOTION.baseFov;
  }

  /** Touch-down after a fall; impactSpeed is the downward speed at landing (m/s). */
  land(impactSpeed) {
    const strength = clamp((impactSpeed - 2) / 9, 0, 1);
    if (strength <= 0) return;
    // about 6 cm and 1.7 degrees of dip at the hardest landing, recovered in a quarter second
    this.camera.y.impulse(-1.7 * strength);
    this.camera.pitch.impulse(-0.7 * strength);
    this.impact.y.impulse(-1.5 * strength);
    this.impact.rx.impulse(-1.8 * strength);
  }

  /**
   * A blow that lands on me. push: horizontal direction from the attacker to me in view space
   * (x right, z toward the viewer, i.e. backward); amount: damage dealt.
   */
  damage(push, amount = 20) {
    const strength = clamp(amount / 34, 0.35, 1.2);
    const x = push?.x ?? 0;
    const z = push?.z ?? 1;
    // the head is knocked away from the blow; the arms are shoved with it
    this.camera.pitch.impulse(0.8 * z * strength);
    this.camera.roll.impulse(-1.0 * x * strength);
    this.impact.x.impulse(0.9 * x * strength);
    this.impact.z.impulse(1.2 * Math.max(0.3, z) * strength);
    this.impact.rz.impulse(-2.4 * x * strength);
  }

  /** A blow caught on my guard: the blade is driven back toward me and rings. */
  block(heavy = false) {
    const strength = heavy ? 1.6 : 1;
    this.impact.z.impulse(1.5 * strength);
    this.impact.y.impulse(0.45 * strength);
    this.impact.rx.impulse(3.0 * strength);
    this.impact.ry.impulse(-1.2 * strength);
    this.camera.pitch.impulse(0.25 * strength);
  }

  /** My parry lands: a sharp outward deflection that snaps back. */
  parry(share = 1) {
    this.impact.ry.impulse(-3.5 * share);
    this.impact.x.impulse(0.9 * share);
    this.impact.rz.impulse(1.8 * share);
    this.camera.roll.impulse(0.25 * share);
  }

  /**
   * My swing was parried by an opponent: the blade is violently deflected off line
   * and the arms reel back from the impact.
   */
  parryReel() {
    this.impact.z.impulse(2.4);
    this.impact.x.impulse(1.6);
    this.impact.rx.impulse(3.4);
    this.impact.ry.impulse(-3.2);
    this.impact.rz.impulse(-4.2);
    this.camera.pitch.impulse(0.35);
    this.camera.roll.impulse(-0.25);
  }

  /**
   * My guard was broken: plate clatters, the arms are blown open, and posture collapses.
   */
  guardBreak(push) {
    const x = push?.x ?? 0;
    const z = push?.z ?? 1;
    this.impact.z.impulse(2.8 * Math.max(0.5, z));
    this.impact.x.impulse(1.2 + 0.8 * x);
    this.impact.rx.impulse(4.8);
    this.impact.ry.impulse(-2.6);
    this.impact.rz.impulse(-4.5);
    this.camera.pitch.impulse(0.45);
    this.camera.roll.impulse(-0.25);
  }

  /** My blade bit into someone: the arms jolt against the resistance and the view punches (strength 0..1). */
  hitConfirm(strength = 0.5) {
    const k = Math.max(0, Math.min(1, strength));
    this.impact.z.impulse(0.9 * k);
    this.impact.rx.impulse(-1.4 * k);
    this.impact.rz.impulse((Math.random() < 0.5 ? -1 : 1) * 1.2 * k);
    this.camera.pitch.impulse(0.45 * k);
    this.camera.roll.impulse((Math.random() - 0.5) * 0.5 * k);
  }

  /** My swing met someone's guard: jarred back off it, the way the cut came (the forehand to the right, the backhand left, the chop up). */
  rebound(strike = 0) {
    const way = strike === 1 ? -1 : strike >= 2 ? 0 : 1;
    this.impact.z.impulse(1.4);
    this.impact.x.impulse(0.8 * way);
    this.impact.rz.impulse(2.2 * way);
    this.impact.rx.impulse(strike >= 2 ? 2.8 : 1.8);
  }

  /** A spell leaves the palm: the arms push out after it and the view nods with the throw. */
  release() {
    this.impact.z.impulse(-1.1);
    this.impact.rx.impulse(-0.8);
    this.camera.pitch.impulse(-0.2);
  }

  /** A swing that hits a wall: jarred back and to the side. */
  clang() {
    this.impact.z.impulse(1.2);
    this.impact.x.impulse(0.9);
    this.impact.rz.impulse(3.5);
    this.camera.pitch.impulse(0.5);
  }

  /**
   * @param {{dt:number, speed:number, grounded:boolean, yaw:number, pitch:number, state:string, dashing?:boolean, concurrent?:boolean}} frame
   *   state: the first-person pose state ('idle', 'attack', 'guard', 'cast', 'dash')
   * @returns {{weapon:{x,y,z,rx,ry,rz}, camera:{y,pitch,roll,yaw}, fov:number, pump:number, neutral:number}}
   */
  step({ dt, speed: rawSpeed = 0, grounded = true, yaw = 0, pitch = 0, state = 'idle', dashing = false, concurrent = false, guardOverRest = false }) {
    const h = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0));
    // a dash moves far faster than any gait; it has its own pose, so gait motion reads it as a sprint
    const speed = Math.max(0, Math.min(SPRINT.speed, Number.isFinite(rawSpeed) ? rawSpeed : 0));
    const ground = grounded ? speed : 0;
    const sprintTarget = clamp((speed - MOVEMENT.runSpeed) / (SPRINT.speed - MOVEMENT.runSpeed), 0, 1);
    this.sprint += (sprintTarget - this.sprint) * (1 - Math.exp(-h * 10));
    const movingTarget = clamp(ground / MOVEMENT.runSpeed, 0, 1);
    this.moving += (movingTarget - this.moving) * (1 - Math.exp(-h * 12));

    // footfalls from distance covered, so the rhythm matches the legs exactly
    const stepLength = FP_MOTION.runStep + (FP_MOTION.sprintStep - FP_MOTION.runStep) * this.sprint;
    if (!dashing) this.stride += (ground * h) / stepLength;
    const phase = this.stride * Math.PI;           // one full sine per two footfalls
    const dip = (1 - Math.cos(2 * phase)) / 2;     // 0 at each footfall's push-off, 1 at contact

    // acceleration (m/s^2): building a sprint drags the arms back; running it off swings them forward
    const accel = h > 0 ? (speed - this.lastSpeed) / h : 0;
    this.lastSpeed = speed;
    this.lag.z.target = clamp(accel * 0.006, -0.05, 0.05);
    this.lag.rx.target = clamp(-accel * 0.01, -0.08, 0.08);

    // turning: the arms trail the view a little and bank into the turn
    const yawRate = this.lastYaw === null || h <= 0 ? 0 : wrapAngle(yaw - this.lastYaw) / h;
    const pitchRate = this.lastPitch === null || h <= 0 ? 0 : (pitch - this.lastPitch) / h;
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.lag.ry.target = clamp(yawRate * 0.024, -0.13, 0.13);
    this.lag.rz.target = clamp(yawRate * 0.016, -0.09, 0.09);
    this.lag.x.target = clamp(-yawRate * 0.006, -0.035, 0.035);
    this.lag.y.target = clamp(-pitchRate * 0.005, -0.025, 0.025);
    this.lag.rx.target += clamp(-pitchRate * 0.01, -0.05, 0.05);

    for (const axis of AXES) { this.lag[axis].step(h); this.impact[axis].step(h); }
    this.camera.y.step(h);
    this.camera.pitch.step(h);
    this.camera.roll.step(h);

    // the relaxed neutral pose fades out while an action owns the arms (an ordinary held Guard is placed over it by the
    // arm solver, so it stays, and the arms come straight home from the guard to it)
    const neutralTarget = state === 'idle' || (state === 'guard' && guardOverRest) ? 1 : 0;
    this.neutral += (neutralTarget - this.neutral) * (1 - Math.exp(-h * (neutralTarget ? 6 : 16)));

    // Keep a quarter of the stride carriage under concurrent action poses. Ease ownership changes
    // instead of making the hands settle abruptly whenever sword, Guard or sorcery takes over.
    this.concurrentWeight += (Number(concurrent) - this.concurrentWeight) * (1 - Math.exp(-h * 12));
    this.carriage = this.neutral + (1 - this.neutral) * 0.25 * this.concurrentWeight;
    const m = this.moving;
    const s = this.sprint;
    const free = this.neutral;
    // stride: a dip on every footfall and a side-to-side sway once per stride; stronger in the sprint
    const bobY = -(0.010 + 0.014 * s) * dip * m;
    const swayX = (0.006 + 0.006 * s) * Math.sin(phase) * m;
    // sprint carriage: hands held in and a touch low, blade laid back, arms pumping with the stride
    const carriage = this.carriage;
    const pump = Math.sin(phase) * s * m * carriage;
    const weapon = {
      x: swayX + this.lag.x.value + this.impact.x.value - 0.02 * s * carriage,
      y: bobY + this.lag.y.value + this.impact.y.value - FP_MOTION.neutralDrop * free - 0.025 * s * carriage,
      z: this.lag.z.value + this.impact.z.value + 0.03 * s * carriage,
      rx: this.lag.rx.value + this.impact.rx.value - 0.05 * s * carriage - dip * 0.02 * m,
      ry: this.lag.ry.value + this.impact.ry.value + 0.08 * s * carriage,
      rz: this.lag.rz.value + this.impact.rz.value + swayX * 1.6,
    };
    // the camera moves far less than the arms: a small footfall dip, a slight lean into the sprint (yaw: a sword
    // cut may turn the view a degree or two with the body; see WeaponView)
    const camera = {
      y: this.camera.y.value - (0.006 + 0.008 * s) * dip * m,
      pitch: this.camera.pitch.value - 0.02 * s * m,
      roll: this.camera.roll.value + 0.003 * Math.sin(phase) * m,
      yaw: 0,
    };

    const targetFov = FP_MOTION.baseFov + FP_MOTION.sprintFov * s * m + (dashing ? FP_MOTION.dashFov : 0);
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-h * (dashing ? 14 : 5)));

    return { weapon, camera, fov: this.fov, pump, neutral: free };
  }
}
