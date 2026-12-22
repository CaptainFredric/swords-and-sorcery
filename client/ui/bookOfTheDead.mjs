// The Book of the Dead: every line the kill feed can print, for the Credits (CreditsPanel.mjs). Nothing is written
// here: the lines, what causes them and what they need are the feed's own declarations (client/game/killFeedLines.mjs),
// and the colours are worked out from a sample death by the same code that colours the feed. A line added there appears
// here by itself.
import { ASIDES, COLLECTIVES, CONDITIONS, LINES_BY_ID, RULES, SHELVES, fillLine } from '../game/killFeedLines.mjs';
import { killFeedAppearance, killFeedSpans } from '../game/killFeedColor.mjs';
import { highlight, normalize } from './creditsSearch.mjs';
import { iconSvg } from './icons.mjs';

export const BOOK = Object.freeze({
  title: 'THE BOOK OF THE DEAD',
  subtitle: 'The Passed is in the Past.',
  note: 'Every line of the kill feed. Rowan and Perry stand in for the knights involved.',
});

const OTHERS = ['Basil', 'Bram'];
/** Who a sample of this line is about: Rowan kills, Perry falls (or Perry is the one they all gang up on). */
const peopleOf = (owner) => ({ k: 'Rowan', v: 'Perry', o: 'Rowan', n: 3, names: owner === COLLECTIVES.heroes ? ['Rowan', ...OTHERS] : ['Perry', ...OTHERS] });

/** A sample death that earns the line: what the server would send for it. */
export function sampleDeath(owner, line = null) {
  const sources = owner.sources ?? [];
  const uncredited = owner.credited === false || owner.credited === null;
  return {
    type: 'death', source: sources.find((s) => s !== '*') ?? 'sword', victimId: 'perry', killerId: uncredited ? null : 'rowan', at: 0,
    ...(owner.context?.[0] ? { killContext: owner.context[0] } : {}), ...(owner.example ?? {}),
    ...(owner.needs ? CONDITIONS[owner.needs].facts ?? {} : {}), ...(line?.if ? CONDITIONS[line.if].facts ?? {} : {}),
  };
}
/** What the client must have seen for a sample of it (killFeedChoice's context). */
export const sampleContext = (owner) => (owner.needs ? CONDITIONS[owner.needs].context ?? {} : {});
/** The mode a sample of the line belongs to, when it only appears in one. */
export const sampleMode = (owner, line = null) => (line?.if ? CONDITIONS[line.if].mode : null) ?? owner.mode?.[0] ?? null;

const asks = (owner, line = null) => [line?.if ? CONDITIONS[line.if].says : null, owner.needs ? CONDITIONS[owner.needs].says : null, owner.asks].filter(Boolean).join(' ');
const words = (source) => (source === '*' ? '' : source.replace(/[-_]/g, ' '));

let book = null;
/** Every line once, in the book's order: { id, shelf, group, text, tone, infusions, evolves, causes: [{ when, asks }], find }. */
export function bookEntries() {
  if (book) return book;
  const entries = new Map();
  const owners = [...RULES, ...ASIDES, ...Object.values(COLLECTIVES)].filter((owner) => owner.lines);
  for (const owner of owners) for (const line of owner.lines) {
    if (!line.id) continue;
    const [shelf, group] = (line.shelf ?? owner.shelf).split('/');
    const look = killFeedAppearance(sampleDeath(owner, line));
    entries.set(line.id, { id: line.id, shelf, group, text: fillLine(line.text, peopleOf(owner)), tone: look.tone, infusions: look.infusions,
      oneMode: Boolean(owner.mode), evolves: Boolean(owner.evolves), causes: [{ when: line.when ?? owner.when, asks: asks(owner, line) }], sources: new Set(owner.sources ?? []) });
  }
  // the same words for another death: one entry, with that cause beside its own
  for (const owner of owners) for (const line of owner.lines) {
    if (!line.ref) continue;
    const entry = entries.get(LINES_BY_ID.get(line.ref).line.id);
    const cause = { when: owner.when, asks: asks(owner, line) };
    if (!entry.causes.some((c) => c.when === cause.when)) entry.causes.push(cause);
    for (const source of owner.sources ?? []) entry.sources.add(source);
  }
  const order = SHELVES.flatMap((shelf) => shelf.groups.map((group) => `${shelf.id}/${group.id}`));
  book = [...entries.values()].map((entry) => {
    const shelf = SHELVES.find((s) => s.id === entry.shelf), group = shelf.groups.find((g) => g.id === entry.group);
    const tones = [entry.tone, ...entry.infusions.map((i) => i.tone)].filter((t) => !['sword', 'self', 'mixed'].includes(t));
    return Object.freeze({ ...entry, sources: [...entry.sources],
      find: normalize([entry.text, ...entry.causes.flatMap((c) => [c.when, c.asks]), shelf.title, group.title, ...[...entry.sources].map(words), ...tones].join(' • ')) });
  }).sort((a, b) => order.indexOf(`${a.shelf}/${a.group}`) - order.indexOf(`${b.shelf}/${b.group}`) || a.oneMode - b.oneMode);
  return book;
}

/** What the terms find, every one of them somewhere in the line, its causes, its shelf or its elements. */
export const searchBook = (terms) => bookEntries().filter((entry) => terms.every((term) => entry.find.includes(term)));

/** The line as the feed prints it: the same classes and colours, escaped, with what was searched for marked. */
export function feedLineHtml({ text, tone, infusions }, terms = []) {
  const spans = killFeedSpans(text, infusions);
  const inner = spans.length ? spans.map((span) => `<span class="${span.className}"${span.background ? ` style="background-image:${span.background}"` : ''}>${span.letters
    ? span.letters.map((letter) => `<span class="${letter.className}">${highlight(letter.text, [])}</span>`).join('') : highlight(span.text, terms)}</span>`).join('') : highlight(text, terms);
  return `<p class="feed-line book-line tone-${tone}">${inner}</p>`;
}

function entryHtml(entry, terms) {
  const [first, ...also] = entry.causes;
  const mark = (text) => highlight(text, terms);
  return `<article class="book-entry" data-book-line="${entry.id}">
    ${feedLineHtml(entry, terms)}
    <p class="book-when">${mark(first.when)}</p>
    ${first.asks ? `<p class="book-asks">${mark(first.asks)}</p>` : ''}
    ${entry.evolves ? '<p class="book-asks">One entry, rewritten as each name is added.</p>' : ''}
    ${also.length ? `<p class="book-also"><b>Also</b> ${also.map((cause) => mark(cause.when)).join(' ')}</p>` : ''}
  </article>`;
}

/** The book's shelves as markup: { html, found, total }. `unfolded`: the data-section keys standing open. */
export function bookHtml(terms = [], unfolded = new Set()) {
  const total = bookEntries().length, found = searchBook(terms);
  const open = (key) => (terms.length || unfolded.has(key) ? ' open' : '');
  const count = (n, of) => `<small>${terms.length ? `${n} / ${of}` : n}</small>`;
  const html = SHELVES.map((shelf) => {
    const mine = found.filter((entry) => entry.shelf === shelf.id);
    if (!mine.length) return '';
    const groups = shelf.groups.map((group) => {
      const here = mine.filter((entry) => entry.group === group.id);
      if (!here.length) return '';
      const rows = here.map((entry) => entryHtml(entry, terms)).join('');
      const all = bookEntries().filter((entry) => entry.shelf === shelf.id && entry.group === group.id).length;
      const key = `book:${shelf.id}/${group.id}`;
      return shelf.nested
        ? `<details class="credits-section book-machine" data-section="${key}"${open(key)}><summary><i class="book-icon" aria-hidden="true">${iconSvg(group.icon)}</i><span>${highlight(group.title, terms)}</span>${count(here.length, all)}</summary>${rows}</details>`
        : `<h4 class="book-group">${highlight(group.title, terms)}</h4>${rows}`;
    }).join('');
    const key = `book:${shelf.id}`;
    return `<details class="credits-section book-shelf" data-section="${key}"${open(key)}><summary><i class="book-icon" aria-hidden="true">${iconSvg(shelf.icon)}</i><span>${highlight(shelf.title, terms)}</span>${count(mine.length, bookEntries().filter((entry) => entry.shelf === shelf.id).length)}</summary>${groups}</details>`;
  }).join('');
  return { html, found: found.length, total };
}
