"""Scan a talking-head recording, or a cut of it, for what its word timings hide.
  python pipeline/cut_scan.py <media> <words.json> <report.json> [--pause 0.3]
A recogniser folds a repeated word into one, stretches a word over the cough or breath after it, and gives no word at
all to a click. So this measures the sound itself (loudness every 10 ms, as pipeline/cut.py does) and sets it beside
the words. It decides nothing: pipeline/cut.mjs prints what it finds, before a cut (what the plan would keep) and after
one (what is left). Writes {speechDb, sounds, pauses, repeats, longWords}:
  sounds     sound that no word accounts for: a short burst with quiet either side (a click, a cough, a stutter), or a
             gap between words that is not quiet (a breath, a cough, or words the recogniser missed)
  pauses     silence measured in the sound, --pause seconds or longer, wherever the words say it falls
  repeats    the same word, or the same two words, said twice in a row, with how loud each take is beside speech level
  longWords  words given more than 0.9 s: a pause or a lost false start may hide inside
Times are seconds in the media given; `after` is the number of the last word that ends before the finding.
"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np

media, words_file, report_file = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith('--') and sys.argv[i - 1] != '--pause'][:3]
PAUSE = float(sys.argv[sys.argv.index('--pause') + 1]) if '--pause' in sys.argv else .3
BURST, CLEAR, LONG = .2, .1, .9          # a burst is this short at most, with this much quiet either side; a long word

words = json.loads(Path(words_file).read_text())['words']
norm = [re.sub(r"[^a-z0-9']", '', w['text'].lower()) for w in words]

RATE, HOP = 16000, 160
pcm = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', media, '-vn', '-ac', '1', '-ar', str(RATE), '-af', 'aresample=async=1:first_pts=0,highpass=f=100', '-f', 's16le', '-'], capture_output=True, check=True).stdout, dtype=np.int16).astype(np.float32) / 32768
frames = len(pcm) // HOP
level = 20 * np.log10(np.sqrt((pcm[:frames * HOP].reshape(frames, HOP) ** 2).mean(axis=1)) + 1e-7)
floor, peak = np.percentile(level, 10), np.percentile(level, 98)
quiet = max(floor + 8, peak - 24)          # below this is room tone (the threshold of pipeline/cut.py)
spoken = np.zeros(frames, dtype=bool)
for w in words: spoken[int(w['start'] * 100):int(w['end'] * 100) + 1] = True
speech = float(np.median(level[spoken])) if spoken.any() else float(peak)

# runs of sound, a hush under 60 ms inside one not counted as its end
runs, i = [], 0
while i < frames:
    if level[i] >= quiet:
        j = i
        while j < frames and level[j] >= quiet: j += 1
        if runs and i - runs[-1][1] < 6: runs[-1][1] = j
        else: runs.append([i, j])
        i = j
    else: i += 1

before = lambda t: max((k for k, w in enumerate(words) if w['end'] <= t + .05), default=None)
def found(kind, a, b, **more):
    k = before(a)
    return {'kind': kind, 'from': round(a, 2), 'to': round(b, 2), 'after': k, 'afterText': words[k]['text'] if k is not None else None, **more}

sounds = []
for k, (a, b) in enumerate(runs):
    left = a - runs[k - 1][1] if k else a
    right = runs[k + 1][0] - b if k + 1 < len(runs) else frames - b
    if (b - a) / 100 > BURST or left / 100 < CLEAR or right / 100 < CLEAR or level[a:b].max() < speech - 10: continue
    over = [n for n, w in enumerate(words) if w['start'] < b / 100 - .02 and w['end'] > a / 100 + .02]
    # A short word said alone is a burst too. It is a stray sound when no word covers it, or when the word that does
    # was given other sound as well: the recogniser stretched it over this one.
    shared = any(sum(1 for c, d in runs if c / 100 < words[n]['end'] and d / 100 > words[n]['start']) > 1 for n in over)
    # Shorter than this is the release of a consonant (inside a word) or a lip click nobody hears as a sound.
    if b - a < (5 if over else 3): continue
    if not over or shared: sounds.append(found('burst', a / 100, b / 100, db=round(float(level[a:b].max() - speech), 1), **({'inside': over[0]} if over else {})))
for a, b in zip(words, words[1:]):
    if b['start'] - a['end'] < PAUSE: continue
    gap = level[int(a['end'] * 100):int(b['start'] * 100)]
    if len(gap) and float(gap.mean()) >= speech - 6: sounds.append(found('loud gap', a['end'], b['start'], db=round(float(gap.mean() - speech), 1)))
sounds.sort(key=lambda s: s['from'])

pauses, i = [], 0
while i < frames:
    if level[i] < quiet:
        j = i
        while j < frames and level[j] < quiet: j += 1
        if (j - i) / 100 >= PAUSE and i > 0 and j < frames: pauses.append(found('pause', i / 100, j / 100, seconds=round((j - i) / 100, 2)))
        i = j
    else: i += 1

# Each take's loudness beside speech level says which was said with more conviction: usually the later, louder one stays.
def said(i, j):
    part = level[int(words[i]['start'] * 100):int(words[j]['end'] * 100) + 1]
    return round(float(part.mean() - speech), 1) if len(part) else 0.0
repeats = []
for i in range(len(words) - 1):
    if norm[i] and norm[i] == norm[i + 1]: repeats.append({'first': i, 'last': i + 1, 'at': words[i]['start'], 'db': [said(i, i), said(i + 1, i + 1)], 'text': ' '.join(w['text'] for w in words[max(0, i - 3):i + 5])})
for i in range(len(words) - 3):
    if norm[i] and norm[i + 1] and norm[i] == norm[i + 2] and norm[i + 1] == norm[i + 3] and norm[i] != norm[i + 1]:
        repeats.append({'first': i, 'last': i + 3, 'at': words[i]['start'], 'db': [said(i, i + 1), said(i + 2, i + 3)], 'text': ' '.join(w['text'] for w in words[max(0, i - 3):i + 7])})

long_words = [{'n': n, 'text': w['text'], 'start': w['start'], 'seconds': round(w['end'] - w['start'], 2)} for n, w in enumerate(words) if w['end'] - w['start'] > LONG]
Path(report_file).write_text(json.dumps({'speechDb': round(speech, 1), 'pauseOver': PAUSE, 'sounds': sounds, 'pauses': pauses, 'repeats': repeats, 'longWords': long_words}))
