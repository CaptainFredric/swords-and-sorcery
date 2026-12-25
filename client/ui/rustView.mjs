// What Sunder has rusted off a knight, on their own HUD: the tiles of the skills that now come back slower are eaten
// from the corners in, crack by crack, and shed flakes as each new one opens; the guard and balance bars lose their
// far ends. Pure DOM, driven by the knight's own state (shared/src/rust.mjs).
import { brokenOff, rustCracks } from '../../shared/src/rust.mjs';

const FLAKES = 7;

/** Wear a skill's tile to `cracks` (0..3): the look follows the number; a new crack sheds flakes. */
export function rustTile(tile, cracks, broken = false) {
  if (!tile) return;
  breakTile(tile, broken);
  const was = Number(tile.dataset.rust ?? 0);
  if (was === cracks) return;
  if (!cracks) { delete tile.dataset.rust; tile.querySelector(':scope > .rust-wear')?.remove(); return; }
  tile.dataset.rust = String(cracks);
  let wear = tile.querySelector(':scope > .rust-wear');
  if (!wear) {
    wear = document.createElement('i'); wear.className = 'rust-wear'; wear.setAttribute('aria-hidden', 'true');
    tile.append(wear);
  }
  if (cracks > was) shedFlakes(wear);
}

// the button itself gone, for the rest of that life: it cracks through, and the pieces of it drop off the HUD one after
// another. Nothing is left where it was (playability.css): the keyboard's row closes up over the gap; a touch screen's
// buttons stay where the thumbs know them
const CRACKS = [[0, 0], [41, 0], [100, 0], [100, 55], [100, 100], [58, 100], [0, 100], [0, 44]];
const KNEES = [[21, 26], [47, 21], [70, 27], [75, 47], [68, 74], [50, 68], [24, 71], [26, 41]];
const HEART = [48, 46];
/** The pieces a tile cracks into, each an outline in percent of it; together they are the whole of it. */
export const TILE_PIECES = Object.freeze(CRACKS.map((corner, i) => {
  const n = (i + 1) % CRACKS.length;
  return Object.freeze([HEART, KNEES[i], corner, CRACKS[n], KNEES[n]]);
}));

function breakTile(tile, broken) {
  if (tile.classList.contains('broken-off') === broken) return;
  const box = broken ? tile.getBoundingClientRect?.() : null;
  if (box?.width) {
    const pieces = TILE_PIECES.map((outline, i) => {
      const piece = tile.cloneNode(true), way = outline.reduce((sum, [x]) => sum + x, 0) / outline.length - 50;
      piece.removeAttribute?.('id'); piece.classList.add('fallen-tile'); piece.setAttribute('aria-hidden', 'true');
      Object.assign(piece.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
        clipPath: `polygon(${outline.map(([x, y]) => `${x}% ${y}%`).join(',')})`, transformOrigin: `${outline[1][0]}% ${outline[1][1]}%` });
      const low = outline[2][1] + outline[3][1];
      for (const [name, value] of [['--off', `${(way * 0.055).toFixed(1)}px`], ['--drop', `${(low / 100 - 1) * 2}px`], ['--way', `${(way * 1.5).toFixed(0)}px`],
        ['--turn', `${(way < 0 ? -1 : 1) * (70 + (i * 53) % 130)}deg`], ['--late', `${Math.round(230 + (200 - low) * 1.1 + (i * 41) % 90)}ms`]]) piece.style.setProperty(name, value);
      return piece;
    });
    // (hung where the tile hangs, so they are drawn as it is; and set back over it if that place is itself moved about)
    (tile.parentElement ?? document.body).append(...pieces);
    const at = pieces[0].getBoundingClientRect(), dx = box.left - at.left, dy = box.top - at.top;
    if (Math.abs(dx) + Math.abs(dy) > 0.5) for (const piece of pieces) Object.assign(piece.style, { left: `${box.left + dx}px`, top: `${box.top + dy}px` });
    setTimeout(() => { for (const piece of pieces) piece.remove(); }, 2100);
  }
  tile.classList.toggle('broken-off', broken);
}

function shedFlakes(wear) {
  wear.replaceChildren(...Array.from({ length: FLAKES }, (_, i) => {
    const flake = document.createElement('b');
    flake.style.setProperty('--x', `${8 + ((i * 37) % 84)}%`);
    flake.style.setProperty('--y', `${20 + ((i * 53) % 60)}%`);
    flake.style.setProperty('--turn', `${(i % 2 ? 1 : -1) * (140 + i * 40)}deg`);
    flake.style.setProperty('--late', `${i * 45}ms`);
    return flake;
  }));
}

/** The local knight's whole HUD: tiles, guard bar, balance bar. */
export function showRust(local, { tiles = [], dash = null, guard = null, balance = null, health = null } = {}) {
  const worn = local?.alive === false ? null : local?.rust;
  const cracks = worn ? rustCracks(local) : 0;
  for (const tile of tiles) rustTile(tile, cracks, tile === dash && Boolean(worn) && brokenOff(local, 'dash'));
  for (const [bar, lost] of [[guard, worn?.guard], [balance, worn?.balance]]) {
    if (!bar) continue;
    const share = Math.round(Math.max(0, lost ?? 0));
    if (Number(bar.dataset.rusted ?? 0) === share) continue;
    if (share) { bar.dataset.rusted = String(share); bar.style.setProperty('--rusted', `${share}%`); }
    else { delete bar.dataset.rusted; bar.style.removeProperty('--rusted'); }
  }
  // (health lost for good to rust is not burnt: the bar's dead end is brown and pitted, with no flame at its edge)
  health?.classList.toggle('corroded', (worn?.health ?? 0) > (local?.dragOonMaxHealthLoss ?? 0));
}
