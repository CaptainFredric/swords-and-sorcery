// Chooses what the kill feed says about a death. The lines themselves, and what each needs, are declared in
// killFeedLines.mjs (which the Book of the Dead reads too); this file only picks one. Everything it goes by comes with
// the server's death event, never from a guess here about what happened to be in view when the knight fell.
import { ASIDES, ASIDES_MOST, COLLECTIVES, CONDITIONS, LINES_BY_ID, RULES, convergence, fillLine, resolveLine } from './killFeedLines.mjs';

const eventKey = (event) => `${event.source}:${event.killContext ?? ''}:${event.killerId ?? ''}:${event.victimId ?? ''}:${Math.round((event.at ?? 0) * 30)}`;
const hashOf = (id) => {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return hash >>> 0;
};
// the same death reads the same on every screen: the choice is a hash of the death itself
const pick = (lines, event) => lines[hashOf(eventKey(event)) % lines.length];
// a separate roll for the same death, 0..1 (stirred: this hash's low bits repeat between similar texts)
const roll = (event, salt) => {
  let h = hashOf(`${salt}|${eventKey(event)}`);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// a line said more often takes its turns in rounds, beside the others: a b c, a b c, then the rare ones
function slots(rule, allowed, holds) {
  const lines = rule.lines.map((entry) => ({ entry, line: resolveLine(entry), often: !entry.oftenWhen || holds(entry.oftenWhen) ? entry.often ?? 1 : 1 })).filter(({ line }) => allowed(line));
  const most = Math.max(1, ...lines.map((l) => l.often));
  const out = [];
  for (let round = most - 1; round >= 0; round--) for (const l of lines) if (l.often > round) out.push(l.line);
  return out;
}
const blank = (n = 0) => Array(n).fill(null);

const matches = (rule, event, context) => (!rule.sources || rule.sources.includes(event.source ?? '') || rule.sources.includes('*'))
  && (rule.credited !== false || !context.credited)
  && (!rule.context || rule.context.includes(event.killContext || null))
  && (!rule.mode || rule.mode.includes(context.mode))
  && (!rule.test || rule.test(event));

function chooseAside(event, context) {
  const fits = ASIDES.filter((aside) => matches(aside, event, context)
    && (!aside.needs || CONDITIONS[aside.needs].test(event, context))
    && aside.lines.every((entry) => {
      const { text } = resolveLine(entry);
      return (context.operator || !/\{o(?:'s)?\}/.test(text)) && (context.credited || !/\{k(?:'s)?\}/.test(text));
    }));
  if (!fits.length) return null;
  const total = fits.reduce((sum, aside) => sum + aside.odds, 0);
  let at = roll(event, 'aside') * Math.max(1, total / ASIDES_MOST);
  for (const aside of fits) {
    if (at < aside.odds) return { rule: aside, line: resolveLine(aside.lines[0]), aside: true };
    at -= aside.odds;
  }
  return null;
}

/**
 * The line for one death, with where it came from: { id, text, kind, streak?, aside?, rule }, or null when something
 * else tells it. context: { mode, operator (the name of Medescision's operator, when one is involved), recentCircle
 * (this knight was lately said not to know how to stand in a circle), recentDoor (or was shown the door), victimRun
 * (how many they had felled since their own last fall), victimSpell, whiteFlag (their body will wave one), mayRemember
 * (nobody has been remembered this match), against (what the victor was up against: killFeedOdds.mjs), asides: false to leave those out }.
 */
export function killFeedChoice(event, killerName = null, victimName = 'someone', { mode = null, operator = null, asides = true, ...seen } = {}) {
  event = event ?? {};
  const k = killerName, v = victimName || 'someone';
  const context = { ...seen, mode, operator, victim: v, credited: Boolean(k) && event.killerId !== event.victimId };
  for (const rule of RULES) {
    let chosen = null;
    if (rule.asides) {
      if (asides && rule.credited === context.credited) chosen = chooseAside(event, context);
    } else if (matches(rule, event, context)) {
      if (rule.silent) return null;
      const lines = slots(rule, (line) => !line.if || CONDITIONS[line.if].test(event, context), (id) => CONDITIONS[id].test(event, context));
      const line = lines.length ? pick([...blank(rule.blanks?.before), ...lines, ...blank(rule.blanks?.after)], event) : null;
      if (line) chosen = { rule, line };
    }
    if (!chosen) continue;
    return {
      id: chosen.line.id, rule: chosen.rule.id, text: fillLine(chosen.line.text, { k, v, o: operator ?? '', n: event.damageContributors?.length ?? 0 }), kind: chosen.rule.kind,
      ...(chosen.rule.streak ? { streak: chosen.rule.streak } : {}), ...(chosen.aside ? { aside: true } : {}),
    };
  }
  return null;
}

/** Whether a mode has a kill feed at all. A Renown Trial is one knight against its rivals: there is nobody to tell. */
export const feedsDeaths = (mode) => mode !== 'RENOWN_TRIALS';

/** Pure, deterministic single-death copy and existing HUD color family: { text, kind, streak? } or null. */
export function killFeedDeath(event, killerName, victimName, context) {
  const choice = killFeedChoice(event, killerName, victimName, context);
  return choice ? { text: choice.text, kind: choice.kind, ...(choice.streak ? { streak: choice.streak } : {}) } : null;
}

const distinct = (names) => [...new Set((Array.isArray(names) ? names : []).filter(Boolean))];
// one of a collective's lines (or none: its blanks leave the ordinary line in place)
function collective(rule, people, event = {}) {
  const line = pick([...rule.lines, ...blank(rule.blanks?.after)], event);
  return { text: line ? fillLine(line.text, people) : null, kind: rule.kind };
}
/** Collective DRAG-OON Rite of Ascension epitaph for participating crew. */
export function dragOonRiteCrewFeed(victims = [], event = {}) {
  const names = distinct(victims);
  if (!names.length) return null;
  if (names.length === 1) return collective(RULES.find((rule) => rule.id === 'dragoon.rite'), { v: names[0] }, event);
  return collective(COLLECTIVES.rite, { names }, event);
}
/** Terminal impact reports names once: individual death events still own all
 * scores, respawns, kill effects and voice work, but do not duplicate the feed. */
export function terminalAscensionFeed(pilotName, victims = []) {
  const names = distinct(victims);
  return collective(names.length ? COLLECTIVES.ascension : COLLECTIVES.ascensionAlone, { k: pilotName, names });
}
// A shared-HP-damage group joke should never erase a distinctive, proven
// lethal cause or a more specific tactical mistake. Basic combat finishes
// can still share a group epitaph when two actual attackers contributed.
export function allowsSharedHeroEpitaph(event) {
  const ordinary = ['sword', 'fireball', 'burn', 'frostfire', 'gale', 'gauntlet', 'ram'];
  return ordinary.includes(event?.source) && !event?.killContext
    && !event?.abandonedCaptureCircle && !event?.guardWouldSave && !event?.extremeOverkill
    && !(event?.sameKillerDeaths >= 2) && convergence(event) < 2;
}
// Real grouped casualties, collected by the client from authoritative death
// events with the same credited killer within the same brief impact window.
export function groupHeroFeed(victimName, contributorNames = [], event = {}) {
  const names = distinct(contributorNames);
  return names.length < COLLECTIVES.heroes.fewest ? null : collective(COLLECTIVES.heroes, { v: victimName, names }, event);
}
export function groupCheatingFeed(killerName, victims = [], event = {}) {
  const names = distinct(victims);
  return names.length < COLLECTIVES.cheating.fewest ? null : collective(COLLECTIVES.cheating, { k: killerName, names }, event);
}
export function graveTimeFeed(victimName, companions = []) {
  const others = distinct(companions).filter((name) => name !== victimName);
  if (!others.length) return null;
  return { text: fillLine(LINES_BY_ID.get('group.cheating.grave').line.text, { names: [victimName, ...others] }), kind: 'sword' };
}
/** Everybody one DRAG-OON operator's Camp Fire has lately burned, in one line. */
export function campfireFeed(operatorName, victims = [], event = {}) {
  const names = distinct(victims);
  return names.length < COLLECTIVES.campfire.fewest ? null : collective(COLLECTIVES.campfire, { k: operatorName, names }, event);
}
export function vortexStreakFeed(killerName, victims = []) {
  return collective(COLLECTIVES.vortex, { k: killerName, names: [...new Set(victims)] });
}

/** Genuine near-simultaneous casualties of the same operator's steam. */
export function steamTeamFeed(operatorName, victims = [], event = {}) {
  const names = distinct(victims);
  return names.length < COLLECTIVES.steam.fewest ? null : collective(COLLECTIVES.steam, { k: operatorName, names }, event);
}
