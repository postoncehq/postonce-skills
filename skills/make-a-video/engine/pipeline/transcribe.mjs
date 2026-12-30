#!/usr/bin/env node
// Word-level transcript of a recording, made locally (faster-whisper, pipeline/transcribe.py):
//   node pipeline/transcribe.mjs <video or audio file> <words.json> [--language pt-BR]
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {transcribe} from './cut.mjs';

/** Finds the storyboard's "language" in the project folder containing `media` or `output` (walking up at most 3 dirs). */
export function languageForPaths(...paths) {
  for (const raw of paths) {
    if (!raw) continue;
    let dir = dirname(resolve(raw));
    for (let depth = 0; depth < 4; depth++) {
      const sb = join(dir, 'storyboard.json');
      if (existsSync(sb)) {
        try {
          const lang = JSON.parse(readFileSync(sb, 'utf8'))?.language;
          if (typeof lang === 'string' && lang.trim()) return lang.trim();
        } catch { /* broken or partial storyboard: keep searching */ }
      }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return undefined;
}

/** Parses CLI args for transcribe.mjs: `<media> <output> [--language <code>]`. */
export function parseTranscribeArgs(argv) {
  const langIdx = argv.indexOf('--language');
  const explicitLang = langIdx >= 0 ? argv[langIdx + 1] : undefined;
  if (langIdx >= 0 && (!explicitLang || explicitLang.startsWith('-'))) {
    throw Error('Usage: node pipeline/transcribe.mjs <video or audio file> <words.json> [--language <code>]');
  }
  const plain = argv.filter((_, i) => langIdx < 0 || (i !== langIdx && i !== langIdx + 1));
  const [media, output] = plain;
  if (!media || !output) throw Error('Usage: node pipeline/transcribe.mjs <video or audio file> <words.json> [--language <code>]');
  return { media, output, explicitLang };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { media, output, explicitLang } = parseTranscribeArgs(process.argv.slice(2));
    const language = explicitLang || languageForPaths(media, output);
    transcribe(resolve(media), resolve(output), {language});
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
