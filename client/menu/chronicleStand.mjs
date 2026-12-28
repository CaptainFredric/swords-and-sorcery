// The stone the Chronicles' objects are shown on, out on the green beside the open page (ChroniclesPage.mjs), and the
// object on it: a find, the sword, a machine as its own model a good deal smaller, the Renowner, the Standby Tents (tentExhibit.mjs), a whole battlefield
// (placeModel.mjs) or a mode's standard (modeStandard.mjs). It is turned by hand
// every way round, keeps a little of the swing it was let go with, and goes on by itself once it is left alone.
import * as THREE from 'three';
import { FacetBuilder, KIT_PALETTE as P, seededRandom } from '../worlds/kit/facetKit.mjs';
import { FindKit, makeFind } from '../worlds/edgeFindModels.mjs';
import { RenownerModel } from '../worlds/RenownerModel.mjs';
import { swordFrom } from '../game/thrownSwordView.mjs';
import { buildPlaceModel } from './placeModel.mjs';
import { buildStandard } from './modeStandard.mjs';
import { buildTentExhibit } from './tentExhibit.mjs';

export const STAND_TOP = 0.74;
/** The middle of whatever is being shown, over the foot of the stone. */
export const SHOWN_AT = STAND_TOP + 0.68;
// how large it may be: upright, and from side to side
const FITS = Object.freeze({ high: 1.08, wide: 1.36 });
const TIP = 1.15;            // how far it may be tipped to see its top or its underside
const LEFT_ALONE = 3.5;      // seconds after the last touch before it moves by itself again
const _box = new THREE.Box3(), _size = new THREE.Vector3(), _middle = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _axis = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function pedestal() {
  const stone = new FacetBuilder(), brass = new FacetBuilder(), rand = seededRandom(1212);
  stone.prism({ cx: 0, cy: 0, cz: 0, radiusBottom: 0.62, radiusTop: 0.55, height: 0.12, sides: 8, color: P.stoneDark, rand });
  stone.prism({ cx: 0, cy: 0.12, cz: 0, radiusBottom: 0.36, radiusTop: 0.31, height: 0.46, sides: 8, color: P.stone, rand });
  stone.prism({ cx: 0, cy: 0.58, cz: 0, radiusBottom: 0.36, radiusTop: 0.5, height: 0.08, sides: 8, color: P.stoneDark, rand });
  stone.prism({ cx: 0, cy: 0.69, cz: 0, radiusBottom: 0.5, radiusTop: 0.47, height: 0.05, sides: 8, color: P.stone, rand });
  brass.prism({ cx: 0, cy: 0.66, cz: 0, radiusBottom: 0.52, radiusTop: 0.52, height: 0.03, sides: 8, color: P.brass, rand, shade: 0.03 });
  const group = new THREE.Group();
  group.name = 'chronicle-stand';
  for (const [builder, metalness, roughness] of [[stone, 0.03, 0.86], [brass, 0.5, 0.4]]) {
    const mesh = new THREE.Mesh(builder.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness }));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * What stands for an entry: { object, update(t)?, turns (it goes round by itself), leans (how far it is tipped to be looked
 * at, left alone), dispose() }, or null if it could not
 * be had. machine(id): the machine's model; knight(): a knight's, whose sword it is.
 */
export async function buildExhibit(entry, { kit, machine, knight }) {
  if (entry.shows === 'find') {
    const find = makeFind(kit, entry.id);
    // (without the low stone it has on a battlefield: it has a better one here)
    find.group.children.slice(1).forEach((o) => { o.visible = false; });
    const isShield = entry.id === 'heater' || entry.id === 'pavise';
    // (a shield's plate comes in a moment after its group)
    if (isShield) await new Promise((resolve) => { setTimeout(resolve, 0); });
    return { object: find.group, body: find.group.children[0], unstoppable: find.unstoppable, update: isShield ? null : find.update, turns: isShield, faces: isShield ? Math.PI : 0, dispose: () => find.dispose() };
  }
  if (entry.shows === 'sword') {
    const shape = swordFrom(knight?.());
    if (!shape) return null;
    const object = new THREE.Group(), upright = new THREE.Group();
    for (const { geometry, material } of shape.parts) { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; upright.add(mesh); }
    upright.rotation.x = Math.PI / 2; // (its hilt was behind its point: now under it)
    object.add(upright);
    return { object, turns: true, faces: 0.35, dispose: () => { for (const { geometry } of shape.parts) geometry.dispose(); } };
  }
  if (entry.shows === 'machine') {
    const model = await machine?.(entry.id);
    if (!model) return null;
    // (the Workshop's own, borrowed: its shapes and its paint are shared, so there is nothing of it to put away)
    const object = model.clone(true);
    object.position.set(0, 0, 0);
    object.rotation.set(0, 0, 0);
    object.visible = true;
    return { object, turns: true, faces: -0.75, dispose() {} };
  }
  if (entry.shows === 'place') {
    const model = buildPlaceModel(entry.id.slice('place:'.length));
    return { object: model.group, turns: true, faces: model.faces, leans: 0.62, wide: 1.6, dispose: model.dispose };
  }
  if (entry.shows === 'mode') return { ...await buildStandard(entry.id.slice('mode:'.length)), turns: false, faces: 0.3 };
  if (entry.shows === 'tents') return buildTentExhibit();
  const object = new THREE.Group(), figure = new RenownerModel(object, [0, 0, 0], { scale: 0.3 });
  if (!await figure.ready) { figure.dispose(); return null; }
  figure.restless(0, null);
  return { object, body: figure.model, update: (t) => figure.restless(t, null), turns: true, faces: figure.group.rotation.y, dispose: () => figure.dispose() };
}

/** Its size brought to what the stone will hold, and its middle put at the holder's. */
export function seat(exhibit, holder) {
  const { object } = exhibit;
  holder.add(object);
  exhibit.update?.(0.01);
  object.updateMatrixWorld(true);
  _box.makeEmpty();
  (exhibit.body ?? object).traverseVisible((o) => { if (o.isMesh) _box.expandByObject(o); });
  if (_box.isEmpty()) return;
  _box.getSize(_size);
  _box.getCenter(_middle);
  const scale = Math.min(FITS.high / _size.y, (exhibit.wide ?? FITS.wide) / Math.hypot(_size.x, _size.z), 1.9);
  holder.worldToLocal(_middle);
  object.scale.multiplyScalar(scale);
  object.position.sub(_middle).multiplyScalar(scale);
  object.updateMatrixWorld(true);
}

export class ChronicleStand {
  /** parent: what it stands in, its own middle the place for it. */
  constructor(parent, { machine, knight }) {
    this.sources = { machine, knight };
    this.kit = new FindKit();
    this.group = new THREE.Group();
    this.group.visible = false;
    this.stone = pedestal();
    this.holder = new THREE.Group();
    this.holder.position.y = SHOWN_AT;
    this.group.add(this.stone, this.holder);
    parent.add(this.group);
    this.shown = null;
    this.exhibit = null;
    this.asked = 0;
    this.grown = 0;
    this.time = 0;
    this.reset();
  }

  get active() { return Boolean(this.shown); }

  reset() { Object.assign(this, { yaw: this.exhibit?.faces ?? 0, tip: this.exhibit?.leans ?? 0, swing: 0, held: false, idle: 0 }); }

  /** Puts `entry` on the stone (null: takes the stone away). Resolves with whether it is there: false if it could not be had. */
  async show(entry) {
    const asked = ++this.asked;
    this.shown = entry;
    if (!entry) { this.group.visible = false; this.#putAway(); return true; }
    this.group.visible = true;
    this.#putAway();
    const exhibit = await buildExhibit(entry, { kit: this.kit, ...this.sources });
    if (asked !== this.asked || this.disposed) { exhibit?.dispose(); return true; }
    if (!exhibit) return false;
    this.exhibit = exhibit;
    this.grown = 0;
    this.time = 0;
    this.holder.quaternion.identity();
    this.holder.scale.setScalar(1);
    this.group.updateWorldMatrix(true, true);
    seat(exhibit, this.holder);
    this.reset();
    return true;
  }

  #putAway() {
    this.exhibit?.object.removeFromParent();
    this.exhibit?.dispose();
    this.exhibit = null;
  }

  hold() { this.held = true; this.swing = 0; }

  /** Turned by hand: how far across and down, in radians. */
  turn(across, down) {
    this.yaw += across;
    this.tip = THREE.MathUtils.clamp(this.tip + down, -TIP, TIP);
    this.lastTurn = across;
    this.moved = 0;
    this.idle = 0;
  }

  letGo() {
    if (!this.held) return;
    this.held = false;
    this.idle = 0;
    // (let go of while it was still moving: it carries on a little)
    this.swing = this.moved < 0.06 ? THREE.MathUtils.clamp((this.lastTurn ?? 0) * 45, -7, 7) : 0;
  }

  /** still: nothing moves of its own accord (reduced motion). */
  update(dt, camera, { still = false } = {}) {
    if (!this.group.visible || !this.exhibit) return;
    this.moved = (this.moved ?? 0) + dt;
    if (!this.held) this.idle += dt;
    this.grown = still ? 1 : Math.min(1, this.grown + dt / 0.35);
    this.holder.scale.setScalar(0.6 + 0.4 * (1 - (1 - this.grown) ** 3));
    this.yaw += this.swing * dt;
    this.swing *= Math.exp(-dt * 3.2);
    // left alone it goes on by itself, easing into it; handled, it keeps still to be looked at
    const own = still ? 0 : THREE.MathUtils.smoothstep(this.idle, LEFT_ALONE, LEFT_ALONE + 1.2);
    if (this.exhibit.turns) this.yaw += own * dt * 0.38;
    // (and what has a front goes back to showing it: a book is known by its title)
    else this.yaw += Math.atan2(Math.sin(this.exhibit.faces - this.yaw), Math.cos(this.exhibit.faces - this.yaw)) * (1 - Math.exp(-dt * 1.6 * own));
    this.time += dt * (this.exhibit.unstoppable && !still ? 1 : own);
    if (this.idle > LEFT_ALONE) { const rest = this.exhibit.leans ?? 0; this.tip = rest + (this.tip - rest) * Math.exp(-dt * 0.9 * own); }
    this.exhibit.update?.(this.time);
    // (tipped toward whoever is looking, whichever way round it has been turned)
    const facing = Math.atan2(camera.position.x - this.group.getWorldPosition(_middle).x, camera.position.z - _middle.z) - this.#standing();
    _axis.set(Math.cos(facing), 0, -Math.sin(facing));
    this.holder.quaternion.copy(_p.setFromAxisAngle(_axis, this.tip)).multiply(_q.setFromAxisAngle(UP, this.yaw + facing));
  }

  #standing() { this.group.getWorldQuaternion(_q); return 2 * Math.atan2(_q.y, _q.w); }

  dispose() {
    this.disposed = true;
    this.#putAway();
    this.group.removeFromParent();
    this.stone.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.kit.dispose();
  }
}

/**
 * The shot of it: from `back` (level, away from it) with its middle in the middle of `clear`, the part of the screen
 * nothing is over ({ from, to, top, bottom }, shares of its width and height), near enough to fill it.
 */
export function standShot(at, back, clear, aspect, fov = 36) {
  const rise = Math.tan(fov * Math.PI / 360), wide = clear.to - clear.from, high = clear.bottom - clear.top;
  const away = Math.min(9, Math.max(1.5 / (2 * rise * high), 1.75 / (2 * rise * aspect * wide), 2.5));
  const length = Math.hypot(back[0], back[1]), [bx, bz] = [back[0] / length, back[1] / length];
  const [ox, oy] = [(clear.from + clear.to - 1) * rise * aspect * away, (1 - clear.top - clear.bottom) * rise * away];
  // the camera is moved across and up rather than turned, so the object is seen straight on wherever it is on the screen
  const [rx, rz] = [bz, -bx], drop = 0.12;
  const target = [at[0] - rx * ox, at[1] - oy, at[2] - rz * ox];
  return { camera: [target[0] + bx * away, target[1] + drop * away, target[2] + bz * away], target, fov };
}
