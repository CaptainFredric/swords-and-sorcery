import * as THREE from 'three';
import { CLOTH_COLLIDERS, CLOTH_GRID_SPECS, clothSegmentTurn, createClothGrid, foldClothOnSeat, impulseClothGrid, loadedBoneName, resetClothGrid, stepClothGrid } from './clothGrid.mjs';

const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _parent = new THREE.Quaternion();
const _world = new THREE.Quaternion();
const _anchorTurn = new THREE.Quaternion();
const _place = new THREE.Vector3();
const _size = new THREE.Vector3();

// where a bone is, and how it is turned, from its place in the world as last worked out (three's getWorldPosition and
// getWorldQuaternion work out every bone above it again first, each time they are asked)
const placeOf = (bone, out) => out.setFromMatrixPosition(bone.matrixWorld);
const turnOf = (bone, out) => { bone.matrixWorld.decompose(_place, out, _size); return out; };

// a bone by its Blender name: the glTF loader drops a name's dots ('cape.C.1' arrives as 'capeC1')
function node(root, name) {
  return root.getObjectByName(loadedBoneName(name)) ?? root.getObjectByName(name) ?? null;
}

/** Whether a model carries cloth grids (the cape and tabard as columns of bones). */
export function hasClothGrids(root) {
  return Object.values(CLOTH_GRID_SPECS).some((spec) => node(root, `${spec.prefix}.${spec.columns[0]}.1`));
}

// The cape and tabard as cloth (clothGrid): read the cloth's drape and the body from the skeleton the mixer has just
// posed, step the cloth, then turn each cloth bone to point from its node to the next, keeping the cloth's width the
// way it faces. Same interface as SpellbladeClothRig (apply, land, gust, reset), for models with cloth grids.
export class ClothGridRig {
  constructor(root) {
    this.root = root;
    this.grids = [];
    for (const spec of Object.values(CLOTH_GRID_SPECS)) {
      const anchor = node(root, spec.anchor);
      const bones = spec.columns.map((column) => Array.from({ length: spec.rows }, (_, r) => node(root, `${spec.prefix}.${column}.${r + 1}`)));
      if (!anchor || bones.some((column) => column.some((bone) => !bone))) continue;
      const colliders = spec.colliders.map((name) => {
        const c = CLOTH_COLLIDERS[name];
        const from = node(root, c.from);
        const to = node(root, c.to);
        return from && to ? { from, to, radius: c.radius } : null;
      }).filter(Boolean);
      // the drape: each bone's own rest turn (the bind pose), and its length (the last bone's as the one above it)
      const bind = bones.map((column) => column.map((bone) => bone.quaternion.clone()));
      // which way the cloth hangs from his body (level), in the anchor's own frame: read on the bind pose
      root.updateWorldMatrix(true, true);
      anchor.getWorldQuaternion(_anchorTurn).invert();
      const from = anchor.getWorldPosition(new THREE.Vector3());
      const mean = new THREE.Vector3();
      bones.flat().forEach((bone) => mean.add(bone.getWorldPosition(_v)));
      mean.divideScalar(bones.flat().length).sub(from).setY(0).normalize();
      const outward = mean.applyQuaternion(_anchorTurn);
      // (a bone's length is where its child sits; the last one's, the one above it: the rows are evenly spaced)
      const lengths = bones.map((column) => column.map((bone, r) => (column[r + 1] ? column[r + 1].position.length() : (r > 0 ? bone.position.length() : 0.25))));
      this.grids.push({ spec, anchor, bones, bind, lengths, colliders, outward, sim: null, drape: null, drapeTurn: null });
    }
    this.enabled = this.grids.length > 0;
    this.wind = [0, 0, 0];
    this.ambientWind = [0, 0, 0];
    this.ambientTarget = [0, 0, 0];
    this.ambientFlutter = 0;
    this.ambientFlutterTarget = 0;
    this.ambientHeroWave = 0;
    this.ambientHeroWaveTarget = 0;
    this.inertia = null;
    this.coarse = false;
  }

  /**
   * How far off the knight is from the view, as it looks ('far': a cape a few pixels tall, stepped with less detail;
   * 'near', the default). RemotePlayers sets it each frame; a knight in the Armory or the hand is always near.
   */
  setDetail(detail) {
    this.coarse = detail === 'far';
  }

  /**
   * How much of his own motion the cloth feels, overriding the specs' share ({ move?, turn? }, 0..1; null: the
   * specs'). The Armory spins him on the spot to be looked at, and there the cape should swing out and trail the turn.
   */
  setInertia(inertia) {
    this.inertia = inertia ? { ...inertia } : null;
    for (const grid of this.grids) if (grid.sim) grid.sim.spec = this.#spec(grid);
  }

  #spec(grid) {
    return this.inertia ? { ...grid.spec, inertia: { ...grid.spec.inertia, ...this.inertia } } : grid.spec;
  }

  // the cloth on its drape this frame: every cloth bone back on its bind turn, read off in the world
  #drape(grid) {
    grid.bones.forEach((column, c) => column.forEach((bone, r) => {
      bone.quaternion.copy(grid.bind[c][r]);
      bone.updateWorldMatrix(false, false);
    }));
    const targets = [];
    const turns = [];
    grid.bones.forEach((column, c) => {
      const nodes = [];
      const columnTurns = [];
      column.forEach((bone, r) => {
        nodes.push(placeOf(bone, _v).toArray());
        columnTurns.push(turnOf(bone, new THREE.Quaternion()));
        if (r === column.length - 1) nodes.push(_v.set(0, grid.lengths[c][r], 0).applyMatrix4(bone.matrixWorld).toArray());
      });
      targets.push(nodes);
      turns.push(columnTurns);
    });
    return { targets, turns };
  }

  #colliders(grid) {
    return grid.colliders.map(({ from, to, radius }) => ({ a: placeOf(from, _a).toArray(), b: placeOf(to, _b).toArray(), radius }));
  }

  // each cloth bone turned as its segment of cloth is (clothSegmentTurn: from node to node, its width lying as the
  // cloth's does there)
  #write(grid, drape) {
    for (let r = 0; r < grid.spec.rows; r += 1) {
      grid.bones.forEach((column, c) => {
        const bone = column[r];
        _q.fromArray(clothSegmentTurn(grid.sim, c, r + 1, drape.targets));
        _world.copy(_q).multiply(drape.turns[c][r]);
        turnOf(bone.parent, _parent).invert();
        bone.quaternion.copy(_parent).multiply(_world);
        bone.updateWorldMatrix(false, false);
      });
    }
  }

  // Call right after the mixer (and the procedural layer) has written this frame's pose.
  // (seat: seated, { y, back? { point, normal } }: the cloth rests on the seat, not the ground under it, and stays in
  // front of the seat's back, folded between him and it, not hanging out behind his chair)
  apply(dt, { seat = null } = {}) {
    if (!this.enabled) return;
    // (every bone where the pose has it, once: all that follows reads them there)
    this.root.updateWorldMatrix(true, true);
    const ground = Math.max(placeOf(this.root, _v).y + 0.02, Number.isFinite(seat?.y) ? seat.y : -Infinity);
    const walls = seat?.back ? [seat.back] : [];
    const stepDt = Math.max(dt, 0);
    const ambBlend = 1 - Math.exp(-7 * stepDt);
    for (let k = 0; k < 3; k += 1) this.ambientWind[k] += (this.ambientTarget[k] - this.ambientWind[k]) * ambBlend;
    this.ambientFlutter += (this.ambientFlutterTarget - this.ambientFlutter) * ambBlend;
    this.ambientHeroWave += (this.ambientHeroWaveTarget - this.ambientHeroWave) * ambBlend;
    const totalWind = seat
      ? [0, 0, 0]
      : [this.wind[0] + this.ambientWind[0], this.wind[1] + this.ambientWind[1], this.wind[2] + this.ambientWind[2]];
    const flutter = seat ? 0 : this.ambientFlutter;
    // Keep Spells & Chivalry sine wave alive on open seats too; only suppress it when pressed against a chair back.
    const heroWave = seat?.back ? 0 : this.ambientHeroWave;
    // where he is and which way he faces (the cloth is carried with all but its inertia share of that)
    const body = { position: _v.toArray(), quaternion: turnOf(this.root, _world).toArray() };
    for (const grid of this.grids) {
      const drape = this.#drape(grid);
      turnOf(grid.anchor, _anchorTurn);
      // (its side of him turns with him; its height limit is the world's: leaning into a dash, the cape streams out
      // level behind him at most, not up over his head)
      const side = { outward: _a.copy(grid.outward).applyQuaternion(_anchorTurn).toArray(), up: [0, 1, 0] };
      // (seated against a chair back, the cloth behind him, the cape, is laid down his back and up the chair's, not
      // simulated: in the gap between them it could only crumple out over the chair's sides)
      const behind = seat?.back && side.outward[0] * seat.back.normal[0] + side.outward[1] * seat.back.normal[1] + side.outward[2] * seat.back.normal[2] < 0;
      if (behind) {
        grid.sim ??= createClothGrid(this.#spec(grid), drape.targets);
        resetClothGrid(grid.sim, foldClothOnSeat(drape.targets, seat), body);
      } else if (!grid.sim) { grid.sim = createClothGrid(this.#spec(grid), drape.targets); resetClothGrid(grid.sim, drape.targets, body); }
      else if (dt > 0) stepClothGrid(grid.sim, dt, { targets: drape.targets, colliders: this.#colliders(grid), ground, walls, wind: totalWind, flutter, heroWave, body, ...side, coarse: this.coarse });
      else resetClothGrid(grid.sim, drape.targets, body);
      this.#write(grid, drape);
    }
    // (a gust passes)
    this.wind = this.wind.map((w) => w * Math.exp(-3 * stepDt));
  }

  /** Continuous ambient breeze ({ x, y, z, flutter, heroWave } in world space), smoothed inside apply(). */
  setAmbientWind(wind) {
    if (!this.enabled) return;
    if (!wind) {
      this.ambientTarget[0] = 0; this.ambientTarget[1] = 0; this.ambientTarget[2] = 0;
      this.ambientFlutterTarget = 0;
      this.ambientHeroWaveTarget = 0;
      return;
    }
    this.ambientTarget[0] = Number.isFinite(wind.x) ? wind.x : 0;
    this.ambientTarget[1] = Number.isFinite(wind.y) ? wind.y : 0;
    this.ambientTarget[2] = Number.isFinite(wind.z) ? wind.z : 0;
    this.ambientFlutterTarget = Number.isFinite(wind.flutter) ? Math.max(0, Math.min(1, wind.flutter)) : 0;
    this.ambientHeroWaveTarget = Number.isFinite(wind.heroWave) ? Math.max(0, Math.min(1, wind.heroWave)) : 0;
  }

  /** A landing (strength 0..1): the cloth, still falling, folds down and flips back out. */
  land(strength) {
    if (!this.enabled) return;
    for (const grid of this.grids) if (grid.sim) impulseClothGrid(grid.sim, [0, -2.2 * Math.max(0, Math.min(1, strength)), 0]);
  }

  /** A gust of wind across the knight ({ x, z } in the world, m/s): the cloth is flung the way it blows. */
  gust(wind) {
    if (!this.enabled || !wind) return;
    const push = [wind.x ?? 0, 0.15 * Math.hypot(wind.x ?? 0, wind.z ?? 0), wind.z ?? 0];
    for (const grid of this.grids) if (grid.sim) impulseClothGrid(grid.sim, push.map((w) => w * 0.6));
    this.wind = push;
  }

  reset() {
    for (const grid of this.grids) grid.sim = null;
    this.wind = [0, 0, 0];
    this.ambientWind = [0, 0, 0];
    this.ambientTarget = [0, 0, 0];
    this.ambientFlutter = 0;
    this.ambientFlutterTarget = 0;
    this.ambientHeroWave = 0;
    this.ambientHeroWaveTarget = 0;
  }
}
