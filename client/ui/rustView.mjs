// What Sunder has rusted off a knight, on their own HUD: the tiles of the skills that now come back slower are eaten
// from the corners in, chips gone out of them, splitting and hanging loose, and shed flakes as each new crack opens; the
// guard and balance bars lose their far ends; the glass he looks through cracks in from its edges and drops shards. And
// felled lacking integrity, the whole of it breaks up and falls. Pure DOM, driven by the knight's own state
// (shared/src/rust.mjs).
import { RUST, brokenOff, lackingFor, lackingIntegrity, rustCracks } from '../../shared/src/rust.mjs';

const FLAKES = 7;

/** Wear a skill's tile to `cracks` (0..3): the look follows the number; a new crack sheds flakes. */
export function rustTile(tile, cracks, broken = false) {
  if (!tile) return;
  breakTile(tile, broken);
  const was = Number(tile.dataset.rust ?? 0);
  if (was === cracks) return;
  if (!cracks) { delete tile.dataset.rust; tile.querySelector(':scope > .rust-wear')?.remove(); return; }
  tile.dataset.rust = String(cracks);
  let wear = tile.querySelector(':scope > .rust-wear');
  if (!wear) {
    wear = document.createElement('i'); wear.className = 'rust-wear'; wear.setAttribute('aria-hidden', 'true');
    tile.append(wear);
  }
  if (cracks > was) shedFlakes(wear);
}

// the button itself gone, for the rest of that life: it cracks through, and the pieces of it drop off the HUD one after
// another. Nothing is left where it was (playability.css): the keyboard's row closes up over the gap; a touch screen's
// buttons stay where the thumbs know them
const CRACKS = [[0, 0], [41, 0], [100, 0], [100, 55], [100, 100], [58, 100], [0, 100], [0, 44]];
const KNEES = [[21, 26], [47, 21], [70, 27], [75, 47], [68, 74], [50, 68], [24, 71], [26, 41]];
const HEART = [48, 46];
/** The pieces a tile cracks into, each an outline in percent of it; together they are the whole of it. */
export const TILE_PIECES = Object.freeze(CRACKS.map((corner, i) => {
  const n = (i + 1) % CRACKS.length;
  return Object.freeze([HEART, KNEES[i], corner, CRACKS[n], KNEES[n]]);
}));

function breakTile(tile, broken) {
  if (tile.classList.contains('broken-off') === broken) return;
  if (broken) shatter(tile);
  tile.classList.toggle('broken-off', broken);
}

/** Whatever of the HUD this is, cracked through and falling off the screen in pieces, `late` ms from now. The thing itself is left as it is: hide it. */
export function shatter(tile, { late = 0, whole = false } = {}) { settle([shards(tile, tile.getBoundingClientRect?.(), { late, whole })]); }

// (many at once: every place is read, then every piece hung, then every piece set right, so the page is laid out twice and not twice for each)
function shatterAll(parts, lateFor) {
  const boxes = parts.map((part) => part.getBoundingClientRect());
  settle(parts.map((part, i) => shards(part, boxes[i], { whole: true, late: lateFor(boxes[i]) })));
}

function shards(tile, box, { late, whole }) {
  if (!box?.width || !box.height) return null;
  const pieces = TILE_PIECES.map((outline, i) => {
    const piece = tile.cloneNode(true), way = outline.reduce((sum, [x]) => sum + x, 0) / outline.length - 50;
    piece.removeAttribute?.('id'); piece.classList.add('fallen-tile'); piece.setAttribute('aria-hidden', 'true');
    if (whole) piece.classList.add('of-many');
    Object.assign(piece.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
      clipPath: `polygon(${outline.map(([x, y]) => `${x}% ${y}%`).join(',')})`, transformOrigin: `${outline[1][0]}% ${outline[1][1]}%` });
    const low = outline[2][1] + outline[3][1];
    for (const [name, value] of [['--off', `${(way * 0.055).toFixed(1)}px`], ['--drop', `${(low / 100 - 1) * 2}px`], ['--way', `${(way * 1.5).toFixed(0)}px`], ['--crack', `${late}ms`],
      ['--turn', `${(way < 0 ? -1 : 1) * (70 + (i * 53) % 130)}deg`], ['--late', `${Math.round(late + 230 + (200 - low) * 1.1 + (i * 41) % 90)}ms`]]) piece.style.setProperty(name, value);
    return piece;
  });
  // (hung where the tile hangs, so they are drawn as it is; and set back over it if that place is itself moved about)
  (tile.parentElement ?? document.body).append(...pieces);
  setTimeout(() => { for (const piece of pieces) piece.remove(); }, 2100 + late);
  return { pieces, box };
}
function settle(broken) {
  const off = broken.map((b) => { if (!b) return null; const at = b.pieces[0].getBoundingClientRect(); return [b.box.left - at.left, b.box.top - at.top]; });
  broken.forEach((b, i) => { if (b && Math.abs(off[i][0]) + Math.abs(off[i][1]) > 0.5) for (const piece of b.pieces) Object.assign(piece.style, { left: `${b.box.left + off[i][0]}px`, top: `${b.box.top + off[i][1]}px` }); });
}
const seen = (part) => part.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true;

// everything a knight has on his screen that is his: what goes with him
const HIS = '.abilities > *, .health-block, .guard-block, .blade-weather, .match-info, .duel-score, .field-map';
const THUMBS = '.touch-btn:not(.touch-pause, .touch-practiceTools, .broken-off), .touch-stick';
/** Felled lacking integrity: the glass goes, and everything on it with it, from the middle out. It is whole again with `mend`. */
export function shatterHud(root, body = root?.ownerDocument?.body) {
  if (!body || body.classList.contains('hud-shattered')) return;
  const middle = (body.clientWidth ?? 0) / 2;
  const parts = [...body.querySelectorAll(HIS)].filter((part) => !part.classList.contains('fallen-tile') && !part.classList.contains('broken-off') && seen(part));
  shatterAll(parts, (box) => Math.round(140 + Math.abs(box.left + box.width / 2 - middle) / Math.max(1, middle) * 340));
  body.classList.add('hud-shattered');
}
/** ...and a touch screen's own buttons, just before they are put away for as long as he is down (TouchControls.mjs). */
export function shatterThumbs(controls) {
  shatterAll([...controls?.querySelectorAll?.(THUMBS) ?? []].filter(seen), () => 120 + Math.round(Math.random() * 260));
}
export function mendHud(body = globalThis.document?.body) { body?.classList.remove('hud-shattered'); }

// --- the glass ---------------------------------------------------------------------------------------------------------
// where it is struck, how far the cracks run from there, and how much integrity is lacking by then: always from the
// edges, and never as far as the middle, where he is looking
const STRUCK = Object.freeze([[1600, 170, 300, 0.4], [0, 520, 300, 0.75], [1180, 0, 250, 1.1], [150, 0, 330, 1.5], [1600, 610, 330, 2], [430, 900, 230, 2.7], [0, 250, 380, 3.4], [1330, 900, 300, 4.2]].map(Object.freeze));
const chance = (seed) => { let n = seed * 7919 + 17; return () => { n = (n * 48271) % 2147483647; return n / 2147483647; }; };
/** The cracks in the glass, on a screen of 1600 by 900: each { at (integrity lacking), lines: [[[x, y]...]...], shards: [{ outline, gone, light }...] }. */
export function glassCracks() {
  return STRUCK.map(([x, y, far, at], k) => {
    const next = chance(k + 3), rays = 9, rings = [0.16, 0.42, 0.74, 1];
    const web = Array.from({ length: rays }, (_, i) => {
      const angle = (i + 0.7 * (next() - 0.5)) / rays * Math.PI * 2, long = far * (0.6 + 0.55 * next());
      return rings.map((r) => { const turn = angle + 0.16 * (next() - 0.5); return [x + Math.cos(turn) * long * r * (0.85 + 0.3 * next()), y + Math.sin(turn) * long * r].map((v) => Math.round(v)); });
    });
    const lines = web.map((ray) => [[x, y], ...ray]), shards = [];
    for (let i = 0; i < rays; i += 1) for (let r = 0; r < rings.length - 1; r += 1) {
      const b = web[(i + 1) % rays];
      if (next() > (r === 0 ? 0.95 : r === 1 ? 0.6 : 0.22)) continue;
      const outline = [web[i][r], web[i][r + 1], b[r + 1], b[r]];
      lines.push([web[i][r + 1], b[r + 1]]);
      shards.push({ outline, gone: r === 0 || next() < 0.22, light: 0.03 + 0.12 * next() });
    }
    return { at, lines, shards };
  });
}

// shards let go of the glass, falling: drawn together on one canvas, where a hundred cost what one does
const FALLS = Object.freeze({ gravity: 1500, seconds: 1.25 });
function shardsFall(holder, shards, { late = 0.3 } = {}) {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = holder.ownerDocument.createElement('canvas'), pen = canvas.getContext?.('2d');
  if (!pen) return;
  canvas.width = 1600; canvas.height = 900; holder.append(canvas);
  const next = chance(shards.length + 5), bits = shards.map(({ outline }) => {
    const x = outline.reduce((sum, p) => sum + p[0], 0) / outline.length, y = outline.reduce((sum, p) => sum + p[1], 0) / outline.length;
    return { x, y, outline: outline.map((p) => [p[0] - x, p[1] - y]), late: next() * late, way: (next() - 0.5) * 160, turn: (next() - 0.5) * 7, light: 0.16 + 0.26 * next() };
  });
  const from = performance.now();
  const draw = () => {
    const now = (performance.now() - from) / 1000;
    if (now > FALLS.seconds + late || !canvas.isConnected) { canvas.remove(); return; }
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, 1600, 900);
    pen.strokeStyle = 'rgba(255, 250, 240, .8)'; pen.lineWidth = 1.3;
    for (const bit of bits) {
      const t = Math.max(0, now - bit.late), y = bit.y + FALLS.gravity * t * t / 2;
      if (y > 1250) continue;
      const cos = Math.cos(bit.turn * t), sin = Math.sin(bit.turn * t);
      pen.setTransform(cos, sin, -sin, cos, bit.x + bit.way * t, y);
      pen.beginPath(); for (const [px, py] of bit.outline) pen.lineTo(px, py); pen.closePath();
      pen.fillStyle = `rgba(222, 228, 234, ${bit.light})`; pen.fill(); pen.stroke();
    }
    requestAnimationFrame(draw);
  };
  draw();
}

/** The glass over a HUD: `update(lacking)` cracks it; `fall()` drops what is left of it. */
export class CrackedGlass {
  constructor(root) { this.root = root; this.lacking = 0; this.view = null; this.falling = false; }
  #made() {
    const path = (points, close = '') => `M${points.map((p) => p.join(' ')).join('L')}${close}`;
    const holder = this.root.ownerDocument.createElement('div');
    holder.className = 'cracked-glass'; holder.setAttribute('aria-hidden', 'true');
    this.cracks = glassCracks();
    holder.innerHTML = `<svg viewBox="0 0 1600 900" preserveAspectRatio="none">${this.cracks.map(({ lines, shards }) => `<g>${
      shards.map(({ outline, gone, light }) => `<path class="${gone ? 'gone' : 'pane'}" style="--light:${light.toFixed(2)}" d="${path(outline, 'Z')}"/>`).join('')
    }<path class="dark" d="${lines.map((l) => path(l)).join('')}"/><path class="lit" d="${lines.map((l) => path(l)).join('')}"/></g>`).join('')}</svg>`;
    this.root.prepend(holder);
    return holder;
  }
  update(lacking) {
    if (this.falling || Math.abs(lacking - this.lacking) < 0.01) return;
    const was = this.lacking;
    this.lacking = lacking;
    if (!lacking && !this.view) return;
    this.view ??= this.#made();
    [...this.view.firstElementChild.children].forEach((group, i) => group.classList.toggle('on', lacking >= this.cracks[i].at));
    // (what is gone out of it falls as it goes)
    const opened = this.cracks.filter(({ at }) => at <= lacking && at > was).flatMap(({ shards }) => shards.filter((s) => s.gone));
    if (opened.length) shardsFall(this.view, opened);
  }
  fall() {
    this.view ??= this.#made(); this.falling = true;
    for (const group of this.view.firstElementChild.children) group.classList.add('on');
    // (cracked right across, for a moment; and then there is none of it)
    setTimeout(() => { if (!this.falling || !this.view) return; this.view.classList.add('falling'); shardsFall(this.view, this.cracks.flatMap(({ shards }) => shards)); }, 190);
  }
  mend() { this.falling = false; this.lacking = 0; this.view?.remove(); this.view = null; }
}

/** How far gone one button is: the cracks they all have, and one more for the Technique's once it is next to go. */
export function cracksOn(player, ability) {
  const cracks = rustCracks(player);
  return cracks === 3 && ability === 'technique' && lackingIntegrity(player) >= (RUST.breaks.dash + RUST.breaks.technique) / 2 ? 4 : cracks;
}

function shedFlakes(wear) {
  wear.replaceChildren(...Array.from({ length: FLAKES }, (_, i) => {
    const flake = document.createElement('u'); // (a tile's own <b> is its key cap)
    flake.style.setProperty('--x', `${8 + ((i * 37) % 84)}%`);
    flake.style.setProperty('--y', `${20 + ((i * 53) % 60)}%`);
    flake.style.setProperty('--turn', `${(i % 2 ? 1 : -1) * (140 + i * 40)}deg`);
    flake.style.setProperty('--late', `${i * 45}ms`);
    return flake;
  }));
}

/** The local knight's whole HUD: tiles, guard bar, balance bar. */
export function showRust(local, { tiles = {}, guard = null, balance = null, health = null, glass = null } = {}) {
  const worn = local?.alive === false ? null : local?.rust;
  for (const [ability, tile] of Object.entries(tiles)) rustTile(tile, worn ? cracksOn(local, ability) : 0, Boolean(worn) && brokenOff(local, ability));
  if (local?.alive !== false) { if (glass?.falling) { glass.mend(); mendHud(); } glass?.update(worn ? lackingFor(local) : 0); }
  for (const [bar, lost] of [[guard, worn?.guard], [balance, worn?.balance]]) {
    if (!bar) continue;
    const share = Math.round(Math.max(0, lost ?? 0));
    if (Number(bar.dataset.rusted ?? 0) === share) continue;
    if (share) { bar.dataset.rusted = String(share); bar.style.setProperty('--rusted', `${share}%`); }
    else { delete bar.dataset.rusted; bar.style.removeProperty('--rusted'); }
  }
  // (health lost for good to rust is not burnt: the bar's dead end is brown and pitted, with no flame at its edge)
  health?.classList.toggle('corroded', (worn?.health ?? 0) > (local?.dragOonMaxHealthLoss ?? 0));
}
