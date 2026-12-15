import { ladderReach, restlessWallForPlacement, RESTLESS_DAY_RULES } from '../../shared/sim/restlessDayMode.mjs';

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
  const canPlaceNow = Boolean(placement && placement.index <= phase);
  const activeGateId = phase === 0 ? 'outer-gate' : phase === 1 ? 'inner-gate' : null;
  const gateOpen = activeGateId ? (snapshot?.structures?.entities?.[activeGateId]?.health ?? 1) <= 0 : false;
  const directive = attacking
    ? (carrying
        ? (canPlaceNow
            ? `[${key}] PLACE LADDER ON ${phase === 0 ? 'OUTER' : 'INNER'} WALL`
            : `CARRYING LADDER · APPROACH WALL · [${key}] SET DOWN`)
        : phase === 2
          ? 'DESTROY THE RIGHTFUL RENOWNER'
          : gateOpen
            ? `${phase === 0 ? 'OUTER' : 'INNER'} GATE BREACHED · ADVANCE`
            : `BREACH THE ${phase === 0 ? 'OUTER' : 'INNER'} WALL · [${key}] HANDLE LADDER`)
    : (phase === 2 ? 'SAVE THE RENOWNER' : `DEFEND THE ${phase === 0 ? 'OUTER' : 'INNER'} RAMPART`);
  return {
    visible: true,
    mode: 'restless-day',
    team: local?.team ?? 'ATTACKERS',
    teamLabel: attacking ? 'ATTACKERS · AZURE HOST' : 'DEFENDERS · CRIMSON GUARD',
    phaseLabel: phases[phase],
    clock,
    objectiveName: 'THE RIGHTFUL RENOWNER',
    progressPct: hpPct,
    stateLabel: `RENOWNER ${Math.ceil(health)} / ${max}`,
    stateKey: health <= 0 ? 'destroyed' : remaining <= 60 ? 'urgent' : 'guarded',
    directive,
    footer,
    attackersCount: 0,
    defendersCount: 0,
    distanceMeters: null,
  };
}

// Crosshair proximity prompt on foot when approaching or carrying a Restless Day siege ladder.
export function restlessContextPrompt(local, snapshot, bindings = { interact: ['KeyT'] }) {
  if (snapshot?.mode !== 'RESTLESS_DAY' || !snapshot.modeState || !local?.alive || local.team !== 'ATTACKERS') return null;
  if (local.operatingRamId || local.operatingBallistaId || local.operatingFightFlightId || local.operatingDragOonId || local.aboardDragOonId || local.operatingMedescisionId) {
    return null;
  }
  const key = formatKeyBinding(bindings?.interact?.[0] ?? 'KeyT');
  const phase = Math.max(0, Math.min(2, snapshot.modeState.phase ?? 0));
  if (local.restlessCarrying) {
    const place = local.position ? restlessWallForPlacement(local) : null;
    if (place && place.index <= phase) {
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
