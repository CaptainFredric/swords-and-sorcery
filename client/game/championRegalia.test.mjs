import {actCamera,clearActAngle,exemplifyShot} from './championActs.mjs';
import {regalShingRecipe} from './sound/championSound.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {REGALIA as r,bladeFrame,inBlade} from '../../shared/src/regalia.mjs';
import {RegalBlade,orbitFrame} from './regalBlade.mjs';

test('a dive sweeps the altitude between two samples, without extending past the tip or the edge',()=>{
  const a={yaw:0,pitch:-.72},base={x:0,y:10,z:0};
  const person={x:0,y:17,z:-15};
  assert.equal(inBlade(a,base,person,r.lift),false);
  assert.equal(inBlade(a,base,person,r.cut),false);
  assert.ok(inBlade(a,base,person,r.cut,r.lift));
  assert.equal(inBlade(a,base,{...person,x:3},r.cut,r.lift),false);
  assert.equal(inBlade(a,base,{...person,z:-29},r.cut,r.lift),false);
  assert.ok(bladeFrame(a,1.5).length<bladeFrame(a,2.9).length);
});

test('orbit overlaps both the lift and retraction with no backward camera step',()=>{
  let last=orbitFrame(0);
  for(let i=1;i<=130;i++){
    const next=orbitFrame(i/120);
    assert.ok(next.angle>=last.angle && next.angle-last.angle<.05);
    if(next.shrink>0 && next.shrink<.96)assert.ok(next.angle>0 && next.angle<Math.PI);
    last=next;
  }
  assert.equal(last.back,1);
  assert.equal(last.shrink,1);
  assert.equal(last.angle,Math.PI);
});

test('the distance on the blade matches the simulation at every aim',()=>{
  for (const pitch of [-.8,0,.6])for(const yaw of [-2,0,1.4]) {
    const a={yaw,pitch},base={x:5,y:10,z:-8};
    for(let t=r.project+.05;t<r.cut;t+=.04){
      const {length,way}=bladeFrame(a,t);
      const target={x:base.x+way.x*length,y:base.y+.17+way.y*length,z:base.z+way.z*length};
      assert.ok(inBlade(a,base,target,t,t-.02));
    }
  }
});

test('the shared projection raises and releases the wrist with the blade',()=>{
  const film = new RegalBlade();
  film.shot = {playerId: 'a', at: 5, yaw: 1, pitch: -.45};
  assert.equal(film.pose(5).since, r.lift);
  assert.ok(film.pose(5.22).since < r.cut);
  assert.ok(film.pose(5.5).since > r.cut);
  assert.equal(film.pose(5.94).since, r.free);
  assert.equal(film.pose(6), null);
});

test('the caster keeps a rear view through projection, lift and recovery even under a roof',()=>{
  for(const calm of [false,true]) for(let i=0;i<r.free*60;i++){
    const act={kind:'spell',since:i/60,pitch:0};
    const shot=actCamera(exemplifyShot({},i/60,act),{calm});
    assert.ok(shot.at[2]>0 && shot.look[2]<0);
    const lens=clearActAngle(shot,{x:0,y:0,z:0},0,(_,to)=>to[1]>1.5 || to[2]>1 ? 0 : 1);
    assert.ok(lens[2]>0);
  }
});

test('the shing accompanies a tenth-second quarter-turn that catches targets overhead and between ticks',()=>{
  const aim={yaw:0,pitch:0},base={x:0,y:0,z:0};
  assert.equal(bladeFrame(aim,r.lift).elevation,0);
  assert.equal(bladeFrame(aim,r.cut).elevation,Math.PI/2);
  assert.ok(Math.abs(r.cut-r.lift-.1)<1e-6);
  for(const angle of [0,.23,.8,1.22,Math.PI/2]){
    const target={x:0,y:22*Math.sin(angle)+.17,z:-22*Math.cos(angle)};
    assert.ok([1,2,3].some(i=>inBlade(aim,base,target,r.lift+i/30,r.lift+(i-1)/30)));
  }
  const ring=regalShingRecipe().layers.find(layer=>layer.type==='ring');
  assert.ok(ring.at<r.cut-r.lift && ring.partials.some(p=>p.decay>.5));
});

test('the lift impulse stays brief and leaves the reduced-motion view still',()=>{
  const look=(since,calm)=>actCamera({kind:'spell',since},{calm}).look;
  assert.equal(look(r.lift-.01,false)[0],.35);
  assert.ok(Math.abs(look(r.lift+.025,false)[0]-.35)>.04);
  assert.equal(look(r.lift+.26,false)[0],.35);
  for (const dt of [0,.025,.05,.1,.2]) assert.deepEqual(look(r.lift+dt,true),look(0,true));
});

import * as THREE from 'three';
import {barragePose} from './championActs.mjs';
import {ChampionArcs} from './championArcs.mjs';
import {segmentAabbHit} from '../../shared/src/collision.mjs';

test('the corridor becomes a solid bevelled extension of the posed steel, then retracts and is reused',()=>{
  const act={kind:'spell',at:0,until:r.free,yaw:0,pitch:0};
  const player={id:'a',alive:true,position:{x:0,y:0,z:0},ultimateState:{champion:{act}}};
  const steel=new THREE.Group();
  steel.position.set(.36,1.2,-.44);
  steel.rotation.x=-Math.PI/2;
  const runtime={scene:new THREE.Scene(),latestSnapshot:{players:[player]},localAuth:player,
    remotePlayers:{gripOf(){},modelOf(){},regalSwordOf:()=>steel},arcs:{echo(){}}};
  const film=new RegalBlade();
  film.update(runtime,r.strikes[3]);
  const model=film.live.get('a'), {root,blade,threads,wake}=model;
  assert.ok(threads.visible && wake.visible && !blade.visible);
  assert.equal(model.guard.visible,false);
  assert.ok(model.flashes[0].scale.x>0);
  assert.ok(model.flashes[0].position.distanceTo(new THREE.Vector3())>12);
  const shaftWidth=wake.children[0].scale.x;
  film.update(runtime,r.strikes[15]);
  assert.equal(wake.children[0].scale.x,shaftWidth);
  assert.ok(wake.children[0].scale.z>24);
  film.update(runtime,r.lift-.01);
  assert.ok(model.guard.visible && model.guard.children.length>=8);
  assert.ok(model.flashes.every(f=>f.scale.x===0));
  assert.equal(blade.scale.z-blade.position.z,r.far);
  assert.ok(!threads.visible && !wake.visible && blade.visible);
  blade.geometry.computeBoundingBox();
  assert.ok(blade.geometry.boundingBox.max.y>.5 && blade.geometry.boundingBox.min.y<-.5);
  steel.rotation.x=-.55;
  film.update(runtime,r.lift+.06);
  const tip=blade.localToWorld(new THREE.Vector3(0,0,-1));
  assert.ok(tip.distanceTo(steel.localToWorld(new THREE.Vector3(0,r.far,0)))<1e-6);
  assert.ok(root.position.distanceTo(steel.position)<1e-6);
  film.update(runtime,r.cut+.145);
  assert.ok(blade.scale.z<r.far && blade.scale.x>.5);
  film.update(runtime,r.free);
  assert.ok(!root.parent && !film.live.size);
  film.update(runtime,.1);
  assert.equal(film.live.get('a'),model);
  let disposed=0;
  blade.geometry.addEventListener('dispose',()=>disposed++);
  film.dispose();
  assert.equal(disposed,1);
});

test('all eighteen contacts extend the arm and recover continuously',()=>{
  const pose=since=>barragePose({since,yaw:0,pitch:-.24}).pose.sword;
  for(let i=0;i<18;i++)assert.ok(pose(r.strikes[i]).wrist[2]<-.7);
  for(let t=r.project;t<r.free;t+=1/240){
    const a=pose(t),b=pose(t+.001);
    assert.ok(Math.hypot(...a.aim)>.5 && Math.hypot(...a.roll)>.4);
    assert.ok(Math.hypot(...a.wrist.map((x,i)=>x-b.wrist[i]))<.04);
  }
});

test('the camera stays on the same side of a bridge as the airborne actor',()=>{
  const slab={center:[0,3,0],size:[20,.6,20]};
  const reach=(a,b)=>segmentAabbHit(a,b,slab)?.t??1;
  for(const [kind,y] of [['plunge',6],['jump',0]]){
    const shot=actCamera({kind,since:.43,groundY:0,hoverY:6});
    const point=clearActAngle(shot,{x:0,y:0,z:0},0,reach,{x:0,y,z:0});
    assert.ok(point && (y ? point[1]>3.3 : point[1]<2.7));
    assert.equal(reach([0,y+1.3,0],point),1);
  }
});

test('a displaced echo freezes the old pose and shares the original geometry safely',()=>{
  const scene=new THREE.Scene(),model=new THREE.Group(),arcs=new ChampionArcs(scene);
  const geometry=new THREE.BoxGeometry(),n=geometry.attributes.position.count;
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(4*n),4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(Array.from({length:n*4},(_,i)=>i%4?0:1),4));
  const mesh=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial()),bone=new THREE.Bone();
  model.add(mesh);mesh.add(bone);mesh.bind(new THREE.Skeleton([bone]));
  model.position.x=5;bone.position.y=2;model.updateMatrixWorld(true);
  const expected=mesh.getVertexPosition(0,new THREE.Vector3());
  const echo=arcs.echo(model,new THREE.Vector3(),0,0),copy=echo.children[0];
  bone.position.y=4;model.updateMatrixWorld(true);arcs.update(.1);
  echo.updateMatrixWorld(true);copy.onBeforeRender();copy.skeleton.update();
  assert.equal(copy.geometry,geometry);
  assert.ok(copy.getVertexPosition(0,new THREE.Vector3()).distanceTo(expected)<1e-5);
  arcs.update(.3);
  assert.equal(echo.parent,null);
});

import {recordSwing} from './swingReplay.mjs';

test('the delayed stroke moves the sword at the trigger point after its owner leaves',()=>{
  const scene=new THREE.Scene(),model=new THREE.Group(),arcs=new ChampionArcs(scene);
  const sword=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  model.add(sword);
  model.position.x=8;
  const tape=recordSwing(null,model,{at:2,since:0});
  sword.position.z=-1;
  recordSwing(tape,model,{at:2,since:.1});
  sword.position.z=-4;
  model.position.x=19;
  const echo=arcs.echo(model,new THREE.Vector3(8,0,0),0,3,.4,0,'thrust',tape);
  arcs.update(3.2);
  const point=echo.children[0].getWorldPosition(new THREE.Vector3());
  assert.ok(point.distanceTo(new THREE.Vector3(8,0,-.5))<1e-6);
  assert.equal(sword.position.z,-4);
  arcs.update(3.5);
  assert.equal(scene.children.length,0);
});

import {orbitEye} from './regalBlade.mjs';
import {championFooting} from './chivalryChain.mjs';

test('the participant camera reaches the rear hemisphere before handing back the chase camera',()=>{
  for(const yaw of [0,1.7,-2.4]){
    const grip=new THREE.Vector3(2,5,3);
    const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
    assert.ok(orbitEye(0,yaw,grip,3).sub(grip).dot(forward)>5);
    assert.ok(orbitEye(.78,yaw,grip,3).sub(grip).dot(forward)<-2.9);
  }
});

test('the paired cuts plant alternate feet and leave both down for the stab',()=>{
  for(let i=0;i<3;i++){
    const {L,R}=championFooting(0,{coil:(i+.5)*.2475});
    assert.ok((i%2?R:L).lift>.12);
    assert.equal((i%2?L:R).lift,0);
  }
  const end=championFooting(0,{coil:.7425});
  assert.ok(end.L.lift+end.R.lift<1e-6);
});

import {pointAt} from './regalBlade.mjs';
test('each thrust travels outward to a longer endpoint and stays there through the fade',()=>{
  let previous=0;
  for(let i=0;i<r.strikes.length;i++){
    const end=pointAt(i,.5);
    assert.ok(end>previous);
    assert.ok(pointAt(i,.1)<pointAt(i,.3) && pointAt(i,.3)<end);
    assert.equal(pointAt(i,1),end);
    assert.equal(end,bladeFrame({yaw:0,pitch:0},r.strikes[i]).length);
    previous=end;
  }
});
