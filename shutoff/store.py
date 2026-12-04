"""Open a Relate store, write a house into it through Cypher, read it back, and run the query files.

A folder store uses the markdown codec: one note per thing, so the house record reads like a binder.
The code never writes a note itself. Relate's codec writes them.
"""

import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUERIES = os.path.join(ROOT, 'queries')
LABELS = ['Room', 'Valve', 'Breaker', 'Panel', 'Fixture', 'Picture', 'Service']
SUPPLY_TYPES = ['WATER_FROM', 'HOT_FROM', 'POWER_FROM', 'GAS_FROM']


def _relate():
    os.environ.setdefault('RELATE_SNAPSHOT_FORMAT', 'markdown')
    import relate
    return relate


def connect(path, read_only=False):
    """Open a store. A folder path is a notes store (markdown codec); a path ending in .rl is one file."""
    relate = _relate()
    conn = relate.connect(path, read_only=read_only)
    if not read_only:
        # Constraints are not kept in the notes, so every writable open sets them again.
        for label in LABELS:
            conn.execute(f'CREATE CONSTRAINT {label.lower()}_name IF NOT EXISTS FOR (n:{label}) REQUIRE n.name IS UNIQUE')
    return conn


def rows(conn, query, params=None):
    return [dict(r) for r in conn.execute(query, params or {}).fetchall()]


# ---- query files ----------------------------------------------------------------------------------------------

def query_files():
    return sorted(f for f in os.listdir(QUERIES) if f.endswith('.cypher'))


def load_query(name):
    """Return (question, statement) of queries/<name>.cypher. `name` may leave out the number and extension."""
    files = [f for f in query_files() if f == name or f[3:-7] == name or f[:-7] == name]
    if len(files) != 1:
        raise KeyError(f'no single query file named {name!r}')
    text = open(os.path.join(QUERIES, files[0]), encoding='utf-8').read()
    lines = text.splitlines()
    question = lines[0].lstrip('/ ').strip() if lines and lines[0].startswith('//') else ''
    statement = '\n'.join(l for l in lines if not l.lstrip().startswith('//')).strip()
    return question, statement


def ask(conn, name, **params):
    return rows(conn, load_query(name)[1], params)


# ---- writing a house -----------------------------------------------------------------------------------------

def write_house(conn, house):
    """Write the plain data of house.py into an empty store, all through Cypher, in one transaction."""
    from .house import TYPES
    conn.autocommit = False
    try:
        x = lambda q, **p: conn.execute(q, p)
        x('UNWIND $rows AS r CREATE (:Room {name: r.name, floor: r.floor})', rows=house['rooms'])
        x('UNWIND $rows AS r CREATE (:Panel {name: r.name})', rows=house['panels'])
        x('UNWIND $rows AS r MATCH (p:Panel {name: r.name}), (room:Room {name: r.room}) CREATE (p)-[:IN]->(room)',
          rows=house['panels'])
        x('UNWIND $rows AS r CREATE (:Valve {name: r.name, supply: r.supply, main: r.main, spot: r.spot})',
          rows=house['valves'])
        x('UNWIND $rows AS r MATCH (v:Valve {name: r.name}), (room:Room {name: r.room}) CREATE (v)-[:IN]->(room)',
          rows=house['valves'])
        for v in house['valves']:
            if v['fed_by']:
                x(f"MATCH (a:Valve {{name: $a}}), (b:Valve {{name: $b}}) CREATE (a)-[:{TYPES[v['supply']]}]->(b)",
                  a=v['name'], b=v['fed_by'])
        x('UNWIND $rows AS r CREATE (:Breaker {name: r.name, amps: r.amps, main: r.main, slot: r.slot, spot: r.spot})',
          rows=house['breakers'])
        x('UNWIND $rows AS r MATCH (b:Breaker {name: r.name}), (p:Panel {name: r.panel})-[:IN]->(room:Room) '
          'CREATE (b)-[:IN_PANEL]->(p), (b)-[:IN]->(room)', rows=house['breakers'])
        main = {b['panel']: b['name'] for b in house['breakers'] if b['main']}
        fed_panels = {f['panel'] for f in house['panel_feeds']}
        for b in house['breakers']:
            if b['main']:
                continue
            if b['panel'] in main:      # a breaker in the main panel is fed by the main breaker
                x('MATCH (a:Breaker {name: $a}), (m:Breaker {name: $m}) CREATE (a)-[:POWER_FROM]->(m)',
                  a=b['name'], m=main[b['panel']])
            elif b['panel'] in fed_panels:  # a breaker in a sub panel is fed by that panel
                x('MATCH (a:Breaker {name: $a}), (p:Panel {name: $p}) CREATE (a)-[:POWER_FROM]->(p)',
                  a=b['name'], p=b['panel'])
        x('UNWIND $rows AS r MATCH (p:Panel {name: r.panel}), (b:Breaker {name: r.breaker}) '
          'CREATE (p)-[:POWER_FROM]->(b)', rows=house['panel_feeds'])
        heaters = {h['fixture'] for h in house['hot_sources']}
        # needs: the feeds the record says each fixture should have, so a lost feed shows up as a gap
        rows = [dict(f, heater=f['name'] in heaters, needs=[{'water': 'cold'}.get(s, s) for s in ('water', 'hot', 'power', 'gas')
                                                          if s in f['feeds']]) for f in house['fixtures']]
        x('UNWIND $rows AS r CREATE (:Fixture {name: r.name, kind: r.kind, critical: r.critical, heater: r.heater, '
          'needs: r.needs})', rows=rows)
        x('UNWIND $rows AS r MATCH (f:Fixture {name: r.name}), (room:Room {name: r.room}) CREATE (f)-[:IN]->(room)',
          rows=house['fixtures'])
        for f in house['fixtures']:
            for supply, by in f['feeds'].items():
                x(f'MATCH (a:Fixture {{name: $a}}), (b:Valve|Breaker {{name: $b}}) CREATE (a)-[:{TYPES[supply]}]->(b)',
                  a=f['name'], b=by)
        for h in house['hot_sources']:
            x('MATCH (v:Valve {name: $v}), (f:Fixture {name: $f}) CREATE (v)-[:HOT_FROM]->(f)', v=h['valve'],
              f=h['fixture'])
        controls = [v['name'] for v in house['valves']] + [b['name'] for b in house['breakers']]
        cards = [dict(name=f'{c}-card', file=f'pictures/{c}.svg', control=c)
                 for c in controls if c not in house['no_picture']]
        x('UNWIND $rows AS r MATCH (c:Valve|Breaker {name: r.control}) '
          'CREATE (:Picture {name: r.name, file: r.file})-[:SHOWS]->(c)', rows=cards)
        x('UNWIND $rows AS r MATCH (t {name: r.on}) CREATE (:Service {name: r.name, date: r.date, what: r.what, '
          'who: r.who})-[:ON]->(t)', rows=house['services'])
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.autocommit = True


# ---- reading a store back, and the seed script ---------------------------------------------------------------

_KEEP = re.compile(r'^[A-Za-z_][A-Za-z0-9_]*$')


def dump(conn):
    """Every node (label, properties) and every link (type, from, to), sorted, so two stores compare equal."""
    nodes = []
    for r in rows(conn, 'MATCH (n) RETURN labels(n) AS labels, properties(n) AS props'):
        props = {k: v for k, v in r['props'].items() if k not in ('type', 'labels', 'body')}
        nodes.append((sorted(r['labels'])[0] if len(r['labels']) == 1 else '|'.join(sorted(r['labels'])), props))
    links = [(r['t'], r['a'], r['b']) for r in rows(
        conn, 'MATCH (a)-[r]->(b) RETURN type(r) AS t, a.name AS a, b.name AS b')]
    nodes.sort(key=lambda n: (n[0], n[1]['name']))
    links.sort()
    return nodes, links


def _lit(v):
    if isinstance(v, (list, tuple)):
        return '[' + ', '.join(_lit(x) for x in v) + ']'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return repr(v)
    if v is None:
        return 'null'
    return "'" + str(v).replace('\\', '\\\\').replace("'", "\\'") + "'"


def seed_script(conn):
    """The store as a Cypher script the browser build can run (it cannot open a .rl file or a folder)."""
    nodes, links = dump(conn)
    label_of = {p['name']: label for label, p in nodes}
    out = ['// The demo house as one Cypher script. Made by `python -m shutoff build`. Do not edit by hand.']
    for label, props in nodes:
        for k in props:
            assert _KEEP.match(k), k
        body = ', '.join(f'{k}: {_lit(props[k])}' for k in sorted(props, key=lambda k: (k != 'name', k)))
        out.append(f'CREATE (:{label} {{{body}}});')
    for t, a, b in links:
        out.append(f"MATCH (a:{label_of[a]} {{name: {_lit(a)}}}), (b:{label_of[b]} {{name: {_lit(b)}}}) "
                   f"CREATE (a)-[:{t}]->(b);")
    return '\n'.join(out) + '\n'


def load_script(conn, script):
    """Run a seed script (one statement per line ending in ;) in one transaction."""
    conn.autocommit = False
    try:
        for line in script.splitlines():
            line = line.strip()
            if line and not line.startswith('//'):
                conn.execute(line.rstrip(';'))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.autocommit = True
