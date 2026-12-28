// Castle Chronicles as an encyclopedia: which objects it has, in what chapters, and what is written beside each. The
// words are the ones the game already uses for them (the finds': shared/src/edgeFinds.mjs, the kit's: armoryView.mjs,
// the machines': siegeArmoryView.mjs, the modes': march.mjs and modeHeraldry.mjs), so nothing here can say otherwise
// than they do; only the places had none, and have theirs here. Pure; the page is
// ChroniclesPage.mjs, and what stands on the stone beside it chronicleStand.mjs.
import { EDGE_FINDS } from '../../shared/src/edgeFinds.mjs';
import { PICTURED } from './chronicleSheet.mjs';
import { armoryView } from './armoryView.mjs';
import { siegeArmoryView } from './siegeArmoryView.mjs';
import { battleOrders } from './march.mjs';
import { MODE_HERALDRY } from './modeHeraldry.mjs';
import { WORLD_NAMES } from './lobbyView.mjs';
import { arenasForMode } from '../../shared/src/modes.mjs';

const kit = armoryView('fireball');
const wordsFor = (id) => [...kit.techniques, ...kit.spells, ...kit.ultimates].find((card) => card.id === id) ?? null;
const paragraphs = (text) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const entry = (id, shows, name, tag, note, body, lore = null) => Object.freeze({ id, shows, name, tag, note, body: Object.freeze(body), lore });

const KIND = Object.freeze({ technique: 'TECHNIQUE', spell: 'SPELL', ultimate: 'ULTIMATE' });
const finds = (wanted) => Object.values(EDGE_FINDS).filter(wanted).map((found) => {
  if (found.kind === 'rest') return entry(found.what, 'find', found.title, 'FOR LYING DOWN', found.note, ["It's good for a quick nap. Afterward, it becomes warm. Warm pillows are not comfortable."]);
  const words = wordsFor(found.what), kind = found.form === 'shield' ? 'IN PLACE OF A SPELL' : KIND[found.kind];
  return entry(found.what, 'find', found.title, found.form === 'shield' ? kind : `${kind} · ${found.gives.toUpperCase()}`, found.note, [words.line], words.lore);
});

const machines = siegeArmoryView().map((machine) => entry(machine.id, 'machine', machine.name, 'SIEGE MACHINE', machine.subtitle, paragraphs(machine.line)));

const place = (id, note, ...body) => entry(`place:${id}`, 'place', WORLD_NAMES[id] ?? 'Greener Pastures', id === 'greener-pastures' ? 'TUTORIAL' : 'BATTLEFIELD', note, body);
const PLACES = Object.freeze({
  EDGE: [
    place('standing-ground', 'Twelve roads in. One knight out.', 'A keep that fell long ago, with twelve knights round it, one to each road.',
      'About it lie a henge older than the keep, a chapel without a roof, a village round its green, a hill fort, an orchard, a pinewood, and the camp the keep was taken from.'),
    place('cold-shoulder', 'An army stopped here for one night. Its engines are still here.', 'A high pass in winter. The Mere is frozen over in the middle of everything.',
      'Round it are a shrine, an old wall, a hamlet with its fires still lit, the winter quarters, and an inn called the Long Way Round.'),
  ],
  ARENAS: [
    place('castleward', 'Home. People keep fighting in it.', 'A castle town and its green. Ramps climb to the castle terrace, which is a good place to be hit from.'),
    place('ruined-keep', 'Taken by siege, and left half fallen.', 'The Ward is broken up by fallen masonry, and the Great Hall has lost half its roof. A stair climbs to the Gallery; so does a Gale driven into the ground at its foot.',
      'To the west the wall is gone. So is the ground.'),
    place('court-of-merit', 'Everyone here is judged. Some of them twice.', 'A marble floor, walled in by the stands of those who come to watch. Four columns give a breath of cover.',
      'The Rightful Renowner sits at the north end and weighs what is done in front of it.'),
  ],
  SIEGES: [
    place('bastion-breach', 'The gate is the short way in.', 'An open approach under the walls, a covered alley to the west of it, and then the courtyard.', 'Past the gatehouse is the High Sanctum, where the defenders would rather it ended.'),
    place('outerworks', 'Everything a castle puts in front of itself.', 'A wide siege road runs up to the Forward Redoubt, through a breach in the wall, and on to the Barbican Gate.',
      'A sunken trench on the west gets people past the ballista. A high parapet on the east looks down on all of it.'),
    place('blackbell-foundry', 'It makes one thing, and it is very loud.', 'The Chain Yard comes first, with a gantry down one side and a casting trench down the other. Past the blast portal hangs the Great Bell.'),
    place('high-grounds', 'Mind the view.', 'Five footholds across colossal flowering trees, great bridges and an abyss. Treetop lanes and the main siege road offer different ways through.'),
    place('restless-day', 'One castle, one day.', 'The attackers muster in their camp, cross the approach, and have two curtain walls to get past. The defenders have the walls, the gates and an early night to look forward to.',
      'The Rightful Renowner stands on its dais at the heart of it.'),
  ],
  LEARNING: [place('greener-pastures', 'Where knights are taught.', 'A long walk through meadows, orchards and hayfields, with a lesson at every stop. This is the part with the Broken Bridge.')],
});

const MODE_NAMES = Object.freeze({ RENOWN_TRIALS: 'Rampage to Renown', EDGE_OF_VICTORY: 'Edge of Victory', FFA: 'Free-for-All', BREAKTHROUGH: 'Breakthrough', HIGH_GROUNDS: 'High Grounds', RESTLESS_DAY: 'Restless Day', SIEGE_BLADES: 'Siege Blades', DUEL: 'Duel' });
const mode = (id, tag, ...body) => entry(`mode:${id}`, 'mode', MODE_NAMES[id], tag, `${MODE_HERALDRY[id].facts}.`, body);
const sides = (id) => [`Attackers: ${battleOrders(id, 'ATTACKERS')}`, `Defenders: ${battleOrders(id, 'DEFENDERS')}`];
const MODES = Object.freeze([
  mode('RENOWN_TRIALS', 'MODE OF METTLE', 'Survive escalating waves. The Renowner judges each wave before settling earned Renown.', 'Overtime puts you at risk of execution.'),
  mode('EDGE_OF_VICTORY', 'MODE OF METTLE', battleOrders('EDGE_OF_VICTORY'), 'Nothing outside the boundary will hurt you: it is how far your knight can bring himself to go from a fight, and it closes.',
    'Two who fight each other near it get a smaller one of their own, until one falls.'),
  mode('FFA', 'MODE OF METTLE', 'Every Spellblade for themselves. First to ten across classic arenas.'),
  mode('BREAKTHROUGH', 'MODE OF METTLE', ...sides('BREAKTHROUGH')),
  mode('HIGH_GROUNDS', 'MODE OF METTLE', battleOrders('HIGH_GROUNDS'), 'Both armies attack, and any foothold can be taken back.'),
  mode('RESTLESS_DAY', 'MODE OF METTLE', ...sides('RESTLESS_DAY')),
  mode('SIEGE_BLADES', 'SIEGE MACHINES', battleOrders('SIEGE_BLADES')),
  mode('DUEL', 'ONE AGAINST ONE', 'First to ten kills. The other one may be a bot, or may just fight like one.'),
]);

/** The chapters that have objects in them, in order: { id, label, brief, named (each has its
 * name beside its picture), groups: [{ label, entries }] }. */
export const CHRONICLE_CHAPTERS = Object.freeze([
  Object.freeze({ id: 'finds', label: 'FINDS', brief: 'What lies along the way in Edge of Victory. Choose one, then drag it to turn it over.', groups: Object.freeze([
    { label: 'TECHNIQUES', entries: finds((f) => f.kind === 'technique') },
    { label: 'SPELLS', entries: finds((f) => f.kind === 'spell' && f.form === 'book') },
    { label: 'SHIELDS', entries: finds((f) => f.form === 'shield') },
    { label: 'ULTIMATES', entries: finds((f) => f.kind === 'ultimate') },
    { label: 'REST', entries: finds((f) => f.kind === 'rest') },
  ].map(Object.freeze)) }),
  Object.freeze({ id: 'engines', label: 'ENGINES', brief: 'The sword, the siege machines, and two institutions. Choose one, then drag it to turn it round.', groups: Object.freeze([
    { label: 'ARMS', entries: [entry('longsword', 'sword', kit.blade.name, 'SWORD', 'Every Spellblade arrives with one.', [
      'Three cuts to a combo, a Guard, and a Parry for anyone who times it. An open book serves as its crossguard.',
      'In Edge of Victory it is all anyone starts with. Thrown, dropped or knocked away, it has to be fetched.'])] },
    { label: 'SIEGE MACHINES', entries: machines },
    { label: 'INSTITUTIONS', entries: [entry('renowner', 'renowner', 'The Rightful Renowner', 'INSTITUTION', 'It pays out. Eventually.', [
      'In Rampage to Renown it judges each wave. Clear one in time and it pays in Renown, more for being quick. Clear one late and it pays a single coin, or nothing, or puts an end to the matter.',
      'In Restless Day it stands at the heart of the castle. Five attackers want it down before sunset, and the defenders would rather keep it.']),
    entry('standby_tents', 'tents', 'The Standby Tents', 'INSTITUTION', 'One Spellblade goes in. Another comes out.', [
      'Two tents in Decideyard, one marked ENTER and one marked EXIT. A Spellblade walks into the first. Moments later, a different Spellblade walks out of the second.',
      'Both have the same name, the same wounds and the same spells. They have never met.'])] },
  ].map(Object.freeze)) }),
  Object.freeze({ id: 'places', label: 'PLACES', named: true, brief: 'Every battlefield, small enough to stand on a table. Choose one, then drag it to look round it.', groups: Object.freeze([
    { label: 'EDGE OF VICTORY', entries: PLACES.EDGE },
    { label: 'ARENAS', entries: PLACES.ARENAS },
    { label: 'SIEGES', entries: PLACES.SIEGES },
    { label: 'LESSONS', entries: PLACES.LEARNING },
  ].map(Object.freeze)) }),
  Object.freeze({ id: 'modes', label: 'MODES', named: true, brief: 'What there is to fight over, and the standard each of them is fought under.', groups: Object.freeze([
    { label: 'MODES OF METTLE', entries: MODES.slice(0, 6) },
    { label: 'AND ELSEWHERE', entries: MODES.slice(6) },
  ].map(Object.freeze)) }),
]);

export const CHRONICLE_ENTRIES = Object.freeze(CHRONICLE_CHAPTERS.flatMap((chapter) => chapter.groups.flatMap((group) => group.entries)));
export const chronicleEntry = (id) => CHRONICLE_ENTRIES.find((e) => e.id === id) ?? null;
export const chapterOf = (id) => CHRONICLE_CHAPTERS.find((c) => c.groups.some((g) => g.entries.some((e) => e.id === id)))?.id ?? null;
export const chapterEntries = (id) => CHRONICLE_CHAPTERS.find((c) => c.id === id)?.groups.flatMap((g) => g.entries) ?? [];

/** The one `step` along from `id` in its own chapter, round and round. */
export function besideEntry(id, step) {
  const chapter = CHRONICLE_CHAPTERS.find((c) => chapterEntries(c.id).some((e) => e.id === id));
  if (!chapter) return null;
  const all = chapterEntries(chapter.id), at = all.findIndex((e) => e.id === id);
  return { entry: all[(at + step + all.length) % all.length], at: at + 1, of: all.length };
}

/** The sheet the entries' pictures are on (client/assets/menu-commands/chronicle-objects.webp, scripts/render-chronicle-objects.mjs). */
export const CHRONICLE_SHEET = Object.freeze({ columns: 8, rows: 6, cell: 128 });
/** Where its picture is, by the record of what was drawn there (chronicleSheet.mjs), or null where none has been drawn yet. */
export function sheetPosition(id) {
  const at = PICTURED.indexOf(id), { columns, rows } = CHRONICLE_SHEET;
  return at < 0 ? null : { x: (at % columns) / (columns - 1) * 100, y: Math.floor(at / columns) / (rows - 1) * 100 };
}

// What goes with what. An affliction is written 'affliction:<its id in ui/afflictionView.mjs>'.
const PAIRS = Object.freeze([
  ['fireball', 'affliction:burning'], ['coreflagration', 'affliction:burning'], ['dragOon', 'affliction:burning'], ['vortex', 'affliction:burning'],
  ['frostfire', 'affliction:chilled'], ['vortex', 'affliction:chilled'], ['biBye', 'affliction:chilled'],
  ['gale', 'affliction:blustered'], ['vortex', 'affliction:blustered'], ['one_hit_of_wonders', 'affliction:blustered'],
  ['line_of_conduct', 'affliction:conduct'], ['one_hit_of_wonders', 'affliction:conduct'],
  ['one_hit_of_wonders', 'affliction:shaken'], ['one_hit_of_wonders', 'affliction:frostbound'], ['one_hit_of_wonders', 'affliction:frozen'], ['one_hit_of_wonders', 'affliction:rupture'],
  ['sunder', 'affliction:tornGround'], ['sunder', 'affliction:lackingIntegrity'], ['to_the_point', 'affliction:staggered'],
  ['medescision', 'affliction:leftUnspeared'], ['medescision', 'affliction:underTreatment'], ['medescision', 'affliction:medicine'],
  ['fightFlight', 'affliction:inDisgrace'], ['fightFlight', 'affliction:inDenial'],
  ['to_the_point', 'longsword'], ['sunder', 'longsword'], ['sunder', 'to_the_point'],
  ['renowner', 'mode:RENOWN_TRIALS'], ['renowner', 'mode:RESTLESS_DAY'], ['renowner', 'place:court-of-merit'], ['standby_tents', 'place:castleward'],
  ...machines.map((machine) => [machine.id, 'mode:SIEGE_BLADES']),
  ...MODES.flatMap(({ id }) => arenasForMode(id.slice(5)).map((world) => [id, `place:${world}`])),
].map(Object.freeze));

/** What an entry is called where it is linked to: a book by what it teaches, not by its title. */
export function linkName(id) {
  const found = EDGE_FINDS[id];
  return found && found.kind !== 'rest' && found.form !== 'shield' ? found.gives : chronicleEntry(id)?.name ?? '';
}

/** What to turn to from `id`: other entries' ids, and afflictions'. (Every find leads to Edge of Victory; it does not list them all.) */
export function seeAlso(id) {
  const beside = PAIRS.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
  if (chapterOf(id) === 'finds') beside.push('mode:EDGE_OF_VICTORY');
  return [...new Set(beside)];
}
