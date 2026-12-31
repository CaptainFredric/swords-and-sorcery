// The Sunder's and the Blister Ballet's marks, each doing what the knight is doing. (The Disaster's is a picture of its
// own: disasterTile.mjs, whose frame, shade and meter line the Sunder's shares.)
//
// Sunder: a slab of iron with the sword driven into it. As it is begun rust takes hold, and every slam sends another
// crack out from the point, spreads the rust and pushes the pieces further apart; the last ones knock the corners out.
// Drawn once: `--slams` is written on the tile, and CSS (ultimateTiles.css) does the rest.
//
// Blister Ballet: the mark turns as fast as the knight does, and the same way.

export const SLAMS_SHOWN = 8;
const POINT = [50, 71];
const at = (deg, r) => [POINT[0] + Math.cos(deg * Math.PI / 180) * r, POINT[1] - Math.sin(deg * Math.PI / 180) * r];
const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
// where the cracks run, in the order they come: [degrees, how it wanders]
const CRACKS = [[212, 4], [338, -5], [152, 5], [27, -4], [262, 3], [118, -4], [64, 5]];
const wander = ([deg, bend]) => [[0, 0], [bend, 17], [-bend * 0.8, 33], [bend * 0.9, 52], [0, 80], [0, 125]].map(([d, r]) => at(deg + d, r));
const ROUND = CRACKS.map((c, i) => ({ c, i })).sort((a, b) => a.c[0] - b.c[0]);

// what is left between one crack and the next: a piece of the slab, cut to two faces, with its own rust
const pieces = ROUND.map(({ c }, i) => {
  const next = ROUND[(i + 1) % ROUND.length].c, to = next[0] + (i === ROUND.length - 1 ? 360 : 0), mid = (c[0] + to) / 2;
  const near = wander(c), far = wander([to, next[1]]).reverse(), [ox, oy] = [Math.cos(mid * Math.PI / 180), -Math.sin(mid * Math.PI / 180)];
  const face = `M${near.map(p).join('L')}L${p(at(mid, 150))}L${far.map(p).join('L')}z`, blot = (d, r, size) => { const [x, y] = at(mid + d, r); return `M${[0, 1, 2, 3, 4, 5].map((k) => { const a = k * 60 + d * 7, s = size * (k % 2 ? 0.72 : 1.1); return `${(x + Math.cos(a * Math.PI / 180) * s).toFixed(1)} ${(y + Math.sin(a * Math.PI / 180) * s * 0.8).toFixed(1)}`; }).join('L')}z`; };
  return `<g class="slab" style="--x:${ox.toFixed(2)};--y:${oy.toFixed(2)};--n:${i}"><path class="iron" d="${face}"/><path class="${i % 2 ? 'shade' : 'shine'}" d="M${p(at(mid, 0))}L${near.map(p).join('L')}L${p(at(mid, 150))}z"/>`
    + `<path class="rust" style="--i:${i % 3 - 1}" d="${blot(-9, 47, 13)}"/><path class="rust deep" style="--i:${i % 4 + 1}" d="${blot(10, 30, 9)}${blot(3, 66, 12)}"/><path class="rust pale" style="--i:${i % 3 + 2}" d="${blot(-13, 43, 6)}${blot(-5, 57, 4)}"/></g>`;
}).join('');
const cracks = CRACKS.map((c, i) => {
  const run = wander(c), [bx, by] = run[2], branch = `M${p([bx, by])}L${p(at(c[0] + (i % 2 ? 17 : -17), 46))}L${p(at(c[0] + (i % 2 ? 22 : -22), 58))}`, d = `M${run.map(p).join('L')}${branch}`;
  return `<g class="crack" style="--i:${i}"><path class="gap" d="${d}"/><path class="hot" d="M${run.slice(0, 4).map(p).join('L')}"/></g>`;
}).join('');

// the greater one: the furrow the point is dragged round in, alight, and the light it strikes up out of the ground
const ray = (deg, wide, far) => `M${p(at(deg - wide, 4))}L${p(at(deg - wide, far))}L${p(at(deg + wide, far))}L${p(at(deg + wide, 4))}z`;
const LIGHT = `<path class="rays" d="${[8, 41, 74, 106, 139, 172, 205, 335].map((d, i) => ray(d, i % 2 ? 4 : 6.500, 120)).join('')}"/>`
  + '<ellipse class="glow" cx="50" cy="73" rx="41" ry="15"/><ellipse class="furrow" cx="50" cy="73" rx="41" ry="15"/><path class="furrow hot" d="M9.500 70C13 61.500 30 57.600 52 58"/>';
/** The slab and the sword, for the face of the tile or button. great: as Endhance makes it. */
export const sunderArt = ({ great = false } = {}) => `<svg class="disaster-art sunder-art${great ? ' greater' : ''}" viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect class="under" width="100" height="100"/><g class="slabs">${pieces}${cracks}</g>${great ? LIGHT : ''}`
  + '<rect class="unearned" width="100" height="100"/><path class="earned" d="M0 0H100"/>'
  + '<g class="great"><path class="edge" d="M46.500 8h7v17H70v7H58.500l-1.500 32L50 76l-7-12-1.500-32H30v-7h16.500z"/><path class="blade" d="M41.500 32h17L57 64 50 76 43 64z"/><path class="facet" d="M50 32h8.500L57 64 50 76z"/><path class="fuller" d="M50 34v31"/>'
  + '<path class="guard" d="M30 25h40v7H30z"/><path class="grip" d="M47 13h6v12h-6z"/><path class="guard" d="M45.500 7h9v6h-9z"/><path class="notch" d="m57.900 44-3.400 2.200 3.200 2.300zM43 58l3 1.500-2.700 2.200z"/></g></svg>';

let slams = 0;
/** One of my slams has struck the ground. */
export function slamStruck() { slams = Math.min(SLAMS_SHOWN, slams + 1); }

/** Keep a tile or button that carries Sunder painted: whole until it is begun, then worse with every slam. */
export function dressSunder(host, { carried, active = false }) {
  if (!carried) { if (host.dataset.slams !== undefined) { delete host.dataset.slams; host.style.removeProperty('--slams'); } return; }
  if (!active) slams = 0;
  const shown = active ? String(slams + 1) : '0', before = host.dataset.slams;
  if (before === shown) return;
  host.dataset.slams = shown;
  host.style.setProperty('--slams', shown);
  // (each slam jolts the slab once)
  if (before !== undefined && Number(shown) > Math.max(1, Number(before))) host.querySelector('.slabs')?.animate?.([{ transform: 'none' }, { transform: 'translateY(3px)' }, { transform: 'translateY(-1px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
}

/** Revolutions a second the knight is making now (and which way round, seen from above): 0 when not dancing. */
export function balletTurns(state, serverNow) {
  if (state?.id !== 'vortex' || state.phase !== 'active' || !(serverNow < state.until)) return 0;
  return Number.isFinite(state.rate) ? state.rate / (2 * Math.PI) : 3.25;
}

/** Turn the mark with the knight: `turns` revolutions a second. It is brought up to speed, and runs down when they stop. */
export function spinMark(host, turns, { still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false } = {}) {
  const mark = host.querySelector('svg:not(.disaster-art)'), spin = host.ballet;
  if (spin && (spin.mark !== mark || still)) { spin.motions.forEach((m) => m.cancel()); host.ballet = null; }
  if (still || !mark?.animate) return;
  if (!host.ballet) {
    if (!turns) return;
    // (the wind's mark is a funnel seen from the side: it is its bands that go round, not the whole of it)
    const funnel = host.dataset.danced === 'gale', forever = { duration: 1000, iterations: Infinity };
    const motions = funnel ? [...mark.querySelectorAll('path[fill="none"]')].map((band) => { band.style.strokeDasharray = '9 3'; return band.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: -24 }], forever); })
      : [mark.animate([{ rotate: '0deg' }, { rotate: '-360deg' }], forever)];
    host.ballet = { mark, motions, rate: 0 };
  }
  const now = host.ballet;
  now.rate += (turns - now.rate) * (turns ? 0.2 : 0.06);
  if (!turns && Math.abs(now.rate) < 0.12) {
    now.motions.forEach((m) => m.cancel()); for (const band of mark.querySelectorAll('path[fill="none"]')) band.style.strokeDasharray = '';
    host.ballet = null; return;
  }
  for (const m of now.motions) m.playbackRate = now.rate;
}
