import { CHAMPION_SWING } from '../../../shared/src/champion.mjs';

// One transient per cut. Air under the edge gives the blade direction,
// a short, inharmonic scrape gives it steel even when it misses.
const air = (freq, sweepTo, q, attack, decay, gain, at = 0) =>
  ({ type:'noise', filter:'bandpass', freq, sweepTo, q, attack, decay, gain, at });
const edge = (freq, slideTo, decay, gain) =>
  ({ type:'tone', wave:'triangle', freq, slideTo, attack:.002, decay, gain, at:.009 });

export function flurrySlash(index) {
  switch(index) {
    case 0: // right — broad, low, tearing across the guard
      return [air(690,230,.74,.009,.114,1.35), air(3350,720,1.8,.005,.079,1.47),
        air(6700,2700,2,.002,.038,.52,.008), edge(440,116,.076,.34)];
    case 1: // left — a short, dry backsnap
      return [air(850,3800,1.4,.013,.066,1.52), air(5200,1310,2,.003,.061,1.64),
        air(1300,510,1,.004,.062,.87,.014), edge(710,260,.052,.25)];
    case 2: // around — a longer, hollow swish behind a serrated attack
      return [air(1290,390,.78,.012,.132,1.19), air(4200,730,2.7,.007,.117,1.53),
        air(7600,2100,1.8,.002,.048,.83), edge(940,440,.088,.23)];
    case 3: // up — a narrow rising whistle opens into a bright hiss
      return [air(1260,6100,1.45,.01,.124,1.38), air(6400,2700,2,.004,.085,1.58),
        air(460,1830,.84,.008,.082,.92), edge(720,2180,.108,.23)];
    default: throw new RangeError('Unknown flourish cut');
  }
}

// Queue the four strokes in a single Web Audio call. If the first packet
// arrived late, recover a little phase without crushing the first two cuts.
export function flurrySound(first = 0, late = 0) {
  const { interval, cuts } = CHAMPION_SWING;
  const layers = [], panPath = [];
  const side = [.52,-.48,.35,0];
  for (let i = first; i < cuts; i++) {
    const at = Math.max(0,(i-first)*interval - Math.min(.032,Math.max(0,late)));
    panPath.push([at,side[i]], [at+.093, i===2 ? -.46 : -side[i]*.45]);
    for (const layer of flurrySlash(i)) layers.push({...layer,at:at+(layer.at??0)});
  }
  return {layers,panPath,reverb:.055};
}
