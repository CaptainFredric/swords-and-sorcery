// Medescision's sounds: the harpoon (the cord's "twip" as it lets fly, the "hok" of the barb taking a Spellblade, the
// heavy bolt thud of it biting into the ground, lighter into a wall, an iron clank on a machine), the rope (let go,
// snapped, ripped out), the winch's ratchet while it hauls, the launcher's catch as it reloads, and the carriage itself
// (its wheels on the road, and its tyres skidding when it slides). Synthesised, as the other machines' are.
import { ring, spatialize } from './soundRecipes.mjs';
import { biByeLoopSamples } from './BiByeSound.mjs';

const noise = (freq, decay, gain, at = 0, filter = 'bandpass', q = 0.7) => ({ type: 'noise', filter, freq, q, attack: 0.002, decay, gain, at });
const tone = (wave, freq, slideTo, decay, gain, at = 0, attack = 0.001) => ({ type: 'tone', wave, freq, slideTo, attack, decay, gain, at });
const thud = (freq, decay, gain, at = 0) => tone('sine', freq, Math.max(28, freq * 0.46), decay, gain, at, 0.003);
const grit = (count, step, gain, at = 0) => Array.from({ length: count }, (_, i) => noise(2600 + i * 500, 0.022, gain * (1 - i / (count * 1.5)), at + i * step, 'highpass'));

const sweep = (freq, to, decay, gain, at = 0, q = 1.2) => ({ ...noise(freq, decay, gain, at, 'bandpass', q), sweepTo: to });

export function medescisionRecipe(kind, rand = Math.random) {
  const recipes = {
    // the harpoon fired: a grappling hook out of a cannon. A deep boom and the blast's body, the release's crack, the
    // launcher's iron clank, and the head tearing away from the muzzle (its rope follows: the pay-out loop)
    twip: [tone('sine', 64, 34, 0.42, 0.95, 0, 0.003), tone('triangle', 130, 56, 0.17, 0.42), noise(900, 0.3, 0.72, 0, 'lowpass'),
      noise(3200, 0.024, 0.36, 0, 'highpass'), { ...ring(rand, 255, { decay: 0.24, gain: 0.08, partials: 3 }), at: 0.012 }, sweep(1500, 480, 0.34, 0.2, 0.02, 1.4)],
    // a loaded harpoon (Infucision's payload aboard) goes heavier still, and the chamber's slosh rides it
    twipLoaded: [tone('sine', 56, 30, 0.48, 1, 0, 0.003), tone('triangle', 115, 50, 0.2, 0.45), noise(760, 0.34, 0.74, 0, 'lowpass'),
      noise(2900, 0.026, 0.34, 0, 'highpass'), { ...ring(rand, 230, { decay: 0.26, gain: 0.08, partials: 3 }), at: 0.012 }, sweep(1300, 420, 0.38, 0.2, 0.02, 1.4), noise(520, 0.18, 0.12, 0.05, 'bandpass', 3)],
    // the rope snapping taut at the end of a long run: a crack, the line's twang falling away, its whip dying out
    whip: [noise(3000, 0.03, 0.42, 0, 'highpass'), tone('triangle', 880, 230, 0.1, 0.17), sweep(1700, 420, 0.2, 0.2, 0.01, 1.3), thud(110, 0.08, 0.22)],
    // the carriage driven into a Spellblade: the front's timber and iron, the body behind the plate, grit thrown up
    // (heard louder the harder it was: event() scales it)
    ramHit: [thud(78, 0.3, 0.9), noise(520, 0.2, 0.55, 0, 'lowpass'), tone('sine', 240, 150, 0.08, 0.4, 0.004), noise(1600, 0.06, 0.32),
      { ...ring(rand, 190, { decay: 0.3, gain: 0.07, partials: 3 }), at: 0.01 }, ...grit(3, 0.03, 0.07, 0.03)],
    // the barb takes a Spellblade: a hollow knock, the body's thump, the barb's small ring
    hok: [tone('sine', 330, 190, 0.075, 0.55), noise(850, 0.045, 0.4, 0, 'bandpass', 2.5), thud(105, 0.16, 0.5, 0.005), { ...ring(rand, 640, { decay: 0.12, gain: 0.04, partials: 2 }), at: 0.01 }],
    // into the ground: a heavy bolt thud, the earth giving, a crack, grit settling
    stickGround: [thud(70, 0.34, 0.95), thud(140, 0.09, 0.4), noise(420, 0.22, 0.5, 0, 'lowpass'), noise(1800, 0.05, 0.2), ...grit(3, 0.035, 0.06, 0.03)],
    // into masonry or timber: lighter and harder, with a little ring of the iron head
    stickWall: [thud(95, 0.22, 0.75), noise(1300, 0.07, 0.42), { ...ring(rand, 230, { decay: 0.2, gain: 0.06, partials: 3 }), at: 0.005 }, ...grit(2, 0.03, 0.05, 0.02)],
    // into a machine: iron on iron
    stickMachine: [noise(2400, 0.05, 0.35), thud(150, 0.12, 0.5), ring(rand, 410, { decay: 0.5, gain: 0.14, partials: 4 })],
    // the barbs set (entrenched): a short wrench and a click
    set: [noise(700, 0.08, 0.2, 0, 'bandpass', 3), noise(2600, 0.02, 0.18, 0.05, 'highpass')],
    // let go: the latch clicks and the slack rope slaps
    letGo: [noise(2600, 0.02, 0.2, 0, 'highpass'), noise(900, 0.09, 0.24, 0.015, 'bandpass', 1.5), thud(200, 0.05, 0.18, 0.015)],
    // out of rope: the line goes slack in the air
    slack: [noise(1200, 0.12, 0.14, 0, 'bandpass', 1.4)],
    // snapped: a crack, the whip of the loose end
    snap: [noise(3500, 0.03, 0.5, 0, 'highpass'), tone('triangle', 1200, 300, 0.08, 0.24), noise(1800, 0.2, 0.2, 0.02, 'bandpass', 1.1)],
    // pulled free of a body
    ripped: [noise(600, 0.15, 0.32, 0, 'bandpass', 1.2), thud(120, 0.1, 0.3)],
    // the ledge vault: the rope heaves, the winch bites, the carriage leaves the ground
    heave: [noise(500, 0.2, 0.3, 0, 'bandpass', 2.2), tone('triangle', 180, 260, 0.16, 0.22), thud(90, 0.18, 0.45), noise(2400, 0.03, 0.16, 0.04, 'highpass')],
    // Leap: the leaf springs let go under the carriage (a deep chunk, the spring's short rising twang, a creak of the
    // frame)
    leap: [thud(82, 0.22, 0.85), tone('triangle', 150, 250, 0.14, 0.22, 0.01), noise(620, 0.12, 0.3, 0, 'lowpass'), noise(2300, 0.03, 0.14, 0.03, 'bandpass', 2.5)],
    // the fling: the winch snaps the line in hard (a burst of ratchet), the rope cracks taut, the latch lets it go
    flingOff: [...grit(4, 0.018, 0.12), noise(3200, 0.03, 0.42, 0.07, 'highpass'), tone('triangle', 900, 260, 0.1, 0.16, 0.07), thud(120, 0.1, 0.4, 0.07), noise(900, 0.09, 0.22, 0.1, 'bandpass', 1.5)],
    // down again: the wheels and the springs taking the carriage's weight (event gain: how hard)
    land: [thud(64, 0.3, 0.9), thud(130, 0.08, 0.35), noise(360, 0.2, 0.45, 0, 'lowpass'), { ...ring(rand, 210, { decay: 0.18, gain: 0.05, partials: 3 }), at: 0.01 }, ...grit(2, 0.03, 0.06, 0.02)],
    // the launcher's catch as the next harpoon seats
    catch: [noise(2150, 0.04, 0.28), thud(180, 0.11, 0.32), ring(rand, 420, { decay: 0.23, gain: 0.06, partials: 3 })],
    // a body thrown into a wall at the end of the rope
    slam: [thud(62, 0.4, 0.85), noise(380, 0.3, 0.45, 0, 'lowpass'), noise(1500, 0.08, 0.3)],
    // into the cradle
    cradle: [thud(120, 0.2, 0.45), noise(2200, 0.03, 0.2, 0.06, 'highpass'), thud(220, 0.06, 0.2, 0.06)],
    // thrown out of it
    fling: [noise(700, 0.18, 0.3, 0, 'bandpass', 0.9), thud(140, 0.12, 0.35)],
    // Spearer of Bad News, one thrust: the iron head drawn fast past the housing's lip (a bright shik), a click of the
    // drive, and the faint zing of the shaft; each a little different (it is twelve a second)
    shik: (() => { const v = 0.85 + rand() * 0.3; return [noise(5200 * v, 0.032, 0.3, 0, 'bandpass', 2.4), noise(2900 * v, 0.05, 0.14, 0.008, 'bandpass', 1.6), tone('triangle', 2500 * v, 3300 * v, 0.03, 0.05, 0.004), thud(170 * v, 0.035, 0.12)]; })(),
    // what each thrust meets, one short layer over its shik (twelve a second: each well under 0.1 s, each a little
    // different, so a run of them reads as jabbing rather than one note repeated)
    // a Spellblade: a short knock into plate and the body behind it
    thrustBody: (() => { const v = 0.9 + rand() * 0.2; return [tone('sine', 300 * v, 200 * v, 0.045, 0.34), noise(1100 * v, 0.03, 0.3, 0, 'bandpass', 2), thud(110 * v, 0.07, 0.3, 0.004)]; })(),
    // a Spellblade Sheathed in Steel: the point skates off hardened plate (a bright, glancing ring, little body)
    thrustSteel: (() => { const v = 0.92 + rand() * 0.16; return [noise(5600 * v, 0.02, 0.3, 0, 'highpass'), ring(rand, 1480 * v, { decay: 0.1, gain: 0.08, partials: 3 }), tone('triangle', 2200 * v, 1500 * v, 0.04, 0.07, 0.003)]; })(),
    // metal (a machine's iron, an iron post, a steel grille): iron on iron, short
    thrustMetal: (() => { const v = 0.9 + rand() * 0.2; return [noise(2600 * v, 0.03, 0.26), thud(160 * v, 0.06, 0.3), ring(rand, 520 * v, { decay: 0.1, gain: 0.07, partials: 3 })]; })(),
    // stone: a hard chip, a dry click and a pinch of grit
    thrustStone: (() => { const v = 0.88 + rand() * 0.24; return [noise(3400 * v, 0.018, 0.34, 0, 'bandpass', 1.8), tone('square', 1700 * v, 900 * v, 0.012, 0.06), thud(210 * v, 0.03, 0.2), ...grit(2, 0.018, 0.05, 0.01)]; })(),
    // wood: the point bites into timber (a hollow tok with a little splinter)
    thrustWood: (() => { const v = 0.88 + rand() * 0.24; return [tone('sine', 620 * v, 420 * v, 0.035, 0.26), noise(900 * v, 0.04, 0.26, 0, 'bandpass', 3), noise(3800 * v, 0.012, 0.1, 0.008, 'highpass')]; })(),
    // the ground: a dull stab into earth
    thrustEarth: (() => { const v = 0.85 + rand() * 0.3; return [noise(380 * v, 0.06, 0.3, 0, 'lowpass'), thud(90 * v, 0.06, 0.26)]; })(),
    // a projectile struck out of the air: a clang and a scatter of sparks (a siege bolt: lower, heavier)
    intercept: [noise(4200, 0.03, 0.4, 0, 'highpass'), ring(rand, 880, { decay: 0.35, gain: 0.14, partials: 4 }), thud(190, 0.08, 0.3), ...grit(3, 0.02, 0.08, 0.02)],
    interceptHeavy: [noise(2400, 0.05, 0.5), ring(rand, 330, { decay: 0.6, gain: 0.18, partials: 4 }), thud(95, 0.2, 0.6), ...grit(4, 0.025, 0.1, 0.03)],
    // a sword turned aside at the harpoon's point
    parry: [noise(3800, 0.025, 0.42, 0, 'highpass'), ring(rand, 1250, { decay: 0.4, gain: 0.13, partials: 4 }), thud(240, 0.05, 0.2)],
    // the launcher winds up for the barrage: a quickening ratchet and a spring drawn tight
    spearerOn: [...Array.from({ length: 6 }, (_, i) => noise(2000 + i * 180, 0.02, 0.16, i * (0.06 - i * 0.006), 'bandpass', 3)), tone('triangle', 160, 420, 0.3, 0.1, 0.02), thud(130, 0.08, 0.25, 0.26)],
    // and lets down: the spring easing and the drive's clunk
    spearerOff: [tone('triangle', 380, 140, 0.24, 0.08), noise(900, 0.12, 0.14, 0, 'bandpass', 1.2), thud(110, 0.12, 0.35, 0.16)],
    // the rope latched on or off a loaded harpoon
    latch: [noise(2800, 0.018, 0.22, 0, 'highpass'), thud(220, 0.04, 0.18), noise(1600, 0.02, 0.12, 0.05, 'bandpass', 2)],
    // the infusion goes in: the head's valve opens into them (a pressured pssht and a liquid bloop)
    injectBase: [noise(5200, 0.22, 0.26, 0, 'highpass'), tone('sine', 520, 980, 0.09, 0.18, 0.01), thud(140, 0.06, 0.2)],
    injectFire: [thud(80, 0.3, 0.55), noise(320, 0.35, 0.45, 0, 'lowpass'), noise(1400, 0.12, 0.2, 0.02)],
    injectFrost: [...grit(5, 0.03, 0.09, 0.02), ring(rand, 1700, { decay: 0.3, gain: 0.05, partials: 3 }), noise(6000, 0.2, 0.12, 0, 'highpass')],
    injectGale: [noise(700, 0.45, 0.32, 0, 'bandpass', 0.8), noise(1600, 0.3, 0.12, 0.05, 'bandpass', 1)],
    injectSteel: [ring(rand, 520, { decay: 0.7, gain: 0.16, partials: 5 }), noise(3000, 0.03, 0.2, 0, 'highpass')],
    injectSpark: [tone('square', 1900, 380, 0.09, 0.12), noise(6500, 0.06, 0.3, 0, 'highpass'), tone('square', 2400, 600, 0.06, 0.08, 0.07), noise(5800, 0.05, 0.2, 0.07, 'highpass')],
    // the harpoon itself broken, or the launcher knocked out of action (a heavy clank and a hiss of the works)
    harpoonBroken: [noise(1800, 0.06, 0.4), ring(rand, 300, { decay: 0.4, gain: 0.12, partials: 4 }), ...grit(4, 0.03, 0.1, 0.02)],
    launcherDown: [thud(90, 0.3, 0.7), ring(rand, 210, { decay: 0.5, gain: 0.12, partials: 4 }), noise(4200, 0.6, 0.16, 0.08, 'highpass')],
    // the hull or the launcher struck
    hull: [noise(410, 0.16, 0.42), thud(115, 0.23, 0.55), { ...ring(rand, 185, { decay: 0.24, gain: 0.06, partials: 3 }), at: 0.015 }],
  };
  return { tag: kind, layers: recipes[kind] ?? recipes.hull, reverb: ['stickGround', 'slam', 'twip', 'twipLoaded', 'ramHit'].includes(kind) ? 0.26 : 0.14 };
}

// A loop that joins itself without a seam: generated a little long, its tail crossfaded into its head (no dip at the
// join, which, looped, would itself be a beat)
function seamless(n, fade, gen) {
  const raw = new Float32Array(n + fade);
  for (let i = 0; i < raw.length; i++) raw[i] = gen(i);
  const out = raw.slice(0, n);
  for (let i = 0; i < fade; i++) { const k = i / fade; out[i] = raw[n + i] * (1 - k) + raw[i] * k; }
  return out;
}
// a two-pole resonator (bandpass) for a sample-by-sample generator
const resonator = (rate) => { let y1 = 0, y2 = 0; return (x, f, q) => { const w = 2 * Math.PI * f / rate, r = Math.exp(-w / (2 * q)); const y = (1 - r) * x + 2 * r * Math.cos(w) * y1 - r * r * y2; y2 = y1; y1 = y; return y; }; };

/** Iron-shod wheels sliding sideways over packed earth: a low, even scrape with the ground's grit crunching through
 *  it at no fixed beat; two seconds, seamless when looped. Its level follows how fast the carriage is sliding
 *  (MedescisionSound.update), so it swells and fades with the drift rather than starting and stopping. */
export function medescisionSkidSamples(rate = 22050, seconds = 2, rand = Math.random) {
  const n = Math.floor(rate * seconds), fade = Math.floor(rate * 0.25);
  let lo = 0, lo2 = 0, crunch = 0;
  const body = resonator(rate);
  return seamless(n, fade, () => {
    const w = rand() * 2 - 1;
    lo = 0.93 * lo + 0.07 * w; lo2 = 0.8 * lo2 + 0.2 * lo; // (earth's rumble: well below the hiss of sandpaper)
    if (rand() < 18 / rate) crunch = 0.5 + rand() * 0.5; // (a stone or a rut under the tyre, now and then)
    crunch *= 0.996;
    const grain = body(w, 520 + rand() * 60, 2.2) * crunch;
    return lo2 * 2.4 + grain * 0.5;
  }).map((v) => Math.max(-1, Math.min(1, v * 0.9)));
}

/** The harpoon's rope running out: the drum spinning (a fast flutter, too fast to hear as beats), the line singing
 *  through the fairlead and whipping as it goes (a slow swell); two seconds, seamless. Played while the harpoon flies,
 *  louder and higher the further out it is, and while it reels home. */
export function medescisionZipSamples(rate = 22050, seconds = 2, rand = Math.random) {
  const n = Math.floor(rate * seconds), fade = Math.floor(rate * 0.2);
  const sing = resonator(rate), sing2 = resonator(rate), hum = resonator(rate);
  return seamless(n, fade, (i) => {
    const t = i / rate, w = rand() * 2 - 1;
    const flutter = 0.65 + 0.35 * Math.sin(2 * Math.PI * 36 * t); // the drum: 36 turns a second
    const lash = 0.75 + 0.25 * Math.sin(2 * Math.PI * 3 * t + 0.6 * Math.sin(2 * Math.PI * 0.5 * t)); // the line whipping
    const v = sing(w, 1150 * (1 + 0.04 * Math.sin(2 * Math.PI * 1.5 * t)), 6) * 1.3 + sing2(w, 2300, 9) * 0.5 + hum(w, 210, 3) * 0.9;
    return Math.max(-1, Math.min(1, v * flutter * lash * 0.9));
  });
}

/** How hard the tyres sound (0..1) for a slide this fast across the carriage (m/s), on the ground. */
export function medescisionSkidLevel(slip) {
  return Math.max(0, Math.min(1, (slip - 1.2) / 7));
}

/** Air rushing past: broadband noise, mostly low-mid, with slow gusting; seamless when looped (played faster and louder
 *  the faster the carriage moves). */
export function medescisionWindSamples(rate = 22050, seconds = 3, rand = Math.random) {
  const n = Math.floor(rate * seconds), out = new Float32Array(n);
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1; a = 0.97 * a + 0.03 * w; b = 0.8 * b + 0.2 * w;
    const t = i / rate, gust = 0.7 + 0.3 * Math.sin(2 * Math.PI * t / seconds) * Math.sin(2 * Math.PI * 2 * t / seconds + 1.3);
    const edge = Math.min(1, i / (rate * 0.05), (n - 1 - i) / (rate * 0.05));
    out[i] = edge * gust * (a * 1.6 + (b - a) * 0.22);
  }
  return out;
}

/** Infucision prepared: the chamber filling under pressure (1.6 s, played once). The liquid's note climbs as the
 *  chamber fills, the way a bottle's does, with bubbles chirping up through it and the pump straining beneath; steam
 *  hiss builds with the pressure; it ends in a valve's short pssht and the seal's click. */
export function medescisionInfusionSamples(rate = 22050, rand = Math.random) {
  const fill = 1.2, total = 1.6, n = Math.floor(rate * total), out = new Float32Array(n);
  // a resonator whose centre moves sample by sample (a two-pole bandpass)
  const res = () => { let y1 = 0, y2 = 0; return (x, f, q) => { const w = 2 * Math.PI * f / rate, r = Math.exp(-w / (2 * q)); const y = (1 - r) * x + 2 * r * Math.cos(w) * y1 - r * r * y2; y2 = y1; y1 = y; return y; }; };
  const pour = res(), pour2 = res();
  const bubbles = []; for (let at = 0.04; at < fill; at += 0.022 + rand() * 0.03) bubbles.push({ at, f: 0, amp: 0.25 + rand() * 0.35 });
  let hp = 0, prev = 0, phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, k = Math.min(1, t / fill), w = rand() * 2 - 1;
    const filling = t < fill ? Math.min(1, t / 0.06) : Math.max(0, 1 - (t - fill) / 0.08);
    const note = 320 + 880 * k ** 1.3; // the liquid's note: up as the chamber fills
    const swell = 0.55 + 0.9 * k; // the pressure building (and the resonator's own fall in level as it climbs, made up)
    let s = filling * swell * (pour(w, note, 9) * 1.1 * (note / 320) ** 0.5 + pour2(w, note * 2.02, 14) * 0.35);
    for (const b of bubbles) { const d = t - b.at; if (d >= 0 && d < 0.05) { const bf = note * (0.9 + b.amp * 0.6) * (1 + d * 6); s += filling * b.amp * Math.sin(2 * Math.PI * bf * d) * Math.exp(-d * 90) * 0.5; } }
    phase += 2 * Math.PI * (85 + 95 * k) / rate; s += filling * 0.07 * Math.sin(phase) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 11 * t));
    hp = 0.92 * (hp + w - prev); prev = w; // steam: high-passed noise
    const steam = t < fill ? 0.025 + 0.11 * k ** 2 * (0.85 + 0.15 * Math.sin(2 * Math.PI * 23 * t)) : 0;
    const valve = t >= fill ? 0.75 * Math.exp(-(t - fill) * 12) : 0;
    s += hp * (steam + valve);
    const c = t - (fill + 0.03); if (c >= 0) s += 0.3 * Math.exp(-c * 70) * (Math.sin(2 * Math.PI * 1850 * c) + 0.5 * Math.sin(2 * Math.PI * 2930 * c)); // the seal clicks
    const edge = Math.min(1, (n - 1 - i) / (rate * 0.04));
    out[i] = Math.max(-1, Math.min(1, s * edge * 0.55));
  }
  return out;
}

/** How loud and fast the rush of air plays at this speed (realistic: it builds with the speed itself, not with the hook
 *  catching; the hook is simply what takes it fastest). */
export function medescisionWindLevel(speed) {
  const k = Math.max(0, Math.min(1, (speed - 6) / 16));
  return { gain: 0.5 * k ** 1.6, rate: 0.75 + Math.min(0.7, speed / 34) };
}

/** The layer a Spearer thrust plays for what it met (its shik always plays): null for empty air, and for a
 *  projectile struck down (the interception's own clang is its event). */
export function spearerImpactSound(surface) {
  return { body: 'thrustBody', steel: 'thrustSteel', metal: 'thrustMetal', stone: 'thrustStone', wood: 'thrustWood', earth: 'thrustEarth' }[surface] ?? null;
}

/** What a carriage event sounds like (null: nothing). */
export function medescisionEventSound(event) {
  if (event?.type !== 'medescision') return null;
  switch (event.kind) {
    case 'harpoonLaunched': return event.payload ? 'twipLoaded' : 'twip';
    case 'harpoonEmbedded':
      if (event.targetKind === 'player') return 'hok';
      if (event.targetKind === 'machine') return 'stickMachine';
      // the ground under it (the point near the floor) or a wall
      return event.surface === 'ground' ? 'stickGround' : event.surface === 'wall' ? 'stickWall' : 'stickGround';
    case 'entrenched': return 'set';
    case 'vaulted': return 'heave';
    case 'tetherReleased': return event.reason === 'flung' ? null : 'letGo'; // (the fling's own sound lets it go)
    case 'leapt': return event.how === 'fling' ? 'flingOff' : event.how === 'right' ? 'land' : 'leap';
    case 'harpoonMissed': return 'slack';
    case 'tetherSevered': return 'snap';
    case 'harpoonRippedOut': return 'ripped';
    case 'slam': return 'slam';
    case 'collision': return event.outcome === 'push' ? null : 'ramHit';
    case 'patientAdmitted': return 'cradle';
    case 'patientFlung': return 'fling';
    case 'hullHit': case 'launcherHit': return 'hull';
    case 'infucisionPrepared': return 'infuse';
    case 'infucisionDelivered': return 'inject';
    case 'infucisionTether': return 'latch';
    case 'intercepted': return event.heavy ? 'interceptHeavy' : 'intercept';
    case 'parried': return 'parry';
    case 'spearerStarted': return 'spearerOn';
    case 'spearerEnded': return 'spearerOff';
    case 'harpoonDestroyed': return 'harpoonBroken';
    case 'launcherDown': return 'launcherDown';
    case 'launcherRestored': return 'catch';
    default: return null;
  }
}

export class MedescisionSound {
  constructor(engine) { this.engine = engine; this.loops = new Map(); this.seen = new Set(); this.buffers = new Map(); this.last = new Map(); this.skid = new Map(); this.active = false; }
  #place(p) { return spatialize(this.options?.listener, this.options?.yaw ?? 0, p); }
  play(kind, at, gain = 1) {
    if (!this.active || !this.engine?.running || !at) return;
    const place = this.#place(at);
    this.engine.play(medescisionRecipe(kind), { bus: 'sfx', pan: place.pan, gain: place.gain * gain });
  }
  #loop(key, kind, wanted, at, gain, rate = 1) {
    const live = this.loops.get(key);
    if (!wanted || !at) { live?.stop(0.08); this.loops.delete(key); return; }
    const place = this.#place(at), options = { bus: 'sfx', pan: place.pan, gain: place.gain * gain, rate, loop: true, attack: 0.05 };
    if (live) { live.place({ gain: options.gain, pan: options.pan, rate }); return; }
    if (!this.buffers.has(kind)) this.buffers.set(kind, this.engine.buffer(kind === 'skid' ? medescisionSkidSamples() : kind === 'wind' ? medescisionWindSamples() : kind === 'zip' ? medescisionZipSamples() : biByeLoopSamples(kind), 22050));
    const handle = this.engine.playBuffer(this.buffers.get(kind), options);
    if (handle) this.loops.set(key, handle);
  }
  /** Each frame: every carriage in the snapshot. Loops play for the carriages near enough to hear. */
  update(states, options) {
    this.options = options;
    this.active = Boolean(options.active && this.engine?.running && !this.engine?.muted);
    if (!this.active) { this.stop(); return; }
    const near = new Set();
    for (const s of states ?? []) {
      const at = { x: s.x, y: s.y, z: s.z }, d = options.listener ? Math.hypot(s.x - options.listener.x, s.z - options.listener.z) : 0;
      const prev = this.last.get(s.id);
      if (d < 40) {
        near.add(s.id);
        const live = s.mode !== 'DESTROYED', speed = Math.abs(s.speed ?? 0), h = s.harpoon ?? {};
        this.#loop(s.id + ':roll', 'roll', live && speed > 0.4 && s.grounded, at, 0.26, Math.max(0.5, speed / 4));
        // the tyres: as loud as the carriage is sliding sideways, eased in briskly and out slowly, so a drift swells and
        // fades (the sideways part of its velocity: right is (cos h, −sin h))
        const v = s.velocity ?? { x: 0, z: 0 }, hh = s.heading ?? 0, slip = Math.abs(v.x * Math.cos(hh) - v.z * Math.sin(hh));
        const step = Math.max(0, Math.min(0.1, (options.now ?? 0) - (prev?.now ?? (options.now ?? 0) - 1 / 60))) || 1 / 60;
        const wantSkid = live && s.grounded ? medescisionSkidLevel(slip) : 0, was = prev?.skid ?? 0;
        const skid = was + (wantSkid - was) * (1 - Math.exp(-step * (wantSkid > was ? 12 : 4)));
        this.skid.set(s.id, skid);
        this.#loop(s.id + ':skid', 'skid', skid > 0.02, at, 0.5 * skid ** 0.8, 0.85 + 0.25 * skid);
        // the rope running out after the harpoon (louder and higher the further it has gone), and running home
        const out = h.state === 'launched' ? Math.min(1, (h.length ?? (h.position ? Math.hypot(h.position.x - s.x, h.position.z - s.z) : 0)) / 22) : 0;
        this.#loop(s.id + ':zip', 'zip', live && (h.state === 'launched' || h.state === 'retracting'), at,
          h.state === 'launched' ? 0.16 + 0.36 * out : 0.2, h.state === 'launched' ? 0.8 + 0.45 * out : 1.3);
        // the air rushing past (heard from one's own carriage: from the outside a passing carriage is its wheels)
        const sp3 = Math.hypot(s.velocity?.x ?? 0, s.velocity?.y ?? 0, s.velocity?.z ?? 0), wind = medescisionWindLevel(sp3);
        this.#loop(s.id + ':wind', 'wind', live && s.id === options.mine && wind.gain > 0.005, at, wind.gain, wind.rate);
        // the winch: hauling in (the rope shortening while embedded) or reeling a spent harpoon home
        const hauling = h.state === 'embedded' && prev?.length != null && h.length < prev.length - 0.01;
        this.#loop(s.id + ':winch', 'ratchet', live && hauling, at, 0.2, 1);
        // the next harpoon seats
        if (prev?.state === 'reloading' && h.state === 'ready') this.play('catch', at, 0.8);
        // down again after a real flight (a leap, a ramp, a vault, a fling): heard by how fast it came down
        if (live && prev && prev.grounded === false && s.grounded && (options.now ?? 0) - (prev.airSince ?? options.now ?? 0) > 0.25)
          this.play('land', at, 0.35 + 0.65 * Math.max(0, Math.min(1, (-(prev.vy ?? 0) - 2) / 10)));
        // Spearer of Bad News: one shik for every thrust made since the last look (at most a few: a late frame does
        // not bunch a burst), and what each one met
        // (each stroke the room made since the last look, with what it met: at most three, so a late frame does not
        // bunch a burst into one loud moment)
        const sp = s.spearer;
        const fresh = prev?.seq != null ? (sp?.recent ?? []).filter((t) => t.seq >= prev.seq).slice(-3) : [];
        fresh.forEach((t, i) => {
          this.play('shik', at, i ? 0.5 : 0.62);
          const layer = spearerImpactSound(t.surface);
          if (layer) this.play(layer, t.point ?? at, i ? 0.55 : 0.68);
        });
      }
      this.last.set(s.id, { state: s.harpoon?.state, length: s.harpoon?.length, seq: s.spearer?.seq, hits: s.spearer?.hits, skid: this.skid.get(s.id) ?? 0, now: options.now,
        grounded: s.grounded !== false, vy: s.velocity?.y ?? 0, airSince: s.grounded === false ? (prev?.grounded === false ? prev.airSince : options.now) : null });
    }
    for (const key of [...this.loops.keys()]) if (!near.has(key.split(':')[0])) { this.loops.get(key)?.stop(0.08); this.loops.delete(key); }
    for (const id of [...this.last.keys()]) if (!(states ?? []).some((s) => s.id === id)) this.last.delete(id);
  }
  event(event, states, now) {
    const kind = medescisionEventSound(event);
    if (!kind || !this.active || Math.abs(now - (event.at ?? now)) > 1) return;
    const key = [event.kind, event.machineId, event.at, event.targetId].join(':');
    if (this.seen.has(key)) return;
    this.seen.add(key); if (this.seen.size > 160) this.seen.delete(this.seen.values().next().value);
    const s = (states ?? []).find((c) => c.id === event.machineId);
    const at = event.point ?? (['hok', 'stickGround', 'stickWall', 'stickMachine', 'set', 'slack', 'ripped', 'slam', 'harpoonBroken'].includes(kind) ? s?.harpoon?.position : null) ?? (s ? { x: s.x, y: s.y, z: s.z } : null);
    if (kind === 'infuse') { this.infuse(s ? { x: s.x, y: s.y, z: s.z } : at); return; }
    if (kind === 'inject') {
      // where it went in: the harpoon's head; the valve, then each element's own voice
      const where = event.point ?? s?.harpoon?.position ?? at;
      this.play('injectBase', where, 0.9);
      for (const k of new Set(event.loads ?? [])) { const layer = 'inject' + k[0].toUpperCase() + k.slice(1); if (medescisionRecipe(layer).tag === layer) this.play(layer, where, 0.8); }
      return;
    }
    if (kind === 'ramHit') { this.play(kind, event.point ?? at, 0.45 + 0.6 * Math.max(0, Math.min(1, ((event.speed ?? 0) - 4) / 10))); return; }
    this.play(kind, at, kind === 'stickGround' || kind === 'slam' ? 1 : 0.9);
    // a long run of rope snapping taut as the head bites: heard at the carriage, more the further it ran
    if (event.kind === 'harpoonEmbedded' && s) {
      const run = s.harpoon?.length ?? (s.harpoon?.position ? Math.hypot(s.harpoon.position.x - s.x, s.harpoon.position.z - s.z) : 0);
      if (run > 6) this.play('whip', { x: s.x, y: s.y, z: s.z }, 0.35 + 0.5 * Math.min(1, (run - 6) / 14));
    }
  }
  /** Infucision prepared at a carriage: the chamber filling (a one-shot buffer). */
  infuse(at, gain = 0.9) {
    if (!this.active || !this.engine?.running || !at) return;
    if (!this.buffers.has('infuse')) this.buffers.set('infuse', this.engine.buffer(medescisionInfusionSamples(), 22050));
    const place = this.#place(at);
    this.engine.playBuffer(this.buffers.get('infuse'), { bus: 'sfx', pan: place.pan, gain: place.gain * gain, loop: false });
  }
  stop() { for (const h of this.loops.values()) h.stop(0.06); this.loops.clear(); }
  dispose() { this.stop(); this.seen.clear(); this.buffers.clear(); this.last.clear(); this.skid.clear(); }
}
