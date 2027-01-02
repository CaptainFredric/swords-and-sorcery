// What the challenger countdown card and the arena gate say for a match.
import { MODE_HERALDRY } from './modeHeraldry.mjs';
import { WORLD_NAMES } from './lobbyView.mjs';

function worldName(worldId) {
  return WORLD_NAMES[worldId] ?? 'Decideyard';
}

const ROMAN = Object.freeze(['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']);

export function romanCount(seconds) {
  return ROMAN[seconds] ?? String(seconds);
}

export function countdownSeconds(countdownEndsAt, serverNow) {
  if (!Number.isFinite(countdownEndsAt) || !Number.isFinite(serverNow)) return null;
  return Math.max(1, Math.ceil(countdownEndsAt - serverNow));
}

const SOLO_FOES = Object.freeze({
  RENOWN_TRIALS: 'VS. JUDGMENT',
  EDGE_OF_VICTORY: 'VS. THE WORLD',
  BOT_DUEL: 'VS. YOUR RIVAL',
  RESTLESS_DAY: 'VS. SUNDOWN',
});
/** Who a solo battle is against: a duel's rival by his own name, when he has one for it. */
const soloFoe = (mode, rivalName) => (mode === 'BOT_DUEL' && rivalName ? `VS. ${rivalName.toUpperCase()}` : SOLO_FOES[mode]);
// Every other mode has a foe of its own too; the real people behind it are named underneath, small, in parentheses
// (a bot or a dummy is never named there: the foe's title is the whole of it).
const MODE_FOES = Object.freeze({
  SIEGE_BLADES: 'VS. MACHINE',
  HIGH_GROUNDS: 'VS. THE HEIGHTS',
  DUEL: 'VS. HONOUR',
  FFA: 'VS. EVERYONE',
});
const isPerson = (p) => p && (!p.actorKind || p.actorKind === 'human');
/** '(Aldric)', '(Aldric & Bryn)', '(Aldric, Bryn +2)', or '' when no rival is a real player. */
export function rivalNames(rivals = []) {
  const names = rivals.filter(isPerson).map((p) => String(p.name ?? '').trim()).filter(Boolean);
  if (!names.length) return '';
  return '(' + (names.length <= 2 ? names.join(' & ') : `${names[0]}, ${names[1]} +${names.length - 2}`) + ')';
}

export function challengeCopy({ mode, players = [], localId = null, worldId = 'castleward', scoreToWin = 10, teamSize = 3, rivalName = null } = {}) {
  const world = worldName(worldId);
  const me = players.find((p) => p.id === localId);
  const you = me?.name || 'YOU';
  const place = `${world} · first to ${scoreToWin ?? 10}`;
  if (SOLO_FOES[mode]) return { kicker: 'THE TRIAL AWAITS', you, foe: soloFoe(mode, rivalName), copy: mode === 'BOT_DUEL' ? place : world };
  // A team is an arrangement of supporting Squires, not a replacement for
  // the local Spellblade's name. Count the roster, never the living actors:
  // individual deaths must not make the introduction flicker.
  const teamMode = mode === 'BREAKTHROUGH' || mode === 'HIGH_GROUNDS' || mode === 'SIEGE_BLADES' ||
    (me?.team && !['FFA', 'DUEL', 'BOT_DUEL', 'PRACTICE'].includes(mode));
  if (teamMode && me?.team) {
    const roster = players.filter(p => p?.id != null && p.actorKind !== 'dummy');
    const allies = roster.filter(p => p.id !== localId && p.team === me.team).length;
    const rivals = roster.filter(p => p.id !== localId && p.team !== me.team);
    const defending = me.team === 'DEFENDERS';
    const squires = allies ? '& ' + allies + ' ' + (allies === 1 ? 'SQUIRE' : 'SQUIRES') : '';
    const size = ' (' + teamSize + 'v' + teamSize + ')';
    if (mode === 'SIEGE_BLADES')
      return { kicker: `SIEGE BLADES · ${MODE_HERALDRY.SIEGE_BLADES.facts.toUpperCase()}`, you: me.name || 'YOU', squires, foe: MODE_FOES.SIEGE_BLADES, foeName: rivalNames(rivals), copy: world + ' · Siege Blades' + size };
    const objective = mode === 'BREAKTHROUGH'
      ? (defending ? 'Defend' : 'Capture') + ' ' +
        (worldId === 'bastion-breach' ? 'the Outer Gate' : 'the first objective')
      : 'Claim the rival outposts';
    return {
      kicker: mode === 'BREAKTHROUGH'
        ? (defending ? 'BREAKTHROUGH · DEFEND THE BASTION' : 'BREAKTHROUGH · SIEGE ASSAULT')
        : 'THE HIGH GROUNDS · TAKE THE HEIGHTS',
      you: me.name || 'YOU',
      squires,
      foe: mode === 'BREAKTHROUGH' ? (defending ? 'VS. THE HORDE' : 'VS. THE WALLS') : (MODE_FOES[mode] ?? 'VS. ' + rivals.length + ' ' + (rivals.length === 1 ? 'RIVAL' : 'RIVALS')),
      foeName: rivalNames(rivals),
      copy: world + ' · ' + objective + size,
    };
  }
  const others = players.filter((p) => p.id !== localId && p.actorKind !== 'dummy');
  if (others.length === 1) {
    return {
      kicker: 'A WORTHY CHALLENGER',
      you,
      foe: MODE_FOES.DUEL,
      foeName: rivalNames(others),
      copy: place,
    };
  }
  return {
    kicker: 'THE MELEE BEGINS',
    you,
    foe: MODE_FOES.FFA,
    foeName: rivalNames(others),
    copy: `${place} · ${others.length} rivals`,
  };
}

export function arenaGateCopy({ mode, worldId = 'castleward', scoreToWin = 10, team = null, teamSize = 3, rivalName = null } = {}) {
  const title = worldName(worldId).toUpperCase();
  const first = `FIRST TO ${scoreToWin ?? 10}`;
  if (mode === 'PRACTICE') return { title, sub: 'PRACTICE YARD · UNTIMED' };
  if (mode === 'BREAKTHROUGH') {
    const sub = team === 'DEFENDERS'
      ? (worldId === 'bastion-breach' ? 'DEFENDERS · HOLD THE OUTER GATE' : 'DEFENDERS · HOLD THE OBJECTIVES')
      : team === 'ATTACKERS'
        ? (worldId === 'bastion-breach' ? 'ATTACKERS · CAPTURE THE OUTER GATE' : 'ATTACKERS · CAPTURE THE OBJECTIVES')
        : `BREAKTHROUGH · ${teamSize}V${teamSize} SIEGE`;
    return { title, sub };
  }
  if (SOLO_FOES[mode]) return { title, sub: soloFoe(mode, rivalName) };
  if (mode === 'SIEGE_BLADES') return { title, sub: `SIEGE BLADES · ${teamSize}V${teamSize}` };
  if (mode === 'HIGH_GROUNDS') return { title, sub: `HIGH GROUNDS · ${teamSize}V${teamSize}` };
  if (mode === 'DUEL') return { title, sub: `DUEL · ${first}` };
  return { title, sub: `FREE-FOR-ALL · ${first}` };
}
