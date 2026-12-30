// Edge of Victory: what a knight finds on the way. Everyone arrives with a sword and nothing else; a Technique, a spell
// (or a shield), and an ultimate are each something picked up off the ground, and one of each is all anyone will carry.
// What each find is called, what it gives and how it is dealt over a battlefield is said here and nowhere else; the rule
// for taking one is shared/sim/edgeFinds.mjs, its look is client/worlds/edgeFindModels.mjs.

const find = (kind, what, form, title, gives, note) => Object.freeze({ kind, what, form, title, gives, note });

/** Every find, by what it gives. `form`: how it is drawn. `gives`: the ability, by the name the Armory has for it. */
export const EDGE_FINDS = Object.freeze({
  // Techniques are books
  to_the_point: find('technique', 'to_the_point', 'book', 'How to Throw', 'To the Point', 'Chapter one: letting go.'),
  whirl_wind: find('technique', 'whirl_wind', 'book', 'Save Time and Cut Everything', 'Cutting Corners', 'The corners are missing.'),
  rigid_riposte: find('technique', 'rigid_riposte', 'book', 'Excuse You?', 'Rigid Riposte', 'You may pass instead.'),
  // spells are books too, each worn by its own element
  fireball: find('spell', 'fireball', 'book', 'Warming Up to People', 'Fireball', 'Slightly singed.'),
  coreflagration: find('spell', 'coreflagration', 'book', 'Hardcore', 'Coreflagration', 'You might want to look twice.'),
  frostfire: find('spell', 'frostfire', 'book', 'Breaking the Ice', 'Frostfire', 'For parties of two or more.'),
  gale: find('spell', 'gale', 'book', 'Winding Trail', 'Gale', 'The pages are bent.'),
  steel: find('spell', 'steel', 'book', 'Thick Skin for Sensitive Knights', 'Sheathe in Steel', 'A heavy read.'),
  line_of_conduct: find('spell', 'line_of_conduct', 'book', 'A Knight\u2019s Code of Conductivity', 'Line of Conduct', 'Read with dry hands.'),
  more_prowess: find('spell', 'more_prowess', 'book', 'How to Take a Compliment', 'More Prowess to You', 'And everything else.'),
  let_life_loose: find('spell', 'let_life_loose', 'book', 'Running Up a Tab', 'Let Life Loose', 'Pay as you go.'),
  endhance: find('spell', 'endhance', 'book', 'Show Your Working', 'Endhance', 'Every page is signed.'),
  cannonize: find('spell', 'cannonize', 'book', 'The Lives of the Paints', 'Cannonize', 'Mostly about one knight.'),
  heater: find('spell', 'heater', 'shield', 'A Heater Shield', 'Heater shield', 'One previous owner.'),
  pavise: find('spell', 'pavise', 'shield', 'A Pavise', 'Pavise', 'Technically a door.'),
  // ultimates are things that bring one back to mind
  vortex: find('ultimate', 'vortex', 'candle', 'The Unsnufferable Candle', 'Blister Ballet', 'We’ve asked it to stop, but it keeps going.'),
  sunder: find('ultimate', 'sunder', 'scales', 'A Pound of Feathers', 'Sunder All That Rusts', 'Weight a minute…'),
  one_hit_of_wonders: find('ultimate', 'one_hit_of_wonders', 'painting', 'One Hit of Wonders', 'All-Natural Disaster', 'You get hit with a sense of wonder.'),
  chivalry: find('ultimate', 'chivalry', 'chalkboard', 'An Unfinished Sum', 'Spells & Chivalry', 'Nobody has checked the working.'),
  // and one is for lying down
  pillow: find('rest', 'pillow', 'pillow', 'A Pillow', 'Heals while you lie on it', 'What’s that doing here? You should probably use it…'),
});

export const edgeFind = (what) => (Object.hasOwn(EDGE_FINDS, String(what)) ? EDGE_FINDS[what] : null);
const all = (kind, except = []) => Object.values(EDGE_FINDS).filter((f) => f.kind === kind && !except.includes(f.what)).map((f) => f.what);
export const EDGE_TECHNIQUES = Object.freeze(all('technique'));
export const EDGE_ULTIMATES = Object.freeze(all('ultimate'));
export const EDGE_SPELLS = Object.freeze(all('spell'));

/** What a knight has in the place a find of this kind would go (null: an empty place). */
export const carriedIn = (player, kind) => (kind === 'rest' ? null : player?.[kind] ?? null);

/** Whether walking over it is enough: the place for it is empty. Anything else is asked for, and swapped. */
export const takesUnasked = (player, pickup) => pickup?.kind !== 'rest' && !carriedIn(player, pickup?.kind);

/** Resting on a pillow: how long, how much of it comes back, and how long before moving counts as getting up. */
export const EDGE_REST = Object.freeze({ seconds: 3, heals: 45, settles: 0.4, discards: 0.9 });

// a small stream of numbers out of one, the same on a replay
export function edgeDice(seed) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffled = (list, roll) => { const out = [...list]; for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(roll() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };

/**
 * What lies where this match. A spot asks for a kind (`technique`, `spell`, `ultimate`, `rest`); each kind is dealt like
 * a pack of cards, so every Technique and every spell turns up before any turns up twice. Of the places an ultimate
 * might be, only `ultimates` have one: which, nobody is told.
 */
export function dealEdgeFinds(spots, seed, { ultimates = 2 } = {}) {
  const roll = edgeDice(seed), packs = { technique: [], spell: [], ultimate: [] };
  const draw = (kind) => (packs[kind].length ? packs[kind] : (packs[kind] = shuffled({ technique: EDGE_TECHNIQUES, spell: EDGE_SPELLS, ultimate: EDGE_ULTIMATES }[kind], roll))).pop();
  const treasured = new Set(shuffled(spots.map((s, i) => (s.kind === 'ultimate' ? i : -1)).filter((i) => i >= 0), roll).slice(0, ultimates));
  return spots.map((s, i) => {
    const position = { x: s.x, y: s.y ?? 0, z: s.z };
    // (a place that might have had an ultimate and has not is not left bare)
    const kind = s.kind === 'ultimate' && !treasured.has(i) ? (roll() < 0.5 ? 'technique' : 'spell') : s.kind ?? 'spell';
    return { kind, what: kind === 'rest' ? 'pillow' : draw(kind), position };
  });
}

/** What the arrival notice says: whose road it was, and where it was going before this. */
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** The way a knight came from, by where on the field's rim he stands (north is -z, as on the map). */
export const cameFrom = (at, center = { x: 0, z: 0 }) => COMPASS[((Math.round(Math.atan2(at.x - center.x, -(at.z - center.z)) / (Math.PI / 4)) % 8) + 8) % 8];
const JOURNEYS = Object.freeze([
  (d) => `had been travelling from the ${d}, when\u2026`,
  () => 'had been on the road to sainthood, when\u2026',
  (d) => `had come out of the ${d} with a sword and no plan, when\u2026`,
  () => 'had been on the road to humility, and nearly there, when\u2026',
  (d) => `had been told there was an inn to the ${COMPASS[(COMPASS.indexOf(d) + 4) % 8]}, when\u2026`,
  () => 'had only stopped to ask for directions, when\u2026',
]);
/** One line of the journey, without the name: another one each match, the same for everyone who asks about this one. */
export const journeyLine = (at, turn = 0, center) => JOURNEYS[((turn % JOURNEYS.length) + JOURNEYS.length) % JOURNEYS.length](cameFrom(at, center));
export const JOURNEY_COUNT = JOURNEYS.length;
