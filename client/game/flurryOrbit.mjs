import * as THREE from 'three';
import { CHAMPION_SWING } from '../../shared/src/champion.mjs';

// One revolution at the server's three-cut cadence. The centre stays
// on the player's real position even when the player is running.
export function flurryOrbit(age) {
  const duration=CHAMPION_SWING.cuts*CHAMPION_SWING.interval;
  if (!(age>=0 && age<duration)) return null;
  const envelope=THREE.MathUtils.smoothstep(Math.min(age,duration-age),0,.085);
  return {angle:2*Math.PI*age/duration,radius:(.43+.09*Math.sin(age*Math.PI/CHAMPION_SWING.interval)**2)*envelope,opacity:.42*envelope};
}

// Mirror the current sword and body pose, including the live skinned rig.
// Geometry, bones and animation stay owned by the original knight.
export function updateMirror(shell,orbit) {
  const model=shell.visualInstance?.root;
  let twin=shell.flurryTwin;
  if (twin && (!orbit || twin.model!==model)) {
    twin.root.removeFromParent();
    twin.material.dispose();
    shell.flurryTwin=null;
    twin=null;
  }
  if (!orbit || !model) return;
  if (!twin) {
    const root=new THREE.Group(), parts=[];
    const material=new THREE.MeshBasicMaterial({color:0xd7b9ff,transparent:true,depthWrite:false});
    model.traverseVisible(source=>{
      if (!source.isMesh || source.isInstancedMesh || source.material?.transparent || !source.layers.mask) return;
      const copy=source.clone(false);
      copy.material=material;
      copy.castShadow=false;
      copy.frustumCulled=false;
      copy.matrixAutoUpdate=false;
      if (copy.isSkinnedMesh) {
        copy.onBeforeRender=()=>copy.bindMatrixInverse.copy(source.bindMatrixInverse);
      }
      root.add(copy);
      parts.push({source,copy});
    });
    root.rotation.y=Math.PI;
    shell.root.add(root);
    twin=shell.flurryTwin={root,parts,model,material,inverse:new THREE.Matrix4()};
  }
  twin.root.position.z=2*orbit.radius;
  twin.material.opacity=orbit.opacity;
  model.updateWorldMatrix(true,true);
  twin.inverse.copy(shell.root.matrixWorld).invert();
  for (const {source,copy} of twin.parts) {
    copy.visible=source.visible;
    copy.matrix.multiplyMatrices(twin.inverse,source.matrixWorld);
    copy.matrixWorldNeedsUpdate=true;
  }
}
