"""Run one query file on a store, with sample parameters. Used by test_queries_are_safe under the guard."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from shutoff import store  # noqa: E402

SAMPLE = {'fixture': 'main-bath-shower', 'control': 'water-main', 'thing': 'water-heater'}
path, name = sys.argv[1], sys.argv[2]
q, s = store.load_query(name)
with store.connect(path, read_only=True) as c:
    rows = store.rows(c, s, {k: v for k, v in SAMPLE.items() if '$' + k in s})
print(name, len(rows), 'rows')
