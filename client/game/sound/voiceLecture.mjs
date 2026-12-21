// The lecture: one speech, some seventy seconds of it in four recordings, that nothing stops but the defeat of the
// knight giving it. He gives it while he strikes and is struck, while he reels, freezes, dashes, kills, climbs into a
// machine and out of it; it gives him no protection at all, and nobody else keeps quiet for it.
//
// So it is not one of the voice's ordinary lines: it keeps time by itself. It begins at a moment, and where it has got
// to is simply how long ago that was. Whichever recording belongs to that time is heard from where its speaker stands:
// in full beside him, not at all a field away, and from the middle of a sentence by somebody who walks up to him then
// (or whose sound was off until then). While it runs the director lets that knight say nothing else whatever its rank
// (VoiceDirector.protect); every other knight, and every other sound, goes on as it would.
//
// Very rarely begun: one weighing for each sword blow he lands, the same on every machine that sees the blow (it is
// drawn from the blow itself), at most once a match for a knight and once in a long while for anyone.
//
// Pure but for its clock and what it is given: voice (protect, release, recite, partSeconds), so it is tested.

import { beatsOf, partText, voiceLine, VOICE_LINE_LIST } from './voiceLines.mjs';

export const LECTURE = Object.freeze({
  line: VOICE_LINE_LIST.find((line) => line.triggers['lecture'] > 0)?.id ?? null,
  pauseSec: 0.55,        // the breath between one recording and the next
  yieldSec: 2.5,         // begun, it lets him finish the word he is on for this long at most
});

/** A roll in [0, 1) that every machine draws alike from the same blow. */
export function lectureRoll(event) {
  let hash = 2166136261;
  for (const char of `${event?.attackerId}:${event?.victimId}:${Math.round((event?.at ?? 0) * 1000)}:lecture`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909) >>> 0;
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export class VoiceLecture {
  /**
   * voice: the bank. place(speaker): where he is heard from now ({ pan, gain, reverb, rate, close }), gain 0 when he is
   * out of earshot, or null when he is not to be found. caption({ speaker, text } | null): the phrase he is on, for
   * whoever can hear it. rate(speaker): his own pitch, and so his pace.
   */
  constructor({ voice = null, place = () => null, caption = () => {}, rate = () => 1, line = LECTURE.line } = {}) {
    this.voice = voice;
    this.place = place;
    this.caption = caption;
    this.rate = rate;            // each knight's own pace of speaking
    this.line = line;
    this.talks = new Map();      // speaker -> { startedAt, part, handle }
    this.given = new Set();      // knights who have begun one this match
    this.lastAt = -Infinity;     // the last one begun by anybody (the host's seconds; a match does not forget it)
  }

  /** Whether `speaker` is giving it. */
  giving(speaker) { return this.talks.has(speaker); }

  /** A blow of his sword landed on a foe (a `damage`): very rarely, he begins to explain. Returns whether he did. */
  struck(event, { practice = false, dummy = false } = {}) {
    const rule = voiceLine(this.line);
    if (!rule || practice || dummy || event.source !== 'sword' || !(event.amount > 0) || !event.attackerId || event.attackerId === event.victimId) return false;
    if (this.given.has(event.attackerId) || this.talks.size) return false;
    // (a host's clock begun again is another match altogether)
    const since = event.at - this.lastAt;
    if (since >= 0 && since < rule.cooldown) return false;
    if (lectureRoll(event) >= rule.rarity) return false;
    return this.begin(event.attackerId, event.at);
  }

  /** He begins (at the host's time `at`). */
  begin(speaker, at = 0) {
    if (!speaker || this.talks.has(speaker) || !this.#timeline()) return false;
    this.given.add(speaker);
    this.lastAt = at;
    // (from here he says nothing else; a word already in his mouth is let finish, for a moment)
    const free = this.voice.protect(speaker, this.line);
    this.talks.set(speaker, { rate: this.rate(speaker) || 1, startedAt: this.voice.engine.now + Math.min(LECTURE.yieldSec, Math.max(0, free ?? 0)), part: null, handle: null });
    return true;
  }

  /** Defeated (or gone from the match): it stops where it is, and is never taken up again. Returns whether it was cut. */
  end(speaker, fade = 0.12) {
    const talk = this.talks.get(speaker);
    if (!talk) return false;
    this.talks.delete(speaker);
    talk.handle?.stop?.(fade);
    this.voice.release(speaker);
    this.caption(null, speaker);
    return true;
  }

  /** The match left, or over: nobody is giving one, and everyone may again. */
  reset() {
    for (const speaker of [...this.talks.keys()]) this.end(speaker, 0.3);
    this.given.clear();
  }

  // when each recording begins, from the first word (null until they are all loaded)
  #timeline(rate = 1) {
    const parts = voiceLine(this.line)?.parts?.length ?? 0;
    const spans = [];
    let at = 0;
    for (let part = 0; part < parts; part += 1) {
      const seconds = this.voice?.partSeconds?.(this.line, part) ?? null;
      if (!(seconds > 0)) return null;
      spans.push({ part, at, until: at + seconds / rate });
      at += seconds / rate + LECTURE.pauseSec;
    }
    return spans.length ? spans : null;
  }

  /** The phrase being said `into` seconds into recording `part`. */
  phrase(part, into) {
    const beats = beatsOf(this.line, part);
    if (!beats) return partText(this.line, part);
    const falls = this.voice?.takeBeats?.get(this.line)?.[part] ?? beats.map((beat) => beat.at ?? 0);
    let words = beats[0].words;
    beats.forEach((beat, i) => { if (into >= (falls[i] ?? Infinity)) words = beat.words; });
    return words;
  }

  /** Time passes: alive(speaker) says whether he is still standing. Each one is heard from where he is now. */
  step(alive = () => true) {
    for (const [speaker, talk] of [...this.talks]) {
      if (!alive(speaker)) { this.end(speaker); continue; }
      const into = this.voice.engine.now - talk.startedAt;
      const spans = this.#timeline(talk.rate);
      if (!spans || into > spans.at(-1).until) { this.end(speaker, 0.05); continue; }
      if (into < 0) continue;
      const span = spans.find((each) => into >= each.at && into < each.until);
      const at = this.place(speaker);
      // (the breath between two recordings: the last has run out by itself)
      if (!span) { this.caption(null, speaker); continue; }
      if (talk.part !== span.part || !talk.handle) {
        talk.handle?.stop?.(0.03);
        talk.part = span.part;
        // (null while nothing can be played: asked again, from wherever he has got to by then)
        talk.handle = at ? this.voice.recite(this.line, speaker, { part: span.part, offset: (into - span.at) * talk.rate, ...at, rate: talk.rate }) : null;
      } else if (at && !at.close) talk.handle.place?.({ pan: at.pan, gain: at.gain });
      this.caption(at?.gain > 0.02 ? { speaker, text: this.phrase(span.part, (into - span.at) * talk.rate) } : null, speaker);
    }
  }
}
