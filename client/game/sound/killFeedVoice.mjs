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
  'abyss.credited.sent': ['underworld', 'victim', .5, ['abyss']],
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

// A third knight has to be close, looking at the fall, and have an unobstructed
// view of it. A selected line alone does not mean anyone else witnessed it.
export function feedWitnessPreference(id, event, players, clearView, roll=feedVoiceRoll) {
  if (!['remarkable.remembered.line','remark.remembered','vortex.excessive.line','remarkable.skull.line'].includes(id) ||
      !event?.victimId || !Number.isFinite(event.at) || roll(event,'feed-witness')>=.3) return null;
  const victim=players.find(p=>p.id===event.victimId)?.position;
  if (!victim) return null;
  const witnesses=players.flatMap(p=>{
    if(p.id===event.victimId||p.id===event.killerId||p.alive!==true||!p.position||!Number.isFinite(p.yaw))return [];
    const dx=victim.x-p.position.x,dz=victim.z-p.position.z,dy=victim.y-p.position.y;
    const flat=Math.hypot(dx,dz),distance=Math.hypot(flat,dy);
    if(!Number.isFinite(distance)||distance>12||Math.abs(dy)>5||
      (flat>1&&(dx*-Math.sin(p.yaw)+dz*-Math.cos(p.yaw))/flat<.65)||!clearView(p.position,victim))return [];
    return [{id:p.id,distance}];
  }).sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
  return witnesses.length?{line:'certainlyAWay',speaker:witnesses[0].id}:null;
}
