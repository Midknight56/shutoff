"""python -m shutoff <command>. Run `python -m shutoff help` for the list."""
import argparse
import base64
import json
import os
import re
import shutil
import sys

from . import checks, store

ROOT = store.ROOT
DEFAULT = os.path.join(ROOT, 'store', 'house')


def _t(name):
    return name.replace('-', ' ')


def _open(path, read_only=True):
    return store.connect(path, read_only=read_only)


def cmd_check(a):
    with _open(a.store) as c:
        nodes, links = checks.counts(c)
        g = checks.gaps(c)
    if a.json:
        print(json.dumps({'nodes': nodes, 'links': links, 'gaps': g}, indent=1, sort_keys=True))
        return 0
    print(f"{nodes.get('Room', 0)} rooms, {nodes.get('Fixture', 0)} fixtures, {nodes.get('Valve', 0)} valves, "
          f"{nodes.get('Breaker', 0)} breakers, {nodes.get('Panel', 0)} panels")
    words = {'no_path': 'no way back to a main', 'unused': 'feeds nothing', 'no_picture': 'has no picture',
             'mixed_critical': 'carries a critical thing beside ordinary ones', 'missing_feed': 'is missing a feed it should have'}
    total = sum(len(v) for v in g.values())
    with _open(a.store) as c:
        missing = checks.missing_feeds(c)
    for k, names in g.items():
        for n in names:
            if k == 'missing_feed':
                lost = [FEED_WORDS[checks.FEED[t]] for x, t in missing if x == n and t]
                print(f"gap: {n} " + (f"has no {' or '.join(lost)} feed in the record" if lost else 'has no feed in the record'))
            else:
                print(f'gap: {n} {words[k]}')
    print(f'{total} gaps' if total else 'no gaps')
    return 0


FEED_WORDS = {'cold': 'cold water', 'hot': 'hot water', 'power': 'power', 'gas': 'gas'}


def _feeds(names):
    return ' and '.join(FEED_WORDS[f] for f in names)


def _off_line(off):
    """One fixture that loses supply: its name, what it loses, and what it keeps (only when that matters)."""
    keep = [k for k in off['keeps'] if k in ('cold', 'hot')] if set(off['lost']) & {'cold', 'hot'} else []
    return off['name'] + (f" ({off['lost'][0]} only, {keep[0]} stays)" if len(off['lost']) == 1 and keep else '')


def cmd_stop(a):
    with _open(a.store) as c:
        r = checks.stop(c, a.fixture, a.supply)
    verb = 'switch off' if a.supply == 'power' else 'close'
    if len(r['want']) > 1 or len(r['feeds']) > 1:
        which = {'water': 'not sure if hot or cold', 'cold': 'the cold side', 'hot': 'the hot side'}.get(a.supply, a.supply)
        print(f"leak at {a.fixture}, {which}. It has {len(r['feeds'])} {'feed' if len(r['feeds']) == 1 else 'feeds'}"
              + (': ' + ', '.join(f"{FEED_WORDS[f]} from {ctl}" for f, ctl in r['feeds'].items()) if r['feeds'] else ''))
    if r['unresolved']:
        print('cannot confirm a full shutoff: ' + ', '.join(f"no {FEED_WORDS[f]} feed in the record" for f in r['unresolved']))
        for p in r['parts']:
            print(f"{verb} {p['control']} in the {_t(p['room'])}: it cuts {_feeds([f for f in p['cuts'] if f in r['want']])} only"
                  + (f", where: {p['spot']}" if p['spot'] else '') + f", picture: {p['picture'] or 'none in the record'}"
                  + f", {len(p['goes_off'])} {'thing goes' if len(p['goes_off']) == 1 else 'things go'} off")
        if a.supply == 'gas':
            print('gas: close the valve only if you can do so safely, leave the house, and call your gas company or a '
                  'licensed gas fitter from outside. Do not relight anything.')
        if a.supply == 'power':
            print('switch off only. Call a licensed electrician for any wiring work.')
        return 1
    lead = r['lead']
    if not lead:
        print(f"nothing in the record stops {a.supply} at {a.fixture}")
        return 1
    if len(lead['controls']) > 1:
        print(f"{verb} {' and '.join(lead['controls'])}: together they cut {_feeds(lead['cuts'])}")
        for p in lead['parts']:
            print(f"  {p['control']} in the {_t(p['room'])}: {_feeds([f for f in p['cuts'] if f in r['want']])}"
                  + (f", where: {p['spot']}" if p['spot'] else '') + f", picture: {p['picture'] or 'none in the record'}")
    else:
        print(f"{verb} {lead['control']} in the {_t(lead['room'])}: it cuts {_feeds(lead['cuts'])}")
        for f, ctl in lead['remains'].items():
            print(f"still on: {FEED_WORDS[f]} from {ctl}")
        if lead['spot']:
            print(f"where: {lead['spot']}")
        print(f"picture: {lead['picture'] or 'none in the record'}")
    print(f"goes off with it ({len(lead['goes_off'])}): {', '.join(_off_line(x) for x in lead['goes_off'])}")
    if r['nearest_each'] and len(lead['controls']) == 1:
        print('or close both nearest valves: ' + ' and '.join(r['nearest_each']))
    main = next((o for o in r['options'] if o['main']), None)
    if main and main['control'] not in lead['controls']:
        print(f"the main, {main['control']}, would turn off {len(main['goes_off'])} things")
    if a.supply == 'gas':
        print('gas: close the valve only if you can do so safely, leave the house, and call your gas company or a '
              'licensed gas fitter from outside. Do not relight anything.')
    if a.supply == 'power':
        print('switch off only. Call a licensed electrician for any wiring work.')
    return 0


def cmd_off(a):
    with _open(a.store) as c:
        off = checks.goes_off(c, a.control)
    crit = [x['name'] for x in off if x['critical']]
    print(f"{len(off)} {'thing loses' if len(off) == 1 else 'things lose'} supply: " + ', '.join(_off_line(x) for x in off))
    if crit:
        print('critical: ' + ', '.join(crit))
    return 0


def cmd_depends(a):
    with _open(a.store) as c:
        r = store.ask(c, 'depends-on', fixture=a.fixture)
    for x in r:
        print(f"{x['steps']} {'step' if x['steps'] == 1 else 'steps'}: {x['control']} ({x['kind'].lower()}"
              f"{', main' if x['main'] else ''}){' via ' + ' > '.join(x['route'][1:-1]) if len(x['route']) > 2 else ', direct'}")
    if any(x['steps'] >= checks.LINK_LIMIT for x in r):
        print(f'incomplete: a route reaches the {checks.LINK_LIMIT} link limit, so the record may go further')
    return 0


def cmd_away(a):
    with _open(a.store) as c:
        r = checks.away(c)
    print('close: ' + ', '.join(r['close']))
    print('switch off: ' + ', '.join(r['switch_off']))
    print('keep on: ' + ', '.join(r['keep_on']))
    print('gas: leave it as it is.')
    return 0


def cmd_whatif(a):
    with _open(a.store) as c:
        lost = checks.whatif_close(c, a.control)
    sup = {'WATER_FROM': 'cold water', 'HOT_FROM': 'hot water', 'POWER_FROM': 'power', 'GAS_FROM': 'gas'}
    print(f"if {a.control} were closed, {len(lost)} {'supply is' if len(lost) == 1 else 'supplies are'} cut:")
    for name, s in lost:
        print(f'  {name} loses {sup.get(s, s)}')
    print('rolled back: the house is unchanged')
    return 0


PHOTO = re.compile(r"CREATE \(:Picture \{name: '([a-z0-9-]+)', file: 'data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)'")


def _photos_to_files(script, to):
    """Write each photo the page put in the export (a data URL) as an image file beside the store, and point the
    picture at that file. Returns the new script and the number of photos."""
    folder = to.rstrip('/\\') + '-pictures'
    rel = os.path.basename(folder)
    n = 0

    def save(m):
        nonlocal n
        name, kind, data = m.groups()
        ext = 'jpg' if kind == 'jpeg' else kind
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, f'{name}.{ext}'), 'wb') as f:
            f.write(base64.b64decode(data))
        n += 1
        return f"CREATE (:Picture {{name: '{name}', file: '{rel}/{name}.{ext}'"
    return PHOTO.sub(save, script), n


def cmd_import(a):
    script = open(a.file, encoding='utf-8').read()
    if os.path.exists(a.to):
        print(f'{a.to} exists; pick a new folder')
        return 2
    script, photos = _photos_to_files(script, a.to)
    with store.connect(a.to) as c:
        store.load_script(c, script)
        nodes, links = checks.counts(c)
    rl = a.to.rstrip('/\\') + '.rl'
    if not os.path.exists(rl):
        with store.connect(rl) as c:
            store.load_script(c, script)
    print(f"imported {sum(nodes.values())} things and {sum(links.values())} links into {a.to} and {rl}"
          + (f", {photos} photo{'s' if photos != 1 else ''} into {a.to.rstrip(chr(47) + chr(92))}-pictures" if photos else ''))
    return 0


def cmd_build(a):
    from . import build
    build.build(quiet=False)
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(prog='python -m shutoff', description='See the valve or breaker that stops it.')
    p.add_argument('--store', default=DEFAULT, help='the house store: a notes folder or a .rl file')
    sub = p.add_subparsers(dest='cmd')
    s = sub.add_parser('check', help='count the house and list the gaps in its record')
    s.add_argument('--json', action='store_true')
    s.set_defaults(fn=cmd_check)
    s = sub.add_parser('stop', help='what stops this fixture, and what goes off with it')
    s.add_argument('fixture')
    s.add_argument('--supply', default='water', choices=['water', 'cold', 'hot', 'power', 'gas'],
                   help='water = a leak, not sure if hot or cold (the default); cold or hot when you know')
    s.set_defaults(fn=cmd_stop)
    s = sub.add_parser('off', help='what goes off when this valve or breaker is off')
    s.add_argument('control')
    s.set_defaults(fn=cmd_off)
    s = sub.add_parser('depends', help='every valve and breaker this fixture depends on')
    s.add_argument('fixture')
    s.set_defaults(fn=cmd_depends)
    s = sub.add_parser('away', help='what to close and switch off before a long trip')
    s.set_defaults(fn=cmd_away)
    s = sub.add_parser('whatif', help='whatif close <control>: what loses supply if it were gone (rolled back)')
    s.add_argument('verb', choices=['close'])
    s.add_argument('control')
    s.set_defaults(fn=cmd_whatif)
    s = sub.add_parser('import', help='turn a house.cypher exported from the page into notes and a .rl file')
    s.add_argument('file')
    s.add_argument('--to', required=True)
    s.set_defaults(fn=cmd_import)
    s = sub.add_parser('build', help='make store/, pictures/ and web/public/seed.cypher from the demo house')
    s.set_defaults(fn=cmd_build)
    a = p.parse_args(argv)
    if not getattr(a, 'fn', None):
        p.print_help()
        return 0
    return a.fn(a)


if __name__ == '__main__':
    sys.exit(main())
