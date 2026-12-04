"""The answers the CLI and the tests use. Each one runs the query files; no Cypher lives here."""
from . import store

FEED = {'WATER_FROM': 'cold', 'HOT_FROM': 'hot', 'POWER_FROM': 'power', 'GAS_FROM': 'gas'}
STOP_QUERY = {'water': 'stop-leak', 'cold': 'stop-leak', 'hot': 'stop-leak', 'power': 'stop-power', 'gas': 'stop-gas'}
WANT = {'cold': ['cold'], 'hot': ['hot'], 'power': ['power'], 'gas': ['gas']}   # 'water' = not sure which: every feed
FAMILY = {'water': ('cold', 'hot'), 'cold': ('cold', 'hot'), 'hot': ('cold', 'hot'), 'power': ('power',),
          'gas': ('gas',)}
GAP_QUERIES = ['gap-no-path', 'gap-no-path-power', 'gap-no-path-gas', 'gap-no-feed']


def no_path(conn):
    """Every (fixture, feed) whose feed never reaches a main of its own supply, and fixtures with no feed at all."""
    return [(r['name'], r['supply']) for q in GAP_QUERIES for r in store.ask(conn, q)]


def gaps(conn):
    """Every gap in the house record, by kind. A clean house gives four empty lists."""
    return {
        'no_path': sorted({name for name, _ in no_path(conn)}),
        'unused': [r['name'] for r in store.ask(conn, 'gap-unused')],
        'no_picture': [r['name'] for r in store.ask(conn, 'gap-no-picture')],
        'mixed_critical': [r['name'] for r in store.ask(conn, 'gap-mixed-critical')],
    }


def counts(conn):
    nodes = {r['label']: r['n'] for r in store.ask(conn, 'node-counts')}
    links = {r['type']: r['n'] for r in store.ask(conn, 'link-counts')}
    return nodes, links


def controls(conn):
    return {r['name']: r for r in store.ask(conn, 'controls')}


def feeds_of(conn):
    """{fixture or control: {feed: the control it comes from}} for every supply link."""
    out = {}
    for r in store.ask(conn, 'supply-links'):
        out.setdefault(r['from'], {})[FEED[r['type']]] = r['to']
    return out


def goes_off_query(c):
    if c['kind'] == 'Breaker':
        return 'goes-off-power'
    return 'goes-off-gas' if c['supply'] == 'gas' else 'goes-off'


def goes_off(conn, control, info=None, feeds=None):
    """Each fixture that loses a feed when this control is off: which feeds it loses and which it keeps."""
    info = info or controls(conn)
    feeds = feeds if feeds is not None else feeds_of(conn)
    lost = {}
    rows = store.ask(conn, goes_off_query(info[control]), control=control)
    meta = {}
    for r in rows:
        lost.setdefault(r['name'], []).append(FEED[r['feed']])
        meta[r['name']] = r
    return [dict(name=n, kind=meta[n]['kind'], critical=bool(meta[n]['critical']), lost=sorted(lost[n]),
                 keeps=sorted(f for f in feeds.get(n, {}) if f not in lost[n])) for n in sorted(lost)]


def stop(conn, fixture, supply='water'):
    """What stops this fixture's supply. supply: cold, hot, power, gas, or water (a leak, not sure if hot or cold).

    Returns {'feeds': {feed: nearest control}, 'options': [...], 'nearest_each': [...]}. Each option names the feeds it
    cuts, the feeds that stay (with the control they still come from), the route from the fixture up to it for each
    feed it cuts (as Relate returned it), and what else goes off. Only a control that cuts every wanted feed is an
    option. Ties go to the control that turns off fewer things."""
    rows = store.ask(conn, STOP_QUERY[supply], fixture=fixture)
    info = controls(conn)
    feeds = feeds_of(conn)
    have = feeds.get(fixture, {})
    mine = {f: have[f] for f in ('cold', 'hot', 'power', 'gas') if f in have and f in FAMILY[supply]}
    by = {}
    for r in rows:
        o = by.setdefault(r['control'], dict(control=r['control'], main=bool(r['main']), routes={}, links={}, steps={}))
        f = FEED[r['feed']]
        o['routes'][f], o['links'][f], o['steps'][f] = r['route'], r['links'], r['steps']
    want = WANT.get(supply) or sorted(mine)
    out = []
    for o in by.values():
        if not all(f in o['routes'] for f in want):
            continue
        c = info[o['control']]
        off = goes_off(conn, o['control'], info, feeds)
        out.append(dict(o, steps=max(o['steps'][f] for f in want), cuts=sorted(o['routes']), room=c['room'],
                        picture=c['picture'], spot=c['spot'], slot=c['slot'],
                        remains={f: mine[f] for f in sorted(mine) if f not in o['routes']}, goes_off=off))
    out.sort(key=lambda o: (o['steps'], len(o['goes_off']), o['control']))
    nearest = [mine[f] for f in ('cold', 'hot', 'power', 'gas') if f in mine and f in want]
    return dict(feeds=mine, options=out, nearest_each=nearest if len(nearest) > 1 else [])


def away(conn):
    """Away for two weeks: what to close, what to switch off, and what must stay on."""
    info = controls(conn)
    close = [n for n, c in info.items() if c['kind'] == 'Valve' and c['main'] and c['supply'] == 'water']
    off, keep = [], []
    for r in store.ask(conn, 'away-breakers'):
        if r['critical'] == 0 and goes_off(conn, r['breaker'], info):
            off.append(r['breaker'])
        elif r['critical'] > 0:
            keep.append(r['breaker'])
    # A breaker under another breaker on the list needs no flip of its own.
    parent = {r['breaker']: r['fed_by'] for r in store.ask(conn, 'breaker-feeds')}
    off = [b for b in off if parent.get(b) not in off]
    return dict(close=sorted(close), switch_off=sorted(off), keep_on=sorted(keep))


def whatif_close(conn, control):
    """What loses its supply if this control were closed? Copy the house into memory, close the control inside a
    transaction, list each fixture and supply that newly has no way to a main, then roll back."""
    mem = store.connect(':memory:')
    store.load_script(mem, store.seed_script(conn))
    before = store.dump(mem)
    already = set(no_path(mem))
    mem.autocommit = False
    try:
        # Closed = cut off from its own source, and no longer a main.
        mem.execute('MATCH (c:Valve|Breaker {name: $c})-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->() DELETE r',
                    {'c': control})
        mem.execute('MATCH (c:Valve|Breaker {name: $c}) SET c.main = false', {'c': control})
        lost = [x for x in no_path(mem) if x not in already]
    finally:
        mem.rollback()
        mem.autocommit = True
    assert store.dump(mem) == before, 'the what-if left a trace'
    mem.close()
    return lost
