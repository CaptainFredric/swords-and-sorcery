// Actual Chrome/DOM/LocalHost Practice acceptance: summons hostile pilots through
// visible controls, then reads only replicated authoritative machine snapshots.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const base=(process.env.SIEGE_BROWSER_URL??'http://127.0.0.1:3001').replace(/\/$/,'');
const profile=await mkdtemp(join(tmpdir(),'ss-siege-chrome-'));
const out='output/playwright/practice-hostile-siege';
await mkdir(out,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN??'chromium',[
 '--headless=new','--no-sandbox','--disable-dev-shm-usage',
 '--enable-unsafe-swiftshader','--remote-allow-origins=*','--window-size=1280,800',
 '--remote-debugging-port=9249','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const pending=new Map(),exceptions=[];let ws,seq=0,stage='startup';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label,attempts=90){
 stage=label;
 for(let i=0;i<attempts;i++){
  try{const value=await fn();if(value)return value;}catch(e){if(i===attempts-1)throw e;}
  await sleep(140);
 }
 throw Error('Timed out: '+label);
}
async function send(method,params={}){
 const id=++seq;
 const response=new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{pending.delete(id);reject(Error('CDP '+method+' timeout'));},30000);
  pending.set(id,{resolve:v=>{clearTimeout(timeout);resolve(v);},reject:e=>{clearTimeout(timeout);reject(e);}});
 });
 ws.send(JSON.stringify({id,method,params}));return response;
}
async function evalInBrowser(expression){
 const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(r.exceptionDetails)throw Error(r.exceptionDetails.text);
 return r.result?.value;
}
async function snap(){return evalInBrowser(`(() => {
 const s=window.__ssRuntime?.latestSnapshot;
 const ops=s?.players?.filter(p=>p.practiceSiegeOperator).map(p=>({
  id:p.id,name:p.name,machine:p.practiceSiegeOperator.machine,
  difficulty:p.practiceSiegeOperator.difficulty,health:p.health,alive:p.health>0}));
 const live=window.__ssRuntime?.socket?.local?.room;
 const actorIds=s?.players?.map(p=>({id:p.id,kind:p.actorKind,operator:p.practiceSiegeOperator??null}))??[];
 const ballistaPilot=live?.players?.get(s?.bibyeBallista?.operatorId);
 return {room:s?.roomCode,mode:s?.mode,roomState:s?.roomState,ops,actorIds,actualPilot:ballistaPilot?{id:ballistaPilot.id,
  operator:ballistaPilot.practiceSiegeOperator,alive:ballistaPilot.alive}:null,
  ballista:s?.bibyeBallista,
  ram:s?.soFistication,flight:s?.fightFlight,dragoon:s?.dragOon,
  me:window.__ssRuntime?.localAuth?{alive:window.__ssRuntime.localAuth.alive,health:window.__ssRuntime.localAuth.health,
   position:window.__ssRuntime.localAuth.position,yaw:window.__ssRuntime.localAuth.yaw,maxHealth:window.__ssRuntime.localAuth.maxHealth}:null,
  spawn:live?.world?.spawnPoints?.[0]??null,
  hostileStatus:document.querySelector('#practice-hostile-status')?.textContent,
  rejections:window.__practiceRejections??[]};
})()`);}
async function shot(name){
 const img=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(out+'/'+name+'.png',Buffer.from(img.data,'base64'));
}
const record={};
try{
 const target=await until(async()=>{const r=await fetch('http://127.0.0.1:9249/json/list');return (await r.json()).find(x=>x.type==='page');},'Chrome remote debugging',430);
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 ws.onmessage=e=>{
  const msg=JSON.parse(String(e.data));
  if(msg.method==='Runtime.exceptionThrown')exceptions.push(msg.params?.exceptionDetails?.text??'exception');
  const task=pending.get(msg.id);if(!task)return;pending.delete(msg.id);
  if(msg.error)task.reject(Error(msg.error.message));else task.resolve(msg.result);
 };
 await send('Page.enable');await send('Runtime.enable');
 await send('Page.navigate',{url:base+'/?debug'});
 await until(()=>evalInBrowser("document.querySelector('#loading-veil')?.classList.contains('done')"),'loaded Castleward menu',180);
 await evalInBrowser("document.querySelector('#player-name').value='Siege probe';document.querySelector('#armory-button').click()");
 await until(()=>evalInBrowser("Boolean(document.querySelector('#armory-ultimates [data-ultimate=one_hit_of_wonders]'))"),'One Hit Armory option');
 await evalInBrowser("document.querySelector('#armory-ultimates [data-ultimate=one_hit_of_wonders]').click();document.querySelector('#armory-equip-btn')?.click();document.querySelector('#armory-back').click();document.querySelector('#solo-button').click()");
 await until(()=>evalInBrowser("Boolean(document.querySelector('#practice-mode')&&!document.querySelector('#practice-mode').disabled)"),'solo Practice entry');
 await evalInBrowser("document.querySelector('#practice-mode').click();document.querySelector('#solo-launch').click()");
 await until(async()=>{const s=await snap();return s?.mode==='PRACTICE'&&s?.room&&s?.roomState==='PLAYING';},'real local Practice session',160);
 // Commands the room refuses come back as socket errors; keep them as evidence.
 await evalInBrowser("window.__practiceRejections=[];window.__ssRuntime.socket.on('error',m=>window.__practiceRejections.push(m?.message??String(m)))");
 // The same controls must be usable from Pause and restored to their HUD parent
 // when returning to the arena. No duplicate panel, IDs, or event handlers.
 await evalInBrowser("window.__ssRuntime.onPause()");
 const mainMenu=await until(()=>evalInBrowser(`(() => {
  const menu=document.querySelector('#pause-menu'),button=document.querySelector('#pause-practice');
  return !menu.classList.contains('hidden')&&!button.hidden&&button.offsetParent!==null;
 })()`),'Practice choice visible in Arena Pause');
 assert.equal(mainMenu,true);
 stage='Practice tools inside Arena Pause';
 await evalInBrowser("document.querySelector('#pause-practice').click()");
 const practicePanel=await evalInBrowser(`(() => {
  const menu=document.querySelector('#pause-menu'),panel=document.querySelector('#practice-overlay');
  return {section:!document.querySelector('#pause-practice-section').classList.contains('hidden'),
   parent:panel.parentElement?.id,visible:getComputedStyle(panel).display!=='none',
   inert:panel.inert,expanded:!document.querySelector('#practice-panel-content').classList.contains('hidden'),
   buttonCount:panel.querySelectorAll('button').length};
 })()`);
 assert.equal(practicePanel.section,true);
 assert.equal(practicePanel.parent,'pause-practice-mount');
 assert.equal(practicePanel.visible,true);
 assert.equal(practicePanel.inert,false);
 assert.equal(practicePanel.expanded,true);
 assert.ok(practicePanel.buttonCount>10,'The complete Practice toolset is accessible');
 stage='One Hit settings, presets and authoritative confirmation';
 assert.equal(await evalInBrowser("document.querySelector('#practice-ready-ultimate')===null"),true);
 assert.equal(await evalInBrowser("window.__ssRuntime.localAuth.ultimate"),'one_hit_of_wonders');
 const earnedBeforePreset=await evalInBrowser("window.__ssRuntime.localAuth.prowess");
  assert.ok(earnedBeforePreset>=0&&earnedBeforePreset<=100);
 await evalInBrowser(`(() => {
   const panel=document.querySelector('#practice-one-hit');panel.open=true;
   const gale=panel.querySelector('[data-one-hit-element="gale"]');
   const fire=panel.querySelector('[data-one-hit-element="fire"]');
   gale.value='2';gale.dispatchEvent(new Event('change',{bubbles:true}));
   fire.value='1';fire.dispatchEvent(new Event('change',{bubbles:true}));
 })()`);
 const applied=await until(()=>evalInBrowser(`(() => {
   const s=window.__ssRuntime.latestSnapshot,p=s?.players?.find(p=>p.id===window.__ssRuntime.socket.playerId);
   return p?.practiceOneHit?.stages?.gale===2&&p.practiceOneHit.stages.fire===1&&p.practiceOneHit.stages.frost===0;
 })()`),'authoritative One Hit tier selectors',100).catch(async err=>{
   const diagnostic=await evalInBrowser(`(() => {
     const rt=window.__ssRuntime,s=rt.latestSnapshot,p=s?.players?.find(p=>p.id===rt.socket.playerId);
     return {mode:s?.mode,playerId:rt.socket.playerId,actorId:rt.localAuth?.id,
      ultimate:rt.localAuth?.ultimate,alive:rt.localAuth?.alive,
      practiceOneHit:p?.practiceOneHit,levels:p?.oneHitInfusions,
      actualRoomUltimate:rt.socket.local?.room?.players?.get(rt.localAuth?.id)?.ultimate,
      actualRoomOneHit:rt.socket.local?.room?.players?.get(rt.localAuth?.id)?.practiceOneHit,
      rejection:window.__practiceRejections,
      selectors:[...document.querySelectorAll('#practice-one-hit [data-one-hit-element]')]
        .map(q=>[q.dataset.oneHitElement,q.value]),status:document.querySelector('#practice-one-hit-status')?.textContent};
   })()`);
   console.error('[ONE HIT PRACTICE TIER DIAGNOSTIC]',JSON.stringify(diagnostic));
   throw err;
 });
 assert.equal(applied,true);
 assert.equal(await evalInBrowser("document.querySelector('[data-one-hit-element=gale]').value"),'2');
 await evalInBrowser("document.querySelector('#practice-one-hit-unlimited').click()");
 assert.equal(await until(()=>evalInBrowser(`(() => {
   const s=window.__ssRuntime.latestSnapshot,p=s?.players?.find(p=>p.id===window.__ssRuntime.socket.playerId);
   return p?.practiceOneHit?.enabled===false;
 })()`),'retention checkbox acknowledged'),true);
 await evalInBrowser("document.querySelector('[data-one-hit-preset=full]').click()");
 assert.equal(await until(()=>evalInBrowser(`(() => {
   const s=window.__ssRuntime.latestSnapshot,p=s?.players?.find(p=>p.id===window.__ssRuntime.socket.playerId);
   return p?.practiceOneHit?.stages?.lightning===2&&p.practiceOneHit.stages.frost===2
     &&p.practiceOneHit.enabled===false;
 })()`),'full preset preserves checkbox'),true);
 await shot('one-hit-full-preset');
 await evalInBrowser("document.querySelector('[data-one-hit-preset=simple]').click()");
 assert.equal(await until(()=>evalInBrowser(`(() => {
   const s=window.__ssRuntime.latestSnapshot,p=s?.players?.find(p=>p.id===window.__ssRuntime.socket.playerId);
   return p?.practiceOneHit?.stages?.lightning===0&&p.practiceOneHit.stages.gale===0;
 })()`),'simple preset resets tiers'),true);
 assert.equal(await evalInBrowser("window.__ssRuntime.localAuth.prowess"),earnedBeforePreset, "preset does not grant Prowess");
 await shot('pause-practice-tools');
 await evalInBrowser("document.querySelector('#pause-practice-back').click()");
 assert.equal(await evalInBrowser("document.querySelector('#practice-overlay').inert"),true);
 stage='Practice tools restored to the HUD after Resume';
 await evalInBrowser("document.querySelector('#resume-game').click()");
 const restored=await evalInBrowser(`(() => ({
  menuHidden:document.querySelector('#pause-menu').classList.contains('hidden'),
  parent:document.querySelector('#practice-overlay').parentElement?.id,
  visible:!document.querySelector('#practice-overlay').classList.contains('hidden')
 }))()`);
 assert.deepEqual(restored,{menuHidden:true,parent:'hud',visible:true});
 // Mobile: a touchscreen switches to touch UI on its first touch (main.mjs
 // useTouchUi), which also tells the new touch controls that Practice tools
 // exist. Calling runtime.enableTouch() directly skipped that sync, so the
 // TOOLS button stayed hidden until the next snapshot happened to arrive.
 stage='mobile Practice TOOLS touch button';
 await evalInBrowser("window.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId:726}));window.__ssRuntime.requestPointerLock()");
 assert.equal(await evalInBrowser("document.body.classList.contains('touch-ui')"),true,'first touch switches to touch UI');
 const mobileButton=await evalInBrowser(`(() => {
  const t=window.__ssRuntime.touch,b=t.buttons.practiceTools;
  const pause=document.querySelector('#pause-practice');
  const rect=b.getBoundingClientRect();
  return {available:!b.hidden,visible:getComputedStyle(b).display!=='none',
   width:rect.width,top:rect.top,pauseMenuEntryHidden:getComputedStyle(pause).display==='none'};
 })()`);
 assert.equal(mobileButton.available,true);
 assert.equal(mobileButton.visible,true);
 assert.ok(mobileButton.width>=40,'Practice touch target should be at least 40px');
 assert.equal(mobileButton.pauseMenuEntryHidden,true,'Mobile Practice must not be nested in the Arena Menu');
 // One tap on TOOLS opens the side drawer (4cc5245d), not the Arena Menu,
 // and the panel stays in its HUD home.
 stage='mobile TOOLS tap opens the Practice drawer';
 await evalInBrowser(`(() => {
  const b=window.__ssRuntime.touch.buttons.practiceTools;
  b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',pointerId:727}));
  b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',pointerId:727}));
 })()`);
 const direct=await evalInBrowser(`(() => ({
  menuHidden:document.querySelector('#pause-menu').classList.contains('hidden'),
  drawerOpen:document.querySelector('#practice-overlay').classList.contains('drawer-open'),
  visible:getComputedStyle(document.querySelector('#practice-overlay')).display!=='none',
  expanded:!document.querySelector('#practice-panel-content').classList.contains('hidden'),
  parent:document.querySelector('#practice-overlay').parentElement?.id,
  closeVisible:document.querySelector('#practice-drawer-close')?.offsetParent!=null,
  inert:document.querySelector('#practice-overlay').inert
 }))()`);
 assert.deepEqual(direct,{menuHidden:true,drawerOpen:true,visible:true,expanded:true,
  parent:'hud',closeVisible:true,inert:false});
 await shot('direct-mobile-practice-tools');
 stage='closing the mobile Practice drawer returns to the arena';
 await evalInBrowser("document.querySelector('#practice-drawer-close').click()");
 const directExit=await evalInBrowser(`(() => ({
  menuHidden:document.querySelector('#pause-menu').classList.contains('hidden'),
  drawerOpen:document.querySelector('#practice-overlay').classList.contains('drawer-open'),
  parent:document.querySelector('#practice-overlay').parentElement?.id,
  touchActive:window.__ssRuntime.touch.active
 }))()`);
 assert.deepEqual(directExit,{menuHidden:true,drawerOpen:false,parent:'hud',touchActive:true});
 const skillChoices=await evalInBrowser(`(() => {
  const machine=document.querySelector('#practice-hostile-machine');
  const skill=document.querySelector('#practice-hostile-skill'),out={};
  for(const id of ['bi-bye-llista','so-fist-ication','fight-and-flight','drag-oon']){
    machine.value=id;machine.dispatchEvent(new Event('change',{bubbles:true}));
    out[id]=[...skill.options].map(option=>option.value);
  }
  return out;
 })()`);
 assert.deepEqual(skillChoices['bi-bye-llista'],
   ['auto','boltToTheOccasion','coldHowTouching','lookAroundAndFindOut'],
   'Ballistefan equips only actual Skills; A Sharp Turn stays innate');
 assert.deepEqual(skillChoices['so-fist-ication'],
   ['auto','beatToThePunch','longArmToTheJaw','hellpingHand']);
 assert.deepEqual(skillChoices['fight-and-flight'],
   ['auto','fireAwayRightHere','narrowToOne','doNotStopMyAscension']);
 assert.deepEqual(skillChoices['drag-oon'],['auto','razeThePasture','flightLikeHell','brimmingWithPotential']);
 const choices=[
  ['bi-bye-llista','Ballistefan','ballista'],
  ['so-fist-ication','Sir Uppercuff','ram'],
  ['fight-and-flight','Mr. Donte Shoot','flight'],
  ['drag-oon','Life Removal Service','dragoon']
 ];
 for(const [machine,name,field] of choices){
  // Summoning is refused for a dead player and placed relative to where the
  // player stands. A formidable hostile can kill or displace the idle prober
  // before it is removed (seen when sampling is slow), so start each machine
  // from the start spawn with the visible RESET SELF control.
  stage='RESET SELF before summoning '+name;
  await evalInBrowser("document.querySelector('#practice-reset').click()");
  await until(async()=>{const s=await snap();
   return s.me?.alive&&s.me.health===100&&s.spawn&&Math.hypot(s.me.position.x-s.spawn.x,s.me.position.z-s.spawn.z)<.1;
  },'player alive at the start spawn before '+name,60);
  stage='summon '+name;
  await evalInBrowser(`(() => {const s=document.querySelector('#practice-hostile-machine');s.value=${JSON.stringify(machine)};s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#practice-hostile-difficulty').value='formidable';document.querySelector('#practice-hostile-spawn').click();})()`);
  const first=await until(async()=>{const s=await snap();
   if(s[field]?.operatorId&&!s.ops?.find(p=>p.machine===machine))
     throw Error('Mounted machine has no replicated pilot metadata: '+JSON.stringify({
       operatorId:s[field].operatorId,actorIds:s.actorIds,actualPilot:s.actualPilot}));
   return s.ops?.find(p=>p.machine===machine)&&s[field]?.operatorId?s:false;
  },'authoritative mounted '+name,65);
  assert.equal(first.ops.find(x=>x.machine===machine)?.name,name);
  assert.equal(first[field].operatorId,first.ops.find(x=>x.machine===machine).id);
  await shot('summoned-'+machine);
  let evidence;
  if(field==='ballista'){
   evidence=await until(async()=>{const s=await snap(),b=s.ballista;
    return b&&(b.mode==='DEPLOYED'||b.mode==='DEPLOYING'||b.upperFiredAt!=null||b.mainBoltLoaded===false
     ||Math.hypot(b.x-first.ballista.x,b.z-first.ballista.z)>.25)?s:null;
   },'Ballistefan: real deployment, maneuver or bolt release',120);
  }else if(field==='ram'){
   evidence=await until(async()=>{const s=await snap(),b=s.ram;
    return b&&Math.hypot(b.x-first.ram.x,b.z-first.ram.z)>.5?s:null;
   },'Sir Uppercuff: real wheel-driven movement',120);
  }else if(field==='dragoon'){
   evidence=await until(async()=>{const s=await snap(),b=s.dragoon;
    return b?.flightLikeHell?.active&&!b.grounded&&b.fuel<100&&s.me?.health<100?s:null;
   },'Life Removal Service: airborne inferno inflicts real damage',180);
   assert.equal(evidence.dragoon.skill.id,'flightLikeHell');
   record.dragoonExposure={health:evidence.me.health,maxHealth:evidence.me.maxHealth,fuel:evidence.dragoon.fuel};
  }else{
   evidence=await until(async()=>{const s=await snap(),b=s.flight;
    // Formidable pilots deliberately make low rotor passes. Verify actual
    // powered ascent from this launch surface, not an arbitrary 1 m cruise.
    const airborne=b&&b.mode==='AIRBORNE'&&!b.grounded&&b.rotorPowered&&
     b.y>first.flight.y+.25&&Math.abs(b.rotorAngularVelocity)>0;
    return airborne&&b.flightCharge<100&&b.ammo<18&&b.shotSeq>0?s:null;
   },'Mr. Donte Shoot: actual powered flight and physical repeater firing',160);
  }
  record[machine]={first:{
    id:first[field].id,position:[first[field].x,first[field].y,first[field].z],
    operator:first[field].operatorId},after:{
    position:[evidence[field].x,evidence[field].y,evidence[field].z],
    mode:evidence[field].mode,ammo:evidence[field].ammo,
    charge:evidence[field].flightCharge,skill:evidence[field].skill?.phase}};
  await shot('active-'+machine);
  await evalInBrowser("document.querySelector('#practice-hostile-remove').click()");
  await until(async()=>{const s=await snap();return !s.ops?.some(x=>x.machine===machine)&&!s[field];},'clean removal '+name,110);
 }
 assert.equal(exceptions.length,0,'Uncaught browser errors: '+exceptions.join('; '));
 await writeFile(out+'/acceptance.json',JSON.stringify({record,exceptions},null,2));
 console.log('[SIEGE BROWSER PASS] '+JSON.stringify(record));
}catch(error){
 console.error('[SIEGE BROWSER FAIL]',stage,error.stack??String(error));
 await writeFile(out+'/failure.json',JSON.stringify({stage,error:String(error),exceptions,last:ws?await snap().catch(()=>null):null},null,2));
 if(ws)await shot('failure').catch(()=>{});
 throw error;
}finally{
 ws?.close();chrome.kill('SIGTERM');await sleep(600);
 await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
