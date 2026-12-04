// The engine runs here, never on the page thread. The page ends this worker when a question takes over 2 seconds.
import init, { RelateDb } from './wasm/relate.js';

let db = null;
let queries = {};

function run(q, params) {
  const env = JSON.parse(db.execute(q, params ? JSON.stringify(params) : null));
  if (env.error) throw new Error(env.error);
  return env.rows;
}

self.onmessage = async (e) => {
  const { id, op } = e.data;
  try {
    let out = null;
    if (op === 'open') {
      await init();
      queries = e.data.queries;
      if (e.data.mode === 'mine') {
        db = await RelateDb.open('opfs://house');
      } else {
        db = new RelateDb();
        const envs = db.executeScript(e.data.seed, null).map((t) => JSON.parse(t));
        const bad = envs.find((x) => x.error);
        if (bad) throw new Error(bad.error);
      }
      out = { ok: true };
    } else if (op === 'ask') {
      const q = queries[e.data.name];
      if (!q) throw new Error(`no query named ${e.data.name}`);
      out = run(q.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'), e.data.params);
    } else if (op === 'raw') {
      out = run(e.data.q, e.data.params);
    } else if (op === 'script') {
      // open a saved house: the file replaces what is in the store
      db.reset();
      const envs = db.executeScript(e.data.text, null).map((t) => JSON.parse(t));
      const bad = envs.find((x) => x.error);
      if (bad) throw new Error(bad.error);
      out = { ok: true };
    } else if (op === 'wipe') {
      db.reset();
      out = { ok: true };
    }
    self.postMessage({ id, ok: true, out });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
