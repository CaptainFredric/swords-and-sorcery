// A knight held in SO-FIST-ICATION's HELLping Hand, as he is drawn: a captive hauled off his feet by the fingers round
// his middle, turned to face the palm, kicking, and wrung at every squeeze; or an ally stepping into the hand's own
// compartment, folded up small, and out of sight once the fist has shut on him. Pure: the server decides who is held
// (shared/sim/soFistHellpingHand.mjs), this only says how it looks.
import { HELLPING, hellpingPalm, hellpingSeat, hellpingShutIn } from '../../shared/sim/soFistHellpingHand.mjs';
import { POSTURES } from '../../shared/src/body.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const SQUEEZE_EVERY = 0.8;

/** The ram holding this knight now, or null: { kind: 'captive' | 'passenger', machine, age, shut }. */
export function heldInHand(player, machines, now) {
  const id = player?.alive ? player.hellpingCapturedBy ?? player.hellpingCarriedBy : null;
  if (!id) return null;
  const machine = machines?.find((m) => m?.id === id);
  const hand = machine?.hellping;
  if (!hand || hand.targetId !== player.id) return null;
  return { kind: hand.phase === 'transport' ? 'passenger' : 'captive', machine, age: Math.max(0, now - hand.at), shut: hellpingShutIn(hand, now) };
}

/** Where he is held on the machine as it is drawn this frame ({ x, y, z, yaw }), and how surely (0 as he is taken). */
export function heldPlace(held, drawn) {
  const passenger = held.kind === 'passenger';
  const at = (passenger ? hellpingSeat : hellpingPalm)(drawn);
  return {
    // (the ally folded up, his feet drawn up off the ground into the palm)
    x: at[0], y: at[1] - POSTURES.standing.height * 0.5 + (passenger ? 0.42 * smooth((held.age - 0.25) / 0.6) : 0), z: at[2],
    // (a captive faces the palm that has him; an ally looks out the way the fist points)
    yaw: (drawn.heading ?? 0) + (passenger ? 0 : Math.PI),
    share: smooth(held.age / (passenger ? HELLPING.boardSeconds : HELLPING.drawSeconds)),
  };
}

/** How hard the hand is wringing him, 0..1, `age` seconds after it took him. */
export function squeeze(age) {
  const t = age - 1;
  return t < 0 ? 0 : Math.max(0, Math.sin((t / SQUEEZE_EVERY) * 2 * Math.PI)) ** 0.7;
}

/** The held knight's body: the clip under it and the turns over it (root space, as SpellbladeAnimator's motion.extra). */
export function heldPose(held) {
  const { age } = held;
  if (held.kind === 'passenger') return { clip: 'Idle', time: 0.2, crouch: smooth(age / 0.5) * 0.85, turns: [{ bone: 'spine', axis: [1, 0, 0], angle: -0.45 * smooth(age / 0.5) }] };
  const taken = smooth(age / HELLPING.drawSeconds), wrung = squeeze(age);
  // (he kicks less as it goes on)
  const fight = taken * (1 - 0.55 * clamp01((age - 1) / HELLPING.crushSeconds));
  const kick = Math.sin(age * 9.2), other = Math.sin(age * 9.2 + 2.6);
  return {
    clip: 'Stagger', time: 0.2, crouch: 0,
    turns: [
      { bone: 'thigh.L', axis: [1, 0, 0], angle: fight * (0.35 + 0.5 * kick) }, { bone: 'shin.L', axis: [1, 0, 0], angle: -fight * (0.55 + 0.45 * Math.sin(age * 9.2 - 0.9)) },
      { bone: 'thigh.R', axis: [1, 0, 0], angle: fight * (0.35 + 0.5 * other) }, { bone: 'shin.R', axis: [1, 0, 0], angle: -fight * (0.55 + 0.45 * Math.sin(age * 9.2 + 1.7)) },
      { bone: 'spine', axis: [0, 0, 1], angle: fight * 0.09 * Math.sin(age * 5.1) },
      { bone: 'spine', axis: [1, 0, 0], angle: 0.16 * wrung },
      { bone: 'head', axis: [1, 0, 0], angle: 0.42 * wrung }, { bone: 'head', axis: [0, 0, 1], angle: fight * 0.14 * Math.sin(age * 6.3) },
      { bone: 'upper_arm.L', axis: [0, 0, 1], angle: fight * (0.5 + 0.25 * other) + 0.35 * wrung },
    ],
  };
}
