import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOOK, bookEntries, bookHtml, feedLineHtml, sampleContext, sampleDeath, sampleMode, searchBook } from './bookOfTheDead.mjs';
import { searchTerms } from './creditsSearch.mjs';
import { ICONS } from './icons.mjs';
import { CreditsPanel } from './CreditsPanel.mjs';
import { ASIDES, COLLECTIVES, LINES_BY_ID, RULES, SHELVES, resolveLine } from '../game/killFeedLines.mjs';
import { campfireFeed, steamTeamFeed, killFeedChoice, dragOonRiteCrewFeed, groupCheatingFeed, groupHeroFeed, terminalAscensionFeed, vortexStreakFeed } from '../game/killFeedText.mjs';

const find = (query) => searchBook(searchTerms(query)).map((entry) => entry.id);

test('the title and its subtitle are exactly as written', () => {
  assert.equal(BOOK.title, 'THE BOOK OF THE DEAD');
  assert.equal(BOOK.subtitle, 'The Passed is in the Past.');
});

test('every line the feed declares is in the book exactly once, on a shelf that exists, and every reference resolves', () => {
  const ids = bookEntries().map((entry) => entry.id);
  assert.deepEqual([...ids].sort(), [...LINES_BY_ID.keys()].sort());
  assert.equal(new Set(ids).size, ids.length);
  const texts = bookEntries().map((entry) => entry.text);
  assert.equal(new Set(texts).size, texts.length, 'no line is written twice');
  const groups = new Set(SHELVES.flatMap((shelf) => shelf.groups.map((group) => `${shelf.id}/${group.id}`)));
  for (const entry of bookEntries()) {
    assert.ok(groups.has(`${entry.shelf}/${entry.group}`), entry.id);
    assert.doesNotMatch(entry.text, /[{}]/, entry.id);
    assert.ok(entry.causes.every((cause) => cause.when?.length > 10), entry.id + ' says what causes it');
  }
  for (const key of groups) assert.ok(bookEntries().some((entry) => `${entry.shelf}/${entry.group}` === key), key + ' is not empty');
  for (const owner of [...RULES, ...ASIDES]) for (const line of owner.lines ?? []) assert.ok(resolveLine(line), `${owner.id} → ${line.ref}`);
  for (const shelf of SHELVES) for (const icon of [shelf.icon, ...shelf.groups.map((group) => group.icon)]) assert.ok(!icon || ICONS[icon], icon);
});

test('every single-death line in the book is one the running feed says, in those words, of the death the book describes', () => {
  for (const owner of [...RULES, ...ASIDES]) for (const entry of owner.lines ?? []) {
    const line = resolveLine(entry), death = sampleDeath(owner, line), mode = sampleMode(owner, entry) ?? sampleMode(owner, line);
    let said = null;
    for (let i = 0; i < 4000 && !said; i++) {
      const choice = killFeedChoice({ ...death, at: i / 30 }, death.killerId ? 'Rowan' : null, 'Perry', { mode, operator: 'Rowan', ...sampleContext(owner) });
      if (choice?.id === line.id && choice.rule === owner.id) said = choice.text;
    }
    assert.equal(said, bookEntries().find((e) => e.id === line.id).text, `${owner.id}: ${line.id}`);
  }
});

test('every collective line in the book is one the running feed says', () => {
  const said = new Set();
  const trio = ['Perry', 'Basil', 'Bram'];
  for (let i = 0; i < 300; i++) {
    const event = { source: 'sword', killerId: 'a', victimId: 'b', at: i / 30 };
    for (const feed of [dragOonRiteCrewFeed(trio, event), terminalAscensionFeed('Rowan', trio), terminalAscensionFeed('Rowan', []),
      groupHeroFeed('Perry', ['Rowan', 'Basil', 'Bram'], event), groupCheatingFeed('Rowan', trio, event), vortexStreakFeed('Rowan', trio), campfireFeed('Rowan', trio, event), steamTeamFeed('Rowan', trio, event)]) if (feed?.text) said.add(feed.text);
  }
  for (const owner of Object.values(COLLECTIVES)) for (const line of owner.lines) assert.ok(said.has(bookEntries().find((e) => e.id === line.id).text), line.id);
});

test('a search finds a line by its words, its weapon, its machine, its element or its circumstance', () => {
  assert.deepEqual(find('restroom'), ['remark.restroom']);
  assert.ok(find('frostfire').includes('frost.shattered'));
  assert.ok(find('medescision').includes('med.heeled.line') && find('medescision').includes('sword.slew'), 'and by a machine that shares the line');
  assert.ok(find('dragoon').includes('dragoon.grill.line') && find('DRAG-OON').includes('dragoon.grill.line'));
  assert.ok(find('lightning').includes('lightning.stunned') && find('lightning').includes('natural.all.line'), 'the elements a line is coloured by');
  assert.ok(find('abyss').includes('abyss.alone.ticket'));
  assert.ok(find('in a row').includes('exceptional.will'));
  assert.deepEqual(find('no such line as this'), []);
  assert.match(bookHtml(searchTerms('restroom')).html, /<mark>restroom<\/mark>/);
  assert.equal(bookHtml(searchTerms('restroom')).found, 1);
});

test('lines keep the colours they have in the game, and are escaped', () => {
  const html = (id) => feedLineHtml(bookEntries().find((entry) => entry.id === id));
  assert.match(html('fire.roasted'), /feed-line book-line tone-fire/);
  assert.match(html('frost.shattered'), /tone-frost/);
  assert.match(html('med.heeled.line'), /tone-siege/);
  const all = html('natural.all.line');
  for (const tone of ['fire', 'frost', 'gale', 'lightning', 'steel']) assert.match(all, new RegExp(`feed-word tone-${tone}`), tone);
  assert.doesNotMatch(feedLineHtml({ text: '<img src=x>', tone: 'sword', infusions: [] }), /<img/);
});

test('the Credits open on the voices; the book is its own tab with its own search, and the way back is the first tab', () => {
  const markup = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(markup, /data-credits-view="book"[^>]*>The Book of the Dead</);
  const part = (extra = {}) => ({ innerHTML: '', textContent: '', value: '', dataset: {}, attrs: {}, tabIndex: 0, scrollTop: 0, listeners: {},
    classList: { set: new Set(), contains(c) { return this.set.has(c); }, add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }, querySelectorAll: () => [], querySelector: () => null, focus() {}, ...extra });
  const parts = Object.fromEntries(['body', 'attribution', 'library', 'search', 'count', 'sort', 'support', 'sort-label', 'search-label', 'done'].map((name) => [name, part()]));
  const tabs = ['voice', 'book'].map((view) => part({ dataset: { creditsView: view }, id: 'credits-tab-' + view }));
  const root = part({ querySelector: (q) => parts[/data-credits-([\w-]+)/.exec(q)?.[1]] ?? null, querySelectorAll: (q) => (q.includes('credits-view') ? tabs : []) });
  root.classList.add('hidden');
  const panel = new CreditsPanel({ root });
  panel.open();
  assert.equal(tabs[0].attrs['aria-selected'], 'true');
  const type = (words) => { parts.search.value = words; parts.search.listeners.input[0](); };
  type('gauntlet');
  tabs[1].listeners.click[0]();
  assert.equal(parts.search.value, '', 'the book has its own search');
  assert.match(parts.attribution.innerHTML, /THE BOOK OF THE DEAD[\s\S]*The Passed is in the Past\./);
  assert.match(parts.library.innerHTML, /Death by Siege Machinery/);
  assert.ok(parts.support.classList.contains('hidden') && parts['sort-label'].classList.contains('hidden'));
  type('nothing says this');
  assert.match(parts.library.innerHTML, /No lines match/);
  type('');
  tabs[0].listeners.click[0]();
  assert.equal(parts.search.value, 'gauntlet', 'and the voices keep theirs');
  assert.ok(!parts.support.classList.contains('hidden'));
  assert.doesNotMatch(parts.library.innerHTML, /Death by Siege Machinery/);
});
