"""Build the text-only edition of this plugin for the Claude directory.

The directory takes only text and images from organizations it hasn't verified,
so skills that run scripts can't be listed there. This copies the other skills,
takes out the parts that need a script, and refuses to write anything the
directory would refuse. The full plugin on main is not changed.

Usage: python3 .github/directory/build.py OUTPUT_FOLDER
"""
import json
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

SKILLS = ['postonce', 'post-everywhere', 'help-me-post', 'my-voice', 'long-to-posts',
          'content-calendar', 'hook-vault', 'analyze-my-posts', 'viral-formats']
# These run scripts on the user's computer, so they stay in the full plugin only.
FULL_ONLY = ['broll-finder', 'make-a-carousel', 'make-a-video', 'make-one-like-this', 'trial-reel-variations', 'video-check']

DESCRIPTION = (
    'Crosspost and autopost to LinkedIn, X, Threads, Bluesky, Facebook, Instagram, TikTok, YouTube and '
    'Pinterest: your agent writes a native post for each platform, sends it everywhere in one request, '
    'sets up autopost workflows between accounts and schedules content calendars, through each '
    "platform's official API.")

# (file, exact text on main, text in this edition). A text that is no longer on
# main stops the build, so an edited skill can't slip through half converted.
EDITS = [
    ('post-everywhere/SKILL.md',
     '''- `stats` means `python3 "<this skill's folder>/scripts/post_stats.py"` (`python` on Windows, Python 3.9 or newer). Covers also need ffmpeg.\n''',
     ''),
    ('post-everywhere/SKILL.md',
     'Videos only. `stats covers VIDEO --out covers.jpg` prints the length and makes one sheet of 12 frames with their times. '
     'Pick a sharp frame with one clear subject: a face, or a result people understand when it is tiny. '
     'Save it with `stats frame VIDEO SECONDS --out cover.jpg` and look at it.',
     'Videos only, and only if you can open the video. Look at about 12 frames spread over its length, and note their times. '
     'Pick a sharp frame with one clear subject: a face, or a result people understand when it is tiny. '
     'Save it as a JPEG and look at it.'),
    ('post-everywhere/references/extras.md',
     '`stats` and the rules are the same as in SKILL.md.', 'The rules are the same as in SKILL.md.'),
    ('post-everywhere/references/extras.md',
     re.compile(r'If you can\'t run commands, say you can\'t check it here.*?Suggest 6 pm\.\n', re.S),
     "Don't work out a best time from a few posts: under about 40 posts per account, the pattern is mostly luck. "
     "Say in one line that you can't check it here, and suggest 6 pm in their time zone.\n"),
    ('post-everywhere/references/extras.md', ' For several versions of one video, use `trial-reel-variations`.', ''),
    ('post-everywhere/references/results.md',
     '`stats` and the rules are the same as in SKILL.md.', 'The rules are the same as in SKILL.md.'),
    ('post-everywhere/references/results.md',
     '3. For each answer, run:\n\n```\nstats score answer.json --post <post id or link> --skip <any other trial reel>\n```\n',
     "3. In each answer, find the clip and read its `views_vs_account_median`. That is its score.\n"),
    ('post-everywhere/references/results.md',
     ' Without commands, use `views_vs_account_median` from the answer, which is almost the same.', ''),
    ('post-everywhere/references/results.md',
     'a version with a new opening from `trial-reel-variations` is the safer choice.',
     'a version with a new opening is the safer choice.'),
    ('long-to-posts/SKILL.md', 'Look at the clip with `video-check` before they post it.',
     'Look at the clip before they post it.'),
    ('postonce/SKILL.md',
     " Follow the currently supported authentication route for that client. Keep credentials in the client's "
     'private connection settings or secret environment; never ask for a key in chat.',
     ' The user signs in with PostOnce in their own browser. Never ask for a password or a key in chat.'),
    ('postonce/SKILL.md', ' Do not send the PostOnce API key to the storage host.', ''),
    ('postonce/SKILL.md',
     re.compile(r'Only a separately configured \*\*local stdio\*\* PostOnce MCP server.*?\n\n', re.S), ''),
    ('postonce/SKILL.md', ', or the API keys tab for a manual key', ''),
]

TEXT = {'.md', '.json'}
IMAGES = {'.png'}
NAMES = {'LICENSE'}
MAX_FILE, MAX_TEXT = 256 * 1024, 500 * 1024
# Words that mean a script, a second server or a machine credential came along.
BANNED = re.compile(
    r'scripts/|python3?\b|\bnode \S+\.|\bnpx\b|\bpip install|\bcurl\b|mcp add|\bstdio\b|'
    r'API[_ ]key|process\.env|\.env\b|Bearer |`stats\b|\bstats (?:covers|frame|times|score)\b', re.I)


def check(out):
    problems, total = [], 0
    for path in sorted(p for p in out.rglob('*') if p.is_file()):
        name = path.relative_to(out).as_posix()
        size = path.stat().st_size
        if path.suffix in IMAGES:
            continue
        if path.suffix not in TEXT and path.name not in NAMES:
            problems.append(f'{name}: this file type is not accepted')
            continue
        total += size
        if size > MAX_FILE:
            problems.append(f'{name}: over 256 KB')
        for number, line in enumerate(path.read_text().splitlines(), 1):
            found = BANNED.search(line)
            if found:
                problems.append(f'{name}:{number}: "{found.group()}"')
            for skill in FULL_ONLY:
                if skill in line:
                    problems.append(f'{name}:{number}: names {skill}, which is not in this edition')
    if total > MAX_TEXT:
        problems.append(f'{total} bytes of text, over 500 KB')
    return problems


def main(target):
    out = Path(target).resolve()
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f'{out} is not empty')
    known = set(SKILLS) | set(FULL_ONLY)
    new = sorted(p.parent.name for p in (ROOT / 'skills').glob('*/SKILL.md') if p.parent.name not in known)
    if new:
        raise SystemExit(f'Add to SKILLS or FULL_ONLY in build.py: {", ".join(new)}')

    for skill in SKILLS:
        shutil.copytree(ROOT / 'skills' / skill, out / 'skills' / skill,
                        ignore=shutil.ignore_patterns('scripts', '__pycache__', '.DS_Store'))
    for name, old, text in EDITS:
        path = out / 'skills' / name
        before = path.read_text()
        count = len(old.findall(before)) if isinstance(old, re.Pattern) else before.count(old)
        if count != 1:
            raise SystemExit(f'{name}: expected this text once, found it {count} times. Update EDITS in build.py:\n{old}')
        path.write_text(old.sub(lambda _: text, before) if isinstance(old, re.Pattern) else before.replace(old, text))

    (out / '.claude-plugin').mkdir()
    manifest = json.loads((ROOT / '.claude-plugin/plugin.json').read_text())
    manifest['description'] = DESCRIPTION
    manifest['keywords'] = [k for k in manifest['keywords'] if k != 'b-roll']
    (out / '.claude-plugin/plugin.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')
    shutil.copy(ROOT / '.claude-plugin/icon.png', out / '.claude-plugin/icon.png')
    shutil.copy(ROOT / '.mcp.json', out / '.mcp.json')
    shutil.copy(ROOT / 'LICENSE', out / 'LICENSE')
    shutil.copy(HERE / 'README.md', out / 'README.md')

    problems = check(out)
    if problems:
        raise SystemExit('The Claude directory would refuse this:\n' + '\n'.join(problems))
    print(f'{manifest["version"]}: {len(SKILLS)} skills in {out}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
