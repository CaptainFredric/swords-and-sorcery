import { Matrix4, Quaternion, Vector3 } from 'three';

// The simulation already remembers the damaging sweep. This short local
// recording only supplies the skin and sword poses for the delayed echo.
export function recordSwing(previous, model, act) {
  const tape = previous?.model === model && previous.at === act.at
    ? previous : { model, at: act.at, frames: [] };
  const { frames } = tape;
  if (frames.length >= 24 || act.since < 0 || act.since - (frames.at(-1)?.time ?? -1) < 1/48) return tape;
  model.updateWorldMatrix(true, true);
  const inverse = model.matrixWorld.clone().invert(), relative = new Matrix4();
  const poses = new Map();
  model.traverse(node => {
    if (!node.isBone && !(node.isMesh && !node.isSkinnedMesh && !node.material?.transparent)) return;
    const position = new Vector3(), rotation = new Quaternion(), scale = new Vector3();
    relative.multiplyMatrices(inverse, node.matrixWorld).decompose(position, rotation, scale);
    poses.set(node, { position, rotation, scale });
  });
  frames.push({ time: act.since, poses });
  return tape;
}

// The detached skin expects bone matrices in the source's world frame at
// the moment of cloning. The echo root supplies the original arena location.
export function replaySwing(tape, skins, rigid) {
  const base = tape.model.matrixWorld.clone();
  const bindings = [];
  for (const [source, skin] of skins) {
    source.bones.forEach((bone, i) => bindings.push([bone, skin.bones[i].matrixWorld, true]));
  }
  for (const [node, copy] of rigid) bindings.push([node, copy.matrix, false]);
  const position = new Vector3(), rotation = new Quaternion(), scale = new Vector3();
  const { frames } = tape;
  return fraction => {
    const time = frames[0].time + fraction * (frames.at(-1).time - frames[0].time);
    let i = 1;
    while (i < frames.length - 1 && frames[i].time < time) ++i;
    const a = frames[i-1], b = frames[i], t = (time-a.time)/(b.time-a.time);
    for (const [node, matrix, bone] of bindings) {
      const start = a.poses.get(node), end = b.poses.get(node);
      if (!start || !end) continue;
      position.lerpVectors(start.position, end.position, t);
      rotation.slerpQuaternions(start.rotation, end.rotation, t);
      scale.lerpVectors(start.scale, end.scale, t);
      matrix.compose(position, rotation, scale);
      if (bone) matrix.premultiply(base);
    }
  };
}
