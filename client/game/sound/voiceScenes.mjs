// The Spellblade's longer scenes: lines that take more than one moment to happen, each part said only when the game
// has earned it. Nothing here waits on a line and nothing in the game waits on any of it: these are a little memory
// and some clocks, fed with what happens (the host's events and the knights as last seen), that say a part when its
// time has come and let the whole thing drop the moment it has stopped making sense.
//
//   The final duel. Rarely, as a fresh encounter opens (voiceMoments: `worthyFoe`), a knight declares that he has
//   sought a worthy challenger all his life. His foe then says one ordinary remark of their own (an existing line
//   marked `reply`: never one written for the joke, a death line, a cry or another setup; if they have nothing fit to
//   say, or cannot be heard, the scene ends there). He answers: "...The quest continues." The fight goes on, and for a
//   few seconds a verdict is open on that same foe: if he then fells them quickly and at little cost, he complains to
//   the herald. If he is felled, or hurt much, or it takes too long, there is no complaint. The game decides the joke.
//
//   The Sunder sentence. Rarely (one roll for each Sunder), from that Sunder's first slam into the ground, he says a
//   sentence a word to a slam: every Sundering swing after it is the next word, hit or miss. If he stops swinging for
//   longer than the chain's own pace allows, the sentence is dropped for the rest of that Sunder. A foe felled once it
//   is nearly said gets "Thank. You." in place of whatever was left of it.
//
//   The trick. Rarely, the moment a blow he survives leaves him low, he says "Wait, wait!!...". If he then gets away
//   with it (his health seen to come back, well out of danger), he laughs and says he tricked them: the panic was the
//   plan all along. Felled first, there is no trick, and he is likelier to protest that he is a knight (deathMoment
//   `planFailed`). Once weighed, it is not weighed again until he has been well clear of low (his health hovering at the
//   edge never stammers it out twice).
//
//   Heavy now. Once a Sunder, at its first slam swung after its cry is over (his mouth free), unless its sentence has
//   begun: one roll, "This sword is heavy now!!". The cry is never cut for it, and it is never weighed twice a Sunder.
//
//   The Spellblade. Once a Spells & Chivalry, as soon as that activation has seen both a spell cast and a sword swung
//   (and his mouth is free): one roll, the setup and its payoff, one recording subtitled a beat at a time.
//
//   That should stop you. Raising his guard against a foe close by and swinging at him (never a guard tapped up and
//   down: it must have been down a moment first), now and then: "There! That should stop you." The claim stands for
//   a moment; if that same guard is broken while it stands, "That did not stop you!" has been earned. The guard let
//   down, the threat gone or fallen, or the moment passed: the claim is forgotten, nothing more said.
//
//   My sainthood. Once a match for each such foe, facing another knight whose banner flies the herald of St. Perry the
//   Plain (never one he flies himself, never a teammate's): he objects. If he then parries that same knight's blade
//   while the objection stands, "Prepare for the Perry!" has been earned. No parry, no Perry.
//
//   Three strikes. Rarely, at his first sword blow on a foe in a fresh encounter (both whole), he declares that three
//   strikes will make them flee. Then each blow of his sword that lands on that same foe, and leaves them standing,
//   counts: one when the declaration has been said, the next when the count before it has been said ("One! And
//   done-", "Two!...", "Three!.. where's the flee?"), and a fourth, if they are still standing for it, is his
//   astonishment. The foe falling, either of them falling, a stretch with no blow landing, or the foe leaving: over.
//
//   The comeback. Now and then, back on his feet after a losing run, he declares that his comeback begins now. Felled
//   again without a kill, he restates it as he gets up: "Now..."; and once more if it happens again (the same take).
//   A kill of his while it stands is what he always knew ("I always knew that I thought this would happen."), and it
//   is over. Felled a third time, it is not restated again: it simply ends, as it does if nothing comes of it for a
//   while. Each word only follows one that was really said.
//
//   The brief nap. Rarely, felled in a match that goes on (never with a comeback under way), he says he shall return
//   after a brief nap; on his return from that same fall, "It was brief." Only then: no return, no remark.
//
// say(line, speaker, options) is the voice's (VoiceBank through the runtime): false, or { seconds, delay } when it was
// said. `earned` marks a part that has earned its turn (no odds, no cooldown; it still gives way to a line of state).
// free(speaker): whether he could begin a line now without waiting on anyone (a line weighed once is weighed only
// then). Times are the host's (seconds). Pure but for its memory and `say`, so it is tested.

import { HEALTH_REGEN } from '../../../shared/src/combat.mjs';
import { REPLY_LINES, VOICE_LINE_LIST, voiceLine } from './voiceLines.mjs';

/** Deterministic pseudo-random roll [0, 1) derived from an authoritative event. */
export function eventDeterministicRoll(event, salt = '') {
  const key = `${event?.killerId ?? ''}:${event?.victimId ?? ''}:${Math.round((event?.at ?? 0) * 1000)}:${salt}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909) >>> 0;
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

// the line that waits for a scene's moment (the declarations say which: voiceLines.mjs)
const lineFor = (tag) => VOICE_LINE_LIST.find((line) => !line.coming && line.triggers[tag] > 0)?.id ?? null;
const LINES = Object.freeze({
  duel: lineFor('worthyFoe'),               // its second part is the answer ("...The quest continues.")
  herald: lineFor('challengerBrief'),
  sentence: lineFor('sunderSentence'),
  thanks: lineFor('sunderSentenceKill'),
  trick: lineFor('regenWait'),
  heavy: lineFor('sunderHeavy'),
  spellblade: lineFor('chivalryShown'),
  guard: lineFor('guardClaim'),
  sainthood: lineFor('sainthoodClaimed'),
  strikes: lineFor('strikeCount'),
  comeback: lineFor('comebackRun'),
  // (the comeback's payoff is an old line of his, said here as earned: it keeps its own moments too)
  knew: 'alwaysKnew',
  nap: lineFor('napFall'),
  foundIt: lineFor('foundDisablePayoff') ?? 'foundDisablePoint',
  shaken: lineFor('handshakePayoff') ?? 'handshakePayoff',
  tranquilizerAsleep: lineFor('tranquilizerPayoff') ?? 'tranquilizerAsleep',
  enjoyRestAha: 'enjoyRestV1',
  shameOpen: lineFor('shameOpening') ?? 'haveYouNoShame',
  shameAns: lineFor('shameAnswer') ?? 'notOnMe',
  shamePay: lineFor('shamePayoff') ?? 'thenLetMeHaveIt',
  waitIStabbedV1: 'waitIStabbedYouV1',
  waitIStabbedV2: 'waitIStabbedYouV2',
  dieOverThere: 'dieOverThereOrHere',
});

export const SCENES = Object.freeze({
  waitIStabbed: Object.freeze({
    expirySec: 8,          // short window to land the sword hit on that same opponent
    payoffAfter: 0.1,      // immediate payoff when sword hit lands
  }),
  dieOverThere: Object.freeze({
    expirySec: 15,         // window during pursuit / displacement
    payoffAfter: 0.35,     // beat after the kill, before "Here it is!"
  }),
  shame: Object.freeze({
    answerAfter: 0.35,     // after Knight A finishes "Have you no shame!?"
    payoffAfter: 0.35,     // after Knight B finishes "Not on me!"
    maxDistance: 18,       // both knights must remain within hearing range
    expirySec: 12,
  }),
  tranquilizer: Object.freeze({
    expirySec: 25,
    payoffAfter: 0.35,
  }),
  troubleshoot: Object.freeze({
    expirySec: 20,
    payoffAfter: 0.35,
  }),
  handshake: Object.freeze({
    expirySec: 10,
    payoffAfter: 0.25,
  }),
  finalDuel: Object.freeze({
    replyAfter: 0.4,       // after the declaration ends, before the foe's remark
    questAfter: 0.35,      // after the remark ends, before "...The quest continues."
    verdictSec: 8,         // the foe must fall within this long of that...
    verdictHurt: 22,       // ...and he must have taken no more than this meanwhile
    heraldAfter: 0.7,      // a beat after they fall, before the complaint
  }),
  sunderSentence: Object.freeze({
    graceSec: 2.6,         // no Sundering swing for this long: the sentence is dropped (a step or a jump between two is not)
    thanksAfter: 0.3,      // a beat after the foe falls, before "Thank. You."
    thanksFrom: 9,         // "Thank. You." once this many words are said (as far as "For.")
  }),
  regenTrick: Object.freeze({
    low: 30,               // "Wait, wait!!..." as a blow he survives takes him to this or below...
    rearm: 60,             // ...weighed again only once he has been back above this
    recovered: 55,         // the reveal: his health come back up to this (regenerated out of danger)
    giveUpSec: 25,         // the reveal is waited for this long at most
  }),
  guardClaim: Object.freeze({
    downSec: 0.4,          // the guard down at least this long before it went up (no tapping)
    reach: 3.5,            // a threat: a foe this near swinging at him (or Sundering)
    standsSec: 2.5,        // the claim stands this long
    graceSec: 0.35,        // the guard seen let down this long without a break heard of: let down, not broken
    gone: 6,               // the threat this far off: gone
    payoffAfter: 0.25,     // a beat after the break, before "That did not stop you!"
  }),
  sainthood: Object.freeze({
    emblem: 'st_perry_the_plain',
    near: 10,              // the herald this near, and no nearer than it takes to read it...
    facing: 0.8,           // ...and before him (the cosine of how far off his gaze it is)
    standsSec: 20,         // the objection stands this long for a parry to answer it
    payoffAfter: 0.05,     // on the parry itself
  }),
  threeStrikes: Object.freeze({
    staleSec: 6,           // no counted blow for this long: the confrontation is over
    gone: 10,              // the foe this far off: gone
    after: 0.12,           // each count a moment after its blow lands
  }),
  comeback: Object.freeze({
    after: 0.9,            // on his feet a moment before "Now..."
    corrections: 2,        // restated at most this often: felled again after that, it simply ends
    knewAfter: 0.6,        // a beat after his kill, before "I always knew..."
    expireSec: 180,        // nothing come of it this long after its last word: it is over
  }),
  briefNap: Object.freeze({
    after: 0.7,            // on his feet a moment before "It was brief."
    waitSec: 6,            // his return waited for this long past when it was due
  }),
});

export class VoiceScenes {
  constructor({ say = () => false, rand = null, free = () => true } = {}) {
    this.say = say;
    this.rand = rand;
    this.free = free;
    this.duels = new Map();       // speaker -> { foe, stage, at, until, hurt }
    this.sentences = new Map();   // speaker -> { state: 'waiting' | 'running' | 'over', index, lastAt }
    this.tricks = new Map();      // knight -> { saidAt, hurtAt, lowest, done }: "Wait, wait!!..." said, the reveal waited for
    this.weighed = new Set();     // knights whose fall to low has been weighed (until they are well clear of it)
    this.heavy = new Map();       // speaker -> 'waiting' | 'weighed': this Sunder's "heavy now"
    this.chivalry = new Map();    // speaker -> { spell, sword, weighed }: what this Chivalry has shown
    this.guards = new Map();      // speaker -> { foe, until, releasedAt }: "That should stop you." standing
    this.guarding = new Map();    // knight -> { up, since }: their guard as last seen
    this.counts = new Map();      // speaker -> { foe, count, freeAt, lastAt }: the strikes being counted
    this.comebacks = new Map();   // speaker -> { corrections, awaiting, lastAt }: a comeback declared, and restated
    this.naps = new Map();        // speaker -> { until }: a nap announced as he fell, his return waited for
    this.troubleshoot = new Map(); // speaker -> { targetId, until }: "Where do I have to hit you..." setup
    this.handshakes = new Map();   // speaker -> { targetId, until }: "Hand shake? This hand will shake you..." setup
    this.tranquilizers = new Map(); // speaker -> { targetId, until }: "Which one of these arrows..." setup
    this.shameScenes = new Map();  // speaker -> { foe, stage, at, expiryAt }: "Have you no shame!?" scene
    this.waitStabbed = new Map();  // speaker -> { targetId, line, at, until, readyAt }: "Wait a minute. Ha! I stabbed you!" scene
    this.sainthoods = new Map(); // speaker -> { foe, from, until }: the herald objected to, a parry of its bearer awaited
    this.saintsSeen = new Set(); // `speaker>foe` already weighed this match
    this.dieOverThere = new Map(); // speaker -> { targetId, at, until }: "Would you like to die over there..." scene
  }

  /** A new match: nothing carries over. */
  reset() {
    this.duels.clear();
    this.sentences.clear();
    this.tricks.clear();
    this.weighed.clear();
    this.heavy.clear();
    this.chivalry.clear();
    this.guards.clear();
    this.guarding.clear();
    this.counts.clear();
    this.comebacks.clear();
    this.naps.clear();
    this.troubleshoot.clear();
    this.handshakes.clear();
    this.tranquilizers.clear();
    this.shameScenes.clear();
    this.waitStabbed.clear();
    this.dieOverThere.clear();
    this.sainthoods.clear();
    this.saintsSeen.clear();
  }

  // ------------------------------------------------------------------------------------------------ the shame dialogue

  shameDeclared(speaker, foe, at, seconds = 0) {
    if (!speaker || !foe || speaker === foe) return;
    this.shameScenes.set(speaker, { foe, stage: 'declared', at: at + seconds + SCENES.shame.answerAfter, expiryAt: at + SCENES.shame.expirySec });
  }

  shameSpeaking(speaker) {
    for (const [spk, s] of this.shameScenes) {
      if (spk === speaker || s.foe === speaker) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------------------------------------ the final duel

  /** The declaration was said by `speaker` to `foe` (it runs `seconds` from `at`): the scene is open. */
  duelDeclared(speaker, foe, at, seconds = 0) {
    if (!speaker || !foe) return;
    this.duels.set(speaker, { foe, stage: 'declared', at: at + seconds + SCENES.finalDuel.replyAfter, hurt: 0 });
  }

  /** Whether `speaker` is in the spoken part of a final duel (declaring, being answered, or answering). */
  duelSpeaking(speaker) {
    const duel = this.duels.get(speaker);
    return Boolean(duel) && (duel.stage === 'declared' || duel.stage === 'answered');
  }

  // -------------------------------------------------------------------------------------------- the Sunder sentence

  /** A Sunder has taken hold: its sentence may begin at its first slam (one roll, there). */
  sunderBegan(speaker) {
    if (!speaker) return;
    this.sentences.set(speaker, { state: 'waiting', index: 0, lastAt: null });
    this.heavy.set(speaker, 'waiting');
  }

  /**
   * The Sunder is over. A sentence that never began will not; one being said may still have the last slams of the chain
   * he was in (they are swung as slams: each is still its word), and stops with them.
   */
  sunderEnded(speaker) {
    const sentence = this.sentences.get(speaker);
    if (sentence && sentence.state !== 'running') this.sentences.delete(speaker);
    this.heavy.delete(speaker);
  }

  /** `speaker`'s Sundering blade was driven into the ground (a genuine slam): the first of them may begin the sentence. busy: seconds from then that he can swing nothing (a great Sunder's going round). */
  groundSlam(speaker, at, busy = 0) {
    const sentence = this.sentences.get(speaker);
    if (!sentence || sentence.state !== 'waiting') return;
    // (the one roll: the line's own odds and cooldown, as any line's; begun, it takes the voice, even from the cry
    // that called the Sunder)
    const said = this.say(LINES.sentence, speaker, { part: 0, opening: true, ultimate: true });
    sentence.state = said ? 'running' : 'over';
    sentence.index = said ? 1 : 0;
    sentence.lastAt = at + busy;
    // (a sentence begun is this Sunder's speech: nothing about the weight of it)
    if (said) this.heavy.set(speaker, 'weighed');
  }

  /**
   * `speaker` swung a Sundering slam (hit or miss): the next word, if the sentence is running and they have kept on;
   * or, the sentence never begun, the weight of it remarked on (once a Sunder, at the first slam his mouth is free for).
   */
  slamSwung(speaker, at, busy = 0) {
    const sentence = this.sentences.get(speaker);
    if (this.heavy.get(speaker) === 'waiting' && (!sentence || sentence.state === 'over') && this.free(speaker)) {
      this.heavy.set(speaker, 'weighed');
      // (its own odds and cooldown; the cry's gap between sentences is the Sunder's own, not a reason to keep quiet)
      this.say(LINES.heavy, speaker, { opening: true, ultimate: true });
    }
    if (!sentence || sentence.state !== 'running') return;
    if (at - sentence.lastAt > SCENES.sunderSentence.graceSec) {
      sentence.state = 'over';
      return;
    }
    const words = voiceLine(LINES.sentence)?.parts?.length ?? 0;
    if (sentence.index >= words) return;
    this.say(LINES.sentence, speaker, { part: sentence.index, earned: true });
    sentence.index += 1;
    sentence.lastAt = at + busy;
    if (sentence.index >= words) sentence.state = 'said';
  }

  /** Whether `speaker`'s Sunder sentence is being said (their ordinary swing lines keep quiet under it). */
  sentenceRunning(speaker, at = null) {
    const sentence = this.sentences.get(speaker);
    if (!sentence || sentence.state !== 'running') return false;
    return at === null || at - sentence.lastAt <= SCENES.sunderSentence.graceSec;
  }

  // --------------------------------------------------------------------------------------------------- the Spellblade

  /** A Spells & Chivalry has taken hold: what it shows of sword and sorcery is counted from here. */
  chivalryBegan(speaker) {
    if (speaker) this.chivalry.set(speaker, { spell: false, sword: false, weighed: false });
  }

  /** It is over. */
  chivalryEnded(speaker) {
    this.chivalry.delete(speaker);
  }

  /**
   * `speaker` used one half of his name during it: 'spell' (a spell cast) or 'sword' (a swing). Both shown, the line is
   * weighed once (when his mouth is free: until then, each use tries again).
   */
  chivalryUsed(speaker, half) {
    const shown = this.chivalry.get(speaker);
    if (!shown || shown.weighed || !['spell', 'sword'].includes(half)) return;
    shown[half] = true;
    if (!shown.spell || !shown.sword || !this.free(speaker)) return;
    shown.weighed = true;
    this.say(LINES.spellblade, speaker, { opening: true, ultimate: true });
  }

  // -------------------------------------------------------------------------------------------- that should stop you

  // guards as they go up: one raised against a foe close by and swinging at him (after being down a moment) is the
  // claim's moment; a claim standing is forgotten if the guard is let down, the threat goes or falls, or time passes
  #guards(now, knights) {
    const rule = SCENES.guardClaim;
    const byId = new Map(knights.filter((k) => k?.id).map((k) => [k.id, k]));
    for (const knight of byId.values()) {
      const up = knight.alive !== false && Boolean(knight.guarding);
      const was = this.guarding.get(knight.id) ?? { up: false, since: -Infinity };
      if (up !== was.up) this.guarding.set(knight.id, { up, since: now });
      if (up && !was.up && now - was.since >= rule.downSec && !this.guards.has(knight.id)) {
        const foe = this.#threat(knight, knights);
        if (foe && this.say(LINES.guard, knight.id, { part: 0 })) this.guards.set(knight.id, { foe: foe.id, until: now + rule.standsSec, releasedAt: null });
      }
    }
    for (const [speaker, claim] of [...this.guards]) {
      const me = byId.get(speaker);
      const foe = byId.get(claim.foe);
      if (!me || me.alive === false) { this.guards.delete(speaker); continue; }
      if (!me.guarding) claim.releasedAt ??= now;
      const away = foe?.position && me.position ? Math.hypot(foe.position.x - me.position.x, foe.position.z - me.position.z) : 0;
      if (now > claim.until || !foe || foe.alive === false || away > rule.gone || (claim.releasedAt !== null && now - claim.releasedAt > rule.graceSec)) this.guards.delete(speaker);
    }
  }

  // the herald of St. Perry the Plain on somebody else: weighed once for each such foe, when his mouth is free
  #saints(now, knights) {
    const rule = SCENES.sainthood, wearers = knights.filter((k) => k?.emblem === rule.emblem && k.alive !== false && k.position);
    for (const me of wearers.length ? knights : []) {
      if (!me?.position || me.alive === false || me.emblem === rule.emblem || this.sainthoods.has(me.id)) continue;
      const foe = wearers.find((k) => {
        if (k.id === me.id || (me.team && me.team === k.team) || this.saintsSeen.has(`${me.id}>${k.id}`)) return false;
        const dx = k.position.x - me.position.x, dz = k.position.z - me.position.z, d = Math.hypot(dx, dz);
        return d <= rule.near && (-Math.sin(me.yaw ?? 0) * dx - Math.cos(me.yaw ?? 0) * dz) >= rule.facing * d;
      });
      if (!foe || !this.free(me.id)) continue;
      this.saintsSeen.add(`${me.id}>${foe.id}`);
      const said = this.say(LINES.sainthood, me.id, { part: 0 });
      if (said) this.sainthoods.set(me.id, { foe: foe.id, from: now + (said.delay ?? 0) + (said.seconds ?? 0), until: now + rule.standsSec });
    }
    for (const [speaker, scene] of [...this.sainthoods]) {
      const alive = (id) => knights.some((k) => k?.id === id && k.alive !== false);
      if (now > scene.until || !alive(speaker) || !alive(scene.foe)) this.sainthoods.delete(speaker);
    }
  }

  /** A blade was parried (a `parry`): the Perry, if it was the herald's bearer and he has finished objecting. */
  parried(event) {
    const scene = this.sainthoods.get(event.defenderId);
    if (!scene || scene.foe !== event.attackerId || event.at < scene.from || event.at > scene.until) return;
    this.sainthoods.delete(event.defenderId);
    this.say(LINES.sainthood, event.defenderId, { part: 1, earned: true, delay: SCENES.sainthood.payoffAfter });
  }

  // a foe close by and swinging at him (or Sundering), as he raises his guard
  #threat(knight, knights) {
    if (!knight.position) return null;
    return knights.find((foe) => foe?.id !== knight.id && foe.alive !== false && foe.position
      && (foe.attackActive || (foe.ultimateState?.id === 'sunder' && foe.ultimateState.phase === 'active'))
      && Math.hypot(foe.position.x - knight.position.x, foe.position.z - knight.position.z) <= SCENES.guardClaim.reach) ?? null;
  }

  /** A guard broke (a `guardBreak`): if its knight had just claimed it would stop the threat, the claim is disproved. */
  guardBroken(event) {
    const claim = this.guards.get(event.defenderId);
    if (claim && event.at <= claim.until) {
      this.guards.delete(event.defenderId);
      this.say(LINES.guard, event.defenderId, { part: 1, earned: true, delay: SCENES.guardClaim.payoffAfter });
    }
    if (event.attackerId) this.troubleshootResolved(event.attackerId, event.defenderId, event.at);
  }

  /** A knight's balance broke (a `staggerBreak`): checks if troubleshooting attacker resolved the off switch. */
  staggerBroken(event) {
    if (event.by) this.troubleshootResolved(event.by, event.playerId, event.at);
  }

  // --------------------------------------------------------------------------------------------------- three strikes

  /** The count was declared by `speaker` to `foe` (it runs `seconds` from `at`): his blows on them are counted. */
  strikesDeclared(speaker, foe, at, seconds = 0) {
    if (!speaker || !foe) return;
    this.counts.set(speaker, { foe, count: 0, freeAt: at + seconds, lastAt: at });
  }

  // a blow of his sword on that foe, standing: the next count (once the one before is said); fallen: over
  #counted(event) {
    const count = this.counts.get(event.attackerId);
    if (!count || count.foe !== event.victimId || event.source !== 'sword' || !(event.amount > 0)) return;
    if (!(event.health > 0)) { this.counts.delete(event.attackerId); return; }
    if (event.at < count.freeAt) return;
    const said = this.say(LINES.strikes, event.attackerId, { part: count.count + 1, earned: true, delay: SCENES.threeStrikes.after });
    if (!said) { this.counts.delete(event.attackerId); return; }
    count.count += 1;
    count.lastAt = event.at;
    count.freeAt = event.at + (said.delay ?? 0) + (said.seconds ?? 0);
    const parts = voiceLine(LINES.strikes)?.parts?.length ?? 0;
    if (count.count >= parts - 1) this.counts.delete(event.attackerId);
  }

  #counts(now, knights) {
    for (const [speaker, count] of [...this.counts]) {
      const me = knights.find((k) => k?.id === speaker);
      const foe = knights.find((k) => k?.id === count.foe);
      const away = foe?.position && me?.position ? Math.hypot(foe.position.x - me.position.x, foe.position.z - me.position.z) : 0;
      if (now - Math.max(count.lastAt, count.freeAt) > SCENES.threeStrikes.staleSec || me?.alive === false || foe?.alive === false || away > SCENES.threeStrikes.gone) this.counts.delete(speaker);
    }
  }

  // ------------------------------------------------------------------------------------- the comeback, the brief nap

  /** The comeback was declared by `speaker` at `at` (its opening said): his falls are corrected from here. */
  comebackBegan(speaker, at) {
    if (speaker) this.comebacks.set(speaker, { corrections: 0, awaiting: false, lastAt: at });
  }

  /** A nap was announced by `speaker` as he fell at `at`, his return due at `respawnAt`: "It was brief." waits for it. */
  napTaken(speaker, at, respawnAt = at) {
    if (speaker) this.naps.set(speaker, { until: Math.max(at, respawnAt ?? at) + SCENES.briefNap.waitSec });
  }

  /**
   * A knight is back on their feet (a `respawn`): the word a scene has waiting for it, if any ("It was brief.", or the
   * comeback's "Now..."). Returns whether one was said (then nothing else is made of the return).
   */
  respawn(event) {
    const id = event.playerId;
    if (!id) return false;
    const nap = this.naps.get(id);
    if (nap) {
      this.naps.delete(id);
      if (event.at <= nap.until && this.say(LINES.nap, id, { part: 1, earned: true, delay: SCENES.briefNap.after })) return true;
    }
    const comeback = this.comebacks.get(id);
    if (!comeback?.awaiting) return false;
    if (!this.say(LINES.comeback, id, { part: 1, earned: true, delay: SCENES.comeback.after })) {
      this.comebacks.delete(id);
      return false;
    }
    comeback.awaiting = false;
    comeback.corrections += 1;
    comeback.lastAt = event.at;
    return true;
  }

  #comebacks(now, knights) {
    for (const [speaker, comeback] of [...this.comebacks]) {
      const here = knights.some((knight) => knight?.id === speaker);
      if (!here || now - comeback.lastAt > SCENES.comeback.expireSec) this.comebacks.delete(speaker);
    }
    for (const [speaker, nap] of [...this.naps]) if (now > nap.until) this.naps.delete(speaker);
  }

  // ---------------------------------------------------------------------------------------------------- what happens

  /** A blow landed (a `damage` event). */
  damage(event) {
    const { victimId, attackerId, at } = event;
    if (!(event.amount > 0) || !victimId) return;
    this.#lowBlow(event);
    this.#counted(event);
    // waitIStabbed payoff: damaging sword or riposte contact on that same opponent
    if (attackerId && (event.source === 'sword' || event.source === 'riposte') && !event.blocked && !event.parried) {
      const scene = this.waitStabbed.get(attackerId);
      if (scene && scene.targetId === victimId && at <= scene.until && at >= scene.readyAt) {
        this.waitStabbed.delete(attackerId);
        this.say(scene.line, attackerId, { part: 1, earned: true, delay: SCENES.waitIStabbed.payoffAfter });
      }
    }
    // the verdict: what he takes while it is open counts against it
    const duel = this.duels.get(victimId);
    if (duel?.stage === 'verdict' && attackerId && attackerId !== victimId) {
      duel.hurt += event.amount;
      if (duel.hurt > SCENES.finalDuel.verdictHurt) this.duels.delete(victimId);
    }
  }

  /**
   * A knight fell (a `death` event). Returns what it means for the voice: { planFailed: the fallen was waiting on an
   * announced plan; victor: true when a scene has the victor's next words (the ordinary victor's lines keep quiet);
   * comeback: the fallen has a comeback under way (his fall is its, and he takes no nap) }.
   */
  death(event) {
    const { victimId, at } = event;
    const killerId = event.killerId && event.killerId !== victimId ? event.killerId : null;
    const trick = this.tricks.get(victimId);
    const planFailed = Boolean(trick) && !trick.done;
    this.tricks.delete(victimId);
    this.weighed.delete(victimId);
    // the fallen's own scenes end with them
    this.duels.delete(victimId);
    this.sentences.delete(victimId);
    this.heavy.delete(victimId);
    this.chivalry.delete(victimId);
    this.guards.delete(victimId);
    this.counts.delete(victimId);
    for (const [speaker, count] of [...this.counts]) if (count.foe === victimId) this.counts.delete(speaker);
    this.troubleshoot.delete(victimId);
    this.handshakes.delete(victimId);
    for (const [speaker, scene] of [...this.handshakes]) if (scene.targetId === victimId) this.handshakes.delete(speaker);
    this.tranquilizers.delete(victimId);
    this.waitStabbed.delete(victimId);
    for (const [speaker, scene] of [...this.waitStabbed]) if (scene.targetId === victimId) this.waitStabbed.delete(speaker);
    this.dieOverThere.delete(victimId);
    let victor = false;
    const activeTranquilizer = killerId ? this.tranquilizers.get(killerId) : null;
    if (activeTranquilizer && activeTranquilizer.targetId === victimId && at <= activeTranquilizer.until) {
      this.tranquilizers.delete(killerId);
      const roll = this.rand ? this.rand() : (event?.at != null ? eventDeterministicRoll(event, 'tranquilizerPayoff') : Math.random());
      const payoffLine = roll < 0.25 ? LINES.enjoyRestAha : LINES.tranquilizerAsleep;
      if (this.say(payoffLine, killerId, { earned: true, delay: SCENES.tranquilizer.payoffAfter })) victor = true;
    } else {
      for (const [speaker, scene] of [...this.tranquilizers]) if (scene.targetId === victimId) this.tranquilizers.delete(speaker);
    }
    const activeTroubleshoot = killerId ? this.troubleshoot.get(killerId) : null;
    if (activeTroubleshoot && activeTroubleshoot.targetId === victimId && at <= activeTroubleshoot.until) {
      this.troubleshoot.delete(killerId);
      if (this.say(LINES.foundIt, killerId, { earned: true, delay: SCENES.troubleshoot.payoffAfter })) victor = true;
    } else {
      for (const [speaker, scene] of [...this.troubleshoot]) if (scene.targetId === victimId) this.troubleshoot.delete(speaker);
    }
    const activeDieOverThere = killerId ? this.dieOverThere.get(killerId) : null;
    if (activeDieOverThere && activeDieOverThere.targetId === victimId && at <= activeDieOverThere.until) {
      this.dieOverThere.delete(killerId);
      if (this.say(LINES.dieOverThere, killerId, { part: 1, earned: true, delay: SCENES.dieOverThere.payoffAfter })) victor = true;
    } else {
      for (const [speaker, scene] of [...this.dieOverThere]) if (scene.targetId === victimId) this.dieOverThere.delete(speaker);
    }
    // the comeback: the fallen restates it as he gets up (not after the last time: then it simply ends); a kill of the
    // one who declared it, while it stands, is what he always knew
    const fallenComeback = this.comebacks.get(victimId);
    if (fallenComeback) {
      if (fallenComeback.corrections >= SCENES.comeback.corrections) this.comebacks.delete(victimId);
      else fallenComeback.awaiting = true;
    }
    const kept = killerId ? this.comebacks.get(killerId) : null;
    if (kept && !kept.awaiting) {
      this.comebacks.delete(killerId);
      if (this.say(LINES.knew, killerId, { earned: true, delay: SCENES.comeback.knewAfter })) victor = true;
    }
    for (const [speaker, duel] of [...this.duels]) {
      if (duel.foe !== victimId) continue;
      // the challenger fell: to him, while the verdict was open and at little cost, and he complains; any other way
      // (somebody else's doing, a fall, mid-speech), the scene is simply over
      if (speaker === killerId && duel.stage === 'verdict' && at <= duel.until) {
        this.duels.set(speaker, { ...duel, stage: 'herald', at: at + SCENES.finalDuel.heraldAfter });
        victor = true;
      } else {
        this.duels.delete(speaker);
      }
    }
    // the Sunder sentence, nearly said, and a foe felled by it: they have left
    const sentence = killerId ? this.sentences.get(killerId) : null;
    const bySunder = ['sword', 'rupture'].includes(event.source);
    if (sentence && bySunder && (sentence.state === 'running' || sentence.state === 'said') && sentence.index >= SCENES.sunderSentence.thanksFrom) {
      sentence.state = 'over';
      // (it cuts whatever word was still in his mouth: nothing more is shouted at the fallen)
      if (this.say(LINES.thanks, killerId, { delay: SCENES.sunderSentence.thanksAfter, force: true })) victor = true;
    }
    // (the fall that ends a comeback is still its: it ends quietly, with no nap announced over it)
    return { planFailed, victor, ...(fallenComeback ? { comeback: true } : {}) };
  }

  /**
   * Time passes: the parts whose moment has come are said. now: the host's time; knights: every knight as last seen
   * ([{ id, alive, health }]).
   */
  step(now, knights = [], positionOf = null) {
    this.#duels(now, knights);
    this.#tricks(now, knights);
    this.#guards(now, knights);
    this.#saints(now, knights);
    this.#counts(now, knights);
    this.#comebacks(now, knights);
    this.#shame(now, knights, positionOf);
    for (const [speaker, scene] of [...this.waitStabbed]) if (now > scene.until) this.waitStabbed.delete(speaker);
    for (const [speaker, scene] of [...this.dieOverThere]) if (now > scene.until) this.dieOverThere.delete(speaker);
  }

  #shame(now, knights, positionOf = null) {
    const alive = (id) => knights.find((knight) => knight.id === id)?.alive !== false;
    for (const [speaker, scene] of [...this.shameScenes]) {
      if (!alive(speaker) || !alive(scene.foe) || now > scene.expiryAt) {
        this.shameScenes.delete(speaker);
        continue;
      }
      const p1 = positionOf?.(speaker) ?? knights.find((k) => k?.id === speaker)?.position;
      const p2 = positionOf?.(scene.foe) ?? knights.find((k) => k?.id === scene.foe)?.position;
      if (p1 && p2 && Math.hypot(p1.x - p2.x, (p1.z ?? 0) - (p2.z ?? 0)) > SCENES.shame.maxDistance) {
        this.shameScenes.delete(speaker);
        continue;
      }
      if (scene.stage === 'declared' && now >= scene.at) {
        const answer = this.say(LINES.shameAns, scene.foe, { earned: true });
        if (!answer) {
          this.shameScenes.delete(speaker);
        } else {
          this.shameScenes.set(speaker, { ...scene, stage: 'answered', at: now + (answer.delay ?? 0) + (answer.seconds ?? 0) + SCENES.shame.payoffAfter });
        }
      } else if (scene.stage === 'answered' && now >= scene.at) {
        this.say(LINES.shamePay, speaker, { earned: true });
        this.shameScenes.delete(speaker);
      }
    }
  }

  #duels(now, knights) {
    const alive = (id) => knights.find((knight) => knight.id === id)?.alive !== false;
    for (const [speaker, duel] of [...this.duels]) {
      if (!alive(speaker) || !alive(duel.foe)) {
        // (a herald's complaint is about one already fallen: only the speaker's own fall ends that)
        if (duel.stage !== 'herald' || !alive(speaker)) this.duels.delete(speaker);
        if (duel.stage !== 'herald') continue;
      }
      if (duel.stage === 'declared' && now >= duel.at) {
        // the foe's own remark: one of their ordinary lines fit to say back, whichever comes first to hand
        const candidates = [...REPLY_LINES].sort(() => (this.rand ? this.rand() : Math.random()) - 0.5);
        let reply = false;
        for (const line of candidates) {
          reply = this.say(line, duel.foe, { earned: true });
          if (reply) break;
        }
        if (!reply) this.duels.delete(speaker);
        else this.duels.set(speaker, { ...duel, stage: 'answered', at: now + reply.seconds + SCENES.finalDuel.questAfter });
      } else if (duel.stage === 'answered' && now >= duel.at) {
        const quest = this.say(LINES.duel, speaker, { part: 1, earned: true });
        if (!quest) this.duels.delete(speaker);
        else this.duels.set(speaker, { ...duel, stage: 'verdict', until: now + quest.seconds + SCENES.finalDuel.verdictSec, hurt: 0 });
      } else if (duel.stage === 'verdict' && now > duel.until) {
        this.duels.delete(speaker);
      } else if (duel.stage === 'herald' && now >= duel.at) {
        this.duels.delete(speaker);
        this.say(LINES.herald, speaker, { earned: true });
      }
    }
  }

  // a blow survived that left him low: "Wait, wait!!..." (now and then; once until he is well clear of low)
  #lowBlow(event) {
    const { victimId, at } = event;
    const rules = SCENES.regenTrick;
    const after = event.health;
    const trick = this.tricks.get(victimId);
    if (trick) {
      trick.lowest = Math.min(trick.lowest, after ?? trick.lowest);
      trick.hurtAt = at;
      return;
    }
    if (!(after > 0) || after > rules.low || this.weighed.has(victimId)) return;
    this.weighed.add(victimId);
    if (this.say(LINES.trick, victimId, { part: 0 })) this.tricks.set(victimId, { saidAt: at, hurtAt: at, lowest: after, done: false });
  }

  #tricks(now, knights) {
    const rules = SCENES.regenTrick;
    for (const knight of knights) {
      if (!knight?.id || knight.alive === false) continue;
      const health = knight.health ?? 0;
      // well clear of low again: the next fall to it may be weighed
      if (health > rules.rearm && !this.tricks.has(knight.id)) this.weighed.delete(knight.id);
      const trick = this.tricks.get(knight.id);
      if (!trick) continue;
      // he got away with it: his health has come back, out of danger (truly regenerated: never before it could have)
      if (health >= rules.recovered && health > trick.lowest && now >= trick.hurtAt + HEALTH_REGEN.delaySec) {
        trick.done = true;
        this.tricks.delete(knight.id);
        this.say(LINES.trick, knight.id, { part: 1, earned: true });
      } else if (now - trick.saidAt > rules.giveUpSec) {
        this.tricks.delete(knight.id);
      }
    }
  }

  // ------------------------------------------------------------------------------------------------ troubleshooting
  troubleshootStarted(speaker, targetId, at) {
    if (!speaker || !targetId) return;
    this.troubleshoot.set(speaker, { targetId, until: at + SCENES.troubleshoot.expirySec });
  }

  troubleshootResolved(speaker, targetId, at) {
    const scene = this.troubleshoot.get(speaker);
    if (!scene || scene.targetId !== targetId || at > scene.until) return;
    this.troubleshoot.delete(speaker);
    this.say(LINES.foundIt, speaker, { earned: true, delay: SCENES.troubleshoot.payoffAfter });
  }

  // ------------------------------------------------------------------------------------------------ SO-FIST handshake
  handshakeStarted(speaker, targetId, at) {
    if (!speaker || !targetId) return;
    this.handshakes.set(speaker, { targetId, until: at + SCENES.handshake.expirySec });
  }

  handshakeCompleted(speaker, targetId, at) {
    const scene = this.handshakes.get(speaker);
    if (!scene || scene.targetId !== targetId || at > scene.until) return;
    this.handshakes.delete(speaker);
    this.say(LINES.shaken, speaker, { earned: true, delay: SCENES.handshake.payoffAfter });
  }

  // ------------------------------------------------------------------------------------------------ tranquilizer scene
  tranquilizerStarted(speaker, targetId, at) {
    if (!speaker || !targetId) return;
    this.tranquilizers.set(speaker, { targetId, until: at + SCENES.tranquilizer.expirySec });
  }

  tranquilizerReset(speaker = null) {
    if (speaker === null) this.tranquilizers.clear();
    else this.tranquilizers.delete(speaker);
  }

  // ------------------------------------------------------------------------------------------------ wait a minute / stabbed
  waitStabbedStarted(speaker, targetId, line, at, seconds = 0) {
    if (!speaker || !targetId) return;
    this.waitStabbed.set(speaker, {
      targetId,
      line: line ?? LINES.waitIStabbedV1,
      at,
      until: at + seconds + SCENES.waitIStabbed.expirySec,
      readyAt: at + Math.max(0.4, seconds * 0.7),
    });
  }

  waitStabbedInterrupted(speaker, at) {
    const scene = this.waitStabbed.get(speaker);
    if (!scene) return;
    if (at < scene.readyAt) {
      this.waitStabbed.delete(speaker);
    }
  }

  // ------------------------------------------------------------------------------------------------ die over there / here it is
  dieOverThereStarted(speaker, targetId, at, seconds = 0) {
    if (!speaker || !targetId) return;
    this.dieOverThere.set(speaker, { targetId, at, until: at + seconds + SCENES.dieOverThere.expirySec });
  }

  dieOverThereReset(speaker = null) {
    if (speaker === null) this.dieOverThere.clear();
    else this.dieOverThere.delete(speaker);
  }
}
