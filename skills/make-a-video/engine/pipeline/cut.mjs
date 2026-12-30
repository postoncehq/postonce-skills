#!/usr/bin/env node
// Clean-up edit of a raw talking-head recording, before it becomes a footage project:
//   node pipeline/cut.mjs <project> <video file> [words.json] [--list] [--gap 0.15] [--pad-end 0.22] [--pad-in 0.07] [--pad-out 0.1] [--drop 12-15,40] [--keep 3-4] [--sounds 12.3-12.9] [--tight 70] [--lufs -14]
// 1. Transcribes the recording locally if no word timings are given (pipeline/transcribe.py).
// 2. Plans the cut (pipeline/cut.py): drops dead air, long pauses, fillers, stutters and repeated
//    takes (keeping the last one), plus any words the editor names with --drop and any stretch of sound named with
//    --sounds (seconds in the recording: a cough, a breath). --list prints the numbered transcript with what would go,
//    then what the sound holds that the words do not account for (pipeline/cut_scan.py), and stops, so the editor can decide.
// 3. Makes the tightened clip: jump cuts on whole frames, an 8 ms audio fade either side of each cut,
//    an 80 Hz high-pass, and every phrase levelled to the same loudness (pipeline/level.py), then two-pass loudness normalisation (-13 LUFS, true peak -1.5 dB), then measures it.
// 4. Scans the finished clip the same way and says what is still there (a stray sound, a pause left in, a word said
//    twice). A transcript alone hides all three, so the cut is done when this scan is clean, not when the words read well.
// --draft <folder> makes the cut of an instant draft (pipeline/instant.mjs) that the user has watched: its words, its
// decisions and exactly its stretches of the recording. Nothing is heard or planned again, so it is the cut they approved.
// Writes into projects/<project>/edit/:
//   raw-words.json  the transcript of the recording as shot
//   clean.mp4       the tightened, normalised clip (same size and frame rate as the recording)
//   words.json      word timings on the new timeline
//   edl.json        the edit decision list: kept segments (source in/out -> new time), what was removed and why, loudness before/after
// Then:  npm run footage <project> projects/<project>/edit/clean.mp4 projects/<project>/edit/words.json
import {spawnSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {root} from './check.mjs';
import {effectsPython, transcribePython, transcribeModels} from './tools.mjs';
import {houseLufs, settings} from './settings.mjs';
import {languageOf, languageProblem} from './timeline.js';

const languages = JSON.parse(readFileSync(join(root, 'pipeline/languages.json'), 'utf8'));

/** The video's language for a project: its storyboard's "language", else CONTENTSKILLS_LANGUAGE, else settings me.language, else en-US.
 *  A code that is not one stops the command here, in a sentence. */
export function projectLanguage(project) {
  let storyboard = null;
  if (project) {
    const file = join(root, 'projects', project, 'storyboard.json');
    if (existsSync(file)) try { storyboard = JSON.parse(readFileSync(file, 'utf8')); } catch { /* broken or partial storyboard: fall back */ }
  }
  const fromStoryboard = typeof storyboard?.language === 'string' && storyboard.language.trim() ? storyboard.language.trim() : null;
  const fromEnv = typeof process.env.CONTENTSKILLS_LANGUAGE === 'string' && process.env.CONTENTSKILLS_LANGUAGE.trim() ? process.env.CONTENTSKILLS_LANGUAGE.trim() : null;
  const code = fromStoryboard ?? fromEnv ?? languageOf(null, settings());
  spokenCode(code, fromStoryboard ? 'language' : fromEnv ? 'CONTENTSKILLS_LANGUAGE' : 'me.language');
  return code;
}

const FADE = .008, HIGHPASS = 'highpass=f=80', CEILING = -1.5, CEILING_MARGIN = 1;
// The house level: the user's voice loudness from settings (audio.voiceLufs; default -14, the social-video level), with
// every phrase levelled first (pipeline/level.py) so a sentence said further from the mic is not quieter.
const HOUSE = () => houseLufs();   // read when a cut runs, never at import: the dashboard imports this file and must start even with a broken settings file
const run = (command, args, what) => { const r = spawnSync(command, args, {encoding: 'utf8', maxBuffer: 1 << 28}); if (r.status !== 0) throw Error(`${what} failed.\n${(r.stderr || '').slice(-1500)}`); return r; };
/** Loudness of a file as loudnorm reports it: {input_i, input_tp, input_lra, input_thresh, target_offset}. */
export function measureLoudness(file, filters = [], target = '') {
  const {stderr} = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', [...filters, `loudnorm=${target}print_format=json`].join(','), '-f', 'null', '-'], 'Measuring loudness');
  return JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1));
}
export const whisperCode = (code = 'en-US') => languages[code]?.whisper ?? code.split('-')[0];
/** The transcriber's code for a language someone asked for (a flag, CONTENTSKILLS_LANGUAGE, a storyboard, the settings).
 *  A code that is not one ("pt_br", "zz-ZZ", "../x") is refused here, in a sentence, before a speech model is loaded or
 *  anything of it reaches a command line. */
export function spokenCode(code, field = 'language') {
  const problem = languageProblem(code, field);
  if (problem) throw Error(problem);
  return whisperCode(code);
}

/** True when a cached transcript file exists and matches `language`.
 *  A transcript without a `language` field is kept unless it was produced by an English-only model (Whisper `*.en`, or
 *  the Parakeet of the instant draft), so user-supplied word files are not overwritten while words heard as English
 *  before a video had a language are heard again for a video in another one. */
export function transcriptMatchesLanguage(file, language) {
  if (!existsSync(file)) return false;
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof data.language === 'string' && data.language.trim()) return data.language.trim() === whisperCode(language);
    if (typeof data.transcriber === 'string' && /\.en\b|\bparakeet-tdt-0\.6b-v2\b/.test(data.transcriber)) return whisperCode(language) === 'en';
    return true;
  } catch { return false; }
}

/** Transcribe a recording locally into {words: [{text, start, end}]}. */
export function transcribe(video, output, {flags = [], quiet = false, language} = {}) {
  const code = language || process.env.CONTENTSKILLS_LANGUAGE || settings().me?.language || 'en-US';
  const whisper = spokenCode(code);
  const langFlags = flags.includes('--language') ? [] : ['--language', whisper];
  const r = spawnSync(transcribePython(), [join(root, 'pipeline/transcribe.py'), video, output, transcribeModels(), ...flags, ...langFlags], {stdio: ['ignore', quiet ? 'ignore' : 'inherit', quiet ? 'ignore' : 'inherit']});
  if (r.status !== 0) throw Error('Transcribing failed.');
}

/** A second look where the recogniser is likely wrong. Whisper often merges a false start with its retake ("Claude
 * automatically posted it to… Claude automatically posted to nine…") into ONE take, stretching a word over the pause
 * and the lost words, so the repeated-take and pause rules never see them. Every word longer than 0.7 s gets its
 * stretch (2 s either side) transcribed again on its own; when that hears more words, they replace the old ones.
 * Then cut.py's repeated-take rule can find the false start. Marks the file so it is done once. */
function refine(source, wordsFile, dir, language) {
  const data = JSON.parse(readFileSync(wordsFile, 'utf8')); if (data.refined) return;
  let words = data.words; const long = words.filter(w => w.end - w.start > .7), wav = join(dir, '.span.wav'), out = join(dir, '.span.json');
  let fixed = 0;
  for (const w of long) {
    const from = Math.max(0, w.start - 2), to = w.end + 2;
    run('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-to', String(to), '-i', source, '-vn', '-ac', '1', '-ar', '16000', wav], 'Cutting a stretch to re-check');
    try { transcribe(wav, out, {language}); } catch { continue; }
    const heard = JSON.parse(readFileSync(out, 'utf8')).words.map(x => ({...x, start: +(x.start + from).toFixed(3), end: +(x.end + from).toFixed(3)}))
      .filter(x => x.start >= from + .3 && x.end <= to - .3);      // the edges of a stretch are heard badly
    if (!heard.length) continue;
    const a = heard[0].start, b = heard.at(-1).end, old = words.filter(x => x.start >= a - .05 && x.end <= b + .05);
    if (heard.length > old.length) { words = [...words.filter(x => !(x.start >= a - .05 && x.end <= b + .05)), ...heard].sort((x, y) => x.start - y.start); fixed++; }
  }
  for (const f of [wav, out]) if (existsSync(f)) rmSync(f);
  writeFileSync(wordsFile, JSON.stringify({...data, refined: {longWords: long.length, replaced: fixed}, words}, null, 1) + '\n');
  if (long.length) console.log(`Re-checked ${long.length} stretched word(s); ${fixed} stretch(es) heard better and replaced.`);
}

/** What the sound of `media` holds that its words do not account for (pipeline/cut_scan.py): {sounds, pauses, repeats, longWords}. */
function scan(media, wordsFile, dir, pause) {
  const out = join(dir, '.scan.json');
  run(effectsPython(), [join(root, 'pipeline/cut_scan.py'), media, wordsFile, out, '--pause', String(pause)], 'Scanning the sound');
  const found = JSON.parse(readFileSync(out, 'utf8')); rmSync(out);
  return found;
}
const soundLine = (s, where = '') => `  ${s.from.toFixed(2)}-${s.to.toFixed(2)}${where}  ${s.kind === 'burst' ? `short burst${s.inside === undefined ? '' : `, inside word #${s.inside}`}` : 'gap that is not quiet'}, ${Math.abs(s.db)} dB ${s.db < 0 ? 'under' : 'over'} speech level, ${s.after === null ? 'before the first word' : `after #${s.after} "${s.afterText}"`}`;
const repeatLine = r => `  #${r.first}-${r.last} at ${r.at.toFixed(2)}s: "${r.text}" (first take ${r.db[0]} dB beside speech level, second ${r.db[1]} dB)`;

const numbers = m => ({lufs: Number(m.input_i), truePeak: Number(m.input_tp), range: Number(m.input_lra)});
/** The audio of a cut clip: every phrase levelled (pipeline/level.py), then the whole clip normalised to `target` LUFS.
 * Loudness: measure, then apply what that measurement calls for (two-pass loudnorm). The ceiling asked of loudnorm is
 * CEILING_MARGIN below the real one because each AAC encode lifts peaks a little (the clip is encoded here and once
 * more by `npm run footage`). A final trim (with a peak limiter at the ceiling) lands the level on target, and the
 * finished file is measured again. `rough` keeps its picture (copied); `words` are timings on rough's timeline. */
function finishAudio(rough, words, clean, target, dir) {
  const before = measureLoudness(rough), levelled = join(dir, '.levelled.wav'), levelling = levelVoice(rough, words, levelled, target, dir);
  const mid = measureLoudness(levelled), trim = Math.max(-3, Math.min(3, target - Number(mid.input_i)));
  const limit = 10 ** ((CEILING - CEILING_MARGIN) / 20);      // catches the few peaks the trim pushes over the ceiling; a fraction of a dB, not compression
  run('ffmpeg', ['-v', 'error', '-y', '-i', rough, '-i', levelled, '-map', '0:v', '-map', '1:a', '-af', `volume=${trim.toFixed(2)}dB,alimiter=limit=${limit.toFixed(4)}:attack=3:release=60:level=false`, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', clean], 'Writing the clean clip');
  rmSync(levelled);
  return {before, after: measureLoudness(clean), levelling};
}
/** The voice of `media` with every phrase levelled (pipeline/level.py; `words` are its word timings) and the whole
 * normalised to `target` LUFS, written to `out` (48 kHz WAV, same length). Returns what the levelling did. Shared by
 * the footage cut above and a recorded voiceover (pipeline/voice-recorded.mjs). */
export function levelVoice(media, words, out, target, dir) {
  const rode = join(dir, '.rode.wav'), report = join(dir, '.level.json');
  console.log(run(effectsPython(), [join(root, 'pipeline/level.py'), media, words, rode, '--report', report], 'Levelling the voice').stdout.trim());
  const levelling = JSON.parse(readFileSync(report, 'utf8')); rmSync(report);
  const goal = `I=${target}:TP=${CEILING - CEILING_MARGIN}:LRA=11:`, first = measureLoudness(rode, [HIGHPASS], goal);
  const second = `loudnorm=${goal}measured_I=${first.input_i}:measured_TP=${first.input_tp}:measured_LRA=${first.input_lra}:measured_thresh=${first.input_thresh}:offset=${first.target_offset}:linear=true`;
  run('ffmpeg', ['-v', 'error', '-y', '-i', rode, '-af', `${HIGHPASS},${second},aresample=48000`, '-c:a', 'pcm_s24le', out], 'Normalising the audio');
  rmSync(rode);
  return {phrases: levelling.phrases, spreadBefore: levelling.spreadBefore, spreadAfter: levelling.spreadAfter, maxUp: levelling.maxUp, maxDown: levelling.maxDown};
}

// --relevel: redo only the audio of an existing cut (edit/clean.mp4 with edit/words.json): level every phrase and
// normalise to the house level (or --lufs). The picture and timings do not change, so nothing else needs remapping;
// run `npm run footage` again after it. The clip it replaces is kept as edit/clean-before-relevel.mp4.
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--relevel')) try {
  const argv = process.argv.slice(2), project = argv.find(a => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--lufs');
  if (!/^[a-z0-9-]+$/.test(project || '')) throw Error('Usage: node pipeline/cut.mjs <project> --relevel [--lufs <LUFS>]');
  const dir = join(root, 'projects', project, 'edit'), clean = join(dir, 'clean.mp4'), keep = join(dir, 'clean-before-relevel.mp4'), rough = join(dir, '.rough.mp4');
  const target = argv.includes('--lufs') ? Number(argv[argv.indexOf('--lufs') + 1]) : HOUSE();
  if (!existsSync(keep)) copyFileSync(clean, keep);
  copyFileSync(keep, rough);
  const {before, after, levelling} = finishAudio(rough, join(dir, 'words.json'), clean, target, dir); rmSync(rough);
  const edlFile = join(dir, 'edl.json'), edl = JSON.parse(readFileSync(edlFile, 'utf8'));
  edl.settings = {...edl.settings, targetLufs: target, truePeakCeiling: CEILING}; edl.audio = {...edl.audio, after: numbers(after)}; edl.levelling = levelling;
  writeFileSync(edlFile, JSON.stringify(edl, null, 1) + '\n');
  console.log(`Loudness ${before.input_i} LUFS / ${before.input_tp} dBTP  ->  ${after.input_i} LUFS / ${after.input_tp} dBTP\nNext:  npm run footage ${project} projects/${project}/edit/clean.mp4 projects/${project}/edit/words.json`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
else if (process.argv[1] === fileURLToPath(import.meta.url)) try {
  const argv = process.argv.slice(2), forPlan = ['--gap', '--pad-in', '--pad-out', '--drop', '--keep', '--pad-end', '--tight', '--sounds'], valued = [...forPlan, '--lufs', '--draft'];
  const plain = argv.filter((a, i) => !a.startsWith('--') && !valued.includes(argv[i - 1])), [project, video, given] = plain;
  if (!/^[a-z0-9-]+$/.test(project || '') || !video) throw Error('Usage: node pipeline/cut.mjs <project> <video file> [words.json] [--list] [--gap 0.15] [--drop 12-15,40] [--keep 3-4] [--sounds 12.3-12.9]');
  const source = resolve(video), dir = join(root, 'projects', project, 'edit'), target = Number(argv[argv.indexOf('--lufs') + 1]) || HOUSE();
  mkdirSync(dir, {recursive: true});
  const language = projectLanguage(project);
  const rawWords = join(dir, 'raw-words.json'), planFile = join(dir, '.plan.json'), rough = join(dir, '.rough.mov'), clean = join(dir, 'clean.mp4');
  const draftDir = argv.includes('--draft') ? resolve(argv[argv.indexOf('--draft') + 1]) : null, draft = draftDir && JSON.parse(readFileSync(join(draftDir, 'draft.json'), 'utf8'));
  if (draft) {
    copyFileSync(join(draftDir, 'words.json'), rawWords);
    for (const [flag, v] of [['--drop', draft.drop], ['--keep', draft.keep], ['--segments', join(draftDir, 'draft.json')]]) if (v) argv.push(flag, v);
    forPlan.push('--segments');
  } else if (given) {
    const data = JSON.parse(readFileSync(resolve(given), 'utf8'));
    writeFileSync(rawWords, JSON.stringify({...data, language: whisperCode(language)}, null, 1) + '\n');
  } else if (!transcriptMatchesLanguage(rawWords, language)) transcribe(source, rawWords, {language});
  if (!given && !draft) refine(source, rawWords, dir, language);

  run(effectsPython(), [join(root, 'pipeline/cut.py'), source, rawWords, planFile, ...argv.filter((a, i) => forPlan.includes(a) || forPlan.includes(argv[i - 1]))], 'Planning the cut');
  const plan = JSON.parse(readFileSync(planFile, 'utf8')); rmSync(planFile);
  const {gap, padIn, padOut, padEnd} = plan.settings, longest = +(Math.max(gap + padIn + padOut, padEnd + padIn) + .1).toFixed(2);      // the longest silence a cut leaves on purpose, and a little
  if (argv.includes('--list')) {
    for (const w of plan.allWords) console.log(`${String(w.n).padStart(4)}  ${w.start.toFixed(2).padStart(7)}  ${w.dropped ? `[${w.text}]  <- ${w.dropped}` : w.text}`);
    console.log(`\n${plan.segments.length} segments, ${plan.duration.before}s -> ${plan.duration.after}s. Words in [brackets] would be dropped; change that with --drop / --keep and word numbers.`);
    // What the words above cannot show, in the stretches this plan keeps.
    const heard = scan(source, rawWords, dir, longest), kept = t => plan.segments.some(s => t >= s.in && t <= s.out);
    const sounds = heard.sounds.filter(s => kept((s.from + s.to) / 2)), repeats = heard.repeats.filter(r => plan.allWords.slice(r.first, r.last + 1).every(w => !w.dropped));
    if (sounds.length) console.log(`\nSound no word accounts for, in what would be kept (a cough, a breath, a click, or words the transcript missed). Remove one with --sounds <from>-<to>, seconds as printed:\n${sounds.map(s => soundLine(s)).join('\n')}`);
    if (repeats.length) console.log(`\nSaid twice in a row and both kept. If it is a stutter or a restart, --drop the weaker take (usually the first, quieter one):\n${repeats.map(repeatLine).join('\n')}`);
    if (!sounds.length && !repeats.length) console.log('\nThe sound holds nothing the words do not account for in what would be kept.');
    process.exit(0);
  }

  // The cut: every kept segment trimmed on whole frames and joined; a short fade either side of each cut stops clicks.
  const {segments, fps} = plan;
  const frames = segments.map((_, i) => `[src${i}]`).join('');
  const graph = `[0:v]fps=${fps}:start_time=0,split=${segments.length}${frames};` + segments.map((s, i) => { const d = s.out - s.in;
    return `[src${i}]trim=start_frame=${s.startFrame}:end_frame=${s.endFrame},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=start=${s.in.toFixed(8)}:end=${s.out.toFixed(8)},asetpts=PTS-STARTPTS,afade=t=in:d=${FADE},afade=t=out:st=${(d - FADE).toFixed(4)}:d=${FADE}[a${i}]`; }).join(';')
    + `;${segments.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${segments.length}:v=1:a=1[v][a]`;
  console.log(`Cutting ${segments.length} segments · ${plan.duration.before}s -> ${plan.duration.after}s`);
  run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-filter_complex', graph, '-map', '[v]', '-map', '[a]', '-r', String(fps), '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-c:a', 'pcm_s24le', rough], 'Cutting');

  // Loudness: measure, then apply what that measurement calls for (two-pass loudnorm). The ceiling asked of loudnorm is
  // CEILING_MARGIN below the real one because each AAC encode lifts peaks a little (the clip is encoded here and once more by `npm run footage`). A final trim (with a peak limiter at the ceiling) lands the level on target,
  // and the finished file is measured again.
  const wordsTmp = join(dir, '.words.json'); writeFileSync(wordsTmp, JSON.stringify({words: plan.words}));
  const {before, after, levelling} = finishAudio(rough, wordsTmp, clean, target, dir); rmSync(rough); rmSync(wordsTmp);

  writeFileSync(join(dir, 'words.json'), JSON.stringify({source: relative(root, source), transcriber: JSON.parse(readFileSync(rawWords, 'utf8')).transcriber ?? 'supplied', duration: plan.duration.after, words: plan.words}, null, 1) + '\n');
  // The finished clip, scanned as the recording was: what is still in it. Times are the clip's; `source` is the same
  // moment in the recording, which is what --sounds takes.
  const left = scan(clean, join(dir, 'words.json'), dir, longest);
  const inSource = t => { const s = segments.findLast(x => x.at <= t + 1e-6) ?? segments[0]; return +(s.in + t - s.at).toFixed(2); };
  for (const x of [...left.sounds, ...left.pauses]) x.source = {from: inSource(x.from), to: inSource(x.to)};
  writeFileSync(join(dir, 'edl.json'), JSON.stringify({source: relative(root, source), output: 'clean.mp4', ...(draft ? {draft: draft.id} : {}), fps, duration: plan.duration, settings: {...plan.settings, audioFade: FADE, highpassHz: 80, targetLufs: target, truePeakCeiling: CEILING},
    cuts: segments.slice(1).map(s => s.at), segments: segments.map(s => ({in: s.in, out: s.out, at: s.at, length: Number((s.out - s.in).toFixed(4)), text: s.text})),
    removed: plan.removed, pauses: plan.pauses, scan: left, levelling, audio: {before: numbers(before), after: numbers(after)}}, null, 1) + '\n');
  const phrases = plan.removed.filter(r => r.reason !== 'sound'), sounds = plan.removed.filter(r => r.reason === 'sound');
  console.log(`Removed ${(plan.duration.before - plan.duration.after).toFixed(1)}s: ${plan.pauses.length} pauses, ${phrases.length} dropped phrase(s)${phrases.length ? ' (' + phrases.map(r => `${r.reason}: "${r.text}"`).join('; ') + ')' : ''}${sounds.length ? `, ${sounds.length} sound(s) (${sounds.map(r => `${r.from}-${r.to}`).join(', ')})` : ''}`);
  // A dropped take can take the sense with it: each join, as the sentence now reads ("|" is where the words went).
  const joins = phrases.filter(r => r.reason !== 'filler');
  if (joins.length) console.log(`Read each join again and check it still makes sense:\n${joins.map(r => `  ${r.from.toFixed(2)}s (${r.reason}): ${r.reads}`).join('\n')}`);
  if (plan.suspicious?.length) console.log(`Check by ear: ${plan.suspicious.length} word(s) still longer than 0.7 s (a pause or a lost false start may hide there): ${plan.suspicious.map(w => `#${w.n} "${w.text}" at ${w.start.toFixed(2)}s (${w.seconds}s)`).join(', ')}`);
  const at = x => ` (${x.source.from.toFixed(2)}-${x.source.to.toFixed(2)} in the recording)`;
  if (!left.sounds.length && !left.pauses.length && !left.repeats.length) console.log(`Scan of the cut: clean. No sound without a word, no pause over ${longest} s, nothing said twice in a row.`);
  else console.log(['Scan of the cut: not clean yet. Fix what is a mistake and cut again, until this comes back clean or only holds what you mean to keep.',
    ...(left.sounds.length ? [`Sound no word accounts for (remove with "sounds" and the recording's times; leave it if it is speech):`, ...left.sounds.map(s => soundLine(s, at(s)))] : []),
    ...(left.pauses.length ? [`Pauses over ${longest} s still in (a smaller "gap" closes them; a loud one is a breath, see above):`, ...left.pauses.map(p => `  ${p.from.toFixed(2)}-${p.to.toFixed(2)}${at(p)}  ${p.seconds} s, ${p.after === null ? 'before the first word' : `after #${p.after} "${p.afterText}"`}`)] : []),
    ...(left.repeats.length ? ['Said twice in a row (word numbers of the cut, not of the list):', ...left.repeats.map(repeatLine)] : [])].join('\n'));
  console.log('This cut was measured, not listened to. When you report it, say what the scan still lists and that nobody has heard the joins.');
  console.log(`Loudness ${before.input_i} LUFS / ${before.input_tp} dBTP  ->  ${after.input_i} LUFS / ${after.input_tp} dBTP`);
  console.log(`Wrote projects/${project}/edit/: clean.mp4, words.json, edl.json\nNext:  npm run footage ${project} projects/${project}/edit/clean.mp4 projects/${project}/edit/words.json`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
