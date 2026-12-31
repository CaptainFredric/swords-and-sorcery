// What the Armory shows: the Spellblade's kit, slot by slot. The spell cards come from the shared spell table, so a
// spell added there appears here with its own words. Pure, so the wording can be tested.

import { WEATHERED_BLADE } from '../../shared/src/weatheredBlade.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { GAME, SWORD_TEMPO } from '../../shared/src/combat.mjs';
import { SPELLS, isCast } from '../../shared/src/spells.mjs';
import { SHIELDS, SHIELD_BASH, SHIELD_THROW } from '../../shared/src/shield.mjs';
import { STEEL } from '../../shared/src/steel.mjs';
import { PROWESS_THEFT } from '../../shared/src/prowessTheft.mjs';
import { LIFE_LOOSE } from '../../shared/src/lifeLoose.mjs';
import { CHAMPION } from '../../shared/src/champion.mjs';
import { GREAT_SUNDER } from '../../shared/src/greatSunder.mjs';
import { CANNONIZE } from '../../shared/src/cannonize.mjs';
import { SWORD_THROW } from '../../shared/src/thrownSword.mjs';
import { STEEL_RAM } from '../../shared/src/steelRam.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { ultimateIcon } from '../ui/icons.mjs';
import { normalizePreparedSpells } from '../../shared/src/preparedSpells.mjs';
import { ONE_HIT_BASE_DAMAGE } from '../../shared/src/oneHitInfusions.mjs';
import { ONE_HIT_FIRST_INFUSION_DAMAGE, ONE_HIT_RULES } from '../../shared/src/oneHitOfWondersRules.mjs';

// Sword Techniques use the same authoritative loadout as spells and Ultimates.
export const SWORD_TECHNIQUES = Object.freeze([
  {
    id: 'rigid_riposte',
    name: 'Rigid Riposte',
    icon: 'rigid_riposte',
    line: 'A committed forward sword thrust. From the moment it begins until it is nearly spent, it parries melee attacks from ahead.',
    facts: () => {
      const { damage, lungeDistance, cooldown, shelter } = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte;
      return `${damage.clean} clean / ${damage.grazing} grazing · ${lungeDistance} m thrust · parries blows from ahead for ${shelter.until}s · ${cooldown}s cooldown · aerial use consumes Dash`;
    },
    lore: 'A blade held exactly where the opponent would prefer it not to be.',
    status: 'AVAILABLE',
    disabled: false,
  },
  {
    id: 'whirl_wind',
    name: 'Cutting Corners',
    icon: 'whirl_wind',
    line: 'A full 360° spin with the sword out, cutting knights and siege machines alike. Hold to keep spinning while you have Prowess. Blows that meet the blade are guarded.',
    facts: () => {
      const { damage, revolutionSeconds, extraRevolutionCost, cooldown } = SWORD_TECHNIQUE_CONTRACTS.whirl_wind;
      return `${damage.clean} clean / ${damage.grazing} grazing each turn · ${revolutionSeconds}s a turn · ${extraRevolutionCost} Prowess for each extra turn · ${cooldown}s cooldown`;
    },
    lore: 'More sword, less stopping to discuss it.',
    status: 'AVAILABLE',
    disabled: false,
  },
  {
    id: 'to_the_point',
    name: 'To the Point',
    icon: 'to_the_point',
    line: 'Throw your sword. Tap to throw it where you aim, or hold to throw it harder. It staggers whoever it hits and, up close, interrupts them. Then you have to get it back; until you do, you fight with your fists, and Guard with them: a quarter of a blow still gets through.',
    facts: () => {
      const { damage, cooldown } = SWORD_TECHNIQUE_CONTRACTS.to_the_point;
      return `${damage.grazing} damage, ${damage.clean} fully drawn · interrupts within ${SWORD_THROW.close} m · ${cooldown}s cooldown once you have it back · over an edge: lost for ${SWORD_THROW.lostSec}s, until your next life, or until you defeat someone by hand`;
    },
    lore: 'He would like to hit you, but you are over there.',
    status: 'AVAILABLE',
    disabled: false,
  },
]);

// how each spell reads in the Armory: what it is like, then plainly what it does
const SPELL_WORDS = Object.freeze({
  line_of_conduct: {
    line:'A lightning line whose direct damage diminishes over distance; dangerous conduction persists briefly along the path.',
    facts:(s)=>`${ONE_HIT_RULES.lineOfConduct.nearDamage} close → ${ONE_HIT_RULES.lineOfConduct.farDamage} extreme · ${s.cooldownSec}s cooldown`,
    lore:'A strict line of conduct, drawn where nobody sensible should stand.',
  },
  fireball: {
    line: 'Explodes on impact and burns enemies caught near the blast.',
    facts: (s) => `${s.directDamage} impact · ${s.burn.damage} burn · ${s.cooldownSec}s cooldown`,
    lore: 'The off-hand makes its point with fire. It seldom requests a reply.',
  },
  coreflagration: {
    line: 'A burning stone bursts on impact, then erupts a moment later. Parry the flying core to knock it aside.',
    facts: (s) => `${s.core.initialDamage} first burst · ${s.directDamage} final blast · ${s.burn.damage} burn · ${s.cooldownSec}s cooldown`,
    lore: 'The first burst is a warning only in the technical sense: it also hurts.',
  },
  frostfire: {
    line: 'A fast bolt of cold that slows whoever it hits until they thaw.',
    facts: (s) => `${s.directDamage} impact · heavy chill ${s.chill.seconds}s · ${s.cooldownSec}s cooldown`,
    lore: 'The Spellblade prefers opponents who take time to compose themselves.',
  },
  gale: {
    line: 'Release a cone of wind that carries enemies, bends projectiles, and can launch you when aimed at the ground.',
    facts: (s) => `Up to ${s.cone.damage} close damage · shove to ${s.cone.pressureReach}m · burst / balanced / sustained · ${s.cooldownSec}s cooldown`,
    lore: 'Atmospheric pressure bent to the Spellblade\'s command. Shape the gust on release into a sudden burst, balanced gale, or sustained carry.',
  },
  steel: {
    line: 'Harden your armor. Incoming hits glance off; Dash into a foe to ram them with your hardened plate.',
    facts: (s) => `${STEEL_RAM.damage} ram damage · heavy shove & Balance · ${STEEL.fullSec}s full strength · ${STEEL.fadeSec}s fade · ${s.cooldownSec}s cooldown`,
    lore: 'Hardened plate has made the Spellblade unusually confident about running into people.',
  },
  more_prowess: {
    line: 'Your next strike siphons that much prowess from the struck enemy. If they have earned none yet, it waits for somebody who has.',
    facts: (s) => `takes as much Prowess as the blow does damage · waits ${PROWESS_THEFT.holdsSec}s for its blow · any blow will do · ${s.cooldownSec}s cooldown`,
    lore: 'It is said warmly, and meant literally.',
  },
  let_life_loose: {
    line: 'Carry it, and running out of stamina no longer stops you sprinting: you run on your health instead. Press it, then hit someone, fast: the first blow you land takes their stamina too, and it is yours.',
    facts: (s) => `out of stamina: ${LIFE_LOOSE.healthPerSec} health a second to keep sprinting, down to your last ${LIFE_LOOSE.keeps} · pressed: your next blow takes as much stamina as damage within ${LIFE_LOOSE.thirstSec}s, less after that, none by ${LIFE_LOOSE.slakedSec}s · ${s.cooldownSec}s cooldown`,
    lore: 'The Spellblade was advised to listen to the body. The body has been overruled.',
  },
  endhance: {
    line: 'Carry it, and nobody can take your Prowess; every blow you block earns you more. Press it with a full meter to store it; fill it again, and your ultimate becomes something far greater. Sunder All That Rusts: the sword is planted, which throws back anyone close, then dragged round you and brought down over your head. That slam breaks the ground all around you, which hurts through a guard, and anyone who stays on it too long falls into the Abyss. Every slam after it breaks the ground ahead of you, and one swung in the air cuts the air itself. All-Natural Disaster: every element you carry is shown in turn, then you bring down one Disaster for each, and one more. In between, every limb fights with its own element, until a Disaster burns it out. Spells & Chivalry: the sword is passed over, which throws back anyone close, and behind it stands Paragone, a champion of Stabborn from long ago, in purple and gold. He fights as you do in Spells & Chivalry, for as long as the choir sings.',
    facts: () => `takes two full meters: one stored, one to spend · a greater form of Blister Ballet is still to come · you can be hurt throughout, but not interrupted once it is under way · Sunder: the swing cuts for ${GREAT_SUNDER.turn.from} to ${GREAT_SUNDER.turn.to} · slams interrupt anyone close with their feet on the ground · damage taken on broken ground costs Integrity · the ground gives way after ${GREAT_SUNDER.abyss.holds} seconds under the same enemy, and stepping off wins that time back · a slam in the air: ${GREAT_SUNDER.wake.damage} damage, out to ${GREAT_SUNDER.wake.reach} m · Spells & Chivalry: ${CHAMPION.activeSec.toFixed(1)} seconds, against ${ULTIMATES.chivalry.activeSec}`,
    lore: 'The Spellblade was asked to show their work. Please stand well back.',
  },
  cannonize: {
    line: 'Fire all your Prowess at once, as a cannonball. The more you have, the bigger it is, the harder it hits, the wider it bursts, and the harder it kicks you back. Fire it at the ground and it throws you up. Carry it, and nobody can take your Prowess.',
    facts: (s) => `${CANNONIZE.direct[0]} damage at ${CANNONIZE.least} Prowess, up to ${CANNONIZE.direct[1]} at a full meter · uses all of it, hit or miss · earns none back · lost to a stagger as you gather it, the Prowess is kept · ${s.cooldownSec}s cooldown`,
    lore: 'The Spellblade was told a reputation is not something you can throw around. This was taken as a design problem.',
  },
  // the shields: no spell, but carried in the spell's place (shared/src/shield.mjs)
  heater: {
    line: 'A shield on your sorcery arm. Whatever strikes it does not strike you. Guard raises it in front; Dash bashes with it; the spell key throws it. Keep Jump held as you leap from a Sprint and you land riding it. Broken, it is gone until your next life.',
    facts: () => `${SHIELDS.heater.health} health · ${SHIELD_BASH.damage} bash · ${SHIELD_THROW.damage} throw · gauntlet key Sheathes it in Steel · no attacking while it is raised`,
    lore: 'The Spellblade has discovered an object that can be hit on their behalf.',
  },
  pavise: {
    line: 'A shield the size of a door, carried on your back. Guard brings it round to cover nearly all of you. The spell key sets it down as cover for anyone, and takes it up again. It is also a wheel chock: set down in the path of a siege machine, it stops the machine dead and fouls its wheels until the shield breaks. Too heavy to Sprint with.',
    facts: () => `${SHIELDS.pavise.health} health · STOPS SIEGE MACHINES when set down · covers allies · gauntlet key Sheathes it in Steel · no Sprint`,
    lore: 'Despite being shown the door many times, it had never occurred to the Spellblade to just take it.',
  },
});

// and each ultimate (player-facing category: MASTERSTROKE)
const ULTIMATE_WORDS = Object.freeze({
  one_hit_of_wonders: {
    // (main's words and its figures-from-the-rules form, with the fifth infusion and what each element now does)
    line: 'A committed sword slam that fractures the ground. Earn Fire, Frost, Gale and Lightning infusions through separate spell encounters, and Steel by wearing Sheathe in Steel through unbroken.',
    facts: () => `${ONE_HIT_BASE_DAMAGE} PHYSICAL · +${ONE_HIT_FIRST_INFUSION_DAMAGE.fire} FIRE · +${ONE_HIT_FIRST_INFUSION_DAMAGE.frost} FROST · +${ONE_HIT_FIRST_INFUSION_DAMAGE.gale} GALE · +${ONE_HIT_FIRST_INFUSION_DAMAGE.lightning} LIGHTNING · +${ONE_HIT_FIRST_INFUSION_DAMAGE.steel} STEEL · FIRE: WIDER BLAST · FROST: SLOW · GALE: SHOVE · LIGHTNING: SHOCK · STEEL: INTERRUPT · FULL FIRE: BURNING GROUND · FULL FROST: FREEZE · FULL GALE: GROUND/AIR WAVE · FULL LIGHTNING: BLINK (3D WITH GALE) · FULL STEEL: 1 HP GUARD · STEEL WITH FULL LIGHTNING: RAMS WHOEVER YOU BLINK THROUGH · STEEL IN THE WAVE: KNOCKS BACK · ALL FIVE: YOUR NEXT ${WEATHERED_BLADE.order.length} CUTS EACH CARRY ONE`,
    lore: 'Simple Sunder evidently did not account for the elements. The oversight has been corrected at considerable expense to the surrounding ground.',
  },
  sunder: {
    line: 'Every sword strike becomes a crushing downward blow. Hits interrupt actions, split the ground, and hammer through Guard. Plunge onto the ground, or throw your sword into it with To the Point, and it splits all the way round.',
    facts: (u) => `${GAME.swordElevated} sword damage · double Guard impact · ${u.activeSec}s duration`,
    lore: 'Every strike is a verdict delivered from above. Guard takes the weight of two blows; hardened Steel is less impressed.',
  },
  chivalry: {
    line: 'Guard rises as Chivalry begins. For 10 seconds, Sprint, attack, Guard, Dash and cast together. Your sword gains its own three strikes: a long stab that your Prowess carries on past the steel and through everyone in line, a wide slash that cuts everyone before you and casts the spell in hand off the blade, and a leaping spin that strikes everyone around you. Attacks from the front are parried automatically, and from every side during the spin; each costs Guard stamina. Draw from three prepared spells; every swing readies the one in hand again. The spell you finish with stays equipped for the match.',
    facts: (u) => `${u.activeSec}s · stab, elemental slash, spin · 3 prepared spells · the slash casts your spell for free · every swing readies it again · no parry reel`,
    lore: 'The Spellblade sees no reason to choose between swordplay, sorcery and self-preservation. The schedule is someone else’s concern.',
  },
  vortex: {
    line: 'Spin through enemies with your blade, moving faster and falling slowly. The spell in hand decides the dance, or keep to fire with any spell. Fire burns. Frostfire makes it ice: a little less damage, and whoever it strikes is slowed. Gale makes it wind: a wide storm that follows you, draws enemies toward your blade, wears them down, Blusters them more the longer they stay, and drags at their shots. Hold Attack for stronger fire or ice, and Guard for faster cuts. In wind, Guard winds the storm in tight and throws shots back; let go, and it bursts outward. Guard and Jump carry you up for as long as it lasts, and Attack lets it all go as one tornado. The tornado picks enemies up, guard or no guard, grows as it travels and bursts at the end. It gathers strength over your first two seconds, then fades as the ultimate runs out; from the air, it is taller.',
    facts: (u) => `${u.contact.damage} contact damage · fire with any spell, ice with Frostfire, wind with Gale · Guard unavailable · ${u.activeSec}s duration`,
    lore: 'The sword goes round, everything else goes outward, and the Spellblade remains certain this counts as a plan.',
  },
});

/** The Blister Ballet's three dances, and the spell each is danced with (fire goes with any; choosing another takes up its spell). */
export const BALLET_DANCES = Object.freeze([
  Object.freeze({ element: 'fire', spell: 'fireball', icon: 'vortex', label: 'Fire', word: 'Burns whoever it strikes' }),
  Object.freeze({ element: 'frost', spell: 'frostfire', icon: 'vortex_frost', label: 'Frost', word: 'Each hit leaves them colder' }),
  Object.freeze({ element: 'gale', spell: 'gale', icon: 'vortex_gale', label: 'Gale', word: 'A storm, and a tornado' }),
]);

// Quick equipment summaries are deliberately separate from the complete rules.
export const ARMORY_SUMMARIES = Object.freeze({
  rigid_riposte:'Thrust through an incoming attack; parry on the way in.',
  to_the_point:'Throw your sword. Then fetch it. Until then: fists.',
  whirl_wind:'Cut all around you. The blade guards as it turns. Hold to spend Prowess.',
  fireball:'Hurl an explosive fireball that leaves foes burning.',
  coreflagration:'Throw a fiery core that bursts twice. Parry it aside.',
  frostfire:'Fire a cold bolt that slows foes until they thaw.',
  gale:'Shove foes, bend projectiles, or launch yourself with wind.',
  steel:'Harden your armor and turn your Dash into a battering ram.',
  line_of_conduct:'Strike with lightning; leave a conductive line in its wake.',
  more_prowess:'Your next strike siphons that much prowess from the struck enemy.',
  let_life_loose:'Sprint on health when winded. Press, then hit fast to take their stamina.',
  endhance:'Your Prowess cannot be taken. Store one full meter: the next is far greater.',
  cannonize:'Fire all your Prowess as one cannonball. More Prowess, more cannonball.',
  heater:'Raise it, bash with it, ride it, throw it. Then fetch it. Until then: fists.',
  pavise:'Carry a wall. Set it down for cover, or under a siege machine to stop it dead.',
  sunder:'Turn sword strikes into earth-shattering slams that break through Guard.',
  vortex:'Become a whirling storm of steel. Dance it in fire, frost or gale.',
  chivalry:'Combine swordplay and sorcery without restraint. Wield three spells.',
  one_hit_of_wonders:'Gather the elements through combat. Bring them crashing down together.',
});

export function armoryView(equipped, ultimate = 'sunder', technique = 'rigid_riposte', ballet = 'spell') {
  return {
    blade: {
      name: 'Decideyard longsword',
      facts: `Tap: quick cuts, up to ${SWORD_TEMPO.damage} · Hold: full cuts, up to ${GAME.swordDamage} · guard and parry`,
    },
    techniques: SWORD_TECHNIQUES.map((tech) => ({
      id: tech.id,
      name: tech.name.toUpperCase(),
      icon: tech.icon,
      line: tech.line,
      facts: tech.facts(GAME),
      lore: tech.lore,
      status: tech.status,
      disabled: tech.disabled,
      equipped: tech.id === technique,
    })),
    spells: Object.values(SPELLS).map((spell) => {
      const words = SPELL_WORDS[spell.id] ?? { line: '', facts: () => `${spell.cooldownSec} s`, lore: '' };
      return {
        id: spell.id,
        name: spell.label.toUpperCase(),
        icon: spell.id,
        line: words.line,
        facts: words.facts(spell),
        lore: words.lore ?? '',
        equipped: spell.id === equipped,
      };
    }),
    ultimates: Object.values(ULTIMATES).map((u) => {
      const words = ULTIMATE_WORDS[u.id] ?? { line: '', facts: () => `${u.activeSec} s`, lore: '' };
      return {
        id: u.id,
        name: u.label.toUpperCase(),
        icon: ultimateIcon(u.id, equipped, ballet),
        line: words.line,
        facts: words.facts(u),
        lore: words.lore ?? '',
        equipped: u.id === ultimate,
      };
    }),
  };
}

/**
 * Chivalry's three prepared spells as the Armory shows them: a slot for each key (1, 2, 3), its spell's icon and name;
 * the starting spell's slot is fixed (★), any other is changed one way or the other (`previous`, `next`) among the
 * spells that are not already in another slot.
 */
/**
 * Every spell Spells & Chivalry can carry, for the row under its card: { id, name, key (1 to 3 while it is carried, else
 * null), starting }. One tap carries a spell (preparedSwap says whose place it takes).
 */
export function preparedChoices(starting, ids) {
  const prepared = normalizePreparedSpells(starting, ids);
  return Object.keys(SPELLS).filter(isCast).map((id) => ({
    id, name: SPELLS[id].label, key: prepared.includes(id) ? prepared.indexOf(id) + 1 : null, starting: id === starting,
  }));
}

/** The slot a newly chosen spell goes into: never the starting spell's, and not the one chosen just before (`last`). */
export function preparedSwap(starting, ids, last = null) {
  const open = normalizePreparedSpells(starting, ids).map((id, slot) => ({ id, slot })).filter(({ id }) => id !== starting);
  return (open.find(({ id }) => id !== last) ?? open[0]).slot;
}

export function preparedArmoryView(starting, ids) {
  const prepared = normalizePreparedSpells(starting, ids);
  return prepared.map((id, slot) => {
    const others = prepared.filter((_, i) => i !== slot);
    const choices = Object.keys(SPELLS).filter((spell) => isCast(spell) && (spell === id || !others.includes(spell)));
    const at = choices.indexOf(id);
    const fixed = id === starting || choices.length < 2;
    return {
      slot, key: slot + 1, id, name: SPELLS[id].label.toUpperCase(), icon: id, starting: id === starting,
      previous: fixed ? null : choices[(at - 1 + choices.length) % choices.length],
      next: fixed ? null : choices[(at + 1) % choices.length],
    };
  });
}
