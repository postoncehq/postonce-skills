"""Hear every word of a recording quickly, for the instant first draft (pipeline/instant.mjs).
  python pipeline/listen.py <video or audio> <words.json> <models dir>
Same file as pipeline/transcribe.py writes, about three times as fast: the stretches of speech are heard all at once
(faster-whisper's batched mode) with the single best guess for each. It is nudged to write down restarts, as there.
  python pipeline/listen.py --warm <models dir>
Only loads the model, so the next recording does not wait for it to come off the disk (about 10 s the first time after a start).
  python pipeline/listen.py --serve <socket> <models dir>
Loads the model once and keeps it: each line sent to the socket, {"source", "output"}, is a recording to hear, answered
with {"ok": true} or {"error": "..."}. A draft then skips starting Python and loading the model, about a second each time.
"""
import json, os, socket, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

mode = sys.argv[1] if sys.argv[1:2] in (['--warm'], ['--serve']) else None
if len(sys.argv) < {None: 4, '--warm': 3, '--serve': 4}[mode]: sys.exit(__doc__)
models = Path(sys.argv[{None: 3, '--warm': 2, '--serve': 3}[mode]])
RATE = 16000

def sound(source):      # first_pts=0: word times are the clip's times (see transcribe.py)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', source, '-vn', '-ac', '1', '-ar', str(RATE), '-af', 'aresample=async=1:first_pts=0', '-f', 'f32le', '-'], capture_output=True)
    return r.stdout if r.returncode == 0 else b''

# On a Mac with Apple silicon, Parakeet on the GPU (parakeet-mlx) hears a minute and a half in about half a second, word
# times included; elsewhere, or for a recording over a quarter of an hour, faster-whisper on the CPU does (about 2.5 s).
PARAKEET = 'mlx-community/parakeet-tdt-0.6b-v2'
PARAKEET_LONGEST = RATE * 900

def parakeet():
    try:
        from parakeet_mlx import from_pretrained
    except ImportError:
        return None
    try:
        saved = sorted((models / f'models--{PARAKEET.replace("/", "--")}' / 'snapshots').glob('*/model.safetensors'))
        return from_pretrained(str(saved[-1].parent)) if saved else from_pretrained(PARAKEET, cache_dir=str(models))
    except Exception as error:      # no network the first time, a broken download: the CPU model still works
        print(f'Parakeet could not be loaded ({error}); hearing with faster-whisper.', file=sys.stderr)
        return None

def whisper():
    from faster_whisper import BatchedInferencePipeline, WhisperModel
    local = models / 'faster-whisper-small.en'
    threads = min(8, os.cpu_count() or 4)
    model = WhisperModel(str(local), device='cpu', compute_type='int8', cpu_threads=threads, local_files_only=True) if (local / 'model.bin').exists() \
        else WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=threads, download_root=str(models))
    return BatchedInferencePipeline(model)

with ThreadPoolExecutor(1) as pool:      # the sound is read while the model loads
    reading = pool.submit(sound, sys.argv[1]) if not mode else None
    import numpy as np
    fast = parakeet()
    hearing = None if fast else whisper()
    first = reading.result() if reading else b''
if mode == '--warm': sys.exit(0)

def heard_fast(audio):
    """Parakeet's pieces of words, joined into words: a piece that starts with a space starts a word."""
    import mlx.core as mx
    from parakeet_mlx.audio import get_logmel
    result = fast.generate(get_logmel(mx.array(audio), fast.preprocessor_config))[0]
    words = []
    for token in (t for sentence in result.sentences for t in sentence.tokens):
        if token.text.startswith(' ') or not words: words.append({'text': token.text.strip(), 'start': round(float(token.start), 3), 'end': round(float(token.end), 3)})
        else: words[-1]['text'] += token.text; words[-1]['end'] = round(float(token.end), 3)
    return [w for w in words if w['text']]

def heard_slow(audio):
    global hearing
    hearing = hearing or whisper()
    heard, _ = hearing.transcribe(audio, word_timestamps=True, beam_size=1, batch_size=16, condition_on_previous_text=False,
                                  initial_prompt='Um, uh, so, like, you know, I, I mean, uh, okay.')
    return [{'text': w.word.strip(), 'start': round(float(w.start), 3), 'end': round(float(w.end), 3)} for s in heard for w in s.words or [] if w.word.strip()]

def listen(source, output, raw=None):
    """Writes the words of `source` to `output`; returns why it could not, or None."""
    audio = np.frombuffer(sound(source) if raw is None else raw, dtype=np.float32)
    if not len(audio): return 'This recording has no sound that can be read, so there is nothing to cut by.'
    quick = fast is not None and len(audio) <= PARAKEET_LONGEST
    words = heard_fast(audio) if quick else heard_slow(audio)
    transcriber = 'parakeet-tdt-0.6b-v2 (local, Apple GPU)' if quick else 'faster-whisper small.en (local, quick)'
    if not words: return 'No speech was heard in this recording.'
    for i, w in enumerate(words):      # a word given no length was still said: it takes the first half of the word after it
        if w['end'] > w['start']: continue
        after = words[i + 1] if i + 1 < len(words) else None
        if after and after['end'] - w['start'] > .1: w['end'] = after['start'] = round((w['start'] + after['end']) / 2, 3)
        else: w['end'] = round(w['start'] + .05, 3)
    Path(output).write_text(json.dumps({'source': Path(source).name, 'transcriber': transcriber, 'language': 'en', 'duration': round(len(audio) / RATE, 3), 'words': words}, indent=1) + '\n')

if not mode: sys.exit(listen(sys.argv[1], sys.argv[2], first))

path = sys.argv[2]
# The model's first pass sets itself up (about a second): spend it here, before anyone is waiting.
try:
    tone = np.sin(np.arange(RATE * 4) * 2 * np.pi * 220 / RATE).astype(np.float32) * .1
    heard_fast(tone) if fast else heard_slow(tone)
except Exception: pass
try: os.unlink(path)
except FileNotFoundError: pass
server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); server.bind(path); os.chmod(path, 0o600); server.listen(4)
print('listening', flush=True)
while True:
    conn, _ = server.accept()
    with conn, conn.makefile('rw') as lines:
        try:
            asked = json.loads(lines.readline() or '{}'); why = listen(asked['source'], asked['output'])
            lines.write(json.dumps({'error': why} if why else {'ok': True}) + '\n')
        except Exception as error:      # one bad recording must not end the listener
            try: lines.write(json.dumps({'error': f'Hearing the words failed: {error}'}) + '\n')
            except Exception: pass
