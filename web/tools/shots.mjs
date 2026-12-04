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
    await d.click('[data-pick="water-main"]'); await d.waitForTimeout(300);
    await d.screenshot({ path: `${out}/03-shower-main${tag}.png` });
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
    const m = await page({ width: 390, height: 844 });
    await m.screenshot({ path: `${out}/09-phone-start.png` });
    await m.click('[data-name="kitchen-tap"]'); await m.waitForTimeout(300);
    await m.screenshot({ path: `${out}/10-phone-zoomed.png` });
    await m.click('[data-name="kitchen-tap"]'); await m.waitForTimeout(400);
    await m.screenshot({ path: `${out}/11-phone-kitchen.png`, fullPage: true });
  }
  console.log('errors:', JSON.stringify(errors));
} finally { await browser.close(); srv.kill(); }
