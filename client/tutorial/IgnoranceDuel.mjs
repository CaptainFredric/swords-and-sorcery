import { surfaceHeightAt, resolvePlayerWorld } from '../../shared/src/collision.mjs';

// The duel the tutorial ends on: DEFEAT IGNORANCE. An ordinary Bot Duel, but for how its first round begins. He is
// standing behind the Spellblade with his back to him, and neither has noticed the other. Once the Spellblade has
// turned round far enough to see him, he says what he thinks of the likeness; Ignorance turns at the end of it, or
// sooner, if he is struck or come up on. The two of them look at one another for a moment (not if he was struck), and
// from there it is a fight like any other; every later round begins as any round does.
//
// It keeps the host's beforeStep for that first round only, and lets it go as soon as that is over.

export const IGNORANCE = Object.freeze({ name: 'Ignorance', again: 'Ignore Ants', botSkill: 'squire' });
export const GAG = Object.freeze({
  apart: [10, 9, 8, 7, 6],   // metres between the two of them: the furthest the arena has room for
  seenWithin: 0.6,           // radians off the middle of the view
  lineSec: 4.9,              // lookalike-jealousy-1, to the end of its words
  near: 4,                   // come this close, he hears
  turnSec: 0.45,
  stareSec: 1,               // and then the two of them look at one another, before he comes at him
  settleSec: 3.6,            // (the arena gate has opened, and the eye has settled, before anything is counted)
  nudgeSec: 5, secondNudgeSec: 3.4,
});
export const NUDGES = Object.freeze(['tutorial.need-look-around', 'tutorial.truly-look-around']);

const BODY = 0.55;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const yawFrom = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

// how far one could walk from `from` along a heading on level ground with nothing in the way, up to `most`
function clearRun(world, from, dx, dz, most) {
  for (let d = 0.5; d <= most; d += 0.5) {
    const at = { x: from.x + dx * d, y: from.y, z: from.z + dz * d };
    const floor = surfaceHeightAt(at.x, at.z, from.y, world);
    if (floor === null || Math.abs(floor - from.y) > 0.12) return d - 0.5;
    const pushed = resolvePlayerWorld(at, BODY, world.solids ?? []);
    if (Math.hypot(pushed.x - at.x, pushed.z - at.z) > 0.01) return d - 0.5;
  }
  return most;
}

/** Where he stands: behind a Spellblade at `from`, in the open, with the most to look at the other way. Or null. */
export function behindHim(world, from) {
  let best = null;
  for (let i = 0; i < 24; i += 1) {
    const a = i / 24 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
    const room = clearRun(world, from, dx, dz, GAG.apart[0] + 1);
    const apart = GAG.apart.find(d => room >= d + 0.5);
    if (!apart) continue;
    const score = apart * 2 + clearRun(world, from, -dx, -dz, 12) * 0.5;
    if (!best || score > best.score) best = { score, x: from.x + dx * apart, y: from.y, z: from.z + dz * apart };
  }
  return best ? { x: best.x, y: best.y, z: best.z } : null;
}

export class IgnoranceDuel {
  constructor(host, { onStaged = () => {}, onNudge = () => {}, onQuiet = () => {} } = {}) {
    this.host = host; this.onStaged = onStaged; this.onNudge = onNudge; this.onQuiet = onQuiet;
    this.phase = 'waiting'; this.nudged = 0;
    this.him.unaware = true;
    host.sessionController = this;
  }

  get him() { return [...this.host.room.players.values()].find(player => player.actorKind === 'bot'); }

  beforeStep(now) {
    const room = this.host.room, me = this.host.player, him = this.him;
    if (!room || !him) { this.end(); return; }
    him.unaware = true;
    if (room.state !== 'PLAYING') return;
    if (this.phase === 'waiting') { this.#stage(me, him, now); return; }
    if (!him.alive || !me.alive) { this.end(); return; }
    Object.assign(him.input, { forward: 0, right: 0, sprint: false, jump: false });
    const struck = him.health < this.health;
    const apart = Math.hypot(me.position.x - him.position.x, me.position.z - him.position.z);
    if (this.phase !== 'turning' && (struck || apart < GAG.near)) this.#turn(him, now);
    if (struck) this.stare = 0;
    if (this.phase === 'back' && now >= this.from + GAG.settleSec) {
      if (Math.abs(wrap(yawFrom(me.position, him.position) - me.yaw)) < GAG.seenWithin) {
        // (his own words, in his own voice: the one line of this that is the Spellblade's)
        this.phase = 'noticed'; this.noticedAt = now;
        this.onQuiet();
        room.events.push({ type: 'rivalRemark', playerId: me.id, line: 'lookalikeJealousy', at: now });
      } else if (this.nudged < NUDGES.length && now >= this.from + GAG.settleSec + GAG.nudgeSec + this.nudged * GAG.secondNudgeSec) {
        this.onNudge(NUDGES[this.nudged]); this.nudged += 1;
      }
    }
    if (this.phase === 'noticed' && now >= this.noticedAt + GAG.lineSec) this.#turn(him, now);
    if (this.phase === 'turning') {
      const t = Math.min(1, (now - this.turnedAt) / GAG.turnSec), eased = t * t * (3 - 2 * t);
      const yaw = this.turnFrom + wrap(yawFrom(him.position, me.position) - this.turnFrom) * eased;
      him.yaw = him.input.yaw = yaw;
      if (now >= this.turnedAt + GAG.turnSec + this.stare) this.end();
    }
  }

  #stage(me, him, now) {
    const spot = behindHim(this.host.room.world, me.position);
    if (!spot) { this.end(); return; }
    him.position = { ...spot };
    him.velocity = { x: 0, y: 0, z: 0 };
    me.yaw = me.input.yaw = yawFrom(him.position, me.position);
    him.yaw = him.input.yaw = yawFrom(me.position, him.position);
    me.pitch = me.input.pitch = him.pitch = him.input.pitch = 0;
    him.cloth = me.cloth; him.emblem = me.emblem;
    this.health = him.health; this.from = now; this.phase = 'back';
    this.onStaged(me);
  }

  #turn(him, now) { this.phase = 'turning'; this.turnedAt = now; this.turnFrom = him.yaw; this.stare = GAG.stareSec; this.onQuiet(); }

  end() {
    this.phase = 'over';
    const him = this.host.room && this.him;
    if (him) him.unaware = false;
    if (this.host.sessionController === this) this.host.sessionController = null;
  }
}
