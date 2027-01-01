import { CHAMPION_SWING } from '../../../shared/src/champion.mjs';

// Draw a narrow metallic ring out of each air sweep. Slightly detuned
// partials decay at different rates so the edge sings without an impact.
const air = (freq, sweepTo, q, attack, decay, gain, at = 0) =>
  ({ type:'noise', filter:'bandpass', freq, sweepTo, q, attack, decay, gain, at });
const ring = (freq, gain, decay, at) =>
  ({ type:'tone', wave:'sine', freq, slideTo:freq*.978, attack:.006, decay, gain, at });

export function flurrySlash(index) {
  const pitch=[1090,1540,1090][index];
  if (!pitch) throw new RangeError('Unknown flourish cut');
  const high=index===1;
  return [
    air(high?560:1200,high?3300:320,.8,.014,index===2 ? .122:.093,1.03),
    air(high?5300:4150,high?1900:860,1.45,.007,.081,1.05),
    air(pitch*1.8,pitch*3.4,2.1,.016,.052,.52,.006),
    ring(pitch,high ? .39:.43,index===2 ? .218:.198,.009),
    ring(pitch*1.007,.19,.158,.012),
    ring(pitch*2.37,.14,.126,.015),
    ring(pitch*3.86,.066,.082,.018)
  ];
}

// Queue the three strokes in a single Web Audio call. If the first packet
// arrived late, recover a little phase without crushing the first two cuts.
export function flurrySound(first = 0, late = 0) {
  const { interval, cuts } = CHAMPION_SWING;
  const layers = [], panPath = [];
  const side = [.52,-.48,.35];
  for (let i = first; i < cuts; i++) {
    const at = Math.max(0,(i-first)*interval - Math.min(.032,Math.max(0,late)));
    panPath.push([at,side[i]], [at+.093, i===2 ? -.46 : -side[i]*.45]);
    for (const layer of flurrySlash(i)) layers.push({...layer,at:at+(layer.at??0)});
  }
  return {layers,panPath,reverb:.055};
}
