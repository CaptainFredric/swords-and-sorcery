import { clearExpiredSession } from './sessionState.mjs';
import { ServerClock } from './serverClock.mjs';
import { SnapshotUnpacker } from '../../shared/src/snapshotPacking.mjs';

// The game server: the page's own host (the Render server serves the client and runs the game), unless the page
// names another. A static copy of the client (GitHub Pages) names the game server with <meta name="ss-game-server">.
export function gameServerUrl(doc = globalThis.document, loc = globalThis.location) {
  const named = doc?.querySelector?.('meta[name="ss-game-server"]')?.content?.trim();
  if (named) return named;
  const scheme = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${loc.host}/ws`;
}

// The same address, asking for packed snapshots (server/src/websocket.mjs). A server that knows nothing of it ignores
// the question and sends them plain.
function packedUrl(address) {
  const url = new URL(address);
  url.searchParams.set('pack', '1');
  return url.href;
}

// The server sends every snapshot as JSON that opens with its type (packed, it
// is the only binary message there is), and each one carries the whole room.
// One-off news (hits, mounts, kills) travels in separate messages that are
// never skipped.
const SNAPSHOT_PREFIX = '{"type":"snapshot"';

// Run `run` as its own task, after the messages already queued for the page.
// A MessageChannel is not throttled in background tabs, unlike setTimeout.
function taskPoster(run) {
  if (typeof MessageChannel !== 'function') return () => setTimeout(run, 0);
  const channel = new MessageChannel();
  channel.port1.onmessage = run;
  channel.port1.unref?.();
  return () => channel.port2.postMessage(null);
}

export class GameSocket {
  #pendingSnapshot = null;
  #snapshotFlushQueued = false;
  #postSnapshotFlush = null;

  constructor({ storage = globalThis.localStorage } = {}) {
    this.storage = storage;
    this.ws = null;
    this.profileReady = false;
    this.handlers = new Map();
    this.playerId = null;
    this.token = null;
    try { this.token = this.storage?.getItem?.('ss-session-token') ?? null; } catch {}
    this.roomCode = null;
    this.latestSnapshot = null;
    this.snapshotReceivedAt = 0;
    // Snapshots the page was too busy to handle before a newer one arrived.
    this.staleSnapshotsSkipped = 0;
    // Whether to ask for packed snapshots: until one cannot be read, and then plain ones do for the rest of the visit.
    this.packing = true;
    this.serverClock = new ServerClock();
    this.pingMs = 0;
    this.intentionalClose = false;
    this.reconnectTimer = null;
    this.connectPromise = null;
  }

  on(type, handler) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(handler);
    return () => this.handlers.get(type)?.delete(handler);
  }

  emit(type, payload) {
    for (const handler of this.handlers.get(type) ?? []) handler(payload);
    for (const handler of this.handlers.get('*') ?? []) handler({ type, payload });
  }

  /** Open the connection; `timeoutMs` gives up on a server that never answers (the attempt is closed). */
  async connect({ resume = true, timeoutMs = 0 } = {}) {
    if (this.ws?.readyState === WebSocket.OPEN) return;
    if (this.connectPromise) return this.connectPromise;
    this.intentionalClose = false;
    const ws = new WebSocket(this.packing ? packedUrl(gameServerUrl()) : gameServerUrl());
    ws.binaryType = 'arraybuffer';
    const unpacker = new SnapshotUnpacker();
    this.ws = ws;
    this.connectPromise = (async () => {
      let timer = null;
      try {
        await new Promise((resolve, reject) => {
          if (timeoutMs > 0) {
            timer = setTimeout(() => {
              reject(new Error('The game server did not answer'));
              try { ws.close(); } catch { /* never opened */ }
            }, timeoutMs);
          }
          ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
          ws.addEventListener('error', (error) => { clearTimeout(timer); reject(error); }, { once: true });
          ws.addEventListener('close', () => { clearTimeout(timer); reject(new Error('Connection closed before opening')); }, { once: true });
        });
        if (this.intentionalClose) {
          try { ws.close(); } catch {}
          return;
        }
        ws.addEventListener('message', (event) => this.#message(event, ws, unpacker));
        ws.addEventListener('close', () => { if (ws === this.ws) this.#closed(); });
        this.profileReady = false;
        let guestToken = null;
        try { guestToken = this.storage?.getItem?.('ss-guest-token'); } catch {}
        this.send({ type: 'profileHello', token: guestToken });
        if (resume && this.token) this.send({ type: 'resume', token: this.token });
      } finally {
        if (timer) clearTimeout(timer);
        this.connectPromise = null;
      }
    })();
    return this.connectPromise;
  }

  // The server already drops stale snapshots for a connection that backs up,
  // but the browser reads the socket promptly and queues every message for
  // the page. A page that falls behind (software WebGL, a slow phone, a long
  // frame) would otherwise work through each old snapshot in turn, and the
  // lag grows for as long as it stays behind: 44 s in one CI run. Keep only
  // the newest snapshot and handle it once the queued messages are read.
  // (a packed one is unpacked at once all the same, as the next is told as its
  // difference from it: about a hundredth of the work of handling it)
  #message(event, ws, unpacker) {
    if (ws !== this.ws || this.intentionalClose) return;
    const receivedAt = performance.now();
    let data = event.data;
    const packed = typeof data !== 'string';
    if (packed) {
      try { data = unpacker.unpack(data); } catch (error) {
        console.warn('A packed snapshot could not be read; asking for plain ones.', error);
        this.packing = false;
        ws.close(); // (closed like a dropped connection: the match is resumed)
        return;
      }
    }
    if (packed || data.startsWith(SNAPSHOT_PREFIX)) {
      if (this.#pendingSnapshot) this.staleSnapshotsSkipped++;
      this.#pendingSnapshot = { data, receivedAt };
      if (!this.#snapshotFlushQueued) {
        this.#snapshotFlushQueued = true;
        (this.#postSnapshotFlush ??= taskPoster(() => {
          this.#snapshotFlushQueued = false;
          this.#flushSnapshot();
        }))();
      }
      return;
    }
    // Everything else keeps its place after the snapshots sent before it.
    this.#flushSnapshot();
    this.#handle(data, receivedAt);
  }

  #flushSnapshot() {
    const pending = this.#pendingSnapshot;
    if (!pending) return;
    this.#pendingSnapshot = null;
    this.#handle(typeof pending.data === 'string' ? pending.data : new TextDecoder().decode(pending.data), pending.receivedAt);
  }

  #handle(data, receivedAt) {
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (message.type === 'profile') {
      this.profileReady = true;
      if (message.token) {
        try { this.storage?.setItem?.('ss-guest-token', message.token); } catch {
          this.emit('profileError', { message: 'Browser storage is blocked. Your guest identity will be lost after closing this page.' });
        }
      }
    }
    if (message.type === 'joined') {
      if (this.roomCode !== message.roomCode) {
        this.latestSnapshot = null;
        this.snapshotReceivedAt = 0;
      }
      this.playerId = message.playerId;
      this.token = message.token;
      this.roomCode = message.roomCode;
      try {
        this.storage?.setItem?.('ss-session-token', message.token);
        this.storage?.setItem?.('ss-room-code', message.roomCode);
      } catch {}
    }
    if (message.type === 'left') {
      this.playerId = null;
      this.token = null;
      this.roomCode = null;
      this.latestSnapshot = null;
      try {
        this.storage?.removeItem?.('ss-session-token');
        this.storage?.removeItem?.('ss-room-code');
      } catch {}
    }
    if (message.type === 'snapshot') {
      this.latestSnapshot = message;
      this.snapshotReceivedAt = receivedAt;
      // Tell the server which snapshot this page has read, so it never fills
      // the connection with more than the page can keep up with.
      if (Number.isFinite(message.tick) && typeof message.roomCode === 'string')
        this.send({ type: 'snapshotAck', tick: message.tick, roomCode: message.roomCode });
      this.serverClock.observe(message.serverTime, this.snapshotReceivedAt);
    }
    if (message.type === 'pong' && Number.isFinite(message.sentAt)) {
      this.pingMs = Math.round(performance.now() - message.sentAt);
    }
    if (message.type === 'resumeFailed') clearExpiredSession(this, this.storage ?? {});
    this.emit(message.type, message);
  }

  #closed() {
    this.#flushSnapshot();
    this.profileReady = false;
    this.emit('connection', { connected: false });
    if (this.intentionalClose) return;
    if (!this.roomCode) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(async () => {
      if (this.intentionalClose || !this.roomCode) return;
      try {
        await this.connect({ resume: true });
        this.emit('connection', { connected: true });
      } catch {
        this.#closed();
      }
    }, 900);
  }

  send(message) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  createRoom(name,settings=null,team=null) {
    this.send({type:'createRoom',name,
      ...(settings?{settings}:{}),
      ...(['ATTACKERS','DEFENDERS'].includes(team)?{team}:{})});
  }
  createSharedPracticeRoom(name,worldId='castleward') { this.send({type:'createSharedPracticeRoom',name,worldId}); }
  createBreakthroughRoom(name, team = null, botSkill = null, teamSize = null, worldId = null) { this.send({ type: 'createBreakthroughRoom', name, isPrivate: true, ...(team ? { team } : {}), ...(botSkill ? { botSkill } : {}), ...(teamSize ? { teamSize } : {}), ...(worldId ? { worldId } : {}) }); }

  quickPlay(name, mode = 'FFA') { this.send({ type: 'quickPlay', name, mode }); }
  startSolo(mode, name, worldId, botSkill, team = null, teamSize = null, customSettings = null) { this.send({ type: 'startSolo', mode, name, worldId, ...(botSkill ? { botSkill } : {}), ...(team ? { team } : {}), ...(teamSize ? { teamSize } : {}), ...(customSettings ? { customSettings } : {}) }); }
  joinRoom(code, name) { this.send({ type: 'joinRoom', code: code.trim().toUpperCase(), name }); }
  startMatch() { this.send({ type: 'startMatch' }); }
  arenaReady(ready) { this.send({ type: 'arenaReady', ready: Boolean(ready) }); }
  practiceResetPlayer() { this.send({ type: 'practiceResetPlayer' }); }
  highGroundsBuild(machine) { this.send({ type: 'highGroundsBuild', machine }); }
  practiceSpawnDummy(mode = 'PASSIVE') { this.send({ type: 'practiceSpawnDummy', mode }); }
  practiceRemoveDummy() { this.send({ type: 'practiceRemoveDummy' }); }
  practiceSetDummyMode(mode) { this.send({ type: 'practiceSetDummyMode', mode }); }
  practicePerryAnswer(answer) { this.send({ type: 'practicePerryAnswer', answer }); }
  practicePerryDismiss() { this.send({ type: 'practicePerryDismiss' }); }
  setInputSampler(sampler) {}
  input(input) { this.send({ type: 'input', ...input }); }
  technique(down) { this.send({type:'technique',down:Boolean(down)}); }
  attack(down) { this.send({ type: 'attack', down, clientTime: this.serverNow() }); }
  guard(down) { this.send({ type: 'guard', down, clientTime: this.serverNow() }); }
  cast(direction) { this.send({ type: 'cast', direction, clientTime: this.serverNow() }); }
  castPreparedSpell(spell, direction, input = {}) {
    this.send({ type: 'castPreparedSpell', spell, direction,
      ...(Number.isFinite(input.yaw) ? { yaw: input.yaw } : {}),
      ...(Number.isFinite(input.pitch) ? { pitch: input.pitch } : {}), clientTime: this.serverNow() });
  }
  selectPreparedSlot(slot) { this.send({ type: 'selectPreparedSlot', slot }); }
  castPreparedSlot(slot, direction, input = {}) {
    this.send({ type: 'castPreparedSlot', slot, direction,
      ...(Number.isFinite(input.yaw) ? { yaw: input.yaw } : {}),
      ...(Number.isFinite(input.pitch) ? { pitch: input.pitch } : {}), clientTime: this.serverNow() });
  }
  castCurrentSpell(direction, input = {}) {
    this.send({ type: 'castCurrentSpell', direction,
      ...(Number.isFinite(input.yaw) ? { yaw: input.yaw } : {}),
      ...(Number.isFinite(input.pitch) ? { pitch: input.pitch } : {}), clientTime: this.serverNow() });
  }
  selectPreparedSpell(spell) { this.send({ type: 'selectPreparedSpell', spell }); }
  gauntlet() { this.send({ type: 'gauntlet', clientTime: this.serverNow() }); }
  ultimate({held=false}={}) { this.send({type:'ultimate',...(held?{held:true}:{})}); }
  practiceReadyUltimate() { this.send({ type: 'practiceReadyUltimate' }); }
  oneHitRelease({cancel=false,yaw,pitch}={}) { this.send({type:'oneHitRelease',...(cancel?{cancel:true}:{}),
    ...(Number.isFinite(yaw)?{yaw}:{}),...(Number.isFinite(pitch)?{pitch}:{})}); }
  oneHitFire() { this.send({type:'oneHitFire'}); }
  oneHitDetonate(waveId) { this.send({type:'oneHitDetonate',waveId}); }
  practiceOneHit(options={}) { this.send({type:'practiceOneHit',...options}); }
  dash(direction) { this.send({ type: 'dash', direction }); }
  rematch() { this.send({ type: 'rematch' }); }
  switchTeam(team = null) { this.send({ type: 'switchTeam', team }); }
  edgeSeen() { this.send({ type: 'edgeSeen' }); }
  markTarget(targetId = null) { this.send({ type: 'markTarget', targetId }); }
  emote(intent) { this.send({ type: 'emote', intent }); }
  seekDuel(name) { this.send({ type: 'seekDuel', name }); }
  seekSiege(name) { this.send({ type: 'seekSiege', name }); }
  cancelSeek() { this.send({ type: 'cancelSeek' }); }
  seekBotDuel() { this.send({ type: 'seekBotDuel' }); }
  seekBotSiege() { this.send({ type: 'seekBotSiege' }); }
  listRooms() { this.send({ type: 'listRooms' }); }
  createPublicRoom(name, settings = {}) { this.send({ type: 'createPublicRoom', name, settings }); }
  ready(ready) { this.send({ type: 'ready', ready: Boolean(ready) }); }
  vote(key, value) { this.send({ type: 'vote', key, value }); }
  leaveRoom() { this.send({ type: 'leaveRoom' }); }
  // the spell carried from the Armory (kept by the server for every room this connection joins)
  loadout(spell, ultimate, preparedSpells, siegeLoadout, technique, ballet) { this.send({ type: 'loadout', spell, ultimate, preparedSpells,
  ...(technique!==undefined?{technique}:{}),
  ...(ballet!==undefined?{ballet}:{}),
  ...(siegeLoadout!==undefined?{siegeLoadout}:{}) }); }
  ping() { this.send({ type: 'ping', sentAt: performance.now() }); }

  serverNow() {
    return this.serverClock.now(performance.now());
  }

  close({ clearSession = false } = {}) {
    this.intentionalClose = true;
    this.#pendingSnapshot = null;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.connectPromise = null;
    this.profileReady = false;
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    if (clearSession) {
      this.playerId = null;
      this.token = null;
      this.roomCode = null;
      this.latestSnapshot = null;
      this.serverClock.reset();
      try {
        this.storage?.removeItem?.('ss-session-token');
        this.storage?.removeItem?.('ss-room-code');
      } catch {}
    }
  }

  disconnect() {
    this.close({ clearSession: true });
  }
}
