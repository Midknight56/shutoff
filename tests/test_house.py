"""Master plan tests 2 to 6 and 9, and the entry's own tests. Run them under the guard:
python -I tools/guard.py --mem-mb 1500 --secs 120 -- .venv\\Scripts\\python.exe -m pytest -q
"""
import hashlib
import json
import os
import re
import subprocess
import sys

import pytest

from conftest import FIXED, HOUSE, HOUSE_RL, ROOT
from shutoff import checks, store

PLANTED = json.load(open(os.path.join(ROOT, 'tests', 'planted.json'), encoding='utf-8'))
PY = sys.executable


def test_findings_exact(house):
    assert checks.gaps(house) == PLANTED['gaps']


def test_clean_copy_is_clean(fixed):
    g = checks.gaps(fixed)
    assert g == {'no_path': [], 'unused': [], 'no_picture': [], 'mixed_critical': []}
    nodes, _ = checks.counts(fixed)
    assert nodes['Fixture'] > 60


def _summary(conn):
    nodes, links = checks.counts(conn)
    return nodes, links, checks.gaps(conn)


def test_three_stores_agree(house):
    seed = open(os.path.join(ROOT, 'web', 'public', 'seed.cypher'), encoding='utf-8').read()
    mem = store.connect(':memory:')
    store.load_script(mem, seed)
    with store.connect(HOUSE_RL, read_only=True) as rl:
        a, b, c = _summary(house), _summary(rl), _summary(mem)
        assert store.dump(house) == store.dump(rl) == store.dump(mem)
    assert a == b == c
    assert sum(a[0].values()) > 150


BANNED = [r'ALL\s+SHORTEST', r'SHORTEST\s+\d', r'\(\s*\(\s*\)\s*-\s*\[[^\]]*\]\s*->\s*\([^)]*WHERE', r'nodes\s*\(']
VARLEN = r'\[[^\]]*\*[^\]]*\]'


@pytest.mark.parametrize('fname', store.query_files())
def test_queries_are_safe(fname):
    q, s = store.load_query(fname)
    assert q, f'{fname} has no question line'
    for b in BANNED:
        assert not re.search(b, s, re.I), f'{fname}: banned shape {b}'
    assert len(re.findall(VARLEN, s)) <= 1, f'{fname}: more than one variable-length pattern'
    for m in re.findall(VARLEN, s):
        assert re.search(r'\*\d*\.\.\d+', m), f'{fname}: a variable-length pattern without an upper bound: {m}'
    assert ';' not in s, f'{fname}: more than one statement'
    m = re.search(VARLEN, s)
    if m and 'shortestPath' not in s:
        # A filter right after a walk is pushed down into the walk by the planner (300 MB in 0.5 s, 3 Dec,
        # master plan rule 3b). So the clause after a walk must close the set first.
        after = s[m.end():]
        after = after[after.index(')') + 1:].lstrip()
        assert re.match(r'WITH (\w+, )*collect\(DISTINCT \w+\) AS \w+|WITH DISTINCT \w+ SET ', after), \
            f'{fname}: unsafe clause after the walk: {after[:50]}'
    # it runs under the guard, in under 2 s and 300 MB, on the demo house
    r = subprocess.run([PY, '-I', os.path.join(ROOT, 'tools', 'guard.py'), '--mem-mb', '300', '--secs', '2', '--',
                        PY, os.path.join(ROOT, 'tests', 'run_one.py'), HOUSE_RL, fname],
                       capture_output=True, text=True, timeout=30)
    assert r.returncode == 0, r.stdout + r.stderr


def _hash_folder(path):
    h = hashlib.sha256()
    for d, dirs, files in sorted(os.walk(path)):
        dirs.sort()
        for f in sorted(files):
            if f.startswith('.relate.'):
                continue
            p = os.path.join(d, f)
            h.update(os.path.relpath(p, path).encode())
            h.update(open(p, 'rb').read())
    return h.hexdigest()


def test_whatif_leaves_no_trace(house):
    files_before = _hash_folder(HOUSE)
    dump_before = store.dump(house)
    lost = checks.whatif_close(house, 'upstairs-cold-branch')
    assert ('main-bath-toilet', 'WATER_FROM') in lost and len(lost) == 6
    assert store.dump(house) == dump_before
    assert _hash_folder(HOUSE) == files_before


def test_no_cycles(house):
    assert store.ask(house, 'cycles') == [{'looped': 0}]


def test_one_feed_per_supply(house):
    assert store.ask(house, 'double-feeds') == []


@pytest.mark.parametrize('fixture,valve', sorted(PLANTED['nearest_valve_for_leak'].items()))
def test_nearest_control(house, fixture, valve):
    found = checks.stop(house, fixture, 'water')
    assert found and found[0]['control'] == valve


@pytest.mark.parametrize('control,names', sorted(PLANTED['goes_off'].items()))
def test_goes_off_exact(house, control, names):
    assert [x['name'] for x in checks.goes_off(house, control)] == names


def test_four_steps_across_two_supplies(house):
    """Risk 1 of the plan: one answer that needs 4 steps across two supplies."""
    r = store.ask(house, 'depends-on', fixture='main-bath-shower')
    steps = {x['control']: x['steps'] for x in r}
    assert steps['main-breaker'] == 4 and steps['heater-breaker'] == 3 and steps['water-main'] == 2


def test_away_list(house):
    r = checks.away(house)
    assert r['close'] == ['water-main']
    assert r['keep_on'] == ['basement-circuit', 'freezer-circuit', 'fridge-circuit', 'furnace-circuit', 'smoke-alarms']
    assert 'garage-subpanel-feed' in r['switch_off'] and 'car-charger' not in r['switch_off']
    assert 'spare-breaker' not in r['switch_off']


def test_import_round_trip(tmp_path):
    seed = os.path.join(ROOT, 'web', 'public', 'seed.cypher')
    out = tmp_path / 'mine'
    r = subprocess.run([PY, '-m', 'shutoff', 'import', seed, '--to', str(out)], cwd=ROOT, capture_output=True,
                       text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    with store.connect(str(out), read_only=True) as a, store.connect(HOUSE, read_only=True) as b:
        assert checks.counts(a) == checks.counts(b)
    assert (tmp_path / 'mine.rl').exists()
    assert (out / 'Valve' / 'water-main.md').exists()
