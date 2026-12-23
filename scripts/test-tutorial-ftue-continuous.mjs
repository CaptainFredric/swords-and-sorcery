/**
 * The tutorial played from the menu to its end by a player's hands: the menu clicked through, every key
 * and button pressed as an event on the page and read by the game through its own bindings, the mouse moved to look.
 * Nothing is told to the lesson: it sees only what the Spellblade does. (The player knows where things are; whether a
 * person finds them is for a person to say.)
 *
 * Usage: node scripts/test-tutorial-ftue-continuous.mjs   (pictures in output/tutorial-continuous)
 *        TUTORIAL_FROM="IX. THE BRIDGE" node scripts/…   (from a chapter, through the Transcript, to look into one place:
 *        the objectives before it are not asked for)
 */
import assert from 'node:assert/strict';
import { beginTutorialFromMenu, openGame, wait } from './lib/browserGame.mjs';

const LIMIT_SEC = 900;
const game = await openGame({ name: 'tutorial-continuous', serverPort: 3014, debugPort: 9274 });
try {
  await beginTutorialFromMenu(game);
  const FROM = process.env.TUTORIAL_FROM;
  if (FROM) {
    await wait(4500);
    await game.click('[data-tutorial-transcript-open]');
    await game.click(`[aria-label=${JSON.stringify(`Begin the tutorial again from ${FROM}`)}]`);
    await wait(2500);
  }
  await game.click('#game-canvas');
  const entered = await game.evaluate('new Promise((done) => setTimeout(() => done(window.__ssRuntime.input.pointerLocked), 400))');
  assert.equal(entered, true, 'a click on the arena takes the pointer');

  const ready = await game.evaluate(`(async () => {
    const { GREENER_ROUTE, greenerOpeningProgress } = await import('/shared/worlds/greenerPastures.mjs');
    const { inMillLane, millLaneStep, inSteadingRun, steadingStep } = await import('/shared/worlds/greenerParkour.mjs');
    const { toldToLeave } = await import('/client/tutorial/tutorialScript.mjs');
    const { SWORD_STRIKE_TIMES } = await import('/shared/src/combat.mjs');
    const session = window.__ssTutorial, host = window.__ssLink.local, runtime = window.__ssRuntime;

    // --- the hands: events on the page, by the game's own bindings ---
    const canvas = document.querySelector('#game-canvas');
    const codeOf = (action) => runtime.input.bindings[action][0];
    const held = new Set();
    const send = (code, down) => {
      const button = /^Mouse(\d)$/.exec(code)?.[1];
      canvas.dispatchEvent(button !== undefined
        ? new MouseEvent(down ? 'mousedown' : 'mouseup', { button: Number(button), bubbles: true, cancelable: true })
        : new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
    };
    const hold = (action, down) => {
      const code = codeOf(action);
      if (held.has(code) === Boolean(down)) return;
      down ? held.add(code) : held.delete(code);
      send(code, down);
    };
    const tap = (code) => { send(code, true); setTimeout(() => send(code, false), 70); };
    const tapAction = (action) => tap(codeOf(action));
    const look = (yaw, pitch) => {
      const { input } = runtime, turn = Math.atan2(Math.sin(yaw - input.yaw), Math.cos(yaw - input.yaw));
      document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true,
        movementX: Math.round(-turn / 0.00235 / input.look.mouse), movementY: Math.round(-(pitch - input.pitch) / 0.0021 / input.look.mouse) }));
    };

    const path = GREENER_ROUTE.openingPath;
    const along = path.map((point, k) => path.slice(1, k + 1).reduce((sum, next, j) => sum + Math.hypot(next.x - path[j].x, next.z - path[j].z), 0));

    const state = {
      startedAt: performance.now(),
      lastBeat: '',
      beatAt: 0, lastEnter: -10, presses: [], began: host.now(), walkAt: null, lookAt: null,
      lastAttack: -10,
      lastCast: -10,
      laneMind: {}, yardMind: {},
      facts: new Set(),
      log: [],
      milestones: {},
      running: true,
      error: null,
    };

    // A retry from the checkpoint (a fall, or Rival lost to the ravine) lets go of every key (onRestore → releaseInputs),
    // and a key held through it does nothing until it is let go (InputController's blockedKeys): the hands come off the
    // keys, as a player's would after a fall, and press again what they still mean to hold. Each retry is written down.
    state.retries = [];
    const retry = session.retry.bind(session);
    session.retry = (options = {}) => {
      const p = host.player, r = host.room?.players?.get(session.rivalId);
      state.retries.push({ at: +host.now().toFixed(1), beat: session.director.current?.id, why: session.rivalFell ? 'rival-fell' : p.alive ? 'other' : 'player-fell',
        ...options, me: [p.position.x, p.position.y, p.position.z].map(Math.round), rival: r && [r.position.x, r.position.y, r.position.z].map(Math.round) });
      const result = retry(options);
      for (const code of held) send(code, false);
      held.clear();
      return result;
    };

    function guard(down) {
      hold('guard', down);
    }

    function attack(down) {
      hold('attack', down);
    }

    function step() {
      if (!state.running) return;
      if (session.director.state !== 'running') {
        state.running = false;
        return;
      }

      const now = host.now();
      const beat = session.director.current;
      const p = host.player;
      const r = host.room?.players?.get(session.rivalId);

      if (!beat || !p || !r) return;
      // (written down as they come: a retry from a checkpoint starts the director's own record again from there)
      for (const fact of session.director.facts) state.facts.add(fact);

      const freshBeat = beat.id !== state.lastBeat;
      if (freshBeat) {
        state.log.push([
          +(now).toFixed(1),
          beat.id,
          +p.health.toFixed(1),
          +p.position.z.toFixed(1),
          +r.position.z.toFixed(1),
          +Math.hypot(r.position.x - p.position.x, r.position.z - p.position.z).toFixed(1)
        ]);
        state.lastBeat = beat.id; state.beatAt = now;
        state.milestones[beat.id] = {
          time: now,
          playerZ: p.position.z,
          rivalZ: r.position.z,
          health: p.health,
          rivalHealth: r.health,
        };
      }

      // a line that waits is read for a moment and answered with Enter; one that flows is left to
      if (beat.kind === 'dialogue' && beat.presentation === 'blocking' && now - state.beatAt > 0.7 && now - state.lastEnter > 0.5) {
        state.lastEnter = now; state.presses.push(beat.id);
        tap('Enter');
      }
      if (session.allows('move', false) && state.walkAt === null) state.walkAt = now - state.began;
      if (session.allows('look', false) && state.lookAt === null) state.lookAt = now - state.began;

      let forward = 0, right = 0, sprint = false, jump = false;
      let yaw = p.yaw, pitch = 0;
      let target = r.position;
      let dx = target.x - p.position.x;
      let dz = target.z - p.position.z;
      let dist = Math.hypot(dx, dz);

      if (beat.id === 'look-prompt') {
        yaw += 0.04;
      } else if (['approach', 'stamina'].includes(beat.segment)) {
        const gate = path.find((point, k) => k > 0 && k < path.length - 1 && along[k] > greenerOpeningProgress(p.position) + 2.5);
        if (gate) { dx = gate.x - p.position.x; dz = gate.z - p.position.z; }
        yaw = Math.atan2(-dx, -dz);
        forward = dist > 2.5 ? 1 : 0;
        sprint = beat.segment === 'stamina' && !['recover-prompt', 'reach-rival'].includes(beat.id);
        // (there before he is winded: he runs rings round Rival, as anyone asked to go on sprinting would)
        if (sprint && dist < 9) { yaw += Math.PI / 2 * (dist < 6 ? 1.15 : 0.9); forward = 1; }
        if (beat.id === 'recover-prompt' || !session.allows('move', false) || (freshBeat && beat.id === 'walk-prompt')) {
          forward = 0;
        }
      } else if (beat.id === 'mirror-prompt') {
        yaw = Math.atan2(-dx, -dz);
        right = Math.floor((now - state.beatAt) / 0.8) % 2 ? -1 : 1;
      } else if (['first-attack', 'first-guard', 'health-regen', 'real-duel', 'duel-arrangement'].includes(beat.segment)) {
        yaw = Math.atan2(-dx, -dz);
        forward = dist > 1.8 ? 0.6 : 0;
        if (session.rival.mode !== 'duel') {
          guard(['guard-attack-start', 'guard-prompt'].includes(beat.id));
        }
        if (beat.id === 'attack-prompt' && now - state.lastAttack > 1.5) {
          attack(true);
          setTimeout(() => attack(false), 80);
          state.lastAttack = now;
        }
      } else if (toldToLeave(beat)) {
        const exit = GREENER_ROUTE.exit;
        dx = exit.x - p.position.x; dz = exit.z - p.position.z;
        yaw = Math.atan2(-dx, -dz);
        forward = Math.hypot(dx, dz) > 3 ? 1 : 0;
      } else if (['duel-constitution', 'duel-knockdown', 'escape-head-start'].includes(beat.segment) || (beat.segment === 'tattle-threat' && beat.id !== 'pursuit-release')) {
        guard(false);
        attack(false);
        yaw = Math.atan2(-dx, -dz);
      } else if (beat.segment === 'false-exit') {
        guard(false);
        attack(false);
        const exit = GREENER_ROUTE.exit;
        dx = exit.x - p.position.x; dz = exit.z - p.position.z;
        yaw = Math.atan2(-dx, -dz);
        forward = Math.hypot(dx, dz) > 3 ? 1 : 0;
      } else if (session.allows('attack', false) && beat.segment !== 'title-ending') {
        if (!['final-opening', 'final-guard', 'final-fight'].includes(session.rival.mode)) {
          guard(false);
          attack(false);
        }
        const bridge = GREENER_ROUTE.bridge;
        const stile = GREENER_ROUTE.jump;
        if (p.position.z > stile.landing.z && r.position.z <= stile.takeoff.z) {
          target = p.position.z > stile.takeoff.z + 1 ? stile.takeoff : stile.waitPoint;
          dx = target.x - p.position.x; dz = target.z - p.position.z; dist = Math.hypot(dx, dz);
          if (p.position.z <= stile.takeoff.z + 1 && session.allows('jump', false)) {
            jump = p.grounded;
          }
        }
        const wall = GREENER_ROUTE.jumpReuse;
        if (p.position.z > wall.landing.z && r.position.z <= wall.takeoff.z && p.position.z < wall.approach.z + 40) {
          target = p.position.z > wall.takeoff.z + 1 ? wall.takeoff : wall.exit;
          dx = target.x - p.position.x; dz = target.z - p.position.z; dist = Math.hypot(dx, dz);
          if (p.position.z <= wall.takeoff.z + 1) {
            jump = p.grounded;
          }
        }
        if (p.position.z > bridge.ravineBounds.minZ && r.position.z < bridge.ravineBounds.maxZ) {
          target = p.position.z > bridge.gapBounds.minZ ? bridge.dashStart : GREENER_ROUTE.waypointById['far-bank'];
          dx = target.x - p.position.x; dz = target.z - p.position.z; dist = Math.hypot(dx, dz);
        }
        yaw = Math.atan2(-dx, -dz);
        forward = dist > (target === bridge.dashStart || target === stile.takeoff || target === wall.takeoff ? 0.1 : 1.8) ? 1 : 0;
        sprint = dist > 10;
        if (['counterfire', 'complaint'].includes(session.rival.mode)) {
          right = Math.cos(now * 2.8) * 0.8;
        }
        if (inMillLane(p.position)) {
          const s = millLaneStep(p, state.laneMind);
          if (!s.done) {
            yaw = s.yaw; forward = s.forward; sprint = s.sprint; jump = s.jump;
          }
        }
        if (inSteadingRun(p.position)) {
          const s = steadingStep(p, state.yardMind, now);
          if (!s.done) {
            yaw = s.yaw; forward = s.forward; sprint = s.sprint; jump = s.jump; right = 0;
            if (s.dash) { look(yaw, pitch); tapAction('dash'); }
          }
        }
        if (p.position.z <= bridge.dashStart.z + 1 && p.position.z > bridge.gapBounds.minZ) {
          yaw = 0; sprint = true;
          if (session.allows('dash', false)) {
            forward = 1; jump = p.grounded;
            if (!p.grounded && p.velocity.y <= 0) {
              tapAction('dash');
            }
          } else {
            forward = 0;
          }
        }
        if (['fireball', 'counterfire'].includes(beat.segment) && !inSteadingRun(p.position) && now - state.lastCast > 4.1) {
          yaw = Math.atan2(-(r.position.x - p.position.x), -(r.position.z - p.position.z));
          pitch = -0.04;
          look(yaw, pitch);
          tapAction('spell');
          state.lastCast = now;
        }
      }

      if (['duel', 'final-opening', 'final-guard', 'final-fight'].includes(session.rival.mode)) {
        dx = r.position.x - p.position.x; dz = r.position.z - p.position.z; dist = Math.hypot(dx, dz);
        yaw = Math.atan2(-dx, -dz); forward = dist > 1.8 ? 0.65 : 0; sprint = false;
        const mine = p.attackActive ? p.attackStartedAt + (SWORD_STRIKE_TIMES[p.attackNextStrike] ?? Infinity) : Infinity;
        const theirs = r.attackActive ? r.attackStartedAt + (SWORD_STRIKE_TIMES[r.attackNextStrike] ?? Infinity) : Infinity;
        const guarding = now >= p.staggerUntil && r.attackActive && now - r.attackStartedAt > 0.27 && theirs < mine && dist < 3.2;
        guard(guarding);
        if (held.has(codeOf('attack')) && !p.attackActive && now >= p.staggerUntil) {
          attack(false);
        } else {
          attack(!guarding);
        }
      }

      if (beat.id === 'player-departure') {
        const at = GREENER_ROUTE.departure;
        yaw = Math.atan2(-(at.x - p.position.x), -(at.z - p.position.z));
        forward = 1;
      }

      state.controls = { forward: +forward.toFixed(2), sprint, jump, running: state.running, held: [...held] };
      look(yaw, pitch);
      hold('forward', forward > 0.1); hold('back', forward < -0.1);
      hold('right', right > 0.35); hold('left', right < -0.35);
      hold('sprint', sprint && forward > 0.1); hold('jump', jump);
    }

    state.timer = setInterval(() => { try { step(); } catch (error) { state.error = String(error.stack ?? error); clearInterval(state.timer); } }, 1000 / 30);
    window.__ssPlaythrough = state;
    return true;
  })()`);
  assert.equal(ready, true);

  // a picture of each lesson, taken as it comes
  const PICTURES = ['look-prompt', 'another-like-you', 'quite-a-distance', 'sprint-prompt', 'reach-rival', 'say-hello', 'mirror-prompt', 'attack-prompt', 'guard-prompt',
    'overstayed-welcome', 'jump-prompt', 'fireball-prompt', 'dash-prompt', 'steading-crossing', 'counterfire-hit', 'if-i-win-tell', 'final-opening', 'defeat-rival'];
  const taken = new Set();
  const from = Date.now();
  let status, lastTold = 0, stuckOn = null, stuckSince = 0, toldRetries = 0;
  for (;;) {
    status = await game.evaluate(`(() => {
      const s = window.__ssTutorial, a = window.__ssPlaythrough, p = s.host.player, r = s.host.room.players.get(s.rivalId);
      return { state: s.director.state, beat: s.director.current?.id, segment: s.director.current?.segment, error: a.error, retries: a.retries, controls: a.controls, running: a.running,
        me: [p.position.x, p.position.z, p.health].map(Math.round), rival: r && [r.position.x, r.position.z, r.health].map(Math.round), mode: s.rival.mode,
        hint: document.querySelector('[data-tutorial-prompt]')?.textContent, marker: [...document.querySelectorAll('#rival-waypoint:not(.hidden)')].map((e) => e.textContent.trim().replace(/\\s+/g, ' ')).join('') };
    })()`);
    if (status.error) throw new Error(status.error);
    if (status.state !== 'running') break;
    const at = (Date.now() - from) / 1000;
    if (status.beat !== stuckOn) { stuckOn = status.beat; stuckSince = at; }
    if (PICTURES.includes(status.beat) && !taken.has(status.beat)) { taken.add(status.beat); await game.shot(`${String(taken.size).padStart(2, '0')}-${status.beat}.png`); }
    if (status.retries.length > toldRetries) { for (const r of status.retries.slice(toldRetries)) console.log(`       retried from the checkpoint at ${r.beat}: ${r.why}, me ${r.me}, rival ${r.rival}`); toldRetries = status.retries.length; }
    if (at - lastTold > 10) { lastTold = at; console.log(`${at.toFixed(0).padStart(4)} s  ${status.segment} / ${status.beat}  me ${status.me}  rival ${status.rival} (${status.mode})  ${status.marker}  ${status.running ? '' : '[driver stopped] '}${JSON.stringify(status.controls)}  ${status.hint ?? ''}`); }
    if (at - stuckSince > 150 || at > LIMIT_SEC) { await game.shot('stuck.png'); throw new Error(`No way on from ${status.segment} / ${status.beat} after ${(at - stuckSince).toFixed(0)} s: ${JSON.stringify(status)}`); }
    await wait(250);
  }
  await wait(1500);
  await game.shot('99-ending.png');

  const done = await game.evaluate(`(() => {
    const s = window.__ssTutorial, a = window.__ssPlaythrough;
    clearInterval(a.timer);
    return { state: s.director.state, facts: [...new Set([...a.facts, ...s.director.facts])], presses: a.presses, walkAt: a.walkAt, lookAt: a.lookAt, retries: a.retries,
      ending: document.querySelector('[data-tutorial-line]').textContent };
  })()`);
  const OBJECTIVES = ['player-looked', 'approach-progress', 'sprint-started', 'stamina-recovered', 'sword-contact', 'successful-guard', 'health-regenerated', 'rival-mirrored',
    'rival-downed', 'jump-crossed', 'fireball-hit', 'bridge-crossed', 'steading-crossed', 'rival-guard-broken', 'rival-defeated', 'departure-complete'];
  const missing = OBJECTIVES.filter((fact) => !done.facts.includes(fact));
  const early = done.presses.filter((id) => ['greeting', 'exemplary', 'you-did', 'greener-pastures', 'much-to-do', 'need-look-around', 'nothing-of-value', 'truly-look-around',
    'look-ah', 'still-nothing', 'another-like-you', 'introduce-yourself', 'he-may-introduce', 'also-walk', 'quite-a-distance', 'run-faster', 'reminding-me', 'think-more'].includes(id));
  console.log(`Ended: ${done.state} in ${((Date.now() - from) / 1000).toFixed(0)} s. Looking from ${done.lookAt?.toFixed(1)} s, walking from ${done.walkAt?.toFixed(1)} s.`);
  console.log(`Continue pressed ${done.presses.length} times, ${early.length} of them before the Sprint lesson (${early.join(', ')}).`);
  console.log(`"${done.ending}"`);
  console.log(done.retries.length ? `Retried ${done.retries.length} time(s): ${JSON.stringify(done.retries)}` : 'Never sent back to a checkpoint.');
  assert.equal(done.state, 'complete');
  if (!FROM) assert.deepEqual(missing, [], 'every objective was met by playing');
  assert.deepEqual(game.errors, [], 'nothing broke on the page');
  console.log('The tutorial can be finished by ordinary play.');
} finally {
  await game.close();
}
