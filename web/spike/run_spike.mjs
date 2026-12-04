import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const srv = spawn(process.execPath, ['tools/serve.mjs', 'spike', '5181'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
const page = await browser.newPage();
const log = (...a) => console.log(...a);
page.on('pageerror', e => log('pageerror', e.message));
try {
  await page.goto('http://127.0.0.1:5181/index.html');
  // b1: in-memory seed and one walk
  let t = Date.now();
  const r1 = await page.evaluate(async () => {
    const SEED = document.querySelector('script[type=module]').textContent.match(/const SEED = `([\s\S]*?)`/)[1];
    const b = await spike.boot({ seed: SEED });
    const a = await spike.ask({ q: "MATCH (c:Valve {name: 'main'})<-[:WATER_FROM*1..12]-(x) WITH DISTINCT x RETURN x.name AS name ORDER BY name" });
    return { b, a: a.env.rows, err: a.env.error, ms: a.env.elapsed_ms };
  });
  log('B1 seed+walk', JSON.stringify(r1), (Date.now() - t) + 'ms');
  // b2: watchdog: a long query, the worker is ended, a new one answers
  t = Date.now();
  const r2 = await page.evaluate(async () => {
    const slow = await spike.ask({ q: 'UNWIND range(1, 100000) AS a UNWIND range(1, 100000) AS b WITH a WHERE a < 0 RETURN count(a) AS n' });
    const b = await spike.boot({});
    const after = await spike.ask({ q: 'RETURN 41 + 1 AS n' });
    return { slow, b, after: after.env.rows };
  });
  log('B2 watchdog', JSON.stringify(r2), (Date.now() - t) + 'ms');
  // b3: opfs store keeps data across a reload
  const r3a = await page.evaluate(async () => {
    await spike.boot({ uri: 'opfs://spike' });
    await spike.ask({ q: 'MATCH (n) DETACH DELETE n' });
    await spike.ask({ q: "CREATE (:Valve {name: 'added-by-form'})" });
    return (await spike.ask({ q: 'MATCH (n) RETURN count(n) AS n' })).env.rows;
  });
  await page.reload();
  const r3b = await page.evaluate(async () => {
    const b = await spike.boot({ uri: 'opfs://spike' });
    return { b, rows: (await spike.ask({ q: 'MATCH (v:Valve) RETURN v.name AS name' })).env.rows };
  });
  log('B3 opfs before reload', JSON.stringify(r3a), 'after reload', JSON.stringify(r3b));
} finally { await browser.close(); srv.kill(); }
