#!/usr/bin/env node
// Review stills of a footage project without making the whole video: the finished picture (clip, look,
// effects, layouts, graphics, captions — everything but shader transitions and sound) at single moments.
//   node pipeline/frames.mjs <project> <seconds> [<seconds> ...] [--scale 0.5] [--sheet]
//   node pipeline/frames.mjs <project> --from 3 --to 6 --fps 6          a run of frames
//   node pipeline/frames.mjs <project> --strip [seconds]   the whole video at a glance for the storyboard page: one small frame
//                                                    every few seconds (out/review/strip/, about 20 frames; no quality check)
//   node pipeline/frames.mjs <project> --scenes      the storyboard's frames: one picture per section, in order, at the moment its
//                                                    edit shows best, with its graphics and effects drawn in (out/review/NN-<id>.jpg
//                                                    and board.json, which says when each one is). One frame a section and no quality
//                                                    check, so a storyboard round takes seconds: the storyboard is a plan, not the edit
//   --footage-soon   footage.mp4 is still being written: draw the graphics now and wait for it only to put them on it
// Graphics come from the frame cache where nothing changed (pipeline/cache.mjs), and what is drawn here is kept for the next make.
// Writes projects/<project>/out/frames/<frame number>.jpg; --sheet also joins them into sheet.jpg, labelled with their times.
// Then runs the preview quality check over the whole clip (npm run qa <project> --preview); --no-check skips it, and
// --scenes and --strip on their own never run it (the full check belongs to the make).
import {spawn, spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {rmSync, mkdirSync, readdirSync, writeFileSync} from 'node:fs';
import {root, readProjectJson, readStoryboard} from './check.mjs';
import {combineFootage} from './combine.mjs';
import {preview} from './qa.mjs';
import {sheetArgs} from './sheet.mjs';
import {clocked} from './timing.mjs';
import {DEFAULT_FORMAT} from './timeline.js';

const args = process.argv.slice(2), flag = (name, fallback) => args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback;
const flags = ['--scale', '--from', '--to', '--fps', '--cols', '--width', '--strip'], project = args.find((a, i) => !a.startsWith('--') && !flags.includes(args[i - 1]));
// A frame at the page's size. A picture that could not be written stops the run, so the list of frames never names a missing file.
const small = (from, width, quality, to, at) => {
  const made = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', `scale=${width}:-2`, '-q:v', String(quality), to], {stdio: 'inherit'});
  if (made.status !== 0) throw Error(`The frame at ${at.toFixed(2)} s could not be drawn (ffmpeg could not write ${to}).`);
};
// The same, without waiting for one picture before starting the next: a storyboard's scenes are a dozen or more.
const smallSoon = (from, width, quality, to, at) => new Promise((ok, bad) => spawn('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', `scale=${width}:-2`, '-q:v', String(quality), to], {stdio: 'inherit'})
  .on('error', bad).on('close', status => status === 0 ? ok() : bad(Error(`The frame at ${at.toFixed(2)} s could not be drawn (ffmpeg could not write ${to}).`))));
try {
  const storyboard = readStoryboard(project);
  if (!storyboard.footage) throw Error('npm run frames is for footage projects. For shot storyboards use: npm run stills <project>');
  const fps = storyboard.format?.fps ?? DEFAULT_FORMAT.fps, total = Math.floor(storyboard.footage.duration * fps);
  let times = args.filter((a, i) => a !== project && !a.startsWith('--') && !flags.includes(args[i - 1])).map(Number).filter(Number.isFinite);
  let scenes = null;
  if (args.includes('--scenes')) {
    const {sectionsOf} = await import('./sections.js');
    // With the words, as the storyboard page and the make split it: a long stretch ends where a sentence does.
    scenes = sectionsOf(storyboard, {words: readProjectJson(project, 'words.json')?.words ?? []}).map(s => ({...s, t: sceneMoment(storyboard, s)}));
    scenes.alone = !times.length;
    times.push(...scenes.map(s => s.t));
  }
  let strip = null;
  if (args.includes('--strip')) {       // even steps over the whole clip; the first frame a little in, where the hook is on screen
    const D = storyboard.footage.duration, given = Number(args[args.indexOf('--strip') + 1]), step = given > 0 ? given : Math.max(1, Math.ceil(D / 24));
    strip = {step, alone: !times.length && !scenes, times: [Math.min(.5, D / 2)]};
    for (let t = step; t < D - .2; t += step) strip.times.push(t);
    times.push(...strip.times);
  }
  if (args.includes('--from')) { const step = 1 / flag('--fps', 4); for (let t = flag('--from', 0); t <= flag('--to', storyboard.footage.duration) + 1e-6; t += step) times.push(t); }
  if (scenes && !scenes.length && scenes.alone) throw Error(`"${project}" has no sections yet, so there are no storyboard frames to draw. Add sections to the storyboard first.`);
  if (!times.length) throw Error('Usage: node pipeline/frames.mjs <project> <seconds> [...]   or   --from <s> --to <s> [--fps 4]');
  const only = [...new Set(times.map(t => Math.max(0, Math.min(total - 1, Math.round(t * fps)))))].sort((a, b) => a - b);
  rmSync(join(root, 'projects', project, 'out', 'frames'), {recursive: true, force: true});
  const {output} = await combineFootage(project, storyboard, flag('--scale', .5), {only, noCache: args.includes('--no-cache'), footageSoon: args.includes('--footage-soon')});
  console.log(`Wrote ${only.length} frame(s) to projects/${project}/out/frames/`);
  if (scenes) {                       // the storyboard page's scene pictures, 378 px wide like the shot stills
    const dir = join(root, 'projects', project, 'out', 'review'); mkdirSync(dir, {recursive: true});
    for (const f of readdirSync(dir)) if (f.endsWith('.jpg')) rmSync(join(dir, f));
    const board = await clocked('making the small scene pictures', () => Promise.all(scenes.map(async (s, i) => {
      const f = Math.max(0, Math.min(total - 1, Math.round(s.t * fps))), file = `${String(i + 1).padStart(2, '0')}-${s.id}.jpg`;
      await smallSoon(join(output, String(f).padStart(5, '0') + '.jpg'), 378, 3, join(dir, file), f / fps);
      return {id: s.id, t: +(f / fps).toFixed(2), file};
    })));
    writeFileSync(join(dir, 'board.json'), JSON.stringify({made: Date.now(), duration: storyboard.footage.duration, frames: board}));
    console.log(`Scene pictures: projects/${project}/out/review/ (${scenes.length})`);
  }
  if (strip) {                        // the storyboard page's "whole video" strip: small frames plus when each one is
    const dir = join(root, 'projects', project, 'out', 'review', 'strip'); rmSync(dir, {recursive: true, force: true}); mkdirSync(dir, {recursive: true});
    const frames = strip.times.map((t, i) => {
      const f = Math.max(0, Math.min(total - 1, Math.round(t * fps))), file = `${String(i + 1).padStart(2, '0')}.jpg`;
      small(join(output, String(f).padStart(5, '0') + '.jpg'), 270, 4, join(dir, file), f / fps);
      return {t: +(f / fps).toFixed(2), file};
    });
    writeFileSync(join(dir, 'strip.json'), JSON.stringify({made: Date.now(), step: strip.step, duration: storyboard.footage.duration, frames}));
    console.log(`Strip for the storyboard page: projects/${project}/out/review/strip/ (${frames.length} frames, one every ${strip.step} s)`);
  }
  if (args.includes('--sheet')) {
    const cols = Math.min(only.length, flag('--cols', 6)), rows = Math.ceil(only.length / cols), sheet = join(output, 'sheet.jpg');
    const files = only.map(f => join(output, String(f).padStart(5, '0') + '.jpg')), labels = only.map(f => (f / fps).toFixed(2));
    if (spawnSync('ffmpeg', sheetArgs(files, labels, sheet, {cols, width: flag('--width', 300)}), {stdio: 'inherit'}).status !== 0) throw Error('Could not write the sheet');
    console.log(`Sheet: projects/${project}/out/frames/sheet.jpg (${rows} row(s) of ${cols})`);
  }
  // Catch caption and text problems over the whole clip now, not after the full make (--no-check skips it).
  if (!args.includes('--no-check') && !strip?.alone && !scenes?.alone && await preview(project) !== 0) { console.log('Fix the FAILs above in the storyboard before making the video.'); process.exitCode = 1; }
} catch (error) { console.error(error.message); process.exitCode = 1; }

// The moment a section's edit shows best: inside the effect or graphic that covers most of it, at its strongest point
// (a title card before it is sliced, a poster in the middle, a fly-through in full flight, a graphic once it has landed); else its middle.
function sceneMoment(storyboard, s) {
  const over = (a, b) => Math.max(0, Math.min(b, s.end) - Math.max(a, s.start));
  const items = [...(storyboard.effects ?? []).filter(e => e.where !== 'pulse').map(e => ({kind: 'effect', e, a: e.at, b: e.at + (e.seconds ?? 0)})),
    ...(storyboard.overlays ?? []).map(o => ({kind: 'overlay', e: o, a: o.start, b: o.end}))].filter(x => over(x.a, x.b) > .15);
  if (!items.length) return (s.start + s.end) / 2;
  const x = items.reduce((m, y) => over(y.a, y.b) > over(m.a, m.b) ? y : m), a = Math.max(x.a, s.start), b = Math.min(x.b, s.end);
  let t = x.kind === 'overlay' ? x.a + Math.min((x.b - x.a) * .6, 2.2) : a + (b - a) * .45;
  if (x.e.name === 'text_behind_slice') t = x.a + Number(x.e.props?.at ?? (x.b - x.a) * .6) * .85;
  if (x.e.name === 'reel_flythrough') t = x.a + (x.b - x.a) * .3;
  return Math.max(s.start + .02, Math.min(s.end - .05, t));
}
