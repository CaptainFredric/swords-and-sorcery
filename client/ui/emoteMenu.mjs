// The phone's emotes: a small, quiet speech bubble in the left column under Pause (above Crouch, clear of the stick and
// of the mode's banner). Pressed, the emotes open beside it at once, toward the middle of the screen, big enough for a
// thumb: drag onto one (it lights gold) and let go to say it; let go on nothing, or back on the bubble, and nothing is
// said. A plain tap leaves them open, and a choice tapped then lights as it is pressed and is said (the menu closes, as
// it does on a second tap of the bubble, or left alone a few seconds). Keys 1-6 and 0 do the same on a desktop
// (settingsRegistry). It lives in the touch controls' layer, so it shows exactly when they do; its touches are its own
// and never turn the view or swing.
import { EMOTES } from '../../shared/sim/emotes.mjs';

// dragPx: how far a press may wander and still be a tap; clickGraceMs: the click a handled press makes is not another
export const EMOTE_MENU = Object.freeze({ closeAfterMs: 4000, dragPx: 10, clickGraceMs: 600 });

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
    this.choices = [...this.element.querySelectorAll('[data-emote]')];
    this.now = () => globalThis.performance?.now?.() ?? Date.now();
    this.handledAt = -Infinity;
    // (its touches are its own: the controls' layer never sees them, so none of them looks round or swings)
    const own = (event) => { event.stopPropagation(); };
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend']) this.element.addEventListener(type, own);
    // press the bubble: open at once, and the finger may go on to a choice
    this.bubble.addEventListener('pointerdown', (event) => this.#press(event));
    this.bubble.addEventListener('pointermove', (event) => this.#drag(event));
    this.bubble.addEventListener('pointerup', (event) => this.#release(event));
    this.bubble.addEventListener('pointercancel', () => this.#cancel());
    // a choice pressed lights before it is said
    for (const choice of this.choices) {
      choice.addEventListener('pointerdown', () => this.select(choice.dataset.emote));
      choice.addEventListener('pointercancel', () => this.select(null));
      choice.addEventListener('pointerleave', () => { if (!this.pressing) this.select(null); });
    }
    this.element.addEventListener('click', (event) => {
      event.stopPropagation();
      const choice = event.target.closest('[data-emote]');
      if (choice) { this.say(choice.dataset.emote); return; }
      // (a press already handled makes a click too; a keyboard's Enter does not press)
      if (this.now() - this.handledAt < EMOTE_MENU.clickGraceMs) return;
      if (event.target.closest('.touch-emote-bubble')) this.setOpen(!this.open);
    });
    layer.append(this.element);
  }

  /** The choice under a point on the screen, or null. */
  choiceAt(x, y) {
    const hit = globalThis.document?.elementFromPoint?.(x, y)?.closest?.('[data-emote]');
    return hit && this.element.contains(hit) ? hit.dataset.emote : null;
  }

  /** Light one choice (gold, black letters), or none. */
  select(id) {
    this.selected = id ?? null;
    for (const choice of this.choices) choice.classList.toggle('selected', choice.dataset.emote === this.selected);
  }

  say(id) {
    this.select(id);
    this.onEmote?.(id);
    this.setOpen(false);
  }

  #press(event) {
    this.pressing = { id: event.pointerId, x: event.clientX, y: event.clientY, wasOpen: this.open, moved: false };
    try { this.bubble.setPointerCapture?.(event.pointerId); } catch {}
    this.setOpen(true);
    this.timers.clearTimeout?.(this.closing); // (not while a finger is choosing)
  }

  #drag(event) {
    const press = this.pressing;
    if (!press || event.pointerId !== press.id) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > EMOTE_MENU.dragPx) press.moved = true;
    if (press.moved) this.select(this.choiceAt(event.clientX, event.clientY));
  }

  #release(event) {
    const press = this.pressing;
    if (!press || event.pointerId !== press.id) return;
    this.pressing = null;
    this.handledAt = this.now();
    const choice = this.choiceAt(event.clientX, event.clientY);
    if (choice) { this.say(choice); return; }
    if (press.moved) { this.setOpen(false); return; } // let go on nothing, or back on the bubble: nothing said
    this.setOpen(!press.wasOpen); // a plain tap: open, as before (and a second one closes)
  }

  #cancel() {
    if (!this.pressing) return;
    this.pressing = null;
    this.handledAt = this.now();
    this.setOpen(false);
  }

  setOpen(open) {
    this.open = Boolean(open);
    if (!this.open) this.select(null);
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
