import * as THREE from 'three';
import { surfaceByVertex } from './plainParts.mjs';

// Each mesh retains the hit in its own space, so wheels can roll and the fist
// can complete its stroke while the mark stays on the struck surface.
export function ramHitMaterial(material, armored=false,{radius=armored?.16:.21,duration=.30,steelCoat=false}={}) {
 const uniforms={uRamHitFrom:{value:[new THREE.Vector3(),new THREE.Vector3()]},uRamHitAge:{value:[-1,-1]},uRamHitRadius:{value:radius}};
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  if(material.userData?.surfaceByVertex)surfaceByVertex(shader);
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRamSurface;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRamSurface=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRamSurface;\nuniform vec3 uRamHitFrom[2];\nuniform float uRamHitAge[2];\nuniform float uRamHitRadius;');
  if (steelCoat) {
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,0.22,0.8);`);
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   ${steelCoat?'float steelCoatRim=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.4); totalEmissiveRadiance+=vec3(0.58,0.68,0.80)*(steelCoatRim*0.75+0.05);':''}
   for(int i=0;i<2;i++) if(uRamHitAge[i]>=0.0 && uRamHitAge[i]<${duration.toFixed(3)}){
    float d=distance(vRamSurface,uRamHitFrom[i])/uRamHitRadius;
    float hitMask=1.0-smoothstep(0.20,1.0,d);
    float fade=1.0-smoothstep(0.025,${duration.toFixed(3)},uRamHitAge[i]);
    ${armored?'float edge=exp(-pow((d-uRamHitAge[i]*3.0)/0.12,2.0)); hitMask=hitMask*0.6+edge*0.4;':''}
    totalEmissiveRadiance+=${armored?'vec3(0.70,0.83,1.0)':'vec3(0.72,0.38,0.17)'}*hitMask*fade*${armored?'1.6':'1.1'};
   }`);
 };
 material.customProgramCacheKey=()=>`ram-surface-hit-2-${armored}-${duration}-${steelCoat?1:0}${material.userData?.surfaceByVertex?'-parts':''}`;
 return uniforms;
}
