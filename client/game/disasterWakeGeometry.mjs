// Full Gale + Frost's field is suspended, animated air, not crossed flat cards.
// All rendering is cosmetic: the authoritative 3D path and affliction radius
// are supplied by the simulation and are never expanded by these particles.
import * as THREE from 'three';
import {galeFrostWakeRadius,trailWall} from '../../shared/src/oneHitTrail.mjs';
import {LAID_OVER, NOISE, raw} from '../worlds/fireKit.mjs';
import {crystalGeometry, crystalMaterial, shyOfEye} from './elementKit.mjs';
import {TrailMatter} from './disasterMatter.mjs';
import {STRAND,STRANDS,strandAngle,strandPiece,wakePathFrames,wakeSamplePath,wakeTubeVertices} from './disasterWakeGeometryData.mjs';

const TAU=Math.PI*2;
const COLORS={gale:0xc4f7b0,frost:0xa8e5ff,fire:0xff853e,lightning:0xffe478,steel:0xcbd3da};
const KINDS={gale:0,frost:1,fire:2,lightning:3,steel:4};
const COUNT={gale:82,frost:58,fire:74,lightning:52,steel:56};
const SIZE={gale:.11,frost:.12,fire:.20,lightning:.15,steel:.11};
// (metres a second along the trail: every one of them the way the blow went)
const SPEED={gale:11,frost:5.2,fire:7,lightning:17,steel:9};
const SHELL={gale:.92,frost:.8,fire:.76,lightning:.66,steel:.7};
const OPACITY={gale:.62,frost:.5,fire:.95,lightning:.72,steel:.62};
const clamp01=x=>Math.max(0,Math.min(1,Number(x)||0));
const fract=x=>x-Math.floor(x);
const random=(a,b)=>fract(Math.sin((a+1)*127.1+(b+1)*311.7)*43758.5453);

export function wakeTubeGeometry(points,radius,sides=10){
  const {coords,uvs,faces}=wakeTubeVertices(points,radius,sides);
  const geometry=new THREE.BufferGeometry();
  if(coords.length){
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    // (which way is out, from the middle of each ring: the shader softens the outline by it)
    const out=new Float32Array(coords.length),ring=sides+1;
    for(let i=0;i<coords.length/3;i+=ring){
      const middle=[0,1,2].map(k=>{let sum=0;for(let j=0;j<sides;j++)sum+=coords[(i+j)*3+k];return sum/sides;});
      for(let j=0;j<ring;j++)for(let k=0;k<3;k++)out[(i+j)*3+k]=(coords[(i+j)*3+k]-middle[k])/radius;
    }
    geometry.setAttribute('normal',new THREE.BufferAttribute(out,3));
    geometry.setIndex(faces);
    geometry.computeBoundingSphere();
  }
  return geometry;
}
function shellMaterial(element,slot,n){
  // The element's own strand of the tube: long torn streaks running the way the blow went, thickest where the tube turns
  // away from the eye, and nothing of it in its neighbours' share of the way round.
  return new THREE.ShaderMaterial({ ...LAID_OVER,
    uniforms:{uTime:{value:0},uStrength:{value:1},uLong:{value:1},
      uColor:{value:raw(COLORS[element])},uDeep:{value:raw({gale:0x7fd06f,frost:0x4fa9e6,fire:0xc42a06,lightning:0xffa928,steel:0x6f7f90}[element])},
      uLight:{value:raw({gale:0xf4ffee,frost:0xeefaff,fire:0xffe28a,lightning:0xfffbe0,steel:0xffffff}[element])},
      uOpacity:{value:OPACITY[element]},uSlot:{value:slot/n},uShare:{value:1/n},
      uRun:{value:SPEED[element]}},
    vertexShader:'varying vec2 vWake; varying vec3 vEye,vOut; void main(){vWake=uv;vOut=normalMatrix*normal;vec4 v=modelViewMatrix*vec4(position,1.0);vEye=v.xyz;gl_Position=projectionMatrix*v;}',
    fragmentShader:`
      uniform float uTime,uStrength,uOpacity,uLong,uSlot,uShare,uRun; uniform vec3 uColor,uDeep,uLight; varying vec2 vWake; varying vec3 vEye,vOut;
      ${NOISE}
      void main(){
        float d=vWake.x*uLong, on=d-uTime*uRun, turn=vWake.y*${TAU.toFixed(5)}, rim=1.-abs(dot(normalize(vOut),normalize(vEye)));
        vec2 round_=vec2(cos(turn),sin(turn));
        float torn=fbm(round_*2.1+vec2(on*.55,uSlot*7.)), off=abs(fract(vWake.y-uSlot-(d-uTime*${STRAND.run.toFixed(2)})/${STRAND.pitch.toFixed(2)}+.5)-.5);
        float strand=uShare>.99?1.:1.-smoothstep(uShare*.3,uShare*.68,off+(torn-.5)*uShare*.5);
        float streak=smoothstep(.42,.86,vn(vec2(round_.x*6.5+on*.3,round_.y*6.5-on*.18+uSlot*5.)));
        float ends=smoothstep(0.,.9,d)*(1.-smoothstep(uLong-.7,uLong,d))*(1.-smoothstep(.42,.78,rim));
        float a=uOpacity*uStrength*ends*strand*(streak*.85+torn*torn*1.1)*smoothstep(.4,1.6,length(vEye));
        if(a<.005) discard;
        vec3 c=mix(uDeep,uColor,smoothstep(.2,.55,torn)); c=mix(c,uLight,clamp(streak*torn*1.5-.12,0.,1.));
        gl_FragColor=vec4(c*a,a*.8);
      }`,
  });
}
function moteMaterial(element){
  return new THREE.ShaderMaterial({
    uniforms:{uColor:{value:new THREE.Color(COLORS[element])},uTime:{value:0},
      uStrength:{value:1},uSize:{value:SIZE[element]},uKind:{value:KINDS[element]}},
    vertexShader:[
      'attribute float aIntensity;',
      'uniform float uSize,uTime; varying float vIntensity;',
      'void main(){ vIntensity=aIntensity;',
      'vec4 view=modelViewMatrix*vec4(position,1.0);',
      'gl_PointSize=clamp(uSize*450.0/max(1.0,-view.z),1.2,18.0);',
      'gl_Position=projectionMatrix*view; }'
    ].join('\n'),
    fragmentShader:[
      'uniform vec3 uColor; uniform float uStrength,uKind; varying float vIntensity;',
      'void main(){vec2 p=gl_PointCoord*2.0-1.0;float radius=length(p);',
      'float core=1.0-smoothstep(0.20,0.95,radius);',
      // Frost crosses, Fire tongues, Steel angular chips, Lightning pinpricks.
      'if(uKind>3.5)core=1.0-smoothstep(0.36,0.70,max(abs(p.x)*1.3,abs(p.y)*.78));',
      'else if(uKind>2.5)core=1.0-smoothstep(0.08,0.72,radius);',
      'else if(uKind>1.5)core=1.0-smoothstep(0.18,0.94,length(vec2(p.x*1.5,p.y*.83)));',
      'else if(uKind>.5)core=max(core*.65,(1.0-smoothstep(0.06,0.20,abs(p.x)))*',
      '(1.0-smoothstep(.4,1.0,abs(p.y)))*.46);',
      'vec3 tint=uKind>1.5&&uKind<2.5?mix(uColor,vec3(1.0,.92,.64),',
      'max(0.0,1.0-radius)*.36):uColor;',
      'gl_FragColor=vec4(tint,core*vIntensity*uStrength*.84);}'
    ].join('\n'),
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  });
}
function makeMotes(element){
  const count=COUNT[element],position=new Float32Array(count*3),intensity=new Float32Array(count);
  for(let i=0;i<count;i++)intensity[i]=i%11===0?.20:.55+random(i,12+KINDS[element])*.35;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(position,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aIntensity',new THREE.BufferAttribute(intensity,1));
  geometry.setDrawRange(0,0);
  const motes=new THREE.Points(geometry,moteMaterial(element));
  motes.name=element+' suspended motes';
  motes.frustumCulled=false;
  return motes;
}
function makeArcs(){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(
    new Float32Array(7*3*2*3),3).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0,0);
  const arcs=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
    color:0xffefb4,transparent:true,opacity:.8,
    depthWrite:false,blending:THREE.AdditiveBlending}));
  arcs.name='intermittent Lightning wake crackles';
  arcs.frustumCulled=false;
  return arcs;
}
// Splinters of ice carried along in it, points foremost, that shrink as the trail does.
const HUNG=40,hung=new THREE.Object3D(),ahead=new THREE.Vector3(),TIP=new THREE.Vector3(0,1,0);
function makeIce(){
  const ice=new THREE.InstancedMesh(crystalGeometry().clone(),shyOfEye(crystalMaterial()),HUNG);
  ice.name='ice carried in the trail';ice.frustumCulled=false;
  ice.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return ice;
}
// (set hard by Steel, they are thick blocks that crowd their share of it)
function stepIce(ice,path,radius,time,weight,wall,slot,n){
  let put_=0;
  for(let i=0;i<HUNG;i++){
    const piece=strandPiece(i,HUNG,SPEED.frost*.8,path.length,time,random(i,71)*.8);if(!piece)continue;
    const frame=wakeSamplePath(path,piece.d/path.length);if(!frame)continue;
    const long=(wall?.42+.42*random(i,72):.2+.38*random(i,72)**2)*Math.min(1,weight*1.6)*piece.grown,wide=wall?.6:.36;
    const at=[0,0,0];put(at,0,frame,strandAngle(slot,n,piece.d,time)+(random(i,73)-.5)*TAU/n*.9,radius*(.3+.6*random(i,74)));
    hung.position.set(at[0],at[1],at[2]);
    ahead.set(frame.tangent.x+(random(i,75)-.5)*.5,frame.tangent.y+(random(i,76)-.5)*.5,frame.tangent.z+(random(i,77)-.5)*.5).normalize();
    hung.quaternion.setFromUnitVectors(TIP,ahead);hung.rotateY(random(i,78)*TAU+time*1.4);
    hung.scale.set(Math.max(1e-4,long*wide),Math.max(1e-4,long),Math.max(1e-4,long*wide));hung.updateMatrix();
    ice.setMatrixAt(put_++,hung.matrix);
  }
  ice.count=put_;ice.instanceMatrix.needsUpdate=true;ice.visible=weight>.005&&put_>0;
}
export function makeWakeVisual(tiers={}){
  const root=new THREE.Group();
  root.name='suspended elemental trail (Full Gale wave, or Full Lightning step)';
  const elements=STRANDS.filter(e=>(tiers[e]??0)>=1),n=elements.length;
  const layers=[];
  for(const [slot,element] of elements.entries()){
    const mesh=new THREE.Mesh(new THREE.BufferGeometry(),shellMaterial(element,slot,n));
    mesh.name=element+' curved wake core';
    mesh.frustumCulled=false;
    const motes=makeMotes(element),arcs=element==='lightning'?makeArcs():null;
    root.add(mesh,motes);
    if(arcs)root.add(arcs);
    layers.push({element,mesh,motes,arcs,slot});
  }
  root.userData.ice=(tiers.frost??0)>=1?makeIce():null;
  if(root.userData.ice)root.add(root.userData.ice);
  root.userData.matter=new TrailMatter(tiers,elements);
  root.add(root.userData.matter.group);
  root.userData.wakeLayers=layers;
  root.userData.strands=n;root.userData.iceSlot=elements.indexOf('frost');
  root.userData.wakeTrack=[];
  root.userData.wakeRadius=NaN;
  root.userData.wakePath=null;
  root.userData.steel=(tiers.steel??0)>=1;
  root.userData.wall=Boolean(trailWall(tiers));
  return root;
}
const samePath=(a,b)=>a.length===b.length&&a.every((p,i)=>
  Math.abs(p.x-b[i].x)<.015&&Math.abs(p.y-b[i].y)<.015&&Math.abs(p.z-b[i].z)<.015);
function put(array,index,frame,angle,radius){
  const cos=Math.cos(angle),sin=Math.sin(angle);
  array[index]=frame.point.x+radius*(frame.side.x*cos+frame.above.x*sin);
  array[index+1]=frame.point.y+radius*(frame.side.y*cos+frame.above.y*sin);
  array[index+2]=frame.point.z+radius*(frame.side.z*cos+frame.above.z*sin);
}
function stepMotes(layer,path,radius,time,weight,n){
  const {element,motes,slot}=layer,count=COUNT[element],kind=KINDS[element];
  const attribute=motes.geometry.getAttribute('position'),positions=attribute.array;
  for(let i=0;i<count;i++){
    const piece=strandPiece(i,count,SPEED[element]*(.8+.4*random(i,kind+9)),path.length,time,random(i,kind+2));
    const frame=piece?wakeSamplePath(path,piece.d/path.length):null;
    if(!frame){positions[i*3]=positions[i*3+2]=0;positions[i*3+1]=-1e4;continue;}
    const outward=i%11===0;
    put(positions,i*3,frame,strandAngle(slot,n,piece.d,time)+(random(i,kind+24)-.5)*TAU/n*(outward?1.5:1),
      radius*(outward?1.06:.3+.66*Math.sqrt(random(i,kind+51))));
  }
  attribute.needsUpdate=true;
  motes.geometry.setDrawRange(0,count);
  motes.material.uniforms.uTime.value=time;
  motes.material.uniforms.uStrength.value=weight;
  motes.visible=weight>.005;
}
function stepArcs(layer,path,radius,time,weight){
  const arcs=layer.arcs;
  if(!arcs)return;
  const attribute=arcs.geometry.getAttribute('position'),array=attribute.array;
  const tick=Math.floor(time*13),scale=radius*.46;
  let count=0;
  for(let i=0;i<7;i++){
    if((tick+i*3)%5===0)continue; // flashes, not a static yellow cage
    const start=random(i,tick+22)*.88,angle=random(i,tick+29)*TAU;
    let previous=null;
    for(let j=0;j<=3;j++){
      const frame=wakeSamplePath(path,Math.min(1,start+j*.025));
      if(!frame)continue;
      const next=new Float32Array(3);
      put(next,0,frame,angle+j*.67,scale*(.45+.45*random(i*4+j,tick+33)));
      if(previous){
        array.set(previous,count*3);array.set(next,(count+1)*3);
        count+=2;
      }
      previous=next;
    }
  }
  attribute.needsUpdate=true;
  arcs.geometry.setDrawRange(0,count);
  arcs.material.opacity=weight*.78;
  arcs.visible=weight>.005&&count>0;
}
export function updateWakeVisual(root,field,strength,time=0){
  if(!root?.userData?.wakeLayers)return;
  const points=Array.isArray(field?.trailPoints)?field.trailPoints:[];
  const radius=Math.max(0,field?.radius??galeFrostWakeRadius(field?.tiers));
  const weight=clamp01(strength),valid=points.length>=2&&radius>0;
  if(valid&&(!samePath(points,root.userData.wakeTrack)||
      Math.abs(radius-root.userData.wakeRadius)>.01)){
    root.userData.wakeTrack=points.map(p=>({x:p.x,y:p.y,z:p.z}));
    root.userData.wakeRadius=radius;
    root.userData.wakePath=wakePathFrames(points);
    for(const layer of root.userData.wakeLayers){
      const geometry=wakeTubeGeometry(points,radius*SHELL[layer.element],10);
      layer.mesh.geometry.dispose();
      layer.mesh.geometry=geometry;
    }
  }
  const path=root.userData.wakePath;
  const ice=root.userData.ice,matter=root.userData.matter;
  if(valid&&path?.frames.length>1)matter.update(path,points,radius,time,weight);
  else matter.group.visible=false;
  if(ice&&valid&&path?.frames.length>1)stepIce(ice,path,radius,time,weight,root.userData.wall,root.userData.iceSlot,root.userData.strands);
  else if(ice)ice.visible=false;
  for(const layer of root.userData.wakeLayers){
    const {mesh}=layer;
    mesh.material.uniforms.uTime.value=time;
    mesh.material.uniforms.uLong.value=Math.max(.1,path?.length??0);
    mesh.material.uniforms.uStrength.value=weight;
    mesh.visible=!!(valid&&path?.frames.length>1&&weight>.005);
    if(!mesh.visible){
      layer.motes.visible=false;
      if(layer.arcs)layer.arcs.visible=false;
      continue;
    }
    stepMotes(layer,path,radius,time,weight,root.userData.strands);
    if(layer.arcs)stepArcs(layer,path,radius,time,weight);
  }
}
export function disposeWakeVisual(root){
  if(!root)return;
  root.traverse(object=>{
    object.geometry?.dispose?.();
    if(Array.isArray(object.material))object.material.forEach(m=>m.dispose());
    else object.material?.dispose?.();
  });
  root.removeFromParent();
}
