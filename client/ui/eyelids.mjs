// The eyes of the one looking, closed and opened: two dark lids over the view, under the rest of the screen. Nothing is
// there while they are open.
export class Eyelids {
  constructor(root) { this.root = root; this.element = null; this.open = 1; }
  /** open: 0 shut .. 1 open. */
  set(open) {
    if (open === this.open) return;
    this.open = open;
    if (open >= 1) { this.element?.remove(); this.element = null; return; }
    if (!this.element) {
      this.element = document.createElement('div');
      this.element.className = 'eyelids'; this.element.setAttribute('aria-hidden', 'true');
      this.element.append(document.createElement('i'), document.createElement('i'));
      this.root?.prepend(this.element);
    }
    const [upper, lower] = this.element.children;
    upper.style.transform = `translateY(${(-open * 100).toFixed(2)}%)`;
    lower.style.transform = `translateY(${(open * 100).toFixed(2)}%)`;
  }
}
