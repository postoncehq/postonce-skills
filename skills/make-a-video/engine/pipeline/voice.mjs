#!/usr/bin/env node
// Stage 1b: narrate a storyboard. The narration goes in voice/, with its word timings in voice/voice.json.
// Which voice: the storyboard's "voice": {"provider": …}; without one, a project that has a recording uses it, and
// any other gets the user's usual voice (settings voice.provider). See voiceProvider in pipeline/timeline.js.
//   recorded     the user's own recording (pipeline/voice-recorded.mjs)
//   kokoro       the free local voice (pipeline/voice.py)
//   elevenlabs   the paid ElevenLabs voice (pipeline/voice_elevenlabs.py; spends credits, only for new or changed lines)
//   node pipeline/voice.mjs <project>
//   node pipeline/voice.mjs <project> --from <recording> [--shot <id>,<id>] [--accept <id>,<id>] [--list]
//   node pipeline/voice.mjs --list-elevenlabs
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {root, readStoryboard, readVoice} from './check.mjs';
import {settings} from './settings.mjs';
import {voiceProvider, languageOf} from './timeline.js';
import {voicePython, voiceModels} from './tools.mjs';
import {checkRecorded, cutTake} from './voice-recorded.mjs';

try {
  const argv = process.argv.slice(2), valued = ['--from', '--shot', '--accept'], option = name => argv.includes(name) ? argv[argv.indexOf(name) + 1] : null;
  const project = argv.find((a, i) => !a.startsWith('--') && !valued.includes(argv[i - 1])), ids = name => option(name)?.split(',').map(s => s.trim()).filter(Boolean);
  const eleven = join(root, 'pipeline/voice_elevenlabs.py');
  if (argv.includes('--list-elevenlabs')) { process.exitCode = spawnSync(voicePython(), [eleven, '--list'], {stdio: 'inherit'}).status ?? 1; process.exit(); }
  if (valued.some(v => argv.includes(v) && !option(v))) throw Error('Usage: npm run voice <project> [-- --from <recording> [--shot <id>,<id>] [--accept <id>,<id>] [--list]]');
  const storyboard = readStoryboard(project);
  // these only mean something with a recording: without this, a slip would narrate with the storyboard's voice (and spend credits on a paid one)
  if (!option('--from') && ['--shot', '--accept', '--list'].some(flag => argv.includes(flag))) throw Error('--shot, --accept and --list go with --from <recording>.');
  if (option('--from')) { if (!cutTake(project, option('--from'), {only: ids('--shot') ?? null, accept: ids('--accept') ?? [], list: argv.includes('--list')}).ok) process.exitCode = 1; process.exit(); }
  const provider = voiceProvider(storyboard, readVoice(project), settings());
  const language = languageOf(storyboard, settings()), languageArgs = ['--language', language];
  process.env.CONTENTSKILLS_LANGUAGE = language;
  if (provider === 'recorded') checkRecorded(project);
  else if (provider === 'elevenlabs') process.exitCode = spawnSync(voicePython(), [eleven, join(root, 'projects', project)], {stdio: 'inherit'}).status ?? 1;
  else if (provider === 'kokoro') process.exitCode = spawnSync(voicePython(), [join(root, 'pipeline/voice.py'), join(root, 'projects', project), voiceModels(), ...languageArgs], {stdio: 'inherit'}).status ?? 1;
  else throw Error(`Unknown voice "${provider}" (the storyboard's "voice": {"provider": …}, or voice.provider in settings).`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
