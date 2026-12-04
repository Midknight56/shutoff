// The engine runs here, never on the page thread. The page ends this worker when a question takes over 2 seconds.
import init, { RelateDb } from './wasm/relate.js';

let db = null;
let queries = {};

const clean = (q) => q.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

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
        // your house lives in one of two stores; the page keeps which one is live
        db = await RelateDb.open(`opfs://${e.data.slot || 'house'}`);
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
      out = run(clean(q), e.data.params);
    } else if (op === 'raw') {
      out = run(e.data.q, e.data.params);
    } else if (op === 'restore') {
      // Open a saved house. It is written into the OTHER store (the live one is not touched), then checked there:
      // no error, no supply loop, no thing with no name, no chain of 12 links. The page switches to it only when
      // this answers ok. If the worker is stopped half way, the page still points at the old store.
      const next = await RelateDb.open(`opfs://${e.data.target}`);
      try {
        next.reset();
        const envs = next.executeScript(e.data.text, null).map((t) => JSON.parse(t));
        const bad = envs.find((x) => x.error);
        if (bad) throw new Error(bad.error);
        const one = (q) => { const r = JSON.parse(next.execute(clean(q), null)); if (r.error) throw new Error(r.error); return r.rows[0] || {}; };
        if (one(queries.cycles).looped > 0) throw new Error('the file has a supply line that loops back on itself');
        if (one('MATCH (n) WHERE n.name IS NULL RETURN count(n) AS n').n > 0) throw new Error('the file has a thing with no name');
        if (one(queries['chain-limit']).deep > 0) throw new Error('the file has a supply chain of 12 links or more');
      } finally {
        next.free();
      }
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
