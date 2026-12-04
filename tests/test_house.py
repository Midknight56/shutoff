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
    assert g == {'no_path': [], 'unused': [], 'no_picture': [], 'mixed_critical': [], 'missing_feed': []}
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


BANNED = [r'ALL\s+SHORTEST', r'SHORTEST\s+\d', r'\(\s*\(\s*\)\s*-\s*\[[^\]]*\]\s*->\s*\([^)]*WHERE']
VARLEN = r'\[[^\]]*\*[^\]]*\]'


@pytest.mark.parametrize('fname', store.query_files())
def test_queries_are_safe(fname):
    q, s = store.load_query(fname)
    assert q, f'{fname} has no question line'
    for b in BANNED:
        assert not re.search(b, s, re.I), f'{fname}: banned shape {b}'
    assert len(re.findall(VARLEN, s)) <= 1, f'{fname}: more than one variable-length pattern'
    for m in re.findall(VARLEN, s):
        bound = re.search(r'\*\d*\.\.(\d+)', m)
        assert bound and int(bound.group(1)) <= 12, f'{fname}: a walk with no upper bound, or one past 12: {m}'
    if re.search(r'nodes\s*\(|relationships\s*\(', s):
        # only to read the route of a bounded shortest path, in the RETURN, never to filter a walk
        assert 'shortestPath' in s and 'WHERE' not in s.split('shortestPath', 1)[1], f'{fname}: path function outside a plain return'
        assert not re.search(r'nodes\s*\(|relationships\s*\(', s.rsplit('RETURN', 1)[0]), f'{fname}: path function before RETURN'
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


# ---- fix round 1: hot and cold are separate feeds -------------------------------------------------------------

LEAK_CASES = sorted((fx, feed, ctl) for fx, by in PLANTED['leak'].items() for feed, ctl in by.items())


@pytest.mark.parametrize('fixture,feed,control', LEAK_CASES)
def test_leak_answer_cuts_the_right_feed(house, fixture, feed, control):
    r = checks.stop(house, fixture, feed)
    assert r['options'] and r['options'][0]['control'] == control


def test_shower_each_feed_cut(house):
    """The shower has a cold feed and a hot feed. Each answer says which feed it cuts and which one stays."""
    hot = checks.stop(house, 'main-bath-shower', 'hot')
    assert hot['feeds'] == {'cold': 'upstairs-cold-branch', 'hot': 'hot-main-out'}
    first = hot['options'][0]
    assert (first['control'], first['cuts'], first['remains']) == ('hot-main-out', ['hot'], {'cold': 'upstairs-cold-branch'})
    cold = checks.stop(house, 'main-bath-shower', 'cold')['options'][0]
    assert (cold['control'], cold['cuts'], cold['remains']) == ('upstairs-cold-branch', ['cold'], {'hot': 'hot-main-out'})
    # not sure which: only a control that cuts every feed is offered, and the nearest valve of each feed beside it
    unknown = checks.stop(house, 'main-bath-shower', 'water')
    assert [o['control'] for o in unknown['options']] == ['water-main']
    assert unknown['options'][0]['cuts'] == ['cold', 'hot'] and unknown['options'][0]['remains'] == {}
    assert unknown['nearest_each'] == ['upstairs-cold-branch', 'hot-main-out']
    # the routes come from Relate, fixture first, in order
    assert first['routes']['hot'] == ['main-bath-shower', 'hot-main-out']
    assert unknown['options'][0]['routes']['hot'] == ['main-bath-shower', 'hot-main-out', 'water-heater',
                                                       'heater-cold-in', 'water-main']
    # closing one feed in a what-if cuts that feed only
    assert [x for x in checks.whatif_close(house, 'hot-main-out') if x[0] == 'main-bath-shower'] == \
        [('main-bath-shower', 'HOT_FROM')]
    assert [x for x in checks.whatif_close(house, 'upstairs-cold-branch') if x[0] == 'main-bath-shower'] == \
        [('main-bath-shower', 'WATER_FROM')]


def test_heater_cold_cut_power_on(house):
    """Cut the heater's cold inlet: the heater loses water but keeps power, and every hot tap loses hot water.
    Power to the heater must not count as a way for hot water to reach a main."""
    lost = checks.whatif_close(house, 'heater-cold-in')
    assert ('water-heater', 'WATER_FROM') in lost and ('water-heater', 'POWER_FROM') not in lost
    assert ('main-bath-shower', 'HOT_FROM') in lost and ('main-bath-shower', 'WATER_FROM') not in lost
    assert len([x for x in lost if x[1] == 'HOT_FROM']) == 9
    off = {x['name']: x for x in checks.goes_off(house, 'heater-cold-in')}
    assert off['water-heater']['lost'] == ['cold'] and off['water-heater']['keeps'] == ['power']
    assert off['main-bath-shower']['lost'] == ['hot'] and off['main-bath-shower']['keeps'] == ['cold']


def test_breaker_cuts_power_only(house):
    """The heater breaker stops the heater. It does not turn off the hot taps: they still run, only colder."""
    assert [x['name'] for x in checks.goes_off(house, 'heater-breaker')] == ['water-heater']
    assert checks.goes_off(house, 'heater-breaker')[0]['keeps'] == ['cold']


def test_my_house_edit_remove_photo_and_feeds():
    """The page's own-house queries, on an empty store: several feeds per fixture, a wrong feed type refuses the
    whole save, a control can be edited and removed, and a photo replaces the old one."""
    c = store.connect(':memory:')
    ask = lambda q, **p: store.rows(c, store.load_query(q)[1], p)
    ask('add-room', name='kitchen', floor='ground')
    ask('add-room', name='basement', floor='basement')
    for name, kind, supply, main, frm in [('water-main', 'Valve', 'water', True, ''),
                                          ('cold-stop', 'Valve', 'water', False, 'water-main'),
                                          ('hot-stop', 'Valve', 'hot', False, ''),
                                          ('main-breaker', 'Breaker', 'power', True, '')]:
        assert ask('add-control', name=name, kind=kind, supply=supply, main=main, room='basement', **{'from': frm},
                   spot='by the meter')[0]['why'] == 'ok'
    links = lambda: sorted((r['from'], r['type'], r['to']) for r in ask('supply-links'))
    # a gas valve fed by a water valve: nothing is saved
    assert ask('add-control', name='wrong', kind='Valve', supply='gas', main=False, room='basement',
               **{'from': 'water-main'}, spot='')[0]['why'] == 'supply'
    assert 'wrong' not in {r['name'] for r in ask('controls')}
    # the power feed names a valve, so the whole fixture is refused
    assert ask('save-fixture', name='sink', kind='sink', critical=False, heater=False, room='kitchen', cold='cold-stop',
               hot='hot-stop', power='water-main', gas='')[0]['why'] == 'supply'
    assert 'Fixture' not in checks.counts(c)[0]
    # one fixture, two feeds
    assert ask('save-fixture', name='sink', kind='sink', critical=False, heater=False, room='kitchen', cold='cold-stop',
               hot='hot-stop', power='', gas='')[0]['why'] == 'ok'
    assert [x for x in links() if x[0] == 'sink'] == [('sink', 'HOT_FROM', 'hot-stop'), ('sink', 'WATER_FROM', 'cold-stop')]
    # edit: the cold stop moves to the kitchen and is now fed by nothing; its spot changes
    assert ask('edit-control', name='cold-stop', main=False, room='kitchen', **{'from': ''},
               spot='under the sink, left')[0]['why'] == 'ok'
    ctl = {r['name']: r for r in ask('controls')}
    assert ctl['cold-stop']['room'] == 'kitchen' and ctl['cold-stop']['spot'] == 'under the sink, left'
    assert ('cold-stop', 'WATER_FROM', 'water-main') not in links()
    assert ('sink', 'WATER_FROM') in no_path_pairs(c)
    # a photo, then a second photo: one picture only, the new one
    ask('set-picture', name='cold-stop', file='data:image/jpeg;base64,AAAA')
    ask('set-picture', name='cold-stop', file='data:image/jpeg;base64,BBBB')
    assert {r['name']: r['picture'] for r in ask('controls')}['cold-stop'] == 'data:image/jpeg;base64,BBBB'
    assert checks.counts(c)[0]['Picture'] == 1
    # remove the control: its picture goes too, and the sink's cold feed is now a missing feed
    ask('remove-control', name='cold-stop')
    assert 'cold-stop' not in {r['name'] for r in ask('controls')} and 'Picture' not in checks.counts(c)[0]
    assert [x for x in links() if x[0] == 'sink'] == [('sink', 'HOT_FROM', 'hot-stop')]
    assert ('sink', 'WATER_FROM') in checks.missing_feeds(c)
    ask('remove-fixture', name='sink')
    assert 'Fixture' not in checks.counts(c)[0]
    c.close()


def no_path_pairs(conn):
    return checks.no_path(conn)


def test_import_writes_the_photos(tmp_path):
    """A house exported from the page carries its photos as data URLs. The import writes each one as an image file
    beside the store, and the store points at the file."""
    import base64
    png = base64.b64encode(b'\x89PNG\r\n\x1a\nfake').decode()
    script = "\n".join([
        "CREATE (:Room {name: 'kitchen', floor: 'ground'});",
        "CREATE (:Valve {name: 'cold-stop', main: true, supply: 'water', spot: 'under the sink'});",
        f"CREATE (:Picture {{name: 'cold-stop-photo', file: 'data:image/png;base64,{png}'}});",
        "MATCH (a:Valve {name: 'cold-stop'}), (b:Room {name: 'kitchen'}) CREATE (a)-[:IN]->(b);",
        "MATCH (a:Picture {name: 'cold-stop-photo'}), (b:Valve {name: 'cold-stop'}) CREATE (a)-[:SHOWS]->(b);",
    ]) + "\n"
    f = tmp_path / 'house.cypher'
    f.write_text(script, encoding='utf-8')
    r = subprocess.run([PY, '-m', 'shutoff', 'import', str(f), '--to', str(tmp_path / 'mine')], cwd=ROOT,
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    assert '1 photo' in r.stdout
    photo = tmp_path / 'mine-pictures' / 'cold-stop-photo.png'
    assert photo.read_bytes() == b'\x89PNG\r\n\x1a\nfake'
    with store.connect(str(tmp_path / 'mine'), read_only=True) as c:
        assert checks.controls(c)['cold-stop']['picture'] == 'mine-pictures/cold-stop-photo.png'


def test_hand_edit_of_a_note_is_read_at_the_next_open(tmp_path):
    """The notes store is a house binder a person can edit: change a valve's spot in its note, open again, and the
    answer carries the new spot."""
    import shutil
    copy = tmp_path / 'house'
    shutil.copytree(HOUSE, copy)
    note = copy / 'Valve' / 'kitchen-cold-stop.md'
    text = note.read_text(encoding='utf-8')
    assert 'spot: under the sink, left side, behind the bin' in text
    note.write_text(text.replace('spot: under the sink, left side, behind the bin', 'spot: under the sink, right side'),
                    encoding='utf-8')
    with store.connect(str(copy), read_only=True) as c:
        assert checks.controls(c)['kitchen-cold-stop']['spot'] == 'under the sink, right side'


def test_agent_guide_quotes_the_query_files():
    """docs/AGENT.md quotes 5 query files. Each quote must be the file's statement, word for word."""
    text = open(os.path.join(ROOT, 'docs', 'AGENT.md'), encoding='utf-8').read()
    quoted = re.findall(r'File: \[queries/([\w-]+)\.cypher\].*?```cypher\n(.*?)```', text, re.S)
    assert len(quoted) == 5
    for name, body in quoted:
        assert body.strip() == store.load_query(name)[1], name


def _own_house(tmp_path=None):
    """A small owned house where no single valve cuts both feeds of the tap: the tap's cold comes from the street main,
    and its hot comes from a heater on a second main (a well). Built with the page's own queries."""
    c = store.connect(str(tmp_path / 'own') if tmp_path else ':memory:')
    ask = lambda q, **p: store.rows(c, store.load_query(q)[1], p)
    ask('add-room', name='kitchen', floor='ground')
    for name, supply, main, frm in [('street-main', 'water', True, ''), ('well-main', 'water', True, ''),
                                    ('sink-cold', 'water', False, 'street-main')]:
        assert ask('add-control', name=name, kind='Valve', supply=supply, main=main, room='kitchen', **{'from': frm},
                   spot='by the wall')[0]['why'] == 'ok'
    assert ask('save-fixture', name='heater', kind='appliance', critical=False, heater=True, room='kitchen',
               cold='well-main', hot='', power='', gas='')[0]['why'] == 'ok'
    assert ask('add-control', name='heater-out', kind='Valve', supply='hot', main=False, room='kitchen',
               **{'from': 'heater'}, spot='on top of the heater')[0]['why'] == 'ok'
    assert ask('save-fixture', name='tap', kind='tap', critical=False, heater=False, room='kitchen', cold='sink-cold',
               hot='heater-out', power='', gas='')[0]['why'] == 'ok'
    return c, ask


def test_not_sure_leads_with_the_pair_when_no_single_valve_cuts_both():
    c, ask = _own_house()
    r = checks.stop(c, 'tap', 'water')
    assert r['options'] == [], 'no single valve cuts both feeds here'
    assert r['lead']['controls'] == ['sink-cold', 'heater-out'], r['lead']
    assert r['lead']['cuts'] == ['cold', 'hot'] and r['unresolved'] == []
    # the hot side alone still leads with one valve
    assert checks.stop(c, 'tap', 'hot')['lead']['controls'] == ['heater-out']
    c.close()


def test_cli_prints_the_pair_and_the_unresolved_feed(tmp_path):
    c, ask = _own_house(tmp_path)
    # a second tap that should have hot water, but its hot feed is not in the record
    assert ask('save-fixture', name='tub', kind='tub', critical=False, heater=False, room='kitchen', cold='sink-cold',
               hot='heater-out', power='', gas='')[0]['why'] == 'ok'
    ask('remove-control', name='heater-out')
    c.close()
    run = lambda *a: subprocess.run([PY, '-m', 'shutoff', '--store', str(tmp_path / 'own'), *a], cwd=ROOT,
                                    capture_output=True, text=True, timeout=60)
    p = run('stop', 'tap')
    assert 'cannot confirm a full shutoff: no hot water feed in the record' in p.stdout, p.stdout + p.stderr
    assert 'close sink-cold in the kitchen: it cuts cold water only, where: by the wall, picture: none in the record, 2 things go off' in p.stdout, p.stdout
    c = store.connect(str(tmp_path / 'own'))
    ask = lambda q, **p: store.rows(c, store.load_query(q)[1], p)
    assert ask('add-control', name='heater-out', kind='Valve', supply='hot', main=False, room='kitchen',
               **{'from': 'heater'}, spot='on top of the heater')[0]['why'] == 'ok'
    ask('save-fixture', name='tap', kind='tap', critical=False, heater=False, room='kitchen', cold='sink-cold',
        hot='heater-out', power='', gas='')
    c.close()
    p = run('stop', 'tap')
    assert 'close sink-cold and heater-out: together they cut cold water and hot water' in p.stdout, p.stdout + p.stderr


def test_feed_checks_refuse_loops_wrong_sources_and_keep_the_old_link():
    c, ask = _own_house()
    links = lambda: sorted((r['from'], r['type'], r['to']) for r in ask('supply-links'))
    assert ask('add-control', name='branch', kind='Valve', supply='water', main=False, room='kitchen',
               **{'from': 'sink-cold'}, spot='')[0]['why'] == 'ok'
    before = links()
    # two valves made to feed each other
    r = ask('edit-control', name='sink-cold', main=False, room='kitchen', **{'from': 'branch'}, spot='by the wall')
    assert r[0]['why'] == 'loop' and links() == before, r
    # a valve fed by itself
    assert ask('edit-control', name='sink-cold', main=False, room='kitchen', **{'from': 'sink-cold'},
               spot='by the wall')[0]['why'] == 'loop'
    # the tap is fed by heater-out, so feeding heater-out from the tap is a loop
    assert ask('edit-control', name='heater-out', main=False, room='kitchen', **{'from': 'tap'},
               spot='')[0]['why'] == 'loop'
    # hot water only from a hot valve or a heater, never from another fixture
    assert ask('add-control', name='odd', kind='Valve', supply='hot', main=False, room='kitchen', **{'from': 'tap'},
               spot='')[0]['why'] == 'supply'
    # a feed that is not in the record
    assert ask('add-control', name='odd', kind='Valve', supply='water', main=False, room='kitchen',
               **{'from': 'nothing-here'}, spot='')[0]['why'] == 'missing'
    assert 'odd' not in {r['name'] for r in ask('controls')}
    # the heater's hot feed from its own hot valve is a loop; the old feeds stay
    r = ask('save-fixture', name='heater', kind='appliance', critical=False, heater=True, room='kitchen',
            cold='well-main', hot='heater-out', power='', gas='')
    assert r[0]['why'] == 'loop' and links() == before, r
    assert links() == before
    c.close()


def test_a_removed_feed_is_a_gap_even_when_another_feed_stays():
    c, ask = _own_house()
    assert checks.gaps(c)['missing_feed'] == []
    ask('remove-control', name='heater-out')
    assert checks.gaps(c)['missing_feed'] == ['tap']
    assert ('tap', 'HOT_FROM') in checks.missing_feeds(c)
    c.close()


def test_cards_agree_with_the_record():
    """Each drawn card says it is an illustration. A valve drawn as a wheel is never called a lever in its spot, and
    a lever is never called a wheel. A breaker card marks the breaker's own slot and says the same slot number."""
    from shutoff import cards, house
    h = house.demo()
    spots = {v['name']: v.get('spot') or '' for v in h['valves']}
    made = cards.all_cards(h)
    for v in h['valves']:
        svg = made.get(f"{v['name']}.svg")
        if not svg:
            continue
        assert 'ILLUSTRATION' in svg
        if 'Turn the wheel' in svg:
            assert 'lever' not in spots[v['name']], v['name']
        if 'Turn the lever' in svg:
            assert 'wheel' not in spots[v['name']], v['name']
    for b in h['breakers']:
        svg = made.get(f"{b['name']}.svg")
        if not svg or b['main']:
            continue
        assert f"slot {b['slot']}" in svg, b['name']
        marked = re.findall(r'>(\d+)</text><rect x="150" y="\d+" width="120" height="16" rx="3" fill="#1f9d74"', svg)
        assert marked == [str(b['slot'])], (b['name'], marked)


def test_away_makes_no_licensing_claim():
    out = subprocess.run([PY, '-m', 'shutoff', 'away'], cwd=ROOT, capture_output=True, text=True, timeout=60).stdout
    assert out.strip().splitlines()[-1] == 'gas: leave it as it is.'


def _chain(c, n):
    """A straight chain of n cold valves under one main, and a tap at the bottom: n + 1 links from the tap up."""
    store.rows(c, "CREATE (:Room {name: 'cellar', floor: 'basement'})", {})
    store.rows(c, "CREATE (:Valve {name: 'v0', supply: 'water', main: true})", {})
    for i in range(1, n + 1):
        store.rows(c, f"MATCH (u:Valve {{name: 'v{i - 1}'}}) CREATE (:Valve {{name: 'v{i}', supply: 'water', main: false}})-[:WATER_FROM]->(u)", {})
    store.rows(c, f"MATCH (u:Valve {{name: 'v{n}'}}) CREATE (:Fixture {{name: 'deep-tap', kind: 'tap', critical: false, needs: ['cold']}})-[:WATER_FROM]->(u)", {})
    store.rows(c, "MATCH (n) WHERE n:Valve OR n:Fixture MATCH (r:Room {name: 'cellar'}) CREATE (n)-[:IN]->(r)", {})


def test_chain_queries_count_links_up_and_down():
    c, ask = _own_house()
    assert ask('chain-up', names=['sink-cold'])[0]['up'] == 1
    assert ask('chain-up', names=['heater-out'])[0]['up'] == 2, 'heater-out > heater > well-main'
    assert ask('chain-down', name='street-main')[0]['down'] == 2, 'street-main < sink-cold < tap'
    assert ask('chain-down', name='nothing-here')[0]['down'] == 0
    assert ask('chain-limit')[0]['deep'] == 0
    c.close()
    c = store.connect(':memory:')
    _chain(c, 11)
    assert store.ask(c, 'chain-limit')[0]['deep'] > 0, 'tap > v11 > ... > v0 is 12 links'
    c.close()


def test_a_save_that_makes_a_chain_of_12_links_is_refused():
    c = store.connect(':memory:')
    _chain(c, 10)
    ok, why = checks.chain_ok(c, 'v11', ['v10'])
    assert ok, why
    ok, why = checks.chain_ok(c, 'new-tap', ['v10'])
    assert ok
    _chain_more = "MATCH (u:Valve {name: 'v10'}) CREATE (:Valve {name: 'v11', supply: 'water', main: false})-[:WATER_FROM]->(u)"
    store.rows(c, _chain_more, {})
    ok, why = checks.chain_ok(c, 'v12', ['v11'])
    assert not ok and '12' in why
    c.close()


def test_depends_flags_a_route_at_the_link_limit(tmp_path):
    c = store.connect(str(tmp_path / 'deep'))
    _chain(c, 11)
    c.close()
    out = subprocess.run([PY, '-m', 'shutoff', '--store', str(tmp_path / 'deep'), 'depends', 'deep-tap'], cwd=ROOT,
                         capture_output=True, text=True, timeout=60).stdout
    assert 'incomplete: a route reaches the 12 link limit, so the record may go further' in out, out


def test_heater_flag_stays_while_it_feeds_hot_valves():
    c, ask = _own_house()
    r = ask('save-fixture', name='heater', kind='appliance', critical=False, heater=False, room='kitchen',
            cold='well-main', hot='', power='', gas='')
    assert r[0]['why'] == 'heater'
    assert {r['name']: r['heater'] for r in ask('fixtures')}['heater'] is True
    c.close()


def test_an_unknown_feed_is_expected_but_not_linked():
    c, ask = _own_house()
    assert ask('save-fixture', name='tub', kind='tub', critical=False, heater=False, room='kitchen', cold='sink-cold',
               hot='?', power='', gas='')[0]['why'] == 'ok'
    assert {r['name']: list(r['needs']) for r in ask('fixtures')}['tub'] == ['cold', 'hot']
    assert ('tub', 'HOT_FROM') in checks.missing_feeds(c)
    r = checks.stop(c, 'tub', 'water')
    assert r['unresolved'] == ['hot'] and r['lead'] is None
    c.close()


def test_breaker_panel_comes_from_in_panel():
    with store.connect(HOUSE_RL, read_only=True) as c:
        panels = {r['name']: r['panel'] for r in store.ask(c, 'controls') if r['kind'] == 'Breaker'}
    assert panels['fridge-circuit'] == 'main-panel' and None not in panels.values()
