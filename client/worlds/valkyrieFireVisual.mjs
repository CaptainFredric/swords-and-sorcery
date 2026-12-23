import * as THREE from 'three';
import {everywhere} from '../game/viewLayers.mjs';

const COUNT=72, FEATHERS=9, SOOT=26, TAU=Math.PI*2;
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
// The ring over his helmet. In Denial it is whole: a band of light with a glow about it and long slow rays, brightest
// when it is all that keeps him up. In Disgrace it is the same ring, snapped: two arcs of cooling iron that hang askew
// and gutter. A flat plate, with the band, the glow and the rays all drawn on it, and a thin solid hoop through its
// middle, so it is still a ring seen edge on.
const RING={radius:.27,plate:.62,tube:.016,over:.09};
function ringMaterial(plate){
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0},level:{value:1},broken:{value:0}},
    vertexShader:`
      varying vec3 vAt;
      void main(){vAt=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 vAt;
      uniform float time,level,broken;
      const vec3 GOLD=vec3(1.,.74,.3),PALE=vec3(1.,.95,.78),IRON=vec3(.95,.2,.05);
      void main(){
        float r=length(vAt.xy),a=atan(vAt.y,vAt.x);
        // (snapped in two places, the ends ragged)
        float rag=.05*sin(a*41.)+.03*sin(a*97.);
        float whole=1.-broken*(1.-smoothstep(.28,.4,abs(a-.7)+rag)+1.-smoothstep(.12,.22,abs(a+2.1)+rag));
        whole=clamp(whole,0.,1.);
        float gutter=mix(1.,.55+.45*sin(time*9.+a*3.)*sin(time*5.3-a*2.),broken);
        ${plate?`
        float off=r-${RING.radius.toFixed(3)};
        float glow=exp(-off*off*240.)*.7+exp(-abs(off)*12.)*.24;
        float ray=pow(.5+.5*sin(a*12.+time*.35),6.)*.6+pow(.5+.5*sin(a*7.-time*.22),9.)*.7;
        glow+=(1.-broken)*ray*smoothstep(0.,.05,off)*exp(-off*11.)*.42;
        glow*=smoothstep(${RING.plate.toFixed(3)},${(RING.plate*.7).toFixed(3)},r);
        vec3 c=mix(mix(GOLD,PALE,exp(-off*off*900.)*.6),IRON,broken);
        gl_FragColor=vec4(c,glow*whole*gutter*level);
        `:`
        float run=.8+.2*sin(a*2.-time*1.7);
        vec3 c=mix(mix(GOLD,PALE,.35)*vec3(1.,.93,.72),mix(IRON,vec3(1.,.55,.2),.5+.5*sin(a*5.+time*2.)),broken);
        gl_FragColor=vec4(c,mix(run,gutter*.8,broken)*step(.5,whole)*level);
        `}
      }
    `
  });
}
let ringShapes=null;
function ring(){
  ringShapes??={plate:new THREE.RingGeometry(.02,RING.plate,64,1),hoop:new THREE.TorusGeometry(RING.radius,RING.tube,8,64)};
  const group=new THREE.Group(),plate=new THREE.Mesh(ringShapes.plate,ringMaterial(true)),hoop=new THREE.Mesh(ringShapes.hoop,ringMaterial(false));
  plate.renderOrder=hoop.renderOrder=8;group.add(plate,hoop);group.userData.materials=[plate.material,hoop.material];
  return group;
}
// down from the ring, turning over as it falls: a feather of light
function feathers(){
  const mesh=particles(FEATHERS,0xffe6a8);
  mesh.material.fragmentShader=`
    varying float vWeight;
    uniform vec3 tint;
    uniform float opacity;
    void main(){
      float turn=fract(vWeight*7.31)*6.283;
      vec2 d=gl_PointCoord-.5;d=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*d;
      float vane=1.-smoothstep(.5,1.,length(vec2(d.x*(5.5+4.*d.y),d.y*2.1)));
      gl_FragColor=vec4(tint,vane*min(1.,vWeight)*opacity);
    }
  `;
  mesh.material.vertexShader=mesh.material.vertexShader.replace('95.0','150.0').replace('15.0','26.0');
  return mesh;
}
function soot(){
  const mesh=particles(SOOT,0x1a1210);
  mesh.material.blending=THREE.NormalBlending;mesh.renderOrder=6;
  mesh.material.vertexShader=mesh.material.vertexShader.replace('95.0','330.0').replace('15.0','60.0');
  return mesh;
}
const _up=new THREE.Vector3(),_head=new THREE.Vector3(),_turn=new THREE.Quaternion(),UP=new THREE.Vector3(0,1,0),FLAT=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
/** Where a knight's ring floats, from his own head as it is posed now: { at (over his crest), up }, or null. */
export function crownOf(head,at=new THREE.Vector3()){
  if(!head)return null;
  // (a bone's own length runs along its y)
  head.getWorldQuaternion(_turn);
  const up=_up.set(0,1,0).applyQuaternion(_turn);
  return {at:head.getWorldPosition(at).addScaledVector(up,.42),up};
}
// One root per knight (not per machine or zone), so overlapping fields never
// multiply the aura. The host supplies actual exposure, including walls/height.
export class ValkyrieKnightAuras{
  constructor(scene){this.root=everywhere(new THREE.Group());this.root.name='ValkyrieKnightAuras';scene.add(this.root);this.entries=new Map();}
  create(id){
    const group=new THREE.Group(),gold=particles(COUNT,0xffce77),
      ash=particles(COUNT,0xef5424),smoke=soot(),falling=feathers(),halo=ring();
    group.add(gold,ash,smoke,falling,halo);this.root.add(group);
    const e={group,gold,ash,smoke,falling,halo,level:0,broken:0,seen:null};this.entries.set(id,e);return e;
  }
  remove(id,e){
    e.group.removeFromParent();
    for(const mesh of [e.gold,e.ash,e.smoke,e.falling]){mesh.geometry.dispose();mesh.material.dispose();}
    for(const material of e.halo.userData.materials)material.dispose();
    this.entries.delete(id);
  }
  // headFor(id): the bone of his head, if he is drawn (the ring rides on it)
  update(now,players,positionFor,firstPersonId,headFor=null){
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
      e.gold.visible=allied;e.ash.visible=hostile;e.smoke.visible=hostile&&!local;
      const dt=e.seen===null?0:Math.max(0,Math.min(.1,now-e.seen));e.seen=now;
      // (whole while an ally's flames hold him up, faint until they have to; broken in an enemy's)
      const wanted=local?0:allied?(p.health<=1?1:.38):(p.prowess??0)>0?.8:.35;
      e.level+=(wanted-e.level)*(1-Math.exp(-dt*7));e.broken=allied?0:1;
      e.halo.visible=e.level>.01;e.falling.visible=allied&&!local&&e.level>.5;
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
      if(e.smoke.visible){
        e.smoke.material.uniforms.opacity.value=(p.prowess??0)>0?.3:.16;
        write(e.smoke,i=>{
          const phase=fract(now*(.28+.2*hash(i+31))+hash(i*7+3)),a=i*2.399963+phase*1.3,r=.2+phase*.4;
          return [Math.cos(a)*r,(.7+phase*1.7)*height,Math.sin(a)*r,Math.sin(phase*Math.PI)*(.4+.5*hash(i+11))];
        });
      }
      if(e.halo.visible){
        const crown=crownOf(headFor?.(p.id),_head);
        const at=crown?crown.at.sub(pos):_head.set(0,1.9*height,0),up=crown?crown.up:_up.copy(UP);
        // it floats upright of its own accord, only leaning with him; broken, it has slid down over one ear
        up.lerp(UP,.55).normalize();
        at.addScaledVector(up,RING.over*(e.broken?.55:1)+.018*Math.sin(now*1.7));
        e.halo.position.copy(at);
        e.halo.quaternion.setFromUnitVectors(UP,up).multiply(FLAT);
        if(e.broken){e.halo.rotateX(.42+.05*Math.sin(now*2.3));e.halo.rotateY(.3);e.halo.position.x+=.05;}
        e.halo.scale.setScalar(.7+.3*Math.min(1,e.level*1.4));
        for(const m of e.halo.userData.materials){m.uniforms.time.value=now;m.uniforms.level.value=e.level*(e.broken?.9:.93+.07*Math.sin(now*2.1));m.uniforms.broken.value=e.broken;}
        if(e.falling.visible){
          e.falling.material.uniforms.opacity.value=.85*(e.level-.5)*2;
          write(e.falling,i=>{
            const phase=fract(now*(.16+.07*hash(i+5))+hash(i*11+2)),a=i*2.399963+Math.sin(phase*9+i)*.5,r=.3+.28*phase+.1*Math.sin(phase*11+i*2);
            return [at.x+Math.cos(a)*r,at.y-phase*(at.y-.1),at.z+Math.sin(a)*r,Math.min(1,phase*7)*Math.min(1,(1-phase)*4)*(.75+.2*hash(i))];
          });
        }
      }
    }
    for(const [id,e] of this.entries)if(!seen.has(id))this.remove(id,e);
  }
  dispose(){for(const [id,e] of this.entries)this.remove(id,e);this.root.removeFromParent();}
}
