#!/usr/bin/env node
// Keeps one copy of the video maker in ~/.postonce/video (its tools are big, so they are installed once), and runs it.
//   node video.mjs setup [script|talking]     install what that kind needs (once, a few minutes)
//   node video.mjs new <name>                 make the project folder and print where it is
//   node video.mjs cut <name> <clip>          talking video: write down the words, cut long pauses
//   node video.mjs voice <name> [recording]   script video: a recording, or the free voice
//   node video.mjs look <name>                one picture of the whole video, before making it
//   node video.mjs make <name>                the finished video, copied to the folder you are in
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

/** Changes whenever any engine file does, so an update always arrives. */
function fingerprint() { const h = createHash('sha256'); for (const f of readdirSync(engine, {recursive: true}).sort()) { const p = join(engine, f); if (!f.includes('__pycache__') && statSync(p).isFile()) h.update(f).update(readFileSync(p)); } return h.digest('hex'); }
const stop = m => { console.error(m); process.exit(1); };
if (Number(process.versions.node.split('.')[0]) < 22) stop(`This needs Node.js 22 or newer. You have ${process.versions.node}. Get it at https://nodejs.org`);
const here = dirname(fileURLToPath(import.meta.url)), engine = join(here, '../engine'), home = resolve(process.env.POSTONCE_VIDEO_HOME || join(homedir(), '.postonce/video'));
const [cmd, name, ...rest] = process.argv.slice(2), version = fingerprint(), mark = join(home, 'engine-version');
if (!['setup', 'new', 'cut', 'voice', 'look', 'make'].includes(cmd)) stop(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 8).map(l => l.slice(5)).join('\n'));
if (cmd !== 'setup' && !/^[a-z0-9-]+$/.test(name ?? '')) stop('Give the video a short name: lowercase letters, numbers and dashes.');

// A newer skill brings a newer engine. Only the engine's own folders are replaced: never the projects or the tools.
const old = () => !existsSync(mark) || readFileSync(mark, 'utf8') !== version, busy = join(home, '.updating');
if (old()) {
  mkdirSync(home, {recursive: true});
  // Two commands at once: the second waits for the first. A lock older than a minute was left by a run that was stopped.
  for (;;) { try { mkdirSync(busy); break; } catch { try { if (Date.now() - statSync(busy).mtimeMs > 60000) { rmSync(busy, {recursive: true, force: true}); continue; } } catch { continue; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); } }
    if (old()) {
  for (const part of ['library', 'pipeline', 'dashboard', 'settings', 'video.mjs', 'package.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    const to = join(home, part), next = to + '.new'; rmSync(next, {recursive: true, force: true}); cpSync(join(engine, part), next, {recursive: true}); rmSync(to, {recursive: true, force: true}); renameSync(next, to);
  }
  writeFileSync(mark, version);
  }
  rmSync(busy, {recursive: true, force: true});
}
const project = join(home, 'projects', name ?? '');
if (cmd === 'new') { mkdirSync(project, {recursive: true}); console.log(`${project}\nPut video.json here.${existsSync(join(project, 'video.json')) ? ' There is one already: change it, or use another name.' : ''}`); process.exit(); }
const args = ['cut', 'voice'].includes(cmd) ? rest.map(x => existsSync(resolve(x)) ? resolve(x) : x) : rest;
if (['cut', 'voice'].includes(cmd) && args[0] && !existsSync(args[0])) stop(`There is no file at ${args[0]}.`);
const r = spawnSync(process.execPath, [join(home, 'video.mjs'), cmd, ...(name ? [name] : []), ...args], {stdio: 'inherit'});
if (cmd === 'make' && r.status === 0) {
  let to = resolve(`${name}.mp4`); for (let i = 2; existsSync(to); i++) to = resolve(`${name}-${i}.mp4`);
  copyFileSync(join(project, 'out/cut.mp4'), to); console.log(`Copied to: ${to}`);
}
process.exit(r.status ?? 1);
