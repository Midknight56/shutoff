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
      out = run(clean(q), e.data.params);
    } else if (op === 'raw') {
      out = run(e.data.q, e.data.params);
    } else if (op === 'script') {
      // Open a saved house. The file runs in a scratch store first, and must load with no error and no supply loop.
      // Only then does it replace the house. If that replace fails, the old house (backup) goes back in.
      const scratch = new RelateDb();
      const tried = scratch.executeScript(e.data.text, null).map((t) => JSON.parse(t));
      const bad = tried.find((x) => x.error);
      if (bad) throw new Error(bad.error);
      const loops = JSON.parse(scratch.execute(clean(queries.cycles), null));
      if (loops.error) throw new Error(loops.error);
      if (loops.rows[0] && loops.rows[0].looped > 0) throw new Error('the file has a supply line that loops back on itself');
      const named = JSON.parse(scratch.execute('MATCH (n) WHERE n.name IS NULL RETURN count(n) AS n', null));
      if (named.rows[0].n > 0) throw new Error('the file has a thing with no name');
      db.reset();
      const envs = db.executeScript(e.data.text, null).map((t) => JSON.parse(t));
      const failed = envs.find((x) => x.error);
      if (failed) {
        db.reset();
        db.executeScript(e.data.backup, null);
        throw new Error(failed.error);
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
