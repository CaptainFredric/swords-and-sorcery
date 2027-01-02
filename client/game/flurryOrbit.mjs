import * as THREE from 'three';
import { CHAMPION_SWING } from '../../shared/src/champion.mjs';

// One revolution at the server's three-cut cadence. The centre stays
// on the player's real position even when the player is running.
export function spellOrbit(age) {
  const duration=CHAMPION_SWING.cuts*CHAMPION_SWING.interval;
  if (!(age>=0 && age<duration)) return null;
  const envelope=THREE.MathUtils.smoothstep(Math.min(age,duration-age),0,.085);
  return {angle:2*Math.PI*age/duration,radius:(.43+.09*Math.sin(age*Math.PI/CHAMPION_SWING.interval)**2)*envelope,opacity:.42*envelope};
}

// Each pair covers a diameter. Exchange sides on the last cut so the
// knight reverses direction and can bring his point straight back to centre.
const marks = [Math.PI/4, 11*Math.PI/12, 7*Math.PI/12];
export function flurryOrbit(age) {
  const beat=age/CHAMPION_SWING.interval;
  if (!(age>=0 && age<CHAMPION_SWING.cuts*CHAMPION_SWING.interval)) return null;
  const index=Math.floor(beat), u=beat-index;
  const land=THREE.MathUtils.smoothstep(u,0,.27);
  const home=THREE.MathUtils.smoothstep(beat,2.71,3);
  const angle=THREE.MathUtils.lerp(marks[index-1]??0,marks[index],land)*(1-home);
  const reach=THREE.MathUtils.smoothstep(beat,0,.27)*(1-home);
  // Draw in during the transfer. Keep the feet still while the arms cut.
  const travel=index===0 ? 0 : Math.sin(Math.PI*land)**2;
  return {angle,radius:reach*(.79-.48*travel),opacity:.48*reach*(1-.6*travel)};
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
