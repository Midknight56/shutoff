"""Run one query file on a store, with sample parameters. Used by test_queries_are_safe under the guard."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from shutoff import store  # noqa: E402

SAMPLE = {'fixture': 'main-bath-shower', 'control': 'water-main', 'thing': 'water-heater', 'name': 'new-thing',
          'floor': 'ground', 'kind': 'Valve', 'supply': 'water', 'main': False, 'room': 'kitchen',
          'from': 'water-main', 'critical': False, 'spot': 'under the sink', 'file': 'data:image/jpeg;base64,AAAA',
          'heater': False, 'names': ['kitchen-cold-stop'], 'cold': 'kitchen-cold-stop', 'hot': 'kitchen-hot-stop', 'power': 'fridge-circuit', 'gas': ''}
path, name = sys.argv[1], sys.argv[2]
q, s = store.load_query(name)
WRITES = ('CREATE', 'MERGE', 'SET ', 'DELETE')
if any(w in s for w in WRITES):
    # a write query runs on an in-memory copy of the house, never on the store itself
    with store.connect(path, read_only=True) as src:
        script = store.seed_script(src)
    c = store.connect(':memory:')
    store.load_script(c, script)
else:
    c = store.connect(path, read_only=True)
rows = store.rows(c, s, {k: v for k, v in SAMPLE.items() if '$' + k in s})
c.close()
print(name, len(rows), 'rows')
