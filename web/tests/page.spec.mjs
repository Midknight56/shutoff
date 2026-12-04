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
const GUARD = path.join(ROOT, 'tools', 'guard.py');
// a 1 by 1 pixel PNG: the photo a test owner attaches
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// Every CLI call from these tests runs under the memory guard, like every other Relate run.
function cli(args) {
  return execFileSync(PY, ['-I', GUARD, '--mem-mb', '1500', '--secs', '60', '--', PY, '-m', 'shutoff', ...args],
    { cwd: ROOT, encoding: 'utf8' });
}

function storeCounts() {
  // read from the notes store itself through the CLI, not from the seed
  return JSON.parse(cli(['check', '--json'])).nodes;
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
  await expect(page.locator('#which')).toHaveText('Demo house (invented)');
});

test('a tap on a fixture lights its route and names the valve; cold, hot or not sure', async ({ page }) => {
  await open(page);
  await page.click('[data-name="kitchen-tap"]');
  // not sure which water: only a valve that cuts both feeds is the answer
  await expect(page.locator('.do span')).toHaveText('water main');
  await expect(page.locator('.feeds')).toHaveText('It has 2 feeds: cold water from kitchen cold stop, hot water from kitchen hot stop.');
  await expect(page.locator('.offline b').first()).toHaveText('15');
  await page.click('[data-feed="cold"]');
  await expect(page.locator('.do span')).toHaveText('kitchen cold stop');
  await expect(page.locator('.cuts')).toHaveText('Cuts cold water only. Hot water still comes from kitchen hot stop.');
  await expect(page.locator('.route')).toHaveCount(1);
  await expect(page.locator('[data-name="kitchen-cold-stop"]')).toHaveClass(/pulse/);
  await expect(page.locator('.offline b').first()).toHaveText('2');
  await expect(page.locator('[data-name="fridge-ice-maker"]')).toHaveClass(/off/);
  await expect(page.locator('[data-name="kitchen-tap"]')).not.toHaveClass(/off/);
  await expect(page.locator('.spot')).toHaveText('under the sink, left side, behind the bin');
});

test('the shower: each feed cut on its own, and the valve that cuts both', async ({ page }) => {
  await open(page);
  await page.click('[data-name="main-bath-shower"]');
  await expect(page.locator('.do span')).toHaveText('water main');
  await expect(page.locator('.cuts')).toHaveText('Cuts cold water and hot water.');
  // the hot route Relate returned runs through the heater to the main
  await expect(page.locator('.route[data-hop="water-heater>heater-cold-in"]')).toHaveCount(1);
  await expect(page.locator('[data-pick="hot-main-out"] small')).toContainText('hot only');
  await expect(page.locator('[data-pick="upstairs-cold-branch"] small')).toContainText('cold only');
  // pick a valve that cuts one feed while not sure: the page warns which feed still runs
  await page.click('[data-pick="hot-main-out"]');
  await expect(page.locator('.cuts.warn')).toHaveText('Cuts hot water only. Cold water still comes from upstairs cold branch.');
  // the hot side
  await page.click('[data-feed="hot"]');
  await expect(page.locator('.do span')).toHaveText('hot main out');
  await expect(page.locator('.cuts')).not.toHaveClass(/warn/);
  await expect(page.locator('.route[data-hop="main-bath-shower>hot-main-out"]')).toHaveCount(1);
  // the cold side
  await page.click('[data-feed="cold"]');
  await expect(page.locator('.do span')).toHaveText('upstairs cold branch');
  await expect(page.locator('.cuts')).toHaveText('Cuts cold water only. Hot water still comes from hot main out.');
  // not sure: the nearest valve of each feed together also stop it
  await page.click('[data-feed="water"]');
  await page.click('[data-pick="pair"]');
  await expect(page.locator('.do span')).toHaveText(['upstairs cold branch', 'hot main out']);
  await expect(page.locator('.cuts')).toHaveText('Together they cut cold water and hot water.');
  await expect(page.locator('img.card')).toHaveCount(2);
});

test('what feeds this: the ordered route Relate returns, shower to heater to breaker', async ({ page }) => {
  await open(page);
  await page.click('[data-name="main-bath-shower"]');
  await page.click('#feeds-btn');
  const far = page.locator('.routes li[data-control="main-breaker"]');
  await expect(far).toHaveAttribute('data-steps', '4');
  await expect(far.locator('.hops')).toHaveText(/main bath shower\s*hot water\s*hot main out\s*hot water\s*water heater\s*power\s*heater breaker\s*power\s*main breaker/);
  await expect(page.locator('.route[data-hop="water-heater>heater-breaker"]')).toHaveClass(/sup-power/);
  await expect(page.locator('.route[data-hop="main-bath-shower>hot-main-out"]')).toHaveClass(/sup-hot/);
  await expect(page.locator('.routes li')).toHaveCount(6);
});

test('a failed impact question says "Impact unavailable", never 0', async ({ page }) => {
  await page.route('**/queries.json', async (route) => {
    const res = await route.fetch();
    const q = await res.json();
    q['goes-off'] = 'MATCH (c {name: $control}) RETURN nope(c) AS name';
    await route.fulfill({ response: res, json: q });
  });
  await open(page);
  await page.click('[data-name="kitchen-tap"]');
  await expect(page.locator('.do span')).toHaveText('water main');
  await expect(page.locator('.offline.unavailable')).toContainText('Impact unavailable');
  await expect(page.locator('.offline b')).toHaveCount(0);
  await expect(page.locator('[data-pick="water-main"] small')).toContainText('impact unavailable');
  await page.click('#leak');
  await expect(page.locator('.offline.unavailable')).toContainText('Impact unavailable');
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

test('my house: photo, exact spot, two feeds, change, remove, comes back after a reload, export and import', async ({ page }) => {
  test.setTimeout(120000);
  // every request the page makes while an owner builds a house goes to the page's own address
  const away = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== 'http://127.0.0.1:5174') away.push(r.url()); });
  await open(page);
  await page.click('[data-tab="mine"]');
  await page.click('#go-mine');
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
  const ready = () => page.waitForSelector('#panel[data-busy="0"] #f-room');
  const status = (t) => expect(page.locator('#status')).toHaveText(t);
  await page.click('[data-tab="mine"]');
  await ready();
  await page.fill('#f-room input[name=name]', 'Basement');
  await page.selectOption('#f-room select[name=floor]', 'basement');
  await page.click('#f-room button');
  await status('Saved basement.');
  await ready();
  await page.fill('#f-control input[name=name]', 'Water main');
  await page.check('#f-control input[name=main]');
  await page.fill('#f-control input[name=spot]', 'behind the furnace, blue lever');
  await page.setInputFiles('#f-control input[name=photo]', { name: 'valve.png', mimeType: 'image/png', buffer: PNG });
  await page.click('#f-control button');
  await status('Saved water main.');
  await ready();
  await page.fill('#f-fixture input[name=name]', 'Water heater');
  await page.selectOption('#f-fixture select[name=kind]', 'appliance');
  await page.check('#f-fixture input[name=heater]');
  await page.selectOption('#f-fixture select[name=cold]', 'water-main');
  await page.click('#f-fixture button');
  await status('Saved water heater.');
  await ready();
  await page.fill('#f-control input[name=name]', 'Heater out');
  await page.selectOption('#f-control select[name=supply]', 'hot');
  await page.selectOption('#f-control select[name=from]', 'water-heater');
  await page.click('#f-control button');
  await status('Saved heater out.');
  await ready();
  // one fixture, two feeds
  await page.fill('#f-fixture input[name=name]', 'Laundry tub');
  await page.selectOption('#f-fixture select[name=kind]', 'sink');
  await page.selectOption('#f-fixture select[name=cold]', 'water-main');
  await page.selectOption('#f-fixture select[name=hot]', 'heater-out');
  await page.click('#f-fixture button');
  await status('Saved laundry tub.');
  // the last opened house comes back after a reload
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('#which')).toHaveText('My house');
  await expect(page.locator('#mylist [data-ctl="water-main"]')).toHaveCount(1);
  await page.click('#mylist [data-fx="laundry-tub"]');
  await expect(page.locator('.do span')).toHaveText('water main');
  await expect(page.locator('.cuts')).toHaveText('Cuts cold water and hot water.');
  await expect(page.locator('.spot')).toHaveText('behind the furnace, blue lever');
  await expect(page.locator('img.card')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await page.click('[data-feed="hot"]');
  await expect(page.locator('.do span')).toHaveText('heater out');
  // change a control: a new spot
  await page.click('[data-tab="mine"]');
  await ready();
  await page.click('[data-edit-ctl="water-main"]');
  await ready();
  await expect(page.locator('#f-control input[name=name]')).toHaveValue('water-main');
  await page.fill('#f-control input[name=spot]', 'left of the furnace, blue lever');
  await page.click('#f-control button');
  await status('Saved water main.');
  // export: the file carries the photo, and the CLI import writes it out
  await ready();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shutoff-'));
  const file = path.join(dir, 'house.cypher');
  await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8');
  expect(text).toContain("spot: 'left of the furnace, blue lever'");
  expect(text).toMatch(/file: 'data:image\/jpeg;base64,/);
  expect(cli(['import', file, '--to', path.join(dir, 'mine')])).toContain('1 photo');
  const out = JSON.parse(cli(['--store', path.join(dir, 'mine'), 'check', '--json']));
  expect(out.nodes).toEqual({ Room: 1, Valve: 2, Fixture: 2, Picture: 1 });
  expect(out.gaps.missing_feed).toEqual([]);
  expect(out.links).toEqual({ IN: 4, WATER_FROM: 2, HOT_FROM: 2, SHOWS: 1 });
  expect(fs.readdirSync(path.join(dir, 'mine-pictures'))).toEqual(['water-main-photo.jpg']);
  // remove a control: two taps; the tub keeps only its cold feed
  await page.click('[data-del-ctl="heater-out"]');
  await expect(page.locator('[data-del-ctl="heater-out"]')).toHaveText('Tap again to remove');
  await page.click('[data-del-ctl="heater-out"]');
  await status('Removed heater out.');
  await ready();
  await expect(page.locator('[data-del-ctl="heater-out"]')).toHaveCount(0);
  // open the saved file on this device again: the house comes back whole
  await page.setInputFiles('#f-import input[name=file]', file);
  await page.click('#f-import button');
  await status('Opened house.cypher.');
  await ready();
  const counts = JSON.parse(await page.locator('body').getAttribute('data-counts'));
  expect(counts).toEqual({ Fixture: 2, Picture: 1, Room: 1, Valve: 2 });
  fs.rmSync(dir, { recursive: true, force: true });
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
  await page.click('#go-demo');
  await expect(page.locator('#which')).toHaveText('Demo house (invented)');
  expect(away).toEqual([]);
});

test('first setup: four steps tick off as the owner adds a room, a main with spot and photo, a fixture, then practises', async ({ page }) => {
  test.setTimeout(120000);
  await open(page);
  await page.click('[data-tab="mine"]');
  await page.click('#go-mine');
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
  await page.click('[data-tab="mine"]');
  const ready = () => page.waitForSelector('#panel[data-busy="0"] #f-room');
  await ready();
  const done = () => page.locator('#setup li.done').evaluateAll((l) => l.map((x) => x.dataset.step));
  expect(await done()).toEqual([]);
  await page.fill('#f-room input[name=name]', 'Basement');
  await page.click('#f-room button');
  await expect(page.locator('#status')).toHaveText('Saved basement.');
  await ready();
  expect(await done()).toEqual(['room']);
  await page.fill('#f-control input[name=name]', 'Water main');
  await page.check('#f-control input[name=main]');
  await page.fill('#f-control input[name=spot]', 'behind the furnace');
  await page.setInputFiles('#f-control input[name=photo]', { name: 'v.png', mimeType: 'image/png', buffer: PNG });
  await page.click('#f-control button');
  await expect(page.locator('#status')).toHaveText('Saved water main.');
  await ready();
  expect(await done()).toEqual(['room', 'main']);
  await page.fill('#f-fixture input[name=name]', 'Laundry tub');
  await page.selectOption('#f-fixture select[name=cold]', 'water-main');
  await page.click('#f-fixture button');
  await expect(page.locator('#status')).toHaveText('Saved laundry tub.');
  await ready();
  expect(await done()).toEqual(['room', 'main', 'fixture']);
  await page.click('#practice');
  await expect(page.locator('.do span')).toHaveText('water main');
  await page.click('[data-tab="mine"]');
  await ready();
  await expect(page.locator('#setup')).toHaveCount(0);
  await expect(page.locator('#setup-done')).toHaveText('First setup done. Your house answers the same questions as the demo.');
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

// Build a small own house in the page: the tap's cold comes from the street main, its hot from a heater on a well.
// No single valve cuts both. Each valve has a photo.
async function ownHouse(page) {
  await open(page);
  await page.click('[data-tab="mine"]');
  await page.click('#go-mine');
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
  await page.click('[data-tab="mine"]');
  const ready = () => page.waitForSelector('#panel[data-busy="0"] #f-room');
  const status = (t) => expect(page.locator('#status')).toHaveText(t);
  await ready();
  await page.fill('#f-room input[name=name]', 'Kitchen');
  await page.click('#f-room button');
  await status('Saved kitchen.');
  for (const [name, supply, main, from] of [['Street main', 'water', true, ''], ['Well main', 'water', true, '']]) {
    await ready();
    await page.fill('#f-control input[name=name]', name);
    await page.selectOption('#f-control select[name=supply]', supply);
    if (main) await page.check('#f-control input[name=main]');
    await page.fill('#f-control input[name=spot]', `${name}, by the wall`);
    await page.setInputFiles('#f-control input[name=photo]', { name: 'v.png', mimeType: 'image/png', buffer: PNG });
    await page.click('#f-control button');
    await status(`Saved ${name.toLowerCase()}.`);
  }
  await ready();
  await page.fill('#f-fixture input[name=name]', 'Heater');
  await page.check('#f-fixture input[name=heater]');
  await page.selectOption('#f-fixture select[name=cold]', 'well-main');
  await page.click('#f-fixture button');
  await status('Saved heater.');
  await ready();
  await page.fill('#f-control input[name=name]', 'Heater out');
  await page.selectOption('#f-control select[name=supply]', 'hot');
  await page.selectOption('#f-control select[name=from]', 'heater');
  await page.setInputFiles('#f-control input[name=photo]', { name: 'v.png', mimeType: 'image/png', buffer: PNG });
  await page.click('#f-control button');
  await status('Saved heater out.');
  await ready();
  await page.fill('#f-fixture input[name=name]', 'Tap');
  await page.selectOption('#f-fixture select[name=kind]', 'tap');
  await page.selectOption('#f-fixture select[name=cold]', 'street-main');
  await page.selectOption('#f-fixture select[name=hot]', 'heater-out');
  await page.click('#f-fixture button');
  await status('Saved tap.');
  await ready();
  return { ready, status };
}

test('not sure: when no single valve cuts both feeds, both valves lead, each with its photo; a lost feed cannot be confirmed', async ({ page }) => {
  test.setTimeout(120000);
  const { ready, status } = await ownHouse(page);
  await page.click('#mylist [data-fx="tap"]');
  await expect(page.locator('.do span')).toHaveText(['street main', 'heater out']);
  await expect(page.locator('.cuts')).toHaveText('Together they cut cold water and hot water.');
  await expect(page.locator('img.card')).toHaveCount(2);
  // the hot side alone: one valve
  await page.click('[data-feed="hot"]');
  await expect(page.locator('[data-feed="hot"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.do span')).toHaveText(['heater out']);
  // a hot valve's "Fed by" list offers the heater, never another fixture
  await page.click('[data-tab="mine"]');
  await ready();
  await page.selectOption('#f-control select[name=supply]', 'hot');
  const offered = await page.locator('#f-control select[name=from] option:not([disabled])').evaluateAll((o) => o.map((x) => x.value));
  expect(offered).toEqual(['', 'heater-out', 'heater']);
  // remove the hot valve: the tap should have hot water, so a full shutoff cannot be confirmed
  await page.click('[data-del-ctl="heater-out"]');
  await page.click('[data-del-ctl="heater-out"]');
  await status('Removed heater out.');
  await ready();
  await page.click('#mylist [data-fx="tap"]');
  await expect(page.locator('.unresolved')).toHaveText('Cannot confirm a full shutoff. No hot water feed in the record.');
  await page.click('[data-tab="gaps"]');
  await expect(page.locator('#panel')).toContainText('tap');
  await expect(page.locator('#panel')).toContainText('No hot water feed in the record');
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('a feed that makes a loop is refused and the old feeds stay', async ({ page }) => {
  test.setTimeout(120000);
  const { ready, status } = await ownHouse(page);
  const links = () => page.evaluate(() => window.shutoff.ask('supply-links').then((r) => r.map((x) => `${x.from} ${x.type} ${x.to}`).sort()));
  const before = await links();
  // the heater's hot water from its own hot valve: a loop
  await page.click('[data-edit-fx="heater"]');
  await ready();
  await page.selectOption('#f-fixture select[name=hot]', 'heater-out');
  await page.click('#f-fixture button');
  await status('Not saved: that feed would make a loop.');
  expect(await links()).toEqual(before);
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('a saved file with an error leaves the old house and its photos', async ({ page }) => {
  test.setTimeout(120000);
  const { ready, status } = await ownHouse(page);
  const counts = JSON.parse(await page.locator('body').getAttribute('data-counts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shutoff-'));
  const file = path.join(dir, 'broken.cypher');
  fs.writeFileSync(file, "CREATE (:Room {name: 'attic', floor: 'upper'});\nCREATE (:Room {name: );\n");
  await page.setInputFiles('#f-import input[name=file]', file);
  await page.click('#f-import button');
  await expect(page.locator('#status')).toHaveText(/^That file did not open\. Your house is unchanged\./);
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  expect(JSON.parse(await page.locator('body').getAttribute('data-counts'))).toEqual(counts);
  await page.click('#mylist [data-ctl="street-main"]');
  await expect(page.locator('img.card')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await page.click('#mylist [data-fx="tap"]');
  await expect(page.locator('.do span')).toHaveText(['street main', 'heater out']);
  fs.rmSync(dir, { recursive: true, force: true });
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('the emergency screen says what the main does not feed, from the record', async ({ page }) => {
  await open(page);
  await page.click('#leak');
  await expect(page.locator('.do span')).toHaveText('water main');
  await expect(page.locator('#panel')).not.toContainText('All the water');
  await expect(page.locator('#panel .house-of')).toHaveText('Demo house (invented)');
  await expect(page.locator('#panel [data-loose]')).toHaveText(['garden tap: cold water does not reach any main in the record']);
  await expect(page.locator('#panel .spot')).toContainText('blue wheel handle');
});

test('export and restore keep the expected feeds: a removed hot feed then shows in Gaps', async ({ page }) => {
  test.setTimeout(120000);
  const { ready, status } = await ownHouse(page);
  const text = await page.evaluate(() => window.shutoff.seedText());
  expect(text).toContain("needs: ['cold', 'hot']");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shutoff-'));
  const file = path.join(dir, 'house.cypher');
  fs.writeFileSync(file, text);
  await page.setInputFiles('#f-import input[name=file]', file);
  await page.click('#f-import button');
  await status('Opened house.cypher.');
  await ready();
  await page.click('#mylist [data-fx="tap"]');
  await expect(page.locator('.do span')).toHaveText(['street main', 'heater out']);
  await page.click('[data-tab="mine"]');
  await ready();
  await page.click('[data-del-ctl="heater-out"]');
  await page.click('[data-del-ctl="heater-out"]');
  await status('Removed heater out.');
  await page.click('[data-tab="gaps"]');
  await expect(page.locator('#panel .missing')).toContainText('No hot water feed in the record');
  fs.rmSync(dir, { recursive: true, force: true });
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('a restore stopped half way leaves the old house, its photos, links and leak answer', async ({ page }) => {
  test.setTimeout(120000);
  await ownHouse(page);
  const counts = JSON.parse(await page.locator('body').getAttribute('data-counts'));
  const links = () => page.evaluate(() => window.shutoff.ask('supply-links').then((r) => r.map((x) => `${x.from} ${x.type} ${x.to}`).sort()));
  const before = await links();
  // a big valid file, stopped after 1 ms: the worker is ended in the middle of the write
  const text = await page.evaluate(() => window.shutoff.seedText());
  const big = text + Array.from({ length: 3000 }, (_, i) => `CREATE (:Room {name: 'r${i}', floor: 'ground'});`).join('\n');
  const r = await page.evaluate((t) => window.shutoff.restore(t, 1), big);
  expect(r.ok).toBe(false);
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  expect(JSON.parse(await page.locator('body').getAttribute('data-counts'))).toEqual(counts);
  expect(await links()).toEqual(before);
  await page.click('#mylist [data-fx="tap"]');
  await expect(page.locator('.do span')).toHaveText(['street main', 'heater out']);
  await expect(page.locator('img.card')).toHaveCount(2);
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('emergency screen in your house: checked against the main it names, feeds from another main are listed', async ({ page }) => {
  test.setTimeout(120000);
  await ownHouse(page);
  await page.click('#leak');
  await expect(page.locator('#panel .house-of')).toHaveText('Your house');
  await expect(page.locator('.do span')).toHaveText('street main');
  await expect(page.locator('#panel [data-loose]')).toHaveText(['heater: cold water comes from well main', 'tap: hot water comes from well main']);
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('a feed marked "not sure yet" is a gap, and no full shutoff is claimed', async ({ page }) => {
  test.setTimeout(120000);
  const { ready, status } = await ownHouse(page);
  await page.fill('#f-fixture input[name=name]', 'Tub');
  await page.selectOption('#f-fixture select[name=kind]', 'tub');
  await page.selectOption('#f-fixture select[name=cold]', 'street-main');
  await page.selectOption('#f-fixture select[name=hot]', '?');
  await page.click('#f-fixture button');
  await status('Saved tub.');
  await ready();
  await page.click('#mylist [data-fx="tub"]');
  await expect(page.locator('.unresolved')).toHaveText('Cannot confirm a full shutoff. No hot water feed in the record.');
  await page.click('[data-tab="gaps"]');
  await expect(page.locator('#panel .missing')).toContainText('tub');
  await page.evaluate(() => window.shutoff.raw('MATCH (n) DETACH DELETE n'));
});

test('a save that would make a chain of 12 links is refused', async ({ page }) => {
  test.setTimeout(120000);
  await open(page);
  await page.click('[data-tab="mine"]');
  await page.click('#go-mine');
  await page.evaluate(async () => {
    const raw = window.shutoff.raw;
    await raw('MATCH (n) DETACH DELETE n');
    await raw("CREATE (:Room {name: 'cellar', floor: 'basement'})");
    await raw("MATCH (r:Room) CREATE (:Valve {name: 'v0', supply: 'water', main: true})-[:IN]->(r)");
    for (let i = 1; i <= 11; i++) await raw(`MATCH (r:Room), (u:Valve {name: 'v${i - 1}'}) CREATE (r)<-[:IN]-(:Valve {name: 'v${i}', supply: 'water', main: false})-[:WATER_FROM]->(u)`);
  });
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  await page.click('[data-tab="mine"]');
  await page.waitForSelector('#panel[data-busy="0"] #f-room');
  await page.fill('#f-fixture input[name=name]', 'Deep tap');
  await page.selectOption('#f-fixture select[name=cold]', 'v11');
  await page.click('#f-fixture button');
  await expect(page.locator('#status')).toHaveText('Not saved: that would make a chain of 12 links; lookups stop at 12.');
  expect(await page.evaluate(() => window.shutoff.ask('fixtures').then((r) => r.length))).toBe(0);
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
  await expect(page.locator('.do span')).toHaveText('water main');
  await page.click('[data-feed="cold"]');
  await expect(page.locator('.do span')).toHaveText('laundry cold stop');
  const spill = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(spill).toBeLessThanOrEqual(0);
  await ctx.close();
});

test('offline: once the page says "Available offline", it works with no network', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await open(page);
  // the page says so only when every file of the build is in the cache
  await expect(page.locator('#netstate')).toHaveText('Available offline', { timeout: 20000 });
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await page.click('[data-name="kitchen-tap"]');
  await expect(page.locator('.do span')).toHaveText('water main');
  await ctx.close();
});
