// Play real Practice inputs and observe the authority and the rendered view.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CdpClient } from './browser-cdp.mjs';
import { launchAcceptanceChrome } from './acceptance-chrome.mjs';

const url=(process.env.PUBLIC_URL??'http://127.0.0.1:3001').replace(/\/$/,'');
const bin=process.env.CHROME_BIN||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'chromium');
const profile=await mkdtemp(join(tmpdir(),'castleward-disaster-camera-'));
const output='output/playwright/all-natural-disaster';
await mkdir(output,{recursive:true});
const chrome=launchAcceptanceChrome(bin,profile,join(output,'chrome.log'),{width:960,height:600});
let cdp,stage='Chrome startup';
const evidence={};
async function poll(fn,label,ms=25000){
  stage=label;
  const deadline=Date.now()+ms;
  while(Date.now()<deadline){
    const value=await fn();
    if(value)return value;
    await sleep(65);
  }
  throw Error('Timed out: '+label);
}
async function evaluate(expression){
  const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  return r.result?.value;
}
const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`);
async function snap(name){
  const r=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,name+'.png'),Buffer.from(r.data,'base64'));
}
const key=type=>cdp.send('Input.dispatchKeyEvent',{type,key:'r',code:'KeyR',windowsVirtualKeyCode:82});
const observed=expression=>evaluate(`window.__disasterRun?.${expression}`);
const rt='window.__ssRuntime';
const control=`(() => {
  const rt=${rt},host=rt.socket.local.player;
  return {enabled:rt.input.enabled,locked:!!document.pointerLockElement,
    held:rt.input.keys.has('KeyR'),grounded:host.grounded,y:host.position.y,tiers:host.practiceOneHit?.stages,
    now:rt.socket.serverNow(),recover:host.recoverUntil,stagger:host.staggerUntil,wave:rt.input.oneHitWaveId};
})()`;
async function focusArena(){
  if(await evaluate(`${rt}.input.enabled`))return;
  await cdp.send('Page.bringToFront');
  const xy=await evaluate(`(() => {
    const menu=document.querySelector('#pause-menu');
    const target=menu&&!menu.classList.contains('hidden')
      ? document.querySelector('#resume-game') : ${rt}.renderer.domElement;
    const b=target.getBoundingClientRect();
    return {x:b.x+b.width*.5,y:b.y+b.height*.5};
  })()`);
  for(const type of ['mousePressed','mouseReleased'])
    await cdp.send('Input.dispatchMouseEvent',{type,...xy,button:'left',clickCount:1});
  await poll(()=>evaluate(`${rt}.input.enabled`),'real arena focus');
}
async function play(name,{preset='simple',aerial=false,hold=false,lightning=false,interrupt=false,tries=3}={}){
  await poll(()=>evaluate(`(() => {
    const rt=${rt},host=rt.socket.local.player,now=rt.socket.serverNow();
    // The same physical key detonates a previous live wave. A camera that
    // has returned to first person does not imply the wave has expired.
    return !host.ultimateState&&!rt.input.oneHitWaveId&&
      !rt.socket.local.room.oneHitWaves?.some(w=>w.ownerId===host.id)&&
      now>=Math.max(host.recoverUntil??0,host.ultimateLockedUntil??0);
  })()`),name+' recovery finished');
  await focusArena();
  // Keep the teleport arrival airborne when testing Full Lightning + Gale;
  // aiming downward can correctly resolve into a ground-arrival slam instead.
  const castPitch = aerial && lightning ? 0.35 : aerial ? -0.25 : 0;
  await evaluate(`(() => {
    const rt=${rt}, host=rt.socket.local.player;
    // The preceding teleport can leave us away from the supported test yard.
    document.querySelector('#practice-reset').click();
    rt.socket.practiceOneHit({action:'preset',preset:'${preset}'});
    if(${aerial}){
      // Stage in the real key event so CDP delays before dispatch cannot
      // spend the entire fall. The game still processes the key normally.
      const stage=event=>{
        if(event.code!=='KeyR')return;
        document.removeEventListener('keydown',stage,true);
        document.querySelector('[data-one-hit-action=aerial]').click();
        if(!host.grounded)host.position.y+=5;
      };
      document.addEventListener('keydown',stage,true);
    }
    rt.input.pitch=${castPitch};
    window.__disasterRun={name:${JSON.stringify(name)},frames:[],events:[],keys:[],steps:[]};
  })()`);
  await poll(()=>evaluate(`${rt}.localAuth?.grounded`),name+' supported reset');
  console.log('[DISASTER INPUT READY]',name,JSON.stringify(await evaluate(control)));
  if(hold||lightning)await key('rawKeyDown');
  else await Promise.all([key('rawKeyDown'),key('keyUp')]);
  if(lightning){
    await poll(()=>observed('frames.find(f=>f.holding&&f.body&&!f.hands)'),name+' visible aimable hold');
    if(interrupt){
      assert.ok(await evaluate('Boolean(document.pointerLockElement)'));
      await evaluate('document.exitPointerLock()');
      await poll(()=>evaluate('!document.pointerLockElement'),name+' browser lock exited');
    }
    await key('keyUp');
  }
  const type=interrupt?'ultimateInterrupted':'oneHitCommitted';
  const commit=await poll(()=>observed(`events.find(e=>e.type===${JSON.stringify(type)})`),name+' '+type);
  if(hold)await key('keyUp');
  if(!interrupt)assert.equal(commit.form,aerial?'aerial':'ground');
  await poll(()=>observed('frames.find(f=>f.chase>.18&&f.body&&!f.hands)'),name+' actual third person');
  const restored=await poll(()=>observed('frames.find(f=>f.restored)'),name+' first person restored');
  const run=await observed('valueOf()');
  const start=run.events.find(e=>e.type==='ultimateStart');
  assert.ok(start,name+' authoritative startup');
  if(!lightning){
    if(preset==='partial'){
      // Half Lightning can be held and aimed (up to 1.75 s), so its start only promises the latest moment. A tap still
      // lands after the 0.36 s minimum, well before that.
      assert.ok(commit.at>=start.at+.36-1e-6,name+' keeps its minimum startup');
      // Timed from when the page was given the release: a stalled machine can take a second over that, and until then the
      // key is held. Let go of too late to be a tap at all, it is played again.
      const release=run.keys.find(k=>k.type==='keyup')?.now;
      assert.ok(Number.isFinite(release),name+' the key was let go');
      if(release>start.commitAt-.5&&tries>1){
        console.log('[DISASTER TAP LATE]',name,JSON.stringify({start:start.at,release,latest:start.commitAt}));
        return play(name,{preset,aerial,hold,lightning,interrupt,tries:tries-1});
      }
      assert.ok(commit.at<start.commitAt-.01,name+' a tap must not wait out the whole hold');
      // Counted in the match's own steps, since a machine with no GPU can go a second between two of them: once it is
      // due, a step may already be under way and the next one takes it.
      const due=Math.max(start.at+.36,release),passed=run.steps.filter(t=>t>due+1e-6&&t<commit.at-1e-6);
      assert.ok(run.steps.length>0&&commit.at>=due-1e-6,name+' steps seen, and not early');
      assert.ok(passed.length<=2||commit.at-due<=.3,
        name+' lands as soon as it is let go: '+JSON.stringify({start:start.at,release,commit:commit.at,passed}));
    }else{
      assert.ok(Math.abs(start.commitAt-start.at-.92)<1e-6);
      assert.ok(commit.at>=start.commitAt-1e-6);
    }
    if(hold)assert.ok(commit.at>=start.commitAt+.31,name+' hold survived default commit time');
  }
  if(interrupt)assert.ok(!run.events.some(e=>e.type==='oneHitCommitted'));
  if (process.env.DISASTER_AERIAL_WINDUP_CHECK==='1' && aerial && !interrupt) {
    const clip='AllNatural_Aerial_Vortex_Wave';
    const beginning=run.frames.filter(f=>f.phase==='startup'&&f.plannedClip===clip&&Number.isFinite(f.plannedTime));
    const after=run.frames.filter(f=>f.phase==='active'&&f.clip===clip&&Number.isFinite(f.clipTime));
    const launched=run.events.find(e=>e.type==='oneHitWave');
    if (!lightning) {
      // GitHub's software-rendered Chrome sometimes manages only 1-2 FPS.
      // Inspect clip identity and its phase-boundary continuity, not an
      // arbitrary minimum count of frames during a 0.92 s startup.
      assert.ok(beginning.length>=1,
        'the live startup chooses the aerial wind-up even when GPU delays drawing its first frame');
      assert.ok(beginning[0].plannedTime>0,'the sword is already winding while still in startup');
      assert.ok(after.length>=1,'the actual rendered vortex continues after commit');
      assert.ok(after[0].clipTime>=beginning.at(-1).plannedTime-.07,
        'the rendered clip cannot restart from frame zero at commit');
      if(beginning.length>=2)assert.ok(beginning.at(-1).plannedTime>=beginning[0].plannedTime,
        'the planned winding never moves backward');
    } else {
      assert.ok(after.length>=1,'aerial Lightning arrival plays wind-up instead of hovering');
      assert.ok(after[0].clipTime>.40,'arrival uses final winding frames, not the original charge hold');
      if(after.length>=2&&after.at(-1).now-after[0].now<.4)
        assert.ok(after.at(-1).clipTime>=after[0].clipTime-.02,
          'the aerial wind-up does not rewind during post-arrival aiming');
    }
    // The slow Chrome fixture can miss the entire short-lived wave event
    // before it observes the restored camera. The pure simulation tests
    // separately own projectile release/impact timing, never this renderer.

    console.log('[AERIAL WINDUP PASS]',name,JSON.stringify({
      startupSamples:beginning.length,arrivalSamples:after.length,
      first:beginning[0]?.clipTime??after[0]?.clipTime,
      last:beginning.at(-1)?.clipTime??after.at(-1)?.clipTime,
      launchAt:launched?.at??null,
    }));
  }
  evidence[name]={...run,restored};
  console.log('[DISASTER CAMERA PASS]',name,JSON.stringify({
    start:start.at,commit:commit.at,form:commit.form,peakChase:Math.max(...run.frames.map(f=>f.chase)),
    firstActive:run.frames.find(f=>f.phase==='active'),restored,
  }));
}

try{
  const target=await chrome.target();
  cdp=new CdpClient(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Page.navigate',{url:url+'/?debug'});
  await poll(()=>evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"),'main menu',45000);
  await click('[data-tutorial-onboarding-skip]');
  await evaluate(`(() => {
    const input=document.querySelector('#player-name');
    input.value='Disaster Tester';input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await click('#armory-button');
  await click('#armory-slot-masterstroke');
  await click('#armory-ultimates [data-ultimate=one_hit_of_wonders]');
  await click('#armory-equip-btn');
  await click('#armory-inspector-close');
  await click('#armory-back');
  await click('#solo-button');
  await click('#practice-mode');
  await click('#solo-launch');
  await poll(()=>evaluate(`${rt}?.localAuth?.ultimate==='one_hit_of_wonders' &&
    document.querySelector('#arena-gate').classList.contains('hidden')`),'equipped local Practice',45000);
  await click('#practice-drawer-close');
  // Drawn small: a runner without a GPU managed two frames a second at full size, and the third-person moment of a short
  // slam could pass between two of them unseen. What is checked is the camera and the body, frame by frame, not the picture.
  await evaluate(`${rt}.renderer.setPixelRatio(.4)`);
  if(process.env.DISASTER_AERIAL_WINDUP_CHECK==='1'){
    // The acceptance is about the authored clip, not the provisional
    // Slash_3 used while the production GLB finishes downloading.
    await evaluate("import('/client/game/SpellbladeAssets.mjs').then(m=>m.preloadSpellbladeAssets())");
    await evaluate("import('/client/game/spellbladeAnimationPlan.mjs').then(m=>{window.__disasterAnimationPlan=m.resolveSpellbladeAnimationPlan})");
    await poll(()=>evaluate("Boolean(window.__ssRuntime.remotePlayers.self?.visualInstance?.animator?.actions?.has('AllNatural_Aerial_Vortex_Wave'))"),
      'authored Gale animation loaded before aerial playback',30000);
  }
  await evaluate(`(() => {
    const rt=${rt};
    for(const type of ['keydown','keyup'])document.addEventListener(type,event=>{
      if(event.code==='KeyR')window.__disasterRun?.keys.push({type,repeat:event.repeat,...${control}});
    });
    const local=rt.socket.local,tick=local.tick;
    local.tick=function(...args){window.__disasterRun?.steps.push(rt.socket.serverNow());return tick.apply(this,args);};
    rt.socket.on('events',batch=>{
      const run=window.__disasterRun;
      if(run)run.events.push(...batch.events.filter(e=>e.playerId===rt.playerId&&
        ['ultimateStart','oneHitCommitted','oneHitWave','ultimateInterrupted'].includes(e.type)));
    });
    const frame=()=>{
      const run=window.__disasterRun, a=rt.localAuth?.ultimateState;
      if(run && run.frames.length<3000){
        const chase=rt.chase??0, body=!!rt.remotePlayers.self?.root.visible, hands=rt.weapon.group.visible;
        const animator=rt.remotePlayers.self?.visualInstance?.animator;
        // GPU-stalled headless Chrome can advance the server through the
        // 0.92 s startup without DRAWING a single authored GLB frame. Read
        // the very plan the renderer consumes, as well as its active clip.
        const planned=a?.id==='one_hit_of_wonders'
          ?window.__disasterAnimationPlan?.({
              state:'one-hit',player:rt.localAuth,serverNow:rt.socket.serverNow(),
            }):null;
        run.frames.push({now:rt.socket.serverNow(),phase:a?.phase,commitAt:a?.commitAt,
          plannedClip:planned?.clip??null,plannedTime:planned?.time??null,
          clip:animator?.activeClip??null,clipTime:animator?.activeAction?.time??null,
          holding:a?.phase==='startup'&&Number.isFinite(a?.teleportHoldAt),chase,body,hands,wave:rt.input.oneHitWaveId,
          restored:!a&&chase<.05&&hands&&!body&&
            run.events.some(e=>e.type==='oneHitCommitted'||e.type==='ultimateInterrupted')});
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  })()`);
  if(process.env.DISASTER_AERIAL_WINDUP_CHECK==='1'){
    // Isolate the two changed aerial animations; unrelated ground-camera
    // fixtures must not obscure a failed or passing aerial regression.
    await play('aerial Gale',{preset:'gale',aerial:true});
    await play('aerial Full Lightning',{preset:'gale-lightning',aerial:true,lightning:true});
  }else{
    await play('ground tap');
    await play('ordinary hold',{hold:true});
    await play('partial Lightning',{preset:'partial'});
    await play('ground Full Lightning',{preset:'full',lightning:true});
    await play('aerial Gale',{preset:'gale',aerial:true});
    await play('aerial Full Lightning',{preset:'gale-lightning',aerial:true,lightning:true});
    await play('interrupted Full Lightning',{preset:'full',lightning:true,interrupt:true});
  }
  await snap('first-person-restored');
  await writeFile(join(output,'result.json'),JSON.stringify(evidence,null,2));
}catch(error){
  console.error('[DISASTER CAMERA FAIL]',stage,error.stack);
  const trace=await observed('valueOf()').catch(()=>null);
  const lastControl=await evaluate(control).catch(()=>null);
  await writeFile(join(output,'failure.json'),JSON.stringify({stage,error:String(error),trace,lastControl,evidence},null,2));
  throw error;
}finally{
  cdp?.close();chrome.child.kill('SIGTERM');await sleep(400);
  await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
