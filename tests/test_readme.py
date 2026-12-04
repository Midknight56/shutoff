"""Master plan test 7: copy the repo (tracked files only) to a temp folder, run every command of the README's
"Setup and run" that has a bash block, and compare its output with the text block pasted under it."""
import os
import re
import shlex
import shutil
import subprocess
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _relate():
    found = shutil.which('relate')
    if found:
        return found
    p = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Programs', 'relate', 'relate.exe')
    return p if os.path.exists(p) else None


def readme_steps():
    text = open(os.path.join(ROOT, 'README.md'), encoding='utf-8').read()
    part = text.split('## Setup and run', 1)[1].split('\n## ', 1)[0]
    blocks = re.findall(r'```(\w*)\n(.*?)```', part, re.S)
    steps = []
    for i, (lang, body) in enumerate(blocks):
        if lang != 'bash':
            continue
        expected = blocks[i + 1][1] if i + 1 < len(blocks) and blocks[i + 1][0] == 'text' else None
        steps.append((body.strip(), expected))
    return steps


@pytest.fixture(scope='module')
def copy(tmp_path_factory):
    dest = tmp_path_factory.mktemp('readme') / 'shutoff'
    files = subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    for f in filter(None, files.split('\0')):
        src = os.path.join(ROOT, f)
        if os.path.exists(src):
            os.makedirs(os.path.dirname(dest / f), exist_ok=True)
            shutil.copy2(src, dest / f)
    return dest


def test_readme_has_steps():
    steps = readme_steps()
    assert len(steps) >= 6
    assert sum(1 for _, e in steps if e) >= 5


@pytest.mark.parametrize('cmd,expected', readme_steps(), ids=[c[:40] for c, _ in readme_steps()])
def test_readme_commands(copy, cmd, expected):
    stdin = None
    if ' < ' in cmd:
        cmd, inp = cmd.split(' < ')
        stdin = open(copy / inp.strip(), encoding='utf-8')
    argv = shlex.split(cmd)
    if argv[0] == 'python':
        argv[0] = sys.executable
    elif argv[0] == 'pip':
        argv = [sys.executable, '-m', 'pip'] + argv[1:] + ['--disable-pip-version-check']
    elif argv[0] == 'relate':
        exe = _relate()
        if not exe:
            pytest.skip('the relate CLI is not installed here')
        argv[0] = exe
    r = subprocess.run(argv, cwd=copy, capture_output=True, text=True, stdin=stdin, timeout=120,
                       env={**os.environ, 'PYTHONIOENCODING': 'utf-8'})
    assert r.returncode == 0, r.stdout + r.stderr
    if expected is not None:
        got = [l.rstrip() for l in r.stdout.strip().splitlines()]
        assert got == [l.rstrip() for l in expected.strip().splitlines()]
