// A recorded song, cut into sections that ring over into each other: each begins exactly on its beat while the one
// before it is still fading, so nothing is ever cut off. Which section comes next is chosen as the last one ends.
//
//   Sheer Stabbornness (the battle theme): drums from beats Aden tapped out and counted by ear. The opening plays
//     once; then the main part, and after it the build-up or, when the match is about to be decided, the climax.
//
// This file is the plan (plain data and choices, so tests can check it) and the loading; MusicPlayer puts it on the clock.

import { appUrl } from '../../../appUrl.mjs';

const RATE = 48000;

// length: from a section's start to the next one's, in samples (the files are longer: they hold the ring at the end)
export const SHEER_STABBORNNESS = Object.freeze({
  base: '/client/assets/music/sheer-stabbornness/',
  // (measured beside the other fight pieces, so that swords and voices are heard over it as they are over those)
  gain: 0.62,
  first: 'opening',
  sections: Object.freeze({
    opening: Object.freeze({ files: Object.freeze(['opening']), length: 1654738 / RATE, next: Object.freeze(['main']) }),
    // (the light cymbals and the crash in its middle play every other time)
    main: Object.freeze({ files: Object.freeze(['main', 'main-again']), length: 3291429 / RATE, next: Object.freeze(['buildUp', 'climax']) }),
    buildUp: Object.freeze({ files: Object.freeze(['build-up']), length: 1645714 / RATE, next: Object.freeze(['main', 'climax']) }),
    climax: Object.freeze({ files: Object.freeze(['climax']), length: 1097143 / RATE, next: Object.freeze(['main']) }),
  }),
});

/**
 * The section after `name`. moment: { closing, secondsLeft } from the match (combatHeat.mjs), or { whole: true } for
 * the song as it was written, start to end (it was picked by hand rather than following a fight); with { again: true }
 * too it is begun over from its opening when it ends, and not taken up again at its main part.
 */
export function nextSection(song, name, moment = null) {
  const [usual, tense] = song.sections[name].next;
  if (moment?.again && name === 'climax') return song.first;
  if (!tense) return usual;
  if (moment?.whole) return name === 'buildUp' ? tense : usual;
  if (moment?.closing) return tense;
  // the clock: go now if, by the next chance, less than half of the climax would still be heard
  const left = moment?.secondsLeft ?? Infinity;
  return left < song.sections[usual].length + song.sections[tense].length / 2 ? tense : usual;
}

/** The sections that could come after `name`, the one wanted first: any of them will do where that one cannot be had. */
export function sectionsAfter(song, name, moment = null) {
  return [...new Set([nextSection(song, name, moment), ...song.sections[name].next])];
}

/** Fetches and decodes a song's files. The small files are kept; the decoded sound is large, so only what is near is. */
export class SongFiles {
  constructor(song, { fetch: get = (url) => globalThis.fetch(url) } = {}) {
    this.song = song;
    this.get = get;
    this.bytes = new Map();
    this.decoded = new Map();
  }

  /** Fetch a file ahead of its need, without decoding it. */
  fetch(file) {
    if (!this.bytes.has(file)) {
      const asked = Promise.resolve()
        .then(() => this.get(appUrl(`${this.song.base}${file}.m4a`)))
        .then((response) => {
          if (!response.ok) throw new Error(`${file}: ${response.status}`);
          return response.arrayBuffer();
        });
      this.bytes.set(file, asked);
      // (a dropped connection is not remembered: the next time it is wanted, it is asked for again)
      asked.catch(() => { if (this.bytes.get(file) === asked) this.bytes.delete(file); });
    }
    return this.bytes.get(file);
  }

  /** Resolves to the file's AudioBuffer; rejects if it cannot be had. */
  load(ctx, file) {
    const kept = this.decoded.get(file);
    if (kept) return kept.promise;
    const entry = { buffer: null, promise: null };
    // (decoding takes the bytes away with it: hand it a copy)
    entry.promise = this.fetch(file).then((data) => ctx.decodeAudioData(data.slice(0))).then((buffer) => (entry.buffer = buffer));
    this.decoded.set(file, entry);
    entry.promise.catch(() => { if (this.decoded.get(file) === entry) this.decoded.delete(file); });
    return entry.promise;
  }

  asked(file) { return this.decoded.has(file); }

  ready(file) { return this.decoded.get(file)?.buffer ?? null; }

  /** Let go of the decoded sound of every file but these. */
  keep(files) {
    for (const file of this.decoded.keys()) if (!files.includes(file)) this.decoded.delete(file);
  }
}
