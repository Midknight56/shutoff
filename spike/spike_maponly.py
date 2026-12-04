import os, shutil
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'maponly')
shutil.rmtree(W, ignore_errors=True)
os.environ['RELATE_SNAPSHOT_FORMAT'] = 'markdown'
import relate
with relate.connect(W) as c:
    c.execute("CREATE (:Valve {name: 'v'})<-[:FED_BY {supply: 'water'}]-(:Fixture {name: 'f'})")
try:
    with relate.connect(W, read_only=True) as c:
        print('reopen ok', c.execute("MATCH ()-[r]->() RETURN type(r) AS t, r.supply AS s").fetchall())
except Exception as e:
    print('reopen FAIL', type(e).__name__, e)
