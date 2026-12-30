"""The languages a video can be spoken in (pipeline/languages.json), shared by the voice scripts.

  language_arg()        the --language <code> the voice step was started with (default en-US)
  entry(language)       its row in languages.json; exits with the supported list if unknown
"""
import json, sys
from pathlib import Path

TABLE = json.loads((Path(__file__).resolve().parent / 'languages.json').read_text(encoding='utf-8'))
TABLE = {k: v for k, v in TABLE.items() if not k.startswith('_')}


def language_arg(argv=None):
    argv = sys.argv if argv is None else argv
    return argv[argv.index('--language') + 1] if '--language' in argv and argv.index('--language') + 1 < len(argv) else 'en-US'


def entry(language):
    if language not in TABLE:
        sys.exit(f'Language "{language}" is not supported yet. Supported: {", ".join(TABLE)}. Add it to pipeline/languages.json.')
    return TABLE[language]
