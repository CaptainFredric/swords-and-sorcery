// What the greater Spells & Chivalry sounds like: the sword drawn back and passed over, the ring of it as he changes, and
// then the hymn, for as long as he is the champion (tools/audio/champion_hymn.py: the tune, the rhythm and every voice in
// it are the user's own).
import { appUrl } from '../../appUrl.mjs';
import { CHAMPION } from '../../../shared/src/champion.mjs';

const about = (rand, by) => 1 + (rand() * 2 - 1) * by;

/** The sword drawn back, everything held in, and the blade coming over: it goes by `CHAMPION.passSec` in. */
export function championDrawRecipe(rand = Math.random) {
  const by = CHAMPION.passSec;
  return { layers: [
    { type: 'noise', filter: 'bandpass', freq: 2100 * about(rand, 0.05), sweepTo: 1300, q: 1.6, attack: 0.05, decay: 0.3, gain: 0.3 },
    { type: 'ring', at: 0.04, partials: [{ freq: 587 * about(rand, 0.01), gain: 0.07, decay: 0.5 }, { freq: 1571, gain: 0.05, decay: 0.3 }] },
    { type: 'noise', filter: 'lowpass', freq: 190, sweepTo: 420, q: 0.8, attack: 0.72, decay: 0.14, gain: 0.8 },
    { type: 'tone', wave: 'sine', freq: 73.4, slideTo: 73.4, attack: 0.7, decay: 0.2, gain: 0.3 },
    // (over it comes: the air it pushes ahead of it, and what it tears behind it)
    { type: 'noise', filter: 'bandpass', freq: 420, sweepTo: 1150 * about(rand, 0.06), q: 0.9, attack: 0.26, decay: 0.16, gain: 1, at: by - 0.28 },
    { type: 'noise', filter: 'bandpass', freq: 2600, sweepTo: 1500, q: 1.1, attack: 0.1, decay: 0.12, gain: 0.34, at: by - 0.12 },
  ], reverb: 0.1 };
}
/** ...and it has gone by: a great blade rung once, on the hymn's own note, and the weight of who he is now. */
export function championPassRecipe(rand = Math.random) {
  const D = 146.83 * about(rand, 0.002);
  return { layers: [
    { type: 'noise', filter: 'highpass', freq: 2400, q: 0.6, attack: 0.0004, decay: 0.035, gain: 0.7 },
    { type: 'noise', filter: 'lowpass', freq: 1500, sweepTo: 160, q: 0.7, attack: 0.003, decay: 0.42, gain: 0.95, at: 0.006 },
    { type: 'tone', wave: 'sine', freq: 104, slideTo: 36.7, attack: 0.002, decay: 0.55, gain: 1, at: 0.006 },
    { type: 'ring', at: 0.012, partials: [{ freq: D, gain: 0.34, decay: 0.8 }, { freq: D * 2.005, gain: 0.2, decay: 0.6 }, { freq: D * 3.01, gain: 0.15, decay: 0.45 }, { freq: D * 5.42, gain: 0.1, decay: 0.5 }, { freq: D * 8.93, gain: 0.05, decay: 0.26 }] },
    { type: 'noise', filter: 'bandpass', freq: 900, sweepTo: 340, q: 0.8, attack: 0.05, decay: 0.7, gain: 0.35, at: 0.05 },
  ], reverb: 0.12, hall: 0.08 };
}

const FILE = '/client/assets/music/champion-hymn.m4a';
export const HYMN = Object.freeze({ mine: 1.0, others: 0.9, under: 0.1, lets: 0.7, cut: 0.35 }); // (how loud; how much of the music is left under it; seconds let go over as it ends, and if he falls)

/** The hymn, of whoever is the champion (one at a time: the newest; my own before anyone's). */
export class ChampionHymn {
  constructor(engine) { this.engine = engine; this.buffer = null; this.asked = null; this.now = null; }
  /** Read it ahead of time: somebody here may become the champion. */
  ready() {
    if (this.buffer || this.asked || !this.engine?.ctx || typeof fetch !== 'function') return;
    this.asked = fetch(appUrl(FILE)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((data) => this.engine.ctx.decodeAudioData(data)).then((buffer) => { this.buffer = buffer; }).catch(() => {}).finally(() => { this.asked = null; });
  }
  /** It is to begin in `delay` seconds (less than none: it has been going so long). */
  begin(id, delay, { mine = false } = {}) {
    if (this.now && this.now.id !== id && this.now.mine && !mine) return;
    this.end(id, HYMN.cut, true); this.ready(); this.now = { id, mine, due: (this.engine?.now ?? 0) + delay, handle: null };
  }
  /** Each frame: where he is from me ({ gain, pan }), so that it goes with him. */
  update(place) {
    const n = this.now; if (!n) return;
    if (!n.handle && this.buffer && this.engine.running) {
      const late = this.engine.now - n.due; if (late > this.buffer.duration - 1) { this.end(n.id); return; }
      if (late < -0.2) return; // (set going a moment ahead, so that it is on time)
      n.handle = this.engine.playBuffer(this.buffer, { bus: 'stinger', delay: Math.max(0, -late), offset: Math.max(0, late), attack: late > 0.05 ? 0.12 : 0, gain: this.#loud(place, n), pan: n.mine ? 0 : place?.pan ?? 0 });
    }
    n.handle?.place?.({ gain: this.#loud(place, n), pan: n.mine ? 0 : place?.pan ?? 0 });
    this.engine.hushMusic?.(1 - (1 - HYMN.under) * (n.mine ? 1 : Math.min(1, (place?.gain ?? 0) * 1.4)));
  }
  #loud(place, n) { return n.mine ? HYMN.mine : HYMN.others * (place?.gain ?? 0); }
  /** He is not the champion any more. */
  end(id = null, fade = HYMN.lets, any = false) {
    if (!this.now || (!any && id !== null && this.now.id !== id)) return;
    this.now.handle?.stop?.(fade); this.now = null; this.engine?.hushMusic?.(1);
  }
}
