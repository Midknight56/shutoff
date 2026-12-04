import os, shutil
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'labels')
shutil.rmtree(W, ignore_errors=True)
os.environ['RELATE_SNAPSHOT_FORMAT'] = 'markdown'
import relate
with relate.connect(W) as c:
    for q in ["CREATE CONSTRAINT valve_name IF NOT EXISTS FOR (n:Valve) REQUIRE n.name IS UNIQUE",
              "CREATE (:Valve:Control {name: 'v', main: true})<-[:WATER_FROM]-(:Fixture {name: 'f', critical: false})",
              "CREATE (:Valve {name: 'v'})"]:
        try: c.execute(q); print('ok', q[:50])
        except Exception as e: print('ERR', q[:50], '->', e)
for d, _, fs in os.walk(W):
    if '.relate' in d: continue
    for f in fs: print(os.path.relpath(os.path.join(d, f), W))
print(open(os.path.join(W, 'Control', 'v.md'), encoding='utf-8').read())
shutil.rmtree(os.path.join(W, '.relate'))
for n in os.listdir(W):
    if n.startswith('.relate'): os.remove(os.path.join(W, n))
with relate.connect(W) as c:
    print('after fresh open from notes', c.execute("MATCH (n) RETURN labels(n) AS l, n.name AS n, n.main AS m, n.critical AS c").fetchall())
    print(c.execute("SHOW CONSTRAINTS").fetchall())
