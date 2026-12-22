import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalHost } from '../network/LocalHost.mjs';
import { TutorialSession } from './TutorialSession.mjs';
import { computeRivalWaypoint } from './rivalWaypoint.mjs';
import { rivalGuidance } from './tutorialGuidance.mjs';
import { GREENER_ROUTE } from '../../shared/worlds/greenerPastures.mjs';

// How soon the opening gives the player something to do, and whether what it tells them agrees with what they see.

function opening({ seconds = () => null } = {}) {
  let now = 10, seq = 0;
  const host = new LocalHost({ now: () => now, every: () => 1, cancel: () => {}, later: () => {} });
  host.startTutorial('You');
  const session = new TutorialSession(host, { random: () => 0.5 });
  session.start();
  const step = (input = {}) => {
    now += 1 / 30;
    host.input({ seq: ++seq, forward: 0, right: 0, yaw: host.player.yaw, pitch: 0, jump: false, sprint: false, ...input });
    host.tick();
  };
  return { host, session, step, elapsed: () => now - 10 };
}

test('one Continue at most before the first step, and the field to look at, then walk, within seconds', () => {
  const { host, session, step, elapsed } = opening();
  session.director.completeDialogue(session.director.cue); // the greeting, read
  let presses = 1, look = null, move = null, yaw = host.player.yaw;
  while (elapsed() < 60 && move === null) {
    const line = session.director.current;
    if (line.kind === 'dialogue' && line.presentation === 'blocking') { session.director.completeDialogue(session.director.cue); presses += 1; }
    if (session.allows('look', false)) { look ??= elapsed(); yaw += 0.03; }
    if (session.allows('move', false)) move ??= elapsed();
    step({ yaw });
  }
  assert.equal(presses, 1);
  assert.ok(look < 8, `looking from ${look?.toFixed(1)} s`);
  assert.ok(move < 25, `walking from ${move?.toFixed(1)} s`);
  host.close();
});

test('with its recordings heard, he is still on his feet well before the introductions are over', () => {
  const { takes } = JSON.parse(readFileSync(new URL('../assets/tutorial-voice/manifest.json', import.meta.url), 'utf8'));
  const { session, host } = opening();
  let at = 0;
  for (const beat of session.director.beats) {
    if ((beat.permissions ?? []).includes('move')) break;
    if (beat.recordingKey) at += takes[beat.recordingKey].seconds + 0.35;
  }
  assert.ok(at < 32, `${at.toFixed(1)} s`);
  host.close();
});

test('setting off early is never asked for again: the walk prompt is answered by the walk', () => {
  const { host, session, step } = opening();
  session.director.completeDialogue(session.director.cue);
  const seen = new Set();
  const [, gate] = GREENER_ROUTE.openingPath;
  for (let i = 0; i < 30 * 60 && !seen.has('run-faster'); i += 1) {
    seen.add(session.director.current.id);
    const can = session.allows('move', false), p = host.player.position;
    step({ yaw: session.allows('look', false) ? can ? Math.atan2(-(gate.x - p.x), -(gate.z - p.z)) : host.player.yaw + 0.04 : host.player.yaw, forward: can ? 1 : 0 });
  }
  assert.ok(seen.has('also-walk') && seen.has('quite-a-distance') && seen.has('run-faster'), 'every line is still said');
  assert.ok(!seen.has('walk-prompt'));
  host.close();
});

test('the line of guidance and the marker in the world give one place and one distance, all along the opening', () => {
  const { host, session } = opening();
  session.director.resumeAt('walk-prompt');
  const rival = host.room.players.get(session.rivalId);
  const camera = { position: { x: 0, y: 1.7, z: 0 }, yaw: 0, pitch: 0, fov: 75, aspect: 16 / 9 };
  for (const [x, z] of [[0, 210], [40, 190], [60, 160], [-20, 130], [-60, 100], [30, 70], [50, 40], [5, 10]]) {
    Object.assign(host.player.position, { x, z });
    const marker = computeRivalWaypoint({ session, local: host.player, snapshot: { tutorial: true, players: [] }, camera });
    const hint = session.rivalHint();
    const said = Number(/· (\d+) m/.exec(hint)[1]);
    if (marker) assert.equal(said, Math.round(marker.dist), `${hint} / ${marker.name} ${marker.dist}`);
    assert.equal(said, Math.round(rivalGuidance(host.player.position, rival.position).distance));
    assert.doesNotMatch(hint, /Gate [A-C]|passage/i);
  }
  host.close();
});
