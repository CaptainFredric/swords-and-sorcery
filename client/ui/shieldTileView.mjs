import { SHIELDS } from '../../shared/src/shield.mjs';
import { spellFor } from '../../shared/src/spells.mjs';

/**
 * The spell's tile with a shield carried in the spell's place (null when it is a spell): what its key does now, and how
 * much of the shield is left. { icon, badge, label, short, status, share (0..1), fist, words }
 */
export function shieldTileView(local) {
  const kind = local?.spell;
  if (!local || spellFor(kind).kind !== 'shield' || spellFor(kind).id !== kind) return null;
  const shield = local.shield, whole = SHIELDS[kind], name = spellFor(kind).label;
  const left = shield && shield.state !== 'broken' ? Math.max(1, Math.ceil(shield.health)) : 0;
  const share = left ? Math.min(1, shield.health / whole.health) : 0;
  if (left && shield.state === 'held') {
    const label = whole.plant ? 'SET DOWN' : 'THROW';
    return { icon: kind, badge: null, label, short: label === 'THROW' ? 'THROW' : 'PLANT', status: `${left} HP`, share, fist: false, words: `${name}, ${left} of ${whole.health} health: ${label.toLowerCase()}` };
  }
  const at = shield?.body?.position, reach = whole.plant?.reach ?? 0;
  if (left && shield.state === 'planted' && at && Math.hypot(at.x - local.position.x, at.z - local.position.z) <= reach) {
    return { icon: kind, badge: null, label: 'TAKE UP', short: 'TAKE', status: `${left} HP`, share, fist: false, words: `${name}, ${left} of ${whole.health} health: take up` };
  }
  // not on the arm: the hand is empty, and the key is the gauntlet's
  const status = !left ? 'BROKEN' : shield.state === 'planted' ? 'SET DOWN' : 'THROWN';
  return { icon: 'gauntlet', badge: kind, label: 'GAUNTLET', short: 'FIST', status, share, fist: true, words: `Gauntlet (${name.toLowerCase()} ${status.toLowerCase()})` };
}
