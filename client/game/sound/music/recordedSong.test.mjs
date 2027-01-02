import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import test from 'node:test';
import { matchSecondsLeft } from '../combatHeat.mjs';
import { SoundEngine } from '../SoundEngine.mjs';
import { MusicPlayer } from './MusicPlayer.mjs';
import { nextSection, SHEER_STABBORNNESS as SONG } from './recordedSong.mjs';
import { BATTLE, PIECES } from './score.mjs';

const FOLDER = new URL('../../../assets/music/sheer-stabbornness/', import.meta.url);
const CLIMAX = SONG.sections.climax.length;

test('every section of Sheer Stabbornness is there, small enough to fetch in a match, and a whole number of bars long', () => {
  const files = Object.values(SONG.sections).flatMap((section) => section.files);
  assert.deepEqual(readdirSync(FOLDER).sort(), files.map((file) => `${file}.m4a`).sort());
  for (const file of files) assert.ok(statSync(new URL(`${file}.m4a`, FOLDER)).size < 2.5e6, file);
  const bar = (60 / BATTLE.bpm) * BATTLE.beatsPerBar;
  for (const name of ['main', 'buildUp', 'climax']) {
    const bars = SONG.sections[name].length / bar;
    assert.ok(Math.abs(bars - Math.round(bars)) < 1e-4, `${name}: ${bars} bars`);
  }
  assert.equal(PIECES.battle.recording, SONG);
});

test('the climax is saved for a match about to be decided', () => {
  const calm = { closing: false, secondsLeft: Infinity };
  assert.equal(nextSection(SONG, 'opening', { closing: true }), 'main', 'never straight from the opening');
  assert.equal(nextSection(SONG, 'main', calm), 'buildUp');
  assert.equal(nextSection(SONG, 'buildUp', calm), 'main');
  assert.equal(nextSection(SONG, 'main', null), 'buildUp');
  assert.equal(nextSection(SONG, 'main', { closing: true }), 'climax');
  assert.equal(nextSection(SONG, 'buildUp', { closing: true }), 'climax');
  assert.equal(nextSection(SONG, 'climax', { closing: true }), 'main', 'and it does not play twice running');
});

test('on the clock, the climax takes the last chance that leaves time to hear it', () => {
  const after = (secondsLeft) => nextSection(SONG, 'main', { closing: false, secondsLeft });
  assert.equal(after(120), 'buildUp');
  // the build-up, then a climax that ends with the match
  assert.equal(after(SONG.sections.buildUp.length + CLIMAX), 'buildUp');
  assert.equal(after(SONG.sections.buildUp.length + CLIMAX / 2 - 1), 'climax');
  const playing = { roomState: 'PLAYING', mode: 'DUEL', matchStartedAt: 10, matchSeconds: 240 };
  assert.equal(matchSecondsLeft(playing, 200), 50);
  assert.equal(matchSecondsLeft(playing, 300), 0);
  assert.equal(matchSecondsLeft({ ...playing, mode: 'PRACTICE' }, 200), Infinity);
  assert.equal(matchSecondsLeft({ ...playing, matchSeconds: null }, 200), Infinity);
  assert.equal(matchSecondsLeft(null, 200), Infinity);
});

test('a match being won quickly gets its climax before it is over, not after', () => {
  const match = (kills, at, more = {}) => nextSection(SONG, 'main', { closing: false, secondsLeft: matchSecondsLeft({
    roomState: 'PLAYING', mode: 'BOT_DUEL', scoreToWin: 10, matchStartedAt: 0, matchSeconds: 360, players: [{ kills }, { kills: 0 }], ...more }, at) });
  // seven of ten in 100 s: about 43 s from winning, sooner than the climax could come round again
  assert.equal(match(7, 100), 'climax');
  assert.equal(match(6, 100), 'buildUp');
  assert.equal(match(7, 200), 'buildUp', 'the same score, slowly come by: there is time');
  // a lucky start says little, and a score that kills do not decide says nothing
  assert.equal(matchSecondsLeft({ roomState: 'PLAYING', scoreToWin: 10, matchStartedAt: 0, players: [{ kills: 5 }] }, 20), Infinity);
  assert.equal(match(8, 100, { scoreToWin: 900 }), 'buildUp');
  assert.equal(match(8, 100, { scoreToWin: null }), 'buildUp');
});

// an engine with a clock the test moves, whose decoded files remember their names
function stage({ files = true } = {}) {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const started = [], stopped = [], asked = [];
  const node = () => ({
    gain: param(), pan: param(), frequency: param(), detune: param(), Q: param(), delayTime: param(),
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
    connect(to) { return to; }, disconnect() {},
    start(at, offset) { if (this.buffer?.file) started.push({ file: this.buffer.file, at, offset }); },
    stop(at) { if (this.buffer?.file) stopped.push({ file: this.buffer.file, at }); },
  });
  const ctx = {
    sampleRate: 48000, currentTime: 0, state: 'running', destination: {},
    createBuffer: (_c, length, rate) => ({ duration: length / rate, getChannelData: () => new Float32Array(length), copyToChannel() {} }),
    decodeAudioData: async (data) => {
      const file = new TextDecoder().decode(data);
      const section = Object.values(SONG.sections).find((s) => s.files.includes(file));
      return { file, duration: section.length + 4 };
    },
  };
  for (const kind of ['Gain', 'Oscillator', 'BufferSource', 'StereoPanner', 'BiquadFilter', 'Convolver', 'DynamicsCompressor', 'Delay']) ctx[`create${kind}`] = node;
  const engine = new SoundEngine({ listen: false }).useContext(ctx);
  const online = { files };
  const fetch = async (url) => {
    const file = /([^/]+)\.m4a$/.exec(url)[1];
    asked.push(file);
    return online.files ? { ok: true, arrayBuffer: async () => new TextEncoder().encode(file).buffer } : { ok: false, status: 404 };
  };
  const music = new MusicPlayer(engine, { recordings: true, fetch });
  // (the test is the timer)
  engine.offline = true;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const run = async (until, step = 0.5) => {
    for (; ctx.currentTime < until; ctx.currentTime += step) {
      music.scheduleUntil(ctx.currentTime + 1.2);
      await settle();
    }
  };
  return { music, ctx, started, stopped, asked, online, run, settle };
}

test('in a match: the opening once, then round and round, each section exactly on the end of the last', async () => {
  const { music, started, run } = stage();
  music.play('battle');
  await run(330);
  assert.deepEqual(started.map((s) => s.file).slice(0, 6), ['opening', 'main', 'build-up', 'main-again', 'build-up', 'main']);
  const lengths = ['opening', 'main', 'buildUp', 'main', 'buildUp'].map((name) => SONG.sections[name].length);
  lengths.forEach((length, i) => assert.ok(Math.abs(started[i + 1].at - started[i].at - length) < 1e-6, `join ${i + 1}`));
  assert.ok(started.every((s) => s.offset === 0));
});

test('in the tutorial: all of it with its climax, and then all of it again from the opening', async () => {
  const { music, started, run } = stage();
  music.setMoment({ whole: true, again: true });
  music.play('battle');
  await run(330);
  const files = ['opening', 'main', 'build-up', 'climax', 'opening', 'main-again', 'build-up', 'climax', 'opening'];
  assert.deepEqual(started.map((s) => s.file).slice(0, files.length), files);
  const lengths = ['opening', 'main', 'buildUp', 'climax', 'opening'].map((name) => SONG.sections[name].length);
  lengths.forEach((length, i) => assert.ok(Math.abs(started[i + 1].at - started[i].at - length) < 1e-6, `join ${i + 1}`));
  assert.equal(nextSection(SONG, 'climax', { whole: true }), 'main', 'picked by hand, it goes on from its main part as it always has');
});

test('a match that turns tense gets the climax at its next chance, and goes back to the main part after it', async () => {
  const { music, started, run } = stage();
  music.play('battle');
  await run(90);
  music.setMoment({ closing: true, secondsLeft: 100 });
  await run(140);
  assert.deepEqual(started.map((s) => s.file), ['opening', 'main', 'climax', 'main-again']);
});

test('picked by hand, it plays as it was written: build-up into climax, every time round', async () => {
  const { music, started, run } = stage();
  music.setMoment({ whole: true });
  music.play('battle');
  await run(240);
  assert.deepEqual(started.map((s) => s.file).slice(0, 6), ['opening', 'main', 'build-up', 'climax', 'main-again', 'build-up']);
});

test('only the sound that is near is held decoded, and all of it is let go when the music stops', async () => {
  const { music, run, stopped } = stage();
  music.play('battle');
  await run(60);
  const { files } = music.cue.song;
  assert.deepEqual([...files.decoded.keys()], ['main']);
  await run(100);
  assert.deepEqual([...files.decoded.keys()].sort(), ['build-up', 'climax', 'main']);
  music.play(null);
  assert.equal(files.decoded.size, 0);
  assert.ok(stopped.some((s) => s.file === 'main'), 'what was playing fades and stops');
});

test('with no recording to be had, the game plays the written notes; it does not go silent, or ask without end', async () => {
  const { music, asked, run, settle } = stage({ files: false });
  for (let i = 0; i < 20; i += 1) {
    music.prepare('battle');
    await settle();
  }
  assert.equal(asked.length, 1);
  music.play('battle');
  const { cue } = music;
  await run(10);
  assert.equal(music.cue, cue);
  assert.equal(cue.song, null);
  assert.ok(cue.bars, 'the written piece has taken over');
  assert.equal(asked.length, 2);
});

test('a connection lost partway is asked again now and then, and the song goes on when it is back', async () => {
  const { music, asked, online, started, run } = stage();
  music.play('battle');
  await run(60);
  online.files = false;
  await run(100);
  assert.ok(asked.length < 14, `asked ${asked.length} times`);
  online.files = true;
  await run(110);
  assert.equal(started.at(-1).file, 'build-up');
  const gone = stage();
  gone.music.play('battle');
  await gone.run(60);
  gone.online.files = false;
  await gone.run(112);
  assert.equal(gone.music.cue.song, null);
  assert.ok(gone.music.cue.bars, 'gone for good: the written notes');
});
