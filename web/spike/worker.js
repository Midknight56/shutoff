import init, { RelateDb } from './wasm/relate.js';
let db = null;
self.onmessage = async (e) => {
  const { id, op, q, uri, seed } = e.data;
  try {
    if (op === 'init') {
      await init();
      db = uri ? await RelateDb.open(uri) : new RelateDb();
      if (seed) db.executeScript(seed, null);
      self.postMessage({ id, ok: true });
    } else {
      self.postMessage({ id, ok: true, env: JSON.parse(db.execute(q, null)) });
    }
  } catch (err) { self.postMessage({ id, ok: false, error: String(err) }); }
};
