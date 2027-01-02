// What the lobby banner shows for a room: the state line, who is in it, the Ready button, the invite or bot-duel
// action and host-selected rules. Pure (lobby message in, view data out) so every rule can be tested.
import { rivalTitle } from '../progression/soloRecord.mjs';

export const WORLD_NAMES = Object.freeze({
  castleward: 'Decideyard',
  'ruined-keep': 'The Ruined Keep',
  'standing-ground': 'The Standing Ground',
  'cold-shoulder': 'The Cold Shoulder',
  'shattered-keep': 'The Shattered Keep',
  'bastion-breach': 'Bastion Breach',
  'blackbell-foundry': 'Blackbell Foundry',
  'outerworks': 'The Outerworks',
  'high-grounds': 'The High Grounds',
  'restless-day': 'Restless Day',
  'court-of-merit': 'The Court of Merit',
});


export function worldLabel(worldId) {
  return (WORLD_NAMES[worldId] ?? String(worldId || 'Unknown')).toUpperCase();
}

export function modeLabel(mode) {
  if (mode === 'BOT_DUEL') return 'BOT DUEL';
  if (mode === 'PRACTICE') return 'PRACTICE YARD';
  if (mode === 'DUEL') return 'DUEL';
  if (mode === 'BREAKTHROUGH') return 'BREAKTHROUGH';
  if (mode === 'HIGH_GROUNDS') return 'HIGH GROUNDS';
  if (mode === 'RESTLESS_DAY') return 'RESTLESS DAY';
  if (mode === 'EDGE_OF_VICTORY') return 'EDGE OF VICTORY';
  if (mode === 'SIEGE_BLADES') return 'SIEGE BLADES';
  if (mode === 'RENOWN_TRIALS') return 'RAMPAGE TO RENOWN';
  if (mode === 'FFA' || !mode) return 'FREE-FOR-ALL';
  return String(mode).replaceAll('_', ' ');
}

function clock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function connectedHumans(message) {
  return (message.players ?? []).filter((p) => p.actorKind === 'human' && p.connected);
}

export function lobbyStateText(message, serverNow = 0) {
  if (message.roomState === 'COUNTDOWN' && Number.isFinite(message.countdownEndsAt)) {
    return `STARTING IN ${Math.max(0, Math.ceil(message.countdownEndsAt - serverNow))}…`;
  }
  if (message.roomState === 'WAITING' && message.minHumans && (message.mode === 'FFA' || message.mode === 'EDGE_OF_VICTORY' || message.teamSize)) {
    const people = connectedHumans(message);
    const count = people.filter(p => p.lobbyReady).length;
    if (people.length < message.minHumans) return `${count}/${message.minHumans} READY · WAITING FOR ANOTHER SPELLBLADE`;
    if (people.length === 1) return 'READY TO START · BOTS FILL OPEN SEATS';
    return `${count}/${people.length} READY · WAITING FOR EVERYONE`;
  }
  if (['BREAKTHROUGH', 'HIGH_GROUNDS', 'RESTLESS_DAY', 'SIEGE_BLADES'].includes(message.mode)) {
    if (message.roomState === 'COUNTDOWN') return 'SIEGE STARTING…';
    if (message.roomState === 'REMATCH_COUNTDOWN') return 'NEXT ROUND STARTING…';
    return `RALLYING SPELLBLADES · ${message.teamSize ?? (message.mode === 'SIEGE_BLADES' ? 1 : 3)}V${message.teamSize ?? (message.mode === 'SIEGE_BLADES' ? 1 : 3)}`;
  }
  if (message.mode === 'EDGE_OF_VICTORY') {
    if (message.roomState === 'COUNTDOWN') return 'THE KNIGHTS ENTER THE BATTLEGROUND…';
    if (message.roomState === 'REMATCH_COUNTDOWN') return 'ANOTHER LAST STAND APPROACHES…';
    return 'AWAITING KNIGHTS · LAST ONE STANDING';
  }
  if (message.mode === 'BOT_DUEL') {
    if (message.roomState === 'COUNTDOWN') return 'BOT DUEL STARTING…';
    if (message.roomState === 'WAITING') return 'ENTER THE ARENA WHEN READY';
    return 'PREPARING BOT DUEL…';
  }
  if (message.mode === 'DUEL') {
    if (message.roomState === 'COUNTDOWN') return 'A WORTHY CHALLENGER APPROACHES';
    if (message.roomState === 'REMATCH_COUNTDOWN') return 'THE REMATCH BEGINS…';
    return 'WAITING FOR YOUR CHALLENGER';
  }
  if (message.roomState === 'REMATCH_COUNTDOWN') return 'REMATCH STARTING…';
  if (message.roomState === 'COUNTDOWN') return 'MATCH STARTING…';
  const humans = connectedHumans(message);
  if (humans.length < 2) return 'WAITING FOR ANOTHER SPELLBLADE';
  if (Number.isFinite(message.autoStartAt)) {
    return `BEGINS IN ${clock(message.autoStartAt - serverNow)} · OR WHEN ALL ARE READY`;
  }
  return 'WAITING FOR EVERYONE TO BE READY';
}

/** Who stands where a room's code would be, in a match with no room to speak of. */
function soloTitle(message) {
  if (message.mode === 'BOT_DUEL') return `YOU AGAINST ${(message.rivalName ?? rivalTitle(message.botSkill)).toUpperCase()}`;
  return 'YOU AND THE BOTS';
}

function playerStatus(message, player, solo = false) {
  if (['BREAKTHROUGH', 'HIGH_GROUNDS', 'RESTLESS_DAY', 'SIEGE_BLADES'].includes(message.mode)) {
    // High Grounds and Siege Blades use Azure vs Crimson
    const side = (message.mode === 'HIGH_GROUNDS' || message.mode === 'SIEGE_BLADES')
      ? player.team === 'DEFENDERS' ? 'CRIMSON' : 'AZURE'
      : player.team === 'DEFENDERS' ? 'DEFENDERS' : 'ATTACKERS';
    if (player.actorKind === 'bot') return solo ? `${side} · BOT` : `${side} · BOT · OPEN SEAT`;
    if (!player.connected) return `${side} · RECONNECTING`;
    return player.lobbyReady ? `${side} · READY` : side;
  }
  if (player.actorKind === 'bot') return 'BOT';
  if (player.actorKind === 'dummy') return 'TRAINING DUMMY';
  if (!player.connected) return 'RECONNECTING';
  if (message.mode === 'BOT_DUEL') return player.arenaReady ? 'READY' : '';
  if (message.mode === 'FFA' || message.mode === 'EDGE_OF_VICTORY') return player.lobbyReady ? 'READY' : 'NOT READY';
  return 'IN THE ROOM';
}

/**
 * @param {object} message   a lobby (or snapshot) message
 * @param {{localId?:string, serverNow?:number, myVotes?:object, solo?:boolean}} context (solo: played in this browser,
 *   against bots alone: there is no room to name, share or wait in)
 */
export function lobbyView(message, { localId = null, serverNow = 0, myVotes = {}, solo = false } = {}) {
  const ffa = message.mode === 'FFA';
  const edge = message.mode === 'EDGE_OF_VICTORY';
  const botDuel = message.mode === 'BOT_DUEL';
  const breakthrough = ['BREAKTHROUGH', 'HIGH_GROUNDS', 'RESTLESS_DAY', 'SIEGE_BLADES'].includes(message.mode);
  const waiting = message.roomState === 'WAITING';
  const me = (message.players ?? []).find((p) => p.id === localId);
  const players = (message.players ?? []).map((player) => ({
    name: player.name,
    ...(breakthrough ? { team: player.team ?? null } : {}),
    rune: player.actorKind === 'bot' || player.actorKind === 'dummy' ? '◇' : '◆',
    status: playerStatus(message, player, solo),
    ready: Boolean(player.lobbyReady || (botDuel && player.arenaReady) || (breakthrough && player.actorKind === 'bot')),
    you: player.id === localId,
  }));

  const ready = {
    visible: !solo && waiting && (ffa || edge || breakthrough),
    pressed: Boolean(me?.lobbyReady),
    label: me?.lobbyReady ? 'READY · PRESS TO UNREADY'
      : !ffa && message.minHumans === 1 && connectedHumans(message).length === 1 ? 'READY · START WITH BOTS' : 'I AM READY',
    disabled: !waiting || !me?.connected,
  };

  let action = { visible: false, label: '', primary: false, disabled: false };
  if ((ffa || edge || breakthrough) && message.isPrivate !== false && !solo) action = { visible: true, label: 'COPY INVITE LINK', primary: false, disabled: false };
  if (botDuel) {
    const counting = message.roomState === 'COUNTDOWN';
    action = { visible: true, label: counting ? 'ARENA FOCUSED' : 'START BOT DUEL', primary: true, disabled: counting };
  }

  let footer = 'Solo session.';
  if (solo && edge) footer = 'No second lives. The battlefield contracts, and retreat is beneath your Spellblade.';
  if (botDuel) footer = message.roomState === 'COUNTDOWN'
    ? 'Get ready. The duel begins after the countdown.'
    : 'Press Start Bot Duel when ready. A short countdown follows.';
  if (breakthrough) {
    const mySide = (message.mode === 'HIGH_GROUNDS' || message.mode === 'SIEGE_BLADES')
      ? me?.team === 'DEFENDERS' ? 'Crimson' : 'Azure'
      : me?.team === 'DEFENDERS' ? 'Defenders' : 'Attackers';
    footer = message.mode === 'RESTLESS_DAY'
      ? `Your side: ${mySide}. Five attackers carry ladders to destroy the Renowner before sunset; defenders protect it until sundown.`
      : message.mode === 'HIGH_GROUNDS'
      ? `Your side: ${mySide}. Both sides capture territory${solo ? '.' : '; open seats can be filled by joining Spellblades.'}`
      : message.mode === 'SIEGE_BLADES'
      ? `Your side: ${mySide}. Machine combat in SO-FIST-ICATION, Bi-Bye-llista, and Fight-and-Flight.`
      : `Your side: ${mySide}. ${solo ? 'Bots fill every other place.' : `Empty ${message.teamSize ?? 3}v${message.teamSize ?? 3} slots are filled by bots; friends joining by code replace bots.`}`;
  }
  if (!solo && ffa) footer = message.isPrivate === false
    ? 'Two players minimum. Everyone must ready up. Others can join during play.'
    : 'Invite at least one other Spellblade. Everyone must ready up to start.';
  if (!solo && edge) footer = 'Ready up together. Bots fill empty seats when the ring opens. Last survivor wins.';
  if (message.mode === 'DUEL') footer = 'A matchmade duel. First to five.';

  return {
    world: worldLabel(message.worldId),
    mode: breakthrough ? `${modeLabel(message.mode)} · ${message.teamSize ?? 3}V${message.teamSize ?? 3}` : modeLabel(message.mode),
    state: lobbyStateText(message, serverNow),
    players,
    ready,
    action,
    votes: [],
    footer,
    title: solo ? soloTitle(message) : null,
  };
}

/** Rows for the open rooms list. */
export function roomRows(rooms = []) {
  return rooms.map((room) => {
    let status = 'GATHERING';
    if (room.state === 'COUNTDOWN' || room.state === 'REMATCH_COUNTDOWN') status = 'STARTING';
    if (room.state === 'PLAYING') status = Number.isFinite(room.secondsLeft) ? `FIGHTING · ${clock(room.secondsLeft)} LEFT` : 'FIGHTING';
    return {
      code: room.code,
      mode: modeLabel(room.mode),
      modeId: room.mode ?? 'FFA',
      world: WORLD_NAMES[room.worldId] ?? room.worldId,
      players: `${room.players}/${room.capacity ?? 8}`,
      status,
      scoreToWin: room.scoreToWin,
      matchSeconds: room.matchSeconds,
      teamSize: room.teamSize,
      botSkill: room.botSkill,
      siegeRules: room.siegeRules,
      capacity: room.capacity ?? 8,
      secondsLeft: room.secondsLeft,
    };
  });
}
