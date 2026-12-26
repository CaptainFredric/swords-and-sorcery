// The map in the corner for Edge of Victory's country: the ring that holds, the ring to come, the places worth naming,
// what is still lying about, the old siege engines (and the rumours of more), and you. It never shows a rival, unless he
// is at the levers of something that size: finding them is the fight.
import { doorOffset } from '../../shared/worlds/countryKit.mjs';
import { edgeCountry } from '../../shared/worlds/edgeCountries.mjs';
import { FIND_TINTS } from '../worlds/edgeFindModels.mjs';
import { edgeNextRing, edgePresentedRing } from '../../shared/src/edgeBoundary.mjs';

// what each country's paper is coloured with
const PAPER = {
  'standing-ground': { land: '#66763f', road: '#a88d62', paved: '#958b78', bank: '#7d8a4c', tree: '#41582d', hedge: '#3f5a2c', stone: '#423d36' },
  'cold-shoulder': { land: '#92a0b0', road: '#7d766c', paved: '#7f8791', bank: '#b3bdc8', tree: '#38503f', hedge: '#38503f', stone: '#4a515b', mere: '#6f9fba' },
};
// (an ultimate is only on the map once it is close enough to have been noticed)
const SIZE = 148, NOTICED = 42;

/** Where a place on the ground falls on the map, 0..1 each way (north, -z, at the top). */
export function onMap(x, z, half = 136) { return [0.5 + x / half / 2, 0.5 + z / half / 2]; }

// a find: a book is a small square, a spell a diamond, a pillow a cross, a keepsake a star
function mark(g, kind, x, y, k, colour) {
  g.fillStyle = colour; g.strokeStyle = 'rgba(20, 16, 10, 0.8)'; g.lineWidth = 0.7 * k; g.beginPath();
  if (kind === 'technique') g.rect(x - 1.7 * k, y - 2.1 * k, 3.4 * k, 4.2 * k);
  else if (kind === 'rest') for (const [w, h] of [[1.3, 4.6], [4.6, 1.3]]) g.rect(x - w / 2 * k, y - h / 2 * k, w * k, h * k);
  else { const n = kind === 'ultimate' ? 5 : 2, big = kind === 'ultimate' ? 5 : 2.8, small = kind === 'ultimate' ? 2.1 : 2.1; for (let i = 0; i < n * 2; i += 1) { const a = -Math.PI / 2 + i * Math.PI / n, r = (i % 2 ? small : big) * k; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); }
  if (kind !== 'rest') g.stroke();
  g.fill();
}
function word(g, text, x, y, k, colour, size) { g.font = `900 ${size * k}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 2.6 * k; g.strokeStyle = 'rgba(24, 18, 10, 0.85)'; g.strokeText(text, x, y); g.fillStyle = colour; g.fillText(text, x, y); }
// a siege engine: a bow on its stock, or a fist
function engine(g, kind, x, y, k, colour) {
  for (const [w, c] of [[3.4, 'rgba(24, 18, 10, 0.85)'], [1.6, colour]]) {
    g.strokeStyle = c; g.lineWidth = w * k; g.beginPath();
    if (kind === 'ballista') { g.moveTo(x, y + 4.5 * k); g.lineTo(x, y - 4.5 * k); g.moveTo(x - 4.4 * k, y + 1 * k); g.quadraticCurveTo(x, y - 5.4 * k, x + 4.4 * k, y + 1 * k); } else { g.rect(x - 3 * k, y - 2.2 * k, 6 * k, 4.4 * k); g.moveTo(x, y - 2.2 * k); g.lineTo(x, y - 5 * k); }
    g.stroke();
  }
}

export class FieldMap {
  constructor(root) {
    this.root = root;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    root.append(this.canvas);
    this.caption = document.createElement('small');
    root.append(this.caption);
    this.drawnAt = -1;
  }

  update(snapshot, local, serverNow, yaw = 0) {
    const edge = snapshot?.mode === 'EDGE_OF_VICTORY' && edgeCountry(snapshot.worldId) ? snapshot.edgeOfVictory : null;
    const show = Boolean(edge && local && (snapshot.roomState ?? 'PLAYING') === 'PLAYING');
    if (this.root.hidden === show) this.root.hidden = !show;
    if (!show || Math.abs(serverNow - this.drawnAt) < 0.06) return;
    this.drawnAt = serverNow;
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1), px = SIZE * ratio;
    const country = edgeCountry(snapshot.worldId), reach = country.half - 14;
    if (this.canvas.width !== px) { this.canvas.width = this.canvas.height = px; this.land = null; }
    if (this.landOf !== snapshot.worldId) { this.landOf = snapshot.worldId; this.land = null; }
    const g = this.canvas.getContext('2d');
    this.land ??= this.#land(px, country, PAPER[snapshot.worldId]);
    g.clearRect(0, 0, px, px);
    g.save();
    g.beginPath(); g.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); g.clip();
    g.drawImage(this.land, 0, 0);
    const at = (x, z) => onMap(x, z, reach).map((v) => v * px), scale = px / reach / 2;
    const ring = edgePresentedRing(edge, serverNow, snapshot.serverTime ?? serverNow), elapsed = serverNow - edge.startedAt;
    const next = edgeNextRing(elapsed, edge.stages, edge.center), [cx, cy] = at(ring.center.x, ring.center.z);
    // outside the ring: ground nobody here will set foot on
    g.fillStyle = 'rgba(24, 26, 34, 0.55)';
    g.beginPath(); g.rect(0, 0, px, px); g.arc(cx, cy, ring.radius * scale, 0, Math.PI * 2, true); g.fill();
    if (next) { const [nx, ny] = at(next.center.x, next.center.z); g.setLineDash([3 * ratio, 3 * ratio]); g.lineWidth = 1.2 * ratio; g.strokeStyle = 'rgba(214, 232, 246, 0.9)'; g.beginPath(); g.arc(nx, ny, next.radius * scale, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
    g.lineWidth = 2 * ratio; g.strokeStyle = '#e9b848'; g.beginPath(); g.arc(cx, cy, ring.radius * scale, 0, Math.PI * 2); g.stroke();
    // two who are at each other
    for (const d of edge.duels ?? []) { const [x, y] = at(d.center.x, d.center.z), k = 1 + 0.15 * Math.sin(serverNow * 6); g.lineWidth = 1.6 * ratio; g.strokeStyle = '#e5482f'; g.beginPath(); g.arc(x, y, 4.2 * ratio * k, 0, Math.PI * 2); g.stroke(); }
    for (const p of edge.pickups ?? []) {
      if (p.kind === 'ultimate' && !(local.position && Math.hypot(p.position.x - local.position.x, p.position.z - local.position.z) < NOTICED)) continue;
      const [x, y] = at(p.position.x, p.position.z); mark(g, p.kind, x, y, ratio, FIND_TINTS[p.what] ?? '#fff');
    }
    for (const r of edge.rumours ?? []) { const [x, y] = at(r.x, r.z); word(g, '?', x, y, ratio, '#ffe9a8', 11); }
    for (const e of edge.engines ?? []) {
      const [x, y] = at(e.x, e.z), pulse = e.crewed ? 1 + 0.18 * Math.sin(serverNow * 7) : 1;
      engine(g, e.kind, x, y, ratio * pulse, e.crewed ? '#ff6a4a' : '#f2dfae');
    }
    if (local.position && local.alive !== false) {
      const [x, y] = at(local.position.x, local.position.z), r = 5.5 * ratio;
      g.save(); g.translate(x, y); g.rotate(-yaw);
      g.fillStyle = '#fff6d8'; g.strokeStyle = 'rgba(20, 16, 10, 0.9)'; g.lineWidth = ratio;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.7, r * 0.75); g.lineTo(0, r * 0.35); g.lineTo(-r * 0.7, r * 0.75); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.restore();
    const wait = next ? next.closesAt - elapsed : null;
    const text = !next ? 'THE LAST GROUND' : wait > 0 ? `CLOSES IN ${Math.ceil(wait)}` : 'CLOSING';
    if (this.caption.textContent !== text) this.caption.textContent = text;
    const outside = Boolean(next && local.position && Math.hypot(local.position.x - next.center.x, local.position.z - next.center.z) > next.radius);
    this.root.classList.toggle('outside', outside);
  }

  // what does not change: turf, roads, stone and trees
  #land(px, { world, half, roads, dwellings, mere }, paper) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), reach = half - 14, k = px / reach / 2, at = (x, z) => onMap(x, z, reach).map((v) => v * px);
    g.fillStyle = paper.land; g.fillRect(0, 0, px, px);
    if (mere) { g.fillStyle = paper.mere; g.beginPath(); g.arc(...at(mere.x, mere.z), mere.radius * k, 0, 7); g.fill(); }
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = paper.road; g.lineWidth = 3.6 * k;
    for (const points of roads) { g.beginPath(); points.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](...at(x, z))); g.stroke(); }
    for (const f of world.floors) if (f.y > 0) { const [x, y] = at(f.center[0] - f.size[0] / 2, f.center[2] - f.size[2] / 2); g.fillStyle = f.material === 'stone' ? paper.paved : paper.bank; g.fillRect(x, y, f.size[0] * k, f.size[2] * k); }
    for (const s of world.solids) {
      if (['terrace', 'cheek', 'prop', 'waystone', 'grave', 'dwelling', 'ceiling', 'furnishing'].includes(s.kind)) continue;
      const [x, y] = at(s.center[0], s.center[2]);
      if (s.kind === 'tree') { g.fillStyle = paper.tree; g.beginPath(); g.arc(x, y, 2.6 * k, 0, 7); g.fill(); continue; }
      g.fillStyle = s.kind === 'hedge' ? paper.hedge : paper.stone;
      const w = Math.max(1.6 * k, s.size[0] * k), h = Math.max(1.6 * k, s.size[2] * k);
      g.fillRect(x - w / 2, y - h / 2, w, h);
    }
    // roofs, each with a notch of light where its door is
    for (const d of dwellings) {
      const [x, y] = at(d.x - d.sx / 2, d.z - d.sz / 2);
      g.fillStyle = d.roof === 'thatch' ? '#b08a52' : '#6d747a'; g.fillRect(x, y, d.sx * k, d.sz * k);
      g.fillStyle = '#ffe2a0';
      for (const door of d.doors) { const [u, v] = at(d.x + doorOffset(d), d.z + (door === '+z' ? 1 : -1) * d.sz / 2); g.fillRect(u - 0.9 * k, v - 0.9 * k, 1.8 * k, 1.8 * k); }
    }
    return c;
  }
}
