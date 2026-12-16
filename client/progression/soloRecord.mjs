// What a player has done against bots in their own browser: duels fought and won at each rank of rival, and the feats
// mastered on the way. The record stays in this browser. Each duel that counts is also reported to the server, which pays
// its Renown (and any feat's) once, by the rules of a duel it hosts and within a daily allowance
// (server/src/ProfileStore.mjs settleSoloDuel). A report waits here until the server has answered it.

import { CHALLENGES } from '../../shared/src/challenges.mjs';
import { BOT_SKILL_IDS } from '../../shared/sim/botSkill.mjs';

export const SOLO_RECORD_KEY = 'ss-solo-record';
const count = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0);

/** The record as it can be trusted: whatever was stored, with anything malformed left out. */
export function readSoloRecord(raw) {
  let stored = raw;
  if (typeof raw === 'string') { try { stored = JSON.parse(raw); } catch { stored = null; } }
  const record = { version: 1, duels: {}, feats: {}, progress: {} };
  if (!stored || typeof stored !== 'object') return record;
  for (const skill of BOT_SKILL_IDS) {
    const entry = stored.duels?.[skill];
    const fought = count(entry?.fought);
    if (!fought) continue;
    const won = Math.min(fought, count(entry.won));
    const best = Math.min(won, count(entry.best));
    record.duels[skill] = { fought, won, streak: Math.min(best, count(entry.streak)), best };
  }
  for (const { id, goal } of Object.values(CHALLENGES)) {
    const at = stored.feats?.[id];
    if (Number.isFinite(at) && at > 0) record.feats[id] = at;
    const progress = Math.min(goal, count(stored.progress?.[id]));
    if (progress) record.progress[id] = progress;
  }
  return record;
}

/** Whether a finished match was a real fight: to its end, against a rival, with no practice or inspection tool used. */
export function countsForSolo(room, player, { tampered = false } = {}) {
  return room?.mode === 'BOT_DUEL' && room.state === 'FINISHED' && room.finishReason !== 'forfeit' && !tampered
    && !room.localTutorial && Number.isFinite(room.matchStartedAt)
    && player?.actorKind === 'human' && (player.kills + player.deaths + player.parries) > 0;
}

/**
 * One finished duel entered in the record.
 * @returns {{record: object, result: object}} the record after it, and what this duel added (for the end screen)
 */
export function settleSoloDuel(before, { matchId, skill, won, kills = 0, deaths = 0, parries = 0, progress = {}, at = Date.now() }) {
  const record = structuredClone(before);
  const prior = record.duels[skill] ?? { fought: 0, won: 0, streak: 0, best: 0 };
  const streak = won ? prior.streak + 1 : 0;
  const entry = { fought: prior.fought + 1, won: prior.won + (won ? 1 : 0), streak, best: Math.max(prior.best, streak) };
  record.duels[skill] = entry;
  const feats = [];
  for (const [id, seen] of Object.entries(progress)) {
    if (!Object.hasOwn(CHALLENGES, id) || !(seen > 0)) continue;
    const { goal } = CHALLENGES[id];
    record.progress[id] = Math.max(record.progress[id] ?? 0, Math.min(goal, Math.floor(seen)));
    if (record.progress[id] >= goal && !record.feats[id]) { record.feats[id] = at; feats.push(id); }
  }
  return { record, result: {
    matchId, skill, won, kills, deaths, parries, feats, ...entry,
    firstVictory: won && prior.won === 0,
    untouched: won && deaths === 0,
    newBest: won && streak > 1 && streak > prior.best,
  } };
}

const RIVAL = Object.freeze({ squire: 'the Squire', knight: 'the Knight', champion: 'the Champion', spellblade: 'the Spellblade' });
export const rivalTitle = (skill) => RIVAL[skill] ?? 'your rival';

/** The line under the verdict: what this duel was worth remembering for, then how the two of you stand. */
export function soloResultText(result) {
  if (!result) return '';
  const rival = rivalTitle(result.skill);
  const deed = result.firstVictory ? `First victory over ${rival}.`
    : result.untouched ? `You did not fall once to ${rival}.`
      : result.newBest ? `${result.streak} in a row against ${rival}: your longest run.`
        : result.won && result.streak > 1 ? `${result.streak} in a row against ${rival}.`
          : result.parries > 0 ? `${result.parries} ${result.parries === 1 ? 'parry' : 'parries'} against ${rival}.` : '';
  const lost = result.fought - result.won;
  return `${deed ? `${deed} ` : ''}Your record: ${result.won} won, ${lost} lost.`;
}

/** The record as one rival's note in the duel menu. */
export function rivalRecordText(record, skill) {
  const entry = record?.duels?.[skill];
  if (!entry) return 'Not yet fought.';
  return `${entry.won} won, ${entry.fought - entry.won} lost.${entry.best > 1 ? ` Best run: ${entry.best}.` : ''}`;
}

/**
 * The Ledger's two books read as one: what the server has settled, and what was done in solo besides.
 * soloOnly: mastered against a bot here, its Renown still to be paid by a hosted match.
 */
export function mergedChallenges(hosted = {}, solo = null) {
  const completed = { ...(hosted?.completed ?? {}) };
  const progress = { ...(hosted?.progress ?? {}) };
  const soloOnly = new Set();
  for (const [id, at] of Object.entries(solo?.feats ?? {})) {
    if (completed[id] || !Object.hasOwn(CHALLENGES, id)) continue;
    completed[id] = at;
    soloOnly.add(id);
  }
  for (const [id, value] of Object.entries(solo?.progress ?? {})) progress[id] = Math.max(progress[id] ?? 0, value);
  return { completed, progress, soloOnly };
}

export const SOLO_REPORTS_KEY = 'ss-solo-reports';
const MAX_WAITING_REPORTS = 20;
const REPORT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A fresh report id (a v4 UUID; also where crypto.randomUUID is missing). */
export function soloReportId(cryptoApi = globalThis.crypto) {
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof cryptoApi?.getRandomValues === 'function') cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The reports still waiting for the server, as they can be trusted to send: newest kept when there are too many. */
export function readSoloReports(raw) {
  let stored = raw;
  if (typeof raw === 'string') { try { stored = JSON.parse(raw); } catch { stored = null; } }
  if (!Array.isArray(stored)) return [];
  return stored.filter((r) => r && typeof r === 'object' && typeof r.id === 'string' && REPORT_ID.test(r.id)
    && Number.isFinite(r.durationSec) && [r.kills, r.deaths, r.parries].every((n) => Number.isSafeInteger(n) && n >= 0))
    .map(({ id, durationSec, won, kills, deaths, parries, skill, at }) => ({ id, durationSec, won: won === true, kills, deaths, parries, skill, at }))
    .slice(-MAX_WAITING_REPORTS);
}

/** What the server is told of one finished duel. */
export function soloDuelReport({ id = soloReportId(), durationSec, won, kills = 0, deaths = 0, parries = 0, skill, at = Date.now() }) {
  return { id, durationSec: Math.max(0, Number(durationSec) || 0), won: won === true, kills, deaths, parries, skill, at };
}
