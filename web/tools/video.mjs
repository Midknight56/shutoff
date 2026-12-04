// Record the demo film of the real page, headless. usage: node tools/video.mjs <outdir>
// Writes raw.webm, marks.json (caption times) and captions.srt. No sound is recorded.
import { chromium } from '@playwright/test';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve(process.argv[2]);
const ROOT = path.resolve('..');
const port = 5240 + Math.floor(Math.random() * 50);
const py = path.join(ROOT, '.venv', 'Scripts', 'python.exe');
const relate = path.join(process.env.LOCALAPPDATA, 'Programs', 'relate', 'relate.exe');
// every run of Relate goes through the guard (memory cap and time limit); the guard's own line goes to stderr
const run = (exe, args, input) => execFileSync(py, ['-I', path.join(ROOT, 'tools', 'guard.py'), '--mem-mb', '1500', '--secs', '60', '--', exe, ...args],
  { cwd: ROOT, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).replace(/\r/g, '').trimEnd();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Real outputs, read now from the entry.
const check = run(py, ['-m', 'shutoff', 'check']);
const goesOff = run(relate, ['query', '-d', 'store/house.rl', '--read-only', '--mode', 'table', '--param', 'control=kitchen-cold-stop'],
  fs.readFileSync(path.join(ROOT, 'queries', '04-goes-off.cypher'), 'utf8'));
const note = fs.readFileSync(path.join(ROOT, 'store', 'house', 'Fixture', 'main-bath-shower.md'), 'utf8').replace(/\r/g, '').trimEnd();

const extra = path.join('dist', '_film');
fs.mkdirSync(extra, { recursive: true });
const css = `body{margin:0;background:#0f1b2d;color:#f3efe6;font:20px/1.45 Consolas,"Cascadia Mono",monospace;display:flex;
  justify-content:center;align-items:center;height:100vh}.win{width:1180px;background:#0b1422;border:1px solid #2a4163;border-radius:14px;
  box-shadow:0 20px 60px #0008;overflow:hidden}.top{background:#16263d;padding:10px 16px;color:#a9b8cc;font:600 16px system-ui}
  pre{margin:0;padding:22px 26px;white-space:pre-wrap;min-height:560px}.p{color:#ffb703}.o{color:#d8e2ee}`;
const term = (title, steps) => `<!doctype html><meta charset=utf-8><style>${css}</style><div class=win><div class=top>${esc(title)}</div><pre id=t></pre></div>
<script>const steps=${JSON.stringify(steps)};const t=document.getElementById('t');window.done=false;
(async()=>{for(const [cmd,o] of steps){const p=document.createElement('span');p.className='p';t.append(p);
for(const ch of '> '+cmd){p.textContent+=ch;await new Promise(r=>setTimeout(r,28));}
t.append('\\n');await new Promise(r=>setTimeout(r,350));const s=document.createElement('span');s.className='o';s.textContent=o+'\\n\\n';t.append(s);
await new Promise(r=>setTimeout(r,900));}window.done=true;})();</script>`;
fs.writeFileSync(path.join(extra, 'cli.html'), term('shutoff', [['python -m shutoff check', check],
  ['relate query -d store/house.rl --read-only --mode table --param control=kitchen-cold-stop < queries/04-goes-off.cypher', goesOff]]));
fs.writeFileSync(path.join(extra, 'note.html'), term('store/house/Fixture/main-bath-shower.md', [['type store\\house\\Fixture\\main-bath-shower.md', note]]));
fs.writeFileSync(path.join(extra, 'phone.html'), `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#0f1b2d;height:100vh;display:flex;
  justify-content:center;align-items:center;gap:60px;font:700 30px system-ui;color:#f3efe6}.ph{width:390px;height:844px;border:14px solid #22395a;
  border-radius:44px;overflow:hidden;background:#0f1b2d;box-shadow:0 20px 60px #0008}iframe{width:390px;height:844px;border:0;display:block}
  #sig{color:#ffb703;max-width:360px}</style><div class=ph><iframe id=f></iframe></div><div id=sig>Network off.<br>Still answers.</div>`);
fs.writeFileSync(path.join(extra, 'end.html'), `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#0f1b2d;color:#f3efe6;height:100vh;
  display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:system-ui}h1{font-size:96px;margin:0}
  p{font-size:32px;color:#ffb703;margin:16px 0 0}small{font-size:22px;color:#a9b8cc;margin-top:28px}</style>
  <h1>Shutoff</h1><p>Tap the leak. Close the right valve.</p><small>Built on Relate: notes, one file, and the browser.</small>`);

const srv = spawn(process.execPath, ['tools/serve.mjs', 'dist', String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: out, size: { width: 1440, height: 900 } } });
// A visible pointer, so the viewer sees each tap.
await ctx.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText = 'position:fixed;left:-50px;top:-50px;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:3px solid #fff;' +
      'background:rgba(255,183,3,.45);box-shadow:0 0 0 2px #0008;pointer-events:none;z-index:99999;transition:transform .12s';
    document.body.append(c);
    addEventListener('mousemove', (e) => { c.style.display = e.target.tagName === 'IFRAME' ? 'none' : 'block'; c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { c.style.transform = 'scale(.7)'; }, true);
    addEventListener('mouseup', () => { c.style.transform = ''; }, true);
  });
});
const page = await ctx.newPage();
const t0 = Date.now();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const marks = [];
const mark = (text) => marks.push({ t: (Date.now() - t0) / 1000, text });
const wait = (ms) => page.waitForTimeout(ms);
async function tap(loc, ms = 500) {
  await loc.evaluate((e) => e.scrollIntoView({ block: 'nearest' })); await wait(120);
  const b = await loc.boundingBox();
  if (!b) throw new Error('no box for ' + loc);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
  await wait(150);
  await page.mouse.down(); await wait(90); await page.mouse.up();
  await wait(ms);
}
const ready = async () => page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });

try {
  await page.goto(`${base}/index.html`); await ready();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.mouse.move(700, 450);
  await wait(300);
  const start = (Date.now() - t0) / 1000;
  mark('Water on the floor. Tap where it comes from.');
  await wait(900);
  await tap(page.locator('[data-name="main-bath-shower"]'), 1500);
  mark('Two feeds, cold and hot. Not sure which? Only the main cuts both.');
  await wait(5500);
  mark('Or close the two nearest valves together: 11 things off, not 15.');
  await tap(page.locator('[data-pick="pair"]'), 4000);
  mark('Hot side: the hot valve cuts hot only. Cold still runs.');
  await tap(page.locator('[data-feed="hot"]'), 5500);
  mark('What feeds it: the route Relate returns, 4 steps to the main breaker.');
  await tap(page.locator('#feeds-btn'), 600);
  await page.locator('#panel').evaluate((e) => e.scrollTo({ top: 0 }));
  await wait(5000);
  mark('Breakers too. The fridge is on its own 15 amp circuit.');
  await tap(page.locator('[data-supply="power"]'), 700);
  await tap(page.locator('[data-name="fridge"]'), 3500);
  await tap(page.locator('[data-name="main-panel"]'), 3000);
  await page.goto(`${base}/index.html`); await ready(); await page.mouse.move(900, 300);
  mark('Cannot tell where? Close the main. It also names what the main does not feed.');
  await tap(page.locator('#leak'), 5000);
  mark('Away for two weeks: close 1 valve, switch off 18, keep 5 on.');
  await tap(page.locator('[data-tab="away"]'), 5500);
  mark('7 gaps in the record, found before you need them.');
  await tap(page.locator('[data-tab="gaps"]'), 5000);
  // a photo of the valve: the drawn card of the demo's water main stands in for a phone photo
  const card = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await card.goto(`${base}/pictures/water-main.svg`);
  const photo = await card.screenshot({ clip: { x: 60, y: 48, width: 280, height: 142 } });
  await card.close();
  mark('Your own house: a short first setup, each valve with a photo and its exact spot.');
  await tap(page.locator('[data-tab="mine"]'), 500);
  await tap(page.locator('#go-mine'), 300);
  await page.waitForSelector('#panel[data-busy="0"] #f-room');
  const fill = async (form, items) => {
    await page.waitForSelector('#panel[data-busy="0"] #f-room');
    for (const [k, v] of items) {
      const loc = page.locator(`${form} [name=${k}]`);
      if (v === true) await tap(loc, 150);
      else if (k === 'photo') { await loc.scrollIntoViewIfNeeded(); await loc.setInputFiles({ name: 'valve.png', mimeType: 'image/png', buffer: v }); await wait(300); }
      else if (['kind', 'floor', 'from', 'room', 'supply', 'cold', 'hot', 'power', 'gas'].includes(k)) await loc.selectOption(v);
      else { await tap(loc, 100); await loc.pressSequentially(v, { delay: 40 }); }
    }
    const name = items[0][1].toLowerCase();
    await tap(page.locator(`${form} button`), 200);
    try { await page.waitForFunction((n) => document.querySelector('#status').textContent.toLowerCase().includes('saved ' + n), name, { timeout: 8000 }); }
    catch (e) { await page.screenshot({ path: path.join(out, 'fail.png') }); throw new Error(form + ' status: ' + await page.locator('#status').textContent()); }
    await wait(400);
    await page.waitForSelector('#panel[data-busy="0"] #f-room');
  };
  await fill('#f-room', [['name', 'Kitchen'], ['floor', 'ground']]);
  await fill('#f-control', [['name', 'Sink stop'], ['main', true], ['room', 'kitchen'], ['spot', 'under the sink, left side'], ['photo', photo]]);
  await fill('#f-fixture', [['name', 'Kitchen tap'], ['kind', 'tap'], ['room', 'kitchen'], ['cold', 'sink-stop']]);
  mark('It is still there after a reload.');
  await page.reload(); await ready();
  const tapBtn = page.locator('#mylist [data-fx="kitchen-tap"]');
  await tapBtn.waitFor();
  await tap(tapBtn, 3500);
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
  await page.evaluate(() => localStorage.setItem('shutoff-house', 'demo'));
  mark('The same questions from the CLI.');
  await page.goto(`${base}/_film/cli.html`);
  await page.waitForFunction(() => window.done, null, { timeout: 40000 }); await wait(2000);
  mark('The house record is a folder of notes.');
  await page.goto(`${base}/_film/note.html`);
  await page.waitForFunction(() => window.done, null, { timeout: 30000 }); await wait(2500);
  mark('Phone size in Chromium, network cut. It still answers.');
  await page.goto(`${base}/_film/phone.html`);
  await ctx.setOffline(true);
  await page.evaluate(() => { document.getElementById('f').src = '/index.html'; });
  const f = page.frameLocator('#f');
  await f.locator('body[data-ready="1"]').waitFor({ timeout: 20000 });
  await wait(800);
  await tap(f.locator('[data-name="kitchen-tap"]'), 1200);
  await tap(f.locator('[data-name="kitchen-tap"]'), 1000);
  await f.locator('.do span').waitFor();
  await f.locator('#panel').scrollIntoViewIfNeeded();
  await wait(3000);
  await ctx.setOffline(false);
  mark('');
  await page.goto(`${base}/_film/end.html`); await wait(3500);
  mark('END');
  const srt = [];
  const ts = (s) => { s = Math.max(0, s - start); const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60,
    x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  let n = 1;
  for (let i = 0; i < marks.length - 1; i++) if (marks[i].text) srt.push(`${n++}\n${ts(marks[i].t)} --> ${ts(marks[i + 1].t)}\n${marks[i].text}\n`);
  fs.writeFileSync(path.join(out, 'captions.srt'), srt.join('\n'));
  fs.writeFileSync(path.join(out, 'marks.json'), JSON.stringify({ start, marks, errors }, null, 1));
  console.log('start', start.toFixed(2), 'end', (marks.at(-1).t - start).toFixed(1), 'errors', JSON.stringify(errors));
} finally {
  const v = page.video();
  await ctx.close();
  if (v) fs.renameSync(await v.path(), path.join(out, 'raw.webm'));
  await browser.close(); srv.kill();
  fs.rmSync(extra, { recursive: true, force: true });
}
