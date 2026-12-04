import os
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from shutoff import store  # noqa: E402

HOUSE = os.path.join(ROOT, 'store', 'house')
HOUSE_RL = os.path.join(ROOT, 'store', 'house.rl')
FIXED = os.path.join(ROOT, 'store', 'house-fixed')


def pytest_addoption(parser):
    parser.addoption('--broken', action='store_true',
                     help='replace every query answer with nothing, to show the tests fail (the red run)')


@pytest.fixture(autouse=True)
def _broken(request, monkeypatch):
    if request.config.getoption('--broken'):
        monkeypatch.setattr(store, 'rows', lambda conn, q, p=None: [])


@pytest.fixture(scope='session')
def house():
    c = store.connect(HOUSE, read_only=True)
    yield c
    c.close()


@pytest.fixture(scope='session')
def fixed():
    c = store.connect(FIXED, read_only=True)
    yield c
    c.close()
