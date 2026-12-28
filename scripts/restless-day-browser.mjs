// Real Chrome/Three.js/LocalHost acceptance with explicitly STAGED warps.
// Terrain walking and combat engine are live; assisted warps and injected
// structure damage are never represented as player-achieved siege victories.
import { RESTLESS_DAY_RULES } from '../shared/sim/restlessDayMode.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const base=(process.env.SIEGE_BROWSER_URL??'http://127.0.0.1:3001').replace(/\/$/,'');
const output='output/playwright/restless-day';
await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'ss-restless-'));
const chrome=spawn(process.env.CHROME_BIN??'chromium',['--headless=new','--no-sandbox',
 '--disable-dev-shm-usage','--enable-unsafe-swiftshader','--remote-allow-origins=*',
 '--window-size=1280,800','--remote-debugging-port=9266','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const pending=new Map(),errors=[];let ws,seq=0,stage='startup';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,name,attempts=160){stage=name;let last;
 for(let i=0;i<attempts;i++){try{const v=await fn();if(v)return v;}catch(e){last=e;}
 await sleep(120);}throw Error('Chrome timed out: '+name+(last?' '+last.message:''));}
function send(method,params={}){const id=++seq;const p=new Promise((resolve,reject)=>{
 const t=setTimeout(()=>{pending.delete(id);reject(Error(method+' timed out'));},45000); // (CI draws in software: one picture can take many seconds there)
 pending.set(id,{resolve:x=>{clearTimeout(t);resolve(x);},reject:e=>{clearTimeout(t);reject(e);}});
});ws.send(JSON.stringify({id,method,params}));return p;}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
 return r.result?.value;}
async function shot(file){const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(output+'/'+file+'.png',Buffer.from(r.data,'base64'));}
// Staged climbs test the ladder, not a fight: defenders now come for a man on their wall (7a4fa01b), and on a slow
// CI Chrome they arrive mid-climb and shove him off his line. Any defender bot near him goes back to its own spawn.
const clearDefenders=`window.__restlessClear=()=>{const r=window.__ssRuntime,room=r.socket.local.room,me=room.players.get(r.playerId);
 room.players.forEach((p)=>{if(p.actorKind!=='bot'||p.team===me.team||!p.alive)return;
  if(Math.hypot(p.position.x-me.position.x,p.position.z-me.position.z)>14)return;
  const s=room.initialSpawnFor(p,0,r.socket.serverNow());p.position={x:s.x,y:s.y,z:s.z};p.velocity={x:0,y:0,z:0};});};`;
// One staged use of ladder-a: the knight stood at a spot, the ladder as the step before left it, and a real press of
// Interact. The match goes on around it, and on a slow Chrome many seconds of it pass between two steps: a bot may have
// shouldered the ladder or thrown it down from the wall by then. So each try sets both again, until the room says done.
async function useLadder({at,yaw,ladder,done,name}){
 const press=`(async()=>{const {setDownRestlessLadder}=await import('/shared/sim/restlessDayMode.mjs');
  const r=window.__ssRuntime,room=r.socket.local.room,me=room.players.get(r.playerId),l=room.restlessDay.ladders.find(x=>x.id==='ladder-a');
  const done=${done};if(done(l,me))return true;
  const want=${JSON.stringify(ladder)},holder=l.holderId&&room.players.get(l.holderId);
  if(holder&&(holder!==me||want.state!=='carrying'))setDownRestlessLadder(room,holder,r.socket.serverNow());
  if(want.state!=='carrying')Object.assign(l,want,{holderId:null},want.position?{position:{...want.position}}:{});
  const at=${JSON.stringify(at)}??{x:l.position.x,y:l.position.y??0,z:l.position.z};
  // (knocked out of his hands: it lies at his feet, this press shoulders it, and the next sets it up)
  if(want.state==='carrying'&&l.holderId!==me.id)Object.assign(l,{state:'available',wall:null,holderId:null,position:{...at}});
  r.input.enabled=true;r.input.pointerLocked=true;
  me.position={...at};me.velocity={x:0,y:0,z:0};me.yaw=${yaw};
  if(r.localState){r.localState.position={...at};r.localState.velocity={x:0,y:0,z:0};}
  r.input.interact();return false;})()`;
 stage=name;
 for(let attempt=0;attempt<12;attempt++){
  await evaluate(press);
  for(let i=0;i<12;i++){await sleep(120);if(await evaluate(`(()=>{const r=window.__ssRuntime,room=r.socket.local.room;return (${done})(room.restlessDay.ladders.find(x=>x.id==='ladder-a'),room.players.get(r.playerId));})()`))return;}
 }
 throw Error('Interact never landed: '+name+' '+JSON.stringify(await evaluate(state)));
}
const state=`(()=>{const r=window.__ssRuntime,s=r?.latestSnapshot,p=s?.players?.find(a=>a.id===r.playerId);
 return {room:s?.roomState,mode:s?.mode,world:s?.worldId,renderer:r?.world?.constructor?.name,
  players:s?.players?.length,player:p?{position:p.position,team:p.team,alive:p.alive,carrying:p.restlessCarrying}:null,
  phase:s?.modeState?.phase,renowner:s?.modeState?.renowner?.health,
  ladders:s?.modeState?.ladders?.map(x=>({id:x.id,state:x.state,wall:x.wall,health:x.health,replaces:x.replaces})),
  ram:!!s?.soFistication,ballista:!!s?.bibyeBallista,deadline:s?.modeState?.deadline,
  outcome:s?.finishReason,attackerSleeping:s?.players?.filter(p=>p.team==='ATTACKERS'&&p.restlessAsleep).length??0};
})()`;
try{
 const page=await until(async()=>{const r=await fetch('http://127.0.0.1:9266/json/list');return (await r.json()).find(p=>p.type==='page');},'Chrome CDP',500);
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((yes,no)=>{ws.onopen=yes;ws.onerror=no;});
 ws.onmessage=e=>{const x=JSON.parse(String(e.data));
 if(x.method==='Runtime.exceptionThrown')errors.push(x.params?.exceptionDetails?.exception?.description??x.params?.exceptionDetails?.text);
 const p=pending.get(x.id);if(!p)return;pending.delete(x.id);if(x.error)p.reject(Error(x.error.message));else p.resolve(x.result);};
 await send('Runtime.enable');await send('Page.enable');
 // (RESTLESS_CPU_THROTTLE=10: a CI-slow Chrome on a fast machine, to reproduce its timing locally)
 const throttle=Number(process.env.RESTLESS_CPU_THROTTLE??0);if(throttle>1)await send('Emulation.setCPUThrottlingRate',{rate:throttle});
 await send('Page.navigate',{url:base+'/?debug'});
 await until(()=>evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"),'main menu');
 await evaluate("document.querySelector('#player-name').value='Restless Browser Test';document.querySelector('#breakthrough-button').click()");
 await until(()=>evaluate("!document.querySelector('#breakthrough-menu').classList.contains('hidden')"),'Modes of Mettle menu');
 await evaluate("document.querySelector('[data-mettle-mode=RESTLESS_DAY]').click()");
 assert.equal(await evaluate("document.querySelector('#breakthrough-scenario-subtitle').textContent"),'RESTLESS DAY');
 await shot('01-mode-selection');
 await evaluate("document.querySelector('#breakthrough-play-bots').click()");
 const entered=await until(async()=>{const s=await evaluate(state);
  return s.room==='PLAYING'&&s.renderer==='RestlessDayRenderer'&&s.players===10?s:null;},'real 5v5 Restless Day with Three.js',240);
 assert.equal(entered.mode,'RESTLESS_DAY');
 assert.equal(entered.world,'restless-day');
 assert.equal(entered.ladders.length,2);
 assert.equal(entered.renowner,RESTLESS_DAY_RULES.renownerHP);
 assert.equal(entered.ballista,true);
 assert.equal(entered.ram,true,'native SO-FIST-ICATION did not spawn at the emplacement');
 await shot('02-5v5-real-map');
 // Bots move in game time, so sample over game time: 1.75 s of the room's own ticks (the local host steps 1/30 s a
 // tick, however slowly a throttled CI Chrome runs them), with a generous wall-clock ceiling in case the room stops.
 // Bots frozen in place still fail: the ticks pass and nobody has moved.
 const botSample="(()=>{const room=window.__ssRuntime.socket.local.room;return {tick:room.tickNumber,"+
  "bots:[...room.players.values()].filter(p=>p.actorKind==='bot'&&p.alive).map(p=>({id:p.id,x:p.position.x,z:p.position.z}))};})()";
 const sampleA=await evaluate(botSample);
 const ticks=Math.round(1.75*30);
 const sampleB=await until(async()=>{const b=await evaluate(botSample);return b.tick-sampleA.tick>=ticks?b:null;},
  `room advancing ${ticks} ticks (1.75 s of game time)`,500);
 const moved=sampleB.bots.filter(p=>{const a=sampleA.bots.find(q=>q.id===p.id);return a&&Math.hypot(p.x-a.x,p.z-a.z)>.25;});
 assert.ok(moved.length>=1,`at least one live bot should be moving (none of ${sampleB.bots.length} moved over ${sampleB.tick-sampleA.tick} ticks)`);
 // Stage the local knight beside its real initial ladder. Only positioning is
 // assisted; pickup and placement go through the actual Interact input path.
 // (the attacking bots shoulder both ladders within seconds: one carrying ladder-a sets it down, by the mode's own rule)
 await evaluate(clearDefenders+'window.__restlessKeep=setInterval(()=>window.__restlessClear(),35);true');
 const inHand="(l,me)=>l.holderId===me.id";
 await useLadder({at:null,yaw:Math.PI,ladder:{state:'available',wall:null},done:inHand,name:'ladder pickup through real Interact'});
 await shot('03-ladder-carried');
 await useLadder({at:{x:-6,y:0,z:-31},yaw:Math.PI,ladder:{state:'carrying'},done:"l=>l.state==='deployed'&&l.wall===0",name:'outer ladder deployed'});
 const outer=await evaluate("window.__ssRuntime.socket.local.room.restlessDay.ladders.find(l=>l.id==='ladder-a').position");
 await shot('04-ladder-deployed');
 // Movement packets are genuine; this walks up the live 30Hz server ramp.
 await evaluate("(()=>{const r=window.__ssRuntime;r.input.keys.add('KeyW');r.input.yaw=Math.PI;window.__restlessDrive=setInterval(()=>{window.__restlessClear();r.socket.send({type:'input',forward:1,right:0,jump:false,sprint:false,yaw:Math.PI});},35);return true;})()");
 const climbed=await until(async()=>{const s=await evaluate(state);
  return s.player?.position.z>-23.8&&s.player?.position.y>5.45?s:null;
 },'player climbs outer incline and reaches walkable wall top',105);
 await evaluate("clearInterval(window.__restlessDrive);window.__ssRuntime.input.keys.delete('KeyW');window.__ssRuntime.socket.send({type:'input',forward:0,right:0,yaw:Math.PI});true");
 assert.ok(climbed.player.position.z>-23.8,'a real player did not exit the lower ladder onto the battlement');
 assert.ok(climbed.player.position.y>5.45,'the real player failed to reach battlement height');
 await shot('05-real-outer-climb');
 // Stage a wall-top retrieval and second-wall carry to isolate that lifecycle.
 await evaluate('window.__ssRuntime.socket.local.room.restlessDay.phase=1;true');
 await useLadder({at:{x:-6,y:6,z:-24},yaw:0,ladder:{state:'deployed',wall:0,position:outer},done:inHand,name:'retrieve ladder from battlement'});
 await useLadder({at:{x:-6,y:0,z:14},yaw:Math.PI,ladder:{state:'carrying'},done:"l=>l.state==='deployed'&&l.wall===1",name:'second curtain deployed'});
 await shot('06-inner-curtain');
 await evaluate(`(()=>{const r=window.__ssRuntime,a=r.socket.local.room.players.get(r.playerId);
  a.position={x:-6,y:0,z:14};a.velocity={x:0,y:0,z:0};a.yaw=Math.PI;
  if(r.localState){r.localState.position={...a.position};r.localState.velocity={x:0,y:0,z:0};}
  r.input.keys.add('KeyW');r.input.yaw=Math.PI;window.__restlessClear();
  window.__restlessDrive=setInterval(()=>{window.__restlessClear();r.socket.send({type:'input',forward:1,right:0,jump:false,sprint:false,yaw:Math.PI});},35);
  return true;})()`);
 const innerClimbed=await until(async()=>{const s=await evaluate(state);
  return s.player?.position.z>22.6&&s.player?.position.y>6.4?s:null;
 },'player climbs inner incline and exits onto second battlement',105);
 await evaluate("clearInterval(window.__restlessDrive);window.__ssRuntime.input.keys.delete('KeyW');window.__ssRuntime.socket.send({type:'input',forward:0,right:0,yaw:Math.PI});true");
 await evaluate('clearInterval(window.__restlessKeep);true');
 await shot('06b-inner-battlement-climb');
 await until(()=>evaluate('Boolean(window.__ssRuntime.world.renowner?.sculpture)'),'the Rightful Renowner stands');
 // Sample the production renderer at exact contact timestamps, without
 // choosing a hit or awarding a victory on the client.
 const bladeProof=await evaluate(`(async()=>{
   const {Vector3}=await import('three');
   const {restlessRenownerBlade}=await import('/shared/worlds/renownerGeometry.mjs');
   const r=window.__ssRuntime, v=r.world.renowner, state=r.latestSnapshot.modeState.renowner;
   if(r.structuresRenderer.entries.some(entry=>entry.def.profile==='renowner'))
     throw Error('A generic structure mesh covers the authored Renowner');
   const camera=r.camera.clone();camera.position.set(8,5.4,44);camera.fov=42;camera.updateProjectionMatrix();camera.lookAt(0,3.9,55);
   // The steel's own lowest point, down the sword's own axis (the hilt is where the host holds it).
   v.sword.updateWorldMatrix(true,true);
   const tip=new Vector3(0,Infinity,0),point=new Vector3(),toSword=v.sword.matrixWorld.clone().invert();
   v.sword.traverse(node=>{const at=node.geometry?.getAttribute('position');if(!at)return;
     if(node.geometry.morphAttributes.position?.length||node.isSkinnedMesh)throw Error('Combat sword must be rigid');
     for(let i=0;i<at.count;i++){point.fromBufferAttribute(at,i).applyMatrix4(node.matrixWorld).applyMatrix4(toSword);if(point.y<tip.y)tip.copy(point);}});
   const proofs=[];
   for(const type of ['downstroke','sweep']){
     const now=100, sample={...state,yaw:Math.PI,attack:{type,startedAt:98.95,contactAt:100}};
     // (played from its wind-up, as a match plays it)
     for(let t=98.95;t<now;t+=1/30)v.restless(t,sample);
     v.restless(now,sample);
     const segment=restlessRenownerBlade(sample,now);
     const grip=v.sword.getWorldPosition(new Vector3());
     const drawn=v.sword.localToWorld(tip.clone());
     r.renderer.render(r.scene,camera);
     proofs.push({type,gripError:grip.distanceTo(new Vector3(...segment.a)),
       tipError:drawn.distanceTo(new Vector3(...segment.b)),image:r.renderer.domElement.toDataURL()});
   }
   v.restless(r.socket.serverNow(),state);
   return proofs;
 })()`);
 for(const row of bladeProof){
   assert.ok(row.gripError<.02&&row.tipError<.02, `rendered steel diverged from contact segment: ${JSON.stringify({...row,image:null})}`);
   await writeFile(output+'/06c-renowner-'+row.type+'.png',Buffer.from(row.image.split(',')[1],'base64'));
   delete row.image;
 }

 // Structural damage is a staged authority assertion, not a player's sword hit.
 const destroyed=await evaluate(`(async()=>{const r=window.__ssRuntime,room=r.socket.local.room;
  const {damageStructure}=await import('/shared/sim/structures.mjs');
  const ok=damageStructure(room,'rightful-renowner',99999,r.playerId,'sword',r.socket.serverNow(),{raw:true});
  return {ok,state:room.state,team:room.winnerTeam,reason:room.finishReason};
 })()`);
 assert.equal(destroyed.ok,true);assert.equal(destroyed.reason,'renowner-destroyed');
 await until(()=>evaluate('window.__ssRuntime.world.renowner.group.visible===false'),'destroyed authored statue hidden');
 await shot('07-staged-pre-sundown-surrender');
 await evaluate("(()=>{const r=window.__ssRuntime;const room=r.socket.local.room;room.startMatch(r.socket.serverNow());return true;})()");
 await until(async()=>{const s=await evaluate(state);return s.room==='PLAYING'&&s.renowner===RESTLESS_DAY_RULES.renownerHP?s:null;},'authoritative rematch resets monument');
 // Two broken ladders recover by authoritative timer, not an invented third item.
 const recovery=await evaluate(`(async()=>{const r=window.__ssRuntime,room=r.socket.local.room;
  const {damageRestlessLadder,restlessnessStep,RESTLESS_DAY_RULES}=await import('/shared/sim/restlessDayMode.mjs');
  const now=r.socket.serverNow(),def=[...room.players.values()].find(p=>p.team==='DEFENDERS');
  for(const l of room.restlessDay.ladders)damageRestlessLadder(room,l.id,9999,def.id,now);
  const broken=room.restlessDay.ladders.every(l=>l.state==='broken');
  restlessnessStep(room,1/30,now+RESTLESS_DAY_RULES.replaceSec+.01);
  return {broken,recovered:room.restlessDay.ladders.every(l=>l.state==='available'),
   replacements:room.restlessDay.ladders.map(l=>l.replaces)};
 })()`);
 assert.equal(recovery.broken,true);assert.equal(recovery.recovered,true);
 await shot('08-ladder-recovery');
 // Accelerate ONLY the authoritative deadline to test exact sundown.
 const sundown=await evaluate(`(()=>{const r=window.__ssRuntime,room=r.socket.local.room,now=r.socket.serverNow();
  room.restlessDay.deadline=now;room.tick(now);
  return {state:room.state,team:room.winnerTeam,reason:room.finishReason,
   sleeping:[...room.players.values()].filter(p=>p.team==='ATTACKERS'&&p.restlessAsleep).length};})()`);
 assert.equal(sundown.reason,'sundown');assert.equal(sundown.sleeping,5);
 await shot('09-staged-sundown');
 await writeFile(output+'/result.json',JSON.stringify({entered,climbed,innerClimbed,botMoved:moved.length,bladeProof,destroyed,recovery,sundown,errors},null,2));
 if(errors.length)throw Error('Browser exceptions: '+errors.slice(0,4).join(' / '));
 console.log('[RESTLESS DAY BROWSER ACCEPTED]',JSON.stringify({actors:entered.players,botMoved:moved.length,climbed:climbed.player.position,recovery,sundown}));
}catch(e){
 await evaluate("if(window.__restlessDrive)clearInterval(window.__restlessDrive);true").catch(()=>{});
 console.error('[RESTLESS DAY BROWSER FAILED]',stage,e.stack??String(e));
 if(ws)await shot('failure').catch(()=>{});
 await writeFile(output+'/failure.json',JSON.stringify({stage,error:String(e),exceptions:errors},null,2));
 throw e;
}finally{ws?.close();chrome.kill('SIGTERM');await sleep(500);await rm(profile,{recursive:true,force:true}).catch(()=>{});}
