"""Drawn picture cards for each valve and breaker: what it looks like and which way is off.

A real house would keep a phone photo here. The demo house has drawn cards, made by this file. Each card says
"Illustration" at the top, so nobody takes it for a photo of the real valve.
"""
from xml.sax.saxutils import escape

INK = '#1d2433'
PAPER = '#fbf7ef'
SUPPLY = {'water': '#2f80ed', 'hot': '#e4572e', 'gas': '#d9a400', 'power': '#1f9d74'}


def _title(name):
    return name.replace('-', ' ')


def valve_card(name, room, supply, main):
    col = SUPPLY.get(supply, INK)
    lever = supply == 'gas'
    how = 'Turn the lever across the pipe' if lever else 'Turn the wheel clockwise'
    handle = (f'<rect x="150" y="96" width="120" height="16" rx="8" fill="{INK}" transform="rotate(0 210 104)"/>'
              f'<circle cx="210" cy="104" r="12" fill="{col}" stroke="{INK}" stroke-width="4"/>' if lever else
              f'<circle cx="210" cy="96" r="34" fill="none" stroke="{INK}" stroke-width="10"/>'
              f'<line x1="176" y1="96" x2="244" y2="96" stroke="{INK}" stroke-width="8"/>'
              f'<line x1="210" y1="62" x2="210" y2="130" stroke="{INK}" stroke-width="8"/>'
              f'<circle cx="210" cy="96" r="9" fill="{col}"/>')
    arrow = '' if lever else (f'<path d="M262 70 A58 58 0 0 1 262 122" fill="none" stroke="{col}" stroke-width="6"/>'
                              f'<path d="M252 120 L266 128 L270 112 Z" fill="{col}"/>')
    tag = '<text x="372" y="40" text-anchor="end" font-size="16" font-weight="700" fill="#fff">MAIN</text>' if main else ''
    tag_bg = f'<rect x="300" y="20" width="84" height="28" rx="14" fill="{INK}"/>' if main else ''
    return _card(name, room, f'{supply} valve', how + ' to close.', col, f'''
  <rect x="40" y="132" width="340" height="34" rx="6" fill="{col}" stroke="{INK}" stroke-width="4"/>
  <rect x="176" y="118" width="68" height="62" rx="10" fill="#d8d2c4" stroke="{INK}" stroke-width="4"/>
  {handle}{arrow}{tag_bg}{tag}''')


def breaker_card(name, room, amps, main, slot):
    """A panel window of 6 switches with their slot numbers. The marked switch is this breaker's own slot; the main
    breaker (no slot) is the big switch at the top."""
    col = SUPPLY['power']
    rows = []
    first = 1 if main or not slot else max(1, slot - 2)
    row = 0 if main or not slot else slot - first
    for i in range(6):
        y = 50 + i * 22
        on = i == row
        label = 'main' if main and i == 0 else str(first + i - (1 if main else 0))
        rows.append(f'<text x="142" y="{y + 13}" text-anchor="end" font-size="13" fill="{INK}">{label}</text>'
                    f'<rect x="150" y="{y}" width="120" height="16" rx="3" fill="{col if on else "#d8d2c4"}" '
                    f'stroke="{INK}" stroke-width="{4 if on else 2}"/>'
                    f'<rect x="{196 if on else 204}" y="{y + 3}" width="20" height="10" rx="2" fill="{INK}"/>')
    tag = (f'<rect x="300" y="20" width="84" height="28" rx="14" fill="{INK}"/>'
           '<text x="342" y="40" text-anchor="middle" font-size="16" font-weight="700" fill="#fff">MAIN</text>'
           if main else '')
    kind = f'{amps} amp breaker' + ('' if main or not slot else f', slot {slot}')
    return _card(name, room, kind, 'Push the switch to OFF.', col, f'''
  <rect x="130" y="34" width="160" height="150" rx="8" fill="#ece6d8" stroke="{INK}" stroke-width="4"/>
  {''.join(rows)}
  <path d="M292 {58 + row * 22} l22 -10 v20 z" fill="{col}"/>{tag}''')


def _card(name, room, kind, how, col, art):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 300" width="420" height="300" font-family="system-ui, sans-serif">
  <title>{escape(_title(name))}: {escape(kind)} in the {escape(_title(room))}</title>
  <rect width="420" height="300" rx="18" fill="{PAPER}"/>
  <rect x="8" y="8" width="404" height="284" rx="14" fill="none" stroke="{col}" stroke-width="6"/>
  <text x="28" y="29" font-size="12" font-weight="700" letter-spacing="1" fill="#6b7280">ILLUSTRATION</text>
  {art}
  <text x="28" y="222" font-size="26" font-weight="800" fill="{INK}">{escape(_title(name))}</text>
  <text x="28" y="250" font-size="17" fill="{INK}">{escape(kind)}, {escape(_title(room))}</text>
  <text x="28" y="276" font-size="17" font-weight="700" fill="{col}">{escape(how)}</text>
</svg>
'''


def all_cards(house):
    """Return {file name: svg text} for every control that has a card."""
    out = {}
    skip = set(house['no_picture'])
    for v in house['valves']:
        if v['name'] not in skip:
            out[f"{v['name']}.svg"] = valve_card(v['name'], v['room'], v['supply'], v['main'])
    rooms = {p['name']: p['room'] for p in house['panels']}
    for i, b in enumerate(house['breakers']):
        if b['name'] not in skip:
            out[f"{b['name']}.svg"] = breaker_card(b['name'], rooms[b['panel']], b['amps'], b['main'], b.get('slot'))
    return out
