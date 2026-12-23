// What Sunder has rusted off a knight, on their own HUD: the tiles of the skills that now come back slower are eaten
// from the corners in, crack by crack, and shed flakes as each new one opens; the guard and balance bars lose their
// far ends. Pure DOM, driven by the knight's own state (shared/src/rust.mjs).
import { rustCracks } from '../../shared/src/rust.mjs';

const FLAKES = 7;

/** Wear a skill's tile to `cracks` (0..3): the look follows the number; a new crack sheds flakes. */
export function rustTile(tile, cracks) {
  if (!tile) return;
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
export function showRust(local, { tiles = [], guard = null, balance = null, health = null } = {}) {
  const worn = local?.alive === false ? null : local?.rust;
  const cracks = worn ? rustCracks(local) : 0;
  for (const tile of tiles) rustTile(tile, cracks);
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
