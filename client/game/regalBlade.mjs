import * as THREE from 'three';
import {REGALIA as R, bladeFrame, clamp01} from '../../shared/src/regalia.mjs';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const ease=x=>THREE.MathUtils.smoothstep(x,0,1);
const mix=THREE.MathUtils.lerp;
function mesh(parent,shape,color,alpha=1) {
  const m=new THREE.Mesh(shape,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,
    transparent:alpha<1,opacity:alpha,depthWrite:alpha===1}));
  parent.add(m);
  return m;
}

// Persistent buffers for the two edges of the attack corridor.
const SEGMENTS = 48;
function filament(parent, color) {
  const geometry = new THREE.BufferGeometry(), indices = [];
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6*(SEGMENTS+1)),3)
    .setUsage(THREE.DynamicDrawUsage));
  for(let i=0;i<SEGMENTS*2;i+=2) indices.push(i,i+1,i+2, i+1,i+3,i+2);
  geometry.setIndex(indices);
  const strand=mesh(parent,geometry,color,.8);
  strand.frustumCulled=false;
  strand.renderOrder=4;
  return strand;
}

// One closed, faceted section along the blade. Duplicate crease vertices so
// the edge, bevel and recessed fuller keep distinct normals in grazing light.
function crystal() {
  const positions=[], colors=[];
  const stations=[[0,.12],[.041,.61],[.067,.94],[.105,.84],[.71,.8],[.86,.69],[1,0]];
  const profile=[[-1,0],[-.945,.035],[-.75,.16],[-.15,.24],[-.11,.19],
    [0,.21],[.11,.19],[.15,.24],[.75,.16],[.945,.035],[1,0]];
  const palette=[0xffe4a2,0xe7c4ff,0x5322a0,0xffca58,0x492090,
    0x6935cd,0xffda86,0xba85ff,0xf2dcff,0xffefb1].map(c=>new THREE.Color(c));
  for(const side of [-1,1]) for(let j=1;j<stations.length;j++) {
    for(let k=0;k<profile.length-1;k++){
      for(const [s,p] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]){
        const [z,width]=stations[j-1+s], [x,y]=profile[k+p];
        positions.push(R.width*x*width,side*y*width*2.35,-z);
        const color=palette[k], light=.75+.42*z;
        colors.push(color.r*light,color.g*light,color.b*light);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
    roughness:.28,metalness:.18,emissive:0x381061,transparent:true,depthWrite:true});
  material.forceSinglePass=true;
  return new THREE.Mesh(geo,material);
}

// A single spectral book guard opens from the spine of the real guard.
function bookGuard() {
  const guard=new THREE.Group();
  const leaf=(outline,depth,color)=>{
    const shape=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(x,y)));
    const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelSize:.045,
      bevelThickness:.045,bevelSegments:1}).translate(0,0,-depth/2).rotateX(-Math.PI/2);
    guard.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      color,metalness:.31,roughness:.28,emissive:color,emissiveIntensity:.19
    })));
  };
  for(const side of [-1,1]){
    const points=a=>a.map(([x,y])=>[x*side,y]);
    leaf(points([[0,0],[.72,.16],[1.92,.23],[2.14,.94],[1.08,.68],[0,.48]]),.31,0xf6ba50);
    leaf(points([[.11,.12],[.7,.27],[1.83,.35],[1.96,.78],[1.03,.56],[.11,.39]]),.36,0x5422a5);
    leaf(points([[.16,.46],[1.05,.64],[1.98,.91],[1.75,1.02],[.96,.81]]),.21,0xffebbd);
  }
  const jewel=mesh(guard,new THREE.OctahedronGeometry(.39),0xffd868);
  jewel.position.z=-.32;
  jewel.scale.set(.83,1.11,1.35);
  // Carry the gold down through the hand so the projected guard never floats.
  const grip=mesh(guard,new THREE.CylinderGeometry(.095,.074,.63,8),0xb98239);
  grip.rotation.x=Math.PI/2;
  grip.position.z=.19;
  const pommel=mesh(guard,new THREE.OctahedronGeometry(.135),0xffdb82);
  pommel.position.z=.51;
  guard.position.z=-.17;
  return guard;
}

// The tip leaves the hand, reaches the current limit at contact, then
// holds there as the shaft fades. Successive strikes share a fixed width.
export function pointAt(index,age) {
  const limit=bladeFrame({yaw:0,pitch:0},R.strikes[index]).length;
  return limit*ease(age/.5);
}

function project(model,t,length,form,lock,shrink) {
  const {blade,threads,wake}=model;
  const phase=(t-R.project)/R.interval;
  blade.material.opacity=lock*(1-ease((shrink-.78)/.22));
  // Narrow paired guide lines show the actual reach while leaving targets clear.
  threads.visible=form>0 && lock<1;
  if(threads.visible)threads.children.forEach((m,i)=>{
    const side=i?1:-1, pos=m.geometry.attributes.position;
    for(let j=0;j<=SEGMENTS;j++){
      const u=j/SEGMENTS;
      const x=side*R.width*form*Math.min(1,u*6)*(1-.26*u)*(1-lock);
      const y=-.68*(1-lock)+.09*Math.sin(u*Math.PI);
      const w=.018+.025*Math.pow(Math.max(0,Math.cos(6.28*(u-phase*.5))),6);
      pos.setXYZ(j*2,x-w,y,-u*length);
      pos.setXYZ(j*2+1,x+w,y,-u*length);
    }
    pos.needsUpdate=true;
    m.material.opacity=.74*(1-lock);
  });
  wake.visible=t>=R.project && lock<1;
  for(const flash of model.flashes)flash.scale.setScalar(0);
  if(!wake.visible)return;
  const current=Math.floor(phase);
  wake.children.forEach((m,i)=>{
    const index=current-Math.floor(i/3), lane=i%3;
    const age=phase-index;
    m.visible=index>=0 && index<R.strikes.length && age>=0 && age<1.55;
    if(!m.visible)return;
    const reach=pointAt(index,age);
    const side=index%2===0?1:-1;
    const x=side*(lane===0?.64:lane===1?-1.37:1.31);
    const y=.62*Math.sin((index+.5)*2*Math.PI/3)+(lane-1)*.36;
    const end=Math.max(.001,reach);
    m.position.set(0,0,0);
    m.quaternion.setFromUnitVectors(model.axis.set(0,0,-1),
      model.tip.set(x*ease(age/.5),y*ease(age/.5),-end).normalize());
    const width=lane===0?.205:.095;
    m.scale.set(width,width,end);
    if(lane===0){
      const flash=model.flashes[i/3];
      flash.position.set(0,0,-end).applyQuaternion(m.quaternion);
      flash.scale.setScalar((.24+.024*end)*ease(age/.22)*(1-ease((age-.5)/.38)));
      flash.rotation.z=(index%2?-.3:.3)+age*.6;
    }
    m.material.opacity=(lane===0?1:.65)*(1-lock)*ease(age/.13)*(1-ease((age-.53)/1.02));
  });
}

function forge() {
  const root=new THREE.Group(),blade=crystal(),wake=new THREE.Group(),star=new THREE.Group();
  const threads=new THREE.Group();
  const guard=bookGuard();
  root.add(blade,wake,star,threads,guard);
  filament(threads,0xffdd8c);
  filament(threads,0xe8caff);
  // A short trail preserves the arc even when a frame skips the middle of the cut.
  const trail = new THREE.Group();
  root.add(trail);
  for(let i=0;i<5;i++) {
    const plane = mesh(trail,new THREE.ShapeGeometry(new THREE.Shape([
      new THREE.Vector2(0,.035),new THREE.Vector2(.5,.15),new THREE.Vector2(.33,.86),
      new THREE.Vector2(0,1),new THREE.Vector2(-.33,.86),new THREE.Vector2(-.5,.15)
    ])).rotateX(-Math.PI/2),
      i===0?0xedd5ff:0xac55ff,.14);
    plane.material.blending=THREE.AdditiveBlending;
  }
  for(let i=0;i<6;i++) {
    const point=new THREE.OctahedronGeometry(1).scale(1,1,.5).translate(0,0,-.5);
    const stroke=mesh(wake,point,[0xfff5bd,0xe5c6ff,0xb175ff][i%3],.85);
    stroke.renderOrder=5;
    stroke.material.forceSinglePass=true;
  }
  const flashes=[new THREE.Group(),new THREE.Group()];
  root.add(...flashes);
  for(const flash of flashes)for(const angle of [0,Math.PI/2]){
    const ray=mesh(flash,new THREE.OctahedronGeometry(1),0xfff1bd);
    ray.scale.set(.113,1,.11);
    ray.rotation.z=angle;
  }
  for(let i=0;i<4;i++){
    const ray=mesh(star,new THREE.OctahedronGeometry(1),i%2?0xffcb35:0xffffff);
    ray.scale.set(.065,i%2?.72:1.2,.065);ray.rotation.z=i*Math.PI/4;
  }
  return {root,blade,guard,flashes,wake,star,trail,threads,grip:v(),tip:v(),axis:v(),turn:new THREE.Quaternion()};
}

export function orbitFrame(t) {
  const turn=ease((t-.12)/.8), raised=ease((t-.14)/.18);
  return {angle:Math.PI*turn,raised,shrink:ease((t-.24)/.69),back:ease((t-.78)/.30)};
}

export function orbitEye(age,yaw,grip,ground) {
  const {angle}=orbitFrame(age);
  const distance=mix(5.7,3.6,ease(age/.6));
  const height=mix(grip.y+.48,ground+2.35,ease((age-.19)/.59));
  return v(grip.x-distance*Math.sin(yaw+angle),
    height+.64*Math.sin(angle),grip.z-distance*Math.cos(yaw+angle));
}

export class RegalBlade {
  live=new Map();
  spare=null;
  seen=new Set();
  // Hold the hand in the same place as the projected hilt. The shared
  // presentation follows confirmed damage, so its clock differs from combat.
  pose(now) {
    const a = this.shot;
    if (!a || now < a.at || now - a.at > .95) return null;
    const orbit = orbitFrame(now - a.at);
    return { playerId: a.playerId, yaw: a.yaw, kind: 'spell', pitch: a.pitch,
      since: R.lift + (R.cut - R.lift) * orbit.raised + (R.free - R.cut) * orbit.shrink };
  }
  update(runtime,now,clear) {
    const players=runtime.latestSnapshot?.players??[],me=runtime.localAuth?.id;
    const scene=runtime.scene, camera=runtime.camera;
    const shot=this.shot;
    const age=now-shot?.at;
    const actor=players.find(p=>p.id===shot?.playerId);
    if(shot && (age>=R.film || !actor?.alive || !actor.ultimateState?.champion ||
       !runtime.localAuth?.alive || runtime.inspectionFree || runtime.inspectionSplit || runtime.view.cameraMotion<.5))this.shot=null;
    if(!this.shot && shot?.figures)for(const fig of shot.figures)if(fig)fig.visible=false;
    const seen=this.seen;
    seen.clear();
    for(const p of players){
      const act=p.ultimateState?.champion?.act;
      const special=this.shot && p===actor;
      if(!special && (!p.alive || act?.kind!=='spell' || now>=act.until))continue;
      const a=special?shot:act, t=special?R.cut:now-a.at;
      seen.add(p.id);
      if(!this.live.has(p.id)){
        const model=this.spare ?? forge();
        this.spare=null;
        scene.add(model.root);this.live.set(p.id,model);
      }
      const model=this.live.get(p.id);
      const {root,blade,star,trail}=model;
      const f=bladeFrame(a,t), o=special?orbitFrame(age):null;
      const pitch=special?mix(a.pitch,f.end,o.raised):f.elevation;
      const base=p.id===me ? runtime.localState?.position??p.position : p.position;
      root.position.copy(base);
      root.position.x+=.37*Math.cos(a.yaw);root.position.z-=.37*Math.sin(a.yaw);
      root.position.y+=1.22;
      root.rotation.set(pitch,a.yaw,0,'YXZ');
      const form=special?1:ease((t-R.project)/.22);
      const shrink=special?o.shrink:ease((t-R.cut)/.29);
      const lock=special?1:ease((t-R.gather+.025)/(R.lift-R.gather-.015));
      const length=mix(f.length,1.5,shrink);
      const grip=runtime.remotePlayers.gripOf(p.id,model.grip);
      if(grip)root.position.copy(grip);
      // Read the actual posed sword. Keep the barrage aligned with the damage
      // corridor, then follow the hand through the lift and follow-through.
      const steel=runtime.remotePlayers.regalSwordOf?.(p.id);
      if(steel?.visible && (lock>0 || t<.31)){
        steel.updateWorldMatrix(true,false);
        model.grip.setFromMatrixPosition(steel.matrixWorld);
        model.tip.set(0,1.5,0).applyMatrix4(steel.matrixWorld);
        if(t<.31)root.position.copy(model.tip);
        else {
          root.position.lerp(model.grip,lock);
          model.axis.set(0,0,-1).applyQuaternion(root.quaternion);
          model.turn.setFromUnitVectors(model.axis,model.tip.sub(model.grip).normalize());
          root.quaternion.premultiply(model.turn);
        }
      }
      blade.visible=lock>0 && shrink<.997;
      const width=mix(.055,1,Math.pow(clamp01((length-1.5)/(R.far-1.5)),.62))*lock;
      model.guard.visible=blade.visible;
      model.guard.scale.setScalar(.69*width);
      // Turn the ridge into view as the weapon rises, pivoting on its long axis.
      blade.rotation.z=model.guard.rotation.z=-.26-.36*Math.sin(pitch);
      blade.position.z=-.23;
      blade.scale.set(width,width,Math.max(.001,length-.23));
      trail.visible=!special && t>=R.lift && t<R.cut+.095;
      if(trail.visible)trail.children.forEach((m,i)=>{
        const previous=bladeFrame(a,t-(i+1)*.019);
        m.rotation.x=previous.elevation-pitch;
        m.visible=m.rotation.x<-.01;
        m.scale.set(R.width*(1.5-i*.21),1,length*(.95-i*.04));
        m.material.opacity=(.105-i*.019)*(1-shrink);
      });
      star.visible=t<.31 || (t>=R.gather && t<R.lift);
      star.position.z=t<.31?(steel?.visible?0:-.54):-length;
      star.position.y=t<.31?(steel?.visible?0:.85):0;
      star.rotation.z=t*6;
      star.scale.setScalar(t<.31?.44*Math.sin(Math.PI*clamp01(t/.31)):2.1);
      project(model,t,length,form,lock,shrink);
      if(!special) {
        if(t>=R.project && t<R.gather && this.live.get(p.id).cast!==a.at) {
          this.live.get(p.id).cast=a.at;
          const echo=runtime.arcs.echo(runtime.remotePlayers.modelOf(p.id),base,a.yaw,a.at+R.project,.43);
          if(echo)this.live.get(p.id).projection=echo;
        }
        const ghost=this.live.get(p.id).projection;
        if(ghost?.parent)ghost.position.copy(base).addScaledVector(f.way,length*clamp01((t-R.project)/.38));
        continue;
      }
      // Keep the lens on the same side of the broad face until it clears
      // the edge. Blend into the live chase transform over the last arc.
      const world=(x,y,z)=>v(x,y,z).applyQuaternion(root.quaternion).add(root.position);
      if(!shot.figures)shot.figures=shot.targets.map(id=>{
        const model=runtime.remotePlayers.modelOf(id);
        const fig=runtime.arcs.echo(model,base,a.yaw,now-.045,.61);
        if(!fig)return null;
        fig.scale.multiplyScalar(.29);
        fig.children[0]?.material.color.set(0xffe8c1);
        return fig;
      });
      shot.figures.forEach((fig,i)=>{
        if(!fig?.parent)return;
        const flight=clamp01((age-.21)/.38);
        const step=Math.sin(age*42+i*2.3)*(1-flight);
        fig.position.copy(world((i-(shot.figures.length-1)/2)*.37,.22+.047*Math.abs(step)+flight*2,-3.2-i%2*.65-age*1.7));
        fig.rotation.set(pitch+.1*step,a.yaw+flight*4,flight*.8,'YXZ');
        if(fig.children.length)fig.children[0].material.opacity=1-flight;
      });
      // Orbit the caster's vertical axis. Orbiting the blade's local axis
      // once it is vertical sends the camera under the floor on the return.
      const eye=orbitEye(age,a.yaw,root.position,base.y);
      eye.y=Math.max(base.y+.55,eye.y+5.7*Math.sin(a.pitch??0)*(1-ease(age/.38)));
      const reach = clear(root.position, eye);
      if(reach<1){
        const available=eye.distanceTo(root.position)*reach;
        if(available<1.05)continue;
        eye.lerp(root.position,1-reach*(1-.22/available));
      }
      const aim=world(0,.48,-mix(1.65,.18,ease(age/.72)));
      const live=camera.quaternion.clone();
      eye.lerp(camera.position,o.back);
      if(clear(root.position,eye)<1)continue;
      camera.position.copy(eye);
      camera.lookAt(aim);camera.quaternion.slerp(live,o.back);
      camera.updateMatrixWorld();
    }
    for(const [id,m] of this.live)if(!seen.has(id))this.remove(id,m);
  }
  remove(id,m){
    this.live.delete(id);
    m.root.removeFromParent();
    m.projection=null;
    m.cast=null;
    if(!this.spare)this.spare=m;
    else this.release(m);
  }
  release(m){m.root.traverse(x=>{x.geometry?.dispose();x.material?.dispose();});}
  dispose(){
    for(const [id,m] of this.live)this.remove(id,m);
    if(this.spare)this.release(this.spare);
    this.spare=this.shot=null;
  }
}
