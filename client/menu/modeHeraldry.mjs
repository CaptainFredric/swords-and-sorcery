// Every mode carries a standard of its own: a cloth (battle.css, by data-heraldry), an emblem, and a line of plain
// facts. The same standard hangs on the mode's card in the menu, over the countdown, on the gate and at the end of the
// match, so a mode is known by its colours before a word is read. Emblems are strings in a 48-unit square, drawn in the
// current colour.
const SWORD = '<path d="M22.4 25V6.5L24 3l1.6 3.500V25z" fill="currentColor" stroke-width=".8"/><path d="M18.5 25h11" stroke-width="2.6"/>';
const LONG = '<path d="M22.3 33V5.5L24 1.500l1.7 4V33z" fill="currentColor" stroke-width=".8"/><path d="M18.5 34h11M24 35v7" stroke-width="2.8"/><circle cx="24" cy="43.5" r="1.8" fill="currentColor" stroke-width="1"/>';
const CROSSED = `<g transform="rotate(42 24 25)">${LONG}</g><g transform="rotate(-42 24 25)">${LONG}</g>`;

export const MODE_HERALDRY = Object.freeze({
  // the crown over the coin it is paid in
  RENOWN_TRIALS: { name: 'RAMPAGE TO RENOWN', facts: 'Alone · wave after wave',
    emblem: '<path d="M11 18 8.5 6l8 5.500L24 3l7.5 8.5 8-5.500L37 18z" fill="currentColor" fill-opacity=".9"/><circle cx="24" cy="32" r="12" fill="currentColor" fill-opacity=".2" stroke-width="2.4"/><path d="m24 25 2 4.6 5 .5-3.7 3.3 1.1 4.900L24 35.700l-4.4 2.6 1.1-4.9-3.7-3.3 5-.5z" fill="currentColor" stroke="none"/>' },
  // the closing boundary, and one sword left inside it
  EDGE_OF_VICTORY: { name: 'EDGE OF VICTORY', facts: 'One life · last knight standing',
    emblem: `<circle cx="24" cy="24" r="21" stroke-width="1.6" stroke-dasharray="3 4.2" opacity=".6"/><circle cx="24" cy="24" r="15.5" stroke-width="2.6" stroke-dasharray="19 5.3"/><g transform="translate(5.3 7.5) scale(.78)">${SWORD}<path d="M24 26v9" stroke-width="2.8"/></g>` },
  // everybody's sword at once
  FFA: { name: 'FREE-FOR-ALL', facts: 'Every knight for himself · first to ten', emblem: [0, 72, 144, 216, 288].map((d) => `<g transform="rotate(${d} 24 24)"><path d="M22.6 19V5.500L24 2l1.4 3.500V19z" fill="currentColor" stroke-width=".6"/><path d="M20 19h8" stroke-width="2.2"/></g>`).join('') + '<circle cx="24" cy="24" r="2.4" fill="currentColor"/>' },
  // a gate with a way through it
  BREAKTHROUGH: { name: 'BREAKTHROUGH', facts: 'Teams · take the gate or hold it',
    emblem: '<path d="M7 44V21a17 17 0 0 1 34 0v23" stroke-width="3"/><path d="M14 44V15M34 44V15M8 24h9M31 24h9M8 34h7M33 34h7" stroke-width="2"/><path d="m26 5-7 13 7 3-8 11 7 2-5 11 12-14-7-3 8-10-7-3 5-8z" fill="currentColor" stroke-width=".8"/>' },
  // the peak, and whose flag is on it
  HIGH_GROUNDS: { name: 'HIGH GROUNDS', facts: 'Teams · five footholds, both ways',
    emblem: '<path d="M3 43 19 20l8 11 6-7 12 19z" fill="currentColor" fill-opacity=".3" stroke-width="2.4"/><path d="m13.5 28 5.5-8 5.6 7.7-3.6-1.2-2.2 2.7-2-2.400z" fill="currentColor" stroke="none"/><path d="M19 20V4" stroke-width="2.4"/><path d="M19 4.500c5-2.5 8 2.5 13 0v8.500c-5 2.5-8-2.5-13 0z" fill="currentColor"/>' },
  // the sun going down behind the wall
  RESTLESS_DAY: { name: 'RESTLESS DAY', facts: 'Five against five · before sundown',
    emblem: '<path d="M12.5 29a11.5 11.5 0 0 1 23 0z" fill="currentColor" fill-opacity=".85"/><path d="M24 12V5M12.5 16.5 8 11.500M35.5 16.500l4.5-5M7.5 25.500H2.500M45.5 25.500h-5" stroke-width="2.6"/><path d="M4 44V30h6v4h5v-4h6v4h6v-4h6v4h5v-4h6v14z" fill="currentColor" fill-opacity=".3" stroke-width="2.2"/>' },
  SIEGE_BLADES: { name: 'SIEGE BLADES', facts: 'Man-Made machine vs Machine Man Made',
    emblem: `<circle cx="24" cy="29" r="14" stroke-width="3"/><circle cx="24" cy="29" r="3.5" fill="currentColor"/><path d="M24 15v28M10 29h28M14 19l20 20M34 19 14 39" stroke-width="1.8"/><g transform="translate(4.8 -2) scale(.8)">${SWORD}</g>` },
  DUEL: { name: 'DUEL', facts: 'One rival', emblem: CROSSED },
  BOT_DUEL: { name: 'BOT DUEL', facts: 'One rival', emblem: CROSSED },
});
const PLAIN = MODE_HERALDRY.DUEL;

export function heraldryFor(mode) { return MODE_HERALDRY[mode] ?? PLAIN; }
export function emblemSvg(mode) { return `<svg viewBox="0 0 48 48" aria-hidden="true">${heraldryFor(mode).emblem}</svg>`; }
/** Give an element its mode's colours, and (where it has a place for one) the emblem. */
export function wearHeraldry(element, mode, emblem = null) {
  if (!element) return;
  const id = MODE_HERALDRY[mode] ? mode : 'DUEL';
  if (element.dataset.heraldry !== id) element.dataset.heraldry = id;
  if (emblem && emblem.dataset.emblem !== id) { emblem.dataset.emblem = id; emblem.innerHTML = emblemSvg(id); }
}

/**
 * How a finished match is dressed: 'won', 'lost' or 'drawn' for me, over which mode's name, and my own figures.
 */
export function endLook(snapshot, myId) {
  const me = snapshot?.players?.find((p) => p.id === myId) ?? null, trial = snapshot?.renownTrial;
  const result = snapshot?.mode === 'RENOWN_TRIALS' ? (trial?.termination === 'completed' ? 'won' : 'lost')
    : snapshot?.winnerTeam ? (me?.team === snapshot.winnerTeam ? 'won' : 'lost')
      : snapshot?.winnerId ? (snapshot.winnerId === myId ? 'won' : 'lost') : snapshot?.mode === 'EDGE_OF_VICTORY' ? 'lost' : 'drawn';
  const figures = me ? [
    ...(snapshot.mode === 'RENOWN_TRIALS' ? [[trial?.waveIndex ?? 0, trial?.waveIndex === 1 ? 'WAVE' : 'WAVES']] : []),
    [me.kills ?? 0, 'FELLED'],
    ...(['RENOWN_TRIALS', 'EDGE_OF_VICTORY'].includes(snapshot.mode) ? [] : [[me.deaths ?? 0, me.deaths === 1 ? 'DEATH' : 'DEATHS']]),
    [me.parries ?? 0, me.parries === 1 ? 'PARRY' : 'PARRIES'],
  ] : [];
  return { result, name: heraldryFor(snapshot?.mode).name, figures, finish: snapshot?.finishReason === 'sundown' ? 'sundown' : '' };
}
