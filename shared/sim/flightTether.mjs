// A Medescision's harpoon in a Fight-and-Flight. The rope already pulls whatever it holds; this is what the rotor makes
// of it. While the line is taut the rotor labours against it: less lift, less speed, more charge spent. The winch
// takes in a flyer more slowly than a parked machine, more slowly still while its pilot holds Rise against it.
// The way out is an Air Hop away from the carriage, which tears the harpoon out for a little hull. Don't Take It Out!'s
// prongs stop that, as they stop a Spellblade's Dash, until they fold.
// Both sides read this module: fightFlight.mjs for the rotor, medescision.mjs for the rope.

export const FLIGHT_TETHER = Object.freeze({
  fullTension: 15,      // rope tension at which the rotor is fully engaged against the line (mass·m/s²)
  engageSec: 0.12,      // how quickly the strain builds once the line comes taut
  easeSec: 0.45,        // and how quickly it fades once the line goes slack
  holdSec: 0.2,         // the strain is renewed every tick the harpoon holds; it lapses on its own once it lets go
  speedLoss: 0.45,      // share of air speed lost at full strain
  liftLoss: 0.25,       // share of lift authority lost at full strain
  sink: 1.4,            // m/s taken off whatever climb or hover the pilot asks for at full strain
  chargeCost: 0.6,      // extra share of the posture's charge cost at full strain
  winchAloft: 6,        // m/s the winch takes in a flyer whose rotor is turning (a parked machine: 12)
  winchFought: 3.5,     // m/s while its pilot holds Rise against it
  hopFreeSec: 0.3,      // an Air Hop this recent, moving away from the carriage, tears the harpoon out
  ripOutDamage: 10,     // hull it costs
});

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** How hard the rope holds this flyer now, 0..1: zero on the ground, once the harpoon is gone, or with the line slack.
 *  (A client reading a snapshot passes some slack: its clock runs a little ahead of the state it was sent.) */
export function flightTetherStrain(m, now, slack = 0) {
  const t = m?.harpooned;
  if (!t || m.grounded || !(now < (t.until ?? -Infinity) + slack)) return 0;
  return clamp01(t.strain ?? 0);
}

/** Whether a Medescision's harpoon is in this flyer at all, taut or slack, aloft or landed (for the pilot's HUD). */
export function flightHooked(m, now, slack = 0) {
  const t = m?.harpooned;
  return Boolean(t && now < (t.until ?? -Infinity) + slack);
}

/** Renews the tether's hold on a flyer from the rope's tension this tick (the harpoon side calls this every tick). */
export function holdFlightTether(m, { machineId, tension, entrenched = false }, dt, now) {
  const pull = clamp01((tension ?? 0) / FLIGHT_TETHER.fullTension);
  const was = m.harpooned?.machineId === machineId && now < (m.harpooned.until ?? -Infinity) ? m.harpooned.strain ?? 0 : 0;
  const tau = pull > was ? FLIGHT_TETHER.engageSec : FLIGHT_TETHER.easeSec;
  const strain = pull + (was - pull) * Math.exp(-dt / tau);
  m.harpooned = {
    machineId, entrenched: Boolean(entrenched),
    since: m.harpooned?.machineId === machineId ? m.harpooned.since ?? now : now,
    strain: Math.round(strain * 1000) / 1000,
    until: now + FLIGHT_TETHER.holdSec,
  };
  return m.harpooned;
}

/** The winch's pace on a flyer: a parked or landed one comes in like any machine; a flying one fights it. */
export function flightWinchSpeed(m, parked) {
  if (m.grounded || !m.rotorPowered || !(m.rotorHP > 0)) return parked;
  return m.verticalIntent === 'RISE' ? FLIGHT_TETHER.winchFought : FLIGHT_TETHER.winchAloft;
}

/** Whether this flyer has just hopped against the line: a fresh Air Hop (always upward) with the carriage below it.
 *  (Its velocity cannot say: the rope takes the outward part of it the moment the line is taut.) */
export function flightHopsFree(m, carriagePoint, now) {
  if (!(now - (m.lastAirHopAt ?? -Infinity) <= FLIGHT_TETHER.hopFreeSec)) return false;
  return m.y > carriagePoint.y;
}
