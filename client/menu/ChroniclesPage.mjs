// Castle Chronicles' page: its chapters under one another's tabs, the objects of each as a shelf of small pictures, and
// for the one chosen a placard at the foot of the screen, under where it stands (chronicleStand.mjs shows it there).
// What there is and what is said of it is chronicles.mjs's.
import { appUrl } from '../appUrl.mjs';
import { PICTURE } from './chronicleSheet.mjs';
import { AFFLICTIONS } from '../ui/afflictionView.mjs';
import { CHRONICLE_CHAPTERS, besideEntry, chapterOf, chronicleEntry, linkName, seeAlso, sheetPosition } from './chronicles.mjs';

const make = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text != null) e.textContent = text; return e; };
// (the machines' own words lean on a word here and there: *so*)
const leaning = (element, text) => { text.split(/\*([^*]+)\*/).forEach((part, i) => { if (part) element.append(i % 2 ? make('em', '', part) : part); }); return element; };

export class ChroniclesPage {
  /** show(entry | null, clear): stands it beside the page, resolving with whether it could; onChapter(id): turned to; onAffliction(id): one looked up. */
  constructor(panel, { show, onChapter = () => {}, onAffliction = () => {} }) {
    Object.assign(this, { panel, show, onChapter, onAffliction });
    const sheet = appUrl(`/client/assets/menu-commands/chronicle-objects.webp?v=${PICTURE}`);
    panel.style.setProperty('--chronicle-sheet', `url("${sheet}")`);
    this.tabs = panel.querySelector('.chronicles-tabs');
    this.scroll = panel.querySelector('.manual-scroll');
    this.placard = panel.querySelector('.chronicle-placard');
    this.chapter = 'afflictions';
    this.chosen = null;
    for (const chapter of CHRONICLE_CHAPTERS) this.#write(chapter);
    this.tabs.addEventListener('click', (event) => { const tab = event.target.closest('[data-chronicle-tab]'); if (tab) this.open(tab.dataset.chronicleTab); });
    this.tabs.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const all = [...this.tabs.children], next = all[(all.findIndex((t) => t.dataset.chronicleTab === this.chapter) + step + all.length) % all.length];
      this.open(next.dataset.chronicleTab);
      next.focus();
    });
    this.scroll.addEventListener('click', (event) => { const button = event.target.closest('[data-chronicle]'); if (button) this.choose(button.dataset.chronicle); });
    panel.addEventListener('click', (event) => { const link = event.target.closest('[data-chronicle-link]'); if (link) this.turnTo(link.dataset.chronicleLink); });
    this.placard.addEventListener('click', (event) => {
      const step = event.target.closest('[data-chronicle-step]');
      if (step && this.chosen) this.choose(besideEntry(this.chosen, Number(step.dataset.chronicleStep)).entry.id);
    });
    new ResizeObserver(() => { if (this.chosen && panel.offsetWidth) this.show(chronicleEntry(this.chosen), this.#clear()); }).observe(panel);
  }

  #write(chapter) {
    const tab = make('button', '', chapter.label);
    Object.assign(tab, { type: 'button' });
    tab.setAttribute('role', 'tab');
    tab.dataset.chronicleTab = chapter.id;
    this.tabs.append(tab);
    const page = make('div', 'chronicle-shelves');
    page.dataset.chronicleChapter = chapter.id;
    page.hidden = true;
    page.append(make('p', 'chronicles-brief', chapter.brief));
    for (const { label, entries } of chapter.groups) {
      const group = make('div', 'chronicle-shelf'), row = make('div', `chronicle-row${chapter.named ? ' named' : ''}`);
      group.append(make('h3', 'controls-group', label), row);
      for (const entry of entries) {
        const button = make('button', 'chronicle-object'), at = sheetPosition(entry.id);
        Object.assign(button, { type: 'button', title: entry.name });
        button.dataset.chronicle = entry.id;
        button.setAttribute('aria-label', entry.name);
        button.setAttribute('aria-pressed', 'false');
        const picture = make('i');
        // (one not drawn yet has a blank, never another's picture)
        if (at) picture.style.backgroundPosition = `${at.x}% ${at.y}%`; else picture.style.background = 'none';
        button.append(picture);
        if (chapter.named) button.append(make('b', '', entry.name));
        row.append(button);
      }
      page.append(group);
    }
    this.scroll.append(page);
  }

  /** Turns to a chapter; the first object of one that has them is out already. */
  open(id, entryId = null) {
    this.chapter = id;
    for (const tab of this.tabs.children) { const on = tab.dataset.chronicleTab === id; tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1; }
    for (const page of this.scroll.querySelectorAll('[data-chronicle-chapter]')) page.hidden = page.dataset.chronicleChapter !== id;
    this.scroll.scrollTop = 0;
    this.onChapter(id);
    const chapter = CHRONICLE_CHAPTERS.find((c) => c.id === id);
    if (chapter) this.choose(entryId ?? chapter.groups[0].entries[0].id);
    else this.#none();
  }

  /** To whatever is meant by a link: an entry, wherever it is, or an affliction. */
  turnTo(link) {
    if (!link.startsWith('affliction:')) { this.open(chapterOf(link), link); return; }
    this.open('afflictions');
    this.onAffliction(link.slice('affliction:'.length));
  }

  /** The way to everything that goes with `id` (an entry's, or 'affliction:<id>'), or null where nothing does. */
  links(id) {
    const beside = seeAlso(id);
    if (!beside.length) return null;
    const row = make('p', 'chronicle-links');
    row.append(make('span', '', 'SEE ALSO'));
    for (const other of beside) {
      const link = make('button', '', other.startsWith('affliction:') ? AFFLICTIONS[other.slice(11)].name : linkName(other));
      link.type = 'button';
      link.dataset.chronicleLink = other;
      row.append(link);
    }
    return row;
  }

  async choose(id) {
    const entry = chronicleEntry(id);
    if (!entry) return;
    this.chosen = id;
    for (const button of this.scroll.querySelectorAll('[data-chronicle]')) {
      const on = button.dataset.chronicle === id;
      button.setAttribute('aria-pressed', String(on));
      if (on) button.scrollIntoView({ block: 'nearest' });
    }
    this.panel.classList.add('showing-object');
    this.#placard(entry);
    this.placard.dataset.state = 'fetching';
    const here = await this.show(entry, this.#clear());
    if (this.chosen === id) this.placard.dataset.state = here ? 'here' : 'missing';
  }

  #placard(entry) {
    const { at, of } = besideEntry(entry.id, 1), head = make('header'), words = make('div', 'placard-words');
    const step = (by, sign, label) => { const b = make('button', 'placard-step', sign); b.type = 'button'; b.dataset.chronicleStep = by; b.setAttribute('aria-label', label); return b; };
    const title = make('div', 'placard-title');
    title.append(make('small', '', entry.tag), make('h3', '', entry.name));
    head.append(step(-1, '\u2039', 'The one before'), title, step(1, '\u203a', 'The next one'));
    if (entry.note) words.append(make('p', 'placard-note', entry.note));
    for (const text of entry.body) words.append(leaning(make('p'), text));
    if (entry.lore) words.append(make('p', 'placard-lore', entry.lore));
    const links = this.links(entry.id);
    if (links) words.append(links);
    words.tabIndex = 0;
    const foot = make('footer');
    foot.append(make('span', 'placard-hint'), make('span', '', `${at} of ${of}`));
    // (stepping along leaves the finger, or the focus, where it was)
    const held = document.activeElement?.closest?.('[data-chronicle-step]')?.dataset.chronicleStep;
    this.placard.replaceChildren(head, words, foot);
    this.placard.hidden = false;
    if (held && this.placard.contains(this.placard.querySelector(`[data-chronicle-step="${held}"]`))) this.placard.querySelector(`[data-chronicle-step="${held}"]`).focus({ preventScroll: true });
  }

  // the part of the screen that neither the page nor the placard is over, as shares of it
  #clear() {
    const all = { w: this.panel.clientWidth || 1, h: this.panel.clientHeight || 1 }, page = this.panel.querySelector('.side-screen-inner'), placard = this.placard;
    const beside = page.offsetLeft + page.offsetWidth < all.w * 0.7;
    return {
      from: beside ? (page.offsetLeft + page.offsetWidth) / all.w : 0, to: 1,
      top: beside ? 0.03 : Math.min(0.6, (page.offsetTop + page.offsetHeight) / all.h),
      bottom: Math.max(0.3, placard.offsetTop / all.h),
    };
  }

  #none() {
    this.chosen = null;
    this.panel.classList.remove('showing-object');
    this.placard.hidden = true;
    this.placard.replaceChildren();
    this.show(null);
  }

  /** The page is closed: the stone goes back wherever it is kept. */
  leave() { if (this.chosen) this.#none(); }
}
