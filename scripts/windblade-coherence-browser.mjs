// Browser-native acceptance: Three.js comes from Castleward's import map.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {createGameServer} from '../server/src/server.mjs';
import {launchAcceptanceChrome} from './acceptance-chrome.mjs';
import {CdpClient} from './browser-cdp.mjs';

const out='output/playwright/windblade-coherence';
await mkdir(out,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'castleward-gale-coherence-'));
const game=createGameServer({host:'127.0.0.1',port:0});
let chrome,cdp;
async function evaluate(expression){
  const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  return r.result?.value;
}
async function poll(fn,what,timeout=35000){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){if(await fn().catch(()=>false))return;await sleep(120);}
  throw Error('Timed out: '+what);
}
try{
  await game.start();
  const url='http://127.0.0.1:'+game.address().port;
  chrome=launchAcceptanceChrome(process.env.CHROME_BIN??'chromium',profile,join(out,'chrome.log'),{width:1100,height:730});
  const target=await chrome.target();
  cdp=new CdpClient(target.webSocketDebuggerUrl);
  await cdp.connect();await cdp.send('Page.enable');await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate',{url:url+'/?debug'});
  await poll(()=>evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"),
    'Castleward browser modules loaded');
  const source=[
    '(async()=>{',
    "const THREE=await import('three');",
    "const {swordWave,OneHitLiveEffects}=await import('/client/game/OneHitLiveEffects.mjs');",
    "const {DisasterElementEffects}=await import('/client/game/DisasterElementEffects.mjs');",
    "const {makeWakeVisual,updateWakeVisual,disposeWakeVisual}=await import('/client/game/disasterWakeGeometry.mjs');",
    'const variants=[{},{gale:1},{gale:2},{gale:2,lightning:2},{gale:2,fire:2,frost:2,steel:2}];',
    'const proofs=[];',
    'for(const tiers of variants){',
    'const wave=swordWave(tiers),body=wave.children[0],wake=body.children[0],edge=body.children[1];',
    "const xyz=wake.geometry.getAttribute('position'),rgba=wake.geometry.getAttribute('color');",
    'const front=18*8,back=front+7,otherSide=37*8+front;',
    'const passes={',
    "oneMembrane:body.children.length===2&&wake.name==='Windblade continuous pressure wake'&&edge.name==='Windblade leading pressure front',",
    'rgba:rgba.itemSize===4,',
    'connected:xyz.count===2*37*8&&wake.geometry.index.count===2*36*7*6,',
    'noGap:[...Array(36)].every((_,i)=>{const a=(i+1)*8,b=i*8;return Math.hypot(xyz.getX(a)-xyz.getX(b),xyz.getY(a)-xyz.getY(b),xyz.getZ(a)-xyz.getZ(b))<.2;}),',
    'fades:[...Array(37)].every((_,i)=>rgba.getW(i*8)>=rgba.getW(i*8+7)),',
    'growsBack:xyz.getZ(back)<xyz.getZ(front)-.9,',
    'horizontal:Math.abs(xyz.getX(36*8)-xyz.getX(0))>1.7&&Math.abs(xyz.getY(front))<.15,',
    'vault:xyz.getY(front+3)>.2&&xyz.getY(otherSide+3)<-.2,',
    'matchesRealRadius:Math.abs(xyz.getX(36*8)-.9)<.01&&Math.abs(body.scale.x-((tiers.fire??0)?1.85/.9:1))<1e-6,',
    'transparent:!wake.material.depthWrite&&!edge.material.depthWrite,',
    '};',
    'if(tiers.gale===2){passes.lime=rgba.getY(front+5)>rgba.getX(front+5)*1.05;',
    'passes.leadingBright=rgba.getW(front)>rgba.getW(front+5);passes.vanishes=rgba.getW(back)<.001;}',
    'proofs.push({tiers,passes});',
    'wave.traverse(o=>{o.geometry?.dispose?.();o.material?.dispose?.();});',
    '}',
    'const scene=new THREE.Scene(),wave=swordWave({gale:2,lightning:2});',
    'scene.add(wave);wave.position.set(3,2,-4);',
    'const effects=new DisasterElementEffects(scene);effects.clock=1;',
    "effects.waveBody({id:'coherent-gale',tiers:{gale:2,lightning:2},direction:{x:0,y:0,z:1}},wave,.05);",
    'const parented=effects.bolts.length>=2&&effects.bolts.every(x=>x.mesh.parent===wave);',
    'const bolt=effects.bolts[0]?.mesh,position=new THREE.Vector3();',
    'const pre=bolt?.getWorldPosition(position.clone());',
    'wave.position.x+=4;wave.position.y+=1;wave.updateWorldMatrix(true,true);',
    'const post=bolt?.getWorldPosition(position.clone());',
    'const tracks=parented&&Math.abs(post.x-pre.x-4)<1e-5&&Math.abs(post.y-pre.y-1)<1e-5;',
    // Inspect the ACTUAL THREE geometry: the thick sky bolt must pass through
    // the airborne Gale explosion and keep descending to the terrain / void.
    'const visualProofs=[];',
    'for(const destination of [{label:"ground",lightningGroundPoint:{x:7,y:0,z:2}},{label:"void",lightningVoidPoint:{x:7,y:-230,z:2}}]){',
    'const before=effects.bolts.length;',
    'effects.impact({type:"oneHitImpact",impactId:"long-sky-"+destination.label,point:{x:7,y:160,z:2},form:"aerial",groundBlast:false,tiers:{gale:2,lightning:1},radius:2.2,direction:{x:1,y:0,z:0},...destination});',
    'const added=effects.bolts.slice(before),main=added[0]?.mesh,positions=main?.geometry.getAttribute("position");',
    'const ys=positions?Array.from({length:positions.count},(_,i)=>positions.getY(i)):[];',
    'const lowest=Math.min(...ys),highest=Math.max(...ys);',
    'visualProofs.push({kind:destination.label,boltCount:added.length,lowest,highest,passes:{',
    'startsAbove:highest>=174.8,',
    'crossesExplosion:ys.some(y=>Math.abs(y-160)<.05),',
    'descendsToEndpoint:lowest<=(destination.label==="ground"?.2:-229.8),',
    'singleMainRibbon:added.length===8&&positions.count>160,',
    '}});',
    '}',
    'const wakeTiers={gale:2,frost:1,fire:2,lightning:2,steel:2};',
    'const frosted=makeWakeVisual(wakeTiers),trailPoints=[{x:0,y:18,z:0},{x:7,y:18,z:0},{x:14,y:23,z:-2}];',
    'updateWakeVisual(frosted,{trailPoints,tiers:wakeTiers,radius:1.85},1);',
    'const sheets=frosted.userData.wakeLayers,mesh=sheets[0]?.mesh,attr=mesh?.geometry.getAttribute("position");',
    'const heights=attr?Array.from({length:attr.count},(_,i)=>attr.getY(i)):[];',
    'const diameter=attr?Math.hypot(attr.getX(0)-attr.getX(5),attr.getY(0)-attr.getY(5),attr.getZ(0)-attr.getZ(5)):0;',
    'const vivid=mesh.material.uniforms.uStrength.value;',
    'const beforeMotes=sheets[0].motes.geometry.getAttribute("position").getX(0);',
    'updateWakeVisual(frosted,{trailPoints,tiers:wakeTiers,radius:1.85},1,.35);',
    'const afterMotes=sheets[0].motes.geometry.getAttribute("position").getX(0);',
    'const lightningLayer=sheets.find(x=>x.element==="lightning");',
    'const wakeProof={fiveDistinctElements:sheets.length===5,threeDimensional:Math.max(...heights)>22&&Math.min(...heights)<19,',
    'wideOuterSheet:diameter>3.3&&diameter<3.5,connected:sheets.every(x=>x.mesh.geometry.index.count>=120),',
    'curvedVolume:sheets.every(x=>x.mesh.geometry.getAttribute("position").count===33),',
    'visible:sheets.every(x=>x.mesh.visible&&x.motes.visible),',
    'crackles:lightningLayer.arcs.geometry.drawRange.count>0,animatedMotes:Math.abs(afterMotes-beforeMotes)>.001};',
    'const moved=trailPoints.map(p=>({...p}));moved[1].y+=2;',
    'const oldHeight=mesh.geometry.getAttribute("position").getY(11);',
    'updateWakeVisual(frosted,{trailPoints:moved,tiers:wakeTiers,radius:1.85},1,.4);',
    'wakeProof.pathUpdatesWithoutNewPoints=Math.abs(mesh.geometry.getAttribute("position").getY(11)-oldHeight)>1;',
    'updateWakeVisual(frosted,{trailPoints:moved,tiers:wakeTiers,radius:1.85},.4,.5);',
    'wakeProof.fades=mesh.material.uniforms.uStrength.value<vivid;',
    'const live=new OneHitLiveEffects(new THREE.Scene());',
    'const steelWake={id:"steel-lifetime",trail:true,steelLocked:true,tiers:wakeTiers,trailPoints,radius:1.85,bornAt:7,activeAt:7,until:8};',
    'const tick=(time,fields=[])=>live.update(.05,{serverTime:time,oneHitFields:fields},time);',
    'tick(7.9,[steelWake]);',
    'const steelMesh=live.wakeTrails.get(steelWake.id);',
    'const fullBefore=steelMesh?.userData.wakeLayers[0].mesh.material.uniforms.uStrength.value;',
    'tick(8.01);',
    'const lingering=live.wakeTrails.get(steelWake.id)===steelMesh;',
    'tick(8.06);',
    'const fading=steelMesh.userData.wakeLayers[0].mesh.material.uniforms.uStrength.value;',
    'for(let i=0;i<8;i++)tick(8.11+i*.05);',
    'const fullyGone=!live.wakeTrails.has(steelWake.id);',
    'const halfWake={...steelWake,id:"half-lifetime",steelLocked:false,tiers:{...wakeTiers,steel:1}};',
    'tick(7.9,[halfWake]);const halfSeen=live.wakeTrails.has(halfWake.id);',
    'tick(8.01);const halfGone=!live.wakeTrails.has(halfWake.id);',
    'wakeProof.steelFadeAfterExpiry=fullBefore===1&&lingering&&fading<1&&fading>0&&fullyGone;',
    'wakeProof.noHalfSteelGhost=halfSeen&&halfGone;',
    'live.dispose();',
    'disposeWakeVisual(frosted);',
    'effects.dispose();wave.traverse(o=>{o.geometry?.dispose?.();o.material?.dispose?.();});',
    'return {proofs,parented,tracks,visualProofs,wakeProof};',
    '})()'
  ].join('\n');
  const evidence=await evaluate(source);
  assert.deepEqual(evidence.proofs.flatMap(x=>Object.entries(x.passes)
    .filter(([,value])=>!value).map(([key])=>JSON.stringify(x.tiers)+': '+key)),[]);
  assert.ok(evidence.parented&&evidence.tracks,'Lightning filaments travel with the wave');
  assert.deepEqual(evidence.visualProofs.flatMap(x=>Object.entries(x.passes)
    .filter(([,ok])=>!ok).map(([k])=>x.kind+': '+k)),[],
    'Gale+Lightning main bolt is continuous above/explosion/below even over bottomless void');
  assert.deepEqual(Object.entries(evidence.wakeProof)
    .filter(([,passes])=>!passes).map(([name])=>name),[],
    'Frost+Gale leaves a visible colored 3D ribbon along real projectile travel');
  await writeFile(join(out,'result.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log('[WINDBLADE COHERENCE PASS]',JSON.stringify({variants:evidence.proofs.length,lightningAttached:evidence.parented}));
}catch(error){
  console.error('[WINDBLADE COHERENCE FAIL]',error.stack);
  process.exitCode=1;
}finally{
  cdp?.close();chrome?.child?.kill('SIGTERM');
  await game.stop().catch(()=>{});await sleep(350);
  await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
