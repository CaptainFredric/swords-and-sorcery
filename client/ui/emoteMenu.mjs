// The phone's emotes: a small, quiet speech bubble in the left column under Pause (above Crouch, clear of the stick and
// of the mode's banner). Tapped, the four emotes open beside it, toward the middle of the screen, big enough for a thumb; one tapped is said and the menu closes (as it does on a second tap of the
// bubble, or left alone a few seconds). Keys 1-4 do the same on a desktop (settingsRegistry). It lives in the touch
// controls' layer, so it shows exactly when they do; its touches are its own and never turn the view.
import { EMOTES } from '../../shared/sim/emotes.mjs';

export const EMOTE_MENU = Object.freeze({ closeAfterMs: 4000 });

const BUBBLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v10H10l-4 4v-4H4z"/></svg>';

/** What the menu holds: { open, choices: [{ id, label }] } from whether it is open (pure: for the tests). */
export function emoteMenuModel(open) {
  return { open: Boolean(open), choices: EMOTES.map(({ id, label }) => ({ id, label })) };
}

export class EmoteMenu {
  constructor(layer, onEmote, { timers = globalThis } = {}) {
    this.onEmote = onEmote;
    this.timers = timers;
    this.open = false;
    this.element = document.createElement('div');
    this.element.className = 'touch-emotes';
    this.element.innerHTML = `
      <button type="button" class="touch-emote-bubble" aria-label="Emotes" aria-expanded="false">${BUBBLE}</button>
      <div class="touch-emote-choices" role="menu">
        ${emoteMenuModel(true).choices.map(({ id, label }) => `<button type="button" role="menuitem" data-emote="${id}">${label}</button>`).join('')}
      </div>`;
    this.bubble = this.element.querySelector('.touch-emote-bubble');
    // (its touches are its own: the controls' layer never sees them, so none of them looks round or swings)
    const own = (event) => { event.stopPropagation(); };
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend']) this.element.addEventListener(type, own);
    this.element.addEventListener('click', (event) => {
      event.stopPropagation();
      const choice = event.target.closest('[data-emote]');
      if (choice) { this.onEmote?.(choice.dataset.emote); this.setOpen(false); return; }
      if (event.target.closest('.touch-emote-bubble')) this.setOpen(!this.open);
    });
    layer.append(this.element);
  }

  setOpen(open) {
    this.open = Boolean(open);
    this.element.classList.toggle('open', this.open);
    this.bubble.setAttribute('aria-expanded', String(this.open));
    this.timers.clearTimeout?.(this.closing);
    if (this.open) this.closing = this.timers.setTimeout?.(() => this.setOpen(false), EMOTE_MENU.closeAfterMs);
  }

  /** Dimmed while the last emote's gap runs (the host refuses another until then). */
  cooling(seconds) {
    this.element.classList.add('cooling');
    this.timers.clearTimeout?.(this.cooled);
    this.cooled = this.timers.setTimeout?.(() => this.element.classList.remove('cooling'), seconds * 1000);
  }

  dispose() {
    this.timers.clearTimeout?.(this.cooled);
    this.timers.clearTimeout?.(this.closing);
    this.element.remove();
  }
}
