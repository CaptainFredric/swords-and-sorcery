// Every kind of death the kill feed was asked about before its lines were declared as data, for the test that proves
// the declarations say exactly what the old code said (killFeedBaseline.json holds a digest of its answers). Only the
// tests use this; nothing in the game imports it.
import { createHash } from 'node:crypto';

export const SOURCES = Object.freeze(['sword', 'ram', 'gauntlet', 'fireball', 'burn', 'coreflagration', 'cannonize', 'frostfire', 'gale',
  'line_of_conduct', 'electrical_backlash', 'abyss', 'fight-flight-repeater', 'fight-flight-rotor', 'fight-flight-burning-ground',
  'fight-flight-terminal', 'fight-flight-collapse', 'bibye-siege', 'bibye-conditioning', 'bibye-shockwave', 'bibye-sharp-turn',
  'bibye-blade-sweep', 'so-fist', 'so-fist-flick', 'so-fist-collapse', 'hellping-crush', 'knock-on-steel', 'rupture', 'vortex',
  'ember', 'vortexFire', 'vortexBlaze', 'one_hit_of_wonders', 'one_hit_ground_fire', 'one_hit_air_fire', 'one_hit_charge_fire',
  'one_hit_lightning_ground', 'one_hit_vortex', 'wall-impact', 'dragoon-rite-crew', 'dragoon-rite-of-ascension',
  'dragoon-rite-exhaust', 'dragoon-all-abort', 'dragoon-all-abort-crew', 'dragoon-abort', 'destroy', 'overheat',
  'dragoon-overheat', 'brimming-internal-heat', 'dragoon-flight-like-hell', 'dragoon-steam', 'dragoon-steam-fire-dot',
  'dragoon-leap-slam', 'dragoon-leap-ignition', 'dragoon-landing-slam', 'dragoon-landing-crush', 'dragoon-undercarriage-crush',
  'dragoon-raze', 'dragoon-raze-dot', 'dragoon-camp-fire', 'dragoon-desolation-spray', 'dragoon-flame', 'dragoon-flame-dot',
  'dragoon-radiant-heat', 'dragoon-steel-sweep', 'something-new']);
const CONTEXTS = [null, 'chivalry', 'sunder', 'rotorDash', 'coreflagration-first', 'coreflagration-final',
  'shocking-conduct-interrupted', 'lightning-teleport-slam', 'nearly-full-disaster', 'disaster-ground-slam',
  'disaster-windblade', 'disaster-terminal-fire'];
const FACTS = [{}, { extremeOverkill: true }, { sameKillerDeaths: 1 }, { sameKillerDeaths: 2 }, { sameKillerDeaths: 3 },
  { sameKillerDeaths: 3, sameTeamAsViewer: true }, { sameKillerDeaths: 4, guardWouldSave: true }, { guardWouldSave: true },
  { abandonedCaptureCircle: true, extremeOverkill: true }, { steeled: true }, { pelted: true },
  { elementalCauses: ['fire', 'gale'] }, { elementalCauses: ['fire'] }, { infusionTiers: { fire: 2 } },
  { infusionTiers: { fire: 1, frost: 1 } }, { infusionTiers: { fire: 1, frost: 1, gale: 1, steel: 1, lightning: 2 } }];
const PEOPLE = [['Rowan', 'Perry', 'A', 'B'], ['Silas', 'Squire Boris', 'p7', 'q3'], [null, 'Perry', null, 'B'], ['Perry', 'Perry', 'B', 'B']];
const MODES = [null, 'RENOWN_TRIALS', 'EDGE_OF_VICTORY', 'BREAKTHROUGH'];

/** One digest for each source, over every context, set of facts, pair of names, mode and a spread of moments. */
export function feedDigests(killFeedDeath, options = {}) {
  const out = {};
  for (const source of SOURCES) {
    const hash = createHash('sha256');
    for (const killContext of CONTEXTS) for (const facts of FACTS) for (const [killer, victim, killerId, victimId] of PEOPLE) for (const mode of MODES) {
      for (let i = 0; i < 8; i++) {
        const event = { type: 'death', source, killerId, victimId, at: 3 + i * 2.3, ...(killContext ? { killContext } : {}), ...facts };
        const copy = killFeedDeath(event, killer, victim, { mode, ...options });
        hash.update(copy ? `${copy.text}|${copy.kind}|${copy.streak ?? ''}\n` : 'null\n');
      }
    }
    out[source] = hash.digest('hex').slice(0, 16);
  }
  return out;
}
