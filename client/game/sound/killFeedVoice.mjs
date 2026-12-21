// Direct responses belong to the selected variant, not the rendered sentence.
// Eligibility is rolled from the same authoritative death on every client;
// the local voice director still decides whether the speaker can be heard.
const PAIRS = Object.freeze({
  'dragoon.inferno.rocketScience': ['magicDefeat', 'victim', .75, ['dragoon-flight-like-hell']],
  'dragoon.inferno.showers': ['funLifetime', 'killer', .30, ['dragoon-flight-like-hell']],
  'dragoon.crushed.covered': ['wrongRest', 'victim', .30, ['dragoon-landing-crush','dragoon-undercarriage-crush']],
  'remark.remembered': ['goodLuckForgettingMe', 'victim', .30, ['sword']],
  'lightning.insulate': ['armorHoldingBack', 'victim', .30, ['line_of_conduct']],
  'sunder.staggering': ['staggerDisplay', 'killer', .30, ['rupture']],
  'fist.punch.offered': ['handshakePayoff', 'killer', .30, ['so-fist']],
  'fist.punch.handshake': ['handshakePayoff', 'killer', .30, ['so-fist']],
  'sword.putDown': ['briefNap', 'victim', .25, ['sword']],
  'dragoon.burnout.line': ['dismissed', 'killer', .25, ['dragoon-flame-dot','dragoon-radiant-heat','dragoon-raze-dot','dragoon-camp-fire']],
  'burn.stopped': ['choseNotSurvive', 'killer', .25, ['burn']],
});

export function feedVoiceRoll(event, salt) {
  const key = `${event.source}:${event.killerId}:${event.victimId}:${Math.round(event.at * 1000)}:${salt}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

export function feedVoicePreference(id, event, { practice = false, roll = feedVoiceRoll } = {}) {
  if (!event?.victimId || !Number.isFinite(event.at)) return null;
  const killer = event.killerId && event.killerId !== event.victimId ? event.killerId : null;
  if (id === 'abyss.credited.grounded' || id === 'abyss.credited.courtesy') {
    if (!killer || event.source !== 'abyss') return null;
    const r = roll(event, 'grounded-response');
    return r < .6 ? { line: 'youreGrounded', speaker: killer } :
      r < .72 ? { line: 'thinkAbout', speaker: killer } : null;
  }
  const pair = PAIRS[id];
  if (!pair) return null;
  const [line, role, chance, sources] = pair;
  if (!sources.includes(event.source) && !(id === 'sunder.staggering' && event.killContext === 'sunder')) return null;
  if (id === 'lightning.insulate' && !event.steeled) return null;
  const speaker = role === 'killer' ? killer : event.victimId;
  if (!speaker || (line === 'briefNap' && (practice || event.decisive ||
      !Number.isFinite(event.respawnAt) || event.respawnAt <= event.at))) return null;
  if (roll(event, id) >= chance) return null;
  return { line, speaker, ...(line === 'briefNap' ? { opens: 'nap', part: 0 } : {}) };
}
