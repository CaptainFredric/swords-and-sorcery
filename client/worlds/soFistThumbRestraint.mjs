import * as THREE from 'three';

// Preserve Argon's authentic index-finger flick and all its contact timing.
// The v26 thumb's extreme reverse extension reads as a dislocated thumb,
// not as a bracing hand. Keep the curled preparation as the thumb's anchor;
// allow a little lowering/compliance while the index snaps.
const THUMB_NAMES=['Thumb_1','Thumb_2','Thumb_3'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const easing=t=>t*t*(3-2*t);
export function createFlickThumbRestraint(root,clips){
 const clip=clips.find(v=>v.name==='23_Finger_Flick_Single_Target_Strike');
 if(!clip||!root)return [];
 return THUMB_NAMES.flatMap((name,index)=>{
  const node=root.getObjectByName(name);
  const track=clip.tracks.find(v=>v.name===name+'.quaternion');
  if(!node||!track)return [];
  const prepared=new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(.40));
  return [{name,node,index,prepared,rest:node.quaternion.clone()}];
 });
}
export function restrainFlickThumb(parts,age){
 if(!parts?.length||!Number.isFinite(age)||age<.4||age>=4)return;
 const settle=easing(clamp((age-3.25)/.6,0,1));
 const begin=easing(clamp((age-.4)/.19,0,1));
 for(const part of parts){
  const target=part.prepared.clone().slerp(part.rest,settle);
  // A small downward bend instead of the authored violent thumb hyperextension.
  const lower=(.12-part.index*.035)*(1-settle)*begin;
  target.multiply(new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1,0,0),-lower));
  const deviation=target.angleTo(part.node.quaternion);
  // Retain animation response while bounding the thumb to a believable
  // articulated arc; the index's three joints are NEVER constrained.
  const tolerance=.17+part.index*.035;
  const keep=deviation>1e-5?Math.min(.16,tolerance/deviation):0;
  const moderated=target.slerp(part.node.quaternion,keep);
  part.node.quaternion.slerp(moderated,begin);
 }
}

// HELLping's clips open the thumb into a pose of its own: stood on end beside the palm, crossing the index knuckle, while
// the four fingers reach out ahead. So it is posed here instead, as the other half of the grip: shut across the knuckles
// when the fist is shut, reaching out and under the captive as the fingers reach over him, and in between as they are.
// How open the hand is, is read off the index and middle knuckles of whatever clip is playing, so the five move together.
// The way each joint of the open thumb points, in the fist's own space (+z the way it punches, -x the thumb's side):
const OPEN_THUMB=Object.freeze([[-.42,-.40,.82],[-.05,-.12,.99],[.30,.30,.90]]);
const OPEN_KNUCKLE=.95;                                          // radians: a knuckle fully open, from the shut fist
export function createHellpingThumbRestraint(root){
 if(!root)return [];
 const hand=root.getObjectByName('Armored_Fist');
 const nodes=THUMB_NAMES.map(name=>root.getObjectByName(name));
 const knuckles=['Index_1','Middle_1'].flatMap(name=>{
  const node=root.getObjectByName(name);return node?[{node,rest:node.quaternion.clone()}]:[];
 });
 if(!hand||nodes.some(node=>!node)||!knuckles.length)return [];
 hand.updateWorldMatrix(true,true);
 const inverse=hand.matrixWorld.clone().invert();
 const at=node=>node.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse);
 const rest=nodes.map(node=>node.quaternion.clone());
 // (the last joint has no joint beyond it: it points as the one before it does when shut)
 const along=nodes.map((node,i)=>(i<2?at(nodes[i+1]).sub(at(node)):at(node).sub(at(nodes[i-1]))).normalize());
 const handTurn=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(inverse));
 const parents=nodes.map(node=>handTurn.clone().multiply(node.parent.getWorldQuaternion(new THREE.Quaternion())));
 let carried=new THREE.Quaternion();
 const parts=nodes.map((node,index)=>{
  // turned in the hand's space on top of what the joints before it have turned, then put into this joint's own
  const whole=new THREE.Quaternion().setFromUnitVectors(along[index],new THREE.Vector3(...OPEN_THUMB[index]).normalize());
  const own=carried.clone().invert().multiply(whole);
  carried=whole;
  const parent=parents[index],open=parent.clone().invert().multiply(own).multiply(parent).multiply(rest[index]);
  return {node,name:THUMB_NAMES[index],index,rest:rest[index],open,knuckles};
 });
 return parts;
}
/** How open the hand is, 0 (shut) to 1 (reaching). */
export function hellpingOpenness(parts){
 const knuckles=parts?.[0]?.knuckles;
 if(!knuckles)return 0;
 const mean=knuckles.reduce((sum,{node,rest})=>sum+rest.angleTo(node.quaternion),0)/knuckles.length;
 return easing(clamp(mean/OPEN_KNUCKLE,0,1));
}
export function restrainHellpingThumb(parts){
 if(!parts?.length)return;
 const open=hellpingOpenness(parts);
 for(const part of parts)part.node.quaternion.copy(part.rest).slerp(part.open,open);
}
