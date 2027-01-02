import { playTutorialCue } from './tutorialRecordings.mjs';
import { tutorialLine } from './tutorialScript.mjs';

// A line said outside the tutorial's own run, where no director is keeping time: over the newcomer's screen, over the
// loading after it, and in the duel that follows the tutorial. One at a time, each with its caption. The words and the
// speaker are the script's (by recording key), and the take is the tutorial's own (TutorialVoice).
//
// say() resolves to how long the line runs, or to null when it cannot be heard (muted, no take, the sound still held
// back by the browser after `patienceMs`, or another line took its place): nobody is made to wait on a silence.

const LINGER_SEC = 0.25;

export class TutorialAside {
  constructor({ engine, voice, caption = () => {}, patienceMs = 900,
    setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = id => clearTimeout(id) } = {}) {
    this.engine = engine;
    this.voice = voice;            // () => the TutorialVoice, once there is one
    this.caption = caption;        // ({ speaker, text }) or null
    this.patienceMs = patienceMs;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.current = null;           // { key, handle, timer }
  }

  get speaking() { return this.current !== null; }

  /** Fetch and decode these ahead of time: a line that answers a blow cannot arrive a second after it. */
  async warm(keys) {
    const voice = this.voice();
    if (!voice) return;
    await voice.load();
    await Promise.all(keys.map(key => voice.buffer(key)));
  }

  async say(key) {
    this.stop();
    const line = tutorialLine(key), voice = this.voice();
    if (!line || !voice || this.engine.muted) return null;
    const mine = this.current = { key, handle: null, timer: null };
    const late = new Promise(resolve => { mine.timer = this.setTimer(() => resolve(null), this.patienceMs); });
    const buffer = await Promise.race([late, (async () => {
      await voice.load();
      const [take] = await Promise.all([voice.buffer(key), new Promise(resolve => this.engine.onReady(resolve))]);
      return take;
    })()]);
    if (this.current !== mine) return null;
    this.clearTimer(mine.timer);
    mine.handle = buffer ? playTutorialCue({ cue: line, buffer, engine: this.engine, onCaption: ({ speaker, text }) => this.caption({ speaker, text }) }) : null;
    if (!mine.handle) { this.current = null; this.caption(null); return null; }
    mine.timer = this.setTimer(() => { if (this.current === mine) { this.current = null; this.caption(null); } }, (buffer.duration + LINGER_SEC) * 1000);
    return buffer.duration;
  }

  stop() {
    const was = this.current;
    if (!was) return;
    this.current = null;
    this.clearTimer(was.timer);
    was.handle?.stop();
    this.caption(null);
  }
}
