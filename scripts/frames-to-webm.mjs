#!/usr/bin/env node
// node scripts/frames-to-webm.mjs <dir with NNNN.jpg + frames.json> <out.webm>
// Turns a captured frame sequence into a .webm with no ffmpeg: headless Chrome replays the frames at their own timing
// into a canvas (with each frame's caption drawn as a lower third) and records the canvas with MediaRecorder.
// frames.json: [{ "file": "0000.jpg", "t": seconds, "caption": "..." }, ...]
import { spawn } from 'node:child_process';
import { readFileSync, openSync, writeSync, closeSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = process.argv[2], outFile = process.argv[3];
if (!dir || !outFile) { console.error('usage: frames-to-webm.mjs <dir> <out.webm>'); process.exit(2); }
const list = JSON.parse(readFileSync(join(dir, 'frames.json'), 'utf8'));
const W = 1280, H = 720;
const chromeBin = process.env.CHROME_BIN ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const profile = join(tmpdir(), 'frames-webm-' + process.pid), port = 9600 + (process.pid % 300);
const chrome = spawn(chromeBin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.consoleAPICalled') console.log('  · page:', m.params.args.map((a) => a.value).join(' ')); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 600000 });
  if (r.result?.exceptionDetails) throw Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900));
  return r.result?.result?.value;
};
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Page.bringToFront');
  await evaluate(`window.__f = []; true`);
  for (let i = 0; i < list.length; i += 16) {
    const chunk = list.slice(i, i + 16).map((f) => ({ d: readFileSync(join(dir, f.file)).toString('base64'), t: f.t, c: f.caption ?? '' }));
    await evaluate(`(async () => { for (const f of ${JSON.stringify(chunk)}) { const bin = atob(f.d), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
      window.__f.push({ img: await createImageBitmap(new Blob([u], { type: 'image/jpeg' })), t: f.t, c: f.c }); } return window.__f.length; })()`);
    if ((i / 16) % 20 === 0) console.log(`  loaded ${Math.min(i + 16, list.length)}/${list.length}`);
  }
  // record in the page; the result is collected afterwards (a long awaited evaluate is avoided)
  await evaluate(String.raw`(() => {
    const W = ${W}, H = ${H}, f = window.__f;
    const c = document.createElement('canvas'); c.width = W; c.height = H; document.body.append(c);
    const g = c.getContext('2d'); const stream = c.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6 }); const parts = [];
    // each recorded piece is turned to base64 as it arrives and drained by node a few at a time
    // (handing back the whole video in one message at the end stalled the CDP socket)
    window.__chunks = []; window.__pending = 0; window.__stopped = false;
    rec.ondataavailable = (e) => { if (!e.data.size) return; window.__pending++;
      const r = new FileReader(); r.onload = () => { window.__chunks.push(String(r.result).split(',')[1]); window.__pending--; }; r.readAsDataURL(e.data); };
    const draw = (fr) => {
      g.drawImage(fr.img, 0, 0, W, H);
      if (fr.c) { g.font = '600 20px system-ui, sans-serif'; const w = g.measureText(fr.c).width + 28;
        g.fillStyle = 'rgba(12,10,8,.78)'; g.fillRect(18, 18, w, 38); g.fillStyle = '#c9a86a'; g.fillRect(18, 18, 4, 38);
        g.fillStyle = '#f2e6c8'; g.fillText(fr.c, 32, 44); }
    };
    window.__progress = 0;
    rec.onstop = () => { window.__stopped = true; };
    draw(f[0]); rec.start(500);
    // frames drawn on the page's clock, each when its own time comes (gaps in capture over 0.25 s are shortened)
    const times = [0]; for (let i = 1; i < f.length; i++) times.push(times[i - 1] + Math.min(Math.max(f[i].t - f[i - 1].t, 0), 0.25));
    const t0 = performance.now(); let i = 0;
    const tick = () => {
      const now = (performance.now() - t0) / 1000;
      while (i + 1 < f.length && times[i + 1] <= now) i++;
      draw(f[i]); window.__progress = i;
      if (i + 1 >= f.length && now > times.at(-1) + 0.4) { rec.stop(); return; }
      setTimeout(tick, 15);
    };
    setTimeout(tick, 15);
    return times.at(-1);
  })()`);
  const fd = openSync(outFile, 'w'); let bytes = 0;
  try {
    for (let k = 0; ; k++) {
      await sleep(1000);
      const st = await evaluate(`({ c: window.__chunks.splice(0, 8), stopped: window.__stopped, pending: window.__pending, more: window.__chunks.length, p: window.__progress })`);
      for (const c of st.c) { const b = Buffer.from(c, 'base64'); writeSync(fd, b); bytes += b.length; }
      if (st.stopped && !st.pending && !st.more && !st.c.length) break;
      if (k % 10 === 0) console.log(`  recording frame ${st.p}/${list.length} · ${(bytes / 1e6).toFixed(1)} MB written`);
      if (k > 900) throw Error('recording did not finish');
    }
  } finally { closeSync(fd); }
  console.log('  wrote', outFile, (bytes / 1e6).toFixed(1), 'MB');
} finally {
  ws.close(); chrome.kill('SIGKILL'); await sleep(300); rmSync(profile, { recursive: true, force: true });
}
