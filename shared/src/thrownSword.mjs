// The sword, thrown (the Technique To the Point) and gone from the hand until its knight has it back.
//
// A tap throws it at the crosshair; held, he draws it back first, and it goes harder, faster and flatter. It is one
// sword: until he has it again Attack is his fists, his Guard is two bracers (they tire half as fast again, and a
// share of the blow comes through them), and the
// Technique cannot be used. There are five ways to have it back:
//   - walk to it, where it lies or stands;
//   - it lodged in somebody: hit him with a fist and take it (or wait: he shakes it loose, or falls);
//   - defeat somebody with his own hands (or shield): that sword is earned, and he will have it;
//   - an Ultimate that needs a blade calls it to his hand;
//   - leave it lying long enough and it comes by itself. One over an edge is lost for much longer.
// A new life has a new sword. In Spells & Chivalry it goes through everyone in its way and comes home on its own.
// Pure: the server rules with it, the client foresees and draws with it. Tuning.

export const SWORD_THROW = Object.freeze({
  startup: 0.16,       // the arm back, before even a tap lets go
  drawSec: 0.7,        // held this long, it is a full throw
  recovery: 0.3,
  speed: Object.freeze([27, 40]),
  gravity: Object.freeze([7, 3.5]),
  damage: Object.freeze([22, 30]),
  stagger: Object.freeze([1.3, 2]),   // (of a sword blow's)
  guardStamina: Object.freeze([20, 32]),
  shove: 3.4, lift: 0.6,
  radius: 0.14,
  close: 5.5,          // metres: from this near, it breaks off whatever they were doing
  lodgeSec: 6,         // in somebody this long, and he has shaken it loose
  pickup: Object.freeze({ across: 1.35, up: 1.8 }),
  highest: 1.7,        // standing higher than this over the ground, it works loose and drops
  loosenSec: 0.8,
  recallSec: 20,       // lying this long, it comes back by itself
  lostSec: 40,         // over an edge
  practiceLostSec: 4,
  home: 30, homeSec: 3, catch: 1.1,
  bracers: 1.5,        // what a guard with no blade in it costs, times a sword's
  bruise: 0.25,        // and how much of a blow it stops still reaches him (never his last health; a parry lets none)
  chivalry: Object.freeze({ range: 26, hits: 5 }),
  // thrown while Sunder All That Rusts is on him: it tears the ground open all round where it lands, stands in the middle
  // of that a moment, and comes back; so soon it may be thrown again. over: this high in a wall, the ground still splits
  sunder: Object.freeze({ standsSec: 0.7, again: 1.6, stagger: 2, over: 2.4 }),
});

// what he does with his own hands: a foe who falls to one of these leaves a sword that has been earned
export const EARNING_BLOWS = Object.freeze(['gauntlet', 'shield_bash', 'shield_throw', 'shield_slide']);

const mix = (a, b, t) => a + (b - a) * t;

/** Whether the sword is in its knight's hand. */
export const swordInHand = (player) => !player?.looseSword;

/** How far drawn back a throw is `heldFor` seconds after the press, 0..1. */
export const throwDraw = (heldFor) => Math.max(0, Math.min(1, (heldFor - SWORD_THROW.startup) / (SWORD_THROW.drawSec - SWORD_THROW.startup)));

/** The throw that far drawn: { speed, gravity, damage, stagger, guardStamina }. */
export function throwForce(draw) {
  const t = Math.max(0, Math.min(1, draw)), of = (pair) => mix(pair[0], pair[1], t);
  return { speed: of(SWORD_THROW.speed), gravity: of(SWORD_THROW.gravity), damage: Math.round(of(SWORD_THROW.damage)), stagger: of(SWORD_THROW.stagger), guardStamina: of(SWORD_THROW.guardStamina) };
}

/** Which way it leaves the hand so that it comes down where he looks, `far` metres off, and not under it. */
export function throwWay(way, far, force) {
  const time = far / force.speed, up = 0.5 * force.gravity * time;
  const v = { x: way.x * force.speed, y: way.y * force.speed + up, z: way.z * force.speed };
  const n = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / n, y: v.y / n, z: v.z / n };
}

/**
 * The hands of the three blows with the sword gone: left, right, left; with a shield on the left arm, right, the
 * shield itself, right. Only the shield is his (its sword still in hand) it is the left alone.
 */
export function fistHand(step, { swordAway = false, shieldHeld = false } = {}) {
  if (!swordAway) return 'L';
  const n = ((step % 3) + 3) % 3;
  if (shieldHeld) return n === 1 ? 'shield' : 'R';
  return n === 1 ? 'R' : 'L';
}

/** What the HUD says of a sword out of the hand: { word, metres } or null. */
export function swordAwayView(player, now) {
  const sword = player?.looseSword;
  if (!sword) return null;
  if (sword.state === 'lost') return { word: 'LOST', metres: null, seconds: Math.max(0, Math.ceil((sword.backAt ?? now) - now)) };
  const at = sword.body?.position, from = player.position;
  const metres = at && from ? Math.round(Math.hypot(at.x - from.x, at.z - from.z)) : null;
  return { word: sword.body?.mode === 'lodged' ? 'IN A FOE' : sword.body?.mode === 'homeward' ? 'RETURNING' : 'FETCH IT', metres, seconds: null };
}
