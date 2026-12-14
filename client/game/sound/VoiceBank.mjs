import { AudibleHistory } from './audibleHistory.mjs';
// The Spellblade's voice. Takes are recorded by a person and shaped offline (tools/audio/knight_voice.py) into a
// hardened battlemage with a touch of his helm; here they are loaded and one is picked (never the same twice running).
// voiceRules.mjs decides when a line is spoken at all, and how far another knight's voice carries.

import { VOICE_HEARING, VOICE_LINES, VoiceDirector } from './voiceRules.mjs';
import { OTHER_KNIGHTS } from './voiceTimbre.mjs';
import { appUrl } from '../../appUrl.mjs';

const BASE = '/client/assets/voice/';
// in the Credits, the breath between the parts of a line said in parts
const PREVIEW_PART_GAP = 0.22;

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
    this.recorded = new Map(Object.entries(manifest?.lines ?? {}).map(([name, takes]) => [name, takes.length]));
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
    for (const [name, takes] of Object.entries(manifest.lines ?? {})) {
      for (const take of takes) {
        const buffer = await this.#decode(take.file);
        if (!buffer) continue;
        if (!this.takes.has(name)) this.takes.set(name, []);
        this.takes.get(name).push(buffer);
        if (!this.takeBeats.has(name)) this.takeBeats.set(name, []);
        this.takeBeats.get(name).push(Array.isArray(take.beats) ? take.beats : null);
      }
    }
    this.resolveReady();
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
  say(line, { speaker = 'me', pan = 0, gain = 1, rate = 1, chanceScale = 1, delay = 0, close = false, reverb = VOICE_HEARING.reverb, force = false, cry = false, earned = false, opening = false, part = null, source = null, chorus = null, gainScale = 1, rand = null, disruptedSpeaker = null, highPriority = false } = {}) {
    if (!this.has(line) || !this.engine.running || !(gain > 0)) return false;
    const takes = this.takes.get(line);
    // a line said in parts: its recordings are its parts, in order (the part asked for, the first if none is)
    const parts = VOICE_LINES[line]?.parts ?? 0;
    if (parts && !takes[part ?? 0]) return false;
    const index = parts ? part ?? 0 : this.#nextTake(`line:${line}`, takes.length);
    const take = takes[index];
    if (!force && !cry && !earned && !opening && VOICE_LINES[line]?.kind === 'sentence') chanceScale *= this.audibleHistory.scale(line,speaker,this.engine.now,source);
    const verdict = this.director.consider(line, speaker, this.engine.now, { chanceScale, force, cry, earned, opening, chorus, source, duration: delay + take.duration / Math.max(0.5, rate), rand, disruptedSpeaker, partIndex: index, highPriority });
    if (!verdict) return false;
    this.lastTake.set(`line:${line}`, index);
    // a line that matters more cuts the one it overrides (a short fade, not a click)
    for (const cut of verdict.stop) {
      const handle = this.playing.get(cut);
      const cutLine = handle?.line;
      const wasSentence = Boolean(cutLine && (VOICE_LINES[cutLine]?.kind === 'sentence' || VOICE_LINES[cutLine]?.subtitle));
      this.audibleHistory.cancel(handle?.audibleEntry,this.engine.now);
      handle?.stop?.(0.1);
      this.playing.delete(cut);
      // (what they were saying is over: its caption goes too)
      this.onCut?.(cut, { line: cutLine, wasSentence });
    }
    const rule = VOICE_LINES[line];
    // (a hair of variety each time, no more: every word stays the word it was)
    const played = rate * (0.99 + Math.random() * 0.02);
    const takeBeats = this.takeBeats.get(line)?.[index] ?? null;
    const offset = verdict.screamOnly ? (takeBeats?.[2] ?? 1.21) : 0;
    const playDuration = Math.max(0.1, take.duration - offset);
    const handle = this.engine.playBuffer(take, {
      bus: 'voice', pan: close ? 0 : pan, gain: gain * rule.gain * gainScale, rate: played, delay, offset,
      ...(offset > 0 ? { attack: 0.015 } : {}),
      reverb: close ? VOICE_HEARING.own : reverb,
      // (another knight: through his own helm, a little rougher than mine)
      ...(close || !this.timbre ? {} : { shape: (ctx) => this.timbre.build(ctx, speaker) }),
    });
    if (handle) {
      // (what it is and how loud it was made, to move it with him: place())
      handle.line = line;
      handle.ruleGain = rule.gain * gainScale;
      handle.close = close;
      handle.endsAt = this.engine.now + delay + playDuration / Math.max(0.5, played);
      this.playing.set(speaker, handle);
      if (rule.kind === 'sentence' && !this.engine.muted && (this.engine.levels?.master ?? 1) > 0 && (this.engine.levels?.voice ?? 1) > 0) handle.audibleEntry = this.audibleHistory.note(line,speaker,this.engine.now+delay,source);
    }
    const seconds = playDuration / Math.max(0.5, played);
    // a spoken line: the music and the wind give way under it (a grunt does not need them to)
    if (rule.kind === 'sentence') this.engine.duck?.(seconds, { amount: Math.min(1, gain / 0.8), delay });
    // (a line subtitled a beat at a time: where each beat falls, as it is played)
    const beats = verdict.screamOnly ? null : (takeBeats?.map((at) => at / Math.max(0.5, played)) ?? null);
    const textOverride = verdict.screamOnly ? 'HAAAAGH!' : null;
    this.onSpoken?.({ line, speaker, delay, seconds, close, ...(parts ? { part: index } : {}), ...(beats ? { beats } : {}), ...(textOverride ? { textOverride } : {}) });
    // (how long it runs, for whoever times something on its end: the next part, an answer; and where its beats fall,
    // for a subtitle of its own: the menu's)
    return { seconds, delay, ...(parts ? { part: index } : {}), ...(beats ? { beats } : {}), ...(verdict.screamOnly ? { screamOnly: true } : {}) };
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
