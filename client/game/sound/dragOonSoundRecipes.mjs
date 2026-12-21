import { jitter, ring } from './soundRecipes.mjs';

const bed = (freq, decay, gain, { at = 0, attack = .003, hold = 0, sweepTo, filter = 'bandpass', q = .85 } = {}) =>
  ({ type: 'noise', filter, freq, q, attack, hold, decay, gain, at, sweepTo });
const weight = (freq, decay, gain, at = 0, slideTo = freq * .52) =>
  ({ type: 'tone', wave: 'sine', freq, slideTo: Math.max(23, slideTo), attack: .005, decay, gain, at });

/** Dry material layers feed the same courtyard mix as the other siege machines. */
export function dragOonRecipe(kind, { strength = .65, surface = 'earth', timing = .45 } = {}, rand = Math.random) {
  const plate = (freq, decay, gain, at = 0) =>
    ({ ...ring(rand, freq * jitter(rand, .11), { decay, gain, partials: 4, bright: .7 }), at });
  const weighty = (freq, decay, gain, at = 0) => weight(freq * jitter(rand, .07), decay, gain, at);
  const ratchet = (count, start, gap, gain) => Array.from({ length: count }, (_, i) =>
    bed(1250 * jitter(rand, .34), .043, gain * (.86 ** i), { at: start + gap * (i + .25 * rand()), q: 1.5 }));
  const growl = (at, decay, gain) => bed(364, decay, gain, { at, attack: .031, sweepTo: 155, q: .8 });
  const snap = (at = 0, gain = .21) => bed(2880, .07, gain, { at, sweepTo: 1250, q: 1.2 });
  const tap = (at = 0) => [snap(at, .23), plate(263, .19, .17, at + .006), weighty(108, .16, .24, at + .003)];
  let layers, reverb = .17;

  switch (kind) {
    // The rare air freshener (DRAG_OON_TUNING.spray.rareAerosolProbability): the can shaken up, its mixing ball
    // clacking end to end (the prep's 0.16 s, so the spray keeps its timing), then a household psst, a thin hiss
    // where the flame's roar would be (the 'aerosolHiss' loop), and the valve letting go
    case 'aerosol':
      layers = [0, .046, .092, .138].flatMap((at, i) => [
        bed((i % 2 ? 3350 : 4250) * jitter(rand, .06), .022, .30 - .02 * i, { at, attack: .001, q: 5.5 }),
        plate(i % 2 ? 1460 : 1780, .05, .07, at + .002)]);
      layers.push(plate(640, .19, .05, .004));
      reverb = .06;
      break;
    case 'aerosolPsst':
      layers = [bed(2650, .012, .20, { attack: .001, q: 3.2 }),
        bed(5600, .26, .36, { at: .006, attack: .012, filter: 'highpass', q: .9 })];
      reverb = .05;
      break;
    case 'aerosolStop':
      layers = [bed(5200, .07, .16, { filter: 'highpass', q: .9 }), bed(2300, .014, .17, { at: .05, attack: .001, q: 3.5 })];
      reverb = .05;
      break;
    case 'chargeEngage':
      layers = [...tap(), bed(680,.29,.30,{at:.035,attack:.035,sweepTo:278,q:2.1}),
        growl(.04,.30,.42), plate(192,.35,.10,.075)];
      break;
    case 'chargeRelease':
      layers = [plate(217,.14,.12), bed(460,.12,.22,{at:.02,sweepTo:760,q:1.8})];
      break;
    case 'launch':
      layers = [weighty(82,.34,.66), bed(169,.34,.65,{filter:'lowpass',q:.57,hold:.045}),
        bed(780,.30,.50,{at:.013,attack:.011,hold:.045,sweepTo:320}), snap(.007,.33),
        plate(178,.30,.20,.016), ...ratchet(5,.082,.037,.19)];
      reverb = .22;
      break;
    case 'land': {
      const hard = strength > .48;
      const debris = surface === 'stone' ? bed(2130,.18,.30,{at:.017,sweepTo:870,q:1.1})
        : surface === 'timber' ? bed(540,.24,.38,{at:.010,sweepTo:207,q:3.1})
        : bed(455,.23,.41,{at:.014,sweepTo:190,q:.62});
      layers = [weighty(hard ? 77 : 103,hard ? .36 : .2,.62),
        bed(154,.27,.49,{filter:'lowpass',q:.68}), plate(214,.40,hard ? .27 : .16,.006),
        debris, bed(490,.20,.30,{at:.045,sweepTo:177,q:2.4}),
        ...ratchet(hard ? 6 : 3,.069,.042,.21)];
      if (hard) {
        // Fast ground slap above the low hit keeps the landing audible on small speakers.
        layers.push(bed(1280,.16,.35 + .24 * strength,{attack:.001,sweepTo:360,q:.75}),
          weighty(54,.43,.40 + .24 * strength,.012));
      }
      if (strength > .79) layers.push(plate(123,.55,.13,.026), growl(.029,.43,.28));
      reverb = surface === 'stone' ? .26 : .14;
      break;
    }
    case 'sprayPrep':
      layers = [bed(787,.085,.28,{q:2.4,sweepTo:394}), plate(282,.15,.13,.006)];
      break;
    case 'spraySnap':
      layers = [bed(4700,.079,.34,{sweepTo:1700,q:1.65}), bed(1640,.11,.27,{at:.012,sweepTo:450})];
      break;
    case 'sprayIgnite':
      layers = [bed(1240,.18,.51,{attack:.005,sweepTo:510}), weighty(131,.15,.32), plate(338,.16,.10)];
      break;
    case 'sprayOff':
      layers = [bed(1550,.18,.24,{sweepTo:460}), plate(304,.14,.09,.065)];
      break;
    case 'flightIgnite':
    case 'flightResume':
      layers = [weighty(kind === 'flightIgnite' ? 85 : 92,.30,.61), growl(0,.38,.63),
        bed(471,.30,.50,{at:.018,attack:.017,hold:.085,sweepTo:206}), ...tap(.022)];
      reverb = .28;
      break;
    case 'flightPause':
      layers = [bed(864,.28,.39,{sweepTo:245,q:1.45}), plate(188,.24,.15,.052)];
      break;
    case 'flightEnd':
      layers = [growl(0,.28,.38), bed(520,.20,.24,{at:.061,sweepTo:245}), plate(151,.32,.14,.091)];
      break;
    case 'steam':
      layers = [...tap(), bed(5520,.25 + strength * .18,.61,{at:.033,attack:.012,hold:.10,sweepTo:2970,filter:'highpass'}),
        bed(2490,.40 + strength * .23,.64,{at:.098,attack:.054,hold:.08,sweepTo:1050,q:.5}),
        bed(438,.35 + strength * .23,.47,{at:.155,attack:.065,sweepTo:184,q:.6})];
      reverb = .23;
      break;
    case 'campClose':
      layers = [weighty(117,.26,.36), bed(622,timing*.70,.34,{at:.026,attack:.054,sweepTo:235,q:2.4}),
        plate(159,.32,.19,timing*.32), ...ratchet(3,timing*.45,.049,.17)];
      break;
    case 'campLatch':
      layers = [...tap(), ...tap(.071), weighty(76,.24,.34,.10)];
      break;
    case 'campIgnite':
      layers = [bed(726,.31,.36,{attack:.013,sweepTo:371,hold:.04}),growl(.01,.30,.40)];
      break;
    case 'campSizzle':
      layers = [bed(2350,.35,.33,{sweepTo:689,hold:.06}), bed(460,.20,.22,{at:.044,sweepTo:214})];
      break;
    case 'campOpen':
      layers = [...tap(), ...ratchet(3,.055,.039,.19), bed(387,timing*.65,.35,{at:.10,attack:.053,sweepTo:699,q:2.3}),
        weighty(137,.22,.24,timing*.68)];
      break;
    case 'campSettle':
      layers = [weighty(90,.21,.32), plate(221,.24,.14,.02), ...ratchet(3,.028,.044,.11)];
      break;
    case 'brimmingEngage':
      layers = [plate(181,.33,.18), growl(.04,.56,.52), bed(551,.46,.38,{at:.08,attack:.14,sweepTo:707,q:2.2})];
      break;
    case 'razeStart':
      layers = [...tap(), bed(1090,.28,.32,{at:.065,sweepTo:550,q:1.3,hold:.10}), growl(.079,.32,.33)];
      break;
    case 'razeRelease':
      layers = [bed(540,.43,.48,{attack:.029,sweepTo:166,q:1.05}), plate(239,.25,.19,.070)];
      break;
    case 'razeIgnite':
      layers = [weighty(101,.25,.60), bed(490,.48,.57,{attack:.01,hold:.10,sweepTo:238}),
        bed(1370,.34,.43,{at:.04,sweepTo:521}), bed(660,.69,.27,{at:.23,hold:.47,sweepTo:399})];
      reverb = .25;
      break;
    case 'riteCommit':
      layers = [weighty(124,.26,.33), plate(206,.44,.19), growl(.045,.29,.23)];
      break;
    case 'riteAscend':
      layers = [weighty(67,.50,.69), growl(0,.70,.62), bed(374,.58,.60,{at:.028,attack:.019,hold:.22,sweepTo:162}),
        bed(1130,.48,.48,{at:.052,hold:.15,sweepTo:481}), plate(142,.47,.21,.057), ...ratchet(5,.21,.092,.17)];
      reverb = .30;
      break;
    case 'wreck':
    case 'riteRupture': {
      const rite = kind === 'riteRupture';
      layers = [weighty(rite ? 55 : 69,rite ? .85 : .57,.69), snap(.008,.49), plate(147,.77,.32,.015),
        bed(278,.67,.64,{at:.022,sweepTo:112,hold:rite ? .20 : .09,q:.55}),
        bed(830,.57,.41,{at:.047,sweepTo:280}), ...ratchet(7,.17,.078,.29)];
      if (rite) layers.push(growl(.23,1.45,.49), plate(96,1.45,.23,.17), ...ratchet(5,.57,.16,.19));
      reverb = rite ? .47 : .34;
      break;
    }
    case 'wheelFail':
      layers = [weighty(92,.26,.52), bed(617,.27,.49,{sweepTo:280}), plate(154,.30,.17,.019), ...ratchet(6,.044,.038,.21)];
      break;
    case 'driveFail':
      layers = [...tap(), bed(810,.35,.47,{at:.04,sweepTo:187,q:2.9}), ...ratchet(6,.05,.05,.22)];
      break;
    case 'cannonFail':
      layers = [plate(294,.43,.28), bed(1640,.27,.43,{at:.04,sweepTo:626}), ...ratchet(4,.034,.041,.22)];
      break;
    case 'wheelHit':
      layers = [weighty(138,.16,.35), bed(740,.11,.29,{sweepTo:360}), ...ratchet(3,.016,.025,.15)];
      break;
    case 'cannonHit':
      layers = [snap(), plate(405,.27,.23), plate(268,.24,.11,.021)];
      break;
    default:
      layers = [snap(), plate(244,.26,.19), weighty(108,.13,.34)];
      break;
  }
  return { tag: 'dragoon-' + kind, layers, reverb };
}

export const DRAG_OON_LOOP_RATE = 22050;
// The frequency bands describe different physical sources, rather than using
// a single pitched pressure loop for every running ability.
const LOOP = {
  furnace: { seconds: 5.7, low: 95, body: 380, detail: 1400, bass: .61, flow: .24, air: .05, beating: .21, pulse: 0 },
  roll:     { seconds: 6.2, low: 135, body: 580, detail: 1900, bass: .36, flow: .38, air: .11, beating: .33, pulse: 8.3 },
  charge:   { seconds: 7.4, low: 148, body: 635, detail: 2320, bass: .52, flow: .4, air: .10, beating: .27, pulse: 2.4, whistle: 174 },
  spray:    { seconds: 6.3, low: 182, body: 1160, detail: 3300, bass: .31, flow: .69, air: .24, beating: .26, pulse: 0 },
  thruster: { seconds: 7.6, low: 104, body: 515, detail: 2080, bass: .72, flow: .54, air: .21, beating: .28, pulse: 0 },
  gale:     { seconds: 5.3, low: 215, body: 920, detail: 1750, bass: .07, flow: .52, air: .22, beating: .37, pulse: 0 },
  kettle:   { seconds: 6.2, low: 135, body: 590, detail: 2620, bass: .39, flow: .34, air: .23, beating: .28, pulse: 8.6, whistle: 728, kettle: true },
  pressure: { seconds: 6.5, low: 119, body: 730, detail: 2290, bass: .56, flow: .44, air: .17, beating: .54, pulse: 3.6, whistle: 153 },
  camp:     { seconds: 7.1, low: 165, body: 660, detail: 3150, bass: .39, flow: .39, air: .19, beating: .30, pulse: 5.3 },
  raze:     { seconds: 5.4, low: 119, body: 560, detail: 2100, bass: .38, flow: .47, air: .19, beating: .38, pulse: 4.2 },
  // the air freshener's spray: all hiss, no roar (no bass or body, barely any churn)
  aerosolHiss: { seconds: 5.1, low: 1200, body: 3900, detail: 7600, bass: 0, flow: .16, air: 1.05, beating: .05, pulse: 0 },
  rite:     { seconds: 8.4, low: 91, body: 625, detail: 2780, bass: .78, flow: .61, air: .23, beating: .39, pulse: 2.7 },
};

/** Seam wrapped turbulent noise, with irregular knocks on mechanical loops. */
export function dragOonLoopSamples(kind, rand = Math.random, rate = DRAG_OON_LOOP_RATE) {
  const p = LOOP[kind];
  const length = Math.floor(p.seconds * rate);
  const overlap = Math.floor(.18 * rate);
  const samples = new Float32Array(length + overlap);
  const coeff = freq => 1 - Math.exp(-2 * Math.PI * freq / rate);
  const slowK = coeff(3.3), lowK = coeff(p.low), bodyK = coeff(p.body), airK = coeff(p.detail);
  const ringFall = Math.exp(-30 / rate);
  let lumpy = 0, low = 0, mid = 0, top = 0, nextTick = 0, tickAt = -1, knock = 0, phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const n = rand() * 2 - 1;
    lumpy += slowK * (n - lumpy);
    low += lowK * (n - low);
    mid += bodyK * (n - mid);
    top += airK * (n - top);
    if (p.pulse && i >= nextTick) {
      nextTick = i + Math.floor(rate * (.45 + rand() * 1.10) / p.pulse);
      tickAt = i;
      knock = .10 + rand() * .15;
    }
    knock *= ringFall;
    const t = i / rate;
    const churn = 1 + p.beating * (.58 * Math.sin(t * 8.17 + 37 * lumpy) + .42 * Math.sin(t * 17.3));
    const turbulence = (low * p.bass * 2.1 + (mid - low) * p.flow + (top - mid) * p.air) * churn;
    const metal = knock * (Math.sin((i - tickAt) * 2 * Math.PI * 223 / rate) * .51 + (top - mid) * .56);
    phase += p.whistle ? 2 * Math.PI * p.whistle * (1 + lumpy * (p.kettle ? 1.3 : 3.4)) / rate : 0;
    const strain = p.whistle ? Math.sin(phase) * .038 * churn : 0;
    // A vent whistle has a soft harmonic and breath flutter. The low roll
    // and irregular bubble knocks remain audible underneath it.
    const steam = p.kettle
      ? (.137 * Math.sin(phase) + .038 * Math.sin(2 * phase)) * (churn + 5.2 * lumpy) : 0;
    samples[i] = Math.tanh(turbulence * 1.45 + metal + strain + steam) * .74;
  }
  for (let i = 0; i < overlap; i++) {
    const blend = i / overlap;
    samples[i] = samples[length + i] * (1 - blend) + samples[i] * blend;
  }
  return samples.subarray(0, length);
}
