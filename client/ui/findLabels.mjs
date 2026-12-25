// The labels over what lies about in Edge of Victory: what it calls itself, what it gives, and how to have it. Only what
// can be seen from here has one (never through a wall), and only the nearest says more than its name.
import * as THREE from 'three';
import { EDGE_FINDS, carriedIn, takesUnasked } from '../../shared/src/edgeFinds.mjs';
import { segmentAabbHit } from '../../shared/src/collision.mjs';
import { FIND_TINTS } from '../worlds/edgeFindModels.mjs';

const SEEN = 22, READ = 6.5, REACH = 1.9, MOST = 3;
const TOPS = { book: 1.5, shield: 1.65, candle: 1.7, scales: 1.6, painting: 1.9, chalkboard: 1.7, pillow: 0.65 };
const KINDS = { technique: 'Technique', spell: 'Spell', ultimate: 'Ultimate', rest: 'Rest' };

const nameOf = (id) => EDGE_FINDS[id]?.gives ?? id;

/** The words on one: { title, gives, note, how } (how: null when it is out of reach or takes nothing to have). */
export function findWords(player, pickup, { distance, key = 'T', touch = false } = {}) {
  const found = EDGE_FINDS[pickup.what], has = carriedIn(player, pickup.kind), shield = found.form === 'shield';
  const words = { title: found.title, gives: `${shield ? 'Shield' : KINDS[found.kind]} \u00b7 ${found.gives}`, note: found.note, how: null };
  const ask = touch ? 'TAKE' : key;
  if (pickup.kind === 'rest') { if (distance <= REACH) words.how = (player.health ?? 100) >= 100 ? 'You are not tired.' : `${ask} \u00b7 Rest your head`; }
  else if (has === pickup.what && !shield) words.how = 'You have read this one.';
  else if (takesUnasked(player, pickup)) words.how = distance <= READ ? 'Walk over it to take it' : null;
  else if (distance <= REACH) words.how = `${ask} \u00b7 Take it, and put down ${nameOf(has)}`;
  else words.how = `You are carrying ${nameOf(has)}`;
  return words;
}

const _at = new THREE.Vector3();
export class FindLabels {
  constructor(root) {
    this.root = document.createElement('div'); this.root.className = 'find-labels'; this.root.setAttribute('aria-hidden', 'true');
    root.append(this.root);
    this.labels = Array.from({ length: MOST }, () => {
      const el = document.createElement('div'); el.className = 'find-label'; el.hidden = true;
      el.innerHTML = '<strong></strong><span></span><em></em><small></small>';
      this.root.append(el);
      return { el, parts: [...el.children], words: '' };
    });
    this.seen = new Map();
  }

  /** What is in reach to be asked for (the phone's button is offered for it): a pickup or null. */
  get offered() { return this.offer ?? null; }

  update(snapshot, local, camera, { solids = [], now = 0, key = 'T', touch = false, hidden = false } = {}) {
    this.offer = null;
    const edge = snapshot?.mode === 'EDGE_OF_VICTORY' && !hidden && local?.alive && !local.resting && (snapshot.roomState ?? 'PLAYING') === 'PLAYING' ? snapshot.edgeOfVictory : null;
    const near = !edge || !camera ? [] : (edge.pickups ?? []).map((p) => ({ p, d: Math.hypot(p.position.x - local.position.x, p.position.z - local.position.z), up: Math.abs(p.position.y - local.position.y) }))
      .filter(({ d, up }) => d < SEEN && up < 5).sort((a, b) => a.d - b.d).filter(({ p }) => this.#inSight(p, camera, solids, now)).slice(0, MOST);
    const first = near[0];
    if (first && first.d <= REACH && first.up < 1.6 && !takesUnasked(local, first.p) && (first.p.kind !== 'rest' ? carriedIn(local, first.p.kind) !== first.p.what || EDGE_FINDS[first.p.what].form === 'shield' : (local.health ?? 100) < 100)) this.offer = first.p;
    let card = null; // (where the full one is: a name behind it is not written through it)
    const wide = globalThis.innerWidth || 1280, high = globalThis.innerHeight || 720;
    this.labels.forEach((label, i) => {
      const it = near[i];
      let shown = false;
      if (it) {
        _at.set(it.p.position.x, it.p.position.y + TOPS[EDGE_FINDS[it.p.what].form], it.p.position.z).project(camera);
        shown = _at.z < 1 && Math.abs(_at.x) < 1 && _at.y > -1.1 && _at.y < 1.6;
        if (shown) {
          const full = i === 0 && it.d < READ, w = findWords(local, it.p, { distance: it.d, key, touch });
          const lines = full ? [w.title, w.gives, w.note, w.how ?? ''] : [w.title, '', '', ''], text = lines.join('\n');
          if (label.words !== text) { label.words = text; label.parts.forEach((part, k) => { part.textContent = lines[k]; part.hidden = !lines[k]; }); label.el.classList.toggle('full', full); label.el.style.setProperty('--find', FIND_TINTS[it.p.what] ?? '#e6c777'); }
          label.el.classList.toggle('offered', full && this.offer === it.p);
          // (close to, it would be over the top of the view: it stays where it can be read)
          const x = Math.max(120, Math.min(wide - 120, (_at.x * 0.5 + 0.5) * wide)), y = Math.max(full ? 128 : 40, Math.min(high * 0.66, (-_at.y * 0.5 + 0.5) * high));
          if (full) card = { x, y }; else if (card && Math.abs(x - card.x) < 215 && y > card.y - 130 && y < card.y + 30) shown = false;
          label.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
          label.el.style.opacity = String(Math.min(1, (SEEN - it.d) / 5).toFixed(2));
        }
      }
      if (label.el.hidden === shown) label.el.hidden = !shown;
    });
  }

  // a wall between is a wall between (looked at a few times a second, not every frame)
  #inSight(p, camera, solids, now) {
    const was = this.seen.get(p.id);
    if (was && now - was.at < 0.2 && now >= was.at) return was.clear;
    const from = [camera.position.x, camera.position.y, camera.position.z], to = [p.position.x, p.position.y + 0.7, p.position.z];
    const clear = !solids.some((s) => s.kind !== 'tree' && segmentAabbHit(from, to, s));
    if (this.seen.size > 80) this.seen.clear();
    this.seen.set(p.id, { at: now, clear });
    return clear;
  }

  dispose() { this.root.remove(); }
}
