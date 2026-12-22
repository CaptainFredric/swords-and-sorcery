import { atGateBar, ladderReach, restlessWallForPlacement, throwableLadder, RESTLESS_DAY_RULES } from '../../shared/sim/restlessDayMode.mjs';

function formatKeyBinding(code = 'KeyT') {
  return String(code).replace(/^Key/, '').replace(/^Digit/, '').toUpperCase();
}

// Pure presentation from an authoritative Restless Day snapshot.
export function restlessDayHudView(local, snapshot, now, bindings = { interact: ['KeyT'] }) {
  if (snapshot?.mode !== 'RESTLESS_DAY' || !snapshot.modeState) return { visible: false };
  const state = snapshot.modeState;
  const attacking = local?.team === 'ATTACKERS';
  const phase = Math.max(0, Math.min(2, state.phase ?? 0));
  const remaining = Math.max(0, (state.deadline ?? now) - now);
  const clock = `${Math.floor(remaining / 60)}:${String(Math.floor(remaining % 60)).padStart(2, '0')}`;
  const monument = state.renowner ?? {};
  const health = Math.max(0, monument.health ?? 0);
  const max = Math.max(1, monument.maxHealth ?? 1);
  const hpPct = Math.round(health / max * 100);
  const phases = ['OUTER CURTAIN', 'INNER CURTAIN', 'FINAL COURTYARD'];
  const present = state.ladders?.filter(l => l.state === 'deployed') ?? [];
  const carried = state.ladders?.filter(l => l.state === 'carrying') ?? [];
  const replacements = state.ladders?.filter(l => l.state === 'broken') ?? [];
  const footer = `LADDERS ${present.length} PLACED · ${carried.length} CARRIED · ${replacements.length} REFORGING`;
  const key = formatKeyBinding(bindings?.interact?.[0] ?? 'KeyT');
  const carrying = Boolean(local?.restlessCarrying);
  const placement = carrying && local?.position ? restlessWallForPlacement(local) : null;
  const canPlaceNow = placement?.index === phase;
  const wallName = phase === 0 ? 'OUTER' : 'INNER';
  // the bar of the gate, being lifted from within: the one thing both sides need to see
  const unbar = phase < 2 && state.unbar ? state.unbar : null;
  const barPct = unbar ? Math.round(unbar.progress * 100) : 0;
  const overTheWall = attacking && phase < 2 && local?.alive && local.position
    && local.position.z > (phase === 0 ? -24 : 22);
  const directive = attacking
    ? (carrying
        ? (canPlaceNow
            ? `[${key}] PLACE LADDER ON ${phase === 0 ? 'OUTER' : 'INNER'} WALL`
            : `CARRYING LADDER · APPROACH WALL · [${key}] SET DOWN`)
        : phase === 2
          ? 'DESTROY THE RIGHTFUL RENOWNER'
          : unbar
            ? (unbar.contested ? 'A DEFENDER HOLDS THE BAR · DRIVE THEM OFF' : `LIFTING THE BAR · HOLD THE ${wallName} GATE`)
            : overTheWall
              ? `YOU ARE OVER · OPEN THE ${wallName} GATE FROM WITHIN`
              : `TAKE THE ${wallName} WALL · [${key}] LADDER, OR BREAK THE GATE`)
    : (phase === 2 ? 'SAVE THE RENOWNER'
      : unbar ? (unbar.contested ? 'YOU HOLD THE BAR · DRIVE THEM OFF' : `THEY ARE AT THE ${wallName} GATE'S BAR · STAND ON IT`)
        : `HOLD THE ${wallName} WALL · THROW DOWN THEIR LADDERS`);
  return {
    visible: true,
    mode: 'restless-day',
    team: local?.team ?? 'ATTACKERS',
    teamLabel: attacking ? 'ATTACKERS · AZURE HOST' : 'DEFENDERS · CRIMSON GUARD',
    phaseLabel: phases[phase],
    clock,
    objectiveName: 'THE RIGHTFUL RENOWNER',
    progressPct: unbar ? barPct : hpPct,
    stateLabel: unbar ? `${wallName} GATE · BAR ${barPct}%` : `RENOWNER ${Math.ceil(health)} / ${max}`,
    stateKey: health <= 0 ? 'destroyed' : unbar ? (unbar.contested ? 'contested' : 'urgent') : remaining <= 60 ? 'urgent' : 'guarded',
    directive,
    footer,
    attackersCount: 0,
    defendersCount: 0,
    distanceMeters: null,
  };
}

// Crosshair proximity prompt on foot when approaching or carrying a Restless Day siege ladder.
export function restlessContextPrompt(local, snapshot, bindings = { interact: ['KeyT'] }) {
  if (snapshot?.mode !== 'RESTLESS_DAY' || !snapshot.modeState || !local?.alive) return null;
  if (local.operatingRamId || local.operatingBallistaId || local.operatingFightFlightId || local.operatingDragOonId || local.aboardDragOonId || local.operatingMedescisionId) {
    return null;
  }
  const key = formatKeyBinding(bindings?.interact?.[0] ?? 'KeyT');
  const phase = Math.max(0, Math.min(2, snapshot.modeState.phase ?? 0));
  if (local.team === 'DEFENDERS') {
    const ladder = throwableLadder(snapshot.modeState, { ...local, alive: true });
    if (!ladder) return null;
    const bitten = (snapshot.serverTime ?? Infinity) - (ladder.setAt ?? -Infinity) < RESTLESS_DAY_RULES.ladderHoldSec;
    return { label: bitten ? 'ITS HOOKS HAVE BITTEN' : `${key} · THROW DOWN LADDER`,
      detail: bitten ? 'IT WILL SHIFT IN A MOMENT' : 'AND WHOEVER IS ON IT', kind: 'enemy', action: 'interact' };
  }
  if (local.position && phase < 2 && atGateBar(phase, local)) {
    return { label: 'LIFTING THE BAR', detail: 'STAND HERE UNTIL THE GATE OPENS', kind: 'ally' };
  }
  if (local.restlessCarrying) {
    const place = local.position ? restlessWallForPlacement(local) : null;
    if (place?.index === phase) {
      return {
        label: `${key} · PLACE LADDER`,
        detail: `SCALE THE ${place.index === 0 ? 'OUTER' : 'INNER'} CURTAIN`,
        kind: 'ally',
        action: 'interact',
      };
    }
    return {
      label: `${key} · SET DOWN LADDER`,
      detail: 'CARRY TO CURTAIN BASE TO DEPLOY',
      kind: 'ally',
      action: 'interact',
    };
  }
  const near = (snapshot.modeState.ladders ?? [])
    .filter(l => l && (l.state === 'available' || l.state === 'deployed'))
    .map(l => ({ ladder: l, d: ladderReach(l, local) }))
    .filter(x => x.d <= RESTLESS_DAY_RULES.interactRange)
    .sort((a, b) => a.d - b.d)[0];
  if (!near) return null;
  const deployed = near.ladder.state === 'deployed';
  return {
    label: deployed ? `${key} · RETRIEVE LADDER` : `${key} · TAKE LADDER`,
    detail: deployed ? 'RECLAIM FROM WALL FOR NEXT CURTAIN' : 'SIEGE SCALING LADDER',
    kind: 'ally',
    action: 'interact',
  };
}
