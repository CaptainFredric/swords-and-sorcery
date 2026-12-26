import { observeChallengeFacts, challengeProgressFor } from '../../shared/sim/challenges.mjs';
import {assembleSoFistAsset} from '../../scripts/assemble-so-fist-v26.mjs';
import { eligibleChallengeParticipant } from './challengeSettlement.mjs';
import { applySavedLoadout } from './savedLoadout.mjs';
import {normalizeSwordTechnique} from '../../shared/src/swordTechniqueContracts.mjs';
import http from 'node:http';
import { ProfileStore, assessMatchReward } from './ProfileStore.mjs';
import { pendingTrialAward, commitTrialAward } from './renownTrialSettlement.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { acceptWebSocket, encodeJsonFrame, SnapshotStream } from './websocket.mjs';
import { RoomManager } from '../../shared/sim/RoomManager.mjs';
import { Matchmaker } from './rooms/Matchmaker.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { createFixedTickScheduler } from './fixedTickScheduler.mjs';
import { expireStaleMovementInputs } from './staleInputs.mjs';
import { applyRoomCommand, serializeLobby, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { DEFAULT_SPELL, isSpell } from '../../shared/src/spells.mjs';
import { stepBotControllers } from '../../shared/sim/BotController.mjs';
import { spawnPracticeDummy, stepPracticeActors } from '../../shared/sim/practice.mjs';
import { GAME_MODES, BREAKTHROUGH_ARENAS, HIGH_GROUNDS_ARENAS, arenaForMode, arenasForMode } from '../../shared/src/modes.mjs';
import { DEFAULT_ULTIMATE, isUltimate } from '../../shared/src/ultimates.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const TICK_RATE = 30;
// Unacknowledged snapshots in flight to one client may span at most this.
export const SNAPSHOT_ACK_WINDOW_TICKS = Math.round(0.75 * TICK_RATE);
// A missing/delayed ACK must not permanently starve a live match of snapshots.
// Send just one fresh recovery probe per interval while the ACK window is full.
export const SNAPSHOT_RECOVERY_PROBE_SEC = 2;
/** ACK-window backpressure with bounded liveness probes. The window is
 * measured to the tick about to be sent, not the last one sent: under load the
 * scheduler catches up without publishing every tick, and measuring from the
 * last send let one snapshot through past the window. Only normal
 * window frames resume at 30Hz; a silent receiver gets at most one new
 * snapshot every two seconds rather than starvation or an unbounded queue. */
export function snapshotWindowAllows(session,roomCode,tick,timeSec,{
  windowTicks=SNAPSHOT_ACK_WINDOW_TICKS,probeSec=SNAPSHOT_RECOVERY_PROBE_SEC,
}={}){
  const sent=session.snapshotSent,ack=session.snapshotAck;
  if(!sent||!ack||sent.roomCode!==roomCode||ack.roomCode!==roomCode||
    tick<sent.tick||tick-ack.tick<=windowTicks){
    session.snapshotProbeAt=null;
    return true;
  }
  session.snapshotProbeAt??=timeSec;
  if(timeSec-session.snapshotProbeAt<probeSec)return false;
  session.snapshotProbeAt=timeSec;
  return true;
}
const SOLO_MODES = new Set([
  GAME_MODES.BOT_DUEL,
  GAME_MODES.PRACTICE,
  GAME_MODES.BREAKTHROUGH,
  GAME_MODES.HIGH_GROUNDS,
  GAME_MODES.RESTLESS_DAY,
  GAME_MODES.RENOWN_TRIALS,
  GAME_MODES.EDGE_OF_VICTORY,
  GAME_MODES.SIEGE_BLADES,
]);
const IS_DIRECT_EXECUTION = typeof process.argv[1] === 'string'
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

export function mimeFor(file) {
  const ext = path.extname(file).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.m4a': 'audio/mp4',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
  })[ext] || 'application/octet-stream';
}

// Revisioned assets (the character GLBs are requested as ?v=<source sha>) never change under the same URL, so the
// browser keeps them; everything else revalidates cheaply against its modification time.
export function cacheControlFor(filePath, searchParams) {
  if (filePath.endsWith('.html')) return 'no-store';
  if (searchParams?.has?.('v') && /\.(glb|gltf|png|jpg|webp)$/i.test(filePath)) return 'public, max-age=31536000, immutable';
  return 'public, max-age=60';
}

export function resolveStaticFile(root, urlPath) {
  const rawPath = String(urlPath || '/').split('?')[0];
  if (rawPath === '/' || rawPath === '/index.html') return path.join(root, 'client', 'index.html');

  let decoded;
  try { decoded = decodeURIComponent(rawPath); } catch { return null; }
  if (decoded.includes('\0')) return null;

  let namespace;
  if (decoded.startsWith('/client/')) namespace = 'client';
  else if (decoded.startsWith('/shared/')) namespace = 'shared';
  else return null;

  const base = path.resolve(root, namespace);
  const relative = decoded.slice(namespace.length + 2);
  if (!relative) return null;
  const candidate = path.resolve(base, relative);
  if (candidate !== base && !candidate.startsWith(`${base}${path.sep}`)) return null;
  return candidate;
}

export function createGameServer({ port = Number(process.env.PORT || 3001), host = process.env.HOST || '0.0.0.0',
  profileStore = new ProfileStore(process.env.RENOWN_DATA_DIR || path.join(ROOT, '.data', 'renown')) } = {}) {
  // Gameplay must never claim an authored fingertip animation while serving a fallback GLB.
  assembleSoFistAsset('glb');
  const roomManager = new RoomManager();
  const matchmaker = new Matchmaker();
  const siegeMatchmaker = new Matchmaker();
  let nextSiegeArenaIndex = 0;
  const sessions = new Set();
  const sessionsById = new Map();
  // each room's snapshots (or, where every player is sent a copy of their own, each player's)
  const snapshotStreams = new WeakMap();
  const departed = { rawBytes: 0, sentBytes: 0 };
  const sum = (read) => [...sessions].reduce((total, session) => total + read(session), 0);
  const pendingRewards = new Map();
  const pendingTrialRewards = new Map();
  const pendingPrestige = new Map();
  let lastSeekBroadcastAt = 0;
  let tickTimer = null;
  const now = () => performance.now() / 1000;
  const scheduler = createFixedTickScheduler({ step: (at, publish) => tick(at, publish), rate: TICK_RATE });

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, rooms: roomManager.rooms.size, simulation: {
        ...scheduler.stats(), skippedSnapshots: [...sessions].reduce((sum, session) => sum + (session.peer.skippedSnapshots ?? 0), 0),
        unacknowledgedSnapshotsHeld: [...sessions].reduce((sum, session) => sum + (session.snapshotsHeld ?? 0), 0),
      }, traffic: {
        // (since the server started: what the snapshots would have cost as plain text, and what they did)
        snapshotRawBytes: sum(session => session.peer.snapshotRawBytes) + departed.rawBytes,
        snapshotSentBytes: sum(session => session.peer.snapshotSentBytes) + departed.sentBytes,
        connections: sessions.size, compressedConnections: sum(session => session.peer.packs ? 1 : 0),
      } }));
      return;
    }
    const filePath = resolveStaticFile(ROOT, url.pathname);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const stat = fs.statSync(filePath);
    const lastModified = new Date(Math.floor(stat.mtimeMs / 1000) * 1000).toUTCString();
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

    let servePath = filePath;
    let serveSize = stat.size;
    let contentEncoding = null;
    const acceptEncoding = req.headers['accept-encoding'] || '';
    if (/\bgzip\b/i.test(acceptEncoding)) {
      const gzPath = `${filePath}.gz`;
      if (fs.existsSync(gzPath)) {
        servePath = gzPath;
        serveSize = fs.statSync(gzPath).size;
        contentEncoding = 'gzip';
      }
    }

    // content-length lets the page show real download progress for the character models
    const headers = {
      'content-type': mimeFor(filePath),
      'cache-control': cacheControlFor(filePath, url.searchParams),
      'content-length': serveSize,
    };
    if (contentEncoding) headers['content-encoding'] = contentEncoding;
    if (!filePath.endsWith('.html')) Object.assign(headers, { 'last-modified': lastModified, etag });
    if (!filePath.endsWith('.html') && (req.headers['if-none-match'] === etag
      || (!req.headers['if-none-match'] && req.headers['if-modified-since'] === lastModified))) {
      delete headers['content-length'];
      res.writeHead(304, headers);
      res.end();
      return;
    }
    res.writeHead(200, headers);
    fs.createReadStream(servePath).pipe(res);
  });

  function send(session, message) {
    session.peer.sendJson(message);
  }

  function broadcastRoom(room, message) {
    // The old path JSON-serialized this entire combat snapshot once per client.
    // Serialize and frame once; slow peers discard stale snapshots, not events.
    const isSnapshot = message?.type === 'snapshot';
    const packet = isSnapshot ? prepareSnapshot(room, message) : encodeJsonFrame(message);
    for (const session of sessions) {
      if (session.roomCode !== room.code || session.peer.closed) continue;
      if (isSnapshot) sendSnapshot(session, room, packet, message.tick);
      else session.peer.sendPrepared(packet, false);
    }
  }

  function prepareSnapshot(owner, snapshot) {
    let stream = snapshotStreams.get(owner);
    if (!stream) snapshotStreams.set(owner, stream = new SnapshotStream());
    return stream.prepare(snapshot);
  }

  // The peer only sees its own write queue, not the TCP buffers between the
  // server and the browser. On Linux those grow to several MB: about 30 s of
  // snapshots for a page that reads slowly, every one stale by the time it is
  // read. A client that acknowledges snapshots gets a new one only while the
  // unacknowledged ones span less than the window, so what it reads is recent.
  // A client that never acknowledges is never held back.
  function sendSnapshot(session, room, packet, tick) {
    // The old ACK window had no liveness escape: once a client's last ACK
    // stopped advancing, snapshots stopped forever. With no new snapshots
    // there was nothing for the client to acknowledge and all other actors
    // appeared frozen even though the local player could still predict motion.
    if (!snapshotWindowAllows(session, room.code, tick, now())) {
      session.snapshotsHeld = (session.snapshotsHeld ?? 0) + 1;
      return false;
    }
    if (!session.peer.sendSnapshot(packet)) return false;
    session.snapshotSent = { roomCode: room.code, tick };
    return true;
  }

  function broadcastLobby(room) {
    broadcastRoom(room, serializeLobby(room));
  }

  function attachPlayer(session, room, player) {
    if (session.profileToken) {
      player.profileToken = session.profileToken;
      const { profile } = profileStore.open(session.profileToken);
      player.cloth = profile.equipped;
      player.emblem = profile.emblem;
      player.emblems = profile.emblems;
      player.challenges = profile.challenges;
    }
    session.roomCode = room.code;
    session.playerId = player.id;
    send(session, { ...serializeLobby(room), type: 'joined', playerId: player.id, token: player.token });
    broadcastLobby(room);
  }

  // a new Spellblade in a room, carrying the spell its player chose in the Armory
  function createNetworkPlayer(session, room, name, team = null) {
    const id = crypto.randomUUID();
    const token = crypto.randomUUID();
    return room.addPlayer({ id, token, name, spell: session.spell, ultimate: session.ultimate, technique: normalizeSwordTechnique(session.technique), ballet: session.ballet, preparedSpells: session.preparedSpells, siegeLoadout: session.siegeLoadout, team }, now());
  }

  function joinNew(session, room, name, team = null) {
    cancelAllSeeking(session.id);
    const player = createNetworkPlayer(session, room, name, team);
    if (room.policy.teamMode) room.provisionModeActors(now());
    attachPlayer(session, room, player);
  }

  // a Spellblade leaves their room for good (to seek a duel, change rooms or return to the menu)
  function leaveRoom(session, time) {
    const room = sessionRoom(session);
    if (room && session.playerId) {
      room.removePlayer(session.playerId, time);
      // Clean up rooms with no remaining humans immediately once everyone has left
      if (room.humanActorCount() === 0) roomManager.rooms.delete(room.code);
      else broadcastLobby(room);
    }
    session.roomCode = null;
    session.playerId = null;
  }

  // the practice yard a seeker waits in: a training dummy to hit while the queue works
  function enterPracticeYard(session, name, time) {
    const room = roomManager.createSoloRoom(GAME_MODES.PRACTICE, time);
    const player = createNetworkPlayer(session, room, name);
    room.armAutoStart(time);
    spawnPracticeDummy(room, 'PASSIVE', time);
    attachPlayer(session, room, player);
  }

  function seekingEntry(sessionId) {
    const siegeEntry = siegeMatchmaker.entry(sessionId);
    if (siegeEntry) return { queue: 'siege', queueInstance: siegeMatchmaker, entry: siegeEntry };
    const duelEntry = matchmaker.entry(sessionId);
    if (duelEntry) return { queue: 'duel', queueInstance: matchmaker, entry: duelEntry };
    return null;
  }

  function cancelAllSeeking(sessionId) {
    const a = matchmaker.cancel(sessionId);
    const b = siegeMatchmaker.cancel(sessionId);
    return a || b;
  }

  function sendSeeking(session, time) {
    const active = seekingEntry(session.id);
    send(session, {
      type: 'seeking',
      active: Boolean(active),
      queue: active?.queue ?? null,
      since: active?.entry?.since ?? null,
      others: active ? Math.max(0, active.queueInstance.size - 1) : 0,
      botOffer: Boolean(active?.entry?.botOffered),
      serverTime: time,
    });
  }

  // pair seekers into fresh duel or 1v1 Siege Blades rooms; offer a bot to anyone who has waited long
  function runMatchmaking(time) {
    for (const [a, b] of matchmaker.takePairs()) {
      const first = sessionsById.get(a.key);
      const second = sessionsById.get(b.key);
      if (!first || first.peer.closed) { if (second && !second.peer.closed) matchmaker.requeueFront(b); continue; }
      if (!second || second.peer.closed) { matchmaker.requeueFront(a); continue; }
      const room = roomManager.createDuelRoom(time);
      for (const [session, entry, opponent] of [[first, a, b], [second, b, a]]) {
        leaveRoom(session, time);
        joinNew(session, room, entry.name);
        send(session, { type: 'duelFound', opponent: opponent.name, roomCode: room.code });
        sendSeeking(session, time);
      }
      room.armAutoStart(time);
      broadcastLobby(room);
    }
    const siegeArenas = arenasForMode(GAME_MODES.SIEGE_BLADES);
    for (const [a, b] of siegeMatchmaker.takePairs()) {
      const first = sessionsById.get(a.key);
      const second = sessionsById.get(b.key);
      if (!first || first.peer.closed) { if (second && !second.peer.closed) siegeMatchmaker.requeueFront(b); continue; }
      if (!second || second.peer.closed) { siegeMatchmaker.requeueFront(a); continue; }
      const worldId = siegeArenas[(nextSiegeArenaIndex++) % siegeArenas.length];
      const room = roomManager.createCustomRoom({
        isPrivate: true,
        mode: GAME_MODES.SIEGE_BLADES,
        worldId,
        teamSize: 1,
        botSkill: 'knight',
        format: 'MATCH',
        matchRounds: 3,
      }, time);
      for (const [session, entry, opponent] of [[first, a, b], [second, b, a]]) {
        leaveRoom(session, time);
        joinNew(session, room, entry.name);
        send(session, { type: 'siegeFound', opponent: opponent.name, roomCode: room.code, worldId });
        sendSeeking(session, time);
      }
      room.armAutoStart(time);
      broadcastLobby(room);
    }
    for (const entry of matchmaker.dueBotOffers(time)) {
      const session = sessionsById.get(entry.key);
      if (session) sendSeeking(session, time);
    }
    for (const entry of siegeMatchmaker.dueBotOffers(time)) {
      const session = sessionsById.get(entry.key);
      if (session) sendSeeking(session, time);
    }
    if (time - lastSeekBroadcastAt >= 2) {
      lastSeekBroadcastAt = time;
      for (const entry of matchmaker.queue) {
        const session = sessionsById.get(entry.key);
        if (session) sendSeeking(session, time);
      }
      for (const entry of siegeMatchmaker.queue) {
        const session = sessionsById.get(entry.key);
        if (session) sendSeeking(session, time);
      }
    }
  }

  function sessionRoom(session) {
    return session.roomCode ? roomManager.findByCode(session.roomCode) : null;
  }

  function sessionPlayer(session) {
    const room = sessionRoom(session);
    return room && session.playerId ? room.players.get(session.playerId) : null;
  }

  function publishProfile(token, profile, extra = {}) {
    for (const room of roomManager.rooms.values()) {
      for (const player of room.players.values()) {
        if (player.profileToken === token) {
          player.cloth = profile.equipped;
          player.emblem = profile.emblem;
          player.emblems = profile.emblems;
          player.challenges = profile.challenges;
        }
      }
    }
    for (const session of sessions) if (session.profileToken === token) send(session, { type: 'profile', profile, ...extra });
  }

  function handleMessage(session, message) {
    // Acknowledgements follow the snapshot rate, so they don't count toward
    // the message limit; each one only records two values.
    if (message?.type === 'snapshotAck') {
      if (Number.isFinite(message.tick) && typeof message.roomCode === 'string')
        session.snapshotAck = { roomCode: message.roomCode, tick: message.tick };
      return;
    }
    const time = now();
    if (time - session.messageWindowStartedAt >= 1) {
      session.messageWindowStartedAt = time;
      session.messageCount = 0;
    }
    session.messageCount += 1;
    if (session.messageCount > 180) {
      session.peer.close();
      return;
    }
    if (!message || typeof message.type !== 'string') return;
    if (message.type === 'ping') {
      send(session, { type: 'pong', sentAt: message.sentAt, serverTime: time });
      return;
    }
    if (['profileHello', 'purchaseCloth', 'equipCloth', 'equipEmblem'].includes(message.type)) {
      try {
        if (message.type === 'profileHello') {
          // A connection may establish one identity only; reconnect to change identities.
          if (session.profileToken) {
            send(session, { type: 'profile', ...profileStore.open(session.profileToken) });
          } else {
            const result = profileStore.open(message.token || null);
            session.profileToken = result.token || message.token;
            send(session, { type: 'profile', ...result });
          }
        } else {
          if (!session.profileToken) throw new Error('Connect your guest profile first.');
          const profile = message.type === 'purchaseCloth'
            ? profileStore.purchase(session.profileToken, message.cloth)
            : message.type === 'equipEmblem'
              ? profileStore.equipEmblem(session.profileToken, message.emblem)
              : profileStore.equip(session.profileToken, message.cloth);
          publishProfile(session.profileToken, profile);
        }
      } catch (error) {
        send(session, { type: 'profileError', message: error.code ? 'Renown storage unavailable. Please retry later.' : error.message });
      }
      return;
    }
    if (message.type === 'soloDuelReport') {
      // (a bot duel the player fought in their own browser: ProfileStore.settleSoloDuel decides what it is worth)
      const id = typeof message.report?.id === 'string' ? message.report.id : null;
      try {
        if (!session.profileToken) throw new Error('Connect your guest profile first.');
        publishProfile(session.profileToken, profileStore.settleSoloDuel(session.profileToken, message.report), { soloReceipt: id });
      } catch (error) {
        send(session, { type: 'soloDuelRefused', id, message: error.code ? 'Renown storage unavailable. Please retry later.' : error.message, retry: Boolean(error.code) || !session.profileToken });
      }
      return;
    }
    if (message.type === 'loadout') {
      const room = sessionRoom(session);
      applySavedLoadout(session, room, room?.players.get(session.playerId), message);
      return;
    }
    if (message.type === 'seekDuel') {
      // wait in a practice yard while the server-wide queue finds a challenger
      const name = String(message.name ?? '').trim().slice(0, 18) || 'Stabborn';
      siegeMatchmaker.cancel(session.id);
      const room = sessionRoom(session);
      if (!room || room.mode !== GAME_MODES.PRACTICE) {
        if (room) leaveRoom(session, time);
        enterPracticeYard(session, name, time);
      }
      matchmaker.enqueue(session.id, name, time);
      sendSeeking(session, time);
      return;
    }
    if (message.type === 'seekSiege') {
      // wait in a practice yard while the server-wide 1v1 Siege Blades queue pairs human operators
      const name = String(message.name ?? '').trim().slice(0, 18) || 'Stabborn';
      matchmaker.cancel(session.id);
      const room = sessionRoom(session);
      if (!room || room.mode !== GAME_MODES.PRACTICE) {
        if (room) leaveRoom(session, time);
        enterPracticeYard(session, name, time);
      }
      siegeMatchmaker.enqueue(session.id, name, time);
      sendSeeking(session, time);
      return;
    }
    if (message.type === 'cancelSeek') {
      cancelAllSeeking(session.id);
      sendSeeking(session, time);
      return;
    }
    if (message.type === 'seekBotDuel') {
      // Accepting the bot alternative ends human matchmaking so an active bot match is never interrupted later.
      const active = seekingEntry(session.id);
      if (!active) return;
      cancelAllSeeking(session.id);
      leaveRoom(session, time);
      if (active.queue === 'siege') {
        const arenas = arenasForMode(GAME_MODES.SIEGE_BLADES);
        const worldId = arenas[(nextSiegeArenaIndex++) % arenas.length];
        const room = roomManager.createSoloRoom(GAME_MODES.SIEGE_BLADES, time, worldId, {
          format: 'MATCH',
          matchRounds: 3,
          teamSize: 1,
          botDifficulty: 'knight',
          machineSelection: 'random',
        });
        const player = createNetworkPlayer(session, room, active.entry.name);
        room.provisionModeActors(time);
        room.armAutoStart(time);
        attachPlayer(session, room, player);
        sendSeeking(session, time);
        return;
      }
      const room = roomManager.createSoloRoom(GAME_MODES.BOT_DUEL, time);
      const player = createNetworkPlayer(session, room, active.entry.name);
      room.provisionModeActors(time);
      room.armAutoStart(time);
      attachPlayer(session, room, player);
      sendSeeking(session, time);
      return;
    }
    if (message.type === 'seekBotSiege') {
      const entry = siegeMatchmaker.entry(session.id);
      if (!entry) return;
      cancelAllSeeking(session.id);
      leaveRoom(session, time);
      const arenas = arenasForMode(GAME_MODES.SIEGE_BLADES);
      const worldId = arenas[(nextSiegeArenaIndex++) % arenas.length];
      const room = roomManager.createSoloRoom(GAME_MODES.SIEGE_BLADES, time, worldId, {
        format: 'MATCH',
        matchRounds: 3,
        teamSize: 1,
        botDifficulty: 'knight',
        machineSelection: 'random',
      });
      const player = createNetworkPlayer(session, room, entry.name);
      room.provisionModeActors(time);
      room.armAutoStart(time);
      attachPlayer(session, room, player);
      sendSeeking(session, time);
      return;
    }
    if (message.type === 'leaveRoom') {
      cancelAllSeeking(session.id);
      leaveRoom(session, time);
      send(session, { type: 'left' });
      return;
    }
    if (message.type === 'listRooms') {
      send(session, { type: 'roomList', rooms: roomManager.listPublicRooms(time), serverTime: time });
      return;
    }
    if (['createPublicRoom','createRoom','createBreakthroughRoom','quickPlay','joinRoom'].includes(message.type) && session.roomCode) {
      send(session, { type: 'error', message: 'Leave your current room before joining another.' });
      return;
    }
    if ((message.type === 'createPublicRoom' || message.type === 'createRoom') && !session.roomCode) {
      try {
        const rawSettings = message.settings && typeof message.settings === 'object' && !Array.isArray(message.settings)
          ? { ...message.settings } : {};
        const isPrivate = message.type === 'createRoom';
        const room = roomManager.createCustomRoom({ ...rawSettings, isPrivate,
          mode: message.mode ?? rawSettings.mode ?? GAME_MODES.FFA }, time);
        joinNew(session, room, message.name,
          room.policy.teamMode&&['ATTACKERS','DEFENDERS'].includes(message.team)?message.team:null);
      } catch (error) { send(session, { type: 'error', message: error.message }); }
      return;
    }
    if(message.type==='createSharedPracticeRoom'&&!session.roomCode){
      const room=roomManager.createSharedPracticeRoom(time,message.worldId);
      const player=createNetworkPlayer(session,room,message.name);
      room.sharedPracticeHostId=player.id;
      room.armAutoStart(time);
      spawnPracticeDummy(room,'PASSIVE',time);
      attachPlayer(session,room,player);
      return;
    }
    if (message.type === 'createBreakthroughRoom' && !session.roomCode) {
      const teamSize = message.teamSize !== undefined ? Number(message.teamSize) : 3;
      if (teamSize !== 2 && teamSize !== 3) {
        send(session, { type: 'error', message: 'Invalid team size: must be 2 or 3' });
        return;
      }
      const resolvedWorld = HIGH_GROUNDS_ARENAS.includes(message.worldId) ? message.worldId : BREAKTHROUGH_ARENAS.includes(message.worldId) ? message.worldId : 'bastion-breach';
      const room = roomManager.createBreakthroughRoom(time, Boolean(message.isPrivate ?? true), resolvedWorld, { teamSize });
      room.setBotSkill(message.botSkill);
      const player = createNetworkPlayer(session, room, message.name, message.team ?? null);
      room.provisionModeActors(time);
      attachPlayer(session, room, player);
      return;
    }
    if (message.type === 'quickPlay' && !session.roomCode) {
      try {
        const room = roomManager.quickPlay(time, message.mode ?? GAME_MODES.FFA);
        joinNew(session, room, message.name);
      } catch (error) { send(session, { type: 'error', message: error.message }); }
      return;
    }
    if (message.type === 'startSolo' && !session.roomCode) {
      if (message.mode === GAME_MODES.RENOWN_TRIALS && !session.profileToken) {
        send(session, { type: 'error', message: 'Connect your Renown profile before starting server-hosted Renown Trials.' });
        return;
      }
      if (!SOLO_MODES.has(message.mode)) {
        send(session, { type: 'error', message: 'Unknown solo mode' });
        return;
      }
      let teamSize = null;
      if ((message.mode === GAME_MODES.BREAKTHROUGH || message.mode === GAME_MODES.HIGH_GROUNDS || message.mode === GAME_MODES.SIEGE_BLADES) && message.teamSize !== undefined) {
        teamSize = Number(message.teamSize);
        const allowedSizes = message.mode === GAME_MODES.SIEGE_BLADES ? [1, 2, 3] : [2, 3];
        if (!allowedSizes.includes(teamSize)) {
          send(session, { type: 'error', message: `Invalid team size: must be ${allowedSizes.join(', ')}` });
          return;
        }
      }
      const resolvedWorld = arenaForMode(message.mode, message.worldId);
      const room = roomManager.createSoloRoom(message.mode, time, resolvedWorld, {
        teamSize,
        ...(message.customSettings && typeof message.customSettings === 'object' ? message.customSettings : {}),
        siegeBladesSettings: message.customSettings,
      });

      const player = createNetworkPlayer(session, room, message.name, message.team ?? null);
      // (how well the rival plays: the player's choice, the Knight's otherwise)
      room.setBotSkill(message.botSkill);
      room.provisionModeActors(time);
      room.armAutoStart(time);
      attachPlayer(session, room, player);
      return;
    }
    if (message.type === 'joinRoom' && !session.roomCode) {
      const room = roomManager.findByCode(message.code);
      if (!room) { send(session, { type: 'error', message: 'That room no longer exists. Refresh Open Rooms.' }); return; }
      const joinFailure = room.joinError();
      if (joinFailure) { send(session, { type: 'error', message: joinFailure }); return; }
      try { joinNew(session, room, message.name); } catch (error) { send(session, { type: 'error', message: error.message }); }
      return;
    }
    if (message.type === 'resume' && !session.roomCode && message.token) {
      for (const room of roomManager.rooms.values()) {
        const candidate = [...room.players.values()].find((p) => p.token === message.token);
        if (candidate?.profileToken && candidate.profileToken !== session.profileToken) continue;
        const player = room.reconnectPlayer(message.token, time);
        if (player) { attachPlayer(session, room, player); return; }
      }
      send(session, { type: 'resumeFailed' });
      return;
    }

    const room = sessionRoom(session);
    const player = sessionPlayer(session);
    if (!room || !player) return;

    const result = applyRoomCommand(room, player, message, time);
    if (result.rejected) send(session, { type: 'error', message: result.rejected });
    else if (result.lobby) broadcastLobby(room);
  }

  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname !== '/ws') { socket.destroy(); return; }
    const peer = acceptWebSocket(req, socket, { packs: url.searchParams.get('pack') === '1' && process.env.SNAPSHOT_PACKING !== 'off' });
    if (!peer) return;
    const session = { id: crypto.randomUUID(), peer, roomCode: null, playerId: null, spell: DEFAULT_SPELL, technique:'rigid_riposte', messageWindowStartedAt: now(), messageCount: 0 };
    sessions.add(session);
    sessionsById.set(session.id, session);
    peer.onMessage = (message) => handleMessage(session, message);
    peer.onClose = () => {
      departed.rawBytes += peer.snapshotRawBytes;
      departed.sentBytes += peer.snapshotSentBytes;
      sessions.delete(session);
      sessionsById.delete(session.id);
      cancelAllSeeking(session.id);
      const room = sessionRoom(session);
      if (room && session.playerId) {
        room.disconnectPlayer(session.playerId, now());
        broadcastLobby(room);
      }
    };
    send(session, { type: 'hello', serverTime: now() });
  });

  function tick(explicitTime = null, publishSnapshot = true) {
    const time = Number.isFinite(explicitTime) ? explicitTime : now();
    for (const room of roomManager.rooms.values()) {
      if (room.humanActorCount() === 0) continue;
      expireStaleMovementInputs(room, time);
      stepBotControllers(room, time, room.world, room.mode === GAME_MODES.EDGE_OF_VICTORY
        ? { targetKinds: ['human', 'bot'] } : {});
      stepPracticeActors(room, time, room.world);
      const waitingHumans = room.state === 'WAITING' ? room.humanActorCount() : null;
      stepRoom(room, 1 / TICK_RATE, time, room.world);
      // Expiry of a reconnect seat can transfer host controls without a command.
      if (waitingHumans !== null && room.humanActorCount() !== waitingHumans) broadcastLobby(room);
      observeChallengeFacts(room);
      const events = room.events.splice(0);
      for (const event of events) {
        if (event.type === 'matchStarted') room.rewardMatchId = crypto.randomUUID();
        if (event.type === 'renownTrialWaveCleared') {
          // The award has already been validated and computed in authoritative
          // simulation. Never use client messages or presentation cues to mint it.
          const pending = pendingTrialAward(room, event);
          if (pending && !pendingTrialRewards.has(pending.receiptId)) {
            pendingTrialRewards.set(pending.receiptId, pending);
          }
        }
        if (event.type === 'matchEnded' && room.rewardMatchId && room.mode !== GAME_MODES.RENOWN_TRIALS) {
          for (const player of room.players.values()) {
            if (!player.profileToken) continue;
            const key = `${room.rewardMatchId}:${profileStore.key(player.profileToken)}`;
            // Capture the result now: a later rematch, departure or retry cannot change this reward.
            if (!pendingRewards.has(key)) pendingRewards.set(key, {
              token: player.profileToken, matchId: room.rewardMatchId,
              ...assessMatchReward(room, player, event.at),
              challengeProgress: eligibleChallengeParticipant(room, player) ? { ...challengeProgressFor(room, player.id) } : {},
              completedAt: Date.now(), retryAt: 0,
            });
          }
        }
        if (event.type === 'prestigeChallengeCompleted') {
          const player = room.players.get(event.playerId);
          if (player?.profileToken) {
            const prestigeKey = `${player.profileToken}:${event.challengeId}`;
            try {
              const updated = profileStore.completePrestigeChallenge(player.profileToken, event.challengeId, { completedAt: event.at });
              pendingPrestige.delete(prestigeKey);
              publishProfile(player.profileToken, updated, { prestigeFeat: event.challengeId });
              events.push({
                type: 'stPerryPlainUnlocked',
                playerId: player.id,
                message: 'PRESTIGE HERALD EARNED: ST. PERRY THE PLAIN!',
                at: event.at,
              });
              events.push({
                type: 'spellbladeLine',
                playerId: player.id,
                text: 'I suppose anyone can become a saint... these days.',
                speaker: player.name || 'Spellblade',
                at: event.at,
              });
            } catch (err) {
              if (!pendingPrestige.has(prestigeKey)) {
                pendingPrestige.set(prestigeKey, {
                  token: player.profileToken,
                  playerId: player.id,
                  playerName: player.name || 'Spellblade',
                  challengeId: event.challengeId,
                  roomCode: room.code,
                  completedAt: event.at,
                  retryAt: time + 1,
                });
              }
              for (const session of sessions) {
                if (session.profileToken === player.profileToken) {
                  send(session, { type: 'profileError', message: 'Prestige feat storage is temporarily unavailable. Your achievement will retry saving shortly.' });
                }
              }
            }
          }
        }
      }
      if (events.length) broadcastRoom(room, { type: 'events', events });
      if (!publishSnapshot) continue;
      if (room.mode === 'PRACTICE' && room.stPerryState) {
        for (const session of sessions) {
          if (session.roomCode === room.code && !session.peer.closed) {
            const snapshot = serializeSnapshot(room, time, session.playerId);
            sendSnapshot(session, room, prepareSnapshot(session, snapshot), snapshot.tick);
          }
        }
      } else {
        broadcastRoom(room, serializeSnapshot(room, time));
      }
    }
    // Process trial wave awards without waiting for a finished match: execution
    // on a later wave can never erase already committed earlier receipts.
    for (const [receiptId, award] of pendingTrialRewards) {
      if (time < award.retryAt) continue;
      try {
        const profile = commitTrialAward(profileStore, award);
        pendingTrialRewards.delete(receiptId);
        publishProfile(award.token, profile, { trialAwardId: receiptId });
      } catch {
        award.retryAt = time + 5;
        award.attempts += 1;
        for (const session of sessions) if (session.profileToken === award.token)
          send(session, { type: 'profileError',
            message: 'Trial Renown is pending: wallet storage is unavailable; settlement will retry.' });
      }
    }
    for (const [key, reward] of pendingRewards) {
      if (time < reward.retryAt) continue;
      try {
        publishProfile(reward.token, profileStore.settleMatch(reward.token, reward.matchId, reward.amount, reward.challengeProgress, reward));
        pendingRewards.delete(key);
      } catch {
        reward.retryAt = time + 5;
        for (const session of sessions) if (session.profileToken === reward.token)
          send(session, { type: 'profileError', message: 'Reward storage is temporarily unavailable. Your match reward will retry shortly.' });
      }
    }
    for (const [key, pending] of pendingPrestige) {
      if (time < pending.retryAt) continue;
      try {
        const updated = profileStore.completePrestigeChallenge(pending.token, pending.challengeId, { completedAt: pending.completedAt });
        pendingPrestige.delete(key);
        publishProfile(pending.token, updated, { prestigeFeat: pending.challengeId });
        const targetRoom = roomManager.findByCode(pending.roomCode);
        const retryEvents = [
          {
            type: 'stPerryPlainUnlocked',
            playerId: pending.playerId,
            message: 'PRESTIGE HERALD EARNED: ST. PERRY THE PLAIN!',
            at: time,
          },
          {
            type: 'spellbladeLine',
            playerId: pending.playerId,
            text: 'I suppose anyone can become a saint... these days.',
            speaker: pending.playerName || 'Spellblade',
            at: time,
          },
        ];
        if (targetRoom) {
          broadcastRoom(targetRoom, { type: 'events', events: retryEvents });
        } else {
          for (const session of sessions) {
            if (session.profileToken === pending.token) {
              send(session, { type: 'events', events: retryEvents });
            }
          }
        }
      } catch {
        pending.retryAt = time + 3;
        for (const session of sessions) {
          if (session.profileToken === pending.token) {
            send(session, { type: 'profileError', message: 'Prestige feat storage is temporarily unavailable. Retrying...' });
          }
        }
      }
    }
    runMatchmaking(time);
    roomManager.cleanup(time);
  }

  return {
    roomManager,
    matchmaker,
    siegeMatchmaker,
    now,
    tick(explicitTime) { tick(explicitTime); },
    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          tickTimer = setInterval(() => scheduler.run(now()), 1000 / TICK_RATE);
          resolve();
        });
      });
    },
    stop() {
      if (tickTimer) clearInterval(tickTimer);
      for (const session of sessions) session.peer.close();
      return new Promise((resolve) => server.close(() => resolve()));
    },
    address() {
      const addr = server.address();
      if (!addr || typeof addr === 'string') return { host, port };
      return { host: addr.address, port: addr.port };
    },
  };
}

if (IS_DIRECT_EXECUTION) {
  const game = createGameServer();
  game.start().then(() => {
    const address = game.address();
    console.log(`Stabborn server listening on http://${address.host}:${address.port}`);
  });
}
