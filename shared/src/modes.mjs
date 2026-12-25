export const GAME_MODES = Object.freeze({
  FFA: 'FFA',
  BOT_DUEL: 'BOT_DUEL',
  PRACTICE: 'PRACTICE',
  // server-wide random one-on-one, made by the matchmaker
  DUEL: 'DUEL',
  // objective-based team battle (attackers advance through sequential objectives)
  BREAKTHROUGH: 'BREAKTHROUGH',
  HIGH_GROUNDS: 'HIGH_GROUNDS',
  RESTLESS_DAY: 'RESTLESS_DAY',
  RENOWN_TRIALS: 'RENOWN_TRIALS',
  EDGE_OF_VICTORY: 'EDGE_OF_VICTORY',
  SIEGE_BLADES: 'SIEGE_BLADES',
});

// The tutorial world Greener Pastures is registered separately and deliberately absent from arena choices.
// The old greybox Shattered Keep stays only as a fixture for tests.
export const ARENAS = Object.freeze(['castleward', 'ruined-keep', 'court-of-merit', 'blackbell-foundry']);
export const PRACTICE_ARENAS = Object.freeze([...ARENAS, 'high-grounds']);
export const BREAKTHROUGH_ARENAS = Object.freeze(['bastion-breach', 'outerworks', 'blackbell-foundry']);
export const HIGH_GROUNDS_ARENAS = Object.freeze(['high-grounds']);
export const RESTLESS_DAY_ARENAS = Object.freeze(['restless-day']);
// (the Standing Ground is the mode's own country, twelve knights wide; the Cold Shoulder is its winter one, for ten;
// the Ruined Keep is the same rule for four)
export const EDGE_OF_VICTORY_ARENAS = Object.freeze(['standing-ground', 'cold-shoulder', 'ruined-keep']);
export const RENOWN_ARENAS = Object.freeze(['court-of-merit', 'castleward']);
export const SIEGE_BLADES_ARENAS = Object.freeze(['high-grounds', 'blackbell-foundry', 'outerworks']);

const MODE_ARENAS = Object.freeze({
  [GAME_MODES.PRACTICE]: PRACTICE_ARENAS,
  [GAME_MODES.BREAKTHROUGH]: BREAKTHROUGH_ARENAS,
  [GAME_MODES.HIGH_GROUNDS]: HIGH_GROUNDS_ARENAS,
  [GAME_MODES.RESTLESS_DAY]: RESTLESS_DAY_ARENAS,
  [GAME_MODES.EDGE_OF_VICTORY]: EDGE_OF_VICTORY_ARENAS,
  [GAME_MODES.RENOWN_TRIALS]: RENOWN_ARENAS,
  [GAME_MODES.SIEGE_BLADES]: SIEGE_BLADES_ARENAS,
});

export function arenasForMode(mode) {
  return MODE_ARENAS[mode] ?? ARENAS;
}

export function arenaForMode(mode, worldId) {
  const arenas = arenasForMode(mode);
  return arenas.includes(worldId) ? worldId : arenas[0];
}

/** Legacy world validation for callers that have no mode. */
export function arenaOrDefault(worldId) {
  return (ARENAS.includes(worldId) || BREAKTHROUGH_ARENAS.includes(worldId) || HIGH_GROUNDS_ARENAS.includes(worldId) || RESTLESS_DAY_ARENAS.includes(worldId) || EDGE_OF_VICTORY_ARENAS.includes(worldId) || RENOWN_ARENAS.includes(worldId) || SIEGE_BLADES_ARENAS.includes(worldId)) ? worldId : ARENAS[0];
}


// Legacy voting constants remain for old clients; custom rooms use creator-hosted rules.
export const VOTE_OPTIONS = Object.freeze({
  world: ARENAS,
  score: Object.freeze([5, 10, 15]),
  time: Object.freeze([180, 300, 360, 600, 900]),
});

const POLICIES = Object.freeze({
  [GAME_MODES.FFA]: Object.freeze({
    id: GAME_MODES.FFA,
    minHumansToStart: 2,
    botCount: 0,
    scored: true,
    timed: true,
    scoreToWin: 10,
    matchSeconds: 360,
    autoStart: false,
    allowRematchVote: true,
    countdownSec: 3,
    // no host gate: the match starts when every Spellblade is ready, or on its own this long after a second arrives
    readyCheck: true,
    votes: false,
  }),
  [GAME_MODES.BOT_DUEL]: Object.freeze({
    id: GAME_MODES.BOT_DUEL,
    minHumansToStart: 1,
    botCount: 1,
    scored: true,
    timed: true,
    scoreToWin: 10,
    matchSeconds: 360,
    autoStart: true,
    allowRematchVote: false,
    countdownSec: 3,
    // the rival starts nothing for this long once the match begins (or until you do): time to find your feet
    openingPeaceSec: 3,
    // and while you have shown no fight (no swing, guard, spell, run or blow landed), a courteous rival keeps it: one
    // blow at a time, a long step off between, nothing thrown from afar (BotController.mjs)
    newcomerCourtesy: true,
  }),
  [GAME_MODES.PRACTICE]: Object.freeze({
    id: GAME_MODES.PRACTICE,
    minHumansToStart: 1,
    botCount: 0,
    scored: false,
    // Only player-controlled trainees earn their measured Prowess here (prowess.mjs); bots keep ordinary gates.
    prowess: false,
    timed: false,
    scoreToWin: null,
    matchSeconds: null,
    autoStart: true,
    allowRematchVote: false,
    countdownSec: 3,
  }),
  [GAME_MODES.RENOWN_TRIALS]: Object.freeze({
    id: GAME_MODES.RENOWN_TRIALS,
    minHumansToStart: 1,
    botCount: 0, // the authoritative wave director spawns real bots itself
    scored: false, timed: false, prowess: true,
    scoreToWin: null, matchSeconds: null,
    autoStart: true, allowRematchVote: true, countdownSec: 3,
  }),
  [GAME_MODES.DUEL]: Object.freeze({
    id: GAME_MODES.DUEL,
    minHumansToStart: 2,
    botCount: 0,
    scored: true,
    timed: true,
    scoreToWin: 5,
    matchSeconds: 240,
    autoStart: true,
    allowRematchVote: true,
    // long enough to read the challenger card
    countdownSec: 5,
    // a duellist who leaves forfeits
    forfeit: true,
  }),
  [GAME_MODES.EDGE_OF_VICTORY]: Object.freeze({
    id: GAME_MODES.EDGE_OF_VICTORY, minHumansToStart: 2, botCount: 2,
    scored: false, timed: false, scoreToWin: null, matchSeconds: 300,
    autoStart: false, readyCheck: true, allowRematchVote: true, countdownSec: 3,
    // (nobody's rivals start anything while the arrival is shown)
    openingPeaceSec: 5,
  }),
  [GAME_MODES.HIGH_GROUNDS]: Object.freeze({
    id: GAME_MODES.HIGH_GROUNDS, teamMode: true, teamSize: 3,
    minHumansToStart: 1, botCount: 5, scored: false, timed: true,
    scoreToWin: null, matchSeconds: 720, respawnSec: 5,
    autoStart: true, allowRematchVote: true, countdownSec: 3,
    openingPeaceSec: 2,
  }),
  [GAME_MODES.RESTLESS_DAY]: Object.freeze({
    id:GAME_MODES.RESTLESS_DAY,teamMode:true,teamSize:5,fixedTeamSize:true,privateCustomRoom:true,minHumansToStart:1,
    botCount:9,scored:false,timed:true,scoreToWin:null,matchSeconds:780,
    respawnSec:5,autoStart:true,allowRematchVote:true,countdownSec:3,
    openingPeaceSec:2,
  }),
  [GAME_MODES.BREAKTHROUGH]: Object.freeze({
    id: GAME_MODES.BREAKTHROUGH,
    teamMode: true,
    teamSize: 3,
    minHumansToStart: 1,
    botCount: 5,
    scored: false,
    timed: true,
    scoreToWin: null,
    matchSeconds: 300,
    respawnSec: 4.5,
    autoStart: true,
    allowRematchVote: true,
    countdownSec: 3,
    // the rival team opens in peace for a moment so players orient
    openingPeaceSec: 2,
  }),
  [GAME_MODES.SIEGE_BLADES]: Object.freeze({
    id: GAME_MODES.SIEGE_BLADES,
    teamMode: true,
    teamSize: 1,
    minHumansToStart: 1,
    botCount: 1,
    scored: false,
    timed: false,
    // Siege Blades owns its round score and per-round timer. Ordinary
    // 2-kill victories / full-match timeout must never end a multi-round set.
    scoreToWin: null,
    matchSeconds: 180,
    // One life a round: the fallen stay down until resetSiegeBladesRound brings everyone back.
    respawnSec: Infinity,
    autoStart: true,
    allowRematchVote: true,
    countdownSec: 3,
    openingPeaceSec: 2,
  }),
});

export function getModePolicy(id) {
  const policy = POLICIES[id];
  if (!policy) throw new Error(`Unknown game mode: ${id}`);
  return policy;
}

// One place for modes exposed by the public-room browser and its server-side join policy.
// Adding a mode here opts it in only after it has an authoritative simulation and arenas.
export const PUBLIC_ROOM_MODES = Object.freeze({
  [GAME_MODES.FFA]: Object.freeze({ name: 'FREE-FOR-ALL', arenas: ARENAS, capacity: 8, teamMode: false, joinMidMatch: true }),
  [GAME_MODES.BREAKTHROUGH]: Object.freeze({ name: 'BREAKTHROUGH', arenas: BREAKTHROUGH_ARENAS, capacity: 6, teamMode: true, joinMidMatch: true }),
  [GAME_MODES.HIGH_GROUNDS]: Object.freeze({ name: 'HIGH GROUNDS', arenas: HIGH_GROUNDS_ARENAS, capacity: 6, teamMode: true, joinMidMatch: true }),
  [GAME_MODES.EDGE_OF_VICTORY]: Object.freeze({ name: 'EDGE OF VICTORY', arenas: EDGE_OF_VICTORY_ARENAS, capacity: 12, teamMode: false, joinMidMatch: false }),
  [GAME_MODES.SIEGE_BLADES]: Object.freeze({ name: 'SIEGE BLADES', arenas: SIEGE_BLADES_ARENAS, capacity: 6, teamMode: true, joinMidMatch: false }),
});
export function publicRoomMode(id) { return PUBLIC_ROOM_MODES[id] ?? null; }
