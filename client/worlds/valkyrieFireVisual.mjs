import * as THREE from 'three';
import {everywhere} from '../game/viewLayers.mjs';

const COUNT=72, HALO=36, TAU=Math.PI*2;
const fract=x=>x-Math.floor(x);
const hash=x=>fract(Math.sin(x*127.1+311.7)*43758.5453);
function particleMaterial(){
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{tint:{value:new THREE.Color(0xffbb54)},opacity:{value:.35}},
    vertexShader:`
      attribute float weight;
      varying float vWeight;
      void main(){
        vWeight=weight;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(95.0*projectionMatrix[1][1]/max(1.0,-mv.z),1.5,15.0);
      }
    `,
    fragmentShader:`
      varying float vWeight;
      uniform vec3 tint;
      uniform float opacity;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float soft=pow(max(0.,1.-4.*dot(d,d)),2.);
        gl_FragColor=vec4(tint,soft*vWeight*opacity);
      }
    `
  });
}
function particles(count,color){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('weight',new THREE.BufferAttribute(new Float32Array(count),1).setUsage(THREE.DynamicDrawUsage));
  const material=particleMaterial();material.uniforms.tint.value.setHex(color);
  const mesh=new THREE.Points(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=7;
  return mesh;
}
function write(mesh,fn){
  const p=mesh.geometry.attributes.position,w=mesh.geometry.attributes.weight;
  for(let i=0;i<p.count;i++){const [x,y,z,a]=fn(i);p.setXYZ(i,x,y,z);w.setX(i,a);}
  p.needsUpdate=true;w.needsUpdate=true;
}
// One root per knight (not per machine or zone), so overlapping fields never
// multiply the aura. The host supplies actual exposure, including walls/height.
export class ValkyrieKnightAuras{
  constructor(scene){this.root=everywhere(new THREE.Group());this.root.name='ValkyrieKnightAuras';scene.add(this.root);this.entries=new Map();}
  create(id){
    const group=new THREE.Group(),gold=particles(COUNT,0xffce77),
      ash=particles(COUNT,0xef5424),halo=particles(HALO,0xffdf91);
    group.add(gold,ash,halo);this.root.add(group);
    const e={group,gold,ash,halo};this.entries.set(id,e);return e;
  }
  remove(id,e){
    e.group.removeFromParent();
    for(const mesh of [e.gold,e.ash,e.halo]){mesh.geometry.dispose();mesh.material.dispose();}
    this.entries.delete(id);
  }
  update(now,players,positionFor,firstPersonId){
    const seen=new Set();
    for(const p of players??[]){
      const f=p.valkyrieFlames;
      if(!p.alive||!f)continue;
      const allied=now<f.alliedUntil,hostile=now<f.hostileUntil;
      if(!allied&&!hostile)continue;
      const pos=positionFor(p.id)??p.position;
      if(!pos||![pos.x,pos.y,pos.z].every(Number.isFinite))continue;
      const e=this.entries.get(p.id)??this.create(p.id);
      seen.add(p.id);e.group.position.set(pos.x,pos.y,pos.z);
      const local=p.id===firstPersonId, height=p.crouched?.74:1;
      e.gold.visible=allied;e.ash.visible=hostile;
      e.halo.visible=allied&&p.health<=1&&!local;
      // Motes of gold climbing round him, each its own: never strung together.
      if(allied){
        e.gold.material.uniforms.opacity.value=local?.19:.40;
        write(e.gold,i=>{
          const own=hash(i+12),phase=fract(now*(.42+.35*own)+hash(i*3+5));
          const a=i*2.399963+now*.5+phase*.9;
          const r=.34+.2*hash(i+77)+.06*Math.sin(now*2+i);
          return [Math.cos(a)*r,(.13+phase*(local?.75:1.65))*height,Math.sin(a)*r,
            Math.sin(phase*Math.PI)*(.25+.6*own)];
        });
      }
      // Hostile: cinders thrown off him, lifting away and cooling to nothing (single sparks, not threads).
      // At zero Prowess leave a dim warning, not a fictitious full-strength drain.
      if(hostile){
        const charged=(p.prowess??0)>0;
        e.ash.material.uniforms.opacity.value=(charged?.44:.15)*(local?.5:1);
        write(e.ash,i=>{
          const own=hash(i+52),phase=fract(now*(.6+.5*own)+hash(i*3+9));
          const a=i*2.399963-now*.35+phase*.5;
          const r=.25+phase*(.35+.55*own);
          return [Math.cos(a)*r,(.35+phase*(local?.45:1.35))*height,Math.sin(a)*r,
            Math.sin(phase*Math.PI)*(.25+.75*own)];
        });
      }
      if(e.halo.visible){
        e.halo.material.uniforms.opacity.value=.68;
        write(e.halo,i=>{
          const a=i*TAU/HALO+now*.28,r=.36+.022*Math.sin(a*5+now*2);
          return [Math.cos(a)*r,2.08*height+.035*Math.sin(a*3+now),Math.sin(a)*r,.65+.35*Math.sin(a*4-now)**2];
        });
      }
    }
    for(const [id,e] of this.entries)if(!seen.has(id))this.remove(id,e);
  }
  dispose(){for(const [id,e] of this.entries)this.remove(id,e);this.root.removeFromParent();}
}
