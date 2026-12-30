// Every line the kill feed can print, declared once. The feed itself (killFeedText.mjs) and the Book of the Dead in
// the Credits (client/ui/bookOfTheDead.mjs) both read this file, so a line added here is in the game and in the book.
//
// TO ADD A LINE to a cause that already has some, add ['itsId', '{k} did something to {v}'] to that rule. That is all.
//   {k} the killer, {v} the fallen, {o} Medescision's operator; {k's}, {v's}, {o's}: theirs.
//   {n} how many opponents had hurt them, in words.
//   Collective lines: {and} 'Perry, Basil, and Bram'; {list} 'Perry, Basil, Bram'; {first} and {rest} of them.
//   { often: 3, oftenWhen: 'noRespawn' } three times as likely when that holds, and as likely as any other otherwise.
//   { if: 'steeled' } only when that condition holds (CONDITIONS, below); { often: 3 } three times as likely.
//   '@sword.slew' says a line declared elsewhere: it keeps one id, and the book shows it once, with every cause.
// TO ADD A CAUSE, add a rule. They are tried in order and the first that matches and has something to say is used.
//
//   rule(id, {
//     sources, context, mode, credited, test   what has to be true of the death
//     example                                  facts a sample of it carries (the book's colouring, and the tests)
//     shelf, when                              where it stands in the book, and what causes it, in plain words
//     kind                                     the older colour family the HUD's callers know
//     blanks: { before, after }                slots that say nothing and let the next rule speak
//   }, lines)
//
// The ASIDES are separate. Each has its own odds and its own roll, taken before the overkill and losing-streak jokes,
// so adding one never changes how often those appear relative to each other.

import { diedByCircumstance } from './slippedAway.mjs';

/** What a line may require, the same test for the feed and the book. `says` is what the book tells the reader. */
export const CONDITIONS = Object.freeze({
  overkill: { test: (e) => Boolean(e.extremeOverkill), says: 'The last blow did at least a full knight’s health more than it needed to.', facts: { extremeOverkill: true } },
  twice: { test: (e) => e.sameKillerDeaths >= 2, says: 'At least two falls in a row to the same knight.', facts: { sameKillerDeaths: 2 } },
  thrice: { test: (e) => e.sameKillerDeaths >= 3, says: 'At least three falls in a row to the same knight.', facts: { sameKillerDeaths: 3 } },
  fourth: { test: (e) => e.sameKillerDeaths >= 4, says: 'At least four falls in a row to the same knight.', facts: { sameKillerDeaths: 4 } },
  fifth: { test: (e) => e.sameKillerDeaths >= 5, says: 'At least five falls in a row to the same knight.', facts: { sameKillerDeaths: 5 } },
  yourTeam: { test: (e) => e.sameKillerDeaths >= 3 && Boolean(e.sameTeamAsViewer), says: 'At least three falls in a row to the same knight, and the fallen is on your team.', facts: { sameKillerDeaths: 3, sameTeamAsViewer: true } },
  couldGuard: { test: (e) => Boolean(e.guardWouldSave), says: 'They faced the blow with enough Guard left to stop it.', facts: { guardWouldSave: true } },
  steeled: { test: (e) => Boolean(e.steeled), says: 'They were Sheathed in Steel at the time.', facts: { steeled: true } },
  pelted: { test: (e) => Boolean(e.pelted), says: 'At least three bolts of one volley struck them.', facts: { pelted: true } },
  whirled: { test: (e) => Boolean(e.whirled), says: 'At least two turns of the same Cutting Corners caught them.', facts: { whirled: true } },
  notASquire: { test: (e, c) => !/^squire\b/i.test(c.victim), says: 'Never said of an actual Squire.' },
  noRespawn: { test: (e, c) => ['EDGE_OF_VICTORY', 'SIEGE_BLADES'].includes(c.mode), says: 'Only in Edge of Victory, where nobody respawns, and Siege Blades, where nobody does until the next round.', mode: 'EDGE_OF_VICTORY' },
  circleLately: { test: (e, c) => Boolean(c.recentCircle), says: 'More likely shortly after the feed said they could not stand in a circle.', context: { recentCircle: true } },
  // (what the client itself has seen of the match: context, from GameRuntime)
  doorLately: { test: (e, c) => Boolean(c.recentDoor) && e.source !== 'so-fist-flick', says: 'Within a minute of the feed saying they were shown the door, and not by another flick.', context: { recentDoor: true } },
  onARun: { test: (e, c) => c.victimRun >= 3, says: 'They had felled at least three knights since their own last fall.', context: { victimRun: 3 } },
  fellowConductor: { test: (e, c) => c.victimSpell === 'line_of_conduct', says: 'The fallen carries Line of Conduct too.', context: { victimSpell: 'line_of_conduct' } },
  flagged: { test: (e, c) => Boolean(c.whiteFlag), says: 'Their body is about to get up and wave a white flag.', context: { whiteFlag: true } },
  nobodyRemembered: { test: (e, c) => Boolean(c.mayRemember), says: 'One knight a match. The line stays longer than the others, and comes back each time they fall.', context: { mayRemember: true } },
  slippedAway: { test: (e, c) => Boolean(c.slippedAway) && diedByCircumstance(e), says: 'You fought them within the last minute, had not seen them for five seconds or more, and it was circumstance or something lingering that finished them.', context: { slippedAway: true }, facts: { source: 'burn' } },
  againstOdds: { test: (e, c) => Boolean(c.against) && (c.against.felled >= 2 || c.against.hurt || c.against.outnumbered), says: 'The victor had felled at least two knights since his own last fall, or was badly hurt, or had more than one opponent beside him and nobody to help.', context: { against: { felled: 2 } } },
  crowd: { test: (e) => e.damageContributors?.length >= 3, says: 'At least three opponents hurt them within six seconds.', facts: { damageContributors: ['a', 'b', 'c'] } },
  notTheirPatient: { test: (e) => !e.medescision?.facts?.includes('harmed'), says: 'Never said of an ally.' },
  // Medescision: proven by the simulation (shared/sim/medescisionDeath.mjs) and sent with the death
  ...Object.fromEntries(Object.entries({
    harmed: 'Their own team’s carriage did it, by dragging them or swinging them into something.',
    heeled: 'The harpoon was still in them.',
    botched: 'Their treatment had been interrupted, or ended early through no choice of theirs.',
    dismissed: 'They left the cradle, or declined the harpoon, badly hurt, and died of it within seconds.',
    uncured: 'An operator was at the controls, and the enemy finished the patient first.',
    flung: 'They died before landing.',
    boarded: 'They had climbed into the cradle themselves.',
    cutLine: 'They cut or tore the rope themselves, and it killed them within seconds.',
    struck: 'They had hit the carriage within the last ten seconds.',
    frosted: 'The harpoon was loaded with Frost, and struck within the last five seconds.',
    shotIndirect: 'Within five seconds of the shot. The harpoon’s own wound does not count.',
  }).map(([fact, says]) => [`med_${fact}`, { test: (e) => Boolean(e.medescision?.facts?.includes(fact)), says, facts: { medescision: { operatorId: 'o', facts: [fact] } } }])),
});

/** The book's shelves, in order. Each holds groups; Siege Machinery's are the machines. `icon`: icons.mjs. */
export const SHELVES = Object.freeze([
  { id: 'sword', title: 'Death by the Sword', icon: 'attack', groups: [['blade', 'The Sword'], ['remarks', 'Rare Remarks'], ['gauntlet', 'The Gauntlet'], ['shield', 'The Shield'], ['sunder', 'Sunder All That Rusts'], ['chivalry', 'Spells & Chivalry']] },
  { id: 'elements', title: 'Death by the Elements', icon: 'fireball', groups: [['fire', 'Fire'], ['frost', 'Frost'], ['gale', 'Gale'], ['steel', 'Steel'], ['lightning', 'Lightning'], ['vortex', 'Blister Ballet']] },
  { id: 'disasters', title: 'All-Natural Disasters', icon: 'one_hit_of_wonders', groups: [['natural', 'Natural Causes'], ['disaster', 'All-Natural Disaster']] },
  { id: 'siege', title: 'Death by Siege Machinery', icon: 'siegeSkill', nested: true, groups: [['fist', 'SO-FIST-ICATION', 'ram'], ['bibye', 'BI-BYE-LLISTA', 'heavyBolt'], ['flight', 'FIGHT-AND-FLIGHT', 'flightDash'], ['medescision', 'MEDESCISION', 'medHarpoon'], ['dragoon', 'DRAG-OON', 'desolationSpray']] },
  { id: 'misadventure', title: 'Death by Misadventure', icon: 'lower', groups: [['abyss', 'The Abyss'], ['self', 'Entirely Their Own Doing']] },
  { id: 'remarkable', title: 'Remarkable Circumstances', icon: 'afflictionInDisgrace', groups: [['overkill', 'Excessive Damage'], ['repeat', 'Repeated Defeats'], ['streak', 'Ended Streaks'], ['judgement', 'Poor Judgement'], ['group', 'Group Deaths']] },
].map((shelf) => Object.freeze({ ...shelf, groups: Object.freeze(shelf.groups.map(([id, title, icon = null]) => Object.freeze({ id, title, icon }))) })));

const ELEMENTS = ['fire', 'frost', 'gale', 'lightning', 'steel'];
const isDisaster = (e) => e.source === 'one_hit_of_wonders' || String(e.source ?? '').startsWith('one_hit_') || (e.source === 'rupture' && Boolean(e.infusionTiers));
const infusionCount = (e) => (!isDisaster(e) || !e.infusionTiers || typeof e.infusionTiers !== 'object' ? 0
  : ELEMENTS.filter((el) => Number(e.infusionTiers[el]) >= 1).length);
/** How many different elements hurt them in their last moments. */
export const convergence = (e) => (Array.isArray(e?.elementalCauses) ? new Set(e.elementalCauses.filter((el) => ELEMENTS.includes(el))).size : 0);

const rule = (id, spec, lines = []) => Object.freeze({
  id, kind: 'sword', ...spec,
  lines: Object.freeze(lines.map((line) => (typeof line === 'string' ? Object.freeze({ ref: line.slice(1) })
    : Object.freeze({ id: `${id}.${line[0]}`, text: line[1], ...(line[2] ?? {}) })))),
});

// What a sword and the ordinary spells do becomes a show of mastery while Spells & Chivalry is active. Machines and
// other ultimates keep their own identity.
const HAND_WEAPONS = ['sword', 'sword_throw', 'plunge', 'ram', 'gauntlet', 'shield_bash', 'shield_throw', 'shield_slide', 'fireball', 'burn', 'frostfire', 'gale', 'coreflagration', 'cannonize', 'line_of_conduct'];

/** Lines with their own odds, tried before the overkill and losing-streak jokes. `needs`: a condition; `odds`: 0..1. */
export const ASIDES = Object.freeze([
  rule('dragoon.conspiracyFire', { odds: 1 / 24, sources: ['dragoon-leap-ignition', 'dragoon-leap-slam', 'dragoon-flight-like-hell', 'dragoon-rite-exhaust', 'dragoon-rite-of-ascension'], kind: 'fire', shelf: 'siege/dragoon', when: 'Killed by DRAG-OON’s aerial flames or ascent.' }, [['line', "{v} died so {k's} flying tank conspiracy could live."]]),
  rule('dragoon.conspiracyLanding', { odds: 1 / 24, sources: ['dragoon-landing-slam', 'dragoon-landing-crush'], kind: 'siege', shelf: 'siege/dragoon', when: 'Killed by DRAG-OON’s landing.' }, ['@dragoon.conspiracyFire.line']),
  rule('vortex.excessive', { odds: 1 / 256, sources: ['vortexFire', 'ember', 'vortexBlaze'], kind: 'fire', shelf: 'elements/vortex', when: 'Exceptionally rare death by fire thrown off Blister Ballet.' },
    [['line', "{k's} blisteringly blazing balls blasted from the blade brutally bashed, battered, bludgeoned, blistered, baked, broiled, barbecued, blackened, blemished, bruised, burned, befuddled, bewildered, bamboozled, belittled, berated, bothered, bored and overall just beat {v} bare beyond belief. Grade: B."]]),
  // --- Medescision. Each belongs to a circumstance the simulation has proven
  rule('med.iatrogenics', { needs: 'med_harmed', odds: 0.45, sources: ['medescision-drag', 'medescision-slam', 'medescision-harpoon'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed by the rescue itself.' },
    [['line', '{v} doesn\'t know about iatrogenics.']]),
  rule('med.heeled', { needs: 'med_heeled', odds: 0.35, sources: ['medescision-drag', 'medescision-slam', 'medescision-collision', 'medescision-exertion', 'abyss'], kind: 'siege', shelf: 'siege/medescision', when: 'Dragged, hauled in or swung to their death on the end of the harpoon.' },
    [['line', '{v} has heeled.']]),
  rule('med.incorrectly', { needs: 'med_botched', odds: 0.35, sources: ['sword', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed while a treatment was going wrong, or moments after it had.' },
    [['line', '{v} healed incorrectly.']]),
  rule('med.dismissed', { needs: 'med_dismissed', odds: 0.45, sources: ['sword', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Walking out on a treatment that would have saved them.' },
    [['line', '{v} requested to dismiss treatment early.']]),
  rule('med.uncured', { needs: 'med_uncured', odds: 0.4, sources: ['sword', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed in the cradle, or on an ally’s rope on the way to it.' },
    [['line', 'You forgot to cure {v}, {o}.']]),
  rule('med.fling', { needs: 'med_flung', odds: 0.25, sources: ['abyss', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Thrown by Discharge, or let go of at speed.' },
    [['line', 'That was quite the fling, {v}.']]),
  rule('med.unleash', { needs: 'med_flung', odds: 0.25, sources: ['abyss', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Thrown by Discharge, or let go of at speed.' },
    [['line', 'Unleash, {v}!']]),
  rule('med.boarded', { needs: 'med_boarded', odds: 0.35, sources: ['sword', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed in Medescision’s cradle, or as the carriage was wrecked.' },
    [['line', '{v} knew what he was getting into.']]),
  rule('med.cutLine', { needs: 'med_cutLine', odds: 0.5, sources: ['medescision-ripout', 'abyss', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Getting off Medescision’s line the hard way.' },
    [['line', '{v} deserves it, he cut the line.']]),
  rule('med.shot', { needs: 'med_shotIndirect', odds: 0.35, sources: ['abyss', 'burn'], kind: 'siege', shelf: 'siege/medescision', when: 'Harpooned, then killed by the fall or by the Burn the harpoon carried.' },
    [['line', '{o} shot {v}...what happened to {v}?']]),
  rule('med.message', { odds: 0.12, sources: ['medescision-thrust'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed by Spearer of Bad News.', asks: 'One of the rarer ones.' },
    [['line', 'Don\'t worry {v}, you will receive a message shortly.']]),
  rule('med.badNews', { odds: 0.3, sources: ['medescision-thrust'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed by Spearer of Bad News.' },
    [['line', 'I have bad news for you, {v}...']]),
  rule('med.vehicle', { needs: 'med_struck', odds: 0.3, sources: ['medescision-harpoon', 'medescision-thrust', 'medescision-collision', 'medescision-slam', 'medescision-drag', 'medescision-infucision', 'medescision-exertion'], kind: 'siege', shelf: 'siege/medescision', when: 'Attacking Medescision, and being killed by it.' },
    [['line', 'Wait, {v}, why does the medical vehicle have a weapon? It shouldn\'t defend itself!']]),
  rule('med.acupuncture', { needs: 'notTheirPatient', odds: 0.3, sources: ['medescision-harpoon', 'medescision-thrust', 'medescision-exertion'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed by Medescision’s harpoon, thrown or thrust.' },
    [['line', '{v} got acupunctured without the recovery part.']]),
  rule('med.medicull', { odds: 0.1, sources: ['medescision-harpoon', 'medescision-thrust', 'medescision-collision', 'medescision-slam', 'medescision-drag', 'medescision-infucision', 'medescision-exertion'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed by Medescision, however it did it.' },
    [['line', '{v} received Medicull treatment.']]),
  rule('med.medicold', { needs: 'med_frosted', odds: 0.5, sources: ['medescision-harpoon', '*'], kind: 'siege', shelf: 'siege/medescision', when: 'Harpooned with Frost by Medescision, and finished by its operator.' },
    [['line', '{v} became a medicold case.']]),

  // --- DRAG-OON (draft PR 593's lines, at that draft's odds)
  ...[
    ['pressing', 4 / 32, '{v} had more pressing matters to deal with.', 'Crushed directly beneath DRAG-OON.'],
    ['grounded', 1 / 32, '{v} is grounded for life!', 'Crushed directly beneath DRAG-OON.'],
    ['sleep', 1 / 32, '{v} will not sleep on it. It will sleep on {v}.', 'Crushed directly beneath DRAG-OON.'],
    ['move', 1 / 32, 'Why didn\'t you move, {v}!?', 'Crushed directly beneath DRAG-OON.'],
  ].map(([id, odds, text, when]) => rule(`dragoon.${id}`, { odds, sources: ['dragoon-landing-crush', 'dragoon-undercarriage-crush'], kind: 'siege', shelf: 'siege/dragoon', when }, [['line', text]])),
  rule('dragoon.moveAgain', { needs: 'circleLately', odds: 8 / 32, sources: ['dragoon-landing-crush', 'dragoon-undercarriage-crush'], kind: 'siege', shelf: 'siege/dragoon', when: 'Crushed beneath DRAG-OON within 45 seconds of failing to stand in a circle.' }, ['@dragoon.move.line']),
  rule('dragoon.grill', { odds: 1 / 8, sources: ['dragoon-flight-like-hell'], kind: 'fire', shelf: 'siege/dragoon', when: 'Standing directly under Flight Like Hell.' }, [['line', '{v} is checking under the grill.']]),
  rule('dragoon.cookout', { odds: 3 / 16, sources: ['dragoon-raze-dot', 'dragoon-raze', 'dragoon-camp-fire'], kind: 'fire', shelf: 'siege/dragoon', when: 'Burned by Raze the Pasture or Camp Fire.' }, [['line', 'Drag-ang cookout! Main course: {v}']]),
  rule('dragoon.simmer', { odds: 1 / 16, sources: ['dragoon-flame-dot', 'dragoon-radiant-heat', 'dragoon-raze-dot', 'dragoon-camp-fire'], kind: 'fire', shelf: 'siege/dragoon', when: 'Killed by DRAG-OON’s lingering heat rather than its first touch.' },
    [['line', 'Simmer down, {v}.']]),
  rule('dragoon.burnout', { odds: 1 / 16, sources: ['dragoon-flame-dot', 'dragoon-radiant-heat', 'dragoon-raze-dot', 'dragoon-camp-fire'], kind: 'fire', shelf: 'siege/dragoon', when: 'Killed by DRAG-OON’s lingering heat rather than its first touch.' },
    [['line', '{v} was fired.']]),

  // --- anyone
  rule('remarkable.skull', { needs: 'overkill', odds: 1 / 16, sources: ['so-fist', 'dragoon-landing-crush', 'dragoon-undercarriage-crush', 'knock-on-steel'], kind: 'siege', shelf: 'remarkable/overkill', when: 'Flattened by the sheer weight of a siege machine: SO-FIST-ICATION’s fist or ram, or DRAG-OON itself.' },
    [['line', '{v} stopped fighting just because his skull was destroyed.']]),
  rule('remarkable.letWin', { needs: 'fifth', odds: 1 / 6, sources: ['sword', '*'], shelf: 'remarkable/repeat', when: 'Losing to one knight again and again.' },
    [['line', 'Would it kill you to let {v} win, {k}!?']]),
  rule('fist.otherDoor', { needs: 'doorLately', odds: 0.6, sources: ['so-fist', '*'], shelf: 'siege/fist', when: 'Killed again soon after the Finger Flick showed them the door.' },
    [['line', '{v} was shown a different kind of door.']]),
  rule('remarkable.crowd', { needs: 'crowd', odds: 0.35, sources: ['sword', '*'], shelf: 'remarkable/group', when: 'Outnumbered, and killed for it.', asks: 'It says how many there were.' },
    [['line', 'Why didn\'t you defeat all {n} of those people, {v}!?']]),
  rule('remarkable.stabbornness', { needs: 'againstOdds', odds: 0.15, sources: HAND_WEAPONS, shelf: 'remarkable/streak', when: 'Felled by hand, by a knight with every reason to have lost.' },
    [['line', '{k} fought as a true paragon of sheer stabbornness.']]),
  rule('frost.cooledOff', { needs: 'onARun', odds: 0.5, sources: ['frostfire'], kind: 'frost', shelf: 'elements/frost', when: 'Frostfire ending a kill streak.' },
    [['line', '{v} finally cooled off.']]),
  rule('remarkable.goodGrief', { needs: 'onARun', odds: 0.3, sources: ['sword', '*'], shelf: 'remarkable/streak', when: 'Falling at the end of a kill streak.' },
    [['line', 'Good grief, {v}, not bad.']]),
  rule('remarkable.goodGrieve', { needs: 'onARun', odds: 0.3, sources: ['sword', '*'], shelf: 'remarkable/streak', when: 'Falling at the end of a kill streak.' },
    [['line', 'Good grieve, {v}.']]),
  rule('sword.blender', { needs: 'whirled', odds: 0.4, sources: ['sword'], shelf: 'sword/blade', when: 'Caught by one turn after another of Cutting Corners.' }, ['@vortex.blade.blender']),
  rule('lightning.conductor', { needs: 'fellowConductor', odds: 0.4, sources: ['line_of_conduct'], kind: 'fire', shelf: 'elements/lightning', when: 'Killed by Line of Conduct.' },
    [['line', '{k} is the conductor now.']]),
  rule('remarkable.playDead', { needs: 'slippedAway', odds: 0.5, sources: ['burn', '*'], shelf: 'misadventure/self', when: 'Dying out of your sight, of something that needed nobody there, after you had fought them.' }, ['@abyss.alone.dead']),
  rule('remarkable.look', { needs: 'flagged', odds: 0.35, sources: ['sword', '*'], shelf: 'remarkable/judgement', when: 'A defeat that does not stay lying down.' },
    [['line', '{k} just wanted to see how {v} would look after dying. Kind of cool.']]),
  rule('remarkable.remembered', { needs: 'nobodyRemembered', odds: 1 / 80, sources: ['sword', '*'], shelf: 'remarkable/repeat', when: 'Very rarely, any death at all.' },
    [['line', 'Your name will be remembered, {v}.']]),
]);

export const ASIDES_MOST = 0.75; // however many asides fit a death, the ordinary lines keep at least a quarter of it

export const RULES = Object.freeze([
  // --- deaths that are told some other way, or have one cause whoever is credited
  rule('flight.terminal', { sources: ['fight-flight-terminal'], silent: true }), // (the Ascension summary tells it, below)
  rule('dragoon.rite', { sources: ['dragoon-rite-crew'], kind: 'fire', credited: null, shelf: 'siege/dragoon', when: 'Committing yourself to DRAG-OON’s Rite of Ascension.' },
    [['final', '{v} attended his final conflagregation.'], ['flame', '{v} went up in a ball of flame.']]),
  rule('dragoon.heat', { sources: ['brimming-internal-heat', 'dragoon-overheat', 'overheat'], credited: null, kind: 'fire', shelf: 'siege/dragoon', when: 'Riding DRAG-OON as its own internal heat boils over.' },
    [['moment', 'The heat of the moment got the better of {v}.']]),
  rule('dragoon.abort', { sources: ['dragoon-all-abort-crew', 'dragoon-abort', 'destroy'], credited: null, kind: 'fire', shelf: 'siege/dragoon', when: 'Being aboard DRAG-OON when it is destroyed.' },
    [['transport', '{v} is seriously considering an alternative method of transportation.']]),

  // --- nobody to credit
  Object.freeze({ id: 'asides.uncredited', asides: true, credited: false }),
  rule('abyss.alone', { sources: ['abyss'], credited: false, kind: 'abyss', shelf: 'misadventure/abyss', when: 'Falling into the abyss with nobody to blame.' },
    [['ticket', '{v} bought a one-way ticket.'], ['grounded', '{v} attained a grounded perspective on life'], ['dead', '{v} remembered to play dead']]),
  rule('self', { credited: false, example: { source: 'fireball' }, shelf: 'misadventure/self', when: 'Dying by your own hand, or with nobody to credit for it.' },
    [['battle', '{v} had a falling out with Battle'], ['idea', '{v} thought that was a good idea']]),

  // --- what is always said when it is true
  rule('chivalry', { sources: HAND_WEAPONS, context: ['chivalry'], shelf: 'sword/chivalry', when: 'Felled by the sword, gauntlet or an ordinary spell of a knight in Spells & Chivalry.' },
    [['mastered', '{k} mastered {v}']]),
  rule('lightning.backlash', { sources: ['electrical_backlash'], context: ['shocking-conduct-interrupted'], kind: 'fire', shelf: 'elements/lightning', when: 'Swinging a weapon while under Shocking Conduct, and dying of the backlash.' },
    [['struck', '{v} got struck instead...']]),
  rule('fist.hand', { sources: ['hellping-crush'], shelf: 'siege/fist', when: 'Crushed in the HELLping Hand.' }, [['friend', '{k} wouldn\'t become {v\'s} friend']]),
  rule('natural.all', { test: (e) => infusionCount(e) >= 5, example: { source: 'one_hit_of_wonders', infusionTiers: { fire: 2, frost: 1, gale: 1, lightning: 1, steel: 1 } }, kind: 'mixed', shelf: 'disasters/natural', when: 'Killed by an All-Natural Disaster carrying all five elements.', asks: 'All five infusions at once.' },
    [['line', '{v} died from ALL-natural causes.']]),
  rule('natural.some', { test: (e) => infusionCount(e) >= 2, example: { source: 'one_hit_of_wonders', infusionTiers: { fire: 1, frost: 1 } }, kind: 'mixed', shelf: 'disasters/natural', when: 'Killed by an All-Natural Disaster carrying two to four elements.', asks: 'Coloured by the elements it carried.' },
    [['line', '{v} died from all-natural causes.']]),
  rule('frost.burning', { sources: ['frostfire'], test: (e) => convergence(e) === 2 && e.elementalCauses.includes('fire'), blanks: { after: 1 }, example: { source: 'frostfire', elementalCauses: ['fire', 'frost'] }, kind: 'frost', shelf: 'elements/frost', when: 'Set alight, then killed by Frostfire within three seconds.' }, ['@frost.cooledOff.line']),
  rule('natural.converged', { test: (e) => e.source !== 'abyss' && convergence(e) >= 2, example: { source: 'fireball', elementalCauses: ['fire', 'frost'] }, kind: 'mixed', shelf: 'disasters/natural', when: 'Hurt by two or more different elements in their last three seconds.', asks: 'Any combination. The colours are the elements that did it.' },
    [['line', '{v} died from natural causes.']]),
  rule('disaster.surprise', { sources: ['one_hit_of_wonders'], context: ['lightning-teleport-slam'], kind: 'fire', shelf: 'disasters/disaster', when: 'Killed by the ground slam of a Disaster that teleported in on Lightning.', asks: 'A fully Lightning-infused Disaster whose teleport succeeded.' },
    [['line', '{v} forgot the element of surprise']]),
  rule('disaster.aftershocks', { sources: ['one_hit_of_wonders'], context: ['nearly-full-disaster'], kind: 'frost', shelf: 'disasters/disaster', when: 'Killed by a nearly complete Disaster.', asks: 'Almost every infusion charged, Frost and Lightning among them.' },
    [['line', '{k} was so cool that {v} experienced aftershocks']]),
  rule('disaster.slam', { sources: ['one_hit_of_wonders'], context: ['disaster-ground-slam'], shelf: 'disasters/disaster', when: 'Killed by a Disaster’s ground slam.' }, ['@steel.knocked', '@sword.arms']),
  rule('disaster.stepRam', { sources: ['one_hit_of_wonders'], context: ['disaster-step-ram'], kind: 'steel', shelf: 'disasters/disaster', when: 'Killed by a Disaster with Steel in it that blinked straight through them.' }, ['@steel.knocked', '@disaster.surprise.line']),
  rule('disaster.windblade', { sources: ['one_hit_of_wonders'], context: ['disaster-windblade'], kind: 'gale', shelf: 'disasters/disaster', when: 'Killed by a Disaster’s windblade.' }, ['@gale.away', '@gale.winded', '@gale.proportion']),
  rule('disaster.terminalFire', { sources: ['one_hit_of_wonders'], context: ['disaster-terminal-fire'], kind: 'fire', shelf: 'disasters/disaster', when: 'Killed by the last fire of a Disaster.' }, ['@fire.roasted', '@burn.down']),
  rule('disaster.groundFire', { sources: ['one_hit_ground_fire'], kind: 'fire', shelf: 'disasters/disaster', when: 'Burned by the ground a Disaster set alight.' }, ['@burn.down', '@dragoon.ruptured.oven']),
  rule('disaster.delivery', { sources: ['one_hit_delivery'], kind: 'steel', shelf: 'disasters/disaster', when: 'Carried off on a Disaster’s wave to the explosion at the end of it.' }, ['@gale.away', '@steel.knocked']),
  rule('disaster.vortex', { sources: ['one_hit_vortex'], kind: 'gale', shelf: 'disasters/disaster', when: 'Killed by the wind of a Disaster.' }, ['@gale.winded']),
  rule('circle', { test: (e) => Boolean(e.abandonedCaptureCircle), example: { source: 'sword', abandonedCaptureCircle: true }, circleAside: true, shelf: 'remarkable/judgement', when: 'Leaving a capture circle to chase somebody, and being killed for it.', asks: 'Killed within about six seconds of leaving it.' },
    [['line', '{v} doesn\'t know how to stand in a circle']]),

  // --- the asides, then the exceptional circumstances, then a rare remark on an ordinary sword death
  Object.freeze({ id: 'asides.credited', asides: true, credited: true }),
  rule('exceptional', { needsAny: true, blanks: { after: 2 }, example: { source: 'sword' } }, [
    ['saint', 'Saint {v} the Deceased', { if: 'overkill', shelf: 'remarkable/overkill', when: 'A killing blow far heavier than it had to be.' }],
    ['paragon', '{v} became the paragon of death', { if: 'overkill', shelf: 'remarkable/overkill', when: 'A killing blow far heavier than it had to be.' }],
    ['powerscaling', '{v} is experiencing proper powerscaling', { if: 'overkill', shelf: 'remarkable/overkill', when: 'A killing blow far heavier than it had to be.' }],
    ['mantel', '{v}\'s going on a mantel...', { if: 'overkill', shelf: 'remarkable/overkill', when: 'A killing blow far heavier than it had to be.' }],
    ['anymore', '{v} doesn\'t want to play anymore', { if: 'thrice', shelf: 'remarkable/repeat', when: 'Losing to one knight again and again.' }],
    ['keepItUp', 'Keep it up, {v}!', { if: 'thrice', shelf: 'remarkable/repeat', when: 'Losing to one knight again and again.' }],
    ['will', '{v} has lost his will.', { if: 'fourth', shelf: 'remarkable/repeat', when: 'Losing to one knight again and again.' }],
    ['contemplating', '{v} is contemplating whether to continue', { if: 'twice', shelf: 'remarkable/repeat', when: 'Losing to one knight again.' }],
    ['holdingBack', '{v} should really stop holding back', { if: 'twice', shelf: 'remarkable/repeat', when: 'Losing to one knight again.' }],
    ['guarded', '{v} should\'ve guarded', { if: 'couldGuard', shelf: 'remarkable/judgement', when: 'Killed by a blow that a raised Guard would have stopped.' }],
    ['yourTeam', '{v} wants your team to lose', { if: 'yourTeam', shelf: 'remarkable/repeat', when: 'A teammate of yours losing to one knight again and again.' }],
  ]),
  rule('remark', { sources: ['sword'], context: [null], blanks: { before: 70 }, shelf: 'sword/remarks', when: 'Very rarely, in place of the usual line for an ordinary sword death.', rare: true }, [
    ['restroom', '{v} couldn\'t make it to the restroom in time'],
    ['madeIt', '{v}! You made it onto here!'],
    ['squire', '{v} is actually a squire in disguise', { if: 'notASquire' }],
    ['wondering', '{v} is wondering why this message is being shown'],
    ['news', '{v} has just received news that {k} has bested him.'],
    ['remembered', '{v} confused being remembered with being bad.'],
    ['bouncing', '{v} will NOT be bouncing back', { if: 'noRespawn' }],
    ['personally', '{v} will take this personally', { often: 3, oftenWhen: 'noRespawn' }],
  ]),

  // --- what did it
  rule('flight.repeater', { sources: ['fight-flight-repeater'], shelf: 'siege/flight', when: 'Shot by Fight-and-Flight’s repeater.' }, [
    ['tranquilized', '{k} tranquilized {v} permanently'], ['pinCushioned', '{k} pin-cushioned {v}'], ['pelt', '{v} was pelted and is now a pelt', { if: 'pelted' }], '@dragoon.ruptured.flak']),
  rule('flight.rotorDash', { sources: ['fight-flight-rotor'], context: ['rotorDash'], shelf: 'siege/flight', when: 'Struck by Fight-and-Flight’s rotor as it dashes.' }, [
    ['spin', '{k} took {v} out for a spin'], ['touched', '{v} touched {k\'s} rotor-blades'], '@vortex.blade.blender']),
  rule('flight.rotor', { sources: ['fight-flight-rotor'], shelf: 'siege/flight', when: 'Struck by Fight-and-Flight’s rotor.' }, ['@flight.rotorDash.touched', '@flight.rotorDash.spin', '@vortex.blade.blender']),
  // (the bolt gags are common; the musical allusion and the question are rare extras)
  rule('bibye.bolt', { sources: ['bibye-siege'], shelf: 'siege/bibye', when: 'Shot with one of Bi-Bye-llista’s bolts.' }, [
    ['stuck', '{v} stuck around for {k}', { often: 3 }], ['through', '{k} got through {v}', { often: 3 }], ['bolted', '{v} bolted away from {k}', { often: 3 }],
    ['badName', '{k} gave {v} a bad name'], ['why', 'Why did {k\'s} ballista bolt kill you, {v}?']]),
  rule('bibye.frost', { sources: ['bibye-conditioning', 'bibye-shockwave'], kind: 'frost', shelf: 'siege/bibye', when: 'Killed by the shockwave of Bi-Bye-llista’s Frost bolt.' }, ['@frost.chilled', ['calm', '{k} made {v} calm down']]),
  rule('bibye.sweep', { sources: ['bibye-sweep', 'bibye-sharp-turn', 'bibye-blade-sweep'], shelf: 'siege/bibye', when: 'Caught by Bi-Bye-llista’s blades in A Sharp Turn.' }, [
    ['decoration', '{v} thought {k\'s} ballista blades were for decoration'], ['sharpTurn', 'That took a sharp turn for {v}, didn\'t it, {k}?'], ['admired', '{v} admired {k\'s} ballista a little too closely']]),
  rule('fist.flick', { sources: ['so-fist-flick'], shelf: 'siege/fist', when: 'Killed by the Finger Flick.' }, [
    ['door', '{k} showed {v} the door'], ['fainted', '{v} fainted at {k\'s} accusation'], ['finger', '{k} gave {v} the finger']]),
  rule('fist.punch', { sources: ['so-fist'], shelf: 'siege/fist', when: 'Punched by SO-FIST-ICATION’s piston fist.' }, [
    '@steel.convinced', ['offered', '{v} thought {k} was offering a handshake'], ['handshake', '{v} couldn\'t survive {k\'s} handshake'], ['jaw', '{k} broke {v\'s} jaw'], ['ahold', '{k} got ahold of {v}'], ['touched', '{v} was touched by {k}.']]),
  rule('fist.ram', { sources: ['knock-on-steel'], shelf: 'siege/fist', when: 'Run down by SO-FIST-ICATION’s charge.' }, [
    ['inTheWay', '{v} stood in the way of {k\'s} battering ram'], ['taught', '{k} taught {v} not to stand in the way of a battering ram'],
    ['battery', '{k} assaulted {v} and no longer has battery'], ['charged', '{k} was charged with assault and battery against {v}']]),
  rule('steel', { sources: ['ram'], shelf: 'elements/steel', when: 'Rammed by a knight Dashing in Sheathe in Steel.' }, [
    ['knocked', '{k} knocked {v} down'], ['out', '{k} knocked {v} out'], ['convinced', '{k} convinced {v} to lie down first'], '@sword.misremembered']),
  rule('core.final', { sources: ['coreflagration'], context: ['coreflagration-final'], kind: 'fire', shelf: 'elements/fire', when: 'Killed by Coreflagration’s second explosion.' }, [
    ['twice', '{k} was so nice {v} exploded twice'], ['roastedTwice', '{k} roasted {v}, twice'], ['stay', '{v} decided to stay in {k\'s} explosion'], ['core', '{k} burned {v} to the core']]),
  rule('core', { sources: ['coreflagration'], kind: 'fire', shelf: 'elements/fire', when: 'Killed by Coreflagration’s first explosion.' }, ['@core.final.core', '@fire.roasted']),
  rule('flight.flames', { sources: ['fight-flight-burning-ground'], kind: 'fire', shelf: 'siege/flight', when: 'Burned by the ground Flight to the Valkyrie set alight.' }, ['@core.final.stay', '@burn.down', '@dragoon.ruptured.oven']),
  rule('sunder', { test: (e) => e.source === 'rupture' || e.killContext === 'sunder', example: { source: 'rupture' }, shelf: 'sword/sunder', when: 'Killed by a Sundering blow, or the ground it tears open.' }, [
    ['withstand', '{v} couldn\'t withstand {k\'s} sheer conviction and multiple-ton heavy sword.'], ['stand', '{k} left {v} nothing to stand on'], ['ruptured', '{k} totally ruptured {v}'], ['staggering', '{v} witnessed a staggering display from {k}']]),
  rule('vortex.blade', { sources: ['vortex'], kind: 'fire', streak: 'vortex', shelf: 'elements/vortex', when: 'Cut down by the turning blade of Blister Ballet.' }, [
    ['close', '{v} thought standing close to {k} was a good idea'], ['hotter', '{k} is hotter than {v}'], ['blender', '{v} fell for the classic blender!']]),
  rule('vortex.fire', { sources: ['vortexFire', 'ember', 'vortexBlaze'], kind: 'fire', streak: 'vortex', shelf: 'elements/vortex', when: 'Killed by the fire thrown off Blister Ballet.' }, [
    ['balls', '{k\'s} blazing balls from the blade battered {v}'], '@vortex.blade.hotter']),
  rule('vortex.frost', { sources: ['frostMote', 'sleet', 'hailstone'], kind: 'frost', shelf: 'elements/vortex', when: 'Killed by the ice thrown off Blister Ballet.' }, [
    ['hail', '{v} was caught out in {k\'s} hail'], ['cold', '{k} danced. {v} went cold.']]),
  rule('vortex.wind', { sources: ['ballet_wind'], kind: 'gale', shelf: 'elements/vortex', when: 'Worn down by the wind of Blister Ballet.' }, [
    ['weathered', '{v} did not weather {k}'], '@vortex.blade.close']),
  rule('vortex.tornado', { sources: ['ballet_tornado'], kind: 'gale', shelf: 'elements/vortex', when: 'Killed by the tornado of Blister Ballet, or what it did at the end.' }, [
    ['round', '{v} went round and round, thanks to {k}'], ['forecast', '{v} did not check the forecast. {k} was on it.']]),
  rule('fire', { sources: ['fireball'], kind: 'fire', shelf: 'elements/fire', when: 'Killed by a Fireball.' }, [['incinerated', '{k} incinerated {v} pretty well.'], ['roasted', '{k} roasted {v} over a fire.']]),
  rule('cannonize', { sources: ['cannonize'], kind: 'fire', shelf: 'elements/fire', when: 'Killed by a Cannonize.' }, [['cannonized', '{k} cannonized {v}.'], ['reputation', '{k\'s} reputation reached {v} before {k} did.']]),
  rule('burn', { sources: ['burn'], kind: 'fire', shelf: 'elements/fire', when: 'Finished by Burn.' }, [['down', '{k} burned {v} a lot.', { often: 2 }], ['stopped', '{v} stopped, dropped... and that\'s it.']]),
  rule('frost', { sources: ['frostfire'], kind: 'frost', shelf: 'elements/frost', when: 'Killed by Frostfire.' }, [['shattered', '{k} shattered {v}. Carefully.'], ['chilled', '{v} chilled with {k}.']]),
  rule('gale', { sources: ['gale'], kind: 'gale', shelf: 'elements/gale', when: 'Killed by a Gale.' }, [
    ['away', '{k} blew {v} away'], ['winded', '{v} became winded after {k\'s} antics'], ['proportion', '{k} blew that way out of proportion']]),
  rule('abyss.credited', { sources: ['abyss'], kind: 'abyss', shelf: 'misadventure/abyss', when: 'Knocked, blown or thrown into the abyss by somebody.' }, [
    ['sent', '{k} sent {v} on a very, very long journey'], ['courtesy', '{v} attained a grounded perspective, courtesy of {k}.'], ['grounded', '{k} grounded {v}.'], ['kingdom', 'And {v} ran off to King-don\'t-come-back']]),
  rule('sword.throw', { sources: ['sword_throw'], shelf: 'sword/blade', when: 'Struck by a thrown sword.' }, [
    ['point', '{k} got to the point with {v}'], ['caught', '{v} caught {k\'s} sword'], ['back', 'Could you give that back to {k} when you\'re done, {v}?'], '@sword.close']),
  rule('sword.plunge', { sources: ['plunge'], shelf: 'sword/blade', when: 'Struck by a knight plunging from above.' }, [
    ['dropped', '{k} just thought he would drop in on {v}'], ['came', '{v} forgot it was raining {k} today.'], ['up', '{v} did not look up at {k}']]),
  rule('shield.bash', { sources: ['shield_bash'], shelf: 'sword/shield', when: 'Bashed with a shield.' }, [
    ['door', '{k} shut the door on {v}'], ['offence', '{v} learned that the best offence is a good shield']]),
  rule('shield.throw', { sources: ['shield_throw'], shelf: 'sword/shield', when: 'Struck by a thrown shield.' }, [
    ['caught', '{v} caught {k\'s} shield'], ['delivered', '{k} had a shield delivered to {v}']]),
  rule('shield.slide', { sources: ['shield_slide'], shelf: 'sword/shield', when: 'Run down by a knight riding a shield.' }, [
    ['sledge', '{k} went sledging through {v}'], ['way', '{v} did not get out of {k\'s} way']]),
  rule('gauntlet', { sources: ['gauntlet'], shelf: 'sword/gauntlet', when: 'Killed with the gauntlet.' }, [
    ['low', '{k} showed {v} his fist, it\'s a total knockout.'], ['thrown', '{k} threw down the gauntlet, but {v} picked it up with his face.']]),
  rule('lightning', { sources: ['line_of_conduct'], kind: 'fire', shelf: 'elements/lightning', when: 'Killed by Line of Conduct.' }, [
    ['conducted', '{k} conducted {v} out of the battle'], ['stunned', '{v} saw a stunning display.'], ['fork', '{v} stuck a fork in the wrong place.'], ['shocking', '{v} displayed shocking conduct'],
    ['insulate', '{v\'s} armor didn\'t insulate properly.', { if: 'steeled' }], ['enough', '{v} couldn\'t get enough of {k\'s} power']]),
  rule('sword', { sources: ['sword'], shelf: 'sword/blade', when: 'Killed by the sword: an ordinary cut, or a sword technique.' }, [
    ['slew', '{k} slew {v}', { often: 2 }], ['bowed', '{v} bowed down out of sudden respect for {k}', { often: 2 }], ['misremembered', '{v} misremembered how sharp {k\'s} blades were', { often: 2 }],
    ['close', '{v} thought that was close enough', { often: 2 }], ['weapon', '{v} was defeated by {k\'s} not-so-secret weapon', { often: 2 }], ['arms', '{k} caused {v} to lay down arms', { often: 2 }], ['renowned', '{k} ren-OWNED {v}'],
    ['putDown', '{v} was put to the sword, then promptly put down.'], ['stopFighting', '{k} convinced {v} to stop fighting.']]),

  // --- Medescision's ordinary blows: lines already in the feed, chosen by what actually struck
  rule('med.harpoon', { sources: ['medescision-harpoon', 'medescision-exertion'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed by Medescision’s harpoon.' }, ['@sword.slew', '@bibye.bolt.through']),
  rule('med.thrust', { sources: ['medescision-thrust'], kind: 'siege', shelf: 'siege/medescision', when: 'Killed by Spearer of Bad News.' }, ['@flight.repeater.pinCushioned', '@sword.slew']),
  rule('med.impact', { sources: ['medescision-collision', 'medescision-slam'], kind: 'siege', shelf: 'siege/medescision', when: 'Run into by Medescision, or swung into something by it.' }, ['@steel.knocked', '@sword.slew']),
  rule('med.burst', { sources: ['medescision-infucision'], kind: 'fire', shelf: 'siege/medescision', when: 'Caught in the burst of a harpoon loaded with Fire.' }, ['@fire.roasted', '@burn.down']),

  rule('dragoon.ascension', { sources: ['dragoon-rite-exhaust', 'dragoon-rite-of-ascension'], kind: 'fire', shelf: 'siege/dragoon', when: 'Caught beneath DRAG-OON’s Rite of Ascension.' }, [
    ['ball', '{k} sent {v} up in a ball of flame.'], ['ashes', '{v} became ashes beneath {k\'s} ascension.']]),
  ...[
    ['inferno', ['dragoon-flight-like-hell'], 'fire', [["line","{v} got cremated a little early."],["lookingUp","{v} got cremated for looking up."],["showers","{v} received a lifetime supply of warm showers."],["umbrella","{v} forgot the umbrella."],["rocketScience","{v} didn't believe in rocket science."]], 'Standing directly under Flight Like Hell.'],
    ['steamed', ['dragoon-steam', 'dragoon-steam-fire-dot'], 'steel', [["line","{k} steamed {v} clear off the field"],["dessert","{k} steamed {v} for dessert."],["mad","{v} is steaming mad!"]], 'Scalded by Steam the Team.'],
    ['dropped', ['dragoon-leap-ignition', 'dragoon-leap-slam'], 'fire', [["line","{v} couldn't carry DRAG-OON for some reason..."],["spaceTours","{v} fainted after finding out {k} wasn't handing out free space tours."]], 'Caught in the ignition of DRAG-OON’s leap.'],
    ['shockwave', ['dragoon-landing-slam'], 'siege', [["line","{k} made {v} feel unsteady."],["warning","Sure, {v}, stand close to the landing tank."],["grace","{v} was hoping {k} would land with grace and dignity."]], 'Killed by the shockwave as DRAG-OON lands.'],
    ['crushed', ['dragoon-landing-crush', 'dragoon-undercarriage-crush'], 'siege', [["line","{k} squashed {v} like a squashed squash."],["sasquashed","{k} sasquashed {v}, making legendary press."],["pressedOn","And {k} pressed on... {v}."],["shed","{v} is no longer the sharpest tool in the shed, as the shed was recently flattened."],["covered","{k's} got you covered, {v}."],["embrace","Don't fight it, {v}, embrace it."]], 'Crushed directly beneath DRAG-OON.'],
    ['pasture', ['dragoon-raze-dot', 'dragoon-raze'], 'fire', 'The grass isn\'t greener here, it\'s roasted, {v}', 'Burned by Raze the Pasture.'],
    ['campfire', ['dragoon-camp-fire'], 'fire', '{v} wasn\'t invited to {k\'s} campfire', 'Burned by Camp Fire.'],
    ['scorched', ['dragoon-flame', 'dragoon-desolation-spray', 'dragoon-flame-dot'], 'fire', [["line","{k} purged {v} with the all-new Desolation Spray."],["fresheners","{k's} smoking air fresheners caused {v} to sniff the ground."],["caught","{v} caught the flame-thrower."]], 'Burned by Desolation Spray.'],
  ].map(([id, sources, kind, text, when]) => rule(`dragoon.${id}`, { sources, kind, shelf: 'siege/dragoon', when }, typeof text === 'string' ? [['line', text]] : text)),
  rule('dragoon.ruptured', { sources: ['dragoon-all-abort'], kind: 'fire', shelf: 'siege/dragoon', when: 'Caught in the blast of All Abort!' }, [
    ['gasLeak', '{v} stopped to smell the gas leak'], ['flak', '{k} would\'ve caught flak, but {v} caught it instead!'], ['oven', '{k} left the stove on...']]),
  rule('dragoon.radiant', { sources: ['dragoon-radiant-heat'], kind: 'fire', shelf: 'siege/dragoon', when: 'Standing too near DRAG-OON’s hot hull.' }, ['@dragoon.ruptured.oven', '@dragoon.ruptured.gasLeak']),
  // (the pilot, as the machine comes apart round them)
  rule('flight.collapse', { sources: ['fight-flight-collapse'], shelf: 'siege/flight', when: 'Aboard Fight-and-Flight as it is wrecked.' }, ['@sword.slew', '@dragoon.ruptured.flak', '@dragoon.ruptured.gasLeak']),
  rule('dragoon.steelSweep', { sources: ['dragoon-steel-sweep'], kind: 'steel', shelf: 'siege/dragoon', when: 'Struck by a Steel-infused Desolation Spray.' }, ['@dragoon.scorched.line']),
  rule('anything', { example: { source: 'wall-impact' }, shelf: 'sword/blade', when: 'Anything without a line of its own, such as being thrown into a wall.' }, ['@sword.slew']),
]);

/**
 * Deaths told together, by GameRuntime. `fewest`: how many names it takes. `evolves`: one feed entry, rewritten as
 * each further name is added.
 */
export const COLLECTIVES = Object.freeze({
  rite: rule('group.rite', { fewest: 2, kind: 'fire', example: { source: 'dragoon-rite-crew' }, evolves: true, shelf: 'siege/dragoon', when: 'A whole crew committing to the Rite of Ascension together.' }, [['last', '{and} attended their last conflagregation.']]),
  ascension: rule('group.ascension', { fewest: 1, kind: 'fire', example: { source: 'fight-flight-terminal' }, shelf: 'siege/flight', when: 'A pilot’s final dive in Flight to the Valkyrie, taking others along.' }, [['with', '{k} Ascended with {list}']]),
  ascensionAlone: rule('group.ascensionAlone', { fewest: 0, kind: 'fire', example: { source: 'fight-flight-terminal' }, shelf: 'siege/flight', when: 'A pilot’s final dive in Flight to the Valkyrie, hitting nobody.' }, [['alone', '{k} Ascended']]),
  heroes: rule('group.heroes', { fewest: 2, blanks: { after: 3 }, example: { source: 'sword' }, shelf: 'remarkable/group', when: 'Two or more opponents hurting the fallen within six seconds.', asks: 'An ordinary finish only. Every name listed did real damage.' }, [
    ['mess', '{v} knows better than to mess with {list}'], ['hero', '{and} didn\'t allow {v} to be a hero...']]),
  cheating: rule('group.cheating', { fewest: 2, example: { source: 'sword' }, evolves: true, shelf: 'remarkable/group', when: 'One knight felling two or more opponents within a quarter of a second.' }, [
    ['cheating', '{and} think that {k} must be cheating'], ['grave', '{first} is going to have a grave time along with {rest}']]),
  steam: rule('group.steam', { fewest: 2, kind: 'steel', example: { source: 'dragoon-steam' }, evolves: true, shelf: 'siege/dragoon', when: 'Two or more opponents killed by the same operator’s Steam the Team within a quarter second.' }, [['heat', "{and} took the heat for {k} instead."]]),
  campfire: rule('group.campfire', { fewest: 2, kind: 'fire', example: { source: 'dragoon-camp-fire' }, evolves: true, shelf: 'siege/dragoon', when: 'One Camp Fire killing several opponents, a name at a time.', asks: 'Each within five seconds of the last.' }, [['invited', '{and} weren\'t invited to {k\'s} campfire']]),
  vortex: rule('group.vortex', { fewest: 2, kind: 'fire', example: { source: 'vortexFire' }, evolves: true, shelf: 'elements/vortex', when: 'One Blister Ballet felling several opponents, a name at a time.', asks: 'Each within five seconds of the last.' }, [['hotter', '{k} is hotter than {list}']]),
});

/** Every declared line by its id, with the rule that declares it. */
export const LINES_BY_ID = new Map([...RULES, ...ASIDES, ...Object.values(COLLECTIVES)].flatMap((owner) => (owner.lines ?? []).filter((line) => line.id).map((line) => [line.id, Object.freeze({ line, owner })])));
/** A rule's line, whether declared there or said from elsewhere. */
export const resolveLine = (entry) => (entry.ref ? LINES_BY_ID.get(entry.ref)?.line ?? null : entry);

// a name's own: Silas', Rowan's
const own = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
const listed = (names) => (names.length <= 1 ? names[0] ?? '' : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`);
const NUMBERS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** A line's words with its names in. people: { k, v, o, names }. */
export function fillLine(text, { k = '', v = '', o = '', n = 0, names = [] } = {}) {
  const people = { k, v, o, n: NUMBERS[n] ?? String(n), and: listed(names), list: names.join(', '), first: names[0] ?? '', rest: names.slice(1).join(', ') };
  return text.replace(/\{(\w+)('s)?\}/g, (all, who, theirs) => (who in people ? (theirs ? own(people[who]) : people[who]) : all));
}
