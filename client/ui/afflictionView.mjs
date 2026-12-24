// Afflictions on the local Spellblade. A pure projection of authoritative
// snapshot state: no client-owned timers, predicted statuses, or fictitious
// weakening of conditions which actually end at full strength.
import { SPELLS, chillScale } from '../../shared/src/spells.mjs';
import { shakenSprintFactor, oneHitBacklashRemaining } from '../../shared/src/oneHitInfusions.mjs';
import { lackingIntegrity } from '../../shared/src/rust.mjs';
import { blusterSeverity, ONE_HIT_BLUSTER, ONE_HIT_CONDUCT, ONE_HIT_FIELD } from '../../shared/src/oneHitStatus.mjs';

const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

export const AFFLICTIONS = Object.freeze({
  inDisgrace: Object.freeze({
    name: 'In Disgrace', icon: 'afflictionInDisgrace', steady: true,
    description: 'What glory you have attained shall go up in flames. For every wound you suffer within the flames, you lose Prowess rather than gain it.',
  }),
  inDenial: Object.freeze({
    name: 'In Denial', icon: 'afflictionInDenial', steady: true,
    description: 'You have been slain. This may be disputed for as long as you remain within the flames of one who has transcended the whims of war.',
  }),
  // Medescision: a harpoon left in, aggravated by heavy exertion and tighter rope tension
  leftUnspeared: Object.freeze({
    name: 'Left Unspeared', icon: 'afflictionLeftUnspeared', steady: true,
    description: 'A harpoon remains embedded within you. Strenuous movements aggravate the wound, particularly while the tether is taut.',
  }),
  frozen: Object.freeze({
    name: 'Frozen', icon: 'afflictionFrozen', steady: true,
    description: 'You are held in place. What you had begun shall resume when the ice breaks, but until then, you can neither move nor begin another action.',
  }),
  staggered: Object.freeze({
    name: 'Staggered', icon: 'afflictionStaggered', steady: true,
    description: 'You have been thrown off balance. Until you regain your composure, you cannot attack, Guard, cast spells or Dash.',
  }),
  conduct: Object.freeze({
    name: 'Shocking Conduct', icon: 'afflictionConduct', steady: false,
    description: 'Your next sword or gauntlet strike shall be conducted against you instead. The charge dissipates with time.',
  }),
  blustered: Object.freeze({
    name: 'Blustered', icon: 'afflictionBlustered', steady: false,
    description: 'You may look around freely, but your body turns more slowly to follow your gaze. This effect gradually wears off.',
  }),
  shaken: Object.freeze({
    name: 'Shaken', icon: 'afflictionShaken', steady: false,
    description: 'Your footing has betrayed you. You cannot sprint at your usual pace, and lingering within the field of All-Natural Disaster prolongs your recovery.',
  }),
  burning: Object.freeze({
    name: 'Burning', icon: 'afflictionBurning', steady: true,
    description: 'You continue to suffer damage until the flames have had their fill.',
  }),
  chilled: Object.freeze({
    name: 'Chilled', icon: 'afflictionChilled', steady: false,
    description: 'The cold impedes your movement. Your usual swiftness returns as you thaw.',
  }),
  frostbound: Object.freeze({
    name: 'Frostbound', icon: 'afflictionFrostbound', steady: true,
    description: 'The frost of All-Natural Disaster impedes your movement. So long as you linger upon its frozen ground, the cold may yet retain its hold on you.',
  }),
  tornGround: Object.freeze({
    name: 'Torn Ground', icon: 'afflictionTornGround', steady: true,
    description: 'The ground beneath you has been torn asunder. You cannot sprint until you find firmer footing.',
  }),
  rupture: Object.freeze({
    name: 'On Ruptured Ground', icon: 'afflictionRupture', steady: false,
    description: 'Every wound you suffer here also diminishes your Guard Stamina. The ruptured ground affords you little respite, delaying your recovery from Shaken.',
  }),
  lackingIntegrity: Object.freeze({
    name: 'Lacking Integrity', icon: 'afflictionLackingIntegrity', lasting: true, steady: false,
    description: 'Your quality of life has certainly degraded. You are lacking integrity in all fields of knighthood: Health, Guard, balance and skill. Should it worsen, something may well fall off. A new life restores it.',
  }),
  // and the two he may be glad of: Medescision's bed, and its harpoon with an ally on the end of it
  underTreatment: Object.freeze({
    name: 'Over Treatment', icon: 'afflictionUnderTreatment', steady: true,
    description: 'You lie down in bed. This heals you. When the supplies stuffing the bed run out, the bed becomes less comfortable. Uncomfortable beds no longer heal. Taking damage is also Uncomfortable.',
  }),
  medicine: Object.freeze({
    name: 'Harpoon-ful of Comfort', icon: 'afflictionMedicine', steady: true,
    description: 'You have been stabbed... but in a good way. After the initial discomfort, you start feeling better because the harpoon has good im-bedding material, healing you. If it picked up anything along the way, you get that too.',
  }),
});

const push = (output, id, strength) => {
  if (strength > 0.005) output.push({ id, strength: clamp(strength), ...AFFLICTIONS[id] });
};

/** Snapshot status, in a stable danger-first order. Strength is current
 * effectiveness, NOT a countdown: fixed-strength statuses stay full until
 * they actually end. Display no remaining seconds, timers, or percentages. */
export function afflictionView(player, nowSec) {
  if (!player?.alive || !Number.isFinite(nowSec)) return [];
  const effects = [];
  // Exposure is replicated from combat itself. Both can coexist where
  // opposing Valkyrie fields overlap, and neither weakens with fire age.
  const valkyrie = player.valkyrieFlames;
  if (nowSec < (valkyrie?.hostileUntil ?? -Infinity)) push(effects, 'inDisgrace', 1);
  if (nowSec < (valkyrie?.alliedUntil ?? -Infinity)) push(effects, 'inDenial', 1);
  if (player.leftUnspeared) push(effects, 'leftUnspeared', 1);
  if ((player.oneHitFrozenUntil ?? -Infinity) > nowSec) push(effects, 'frozen', 1);
  if ((player.staggerUntil ?? -Infinity) > nowSec) push(effects, 'staggered', 1);
  const conduct = player.electricalBacklash;
  if (conduct) {
    const potential = oneHitBacklashRemaining(conduct, nowSec);
    push(effects, 'conduct', potential / ONE_HIT_CONDUCT.potential);
  }
  const bluster = blusterSeverity(player.blustered, nowSec);
  if (bluster > ONE_HIT_BLUSTER.free) push(effects, 'blustered', bluster);
  if (player.shaken) push(effects, 'shaken', 1 - shakenSprintFactor(player.shaken, nowSec));
  if ((player.burningUntil ?? -Infinity) > nowSec) push(effects, 'burning', 1);
  if (player.chill && nowSec < player.chill.until) {
    const current = 1 - chillScale(player.chill, nowSec);
    // Compare against the spell's strongest chill, not the exposure's own
    // initial depth; a glancing, mild chill must not look fully potent.
    push(effects, 'chilled', current / Math.max(0.001, SPELLS.frostfire.chill.slow));
  }
  const frost = player.oneHitFrostSlow;
  if (frost && nowSec < frost.until) {
    // This slow really holds at a fixed depth until it ends or is refreshed.
    push(effects, 'frostbound', (frost.depth ?? ONE_HIT_FIELD.frostDepth) / ONE_HIT_FIELD.frostDepth);
  }
  if (player.tornGround) push(effects, 'tornGround', 1);
  const field = player.oneHitField;
  if (field && field.ownerId !== player.id) push(effects, 'rupture', field.strength);
  push(effects, 'lackingIntegrity', lackingIntegrity(player));
  // (last: nothing to be done about them)
  if (player.medescisionPatientOf) push(effects, 'underTreatment', 1);
  if (player.medescisionInfusion) push(effects, 'medicine', 1);
  return effects;
}
