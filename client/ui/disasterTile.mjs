// All-Natural Disaster's mark is a puzzle: five panes round the sword, one for each element, dark until it is gathered.
// Half an infusion sets its pane in; the whole of it wakes it, and it spills out over the frame (fire sheds embers, frost
// shivers, wind goes round, lightning crackles, steel plates the edge). With all five in, the lead between them turns to
// gold; with all five whole, the picture is finished. Drawn once and moved by CSS (disasterTile.css) from the tiers
// written on it, so nothing here runs from frame to frame.
import { ONE_HIT_ELEMENTS, normalizeInfusions } from '../../shared/src/oneHitInfusions.mjs';

export const ELEMENT_NAMES = Object.freeze({ fire: 'Fire', frost: 'Frost', gale: 'Gale', lightning: 'Lightning', steel: 'Steel' });
const TIER_WORDS = Object.freeze(['', 'partial', 'full']);

/** What a knight's Disaster has in it: what they have gathered, or, once it is begun, what it was begun with. */
export function gatheredElements(local) {
  const state = local?.ultimateState?.id === 'one_hit_of_wonders' ? local.ultimateState : null;
  return normalizeInfusions(state?.oneHit?.tiers ?? state?.preparedTiers ?? local?.practiceOneHit?.stages ?? local?.oneHitInfusions);
}

/** The same, as a list to be read out: [{ element, name, tier }], only those gathered. */
export const gatheredList = (tiers) => ONE_HIT_ELEMENTS.filter((e) => tiers[e] > 0).map((element) => ({ element, name: ELEMENT_NAMES[element], tier: tiers[element] }));
export const gatheredWords = (tiers) => gatheredList(tiers).map((g) => `${g.name}, ${TIER_WORDS[g.tier]}`).join('; ');

// each element's own mark, in a box 20 across about its middle
const GLYPHS = {
  fire: '<path class="lit" d="M.6-9.6C1.2-5 7-3.400 7 2.600A7 7 0 0 1-7 2.600C-7-.4-5.400-2.400-3.800-4c.2 1.600.8 2.400 1.600 2.900C-2.400-4.600-1.200-7.200.6-9.600z"/><path class="deep" d="M.4-1.400C.8.8 3.200 1.600 3.200 4.400a3.200 3.200 0 0 1-6.400 0C-3.200 2.200-1 1.400.4-1.400z"/>',
  frost: '<path class="line" d="M0-9V9M-7.800-4.500 7.800 4.500M-7.800 4.500 7.800-4.500M-2.600-7.400 0-5l2.600-2.400M-2.600 7.400 0 5l2.600 2.400M-7.700-1.500-4.400-2.500-5.200-5.900M7.700 1.500 4.400 2.500 5.200 5.900M-7.700 1.500-4.400 2.500-5.200 5.900M7.700-1.500 4.400-2.500 5.200-5.900"/>',
  gale: '<path class="line" d="M-8.500-7.500H8.500M-6.500-3.300H7.500M-3.800.9H5.600M-1.600 5H4M.6 9H2.600"/>',
  lightning: '<path class="lit" d="M2.600-10-6.400 1.600H-.8L-3 10 6.600-2.600H1z"/>',
  steel: '<path class="lit" d="M-6.400-8C-3-6.700 3-6.700 6.400-8L8.400-3.500 6.600-1.500 5.600 7.400C2 9.400-2 9.400-5.600 7.400L-6.600-1.500-8.400-3.500z"/><path class="deep line" d="M0-6V8M-5.400 2.200C-2 .8 2 .8 5.400 2.200"/>',
};
export const elementGlyph = (element) => `<svg viewBox="-11 -11 22 22" aria-hidden="true">${GLYPHS[element]}</svg>`;

// where each pane lies round the sword (degrees, anticlockwise from the right): the bolt above, the wind to its right, and so on
const MIDDLE = { lightning: 90, frost: 162, fire: 234, steel: 306, gale: 18 };
const at = (deg, r, x = 50, y = 50) => [x + Math.cos(deg * Math.PI / 180) * r, y - Math.sin(deg * Math.PI / 180) * r];
const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
// one seam, from the sword out: straight, with a knob to it, as a jigsaw's (out: from the middle outward, else back in)
const seam = (deg, out) => (out
  ? `L${p(at(deg, 25))}A4.700 4.700 0 1 0 ${p(at(deg, 32))}L${p(at(deg, 78))}`
  : `L${p(at(deg, 32))}A4.700 4.700 0 1 1 ${p(at(deg, 25))}L50 50`);
const pane = (mid) => `M50 50${seam(mid - 36, true)}L${p(at(mid, 96))}L${p(at(mid + 36, 78))}${seam(mid + 36, false)}z`;
const seams = Object.values(MIDDLE).map((mid) => `M${p(at(mid - 36, 10))}${seam(mid - 36, true)}`).join('');

// what lies in a pane behind its mark
const GROUNDS = {
  fire: '<path class="grain" d="M8 96c2-10 9-12 8-22 6 5 8 11 7 17 5-4 6-9 5-15 7 6 10 13 9 24z"/>',
  frost: '<path class="grain" d="M0 20 14 34 6 48 20 58M14 34 30 30M6 48-4 52M30 30 34 18"/>',
  gale: '<path class="grain" d="M66 24c14-3 24 2 36 0M68 58c12 4 22-2 36 1M84 14c8 2 12 0 18 2"/>',
  lightning: '<path class="grain" d="M22 4C30-1 38 9 48 4s16 6 26 0 14 2 20 0V-6H20z"/>',
  steel: '<path class="grain" d="M56 76 100 70M62 92 100 86"/>',
};
// the pane is cut, as everything here is: a darker facet to one side, a lighter to the other
const facet = (from, to, near, far) => `M${p(at(from, near))}L${p(at(from, far))}L${p(at(to, far))}L${p(at(to, near * 1.500))}z`;
const facets = (mid) => `<path class="shade" d="${facet(mid + 35, mid + 9, 6, 90)}"/><path class="shine" d="${facet(mid - 35, mid - 14, 6, 90)}"/>`;
const spots = (n, of) => Array.from({ length: n }, (_, i) => of(i)).join('');

// who comes through it when it is a Disasterpiece: his helm, the visor alight
const HELM = '<path class="edge" d="M50 16l5 9 17 8 3 21-6 20-19 11-19-11-6-20 3-21 17-8z"/><path class="helm" d="M50 24 71 33.500l3 20.500-6 19L50 84 32 73l-6-19 3-20.500z"/><path class="helm dark" d="M50 24 71 33.500l3 20.500-6 19L50 84z"/><path class="crest" d="M50 14l5.500 11-2.500 21h-6l-2.500-21z"/>'
  + '<path class="slot" d="M30 48.500 45 52v5L33 55.500zM70 48.500 55 52v5l12-1.500zM47.500 55h5L51.500 76h-3z"/>';
/** The picture itself, for the face of the tile or button. great: as Endhance makes it. */
export function disasterArt({ great = false } = {}) {
  const panes = ONE_HIT_ELEMENTS.map((e) => {
    const [x, y] = at(MIDDLE[e], 33), [ox, oy] = at(MIDDLE[e], 46, 0, 0);
    return `<g class="pane ${e}" style="--ox:${ox.toFixed(1)}px;--oy:${oy.toFixed(1)}px"><g class="alive"><path class="glass" d="${pane(MIDDLE[e])}"/>${facets(MIDDLE[e])}${GROUNDS[e]}<g class="mark" transform="translate(${p([x, y])}) scale(.95)"><g>${GLYPHS[e]}</g></g></g></g>`;
  }).join('');
  return `<svg class="disaster-art${great ? ' greater' : ''}" viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${panes}`
    + `<path class="lead" d="${seams}"/><path class="lead gilt" d="${seams}"/><rect class="unearned" width="100" height="100"/><path class="earned" d="M0 0H100"/>`
    + `<g class="hub"><path class="rays" d="${spots(10, (i) => `M50 48L${p(at(i * 36 + 14, 74, 50, 48))}L${p(at(i * 36 + 22, 74, 50, 48))}z`)}"/>`
    + (great ? HELM : '<path class="edge" d="M50 27a3.800 3.800 0 0 1 2 7v5.500h9.500v4.500H54v26L50 77l-4-7V44h-7.500v-4.500H48V34a3.800 3.800 0 0 1 2-7z"/><path class="sword" d="M50 27a3.800 3.800 0 0 1 2 7v5.500h9.500v4.500H54v26L50 77l-4-7V44h-7.500v-4.500H48V34a3.800 3.800 0 0 1 2-7z"/><path class="fuller" d="M50 45v24"/>') + '</g></svg>';
}

// a point on the frame (or `away` beyond it) in the direction `deg` from its middle: a tile 100 by 122, or a round button
const RECT = { w: 100, h: 122 };
function frame(deg, away, round) {
  if (round) return at(deg, 50 + away);
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), x = RECT.w / 2 + away, y = RECT.h / 2 + away;
  const r = Math.min(Math.abs(c) > 1e-6 ? x / Math.abs(c) : Infinity, Math.abs(s) > 1e-6 ? y / Math.abs(s) : Infinity);
  return [RECT.w / 2 + c * r, RECT.h / 2 - s * r];
}
const along = (from, to, n, of) => spots(n + 1, (i) => `${i ? 'L' : 'M'}${p(of(from + (to - from) * i / n, i))}`);

/** What spills out over the frame, once an element is whole. round: about a phone's round button. */
export function disasterAura({ round = false } = {}) {
  const on = (deg, away = 0) => frame(deg, away, round), jag = [0, 5, -2, 7, 1, 6, -3, 4, 0];
  const bolt = (from, to, turn) => `<path d="${along(from, to, 8, (d, i) => on(d, jag[(i + turn) % 9]))}"/>`;
  // a crystal: rooted on the frame, `long` out from it, leaning `lean` degrees off square
  const crystal = ([deg, long, wide, lean]) => { const [x, y] = on(deg, -1.500), tip = at(180 + lean, long, x, y); return `<path d="M${p([x, y - wide])}L${p(tip)}L${p([x, y + wide])}z"/><path class="shine" d="M${p([x, y - wide])}L${p(tip)}L${p([x, y - wide * .1])}z"/>`; };
  // the wind goes all the way round, swelling out and in
  const wind = (away, turn, swell) => { const [cx, cy] = round ? [50, 50] : [RECT.w / 2, RECT.h / 2], n = round ? 2 : 4.500; return `<path pathLength="100" d="${along(turn, turn - 360, 60, (d, i) => { const c = Math.cos(d * Math.PI / 180), k = Math.sin(d * Math.PI / 180), a = away + Math.sin(i / 60 * Math.PI * 4) * swell, r = (Math.abs(c / (cx + a)) ** n + Math.abs(k / (cy + a)) ** n) ** (-1 / n); return [cx + c * r, cy - k * r]; })}"/>`; };
  const box = round ? '0 0 100 100' : `0 0 ${RECT.w} ${RECT.h}`, plate = along(-86, -14, 24, (d) => on(d, .5));
  return `<svg class="disaster-aura" viewBox="${box}" preserveAspectRatio="none" aria-hidden="true">`
    + `<g class="spill steel"><path class="under" d="${plate}"/><path class="plate" d="${plate}"/><path class="gleam" d="${along(-84, -16, 24, (d) => on(d, 2))}"/>${(round ? [-78, -50, -22] : [-78, -50.700, -28]).map((d) => { const [x, y] = on(d, .5); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.900"/>`; }).join('')}</g>`
    + `<g class="spill frost">${(round ? [[128, 7, 2.500, -34], [139, 11, 3, -26], [150, 6, 2.200, -20], [166, 9, 2.800, -8], [178, 5, 2, 4]] : [[136, 13, 3.600, -34], [144, 8, 2.800, -12], [157, 15, 4, -24], [165, 9, 3.200, 0], [181, 11, 3.400, -16], [188, 7, 2.600, 10]]).map(crystal).join('')}</g>`
    + `<g class="spill gale">${wind(5, 80, 2.500)}${wind(9, 200, 3)}</g>`
    + `<g class="spill lightning">${bolt(128, 82, 0)}${bolt(98, 56, 4)}</g>`
    + `<g class="spill fire">${spots(8, (i) => `<circle style="--i:${i}" cx="${(round ? 14 + i * 4.500 : 1 + i * 6).toFixed(1)}" cy="${round ? 80 - i % 3 * 3 : 95}" r="${[2.200, 1.500, 1.900, 1.300, 2.100, 1.600, 1.400, 1.800][i]}"/>`)}</g></svg>`;
}

/** Write what is gathered on the tile or button; true when it has changed. */
export function paintDisaster(host, tiers) {
  const key = ONE_HIT_ELEMENTS.map((e) => tiers[e]).join('');
  if (host.dataset.gathered === key) return false;
  host.dataset.gathered = key;
  for (const e of ONE_HIT_ELEMENTS) host.dataset[e] = String(tiers[e]);
  const least = Math.min(...ONE_HIT_ELEMENTS.map((e) => tiers[e]));
  host.dataset.picture = ['', 'joined', 'finished'][least];
  return true;
}

/** Set the Disaster's aura over a tile or button that carries it, take it off one that does not, and keep it painted. */
export function dressDisaster(host, local, { carried, round = false }) {
  const dressed = host.dataset.gathered !== undefined;
  if (!carried) {
    if (!dressed) return false;
    host.querySelector('.disaster-aura')?.remove();
    for (const k of ['gathered', 'picture', ...ONE_HIT_ELEMENTS]) delete host.dataset[k];
    return true;
  }
  if (!dressed) host.append(document.createRange().createContextualFragment(disasterAura({ round })));
  return paintDisaster(host, gatheredElements(local));
}

/** The quiet line by the health: what is gathered, and how much of each. */
export function gatheredLine(tiers) {
  return gatheredList(tiers).map((g) => `<span class="${g.element}" data-tier="${g.tier}">${elementGlyph(g.element)}<b>${g.name}</b><i></i><i></i></span>`).join('');
}
