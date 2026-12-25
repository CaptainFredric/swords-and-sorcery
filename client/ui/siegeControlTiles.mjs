// What the hands do at a siege machine, as tiles: one row in one place for all five, each naming the key that works it
// and saying what it will do now. The machine's Skill has its own tile at the end of the row (mountedSiegeSkillTile).
// Everything shown is read from the authoritative snapshot.
import { keyLabel, registry } from '../settings/settingsRegistry.mjs';
import { soFistTiming } from '../../shared/sim/soFistGeometry.mjs';
import { SO_FIST_SHUNT } from '../../shared/sim/soFistication.mjs';
import { FLICK } from '../../shared/sim/soFistFlick.mjs';
import { FLIGHT_REPEATER } from '../../shared/src/flightRepeaterAim.mjs';
import { medescisionControlTiles } from './medescisionControlTiles.mjs';
import { biByeDesktopInstruments } from './biByeHudView.mjs';
import { dragOonDeckView } from './dragOonHudView.mjs';

const secs = (left) => `${left.toFixed(1)}s`;
const tile = (t) => ({ remaining: 0, total: 1, active: false, blocked: false, hint: '', charge: 0, ...t,
  state: t.state ?? (t.remaining > 0.01 ? secs(t.remaining) : 'READY') });

function machineOf(snapshot, id, single) {
  return snapshot?.machines?.find?.((m) => m?.id === id) ?? (single?.id === id ? single : null);
}

function ram(b, now, key) {
  const cycle = soFistTiming(b).cycle, busy = Math.max(0, cycle - (now - (b.strikeAt ?? -Infinity)));
  const flicking = Math.max(0, FLICK.cycle - (now - (b.flickAt ?? -Infinity)));
  const fist = (b.components?.Fist?.health ?? 1) > 0 && b.fistMounted !== false;
  const wait = Math.max(0, (b.shuntReadyAt ?? 0) - now), short = (b.pressure ?? 0) < SO_FIST_SHUNT.pressureCost;
  return [
    tile({ slot: 'punch', key: key('attack', 'Mouse0'), name: 'PISTON', icon: 'ram', remaining: Math.max(busy, flicking), total: cycle, hint: 'Drive the fist forward' }),
    tile({ slot: 'flick', key: 'RMB', name: 'FLICK', icon: 'gauntlet', remaining: Math.max(busy, flicking), total: FLICK.cycle, blocked: !fist,
      state: fist ? undefined : 'NO FIST', hint: 'Flick a finger at whoever is close' }),
    tile({ slot: 'shunt', key: key('jump', 'Space'), name: 'SHUNT', icon: 'dash', remaining: wait, total: SO_FIST_SHUNT.cooldown, blocked: short && wait <= 0.01,
      state: short && wait <= 0.01 ? 'LOW PRESSURE' : undefined, hint: 'A short burst of drive pressure' }),
  ];
}

function ballista(b, now, bindings, view) {
  const inst = biByeDesktopInstruments(b, now, { bindings, view });
  if (!inst) return null;
  const tiles = [tile({ slot: 'primary', key: inst.primary.key, name: inst.primary.label, icon: inst.primary.label === 'BOTH' ? 'boltBoth' : 'boltI',
    remaining: inst.primary.remaining, total: inst.primary.total, active: inst.primary.busy, hint: 'Fire' })];
  // (the second bolt is not here: it is the Skill's own tile, on the right mouse button)
  if (b.mode === 'DEPLOYED') tiles.push(tile({ slot: 'secondary', key: inst.secondary.focusKey, name: inst.secondary.focusTarget + ' BOW',
    icon: b.weaponFocus === 'MAIN' ? 'boltI' : 'boltII', hint: 'Change which bow is aimed' }));
  tiles.push(tile({ slot: 'deploy', key: inst.deploy.key, name: b.mode === 'DEPLOYED' || b.mode === 'RETRACTING' ? 'RETRACT' : 'DEPLOY', icon: 'deploy', blocked: inst.deploy.disabled,
    active: inst.deploy.state === 'BUSY', state: { UPROOTED: 'UPROOTED', DISABLED: 'BROKEN', BUSY: b.mode === 'RETRACTING' ? 'LIFTING' : 'SETTING' }[inst.deploy.state], hint: 'Set or lift the outriggers' }));
  return tiles;
}

function flight(m, now) {
  const ammo = Math.max(0, Math.floor(m.ammo ?? 0));
  return [tile({ slot: 'bolter', key: 'LMB', name: 'BOLTER', icon: 'repeater', state: String(ammo), blocked: ammo < 1, share: ammo / FLIGHT_REPEATER.capacity, hint: 'Hold to fire' }),
    tile({ slot: 'sword', key: 'RMB', name: 'SWORD', icon: 'attack', hint: 'Cut from the saddle' })];
}

function dragoon(d) {
  const ab = d.abilities, pax = d.role === 'passenger', rite = d.rite, out = [];
  if (!pax) {
    out.push(tile({ slot: 'spray', key: ab.spray.key, name: 'SPRAY', icon: ab.spray.icon, active: ab.spray.active, blocked: ab.spray.disabled, state: ab.spray.disabled ? 'NO FUEL' : 'READY', hint: 'Hold to spray fire' }));
    out.push(tile({ slot: 'leap', key: ab.leap.key, name: 'LEAP', icon: ab.leap.icon, remaining: ab.leap.remaining, total: ab.leap.total, active: ab.leap.active || ab.leap.charging,
      charge: ab.leap.charge ?? 0, blocked: ab.leap.airLocked, state: ab.leap.charging ? `${Math.round((ab.leap.charge ?? 0) * 100)}%` : ab.leap.airLocked && ab.leap.remaining <= 0.05 ? 'AIRBORNE' : undefined, hint: 'Hold to charge, let go to leap' }));
    out.push(tile({ slot: 'steam', key: ab.steam.key, name: 'STEAM', icon: ab.steam.icon, remaining: ab.steam.remaining, total: ab.steam.total, blocked: ab.steam.disabled, hint: 'Vent steam round the machine' }));
    out.push(tile({ slot: 'campFire', key: ab.campFire.key, name: 'CAMP FIRE', icon: ab.campFire.icon, remaining: ab.campFire.remaining, total: Math.max(0.1, ab.campFire.total),
      active: ab.campFire.active, blocked: ab.campFire.airLocked, state: ab.campFire.active ? (ab.campFire.flamesActive ? 'LIT' : 'SEALED') : ab.campFire.airLocked && ab.campFire.remaining <= 0.05 ? 'AIRBORNE' : undefined, hint: 'Close the hatches and burn' }));
  }
  if (d.riteRelevant) out.push(tile({ slot: 'rite', key: rite.key, name: 'RITE', icon: 'riteOfAscension', active: rite.active || rite.eligible, blocked: !(rite.active || rite.eligible || rite.committed),
    state: rite.active ? secs(rite.remaining) : rite.eligible ? 'READY' : rite.committed ? 'PLEDGED' : `${rite.committedCount} OF ${rite.participantCount}`, hint: 'The Rite of Ascension' }));
  if (pax || d.transition) out.push(tile({ slot: 'leave', key: d.leaveKey, name: 'LEAVE', icon: 'eject', state: d.transition ? secs(d.transition.remaining) : 'READY', active: Boolean(d.transition), hint: 'Climb down' }));
  return out;
}

/** The machine's own controls, in key order; null on foot. */
export function siegeControlTiles(local, snapshot, now = 0, { bindings = registry.defaultBindings(), view = 'third' } = {}) {
  if (!local?.alive) return null;
  const key = (action, fallback) => keyLabel(bindings?.[action]?.[0] ?? fallback);
  if (local.operatingMedescisionId) {
    const m = (snapshot?.medescisions ?? []).find((q) => q?.id === local.operatingMedescisionId) ?? (snapshot?.medescision?.id === local.operatingMedescisionId ? snapshot.medescision : null);
    return medescisionControlTiles(m, bindings)?.map(tile) ?? null;
  }
  if (local.operatingRamId) { const m = machineOf(snapshot, local.operatingRamId, snapshot?.soFistication); return m && !m.retired && m.health > 0 ? ram(m, now, key) : null; }
  if (local.operatingBallistaId) { const m = machineOf(snapshot, local.operatingBallistaId, snapshot?.bibyeBallista); return m ? ballista(m, now, bindings, view) : null; }
  if (local.operatingFightFlightId) { const m = machineOf(snapshot, local.operatingFightFlightId, snapshot?.fightFlight); return m ? flight(m, now) : null; }
  if (local.operatingDragOonId || local.aboardDragOonId) { const d = dragOonDeckView(local, snapshot, now, { bindings }); return d ? dragoon(d) : null; }
  return null;
}
/** The most any machine asks for at once. */
export const SIEGE_TILE_SLOTS = 6;
