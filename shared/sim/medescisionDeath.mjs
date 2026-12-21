// What Medescision did to a knight, remembered just long enough to say truthfully how they died, and whom to credit.
// Evidence only: nothing here changes damage, movement or who may be hurt. The trail is kept on the server, per
// knight and per life; a death carries only what it proved ({ operatorId, facts }), and the kill feed picks its words
// from that (client/game/killFeedLines.mjs, the med_* conditions).

export const TRAIL = Object.freeze({
  flightSec: 5, // after being let go or thrown, how long a fall still belongs to it...
  landedSec: 0.6, // ...and how long after their feet are back on the ground
  speed: 7.5, // m/s: let go slower than this, they were set down, not thrown
  hurt: 0.5, // of full health: leaving treatment below this is leaving it badly hurt
  leftSec: 7, // after walking out on a treatment, or losing one, how long a death still follows from it
  shotSec: 5, // after the harpoon struck, how long what followed is still its doing
  struckSec: 10, // after they hit the carriage, how long its answer is an answer
  cutSec: 4, // after cutting or tearing the rope themselves
});

const trailOf = (p) => (p.medescisionTrail ??= {});
const speedOf = (p) => Math.max(Math.hypot(p.impulse?.x ?? 0, p.impulse?.z ?? 0), p.grounded ? 0 : Math.hypot(p.velocity?.x ?? 0, p.velocity?.y ?? 0, p.velocity?.z ?? 0));
const low = (p) => p.health <= (p.maxHealth ?? 100) * TRAIL.hurt;

/** An enemy hurt the carriage. */
export function noteStruck(p, m, nowSec) {
  if (p && m.operatorId) trailOf(p).struck = { at: nowSec, operatorId: m.operatorId };
}
/** The harpoon went into them. `fire`, `frost`: it carried Infucision's Fire or Frost. */
export function noteHarpooned(p, m, nowSec, { ally, fire = false, frost = false }) {
  Object.assign(trailOf(p), { operatorId: m.operatorId, ally, shot: { at: nowSec, operatorId: m.operatorId, ally, fire, frost }, cut: null });
}
/** The line between them and the carriage is gone. `own`: they declined it, tore it out, or cut it themselves.
 *  Returns how fast they were going. */
export function noteLetGo(p, m, nowSec, { ally, own = false, declined = false }) {
  const speed = speedOf(p), t = trailOf(p);
  t.operatorId = m.operatorId ?? t.operatorId ?? null; t.ally = ally;
  if (own) t.cut = { at: nowSec };
  if (declined && low(p)) t.left = { at: nowSec };
  if (speed >= TRAIL.speed) t.flight = { at: nowSec, operatorId: t.operatorId, ally, landedAt: null };
  return speed;
}
/** Thrown out of the cradle. */
export function noteFlung(p, m, nowSec, how) {
  Object.assign(trailOf(p), { operatorId: m.operatorId, ally: true, flight: { at: nowSec, operatorId: m.operatorId, ally: true, landedAt: null }, boarded: how === 'boarded' ? { at: nowSec } : null });
}
/** A treatment is over, other than by being thrown or dying in it. */
export function noteTreatmentOver(p, m, nowSec, { reason, how }) {
  const t = trailOf(p);
  t.operatorId = m.operatorId ?? t.operatorId ?? null; t.ally = true;
  if (reason === 'selfDismissed' && low(p)) t.left = { at: nowSec };
  if (reason === 'outOfSupply' || reason === 'wrecked') t.broken = { at: nowSec };
  // (set down healed, what happens next is nobody's medicine; wrecked with them aboard, it is what they boarded for)
  t.boarded = how === 'boarded' && reason === 'wrecked' ? { at: nowSec } : null;
}

/** Once a tick: a throw is over when they have landed, or after a few seconds whatever has become of them. */
export function stepTrails(room, nowSec) {
  for (const p of room.players.values()) {
    const f = p.medescisionTrail?.flight;
    if (!f) continue;
    if (p.grounded && nowSec - f.at > 0.15) f.landedAt ??= nowSec;
    if (nowSec - f.at > TRAIL.flightSec || (f.landedAt != null && nowSec - f.landedAt > TRAIL.landedSec)) p.medescisionTrail.flight = null;
  }
}

const carriageOf = (room, id) => (!id ? null : room.medescision?.id === id ? room.medescision : room.medescisions?.get(id) ?? null);
const within = (note, nowSec, sec) => Boolean(note) && nowSec - note.at <= sec;

/** Who a fall belongs to when nothing else claims it: the operator who had this ENEMY on the line, or had just let them go. */
export function medescisionCredit(room, victim, nowSec) {
  const hooked = victim.leftUnspeared;
  if (hooked && !hooked.ally && room.players.has(hooked.operatorId)) return hooked.operatorId;
  const f = victim.medescisionTrail?.flight;
  return f && !f.ally && nowSec - f.at <= TRAIL.flightSec && room.players.has(f.operatorId) ? f.operatorId : null;
}

/** What a death proves about Medescision's part in it: { operatorId, facts } or null. Read before the death clears anything. */
export function medescisionDeathFacts(room, victim, killerId, source, nowSec) {
  const t = victim.medescisionTrail ?? {}, hooked = victim.leftUnspeared ?? null;
  const bed = carriageOf(room, victim.medescisionPatientOf), patient = bed?.patient?.id === victim.id ? bed.patient : null;
  if (!victim.medescisionTrail && !hooked && !patient) return null;
  const operatorId = bed?.operatorId ?? hooked?.operatorId ?? t.operatorId ?? t.struck?.operatorId ?? null;
  const ally = patient ? true : hooked ? Boolean(hooked.ally) : Boolean(t.ally);
  const machine = String(source).startsWith('medescision-'), fell = source === 'abyss', by = killerId && killerId !== victim.id ? killerId : null;
  const enemyKill = Boolean(by) && by !== operatorId && !machine;
  const flight = t.flight && nowSec - t.flight.at <= TRAIL.flightSec ? t.flight : null;
  const facts = [];
  if (ally && by === operatorId && ['medescision-drag', 'medescision-slam', 'medescision-harpoon'].includes(source)) facts.push('harmed');
  if (hooked && (fell || ['medescision-drag', 'medescision-slam', 'medescision-collision', 'medescision-exertion'].includes(source))) facts.push('heeled');
  if ((patient && (patient.interruptions ?? 0) > 0) || within(t.broken, nowSec, TRAIL.leftSec)) facts.push('botched');
  if (!patient && within(t.left, nowSec, TRAIL.leftSec) && !machine) facts.push('dismissed');
  if (ally && (patient || hooked) && enemyKill && carriageOperated(room, operatorId)) facts.push('uncured');
  if (flight && !hooked && (fell || source === 'medescision-collision' || source === 'wall-impact')) facts.push('flung');
  if (patient?.how === 'boarded' || within(t.boarded, nowSec, TRAIL.leftSec)) facts.push('boarded');
  if (source === 'medescision-ripout' || (within(t.cut, nowSec, TRAIL.cutSec) && (machine || (fell && flight)))) facts.push('cutLine');
  if (within(t.shot, nowSec, TRAIL.shotSec) && !t.shot.ally && (!by || by === t.shot.operatorId) && (fell || (source === 'burn' && t.shot.fire))) facts.push('shotIndirect');
  if (machine && by && by === t.struck?.operatorId && within(t.struck, nowSec, TRAIL.struckSec)) facts.push('struck');
  if (by && within(t.shot, nowSec, TRAIL.shotSec) && !t.shot.ally && t.shot.frost && by === t.shot.operatorId) facts.push('frosted');
  return facts.length && operatorId && operatorId !== victim.id && room.players.has(operatorId) ? { operatorId, facts } : null;
}
const carriageOperated = (room, operatorId) => Boolean(operatorId && room.players.get(operatorId)?.operatingMedescisionId);
