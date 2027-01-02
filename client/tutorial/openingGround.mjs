import { SINKING_FIELD, TREAD_MILL, onField, onMill, treadCarry } from '../../shared/worlds/greenerOpening.mjs';

// What the ground does on the way to Rival: the field that lets a Spellblade down, and the tread mill, where the Sprint
// lesson is had. The pasture's shape for it is greenerPasturesAs({ sunk, millShut }); this decides the two of them,
// tick by tick, and says what of it the lesson wants to know (facts: mill-reached).
//
// On the mill, Sprinting costs less than it does elsewhere for as long as the lines about it last (they are about the
// bar going down, and end on "I can do this all day!"), and after that a good deal more: he is winded there and then,
// the wheel stops with a clunk, and the gate is up. Whoever does not Sprint is not kept: it opens after a while anyway.

export const FIELD_PACE = Object.freeze({ down: 0.95, up: 0.45, waitSec: 2.5, easeM: 0.35 });
export const MILL_PACE = Object.freeze({
  staminaPerSec: 3.6, staminaKept: 12,   // while the lines last: the bar goes down by this, and never below that
  spentPerSec: 34,                       // once they are over
  windSec: 19, windMost: 0.9,            // the gate's rise by Sprinting alone; the rest comes with the last of his breath
  patienceSec: 20,
});
const SPRINT_COST = 10; // SPRINT.staminaPerSec: what the simulation has already taken
const LAST_LINE = 'can-do-all-day';

export class OpeningGround {
  constructor() { this.reset(); }

  /** shut: whether the mill is still to be wound (a lesson begun past it finds it done with). */
  reset({ shut = false } = {}) {
    this.sunk = 0; this.leftAt = -Infinity; this.deep = false;
    this.shut = shut; this.turned = 0; this.pace = 0; this.woundSec = 0; this.waitedSec = 0; this.reached = !shut;
    this.at = null;
  }

  /** What of it is not the pasture's own (greenerPasturesAs). */
  get state() { return { sunk: this.sunk, millShut: this.shut }; }
  /** How far up the gate is, 0..1. */
  get wound() { return this.shut ? Math.min(MILL_PACE.windMost, this.woundSec / MILL_PACE.windSec) : 1; }
  /** What the picture of it is drawn from (the snapshot's tutorialOpening). */
  get picture() { return { sunk: this.sunk, turned: this.turned, pace: this.pace, wound: this.wound, shut: this.shut }; }

  /** me: the Spellblade; maySprint: whether he has been told he can; said(id): whether a line is over with; fact, letDown: what came of it. */
  step(now, me, { maySprint = false, said = () => false, fact = () => {}, letDown = () => {} } = {}) {
    const dt = this.at === null ? 0 : Math.min(0.1, Math.max(0, now - this.at));
    this.at = now;
    this.#field(now, dt, me, letDown);
    this.#mill(dt, me, { maySprint, said, fact });
  }

  #field(now, dt, me, letDown) {
    const on = onField(me.position);
    if (on) this.leftAt = now;
    // (gently off and gently to rest: a field sinking, not a trap sprung)
    const { depth } = SINKING_FIELD, { down, up, waitSec, easeM } = FIELD_PACE;
    const eased = pace => pace * Math.min(1, 0.25 + Math.min(this.sunk, depth - this.sunk) / easeM);
    if (on) this.sunk = Math.min(depth, this.sunk + eased(down) * dt);
    else if (this.sunk > 0 && now - this.leftAt > waitSec) this.sunk = Math.max(0, this.sunk - eased(up) * dt);
    if (this.sunk > depth - 0.01 && on) this.sunk = depth;
    if (this.sunk < 0.01 && !on) this.sunk = 0;
    if (on && me.position.y < -1) this.deep = true;
    if (this.deep && !on && me.position.z <= SINKING_FIELD.minZ) { this.deep = false; letDown(); }
  }

  #mill(dt, me, { maySprint, said, fact }) {
    if (!this.reached && (onMill(me.position) || me.position.z < TREAD_MILL.centerZ)) { this.reached = true; fact('mill-reached'); }
    if (!this.shut) { this.pace = 0; return; }
    const on = me.grounded && onMill(me.position);
    this.pace = on ? treadCarry(me.position.z, me.velocity.z) : 0;
    this.turned += this.pace * dt;
    if (!on || !me.sprinting) {
      this.waitedSec = this.reached && maySprint ? this.waitedSec + dt : 0;
      if (this.waitedSec >= MILL_PACE.patienceSec) this.#open();
      return;
    }
    this.waitedSec = 0;
    this.woundSec += dt;
    if (said(LAST_LINE)) {
      me.guardStamina = Math.max(0, me.guardStamina - (MILL_PACE.spentPerSec - SPRINT_COST) * dt);
      if (me.guardStamina <= 1e-6) this.#open();
    } else me.guardStamina = Math.max(MILL_PACE.staminaKept, me.guardStamina + (SPRINT_COST - MILL_PACE.staminaPerSec) * dt);
  }

  #open() { this.shut = false; this.pace = 0; }
}
