import time, sys
sys.path.insert(0, '.')
from shutoff import store, house
c = store.connect(':memory:')
store.write_house(c, house.demo())
P = {'fixture': 'main-bath-shower', 'control': 'water-main', 'thing': 'water-heater'}
for f in store.query_files():
    q, s = store.load_query(f)
    t = time.perf_counter()
    try:
        r = store.rows(c, s, {k: v for k, v in P.items() if '$' + k in s})
        print(f'{f} {1000*(time.perf_counter()-t):.1f} ms rows={len(r)} {str(r)[:220]}')
    except Exception as e:
        print(f, 'ERR', e)
