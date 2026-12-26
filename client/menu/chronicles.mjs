// Castle Chronicles as an encyclopedia: which objects it has, in what chapters, and what is written beside each. The
// words are the ones the game already uses for them (the finds': shared/src/edgeFinds.mjs, the kit's: armoryView.mjs,
// the machines': siegeArmoryView.mjs), so nothing here can say otherwise than they do. Pure; the page is
// ChroniclesPage.mjs, and what stands on the stone beside it chronicleStand.mjs.
import { EDGE_FINDS } from '../../shared/src/edgeFinds.mjs';
import { armoryView } from './armoryView.mjs';
import { siegeArmoryView } from './siegeArmoryView.mjs';

const kit = armoryView('fireball');
const wordsFor = (id) => [...kit.techniques, ...kit.spells, ...kit.ultimates].find((card) => card.id === id) ?? null;
const paragraphs = (text) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const entry = (id, shows, name, tag, note, body, lore = null) => Object.freeze({ id, shows, name, tag, note, body: Object.freeze(body), lore });

const KIND = Object.freeze({ technique: 'TECHNIQUE', spell: 'SPELL', ultimate: 'ULTIMATE' });
const finds = (wanted) => Object.values(EDGE_FINDS).filter(wanted).map((found) => {
  if (found.kind === 'rest') return entry(found.what, 'find', found.title, 'FOR LYING DOWN', found.note, ['Lie down on it and it heals you, a little at a time. It is good for one rest. After that it is a pillowcase.']);
  const words = wordsFor(found.what), kind = found.form === 'shield' ? 'IN PLACE OF A SPELL' : KIND[found.kind];
  return entry(found.what, 'find', found.title, found.form === 'shield' ? kind : `${kind} · ${found.gives.toUpperCase()}`, found.note, [words.line], words.lore);
});

const machines = siegeArmoryView().map((machine) => entry(machine.id, 'machine', machine.name, 'SIEGE MACHINE', machine.subtitle, paragraphs(machine.line)));

/** The chapters that have objects in them, in order: { id, label, brief, groups: [{ label, entries }] }. */
export const CHRONICLE_CHAPTERS = Object.freeze([
  Object.freeze({ id: 'finds', label: 'FINDS', brief: 'What lies along the way in Edge of Victory. Choose one, then drag it to turn it over.', groups: Object.freeze([
    { label: 'TECHNIQUES', entries: finds((f) => f.kind === 'technique') },
    { label: 'SPELLS', entries: finds((f) => f.kind === 'spell' && f.form === 'book') },
    { label: 'SHIELDS', entries: finds((f) => f.form === 'shield') },
    { label: 'ULTIMATES', entries: finds((f) => f.kind === 'ultimate') },
    { label: 'REST', entries: finds((f) => f.kind === 'rest') },
  ].map(Object.freeze)) }),
  Object.freeze({ id: 'engines', label: 'ARMS & ENGINES', brief: 'The sword, the siege machines, and somebody they are often used on. Choose one, then drag it to turn it round.', groups: Object.freeze([
    { label: 'ARMS', entries: [entry('longsword', 'sword', kit.blade.name, 'SWORD', 'Every Spellblade arrives with one.', [
      'Three cuts to a combo, a Guard, and a Parry for anyone who times it. An open book serves as its crossguard.',
      'In Edge of Victory it is all anyone starts with. Thrown, dropped or knocked away, it has to be fetched.'])] },
    { label: 'SIEGE MACHINES', entries: machines },
    { label: 'INSTITUTIONS', entries: [entry('renowner', 'renowner', 'The Rightful Renowner', 'INSTITUTION', 'It pays out. Eventually.', [
      'In Rampage to Renown it judges each wave, then settles what was earned.',
      'In Restless Day it stands at the heart of the castle. Five attackers want it down before sunset, and the defenders would rather keep it.'])] },
  ].map(Object.freeze)) }),
]);

export const CHRONICLE_ENTRIES = Object.freeze(CHRONICLE_CHAPTERS.flatMap((chapter) => chapter.groups.flatMap((group) => group.entries)));
export const chronicleEntry = (id) => CHRONICLE_ENTRIES.find((e) => e.id === id) ?? null;
export const chapterEntries = (id) => CHRONICLE_CHAPTERS.find((c) => c.id === id)?.groups.flatMap((g) => g.entries) ?? [];

/** The one `step` along from `id` in its own chapter, round and round. */
export function besideEntry(id, step) {
  const chapter = CHRONICLE_CHAPTERS.find((c) => chapterEntries(c.id).some((e) => e.id === id));
  if (!chapter) return null;
  const all = chapterEntries(chapter.id), at = all.findIndex((e) => e.id === id);
  return { entry: all[(at + step + all.length) % all.length], at: at + 1, of: all.length };
}

/** Where each entry's picture is on the sheet (client/assets/menu-commands/chronicle-objects.webp, scripts/render-chronicle-objects.mjs). */
export const CHRONICLE_SHEET = Object.freeze({ columns: 6, rows: 4, cell: 128 });
export function sheetPosition(id) {
  const at = CHRONICLE_ENTRIES.findIndex((e) => e.id === id), { columns, rows } = CHRONICLE_SHEET;
  return at < 0 ? null : { x: (at % columns) / (columns - 1) * 100, y: Math.floor(at / columns) / (rows - 1) * 100 };
}
