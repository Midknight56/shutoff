"""Spike a and c: make a .rl store from Python; write a link with a property through Cypher into a notes store."""
import os, shutil, sys
WORK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
shutil.rmtree(WORK, ignore_errors=True)
os.makedirs(WORK)
os.environ['RELATE_SNAPSHOT_FORMAT'] = 'markdown'
import relate

rl = os.path.join(WORK, 'tiny.rl')
with relate.connect(rl) as c:
    c.execute("CREATE (:Valve {name: 'main-water'})<-[:FED_BY {supply: 'water'}]-(:Fixture {name: 'kitchen-tap'})")
print('rl bytes', os.path.getsize(rl))

vault = os.path.join(WORK, 'vault')
with relate.connect(vault) as c:
    c.execute("CREATE (:Valve {name: 'main-water'})<-[:FED_BY {supply: 'water'}]-(:Fixture {name: 'kitchen-tap'})")
    c.execute("MATCH (v:Valve {name: 'main-water'}) CREATE (:Fixture {name: 'hose'})-[:FED_BY]->(v)")
for d, _, fs in os.walk(vault):
    if '.relate' in d:
        continue
    for f in fs:
        if f.endswith('.md') and 'index' not in f and f != 'log.md':
            p = os.path.join(d, f)
            print('---', os.path.relpath(p, vault)); print(open(p, encoding='utf-8').read())
with relate.connect(vault, read_only=True) as c:
    print('read back', c.execute("MATCH (f)-[r:FED_BY]->(v) RETURN f.name AS f, r.supply AS s, v.name AS v ORDER BY f").fetchall())
