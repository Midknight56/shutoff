"""The answers the CLI and the tests use. Each one runs the query files; no Cypher lives here."""
from . import store

LEAK_QUERY = {'water': 'stop-leak', 'hot': 'stop-leak', 'power': 'stop-power', 'gas': 'stop-gas'}


def gaps(conn):
    """Every gap in the house record, by kind. A clean house gives four empty lists."""
    return {
        'no_path': sorted({r['name'] for r in store.ask(conn, 'gap-no-path')}),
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


def goes_off(conn, control):
    return store.ask(conn, 'goes-off', control=control)


def stop(conn, fixture, supply='water'):
    """The controls that stop this fixture's supply, nearest first, each with what else goes off when it closes."""
    found = store.ask(conn, LEAK_QUERY[supply], fixture=fixture)
    info = controls(conn)
    out = []
    for r in found:
        c = info[r['control']]
        out.append(dict(control=r['control'], steps=r['steps'], main=bool(r['main']), room=c['room'],
                        picture=c['picture'], goes_off=[x['name'] for x in goes_off(conn, r['control'])]))
    return out


def away(conn):
    """Away for two weeks: what to close, what to switch off, and what must stay on."""
    info = controls(conn)
    close = [n for n, c in info.items() if c['kind'] == 'Valve' and c['main'] and c['supply'] == 'water']
    off, keep = [], []
    for r in store.ask(conn, 'away-breakers'):
        if r['critical'] == 0 and goes_off(conn, r['breaker']):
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
    already = {(r['name'], r['supply']) for r in store.ask(mem, 'gap-no-path')}
    mem.autocommit = False
    try:
        # Closed = cut off from its own source, and no longer a main.
        mem.execute('MATCH (c:Valve|Breaker {name: $c})-[r:WATER_FROM|HOT_FROM|POWER_FROM|GAS_FROM]->() DELETE r',
                    {'c': control})
        mem.execute('MATCH (c:Valve|Breaker {name: $c}) SET c.main = false', {'c': control})
        lost = [(r['name'], r['supply']) for r in store.ask(mem, 'gap-no-path')
                if (r['name'], r['supply']) not in already]
    finally:
        mem.rollback()
        mem.autocommit = True
    assert store.dump(mem) == before, 'the what-if left a trace'
    mem.close()
    return lost
