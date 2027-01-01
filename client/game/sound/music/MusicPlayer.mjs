// Plays the score (score.mjs) through the SoundEngine: a lookahead scheduler puts each bar's notes on the audio clock
// a little before they sound, so the timing never depends on frame rate. Pieces crossfade; the battle theme's
// intensity (0 calm, 1 blades out, 2 the fight is on) changes on the next bar line; stingers play over everything.
// A piece with a recording (recordedSong.mjs) plays that instead, section by section; its written notes stand in for it
// where the recording cannot be had.

import { anvilHit, frameDrum, jingles, kettleDrum, pluck, warDrum } from './instruments.mjs';
import { nextSection, SongFiles } from './recordedSong.mjs';
import { midiToFreq, PIECES, STINGERS } from './score.mjs';
import { choir, drone, flute, horn, strings } from './voices.mjs';

// Keep more than one full bar buffered on the audio clock (bars run 1.4-2.5 s) so brief hitches, shader compiles,
// or throttled timers never leave gaps or drop section-opening drones.
const LOOKAHEAD = 2.8;
const TICK_MS = 100;
// a recorded section is decoded this long before it is due; a recording not here this long after it was asked for is
// given up on, for this time, and the written notes play
const DECODE_AHEAD = 10;
const RECORDING_WAIT = 5;
const ASK_AGAIN = 2;

// how loud each instrument sits in the mix (the music bus is the overall level)
// (balanced by measuring each instrument alone: melody on top, lute under it, the drone felt more than heard)
export const INSTRUMENT_LEVELS = Object.freeze({
  lute: 0.42, harp: 0.85, drone: 0.015, choir: 0.022, flute: 0.11, horn: 0.085, strings: 0.018,
  dum: 0.29, tek: 0.5, ghost: 0.42, war: 0.22, kettle: 0.24, anvil: 0.13, jingle: 0.5,
});

const PLUCKED = new Set(['lute', 'harp']);
const DRUMS = new Set(['dum', 'tek', 'ghost', 'war', 'kettle', 'anvil', 'jingle']);
const PITCHED_DRUMS = new Set(['kettle']);

export class MusicPlayer {
  constructor(engine, { rand = Math.random, levels = INSTRUMENT_LEVELS, recordings = !engine.offline, fetch } = {}) {
    this.engine = engine;
    this.rand = rand;
    this.levels = levels;
    this.wanted = null;
    this.cue = null;
    this.intensity = 0;
    this.pendingIntensity = 0;
    this.moment = null;
    this.recordings = recordings;
    this.fetch = fetch;
    this.songs = new Map();
    this.samples = new Map();
    this.timer = null;
    engine.onChange(() => this.#sync());
  }

  /** Which piece should be playing: 'hall', 'battle' or null for none. */
  play(name) {
    this.wanted = PIECES[name] ? name : null;
    if (this.engine.running) {
      this.#sync();
      return;
    }
    // (asked again and again while the sound is still held back: one wait, and when it starts, the piece wanted then)
    if (this.waiting) return;
    this.waiting = true;
    this.engine.onReady(() => {
      this.waiting = false;
      this.#sync();
    });
  }

  /** 0 calm, 1 blades out, 2 the fight is on (takes effect on the next bar). */
  setIntensity(level) {
    this.pendingIntensity = Math.max(0, Math.min(2, Math.round(level)));
  }

  /** What a recorded song chooses its next section by: { closing, secondsLeft }, { whole: true }, or null (see nextSection). */
  setMoment(moment) {
    this.moment = moment;
  }

  /** Fetch a recorded piece's first section ahead of time, so that it starts with the match. */
  prepare(name) {
    if (!this.engine.musicOn) return;
    const files = this.#songFiles(name);
    if (!files || files.prepared) return;
    files.prepared = true;
    files.fetch(files.song.sections[files.song.first].files[0]).catch(() => { /* asked for again when it plays */ });
  }

  /** A one-shot phrase over (or instead of) the current piece. */
  stinger(name, { at = null, gain = 1 } = {}) {
    const stinger = STINGERS[name];
    const engine = this.engine;
    if (!stinger || !engine.running || !engine.musicOn) return;
    const ctx = engine.ctx;
    const start = at ?? ctx.currentTime + 0.05;
    // (one written to sound with a spoken line, the Chivalry swell under its cry, does not give way to the voice)
    const bus = this.#bus(stinger.hall ?? 0.5, stinger.withVoice ? 'stinger' : 'music');
    bus.gain.value = gain;
    const beat = 60 / stinger.bpm;
    // (one that asks for it has the floor: the piece playing steps back under it for a moment, then returns)
    if (stinger.duck && (this.cue?.bars || this.cue?.song)) {
      const level = this.cue.bus.gain;
      level.cancelScheduledValues(start);
      level.setTargetAtTime(1 - stinger.duck.depth, start, 0.08);
      level.setTargetAtTime(1, start + stinger.duck.beats * beat, 0.45);
    }
    let end = start;
    for (const event of stinger.events) {
      const note = this.#note(bus, event, start + event.beat * beat, event.beats * beat, []);
      end = Math.max(end, note ?? start);
    }
    if (!this.engine.offline) {
      setTimeout(() => this.#disconnectBus(bus), Math.max(0, (end - ctx.currentTime + 5) * 1000));
    }
  }

  #bus(hallSend, name = 'music') {
    const ctx = this.engine.ctx;
    const bus = ctx.createGain();
    bus.connect(this.engine.buses[name] ?? this.engine.buses.music);
    const send = ctx.createGain();
    send.gain.value = hallSend;
    bus.connect(send).connect(this.engine.hall);
    bus._panners = new Map();
    bus._send = send;
    return bus;
  }

  #disconnectBus(bus) {
    try { bus._panners?.forEach((p) => { try { p.disconnect(); } catch { /* gone */ } }); } catch { /* gone */ }
    bus._panners?.clear?.();
    try { bus._send?.disconnect(); } catch { /* gone */ }
    try { bus.disconnect(); } catch { /* gone */ }
  }

  #sync() {
    if (!this.engine.running) return;
    const want = this.engine.musicOn ? this.wanted : null;
    if ((this.cue?.name ?? null) !== want) {
      if (this.cue) this.#fadeOut(this.cue, (want==='valkyrie'||this.cue.name==='valkyrie') ? 0.3 : 2);
      this.cue = want ? this.#start(want) : null;
    }
    if (this.cue && !this.timer && !this.engine.offline) {
      this.timer = setInterval(() => this.scheduleUntil(this.engine.now + LOOKAHEAD), TICK_MS);
    } else if (!this.cue && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  #start(name) {
    const piece = PIECES[name];
    const now = this.engine.now;
    const bus = this.#bus(piece.hall);
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(1, now + (name==='valkyrie' ? 0.15 : 1.5));
    this.intensity = this.pendingIntensity;
    const cue = { name, piece, bus, bars: null, song: null, nextBarAt: now + (name==='valkyrie' ? 0.04 : 0.2), voices: [] };
    const files = this.#songFiles(name);
    if (files) this.#startSong(cue, files);
    else cue.bars = piece.bars(this.rand);
    return cue;
  }

  #songFiles(name) {
    const song = this.recordings ? PIECES[name]?.recording : null;
    if (!song) return null;
    if (!this.songs.has(name)) this.songs.set(name, new SongFiles(song, this.fetch ? { fetch: this.fetch } : {}));
    return this.songs.get(name);
  }

  // the recording has its own room in it: none of the hall is added
  #startSong(cue, files) {
    const { song } = files;
    cue.bus._send.gain.value = 0;
    cue.song = { files, section: song.first, file: song.sections[song.first].files[0], at: null, played: {}, askedAt: this.engine.now };
    this.#loadSong(cue, [cue.song.file]);
  }

  #loadSong(cue, files) {
    const state = cue.song;
    for (const file of files) {
      if (state.files.asked(file) || this.engine.now < (state.askAgainAt ?? 0)) continue;
      state.files.load(this.engine.ctx, file).catch(() => {
        state.askAgainAt = this.engine.now + ASK_AGAIN;
        // (only the first section is needed at once; a later one is asked for again until it is due)
        if (cue.song && cue.song.at === null) this.#writtenNotes(cue);
      });
    }
  }

  // no recording to be had: the piece as it is written, by the game's own instruments
  #writtenNotes(cue) {
    if (cue !== this.cue || !cue.song) return;
    cue.song = null;
    cue.bus._send.gain.value = cue.piece.hall;
    cue.bars = cue.piece.bars(this.rand);
    cue.nextBarAt = this.engine.now + 0.1;
  }

  // the file a section would play this time: its takes in turn
  #songFile(state, section) {
    const { files } = state.files.song.sections[section];
    return files[(state.played[section] ?? 0) % files.length];
  }

  #scheduleSong(cue, time) {
    const state = cue.song;
    const { song } = state.files;
    const now = this.engine.now;
    if (state.at === null) {
      if (!state.files.ready(state.file)) {
        if (now - state.askedAt > RECORDING_WAIT) this.#writtenNotes(cue);
        return;
      }
      state.at = now + 0.1;
    }
    while (state.at < time) {
      // the first section is settled from the start; every other is chosen here, as late as can be
      if (state.playing) {
        const wanted = nextSection(song, state.playing, this.moment);
        const section = [wanted, ...song.sections[state.playing].next].find((name) => state.files.ready(this.#songFile(state, name)));
        if (!section) {
          this.#loadSong(cue, song.sections[state.playing].next.map((name) => this.#songFile(state, name)));
          // (a moment's grace for a slow connection, then the written notes)
          if (now - state.at > RECORDING_WAIT) this.#writtenNotes(cue);
          return;
        }
        state.section = section;
        state.file = this.#songFile(state, section);
      }
      const { length } = song.sections[state.section];
      // (come to late, it is joined where it would have been, or started afresh if its time has gone by)
      let late = Math.max(0, now + 0.02 - state.at);
      if (late > length - 1) {
        state.at = now + 0.05;
        late = 0;
      }
      cue.voices.push(this.#songVoice(cue, state.files.ready(state.file), state.at + late, late, song.gain));
      state.played[state.section] = (state.played[state.section] ?? 0) + 1;
      state.playing = state.section;
      state.at += length;
      state.files.keep([state.file]);
    }
    if (state.at - now < DECODE_AHEAD) this.#loadSong(cue, song.sections[state.playing].next.map((name) => this.#songFile(state, name)));
    cue.voices = cue.voices.filter((voice) => voice.end > now);
  }

  #songVoice(cue, buffer, at, offset, gain) {
    const source = this.engine.ctx.createBufferSource();
    source.buffer = buffer;
    const amp = this.engine.ctx.createGain();
    amp.gain.value = gain;
    source.connect(amp).connect(cue.bus);
    source.onended = () => {
      try { source.disconnect(); } catch { /* gone */ }
      try { amp.disconnect(); } catch { /* gone */ }
    };
    source.start(at, offset);
    return { end: at + buffer.duration - offset, stop: (when) => { try { source.stop(when); } catch { /* over */ } } };
  }

  #fadeOut(cue, seconds) {
    const now = this.engine.now;
    cue.bus.gain.cancelScheduledValues(now);
    cue.bus.gain.setTargetAtTime(0.0001, now, seconds / 4);
    for (const voice of cue.voices) voice.stop(now + seconds);
    cue.bars = null;
    // (the decoded sound is let go of; what is still fading holds its own)
    cue.song?.files.keep([]);
    cue.song = null;
    if (!this.engine.offline) setTimeout(() => this.#disconnectBus(cue.bus), (seconds + 2) * 1000);
  }

  /** Put every bar that starts before `time` on the clock (the timer calls this; so does a demo render). */
  scheduleUntil(time) {
    const cue = this.cue;
    if (!this.engine.running) return;
    if (cue?.song) {
      this.#scheduleSong(cue, time);
      return;
    }
    if (!cue?.bars) return;
    const beat = 60 / cue.piece.bpm;
    const barSec = cue.piece.beatsPerBar * beat;
    // After a stall, hidden tab, or slow sample warm-up, jump cleanly onto the clock
    // instead of dumping multiple stale bars on top of each other at currentTime.
    if (!this.engine.offline && cue.nextBarAt < this.engine.now - barSec) {
      cue.nextBarAt = this.engine.now + 0.05;
    }
    while (cue.nextBarAt < time) {
      this.intensity = this.pendingIntensity;
      const bar = cue.bars.next().value;
      for (const event of bar.events) {
        if ((event.layer ?? 0) > this.intensity) continue;
        // a player's hands are never quite on the grid
        const human = DRUMS.has(event.inst) || PLUCKED.has(event.inst) ? (this.rand() - 0.5) * 0.012 : 0;
        const when = cue.nextBarAt + event.beat * beat + human;
        if (this.engine.offline) this.#note(cue.bus, event, when, event.beats * beat, cue.voices);
        else {
          try { this.#note(cue.bus, event, when, event.beats * beat, cue.voices); } catch { /* keep the bar clock running */ }
        }
      }
      cue.nextBarAt += barSec;
      // forget voices that have finished
      cue.voices = cue.voices.filter((voice) => voice.end > this.engine.now);
    }
  }

  // schedule one event; returns when it ends
  #note(dest, event, start, duration, voices) {
    const engine = this.engine;
    const ctx = engine.ctx;
    const level = (this.levels[event.inst] ?? 0) * (event.vel ?? 1);
    const humanVel = PLUCKED.has(event.inst) || DRUMS.has(event.inst) ? 0.92 + this.rand() * 0.16 : 1;
    if (!(level > 0)) return start;
    const safeStart = Math.max(ctx.currentTime, start);
    const panned = this.#panner(dest, event.pan ?? 0);
    if (PLUCKED.has(event.inst) || DRUMS.has(event.inst)) {
      const buffer = this.#sample(event.inst, event.midi);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      // one take per note: a few cents either way keeps repeats from sounding stamped
      if (event.tune && event.tune !== 1) source.playbackRate.value = event.tune;
      if (PLUCKED.has(event.inst)) source.detune.value = (this.rand() - 0.5) * 8;
      const amp = ctx.createGain();
      amp.gain.value = level * humanVel;
      source.connect(amp).connect(panned);
      source.onended = () => {
        try { source.disconnect(); } catch { /* gone */ }
        try { amp.disconnect(); } catch { /* gone */ }
      };
      source.start(safeStart);
      return safeStart + (Number.isFinite(buffer?.duration) ? buffer.duration : 0);
    }
    const freq = Array.isArray(event.midi) ? event.midi.map(midiToFreq) : midiToFreq(event.midi);
    let voice = null;
    if (event.inst === 'drone') voice = drone(ctx, panned, { freq, start: safeStart, duration, gain: level, attack: event.attack ?? 2.5, release: event.release ?? 3 });
    else if (event.inst === 'choir') voice = choir(ctx, panned, { freqs: [].concat(freq), start: safeStart, duration, gain: level, attack: event.attack ?? 1.4, release: event.release ?? 1.8 });
    else if (event.inst === 'flute') voice = flute(ctx, panned, { freq, start: safeStart, duration, gain: level, noise: engine.noise });
    else if (event.inst === 'horn') voice = horn(ctx, panned, { freq, start: safeStart, duration, gain: level });
    else if (event.inst === 'strings') voice = strings(ctx, panned, { freqs: [].concat(freq), start: safeStart, duration, gain: level,
      swell: event.swell ?? 0.8, release: event.release ?? 0.8, from: event.from ?? 0.04, noise: engine.noise });
    if (voice) voices.push(voice);
    return voice?.end ?? safeStart;
  }

  #panner(dest, pan) {
    const ctx = this.engine.ctx;
    if (!pan || !ctx.createStereoPanner) return dest;
    // Pool panners per bus (quantized to 0.05) instead of leaking one StereoPannerNode per note forever.
    const key = Math.round(Math.max(-1, Math.min(1, pan)) * 20) / 20;
    if (key === 0) return dest;
    const pool = dest._panners;
    if (pool?.has(key)) return pool.get(key);
    const panner = ctx.createStereoPanner();
    panner.pan.value = key;
    panner.connect(dest);
    pool?.set(key, panner);
    return panner;
  }

  // plucked notes (one take each) and drum hits (a couple takes) are rendered once and reused. At 24 kHz: nothing in them
  // sits above 12 kHz, and it halves the memory and the work (only the jingles keep the full rate for their shimmer)
  #sample(inst, midi) {
    const key = (PLUCKED.has(inst) || PITCHED_DRUMS.has(inst)) ? `${inst}:${midi}` : inst;
    let takes = this.samples.get(key);
    if (!takes) {
      takes = [];
      this.samples.set(key, takes);
    }
    const wanted = (PLUCKED.has(inst) || PITCHED_DRUMS.has(inst) || inst === 'anvil') ? 1 : 2;
    if (takes.length < wanted) {
      const sampleRate = inst === 'jingle' ? this.engine.ctx.sampleRate : Math.min(this.engine.ctx.sampleRate, 24000);
      let data;
      if (PLUCKED.has(inst)) data = pluck(midiToFreq(midi), { sampleRate, instrument: inst, rand: this.rand });
      else if (inst === 'war') data = warDrum({ sampleRate, rand: this.rand });
      else if (inst === 'kettle') data = kettleDrum(midiToFreq(midi ?? 38), { sampleRate, rand: this.rand });
      else if (inst === 'anvil') data = anvilHit({ sampleRate, rand: this.rand });
      else if (inst === 'jingle') data = jingles({ sampleRate, rand: this.rand });
      else data = frameDrum(inst, { sampleRate, rand: this.rand });
      takes.push(this.engine.buffer(data, sampleRate));
      return takes[takes.length - 1];
    }
    return takes[Math.floor(this.rand() * takes.length)];
  }
}
