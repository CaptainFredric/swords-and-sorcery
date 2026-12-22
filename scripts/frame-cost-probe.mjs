// What a frame of the live game costs, and what it is spent on. Launches an arena through the game's own menus
// (world-capture-browser.mjs's LAUNCH), then measures on this machine's real GPU at a real screen's density:
//   - the page's own work per frame and per second (animation frames, timers), with a sampled CPU profile by function;
//   - the whole frame with the GPU made to finish (one pixel read back), and the same with one thing at a time taken
//     away (shadows, knights, the world, half the pixels), so each one's share is a difference, not a guess;
//   - draw calls and triangles by where they come from.
//
//   SS_URL=http://127.0.0.1:3017 node scripts/frame-cost-probe.mjs restless-day [--size 5] [--out file.json]
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CdpClient } from './browser-cdp.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const worldId = args[0] && !args[0].startsWith('--') ? args[0] : 'castleward';
const base = (process.env.SS_URL ?? 'http://127.0.0.1:3017').replace(/\/$/, '');
const chromeBin = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const teamSize = opt('size', '5');
const LAUNCH = {
  'castleward': { solo: 'bot-duel', arena: 'castleward' },
  'ruined-keep': { solo: 'bot-duel', arena: 'ruined-keep' },
  'bastion-breach': { mettle: 'BREAKTHROUGH', arena: 'bastion-breach' },
  'outerworks': { mettle: 'BREAKTHROUGH', arena: 'outerworks' },
  'blackbell-foundry': { mettle: 'BREAKTHROUGH', arena: 'blackbell-foundry' },
  'high-grounds': { mettle: 'HIGH_GROUNDS', arena: 'high-grounds' },
  'restless-day': { mettle: 'RESTLESS_DAY', arena: 'restless-day' },
};
const how = LAUNCH[worldId];
const port = 9700 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = await mkdtemp(join(tmpdir(), 'ss-frame-cost-'));
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--use-angle=metal', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--ignore-gpu-blocklist', '--remote-allow-origins=*', '--window-size=1440,820', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let cdp;
const until = async (fn, label, ms = 60000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* not yet */ } await sleep(150); }
  throw new Error(`timed out: ${label}`);
};
const evaluate = async (expression) => {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, 60000);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
};
const byFunction = (p) => {
  const nodes = new Map(p.nodes.map((n) => [n.id, n])), self = new Map(), total = new Map(), dt = p.timeDeltas;
  const parent = new Map(); for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const name = (n) => { const f = n.callFrame, file = f.url.split('/').pop().split('?')[0]; return `${f.functionName || '(anon)'} ${file}${file ? `:${f.lineNumber + 1}` : ''}`; };
  let all = 0;
  p.samples.forEach((id, i) => {
    const ms = Math.max(0, dt[i] ?? 0) / 1000; all += ms;
    const own = name(nodes.get(id)); self.set(own, (self.get(own) ?? 0) + ms);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) { const n = name(nodes.get(at)); if (!seen.has(n)) { seen.add(n); total.set(n, (total.get(n) ?? 0) + ms); } }
  });
  const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, ms]) => [n, +(100 * ms / all).toFixed(1)]);
  return { self: top(self, 32), total: top(total, 75) };
};
try {
  const page = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'), 'chrome');
  cdp = new CdpClient(page.webSocketDebuggerUrl); await cdp.connect();
  const thrown = [];
  cdp.on('Runtime.exceptionThrown', (e) => thrown.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text));
  cdp.on('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') thrown.push(e.args.map((a) => a.description ?? a.value).join(' ')); });
  await cdp.send('Runtime.enable'); await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 820, deviceScaleFactor: 2, mobile: false });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const T=window.__cost={raf:0,timer:0,n:0,worst:0,sync:null};
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=(f)=>raf((t)=>{const a=performance.now();try{f(t)}finally{const d=performance.now()-a;T.raf+=d;if(d>1.5)T.n++;T.worst=Math.max(T.worst,d)}});
    for(const k of ['setInterval','setTimeout']){const o=window[k].bind(window);window[k]=(f,...r)=>typeof f==='function'?o((...x)=>{const a=performance.now();try{return f(...x)}finally{T.timer+=performance.now()-a}},...r):o(f,...r)}})()` });
  await cdp.send('Page.navigate', { url: `${base}/?debug` });
  await until(() => evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"), 'menu', 40000);
  await evaluate("(()=>{const o=document.querySelector('[data-tutorial-onboarding-skip]');if(o&&o.offsetParent)o.click();return true})()");
  if (how.mettle) {
    await evaluate("document.querySelector('#breakthrough-button').click()"); await sleep(400);
    await evaluate(`document.querySelector('[data-mettle-mode=${how.mettle}]').click()`); await sleep(300);
    await evaluate(`(()=>{document.querySelector('#breakthrough-arena [data-arena="${how.arena}"]')?.click();
      document.querySelector('#breakthrough-size [data-size="${teamSize}"]')?.click();
      document.querySelector('#breakthrough-team [data-team="ATTACKERS"]')?.click();document.querySelector('#breakthrough-play-bots').click();return true})()`);
  } else {
    await evaluate("document.querySelector('#duel-button').click()"); await sleep(400);
    await evaluate(`(()=>{document.querySelector('#${how.solo}')?.click();document.querySelector('#solo-arena [data-arena="${how.arena}"]')?.click();document.querySelector('#solo-launch')?.click();return true})()`);
    await until(() => evaluate("(()=>{const b=document.querySelector('#copy-link');return Boolean(b&&!b.classList.contains('hidden')&&!b.disabled&&/START BOT DUEL/.test(b.textContent))})()"), 'lobby');
    await cdp.send('Page.bringToFront');
    const [x, y] = await evaluate("(()=>{const r=document.querySelector('#copy-link').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
    for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
  await until(() => evaluate(`(()=>{const s=window.__ssRuntime?.latestSnapshot;return s?.roomState==='PLAYING'&&s?.worldId==='${how.arena}'})()`), 'live match', 45000);
  await sleep(6000);
  const span = async (ms) => {
    await evaluate("(()=>{const c=window.__cost;c.raf=c.timer=c.n=c.worst=0;c.at=performance.now();return 1})()"); await sleep(ms);
    return evaluate("(()=>{const c=window.__cost,s=(performance.now()-c.at)/1000;return {fps:+(c.n/s).toFixed(1),frameCpuMs:+(c.raf/Math.max(1,c.n)).toFixed(2),worstMs:+c.worst.toFixed(1),timersMsPerSec:+(c.timer/s).toFixed(0)}})()");
  };
  const out = { worldId, at: new Date().toISOString() };
  out.free = await span(4000);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  await cdp.send('Profiler.start'); await sleep(5000);
  out.profile = byFunction((await cdp.send('Profiler.stop', {}, 60000)).profile);
  // the GPU made to finish each frame: one pixel read back after the last pass
  await evaluate(`(()=>{const r=window.__ssRuntime,R=r.renderer,gl=R.getContext(),px=new Uint8Array(4);R.info.autoReset=false;window.__probe={passes:[]};
    const go=()=>{gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const p=window.__probe;p.calls=(p.calls??0)+R.info.render.calls;p.tris=(p.tris??0)+R.info.render.triangles;p.frames=(p.frames??0)+1;R.info.reset();requestAnimationFrame(go)};requestAnimationFrame(go);return 1})()`);
  const synced = async (ms = 1400) => {
    await evaluate("(()=>{Object.assign(window.__probe,{calls:0,tris:0,frames:0,at:performance.now()});return 1})()"); await sleep(ms);
    return evaluate("(()=>{const p=window.__probe,s=performance.now()-p.at,n=Math.max(1,p.frames);return {ms:+(s/n).toFixed(2),calls:Math.round(p.calls/n),tris:Math.round(p.tris/n)}})()");
  };
  await sleep(500);
  out.synced = { all: await synced() };
  const cases = {
    'shadows off': ["r.renderer.shadowMap.autoUpdate=false;r.sun.castShadow=false", 'r.renderer.shadowMap.autoUpdate=true;r.sun.castShadow=true'],
    'half the pixels': ['window.__pr=r.renderer.getPixelRatio();r.renderer.setPixelRatio(window.__pr*Math.SQRT1_2)', 'r.renderer.setPixelRatio(window.__pr)'],
    'knights hidden': ["window.__kn=r.scene.children.filter(o=>/^RemoteSpellblade/.test(o.name)&&o.visible);window.__kn.forEach(o=>o.scale.setScalar(1e-4))", 'window.__kn.forEach(o=>o.scale.setScalar(1))'],
    'machines hidden': ["window.__mc=r.scene.children.filter(o=>/SoFist|Bi-Bye|Flight|Oon/i.test(o.name));window.__mk=window.__mc.map(o=>o.children.slice());window.__mc.forEach(o=>o.children.length=0)", 'window.__mc.forEach((o,i)=>o.children.push(...window.__mk[i]))'],
    'point lights off': ["window.__pl=[];r.scene.traverse(o=>{if(o.isPointLight&&o.visible)window.__pl.push(o)});window.__pl.forEach(o=>o.visible=false)", 'window.__pl.forEach(o=>o.visible=true)'],
    'world hidden': ['r.world.group.visible=false', 'r.world.group.visible=true'],
    'nothing drawn': ['window.__rr=r.renderer.render;r.renderer.render=()=>{}', 'r.renderer.render=window.__rr'],
  };
  for (const [name, [on, off]] of Object.entries(cases)) {
    await evaluate(`(()=>{const r=window.__ssRuntime;${on};return 1})()`); await sleep(350);
    out.synced[name] = await synced();
    await evaluate(`(()=>{const r=window.__ssRuntime;${off};return 1})()`); await sleep(250);
  }
  out.synced['all again'] = await synced();
  out.scene = await evaluate(`(()=>{const r=window.__ssRuntime,S=r.scene,rows=new Map();const label=(o)=>{let a=o;while(a.parent&&a.parent!==S)a=a.parent;return a.name||a.type+':'+(a.children[0]?.name||a.children[0]?.type||'')};
    let visible=0,skinned=0,lights=[];S.traverseVisible(o=>{if(o.isLight)lights.push(o.type+(o.castShadow?'*':''));if(!(o.isMesh||o.isPoints||o.isSprite||o.isLine))return;visible++;if(o.isSkinnedMesh)skinned++;const k=label(o),e=rows.get(k)??{n:0,tris:0,cast:0,transparent:0};
      const g=o.geometry;e.n++;e.tris+=Math.round(((g?.index?g.index.count:g?.attributes?.position?.count)??0)/3*(o.isInstancedMesh?o.count:1));if(o.castShadow)e.cast++;if([].concat(o.material)[0]?.transparent)e.transparent++;rows.set(k,e)});
    let objects=0;S.traverse(()=>objects++);
    return {objects,visible,skinned,lights:lights.reduce((m,l)=>(m[l]=(m[l]||0)+1,m),{}),size:[r.renderer.domElement.width,r.renderer.domElement.height],programs:r.renderer.info.programs.length,geometries:r.renderer.info.memory.geometries,textures:r.renderer.info.memory.textures,
      heapMB:+(performance.memory.usedJSHeapSize/1048576).toFixed(0),players:r.latestSnapshot.players.length,rows:[...rows].sort((a,b)=>b[1].n-a[1].n).slice(0,26)}})()`);
  if (opt('out')) await writeFile(opt('out'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ worldId, errors: thrown.slice(0, 4), free: out.free, synced: out.synced, scene: { ...out.scene, rows: undefined } }));
} catch (e) {
  console.error('[FRAME COST FAILED]', worldId, e.message);
  try { const s = await cdp.send('Page.captureScreenshot', { format: 'png' }); await writeFile(`${opt('out', '/tmp/frame-cost')}.png`, Buffer.from(s.data, 'base64')); } catch { /* no page */ }
  process.exitCode = 1;
} finally { cdp?.close(); chrome.kill('SIGTERM'); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
