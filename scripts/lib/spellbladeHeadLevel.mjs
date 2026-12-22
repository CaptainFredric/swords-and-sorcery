// The helmet held level in the clips that stood it back. Idle, the walks and runs, the cast and the crouches carried
// the head 16 to 30 degrees up off the horizon (the chest is thrown out under it, the strut, and the neck and head went
// back further still) while every cut and the guard hold it level: the knight studied the sky until he moved. The neck
// here stands between the chest and the head, and the head's own rise above the horizon is folded down to a few degrees
// (its nods and glances kept, smaller). Turned about the knight's own right-hand axis, so yaw and roll are the clip's.
//
// And the sleepers (Restless Day) let it drop: their clips threw the head back 50 to 70 degrees, face to the sky, over a
// slumped chest. The same swing is turned over, chin toward the chest.
//
// Used by scripts/splice-spellblade-body.mjs on the base GLB's clips; client/game/spellbladeModelAudit.test.mjs holds it.
import { localPose, multiply, worldMatrices } from './glbPose.mjs';
import { readAccessor } from './glbSkin.mjs';

export const LEVELLED = ['Idle', 'Idle_Brush_Chest', 'Walk', 'Run', 'Cast', 'Crouch_Idle', 'Crouch_Walk'];
export const LEVEL = Object.freeze({ rest: -2, rise: 0.3, neck: 0.45 });   // degrees; share of a rise kept; the neck's part
export const SLEEPING = ['Restless_Fall_Asleep_Seated_Nod', 'Restless_Fall_Asleep_Standing_Slump', 'Restless_Sleep_Breathing_Loop'];
export const DROOP = 0.55;                                              // degrees down for each degree up
const RAD = Math.PI / 180;

const qmul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
const conj = ([x, y, z, w]) => [-x, -y, -z, w];
const unit = (q) => { const n = Math.hypot(...q); return q.map((v) => v / n); };

/** The world rotation of every node in a local pose, as quaternions. */
function worldTurns(model, pose) {
  const out = [];
  const visit = (i) => (out[i] ??= model.parent[i] < 0 ? unit(pose[i].r) : unit(qmul(visit(model.parent[i]), pose[i].r)));
  pose.forEach((_, i) => visit(i));
  return out;
}

/** How far above the horizon a bone faces (degrees; the bind faces level), at a moment of a clip. */
export function facingPitch(model, clip, time, bone = 'head') {
  const skin = model.gltf.skins[0], node = model.gltf.nodes.findIndex((n) => n.name === bone), k = skin.joints.indexOf(node) * 16;
  const bind = (model.inverseBind ??= readAccessor(model, skin.inverseBindMatrices).data).subarray(k, k + 16);
  const turn = multiply(worldMatrices(model, localPose(model, [{ clip, time, weight: 1 }]))[node], Array.from(bind));
  return Math.asin(Math.max(-1, Math.min(1, -turn[9]))) / RAD;
}

/** What a rise of `pitch` degrees becomes: level and below are left, above it only a share is kept. */
export const levelled = (pitch, { rest, rise } = LEVEL) => (pitch <= rest ? pitch : rest + (pitch - rest) * rise);

/** What a sleeper's rise becomes: as far below the horizon, by DROOP. */
export const drooped = (pitch) => (pitch <= 0 ? pitch : -pitch * DROOP);

/**
 * New neck and head rotation keys for the levelled clips of `model` (and the sleepers'): Map(clip -> { bone: { times, values } }).
 */
export function levelKeys(model, clips = [...LEVELLED, ...SLEEPING]) {
  const at = (name) => model.gltf.nodes.findIndex((n) => n.name === name);
  const neck = at('neck'), head = at('head'), out = new Map();
  for (const clip of clips) {
    const c = model.clips.get(clip);
    if (!c) throw Error('No clip ' + clip);
    const track = (node) => c.channels.find((x) => x.node === node && x.path === 'rotation');
    if (!track(neck) || !track(head)) throw Error(`${clip}: neck and head must both be keyed`);
    const keys = { neck: { times: track(neck).times, values: [] }, head: { times: track(head).times, values: [] } };
    const solve = (time) => {
      const pose = localPose(model, [{ clip, time, weight: 1 }]), world = worldTurns(model, pose);
      const pitch = facingPitch(model, clip, time), down = (pitch - (SLEEPING.includes(clip) ? drooped : levelled)(pitch)) * RAD;
      const turn = (angle) => [-Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)];       // (nose down about his right)
      const local = (parentWorld, q, r) => unit(qmul(conj(parentWorld), qmul(q, qmul(parentWorld, r))));
      const neckLocal = local(world[model.parent[neck]], turn(down * LEVEL.neck), pose[neck].r);
      const neckWorld = qmul(world[model.parent[neck]], neckLocal);
      const headWorld = qmul(turn(down), world[head]);
      return { neck: neckLocal, head: unit(qmul(conj(neckWorld), headWorld)) };
    };
    for (const bone of ['neck', 'head']) {
      let last = null;
      for (const t of keys[bone].times) {
        let q = solve(t)[bone];
        if (last && q.reduce((s, v, i) => s + v * last[i], 0) < 0) q = q.map((v) => -v);
        keys[bone].values.push(...q); last = q;
      }
    }
    out.set(clip, keys);
  }
  return out;
}
