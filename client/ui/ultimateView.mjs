import { PROWESS } from '../../shared/src/prowess.mjs';
import { ultimateFor, vortexTune } from '../../shared/src/ultimates.mjs';
import { BALLET, balletElement } from '../../shared/src/ballet.mjs';
import { endhancedNext } from '../../shared/src/greatSunder.mjs';
import { CHAMPION, championOf } from '../../shared/src/champion.mjs';
import { pieceLeft, pieceOf } from '../../shared/src/disasterpiece.mjs';
import { keyLabel } from '../settings/settingsRegistry.mjs';

// What the ultimate's tile and button show, from a knight's snapshot: its state, how full the meter is (0..1), and the
// words for the tile. Pure, so it is tested.
//   charging: the meter filling (its share); ready: full, the key will start it; bracing: its startup; active: running
//   (the seconds left); locked: interrupted a moment ago, or just ended (the seconds until it can be tried again).
// While it runs: `left` (seconds), `charge` (the share of its stretch left), and for a Blister Ballet its `emphasis`
// ('balanced', 'blade' or 'fire': what the knight has steered it to, as the host has it) with a word for it (`word`).
// Practice: readiness is independent of charge; show the measured percentage when usable.
// A Ballet's words are its element's (shared/src/ballet.mjs): what the attack gives it, and Guard.
const EMPHASIS_WORDS = Object.freeze({
  fire: Object.freeze({ balanced: 'BALLET', blade: 'BLADE', fire: 'FIRE' }),
  frost: Object.freeze({ balanced: 'BALLET', blade: 'BLADE', fire: 'ICE' }),
  gale: Object.freeze({ balanced: 'WIND', blade: 'DRAWN IN', fire: 'TORNADO' }),
});

/** great: it is, or will be, the one Endhance makes of it, and is pictured so (greatMarks.mjs).
 * (a Ballet not yet begun already shows the element it would be danced in: the spell in hand's, or fire by choice) */
export function ultimateView(local, serverNow, options = {}) {
  const view = viewOf(local, serverNow, options);
  // (Endhance has a full measure kept for it: what comes will be the greater one)
  if (!local?.ultimateState && !view.action && endhancedNext(local)) return pictured({ ...view, endhanced: true, great: true, word: 'ENDHANCED' }, local);
  // (in a Disasterpiece it is the next slam, unless a teleport is being aimed)
  if (view.state === 'active' && !view.word && pieceOf(local)) return { ...view, piece: true, great: true, word: 'SLAM', label: pieceOf(local).used ? pieceLeft(local) ? `${pieceLeft(local)} LEFT` : 'DONE' : view.label };
  return pictured(local?.ultimateState?.great || championOf(local) || pieceOf(local) ? { ...view, great: true } : view, local);
}

// (a Ballet's mark is its element's)
function pictured(view, local) {
  if (view.ultimate.id !== 'vortex') return view;
  const element = view.element ?? (local?.ultimateState?.id === 'vortex' ? local.ultimateState.element : null) ?? balletElement(local?.spell, local?.ballet);
  return { ...view, element, icon: element === 'fire' ? 'vortex' : `vortex_${element}` };
}

function viewOf(local, serverNow, { practice = false } = {}) {
  const ultimate = ultimateFor(local?.ultimate);
  const charge = Math.max(0, Math.min(1, (local?.prowess ?? 0) / PROWESS.full));
  const state = local?.ultimateState;
  if (local?.alive && local.oneHitWaveId && !local.operatingFightFlightId && !local.operatingRamId &&
    !local.operatingBallistaId && !local.restlessCarrying)
    return {state:'active',charge:1,label:'PRESS AGAIN',word:'DETONATE',action:'detonate',ultimate};
  if(state?.id==='one_hit_of_wonders'&&state.phase==='startup'){
    if(Number.isFinite(state.teleportHoldAt))return {state:'bracing',charge:1,label:'TELEPORT',word:'RELEASE',ultimate};
    if(Number.isFinite(state.partialLightningHoldAt)&&!state.partialLightningReleased){
      const ready=state.partialLightningReadyAt-serverNow;
      const expires=Math.max(0,state.commitAt-serverNow);
      return {state:'bracing',charge:1,
        label:ready>0?'PREP '+ready.toFixed(1):'HOLD '+expires.toFixed(1),
        word:'RELEASE',ultimate};
    }
    if(state.groundRelease&&serverNow>=state.groundRelease.readyAt&&serverNow<state.groundRelease.until){
      const left=state.groundRelease.until-serverNow;
      return {state:'bracing',charge:1,label:left.toFixed(1),word:'RELEASE',ultimate};
    }
  }
  if(state?.id==='one_hit_of_wonders'&&state.phase==='active'&&
     Number.isFinite(state.oneHit?.aimUntil)&&serverNow<state.oneHit.aimUntil){
    const left=Math.max(0,state.oneHit.aimUntil-serverNow);
    return {state:'active',charge:1,label:'AIM '+left.toFixed(1),left,word:'FIRE',ultimate};
  }
  if (state?.phase === 'active' && serverNow < state.until) {
    const left = state.until - serverNow;
    const emphasis = state.id === 'vortex' ? vortexTune(state.emphasis).kind : null;
    // (a wind Ballet's tornado is still gathering, or all there: what loosing it now would give)
    const gathering = state.element === 'gale' && emphasis === 'balanced' && ultimate.activeSec - left < BALLET.tornado.gathers.over;
    return {
      state: 'active', charge: Math.max(0, Math.min(1, left / (championOf(local) ? CHAMPION : ultimate).activeSec)), label: left.toFixed(1), left, ultimate,
      ...(emphasis ? { emphasis, element: state.element ?? 'fire', word: gathering ? 'GATHERING' : (EMPHASIS_WORDS[state.element] ?? EMPHASIS_WORDS.fire)[emphasis] } : {}),
    };
  }
  // (its startup: a Sunder is braced into; a Vortex has no brace, it is lit)
  if (state?.phase === 'startup') return { state: 'bracing', charge: 1, label: state.id === 'chivalry' ? 'PREPARE' : ultimate.hop ? 'IGNITE' : 'BRACE', ultimate };
  const locked = Math.max(local?.ultimateLockedUntil ?? -Infinity, local?.recoverUntil ?? -Infinity) - serverNow;
  if (locked > 0.01) return { state: 'locked', charge, label: locked.toFixed(1), ultimate };
  if (practice) return { state: 'ready', charge, label: `${Math.floor(charge * 100)}%`, ultimate };
  if (charge >= 1) return { state: 'ready', charge: 1, label: 'READY', ultimate };
  return { state: 'charging', charge, label: `${Math.floor(charge * 100)}%`, ultimate };
}

// how a held button reads in the hint: the mouse's buttons as a player says them, any other key as its key chip does
const HELD_WORDS = Object.freeze({ Mouse0: 'LEFT CLICK', Mouse2: 'RIGHT CLICK', Mouse1: 'MIDDLE CLICK' });

/** The button for an action as this player has it: their own binding, or on a touch screen (`fallback`) the button's name. */
export function buttonWord(action, fallback, { touch = false, bindings = {} } = {}) {
  const code = touch ? null : bindings?.[action]?.[0];
  return code ? HELD_WORDS[code] ?? keyLabel(code).toUpperCase() : fallback;
}

/** What a knight caught in a tornado can do about it. */
export function caughtHint({ touch = false, bindings = {} } = {}) {
  const word = (action, fallback) => buttonWord(action, fallback, { touch, bindings });
  return `HOLD ${word('jump', 'JUMP')} - GET OUT SOONER   ·   HOLD ${word('guard', 'GUARD')} - HURT LESS   ·   BOTH SPEND STAMINA`;
}

/**
 * The line under a Vortex's name as it is lit: how it is steered. Hold the attack for the fire, the guard for the
 * blade: said by the buttons the player has (their own bindings; on a touch screen, the buttons' names).
 */
export function vortexHint({ touch = false, bindings = {}, element = 'fire' } = {}) {
  const word = (action, fallback) => buttonWord(action, fallback, { touch, bindings });
  if (element === 'gale') return `LET IT GATHER, THEN ${word('attack', 'ATTACK')} - TORNADO   ·   ${word('guard', 'GUARD')} - WIND UP, LET GO TO BURST   ·   + ${word('jump', 'JUMP')} - RISE`;
  return `${word('attack', 'ATTACK')} - ${element === 'frost' ? 'ICE' : 'FIRE'}   ·   ${word('guard', 'GUARD')} - BLADE`;
}
