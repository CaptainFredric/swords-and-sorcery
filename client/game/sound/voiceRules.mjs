// When the Spellblade speaks. A knight who grunts on every swing is a parody, so each line has a chance and a
// cooldown, and a speaker only says one thing at a time (a death cry cuts through anything). Two kinds: exertions
// (the breath of a blow, a grunt of pain) are heard fairly often, each on its own short cooldown; sentences (every
// spoken line) are rare, and one knight never says two within SENTENCE_GAP of each other. Where a moment could have
// more than one line, the one that belongs to it most is tried first (deathLines, gauntletLines). Current tuning.
// Pure, so it is tested.
//
// Who he is: a proud, formal knight-mage who means every word. The comedy is that he never knows he is funny: he
// protests that he is a knight when he loses, refuses to believe in the magic that killed him, and cannot resist a
// pun over a fallen foe. So the lines are rare, and each has its own moment.
//
// The lines themselves (their words, their moments, how rare they are) are declared in voiceLines.mjs, one entry each;
// this module is how they are spoken: the ranks, the director, how a voice carries, and what a moment's facts are.

import { OTHER_KNIGHTS } from './voiceTimbre.mjs';
import {
  DEFEAT_ON_LOSS, GALE_KILL, KNIGHT_FALLEN_OVERKILL, MINOR_LETHAL_INTERRUPTED, VOICE_LINE_LIST, VOICE_TAGS, linesFor, priorityRank,
} from './voiceLines.mjs';

// Three ranks, so the lines never talk over each other: a short exertion (a grunt, a jump, the breath behind a blow)
// never cuts anything; a situational line (a taunt, the gale's jibe, the rebuttal) waits for a knight's own mouth
// and for anyone's sentence to end; a line of state (a death, a defeat, the ultimate's cry, the match's end) cuts
// through a lower one, the knight's own or whoever's sentence is playing. Only one sentence is heard at a time.
// (and between the two: a part of a longer line already begun, which has earned its turn: it is not left hanging for a
// passing taunt, and a death still cuts it)
export const VOICE_PRIORITY = Object.freeze({ exertion: 1, context: 2, earned: 2.5, state: 3 });
const { exertion: EXERTION, context: CONTEXT, earned: EARNED, state: STATE } = VOICE_PRIORITY;

// The rules of every line that can be said, from its declaration (voiceLines.mjs: one entry there is the whole of a
// line). kind: an exertion or a sentence; priority: its rank; chance: how rarely; cooldown: seconds (or a spread) before
// the same knight says it again; perLife: at most this often in one life; interrupts: a line of state cuts a lesser one
// and is not held to the gap between sentences. A line still waiting on what it belongs to (`coming`) has no rule
// here: it cannot be said.
export const LAUGHTER_LINES = new Set([
  'laugh', 'noSpare', 'renownDisowned', 'abolishBattle', 'heavyHurt2', 'convinceGround',
  'wouldLetYouLive', 'rightfulPlaces', 'hahahaANewBattlefieldAwaits', 'goodLuckForgettingMe', 'regenTrick',
]);

export function isLaughingEntry(entry, now) {
  return Boolean(entry && now < entry.until && LAUGHTER_LINES.has(entry.line) && (entry.line !== 'regenTrick' || entry.part === 1));
}

// lines too like one another for one knight to say both in a short while (a declaration's `apartFrom`, both ways)
export const APART_SEC = 100;
const APART = new Map();
for (const line of VOICE_LINE_LIST) for (const other of line.apartFrom ?? []) {
  APART.set(line.id, new Set([...(APART.get(line.id) ?? []), other]));
  APART.set(other, new Set([...(APART.get(other) ?? []), line.id]));
}

export const VOICE_LINES = Object.freeze(Object.fromEntries(VOICE_LINE_LIST.filter((line) => !line.coming).map((line) => {
  const priority = priorityRank(line.priority);
  const family = line.family ?? line.id.match(/^([a-zA-Z]+)V\d+$/)?.[1];
  return [line.id, Object.freeze({
    kind: line.kind,
    ...(line.subtitle ? { subtitle: true } : {}),
    priority,
    chance: line.rarity,
    cooldown: line.cooldown,
    gain: line.gain,
    ...(family ? { family } : {}),
    ...(line.perLife ? { perLife: line.perLife } : {}),
    ...(priority === STATE ? { interrupts: true } : {}),
    ...(line.parts ? { parts: line.parts.length } : {}),
    ...(line.parts?.some((part) => part?.loop) ? { loops: Object.freeze(line.parts.map((part) => part?.loop ?? null)) } : {}),
    ...(line.lecture ? { lecture: true } : {}),
    ...(APART.has(line.id) ? { apart: Object.freeze([...APART.get(line.id)]) } : {}),
  })];
})));

/**
 * The cry for invoking ultimate `id`: one of its lines, by share (voiceLines.mjs: the `sunderInvoked` moment), or null
 * for an ultimate with no cry of its own (a Blister Ballet is lit without a word).
 */
export function ultimateCry(id, rand = Math.random) {
  const moment = cryMoment(id);
  return moment ? linesFor(null, [moment], { rand })[0]?.line ?? null : null;
}

// the least time between two of one knight's sentences (exertions are not counted; a death or a match's end, which
// interrupt, always speak)
export const SENTENCE_GAP = 12;
// the rebuttal: a foe's sentence this recent, and the foe this low (health a gauntlet could plausibly take)
export const REBUTTAL = Object.freeze({ within: 5, health: 15 });

// How a knight's voice carries. Your own is heard as it is: dry and close, at its full level. Another knight's is heard
// from where he stands, and follows him while he speaks: full level within `near`, falling off with distance as
// (near / distance) ^ rolloff, fading out over the last part of the range and not played at all beyond `far`. His
// breath (a grunt, a gasp) is for the knights around him and falls off as sound does (1/d); his words are said to be
// heard (a charge at a foe a dozen metres off, a chase, the battle begun), so they carry across a duel and fall off far
// less (SPEECH_HEARING), never across the whole map. A touch of the courtyard grows with distance (the direct sound
// falls faster than the room); no echo off the walls, so every word stays clear.
export const VOICE_HEARING = Object.freeze({
  near: 2.5,          // metres: full level this close
  far: 16,            // metres: silent from here (and not played at all)
  rolloff: 1,         // (near / distance) to this power: 1, as a breath falls away
  fade: 0.3,          // the last share of the range it fades out over (no sudden cut at the edge)
  pan: 0.85,          // how far left or right a voice can sit
  reverb: 0.05,       // the courtyard's share, close by...
  reverbFar: 0.14,    // ...and at the edge of earshot
  own: 0.02,          // the courtyard in my own voice (next to none)
});
// his words: heard across a duel (a shout at a foe 14 m off is some 9 dB under one said beside you, not 15-25)
export const SPEECH_HEARING = Object.freeze({ ...VOICE_HEARING, far: 28, fade: 0.25, rolloff: 0.55 });

/** How far a line of `line`'s carries (VOICE_HEARING for a breath or a grunt, SPEECH_HEARING for words). */
export function hearingFor(line) {
  return VOICE_LINES[line]?.kind === 'exertion' ? VOICE_HEARING : SPEECH_HEARING;
}

const clamp01 = (t) => Math.max(0, Math.min(1, t));

/**
 * Where another knight's line is heard: { pan, gain, reverb }, or null when he is out of earshot (then nothing plays).
 * listener/source: { x, z }; yaw: which way the listener faces (three.js: forward is (-sin, -cos)).
 */
export function voicePlacement(listener, yaw, source, hearing = VOICE_HEARING) {
  if (!listener || !source) return null;
  const dx = source.x - listener.x;
  const dz = source.z - listener.z;
  const distance = Math.hypot(dx, dz);
  if (!(distance < hearing.far)) return null;
  const falloff = (hearing.near / Math.max(hearing.near, distance)) ** (hearing.rolloff ?? 1);
  const edge = hearing.far * (1 - hearing.fade);
  const fadeOut = 1 - clamp01((distance - edge) / (hearing.far - edge));
  const gain = falloff * fadeOut * fadeOut * (3 - 2 * fadeOut);
  // the listener's right for this yaw is (cos yaw, -sin yaw)
  const pan = distance < 0.5 ? 0 : Math.max(-1, Math.min(1, ((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance) * hearing.pan));
  const reverb = hearing.reverb + (hearing.reverbFar - hearing.reverb) * clamp01(distance / hearing.far);
  return { pan, gain, reverb };
}

// the killing blows that count as magic (a knight burned down by a Fireball was still killed by sorcery)
export const MAGIC_SOURCES = Object.freeze(['fireball', 'frostfire', 'burn', 'ember', 'vortexFire', 'vortexBlaze', 'frostMote', 'sleet', 'hailstone']);

// (how much likelier some lines are at their fitting moment is theirs to say: voiceLines.mjs)
export { DEFEAT_ON_LOSS, GALE_KILL, KNIGHT_FALLEN_OVERKILL };

// an overkill: at least `ratio` times the health it took, and a real blow (`least`), not a lick on the last scrap
export const OVERKILL = Object.freeze({ ratio: 2.5, least: 20 });

/** Whether a killing blow was an overkill: far more than the health it took, or struck at the elevated level. */
export function isOverkill({ amount = 0, healthBefore = 100, level = null } = {}) {
  if (level === 'elevated') return true;
  return amount >= Math.max(OVERKILL.least, Math.max(1, healthBefore) * OVERKILL.ratio);
}

// a minor lethal blow: this much or less (a burn's lick, a gauntlet's tap, a blast's edge), and nothing grander
export const MINOR_LETHAL = Object.freeze({ amount: 12, interrupted: MINOR_LETHAL_INTERRUPTED });

/** Whether a killing blow was a very small amount that proved sufficient: no overkill, no ultimate, no fall. */
export function isMinorLethal({ amount = 0, healthBefore = 100, level = null, ultimate = false, source = null } = {}) {
  if (ultimate || level === 'elevated' || source === 'abyss' || source === 'rupture') return false;
  if (isOverkill({ amount, healthBefore, level })) return false;
  return amount > 0 && amount <= MINOR_LETHAL.amount;
}

/**
 * How much likelier the gale's jibe is for a gust that caught these knights (0: it said nothing worth a jibe). Only a
 * gust that really moved someone (well into its pressure, not behind a guard) counts; the harder it threw them, and
 * the more of them, the likelier.
 */
export function galeTauntScale(affected = []) {
  const moved = affected.filter((caught) => !caught.guarded && caught.pressure >= 0.5);
  if (!moved.length) return 0;
  const hardest = Math.max(...moved.map((caught) => caught.pressure));
  return Math.min(2.2, 1 + (hardest - 0.5) + 0.4 * (moved.length - 1));
}

/** What the knight whose blade struck the world might say: only a true snag on an incidental furnishing is a moment. */
export function worldImpactLines(event) {
  return event?.type === 'swordWorldImpact' && event.snag ? linesFor(event.playerId, ['bladeSnag']) : [];
}

/**
 * What might be said when a Spellblade falls, in the order to try: the fallen first (the first line that passes its
 * rules is the only one), then, only if the fallen kept quiet, whoever felled them. Pure; the runtime asks the
 * director for each in turn. Which lines belong to which moment is theirs to say (voiceLines.mjs): this only names the
 * moment.
 *
 * minor: a very small blow proved enough (isMinorLethal), `interrupted` if it cut short something they were doing;
 * decisive: the fall lost the match; answer: it answers the squire's question (every line of the fallen that fits
 * is forced, those of one moment in a random order). moment: what made the kill (for the victor's line): { sunder,
 * knighthood (0, 1, or 2 for a high killing swing), gale, steel, clean, subpar, practice, messy, passing, thirdParty,
 * decisive }.
 */
export function deathLines(fall, rand = Math.random) {
  const moment = deathMoment(fall);
  // the squire's answer: whichever fits, with no odds about it (a line, never a grunt), and nobody talks over it
  if (fall.answer) return { fallen: linesFor(fall.victimId, moment.fallen, { facts: moment.facts, force: true, rand }), victor: [] };
  return {
    fallen: linesFor(fall.victimId, moment.fallen, { facts: moment.facts }),
    victor: moment.victor ? linesFor(fall.killerId, moment.victor, { facts: moment.victorFacts }) : [],
  };
}

/**
 * A fall as the moments it is (their tags, for linesFor): { fallen, facts } for the one who fell, and { victor,
 * victorFacts } for whoever felled them (victor: null when nobody did, or they fell by their own doing).
 */
export function deathMoment({ victimId, killerId, source, overkill = false, minor = false, interrupted = false, decisive = false, dizzy = false, planFailed = false, chivalry = false, fair = false, committed = false, pose = null, doomCut = false, nap = false, victimWasSpeaking = false, moment = {} }) {
  return {
    // (dizzy: felled spinning in a Blister Ballet, or in the moment after it)
    // (chivalry: felled during Spells & Chivalry; fair: by the sword, after a real exchange of blows with the victor)
    // (decisive: the blow that won the match against him; committed: felled mid-attack, dashing, or charging a foe;
    // pose: how he lies (deathPose in voiceMoments.mjs); doomCut: felled while spelling a threat; nap: his return is to
    // come, in a match that goes on)
    fallen: {
      death: 1, ...(minor ? { minorLethal: 1 } : {}), ...(dizzy ? { vortexDeath: 1 } : {}), ...(chivalry ? { chivalryDeath: 1 } : {}), ...(fair ? { fairLoss: 1 } : {}), ...(MAGIC_SOURCES.includes(source) ? { magicDeath: 1 } : {}),
      ...(decisive && killerId && killerId !== victimId ? { matchDecided: 1 } : {}),
      ...(committed ? { committedDeath: 1 } : {}),
      ...(pose?.back && !pose?.whiteFlag ? { fellBack: 1 } : {}), ...(pose?.skyward && !pose?.whiteFlag ? { fellSkyward: 1 } : {}), ...(pose?.inconvenient ? { restingBadly: 1 } : {}),
      ...(doomCut ? { doomInterrupted: 1 } : {}),
      ...(nap ? { napFall: 1 } : {}),
      ...((source === 'lightning' || moment.lightningArrival) && moment.lightningArrival !== 'face' ? { lightningSlamArrival: 1 } : {}),
      ...(pose?.hill ? { hillRetreat: 1 } : {}),
    },
    // (planFailed: felled waiting on a plan he had just announced: "Wait, wait!!...")
    facts: [
      overkill && 'overkill', decisive && 'decisive', interrupted && 'interrupted', planFailed && 'planFailed',
      ((pose?.flatBack || (pose?.back && !pose?.whiteFlag && !pose?.hill) || moment.lightningArrival === 'back') && 'flatBack'),
    ].filter(Boolean),
    victor: killerId && killerId !== victimId ? victorTags({ source, moment }) : null,
    victorFacts: [moment.knighthood >= 2 && 'highSwing', victimWasSpeaking && 'victimSpoke'].filter(Boolean),
  };
}

// a kill as the moments it is, for whoever made it (see deathLines' moment)
export function victorTags({ source, moment = {} }) {
  return {
    kill: 1,
    ...(moment.sunder ? { sunderKill: 1 } : {}),
    ...(moment.knighthood ? { knighthoodKill: 1 } : {}),
    ...(moment.gale ? { galeKill: 1 } : {}),
    ...(moment.fleeing ? { fleeingKill: 1 } : {}),
    ...(moment.sameFoeAgain ? { sameFoeAgain: 1 } : {}),
    ...(moment.practice ? { practiceWin: 1 } : {}),
    ...(moment.steel ? { steelKill: 1 } : {}),
    ...(source === 'gauntlet' ? { gauntletKill: 1 } : {}),
    ...(moment.clean && source === 'sword' ? { cleanSwordKill: 1 } : {}),
    ...(moment.subpar ? { subparKill: 1 } : {}),
    ...(moment.messy ? { messyKill: 1 } : {}),
    ...(moment.fair ? { fairWin: 1 } : {}),
    ...(moment.rushed ? { rushedKill: 1 } : {}),
    ...(moment.leader ? { leaderFelled: 1 } : {}),
    ...(moment.streak === 3 ? { killStreak3: 1 } : {}),
    // (the foe who had just left him nearly dead; one each has felled the other again and again this match)
    ...(moment.avenged ? { avengedLow: 1 } : {}),
    ...(moment.rival ? { rivalFelled: 1 } : {}),
    // (a shot at a foe running past him; at one busy with someone else; a fair fight won, the match going on)
    ...(moment.passing ? { passingKill: 1 } : {}),
    ...(moment.thirdParty ? { thirdPartyKill: 1 } : {}),
    ...(moment.fair && !moment.decisive ? { fairDuelKill: 1 } : {}),
    ...(moment.flightElevated ? { flightElevatedKill: 1 } : {}),
    ...(moment.quickMultikill ? { quickMultikill: 1 } : {}),
    ...(moment.quickCloseMultikill ? { quickCloseMultikill: 1 } : {}),
    ...(moment.drawnOut ? { drawnOutSwordWin: 1 } : {}),
    ...(moment.stopPretending ? { stopPretendingWin: 1 } : {}),
  };
}

/** What the knight who felled another might say over them, in the order to try (see deathLines' moment). */
export function victorLines({ killerId, source, moment = {} }) {
  return linesFor(killerId, victorTags({ source, moment }), { facts: moment.knighthood >= 2 ? ['highSwing'] : [] });
}

/**
 * What the knight who broke a guard might say, in the order to try: a guard broken by a Sundering blow (catastrophic)
 * may be force settling the argument; otherwise the helping hand, and rarely the staffing advice.
 */
export function guardBreakLines({ attackerId, catastrophic = false }) {
  return linesFor(attackerId, { guardBreak: 1, ...(catastrophic ? { catastrophicGuardBreak: 1 } : {}) });
}

/**
 * What the knight who landed the gauntlet might say, in the order to try (the first that passes its rules is the only
 * one): the rebuttal, when the foe has just spoken (`foeSpokeAgo` seconds ago) and is left low enough for a gauntlet
 * to finish; otherwise, now and then, the gauntlet thrown.
 */
export function gauntletLines({ attackerId, foeSpokeAgo = Infinity, foeHealth = 100 }) {
  return linesFor(attackerId, gauntletMoment({ foeSpokeAgo, foeHealth }));
}

/** The gauntlet landing as the moments it is (their tags): always a gauntlet's hit, and a rebuttal's opening if so. */
export function gauntletMoment({ foeSpokeAgo = Infinity, foeHealth = 100 }) {
  const rebuttal = foeSpokeAgo <= REBUTTAL.within && foeHealth > 0 && foeHealth <= REBUTTAL.health;
  return { gauntletHit: 1, ...(rebuttal ? { rebuttalOpening: 1 } : {}) };
}

/** The moment an ultimate's cry belongs to (its tag): `<id>Invoked`, or null for one with no cry of its own. */
export function cryMoment(id) {
  return VOICE_TAGS[`${id}Invoked`]?.cry ? `${id}Invoked` : null;
}

// a speaker finishes one line before starting another
export const MOUTH_BUSY_SEC = 0.8;

// The moments that belong to an ultimate while it lasts: its cry, the word as it takes hold, the Vortex at full spin,
// the Sunder sentence begun, the weight of the sword, the Spellblade's question. One use of an ultimate, one line of
// them; the next use of it, the next line (ULTIMATE_VOICES), and so on round: never the same line twice running, and
// never two lines in one use. Nothing cuts the cry, and nothing follows it.
export const ULTIMATE_MOMENTS = Object.freeze(['sunderInvoked', 'chivalryInvoked', 'championInvoked', 'ultimateActive', 'vortexSpin', 'sunderSentence', 'sunderHeavy', 'chivalryShown', 'sunderSentenceKill']);

// Each use's line, round and round for each knight, by its id: a cry (said as the ultimate is invoked) or a line of a
// later moment of it (said when that moment comes in that use, whatever its own odds). Every knight's first is the cry.
export const ULTIMATE_VOICES = Object.freeze({
  sunder: Object.freeze(['sunderCall', 'heavyNow', 'victory', 'sunderLeave']),
  chivalry: Object.freeze(['masterCall', 'spellBlade']),
  champion: Object.freeze(['championTried', 'championSpeak', 'championIntentions', 'championLastBattle', 'championFought', 'championForgotten', 'championNoLonger', 'championBlast', 'championDeign', 'championLetDown', 'championEulogy']),
  vortex: Object.freeze(['distanceAdvice', 'vortexUse']),
});

/**
 * One line for an ultimate, in turn: each knight's use of one, from its beginning until it ends (or he falls), has one
 * line (begin returns it). verdict(speaker, line): whether a line said of his ultimate may be said now: 'yes' (no
 * ultimate under way), 'force' (that use's line: said whatever its odds when its moment comes), or 'no' (any other, or
 * a second); said(speaker): it was. Pure, so it is tested.
 */
export class UltimateLines {
  constructor({ voices = ULTIMATE_VOICES, rand = Math.random } = {}) {
    this.voices = voices;
    this.rand = rand;
    this.active = new Map();   // speaker -> { voice, said }
    this.turns = new Map();    // `${speaker}:${ultimate}` -> activations so far
  }

  begin(speaker, ultimate) {
    if (!speaker) return null;
    const order = this.voices[ultimate] ?? [];
    if (!order.length) {
      this.active.set(speaker, { voice: null, said: false });
      return null;
    }
    const key = `${speaker}:${ultimate}`;
    // (the champion's many are begun anywhere among them, or it would be the first of them every time the game is opened)
    const turn = this.turns.get(key) ?? (ultimate === 'champion' ? Math.floor(this.rand() * order.length) : 0);
    this.turns.set(key, turn + 1);
    const voice = order[turn % order.length];
    this.active.set(speaker, { voice, said: false });
    return voice;
  }

  /** The line this use of his ultimate has. */
  voiceOf(speaker) { return this.active.get(speaker)?.voice ?? null; }

  end(speaker) {
    this.active.delete(speaker);
  }

  verdict(speaker, line) {
    const activation = this.active.get(speaker);
    if (!activation) return 'yes';
    if (activation.said) return 'no';
    return line === activation.voice ? 'force' : 'no';
  }

  said(speaker) {
    const activation = this.active.get(speaker);
    if (activation) activation.said = true;
  }

  /** A new match: the activations under way forgotten (whose turn it is carries on). */
  reset() {
    this.active.clear();
  }
}

/**
 * What the champion says once he is fighting: the grave things are for the silence before the bell, and these wait. After
 * `moves` of his (cuts and spells), about every other use, the next of `lines` in turn, begun anywhere among them. One a
 * use: none after another has been said since the bell (heard). And in most uses (`hush`) he has nothing else to say at
 * all: no taunt, no remark, only the noises of the work (quietOn). Pure, so it is tested.
 */
export class ChampionWords {
  constructor({ lines, moves = 4, chance = 0.35, hush = 0.8, rand = Math.random }) { Object.assign(this, { lines, moves, chance, hush, rand }); this.uses = new Map(); this.turns = new Map(); }
  /** opened: what he said before his bell, which is not said again in the same use. */
  begin(id, at, opened = null) { this.uses.set(id, { at, opened, made: 0, said: this.rand() >= this.chance, hushed: this.rand() < this.hush, spoken: false }); }
  /** Whether `line` is one he keeps to himself now: any but his own as the champion. (What he is bid to say, and the rest of a thing begun, are let by: #say.) */
  quietOn(id, line) { return Boolean(this.uses.get(id)?.hushed && VOICE_LINES[line]?.kind === 'sentence' && !line.startsWith('champion')); }
  end(id) { this.uses.delete(id); }
  heard(id) { const use = this.uses.get(id); if (use) use.said = use.spoken = true; }
  /** One more move of his. */
  moved(id) { const use = this.uses.get(id); if (use) use.made += 1; }
  /** Who has a line to say now, and which: [{ id, line }]. Asked for until it is heard, twice a second (somebody else may be speaking). */
  due(now) {
    const out = [];
    for (const [id, use] of this.uses) {
      if (use.said || use.made < this.moves || now < (use.tried ?? -Infinity) + 0.5) continue; use.tried = now;
      if (!this.turns.has(id)) this.turns.set(id, Math.floor(this.rand() * this.lines.length));
      if (this.lines[this.turns.get(id) % this.lines.length] === use.opened) this.turns.set(id, this.turns.get(id) + 1);
      out.push({ id, line: this.lines[this.turns.get(id) % this.lines.length] });
    }
    return out;
  }
  /** That line was said: the next use has the next. */
  said(id) { this.turns.set(id, (this.turns.get(id) ?? 0) + 1); this.heard(id); }
  /** Those `after` seconds from their bell who have said nothing since it: each once. */
  quiet(now, after) { const due = []; for (const [id, use] of this.uses) if (!use.asked && now >= use.at + after) { use.asked = true; if (!use.spoken) due.push(id); } return due; }
}

export class VoiceDirector {
  constructor({ rand = Math.random, frequentException = null } = {}) {
    this.rand = rand;
    this.frequentException = frequentException;
    // when each knight may say each line again (its cooldown, some of them a spread), and how often this life
    this.readyAt = new Map();
    this.thisLife = new Map();
    this.lastLine = new Map();
    this.lastSpoke = new Map();
    this.lastSentence = new Map();
    this.lastSentenceLine = new Map();
    // what each knight is saying now, and the one sentence being heard anywhere ({ speaker, line, priority, until })
    this.speaking = new Map();
    this.sentence = null;
    // line -> { tried, said }: how often each line has been asked for and how often said (for telling why a line is
    // never heard: voiceReport)
    this.stats = new Map();
    this.choruses = new Map();
    this.suppressions = []; // [{ x, z, radius: 18, until, killerId }]
    // knights giving a speech nothing may interrupt (voiceLecture.mjs): speaker -> its line
    this.protectedSpeakers = new Map();
  }

  /**
   * `speaker` is giving `line`, a speech nothing may interrupt: until release() he says nothing else, whatever its
   * rank, and nobody else's line cuts it, silences it or waits for it. Returns how long (seconds from `now`) the word
   * already in his mouth has left.
   */
  protect(speaker, line, now = 0) {
    const own = this.speaking.get(speaker);
    this.protectedSpeakers.set(speaker, line);
    return own ? Math.max(0, own.until - now) : 0;
  }

  release(speaker) { this.protectedSpeakers.delete(speaker); }

  setFrequentException(line) {
    this.frequentException = line;
  }

  cancelSuppression(speaker = null) {
    if (speaker === null) this.suppressions = [];
    else this.suppressions = this.suppressions.filter((s) => s.killerId !== speaker);
  }

  reset() {
    this.readyAt.clear();
    this.thisLife.clear();
    this.lastLine.clear();
    this.lastSpoke.clear();
    this.lastSentence.clear();
    this.lastSentenceLine.clear();
    this.speaking.clear();
    this.sentence = null;
    this.stats.clear();
    this.choruses.clear();
    this.suppressions = [];
    this.protectedSpeakers.clear();
  }

  beginChorus(id, speakers, now) {
    for (const [key, group] of this.choruses) if (now > group.until) this.choruses.delete(key);
    if (!id || this.choruses.has(id) || new Set(speakers).size < 2) return false;
    if (this.sentence && now < this.sentence.until && this.sentence.priority >= STATE && !speakers.includes(this.sentence.speaker)) return false;
    this.choruses.set(id, {speakers:new Set(speakers), until:now+10});
    return true;
  }

  /**
   * Whether `speaker` says `line` at `now` (seconds), and what it cuts: null (nothing is said), or { stop: [speakers
   * whose line this one cuts off] }. duration: how long the take will run (from `now`, any delay included).
   * chanceScale softens (or, for a fitting moment, raises) a line's chance. force: the moment demands it (the
   * squire's answer): no odds, no cooldown and no gap, though it still waits its turn by rank. cry: said as an
   * ultimate's cry (a cry's moment: voiceLines.mjs), whatever line it is: forced, at the rank of state, cutting a lesser line. Voice is
   * presentation only: nothing in the game waits on a line, and nothing here waits on anything.
   */
  consider(line, speaker, now, { chanceScale = 1, duration = MOUTH_BUSY_SEC, force = false, cry = false, earned = false, opening = false, chorus = null, source = null, rand = null, disruptedSpeaker = null, partIndex = null, highPriority = false } = {}) {
    // (a knight in the middle of his lecture has nothing else to say, and the lecture is never said as a line)
    if (this.protectedSpeakers.has(speaker) || VOICE_LINES[line]?.lecture) return null;
    this.suppressions = this.suppressions.filter((s) => now < s.until);
    if (line !== 'notRightNow' && source) {
      const sx = source.x ?? 0, sz = source.z ?? 0;
      if (this.suppressions.some((s) => Math.hypot(sx - s.x, sz - s.z) <= s.radius)) return null;
    }
    const coordinated = line === 'defeat' && this.choruses.get(chorus)?.speakers.has(speaker) && now < this.choruses.get(chorus).until;
    if (coordinated) force = true;
    const base = VOICE_LINES[line];
    if (!base) return null;
    const targetSpeech = line === 'silentTreatment' && disruptedSpeaker && disruptedSpeaker !== speaker ? this.speaking.get(disruptedSpeaker) : null;
    const validDisruption = Boolean(targetSpeech && now < targetSpeech.until && VOICE_LINES[targetSpeech.line]?.kind === 'sentence' && (targetSpeech.priority ?? CONTEXT) <= CONTEXT);
    if (line === 'silentTreatment' && !validDisruption) return null;
    const stat = this.stats.get(line) ?? { tried: 0, said: 0 };
    this.stats.set(line, stat);
    stat.tried += 1;
    // earned: the next part of a line already begun, or the answer a scene has led up to (voiceScenes.mjs): no odds, no
    // cooldown, no gap, and it cuts a passing line (never a line of state)
    // opening: the first part of a scene that begins on something done (the Sunder sentence, at its first slam): the
    // line's own odds, cooldown and once-a-life, but it takes the voice as a part does
    const part = earned || opening;
    const notRightNow = line === 'notRightNow';
    const rule = notRightNow
      ? { ...base, priority: STATE + 1, interrupts: true }
      : cry
        ? { ...base, priority: STATE, interrupts: true }
        : part
          ? { ...base, priority: Math.max(base.priority, EARNED), interrupts: true }
          : highPriority
            ? { ...base, priority: Math.max(base.priority, EARNED), interrupts: true }
            : base;
    if (cry || earned) force = true;
    const priority = rule.priority ?? (rule.interrupts ? STATE : rule.kind === 'sentence' ? CONTEXT : EXERTION);
    const key = `${speaker}:${line}`;
    const familyKey = rule.family ? `${speaker}:family:${rule.family}` : null;
    if (!force && now < (this.readyAt.get(key) ?? -Infinity)) return null;
    if (!force && familyKey && now < (this.readyAt.get(familyKey) ?? -Infinity)) return null;
    if (!force && rule.apart?.some((like) => now - (this.lastLine.get(`${speaker}:${like}`) ?? -Infinity) < APART_SEC)) return null;
    if (!force && rule.perLife && (this.thisLife.get(key) ?? 0) >= rule.perLife) return null;
    // never over one's own line, unless this one matters more
    const own = this.speaking.get(speaker);
    const ownBusy = Boolean(own) && now < own.until;
    // (the next part of the line he is saying follows on from the part before it: its tail gives way)
    const followsOn = earned && ownBusy && own.line === line;
    // (and a scene's part takes the voice from his own ultimate's cry: what has been earned outranks what is announced)
    const overCry = part && ownBusy && own.cry;
    const whyIsThisFireInterrupt = line === 'whyIsThisFire' && ownBusy && own.priority <= EXERTION;
    const ownWasLaughing = line === 'laughToScream' && ownBusy && isLaughingEntry(own, now);
    if (ownBusy && priority <= own.priority && !followsOn && !overCry && !coordinated && !whyIsThisFireInterrupt && !ownWasLaughing) return null;
    if (!rule.interrupts && !ownWasLaughing && now - (this.lastSpoke.get(speaker) ?? -Infinity) < MOUTH_BUSY_SEC && !(ownBusy && priority > own.priority)) return null;
    const sentence = rule.kind === 'sentence';
    const subtitled = sentence || Boolean(rule.subtitle);
    // one sentence/caption heard at a time: another knight's is let finish, unless this one matters more
    let other = subtitled && this.sentence && now < this.sentence.until && this.sentence.speaker !== speaker ? this.sentence : null;
    if (other && notRightNow && source && other.source) {
      const sx = source.x ?? 0, sz = source.z ?? 0;
      const ox = other.source.x ?? 0, oz = other.source.z ?? 0;
      if (Math.hypot(ox - sx, oz - sz) > 18) {
        other = null;
      }
    }
    if (other && other.line === 'notRightNow' && source && other.source) {
      const sx = source.x ?? 0, sz = source.z ?? 0;
      const ox = other.source.x ?? 0, oz = other.source.z ?? 0;
      if (Math.hypot(ox - sx, oz - sz) > 18) {
        other = null;
      }
    }
    const canDisruptSpeaker = line === 'silentTreatment' && validDisruption && Boolean(other && other.speaker === disruptedSpeaker);
    if (other && priority <= other.priority && !(priority >= STATE && other.subtitleOnly) && !(coordinated && other.chorus === chorus) && !canDisruptSpeaker) return null;
    if (!force && sentence && !rule.interrupts && now - (this.lastSentence.get(speaker) ?? -Infinity) < SENTENCE_GAP) return null;
    let odds = rule.chance * chanceScale;
    if (!force && sentence && line !== this.frequentException) {
      const last = this.lastSentenceLine.get(line) ?? -Infinity;
      const elapsed = now - last;
      if (elapsed < 60) {
        odds *= Math.max(0.35, Math.min(1.0, elapsed / 60));
      }
    }
    if (!force && (rand ? rand() : this.rand()) >= odds) return null;
    const stop = [];
    if (ownBusy) stop.push(speaker);
    if (other && !(coordinated && other.chorus === chorus) && !notRightNow) {
      stop.push(other.speaker);
      this.speaking.delete(other.speaker);
    }
    if (line === 'silentTreatment' && validDisruption) {
      if (!stop.includes(disruptedSpeaker)) stop.push(disruptedSpeaker);
      this.speaking.delete(disruptedSpeaker);
      if (this.sentence && this.sentence.speaker === disruptedSpeaker) {
        this.sentence = null;
      }
    }
    if (line === 'notRightNow') {
      const sx = source?.x ?? 0, sz = source?.z ?? 0;
      this.suppressions.push({ x: sx, z: sz, radius: 18, until: now + Math.max(0, duration) + 2.0, killerId: speaker });
      for (const [otherSpeaker, otherEntry] of this.speaking.entries()) {
        if (otherSpeaker !== speaker) {
          const ox = otherEntry.source?.x ?? sx, oz = otherEntry.source?.z ?? sz;
          if (Math.hypot(ox - sx, oz - sz) <= 18) {
            if (!stop.includes(otherSpeaker)) stop.push(otherSpeaker);
            this.speaking.delete(otherSpeaker);
          }
        }
      }
      if (this.sentence && this.sentence.speaker !== speaker) {
        const ox = this.sentence.source?.x ?? sx, oz = this.sentence.source?.z ?? sz;
        if (Math.hypot(ox - sx, oz - sz) <= 18) {
          if (!stop.includes(this.sentence.speaker)) stop.push(this.sentence.speaker);
          this.speaking.delete(this.sentence.speaker);
          this.sentence = null;
        }
      }
    }
    stat.said += 1;
    this.lastLine.set(key, now);
    const [least, most] = Array.isArray(rule.cooldown) ? rule.cooldown : [rule.cooldown, rule.cooldown];
    const readyAtTime = now + (most > least ? least + (most - least) * (rand ? rand() : this.rand()) : least);
    this.readyAt.set(key, readyAtTime);
    if (familyKey) this.readyAt.set(familyKey, readyAtTime);
    if (rule.perLife) this.thisLife.set(key, (this.thisLife.get(key) ?? 0) + 1);
    this.lastSpoke.set(speaker, now);
    const effectiveDuration = ownWasLaughing ? Math.max(0.4, Math.max(0, duration) - 1.2) : Math.max(0, duration);
    const entry = {
      speaker, line, priority, source, until: now + effectiveDuration,
      ...(cry ? { cry: true } : {}), ...(coordinated ? { chorus } : {}),
      ...(Number.isInteger(partIndex) ? { part: partIndex } : {}),
      ...(!sentence && rule.subtitle ? { subtitleOnly: true } : {}),
    };
    this.speaking.set(speaker, entry);
    if (subtitled) {
      if (sentence) {
        this.lastSentenceLine.set(line, now);
        this.lastSentence.set(speaker, now);
      }
      if (coordinated && this.sentence?.chorus === chorus) entry.until = Math.max(entry.until, this.sentence.until);
      this.sentence = entry;
    }
    return { stop, ...(ownWasLaughing ? { screamOnly: true } : {}) };
  }

  /** Whether `speaker` says `line` at `now` (as consider, for callers that cut nothing). */
  allow(line, speaker, now, options = {}) {
    return Boolean(this.consider(line, speaker, now, options));
  }

  /** A knight lives again (a respawn; every knight, for a new match): lines kept to once a life may be said again. */
  newLife(speaker = null) {
    if (speaker === null) this.thisLife.clear();
    for (const key of [...this.thisLife.keys()]) if (key.startsWith(`${speaker}:`)) this.thisLife.delete(key);
    this.cancelSuppression(speaker);
  }

  /** `speaker` is still saying `line` (a part that goes round and round), until `until`: false if he no longer is. */
  sustain(speaker, line, now, until) {
    if (this.protectedSpeakers.has(speaker) || this.saying(speaker, now) !== line) return false;
    const own = this.speaking.get(speaker);
    own.until = Math.max(own.until, until);
    this.lastSpoke.set(speaker, now);
    this.lastSentence.set(speaker, now);
    return true;
  }

  /** The line `speaker` is saying at `now` (its id), or null. */
  saying(speaker, now) {
    if (this.protectedSpeakers.has(speaker)) return this.protectedSpeakers.get(speaker);
    const own = this.speaking.get(speaker);
    return own && now < own.until ? own.line : null;
  }

  /**
   * Whether `speaker` could begin a line of his own at `now` without waiting on anyone: his mouth free, and nobody
   * else's sentence being heard. For a scene's line weighed once (voiceScenes.mjs): it is weighed only when it could
   * be said, so its one roll is never spent on a mouth that was busy.
   */
  canBegin(speaker, now) {
    if (this.saying(speaker, now)) return false;
    if (now - (this.lastSpoke.get(speaker) ?? -Infinity) < MOUTH_BUSY_SEC) return false;
    return !(this.sentence && now < this.sentence.until && this.sentence.speaker !== speaker);
  }

  /** How long ago `speaker` last said a sentence (Infinity if never): for lines that answer one. */
  sentenceAgo(speaker, now) {
    return now - (this.lastSentence.get(speaker) ?? -Infinity);
  }
}

/**
 * Every Spellblade wears the same helm, but no two sound quite alike: a steady pitch per player, within about two
 * thirds of a semitone either way (a wider spread took the words with it). The rest of what makes another knight
 * sound like another man (his grit, his helm's ring) is his timbre: voiceTimbre.mjs.
 */
export function voiceRate(playerId) {
  return OTHER_KNIGHTS.of(playerId).rate;
}

