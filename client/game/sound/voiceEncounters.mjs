// What passes between one knight and another (or a machine) that a later line can answer: the news being delivered by
// the Spearer, a foe on the end of a harpoon, a machine challenged on foot, a Masterstroke that has done nothing yet, a
// boast not yet tested, a burial spot offered. Each is remembered with who said it, to whom and when, and forgotten the
// moment it stops being true, so a line that follows another follows it for a reason.
//
//   Did you get it? Medescision's operator keeps Spearer of Bad News on one foe. He asks whether they got it, and goes
//   straight on asking, round and round without a pause, at his own pace and never faster for another thrust. It stops
//   as the thrusting does (the button, the Charge, the seat, the foe slipping out of it, or the Spearer turned to
//   catching bolts). If that very foe dies of it while he is still on the subject, "It was too much for him." has been
//   earned: no roll, and at the end of the question he is in the middle of.
//
//   The harpoon. One remark for each foe he lands it in, once the line has really moved them: hauled toward the
//   carriage ("heel"), or, held by Don't Take It Out!, dragged or swung a good way out of position.
//
//   Man over machine. A knight on foot goes straight at a machine an enemy is sitting in. If he says so, that machine is
//   the one he meant for a while: felled by it, he is likelier to protest that he is a knight; wrecking it or felling its
//   operator, might has made knight; backing away from it, he is likelier to be reconsidering his decisions.
//
// The runtime feeds it the host's events and what it last saw, and says what it returns. Pure but for its memory and
// what it is given (say, cut, left), so it is tested. Times are the host's, in seconds.

import { VOICE_LINE_LIST } from './voiceLines.mjs';
import { adversary } from './voiceMoments.mjs';

const lineFor = (tag) => VOICE_LINE_LIST.find((line) => !line.coming && line.triggers[tag] > 0)?.id ?? null;

export const ENCOUNTERS = Object.freeze({
  news: Object.freeze({
    line: lineFor('newsInquiry'), payoff: lineFor('newsTooMuch'),
    settled: 6,            // hits landed on the same foe without a break (a second of it) before he wonders
    gapSec: 1.1,           // no thrust landing on them for this long: they are out of it
    followSec: 0.6,        // from the first asking to the round of them: in time with it, no breath between
    overwhelming: 12,      // without the question: this many thrusts landed in one barrage, and dead of it
    remembersSec: 1.6,     // said and only just over, a death still answers it
    askAgainOnKill: 0.35,  // sometimes ask "Did you get it?" once more after defeating the foe
    askAgainBeatSec: 1,    // ...after this long of silence, where the payoff would have gone
  }),
  harpoon: Object.freeze({
    hauled: 2.5,           // metres nearer the carriage than where it caught them
    dragged: 5,            // metres from where Don't Take It Out! took hold
    longDrag: 9,           // metres in all: long enough to groan about
  }),
  challenge: Object.freeze({
    near: 4.5, far: 17, closing: 4.5, coneDeg: 22, holdSec: 0.5, level: 4,
    rearmSec: 60,          // the same knight weighed again no sooner than this
    standsSec: 40,
    backing: 3, backSec: 0.9,
  }),
  ultimate: Object.freeze({
    little: 15,            // this much damage at most: it accomplished little
    soonSec: 7,            // felled this soon after committing to it
    settleSec: 2,          // over, what it left behind may still land for this long
    foeNear: 22,           // and somebody about to have missed with it
  }),
  magic: Object.freeze({ tries: 3, withinSec: 3 }),
  feast: Object.freeze({ line: 'aboveYou', beatSec: 0.45, lateSec: 1.5, near: 26, odds: 0.75 }),   // "Feast your eyes..." and the foe who answers it
  boastSec: 45,
  burialSec: 35,
  addressedSec: 9,
  exchangedSec: 12,
  near: 14,
  conclusion: Object.freeze({ within: 40, least: 12, remaining: 2, share: 0.9 }),
  whirl: Object.freeze({ near: 6, crowd: 2, longTurns: 4 }),
  commit: Object.freeze({ near: 5, coneDeg: 50 }),
});

// the things he says that claim something for himself, which the next moment may bear out or not
export const BOASTS = Object.freeze(['acceptSaint', 'constitution', 'bestManWin', 'gloriousResults', 'manOverMachine', 'trySurviving', 'accreditedVictory', 'victory']);
export const BURIAL_OFFERS = Object.freeze(['goodBurialSpot']);

// the feed's lines that put a death down to a grounded perspective (killFeedLines.mjs)
export const GROUNDED_FEED = Object.freeze(['abyss.alone.grounded', 'abyss.credited.courtesy', 'abyss.credited.grounded']);

const flat = (a, b) => Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.z ?? 0) - (b?.z ?? 0));
const enemies = (a, b) => Boolean(a && b && a.id !== b.id && !(a.team && a.team === b.team));
const spot = (p) => (p ? { x: p.x, z: p.z } : null);

/** The machines an enemy could be sitting in, however the snapshot carries them: [{ id, operatorId, team, position, velocity }]. */
export function machinesOf(snapshot) {
  const all = [...(snapshot?.machines ?? []), snapshot?.bibyeBallista, snapshot?.soFistication, snapshot?.fightFlight, snapshot?.dragOon, ...(snapshot?.medescisions ?? []), snapshot?.medescision];
  const seen = new Map();
  for (const m of all) {
    if (!m?.id || seen.has(m.id) || m.mode === 'DESTROYED' || m.health <= 0) continue;
    const at = m.position ?? m;
    if (!Number.isFinite(at.x) || !Number.isFinite(at.z)) continue;
    seen.set(m.id, { id: m.id, operatorId: m.operatorId ?? null, team: m.team ?? null, position: { x: at.x, y: at.y ?? 0, z: at.z } });
  }
  return [...seen.values()];
}

/** Whether a knight is on his own two feet: in no machine's seat, bed or hold. */
export const onFoot = (p) => Boolean(p) && !p.operatingBallistaId && !p.operatingRamId && !p.operatingFightFlightId && !p.operatingDragOonId && !p.aboardDragOonId && !p.operatingMedescisionId && !p.medescisionPatientOf;

/**
 * Whether the match is nearly decided, and who is behind in it: { near, losing(player) }. Read off whatever decides
 * this one: kills, the clock, a team's score, a set's last round, the knights left standing. Never the yard.
 */
export function conclusionOf(snapshot, now) {
  const rule = ENCOUNTERS.conclusion, none = { near: false, losing: () => false };
  if (!snapshot || (snapshot.roomState && snapshot.roomState !== 'PLAYING') || snapshot.tutorial) return none;
  const players = (snapshot.players ?? []).filter((p) => p.actorKind !== 'dummy');
  const teams = (scores) => (p) => Boolean(p.team) && Object.entries(scores ?? {}).some(([team, score]) => team !== p.team && score > (scores[p.team] ?? 0));
  const set = snapshot.siegeBlades;
  if (set) return { near: set.matchRounds > 1 && set.roundNumber >= set.matchRounds && set.format !== 'ENDLESS' && !set.roundWinner, losing: teams(set.scores) };
  const edge = snapshot.edgeOfVictory;
  if (edge) return { near: !edge.winnerId && edge.playersRemaining === rule.remaining && players.length > rule.remaining, losing: () => false };
  const left = Number.isFinite(snapshot.matchSeconds) && Number.isFinite(snapshot.matchStartedAt) && !snapshot.suddenDeath ? snapshot.matchStartedAt + snapshot.matchSeconds - now : Infinity;
  const late = left <= rule.within && left > rule.least;
  const grounds = snapshot.highGrounds;
  if (grounds) return { near: late || Object.values(grounds.scores ?? {}).some((score) => score >= rule.share * (grounds.scoreToWin ?? Infinity)), losing: teams(grounds.scores) };
  const goal = snapshot.scoreToWin, top = Math.max(0, ...players.map((p) => p.kills ?? 0));
  if (Number.isFinite(goal)) return { near: late || (goal > 1 && top >= goal - 1), losing: (p) => (p.kills ?? 0) < top };
  return { near: late && snapshot.mode !== 'PRACTICE', losing: () => false };
}

export class VoiceEncounters {
  /**
   * say(line, speaker, options): the voice's; raise(speaker, tags, options): a moment, as any other (true if anything was
   * said); cut(speaker): he breaks off; sustain(speaker, line): he goes on with a line that goes round (false if he no longer is); speaking(speaker): the line he is saying, or null.
   */
  constructor({ say = () => false, raise = () => false, cut = () => {}, sustain = () => false, speaking = () => null, rand = Math.random } = {}) {
    this.say = say;
    this.sustain = sustain;
    this.raise = raise;
    this.cut = cut;
    this.speaking = speaking;
    this.rand = rand;
    this.reset();
  }

  /** A new match: nothing carries over. */
  reset() {
    for (const [operator, barrage] of this.barrages ?? []) this.#hush(operator, barrage);
    this.barrages = new Map();   // operator -> { foe, hits, lastAt, asking: null | { from, until, round: null | { from, seconds, beats }, over }, answer }
    this.lines = new Map();      // machine -> { operator, foe, from, gap, heldFrom, path, last, said, groaned }
    this.approaches = new Map(); // knight -> { machine, since, at }: going at a machine
    this.challenges = new Map(); // knight -> { machine, operator, until, backSince, withdrawn }
    this.weighedAt = new Map();  // knight -> when he last had a machine to challenge
    this.ultimates = new Map();  // knight -> { id, at, dealt, kills, foeNear }
    this.tried = new Map();      // knight -> when his spell would not come
    this.boasts = new Map();     // knight -> when he last claimed something for himself
    this.burials = new Map();    // knight -> { foe, until }
    this.spoke = new Map();      // knight -> { at, position }: the last sentence of his
    this.whirls = new Map();     // knight -> { caught, groaned }
    this.concluded = new Set();  // knights the match's end has been raised for
    this.glory = new Set();      // knights who have promised glorious results
    this.feasts = new Map();     // knight -> when a foe may answer his "Feast your eyes"
  }

  // ------------------------------------------------------------------------------------------- what they say themselves

  /** A sentence was said by `speaker` (`foe`: whom he has lately been at; position: where he stood; seconds: until it is over). */
  spoken(line, speaker, at, { foe = null, position = null, seconds = 0 } = {}) {
    this.spoke.set(speaker, { at, position: spot(position) });
    if (BOASTS.includes(line)) this.boasts.set(speaker, at);
    if (BURIAL_OFFERS.includes(line) && foe) this.burials.set(speaker, { foe, until: at + ENCOUNTERS.burialSec });
    if (line === 'gloriousResults') this.glory.add(speaker);
    if (line === ENCOUNTERS.feast.line && this.rand() < ENCOUNTERS.feast.odds) this.feasts.set(speaker, at + seconds + ENCOUNTERS.feast.beatSec);
  }

  // "Feast your eyes on someone who has always been above you." Heard out, the nearest foe on hand answers it
  #feasted(now, living, speakerIs) {
    const rule = ENCOUNTERS.feast;
    for (const [speaker, at] of [...this.feasts]) {
      if (now < at) continue;
      const boaster = living.find((p) => p.id === speaker);
      if (!boaster || now > at + rule.lateSec) { this.feasts.delete(speaker); continue; }
      if (speakerIs(speaker)) continue;
      const foes = living.filter((p) => p.actorKind !== 'dummy' && enemies(p, boaster) && flat(p.position, boaster.position) <= rule.near)
        .sort((a, b) => flat(a.position, boaster.position) - flat(b.position, boaster.position));
      // (whether he answers was settled as the boast was made: from here he only waits for his turn to speak)
      if (!foes.length || this.raise(foes[0].id, ['feastAnswer'])) this.feasts.delete(speaker);
    }
  }

  // ------------------------------------------------------------------------------------------------------------ the news

  /** A blow landed (a `damage` event). */
  damage(event) {
    const { attackerId, victimId, source, amount, at } = event;
    const ult = this.ultimates.get(attackerId);
    if (ult && attackerId !== victimId && amount > 0) ult.dealt += amount;
    if (source !== 'medescision-thrust' || !(amount > 0) || !attackerId) return;
    const rule = ENCOUNTERS.news;
    let barrage = this.barrages.get(attackerId);
    if (barrage?.answer) return;
    if (!barrage || (barrage.foe !== victimId && !barrage.asking) || at - barrage.lastAt > rule.gapSec) {
      if (barrage?.asking) this.#hush(attackerId, barrage);
      this.barrages.set(attackerId, barrage = { foe: victimId, hits: 0, lastAt: at, asking: null, answer: null });
    }
    // (two in the way of it: the one he is asking keeps his attention)
    if (barrage.foe !== victimId) return;
    barrage.hits += 1;
    barrage.lastAt = at;
    if (barrage.asking || barrage.hits < rule.settled || !(event.health > 0)) return;
    // (once a barrage, at the line's own odds and cooldown; not his turn to speak yet, he asks at a later hit)
    const said = this.say(rule.line, attackerId, { part: 0, opening: true });
    if (said) barrage.asking = { from: at + (said.delay ?? 0), until: at + (said.delay ?? 0) + said.seconds, round: null, over: false };
  }

  // he breaks off where he is: nobody is listening any more
  #hush(operator, barrage) {
    if (barrage.asking && this.speaking(operator) === ENCOUNTERS.news.line) this.cut(operator);
    barrage.asking = null;
  }

  /** The thrusting has stopped (a `spearerEnded`, the operator down, or no longer thrusting as last seen). */
  barrageOver(operator) {
    const barrage = this.barrages.get(operator);
    if (!barrage || barrage.answer) return;
    this.#hush(operator, barrage);
    this.barrages.delete(operator);
  }

  #news(now, byId, carriages) {
    const rule = ENCOUNTERS.news;
    for (const [operator, barrage] of [...this.barrages]) {
      if (barrage.answer) {
        // (until then he is still asking)
        if (now < barrage.answer.at) {
          if (now < barrage.answer.cutAt) this.sustain(operator, rule.line);
          else if (this.speaking(operator) === rule.line) this.cut(operator);
          continue;
        }
        const answer = barrage.answer;
        this.barrages.delete(operator);
        if (byId.get(operator)?.alive === false) continue;
        if (this.speaking(operator) === rule.line) this.cut(operator);
        this.say(answer.line, operator, { ...(answer.part == null ? {} : { part: answer.part }), earned: true, delay: 0.18 });
        continue;
      }
      const carriage = carriages.find((m) => m?.operatorId === operator);
      const thrusting = Boolean(carriage?.spearer?.firing);
      if (!thrusting || byId.get(operator)?.alive === false || now - barrage.lastAt > rule.gapSec) { this.barrageOver(operator); continue; }
      const asking = barrage.asking;
      if (!asking || asking.over || now < asking.from + rule.followSec) continue;
      // still at it, and still no answer: he asks again, and again, for as long as it lasts
      if (asking.round) {
        // (somebody or something cut him off: he has lost his thread, for this barrage)
        if (!this.sustain(operator, rule.line)) { asking.over = true; asking.until = now; asking.round = null; }
        continue;
      }
      const said = this.say(rule.line, operator, { part: 1, earned: true });
      if (!said) { asking.over = true; continue; }
      asking.round = { from: now + (said.delay ?? 0), seconds: said.seconds, beats: said.beats ?? [0] };
      asking.until = Infinity;
    }
  }

  // ---------------------------------------------------------------------------------------------------------- the harpoon

  /** Something Medescision did (a `medescision` event). carriage: that machine as last seen; positionOf(id): a knight. */
  medescision(event, { carriage = null, positionOf = () => null } = {}) {
    const { kind, machineId, targetId } = event;
    const operator = carriage?.operatorId ?? null;
    if (kind === 'spearerEnded' || kind === 'dismounted') {
      const who = kind === 'dismounted' ? event.playerId : operator;
      if (who) this.barrageOver(who);
    }
    if (kind === 'harpoonEmbedded') {
      this.lines.delete(machineId);
      if (event.targetKind !== 'player' || event.ally || !targetId) return;
      this.raise(targetId, ['harpooned']);
      if (event.loose) return;
      const from = positionOf(targetId);
      this.lines.set(machineId, { foe: targetId, from: spot(from), gap: from && carriage ? flat(from, carriage) : Infinity, heldFrom: null, path: 0, last: spot(from), said: false, groaned: false });
    }
    if (kind === 'entrenched' && this.lines.get(machineId)?.foe === targetId) this.lines.get(machineId).heldFrom = spot(positionOf(targetId));
    if (kind === 'slam') {
      const line = this.lines.get(machineId);
      if (line?.foe === targetId && line.heldFrom && operator) this.#moved(line, operator, 'draggedOnLine');
    }
    if (['tetherReleased', 'tetherSevered', 'harpoonRippedOut', 'harpoonDestroyed', 'harpoonMissed', 'patientAdmitted', 'wrecked', 'fell'].includes(kind)) this.lines.delete(machineId);
  }

  // (one remark for each foe he lands it in, whichever of the two it turns out to be)
  #moved(line, operator, tag) {
    if (line.said) return;
    line.said = true;
    this.raise(operator, [tag]);
  }

  #tethers(byId, carriages, positionOf) {
    const rule = ENCOUNTERS.harpoon;
    for (const [machine, line] of [...this.lines]) {
      const carriage = carriages.find((m) => m?.id === machine), foe = byId.get(line.foe);
      if (!carriage || !foe || foe.alive === false) { this.lines.delete(machine); continue; }
      const at = positionOf(line.foe) ?? foe.position;
      if (!at) continue;
      line.from ??= spot(at);
      const step = line.last ? flat(at, line.last) : 0;
      // (a leap this long between two looks is a respawn or a correction, not the line)
      if (step < 4) line.path += step;
      line.last = spot(at);
      const gap = flat(at, carriage);
      if (!Number.isFinite(line.gap)) line.gap = gap;
      if (!line.groaned && line.path >= rule.longDrag) { line.groaned = true; this.raise(line.foe, ['prolongedExertion']); }
      if (line.said || !carriage.operatorId || !enemies(byId.get(carriage.operatorId), foe)) continue;
      if (line.heldFrom || carriage.harpoon?.entrenched) {
        line.heldFrom ??= spot(at);
        if (flat(at, line.heldFrom) >= rule.dragged) this.#moved(line, carriage.operatorId, 'draggedOnLine');
      } else if (line.gap - gap >= rule.hauled && flat(at, line.from) >= rule.hauled * 0.6) this.#moved(line, carriage.operatorId, 'hauledIn');
    }
  }

  // ----------------------------------------------------------------------------------------------------- man over machine

  /** He said it (the `manOverMachine` moment): that machine, for a while. */
  challenged(speaker, at) {
    const approach = this.approaches.get(speaker);
    if (approach) this.challenges.set(speaker, { machine: approach.machine, operator: approach.operator, until: at + ENCOUNTERS.challenge.standsSec, backSince: null, withdrawn: false });
  }

  #challengers(now, living, machines) {
    const rule = ENCOUNTERS.challenge, cone = Math.cos((rule.coneDeg * Math.PI) / 180);
    for (const knight of living) {
      const held = this.challenges.get(knight.id);
      const v = knight.velocity ?? { x: 0, z: 0 }, speed = Math.hypot(v.x, v.z);
      const toward = (m) => {
        const to = { x: m.position.x - knight.position.x, z: m.position.z - knight.position.z }, distance = Math.hypot(to.x, to.z);
        return { distance, closing: distance > 1e-6 ? (v.x * to.x + v.z * to.z) / distance : 0 };
      };
      if (held) {
        const m = machines.find((each) => each.id === held.machine);
        if (now > held.until || !m || !onFoot(knight)) { this.challenges.delete(knight.id); continue; }
        // giving ground before the very machine he meant to make an example of
        const { distance, closing } = toward(m);
        if (held.withdrawn || distance > 26 || closing > -rule.backing) held.backSince = null;
        else {
          held.backSince ??= now;
          if (now - held.backSince >= rule.backSec) { held.withdrawn = true; this.raise(knight.id, ['challengeAbandoned']); }
        }
        continue;
      }
      if (!adversary(knight) || !onFoot(knight) || speed < rule.closing || now - (this.weighedAt.get(knight.id) ?? -Infinity) < rule.rearmSec) { this.approaches.delete(knight.id); continue; }
      const target = machines.filter((m) => {
        const operator = living.find((p) => p.id === m.operatorId);
        if (!operator || !enemies(knight, operator) || Math.abs(m.position.y - knight.position.y) > rule.level) return false;
        const { distance, closing } = toward(m);
        return distance >= rule.near && distance <= rule.far && closing >= rule.closing && closing / speed >= cone;
      })[0];
      if (!target) { this.approaches.delete(knight.id); continue; }
      const approach = this.approaches.get(knight.id);
      if (approach?.machine !== target.id) { this.approaches.set(knight.id, { machine: target.id, operator: target.operatorId, since: now }); continue; }
      if (now - approach.since < rule.holdSec) continue;
      this.weighedAt.set(knight.id, now);
      this.raise(knight.id, ['machineChallenge']);
      this.approaches.delete(knight.id);
    }
  }

  /** A machine was destroyed by `attackerId`: if it was the one he challenged, might has made knight. */
  machineDestroyed(machineId, attackerId) {
    const held = this.challenges.get(attackerId);
    for (const [knight, each] of [...this.challenges]) if (each.machine === machineId) this.challenges.delete(knight);
    if (held?.machine === machineId) return Boolean(this.say('victory', attackerId, { earned: true, delay: 0.8 }));
    return false;
  }

  // --------------------------------------------------------------------------------------- Masterstrokes, magic, the whirl

  /** An ultimate is committed to. */
  ultimateBegan(speaker, id, at, { foes = [], position = null } = {}) {
    this.ultimates.set(speaker, { id, at, dealt: 0, kills: 0, foeNear: foes.some((foe) => position && flat(foe, position) <= ENCOUNTERS.ultimate.foeNear) });
  }

  /** It ran its course: judged in a moment, once whatever it left in the air has come down (step). */
  ultimateOver(speaker, at) {
    const ult = this.ultimates.get(speaker);
    if (ult) ult.overAt ??= at;
  }

  // his own verdict on one that is over, if it touched nobody who was there to be touched
  #judged(now) {
    for (const [speaker, ult] of [...this.ultimates]) {
      if (!(now - (ult.overAt ?? Infinity) >= ENCOUNTERS.ultimate.settleSec)) continue;
      this.ultimates.delete(speaker);
      if (ult.foeNear && ult.id !== 'chivalry' && ult.dealt <= 0 && !ult.kills) this.raise(speaker, ['ownUltimateWasted']);
    }
  }

  /** It was broken off before it took hold. */
  ultimateBroken(speaker) {
    if (this.ultimates.delete(speaker)) this.raise(speaker, ['ownUltimateWasted']);
  }

  /** A spell that would not come: refused (pressed while it was not ready), or cut short in the hand. */
  magicFailed(speaker, at, { broken = false } = {}) {
    const rule = ENCOUNTERS.magic;
    const tries = [...(this.tried.get(speaker) ?? []).filter((t) => at - t <= rule.withinSec), at];
    this.tried.set(speaker, tries);
    if (!broken && tries.length < rule.tries) return;
    this.tried.delete(speaker);
    this.raise(speaker, ['magicFailed']);
  }

  /** Cutting Corners begun: how many foes it has to work with ([distance]). Returns its moments. */
  whirlBegan(speaker, distances = []) {
    const rule = ENCOUNTERS.whirl, near = distances.filter((d) => d <= rule.near).length;
    this.whirls.set(speaker, { caught: false, groaned: false });
    return [near >= rule.crowd && 'whirlCrowd', near >= 1 && 'whirlNear'].filter(Boolean);
  }

  /** It caught somebody: only the first of them is remarked on. */
  whirlCaught(speaker) {
    const whirl = this.whirls.get(speaker);
    if (!whirl || whirl.caught) return;
    whirl.caught = true;
    this.raise(speaker, ['whirlCatch']);
  }

  /** It has come round `turns` times. */
  whirlTurned(speaker, turns) {
    const whirl = this.whirls.get(speaker);
    if (!whirl || whirl.groaned || turns < ENCOUNTERS.whirl.longTurns) return;
    whirl.groaned = true;
    this.raise(speaker, ['prolongedExertion']);
  }

  /** It is over. */
  whirlOver(speaker) { this.whirls.delete(speaker); }

  // ------------------------------------------------------------------------------------------------------------- a fall

  /**
   * A knight fell (a `death` event): { victor: true when the victor's next words are settled, fallen, kill: tags to add to
   * either's moment, facts: the fallen's }. positionOf(id): where a knight is; grounded: whom the feed's grounded
   * perspective belongs to, if it said so.
   */
  death(event, { positionOf = () => null, knight = () => null } = {}) {
    const { victimId, source, at } = event;
    const killerId = event.killerId && event.killerId !== victimId ? event.killerId : null;
    const out = { victor: false, fallen: [], kill: [], facts: [] };
    const here = positionOf(victimId);
    // the news: too much for him, at the end of the question being asked
    const barrage = killerId ? this.barrages.get(killerId) : null;
    if (barrage?.foe === victimId && source === 'medescision-thrust') {
      const asked = barrage.asking;
      if (asked && at <= asked.until + ENCOUNTERS.news.remembersSec) {
        // (between one question and the next, wherever in the round he is)
        const { round } = asked, into = round ? (((at + 0.05 - round.from) % round.seconds) + round.seconds) % round.seconds : 0;
        const mark = round ? at + 0.05 + (round.beats.find((beat) => beat >= into) ?? round.beats[0] + round.seconds) - into
          : at < asked.until ? asked.until : at + 0.3;
        const askAgain = this.rand() < ENCOUNTERS.news.askAgainOnKill;
        const cutAt = Math.min(mark, at + 1.2);
        barrage.answer = {
          cutAt,
          at: cutAt + (askAgain ? ENCOUNTERS.news.askAgainBeatSec : 0),
          line: askAgain ? ENCOUNTERS.news.line : ENCOUNTERS.news.payoff,
          part: askAgain ? 0 : null,
        };
        out.victor = true;
      } else {
        if (barrage.hits >= ENCOUNTERS.news.overwhelming) out.kill.push('spearerKill');
        this.barrages.delete(killerId);
      }
    }
    for (const [operator, each] of [...this.barrages]) {
      if (operator === victimId) { this.#hush(operator, each); this.barrages.delete(operator); }
      else if (each.foe === victimId && !each.answer) this.barrageOver(operator);
    }
    // the machine he said he would prove a point to: it was the machine that proved it
    const held = this.challenges.get(victimId);
    if (held && at <= held.until && killerId && killerId === held.operator) out.facts.push('challengeLost');
    this.challenges.delete(victimId);
    const proving = killerId ? this.challenges.get(killerId) : null;
    if (proving && at <= proving.until && proving.operator === victimId) {
      this.challenges.delete(killerId);
      if (!out.victor && this.say('victory', killerId, { earned: true, delay: 0.7 })) out.victor = true;
    }
    // a Masterstroke that came to nothing (his own kills and blows with it counted)
    const ult = this.ultimates.get(victimId);
    this.ultimates.delete(victimId);
    if (killerId && ult && !ult.kills && ult.dealt <= ENCOUNTERS.ultimate.little && at - ult.at <= ENCOUNTERS.ultimate.soonSec) out.kill.push('ultimateThwarted');
    if (killerId && this.ultimates.has(killerId)) this.ultimates.get(killerId).kills += 1;
    // what had been claimed, and how it turned out
    const boasted = (id) => at - (this.boasts.get(id) ?? -Infinity) <= ENCOUNTERS.boastSec;
    if (killerId && boasted(killerId)) { out.kill.push('boastUpheld'); this.boasts.delete(killerId); }
    if (boasted(victimId)) out.fallen.push('humbled');
    this.boasts.delete(victimId);
    const plot = killerId ? this.burials.get(killerId) : null;
    if (plot?.foe === victimId && at <= plot.until) out.kill.push('burialKill');
    if (plot?.foe === victimId) this.burials.delete(killerId);
    this.burials.delete(victimId);
    // words had passed between them, or at least in front of them
    const word = (id, within) => { const said = this.spoke.get(id); return Boolean(said) && at - said.at <= within && (!said.position || !here || flat(said.position, here) <= ENCOUNTERS.near); };
    if (killerId && word(killerId, ENCOUNTERS.addressedSec)) out.kill.push('addressedKill');
    if (word(victimId, ENCOUNTERS.exchangedSec) && [...this.spoke.keys()].some((id) => id !== victimId && word(id, ENCOUNTERS.exchangedSec))) out.fallen.push('wordsExchanged');
    this.tried.delete(victimId);
    this.whirls.delete(victimId);
    this.approaches.delete(victimId);
    for (const [machine, line] of [...this.lines]) if (line.foe === victimId) this.lines.delete(machine);
    // somebody near enough to have seen it, when it was nobody's doing but his own
    out.witness = !killerId && source !== 'abyss' ? victimId : null;
    return out;
  }

  /** The knight nearest a mishap, standing and near enough to remark on it (null: nobody saw). */
  witness(victimId, players, positionOf) {
    const here = positionOf(victimId);
    if (!here) return null;
    return players.filter((p) => p.id !== victimId && p.alive !== false && positionOf(p.id))
      .map((p) => ({ id: p.id, d: flat(positionOf(p.id), here) })).filter((p) => p.d <= ENCOUNTERS.near).sort((a, b) => a.d - b.d)[0]?.id ?? null;
  }

  // --------------------------------------------------------------------------------------------------------- time passes

  step(now, snapshot, positionOf = () => null) {
    const players = snapshot?.players ?? [], byId = new Map(players.map((p) => [p.id, p]));
    const living = players.filter((p) => p.alive !== false).map((p) => ({ ...p, position: positionOf(p.id) ?? p.position })).filter((p) => p.position);
    const carriages = snapshot?.medescisions?.length ? snapshot.medescisions : [snapshot?.medescision].filter(Boolean);
    this.#news(now, byId, carriages);
    this.#feasted(now, living, (id) => this.speaking(id) === ENCOUNTERS.feast.line);
    this.#judged(now);
    this.#tethers(byId, carriages, positionOf);
    this.#challengers(now, living, machinesOf(snapshot));
    const end = conclusionOf(snapshot, now);
    if (!end.near) return;
    for (const knight of living) {
      if (this.concluded.has(knight.id) || knight.actorKind === 'dummy') continue;
      this.concluded.add(knight.id);
      this.raise(knight.id, ['conclusionNear'], { facts: end.losing(knight) ? ['losing'] : [] });
    }
  }
}
