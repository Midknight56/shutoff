// Master plan test 8 and the entry's page tests. Headless, one browser, muted.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WEB = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ROOT = path.dirname(WEB);
const PY = process.platform === 'win32' ? path.join(ROOT, '.venv', 'Scripts', 'python.exe') : path.join(ROOT, '.venv', 'bin', 'python');

function storeCounts() {
  // read from the notes store itself through the CLI, not from the seed
  const out = execFileSync(PY, ['-m', 'shutoff', 'check', '--json'], { cwd: ROOT, encoding: 'utf8' });
  return JSON.parse(out).nodes;
}

async function open(page) {
  await page.goto('/index.html');
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
}

test('the page shows the same counts as the store', async ({ page }) => {
  await open(page);
  const counts = JSON.parse(await page.locator('body').getAttribute('data-counts'));
  expect(counts).toEqual(storeCounts());
  await expect(page.locator('.fixture')).toHaveCount(counts.Fixture);
});

test('a tap on a fixture lights its route and names the nearest valve', async ({ page }) => {
  await open(page);
  await page.click('[data-name="kitchen-tap"]');
  await expect(page.locator('.do span')).toHaveText('kitchen cold stop');
  await expect(page.locator('.route')).toHaveCount(1);
  await expect(page.locator('[data-name="kitchen-cold-stop"]')).toHaveClass(/pulse/);
  await expect(page.locator('.offline b').first()).toHaveText('2');
  await expect(page.locator('[data-name="fridge-ice-maker"]')).toHaveClass(/off/);
  // the main is one tap away: 15 things go off
  await page.click('[data-pick="water-main"]');
  await expect(page.locator('.offline b').first()).toHaveText('15');
});

test('four steps across two supplies: the shower depends on the heater breaker', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => window.shutoff.ask('depends-on', { fixture: 'main-bath-shower' }));
  const steps = Object.fromEntries(r.map((x) => [x.control, x.steps]));
  expect(steps['main-breaker']).toBe(4);
  expect(steps['heater-breaker']).toBe(3);
});

test('a finding in the gaps tab opens its answer', async ({ page }) => {
  await open(page);
  await page.click('[data-tab="gaps"]');
  await expect(page.locator('.panel h2')).toHaveText('7 gaps in the record');
  await expect(page.locator('[data-name="garden-tap"]')).toHaveClass(/flag/);
  await page.click('[data-gap="spare-breaker"]');
  await expect(page.locator('.offline b').first()).toHaveText('0');
});

test('freeze test: a runaway query is stopped and the page still answers', async ({ page }) => {
  await open(page);
  const t = Date.now();
  const r = await page.evaluate(() => window.shutoff.raw('UNWIND range(1, 100000) AS a UNWIND range(1, 100000) AS b WITH a WHERE a < 0 RETURN count(a) AS n'));
  expect(r.timeout).toBe(true);
  expect(Date.now() - t).toBeLessThan(4000);
  await expect.poll(() => page.evaluate(() => window.shutoff.restarts())).toBe(1);
  await page.click('[data-name="dishwasher"]');
  await expect(page.locator('.do span')).toHaveText('kitchen hot stop');
});

test('my house: the browser store keeps what I add across a reload, and the export imports', async ({ page }) => {
  await open(page);
  await page.click('[data-tab="mine"]');
  await page.click('#go-mine');
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
  await page.click('[data-tab="mine"]');
  await page.waitForSelector('#panel[data-busy="0"] #f-room');
  await page.fill('#f-room input[name=name]', 'Basement');
  await page.selectOption('#f-room select[name=floor]', 'basement');
  await page.click('#f-room button');
  await expect(page.locator('#status')).toHaveText('Saved basement.');
  await page.waitForSelector('#panel[data-busy="0"] #f-room');
  await page.fill('#f-control input[name=name]', 'Water main');
  await page.check('#f-control input[name=main]');
  await page.click('#f-control button');
  await expect(page.locator('#status')).toHaveText('Saved water main.');
  await page.waitForSelector('#panel[data-busy="0"] #f-room');
  await page.fill('#f-fixture input[name=name]', 'Laundry tub');
  await page.selectOption('#f-fixture select[name=kind]', 'sink');
  await page.selectOption('#f-fixture select[name=from]', 'water-main');
  await page.click('#f-fixture button');
  await expect(page.locator('#status')).toHaveText('Saved laundry tub.');
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await page.click('[data-tab="mine"]');
  await page.click('#go-mine');
  await page.waitForSelector('#panel[data-busy="0"] #f-room');
  await expect(page.locator('#mylist [data-ctl="water-main"]')).toHaveCount(1);
  await page.click('#mylist [data-fx="laundry-tub"]');
  await expect(page.locator('.do span')).toHaveText('water main');
  // export, then import with the CLI: same counts
  await page.click('[data-tab="mine"]');
  await page.waitForSelector('#panel[data-busy="0"] #export');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shutoff-'));
  const file = path.join(dir, 'house.cypher');
  await dl.saveAs(file);
  execFileSync(PY, ['-m', 'shutoff', 'import', file, '--to', path.join(dir, 'mine')], { cwd: ROOT });
  const out = JSON.parse(execFileSync(PY, ['-m', 'shutoff', '--store', path.join(dir, 'mine'), 'check', '--json'], { cwd: ROOT, encoding: 'utf8' }));
  expect(out.nodes).toEqual({ Room: 1, Valve: 1, Fixture: 1 });
  expect(out.links).toEqual({ IN: 2, WATER_FROM: 1 });
  fs.rmSync(dir, { recursive: true, force: true });
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('phone: nothing spills off a 360 px screen, buttons are big enough, a tap zooms then answers', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true });
  const page = await ctx.newPage();
  await open(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  const small = await page.evaluate(() => [...document.querySelectorAll('header button, nav button')]
    .filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.left < 0 || r.right > window.innerWidth; })
    .map((b) => b.textContent));
  expect(small).toEqual([]);
  await page.click('[data-name="washer"]');
  await expect(page.locator('#whole')).toBeVisible();
  await page.click('[data-name="washer"]');
  await expect(page.locator('.do span')).toHaveText('laundry cold stop');
  await ctx.close();
});

test('offline: after one visit the page works with no network', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await page.click('[data-name="kitchen-tap"]');
  await expect(page.locator('.do span')).toHaveText('kitchen cold stop');
  await ctx.close();
});
