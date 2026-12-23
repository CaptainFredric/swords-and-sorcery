// Authored Fight-and-Flight v3.0 presentation. No replacement helicopter or baked-in Spellblade.
import { FlightEmbers } from './flightEmbers.mjs';
import * as THREE from 'three';
import {SteadyGltfLoader} from './steadyGltfLoader.mjs';
import {appUrl} from '../appUrl.mjs';
import {everywhere} from '../game/viewLayers.mjs';
import {FlightRigAnimation} from './FlightRigAnimation.mjs';
import {valkyrieHaloExpiry,valkyrieSmokeHaloState} from './valkyrieSmokeHalo.mjs';
import {FIRE_LOOKS,GroundFire,Pieces,shockMesh} from './fireKit.mjs';
import {FLIGHT_REPEATER,flightRepeaterAim,flightMuzzle,flightDirection,flightRepeaterPitchLimits} from '../../shared/src/flightRepeaterAim.mjs';
import {ramHitMaterial} from './ramHitFlash.mjs';
import {SiegePoseMotion} from './siegePoseMotion.mjs';
import {createQuarrelDetail,ornamentQuarrelSlot,disposeQuarrelDetail} from './flightQuarrelDetail.mjs';

// v2.6 remains checked into this directory as a verifiable rollback.
const ASSET='/client/assets/props/fight-and-flight/fight-and-flight-v30-sim19p5-dash.glb?v=b7967ba87ffa';
const QUARREL='/client/assets/props/fight-and-flight/fight-and-flight-v2.7-quarrel.glb?v=f0fb5f44c1ee';
import {stableFlightCockpitEye} from '../game/flightCameraSafety.mjs';
const _xAxis = new THREE.Vector3(1, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _inverseCradle = new THREE.Quaternion();
const _counterYaw = new THREE.Quaternion();
const _counterPitch = new THREE.Quaternion();
const _boltDir = new THREE.Vector3();
const _steelTint = new THREE.Color(0x386899);
const SLOT_NAMES=['Quarrel_Visual_Chambered','Quarrel_Visual_Feed_Next','Quarrel_Visual_Hopper_Top','Quarrel_Visual_Slot_4','Quarrel_Visual_Slot_5','Quarrel_Visual_Slot_6'];
function disposeHalo({shock,smoke}){shock.material.dispose();smoke.dispose();}
export class FightFlightRenderer{
  constructor(scene){
    this.scene=scene;this.group=everywhere(new THREE.Group());this.group.name='Fight-and-Flight';
    this.group.visible=false;scene.add(this.group);this.nodes=new Map();this.state=null;
    this.pendingHits=[];this.modelMaterials=[];this.lastMode=null;this.clip=null;this.disposed=false;
    this.motion=new SiegePoseMotion();this.presentationData=null;
    this.bolts=new Map();this.boltGeometry=new THREE.CylinderGeometry(.027,.032,.33,6);
    this.quarrelPrototype=null;this.quarrelDetail=createQuarrelDetail();this.lastSwordChain=null;this.operator=null;this.ejectionAt=null;
    this.boltMaterial=new THREE.MeshStandardMaterial({color:0xb7a17b,metalness:.35,roughness:.55});
    // Ground fire is authoritative aftermath, not part of the wreck model:
    // it remains visible after the apparatus disappears.
    this.burnRoot=everywhere(new THREE.Group());this.scene.add(this.burnRoot);
    this.burnZones=new Map();
    // The ground fire's light is made once and kept in the scene (dark until a fire needs it): adding a light at the
    // impact changed the scene's light count, and three.js rebuilt the shader of every lit thing in view on that frame
    // (27 programs: a 1.4-4.6 s stall that swallowed the visible dive).
    this.burnLight=everywhere(new THREE.PointLight(0xff702b,0,13,2));this.burnLight.position.y=.6;
    this.burnRoot.add(this.burnLight);this.burnLightZone=null;
    // Persistent aftershock visuals are separate from the craft mesh: they
    // continue rising after the pilot and apparatus have been destroyed.
    this.haloRoot=everywhere(new THREE.Group());this.scene.add(this.haloRoot);
    this.halos=[];
    this.trailRoot=everywhere(new THREE.Group());this.scene.add(this.trailRoot);
    this.smokeGeometry=new THREE.IcosahedronGeometry(1,1);
    this.smokePuffs=Array.from({length:14},(_,i)=>{
      const cloud=new THREE.Mesh(this.smokeGeometry,new THREE.MeshBasicMaterial({
        color:i%3===0?0x34312f:0x202120,transparent:true,opacity:0,
        depthWrite:false,side:THREE.DoubleSide}));
      cloud.visible=false;cloud.renderOrder=5;this.trailRoot.add(cloud);return cloud;
    });
    this.trailFlameGeometry=new THREE.ConeGeometry(.13,.52,5);
    this.trailFlames=Array.from({length:6},(_,i)=>{
      const flame=new THREE.Mesh(this.trailFlameGeometry,new THREE.MeshBasicMaterial({
        color:i%2?0xffac49:0xd64c22,transparent:true,opacity:0,depthWrite:false,
        side:THREE.DoubleSide}));
      flame.visible=false;flame.renderOrder=6;this.trailRoot.add(flame);return flame;
    });
    // Destruction is not a terminal-dive firestorm: one small red-orange
    // mechanical pop, then a column of soot rising until the shared 6s wreck
    // cleanup. These shapes are NOT physics bodies, damage or orange streaks.
    this.wreckRoot=everywhere(new THREE.Group());this.scene.add(this.wreckRoot);
    this.wreckSmoke=Array.from({length:12},(_,i)=>{
      const mesh=new THREE.Mesh(this.smokeGeometry,new THREE.MeshBasicMaterial({
        color:i%3===0?0x605651:i%3===1?0x484845:0x343536,
        transparent:true,opacity:0,depthWrite:false}));
      mesh.visible=false;mesh.renderOrder=5;this.wreckRoot.add(mesh);return mesh;
    });
    this.wreckBurst=Array.from({length:6},(_,i)=>{
      const mesh=new THREE.Mesh(this.smokeGeometry,new THREE.MeshBasicMaterial({
        color:i%2===0?0xc83d22:0xf06b34,transparent:true,opacity:0,depthWrite:false}));
      mesh.visible=false;mesh.renderOrder=6;this.wreckRoot.add(mesh);return mesh;
    });
  }
  load(){
    if(this.pending||this.disposed)return this.pending??Promise.resolve(false);
    this.pending=new Promise(resolve=>new SteadyGltfLoader().load(appUrl(ASSET),gltf=>{
      if(this.disposed){resolve(false);return;}
      this.model=gltf.scene;this.group.add(this.model);
      this.animation=new FlightRigAnimation(this.model,gltf.animations);
      this.embers=new FlightEmbers(this.model,this.trailRoot);
      this.model.traverse(n=>{
        if(n.name)this.nodes.set(n.name,n);
        if(n.isMesh&&n.geometry.attributes.position?.count){
          n.castShadow=true;n.receiveShadow=true;
          let component='main';
          for(let parent=n;parent&&parent!==this.model;parent=parent.parent){
            if(parent.name.startsWith('Rotor_')){component='rotor';break;}
            if(parent.name.startsWith('Protective_Brace_L')){component='braceL';break;}
            if(parent.name.startsWith('Protective_Brace_R')){component='braceR';break;}
          }
          const materials=[n.material].flat().map(original=>{
            const mat=original.clone();mat.userData={...original.userData};
            mat.userData.baseEmissive=mat.emissive.clone();mat.userData.baseEmission=mat.emissiveIntensity;
            const hit=ramHitMaterial(mat,component!=='main',{radius:.32,duration:.22});
            this.modelMaterials.push({mesh:n,material:mat,component,hit,times:[-Infinity,-Infinity]});
            return mat;
          });
          n.material=Array.isArray(n.material)?materials:materials[0];
        }
      });
      // Six individually ornamented GLB magazine quarrels. Detail groups are
      // attached to their actual moving nodes, so reload indexing and the
      // authoritative visible-ammo count remain unchanged.
      SLOT_NAMES.forEach((name,i)=>ornamentQuarrelSlot(this.nodes.get(name),this.quarrelDetail,i));
      // Emblem deliberately unapproved: display the authored plain crimson cloth.
      const crest=this.nodes.get('Rear_Banner_Heraldic_Emblem');if(crest)crest.visible=false;
      this.setFirstPerson(this.isFirstPerson);
      this.setFailureParts();resolve(true);
      // A GLB quarrel points along its authored local +Z (tip at +0.415 m).
      // Failure leaves the legacy cylinder fallback, never changes ballistics.
      new SteadyGltfLoader().load(appUrl(QUARREL),bolt=>{
        if(this.disposed)return;
        this.quarrelPrototype=bolt.scene;
      },undefined,e=>console.warn('Quarrel GLB unavailable; keeping fallback',e));
    },undefined,err=>{console.warn('Fight-and-Flight v2.7 asset failed to load',err);this.pending=null;resolve(false);}));
    return this.pending;
  }
  setFirstPerson(firstPerson){
    this.isFirstPerson=Boolean(firstPerson);if(this.animation)this.animation.isFirstPerson=this.isFirstPerson;
    // The v2.7 cockpit keeps BOTH protective shoulder mantlets visible;
    // only rear-only drive components/banner obstruct the visor camera.
    for(const name of ['Rear_Drive_Assembly','Rear_Trident_Banner']){
      const node=this.nodes.get(name);if(node)node.visible=!this.isFirstPerson;
    }
  }
  noteEjection(at){
    if(Number.isFinite(at))this.ejectionAt=at;
  }
  setFailureParts(){
    const m=this.state;if(!m)return;
    const dead=m.mode==='DESTROYED'||m.health<=0;
    for(const side of ['L','R']){
      const broken=(m['brace'+side+'HP']??80)<=0;
      const intact=this.nodes.get('Protective_Brace_'+side),ruin=this.nodes.get('Protective_Brace_'+side+'_Damaged');
      if(intact)intact.visible=!broken;
      if(ruin)ruin.visible=broken||dead;
    }
    SLOT_NAMES.forEach((name,i)=>{const n=this.nodes.get(name);if(n)n.visible=!dead&&Math.floor(m.ammo??0)>i;});
    const rotorAlive=m.rotorHP>0;
    for(const name of ['Rotor_Sword_Blade_L','Rotor_Sword_Blade_R']){const n=this.nodes.get(name);if(n)n.visible=rotorAlive;}
    for(const name of ['Rotor_Hub_Fractured_Collar','Rotor_Blade_L_Fractured_Stump','Rotor_Blade_L_Detached_Segment']){
      const n=this.nodes.get(name);if(n)n.visible=!rotorAlive||dead;
    }
  }
  update(now,rawMachine,projectiles=[],snapshotTime=now,zones=[],aim=null,operator=null,options={}){
    this.drawBolts(projectiles,now,snapshotTime);
    this.drawBurnZones(zones,now);
    this.drawTerminalSmoke(now,rawMachine);
    this.drawTerminalHalos(now,zones);
    this.drawWreckAftermath(now,rawMachine);
    if(this.state?.id!==rawMachine?.id){this.pendingHits=[];this.lastMode=null;this.motion.reset();for(const e of this.modelMaterials)e.times=[-Infinity,-Infinity];}
    if(!rawMachine||rawMachine.retired||rawMachine.wreckVisualExpired){
      this.state=rawMachine;this.presentationData=null;this.motion.reset();this.group.visible=false;this.embers?.update(1,false);return;
    }
    const frameDt=options.dt>0?options.dt:(this.lastUpdateAt!=null?Math.min(.1,Math.max(0,now-this.lastUpdateAt)):0);
    this.motion.push(rawMachine,snapshotTime,rawMachine.revision??0);
    const sampled=this.motion.sample(now,{
      local:options.local??true,
      frozen:options.frozen??false,
      dt:frameDt,
      fields:['runPitch','crossbowPitch','rotorRpm','flightCharge'],
      angleFields:['heading','crossbowYaw'],
    });
    const m=sampled.pose??rawMachine;
    this.presentationData=m;
    this.state=m;this.operator=operator;this.group.visible=Boolean(m&&!m.retired&&!m.wreckVisualExpired);
    // High Grounds (including remote team production) does not pass through
    // Practice's explicit asset preload. Begin one lazy load per new machine,
    // never retry a missing GLB every render frame.
    if (this.group.visible && !this.model && this.autoLoadMachineId !== m.id) {
      this.autoLoadMachineId=m.id;
      void this.load();
    }
    if(!m?.operatorId)this.lastSwordChain=null;
    if(!this.group.visible)return;
    this.load();
    const at=m.position??m;
    this.group.position.set(at.x,at.y,at.z);
    // Exported crossbow faces local +Z; Castleward's yaw-zero forward is world -Z.
    this.group.rotation.set(0,(m.heading??0)+Math.PI,0);
    if(!this.model)return;
    // Authored pitched flight pose and actual pilot machine silhouette share
    // the same authoritative run tilt; no unrelated camera dip is applied.
    const dt=frameDt;
    this.lastUpdateAt=now;
    this.animation.update(m,now,dt,operator,this.ejectionAt);
    this.embers?.update(dt,!this.isFirstPerson);
    // GLB tracks may sample a root posture, but authoritative flight attitude
    // (and the pilot's rotor collision frame) must win after all blending.
    this.model.rotation.set((m.runPitch??0)-(m.chassisPitch??0),0,m.chassisRoll??0);
    // Gimbal motion follows the machine's authoritative replicated joint angles,
    // never a second, visually convenient convergence calculation.
    const rel=Math.atan2(Math.sin((m.crossbowYaw??m.heading??0)-(m.heading??0)),
      Math.cos((m.crossbowYaw??m.heading??0)-(m.heading??0)));
    const yaw=Math.max(-FLIGHT_REPEATER.maxTraverse,Math.min(FLIGHT_REPEATER.maxTraverse,rel));
    const pitchLimits=flightRepeaterPitchLimits(m);
    const pitch=Math.max(pitchLimits.minPitch,Math.min(pitchLimits.maxPitch,m.crossbowPitch??0));
    const gimbal=this.nodes.get('Crossbow_Yaw_Gimbal');
    const cradle=this.nodes.get('Crossbow_Pitch_Cradle');
    const tilter=this.nodes.get('Crossbow_Aim_Tilter_Link');
    if(gimbal&&cradle){
      // The repeater's gimbals hold its aim while the chassis rocks under them on the ground (flightGroundCarriage).
      const rock=this.animation.carriageOffset;
      const rockYaw=rock?.weight>0?2*Math.atan2(rock.q[1],rock.q[3]):0,rockPitch=rock?.weight>0?2*Math.atan2(rock.q[0],rock.q[3]):0;
      gimbal.rotation.set(0,yaw-rockYaw,0);
      cradle.rotation.set(-pitch-rockPitch,0,0);
      if(tilter){
        _inverseCradle.setFromAxisAngle(_xAxis,pitch);
        _counterYaw.setFromAxisAngle(_yAxis,-.75*yaw);
        _counterPitch.setFromAxisAngle(_xAxis,-.32*pitch);
        tilter.quaternion.copy(_inverseCradle.multiply(_counterYaw).multiply(_counterPitch));
      }
    }
    this.setFailureParts();
    this.group.updateMatrixWorld(true);
    for(const event of this.pendingHits.filter(e=>e.at<=now)){
      let point=event.pointLocal?this.model.localToWorld(new THREE.Vector3(event.pointLocal.x,event.pointLocal.y,event.pointLocal.z)):
        new THREE.Vector3(event.point.x,event.point.y,event.point.z);
      // Component OBB contact can lie just off the authored bevel. Seat the
      // small mark on the nearest real triangle, then retain it in mesh space.
      let closest=null;
      const meshes=new Set(this.modelMaterials.filter(e=>e.component===event.component).map(e=>e.mesh));
      for(const mesh of meshes){
        const local=mesh.worldToLocal(point.clone()),g=mesh.geometry,p=g.attributes.position,index=g.index;
        const tri=new THREE.Triangle(),q=new THREE.Vector3();let best=Infinity,bestPoint=null;
        for(let i=0,n=index?.count??p.count;i<n;i+=3){
          tri.a.fromBufferAttribute(p,index?index.getX(i):i);tri.b.fromBufferAttribute(p,index?index.getX(i+1):i+1);tri.c.fromBufferAttribute(p,index?index.getX(i+2):i+2);
          tri.closestPointToPoint(local,q);const d=q.distanceToSquared(local);if(d<best){best=d;bestPoint=q.clone();}
        }
        if(bestPoint){const world=mesh.localToWorld(bestPoint),d=world.distanceToSquared(point);if(!closest||d<closest.d)closest={point:world,d};}
      }
      if(closest)point=closest.point;
      for(const entry of this.modelMaterials)if(entry.component===event.component){
        const slot=entry.times[0]<=entry.times[1]?0:1;entry.times[slot]=event.at;
        entry.hit.uRamHitFrom.value[slot].copy(entry.mesh.worldToLocal(point.clone()));
      }
    }
    this.pendingHits=this.pendingHits.filter(e=>e.at>now&&e.at<now+2);
    for(const entry of this.modelMaterials)entry.hit.uRamHitAge.value=entry.times.map(t=>now-t>=0&&now-t<.22?now-t:-1);
    const steelActive = Boolean(m?.siegeSteel && m.siegeSteel.state !== 'expired' && now < (m.siegeSteel.protectionUntil ?? 0));
    if (this.modelMaterials) {
      const pulse = steelActive ? 0.65 + 0.35 * Math.sin(now * 3.5) : 0;
      for (const { mesh, material } of this.modelMaterials) {
        if (!material.userData.baseEmissive) continue;
        if (steelActive && mesh.visible && (m.health ?? 1) > 0) {
          material.emissive.copy(material.userData.baseEmissive).lerp(_steelTint, 0.5 * pulse);
          material.emissiveIntensity = material.userData.baseEmission + 0.35 * pulse;
        } else {
          material.emissive.copy(material.userData.baseEmissive);
          material.emissiveIntensity = material.userData.baseEmission;
        }
      }
    }
  }
  hit(event){
    if(event.type==='fightFlightComponentHit'&&event.machineId===this.state?.id&&event.damage>0&&event.point&&Object.values(event.point).every(Number.isFinite)){
      this.pendingHits.push(event);if(this.pendingHits.length>24)this.pendingHits.shift();
    }
  }
  drawBolts(projectiles,now,stamp){
    const keep=new Set();
    for(const p of projectiles){
      keep.add(p.id);let mesh=this.bolts.get(p.id);
      if(!mesh){
        mesh=new THREE.Group();mesh.name='Authored_Flight_Quarrel_'+p.id;
        if(this.quarrelPrototype)mesh.add(this.quarrelPrototype.clone(true));
        else{
          const fallback=new THREE.Mesh(this.boltGeometry,this.boltMaterial);
          fallback.rotation.x=Math.PI/2;mesh.add(fallback);
        }
        mesh.add(this.quarrelDetail.clone(true));
        mesh.traverse(n=>{if(n.isMesh)n.castShadow=true;});
        this.scene.add(mesh);this.bolts.set(p.id,mesh);}
      const span=Math.max(0,Math.min(.12,now-stamp));
      mesh.position.set(p.position.x+p.velocity.x*span,p.position.y+p.velocity.y*span,p.position.z+p.velocity.z*span);
      _boltDir.set(p.velocity.x,p.velocity.y,p.velocity.z).normalize();
      mesh.quaternion.setFromUnitVectors(_zAxis,_boltDir);
    }
    for(const [id,mesh] of this.bolts)if(!keep.has(id)){mesh.removeFromParent();this.bolts.delete(id);}
  }
  // Snapshot-clocked and bounded: no fire ribbon, no crackling geometry,
  // no extra lights and absolutely no combat or world damage.
  drawWreckAftermath(now,m){
    const origin=m?.position??m;
    const elapsed=now-(m?.destroyedAt??Infinity);
    const active=Boolean(m&&!m.retired&&!m.wreckVisualExpired&&
      Number.isFinite(m.destroyedAt)&&elapsed>=0);
    for(let i=0;i<this.wreckBurst.length;i++){
      const mesh=this.wreckBurst[i],age=elapsed-i*.014;
      mesh.visible=active&&age>=0&&age<.31;
      if(!mesh.visible)continue;
      const angle=i*Math.PI*2/this.wreckBurst.length,reach=.18+age*2.15;
      mesh.position.set(origin.x+Math.cos(angle)*reach,
        origin.y+1.32+Math.sin(angle*2)*.24+age*.7,
        origin.z+Math.sin(angle)*reach);
      mesh.scale.setScalar(.27+age*2.15);
      mesh.material.opacity=.64*(1-age/.31);
    }
    for(let i=0;i<this.wreckSmoke.length;i++){
      const mesh=this.wreckSmoke[i],since=elapsed-i*.38;
      mesh.visible=active&&since>=0&&since<1.65;
      if(!mesh.visible)continue;
      const angle=i*2.399963,drift=.22+since*.24;
      mesh.position.set(origin.x+Math.cos(angle)*drift,
        origin.y+1.1+since*1.66,
        origin.z+Math.sin(angle)*drift);
      mesh.scale.setScalar(.45+since*.86);
      mesh.material.opacity=.37*(1-since/1.65);
    }
  }

  // The glowing capelike cloth leads a deterministic ribbon of dark smoke.
  // Pooling the meshes avoids allocating particle objects every render frame.
  drawTerminalSmoke(now,m){
    const diving=Boolean(m?.terminalDive&&!m.terminalDive.resolved&&
      m.mode!=='DESTROYED'&&!m.retired);
    const age=diving?m.terminalDive.simulatedSec??0:0;
    const intensity=Math.max(0,Math.min(1,(age+.75)/5));
    const heading=m?.heading??0;
    const backward={x:Math.sin(heading),z:Math.cos(heading)};
    const side={x:Math.cos(heading),z:-Math.sin(heading)};
    const speed=Math.hypot(m?.velocity?.x??0,m?.velocity?.z??0);
    for(let i=0;i<this.smokePuffs.length;i++){
      const puff=this.smokePuffs[i];puff.visible=diving;
      if(!diving)continue;
      const phase=((now*.53+i/this.smokePuffs.length)%1+1)%1;
      const trail=.2+phase*(2.6+speed*.3);
      const drift=Math.sin(i*2.399+now*.45)*phase*.9;
      puff.position.set(m.x+backward.x*(.75+trail)+side.x*drift,
        m.y+1.24+phase*(.7+intensity*1.9)+Math.sin(i*1.37)*.15,
        m.z+backward.z*(.75+trail)+side.z*drift);
      puff.scale.setScalar(.15+phase*(.62+intensity*.65));
      puff.material.opacity=(.10+.25*intensity)*(1-phase)**.8;
    }
    for(let i=0;i<this.trailFlames.length;i++){
      const flame=this.trailFlames[i];flame.visible=diving;
      if(!diving)continue;
      const phase=(i+.5)/this.trailFlames.length;
      const flicker=.7+.3*Math.sin(now*16+i*2.6);
      flame.position.set(m.x+backward.x*(.52+phase*.65)+side.x*Math.sin(i*2.2)*.22,
        m.y+1.01+phase*.47,m.z+backward.z*(.52+phase*.65)+side.z*Math.sin(i*2.2)*.22);
      flame.scale.set(.65,.56+intensity*.82,.65);
      flame.material.opacity=(.25+.55*intensity)*flicker;
      flame.rotation.set(-.3*Math.sin(heading),i*.73,.25*Math.cos(heading));
    }
  }
  // The blast flash lasts moments; its smoke halo rises and disperses over
  // the actual lifetime of the host-owned ground fire. Purely presentational.
  #haloParts(){
    const group=new THREE.Group();
    const shock=shockMesh(0xffd9a0);
    const smoke=new Pieces(22,FIRE_LOOKS.valkyrie,'smoke');
    group.add(shock,smoke.mesh);
    return {group,shock,smoke};
  }
  spawnTerminalHalo(point,startedAt,duration,blastRadius=8,condition=.5,burnExpiresAt=undefined,machineId=null){
    if(!point||![point.x,point.y,point.z].every(Number.isFinite)||
      !Number.isFinite(startedAt))return;
    const radius=Math.max(2,Math.min(13,blastRadius));
    const power=Math.max(0,Math.min(1,condition));
    const expiresAt=valkyrieHaloExpiry(startedAt,duration,burnExpiresAt);
    const {group,shock,smoke}=this.#haloParts();
    group.position.set(point.x,point.y,point.z);
    this.haloRoot.add(group);
    this.halos.push({group,shock,smoke,startedAt,expiresAt,radius,power,
      zoneId:burnExpiresAt!==null&&machineId?machineId+'-burn':null,
      confirmedZone:false});
    // An event lost during a lag spike must never accumulate unbounded VFX.
    while(this.halos.length>5){
      const old=this.halos.shift();
      old.group.removeFromParent();
      disposeHalo(old);
    }
  }
  drawTerminalHalos(now,zones=[]){
    for(const effect of [...this.halos]){
      // If the server has already removed this fire (e.g. new match/reset),
      // remove its smoke too. A freshly received explosion may precede its
      // first corresponding snapshot, so only require presence after it was
      // observed once.
      if(effect.zoneId&&Array.isArray(zones)){
        const live=zones.find(z=>z.id===effect.zoneId);
        if(live&&Number.isFinite(live.expiresAt)){
          effect.expiresAt=live.expiresAt;
          effect.confirmedZone=true;
        }else if(effect.confirmedZone)effect.expiresAt=now;
      }
      const {group,shock,smoke,radius,power}=effect;
      const state=valkyrieSmokeHaloState(now,effect.startedAt,effect.expiresAt,radius,power);
      if(!state){
        group.removeFromParent();
        disposeHalo(effect);
        this.halos.splice(this.halos.indexOf(effect),1);
        continue;
      }
      const elapsed=state.age;
      // The pressure of it running out along the ground: gone within the second, never a lasting fire marker.
      const run=Math.min(1,elapsed/.7);
      shock.visible=run<1;shock.scale.set(radius,1,radius);
      shock.material.uniforms.at.value=.1+.92*(1-(1-run)**2.4);
      shock.material.uniforms.fade.value=.75*(1-run)**1.3;
      // What is left is a wreath of smoke, climbing and thinning on the fire's own clock.
      smoke.begin(elapsed);
      for(let i=0;i<smoke.capacity;i++){
        const a=i*Math.PI*2/smoke.capacity+.12*Math.sin(i*5),out=state.ringRadius*(.88+.16*Math.sin(i*2.7));
        const size=state.puffScale*(2.5+.8*Math.sin(i*1.9));
        smoke.put(Math.cos(a)*out,state.elevation+.3*Math.sin(i*3.3+elapsed*.6),Math.sin(a)*out,size,size,(i*.618)%1,state.smokeOpacity*1.15);
      }
      smoke.end();
    }
  }
  // The burning ground: charred, its embers breathing, and burning along its rim, which stands EXACTLY at the
  // authoritative radius (fireKit.mjs).
  #burnVisual(){
    return new GroundFire('valkyrie',{seed:this.burnZones.size*3.7});
  }
  drawBurnZones(zones,now){
    const active=new Set();
    for(const zone of zones??[]){
      if(!zone?.point||!(now<zone.expiresAt))continue;
      active.add(zone.id);
      let visual=this.burnZones.get(zone.id);
      if(!visual){
        visual=this.#burnVisual();
        // One small, unshadowed firelight: the kept one, for the first fire burning (a second fire at once, two
        // machines brought down together, burns unlit rather than add a light mid-fight)
        if(this.burnLightZone===null){
          this.burnLightZone=zone.id;this.burnLight.position.y=.6;
          visual.group.add(this.burnLight);visual.light=this.burnLight;
        }else visual.light=null;
        this.burnRoot.add(visual.group);this.burnZones.set(zone.id,visual);
      }
      const duration=Math.max(.1,zone.expiresAt-zone.startedAt);
      const remaining=Math.max(0,Math.min(1,(zone.expiresAt-now)/duration));
      const extinguish=Math.min(1,remaining/.16);
      const age=Math.max(0,now-zone.startedAt);
      const radius=Number.isFinite(zone.radius)?Math.max(.1,zone.radius):4;
      // The brightening flare forecasts the next ACTUAL server fire tick.
      // Those ticks become less frequent with age; a constant strobe would
      // imply damage pulses that the authoritative fire no longer delivers.
      const untilTick=(zone.nextTickAt??Infinity)-now;
      const nextPulse=untilTick>=0&&untilTick<.16?1-untilTick/.16:0;
      visual.group.position.set(zone.point.x,zone.point.y+.02,zone.point.z);
      visual.update({radius,age,left:remaining,spread:Math.min(1,.35+age/.35),pulse:.5*nextPulse*remaining});
      if(visual.light){
        visual.light.intensity=1.2*remaining*extinguish*(.92+.08*Math.sin(now*11));
        visual.light.distance=radius*2.2;
      }
    }
    for(const [id,visual] of this.burnZones)if(!active.has(id)){
      if(visual.light===this.burnLight){
        this.burnLight.intensity=0;this.burnRoot.add(this.burnLight);this.burnLightZone=null;
      }
      visual.dispose();
      this.burnZones.delete(id);
    }
  }
  /**
   * Build, off the frame where the browser allows, the shaders the terminal dive first shows: the wreck's thermal
   * distress (hidden until a dive), its ground fire and its aftershock halo. On their first appearance they compiled in
   * the frame (0.3-0.8 s at the commit, more at the impact), and the visible dive was lost to the stall. One warm copy of
   * the fire and the halo is kept: three.js lets a shader go with the last material using it.
   */
  warmTerminal(renderer,camera){
    if(this.terminalWarmed||!this.model||!renderer||!camera)return null;
    this.terminalWarmed=true;
    if(!this.warmTerminalGroup){
      this.warmTerminalGroup=everywhere(new THREE.Group());
      this.warmTerminalGroup.add(this.#burnVisual().group,this.#haloParts().group);
      this.warmTerminalGroup.traverse(node=>{node.frustumCulled=false;});
    }
    const shown=[];
    this.model.traverse(node=>{if(node.name?.includes('Thermal')&&!node.visible){node.visible=true;shown.push(node);}});
    const groupVisible=this.group.visible;this.group.visible=true;
    this.scene.add(this.warmTerminalGroup);
    let compiled;
    // (compile, not compileAsync: the shaders are built here either way, but compileAsync then polls every material of
    // the whole scene on later frames, and one let go meanwhile throws inside three.js, "reading 'isReady'" (seen
    // mounting a Flight in High Grounds); tourWorlds.mjs avoids it for the same reason)
    try{compiled=Promise.resolve(renderer.compile(this.scene,camera));}
    finally{
      // (the compile gathers what it builds at the call: everything is put back as it was at once)
      this.warmTerminalGroup.removeFromParent();
      this.group.visible=groupVisible;for(const node of shown)node.visible=false;
    }
    return Promise.resolve(compiled).catch(()=>{});
  }
  getOperatorGrips(){return this.animation?.grips()??null;}
  getMountedCameraPosition(view,out=new THREE.Vector3()){
    const m=this.state;if(!m)return null;
    const first=view==='sight';
    if(first){
      const eye=this.nodes.get('operator_first_person_camera');
      let authored=null;
      if(eye){
        this.group.updateMatrixWorld(true);
        // (without the grounded carriage's rock: the aim is the authority's, the machine moves under it)
        authored=this.animation?.steadyWorldPosition?this.animation.steadyWorldPosition(eye,out):eye.getWorldPosition(out);
      }
      // At Valkyrie's ~90-degree real chassis pitch the authored marker moves
      // below the operator's feet. Keep aiming from a stabilized visor position
      // while the pitched sword rotor and its hitboxes remain fully physical.
      const stable=stableFlightCockpitEye(m,authored);
      return out.set(stable.x,stable.y,stable.z);
    }
    const heading=Number.isFinite(m.heading)?m.heading:0;
    const distance=5.5;
    out.set(m.x+Math.sin(heading)*distance,m.y+3.05,m.z+Math.cos(heading)*distance);
    return out;
  }
  getCrossbowAim(aim=null){
    const m=this.state;if(!m)return null;
    if(aim)return flightRepeaterAim(m,aim);
    return {yaw:m.crossbowYaw??m.heading??0,pitch:m.crossbowPitch??0};
  }
  getMuzzlePosition(aim=null){
    const m=this.state;if(!m)return null;
    const computed=this.getCrossbowAim(aim);
    return flightMuzzle(m,computed);
  }
  getFireDirection(aim=null){
    const m=this.state;if(!m)return null;
    const computed=this.getCrossbowAim(aim);
    return flightDirection(m,computed);
  }
  getComponentWorldPosition(componentId){
    const m=this.state;if(!m||m.mode==='DESTROYED'||(m.health??0)<=0)return null;
    let node=null;
    if(componentId==='rotor'&&m.rotorHP>0)node=this.nodes.get('Rotor_Hub');
    else if(componentId==='braceL'&&m.braceLHP>0)node=this.nodes.get('Protective_Brace_L');
    else if(componentId==='braceR'&&m.braceRHP>0)node=this.nodes.get('Protective_Brace_R');
    else if(componentId==='main'&&(m.health??0)>0)node=this.nodes.get('Main_Apparatus_Chassis');
    if(!node)return null;
    this.group.updateMatrixWorld(true);
    return node.getWorldPosition(new THREE.Vector3());
  }
  dispose(){this.disposed=true;this.embers?.dispose();for(const mesh of this.bolts.values())mesh.removeFromParent();this.bolts.clear();
    this.boltGeometry.dispose();this.boltMaterial.dispose();
    disposeQuarrelDetail(this.quarrelDetail);
    this.quarrelPrototype?.traverse(n=>{if(n.isMesh)n.geometry?.dispose();});
    this.drawBurnZones([],Infinity);this.burnRoot.removeFromParent();
    this.warmTerminalGroup?.traverse(node=>{if(node.isMesh)node.material.dispose();});this.warmTerminalGroup=null;
    this.drawTerminalHalos(Infinity);
    this.haloRoot.removeFromParent();
    this.trailRoot.removeFromParent();
    this.wreckRoot.removeFromParent();
    for(const mesh of [...this.wreckSmoke,...this.wreckBurst])mesh.material.dispose();
    for(const puff of this.smokePuffs)puff.material.dispose();
    for(const flame of this.trailFlames)flame.material.dispose();
    this.smokeGeometry.dispose();this.trailFlameGeometry.dispose();
    this.group.removeFromParent();this.mixer?.stopAllAction();this.model?.traverse(o=>{if(o.isMesh){o.geometry?.dispose();for(const mat of [o.material].flat())mat?.dispose();}});}
}
