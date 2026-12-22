// Medescision's controls as the HUD shows them: what Attack, Guard and Jump do right now, each read from the
// authoritative snapshot (the carriage's own), in the same words on the desktop tiles and the touch buttons.
import { keyLabel } from '../settings/settingsRegistry.mjs';

const firstKey = (bindings, action, fallback) => keyLabel(bindings?.[action]?.[0] ?? fallback);

/** Attack: fire the harpoon, wind in by hand, or (Spearer of Bad News out) thrust, as holding its Skill does. */
export function medescisionFireControl(machine) {
  const h = machine?.harpoon ?? {}, sp = machine?.spearer ?? {}, down = machine?.launcher?.downFor ?? 0;
  if (down > 0) return { name: 'HARPOON', icon: 'medHarpoon', state: down.toFixed(1) + 's', remaining: down, total: 8, blocked: true,
    hint: 'The launcher is out of action' };
  if (sp.active) return { name: 'BARRAGE', icon: 'spearerOfBadNews', state: sp.firing ? 'THRUSTING' : 'HOLD', active: Boolean(sp.firing),
    blocked: (machine.charge ?? 0) <= 0, hint: 'Hold to thrust (or hold Skill)' };
  // (an ordinary harpoon in a Spellblade winds them in by itself)
  if (h.state === 'embedded' && h.retrieving) return { name: 'WIND IN', icon: 'medWinch', state: h.stalled ? 'STALLED' : 'AUTOMATIC',
    active: Boolean(h.winding), hint: 'Winding them in by itself' };
  if (h.state === 'embedded' && h.arresting) return { name: 'WIND IN', icon: 'medWinch', state: h.arrestCaught ? 'ARRESTED' : 'CATCHING',
    active: true, hint: 'Arrestor wire engaged — holding pulls you back' };
  if (h.state === 'embedded' && machine?.overwind) return { name: 'OVER-WIND', icon: 'medWinch', state: 'SURGING',
    active: true, hint: 'Over-Wind surging the winch' };
  if (h.state === 'embedded') return { name: 'WIND IN', icon: 'medWinch', state: !h.winding ? 'HOLD' : h.stalled ? 'STALLED' : 'WINDING',
    active: Boolean(h.winding), hint: 'Hold to wind in' };
  if (h.state === 'launched') return { name: 'HARPOON', icon: 'medHarpoon', state: 'IN FLIGHT', active: true, hint: 'The harpoon is in flight' };
  if (h.state === 'retracting') return { name: 'HARPOON', icon: 'medHarpoon', state: 'WINDING', blocked: true, hint: 'The harpoon is coming home' };
  if (h.state === 'reloading' && (h.reloadIn ?? 0) > 0) return { name: 'HARPOON', icon: 'medHarpoon', state: h.reloadIn.toFixed(1) + 's',
    remaining: h.reloadIn, total: Math.max(0.2, h.reloadTotal ?? 1), hint: 'Reloading' };
  return { name: 'HARPOON', icon: 'medHarpoon', state: 'READY', hint: 'Fire the harpoon' };
}

/** Guard: let go of the rope, discharge the patient, or choose whether a loaded harpoon keeps its rope. */
export function medescisionReleaseControl(machine) {
  const h = machine?.harpoon ?? {};
  if (h.state === 'embedded') return { name: 'LET GO', icon: 'medLetGo', state: 'READY', hint: 'Let go of the harpoon' };
  if (machine?.patient) return { name: 'DISCHARGE', icon: 'medFling', state: 'READY', hint: 'Launch the patient out along the aim' };
  if (machine?.prepared && h.state !== 'launched' && !machine.spearer?.active) return { name: 'TETHER', icon: 'medLetGo',
    state: machine.prepared.tethered ? 'ROPE ON' : 'ROPE OFF', hint: 'Whether the loaded harpoon keeps its rope' };
  return { name: 'LET GO', icon: 'medLetGo', state: '—', blocked: true, hint: 'Nothing to let go of' };
}

/** Jump: the Leap, a fling along a hooked rope, or righting an overturned carriage. */
export function medescisionLeapControl(machine) {
  const h = machine?.harpoon ?? {}, wait = machine?.leapIn ?? 0, total = Math.max(0.5, machine?.leapTotal ?? 1.8);
  const flingable = h.state === 'embedded' && h.attach && h.attach.kind !== 'player';
  const worldHook = flingable && h.attach.kind === 'world';
  if (machine?.overwind) return { name: 'OVER-WIND', icon: 'medLeap', state: 'SURGING', active: true, hint: 'Release to end Over-Wind' };
  const name = flingable ? 'FLING' : machine?.overturned ? 'RIGHT IT' : 'LEAP';
  const hint = worldHook ? 'Tap to fling along the rope · Hold for Over-Wind' : flingable ? 'Fling the carriage along the rope' : machine?.overturned ? 'Heave the carriage back onto its wheels' : 'Leap: hop the carriage';
  if (wait > 0) return { name, icon: 'medLeap', state: wait.toFixed(1) + 's', remaining: wait, total, hint };
  if (!flingable && !machine?.overturned && machine?.grounded === false) return { name, icon: 'medLeap', state: 'AIRBORNE', blocked: true, hint };
  return { name, icon: 'medLeap', state: 'READY', active: Boolean(machine?.overturned), hint };
}

/** The three tiles beside the Skill tile, in key order, with the keys the player has bound. */
export function medescisionControlTiles(machine, bindings) {
  if (!machine || machine.mode === 'DESTROYED' || !(machine.health > 0)) return null;
  return [
    { slot: 'fire', key: firstKey(bindings, 'attack', 'Mouse0'), ...medescisionFireControl(machine) },
    { slot: 'release', key: firstKey(bindings, 'guard', 'Mouse2'), ...medescisionReleaseControl(machine) },
    { slot: 'leap', key: firstKey(bindings, 'jump', 'Space'), ...medescisionLeapControl(machine) },
  ].map((t) => ({ remaining: 0, total: 1, active: false, blocked: false, ...t }));
}
