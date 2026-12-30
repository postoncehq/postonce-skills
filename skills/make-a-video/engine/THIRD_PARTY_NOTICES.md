# Third-party notices

This is a slim version of ContentSkills (https://github.com/blotato/contentskills), copyright 2026 Blotato, MIT License (see `LICENSE`), changed by PostOnce: other looks, a simpler command, fewer parts. The social apps' logos belong to their owners and are used only to name those apps. The files below come from other projects and
keep their own licences. Each licence text sits beside the file it covers.

| What | Where | Licence file |
| --- | --- | --- |
| YuNet face detector | `library/models/yunet/` | `library/models/yunet/YUNET-LICENSE` |
| Fonts | `library/**/fonts/` | `<family>-LICENSE.txt` next to each font file |
| Shader transitions adapted from other authors | `library/_shared/shader_transitions.py` | `library/_shared/shader_transitions-NOTICES.md` |

Not bundled, downloaded by setup into `.tools/`: the Kokoro voice model, the Whisper speech
model, a headless Chrome, and the Python packages named in `pipeline/requirements-*.txt`. Each is used under its own
licence.

## Sound and music

Every sound effect in `library/_shared/sfx/` is synthesized by this project's own code
(`library/_shared/sfx/generate.py`, `generate_extra.py`) and is covered by the project licence. No music ships.

## The user's own files

A user's own uploads (footage, pictures, music, fonts) and private themes are theirs: they must have the right to use
what they add.
