"""Build the page and push it to the gh-pages branch, for GitHub Pages. No GitHub Actions.

usage: python tools/publish_pages.py [--no-push]
"""
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, 'web')


def run(*cmd, cwd=ROOT):
    print('>', ' '.join(cmd))
    subprocess.run(cmd, cwd=cwd, check=True, shell=(os.name == 'nt' and cmd[0] in ('npm', 'node')))


def main():
    push = '--no-push' not in sys.argv
    run('node', 'tools/build.mjs', cwd=WEB)
    dist = os.path.join(WEB, 'dist')
    head = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT, capture_output=True, text=True,
                          check=True).stdout.strip()
    tmp = tempfile.mkdtemp(prefix='shutoff-pages-')
    try:
        site = os.path.join(tmp, 'site')
        shutil.copytree(dist, site)
        open(os.path.join(site, '.nojekyll'), 'w').close()
        run('git', 'init', '-q', '-b', 'gh-pages', cwd=site)
        run('git', 'add', '.', cwd=site)  # a fresh folder that holds only the built page
        run('git', 'commit', '-q', '-m', f'Page built from {head}', cwd=site)
        if push:
            url = subprocess.run(['git', 'remote', 'get-url', 'origin'], cwd=ROOT, capture_output=True, text=True,
                                 check=True).stdout.strip()
            run('git', 'push', '-q', '-f', url, 'gh-pages', cwd=site)
            print('pushed gh-pages')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
