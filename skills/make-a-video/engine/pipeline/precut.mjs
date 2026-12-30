#!/usr/bin/env node
// The cut of an instant draft made for real, quickly: from the recording straight to the footage a storyboard uses.
//   node pipeline/precut.mjs <recording> <draft folder> <out folder> [--lufs -14]
// The careful way (pipeline/cut.mjs, then pipeline/footage.mjs) writes the picture twice and measures the sound five
// times, one after the other: about 20 s for a minute of talking. This writes the picture once, at the footage's own
// size and quality, while the sound is levelled beside it as cut.mjs levels it and the face is found in the stretches
// that stay (pipeline/faces_raw.py): about 4 s.
// Nothing depends on a project, so pipeline/instant.mjs starts it in the background the moment a draft exists; by the
// time the user has looked at the cut, its footage is waiting. pipeline/graphics.mjs takes the folder over.
// Writes into <out folder>, each file whole or not at all:
//   words.json, faces.json           early (under a second): enough to plan graphics and draw them
//   footage.mp4                      the picture and the sound
//   edit/words.json, edit/raw-words.json, edit/edl.json     as cut.mjs writes them (edl.json: "output": "footage.mp4")
//   log.txt                          what the cut says about itself, for the job's log
//   job.json                         {pid, draft, lufs}: who is making it, for which draft (written when run as a command)
//   done | failed                    the last file: empty, or why it stopped
import {spawn} from 'node:child_process';
import {appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {root} from './check.mjs';
import {effectsPython} from './tools.mjs';
import {houseLufs} from './settings.mjs';

const FADE = .008, HIGHPASS = 'highpass=f=80', CEILING = -1.5, CEILING_MARGIN = 1;      // as pipeline/cut.mjs
const FACE_MODEL = join(root, 'library/models/yunet/face_detection_yunet_2026may.onnx');
/** Runs a program without holding up the others; resolves with what it printed, rejects with why it failed. */
const T0 = Date.now(), clock = process.env.CONTENTSKILLS_TIMINGS ? what => { const line = `  ${((Date.now() - T0) / 1000).toFixed(2)} s  ${what}`; if (process.env.CONTENTSKILLS_TIMINGS_FILE) appendFileSync(process.env.CONTENTSKILLS_TIMINGS_FILE, `${(Date.now() / 1000).toFixed(2)} precut${line}\n`); else console.error(line); } : () => {};
const sh = (command, args, what) => new Promise((ok, bad) => {
  const child = spawn(command, args, {stdio: ['ignore', 'pipe', 'pipe']}); let stdout = '', stderr = '';
  child.stdout.on('data', d => stdout += d); child.stderr.on('data', d => stderr += d);
  child.on('error', e => bad(Error(`${what} failed: ${e.message}`)));
  child.on('close', code => { clock(what); code === 0 ? ok({stdout, stderr}) : bad(Error(`${what} failed.\n${stderr.slice(-1500)}`)); });
});
const level = m => ({lufs: m.lufs, truePeak: m.truePeak, range: m.range});
const write = (file, text) => { writeFileSync(file + '.part', text); renameSync(file + '.part', file); };
/** Loudness as EBU R128 measures it, without loudnorm's slow second look: {lufs, truePeak, range}. */
async function loudness(file, filters = []) {
  const {stderr} = await sh('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', [...filters, 'ebur128=peak=true'].join(','), '-f', 'null', '-'], 'Measuring loudness');
  const summary = stderr.slice(stderr.lastIndexOf('Summary:')), n = pattern => Number(summary.match(pattern)?.[1]);
  return {lufs: n(/\bI:\s+(-?[\d.]+) LUFS/), truePeak: n(/\bPeak:\s+(-?[\d.]+) dBFS/), range: n(/\bLRA:\s+(-?[\d.]+) LU/), threshold: n(/\bThreshold:\s+(-?[\d.]+) LUFS/)};
}

/** The face through the cut clip, in the form pipeline/faces.py writes: every other frame, smoothed as there. `raw`
 * holds what pipeline/faces_raw.py saw in each kept stretch, a few times a second; between two looks the box is on the line between them. */
export function facesOfCut(raw, segments, fps, frames) {
  const track = []; let smooth = null, seen = 0, found = 0;
  for (let k = 0; k < frames; k += 2) {
    const t = k / fps, n = Math.max(0, segments.findLastIndex(x => x.at <= t + 1e-6)), boxes = raw.stretches[n]?.boxes ?? [];
    const at = Math.max(0, (t - segments[n].at) * raw.rate), i = Math.min(Math.floor(at), boxes.length - 1), a = boxes[i], b = boxes[i + 1], part = at - i;
    const box = a && b ? a.map((v, j) => v + (b[j] - v) * Math.min(1, part)) : part < .5 || !b ? a : b;
    if (box) { smooth = smooth ? smooth.map((v, j) => v * .7 + box[j] * .3) : box; found++; seen = t; }
    if (smooth) track.push([+t.toFixed(3), ...smooth.map(v => +v.toFixed(4)), +(t - seen).toFixed(2)]);
  }
  if (!track.length) throw Error('No face found in this video.');
  const x0 = Math.min(...track.map(s => s[1])), y0 = Math.min(...track.map(s => s[2])), x1 = Math.max(...track.map(s => s[1] + s[3])), y1 = Math.max(...track.map(s => s[2] + s[4]));
  return {faces: {duration: +(frames / fps).toFixed(3), fps, width: 1080, height: 1920, track, bounds: {x: +x0.toFixed(4), y: +y0.toFixed(4), w: +(x1 - x0).toFixed(4), h: +(y1 - y0).toFixed(4)}},
    line: `Face found in ${found} of ${track.length} sampled frames; it stays within x ${x0.toFixed(2)}-${x1.toFixed(2)}, y ${y0.toFixed(2)}-${y1.toFixed(2)} of the frame.`};
}

export async function precut(recording, draftFolder, outFolder, {lufs = houseLufs()} = {}) {
  const source = resolve(recording), draftDir = resolve(draftFolder), out = resolve(outFolder), edit = join(out, 'edit'), tmp = join(out, '.tmp');
  const draft = JSON.parse(readFileSync(join(draftDir, 'draft.json'), 'utf8')), lines = [], say = line => lines.push(line), python = effectsPython();
  for (const f of ['done', 'failed']) rmSync(join(out, f), {force: true});
  mkdirSync(edit, {recursive: true}); mkdirSync(tmp, {recursive: true});
  try {
    const rawWords = join(edit, 'raw-words.json'), planFile = join(tmp, 'plan.json');
    copyFileSync(join(draftDir, 'words.json'), rawWords);
    await sh(python, [join(root, 'pipeline/cut.py'), source, rawWords, planFile, ...[['--drop', draft.drop], ['--keep', draft.keep]].flatMap(([flag, v]) => v ? [flag, v] : []), '--segments', join(draftDir, 'draft.json')], 'Planning the cut');
    const plan = JSON.parse(readFileSync(planFile, 'utf8')), {segments, fps} = plan, n = segments.length;
    const frames = Math.round(segments.reduce((sum, s) => sum + (s.endFrame - s.startFrame), 0) * 30 / fps);
    const words = JSON.stringify({source: basename(source), transcriber: JSON.parse(readFileSync(rawWords, 'utf8')).transcriber ?? 'supplied', duration: plan.duration.after, words: plan.words}, null, 1) + '\n';
    say(`Cutting ${n} segments · ${plan.duration.before}s -> ${plan.duration.after}s`);
    // The face in the stretches that stay (pipeline/faces_raw.py): under a second, beside everything below.
    const boxes = sh(python, [join(root, 'pipeline/faces_raw.py'), source, join(tmp, 'faces-raw.json'), FACE_MODEL, ...segments.map(s => `${s.in}-${s.out}`)], 'Face detection').then(() => join(tmp, 'faces-raw.json'));
    boxes.catch(() => {});

    // ---- the sound, step for step as pipeline/cut.mjs finishes it: a short fade either side of each cut, every phrase
    // levelled (pipeline/level.py), two-pass loudnorm to the house level, then a trim with a peak limiter at the ceiling.
    // It is encoded once here, not twice, and the measurements that only report are taken with ebur128.
    const sound = (async () => {
      const rough = join(tmp, 'rough.wav'), rode = join(tmp, 'rode.wav'), levelled = join(tmp, 'levelled.wav'), report = join(tmp, 'level.json'), cutWords = join(tmp, 'words.json'), final = join(tmp, 'sound.m4a');
      writeFileSync(cutWords, JSON.stringify({words: plan.words}));
      await sh('ffmpeg', ['-v', 'error', '-y', '-i', source, '-filter_complex', segments.map((s, i) => `[0:a]atrim=start=${s.in.toFixed(8)}:end=${s.out.toFixed(8)},asetpts=PTS-STARTPTS,afade=t=in:d=${FADE},afade=t=out:st=${(s.out - s.in - FADE).toFixed(4)}:d=${FADE}[a${i}]`).join(';')
        + `;${segments.map((_, i) => `[a${i}]`).join('')}concat=n=${n}:v=0:a=1[a]`, '-map', '[a]', '-c:a', 'pcm_s24le', rough], 'Cutting the sound');
      const before = loudness(rough); before.catch(() => {});
      say((await sh(python, [join(root, 'pipeline/level.py'), rough, cutWords, rode, '--report', report], 'Levelling the voice')).stdout.trim());
      const levelling = JSON.parse(readFileSync(report, 'utf8')), goal = `I=${lufs}:TP=${CEILING - CEILING_MARGIN}:LRA=11:`;
      // loudnorm's first pass only measures; ebur128 measures the same four numbers (EBU R128) five times as fast. The
      // offset that pass also gives is the last fraction of a dB, which the trim below puts right from a new measurement.
      const first = await loudness(rode, [HIGHPASS]);
      const second = `loudnorm=${goal}measured_I=${first.lufs}:measured_TP=${first.truePeak}:measured_LRA=${first.range}:measured_thresh=${first.threshold}:offset=0:linear=true`;
      await sh('ffmpeg', ['-v', 'error', '-y', '-i', rode, '-af', `${HIGHPASS},${second},aresample=48000`, '-c:a', 'pcm_s24le', levelled], 'Normalising the audio');
      const trim = Math.max(-3, Math.min(3, lufs - (await loudness(levelled)).lufs)), limit = 10 ** ((CEILING - CEILING_MARGIN) / 20);
      await sh('ffmpeg', ['-v', 'error', '-y', '-i', levelled, '-af', `volume=${trim.toFixed(2)}dB,alimiter=limit=${limit.toFixed(4)}:attack=3:release=60:level=false`, '-c:a', 'aac', '-b:a', '192k', final], 'Writing the sound');
      // What is still in the cut that no word accounts for (pipeline/cut_scan.py), heard in the finished sound.
      const {gap, padIn, padOut, padEnd} = plan.settings, longest = +(Math.max(gap + padIn + padOut, padEnd + padIn) + .1).toFixed(2), scanFile = join(tmp, 'scan.json');
      const [after] = await Promise.all([loudness(final), sh(python, [join(root, 'pipeline/cut_scan.py'), final, cutWords, scanFile, '--pause', String(longest)], 'Scanning the sound')]);
      return {final, before: await before, after, longest, left: JSON.parse(readFileSync(scanFile, 'utf8')),
        levelling: {phrases: levelling.phrases, spreadBefore: levelling.spreadBefore, spreadAfter: levelling.spreadAfter, maxUp: levelling.maxUp, maxDown: levelling.maxDown}};
    })();
    sound.catch(() => {});

    // ---- the picture: every kept stretch on whole frames, joined, filled to 9:16 and written once. A Mac's video chip
    // does it at the quality pipeline/footage.mjs asks of it; elsewhere libx264 does, as there.
    const graph = `[0:v]fps=${fps}:start_time=0,split=${n}${segments.map((_, i) => `[s${i}]`).join('')};`
      + segments.map((s, i) => `[s${i}]trim=start_frame=${s.startFrame}:end_frame=${s.endFrame},setpts=PTS-STARTPTS[v${i}]`).join(';')
      + `;${segments.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30[v]`;
    // How bright the picture is where the captions sit, twice a second, as pipeline/footage.mjs measures it on the footage;
    // here on the same frames before they are written, so it does not wait for them.
    const band = new Promise((ok, bad) => { const chunks = [], child = spawn('ffmpeg', ['-v', 'error', '-i', source, '-filter_complex', graph.replace(/,scale=1080.*$/, ',fps=30,fps=2,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,crop=880:230:100:1440,scale=1:1,format=gray[v]'), '-map', '[v]', '-an', '-f', 'rawvideo', '-'], {stdio: ['ignore', 'pipe', 'ignore']});
      child.stdout.on('data', d => chunks.push(d)); child.on('error', bad); child.on('close', () => { clock('Measuring the caption band'); ok(Buffer.concat(chunks)); }); });
    const picture = join(tmp, 'picture.mp4'), encode = encoder => sh('ffmpeg', ['-v', 'error', '-y', '-i', source, '-filter_complex', graph, '-map', '[v]', '-an', ...encoder, '-pix_fmt', 'yuv420p', picture], 'Cutting the picture');
    const video = (process.platform === 'darwin' ? encode(['-c:v', 'h264_videotoolbox', '-q:v', '75']).catch(() => encode(['-c:v', 'libx264', '-crf', '17'])) : encode(['-c:v', 'libx264', '-crf', '17']));
    video.catch(() => {});

    // ---- early: the words on the cut's timeline and the face through it. Graphics can be planned and drawn from here on.
    const {faces, line} = facesOfCut(JSON.parse(readFileSync(await boxes, 'utf8')), segments, fps, Math.round(frames * fps / 30));
    faces.fps = 30; faces.duration = +(frames / 30).toFixed(3);
    write(join(edit, 'words.json'), words); write(join(out, 'words.json'), words);
    write(join(out, 'faces.json'), JSON.stringify(faces));      // without the caption band yet: enough to place graphics by
    clock('words and faces ready');

    const light = await band, luminance = [...light].map(g => { const v = g / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
    faces.captionBand = {light: luminance.length ? +(luminance.filter(l => l > .3).length / luminance.length).toFixed(2) : 0, samples: luminance.length};
    write(join(out, 'faces.json'), JSON.stringify(faces));

    await video;
    const {final, before, after, left, longest, levelling} = await sound;
    await sh('ffmpeg', ['-v', 'error', '-y', '-i', picture, '-i', final, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', join(out, 'footage.mp4.part')], 'Writing the footage');
    renameSync(join(out, 'footage.mp4.part'), join(out, 'footage.mp4'));

    const inSource = t => { const s = segments.findLast(x => x.at <= t + 1e-6) ?? segments[0]; return +(s.in + t - s.at).toFixed(2); };
    for (const x of [...left.sounds, ...left.pauses]) x.source = {from: inSource(x.from), to: inSource(x.to)};
    write(join(edit, 'edl.json'), JSON.stringify({source: basename(source), output: 'footage.mp4', draft: draft.id, fps, duration: plan.duration, settings: {...plan.settings, audioFade: FADE, highpassHz: 80, targetLufs: lufs, truePeakCeiling: CEILING},
      cuts: segments.slice(1).map(s => s.at), segments: segments.map(s => ({in: s.in, out: s.out, at: s.at, length: Number((s.out - s.in).toFixed(4)), text: s.text})),
      removed: plan.removed, pauses: plan.pauses, scan: left, levelling, audio: {before: level(before), after: level(after)}}, null, 1) + '\n');

    // What cut.mjs says about a cut, so nothing it would have told is lost.
    const phrases = plan.removed.filter(r => r.reason !== 'sound'), joins = phrases.filter(r => r.reason !== 'filler'), at = x => ` (${x.source.from.toFixed(2)}-${x.source.to.toFixed(2)} in the recording)`;
    say(`Removed ${(plan.duration.before - plan.duration.after).toFixed(1)}s: ${plan.pauses.length} pauses, ${phrases.length} dropped phrase(s)${phrases.length ? ' (' + phrases.map(r => `${r.reason}: "${r.text}"`).join('; ') + ')' : ''}`);
    if (joins.length) say(`Read each join again and check it still makes sense:\n${joins.map(r => `  ${r.from.toFixed(2)}s (${r.reason}): ${r.reads}`).join('\n')}`);
    if (plan.suspicious?.length) say(`Check by ear: ${plan.suspicious.length} word(s) still longer than 0.7 s (a pause or a lost false start may hide there): ${plan.suspicious.map(w => `#${w.n} "${w.text}" at ${w.start.toFixed(2)}s (${w.seconds}s)`).join(', ')}`);
    if (!left.sounds.length && !left.pauses.length && !left.repeats.length) say(`Scan of the cut: clean. No sound without a word, no pause over ${longest} s, nothing said twice in a row.`);
    else say(['Scan of the cut: not clean yet. Fix what is a mistake and cut again, until this comes back clean or only holds what you mean to keep.',
      ...(left.sounds.length ? ['Sound no word accounts for (remove with "sounds" and the recording\'s times; leave it if it is speech):', ...left.sounds.map(s => `  ${s.from.toFixed(2)}-${s.to.toFixed(2)}${at(s)}  ${s.kind === 'burst' ? 'short burst' : 'gap that is not quiet'}, ${Math.abs(s.db)} dB ${s.db < 0 ? 'under' : 'over'} speech level`)] : []),
      ...(left.pauses.length ? [`Pauses over ${longest} s still in:`, ...left.pauses.map(p => `  ${p.from.toFixed(2)}-${p.to.toFixed(2)}${at(p)}  ${p.seconds} s`)] : []),
      ...(left.repeats.length ? ['Said twice in a row (word numbers of the cut):', ...left.repeats.map(r => `  #${r.first}-${r.last} at ${r.at.toFixed(2)}s: "${r.text}"`)] : [])].join('\n'));
    say('This cut was measured, not listened to. When you report it, say what the scan still lists and that nobody has heard the joins.');
    say(`Loudness ${before.lufs} LUFS / ${before.truePeak} dBTP  ->  ${after.lufs} LUFS / ${after.truePeak} dBTP`);
    say(line);
    write(join(out, 'log.txt'), lines.join('\n') + '\n');
    rmSync(tmp, {recursive: true, force: true});
    write(join(out, 'done'), '');
  } catch (error) {
    rmSync(tmp, {recursive: true, force: true});
    write(join(out, 'failed'), error.message);
    throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) try {
  const argv = process.argv.slice(2), at = argv.indexOf('--lufs'), lufs = at >= 0 ? Number(argv.splice(at, 2)[1]) : undefined, [recording, draftFolder, outFolder] = argv;
  if (!recording || !draftFolder || !outFolder) throw Error('Usage: node pipeline/precut.mjs <recording> <draft folder> <out folder> [--lufs -14]');
  const target = Number.isFinite(lufs) ? lufs : houseLufs(), draft = JSON.parse(readFileSync(join(resolve(draftFolder), 'draft.json'), 'utf8')).id;
  // Who is making which cut, so pipeline/graphics.mjs can tell a cut it may take over from one that is not its draft's.
  mkdirSync(resolve(outFolder), {recursive: true}); write(join(resolve(outFolder), 'job.json'), JSON.stringify({pid: process.pid, draft, lufs: target}));
  await precut(recording, draftFolder, outFolder, {lufs: target});
} catch (error) { console.error(error.message); process.exitCode = 1; }
