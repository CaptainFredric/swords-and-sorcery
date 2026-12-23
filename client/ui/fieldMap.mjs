// The map in the corner for Edge of Victory's country: the ring that holds, the ring to come, the places worth naming,
// spells still lying where they were left, and you. It never shows a rival: finding them is the fight.
import { LANDMARKS, RING_ROAD, ROAD_LINES, STANDING_GROUND, STANDING_GROUND_HALF } from '../../shared/worlds/standingGround.mjs';
import { edgeNextRing, edgePresentedRing } from '../../shared/src/edgeBoundary.mjs';

const SIZE = 148, SPELLS = { fireball: '#e08a45', frostfire: '#8fd3e8', steel: '#d5d8d6', gale: '#86d2b3', heater: '#c9a45c', pavise: '#a9824e' };

/** Where a place on the ground falls on the map, 0..1 each way (north, -z, at the top). */
export function onMap(x, z, half = STANDING_GROUND_HALF - 14) { return [0.5 + x / half / 2, 0.5 + z / half / 2]; }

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
    const edge = snapshot?.mode === 'EDGE_OF_VICTORY' && snapshot.worldId === STANDING_GROUND.id ? snapshot.edgeOfVictory : null;
    const show = Boolean(edge && local && (snapshot.roomState ?? 'PLAYING') === 'PLAYING');
    if (this.root.hidden === show) this.root.hidden = !show;
    if (!show || Math.abs(serverNow - this.drawnAt) < 0.06) return;
    this.drawnAt = serverNow;
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1), px = SIZE * ratio;
    if (this.canvas.width !== px) { this.canvas.width = this.canvas.height = px; this.land = null; }
    const g = this.canvas.getContext('2d');
    this.land ??= this.#land(px);
    g.clearRect(0, 0, px, px);
    g.save();
    g.beginPath(); g.arc(px / 2, px / 2, px / 2 - 1, 0, Math.PI * 2); g.clip();
    g.drawImage(this.land, 0, 0);
    const at = (x, z) => onMap(x, z).map((v) => v * px), scale = px / (STANDING_GROUND_HALF - 14) / 2;
    const ring = edgePresentedRing(edge, serverNow, snapshot.serverTime ?? serverNow), elapsed = serverNow - edge.startedAt;
    const next = edgeNextRing(elapsed, edge.stages, edge.center), [cx, cy] = at(ring.center.x, ring.center.z);
    // outside the ring: ground nobody here will set foot on
    g.fillStyle = 'rgba(24, 26, 34, 0.55)';
    g.beginPath(); g.rect(0, 0, px, px); g.arc(cx, cy, ring.radius * scale, 0, Math.PI * 2, true); g.fill();
    if (next) { const [nx, ny] = at(next.center.x, next.center.z); g.setLineDash([3 * ratio, 3 * ratio]); g.lineWidth = 1.2 * ratio; g.strokeStyle = 'rgba(214, 232, 246, 0.9)'; g.beginPath(); g.arc(nx, ny, next.radius * scale, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
    g.lineWidth = 2 * ratio; g.strokeStyle = '#e9b848'; g.beginPath(); g.arc(cx, cy, ring.radius * scale, 0, Math.PI * 2); g.stroke();
    for (const p of edge.pickups ?? []) if (p.available) { const [x, y] = at(p.position.x, p.position.z), r = 2.4 * ratio; g.fillStyle = SPELLS[p.spell] ?? '#fff'; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill(); }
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
  #land(px) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), k = px / (STANDING_GROUND_HALF - 14) / 2, at = (x, z) => onMap(x, z).map((v) => v * px);
    g.fillStyle = '#66763f'; g.fillRect(0, 0, px, px);
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#a88d62'; g.lineWidth = 3.6 * k;
    for (const points of [...ROAD_LINES.map((l) => l.points), RING_ROAD]) { g.beginPath(); points.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](...at(x, z))); g.stroke(); }
    for (const f of STANDING_GROUND.floors) if (f.y > 0) { const [x, y] = at(f.center[0] - f.size[0] / 2, f.center[2] - f.size[2] / 2); g.fillStyle = f.material === 'stone' ? '#958b78' : '#7d8a4c'; g.fillRect(x, y, f.size[0] * k, f.size[2] * k); }
    for (const s of STANDING_GROUND.solids) {
      if (['terrace', 'cheek', 'prop', 'waystone', 'grave'].includes(s.kind)) continue;
      const [x, y] = at(s.center[0], s.center[2]);
      if (s.kind === 'tree') { g.fillStyle = '#41582d'; g.beginPath(); g.arc(x, y, 2.6 * k, 0, 7); g.fill(); continue; }
      g.fillStyle = s.kind === 'hedge' ? '#3f5a2c' : s.kind === 'cottage' ? '#b08a52' : '#423d36';
      const w = Math.max(1.6 * k, s.size[0] * k), h = Math.max(1.6 * k, s.size[2] * k);
      g.fillRect(x - w / 2, y - h / 2, w, h);
    }
    return c;
  }
}
export { LANDMARKS };
