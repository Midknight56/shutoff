"""The answers the CLI and the tests use. Each one runs the query files in queries/; no Cypher lives here."""
from . import store

FEED = {'WATER_FROM': 'cold', 'HOT_FROM': 'hot', 'POWER_FROM': 'power', 'GAS_FROM': 'gas'}
STOP_QUERY = {'water': 'stop-leak', 'cold': 'stop-leak', 'hot': 'stop-leak', 'power': 'stop-power', 'gas': 'stop-gas'}
WANT = {'cold': ['cold'], 'hot': ['hot'], 'power': ['power'], 'gas': ['gas']}   # 'water' = not sure which: every feed
FAMILY = {'water': ('cold', 'hot'), 'cold': ('cold', 'hot'), 'hot': ('cold', 'hot'), 'power': ('power',),
          'gas': ('gas',)}
GAP_QUERIES = ['gap-no-path', 'gap-no-path-power', 'gap-no-path-gas']


def no_path(conn):
    """Every (fixture, feed) whose feed never reaches a main of its own supply."""
    return [(r['name'], r['supply']) for q in GAP_QUERIES for r in store.ask(conn, q)]


def gaps(conn):
    """Every gap in the house record, by kind. A clean house gives four empty lists."""
    return {
        'no_path': sorted({name for name, _ in no_path(conn)}),
        'unused': [r['name'] for r in store.ask(conn, 'gap-unused')],
        'no_picture': [r['name'] for r in store.ask(conn, 'gap-no-picture')],
        'mixed_critical': [r['name'] for r in store.ask(conn, 'gap-mixed-critical')],
        'missing_feed': sorted({name for name, _ in missing_feeds(conn)}),
    }


def counts(conn):
    nodes = {r['label']: r['n'] for r in store.ask(conn, 'node-counts')}
    links = {r['type']: r['n'] for r in store.ask(conn, 'link-counts')}
    return nodes, links


LINK_LIMIT = 12


def chain_ok(conn, name, ups):
    """Would feeding `name` from `ups` make a supply chain of LINK_LIMIT links or more? Lookups stop at that many
    links, so such a save is refused. Returns (ok, why)."""
    ups = [u for u in ups if u and u != '?']
    if not ups:
        return True, ''
    up = store.ask(conn, 'chain-up', names=ups)[0]['up']
    down = store.rows(conn, store.load_query('chain-down')[1], {'name': name})[0]['down']
    total = up + 1 + down
    if total >= LINK_LIMIT:
        return False, f'that would make a chain of {total} links; lookups stop at {LINK_LIMIT}'
    return True, ''


def missing_feeds(conn):
    """Every (fixture, feed) the record says the fixture should have but that has no link, and (fixture, None) for a
    fixture with no feed at all."""
    return [(r['name'], r['supply']) for r in store.ask(conn, 'gap-no-feed')]


def needs_of(conn):
    """{fixture: the feeds it should have}. A fixture with no list falls back to the feeds it has."""
    return {r['name']: list(r['needs']) for r in store.ask(conn, 'fixtures') if r['needs']}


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

    Returns {'feeds', 'want', 'options', 'parts', 'lead', 'unresolved'}:
    - feeds: {feed: the control it comes from}, for the linked feeds of this supply.
    - want: the feeds to cut. Not sure means every water feed the record says the fixture should have.
    - options: single controls that cut every wanted feed, nearest first; ties go to fewer things off.
    - parts: for each wanted feed, the nearest control on it (with the same details as an option).
    - lead: the answer to show first. A full single control if there is one, else the nearest control of each feed
      together (controls, cuts, goes_off, parts). None when a wanted feed has no link in the record.
    - unresolved: the wanted feeds with no link in the record; then no answer can confirm a full shutoff."""
    rows = store.ask(conn, STOP_QUERY[supply], fixture=fixture)
    info = controls(conn)
    feeds = feeds_of(conn)
    have = feeds.get(fixture, {})
    mine = {f: have[f] for f in ('cold', 'hot', 'power', 'gas') if f in have and f in FAMILY[supply]}
    need = [f for f in needs_of(conn).get(fixture, sorted(mine)) if f in FAMILY[supply]]
    want = WANT.get(supply) or sorted(set(need) | set(mine), key=('cold', 'hot', 'power', 'gas').index)
    by = {}
    for r in rows:
        o = by.setdefault(r['control'], dict(control=r['control'], main=bool(r['main']), routes={}, links={}, steps={}))
        f = FEED[r['feed']]
        o['routes'][f], o['links'][f], o['steps'][f] = r['route'], r['links'], r['steps']

    def full(o, of):
        c = info[o['control']]
        return dict(o, steps=max(o['steps'][f] for f in of), cuts=sorted(o['routes']), room=c['room'],
                    picture=c['picture'], spot=c['spot'], slot=c['slot'],
                    remains={f: mine[f] for f in sorted(mine) if f not in o['routes']},
                    goes_off=goes_off(conn, o['control'], info, feeds))
    unresolved = [f for f in want if f not in mine]
    out = [full(o, want) for o in by.values() if not unresolved and all(f in o['routes'] for f in want)]
    out.sort(key=lambda o: (o['steps'], len(o['goes_off']), o['control']))
    parts = []
    for f in want:
        if f in mine and mine[f] in by:
            parts.append(full(by[mine[f]], [f]))
    lead = None
    if not unresolved and out:
        lead = dict(out[0], controls=[out[0]['control']])
    elif not unresolved and len(parts) == len(want) > 1 and len({p['control'] for p in parts}) == len(parts):
        lost = {}
        for p in parts:
            for x in p['goes_off']:
                y = lost.setdefault(x['name'], dict(x, lost=[]))
                y['lost'] = sorted(set(y['lost']) | set(x['lost']))
        off = [dict(x, keeps=sorted(f for f in feeds.get(x['name'], {}) if f not in x['lost'])) for x in lost.values()]
        lead = dict(controls=[p['control'] for p in parts], cuts=list(want), remains={}, parts=parts,
                    goes_off=sorted(off, key=lambda x: x['name']))
    elif len(want) == 1 and parts:
        lead = dict(parts[0], controls=[parts[0]['control']])
    nearest = [p['control'] for p in parts]
    return dict(feeds=mine, want=want, options=out, parts=parts, lead=lead, unresolved=unresolved,
                nearest_each=nearest if len(nearest) > 1 and len(set(nearest)) == len(nearest) else [])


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
        store.ask(mem, 'whatif-cut', control=control)
        lost = [x for x in no_path(mem) if x not in already]
    finally:
        mem.rollback()
        mem.autocommit = True
    assert store.dump(mem) == before, 'the what-if left a trace'
    mem.close()
    return lost
