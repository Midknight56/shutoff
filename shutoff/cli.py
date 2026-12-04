"""python -m shutoff <command>. Run `python -m shutoff help` for the list."""
import argparse
import json
import os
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
             'mixed_critical': 'carries a critical thing beside ordinary ones'}
    total = sum(len(v) for v in g.values())
    for k, names in g.items():
        for n in names:
            print(f'gap: {n} {words[k]}')
    print(f'{total} gaps' if total else 'no gaps')
    return 0


def cmd_stop(a):
    with _open(a.store) as c:
        found = checks.stop(c, a.fixture, a.supply)
    if not found:
        print(f'nothing in the record stops {a.supply} at {a.fixture}')
        return 1
    verb = 'switch off' if a.supply == 'power' else 'close'
    near, main = found[0], next((f for f in found if f['main']), found[-1])
    print(f"{verb} {near['control']} in the {_t(near['room'])}")
    print(f"picture: {near['picture'] or 'none in the record'}")
    print(f"goes off with it ({len(near['goes_off'])}): {', '.join(near['goes_off'])}")
    if main is not near:
        print(f"the main, {main['control']}, would turn off {len(main['goes_off'])} things")
    if a.supply == 'gas':
        print('gas: close the valve, leave the house, and call a licensed gas fitter. Do not relight anything.')
    if a.supply == 'power':
        print('call a licensed electrician for any wiring work.')
    return 0


def cmd_off(a):
    with _open(a.store) as c:
        off = checks.goes_off(c, a.control)
    crit = [x['name'] for x in off if x['critical']]
    print(f'{len(off)} things go off: ' + ', '.join(x['name'] for x in off))
    if crit:
        print('critical: ' + ', '.join(crit))
    return 0


def cmd_depends(a):
    with _open(a.store) as c:
        r = store.ask(c, 'depends-on', fixture=a.fixture)
    for x in r:
        print(f"{x['steps']} {'step' if x['steps'] == 1 else 'steps'}: {x['control']} ({x['kind'].lower()}{', main' if x['main'] else ''})")
    return 0


def cmd_away(a):
    with _open(a.store) as c:
        r = checks.away(c)
    print('close: ' + ', '.join(r['close']))
    print('switch off: ' + ', '.join(r['switch_off']))
    print('keep on: ' + ', '.join(r['keep_on']))
    print('gas: leave it as it is. If it is closed, a licensed gas fitter turns it back on.')
    return 0


def cmd_whatif(a):
    with _open(a.store) as c:
        lost = checks.whatif_close(c, a.control)
    sup = {'WATER_FROM': 'water', 'HOT_FROM': 'hot water', 'POWER_FROM': 'power', 'GAS_FROM': 'gas'}
    print(f"if {a.control} were closed, {len(lost)} {'supply is' if len(lost) == 1 else 'supplies are'} cut:")
    for name, s in lost:
        print(f'  {name} loses {sup.get(s, s)}')
    print('rolled back: the house is unchanged')
    return 0


def cmd_import(a):
    script = open(a.file, encoding='utf-8').read()
    if os.path.exists(a.to):
        print(f'{a.to} exists; pick a new folder')
        return 2
    with store.connect(a.to) as c:
        store.load_script(c, script)
        nodes, links = checks.counts(c)
    rl = a.to.rstrip('/\\') + '.rl'
    if not os.path.exists(rl):
        with store.connect(rl) as c:
            store.load_script(c, script)
    print(f'imported {sum(nodes.values())} things and {sum(links.values())} links into {a.to} and {rl}')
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
    s.add_argument('--supply', default='water', choices=['water', 'hot', 'power', 'gas'])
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
