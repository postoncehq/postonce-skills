"""Raise the plugin version when a skill changed and nobody raised it by hand.

Claude Code and Codex only offer an update when this number goes up.
Usage: python3 .github/scripts/bump_version.py COMMIT_BEFORE_THE_PUSH
A new or removed skill raises the middle number, an edit the last one. Prints the new version.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

MANIFESTS = ['plugin.json', *(f'.{c}-plugin/plugin.json' for c in ('claude', 'codex', 'cursor', 'grok'))]


def git(*args):
    return subprocess.check_output(['git', *args], text=True)


def skills(commit):
    return {n.split('/')[1] for n in git('ls-tree', '-r', '--name-only', commit, 'skills/').splitlines() if n.endswith('/SKILL.md')}


def main(before):
    if not git('diff', '--name-only', before, 'HEAD', '--', 'skills/').strip():
        return
    now = json.loads(Path('plugin.json').read_text())['version']
    if now != json.loads(git('show', f'{before}:plugin.json'))['version']:
        return  # already raised by hand
    major, minor, patch = map(int, now.split('.'))
    new = f'{major}.{minor + 1}.0' if skills(before) != skills('HEAD') else f'{major}.{minor}.{patch + 1}'
    for name in MANIFESTS:
        text, count = re.subn(r'("version": ")[^"]+(")', rf'\g<1>{new}\g<2>', Path(name).read_text(), count=1)
        if not count:
            raise SystemExit(f'No version in {name}')
        Path(name).write_text(text)
    print(new)


if __name__ == '__main__':
    main(sys.argv[1])
