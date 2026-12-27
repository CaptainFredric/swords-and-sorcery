// The Castleward Herald: a notice pinned to the front door's banner, read where it hangs. It opens like a sheet drawn
// out from its place (and folds back the same way), a little quicker closing than opening; it takes the focus while it
// is open, and gives it back to whatever opened it. Not the herald's call that challengers await (the herald-toast):
// that is an alert, this is the notice board.

import { HERALD_NOTICES, heraldDate } from './heraldNotices.mjs';
import { appUrl } from '../appUrl.mjs';

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// how long the sheet takes folding back (menu.css: herald-out), before it is put away
export const HERALD_CLOSE_MS = 180;

// a film's own page on YouTube, and its player. Nothing is asked of YouTube until the film is played: the picture is the
// game's own file. (the player from youtube-nocookie.com, which sets no cookies for a visitor who has not played it)
const filmPage = (id) => `https://www.youtube.com/shorts/${id}`;
const filmPlayer = (id) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
const FILM_ID = /^[\w-]{11}$/;

/** Whether YouTube's player can run in this page: it refuses one that is no website (the desktop app's own address). */
export function playsFilmsHere(location = globalThis.location) {
  return /^https?:$/.test(location?.protocol ?? '');
}

/** The Herald's sheet as markup: the film, the latest notice, the engineers' machines, the recent changes, and the maker's note. */
export function heraldMarkup(notices = HERALD_NOTICES, { year = new Date().getFullYear() } = {}) {
  // (the picture is itself the way to the film's page: played on the sheet where it can be, HeraldPanel.play, and a plain
  // link everywhere else)
  const reel = FILM_ID.test(notices.film?.id ?? '') ? notices.film : null;
  const film = reel
    ? `<article class="herald-film" data-herald-film="${reel.id}" tabindex="-1"><a class="herald-film-play" data-herald-play href="${filmPage(reel.id)}" target="_blank" rel="noopener" aria-label="Play ${escape(reel.title)}"><img src="${escape(appUrl(reel.image))}" alt="${escape(reel.alt)}" width="${Number(reel.width) || ''}" height="${Number(reel.height) || ''}" decoding="async" draggable="false" /><i class="herald-film-mark" aria-hidden="true"></i></a><h3>${escape(reel.title)}</h3><p>${escape(reel.text)}</p><a class="herald-film-link" href="${filmPage(reel.id)}" target="_blank" rel="noopener" aria-label="Watch ${escape(reel.title)} on YouTube, opens in a new tab">Watch on YouTube <span aria-hidden="true">↗</span></a></article>`
    : '';
  const latest = notices.latest
    ? `<article class="herald-latest"><h3>${escape(notices.latest.title)}</h3>${notices.latest.text.map((p) => `<p>${escape(p)}</p>`).join('')}</article>`
    : '';
  // (each photograph pinned to its slip, the slips turned a little either way, the photograph on alternate sides)
  const machines = notices.engineers ?? [];
  const engineers = machines.length
    ? `<section class="herald-engineers" aria-label="From the engineers"><h4>FROM THE ENGINEERS</h4>${machines.map((machine) => `<article class="herald-clipping"><span class="herald-photo"><img src="${escape(appUrl(machine.image))}" alt="${escape(machine.alt)}" width="${Number(machine.width) || ''}" height="${Number(machine.height) || ''}" loading="lazy" decoding="async" draggable="false" /><i class="herald-pin" aria-hidden="true"${machine.pin ? ` style="left: ${Number(machine.pin[0])}%; top: ${Number(machine.pin[1])}%"` : ''}></i></span><h5>${escape(machine.title)}</h5><p>${escape(machine.text)}</p></article>`).join('')}</section>`
    : '';
  const entries = notices.changes ?? [];
  const list = (items) => `<ul>${items.map((change) => `<li><time datetime="${escape(change.date)}">${escape(heraldDate(change.date, { year }))}</time><span>${escape(change.text)}</span></li>`).join('')}</ul>`;
  const changes = entries.length
    ? `<section class="herald-changes" aria-label="Recent changes"><h4>RECENT DISPATCHES</h4>${list(entries.slice(0, 5))}${entries.length > 5 ? `<details class="herald-archive"><summary>Older dispatches</summary>${list(entries.slice(5))}</details>` : ''}</section>`
    : '';
  const note = notices.note ? `<aside class="herald-note"><p>${escape(notices.note)}</p></aside>` : '';
  return film + latest + engineers + changes + note;
}

export class HeraldPanel {
  /** onFilm(playing): a film started on the sheet, or was put away with it (the game's own sound gives way to it). */
  constructor({ root, openers = [], notices = HERALD_NOTICES, onFilm = null } = {}) {
    this.root = root;
    this.onFilm = onFilm;
    this.openers = [...openers];
    this.notices = notices;
    this.opener = null;
    this.closing = null;
    this.body = root?.querySelector('[data-herald-body]');
    root?.querySelector('[data-herald-close]')?.addEventListener('click', () => this.close());
    this.body?.addEventListener('click', (event) => {
      const link = event.target.closest?.('[data-herald-play]');
      // (a press meant for a new tab or window goes there, as with any link)
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !playsFilmsHere()) return;
      event.preventDefault();
      this.play(link.closest('[data-herald-film]'));
    });
    for (const button of this.openers) button.addEventListener('click', () => (this.isOpen ? this.close() : this.open(button)));
  }

  get isOpen() {
    return Boolean(this.root) && !this.root.classList.contains('hidden') && !this.root.classList.contains('closing');
  }

  /** The film played on the sheet, in its picture's place, until the Herald is folded away. */
  play(film) {
    if (!film || film.classList.contains('playing')) return;
    const player = document.createElement('iframe');
    player.className = 'herald-film-player';
    player.title = this.notices.film.title;
    player.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
    player.allowFullscreen = true;
    // (YouTube plays only where it is told which site is asking: the site's address, never the page's)
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.src = filmPlayer(film.dataset.heraldFilm);
    film.classList.add('playing');
    film.prepend(player);
    // (the pressed picture is gone: the focus on the film, so Tab goes into the player and Escape still folds the sheet)
    film.focus({ preventScroll: true });
    this.body.scrollTop = 0;
    this.onFilm?.(true);
  }

  #stopFilm() {
    const film = this.body?.querySelector('.herald-film.playing');
    if (!film) return;
    film.querySelector('.herald-film-player')?.remove();
    film.classList.remove('playing');
    this.onFilm?.(false);
  }

  open(opener = null) {
    if (!this.root || this.isOpen) return;
    clearTimeout(this.closing);
    this.closing = null;
    this.opener = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (this.body && !this.body.childElementCount) this.body.innerHTML = heraldMarkup(this.notices);
    this.root.classList.remove('hidden', 'closing');
    for (const button of this.openers) button.setAttribute('aria-expanded', 'true');
    this.root.querySelector('[data-herald-close]')?.focus({ preventScroll: true });
  }

  /** Folded away; focus back to what opened it (restore: false when the banner itself is going: nothing to return to). */
  close({ restore = true } = {}) {
    if (!this.isOpen) return;
    for (const button of this.openers) button.setAttribute('aria-expanded', 'false');
    this.#stopFilm();
    this.root.classList.add('closing');
    const opener = this.opener;
    this.opener = null;
    this.closing = setTimeout(() => {
      this.root.classList.add('hidden');
      this.root.classList.remove('closing');
      this.closing = null;
    }, globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 0 : HERALD_CLOSE_MS);
    if (restore && opener?.isConnected && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
  }
}
