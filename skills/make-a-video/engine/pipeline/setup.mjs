#!/usr/bin/env node
// Installs what one kind of video needs into .tools/ (inside this folder, nothing else on the computer changes). Safe to run again.
//   setup script     a script read by the free voice: about 0.8 GB
//   setup talking    editing a clip, or narrating with the user's own recording: about 1.2 GB
// Needs ffmpeg and uv (https://docs.astral.sh/uv/). Large parts download at the same time.
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync} from 'node:fs';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {join} from 'node:path';
import {root, tools, paths, voiceModelFiles, findFile, browserName} from './tools.mjs';

const WIN = process.platform === 'win32', talking = process.argv[2] === 'talking';
if (WIN) { process.env.UV_PYTHON_INSTALL_DIR ??= join(tools, 'uv-python'); process.env.UV_SYSTEM_CERTS ??= '1'; process.env.UV_NATIVE_TLS ??= '1'; }
const has = c => spawnSync(WIN ? 'where' : 'which', [c]).status === 0;
const run = (command, args) => new Promise((ok, bad) => {
  let log = ''; const p = spawn(command, args, {shell: WIN && command === 'npx'});
  p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d); p.on('error', bad);
  p.on('exit', code => code === 0 ? ok(log) : bad(Error(`${command} ${args[0]} failed:\n${log.slice(-1500)}`)));
});
const sha256 = async f => { const h = createHash('sha256'); await pipeline(createReadStream(f), h); return h.digest('hex'); };

async function python(label, exe, requirements, probe) {
  const works = () => existsSync(exe) && spawnSync(exe, ['-c', probe]).status === 0;
  if (!works()) {
    const dir = join(exe, '../..'); rmSync(dir, {recursive: true, force: true});
    await run('uv', ['venv', '--python', '3.13', '--quiet', dir]);
    await run('uv', ['pip', 'install', '--quiet', '--python', exe, '-r', join(root, 'pipeline', requirements)]);
    if (!works()) throw Error(`${label} was installed but does not start.`);
  }
  console.log(`  ready: ${label}`);
}
async function voiceModel() {
  mkdirSync(paths.voiceModels, {recursive: true});
  await Promise.all(voiceModelFiles.map(async f => {
    const to = join(paths.voiceModels, f.name); if (existsSync(to) && await sha256(to) === f.sha256) return;
    const r = await fetch(f.url); if (!r.ok) throw Error(`Could not download ${f.url} (${r.status}).`);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(to + '.part'));
    if (await sha256(to + '.part') !== f.sha256) { rmSync(to + '.part'); throw Error(`${f.name} arrived damaged. Run setup again.`); }
    renameSync(to + '.part', to);
  }));
  console.log('  ready: the free voice');
}
async function browser() {
  if (!process.env.CHROME_PATH && !findFile(paths.browser, browserName)) await run('npx', ['--yes', '@puppeteer/browsers', 'install', 'chrome-headless-shell@stable', '--path', paths.browser]);
  console.log('  ready: the page drawer');
}

const missing = ['ffmpeg', 'ffprobe', 'uv'].filter(c => !has(c));
if (missing.length) {
  console.error(`Missing: ${missing.join(', ')}.\n${process.platform === 'darwin' ? 'With Homebrew: brew install ffmpeg uv' : WIN ? 'winget install Gyan.FFmpeg astral-sh.uv' : 'Install ffmpeg from your package manager, and uv from https://docs.astral.sh/uv/'}`);
  process.exit(1);
}
mkdirSync(tools, {recursive: true}); mkdirSync(paths.transcribeModels, {recursive: true});
console.log(`Installing what a ${talking ? 'talking' : 'script'} video needs. A few minutes, once.`);
const jobs = [python('the picture tools', paths.effectsPython, 'requirements-effects.txt', 'import cv2, numpy, moderngl, PIL'), browser(),
  ...(talking ? [python('the transcriber', paths.transcribePython, 'requirements-transcribe.txt', 'import faster_whisper, av')]
    : [python('the voice tools', paths.voicePython, 'requirements-voice.txt', 'import kokoro_onnx, phonemizer, soundfile'), voiceModel()])];
if (talking) jobs[2] = jobs[2].then(async () => { await run(paths.transcribePython, ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(join(root, 'pipeline'))}); from pathlib import Path; from transcribe import load_model; load_model('small.en', Path(${JSON.stringify(paths.transcribeModels)}))`]); console.log('  ready: the English speech model'); });
const failed = (await Promise.allSettled(jobs)).filter(r => r.status === 'rejected');
if (failed.length) { failed.forEach(f => console.error('Setup failed: ' + f.reason.message)); process.exit(1); }
console.log('Ready.');
