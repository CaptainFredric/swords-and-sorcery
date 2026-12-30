import { AudibleHistory } from './audibleHistory.mjs';
// The Spellblade's voice. Takes are recorded by a person and shaped offline (tools/audio/knight_voice.py) into a
// hardened battlemage with a touch of his helm; here they are loaded and one is picked (never the same twice running).
// voiceRules.mjs decides when a line is spoken at all, and how far another knight's voice carries.

import { VOICE_HEARING, VOICE_LINES, VoiceDirector } from './voiceRules.mjs';
import { OTHER_KNIGHTS } from './voiceTimbre.mjs';
import { recordedTakes } from './voiceLines.mjs';
import { LAST_EFFORT, alignPhase, bestEntry, strainCourse, voiceTrack } from './voiceSplice.mjs';
import { appUrl } from '../../appUrl.mjs';

const BASE = '/client/assets/voice/';
// in the Credits, the breath between the parts of a line said in parts
const PREVIEW_PART_GAP = 0.22;
// a part said round and round: how long it goes on after whoever keeps it up last did (it can never be left running: a
// match over, a page in the background), and how it is cut to go round: where it is first heard, and its ends eased
export const LOOP = Object.freeze({ leaseSec: 2, heard: 0.01, leadSec: 0.012, easeSec: 0.006 });

/**
 * One turn of a recording that goes round every `seconds`: from just before it is first heard (a decoder may put a
 * little silence in front of it), with its two ends eased so they meet without a click. { channels, sampleRate }.
 */
export function loopTurn(channels, sampleRate, seconds) {
  let first = channels[0].length;
  for (const data of channels) { const i = data.findIndex((v) => Math.abs(v) > LOOP.heard); if (i >= 0) first = Math.min(first, i); }
  const from = first < channels[0].length ? Math.max(0, first - Math.round(LOOP.leadSec * sampleRate)) : 0;
  const length = Math.round(seconds * sampleRate), ease = Math.round(LOOP.easeSec * sampleRate);
  return channels.map((data) => {
    const turn = new Float32Array(length);
    turn.set(data.subarray(from, from + length));
    for (let i = 0; i < ease; i += 1) { turn[i] *= i / ease; turn[length - 1 - i] *= i / ease; }
    return turn;
  });
}

// how many lines are fetched and decoded at a time
const LINES_AT_ONCE = 8;

export class VoiceBank {
  constructor(engine, { base = BASE, director = new VoiceDirector(), timbre = OTHER_KNIGHTS } = {}) {
    this.engine = engine;
    // how each other knight's voice is made his own (mine is heard as recorded)
    this.timbre = timbre;
    this.base = base;
    this.director = director;
    this.takes = new Map();
    // where each take's beats fall (a line subtitled a beat at a time: seconds into the take), alongside its takes
    this.takeBeats = new Map();
    // the parts that go round, cut to (one turn each, made as first wanted)
    this.turns = new Map();
    this.lastTake = new Map();
    // what each knight is saying now (the handle to stop it, if a line that matters more cuts it)
    this.playing = new Map();
    this.audibleHistory = new AudibleHistory();
    // which lines have a recording, and how many takes (from the takes' manifest; null until it is known)
    this.recorded = null;
    this.archiveAddedOn = new Map();
    // settles once the manifest is in (what is recorded is known), and once every take has been loaded (or there
    // were none to load)
    this.listed = new Promise((resolve) => { this.resolveListed = resolve; });
    this.ready = new Promise((resolve) => { this.resolveReady = resolve; });
    // what is recorded is asked for at once (the Credits show it whether or not any sound has started); the takes
    // themselves are decoded once the sound has
    const manifest = this.#list();
    engine.onReady(() => this.#load(manifest));
  }

  async #list() {
    let manifest = null;
    try {
      if (typeof fetch === 'function') manifest = await (await fetch(appUrl(`${this.base}manifest.json`), { cache: 'no-cache' })).json();
    } catch { /* no voice recorded yet: the knight fights in silence */ }
    // (a line cut from another's recording is recorded once that one is)
    this.recorded = recordedTakes(manifest?.lines ?? {});
    this.archiveAddedOn = new Map(Object.entries(manifest?.addedOn ?? {}));
    this.resolveListed();
    return manifest;
  }

  async #load(listing) {
    const manifest = await listing;
    if (!manifest) {
      this.resolveReady();
      return;
    }
    // several lines at once: one after another, a few hundred round trips left the last of them unsayable for the first
    // half minute and more. A line is there once all its takes are, in the order they are listed (its parts, for some)
    const waiting = Object.entries(manifest.lines ?? {});
    const fetchLines = async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [name, takes] = next;
        const buffers = [];
        for (const take of takes) buffers.push(await this.#decode(take.file));
        const kept = takes.map((take, i) => ({ take, buffer: buffers[i] })).filter(({ buffer }) => buffer);
        if (!kept.length) continue;
        this.takes.set(name, kept.map(({ buffer }) => buffer));
        this.takeBeats.set(name, kept.map(({ take }) => (Array.isArray(take.beats) ? take.beats : null)));
      }
    };
    await Promise.all(Array.from({ length: LINES_AT_ONCE }, fetchLines));
    // (the takes a last stand may turn between, read now rather than at the fall)
    for (const line of [LAST_EFFORT.from, LAST_EFFORT.into]) for (const take of this.takes.get(line) ?? []) this.#track(take);
    this.resolveReady();
  }

  // a take read for matching one moment of it to another's (voiceSplice.mjs), once
  #track(take) {
    if (!take?.getChannelData) return null;
    this.tracks ??= new WeakMap();
    if (!this.tracks.has(take)) this.tracks.set(take, voiceTrack(take.getChannelData(0), take.sampleRate));
    return this.tracks.get(take);
  }

  async #decode(file) {
    // AAC first (small); the WAV is there for a browser that cannot decode it
    for (const extension of ['m4a', 'wav']) {
      try {
        const response = await fetch(appUrl(`${this.base}${file}.${extension}`));
        if (!response.ok) continue;
        return await this.engine.ctx.decodeAudioData(await response.arrayBuffer());
      } catch { /* try the next */ }
    }
    return null;
  }

  has(line) {
    return (this.takes.get(line)?.length ?? 0) > 0;
  }

  /**
   * Speak `line` for `speaker` if the rules allow it now. pan/gain/reverb place another Spellblade (voicePlacement in
   * voiceRules.mjs: nothing is said by one out of earshot); rate is their pitch. close: it is my own knight, heard as
   * he is (dry, full level). Returns whether anything was said.
   */
  say(line, { speaker = 'me', pan = 0, gain = 1, rate = 1, chanceScale = 1, delay = 0, close = false, reverb = VOICE_HEARING.reverb, force = false, cry = false, earned = false, opening = false, part = null, source = null, chorus = null, gainScale = 1, rand = null, disruptedSpeaker = null, highPriority = false, span = null, lone = false } = {}) {
    if (!this.has(line) || !this.engine.running || !(gain > 0)) return false;
    const takes = this.takes.get(line);
    // a line said in parts: its recordings are its parts, in order (the part asked for, the first if none is)
    const parts = VOICE_LINES[line]?.parts ?? 0;
    if (parts && !takes[part ?? 0]) return false;
    const index = parts ? part ?? 0 : this.#nextTake(`line:${line}`, takes.length);
    // (a part that goes round: one turn of it, played until it is no longer kept up (sustain) or is cut)
    const turnSec = VOICE_LINES[line]?.loops?.[index] ?? null;
    const take = turnSec ? this.#turn(line, index, turnSec) : takes[index];
    if (!force && !cry && !earned && !opening && VOICE_LINES[line]?.kind === 'sentence') chanceScale *= this.audibleHistory.scale(line,speaker,this.engine.now,source);
    // (span: a stretch of the take, not the whole of it: the head of the drawn-out effort)
    const spanSec = span ? Math.max(0.05, Math.min(take.duration, span[1]) - span[0]) : null;
    const verdict = this.director.consider(line, speaker, this.engine.now, { chanceScale, force, cry, earned, opening, chorus, source, duration: delay + (turnSec ? LOOP.leaseSec : (spanSec ?? take.duration) / Math.max(0.5, rate)), rand, disruptedSpeaker, partIndex: index, highPriority });
    if (!verdict) return false;
    this.lastTake.set(`line:${line}`, index);
    // a line that matters more cuts the one it overrides (a short fade, not a click)
    this.#cutFor(verdict, speaker, line, earned);
    const rule = VOICE_LINES[line];
    // (a hair of variety each time, no more: every word stays the word it was)
    const played = rate * (0.99 + Math.random() * 0.02);
    const takeBeats = this.takeBeats.get(line)?.[index] ?? null;
    const offset = verdict.screamOnly ? (takeBeats?.[2] ?? 1.21) : span ? span[0] : 0;
    const playDuration = spanSec ?? Math.max(0.1, take.duration - offset);
    const mix = {
      // (lone: heard where nothing else is, in a hall with nobody in it)
      bus: lone ? 'loneVoice' : 'voice', ...(lone ? { hall: 0.32 } : {}), pan: close ? 0 : pan, gain: gain * rule.gain * gainScale,
      reverb: lone ? 0 : close ? VOICE_HEARING.own : reverb,
      // (another knight: through his own helm, a little rougher than mine)
      ...(close || !this.timbre ? {} : { shape: (ctx) => this.timbre.build(ctx, speaker) }),
    };
    const handle = this.engine.playBuffer(take, {
      ...mix, rate: played, delay, offset,
      ...(offset > 0 ? { attack: 0.015 } : {}),
      ...(spanSec ? { duration: spanSec / played, release: LAST_EFFORT.endEaseSec } : {}),
      ...(turnSec ? { loop: true } : {}),
    });
    if (handle) {
      // (what it is and how loud it was made, to move it with him: place(); and where in which take it began, for a
      // turn into another take from wherever it has got to: strain())
      handle.line = line;
      handle.ruleGain = rule.gain * gainScale;
      handle.close = close;
      handle.take = take;
      handle.mix = mix;
      handle.rate = played;
      handle.offset = offset;
      handle.startsAt = this.engine.now + delay + 0.005;
      handle.endsAt = this.engine.now + delay + playDuration / Math.max(0.5, played);
      if (turnSec) {
        handle.round = true;
        handle.loudness = Math.min(1, gain / 0.8);
        handle.endsAt = this.engine.now + delay + LOOP.leaseSec;
        handle.keep?.(LOOP.leaseSec);
      }
      this.playing.set(speaker, handle);
      if (rule.kind === 'sentence' && !this.engine.muted && (this.engine.levels?.master ?? 1) > 0 && (this.engine.levels?.voice ?? 1) > 0) handle.audibleEntry = this.audibleHistory.note(line,speaker,this.engine.now+delay,source);
    }
    const seconds = playDuration / Math.max(0.5, played);
    // a spoken line: the music and the wind give way under it (a grunt does not need them to)
    if (rule.kind === 'sentence') this.engine.duck?.(turnSec ? LOOP.leaseSec : seconds, { amount: Math.min(1, gain / 0.8), delay });
    // (a line subtitled a beat at a time: where each beat falls, as it is played)
    const beats = verdict.screamOnly ? null : (takeBeats?.map((at) => at / Math.max(0.5, played)) ?? null);
    const textOverride = verdict.screamOnly ? 'HAAAAGH!' : null;
    this.onSpoken?.({ line, speaker, delay, seconds, close, ...(parts ? { part: index } : {}), ...(beats ? { beats } : {}), ...(textOverride ? { textOverride } : {}) });
    // (how long it runs, for whoever times something on its end: the next part, an answer; and where its beats fall,
    // for a subtitle of its own: the menu's)
    return { seconds, delay, ...(turnSec ? { loop: true } : {}), ...(parts ? { part: index } : {}), ...(beats ? { beats } : {}), ...(verdict.screamOnly ? { screamOnly: true } : {}) };
  }

  // a line that matters more cuts the ones it overrides (a short fade, not a click), and their captions go with them
  #cutFor(verdict, speaker, line, earned = false, { keep = null } = {}) {
    for (const cut of verdict.stop) {
      const handle = this.playing.get(cut);
      const cutLine = handle?.line;
      // (the next part of his own line following on is no interruption)
      const wasSentence = !(earned && cut === speaker && cutLine === line) && Boolean(cutLine && (VOICE_LINES[cutLine]?.kind === 'sentence' || VOICE_LINES[cutLine]?.subtitle));
      this.audibleHistory.cancel(handle?.audibleEntry,this.engine.now);
      // (one turned into what follows it is crossfaded out by whoever turns it, not cut here)
      if (handle !== keep) handle?.stop?.(0.1);
      this.playing.delete(cut);
      // (what they were saying is over: its caption goes too)
      this.onCut?.(cut, { line: cutLine, wasSentence });
    }
  }

  /**
   * His last stand cut short: the HIYAAAH `speaker` is in the middle of (or has only just finished) goes on, from
   * wherever it has got to, as the drawn-out effort, entered where that take best matches it (voiceSplice.mjs: pitch
   * and loudness, then lined up to the period) and crossfaded into: the strain, then the breath running out. Nothing
   * is said if he was saying anything else. Returns { seconds, enter } or null.
   */
  strain(speaker, rule = LAST_EFFORT) {
    const was = this.playing.get(speaker);
    const into = this.takes.get(rule.into)?.[0];
    if (!was?.take || was.line !== rule.from || was.round || !into || !this.engine.running) return null;
    const now = this.engine.now, at = now + rule.leadSec;
    if (at > was.endsAt + rule.afterSec) return null;
    const fromTrack = this.#track(was.take), intoTrack = this.#track(into);
    if (!fromTrack || !intoTrack) return null;
    // where the HIYAAAH will be when the turn begins (seconds into its take), and whether it is still sounding there
    const position = was.offset + Math.max(0, at - was.startsAt) * was.rate;
    const sounding = at < was.endsAt - rule.crossfadeSec;
    const entry = bestEntry(fromTrack, sounding ? position : Infinity, intoTrack, rule);
    let enter = entry.sec;
    if (sounding && was.take.getChannelData && into.getChannelData && was.take.sampleRate === into.sampleRate) {
      // (within a period of the voice there: in step with the wave being left, not against it)
      const sr = into.sampleRate, hz = intoTrack.hz[Math.round((enter - intoTrack.windowSec / 2) / intoTrack.hopSec)] || 200;
      const lag = alignPhase(was.take.getChannelData(0), Math.round(position * sr), into.getChannelData(0), Math.round(enter * sr), Math.round(rule.crossfadeSec * sr), Math.round(sr / hz));
      enter = Math.max(0, enter + lag / sr);
    }
    const course = strainCourse(enter, rule);
    const rate = was.rate;
    const lengths = course.map(([a, b]) => (b - a) / rate);
    const seconds = lengths.reduce((sum, length) => sum + length, 0) - rule.joinSec * (course.length - 1);
    const verdict = this.director.consider(rule.into, speaker, now, { force: true, highPriority: true, duration: rule.leadSec + seconds });
    if (!verdict) return null;
    this.#cutFor(verdict, speaker, rule.into, false, { keep: was });
    // the HIYAAAH fades as the effort comes up over it (or, ended, the effort comes up on its own)
    if (sounding) was.stop?.(rule.crossfadeSec, at);
    // (as loud as he was heard, at the effort's own level rather than the HIYAAAH's)
    const relevel = (VOICE_LINES[rule.into]?.gain ?? 1) / Math.max(1e-6, VOICE_LINES[rule.from]?.gain ?? 1);
    let start = at;
    const pieces = course.map(([from], i) => {
      const piece = this.engine.playBuffer(into, {
        ...was.mix, gain: was.mix.gain * relevel, rate, at: start, offset: from,
        attack: i ? rule.joinSec : sounding ? rule.crossfadeSec : rule.attackSec,
        duration: lengths[i], release: i < course.length - 1 ? rule.joinSec : rule.endEaseSec,
      });
      start += lengths[i] - rule.joinSec;
      return piece;
    }).filter(Boolean);
    if (!pieces.length) return null;
    const handle = {
      line: rule.into, close: was.close, ruleGain: (was.ruleGain ?? 1) * relevel,
      take: into, startsAt: at, endsAt: at + seconds,
      place: (where) => { for (const piece of pieces) piece.place?.(where); },
      stop: (fade) => { for (const piece of pieces) piece.stop?.(fade); },
    };
    this.playing.set(speaker, handle);
    this.onSpoken?.({ line: rule.into, speaker, delay: rule.leadSec, seconds, close: was.close });
    return { seconds, enter, matched: entry.matched, sounding };
  }

  /**
   * Keep up a part that goes round, for a little longer: asked every frame, by whatever it is said about. False once he
   * is no longer saying it (cut off by a line that matters more, or never begun).
   */
  sustain(speaker, line) {
    const handle = this.playing.get(speaker), now = this.engine.now;
    if (!handle?.round || handle.line !== line || now > handle.endsAt) return false;
    const until = now + LOOP.leaseSec;
    if (!this.director.sustain(speaker, line, now, until)) return false;
    // (told again a few times a second: a game that stutters does not break him off)
    if (handle.endsAt - now > LOOP.leaseSec * 0.85) return true;
    handle.endsAt = until;
    handle.keep?.(LOOP.leaseSec);
    this.engine.duck?.(LOOP.leaseSec, { amount: handle.loudness });
    this.onSustained?.({ line, speaker, seconds: LOOP.leaseSec });
    return true;
  }

  // one turn of a part that goes round, as a buffer of its own
  #turn(line, index, seconds) {
    const key = `${line}:${index}`, take = this.takes.get(line)[index];
    if (!take.getChannelData || !this.engine.buffer) return take;
    if (!this.turns.has(key)) {
      const channels = Array.from({ length: take.numberOfChannels }, (_, i) => take.getChannelData(i));
      this.turns.set(key, this.engine.buffer(loopTurn(channels, take.sampleRate, seconds), take.sampleRate));
    }
    return this.turns.get(key);
  }

  /** How long one recording of a line in parts runs (seconds), or null while it is not loaded. */
  partSeconds(line, part) { return this.takes.get(line)?.[part]?.duration ?? null; }

  /** `speaker` begins a speech nothing interrupts (VoiceDirector.protect); release() as it ends. */
  protect(speaker, line) { return this.director.protect(speaker, line, this.engine.now); }

  release(speaker) { this.director.release(speaker); }

  /**
   * One recording of such a speech, from `offset` seconds into it, placed where its speaker stands (a gain of 0 for one
   * out of earshot, who may yet come into it). It is kept apart from what the knights are `playing`: nothing here cuts
   * it, and whoever asked for it moves it and stops it. Returns its handle, or null when nothing can be played now.
   */
  recite(line, speaker, { part = 0, offset = 0, pan = 0, gain = 1, rate = 1, reverb = VOICE_HEARING.own, close = false } = {}) {
    const take = this.takes.get(line)?.[part];
    if (!take || !this.engine.running) return null;
    const level = VOICE_LINES[line]?.gain ?? 1;
    const handle = this.engine.playBuffer(take, {
      bus: 'voice', pan: close ? 0 : pan, gain: Math.max(0, gain) * level, offset, rate,
      ...(offset > 0 ? { attack: 0.06 } : {}),
      reverb: close ? VOICE_HEARING.own : reverb,
      ...(close || !this.timbre ? {} : { shape: (ctx) => this.timbre.build(ctx, speaker) }),
    });
    if (!handle) return null;
    // (the music gives way a little, and only as far as he is heard)
    this.engine.duck?.(Math.max(0, take.duration - offset), { amount: Math.min(0.6, gain * 0.75) });
    return { ...handle, place: ({ pan: side, gain: loud }) => handle.place?.({ pan: side, gain: loud * level }) };
  }

  resetAudibleHistory() { this.audibleHistory = new AudibleHistory(); }

  varied(candidates, sourceFor) {
    const protectedLine=say=>say.force||say.cry||say.earned||say.opening;
    const buckets=new Map();
    for(const [index,say] of candidates.entries()) {
      if(protectedLine(say))continue;
      const key=VOICE_LINES[say.line]?.priority??0;
      const list=buckets.get(key)??[];
      list.push({say,index,scale:this.audibleHistory.scale(say.line,say.speaker,this.engine.now,sourceFor(say.speaker))});buckets.set(key,list);
    }
    for(const list of buckets.values()) list.sort((a,b)=>b.scale-a.scale||a.index-b.index);
    return candidates.map(say=>protectedLine(say)?say:buckets.get(VOICE_LINES[say.line]?.priority??0).shift().say);
  }

  sayChorus(event, speakers) {
    if (event.line !== 'defeat' || !this.has('defeat') || !this.engine.running || speakers.length < 1) return false;
    // The authority group can contain distant speakers: authorize the complete semantic group,
    // then play only those this listener can actually hear.
    if (!this.director.beginChorus(event.id,event.speakers.map(s=>s.playerId),this.engine.now)) return false;
    let said=false;
    for (const {playerId,delay,position,death, ...options} of speakers) said=Boolean(this.say('defeat',{...options,speaker:playerId,delay,source:position,chorus:event.id,gainScale:1/speakers.length}))||said;
    return said;
  }

  /**
   * Play a take of `line` to hear it (the credits' voice library): as my own knight is heard (dry, at the voice's
   * level), outside every rule of when he speaks; a preview still playing is cut. Returns whether anything played.
   */
  preview(line, take = 0) {
    const takes = this.takes.get(line);
    if (!takes?.length || !this.engine.running) return false;
    this.stopPreview();
    const options = { bus: 'voice', gain: VOICE_LINES[line]?.gain ?? 1, reverb: VOICE_HEARING.own };
    // a line said in parts is heard whole: its parts one after another, a breath between them
    if (VOICE_LINES[line]?.parts) {
      let at = 0;
      this.previewing = takes.map((part) => {
        const handle = this.engine.playBuffer(part, { ...options, delay: at });
        at += part.duration + PREVIEW_PART_GAP;
        return handle;
      }).filter(Boolean);
      return this.previewing.length > 0;
    }
    this.previewing = this.engine.playBuffer(takes[Math.max(0, Math.min(takes.length - 1, take))], options);
    return Boolean(this.previewing);
  }

  /** How long preview(line, take) plays for (seconds), its parts and the breaths between them together. */
  previewSeconds(line, take = 0) {
    const takes = this.takes.get(line);
    if (!takes?.length) return 0;
    if (VOICE_LINES[line]?.parts) return takes.reduce((sum, part) => sum + part.duration + PREVIEW_PART_GAP, -PREVIEW_PART_GAP);
    return takes[Math.max(0, Math.min(takes.length - 1, take))].duration;
  }

  /** What another knight is saying now, to move with him ({ line } or null): my own is never moved. */
  speakingLine(speaker) {
    const handle = this.playing.get(speaker);
    return handle && !handle.close && !(this.engine.now > handle.endsAt) ? handle.line ?? null : null;
  }

  /** Move another knight's line with him as he speaks: where he is heard from now (voicePlacement's pan and gain). */
  place(speaker, { pan, gain }) {
    const handle = this.playing.get(speaker);
    if (!handle || handle.close) return;
    handle.place?.({ pan, gain: gain * (handle.ruleGain ?? 1) });
  }

  /**
   * Cut short whatever `speaker` is saying (a short fade): his case for not falling, as he rises again. done: he broke
   * off of his own accord, what he was talking about being over (nobody interrupted him: he has no complaint to make).
   */
  cut(speaker, fade = 0.06, { done = false } = {}) {
    const handle = this.playing.get(speaker);
    const cutLine = handle?.line;
    const wasSentence = !done && Boolean(cutLine && VOICE_LINES[cutLine]?.kind === 'sentence');
    this.audibleHistory.cancel(handle?.audibleEntry,this.engine.now);
    handle?.stop?.(fade);
    this.playing.delete(speaker);
    this.director.speaking?.delete?.(speaker);
    // (and nobody else waits for the rest of a sentence that is no longer being said)
    if (this.director.sentence?.speaker === speaker) this.director.sentence = null;
    this.onCut?.(speaker, { line: cutLine, wasSentence });
  }

  stopPreview() {
    for (const handle of [].concat(this.previewing ?? [])) handle?.stop?.(0.08);
    this.previewing = null;
  }

  // the take to try next: any but the one said last (turned about, never the same twice running)
  #nextTake(key, count) {
    let index = Math.floor(Math.random() * count);
    if (count > 1 && index === this.lastTake.get(key)) index = (index + 1) % count;
    return index;
  }
}
