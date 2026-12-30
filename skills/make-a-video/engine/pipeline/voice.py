"""Stage 1b: narrate a storyboard with the free local Kokoro voice, in the video's language (pipeline/languages.json).
Writes projects/<name>/voice/<shot>.wav and voice/voice.json (durations + word timings).
Run through `npm run voice <project>`; no network or paid call is made.

  python voice.py <project dir> <models dir> [--language pt-BR]

English (en-US) keeps the existing Kokoro v1.1-zh model (af_maple, exact model word timings) so existing installs and
videos stay unchanged. Other offline languages (en-GB, pt-BR, es-ES, es-MX, fr-FR, it-IT) use Kokoro v1.0 installed
beside it (word timings shared out by letter count).
"""
import json, re, sys
from pathlib import Path
import numpy as np
import soundfile as sf
import onnxruntime as ort
from kokoro_onnx import Kokoro
from phonemizer import phonemize
from voice_languages import entry, language_arg

project, models = Path(sys.argv[1]), Path(sys.argv[2])
storyboard = json.loads((project / 'storyboard.json').read_text(encoding='utf-8'))
language = language_arg()
row = entry(language).get('kokoro')
if not row:
    sys.exit(f'The offline Kokoro voice has no {language} voice. Use "recorded" or "elevenlabs" for this language, or pick a language with an offline voice in pipeline/languages.json.')

settings = {'provider': 'kokoro', 'voice': row['voice'], 'lang': row['lang'], 'speed': 1.0, **storyboard.get('voice', {}), 'language': language}
if settings['provider'] != 'kokoro':
    sys.exit(f"Only the local 'kokoro' voice is wired here (storyboard asks for '{settings['provider']}').")
lang = settings['lang']
model_id = row.get('model', 'v1.0')

out = project / 'voice'; out.mkdir(exist_ok=True)
index_file = out / 'voice.json'
previous = json.loads(index_file.read_text(encoding='utf-8')) if index_file.exists() else {}

def need_model(*files, label, cmd='npm run setup'):
    missing = [f for f in files if not (models / f).exists()]
    if missing:
        sys.exit(f'{label} ({", ".join(missing)}) is not installed yet. Run:  {cmd}')

options = ort.SessionOptions(); options.intra_op_num_threads = 4
if model_id == 'v1.1':
    need_model('kokoro-v1.1-zh.onnx', 'voices-v1.1-zh.bin', 'config.json', label='The local English voice model')
    session = ort.InferenceSession(str(models / 'kokoro-v1.1-zh.onnx'), sess_options=options, providers=['CPUExecutionProvider'])
    kokoro = Kokoro.from_session(session, str(models / 'voices-v1.1-zh.bin'), vocab_config=str(models / 'config.json'))
else:
    need_model('kokoro-v1.0.onnx', 'voices-v1.0.bin', label=f'The offline multilingual voice model for {language}', cmd='npm run setup -- --multilingual')
    session = ort.InferenceSession(str(models / 'kokoro-v1.0.onnx'), sess_options=options, providers=['CPUExecutionProvider'])
    kokoro = Kokoro.from_session(session, str(models / 'voices-v1.0.bin'))

available_voices = sorted(kokoro.get_voices())
if settings['voice'] not in available_voices:
    sys.exit(f"Kokoro ({model_id}) has no voice named \"{settings['voice']}\". Default for {language}: {row['voice']}. Available: {', '.join(available_voices)}.")

same_voice = (
    all(previous.get(k) == settings[k] for k in ('provider', 'voice', 'speed'))
    and previous.get('language', 'en-US') == settings['language']
    and previous.get('lang', 'en-us') == settings['lang']
)

def spread(tokens, duration):
    """Fallback timing: share the real duration between words by letter count."""
    weights = [len(t) + 2 for t in tokens]; total = sum(weights); at = 0.0; words = []
    for token, weight in zip(tokens, weights):
        end = at + duration * weight / total; words.append({'text': token, 'start': round(at, 3), 'end': round(end, 3)}); at = end
    return words

shots = {}
for shot in storyboard['shots']:
    # A shot id becomes a file name here: the same rule as the check (pipeline/timeline.js), so it cannot name a path.
    if not re.fullmatch(r'[a-z0-9-]+', str(shot.get('id') or '')):
        sys.exit(f"Shot {str(shot.get('id'))[:40]!r} needs an \"id\" made of lowercase letters, digits and dashes. Run the check on the storyboard first.")
    text = (shot.get('narration') or '').strip()
    if not text: continue
    old = previous.get('shots', {}).get(shot['id'])
    if same_voice and old and old['text'] == text and (out / old['file']).exists():
        shots[shot['id']] = old; print(f"  {shot['id']}: unchanged, kept"); continue
    raw = phonemize(text, language=lang, preserve_punctuation=True, with_stress=True).strip()
    if lang.startswith('en'):
        # English-only fixes: the phonemizer's rhotic and schwa symbols. Other languages' symbols must stay as they are.
        raw = raw.replace('ɚ', 'əɹ').replace('ɝ', 'ɜːɹ').replace('ɐ', 'ə').replace('ɬ', 'l')
    phones = ''.join(c for c in raw if c in kokoro.tokenizer.vocab)
    tokens = text.split()
    if model_id == 'v1.1':
        audio, rate, timings = kokoro.create_timed(phones, voice=settings['voice'], speed=settings['speed'], lang=lang, is_phonemes=True, sentence_pause=.12, clause_pause=.05)
        duration = len(audio) / rate
        # Group phoneme timings into words at the spaces the model actually spoke.
        words, group = [], []
        for t in [*timings, None]:
            if t is not None and t.phoneme != ' ': group.append(t); continue
            spoken = [p for p in group if p.phoneme not in '.,!?;:…']
            if spoken: words.append({'start': round(float(spoken[0].start), 3), 'end': round(float(spoken[-1].end), 3)})
            group = []
        if len(words) == len(tokens):
            for word, token in zip(words, tokens): word['text'] = token
            timing = 'model'
        else:
            words, timing = spread(tokens, duration), 'spread'
    else:
        audio, rate = kokoro.create(phones, voice=settings['voice'], speed=settings['speed'], lang=lang, is_phonemes=True, sentence_pause=.12, clause_pause=.05)
        duration = len(audio) / rate
        words, timing = spread(tokens, duration), 'spread'
    file = f"{shot['id']}.wav"
    sf.write(out / file, audio, rate, subtype='PCM_16')
    shots[shot['id']] = {'text': text, 'file': file, 'duration': round(duration, 3), 'timing': timing, 'words': words}
    print(f"  {shot['id']}: {duration:.2f}s, {len(words)} words ({timing} timing)", flush=True)

index_file.write_text(json.dumps({**settings, 'shots': shots}, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(f"Narrated {len(shots)} shots with Kokoro {settings['voice']} ({lang}) -> {out.name}/")
