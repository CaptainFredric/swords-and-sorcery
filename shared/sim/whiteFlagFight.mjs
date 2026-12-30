import { SWORD_STRIKE_TIMES } from '../src/combat.mjs';
import { areAllies } from '../src/teams.mjs';
import { WHITE_FLAG, flagParries, whiteFlagAct, whiteFlagDefeat, whiteFlagFoe } from '../src/whiteFlag.mjs';

// The fight a knight with a white flag goes on having (shared/src/whiteFlag.mjs). Only its contacts are decided here,
// and all a contact is is an event: { type: 'flagHit', playerId (whose blow), targetId, outcome, point, at } with
// outcome 'swat' (his flag, on them), 'guarded' (on their Guard), 'struck' (their sword, on him) or 'parried' (on his
// flag). Nobody's health, stamina, stance or score is touched, theirs or his, nor the clock that heals them.
const between = (a, b, now) => a <= now && a > b;

/** guards(defender, from, at): whether a Guard of theirs, sword's or shield's, is up between them. */
export function stepWhiteFlags(room, now, dt, guards) {
  let players = null;
  for (const fallen of room.players.values()) {
    if (fallen.alive || fallen.deathByFire || !Number.isFinite(fallen.deathAt) || now - fallen.deathAt < WHITE_FLAG.up || !whiteFlagDefeat(fallen, fallen.deathAt)) continue;
    players ??= [...room.players.values()];
    const push = (playerId, targetId, outcome) => room.events.push({ type: 'flagHit', playerId, targetId, outcome, at: now });
    // their cuts, on him
    for (const foe of players) {
      if (!foe.alive || !foe.attackActive || foe.id === fallen.id || areAllies(room, foe.id, fallen.id)) continue;
      const dx = fallen.position.x - foe.position.x, dz = fallen.position.z - foe.position.z, apart = Math.hypot(dx, dz);
      if (apart > WHITE_FLAG.swat + 0.2 || Math.abs(fallen.position.y - foe.position.y) > 1.6) continue;
      if (apart > 0.3 && (-Math.sin(foe.yaw) * dx - Math.cos(foe.yaw) * dz) / apart < 0.72) continue;
      for (let i = 0; i < Math.min(SWORD_STRIKE_TIMES.length, foe.attackCommitted ?? 1); i += 1) {
        if (!between(foe.attackStartedAt + (foe.attackPace ?? 1) * SWORD_STRIKE_TIMES[i], now - dt, now)) continue;
        const parried = flagParries(fallen.id, foe.attackKey ?? foe.attackStartedAt, i);
        if (!parried) fallen.flagStruckAt = now;
        push(foe.id, fallen.id, parried ? 'parried' : 'struck');
      }
    }
    // and his, on them
    const foe = whiteFlagFoe(fallen, players, now), doing = whiteFlagAct(fallen, fallen.deathAt, now, foe);
    if (doing.act !== 'swing' || !foe || foe.distance > WHITE_FLAG.swat) continue;
    const { contact } = WHITE_FLAG.swings[doing.n];
    if (!between(contact, doing.t - dt, doing.t)) continue;
    const target = room.players.get(foe.id);
    if (Math.abs(target.position.y - fallen.position.y) > 1.6) continue;
    push(fallen.id, target.id, guards(target, fallen, now) ? 'guarded' : 'swat');
  }
}
