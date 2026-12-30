"""Apply the editor's trims (edit/trims.json, written by pipeline/trim.mjs) to a storyboard built by a generator.
A project's build-storyboard.py writes its storyboard on the cut as it was before any trim; calling
    sys.path.insert(0, <repo>/pipeline); from trims import apply_trims; sb = apply_trims(sb, HERE)
just before writing storyboard.json moves every time onto the trimmed video, so re-running the generator keeps them.
Each round is a list of removed stretches [a, b] on the timeline left by the rounds before it. Same moves as
moveStoryboard in pipeline/trim.mjs.
"""
import json, os

def mover(ranges):
    def move(t):
        shift = 0
        for a, b in ranges:
            if t >= b: shift += b - a
            elif t > a: return round(a - shift, 3)
            else: break
        return round(t - shift, 3)
    return move

def move_storyboard(sb, move):
    span = lambda x: {**x, 'start': move(x['start']), 'end': move(x['end'])}
    for k in ('overlays', 'captionTrack', 'zooms', 'voiceGains'):
        if k in sb: sb[k] = [y for y in map(span, sb[k]) if y['end'] - y['start'] > .05]
    for k in ('layouts', 'transitions', 'sounds'):
        if k in sb: sb[k] = [{**x, 'at': move(x['at'])} for x in sb[k]]
    for x in sb.get('effects', []):
        a, b = move(x['at']), move(x['at'] + x['seconds']); x['at'], x['seconds'] = a, round(b - a, 3)
        if 'seconds' in x.get('props', {}): x['props']['seconds'] = x['seconds']
    sb['effects'] = [x for x in sb.get('effects', []) if x['seconds'] > .05]
    if 'sections' in sb: sb['sections'] = [y for y in map(span, sb['sections']) if y['end'] - y['start'] > .05]
    if sb.get('footage', {}).get('duration'): sb['footage']['duration'] = move(sb['footage']['duration'])
    m = sb.get('music')
    if m:      # the music's cue points move with the words they were set on
        if m.get('parts'): m['parts'] = [{**q, 'at': move(q['at'])} for q in m['parts']]
        if m.get('drops'): m['drops'] = [[move(a), move(b)] for a, b in m['drops'] if move(b) - move(a) > .05]
    return sb

def renumber_words(sb, dropped):
    """Word-numbered caption marks (emphasis, captionBreaks) onto the words a trim left; dropped: the numbers of the words
    it took out. Same moves as renumberWords in pipeline/trim.mjs."""
    if not dropped: return sb
    gone, shift = set(dropped), lambda i: i - sum(1 for d in dropped if d < i)
    e = sb.get('emphasis')
    if isinstance(e, list): sb['emphasis'] = [shift(i) for i in e if i not in gone]
    elif isinstance(e, dict): sb['emphasis'] = {str(shift(int(i))): level for i, level in e.items() if int(i) not in gone}
    if isinstance(sb.get('captionBreaks'), list): sb['captionBreaks'] = sorted({shift(i) for i in sb['captionBreaks']})
    return sb

def apply_trims(sb, project_dir):
    path = os.path.join(project_dir, 'edit', 'trims.json')
    if not os.path.exists(path): return sb
    trims = json.load(open(path)); words = trims.get('words', [])
    for n, ranges in enumerate(trims['rounds']):
        sb = move_storyboard(sb, mover(ranges))
        if n < len(words): sb = renumber_words(sb, words[n])      # null for a round recorded before trims.json kept them
    return sb
