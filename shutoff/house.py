"""The demo house: an invented two floor house with a basement. No real address, no real person.

Every thing has a name that is unique in the whole house. The checks find exactly the faults in PLANTED.
`fixed()` returns the same house with those faults repaired.
"""
import copy

ROOMS = [
    # name, floor
    ('utility-room', 'basement'), ('laundry', 'basement'), ('workshop', 'basement'), ('rec-room', 'basement'),
    ('kitchen', 'ground'), ('living-room', 'ground'), ('dining-room', 'ground'), ('half-bath', 'ground'),
    ('entry', 'ground'), ('garage', 'ground'), ('yard', 'outside'),
    ('main-bath', 'upper'), ('kids-bath', 'upper'), ('primary-bedroom', 'upper'), ('bedroom-two', 'upper'),
    ('bedroom-three', 'upper'), ('attic', 'upper'),
]

# Valves: name, room, supply, main, fed by (another valve, or None)
VALVES = [
    ('water-main', 'utility-room', 'water', True, None),
    ('heater-cold-in', 'utility-room', 'water', False, 'water-main'),
    ('upstairs-cold-branch', 'utility-room', 'water', False, 'water-main'),
    ('kitchen-cold-stop', 'kitchen', 'water', False, 'water-main'),
    ('laundry-cold-stop', 'laundry', 'water', False, 'water-main'),
    ('main-bath-toilet-stop', 'main-bath', 'water', False, 'upstairs-cold-branch'),
    ('kids-bath-toilet-stop', 'kids-bath', 'water', False, 'upstairs-cold-branch'),
    ('old-garden-valve', 'yard', 'water', False, None),               # planted: fed by nothing
    # hot water: the heater makes it, these valves pass it on (fed by the heater, a fixture, see HOT_SOURCES)
    ('hot-main-out', 'utility-room', 'hot', False, None),
    ('kitchen-hot-stop', 'kitchen', 'hot', False, 'hot-main-out'),
    ('laundry-hot-stop', 'laundry', 'hot', False, 'hot-main-out'),
    ('main-bath-hot-stop', 'main-bath', 'hot', False, 'hot-main-out'),
    ('gas-main', 'utility-room', 'gas', True, None),
    ('range-gas-cock', 'kitchen', 'gas', False, 'gas-main'),
    ('furnace-gas-cock', 'utility-room', 'gas', False, 'gas-main'),
    ('dryer-gas-cock', 'laundry', 'gas', False, 'gas-main'),
]

# Where to put a hand on each valve: the exact spot, written for a stranger in a hurry.
SPOTS = {
    'water-main': 'where the pipe comes through the front wall, left of the heater, blue wheel handle',
    'heater-cold-in': 'on the cold pipe just above the water heater',
    'upstairs-cold-branch': 'on the pipe that rises into the ceiling, right of the heater, red tag',
    'kitchen-cold-stop': 'under the sink, left side, behind the bin',
    'laundry-cold-stop': 'behind the washer, blue wheel handle',
    'main-bath-toilet-stop': 'behind the toilet, low on the wall',
    'kids-bath-toilet-stop': 'behind the toilet, low on the wall',
    'old-garden-valve': 'by the back steps, under a round lid in the grass',
    'hot-main-out': 'on the hot pipe on top of the water heater, red wheel handle',
    'kitchen-hot-stop': 'under the sink, right side',
    'laundry-hot-stop': 'behind the washer, red wheel handle',
    'main-bath-hot-stop': 'under the sink, right side',
    'gas-main': 'beside the gas meter, yellow lever',
    'range-gas-cock': 'behind the range, low on the wall',
    'furnace-gas-cock': 'on the gas pipe beside the furnace, yellow lever',
    'dryer-gas-cock': 'behind the dryer, yellow lever',
}

# A valve fed by a fixture: (valve, fixture). The hot line starts at the water heater.
HOT_SOURCES = [('hot-main-out', 'water-heater')]

PANELS = [('main-panel', 'utility-room'), ('garage-panel', 'garage')]
# A panel fed by a breaker (a sub panel): (panel, breaker)
PANEL_FEEDS = [('garage-panel', 'garage-subpanel-feed')]

# Breakers: name, panel, amps, main. A main panel breaker is fed by the main breaker; a sub panel breaker by its panel.
BREAKERS = [
    ('main-breaker', 'main-panel', 200, True),
    ('kitchen-counter-1', 'main-panel', 20, False), ('kitchen-counter-2', 'main-panel', 20, False),
    ('fridge-circuit', 'main-panel', 15, False), ('dishwasher-circuit', 'main-panel', 15, False),
    ('range-circuit', 'main-panel', 15, False), ('microwave-circuit', 'main-panel', 20, False),
    ('heater-breaker', 'main-panel', 30, False), ('furnace-circuit', 'main-panel', 15, False),
    ('washer-circuit', 'main-panel', 20, False), ('dryer-circuit', 'main-panel', 15, False),
    ('basement-circuit', 'main-panel', 15, False), ('freezer-circuit', 'main-panel', 15, False),
    ('living-room-circuit', 'main-panel', 15, False), ('dining-room-circuit', 'main-panel', 15, False),
    ('entry-lights', 'main-panel', 15, False), ('half-bath-circuit', 'main-panel', 20, False),
    ('main-bath-circuit', 'main-panel', 20, False), ('kids-bath-circuit', 'main-panel', 20, False),
    ('primary-bedroom-circuit', 'main-panel', 15, False), ('bedroom-two-circuit', 'main-panel', 15, False),
    ('bedroom-three-circuit', 'main-panel', 15, False), ('smoke-alarms', 'main-panel', 15, False),
    ('garage-subpanel-feed', 'main-panel', 60, False), ('spare-breaker', 'main-panel', 20, False),  # spare: planted
    ('garage-door-circuit', 'garage-panel', 15, False), ('garage-outlets', 'garage-panel', 20, False),
    ('car-charger', 'garage-panel', 40, False),
]

# Fixtures: name, kind, room, critical, {supply: control or valve that feeds it}
F = lambda name, kind, room, feeds, critical=False: (name, kind, room, critical, feeds)
FIXTURES = [
    # basement
    F('water-heater', 'appliance', 'utility-room', {'water': 'heater-cold-in', 'power': 'heater-breaker'}),
    F('furnace', 'appliance', 'utility-room', {'gas': 'furnace-gas-cock', 'power': 'furnace-circuit'}, True),
    F('utility-sink', 'sink', 'utility-room', {'water': 'water-main', 'hot': 'hot-main-out'}),
    F('sump-pump', 'pump', 'utility-room', {'power': 'basement-circuit'}, True),
    F('utility-lights', 'lights', 'utility-room', {'power': 'basement-circuit'}),
    F('washer', 'appliance', 'laundry', {'water': 'laundry-cold-stop', 'hot': 'laundry-hot-stop',
                                          'power': 'washer-circuit'}),
    F('dryer', 'appliance', 'laundry', {'gas': 'dryer-gas-cock', 'power': 'dryer-circuit'}),
    F('laundry-lights', 'lights', 'laundry', {'power': 'washer-circuit'}),
    F('workshop-lights', 'lights', 'workshop', {'power': 'basement-circuit'}),
    F('workshop-outlets', 'outlets', 'workshop', {'power': 'basement-circuit'}),
    F('chest-freezer', 'appliance', 'workshop', {'power': 'freezer-circuit'}, True),
    F('rec-room-lights', 'lights', 'rec-room', {'power': 'living-room-circuit'}),
    F('rec-room-outlets', 'outlets', 'rec-room', {'power': 'living-room-circuit'}),
    F('rec-room-tv', 'appliance', 'rec-room', {'power': 'living-room-circuit'}),
    # kitchen
    F('kitchen-tap', 'tap', 'kitchen', {'water': 'kitchen-cold-stop', 'hot': 'kitchen-hot-stop'}),
    F('fridge-ice-maker', 'appliance', 'kitchen', {'water': 'kitchen-cold-stop'}),
    F('dishwasher', 'appliance', 'kitchen', {'hot': 'kitchen-hot-stop', 'power': 'dishwasher-circuit'}),
    F('fridge', 'appliance', 'kitchen', {'power': 'fridge-circuit'}, True),
    F('gas-range', 'appliance', 'kitchen', {'gas': 'range-gas-cock', 'power': 'range-circuit'}),
    F('microwave', 'appliance', 'kitchen', {'power': 'microwave-circuit'}),
    F('kitchen-outlets-left', 'outlets', 'kitchen', {'power': 'kitchen-counter-1'}),
    F('kettle-outlet', 'outlets', 'kitchen', {'power': 'kitchen-counter-1'}),
    F('kitchen-outlets-right', 'outlets', 'kitchen', {'power': 'kitchen-counter-2'}),
    F('kitchen-lights', 'lights', 'kitchen', {'power': 'dining-room-circuit'}),
    F('range-hood', 'appliance', 'kitchen', {'power': 'range-circuit'}),
    # ground floor
    F('living-room-lights', 'lights', 'living-room', {'power': 'living-room-circuit'}),
    F('living-room-outlets', 'outlets', 'living-room', {'power': 'living-room-circuit'}),
    F('dining-room-lights', 'lights', 'dining-room', {'power': 'dining-room-circuit'}),
    F('dining-room-outlets', 'outlets', 'dining-room', {'power': 'dining-room-circuit'}),
    F('half-bath-sink', 'sink', 'half-bath', {'water': 'water-main', 'hot': 'hot-main-out'}),
    F('half-bath-toilet', 'toilet', 'half-bath', {'water': 'water-main'}),
    F('half-bath-fan', 'fan', 'half-bath', {'power': 'half-bath-circuit'}),
    F('half-bath-lights', 'lights', 'half-bath', {'power': 'half-bath-circuit'}),
    F('entry-lights-fixture', 'lights', 'entry', {'power': 'entry-lights'}),
    F('porch-light', 'lights', 'entry', {'power': 'entry-lights'}),
    F('doorbell', 'appliance', 'entry', {'power': 'entry-lights'}),
    F('garage-door-opener', 'appliance', 'garage', {'power': 'garage-door-circuit'}),
    F('garage-lights', 'lights', 'garage', {'power': 'garage-door-circuit'}),
    F('garage-outlets-wall', 'outlets', 'garage', {'power': 'garage-outlets'}),
    F('tool-charger', 'outlets', 'garage', {'power': 'garage-outlets'}),
    F('car-charger-plug', 'appliance', 'garage', {'power': 'car-charger'}),
    F('outdoor-tap', 'tap', 'yard', {'water': 'water-main'}),
    F('garden-tap', 'tap', 'yard', {'water': 'old-garden-valve'}),                  # planted: no way to a main
    # upstairs
    F('main-bath-sink', 'sink', 'main-bath', {'water': 'upstairs-cold-branch', 'hot': 'main-bath-hot-stop'}),
    F('main-bath-shower', 'shower', 'main-bath', {'water': 'upstairs-cold-branch', 'hot': 'hot-main-out'}),
    F('main-bath-toilet', 'toilet', 'main-bath', {'water': 'main-bath-toilet-stop'}),
    F('main-bath-fan', 'fan', 'main-bath', {'power': 'main-bath-circuit'}),
    F('main-bath-lights', 'lights', 'main-bath', {'power': 'main-bath-circuit'}),
    F('towel-warmer', 'appliance', 'main-bath', {'power': 'main-bath-circuit'}),
    F('kids-bath-sink', 'sink', 'kids-bath', {'water': 'upstairs-cold-branch', 'hot': 'hot-main-out'}),
    F('kids-bath-tub', 'tub', 'kids-bath', {'water': 'upstairs-cold-branch', 'hot': 'hot-main-out'}),
    F('kids-bath-toilet', 'toilet', 'kids-bath', {'water': 'kids-bath-toilet-stop'}),
    F('kids-bath-fan', 'fan', 'kids-bath', {'power': 'kids-bath-circuit'}),
    F('kids-bath-lights', 'lights', 'kids-bath', {'power': 'kids-bath-circuit'}),
    F('primary-bedroom-lights', 'lights', 'primary-bedroom', {'power': 'primary-bedroom-circuit'}),
    F('primary-bedroom-outlets', 'outlets', 'primary-bedroom', {'power': 'primary-bedroom-circuit'}),
    F('bedroom-two-lights', 'lights', 'bedroom-two', {'power': 'bedroom-two-circuit'}),
    F('bedroom-two-outlets', 'outlets', 'bedroom-two', {'power': 'bedroom-two-circuit'}),
    F('bedroom-three-lights', 'lights', 'bedroom-three', {'power': 'bedroom-three-circuit'}),
    F('bedroom-three-outlets', 'outlets', 'bedroom-three', {'power': 'bedroom-three-circuit'}),
    F('hall-lights-upstairs', 'lights', 'bedroom-two', {'power': 'bedroom-two-circuit'}),
    F('smoke-alarm-upstairs', 'alarm', 'bedroom-two', {'power': 'smoke-alarms'}, True),
    F('smoke-alarm-ground', 'alarm', 'entry', {'power': 'smoke-alarms'}, True),
    F('smoke-alarm-basement', 'alarm', 'utility-room', {'power': 'smoke-alarms'}, True),
    F('attic-fan', 'fan', 'attic', {}),                                              # planted: no way to a main
]

# Controls with no picture card (planted): every other control gets one.
NO_PICTURE = ['kids-bath-toilet-stop', 'dryer-gas-cock', 'bedroom-three-circuit']

SERVICES = [
    # name, date, what, who, on
    ('heater-flush-2026', '2026-05-10', 'Flushed the tank. Anode looks fine.', 'owner', 'water-heater'),
    ('sump-test-2026', '2026-09-02', 'Poured a bucket in. Pump started and stopped.', 'owner', 'sump-pump'),
    ('panel-check-2025', '2025-11-18', 'Panel inspected. Labels checked against the circuits.', 'licensed electrician',
     'main-panel'),
    ('furnace-service-2026', '2026-10-14', 'Yearly service, new filter.', 'licensed gas fitter', 'furnace'),
]

TYPES = {'water': 'WATER_FROM', 'hot': 'HOT_FROM', 'power': 'POWER_FROM', 'gas': 'GAS_FROM'}

PLANTED = {
    'no_path': ['attic-fan', 'garden-tap'],
    'unused': ['spare-breaker'],
    'no_picture': sorted(NO_PICTURE),
    'mixed_critical': ['basement-circuit'],
}


def _slots(breakers):
    """Number the breakers in each panel from the top: the main is the big switch at the top, then slot 1, 2, ..."""
    seen = {}
    for b in breakers:
        if b['main']:
            b['slot'], b['spot'] = None, 'the big switch at the top of the panel'
        else:
            seen[b['panel']] = seen.get(b['panel'], 0) + 1
            b['slot'], b['spot'] = seen[b['panel']], f"slot {seen[b['panel']]}, counting from the top"
    return breakers


def demo():
    """The house as plain data (the faults included)."""
    return {
        'rooms': [dict(name=n, floor=f) for n, f in ROOMS],
        'valves': [dict(name=n, room=r, supply=s, main=m, fed_by=fb, spot=SPOTS[n]) for n, r, s, m, fb in VALVES],
        'hot_sources': [dict(valve=v, fixture=f) for v, f in HOT_SOURCES],
        'panels': [dict(name=n, room=r) for n, r in PANELS],
        'panel_feeds': [dict(panel=p, breaker=b) for p, b in PANEL_FEEDS],
        'breakers': _slots([dict(name=n, panel=p, amps=a, main=m) for n, p, a, m in BREAKERS]),
        'fixtures': [dict(name=n, kind=k, room=r, critical=c, feeds=dict(fd)) for n, k, r, c, fd in FIXTURES],
        'no_picture': list(NO_PICTURE),
        'services': [dict(name=n, date=d, what=w, who=who, on=on) for n, d, w, who, on in SERVICES],
    }


def fixed():
    """The same house with every planted fault repaired: 0 gaps."""
    h = copy.deepcopy(demo())
    for v in h['valves']:
        if v['name'] == 'old-garden-valve':
            v['fed_by'] = 'water-main'
    for b in h['breakers']:
        if b['name'] == 'spare-breaker':   # the spare slot now carries the sump pump on its own
            b.update(name='sump-pump-circuit', amps=15)
    for f in h['fixtures']:
        if f['name'] == 'attic-fan':
            f['feeds'] = {'power': 'bedroom-three-circuit'}
        if f['name'] == 'sump-pump':
            f['feeds'] = {'power': 'sump-pump-circuit'}
    h['no_picture'] = []
    return h
