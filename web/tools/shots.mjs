// Take pictures of the page, headless. usage: node tools/shots.mjs <outdir> [palette]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const out = process.argv[2] || '../docs/shots';
const pal = process.argv[3] || '';
const port = 5190 + Math.floor(Math.random() * 50);
const srv = spawn(process.execPath, ['tools/serve.mjs', 'dist', String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 700));
const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
const base = `http://127.0.0.1:${port}/index.html${pal ? '?palette=' + pal : ''}`;
const errors = [];
async function page(vp) {
  const p = await browser.newPage({ viewport: vp, deviceScaleFactor: vp.width < 500 ? 2 : 1 });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(base); await p.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  return p;
}
try {
  const d = await page({ width: 1440, height: 900 });
  const tag = pal ? `-${pal}` : '';
  await d.screenshot({ path: `${out}/01-start${tag}.png` });
  await d.click('[data-name="main-bath-shower"]'); await d.waitForTimeout(400);
  await d.screenshot({ path: `${out}/02-shower-leak${tag}.png` });
  if (!pal) {
    await d.click('[data-feed="hot"]'); await d.waitForTimeout(400);
    await d.screenshot({ path: `${out}/03-shower-hot.png` });
    await d.click('#feeds-btn'); await d.waitForTimeout(400);
    await d.screenshot({ path: `${out}/13-what-feeds.png` });
    await d.click('[data-supply="power"]'); await d.click('[data-name="fridge"]'); await d.waitForTimeout(400);
    await d.screenshot({ path: `${out}/04-fridge-power.png` });
    await d.click('[data-name="main-panel"]', { force: true }); await d.waitForTimeout(300);
    await d.screenshot({ path: `${out}/05-panel.png` });
    await d.click('[data-tab="away"]'); await d.waitForTimeout(600);
    await d.screenshot({ path: `${out}/06-away.png` });
    await d.click('[data-tab="gaps"]'); await d.waitForTimeout(400);
    await d.screenshot({ path: `${out}/07-gaps.png` });
    await d.click('#leak'); await d.waitForTimeout(400);
    await d.screenshot({ path: `${out}/08-leak-button.png` });
    // my house: a photo of the valve (the drawn card of the demo's water main stands in for a phone photo)
    const card = await browser.newPage({ viewport: { width: 400, height: 300 } });
    await card.goto(base.replace(/index\.html.*$/, 'pictures/water-main.svg'));
    const photo = await card.screenshot({ clip: { x: 60, y: 48, width: 280, height: 142 } });
    await card.close();
    await d.click('[data-tab="mine"]'); await d.click('#go-mine');
    await d.waitForSelector('#panel[data-busy="0"] #f-room');
    await d.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
    const add = async (form, fill) => { await d.waitForSelector('#panel[data-busy="0"] #f-room'); for (const [k, v] of fill) {
      if (v === true) await d.check(`${form} [name=${k}]`);
      else if (k === 'photo') await d.setInputFiles(`${form} [name=photo]`, { name: 'valve.png', mimeType: 'image/png', buffer: v });
      else if (['kind', 'floor', 'from', 'room', 'supply', 'cold', 'hot', 'power', 'gas'].includes(k)) await d.selectOption(`${form} [name=${k}]`, v);
      else await d.fill(`${form} [name=${k}]`, v); }
      await d.click(`${form} button`); await d.waitForTimeout(400); };
    await add('#f-room', [['name', 'Basement'], ['floor', 'basement']]);
    await add('#f-room', [['name', 'Kitchen'], ['floor', 'ground']]);
    await add('#f-control', [['name', 'Water main'], ['main', true], ['room', 'basement'], ['spot', 'behind the furnace, blue wheel handle'], ['photo', photo]]);
    await add('#f-fixture', [['name', 'Water heater'], ['kind', 'appliance'], ['heater', true], ['room', 'basement'], ['cold', 'water-main']]);
    await add('#f-control', [['name', 'Heater out'], ['supply', 'hot'], ['room', 'basement'], ['from', 'water-heater'], ['spot', 'top of the heater, red wheel handle']]);
    await add('#f-control', [['name', 'Sink cold stop'], ['room', 'kitchen'], ['from', 'water-main'], ['spot', 'under the sink, left']]);
    await add('#f-fixture', [['name', 'Kitchen tap'], ['kind', 'tap'], ['room', 'kitchen'], ['cold', 'sink-cold-stop'], ['hot', 'heater-out']]);
    await d.waitForSelector('#panel[data-busy="0"] #f-room');
    const fix = await d.addStyleTag({ content: 'header, .top, body > header { position: static !important; }' });
    await d.screenshot({ path: `${out}/14-my-house-form.png`, fullPage: true });
    await fix.evaluate((n) => n.remove());
    await d.click('#mylist [data-fx="kitchen-tap"]'); await d.waitForTimeout(400);
    await d.screenshot({ path: `${out}/09-my-house.png` });
    await d.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
    await d.click('[data-tab="mine"]'); await d.waitForSelector('#panel[data-busy="0"] #go-demo'); await d.click('#go-demo');
    const m = await page({ width: 390, height: 844 });
    await m.screenshot({ path: `${out}/10-phone-start.png` });
    await m.click('[data-name="kitchen-tap"]'); await m.waitForTimeout(300);
    await m.screenshot({ path: `${out}/11-phone-zoomed.png` });
    await m.click('[data-name="kitchen-tap"]'); await m.waitForTimeout(400);
    await m.screenshot({ path: `${out}/12-phone-kitchen.png`, fullPage: true });
  }
  console.log('errors:', JSON.stringify(errors));
} finally { await browser.close(); srv.kill(); }
