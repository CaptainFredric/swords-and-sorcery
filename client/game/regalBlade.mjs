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

// Two ribbons trace the growing column. Their curling paths flatten onto
// the bevels as the last cut settles, leaving one solid sword to lift.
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

function project(model,t,length,form) {
  const {blade,threads,wake}=model;
  const phase=(t-R.project)/R.interval;
  const lock=ease((t-R.gather+.12)/.23);
  const pulse=Math.sin(phase*Math.PI);
  // Each alternating wrist stroke tilts the facets and sends light to the point.
  blade.rotation.z=.27*pulse*(1-lock);
  for(const m of blade.children) {
    const ripple=.5+.5*Math.cos(phase*Math.PI-m.userData.along*7);
    m.material.opacity=m.userData.alpha*mix(.26+.39*ripple,1,lock);
  }
  threads.visible=form>0 && lock<1;
  if(threads.visible)threads.children.forEach((m,i)=>{
    const side=i?1:-1, pos=m.geometry.attributes.position;
    for(let j=0;j<=SEGMENTS;j++){
      const u=j/SEGMENTS;
      const angle=(u*1.6-phase*.16)*2*Math.PI;
      const radius=R.width*form*Math.min(1,u*7,(1-u)*5);
      const x=side*radius*mix(Math.cos(angle),.96-.32*u,lock);
      const y=side*radius*.6*Math.sin(angle)*(1-lock);
      const w=.075*radius*(1+.42*Math.cos(angle*2));
      pos.setXYZ(j*2,x-w,y-w,-u*length);
      pos.setXYZ(j*2+1,x+w,y+w,-u*length);
    }
    pos.needsUpdate=true;
    m.material.opacity=.88*(1-lock);
  });
  // Stagger the wake along the corridor. Each diagonal reaches centre at
  // the server beat, with the preceding stroke fading on the other diagonal.
  wake.visible=t>=R.project && lock<1;
  if(!wake.visible)return;
  const current=Math.floor(phase);
  wake.children.forEach((m,i)=>{
    const index=current-Math.floor(i/3), lane=i%3;
    const age=phase-index-lane*.09;
    m.visible=index>=0 && index<R.strikes.length && age>=0 && age<1.44;
    if(!m.visible)return;
    const sign=index%2?1:-1;
    const u=ease(age/.92);
    const distance=.19+lane*.27+.09*(age-.5);
    m.position.set(sign*(u-.5)*1.65,.25+.48*Math.sin(u*Math.PI),-length*distance);
    m.rotation.set(-.68,0,sign*(.4+.24*lane+.35*u));
    m.scale.set(3.1*ease(age/.44),1.85,1);
    m.material.opacity=.98*(1-lock)*ease(age/.22)*(1-ease((age-.53)/.91));
  });
}

// Adjacent facets let scenery and enemies show through the purple crystal.
// Blade space is in metres across, and fractions of the current reach along.
function forge() {
  const root=new THREE.Group(),blade=new THREE.Group(),wake=new THREE.Group(),star=new THREE.Group();
  const threads=new THREE.Group();
  root.add(blade,wake,star,threads);
  filament(threads,0xffdd8c);
  filament(threads,0xe8caff);
  const panel = (points, color, alpha, order=0) => {
    const shape = new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(R.width*x,y)));
    const part = mesh(blade,new THREE.ShapeGeometry(shape),color,alpha);
    part.rotation.x = -Math.PI/2;
    part.renderOrder = order;
    part.userData.alpha = alpha;
    part.userData.along = points.reduce((sum,point)=>sum+point[1],0)/points.length;
    return part;
  };
  for(const side of [-1,1]) {
    const half = (points,...style)=>panel(points.map(([x,y])=>[x*side,y]),...style);
    const profile = [[0,.014],[.85,.084],[1,.15],[.92,.19],[.69,.81],[0,1]];
    const band = (from,to,...style) => half([
      ...profile.map(([x,y])=>[x*from,y]),
      ...profile.slice(1,-1).reverse().map(([x,y])=>[x*to,y]),
    ],...style);
    band(1.08,1,0xb768ff,.23);
    band(1,.955,0xffefbf,.96);
    band(.955,.78,0xd49aff,.73);
    band(.78,.12,side>0?0xa546ff:0x721aff,.53);
    band(.12,0,0x6421df,.7);
    half([[0,.03],[.035,.2],[0,.97]],0xfff0ff,.9,1);
    // Swept quillons and an open diamond at the base of the fuller.
    half([[0,.04],[.87,.064],[1.24,.118],[.85,.093],[0,.078]],0x8e33ef,.8,1);
    half([[0,.058],[.85,.074],[1.24,.118],[.85,.086]],0xffdf83,.96,2);
    half([[0,.064],[.39,.14],[0,.25],[.29,.14]],0xffdf83,.96,2);
  }
  for (const y of [.14,.29,.36,.74]) {
    const size=y===.14?.19:.065;
    panel([[0,y-.24*size],[size,y],[0,y+.24*size],[-size,y]],0xfffaff,.96,3);
  }
  // A short trail preserves the arc even when a frame skips the middle of the cut.
  const trail = new THREE.Group();
  root.add(trail);
  for(let i=0;i<5;i++) {
    const plane = mesh(trail,new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0,-.5),
      i===0?0xedd5ff:0xac55ff,.14);
    plane.material.blending=THREE.AdditiveBlending;
  }
  for(let i=0;i<6;i++) {
    const shape=new THREE.Shape();
    shape.moveTo(-1,-.5);
    shape.quadraticCurveTo(.2,.4,1,.42);
    shape.quadraticCurveTo(.15,.68,-1,-.5);
    const stroke=mesh(wake,new THREE.ShapeGeometry(shape,20),[0xffe481,0xf8edff,0xd799ff][i%3],.76);
    stroke.renderOrder=5;
  }
  for(let i=0;i<4;i++){
    const ray=mesh(star,new THREE.OctahedronGeometry(1),i%2?0xffcb35:0xffffff);
    ray.scale.set(.065,i%2?.72:1.2,.065);ray.rotation.z=i*Math.PI/4;
  }
  return {root,blade,wake,star,trail,threads};
}

export function orbitFrame(t) {
  const turn=ease((t-.12)/.8), raised=ease((t-.14)/.18);
  return {angle:Math.PI*turn,raised,shrink:ease((t-.24)/.69),back:ease((t-.78)/.30)};
}

export class RegalBlade {
  live=new Map();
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
    const seen=new Set();
    for(const p of players){
      const act=p.ultimateState?.champion?.act;
      const special=this.shot && p===actor;
      if(!special && (!p.alive || act?.kind!=='spell' || now>=act.until))continue;
      const a=special?shot:act, t=special?R.cut:now-a.at;
      seen.add(p.id);
      if(!this.live.has(p.id)){
        const model=forge();
        scene.add(model.root);this.live.set(p.id,model);
      }
      const model=this.live.get(p.id);
      const {root,blade,star,trail}=model;
      const f=bladeFrame(a,t), o=orbitFrame(age);
      const pitch=special?mix(a.pitch,f.end,o.raised):f.elevation;
      const base=p.id===me ? runtime.localState?.position??p.position : p.position;
      root.position.copy(base);
      root.position.x+=.37*Math.cos(a.yaw);root.position.z-=.37*Math.sin(a.yaw);
      root.position.y+=1.22;
      root.rotation.set(pitch,a.yaw,0,'YXZ');
      const form=special?1:ease((t-R.project)/.22);
      const shrink=special?o.shrink:ease((t-R.cut)/.29);
      const length=mix(f.length,1.1,shrink);
      if (form > 0) {
        const grip = runtime.remotePlayers.gripOf(p.id, new THREE.Vector3());
        if (grip) root.position.lerp(grip, form);
      }
      blade.visible=form>0 && shrink<.997;
      blade.scale.set(form*(1-.98*shrink),1-shrink,length);
      trail.visible=!special && t>=R.lift && t<R.cut+.095;
      if(trail.visible)trail.children.forEach((m,i)=>{
        const previous=bladeFrame(a,t-(i+1)*.019);
        m.rotation.x=previous.elevation-pitch;
        m.visible=m.rotation.x<-.01;
        m.scale.set(R.width*(1.5-i*.21),1,length*(.95-i*.04));
        m.material.opacity=(.17-i*.027)*(1-shrink);
      });
      star.visible=t<.31 || (t>=R.gather && t<R.lift);
      star.position.z=t<.31?-.54:-length;
      star.position.y=t<.31?.85:0;
      star.rotation.z=t*6;
      star.scale.setScalar(t<.31?.44*Math.sin(Math.PI*clamp01(t/.31)):2.1);
      project(model,t,length,form);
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
        fig.position.copy(world((i-(shot.figures.length-1)/2)*.54-.41,.11+flight*2,-2.15+i%2*.55));
        fig.rotation.set(pitch,a.yaw+flight*4,flight*.8,'YXZ');
        if(fig.children.length)fig.children[0].material.opacity=1-flight;
      });
      const distance=mix(3.8,7.3,ease(age/.6));
      const eye=world(-distance*Math.sin(o.angle),.48+3.5*Math.sin(o.angle),-distance*Math.cos(o.angle));
      // Lift the camera clear of the ground as it moves behind the raised arm.
      eye.y = Math.max(base.y + .55 + 1.7 * ease((age - .41) / .34), eye.y);
      const reach = clear(root.position, eye);
      if (reach < 1) eye.lerp(root.position, 1 - Math.max(.07, reach - .06));
      const aim=world(0,.48,-mix(.6,2.1,Math.sin(o.angle)));
      const live=camera.quaternion.clone();
      camera.position.lerp(eye,1-o.back);
      camera.lookAt(aim);camera.quaternion.slerp(live,o.back);
      camera.updateMatrixWorld();
    }
    for(const [id,m] of this.live)if(!seen.has(id))this.remove(id,m);
  }
  remove(id,m){
    m.root.removeFromParent();
    m.root.traverse(x=>{x.geometry?.dispose();x.material?.dispose();});
    this.live.delete(id);
  }
  dispose(){for(const [id,m] of this.live)this.remove(id,m);}
}
