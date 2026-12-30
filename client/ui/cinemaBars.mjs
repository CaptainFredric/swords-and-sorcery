// An ultimate Endhance has made greater is watched, not steered: a black bar comes in from above and one from below, and
// everything on the glass stands aside until my hands are my own again. What is said, what I am hit by, the ultimate's own
// name and anything I open over the match (the scores, the menu) stay.
// The bars' inner edges carry light: in a Disasterpiece each element's corner of them takes its colour as it takes its
// corner of the backdrop.

const WIDE = 2.35, IN = 0.34, OUT = 0.26, MOST = 0.12, LEAST = 0.055;

/** How much of the glass's height each bar takes, by its shape (a phone on its side is nearly that wide already). */
export const barShare = (width, height) => Math.min(MOST, Math.max(LEAST, (1 - width / WIDE / Math.max(1, height)) / 2 || 0));
/** The field of view that has the same picture between the bars as `fov` has on the whole glass. */
export const fovBetween = (fov, share) => (Math.atan(Math.tan(fov * Math.PI / 360) / (1 - 2 * share)) * 360) / Math.PI;

const ease = (k) => k * k * (3 - 2 * k);

export class CinemaBars {
  constructor(root, { body = globalThis.document?.body } = {}) { this.root = root; this.body = body; this.element = null; this.k = 0; this.on = false; }
  /** How much of the height each bar has now. */
  get share() { return this.k > 0 ? ease(this.k) * barShare(this.root?.clientWidth || 16, this.root?.clientHeight || 9) : 0; }
  /** on: whether they are to be in. corners: a colour for each end of their edges ([upper left, upper right, lower left, lower right]), or none. still: no sliding, they only fade in. */
  update(on, dt, { corners = null, still = false } = {}) {
    if (!on && this.k <= 0) return;
    this.k = Math.min(1, Math.max(0, this.k + (on ? dt / IN : -dt / OUT)));
    if (on !== this.on) { this.on = on; this.body?.classList.toggle('cinema', on); this.body?.classList.toggle('cinema-over', !on); }
    if (this.k <= 0) return this.clear();
    if (!this.element) {
      this.element = document.createElement('div'); this.element.className = 'cinema-bars'; this.element.setAttribute('aria-hidden', 'true');
      this.element.append(document.createElement('i'), document.createElement('i')); this.root?.prepend(this.element);
    }
    const k = ease(this.k), part = barShare(this.root?.clientWidth || 16, this.root?.clientHeight || 9), tall = `${(part * 100).toFixed(2)}%`;
    this.root?.style.setProperty('--bar', `${Math.round(part * (this.root.clientHeight || 720))}px`);
    [...this.element.children].forEach((bar, i) => {
      bar.style.height = tall; bar.style.transform = still ? '' : `translateY(${((i ? 1 : -1) * (1 - k) * 100).toFixed(2)}%)`; bar.style.opacity = still ? k.toFixed(3) : '';
      bar.style.setProperty('--left', corners?.[i * 2] ?? 'transparent'); bar.style.setProperty('--right', corners?.[i * 2 + 1] ?? 'transparent');
    });
  }
  clear() { this.k = 0; this.on = false; this.element?.remove(); this.element = null; this.body?.classList.remove('cinema', 'cinema-over'); }
}
