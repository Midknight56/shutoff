"""Make every derived file from the demo house, in one command: python -m shutoff build

  store/house/          the notes store (Relate markdown codec): the house binder, one note per thing
  store/house.rl        the same house as one file, for the relate CLI and its MCP server
  store/house-fixed/    the repaired copy (0 gaps), and store/house-fixed.rl
  pictures/*.svg        the drawn picture cards
  web/public/seed.cypher, web/public/seed-fixed.cypher   the same houses as scripts for the page
"""
import os
import shutil

from . import cards, house, store

ROOT = store.ROOT


def _fresh(path):
    """Remove one derived store (a folder or a .rl file) under ROOT/store before it is made again."""
    assert os.path.abspath(path).startswith(os.path.join(ROOT, 'store') + os.sep), path
    if os.path.isdir(path):
        shutil.rmtree(path)
    elif os.path.exists(path):
        os.remove(path)


def make(name, data):
    folder = os.path.join(ROOT, 'store', name)
    rl = os.path.join(ROOT, 'store', name + '.rl')
    _fresh(folder)
    _fresh(rl)
    with store.connect(folder) as c:
        store.write_house(c, data)
    with store.connect(folder, read_only=True) as c:
        script = store.seed_script(c)
    with store.connect(rl) as c:
        store.load_script(c, script)
    return script


def build(quiet=True):
    os.makedirs(os.path.join(ROOT, 'store'), exist_ok=True)
    seed = make('house', house.demo())
    seed_fixed = make('house-fixed', house.fixed())
    pub = os.path.join(ROOT, 'web', 'public')
    os.makedirs(pub, exist_ok=True)
    for fname, text in (('seed.cypher', seed), ('seed-fixed.cypher', seed_fixed)):
        with open(os.path.join(pub, fname), 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
    pics = os.path.join(ROOT, 'pictures')
    os.makedirs(pics, exist_ok=True)
    made = {**cards.all_cards(house.demo()), **cards.all_cards(house.fixed())}
    for fname, svg in made.items():
        with open(os.path.join(pics, fname), 'w', encoding='utf-8', newline='\n') as f:
            f.write(svg)
    if not quiet:
        print(f'built store/house, store/house.rl, store/house-fixed, store/house-fixed.rl, '
              f'{len(made)} picture cards, web/public/seed.cypher ({seed.count(chr(10))} lines)')
