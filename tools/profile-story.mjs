// Plays the college-football recap start to finish in headless Chrome with a slowed-down processor
// and prints frame rate and stalls per slide. Needs the dev server running and Google Chrome installed.
//   node tools/profile-story.mjs [url] [cpu slowdown, default 6]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [,, url = 'http://localhost:3000/college-football/', rate = '6'] = process.argv;
const bin = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = spawn(bin, ['--headless=new', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'story-profile-'))}`, '--mute-audio', '--remote-debugging-port=9333', '--window-size=390,844', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId) console.log('NAVIGATED', m.params.frame.url); if (m.method === 'Runtime.exceptionThrown') console.log('EXC', m.params.exceptionDetails.exception?.description?.slice(0,300)); if (m.method==='Runtime.consoleAPICalled' && m.params.type==='error') console.log('ERR', JSON.stringify(m.params.args.map(a=>a.value||a.description)).slice(0,300)); if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }))?.result?.value;
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setBlockedURLs', { urls: ['*__reload*'] });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setCPUThrottlingRate', { rate: +rate });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
window.__s={};let prev=0;const key=()=>{const a=document.querySelector('.slide.active');return document.documentElement.classList.contains('is-loading')?'loading':document.querySelector('.frame.is-picking')?'picker':a?(a.className.match(/s-\\w+|intro-film/)||['?'])[0]:'none'};
const B=k=>(__s[k]??={frames:0,ms:0,over33:0,over100:0,worst:0,long:0,longMs:0});
const tick=t=>{if(prev){const d=t-prev,b=B(key());b.frames++;b.ms+=d;if(d>34)b.over33++;if(d>100)b.over100++;if(d>b.worst)b.worst=Math.round(d)}prev=t;requestAnimationFrame(tick)};requestAnimationFrame(tick);
new PerformanceObserver(l=>l.getEntries().forEach(e=>{const b=B(key());b.long++;b.longMs+=Math.round(e.duration)})).observe({type:'longtask',buffered:true});` });
await send('Page.navigate', { url });
await new Promise(r => setTimeout(r, 1500));
for (let i = 0; i < 300 && (await ev('!!window.__s && !document.documentElement.classList.contains("is-loading") && !!document.querySelector(".choice")')) !== true; i++) await new Promise(r => setTimeout(r, 200));
await new Promise(r => setTimeout(r, 2500));
const tap = sel => ev(`document.querySelector('${sel}')?.click()`);
await tap('.choice');
for (let i = 0; i < 8; i++) {
  await new Promise(r => setTimeout(r, i === 0 ? 9000 : 6500));
  console.log("at", await ev(`(document.querySelector(".slide.active")||{}).className`));
  if (i === 3) { await tap('.pack-wrapper'); await new Promise(r => setTimeout(r, 6000)); }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
}
const s = JSON.parse(await ev('JSON.stringify(__s)'));
for (const [k, b] of Object.entries(s)) console.log(k.padEnd(11), 'fps', (b.frames / b.ms * 1000).toFixed(0).padStart(3), '| frames>33ms', String(b.over33).padStart(4), '| >100ms', String(b.over100).padStart(3), '| worst', String(b.worst).padStart(5) + 'ms', '| long tasks', b.long, 'totalling', b.longMs + 'ms');
ws.close(); chrome.kill();
