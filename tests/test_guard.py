import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_guard_selftest():
    r = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'guard.py'), '--selftest', sys.executable],
                       capture_output=True, text=True, timeout=200)
    assert r.stdout.count('PASS') == 4, r.stdout + r.stderr
