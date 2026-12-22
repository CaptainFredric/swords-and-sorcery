// The kill feed and a Spellblade's captions, on a phone, against every control under a thumb: on foot and in each
// machine's seat, at four screens. Real touch DOM in Chrome; nothing may lie over what is being read.
//   CHROME_BIN=... node scripts/mobile-caption-clearance-browser.mjs   (pictures in output/playwright/mobile-captions)
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {createGameServer} from '../server/src/server.mjs';
import {launchAcceptanceChrome} from './acceptance-chrome.mjs';
import {CdpClient} from './browser-cdp.mjs';

const output='output/playwright/mobile-captions';
await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'castleward-captions-'));
const game=createGameServer({host:'127.0.0.1',port:0});
let chrome,cdp;
const faults=[],results=[];
async function ev(expression){
  const r=await cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  return r.result?.value;
}
async function poll(fn,what,ms=60000){
  const until=Date.now()+ms;
  while(Date.now()<until){if(await fn().catch(()=>false))return;await sleep(110);}
  throw Error('Timed out: '+what);
}
async function shot(name){
  const r=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,name+'.png'),Buffer.from(r.data,'base64'));
}
// what the page itself runs: one seat taken, the feed and a caption at their longest, the frame's own updates
const PAGE=`(async()=>{
  const rt=window.__ssRuntime;rt.enableTouch();rt.touch.setActive(true);document.body.classList.add('touch-ui');
  const [ram,bb,flight,drag,med]=await Promise.all(['soFistication','biByeLlista','fightFlight','dragOon','medescision'].map(f=>import('/shared/sim/'+f+'.mjs')));
  const machines={ram:ram.createSoFistication({id:'safe-ram'}),ballista:bb.createBiByeLlista({id:'safe-bb',x:0,y:0,z:0,baseYaw:0}),
    flight:flight.createFightFlight({id:'safe-flight'}),dragOon:drag.createDragOon({id:'safe-drag'}),medescision:med.createMedescision({id:'safe-med'},rt.socket.serverNow())};
  const hud=rt.hud.update.bind(rt.hud),touch=rt.touch.update.bind(rt.touch);rt.hud.update=()=>{};rt.touch.update=()=>{};
  window.__seat=(kind)=>{
    const now=rt.socket.serverNow(),local={...rt.localAuth,alive:true,health:80},snapshot={...rt.latestSnapshot};
    for(const key of ['operatingRamId','operatingBallistaId','operatingFightFlightId','operatingDragOonId','aboardDragOonId','operatingMedescisionId'])local[key]=null;
    if(kind==='ram'){local.operatingRamId='safe-ram';snapshot.soFistication=machines.ram;}
    if(kind==='ballista'){local.operatingBallistaId='safe-bb';snapshot.bibyeBallista=machines.ballista;}
    if(kind==='flight'){local.operatingFightFlightId='safe-flight';snapshot.fightFlight=machines.flight;}
    if(kind==='dragOon'){local.operatingDragOonId='safe-drag';snapshot.dragOon=machines.dragOon;snapshot.machines=[...(snapshot.machines??[]),machines.dragOon];}
    if(kind==='passenger'){local.aboardDragOonId='safe-drag';snapshot.dragOon=machines.dragOon;snapshot.machines=[...(snapshot.machines??[]),machines.dragOon];}
    if(kind==='medescision'){local.operatingMedescisionId='safe-med';snapshot.medescision=machines.medescision;snapshot.medescisions=[machines.medescision];}
    hud(local,snapshot,now);touch(local,now,{snapshot,practice:false});
  };
  window.__fill=(long)=>{
    document.querySelector('#kill-feed').replaceChildren();
    for(const text of ['Squire Rowan was defeated by Warden Alden and his unreasonably large equipment.','Dame Isolde reached the bottom of the Abyss, and from a grounded perspective has nowhere left to fall.','Brother Oswin was defeated by Squire Rowan.'])rt.hud.addFeed(text,'sword',null,[],60);
    rt.hud.subtitle({text:long?'Your existence has been, and should continue to be, considerably more conducive to my own.':'What!? But I am a knight!',name:'SQUIRE ROWAN',seconds:60});
  };
  window.__boxes=()=>{
    const shell=document.querySelector('#game-shell').getBoundingClientRect();
    const box=el=>{const r=el.getBoundingClientRect();return{left:r.left-shell.left,right:r.right-shell.left,top:r.top-shell.top,bottom:r.bottom-shell.top};};
    const seen=el=>{const c=getComputedStyle(el);return el.offsetWidth>3&&el.offsetHeight>3&&c.display!=='none'&&c.visibility!=='hidden'&&+c.opacity>.05;};
    const up=el=>{for(let e=el;e&&e!==document.body;e=e.parentElement){const c=getComputedStyle(e);if(c.display==='none'||c.visibility==='hidden'||+c.opacity<.05)return false;}return true;};
    const name=el=>el.id||[...el.classList].slice(0,2).join('.');
    const controls=[...document.querySelectorAll('.touch-controls .touch-btn,.touch-controls .touch-stick,.touch-controls .touch-flight-rail,.touch-controls .touch-motion-guide,.touch-controls button')].filter(e=>seen(e)&&up(e)).map(e=>({name:name(e),...box(e)}));
    const panels=[...document.querySelectorAll('.machine-gauge,.machine-pitch,.health-block,.guard-block,.flight-charge-rail,.drive-housing,.hud-status-stack>*,.machine-gauge-context')].filter(e=>seen(e)&&up(e)).map(e=>({name:name(e),...box(e)}));
    const feed=document.querySelector('#kill-feed'),sub=document.querySelector('#subtitle');
    return{w:shell.width,h:shell.height,controls:[...new Map(controls.map(c=>[c.name,c])).values()],panels,feed:box(feed),lines:[...feed.children].map(box),sub:box(sub),shown:sub.classList.contains('show')};
  };
})()`;
const over=(a,b,gap=0)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>gap&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>gap;
try{
  await game.start();
  chrome=launchAcceptanceChrome(process.env.CHROME_BIN??'chromium',profile,join(output,'chrome.log'),{width:844,height:390});
  const target=await chrome.target();
  cdp=new CdpClient(target.webSocketDebuggerUrl);
  await cdp.connect();await cdp.send('Page.enable');await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true,screenOrientation:{type:'landscapePrimary',angle:90}});
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await cdp.send('Page.navigate',{url:'http://127.0.0.1:'+game.address().port+'/?debug'});
  await poll(()=>ev("document.querySelector('#loading-veil')?.classList.contains('done')"),'menu loaded');
  await ev("document.querySelector('[data-tutorial-onboarding-skip]')?.click();document.querySelector('#player-name').value='HUD Tester';document.querySelector('#breakthrough-button').click()");
  await poll(()=>ev("!document.querySelector('#breakthrough-menu')?.classList.contains('hidden')"),'battle menu');
  await ev("document.querySelector('[data-arena=\"bastion-breach\"]').click();document.querySelector('#breakthrough-play-bots').click()");
  await poll(()=>ev("Boolean(window.__ssRuntime?.latestSnapshot?.roomState==='PLAYING'&&window.__ssRuntime?.localAuth?.alive)"),'in live battle');
  await ev(PAGE);
  for(const [w,h] of [[932,430],[844,390],[740,360],[667,375]]){
    await cdp.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:true,screenOrientation:{type:'landscapePrimary',angle:90}});
    await sleep(260);
    for(const kind of ['foot','ram','ballista','flight','dragOon','passenger','medescision'])for(const long of [false,true]){
      const name=`${w}x${h}-${kind}${long?'-long':''}`;
      await ev(`__seat('${kind}');__fill(${long})`);
      await sleep(260);
      await ev(`__seat('${kind}')`);
      await sleep(160);
      await ev(`__seat('${kind}')`);
      await sleep(120);
      const x=await ev('__boxes()');
      results.push({name,...x});
      const say=(what,c)=>faults.push(`${name}: ${what} under ${c.name}`);
      if(!x.shown)faults.push(`${name}: no caption shown`);
      for(const c of [...x.controls,...x.panels]){
        if(over(x.feed,c,1)&&x.lines.some(line=>over({...line,bottom:Math.min(line.bottom,x.feed.bottom)},c,1)))say('kill feed',c);
        if(over(x.sub,c,1))say('caption',c);
      }
      if(over(x.sub,x.feed))faults.push(`${name}: caption over the kill feed`);
      for(const [what,b] of [['caption',x.sub],['kill feed',x.feed]])if(b.left<-1||b.top<-1||b.right>x.w+1||b.bottom>x.h+1)faults.push(`${name}: ${what} off the screen`);
      await shot(name);
    }
  }
  await writeFile(join(output,'result.json'),JSON.stringify(results,null,1)+'\n');
  for(const fault of faults)console.log('[COVERED]',fault);
  console.log(faults.length?`[MOBILE CAPTIONS FAIL] ${faults.length}`:`[MOBILE CAPTIONS PASS] ${results.length} layouts`);
  if(faults.length)process.exitCode=1;
}catch(error){
  console.error('[MOBILE CAPTIONS FAIL]',error.stack);
  await shot('failure').catch(()=>{});
  process.exitCode=1;
}finally{
  cdp?.close();chrome?.child?.kill('SIGTERM');
  await game.stop().catch(()=>{});await sleep(350);
  await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
