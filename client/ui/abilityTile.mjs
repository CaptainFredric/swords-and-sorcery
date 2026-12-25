// The desktop HUD's tiles share one way of saying things. A tile's words are one of four kinds, and each has its own
// place on it (hud.css): nothing at all while it is ready (it is lit), a count large over the darkened icon, a share
// or a store small in its corner, and anything else on a strip under the icon.
import { keyLabel } from '../settings/settingsRegistry.mjs';

/** 'ready' | 'count' | 'share' | 'word' */
export function tileSaying(text) {
  const words = String(text ?? '').trim();
  if (!words || words === 'READY' || words === '—') return 'ready';
  if (/^\d+(\.\d+)?s$/.test(words)) return 'count';
  if (/^\d+(\.\d+)?%?$/.test(words)) return 'share';
  return 'word';
}

/** Put `text` on a tile, and mark which kind of thing it is. */
export function tileSays(tile, text) {
  const value = tile?.querySelector?.('strong');
  if (!value) return;
  const words = String(text ?? ''), kind = tileSaying(words);
  if (value.textContent !== words) value.textContent = words;
  if (tile.dataset.says !== kind) tile.dataset.says = kind;
}

// what the sword's Technique is called on its tile, and drawn as
export const SWORD_TECHNIQUE_NAMES = Object.freeze({ rigid_riposte: 'RIGID RIPOSTE', whirl_wind: 'CUTTING CORNERS', to_the_point: 'TO THE POINT' });

/**
 * The Technique's tile. Its own binding is a side button of the mouse, which a laptop has not got; X does the same on
 * foot, so that is the key shown unless the player has chosen a key of their own.
 */
export function techniqueTileView(local, now, bindings) {
  if (!local || local.technique === null) return null; // (Edge of Victory: nothing read yet)
  const id = SWORD_TECHNIQUE_NAMES[local.technique] ? local.technique : 'rigid_riposte';
  const own = bindings?.technique?.[0], foot = bindings?.siegeWeapon?.[0];
  const key = own && !/^Mouse/.test(own) ? own : foot ?? own;
  const running = local.swordTechnique && local.swordTechnique.phase !== 'recovery' && local.swordTechnique.phase !== 'interrupted';
  const away = Boolean(local.looseSword), remaining = Math.max(0, (local.swordTechniqueReadyAt ?? 0) - now);
  return { id, name: SWORD_TECHNIQUE_NAMES[id], icon: id, key: keyLabel(key ?? 'KeyX'), remaining: running ? 0 : remaining,
    active: Boolean(running), blocked: away, state: away ? 'NO SWORD' : running ? 'IN USE' : null };
}
