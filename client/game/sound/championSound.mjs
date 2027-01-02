// What the greater Spells & Chivalry sounds like: everything there is falls silent, and in the silence he says one thing;
// the blade goes by, and a great low bell is rung with a high "haaa" on the same stroke; and then, as the world comes back,
// the hymn, for as long as he is the champion (tools/audio/champion_hymn.py: bell, haa and counts; the tune, the rhythm and the voice it is led by are the user's own).
import { appUrl } from '../../appUrl.mjs';
import { PHRASE, CHAMPION, CHAMPION_EXTEND, CHAMPION_FIRSTS } from '../../../shared/src/champion.mjs';
import { chivalryStrikeRecipe } from './soundRecipes.mjs';

const about = (rand, by) => 1 + (rand() * 2 - 1) * by;

/**
 * It is begun: the bottom goes out of everything. One low note falling away to nothing, and the air with it, in half a
 * second; and then there is nothing at all to be heard (ChampionSilence) but him, until the blade comes by `CHAMPION.passSec`
 * in, with the air it pushes ahead of it.
 */
export function championDrawRecipe(rand = Math.random) {
  const by = CHAMPION.passSec;
  return { layers: [
    { type: 'tone', wave: 'sine', freq: 132 * about(rand, 0.01), slideTo: 27, attack: 0.012, decay: 0.62, gain: 0.85 },
    { type: 'tone', wave: 'triangle', freq: 198, slideTo: 41, attack: 0.02, decay: 0.34, gain: 0.2 },
    { type: 'noise', filter: 'lowpass', freq: 1500, sweepTo: 70, q: 0.6, attack: 0.01, decay: 0.42, gain: 0.5 },
    { type: 'noise', filter: 'bandpass', freq: 300, sweepTo: 760 * about(rand, 0.06), q: 0.8, attack: 0.3, decay: 0.1, gain: 0.42, at: by - 0.34 },
  ], hall: 0.1 };
}
// The weight of him: a great skin struck, and the floor of the hall under it, which goes on. size: 1 as he becomes him.
const thum = (rand, size = 1) => { const D = 146.83 * about(rand, 0.002); return [
  { type: 'noise', filter: 'highpass', freq: 2400, q: 0.6, attack: 0.0004, decay: 0.035, gain: 0.7 * size },
  { type: 'noise', filter: 'lowpass', freq: 1500, sweepTo: 160, q: 0.7, attack: 0.003, decay: 0.42 * size, gain: 0.95, at: 0.006 },
  { type: 'tone', wave: 'sine', freq: 104, slideTo: 36.7, attack: 0.002, decay: 0.3 + 0.4 * size, gain: 1, at: 0.006 },
  // (the note of it, for a speaker that has nothing so low: the skin's own, and the one above)
  { type: 'tone', wave: 'triangle', freq: 82, slideTo: 73.4, attack: 0.004, decay: 1.3 * size, gain: 0.5 * size, at: 0.01 },
  { type: 'tone', wave: 'sine', freq: 156, slideTo: 146.8, attack: 0.003, decay: 0.6 * size, gain: 0.3 * size, at: 0.008 },
  { type: 'ring', at: 0.012, partials: [{ freq: D, gain: 0.34, decay: 0.8 }, { freq: D * 2.005, gain: 0.2, decay: 0.6 }, { freq: D * 3.01, gain: 0.15, decay: 0.45 }, { freq: D * 5.42, gain: 0.1, decay: 0.5 }, { freq: D * 8.93, gain: 0.05, decay: 0.26 }].map((p) => ({ ...p, gain: p.gain * size })) },
]; };
/** ...and it has gone by: the weight of who he is now, under the bell (or in place of it, if that is not to be had). */
export function championPassRecipe(rand = Math.random) {
  return { layers: [...thum(rand),
    { type: 'noise', filter: 'bandpass', freq: 900, sweepTo: 340, q: 0.8, attack: 0.05, decay: 0.7, gain: 0.35, at: 0.05 },
    // (and the hall giving it back, once, from the far end)
    { type: 'noise', filter: 'lowpass', freq: 260, sweepTo: 90, q: 0.7, attack: 0.06, decay: 0.9, gain: 0.5, at: 0.2 },
  ], reverb: 0.12, hall: 0.24 };
}
/** The first of each thing he does (shared/src/champion.mjs CHAMPION_FIRSTS): his getting ready to. A Dash has none: it is gone. */
export function championActRecipe(rand = Math.random, { kind = 'attack' } = {}) {
  if (kind === 'dash') return { layers: thum(rand, 0.6), reverb: 0.14, hall: 0.12 };
  const at = CHAMPION_FIRSTS[kind].blow, turns = kind === 'technique' ? [0.09, 0.24] : [0];
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 1900 * about(rand, 0.06), sweepTo: 1200, q: 1.5, attack: 0.03, decay: 0.16, gain: 0.3 },
    ...(['guard','technique'].includes(kind) ? [1280,2565,3990].map((freq,i)=>({type:'tone',wave:'sine',freq,attack:.003,decay:.42-i*.09,gain:.23/(1+i)})) : []),
    ...(kind==='jump' ? [{type:'noise',filter:'bandpass',freq:200,sweepTo:2400,q:.65,attack:.22,decay:.36,gain:1.3,at:.14}] : []),
    ...turns.map((from) => ({ type: 'noise', filter: 'bandpass', freq: 480, sweepTo: 1500 * about(rand, 0.08), q: 0.9, attack: kind === 'technique' ? 0.09 : Math.max(0.05, at - 0.1), decay: 0.1, gain: 0.8, at: from })),
  ], reverb: 0.1 };
}
/** ...and what he lets go. */
export const championArcRecipe = (rand = Math.random, { kind = 'attack' } = {}) => {
  const size = kind === 'attack' ? 0.85 : 0.65, cut = chivalryStrikeRecipe(rand, { strike: kind === 'technique' ? 'spin' : 'slash', element: 'steel', champion: true, arc: true });
  return { ...cut, layers: [...thum(rand, size), ...cut.layers.map((layer) => (layer.gain ? { ...layer, gain: layer.gain * 0.7 } : layer))], hall: 0.2 };
};
// Fast draw of steel with a bright, slightly beating tail. Only the upward cut uses it.
export function regalShingRecipe() {
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 410, sweepTo: 6500, q: 1.35, attack: .059, decay: .093, gain: 1.14 },
    { type: 'noise', filter: 'highpass', freq: 4200, attack: .005, decay: .19, gain: .36, at: .043 },
    { type: 'tone', wave: 'sine', freq: 365, slideTo: 1370, attack: .042, decay: .064, gain: .16 },
    // Low body beneath the storm crack, doubled an octave up for phone speakers.
    { type: 'tone', wave: 'sine', freq: 114, slideTo: 42, attack: .004, decay: .68, gain: .60, at: .074 },
    { type: 'tone', wave: 'triangle', freq: 228, slideTo: 84, attack: .006, decay: .46, gain: .23, at: .074 },
    { type: 'ring', at: .055, partials: [
      { freq: 448, gain: .17, decay: .9 },
      { freq: 862, gain: .34, decay: 1.58 }, { freq: 866, gain: .17, decay: 1.32 },
      { freq: 1473, gain: .22, decay: 1.15 }, { freq: 2360, gain: .17, decay: .78 },
      { freq: 3715, gain: .12, decay: .52 }, { freq: 5250, gain: .07, decay: .29 },
    ] },
  ], hall: .33, reverb: .18 };
}

/** Heavy earth-shaking slam when Paragone Plunge hits the ground: deep sub-bass boom, cracked stone, rushing dust cloud. */
export function plungeSlamRecipe(rand = Math.random, { power = 1 } = {}) {
  const p = Math.max(0.8, Math.min(1.5, power));
  return { layers: [
    ...thum(rand, 1.15 * p),
    { type: 'tone', wave: 'sine', freq: 72 * about(rand, 0.03), slideTo: 24, attack: 0.004, decay: 0.75 * p, gain: 0.98 },
    { type: 'noise', filter: 'lowpass', freq: 1850, sweepTo: 110, q: 0.55, attack: 0.002, decay: 0.68 * p, gain: 0.95 },
    { type: 'noise', filter: 'bandpass', freq: 640 * about(rand, 0.08), sweepTo: 190, q: 1.1, attack: 0.001, decay: 0.34, gain: 0.72 * p, at: 0.01 },
    { type: 'noise', filter: 'highpass', freq: 1800, q: 0.6, attack: 0.002, decay: 0.16, gain: 0.45 * p },
    // trailing billow of dust and displaced air
    { type: 'noise', filter: 'bandpass', freq: 340, sweepTo: 150, q: 0.7, attack: 0.06, decay: 0.85, gain: 0.48, at: 0.08 },
  ], reverb: 0.18, hall: 0.32 };
}

/** Milder ground-slam pulse when Paragone bolts downward into the ground, scaled by impact velocity (`power` 0..1). */
export function boltSlamRecipe(rand = Math.random, { power = 0.5 } = {}) {
  const p = Math.max(0, Math.min(1, power));
  const lvl = 0.35 + 0.65 * p;
  return { layers: [
    ...thum(rand, 0.34 + 0.32 * p),
    { type: 'tone', wave: 'sine', freq: 92 * about(rand, 0.04), slideTo: 34, attack: 0.003, decay: 0.24 + 0.16 * p, gain: 0.55 * lvl },
    { type: 'noise', filter: 'lowpass', freq: 980, sweepTo: 160, q: 0.65, attack: 0.003, decay: 0.22 + 0.18 * p, gain: 0.42 * lvl },
    { type: 'noise', filter: 'bandpass', freq: 420 * about(rand, 0.08), sweepTo: 180, q: 0.8, attack: 0.02, decay: 0.28 + 0.16 * p, gain: 0.24 * lvl, at: 0.02 },
  ], reverb: 0.14, hall: 0.14 };
}

const FILES = Object.freeze({ buffer: '/client/assets/music/champion-hymn.m4a', risen: '/client/assets/music/champion-rise.m4a', bell: '/client/assets/music/champion-bell.m4a' });
export const HYMN = Object.freeze({ mine: 1.0, others: 0.9, rise: 0.95, bell: 1.0, under: 0.1, lets: 2.6, cut: 0.35 }); // (how loud; the rise beside it; how much of the music is left under it; seconds let go over as it ends (the hall goes on ringing), and if he falls)

// Source bars 32–39 carry the climb. The downbeat of bar 40 is the
// recorded resolution. Keep the whole release after that downbeat.
export function hymnScore(phrases) {
  const body = phrases - 2;
  return Array.from({ length: body + 1 }, (_, i) => {
    const ending = i === body;
    const source = ending ? 8 : i < 7 ? i : 5 + ((i - 5) % 3);
    return { at: i * PHRASE, offset: source * PHRASE, ending };
  });
}
const fade = Float32Array.from({length: 65}, (_, i) => Math.sin(i * Math.PI / 128));
const away = fade.slice().reverse();
const envelope = (start, length, enter, exit) => ctx => {
  const node = ctx.createGain(), span = CHAMPION_EXTEND.crossfade;
  if (enter) node.gain.setValueCurveAtTime(fade, start, span);
  if (exit) node.gain.setValueCurveAtTime(away, start + length, span);
  return { input: node, output: node, nodes: [node] };
};

/** The hymn, of whoever is the champion (one at a time: the newest; my own before anyone's). */
export class ChampionHymn {
  constructor(engine) { this.engine = engine; this.buffer = null; this.risen = null; this.bell = null; this.asked = null; this.now = null; }
  /** Read it ahead of time: somebody here may become the champion. */
  ready() {
    const wanted = Object.keys(FILES).filter((each) => !this[each]); if (!wanted.length || this.asked || !this.engine?.ctx || typeof fetch !== 'function') return;
    this.asked = Promise.all(wanted.map((each) => fetch(appUrl(FILES[each])).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((data) => this.engine.ctx.decodeAudioData(data)).then((buffer) => { this[each] = buffer; }).catch(() => {}))).finally(() => { this.asked = null; });
  }
  /** What begins it: the choir, high, as the blade has passed. place: where he is from me (null: he is me); late: seconds since. Returns { stop }, or null. */
  rise(place = null, late = 0) {
    if (!this.risen || !this.engine?.running || late > CHAMPION.hymnAfter) return null;
    if (!place) this.engine.hushMusic?.(HYMN.under);
    const handle = this.engine.playBuffer(this.risen, { bus: 'stinger', offset: Math.max(0, late), attack: late > 0.05 ? 0.08 : 0, gain: HYMN.rise * (place ? HYMN.others * place.gain : HYMN.mine), pan: place?.pan ?? 0 });
    return handle && { stop: (fade) => { handle.stop?.(fade); if (!place && !this.now) this.engine.hushMusic?.(1); } };
  }
  /** The bell, as the blade goes by. gain, pan: how it comes to me (it is heard a good deal further off than he is). */
  toll(place = null, late = 0) {
    if (!this.bell || !this.engine?.running || late > 1.5) return null;
    return this.engine.playBuffer(this.bell, { bus: 'lone', offset: Math.max(0, late), attack: late > 0.05 ? 0.05 : 0, gain: HYMN.bell * (place?.gain ?? 1), pan: (place?.pan ?? 0) * 0.5 });
  }
  /** It is to begin in `delay` seconds (less than none: it has been going so long). */
  begin(id, delay, { mine = false } = {}) {
    if (this.now && this.now.id !== id && this.now.mine && !mine) return;
    this.end(id, HYMN.cut, true); this.ready(); this.now = { id, mine, due: (this.engine?.now ?? 0) + delay, parts: new Map() };
  }
  // Queue the entire score on AudioContext time. A changed deadline only
  // replaces unplayed phrases, never the part already sounding.
  update(place, { leftSec = null } = {}) {
    const n = this.now;
    if (!n || !this.buffer || !this.engine.running) return;
    const now = this.engine.now, pos = now - n.due;
    const mix = { gain: this.#loud(place, n), pan: n.mine ? 0 : place?.pan ?? 0 };
    const count = Math.round((leftSec == null ? CHAMPION.activeSec - CHAMPION.hymnAfter : pos + leftSec) / PHRASE);
    if (!n.finaleEntered && count >= 3 && count !== n.count) {
      const score = hymnScore(count);
      for (const [at, part] of n.parts) {
        if (at <= pos || score.some(p => p.at === at && p.offset === part.offset)) continue;
        part.handle.stop(0);
        n.parts.delete(at);
      }
      n.score = score;
      n.count = count;
    }
    for (const part of n.score ?? []) {
      const { at, offset, ending } = part, late = Math.max(0, pos - at);
      if (!ending && late >= PHRASE) continue;
      if (ending && pos >= at) n.finaleEntered = true;
      const old = n.parts.get(at);
      if (old) { if (pos >= at) old.handle.place?.(mix); continue; }
      const start = Math.max(now, n.due + at);
      const duration = PHRASE - late;
      const handle = this.engine.playBuffer(this.buffer, { bus: 'stinger', at: start, delay: start - now,
        offset: offset + late, ...mix, duration: ending ? null : duration + CHAMPION_EXTEND.crossfade,
        release: 0, shape: envelope(start, duration, at > 0 && !late, !ending) });
      if (handle) n.parts.set(at, { ...part, handle });
    }
    this.engine.hushMusic?.(1 - (1 - HYMN.under) * (n.mine ? 1 : Math.min(1, (place?.gain ?? 0) * 1.4)));
  }
  #loud(place, n) { return (this.distant?.46:1)*(n.mine ? HYMN.mine : HYMN.others * (place?.gain ?? 0)); }
  /** He is not the champion any more. */
  end(id = null, fade = HYMN.lets, any = false) {
    if (!this.now || (!any && id !== null && this.now.id !== id)) return;
    for (const part of this.now.parts.values()) {
      if (part.ending && fade === HYMN.lets && this.now.finaleEntered) {
        part.handle.place?.({gain:this.now.mine ? .1 : .035});
        continue;
      }
      part.handle.stop?.(this.now.due + part.at > this.engine.now ? 0 : fade);
    }
    this.now = null; this.engine?.hushMusic?.(1);
  }
}

// How far off all else is silenced for whoever hears him become it: all of it as near as `near`, none of it at `far`
// (metres); how much of the world is left; how long after the bell it begins to come back, and how long it takes to.
export const SILENCE = Object.freeze({ near: 20, far: 45, left: 0.012, falls: 0.16, holds: 0.7, returns: 1.5, broken: 0.25 });
/** How much of the world is heard by somebody `distance` from him in that silence. */
export const silenceAt = (distance) => { const t = Math.max(0, Math.min(1, (distance - SILENCE.near) / (SILENCE.far - SILENCE.near))); return SILENCE.left + (1 - SILENCE.left) * t * t * (3 - 2 * t); };
/** How the bell comes to somebody `distance` from him. */
export const tollAt = (distance) => Math.max(0, Math.min(1, 1.12 - distance / 80));

/** The silence before the bell: one at a time, whoever's was the last to begin; and it is never left on. */
export class ChampionSilence {
  constructor(engine) { this.engine = engine; this.now = null; }
  begin(id, distance, sinceSec = 0) {
    const share = silenceAt(distance); if (share >= 1) return;
    this.now = { id, share, until: (this.engine?.now ?? 0) - sinceSec + CHAMPION.passSec + SILENCE.holds }; this.engine?.hushWorld?.(share, SILENCE.falls);
  }
  /** Whether what `id` would say now is not to be heard: somebody else has the silence. */
  over(id) { return Boolean(this.now && this.now.id !== id && this.now.share < 0.5); }
  /** Each frame (and as the bell is rung, `sinceBell` seconds ago): it is let go of when it is time. */
  update(sinceBell = null) {
    if (!this.now) return; if (sinceBell !== null) this.now.until = this.engine.now + SILENCE.holds - sinceBell;
    if (this.engine.now >= this.now.until) this.#lift(SILENCE.returns);
  }
  /** He was stopped, or is no more. */
  end(id = null) { if (this.now && (id === null || this.now.id === id)) this.#lift(SILENCE.broken); }
  #lift(seconds) { this.now = null; this.engine?.hushWorld?.(1, seconds); }
}
