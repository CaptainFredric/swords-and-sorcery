// The loaded harpoon, in words, for whoever is running the Medescision: what is on it, what that will do to an enemy and
// to an ally, and what the next press of Skill adds. Nothing on the carriage says so otherwise.
import { INFUSION, MEDESCISION_INFUSION_NAMES, MEDESCISION_INFUSION_SHORT } from '../../shared/sim/medescisionInfusions.mjs';

const counted = (loads) => loads.reduce((n, id) => n.set(id, (n.get(id) ?? 0) + 1), new Map());

/** What these loads do, element by element. ally: to an ally (the treatment first), else to an enemy. */
export function infusionOutcome(loads, ally) {
  const n = counted(loads ?? []), words = [...n].map(([id, k]) => MEDESCISION_INFUSION_SHORT[id]?.[ally ? 'ally' : 'enemy'] + (k > 1 && !(ally && !['gale', 'steel'].includes(id)) && !(id === 'steel' && !ally) ? ' ×' + k : ''));
  return (ally ? [`+${INFUSION.treatment} health`, ...words] : words).join(' · ');
}

/** The card for this carriage (snapshot), or null when it is not carrying or using Infucision. aimed: 'enemy', 'ally' or null. */
export function infusionCard(machine, { aimed = null } = {}) {
  if (!machine || machine.mode === 'DESTROYED') return null;
  const h = machine.harpoon ?? {}, home = h.state === 'ready' || h.state === 'reloading';
  const loads = home ? machine.prepared?.properties ?? [] : [...(h.loads ?? []), ...(machine.prepared?.properties ?? [])];
  if (machine.skillId !== 'infucision' && !loads.length) return null;
  const next = machine.nextInfusion ?? null, name = (MEDESCISION_INFUSION_NAMES[next] ?? '').toUpperCase(), cost = machine.nextInfusionCost ?? INFUSION.supplyCost;
  let foot = '';
  if (machine.skillId === 'infucision' && next) {
    if (!home && h.state !== 'retracting') foot = 'WIND THE HARPOON HOME TO LOAD MORE';
    else if (machine.infusionIn > 0) foot = `${name} NEXT, IN ${Math.ceil(machine.infusionIn)}s`;
    else if ((machine.supply ?? 0) < cost) foot = `${name} NEEDS ${cost} SUPPLY`;
    else foot = `SKILL: LOAD ${name} · ${cost} SUPPLY`;
  }
  // (nothing aboard yet: what the next one would do, so it can be read before it is paid for)
  const shown = loads.length ? loads : next ? [next] : [];
  return {
    title: loads.length ? 'HARPOON CARRIES' : 'HARPOON EMPTY', empty: !loads.length, aimed: loads.length ? aimed : null,
    chips: [...counted(shown)].map(([id, count]) => ({ id, name: MEDESCISION_INFUSION_NAMES[id] ?? id, count })),
    rows: [{ who: 'enemy', label: 'ENEMY', text: infusionOutcome(shown, false) }, { who: 'ally', label: 'ALLY', text: infusionOutcome(shown, true) }],
    foot,
  };
}

/** What is said as it is delivered. to: 'operator' or 'struck'. name: the one struck. */
export function infusionDelivered(event, { to, name = 'them' }) {
  const text = infusionOutcome(event.loads ?? [], Boolean(event.ally));
  if (to === 'operator') return { title: (event.ally ? 'TREATED ' : 'INFUCISION HIT ') + name.toUpperCase(), text };
  return { title: event.ally ? 'TREATED BY MEDESCISION' : 'HIT BY INFUCISION', text };
}
