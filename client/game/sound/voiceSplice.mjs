// One take turning into another as it is heard: his last-stand HIYAAAH, as he falls in the middle of it (or just
// after it), goes on as the drawn-out effort, entered where that take best matches where the HIYAAAH has got to (its
// pitch and loudness, a few frames either side), the two waveforms lined up to the period and crossfaded. Nothing is
// cut ahead of time: the turn is worked out at the fall, from the takes as they were loaded. Pure: channel data in.

export const LAST_EFFORT = Object.freeze({
  from: 'effort',              // the HIYAAAH (said by a last stand: lastStandSwing)
  into: 'drawnOutEffort',      // the drawn-out effort it turns into
  entry: [0.04, 1.0],          // where in that take it may be entered: its strain (voiced, before the breath goes)
  // its course from the entry: the strain to its end, then the breath running out (the rasp between passed over)
  course: [1.08, [2.29, 2.8]],
  crossfadeSec: 0.06,          // the HIYAAAH into the effort
  joinSec: 0.03,               // the strain into the breath
  endEaseSec: 0.07,
  attackSec: 0.025,            // entered after the HIYAAAH has ended: eased in, there is nothing to cross from
  afterSec: 0.25,              // falling this long after the HIYAAAH has ended still turns it (just after: no gap to speak of)
  leadSec: 0.03,               // the turn is set this far ahead on the audio clock, so it is never late
  // what a mismatch costs: per semitone, per dB, one voiced against unvoiced, and entering at the far end of the
  // entry (the more of the strain heard, the better)
  cost: Object.freeze({ semitone: 0.5, decibel: 1 / 3, voicing: 2, late: 0.6 }),
  context: 2,                  // frames either side compared too (the shape of the moment, not one instant)
});

// how a take is read: 10 ms frames of 30 ms; its pitch (YIN) between 70 and 500 Hz, on a copy smoothed below 1 kHz
// (the helm's grit, its overtones, out of the way) at about 6 kHz. A frame is voiced where its deepest dip is under
// `voiced`; of the dips, the first within `slack` of the deepest is its period (an octave down is not taken for it).
export const TRACK = Object.freeze({ hopSec: 0.01, windowSec: 0.03, minHz: 70, maxHz: 500, rate: 6000, smoothHz: 1000, voiced: 0.45, slack: 0.1, quietDb: -50, steadyFrames: 6 });

/** A take read for matching: { hopSec, windowSec, db, hz } per frame (hz 0: unvoiced or quiet). */
export function voiceTrack(data, sampleRate, rule = TRACK) {
  const step = Math.max(1, Math.round(sampleRate / rule.rate)), sr = sampleRate / step;
  const n = Math.floor(data.length / step), x = new Float32Array(n);
  // (two one-pole passes below smoothHz, then every step-th sample)
  const k = 1 - Math.exp(-2 * Math.PI * rule.smoothHz / sampleRate);
  let one = 0, two = 0;
  for (let i = 0; i < n * step; i += 1) {
    one += k * (data[i] - one);
    two += k * (one - two);
    if (i % step === 0) x[i / step] = two;
  }
  const hop = Math.max(1, Math.round(rule.hopSec * sr)), win = Math.max(8, Math.round(rule.windowSec * sr));
  const minLag = Math.max(2, Math.floor(sr / rule.maxHz)), maxLag = Math.ceil(sr / rule.minHz);
  const frames = Math.max(0, Math.floor((n - win - maxLag) / hop) + 1);
  const db = new Float32Array(frames), hz = new Float32Array(frames), diff = new Float32Array(maxLag + 1);
  for (let f = 0; f < frames; f += 1) {
    const at = f * hop;
    let energy = 0;
    for (let j = 0; j < win; j += 1) energy += x[at + j] * x[at + j];
    db[f] = 10 * Math.log10(energy / win + 1e-12);
    if (db[f] < rule.quietDb) continue;
    // YIN: the window against itself a lag later, normalised by the running mean of those differences
    let running = 0;
    for (let lag = 1; lag <= maxLag; lag += 1) {
      let d = 0;
      for (let j = 0; j < win; j += 1) { const e = x[at + j] - x[at + j + lag]; d += e * e; }
      running += d;
      diff[lag] = running > 0 ? (d * lag) / running : 1;
    }
    let deepest = minLag;
    for (let lag = minLag; lag <= maxLag; lag += 1) if (diff[lag] < diff[deepest]) deepest = lag;
    if (diff[deepest] >= rule.voiced) continue;
    let period = deepest;
    for (let lag = minLag + 1; lag < deepest; lag += 1) {
      if (diff[lag] <= diff[lag - 1] && diff[lag] <= diff[lag + 1] && diff[lag] < diff[deepest] + rule.slack) { period = lag; break; }
    }
    // (between samples: the bottom of the parabola through the dip)
    const a = diff[period - 1] ?? diff[period], b = diff[period], c = diff[period + 1] ?? diff[period];
    const bend = a - 2 * b + c;
    hz[f] = sr / (period + (bend > 0 ? (a - c) / (2 * bend) : 0));
  }
  return { hopSec: hop / sr, windowSec: win / sr, db, hz: steadied(hz, rule) };
}

// a frame read an octave (or two) off from the voice around it is folded back to it: a slip of reading, not a leap
function steadied(hz, rule) {
  const out = Float32Array.from(hz);
  for (let f = 0; f < hz.length; f += 1) {
    if (!(hz[f] > 0)) continue;
    const near = [];
    for (let k = f - rule.steadyFrames; k <= f + rule.steadyFrames; k += 1) if (hz[k] > 0) near.push(Math.log2(hz[k]));
    near.sort((a, b) => a - b);
    const middle = near[Math.floor(near.length / 2)];
    const octaves = Math.round(middle - Math.log2(hz[f]));
    if (octaves !== 0 && near.length >= 3) out[f] = hz[f] * 2 ** octaves;
  }
  return out;
}

const frameOf = (track, sec) => Math.max(0, Math.min(track.db.length - 1, Math.round((sec - track.windowSec / 2) / track.hopSec)));
const secOf = (track, frame) => frame * track.hopSec + track.windowSec / 2;

/**
 * The frame of `track` to match at `sec`: that one, or, where it has fallen quiet (its end, a breath, its fading
 * tail), the last frame before it that was voiced and still carried (within `carriesDb` of its loudest). Infinity: the
 * last such frame of all.
 */
export function spokenFrame(track, sec, carriesDb = 18) {
  let loudest = -Infinity;
  for (const db of track.db) loudest = Math.max(loudest, db);
  let f = frameOf(track, Number.isFinite(sec) ? sec : Infinity);
  while (f > 0 && !(track.hz[f] > 0 && track.db[f] > loudest - carriesDb)) f -= 1;
  return f;
}


/**
 * Where to enter `into` (seconds) to go on from `from` at `fromSec`: the frame of its entry range whose moment (pitch,
 * loudness, a few frames either side) is nearest the one being left. { sec, cost, matched (seconds in from) }.
 */
export function bestEntry(from, fromSec, into, rule = LAST_EFFORT) {
  const f = spokenFrame(from, fromSec);
  const first = frameOf(into, rule.entry[0]), last = frameOf(into, rule.entry[1]);
  let best = first, bestCost = Infinity;
  for (let j = first; j <= last; j += 1) {
    // (only into the voice itself: a breath or a gap is no place to go on from a shout)
    if (!(into.hz[j] > 0)) continue;
    let cost = 0, compared = 0;
    for (let k = -rule.context; k <= rule.context; k += 1) {
      const a = f + k, b = j + k;
      if (a < 0 || b < 0 || a >= from.db.length || b >= into.db.length) continue;
      const pa = from.hz[a], pb = into.hz[b];
      cost += rule.cost.decibel * Math.abs(from.db[a] - into.db[b]);
      if (pa > 0 && pb > 0) cost += rule.cost.semitone * Math.abs(12 * Math.log2(pa / pb));
      else if ((pa > 0) !== (pb > 0)) cost += rule.cost.voicing;
      compared += 1;
    }
    cost = cost / Math.max(1, compared) + rule.cost.late * (j - first) / Math.max(1, last - first);
    if (cost < bestCost) { bestCost = cost; best = j; }
  }
  return { sec: secOf(into, best), cost: bestCost, matched: secOf(from, f) };
}

/**
 * The lag (samples, within ±maxLag) that best lines `b` from `bAt` up with `a` from `aAt` over `length` samples
 * (normalised correlation): so the crossfade joins two waves in step, not two that cancel.
 */
export function alignPhase(a, aAt, b, bAt, length, maxLag) {
  let best = 0, bestScore = -Infinity;
  let aa = 0;
  for (let i = 0; i < length; i += 1) { const v = a[aAt + i] ?? 0; aa += v * v; }
  for (let lag = -maxLag; lag <= maxLag; lag += 1) {
    const from = bAt + lag;
    if (from < 0 || from + length > b.length) continue;
    let ab = 0, bb = 0;
    for (let i = 0; i < length; i += 1) { const u = a[aAt + i] ?? 0, v = b[from + i]; ab += u * v; bb += v * v; }
    const score = ab / Math.sqrt(aa * bb + 1e-12);
    if (score > bestScore) { bestScore = score; best = lag; }
  }
  return best;
}

/** Its course from `enterSec`: the pieces of the take to play, in order ([from, to] seconds). */
export function strainCourse(enterSec, rule = LAST_EFFORT) {
  const [strainEnd, breath] = rule.course;
  return enterSec < strainEnd - rule.joinSec ? [[enterSec, strainEnd], breath] : [breath];
}
