// An ultimate's mark once Endhance has made it greater: not the same picture in another colour, but a picture of what is
// coming. Sunder's sword is grown and its point lies in the ring of fire it is about to drag; the Disaster's panes are
// burst apart by whoever is behind them. The Blister Ballet and Spells & Chivalry have theirs ready for the day they have
// greater forms of their own: a dance with a second ring of blades going round it, and a shield crowned, swords crossed behind.
import { disasterArt } from './disasterTile.mjs';
import { iconSvg, ICONS } from './icons.mjs';
import { sunderArt } from './ultimateTiles.mjs';

const around = (n, piece, from = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(from + i * 360 / n).toFixed(1)} 12 12.4)">${piece}</g>`).join('');
const small = (name, scale, x = 12, y = 12.4) => `<g transform="translate(${x} ${y}) scale(${scale}) translate(-12 -12.4)">${ICONS[name]}</g>`;

const FLAME = '<path d="M9 2.900C10 .8 12.600-.4 15.800.2 14.600.8 14.100 1.500 14 2.400 12.400 1.900 10.600 2.100 9 2.900z" fill="currentColor" stroke="none"/>';
const SHARD = '<path d="M9.200 2.500 12.600.3 15.600 1.700 12.300 3z" fill="currentColor" stroke="none"/>';
const danced = (name, rim) => around(5, rim) + small(name, 0.66);
const MARKS = Object.freeze({
  vortex: danced('vortex', FLAME),
  vortex_frost: danced('vortex_frost', SHARD),
  // (the wind's is a funnel: a greater one has two more behind it)
  vortex_gale: `<g opacity=".62">${small('vortex_gale', 0.5, 5.400, 9)}${small('vortex_gale', 0.5, 18.600, 9)}</g>${small('vortex_gale', 0.84, 12, 13.600)}`,
  chivalry: `<g fill="currentColor" stroke="none"><g transform="rotate(43 12 13.500)"><path d="M11.200-.9 12-2.400l.8 1.500V24h-1.600z"/><path d="M9.300 22.700h5.400v1.400H9.300z"/></g><g transform="rotate(-43 12 13.500)"><path d="M11.200-.9 12-2.400l.8 1.500V24h-1.600z"/><path d="M9.300 22.700h5.400v1.400H9.300z"/></g></g>`
    + `<path d="M12 6.200 18.300 8.400v5.200c0 4.100-3 6.800-6.300 8.700-3.300-1.900-6.300-4.600-6.300-8.700V8.400z" fill="#2a1450" stroke="none"/>${small('chivalry', 0.72, 12, 14.400)}`
    + '<path d="M7 5.600 6.200.9 9.300 3 12-.3 14.700 3 17.800.9 17 5.600z" fill="#ffd877" stroke="#3a1d08" stroke-width=".5" stroke-linejoin="round"/>',
});
export const GREAT_MARKS = Object.freeze(['sunder', 'one_hit_of_wonders', ...Object.keys(MARKS)]);

/** The picture for the face of an ultimate's tile or button. mark: its icon (ultimateView.mjs); great: whether it is, or will be, the greater one. */
export function ultimatePicture(mark, great = false) {
  if (mark === 'one_hit_of_wonders') return disasterArt({ great });
  if (mark === 'sunder') return sunderArt({ great });
  return great && MARKS[mark] ? `<svg class="great-mark" viewBox="0 0 24 24" aria-hidden="true">${MARKS[mark]}</svg>` : iconSvg(mark, 'sunder');
}
