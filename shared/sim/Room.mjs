import { abandonRealm } from './championActs.mjs';
import {normalizeSiegeLoadout} from '../src/siegeLoadout.mjs';
import {normalizeSwordTechnique} from '../src/swordTechniqueContracts.mjs';
import {interruptSwordTechnique} from './swordTechniqueLive.mjs';
import { emptyInfusions } from '../src/oneHitInfusions.mjs';
import { PROWESS } from '../src/prowess.mjs';
import { roomSettings, validRoomNumber } from '../src/roomSettings.mjs';
import {createStructureState,stepStructureRestoration} from './structures.mjs';
import { dismountFightFlight } from './fightFlight.mjs';
import { createSoFistication, dismountSoFistication, soFistTerrainPose, soFistClear } from './soFistication.mjs';
import { createMovementState } from '../src/movement.mjs';
import { guardProfile } from '../src/combat.mjs';
import { GAME_MODES, VOTE_OPTIONS, getModePolicy, publicRoomMode } from '../src/modes.mjs';
import { beginRenownTrial, stepRenownTrial } from './renownTrials.mjs';
import { WORLD_IDS, getWorld } from '../worlds/registry.mjs';
import { bastionBreachForObjective } from '../worlds/bastionBreach.mjs';
import { DEFAULT_SPELL, SPELLS, calledAtOnce, isSpell } from '../src/spells.mjs';
import { recordChallengeFact, resetChallengeTracking } from './challenges.mjs';
import { normalizePreparedSpells } from '../src/preparedSpells.mjs';
import { normalizeBallet } from '../src/ballet.mjs';
import { freshStagger } from '../src/stagger.mjs';
import { cleanRust } from '../src/rust.mjs';
import { DEFAULT_ULTIMATE, ULTIMATES, isUltimate } from '../src/ultimates.mjs';
import { BOT_SKILLS, botSkillId } from './botSkill.mjs';
import { worldSpawnPoints } from './spawns.mjs';
import { beginPeace } from './peace.mjs';
import { TEAMS, areAllies, assignTeam } from '../src/teams.mjs';
import { createObjectiveState } from './objectives.mjs';
import { modeCall } from './modeRuntime.mjs';
import { createHighGroundsState, availableHighGroundsSpawns, finishHighGroundsOnTime } from './highGroundsMode.mjs';
import { createBiByeLlista, dismountBiByeLlista } from './biByeLlista.mjs';
import { removeDragOonOccupant } from './dragOonCrew.mjs';
import { getMachineKind } from './fleetGeometry.mjs';
import { retireMedescision, leaveMedescisions } from './medescision.mjs';
import { bareHands } from './edgeFinds.mjs';
import { placeOldMachines } from './edgeOldMachines.mjs';
import { createEdgeOfVictoryState, edgeCapacity, edgeSeed, edgeSpawnOrder, eliminateEdgePlayer, updateEdgeSurvivors } from './edgeOfVictory.mjs';
import { EMOTE_RULE, emoteOf } from './emotes.mjs';


const COUNTDOWN_SEC = 3;
const MATCH_SEC = 360;
const RECONNECT_GRACE_SEC = 15;
const CLEANUP_SEC = 60;
const SCORE_TO_WIN = 10;
// a room with two or more Spellblades starts on its own after this long, even if not everyone pressed Ready
const AUTO_START_PUBLIC_SEC = 10;
const AUTO_START_PRIVATE_SEC = 20;

function freshCombatState(spawn, nowSec = 0) {
  const movement = createMovementState({ x: spawn.x, y: spawn.y, z: spawn.z });
  return {
    ...movement,
    operatingFightFlightId: null,
    dashStartedAt: -Infinity,
    yaw: spawn.yaw ?? 0,
    pitch: 0,
    health: 100,
    swordTechnique:null,
    swordTechniqueExit:null,
    swordTechniqueHeld:false,
    swordTechniqueReadyAt:0,
    weatheredBlade:null, // (a Disaster of all five's, on his sword: weatheredBlade.mjs)
    looseSword:null, // (thrown, and not yet had back: thrownSword.mjs)
    guardStamina: guardProfile().capacity,
    guarding: false,
    guardHeld: false,
    // the player's own buttons, held or not, and when each was last pressed (heldActions.mjs)
    guardButton: false,
    guardPressedAt: -Infinity,
    attackButton: false,
    attackPressedAt: -Infinity,
    guardStartedAt: -Infinity,
    lastGuardDrainAt: -Infinity,
    attackActive: false,
    attackChainSerial: 0,
    attackChainId: null,
    attackHeld: false,
    attackQueued: false,
    attackStartedAt: -Infinity,
    attackSlam: false,
    attackNextStrike: 0,
    attackCommitted: 0,
    attackRestartAt: -Infinity,
    staggerUntil: -Infinity,
    spellReadyAt: 0,
    spellReadyById: {},
    chivalryProjectileReadyAt: 0,
    preparedSpellSelected: false,
    gauntlet: null,
    gust: null,
    gauntletReadyAt: -Infinity,
    crouched: false,
    castEndsAt: 0,
    pendingSpell: null,
    burn: null,
    chill: null,
    steel: null,
    prowessTheft: null,
    lifeThirst: null,
    spellSeen: null, // the last spell cast in this life: what others see in his hand (client/game/handSpell.mjs)
    shield: null,
    slide: null,
    shieldSteelReadyAt: 0,
    speedScale: 1,
    // balance, prowess and the ultimate start each match fresh (prowess is kept through a death, not past a match)
    stagger: freshStagger(),
    prowess: 0,
    endhanced: false, // (a full measure of it kept by with Endhance: greatSunder.mjs)
    ultimateState: null,
    oneHitInfusions: emptyInfusions(),
    oneHitSeenUses: {},
    practiceOneHit: null,
    shaken: null,
    electricalBacklash: null,
    oneHitFrostSlow: null,
    oneHitTrailHold: null,
    blustered: null,
    oneHitField: null,
    ultimateLockedUntil: -Infinity,
    recoverUntil: -Infinity,
    dizzyUntil: -Infinity,
    spawnProtectionUntil: nowSec + 1,
    alive: true,
    damageTakenThisLife: 0,
    respawnAt: 0,
    lastDamageAt: -Infinity,
    lastAttackerId: null,
    lastKnockbackAt: -Infinity,
    lastKnockbackSource: null,
    lastKnockbackBy: null,
    lastInputSeq: 0,
    history: [],
    input: { forward: 0, right: 0, jump: false, sprint: false, yaw: spawn.yaw ?? 0, pitch: 0 },
  };
}

function scoreFields() {
  return { kills: 0, deaths: 0, parries: 0, abyssKills: 0 };
}

export class Room {
  get soFistication() {
    return this._legacySoFistication ?? [...this.machines.values()].find(m => getMachineKind(m) === 'ram') ?? null;
  }
  set soFistication(val) {
    if (this._legacySoFistication && this.machines?.has(this._legacySoFistication.id)) {
      this.machines.delete(this._legacySoFistication.id);
    }
    this._legacySoFistication = val;
    if (val && this.machines) {
      if (!val.id) val.id = `sofist-${this.code ?? 'room'}-${this.soFistRevision ?? 0}`;
      this.machines.set(val.id, val);
    }
  }

  get biByeLlista() {
    return this._legacyBiByeLlista ?? [...this.machines.values()].find(m => getMachineKind(m) === 'ballista') ?? null;
  }
  set biByeLlista(val) {
    if (this._legacyBiByeLlista && this.machines?.has(this._legacyBiByeLlista.id)) {
      this.machines.delete(this._legacyBiByeLlista.id);
    }
    this._legacyBiByeLlista = val;
    if (val && this.machines) {
      if (!val.id) val.id = `bibye-${this.code ?? 'room'}-${this.biByeRevision ?? 0}`;
      this.machines.set(val.id, val);
    }
  }

  get fightFlight() {
    return this._legacyFightFlight ?? [...this.machines.values()].find(m => getMachineKind(m) === 'flight') ?? null;
  }
  set fightFlight(val) {
    if (this._legacyFightFlight && this.machines?.has(this._legacyFightFlight.id)) {
      this.machines.delete(this._legacyFightFlight.id);
    }
    this._legacyFightFlight = val;
    if (val && this.machines) {
      if (!val.id) val.id = `fight-flight-${this.code ?? 'room'}-${this.fightFlightRevision ?? 0}`;
      this.machines.set(val.id, val);
    }
  }

  get dragOon() {
    return this._legacyDragOon ?? [...this.machines.values()].find(m => getMachineKind(m) === 'dragoon') ?? null;
  }
  set dragOon(val) {
    if (this._legacyDragOon && this.machines?.has(this._legacyDragOon.id)) {
      this.machines.delete(this._legacyDragOon.id);
    }
    this._legacyDragOon = val;
    if (val && this.machines) {
      if (!val.id) val.id = `dragoon-${this.code ?? 'room'}-${this.dragOonRevision ?? 0}`;
      this.machines.set(val.id, val);
    }
  }

  addMachine(machine) {
    if (!machine) return null;
    const kind = getMachineKind(machine);
    if (!machine.id) {
      this.machineCounter = (this.machineCounter ?? 0) + 1;
      machine.id = `${kind}-${this.code ?? 'room'}-${this.machineCounter}`;
    }
    this.machines.set(machine.id, machine);
    if (kind === 'ram' && !this._legacySoFistication) {
      this._legacySoFistication = machine;
    } else if (kind === 'ballista' && !this._legacyBiByeLlista) {
      this._legacyBiByeLlista = machine;
    } else if (kind === 'flight' && !this._legacyFightFlight) {
      this._legacyFightFlight = machine;
    } else if (kind === 'dragoon' && !this._legacyDragOon) {
      this._legacyDragOon = machine;
    }
    return machine;
  }

  removeMachine(id, nowSec = 0) {
    const machine = this.machines.get(id);
    if (!machine) return false;
    if (machine.operatorId) {
      const p = this.players.get(machine.operatorId);
      if (p) this.dismountPlayerFromMachines(p, nowSec, false);
    }
    for (const pid of machine.passengers ?? []) {
      const p = pid ? this.players.get(pid) : null;
      if (p) this.dismountPlayerFromMachines(p, nowSec, false);
    }
    this.machines.delete(id);
    if (this._legacySoFistication?.id === id) this._legacySoFistication = null;
    if (this._legacyBiByeLlista?.id === id) this._legacyBiByeLlista = null;
    if (this._legacyFightFlight?.id === id) this._legacyFightFlight = null;
    if (this._legacyDragOon?.id === id) this._legacyDragOon = null;
    return true;
  }

  getMachine(id) {
    return this.machines.get(id) ?? this.medescisions?.get(id) ?? null;
  }

  getMachines() {
    return [...this.machines.values()];
  }

  getMachineForPlayer(playerId) {
    for (const m of this.machines.values()) {
      if (m.operatorId === playerId || m.passengers?.includes(playerId)) return m;
    }
    // a match's Medescision (experimental) counts as its operator's machine; the Practice lab's does not
    for (const m of this.medescisions?.values() ?? []) if (m.operatorId === playerId) return m;
    return null;
  }

  dismountPlayerFromMachines(player, nowSec = 0, isDisconnect = false) {
    if (!player) return;
    for (const m of this.machines.values()) {
      const kind = getMachineKind(m);
      if (m.operatorId === player.id || (kind === 'dragoon' && m.passengers?.includes(player.id))) {
        if (kind === 'ram') {
          dismountSoFistication(this, m, player, { force: true });
        } else if (kind === 'ballista') {
          dismountBiByeLlista(m, player, isDisconnect, this.world);
        } else if (kind === 'flight') {
          dismountFightFlight(this, m, player, { force: true, at: nowSec });
        } else if (kind === 'dragoon') {
          removeDragOonOccupant(this, m, player, { at: nowSec, reason: isDisconnect ? 'disconnect' : 'dismount' });
        }
      }
    }
    if (this._legacySoFistication?.operatorId === player.id) {
      dismountSoFistication(this, this._legacySoFistication, player, { force: true });
    }
    if (this._legacyBiByeLlista?.operatorId === player.id) {
      dismountBiByeLlista(this._legacyBiByeLlista, player, isDisconnect, this.world);
    }
    if (this._legacyFightFlight?.operatorId === player.id) {
      dismountFightFlight(this, this._legacyFightFlight, player, { force: true, at: nowSec });
    }
    if (this._legacyDragOon && (this._legacyDragOon.operatorId === player.id || this._legacyDragOon.passengers?.includes(player.id))) {
      removeDragOonOccupant(this, this._legacyDragOon, player, { at: nowSec, reason: isDisconnect ? 'disconnect' : 'dismount' });
    }
    if (player.operatingMedescisionId || player.medescisionPatientOf) leaveMedescisions(this, player, nowSec);
    player.operatingRamId = null;
    player.operatingBallistaId = null;
    player.operatingFightFlightId = null;
    player.operatingDragOonId = null;
    player.aboardDragOonId = null;
    player.dragOonStation = null;
    player.dragOonTransition = null;
  }

  resetFleet(nowSec = 0) {
    this.roundGeneration = (this.roundGeneration ?? 0) + 1;
    for (const p of this.players.values()) {
      this.dismountPlayerFromMachines(p, nowSec, false);
      if (p.baseMaxHealth && p.maxHealth !== p.baseMaxHealth) p.maxHealth = p.baseMaxHealth;
      p.dragOonMaxHealthLoss = 0;
      cleanRust(p);
      p.dragOonFrostInterference = null;
    }
    this.machines.clear();
    for (const m of this.medescisions?.values() ?? []) retireMedescision(this, m, nowSec);
    this.medescisions?.clear();
    this._legacySoFistication = null;
    this._legacyBiByeLlista = null;
    this._legacyFightFlight = null;
    this._legacyDragOon = null;
    this.projectiles.clear();
    if (this.bibyeProjectiles) this.bibyeProjectiles.clear();
    if (this.fightFlightProjectiles) this.fightFlightProjectiles.clear();
    this.flightBurnZones = [];
    this.dragOonFlames = [];
    this.dragOonSteamRings = [];
    this.dragOonRazeFields = [];
    this.dragOonSuppressionZones = [];
    this.dragOonEmbers = [];
    this.oneHitWaves = [];
    this.oneHitBurnZones = [];
    this.oneHitFields = [];
    this.lineConductWires = [];
    this.ruptures = [];
    this.sunderFields = [];
    this.airWakes = [];
    this.emblems = [];
    this.balletStorms = [];
  }

  constructor(code, { isPrivate = true, mode = GAME_MODES.FFA, worldId = WORLD_IDS.SHATTERED_KEEP, teamSize = null, ...settings } = {}) {
    this.code = code;
    this.machines = new Map();
    this.medescisions = new Map(); // a match's Medescisions (experimental), by id; the Practice lab keeps its own
    this.roundGeneration = 0;
    this._legacySoFistication = null;
    this._legacyBiByeLlista = null;
    this._legacyFightFlight = null;
    this._legacyDragOon = null;
    resetChallengeTracking(this);
    this.isPrivate = isPrivate;
    this.sharedPractice=false;
    this.sharedPracticeHostId=null;
    this.mode = mode;
    this.policy = { ...getModePolicy(mode) };
    if (this.policy.teamMode && (teamSize === 1 || teamSize === 2 || teamSize === 3) && !this.policy.fixedTeamSize) {
      this.policy.teamSize = teamSize;
      this.policy.botCount = teamSize * 2 - 1;
    }
    this.siegeBladesSettings = settings.siegeBladesSettings ?? (mode === GAME_MODES.SIEGE_BLADES ? settings : null);
    // (a Bot Duel against somebody in particular: what he is called everywhere, in place of his rank's name)
    this.rivalName = mode === GAME_MODES.BOT_DUEL && settings.rivalName ? String(settings.rivalName).slice(0, 32) : null;
    this.worldId = worldId;
    this.world = getWorld(worldId);
    this.structures = createStructureState(this.world);
    this.soFistication = null;
    this.soFistRevision = 0;
    this.fightFlight = null;
    this.fightFlightRevision = 0;
    this.fightFlightProjectiles = new Map();
    this.flightBurnZones=[];
    this.dragOonFlames = [];
    this.dragOonSteamRings = [];
    this.dragOonRazeFields = [];
    this.dragOonSuppressionZones = [];
    this.dragOonEmbers = [];
    if (this.world.ballistaEmplacement) {
      this.biByeLlista = createBiByeLlista(this.world.ballistaEmplacement);
      this.biByeRevision = 0;
      this.bibyeProjectiles = new Map();
    } else if (this.mode === GAME_MODES.PRACTICE) {
      this.biByeLlista = null;
      this.biByeRevision = 0;
      this.bibyeProjectiles = new Map();
    } else {
      this.biByeLlista = null;
      this.bibyeProjectiles = null;
    }
    this.state = 'WAITING';
    this.renownTrial = null;
    this.players = new Map();
    this.hostOwnerId = null; // kept through the reconnect grace period
    this.projectiles = new Map();
    this.oneHitWaves = [];
    this.oneHitBurnZones = [];
    this.oneHitFields = [];
    this.lineConductWires = [];
    this.ruptures = [];
    this.sunderFields = [];
    this.airWakes = [];
    this.emblems = [];
    this.balletStorms = [];
    this.events = [];
    this.countdownEndsAt = null;
    this.matchStartedAt = null;
    this.winnerId = null;
    this.winnerTeam = null;
    this.suddenDeath = false;
    this.suddenDeathLeaders = [];
    this.rematchVotes = new Set();
    this.emptySince = null;
    this.tickNumber = 0;
    this.recentSpawnUse = new Map();
    this.scoreToWin = this.policy.scoreToWin;
    this.autoStartAt = null;
    this.autoStartAfterSec = isPrivate ? AUTO_START_PRIVATE_SEC : AUTO_START_PUBLIC_SEC;
    // how well the mode's bots play (botSkill.mjs), and the peace a match opens in (peace.mjs)
    this.botSkill = botSkillId(null);
    this.peace = null;
    this.courtesy = false;
    this.botsProvisioned = false;
    this.teamMarks = [];
    this.overtime = false;
    this.overtimeStartedAt = null;
    this.overtimeClearedAt = null;
    this.edgeOfVictory = null;
    this.highGrounds = this.mode === GAME_MODES.HIGH_GROUNDS ? createHighGroundsState(this.world) : null;
    if (this.policy.teamMode && this.mode !== GAME_MODES.HIGH_GROUNDS && !modeCall(this,'ownsTeamObjectives')) {
      this.objectiveState = createObjectiveState(this.world.objectives ?? []);
      const template = getWorld(this.worldId);
      if (typeof template?.forObjective === 'function')
        this.world = template.forObjective(this.objectiveState);
      else if (this.worldId === WORLD_IDS.BASTION_BREACH)
        this.world = bastionBreachForObjective(this.objectiveState);
    }
    modeCall(this,'init');
  }

  /** How well this room's bots play (a Bot Duel's rival): one of BOT_SKILLS, the Knight's otherwise. */
  setBotSkill(skill) {
    this.botSkill = botSkillId(skill);
    for (const actor of this.players.values()) if (actor.actorKind === 'bot') this.#skilled(actor);
  }

  // a bot given the room's skill, and the name that goes with it (its first rival only: a second keeps its number)
  #skilled(actor) {
    actor.botSkill = this.botSkill;
    if (actor.rivalIndex === 0 && !this.policy.teamMode) actor.name = this.rivalName ?? BOT_SKILLS[this.botSkill].name;
  }

  initialSpawnFor(player, index = 0, nowSec = 0) {
    if (this.mode === GAME_MODES.EDGE_OF_VICTORY) {
      const places = edgeSpawnOrder(this.world, edgeCapacity(this.world));
      // (another road in every match: who arrives by which is turned round by the room and the round)
      const turn = edgeSeed(this.code, this.roundGeneration);
      if (places.length) return places[(index + turn) % places.length];
    }
    const spawns = worldSpawnPoints(this.world, this.mode);
    if (!spawns.length) return { x: 0, y: 0, z: 0, yaw: 0 };
    if (this.policy.teamMode && player?.team) {
      const customSpawns=modeCall(this,'spawn',player,this.world.spawnPoints);
      if(customSpawns?.length)return customSpawns[index%customSpawns.length];
      if (this.mode === GAME_MODES.HIGH_GROUNDS) {
        // A match begins in the home camp, beside the team's siege foundry (its controls show only within reach of
        // it): starting at the forward camp, 38 m up the road, nobody ever saw the foundry. Respawns still go
        // forward while the forward camp is held (availableHighGroundsSpawns, in respawnPlayer).
        const home = this.world.spawnPoints.filter((s) => s.team === player.team && !s.forward);
        if (home.length) return home[index % home.length];
      }
      const currentPhase = this.objectiveState?.phase ?? 0;
      const phaseMatching = this.world.spawnPoints.filter((s) => s.team === player.team && s.phase === currentPhase);
      if (phaseMatching.length) {
        return phaseMatching[index % phaseMatching.length];
      }
      const matching = this.world.spawnPoints.filter((s) => s.team === player.team && (s.phase === undefined || s.phase === 0));
      if (matching.length) {
        return matching[index % matching.length];
      }
    }
    return spawns[index % spawns.length];
  }

  /** Whether a new human may enter, independent of bot-filled team seats. */
  joinError() {
    if (this.customLobby && this.state === 'PLAYING' && publicRoomMode(this.mode)?.joinMidMatch === false)
      return 'A battle in progress cannot accept new competitors.';
    if (this.mode === GAME_MODES.EDGE_OF_VICTORY) {
      if (!['WAITING', 'COUNTDOWN'].includes(this.state)) return 'A battle in progress cannot accept new competitors.';
      return this.players.size < edgeCapacity(this.world) ? null : 'Room is full.';
    }
    // (a Renown trial is one Spellblade's run for account rewards: no one joins it to share or farm the reward)
    if (this.mode === GAME_MODES.RENOWN_TRIALS) return 'Rampage to Renown is a solo trial: start your own from Modes of Mettle.';
    if (![GAME_MODES.FFA, GAME_MODES.BREAKTHROUGH, GAME_MODES.HIGH_GROUNDS, GAME_MODES.RESTLESS_DAY, GAME_MODES.SIEGE_BLADES].includes(this.mode)
      && !(this.mode === GAME_MODES.PRACTICE && this.sharedPractice)) return 'This room is not joinable by invitation.';
    if (!['WAITING', 'COUNTDOWN', 'PLAYING'].includes(this.state)) return 'This match is no longer accepting players.';
    if (this.mode === GAME_MODES.PRACTICE && this.sharedPractice)
      return this.players.size < 8 ? null : 'Room is full.';
    const capacity = this.policy.teamMode ? (this.policy.teamSize ?? 3) * 2 : 8;
    return this.humanActorCount() < capacity ? null : 'Room is full.';
  }

  addPlayer({ id, token, name, spell = DEFAULT_SPELL, ultimate = DEFAULT_ULTIMATE, technique = 'rigid_riposte', ballet = 'spell', preparedSpells = [], siegeLoadout = null, team = null }, nowSec) {
    const joinFailure = this.joinError();
    // Solo and duel creation have their own controlled actor counts and are never public joins.
    if (joinFailure && !([GAME_MODES.BOT_DUEL, GAME_MODES.DUEL, GAME_MODES.PRACTICE, GAME_MODES.RENOWN_TRIALS].includes(this.mode) && !this.sharedPractice)) throw new Error(joinFailure);
    let assigned = null;
    if (this.policy.teamMode) {
      const teamSize = this.policy.teamSize ?? 3;
      if (this.humanActorCount() >= 2 * teamSize) {
        throw new Error('Room is full');
      }
      assigned = assignTeam(this, team, true);
      const humansOnAssigned = [...this.players.values()].filter((p) => p.actorKind === 'human' && p.team === assigned).length;
      if (humansOnAssigned >= teamSize) {
        throw new Error('Room is full');
      }
      const targetTotal = teamSize * 2;
      if (this.players.size >= targetTotal || this.botsProvisioned) {
        const replaceableBot = [...this.players.values()].find((p) => p.actorKind === 'bot' && p.team === assigned);
        if (replaceableBot) this.players.delete(replaceableBot.id);
      }
    } else {
      if (this.players.size >= (this.mode === GAME_MODES.EDGE_OF_VICTORY ? edgeCapacity(this.world) : 8)) {
        throw new Error('Room is full');
      }
    }
    const spawn = this.initialSpawnFor(assigned ? { team: assigned } : {}, this.players.size, nowSec);
    const player = {
      id,
      token,
      name: String(name ?? '').trim().slice(0, 18) || 'Stabborn',
      // the spell carried from the Armory
      spell: isSpell(spell) ? spell : DEFAULT_SPELL,
      // and the ultimate chosen there
      ultimate: isUltimate(ultimate) ? ultimate : DEFAULT_ULTIMATE,
      actorKind: 'human',
      connected: true,
      arenaReady: false,
      lobbyReady: false,
      votes: {},
      disconnectedAt: null,
      disconnectExpiresAt: null,
      ...(this.policy.teamMode ? { team: assigned } : {}),
      ...scoreFields(),
      ...freshCombatState(spawn, nowSec),
    };
    // Ordinary Practice tracks earned Prowess; the tutorial retains its authored meter.
    if(this.mode===GAME_MODES.PRACTICE&&this.localTutorial)player.prowess=PROWESS.full;
    player.startingSpell = player.spell;
    player.technique=normalizeSwordTechnique(technique);
    player.startingTechnique=player.technique;
    player.ballet = player.startingBallet = normalizeBallet(ballet);
    player.preparedSpells = normalizePreparedSpells(player.startingSpell, preparedSpells);
    player.startingPreparedSpells = [...player.preparedSpells];
    player.startingUltimate = player.ultimate;
    player.siegeLoadout=normalizeSiegeLoadout(siegeLoadout);
    this.players.set(id, player);
    this.#reopenLobby();
    if (!this.hostOwnerId) this.hostOwnerId = id;
    if(this.sharedPractice&&!this.sharedPracticeHostId)this.sharedPracticeHostId=id;
    this.emptySince = null;
    return player;
  }

  addServerActor({ id, name, actorKind, spell = null, ultimate = null, team = null }, nowSec) {
    if (!['bot', 'dummy'].includes(actorKind)) throw new Error('Server actor must be bot or dummy');
    const maxCapacity = this.mode === GAME_MODES.EDGE_OF_VICTORY ? edgeCapacity(this.world) : (this.policy.teamMode ? 2 * (this.policy.teamSize ?? 3) : 8);
    if (this.players.size >= maxCapacity) throw new Error('Room is full');
    if (this.players.has(id)) return this.players.get(id);
    const assigned = this.policy.teamMode ? assignTeam(this, team) : null;
    const spawn = this.initialSpawnFor({ team: assigned }, this.players.size, nowSec);
    // (a bot brings a spell it throws, never a ward)
    const spells = Object.values(SPELLS).filter((s) => !calledAtOnce(s) && s.kind !== 'shield').map((s) => s.id);
    const ultimates = Object.keys(ULTIMATES);
    const actor = {
      id,
      token: null,
      name: String(name || (actorKind === 'bot' ? 'Rival Spellblade' : 'Training Dummy')).slice(0, 32),
      // a bot brings either spell, so both turn up in a fight
      spell: isSpell(spell) ? spell : spells[Math.floor(Math.random() * spells.length)],
      // (and either ultimate; a practice dummy, which earns none, the default)
      ultimate: isUltimate(ultimate) ? ultimate : actorKind === 'bot' ? ultimates[Math.floor(Math.random() * ultimates.length)] : DEFAULT_ULTIMATE,
      actorKind,
      connected: false,
      disconnectedAt: null,
      disconnectExpiresAt: null,
      ...(this.policy.teamMode ? { team: assigned } : {}),
      ...scoreFields(),
      ...freshCombatState(spawn, nowSec),
    };
    actor.startingSpell = actor.spell;
    actor.preparedSpells = normalizePreparedSpells(actor.startingSpell, []);
    actor.startingPreparedSpells = [...actor.preparedSpells];
    actor.startingUltimate = actor.ultimate;
    this.players.set(id, actor);
    return actor;
  }

  provisionModeActors(nowSec) {
    if (this.mode === GAME_MODES.EDGE_OF_VICTORY) {
      const target = edgeCapacity(this.world);
      let serial = 1;
      while (this.players.size < target) {
        while (this.players.has('edge-bot-' + this.code + '-' + serial)) serial++;
        const actor = this.addServerActor({ id: 'edge-bot-' + this.code + '-' + serial,
          name: 'Rival ' + serial, actorKind: 'bot' }, nowSec);
        actor.rivalIndex = serial;
        this.#skilled(actor);
        serial++;
      }
      return;
    }
    if (this.mode === GAME_MODES.BOT_DUEL) {
      const existingBots = [...this.players.values()].filter((p) => p.actorKind === 'bot');
      for (let i = existingBots.length; i < this.policy.botCount; i += 1) {
        const actor = this.addServerActor({
          id: `bot-${this.code}-${i + 1}`,
          name: i === 0 ? BOT_SKILLS[this.botSkill].name : `Rival ${i + 1}`,
          actorKind: 'bot',
        }, nowSec);
        actor.rivalIndex = i;
        this.#skilled(actor);
      }
      return;
    }

    if (this.policy.teamMode) {
      this.botsProvisioned = true;
      const teamSize = this.policy.teamSize ?? 3;
      const attackers = [...this.players.values()].filter((p) => p.team === TEAMS.ATTACKERS);
      const defenders = [...this.players.values()].filter((p) => p.team === TEAMS.DEFENDERS);

      while (attackers.length > teamSize) {
        const extraBot = attackers.find((p) => p.actorKind === 'bot');
        if (!extraBot) break;
        this.players.delete(extraBot.id);
        const idx = attackers.indexOf(extraBot);
        if (idx >= 0) attackers.splice(idx, 1);
      }
      while (defenders.length > teamSize) {
        const extraBot = defenders.find((p) => p.actorKind === 'bot');
        if (!extraBot) break;
        this.players.delete(extraBot.id);
        const idx = defenders.indexOf(extraBot);
        if (idx >= 0) defenders.splice(idx, 1);
      }

      let serial = 1;
      while (attackers.length < teamSize) {
        while (this.players.has(`bot-att-${this.code}-${serial}`)) serial += 1;
        const slotIndex = attackers.length;
        const actor = this.addServerActor({
          id: `bot-att-${this.code}-${serial}`,
          name: `Squire ${['Vance', 'Rowan', 'Garrick', 'Thorne', 'Edric'][(serial - 1) % 5]}`,
          actorKind: 'bot',
          team: TEAMS.ATTACKERS,
        }, nowSec);
        actor.team = TEAMS.ATTACKERS;
        actor.rivalIndex = slotIndex;
        this.#skilled(actor);
        attackers.push(actor);
        serial += 1;
      }

      serial = 1;
      while (defenders.length < teamSize) {
        while (this.players.has(`bot-def-${this.code}-${serial}`)) serial += 1;
        const slotIndex = defenders.length;
        const actor = this.addServerActor({
          id: `bot-def-${this.code}-${serial}`,
          name: `Warden ${['Alden', 'Kaelen', 'Bryce', 'Merrick', 'Osric'][(serial - 1) % 5]}`,
          actorKind: 'bot',
          team: TEAMS.DEFENDERS,
        }, nowSec);
        actor.team = TEAMS.DEFENDERS;
        actor.rivalIndex = slotIndex;
        this.#skilled(actor);
        defenders.push(actor);
        serial += 1;
      }
    }
  }

  humanCount() {
    let count = 0;
    for (const p of this.players.values()) if (p.actorKind === 'human' && p.connected) count += 1;
    return count;
  }

  readyHumanCount() {
    let count = 0;
    for (const p of this.players.values()) if (p.actorKind === 'human' && p.connected && p.arenaReady) count += 1;
    return count;
  }

  humanActorCount() {
    let count = 0;
    for (const p of this.players.values()) if (p.actorKind === 'human') count += 1;
    return count;
  }

  connectedCount() {
    return this.humanCount();
  }

  armAutoStart(nowSec) {
    if (!this.policy.autoStart || this.state !== 'WAITING' || this.humanCount() < this.policy.minHumansToStart) return false;
    if (this.mode === GAME_MODES.PRACTICE) {
      this.startMatch(nowSec);
      return true;
    }
    this.provisionModeActors(nowSec);
    if (this.mode === GAME_MODES.BOT_DUEL && this.readyHumanCount() < this.policy.minHumansToStart) return false;
    if (this.policy.teamMode) {
      const targetTotal = (this.policy.teamSize ?? 3) * 2;
      if (this.players.size < targetTotal) return false;
    } else {
      const botCount = [...this.players.values()].filter((p) => p.actorKind === 'bot').length;
      if (botCount < this.policy.botCount) return false;
    }
    this.#beginCountdown(nowSec);
    return true;
  }

  setArenaReady(playerId, ready, nowSec) {
    if (this.mode !== GAME_MODES.BOT_DUEL || ['PLAYING', 'FINISHED'].includes(this.state)) return false;
    const player = this.players.get(playerId);
    if (!player || player.actorKind !== 'human' || !player.connected) return false;
    player.arenaReady = Boolean(ready);
    if (!player.arenaReady) {
      if (this.state === 'COUNTDOWN') {
        this.state = 'WAITING';
        this.countdownEndsAt = null;
      }
      return true;
    }
    if (this.state === 'WAITING') this.armAutoStart(nowSec);
    return true;
  }

  // Disconnects do not reassign ownership until the grace period expires.
  hostId() {
    if (this.hostOwnerId && this.players.has(this.hostOwnerId)) return this.hostOwnerId;
    this.hostOwnerId = [...this.players.values()].find(p => p.actorKind === 'human' && p.connected)?.id
      ?? [...this.players.values()].find(p => p.actorKind === 'human')?.id ?? null;
    return this.hostOwnerId;
  }

  // A changing roster must not sweep a new arrival into someone else's countdown.
  #reopenLobby() {
    if (!this.customLobby || !['COUNTDOWN', 'WAITING'].includes(this.state)) return;
    // The last unready player can leave. Require a fresh confirmation
    // instead of stranding everyone else with an already-pressed button.
    if (this.state === 'WAITING' && [...this.players.values()].some(p =>
      p.actorKind === 'human' && p.connected && !p.lobbyReady)) return;
    this.state = 'WAITING';
    this.countdownEndsAt = null;
    for (const p of this.players.values()) p.lobbyReady = false;
  }

  #beginCountdown(nowSec) {
    this.state = 'COUNTDOWN';
    this.countdownEndsAt = nowSec + (this.policy.countdownSec ?? COUNTDOWN_SEC);
    this.autoStartAt = null;
  }

  // Like team modes, Edge fills open seats at the start. FFA needs a real rival.
  lobbyMinimum() {
    return this.customLobby && this.mode === GAME_MODES.EDGE_OF_VICTORY ? 1 : this.policy.minHumansToStart;
  }

  /** Ready check: when every connected Spellblade is ready, the countdown begins. */
  setReady(playerId, ready, nowSec) {
    if ((!this.policy.readyCheck && !this.policy.teamMode) || this.state !== 'WAITING') return false;
    const player = this.players.get(playerId);
    if (!player || player.actorKind !== 'human' || !player.connected) return false;
    player.lobbyReady = Boolean(ready);
    const humans = [...this.players.values()].filter((p) => p.actorKind === 'human' && p.connected);
    if (humans.length >= this.lobbyMinimum() && humans.every((p) => p.lobbyReady)) {
      if (this.policy.teamMode) this.provisionModeActors(nowSec);
      this.#beginCountdown(nowSec);
    }
    return true;
  }

  /** Private waiting rooms belong to their longest-standing connected human. */
  configureRoom(playerId, patch, nowSec) {
    if (this.state !== 'WAITING' || playerId !== this.hostId() || !this.players.get(playerId)?.connected) return 'Only the room host may change settings before the countdown.';
    const settings = roomSettings(this, patch);
    if (settings.error) return settings.error;
    if (!this.isPrivate && !publicRoomMode(settings.mode)) return 'That mode requires a private room.';
    if (this.humanActorCount() > (['BREAKTHROUGH', 'HIGH_GROUNDS', 'RESTLESS_DAY', 'SIEGE_BLADES'].includes(settings.mode) ? settings.teamSize * 2 : settings.mode === GAME_MODES.EDGE_OF_VICTORY ? edgeCapacity(getWorld(settings.worldId)) : 8)) return 'Too many Spellblades for that team size.';
    const world = getWorld(settings.worldId);
    const previousMode=this.mode;
    // Everything is validated before actors or geometry change.
    for (const [id, actor] of this.players) if (actor.actorKind !== 'human') this.players.delete(id);
    this.mode = settings.mode;
    this.policy = { ...getModePolicy(settings.mode), matchSeconds: settings.matchSeconds,
      ...(settings.teamSize ? {teamSize:settings.teamSize,botCount:settings.teamSize*2-1} : {}) };
    this.scoreToWin = settings.scoreToWin;
    if (settings.botSkill) this.setBotSkill(settings.botSkill);
    // (the mode's own rules, rebuilt from these when it initialises: Siege Blades' format, rounds and sides)
    this.siegeBladesSettings = settings.siegeBladesSettings ?? null;
    this.worldId = settings.worldId; this.world = world;
    this.highGrounds = settings.mode === GAME_MODES.HIGH_GROUNDS ? createHighGroundsState(world) : null;
    this.edgeOfVictory = null;
    this.objectiveState = this.policy.teamMode && settings.mode !== GAME_MODES.HIGH_GROUNDS && !modeCall(this,'ownsTeamObjectives') ? createObjectiveState(world.objectives ?? []) : null;
    if (this.objectiveState && typeof world.forObjective === 'function') this.world = world.forObjective(this.objectiveState);
    this.structures = createStructureState(world, (this.structures?.revision ?? 0) + 1);
    this.projectiles.clear();this.ruptures=[];this.teamMarks=[];
    this.soFistication=null;this.soFistRevision++;
    this.fightFlight=null;this.fightFlightRevision++;this.fightFlightProjectiles=new Map();
    this.flightBurnZones=[];
    this._legacyDragOon=null;this.dragOonRevision=(this.dragOonRevision??0)+1;
    this.dragOonFlames=[];this.dragOonSteamRings=[];this.dragOonRazeFields=[];this.dragOonSuppressionZones=[];this.dragOonEmbers=[];
    this.biByeLlista=world.ballistaEmplacement?createBiByeLlista(world.ballistaEmplacement):null;
    this.biByeRevision=(this.biByeRevision??0)+1;this.bibyeProjectiles=new Map();
    modeCall(this,'init');
    this.botsProvisioned=false;this.autoStartAt=null;
    let index=0;
    const assigned={ATTACKERS:0,DEFENDERS:0};
    for(const p of this.players.values()) {
      if(this.policy.teamMode){
        const preferred=previousMode===this.mode?p.team:null;
        p.team=preferred&&assigned[preferred]<settings.teamSize?preferred:(assigned.ATTACKERS<=assigned.DEFENDERS?TEAMS.ATTACKERS:TEAMS.DEFENDERS);
        assigned[p.team]++;
      } else p.team=null;
      Object.assign(p,freshCombatState(this.initialSpawnFor(p,index++,nowSec),nowSec),scoreFields());
      p.lobbyReady=false;p.arenaReady=false;p.votes={};
    }
    if(this.policy.teamMode)this.provisionModeActors(nowSec);
    return null;
  }

  swapPlayers(playerId, firstId, secondId, nowSec) {
    if (!this.policy.teamMode || this.state !== 'WAITING' || playerId !== this.hostId() || !this.players.get(playerId)?.connected) return 'Only the host may arrange teams before the countdown.';
    const first=this.players.get(firstId),second=this.players.get(secondId);
    if(!first || !second || first.id===second.id || first.team===second.team)return 'Choose two Spellblades on opposite sides.';
    [first.team,second.team]=[second.team,first.team];
    for(const p of [first,second])Object.assign(p,freshCombatState(this.initialSpawnFor(p,0,nowSec),nowSec));
    for(const p of this.players.values())p.lobbyReady=false;
    this.autoStartAt=null;
    return null;
  }

  /** Switch a human player's team in a waiting/lobby team room, swapping with a bot to maintain team slots. */
  switchTeam(playerId, requestedTeam = null, nowSec = 0) {
    if (!this.policy.teamMode || this.state !== 'WAITING') return false;
    const player = this.players.get(playerId);
    if (!player || player.actorKind !== 'human') return false;
    const nextTeam = (requestedTeam === TEAMS.ATTACKERS || requestedTeam === TEAMS.DEFENDERS)
      ? requestedTeam
      : (player.team === TEAMS.ATTACKERS ? TEAMS.DEFENDERS : TEAMS.ATTACKERS);
    if (nextTeam === player.team) return true;
    const teamSize = this.policy.teamSize ?? 3;
    const humansOnNextTeam = [...this.players.values()].filter((p) => p.actorKind === 'human' && p.team === nextTeam).length;
    if (humansOnNextTeam >= teamSize) return false;

    const oldTeam = player.team;
    const swapBot = [...this.players.values()].find((p) => p.actorKind === 'bot' && p.team === nextTeam);
    player.team = nextTeam;
    if (swapBot) {
      swapBot.team = oldTeam;
      const prefix = oldTeam === TEAMS.ATTACKERS ? 'Squire' : 'Warden';
      const names = oldTeam === TEAMS.ATTACKERS ? ['Vance', 'Rowan', 'Garrick', 'Thorne', 'Edric'] : ['Alden', 'Kaelen', 'Bryce', 'Merrick', 'Osric'];
      swapBot.name = `${prefix} ${names[(swapBot.rivalIndex ?? 0) % names.length]}`;
    }
    const spawn = this.initialSpawnFor(player, 0, nowSec);
    player.position = { x: spawn.x, y: spawn.y, z: spawn.z };
    player.yaw = spawn.yaw ?? 0;
    for (const p of this.players.values()) p.lobbyReady = false;
    return true;
  }

  /** A knight emotes (shared/sim/emotes.mjs): told to everyone, on his feet, a few seconds apart. */
  emote(playerId, intent, nowSec = 0) {
    const player = this.players.get(playerId);
    if (!player || !player.alive || !emoteOf(intent)) return false;
    if (nowSec < (player.nextEmoteAt ?? -Infinity)) return false;
    player.nextEmoteAt = nowSec + EMOTE_RULE.gapSec;
    this.events.push({ type: 'emote', playerId, intent, at: nowSec });
    return true;
  }

  /** Contextual team target or objective ping/mark (max 2 active per team, 6s duration). */
  markTarget(playerId, { targetId = null } = {}, nowSec = 0) {
    if (!this.policy.teamMode || this.state !== 'PLAYING') return false;
    const player = this.players.get(playerId);
    if (!player || !player.alive || !player.team) return false;
    if (nowSec < (player.nextMarkAt ?? -Infinity)) return false;
    player.nextMarkAt = nowSec + 1.2;

    this.teamMarks = (this.teamMarks ?? []).filter((m) => m.expiresAt > nowSec);

    let chosenTarget = null;
    if (targetId && this.players.has(targetId)) {
      const candidate = this.players.get(targetId);
      if (candidate.alive && candidate.team && candidate.team !== player.team) chosenTarget = candidate;
    }
    if (!chosenTarget) {
      const lookX = -Math.sin(player.yaw);
      const lookZ = -Math.cos(player.yaw);
      let bestScore = 0.965;
      for (const other of this.players.values()) {
        if (!other.alive || !other.team || other.team === player.team) continue;
        const dx = other.position.x - player.position.x;
        const dz = other.position.z - player.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.5 || dist > 32) continue;
        const dot = (dx * lookX + dz * lookZ) / dist;
        if (dot > bestScore) {
          bestScore = dot;
          chosenTarget = other;
        }
      }
    }

    const activeObj = this.objectiveState?.objectives?.[this.objectiveState.index] ?? null;
    const mark = chosenTarget
      ? {
          id: `mark-${this.tickNumber}-${player.id}`,
          team: player.team,
          byId: player.id,
          byName: player.name,
          kind: 'enemy',
          targetId: chosenTarget.id,
          label: chosenTarget.name,
          position: { ...chosenTarget.position },
          createdAt: nowSec,
          expiresAt: nowSec + 6.0,
        }
      : activeObj
        ? {
            id: `mark-${this.tickNumber}-${player.id}`,
            team: player.team,
            byId: player.id,
            byName: player.name,
            kind: 'objective',
            targetId: activeObj.id,
            label: activeObj.name,
            position: { ...activeObj.position },
            createdAt: nowSec,
            expiresAt: nowSec + 6.0,
          }
        : null;

    if (!mark) return false;
    this.teamMarks = this.teamMarks.filter((m) => !(m.team === player.team && (m.byId === player.id || m.targetId === mark.targetId)));
    const teamActive = this.teamMarks.filter((m) => m.team === player.team);
    if (teamActive.length >= 2) {
      const oldest = teamActive[0];
      this.teamMarks = this.teamMarks.filter((m) => m !== oldest);
    }
    this.teamMarks.push(mark);
    this.events.push({
      type: 'teamMark',
      playerId: player.id,
      playerName: player.name,
      team: player.team,
      kind: mark.kind,
      targetId: mark.targetId,
      label: mark.label,
      position: mark.position,
      expiresAt: mark.expiresAt,
      at: nowSec,
    });
    return true;
  }

  // older clients sent startMatch: it now just marks the sender ready
  requestStart(playerId, nowSec) {
    return this.setReady(playerId, true, nowSec);
  }

  /** A vote on the next match's arena or score (majority of connected Spellblades decides at the start). */
  vote(playerId, key, value) {
    if (this.isPrivate || !this.policy.votes || ['PLAYING', 'COUNTDOWN', 'REMATCH_COUNTDOWN'].includes(this.state)) return false;
    const player = this.players.get(playerId);
    const options = VOTE_OPTIONS[key];
    if (!player || player.actorKind !== 'human' || !options) return false;
    const choice = key === 'world' ? String(value) : Number(value);
    if (key === 'world' ? !options.includes(choice) : !validRoomNumber(key, choice)) return false;
    player.votes = { ...(player.votes ?? {}), [key]: choice };
    return true;
  }

  /** Counts per option and the choice that would apply now. */
  tallyVotes() {
    const result = {};
    const current = { world: this.worldId, score: this.scoreToWin, time: this.policy.matchSeconds };
    for (const [key, options] of Object.entries(VOTE_OPTIONS)) {
      const choices = [...options];
      if (key !== 'world') for (const p of this.players.values()) {
        if (p.actorKind === 'human' && p.connected && validRoomNumber(key, p.votes?.[key]) && !choices.includes(p.votes[key])) choices.push(p.votes[key]);
      }
      const counts = Object.fromEntries(choices.map((option) => [option, 0]));
      for (const p of this.players.values()) {
        if (p.actorKind !== 'human' || !p.connected) continue;
        const choice = p.votes?.[key];
        if (choice !== undefined && choice in counts) counts[choice] += 1;
      }
      const best = Math.max(0, ...Object.values(counts));
      const leaders = Object.keys(counts).filter((option) => counts[option] === best && best > 0);
      // a tie (or no votes) keeps what the room has now
      const chosen = leaders.length === 1 ? leaders[0] : String(current[key]);
      result[key] = { counts, chosen: key === 'world' ? chosen : Number(chosen) };
    }
    return result;
  }

  #applyVotes() {
    if (this.isPrivate || !this.policy.votes) return;
    const tally = this.tallyVotes();
    if (tally.world.chosen !== this.worldId) {
      try {
        this.world = getWorld(tally.world.chosen);
        this.worldId = tally.world.chosen;
        const template = getWorld(this.worldId);
        if (typeof template?.forObjective === 'function' && this.objectiveState)
          this.world = template.forObjective(this.objectiveState);
        else if (this.worldId === WORLD_IDS.BASTION_BREACH && this.objectiveState)
          this.world = bastionBreachForObjective(this.objectiveState);
        this.biByeLlista = this.world.ballistaEmplacement ? createBiByeLlista(this.world.ballistaEmplacement) : null;
        this.fightFlight=null;this.fightFlightRevision++;this.fightFlightProjectiles=new Map();this.flightBurnZones=[];
    this._legacyDragOon=null;this.dragOonRevision=(this.dragOonRevision??0)+1;
    this.dragOonFlames=[];this.dragOonSteamRings=[];this.dragOonRazeFields=[];this.dragOonSuppressionZones=[];this.dragOonEmbers=[];
        this.biByeRevision = (this.biByeRevision ?? 0) + 1;
        this.bibyeProjectiles = new Map();
      } catch { /* unknown world: keep the current one */ }
    }
    if (Number.isFinite(tally.score.chosen)) this.scoreToWin = tally.score.chosen;
    if (Number.isFinite(tally.time.chosen)) this.policy.matchSeconds = tally.time.chosen;
  }

  /** A Spellblade leaves for good (to seek a duel, for instance): their slot is freed at once. */
  removePlayer(id, nowSec) {
    const player = this.players.get(id);
    if (!player || player.actorKind !== 'human') return false;
    this.dismountPlayerFromMachines(player, nowSec, false);
    this.players.delete(id);
    this.#reopenLobby();
    if (this.mode === GAME_MODES.EDGE_OF_VICTORY) eliminateEdgePlayer(this, id, nowSec, 'forfeit');
    if (this.hostOwnerId === id) this.hostOwnerId = null;
    if(this.sharedPractice&&this.sharedPracticeHostId===id)
      this.sharedPracticeHostId=[...this.players.values()].find(p=>p.id!==id&&p.actorKind==='human'&&p.connected)?.id??null;
    this.rematchVotes.delete(id);
    if (this.humanActorCount() === 0) {
      if (this.emptySince === null) this.emptySince = nowSec;
    } else if (this.policy.teamMode && this.botsProvisioned) {
      this.provisionModeActors(nowSec);
    }
    return true;
  }

  disconnectPlayer(id, nowSec) {
    const player = this.players.get(id);
    if (!player || player.actorKind !== 'human') return;
    abandonRealm(player);
    // A dropped connection must not leave a five-spin hold armed server-side.
    // The standard interruption cooldown still applies on reconnection.
    interruptSwordTechnique(player,nowSec);
    this.dismountPlayerFromMachines(player, nowSec, true);
    player.connected = false;
    if(this.sharedPractice&&this.sharedPracticeHostId===id)
      this.sharedPracticeHostId=[...this.players.values()].find(p=>p.id!==id&&p.actorKind==='human'&&p.connected)?.id??null;
    player.arenaReady = false;
    player.lobbyReady = false;
    this.#reopenLobby();
    player.disconnectedAt = nowSec;
    player.disconnectExpiresAt = nowSec + RECONNECT_GRACE_SEC;
    player.input = {
      forward: 0,
      right: 0,
      jump: false,
      sprint: false,
      yaw: player.yaw,
      pitch: player.pitch,
    };
    player.sprinting = false;
    interruptSwordTechnique(player,nowSec);
    player.attackHeld = false;
    player.attackActive = false;
    player.attackQueued = false;
    player.attackNextStrike = 0;
    player.attackCommitted = 0;
    player.guarding = false;
    player.guardHeld = false;
    player.attackButton = false;
    player.guardButton = false;
    player.pendingSpell = null;
    player.gauntlet = null;
    player.castEndsAt = 0;
    if (this.mode === GAME_MODES.BOT_DUEL && this.state === 'COUNTDOWN') {
      this.state = 'WAITING';
      this.countdownEndsAt = null;
    }
  }

  reconnectPlayer(token, nowSec) {
    for (const player of this.players.values()) {
      if (player.actorKind !== 'human' || player.token !== token) continue;
      if (player.disconnectExpiresAt !== null && nowSec <= player.disconnectExpiresAt) {
        player.connected = true;
        this.#reopenLobby();
        player.disconnectedAt = null;
        player.disconnectExpiresAt = null;
        if(this.sharedPractice&&!this.sharedPracticeHostId)this.sharedPracticeHostId=player.id;
        if (this.mode === GAME_MODES.BOT_DUEL && this.state !== 'PLAYING') player.arenaReady = false;
        this.emptySince = null;
        if (!this.customLobby && this.policy.autoStart && (!this.policy.teamMode || [...this.players.values()].filter(p=>p.actorKind==='human'&&p.connected).every(p=>p.lobbyReady))) this.armAutoStart(nowSec);
        return player;
      }
    }
    return null;
  }

  tick(nowSec) {
    let expiredHuman = false;
    for (const [id, player] of this.players) {
      if (player.actorKind === 'human'
        && !player.connected
        && player.disconnectExpiresAt !== null
        && nowSec > player.disconnectExpiresAt) {
        this.dismountPlayerFromMachines(player, nowSec, false);
        this.players.delete(id);
        if (this.mode === GAME_MODES.EDGE_OF_VICTORY) eliminateEdgePlayer(this, id, nowSec, 'disconnected');
        if (this.hostOwnerId === id) this.hostOwnerId = null;
        this.rematchVotes.delete(id);
        expiredHuman = true;
      }
    }
    if (expiredHuman && this.policy.teamMode && this.botsProvisioned && this.humanActorCount() > 0) {
      this.provisionModeActors(nowSec);
    }
    if (this.teamMarks?.length) {
      this.teamMarks = this.teamMarks.filter((m) => {
        if (m.expiresAt <= nowSec) return false;
        if (m.kind === 'enemy') {
          const target = this.players.get(m.targetId);
          if (!target || !target.alive) return false;
          m.position = { ...target.position };
        }
        return true;
      });
    }

    if (this.humanActorCount() === 0) {
      if (this.emptySince === null) this.emptySince = nowSec;
    } else {
      this.emptySince = null;
    }

    // ready check rooms start on their own a little after a second Spellblade arrives
    if (!this.customLobby && this.policy.readyCheck && this.state === 'WAITING') {
      if (this.humanCount() >= this.policy.minHumansToStart) {
        if (this.autoStartAt === null) this.autoStartAt = nowSec + this.autoStartAfterSec;
        else if (nowSec >= this.autoStartAt) this.#beginCountdown(nowSec);
      } else {
        this.autoStartAt = null;
      }
    }

    // a duellist who is gone for good forfeits
    if (this.policy.forfeit && this.state === 'PLAYING' && this.humanActorCount() < this.policy.minHumansToStart) {
      const remaining = [...this.players.values()].find((p) => p.actorKind === 'human');
      this.finish(remaining?.id ?? null, nowSec, 'forfeit');
    }

    const countdownNeedsReadyHuman = this.mode === GAME_MODES.BOT_DUEL
      && this.readyHumanCount() < this.policy.minHumansToStart;
    if (this.state === 'COUNTDOWN' && (this.humanCount() < this.lobbyMinimum() || countdownNeedsReadyHuman)) {
      this.state = 'WAITING';
      this.countdownEndsAt = null;
    } else if (this.state === 'COUNTDOWN' && nowSec >= this.countdownEndsAt) {
      this.startMatch(nowSec);
    } else if (this.state === 'REMATCH_COUNTDOWN' && nowSec >= this.countdownEndsAt) {
      this.startMatch(nowSec);
    }

    if (this.state === 'PLAYING'
      && this.policy.timed
      && !this.suddenDeath
      && this.matchStartedAt !== null) {
      if (modeCall(this,'onTime',nowSec)) {
        // Dedicated mode handles deadline; no Breakthrough overtime.
      } else if (this.mode === GAME_MODES.HIGH_GROUNDS) {
        if (nowSec >= this.matchStartedAt + this.policy.matchSeconds) finishHighGroundsOnTime(this, nowSec);
      } else if (this.policy.teamMode) {
        const timeExpired = nowSec >= this.matchStartedAt + this.policy.matchSeconds;
        const obj = this.objectiveState;
        const hasAttackers = (obj?.attackersCount ?? 0) > 0;
        const isCapturing = (obj?.capturing || obj?.contested) && (obj?.progress ?? 0) > 0.001;

        if (timeExpired) {
          let hasAttackers = false;
          if (obj) {
            const currentObj = obj.objectives[obj.index];
            if (currentObj) {
              const center = currentObj.position;
              const radSq = currentObj.radius * currentObj.radius;
              for (const p of this.players.values()) {
                if (p.alive && p.team === TEAMS.ATTACKERS) {
                  const dx = p.position.x - center.x;
                  const dz = p.position.z - center.z;
                  if (dx * dx + dz * dz <= radSq) {
                    hasAttackers = true;
                    break;
                  }
                }
              }
            }
          }
          const isCapturing = (obj?.capturing || obj?.contested) && (obj?.progress ?? 0) > 0.001;

          if (this.overtime) {
            // Already in overtime: check if defenders have cleared attackers for >= 3.0s
            if (!hasAttackers) {
              if (this.overtimeClearedAt === null) {
                this.overtimeClearedAt = nowSec;
              }
              if (nowSec - this.overtimeClearedAt >= 3.0) {
                this.overtime = false;
                if (obj) obj.overtime = false;
                this.finish(TEAMS.DEFENDERS, nowSec, 'defense');
              }
            } else {
              this.overtimeClearedAt = null;
            }
          } else if (hasAttackers || isCapturing) {
            this.overtime = true;
            this.overtimeStartedAt = nowSec;
            this.overtimeClearedAt = null;
            if (obj) obj.overtime = true;
            this.events.push({ type: 'overtimeStarted', at: nowSec });
          } else {
            this.overtime = false;
            if (obj) obj.overtime = false;
            this.finish(TEAMS.DEFENDERS, nowSec, 'defense');
          }
        }
      } else if (nowSec >= this.matchStartedAt + this.policy.matchSeconds) {
        let max = -1;
        let leaders = [];
        for (const p of this.players.values()) {
          if (p.kills > max) {
            max = p.kills;
            leaders = [p.id];
          } else if (p.kills === max) {
            leaders.push(p.id);
          }
        }
        if (leaders.length === 1) this.finish(leaders[0], nowSec);
        else {
          this.suddenDeath = true;
          this.suddenDeathLeaders = leaders;
        }
      }
    }
    if (this.mode === GAME_MODES.RENOWN_TRIALS && this.state === 'PLAYING')
      stepRenownTrial(this, nowSec);
    // Server-owned restoration after siege breaches. Geometry is restored only
    // when its original footprint is safe for living players and machines.
    stepStructureRestoration(this,nowSec);
  }

  startMatch(nowSec) {
    resetChallengeTracking(this);
    this.#applyVotes();
    this.state = 'PLAYING';
    if (this.mode === GAME_MODES.EDGE_OF_VICTORY) this.provisionModeActors(nowSec);
    this.matchStartedAt = nowSec;
    this.countdownEndsAt = null;
    this.winnerId = null;
    this.winnerTeam = null;
    this.suddenDeath = false;
    this.suddenDeathLeaders = [];
    this.rematchVotes.clear();
    this.teamMarks = [];
    this.overtime = false;
    this.overtimeStartedAt = null;
    this.overtimeClearedAt = null;
    // An optional mode can reset transient spawn progression before players
    // and replacement bots are assigned their starting positions.
    modeCall(this,'beforeSpawns',nowSec);
    if (this.policy.teamMode) {
      if (this.botsProvisioned) this.provisionModeActors(nowSec);
      this.highGrounds = this.mode === GAME_MODES.HIGH_GROUNDS ? createHighGroundsState(getWorld(this.worldId)) : null;
      this.objectiveState = (this.mode === GAME_MODES.HIGH_GROUNDS || modeCall(this,'ownsTeamObjectives')) ? null : createObjectiveState(this.world.objectives ?? []);
      const template = getWorld(this.worldId);
      if (typeof template?.forObjective === 'function')
        this.world = template.forObjective(this.objectiveState, nowSec);
      else if (this.worldId === WORLD_IDS.BASTION_BREACH)
        this.world = bastionBreachForObjective(this.objectiveState);
    }
    // Match reset restores canonical geometry before rebuilding authoritative defense state.
    this.roundGeneration = (this.roundGeneration ?? 0) + 1;
    this.machines.clear();
    const baseWorld = getWorld(this.worldId);
    this.structures = createStructureState(baseWorld, (this.structures?.revision ?? 0) + 1);
    this.soFistication = null;
    this.soFistRevision++;
    this.fightFlight=null;this.fightFlightRevision++;this.fightFlightProjectiles=new Map();this.flightBurnZones=[];
    this._legacyDragOon=null;this.dragOonRevision=(this.dragOonRevision??0)+1;
    this.dragOonFlames=[];this.dragOonSteamRings=[];this.dragOonRazeFields=[];this.dragOonSuppressionZones=[];this.dragOonEmbers=[];
    if (this.policy.teamMode) {
      for (const emplacement of baseWorld.siegeEmplacements ?? []) {
        if (!this.objectiveState && this.mode !== GAME_MODES.RESTLESS_DAY) continue;
        if (emplacement.type !== 'so-fist-ication' || !emplacement.phases.includes(this.objectiveState?.phase ?? 0)) continue;
        const ram = createSoFistication({ ...emplacement, emplacementId: emplacement.id, id: `${emplacement.id}-${this.soFistRevision}` });
        const pose = soFistTerrainPose(ram, this.world);
        if (pose && soFistClear({ ...ram, ...pose }, this.world, [], {operatorStation:true})) this.soFistication = Object.assign(ram, pose);
        break;
      }
    }
    // Breakthrough emplacements reset per match; Practice controls its own vehicle.
    if (baseWorld.ballistaEmplacement || this.mode !== GAME_MODES.PRACTICE) {
      this.biByeLlista = baseWorld.ballistaEmplacement ? createBiByeLlista(baseWorld.ballistaEmplacement) : null;
      this.biByeRevision = (this.biByeRevision ?? 0) + 1;
      this.bibyeProjectiles = new Map();
    }
    // Restless Day defender siege machines (emplaced inside the castle walls to hold the breaches).
    if (this.mode === GAME_MODES.RESTLESS_DAY && Array.isArray(baseWorld.defenderSiegeEmplacements)) {
      for (const emp of baseWorld.defenderSiegeEmplacements) {
        if (emp.type === 'bi-bye-llista') {
          this.addMachine(createBiByeLlista({ ...emp, id: `${emp.id}-${this.roundGeneration}` }));
        } else if (emp.type === 'so-fist-ication') {
          const ram = createSoFistication({ ...emp, emplacementId: emp.id, id: `${emp.id}-${this.roundGeneration}` });
          const pose = soFistTerrainPose(ram, this.world);
          if (pose && soFistClear({ ...ram, ...pose }, this.world, [], { operatorStation: true })) {
            this.addMachine(Object.assign(ram, pose));
          } else {
            this.addMachine(ram);
          }
        }
      }
    }
    // A rematch must never revive, retain or count bots from the prior run.
    if (this.mode === GAME_MODES.RENOWN_TRIALS) {
      for (const [id, actor] of this.players)
        if (actor.actorKind === 'bot' && actor.trialRunId) this.players.delete(id);
    }
    if (this.mode === GAME_MODES.RESTLESS_DAY && this.restlessDay) this.restlessDay.phase = 0;
    let i = 0;
    for (const player of this.players.values()) {
      player.operatingRamId = null;
      player.operatingFightFlightId = null;
      const spawn = this.initialSpawnFor(player, i, nowSec);
      player.spell = isSpell(player.startingSpell) ? player.startingSpell : player.spell;
      player.technique = normalizeSwordTechnique(player.startingTechnique);
      player.ballet = normalizeBallet(player.startingBallet);
      player.preparedSpells = normalizePreparedSpells(player.spell, player.startingPreparedSpells ?? player.preparedSpells);
      player.ultimate = isUltimate(player.startingUltimate) ? player.startingUltimate : player.ultimate;
      Object.assign(player, freshCombatState(spawn, nowSec));
      if (this.mode === GAME_MODES.EDGE_OF_VICTORY) bareHands(player); else player.edgeCarries = null;
      player.killfeedPreviousKiller=null;
      player.killfeedConsecutiveDeaths=0;
      player.killfeedPelting=null;
      player.medescisionTrail=null;
      player.killfeedDamageContributors=[];
      player.killfeedElementalSources=[];
      player.killfeedCircleChase=null;
      player.killfeedInsideCircles={};
      // Only the authored tutorial begins with a prefilled Prowess meter.
      if(this.mode===GAME_MODES.PRACTICE && this.localTutorial && player.actorKind==='human')
        player.prowess=PROWESS.full;
      i += 1;
    }
    this.projectiles.clear();
    this.ruptures = [];
    this.sunderFields = [];
    this.airWakes = [];
    this.emblems = [];
    this.balletStorms = [];
    this.edgeOfVictory = this.mode === GAME_MODES.EDGE_OF_VICTORY ? createEdgeOfVictoryState(this.world, nowSec, null, edgeSeed(this.code, this.roundGeneration)) : null;
    if (this.edgeOfVictory) {
      this.edgeOfVictory.rumours = placeOldMachines(this, this.edgeOfVictory.config.oldMachines, edgeSeed(this.code, this.roundGeneration));
      updateEdgeSurvivors(this, nowSec);
    }
    for (const player of this.players.values()) player.lobbyReady = false;
    // (a mode that asks for it opens in peace: its bots start nothing for a few seconds, or until a player does)
    beginPeace(this, nowSec, this.policy.openingPeaceSec ?? 0);
    this.courtesy = Boolean(this.policy.newcomerCourtesy);
    if (this.mode === GAME_MODES.RENOWN_TRIALS) beginRenownTrial(this, nowSec);
    modeCall(this,'reset',nowSec);
    this.events.push({ type: 'matchStarted', at: nowSec });
  }

  recordKill(killerId, victimId, nowSec) {
    const killer = this.players.get(killerId);
    const victim = this.players.get(victimId);
    if (!killer || !victim || this.state !== 'PLAYING') return;
    if (areAllies(this, killerId, victimId)) return;
    killer.kills += 1;
    victim.deaths += 1;
    if (this.policy.scored && Number.isFinite(this.scoreToWin) && killer.kills >= this.scoreToWin) {
      this.finish(killerId, nowSec);
      return;
    }
    if (this.policy.scored && this.suddenDeath && this.suddenDeathLeaders.includes(killerId)) {
      this.finish(killerId, nowSec);
    }
  }

  finish(winnerId, nowSec, reason = 'score') {
    if(this.state==='FINISHED')return;
    for(const p of this.players.values()) abandonRealm(p);
    this.state = 'FINISHED';
    this.winnerId = winnerId;
    if (this.policy.teamMode) {
      this.winnerTeam = (winnerId === TEAMS.ATTACKERS || winnerId === TEAMS.DEFENDERS)
        ? winnerId
        : (this.players.get(winnerId)?.team ?? null);
    }
    this.finishReason = reason;
    this.events.push({ type: 'matchEnded', winnerId, winnerTeam: this.winnerTeam ?? null, reason, at: nowSec });
    recordChallengeFact(this, { type: 'matchFinished', winnerId, reason, at: nowSec });
  }

  requestRematch(playerId, nowSec) {
    if (!this.policy.allowRematchVote || this.state !== 'FINISHED' || !this.players.has(playerId)) return false;
    this.rematchVotes.add(playerId);
    const connectedIds = [...this.players.values()]
      .filter((p) => p.actorKind === 'human' && p.connected)
      .map((p) => p.id);
    const minForRematch = this.policy.teamMode || (this.mode === GAME_MODES.RENOWN_TRIALS || (this.mode === GAME_MODES.EDGE_OF_VICTORY && this.lobbyMinimum() === 1)) ? 1 : 2;
    const unanimous = connectedIds.length >= minForRematch && connectedIds.every((id) => this.rematchVotes.has(id));
    if (!unanimous) return false;
    for (const p of this.players.values()) Object.assign(p, scoreFields());
    this.state = 'REMATCH_COUNTDOWN';
    this.countdownEndsAt = nowSec + (this.policy.countdownSec ?? COUNTDOWN_SEC);
    this.winnerId = null;
    this.suddenDeath = false;
    this.suddenDeathLeaders = [];
    return true;
  }

  isCleanupEligible(nowSec) {
    return this.humanActorCount() === 0 && this.emptySince !== null && nowSec - this.emptySince >= CLEANUP_SEC;
  }
}

export const ROOM_RULES = Object.freeze({
  COUNTDOWN_SEC, MATCH_SEC, RECONNECT_GRACE_SEC, CLEANUP_SEC, SCORE_TO_WIN, AUTO_START_PUBLIC_SEC, AUTO_START_PRIVATE_SEC,
});
