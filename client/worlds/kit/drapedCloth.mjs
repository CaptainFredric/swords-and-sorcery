import * as THREE from 'three';

// A hung cloth that behaves: a small grid of weights joined by threads, pinned along its top edge, pulled by gravity,
// leaned on by the wind and kept out of whatever it hangs against. Everything is in its parent's own space. A cape on
// a statue, a banner on a wall: a few hundred sums a frame, no allocation once made.

const STEP = 1 / 60, MOST = 4, PASSES = 7;

export class DrapedCloth {
  /**
   * pins(u, out): where the top edge is held just now (u 0..1 across); width(v): how wide the cloth is cut at v (0 top,
   * 1 hem) relative to its top; keepOut(point): moves a point that is inside something out of it.
   */
  constructor(parent, material, { columns = 7, rows = 12, across = 1, length = 2, width = () => 1, pins, keepOut = null, gravity = 9.8, wind = [0.3, 0, -0.5], seed = 0, name = 'draped-cloth' }) {
    Object.assign(this, { columns, rows, pins, keepOut, gravity, wind, seed });
    const n = (columns + 1) * (rows + 1);
    this.at = Array.from({ length: n }, () => new THREE.Vector3());
    this.was = this.at.map(() => new THREE.Vector3());
    this.threads = [];
    const id = (i, j) => j * (columns + 1) + i, tall = length / rows, wide = (j) => across * width(j / rows) / columns;
    const join = (a, b, rest, give) => this.threads.push([a, b, rest, give]);
    for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= columns; i += 1) {
      if (i < columns) join(id(i, j), id(i + 1, j), wide(j), 1);
      if (j < rows) join(id(i, j), id(i, j + 1), Math.hypot(tall, Math.abs(i / columns - 0.5) * (wide(j + 1) - wide(j)) * columns), 1);
      if (i < columns && j < rows) { const d = Math.hypot(tall, wide(j + 0.5)); join(id(i, j), id(i + 1, j + 1), d, 0.4); join(id(i + 1, j), id(i, j + 1), d, 0.4); }
      if (j < rows - 1) join(id(i, j), id(i, j + 2), tall * 2, 0.12);
    }
    const uv = new Float32Array(n * 2), index = [];
    for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= columns; i += 1) uv.set([i / columns, 1 - j / rows], id(i, j) * 2);
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < columns; i += 1) index.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = name;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    this.tall = tall;
    this.clock = null;
    this.pin = new THREE.Vector3();
  }

  /** Hung straight down from its pins and let settle: at the start, and after any gap in time. */
  hang() {
    const { columns, rows } = this;
    for (let i = 0; i <= columns; i += 1) {
      this.pins(i / columns, this.pin);
      for (let j = 0; j <= rows; j += 1) {
        const p = this.at[j * (columns + 1) + i].copy(this.pin);
        p.y -= j * this.tall;
        this.keepOut?.(p);
        this.was[j * (columns + 1) + i].copy(p);
      }
    }
    for (let i = 0; i < 90; i += 1) this.#step(i * STEP);
  }

  #step(t) {
    const { at, was, columns, seed } = this, drop = -this.gravity * STEP * STEP;
    const gust = 0.55 + 0.45 * Math.sin(t * 0.7 + seed) * Math.sin(t * 0.31 + seed * 2.3);
    for (let i = columns + 1; i < at.length; i += 1) {
      const p = at[i], q = was[i], ripple = Math.sin(t * 2.6 + seed + p.y * 2.1 + p.x * 3.3) * 0.6, k = STEP * STEP * gust;
      // (cloth is mostly air: the faster it goes the more it is held back)
      let vx = p.x - q.x, vy = p.y - q.y, vz = p.z - q.z;
      const held = 0.975 / (1 + Math.hypot(vx, vy, vz) * 3.2);
      vx *= held; vy *= held; vz *= held;
      q.copy(p);
      p.x += vx + (this.wind[0] + ripple * 0.5 * this.wind[2]) * k;
      p.y += vy + drop;
      p.z += vz + this.wind[2] * (1 + ripple) * k;
    }
    for (let i = 0; i <= columns; i += 1) this.pins(i / columns, at[i]);
    for (let pass = 0; pass < PASSES; pass += 1) {
      for (const [a, b, rest, give] of this.threads) {
        const p = at[a], q = at[b], dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const heldA = a <= columns, heldB = b <= columns;
        if (heldA && heldB) continue;
        const f = (d - rest) / d * give * (heldA || heldB ? 1 : 0.5);
        if (!heldA) { p.x += dx * f; p.y += dy * f; p.z += dz * f; }
        if (!heldB) { q.x -= dx * f; q.y -= dy * f; q.z -= dz * f; }
      }
    }
    if (this.keepOut) for (let i = columns + 1; i < at.length; i += 1) this.keepOut(at[i]);
  }

  update(timeSec) {
    const gap = this.clock === null ? Infinity : timeSec - this.clock;
    if (gap < 0 || gap > 0.6) { this.hang(); this.clock = timeSec; } else {
      const steps = Math.min(MOST, Math.floor(gap / STEP));
      if (!steps) return;
      for (let i = 0; i < steps; i += 1) this.#step(timeSec);
      this.clock = steps === MOST ? timeSec : this.clock + steps * STEP;
    }
    const position = this.mesh.geometry.getAttribute('position');
    this.at.forEach((p, i) => position.setXYZ(i, p.x, p.y, p.z));
    position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
