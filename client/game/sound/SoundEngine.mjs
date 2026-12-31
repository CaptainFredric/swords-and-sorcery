// Web Audio playback for the whole soundscape: combat recipes (soundRecipes.mjs), the menu's brass, the wind and bell
// of the ambience, the music and the knight's voice.
//
// Chain: every sound -> its own panner -> a bus (sfx, ui, ambience, music, voice) -> master gain -> compressor ->
// speakers. Sounds can also send to two generated rooms: a stone courtyard (combat, voice) and a long hall (music, the
// bell), and the voice has an echo off the castle walls. The sound is asked for as the page loads: a browser that
// lets a page play unasked starts it at once; one that holds sound back for a gesture starts it on the first press,
// tap or key anywhere on the page (UNLOCK_GESTURES), whatever was pressed. The levels come from the player's settings
// (setLevels); until then the defaults below.

// each bus's own level, before the player's volume for it
// (stinger: the music's own level, for a phrase written to sound with a spoken line: it does not give way to it)
// (lone, loneVoice: what is still heard when the whole world is hushed round it: hushWorld())
export const BUS_LEVELS = Object.freeze({ sfx: 1, ui: 0.5, ambience: 0.55, music: 1, voice: 0.9, stinger: 1, lone: 1, loneVoice: 0.9 });
const IN_THE_WORLD = Object.freeze(['sfx', 'ambience', 'music', 'voice']);
// under a spoken line the music and the wind give way (to these shares of their level, for a line said right beside
// you; less for one further off), so every word is heard; they come back as it ends
export const VOICE_DUCK = Object.freeze({ music: 0.5, ambience: 0.65, attack: 0.08, release: 0.5 });
export const DEFAULT_LEVELS = Object.freeze({ muted: false, master: 0.8, effects: 1, voice: 1, ambience: 1, music: 0.55, musicMuted: false });

// What counts as the player touching the page, anywhere on it: the first of these resumes the sound if the browser
// held it back (it need not be on a button, or on the menu at all). A press and its release are both listened for:
// which of them a browser counts as the gesture differs (a mouse's press; a finger's lift).
export const UNLOCK_GESTURES = Object.freeze(['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown', 'keyup']);

export class SoundEngine {
  /**
   * listen: start with the page (false: a context is handed in later, useContext: offline renders, tests).
   * target, doc, Context: the window, its document and the AudioContext class (given in tests).
   */
  constructor({ listen = true, target = globalThis, doc = globalThis.document, Context = globalThis.AudioContext || globalThis.webkitAudioContext } = {}) {
    this.Context = Context;
    this.doc = doc;
    this.ctx = null;
    this.offline = false;
    this.held = false;
    this.levels = { ...DEFAULT_LEVELS };
    this.noise = null;
    this.buses = {};
    this.readyCallbacks = [];
    this.changeCallbacks = [];
    this.pending = [];
    if (!listen) return;
    const unlock = () => this.unlock();
    for (const type of UNLOCK_GESTURES) target.addEventListener?.(type, unlock, { capture: true, passive: true });
    // nothing plays in a hidden tab: the music and wind stop costing anything until you come back
    doc?.addEventListener?.('visibilitychange', () => {
      if (!this.ctx || this.offline) return;
      if (doc.hidden) this.ctx.suspend().catch(() => {});
      else if (!this.held) this.ctx.resume().catch(() => {});
    });
    // as early as the browser allows: asked for now, with the page. Where a browser lets a page sound unasked, the
    // music begins at once; where it holds sound back for a gesture, the context waits, and the first gesture
    // anywhere starts it (above). Nothing is done to get round what the browser has decided.
    this.unlock();
  }

  get muted() { return Boolean(this.levels.muted); }
  get musicOn() { return !this.levels.muted && !this.levels.musicMuted && this.levels.music > 0; }
  get running() { return Boolean(this.ctx) && (this.offline || this.ctx.state === 'running'); }
  get now() { return this.ctx?.currentTime ?? 0; }

  /** Runs fn once the context exists and plays (at once if it already does). */
  onReady(fn) {
    if (this.running) fn(this);
    else this.readyCallbacks.push(fn);
  }

  /**
   * Everything sounding stopped where it is, and later gone on with from there: a match paused. Nothing is cut off
   * or said twice, and nothing asked for meanwhile is saved up to sound when it goes on.
   */
  hold(held) {
    if (this.held === Boolean(held)) return;
    this.held = Boolean(held);
    if (!this.ctx || this.offline) return;
    if (this.held) this.ctx.suspend?.().catch?.(() => {});
    else this.unlock();
  }

  /** Called with the levels whenever they change (the music starts or stops with them). */
  onChange(fn) { this.changeCallbacks.push(fn); }

  /** The player's levels: { muted, master, effects, voice, ambience, music, musicMuted } (volumes 0..1). */
  setLevels(levels) {
    this.levels = { ...this.levels, ...levels };
    this.#applyLevels(0.08);
    for (const fn of this.changeCallbacks) fn(this.levels);
  }

  #applyLevels(glide = 0) {
    if (!this.master) return;
    const at = this.ctx.currentTime;
    const set = (param, value) => (glide ? param.setTargetAtTime(value, at, glide / 3) : param.setValueAtTime(value, at));
    const levels = this.levels;
    set(this.master.gain, levels.muted ? 0 : levels.master);
    set(this.buses.sfx.gain, BUS_LEVELS.sfx * levels.effects);
    set(this.buses.ui.gain, BUS_LEVELS.ui * levels.effects);
    set(this.buses.ambience.gain, BUS_LEVELS.ambience * levels.ambience);
    set(this.buses.voice.gain, BUS_LEVELS.voice * levels.voice);
    set(this.buses.music.gain, levels.musicMuted ? 0 : BUS_LEVELS.music * levels.music);
    set(this.buses.stinger.gain, levels.musicMuted ? 0 : BUS_LEVELS.stinger * levels.music);
    set(this.buses.lone.gain, BUS_LEVELS.lone * levels.effects);
    set(this.buses.loneVoice.gain, BUS_LEVELS.loneVoice * levels.voice);
  }

  /**
   * A spoken line is starting (`delay` s from now, lasting `seconds`): the music and the wind give way under it.
   * amount 0..1: how much (1 for a line said beside you). Overlapping lines hold the deeper duck to the last one's end.
   */
  duck(seconds, { amount = 1, delay = 0 } = {}) {
    if (!this.ctx || !this.ducks || !(seconds > 0) || !(amount > 0)) return;
    const now = this.ctx.currentTime;
    const start = now + Math.max(0, delay);
    const end = start + seconds;
    const holding = now < (this.duckUntil ?? -Infinity);
    this.duckAmount = holding ? Math.max(this.duckAmount ?? 0, amount) : amount;
    this.duckUntil = holding ? Math.max(this.duckUntil, end) : end;
    const depth = Math.min(1, this.duckAmount);
    for (const [name, node] of Object.entries(this.ducks)) {
      const level = 1 - (1 - VOICE_DUCK[name]) * depth;
      node.gain.cancelScheduledValues(now);
      node.gain.setTargetAtTime(level, start, VOICE_DUCK.attack / 3);
      node.gain.setTargetAtTime(1, this.duckUntil, VOICE_DUCK.release / 3);
    }
  }

  /** How much of the music is heard (0..1) while something is sung in place of it; 1: all of it again. */
  hushMusic(share = 1) {
    if (!this.musicHush || this.hushedTo === share) return;
    this.hushedTo = share;
    this.musicHush.gain.setTargetAtTime(share, this.ctx.currentTime, share < 1 ? 0.18 : 0.6);
  }

  /**
   * How much is heard (0..1) of everything there is in the world, its echoes with it: the blows, the wind, the music, what
   * anybody says. What is played on `lone` and `loneVoice` is heard all the same, in a hall with nobody else in it.
   * seconds: about how long it takes to get there.
   */
  hushWorld(share = 1, seconds = 0.1) {
    if (!this.world || this.worldAt === share) return;
    this.worldAt = share;
    const now = this.ctx.currentTime, gain = this.world.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(share, now, Math.max(0.005, seconds / 3));
  }

  // the hall as it is for whatever is heard alone: made the first time there is such a thing
  #loneHall() {
    if (!this.lonely) {
      this.lonely = this.ctx.createConvolver(); this.lonely.buffer = this.hall.buffer;
      const back = this.ctx.createGain(); back.gain.value = 0.5; this.lonely.connect(back); back.connect(this.master);
    }
    return this.lonely;
  }

  /** Render into a given context instead of the speakers (an OfflineAudioContext, for checking the mix). */
  useContext(ctx) {
    this.ctx = ctx;
    this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    this.#buildChain();
    this.#flushReady();
    return this;
  }

  unlock() {
    if (!this.ctx) {
      const Context = this.Context;
      if (!Context) return null;
      try {
        this.ctx = new Context({ latencyHint: 'interactive' });
      } catch {
        return null;
      }
      // (whenever it starts running, by whatever leave: what was waiting for it begins, once)
      this.ctx.addEventListener?.('statechange', () => this.#flushReady());
      this.#buildChain();
    }
    if (this.ctx.state === 'running') {
      this.#flushReady();
    } else if (!this.doc?.hidden && !this.held) {
      // suspended (held back for a gesture), or interrupted (a phone took the sound away and gave it back)
      Promise.resolve(this.ctx.resume?.()).then(() => this.#flushReady()).catch(() => {});
    }
    return this.ctx;
  }

  #flushReady() {
    if (!this.running) return;
    const callbacks = this.readyCallbacks.splice(0);
    for (const fn of callbacks) fn(this);
    const pending = this.pending.splice(0);
    for (const fn of pending) fn();
  }

  #buildChain() {
    const ctx = this.ctx;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 10;
    this.compressor.ratio.value = 5;
    this.compressor.attack.value = 0.002;
    this.compressor.release.value = 0.18;
    this.compressor.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(this.compressor);
    this.world = ctx.createGain();
    this.world.connect(this.master);
    this.worldAt = 1;
    this.lonely = null;
    this.ducks = {};
    for (const [name, level] of Object.entries(BUS_LEVELS)) {
      const bus = ctx.createGain();
      bus.gain.value = level;
      const to = IN_THE_WORLD.includes(name) ? this.world : this.master;
      // (the music and the wind pass through a duck of their own, for the voice: duck())
      if (VOICE_DUCK[name] !== undefined) {
        const duck = ctx.createGain();
        // (and the music through one more, for a hymn that is sung in place of it: hushMusic())
        const hush = name === 'music' ? this.musicHush = ctx.createGain() : null;
        if (hush) bus.connect(duck).connect(hush).connect(to);
        else bus.connect(duck).connect(to);
        this.ducks[name] = duck;
      } else {
        bus.connect(to);
      }
      this.buses[name] = bus;
    }
    this.#applyLevels();

    // the courtyard: short, with early reflections off stone
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.#courtyardImpulse(1.6);
    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.55;
    this.reverb.connect(this.reverbReturn);
    this.reverbReturn.connect(this.world);

    // the hall: long and dark, for the music and the distant bell
    this.hall = ctx.createConvolver();
    this.hall.buffer = this.#hallImpulse(3.4);
    this.hallReturn = ctx.createGain();
    this.hallReturn.gain.value = 0.5;
    this.hall.connect(this.hallReturn);
    this.hallReturn.connect(this.world);

    // the voice echoes off the castle walls: repeats that darken as they fade
    this.echoes = {
      wall: this.#echo(0.2, 0.26, 2600),
      shout: this.#echo(0.32, 0.46, 2000),
    };

    // one second of white noise, reused by every noise layer
    const length = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  #echo(delaySec, feedback, lowpass) {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = delaySec;
    const fb = ctx.createGain();
    fb.gain.value = feedback;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = lowpass;
    const thin = ctx.createBiquadFilter();
    thin.type = 'highpass';
    thin.frequency.value = 240;
    const out = ctx.createGain();
    out.gain.value = 0.8;
    input.connect(delay);
    delay.connect(tone).connect(thin);
    thin.connect(fb).connect(delay);
    thin.connect(out);
    out.connect(this.buses.voice);
    out.connect(this.hall);
    return input;
  }

  // stereo noise with an exponential tail and a few early reflections off stone walls
  #courtyardImpulse(seconds) {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    const reflections = [0.011, 0.023, 0.037, 0.052, 0.071];
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const t = i / ctx.sampleRate;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / seconds, 2.4) * 0.5;
      }
      for (const [k, at] of reflections.entries()) {
        const index = Math.floor((at + channel * 0.003) * ctx.sampleRate);
        if (index < length) data[index] += (k % 2 ? -1 : 1) * 0.6 * Math.pow(0.7, k);
      }
    }
    return buffer;
  }

  // a long stone hall: a soft onset, then a tail that loses its highs as it dies (air and stone soak them up)
  #hallImpulse(seconds) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = ctx.createBuffer(2, length, rate);
    const predelay = Math.floor(0.022 * rate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      let low = 0;
      for (let i = predelay; i < length; i += 1) {
        const t = (i - predelay) / rate;
        const cutoff = 7000 * Math.exp(-t * 1.1) + 900;
        const a = Math.exp((-2 * Math.PI * cutoff) / rate);
        low = (1 - a) * (Math.random() * 2 - 1) + a * low;
        const onset = Math.min(1, t / 0.06);
        data[i] = low * onset * Math.exp((-6.9 * t) / seconds) * 0.9;
      }
    }
    return buffer;
  }

  #route(bus, pan) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const target = this.buses[bus] ?? this.buses.sfx;
    if (panner) {
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      out.connect(panner);
      panner.connect(target);
    } else {
      out.connect(target);
    }
    return { out, panner };
  }

  #send(out, node, amount) {
    if (!(amount > 0) || !node) return;
    const send = this.ctx.createGain();
    send.gain.value = amount;
    out.connect(send);
    send.connect(node);
  }

  #release(nodes, endTime) {
    if (this.offline) return;
    setTimeout(() => { for (const node of nodes) { try { node?.disconnect(); } catch { /* already gone */ } } }, (endTime - this.ctx.currentTime + 0.3) * 1000);
  }

  /**
   * Play a recipe. pan: -1..1; gain: 0..1 (distance falloff); delay: seconds from now; bus: which mix it belongs to.
   */
  play(recipe, { pan = 0, gain = 1, delay = 0, bus = 'sfx', at = null } = {}) {
    const ctx = this.ctx;
    if (!ctx || this.levels.muted || !recipe || this.held) return;
    if (!this.running) {
      // the first click wakes the context: its own clank plays as soon as it can
      if (ctx.state === 'suspended' && bus === 'ui' && this.pending.length < 4) this.pending.push(() => this.play(recipe, { pan, gain, bus }));
      return;
    }
    const start = at ?? ctx.currentTime + Math.max(0, delay) + 0.005;
    const { out, panner } = this.#route(bus, pan);
    out.gain.value = gain;
    if (recipe.panPath && panner) {
      for (const [time, offset] of recipe.panPath) {
        panner.pan.linearRampToValueAtTime(pan + offset * (1 - Math.abs(pan)), start + time);
      }
    }
    this.#send(out, this.reverb, recipe.reverb);
    if (recipe.hall > 0) this.#send(out, bus.startsWith('lone') ? this.#loneHall() : this.hall, recipe.hall);
    let end = start;
    const sources = [], nodes = [];
    for (const layer of recipe.layers) end = Math.max(end, this.#layer(layer, out, start + (layer.at ?? 0), sources, nodes));
    this.#release([out, panner, ...nodes], end);
    let stopped = false;
    return {
      stop: (fade = .06) => {
        if (stopped) return;stopped = true;
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);out.gain.setValueAtTime(out.gain.value, now);
        out.gain.linearRampToValueAtTime(.0001, now + fade);
        for (const source of sources) { try { source.stop(now + fade + .01); } catch {} }
      },
    };
  }

  /**
   * Play a decoded buffer (music notes, voice lines). Returns a handle with stop(fadeSeconds).
   * rate: playback rate (pitch); reverb/hall: send levels; echo: 'wall' | 'shout' and echoLevel; shape: what it plays
   * through on its way out (ctx => { input, output, nodes }: another knight's timbre, voiceTimbre.mjs).
   */
  playBuffer(buffer, {
    bus = 'sfx', pan = 0, gain = 1, rate = 1, at = null, delay = 0, offset = 0, reverb = 0, hall = 0, echo = null, echoLevel = 0.5,
    attack = 0, duration = null, release = 0.05, shape = null, loop = false,
  } = {}) {
    const ctx = this.ctx;
    if (!ctx || !buffer || this.levels.muted || !this.running) return null;
    const start = at ?? ctx.currentTime + Math.max(0, delay) + 0.005;
    const { out, panner } = this.#route(bus, pan);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = rate;
    const amp = ctx.createGain();
    if (attack > 0) {
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(gain, start + attack);
    } else {
      amp.gain.value = gain;
    }
    // (a shape works on the sound as it was recorded, before its level here: the same whatever that level is)
    const shaped = shape ? shape(ctx) : null;
    if (shaped) {
      source.connect(shaped.input);
      shaped.output.connect(amp).connect(out);
    } else {
      source.connect(amp).connect(out);
    }
    this.#send(out, this.reverb, reverb);
    if (hall > 0) this.#send(out, bus.startsWith('lone') ? this.#loneHall() : this.hall, hall);
    if (echo && this.echoes[echo]) this.#send(out, this.echoes[echo], echoLevel);
    const startOffset = offset > 0 ? Math.min(Math.max(0, buffer.duration - 0.05), offset) : 0;
    const natural = Math.max(0, buffer.duration - startOffset) / rate;
    const length = duration === null ? natural : Math.min(duration, natural);
    if (duration !== null && duration < natural) {
      amp.gain.setValueAtTime(gain, start + Math.max(attack, length - release));
      amp.gain.linearRampToValueAtTime(0.0001, start + length);
    }
    if (startOffset > 0) source.start(start, startOffset);
    else source.start(start);
    if (!loop) {
      source.stop(start + length + 0.02);
      this.#release([source, out, panner, amp, ...(shaped?.nodes ?? [])], start + length);
    }
    let stopped = false;
    return {
      source,
      /** Move it while it plays (a speaker walking as he talks): its level and its side, eased over a moment. */
      place: ({ gain: level = null, pan: side = null, rate: nextRate = null } = {}) => {
        if (stopped) return;
        const now = ctx.currentTime;
        if (Number.isFinite(nextRate)) source.playbackRate.setTargetAtTime(Math.max(.1,nextRate),now,.06);
        if (Number.isFinite(level)) amp.gain.setTargetAtTime(Math.max(0, level), Math.max(now, start), 0.06);
        if (Number.isFinite(side) && panner) panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, side)), Math.max(now, start), 0.06);
      },
      /** A loop only: it ends by itself this many seconds from now, unless told again (nothing left to stop it plays on). */
      keep: (seconds) => {
        if (stopped || !loop) return;
        const until = Math.max(ctx.currentTime, start) + seconds;
        try { source.stop(until); } catch { return; }
        source.onended = () => this.#release([source, out, panner, amp, ...(shaped?.nodes ?? [])], until);
      },
      /** Fade it out over `fade` seconds, from now or from `when` (the audio clock: a crossfade set ahead). */
      stop: (fade = 0.08, when = null) => {
        if (stopped) return;
        stopped = true;
        const now = Math.max(ctx.currentTime, Number.isFinite(when) ? when : 0);
        amp.gain.cancelScheduledValues(now);
        amp.gain.setValueAtTime(amp.gain.value, now);
        amp.gain.linearRampToValueAtTime(0.0001, now + fade);
        try { source.stop(now + fade + 0.02); } catch { /* not started or already stopped */ }
        if (loop) this.#release([source,out,panner,amp,...(shaped?.nodes??[])],now+fade);
      },
    };
  }

  /** Make a mono or stereo AudioBuffer from Float32Arrays (synthesized notes). */
  buffer(channels, sampleRate = this.ctx.sampleRate) {
    const list = Array.isArray(channels) ? channels : [channels];
    const buffer = this.ctx.createBuffer(list.length, list[0].length, sampleRate);
    list.forEach((data, index) => buffer.copyToChannel(data, index));
    return buffer;
  }

  #envelope(param, start, attack, decay, peak, hold = 0) {
    // Most effects are percussive (hold=0, unchanged). Running wind and
    // bubbling magma need a genuine audible body between their onset and
    // their release; without a hold, an exponential fall is almost silent
    // after the first fraction of its nominal duration.
    const sustain = Math.max(0, Math.min(2, Number(hold) || 0));
    param.setValueAtTime(0.0001, start);
    param.linearRampToValueAtTime(peak, start + attack);
    if (sustain) param.setValueAtTime(peak, start + attack + sustain);
    param.exponentialRampToValueAtTime(0.0001, start + attack + sustain + decay);
    return start + attack + sustain + decay;
  }

  #layer(layer, out, start, sources = [], nodes = []) {
    const ctx = this.ctx;
    if (layer.type === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.playbackRate.value = 0.9 + Math.random() * 0.2;
      source.loop = layer.attack + (layer.hold ?? 0) + layer.decay > 0.45;
      const filter = ctx.createBiquadFilter();
      filter.type = layer.filter;
      filter.frequency.setValueAtTime(layer.freq, start);
      if (layer.sweepTo) filter.frequency.exponentialRampToValueAtTime(layer.sweepTo, start + layer.attack + (layer.hold ?? 0) + layer.decay);
      filter.Q.value = layer.q ?? 0.7;
      const amp = ctx.createGain();
      const end = this.#envelope(amp.gain, start, layer.attack, layer.decay, layer.gain, layer.hold ?? 0);
      source.connect(filter).connect(amp).connect(out);
      sources.push(source);nodes.push(source,filter,amp);
      source.start(start, Math.random() * 0.5);
      source.stop(end + 0.02);
      return end;
    }
    if (layer.type === 'tone') {
      const osc = ctx.createOscillator();
      osc.type = layer.wave ?? 'sine';
      osc.frequency.setValueAtTime(layer.freq, start);
      if (layer.slideTo) osc.frequency.exponentialRampToValueAtTime(layer.slideTo, start + layer.attack + (layer.hold ?? 0) + layer.decay);
      const amp = ctx.createGain();
      const end = this.#envelope(amp.gain, start, layer.attack, layer.decay, layer.gain, layer.hold ?? 0);
      osc.connect(amp).connect(out);
      sources.push(osc);nodes.push(osc,amp);
      osc.start(start);
      osc.stop(end + 0.02);
      return end;
    }
    if (layer.type === 'ring') {
      let end = start;
      for (const partial of layer.partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = partial.freq;
        const amp = ctx.createGain();
        const stop = this.#envelope(amp.gain, start, partial.attack ?? 0.002, partial.decay, partial.gain);
        osc.connect(amp).connect(out);
        sources.push(osc);nodes.push(osc,amp);
        osc.start(start);
        osc.stop(stop + 0.02);
        end = Math.max(end, stop);
      }
      return end;
    }
    return start;
  }
}
