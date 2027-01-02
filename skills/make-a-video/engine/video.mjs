#!/usr/bin/env node
// The video maker. One short file, projects/<name>/video.json, describes the video; this turns it into the engine's storyboard.
//   video setup [script|talking]     install what that kind needs (once)
//   video cut <name> <clip>          talking video: transcribe, remove pauses and mistakes, print the words
//   video voice <name> [recording]   script video: use a recording, or the free voice
//   video look <name>                one picture of the whole video, before making it
//   video make <name>                the finished video
import {spawnSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

process.env.NODE_NO_WARNINGS = '1';
const root = dirname(fileURLToPath(import.meta.url)), [cmd, name, ...rest] = process.argv.slice(2);
const stop = m => { console.error(m); process.exit(1); };
const run = (script, args, quiet) => { const r = spawnSync(process.execPath, [join(root, 'pipeline', script), ...args], {cwd: root, encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit', maxBuffer: 1 << 28}); if (r.status !== 0) stop((quiet ? (r.stdout ?? '') + (r.stderr ?? '') : '') + `\nStopped at ${script}.`); return r.stdout ?? ''; };
if (cmd === 'setup') { run('setup.mjs', [name ?? 'script']); process.exit(); }
if (!['cut', 'voice', 'look', 'make'].includes(cmd) || !/^[a-z0-9-]+$/.test(name ?? '')) stop(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 8).map(l => l.slice(3)).join('\n') + '\n<name> is lowercase letters, numbers and dashes.');
const dir = join(root, 'projects', name), at = f => join(dir, f), json = f => JSON.parse(readFileSync(f, 'utf8')), save = (f, d) => writeFileSync(f, JSON.stringify(d, null, 1) + '\n');
mkdirSync(at('assets'), {recursive: true});
if (cmd === 'cut' && !existsSync(at('video.json'))) save(at('video.json'), {look: 'proof', ...(rest[0] ? {clip: resolve(rest[0])} : {})});
if (!existsSync(at('video.json'))) stop(`Write projects/${name}/video.json first.`);
let v; try { v = json(at('video.json')); } catch (e) { stop(`video.json is not valid JSON: ${e.message}`); }
const talking = Boolean(v.clip || v.pictures), look = v.look ?? (talking ? 'proof' : 'paper'), problems = [], notes = [];
const cat = talking ? 'overlays' : 'scenes', folder = join(root, 'library/themes', look, cat, 'pieces');
if (!existsSync(folder)) stop(`"look": "${look}" does not fit this video. A script video uses paper or night; a talking video uses proof.`);
const shows = [...readdirSync(folder).map(f => f.slice(0, -3)), ...(talking ? ['clip'] : [])];

/** A picture the user named: a file beside video.json, or "app:instagram" for a social app's logo. */
function picture(p, where) {
  if (p.startsWith('app:')) { const f = `library/_shared/apps/${p.slice(4)}.svg`; if (!existsSync(join(root, f))) problems.push(`${where}: no logo for "${p.slice(4)}". Apps: ${readdirSync(join(root, 'library/_shared/apps')).map(x => x.slice(0, -4)).join(', ')}.`); return '/' + f; }
  const f = resolve(dir, p); if (!existsSync(f)) { problems.push(`${where}: no picture at ${p}.`); return p; }
  if (!['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(extname(f).toLowerCase())) problems.push(`${where}: ${p} is not a png, jpg, webp or svg.`);
  const safe = p.replace(/[^A-Za-z0-9.]+/g, '-').replace(/^[.-]+/, ''), to = at(`assets/${safe}`); if (resolve(to) !== f) copyFileSync(f, to); return `/projects/${name}/assets/${safe}`;
}
const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}$%]+/gu, '');
/** "@two words" is when those words are said; "@word+0.3" a little after. Search starts at `from`. */
function when(x, words, where, from = 0, base = 0) {
  if (typeof x === 'number') return x;
  const m = /^@(.+?)([+-]\d*\.?\d+)?$/.exec(x), want = m ? m[1].split(/\s+/).map(plain).filter(Boolean) : [];
  if (!want.length) { problems.push(`${where}: "${x}" is not a time. Use seconds, or "@" and the words said then.`); return 0; }
  for (let i = 0; i + want.length <= words.length; i++) if (words[i].start >= from - .001 && want.every((w, k) => plain(words[i + k].text) === w)) return +(words[i].start - base + Number(m[2] ?? 0)).toFixed(3);
  problems.push(`${where}: "${m[1]}" is not said${from ? ' after the one before it' : ' there'}.`); return 0;
}
const TIMES = new Set(['at', 'holdsAt', 'saysAt', 'fromAt']);
function props(x, words, where, skip) {
  const go = (val, key) => TIMES.has(key) ? (Array.isArray(val) ? val.reduce((a, y) => { const n = when(y, words, where, a.last); if (typeof y === 'string') a.last = n + .01; a.push(n); return a; }, Object.assign([], {last: 0})).slice() : when(val, words, where))
    : (key === 'img' || key === 'logo') && typeof val === 'string' ? picture(val, where) : Array.isArray(val) ? val.map(y => go(y)) : val && typeof val === 'object' ? Object.fromEntries(Object.entries(val).map(([k, y]) => [k, go(y, k)])) : val;
  return Object.fromEntries(Object.entries(x).filter(([k]) => !skip.includes(k)).map(([k, y]) => [k, go(y, k)]));
}
const brand = {...v.brand}; if (brand.color && !/^#[0-9a-f]{6}$/i.test(brand.color)) problems.push('brand.color must look like #2f6bff.'); if (brand.logo) brand.logo = picture(brand.logo, 'brand.logo');
/** Quiet sounds that belong to what is seen. "sound": false turns them off. */
const heard = (show, a, start = 0) => v.sounds === false ? [] : ({join: [['thump', -14]], tally: [['tick', -17]], menu: [['click', -12]], comment: [['key_run', -20]], versus: [['tick', -18]], week: [['tick', -20]], number: [['pop', -18]]}[show] ?? []).flatMap(([n, gain]) => (Array.isArray(a) ? a : [a]).filter(t => typeof t === 'number' && t >= 0).map(t => ({name: n, at: +(start + t).toFixed(3), gain})));

function script(full) {
  const said = existsSync(at('voice/voice.json')) ? json(at('voice/voice.json')) : null;
  if (!Array.isArray(v.scenes) || !v.scenes.length) stop('video.json needs "scenes": [{"say": "...", "show": "..."}].');
  if (full && !said) stop(`Make the voice first: video voice ${name}`);
  const shots = v.scenes.map((x, i) => {
    const id = `s${i + 1}`, where = `Scene ${i + 1}`, spoken = said?.shots?.[id], words = spoken?.words ?? [];
    if (!x.say) problems.push(`${where} has nothing to "say".`); if (!shows.includes(x.show)) problems.push(`${where}: "${look}" has no "${x.show}". It has: ${shows.join(', ')}.`);
    if (full && spoken?.text !== String(x.say).trim()) stop(`${where} changed since the voice was made. Run: video voice ${name}`);
    const src = shows.includes(x.show) ? readFileSync(join(folder, x.show + '.js'), 'utf8') : ''; if (src) for (const k of Object.keys(x)) if (!['say', 'show', 'example', 'brand'].includes(k) && !new RegExp(`\\bp\\.${k}\\b`).test(src)) problems.push(`${where}: "${x.show}" does nothing with "${k}". Remove it, or use another scene.`);
    const pr = full ? props(x, words, where, ['say', 'show', 'cut']) : {}, dur = spoken?.duration ?? 3;
    if (full && dur > 5.5) notes.push(`${where} is ${dur.toFixed(1)} s on one picture. Split it.`);
    return {id, narration: String(x.say ?? '').trim(), sounds: full ? heard(x.show, pr.at) : [], pick: 0, candidates: [{status: 'usable', background: {piece: `scenes/${x.show}`, props: {...pr, brand, dur}}}]};
  });
  // A name written as one word but heard as two (PostOnce: "post once") is not a caption mistake.
  if (full) save(at('words.json'), {words: Object.values(said.shots).flatMap(s => s.words).filter(w => /[a-z][A-Z]/.test(w.text)).map(w => ({...w, spoken: w.text.replace(/[^\p{L}\p{N}]/gu, '').split(/(?<=[a-z])(?=[A-Z])/)}))});
  for (let i = 2; i < v.scenes.length; i++) if ([1, 2].every(k => v.scenes[i - k].show === v.scenes[i].show)) notes.push(`Scenes ${i - 1} to ${i + 1} all show "${v.scenes[i].show}". Change one.`);
  const seen = JSON.stringify(v.scenes.map(({say, ...x}) => x)).toLowerCase();
  if (full && v.brand?.name && !seen.includes(v.brand.name.toLowerCase()) && !(v.brand.logo && seen.includes(v.brand.logo.toLowerCase())) && !v.scenes.some(x => x.logo)) notes.push(`${v.brand.name}'s name and logo are never shown. Add them to a scene, for example "words" with "logo".`);
  if (full) notes.push(`It is ${shots.reduce((a, _, i) => a + (said.shots[`s${i + 1}`]?.duration ?? 0), 0).toFixed(1)} s long.`);
  save(at('storyboard.json'), {title: v.title ?? name, language: v.language ?? 'en-US', theme: look, captions: look, captionPlacement: {x: 135, y: 1190, width: 810, height: 250}, lead: 0, voice: {provider: v.voice === 'free' || !existsSync(at('voice/voice.wav')) && !v.voice ? 'kokoro' : 'recorded'}, shots});
}
function talk() {
  if (!existsSync(at('edit/words.json'))) stop(`Cut the clip first: video cut ${name} <clip>`);
  const words = json(at('words.json')).words, edl = json(at('edit/edl.json')), faces = json(at('faces.json')), end = faces.duration, mid = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null, tall = (mid(faces.track.map(f => f[4])) ?? .2) * 1920, centre = (mid(faces.track.map(f => f[2] + f[4] / 2)) ?? .5) * 1920,
    // Under a picture the speaker stays where they already are, unless their head or chin would be cut or covered.
    seat = +((Math.max(830 + tall * .72 + 40, Math.min(1400 - tall / 2, centre)) - 830) / 1090).toFixed(3),
    // A new caption starts after a comma, and where a new sentence begins without a full stop.
    breaks = words.map((w, i) => i && (/[,:;]$/.test(words[i - 1].text) || /^[A-Z](?!['’]|$)/.test(w.text) && w.start - words[i - 1].end > .3) ? i : 0).filter(Boolean), layouts = [{at: 0, to: 'full', ramp: 0}], overlays = [], sounds = [], clips = [], size = f => (spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'default=nw=1:nk=1', f], {encoding: 'utf8'}).stdout ?? '').trim().split('\n').map(Number),
    // Above the speaker (a card in the split screen), or over the whole frame.
    above = x => x.show === 'photo' && !x.full && !x.stack && !x.behind, stand = place(faces, mid), spans = []; let from = 0;
  const list = (v.pictures ?? []).map((x, i) => { const where = `Picture ${i + 1}`; if (!shows.includes(x.show)) problems.push(`${where}: no "${x.show}". There is: ${shows.join(', ')}.`); const start = when(x.from ?? 0, words, where, from); from = Math.max(from, start); const stopAt = x.to != null ? when(x.to, words, where + ' "to"', start + .01) : null; return {x, where, start, stopAt}; });
  list.forEach(({x, where, start, stopAt}, i) => {
    if (x.behind && !['photo', 'clip'].includes(x.show)) problems.push(`${where}: "behind" works with photo and clip.`);
    const near2 = list[i + 1], next = near2?.start ?? end, to = Math.min(stopAt ?? start + (x.behind ? 5 : 3.2), next, end), dur = +(to - start).toFixed(3); if (x.behind) spans.push([start, next - to < .12 && near2?.x.behind ? next : to].map(s => Math.ceil(s * 30 - .001))); if (dur < .7) { problems.push(`${where} is only on screen for ${dur} s.`); return; }
    if (dur > (x.behind ? 9 : 6) && !Array.isArray(x.mark?.[0])) notes.push(`${where} stays for ${dur} s. Move inside it with "look", or use two.`);
    if (x.show === 'clip') {
      const f = x.file ? resolve(dir, x.file) : null; if (!f || !existsSync(f)) { problems.push(`${where}: no clip at ${x.file}. "clip" needs "file".`); return; }
      const [w, h, long] = size(f), skip = Number(x.start ?? 0); if (!w || !long) { problems.push(`${where}: ${x.file} is not a video.`); return; } if (skip + dur > long + .05) { problems.push(`${where} needs ${dur} s, but ${x.file} has ${Math.max(0, long - skip).toFixed(1)} s from there.`); return; }
      clips.push({f, stamp: statSync(f).mtimeMs, start, to, skip, tall: h / w > 1.3, ...(x.behind ? {middle: (224 + stand.top) / 2, high: stand.top - 224} : {}), over: next - to < .12 && list[i + 1] && !above(list[i + 1].x) && (list[i + 1].x.full || list[i + 1].x.stack) ? .1 : -.001}); return;
    }
    if (x.show === 'photo' && x.img && !x.img.startsWith('app:') && existsSync(resolve(dir, x.img))) { const [w] = size(resolve(dir, x.img)), need = x.stack ? 500 * x.stack : 600; if ((x.full || x.stack) && w < need) notes.push(`${where} is only ${w} px wide, so it looks soft over the whole frame. Use a larger one, or put it above the speaker.`); }
    if (x.img && list.slice(0, i).some(o => o.x.img === x.img)) notes.push(`${where} shows ${x.img} again. A new picture holds people better.`);
    const near = words.filter(w => w.start >= start - .01 && w.start < to).map(w => ({...w, start: w.start - start})), pr = props(x, near, where, ['show', 'from', 'to']);
    if (x.mark && [pr.at ?? 0].flat().some(a => a > dur - .3)) notes.push(`${where}: a mark comes after the picture is gone (${[pr.at].flat().join(', ')} s, and it stays ${dur} s). "at" counts from when the picture appears.`);
    const meets = next - to < .12 && i + 1 < list.length; if (start < .05) pr.now = true; if (meets) pr.cut = true; overlays.push({piece: `overlays/${x.show}`, start, end: to, ...(x.behind ? {behind: 'person', cutaway: true, region: {x: 0, y: 0, width: 1080, height: 1920}, sound: false} : x.full || x.stack ? {cutaway: true, region: {x: 0, y: 0, width: 1080, height: 1920}, sound: false} : {}), props: {...pr, ...(x.behind ? {floor: cutter() ? stand.top : stand.top - 52} : {}), brand, dur}}); sounds.push(...heard(x.show, 0, start));
    const tall = above(x), prev = list[i - 1], joined = prev && overlays.at(-2) && Math.abs(overlays.at(-2).end - start) < .12 && above(prev.x);
    if (tall) { if (!joined) { const box = {at: start, x: 0, y: 830, width: 1080, height: 1090, radius: 0, ramp: 0, focus: 1, face: [.5, seat], backdrop: v.backdrop ?? 'blur'}; if (start < .05) layouts[0] = {...box, at: 0}; else layouts.push(box); } const n = list[i + 1]; if (!(n && above(n.x) && Math.abs(n.start - to) < .12) && to < end - .1) { layouts.push({at: to, to: 'full', ramp: 0}); } }
  });
  const cuts = (edl.cuts ?? []).map(c => c.at ?? c).filter(t => typeof t === 'number'), marks = [0, ...cuts.filter((t, i) => t - (cuts[i - 1] ?? 0) > 1), end], zooms = []; let last = 0;
  marks.slice(0, -1).forEach((t, i) => { if (i % 2) zooms.push({start: t, end: marks[i + 1], scale: 1.12, rampIn: 0, rampOut: 0}); }); void last;
  // The last words get a slow move closer, so the video ends on purpose.
  if (list[0] && list[0].start < .1 && above(list[0].x) && !list[0].x.title) notes.push('The first frame has no headline. Add "title" to picture 1: the promise in up to 6 words, such as "1 call → $5,000".');
  const busy = [...overlays, ...clips.map(c => ({start: c.start, end: c.to}))].sort((a, b) => a.start - b.start), calm = Math.max(busy.at(-1)?.end ?? 0, end - 4), trim = (a, b) => { for (const z of [...zooms]) if (z.start < b && z.end > a) { zooms.splice(zooms.indexOf(z), 1); if (a - z.start > .3) zooms.push({...z, end: a}); if (z.end - b > .3) zooms.push({...z, start: b}); } };
  if (end - calm > 1.2) { trim(calm, end); zooms.push({start: calm, end, scale: 1.14, rampIn: end - calm, rampOut: 0}); }
  clips.forEach(c => trim(c.start, c.to)); spans.forEach(([a, b]) => trim(a / 30, b / 30)); zooms.sort((a, b) => a.start - b.start);
  if (list.filter(o => above(o.x)).length > 3 && !list.some(o => o.x.full || o.x.stack || o.x.show === 'clip')) notes.push('Every picture is above the speaker. Let two or three fill the frame: "full": true, or "stack": 2 for a video call.');
  let gap = 0, b = 0; for (const o of [...busy, {start: end, end}]) { if (o.start - b > 7) gap++; b = o.end; } if (gap) notes.push(`${gap} stretch(es) of over 7 s with no picture. Fine if you want it calm; else add real proof there.`);
  spans.forEach(([, b], i) => { const gap = (spans[i + 1]?.[0] ?? 1e9) - b; if (gap > 0 && gap < 45) notes.push(`At ${(b / 30).toFixed(1)} s the speaker is back in the room for only ${(gap / 30).toFixed(1)} s, which looks like a mistake. Let the picture before it run on, or leave at least 1.5 s.`); });
  const masks = spans.length && !problems.length ? cutOut(spans) : null;
  save(at('storyboard.json'), {...(spans.length ? {stand: {footage: 'footage.mp4', masks, spans, scale: stand.scale, dx: stand.dx, dy: stand.dy, chin: stand.chin, window: stand.window}} : {}), title: v.title ?? name, language: v.language ?? 'en-US', theme: look, captions: look, clipsAt: clips.map(c => +((c.start + c.to) / 2).toFixed(2)), footage: {file: withClips(clips), duration: end}, zooms, effects: [], transitions: [], layouts, overlays, sounds, captionPlacement: 'fixed', captionTrack: [], captionBreaks: breaks});
}
/** Where the speaker stands in front of a picture: the chin just above the caption. Full size, so an arm that leaves the picture leaves the frame too; only a very close face is made smaller. */
function place(faces, mid) {
  const all = faces.track.filter(f => f[3] > 0), face = k => mid(all.map(f => f[k])), fx = (face(1) ?? .35), fy = (face(2) ?? .4), fw = face(3) ?? .3, fh = face(4) ?? .2, H = fh * 1920, chin = (fy + fh) * 1920, CHIN = 1330;
  const scale = H > 560 ? +Math.max(.75, 560 / H).toFixed(3) : 1, dy = Math.round(Math.max(1920 - 1920 * scale, CHIN - chin * scale)), dx = scale === 1 ? 0 : Math.round(540 - (fx + fw / 2) * 1080 * scale), top = Math.round(chin * scale + dy - H * scale * 1.42);
  return {scale, dx, dy, chin: +(fy + fh).toFixed(3), top: Math.max(620, top), window: {x: 130, y: Math.max(620, top) - 30, width: 820, height: 1560 - Math.max(620, top) + 30, radius: 56}};
}
const cutter = () => process.platform === 'darwin' && !process.env.POSTONCE_NO_CUTOUT;
/** The speaker's outline for the frames where something is behind them (kept in edit/person). Without a Mac: null, and they get a rounded window. */
function cutOut(spans) {
  if (!cutter()) { notes.push('The speaker is in a rounded window: cutting them out needs a Mac.'); return null; }
  const masks = at('edit/person'), mark = join(masks, 'of.txt'), of = String(statSync(at('footage.mp4')).mtimeMs); if (existsSync(masks) && (!existsSync(mark) || readFileSync(mark, 'utf8') !== of)) rmSync(masks, {recursive: true}); mkdirSync(masks, {recursive: true}); writeFileSync(mark, of);
  const file = n => String(n).padStart(5, '0') + '.jpg', gaps = []; for (const [a, b] of spans) for (let i = a + 1; i <= b; i++) if (!existsSync(join(masks, file(i)))) { if (gaps.at(-1)?.[1] === i - 1) gaps.at(-1)[1] = i; else gaps.push([i, i]); }
  if (!gaps.length) return 'edit/person'; console.log(`Cutting the speaker out, ${(gaps.reduce((n, [a, b]) => n + b - a + 1, 0) / 30).toFixed(0)} s of video. About 3 seconds for each.`);
  const tmp = at('edit/person-frames');
  try { for (const [a, b] of gaps) {
    rmSync(tmp, {recursive: true, force: true}); mkdirSync(tmp, {recursive: true});
    const f = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', at('footage.mp4'), '-vf', `select='between(n,${a - 1},${b - 1})'`, '-fps_mode', 'passthrough', '-start_number', String(a), '-q:v', '2', join(tmp, '%05d.jpg')], {encoding: 'utf8'}), got = readdirSync(tmp).length;
    if (f.status || !got) throw Error(f.stderr); const r = spawnSync('osascript', ['-l', 'JavaScript', join(root, 'pipeline/person.js'), tmp, masks, String(a), String(a + got - 1)], {encoding: 'utf8'}); if (r.status) throw Error(r.stderr);
  } } catch (e) { notes.push(`The speaker could not be cut out, so they are in a rounded window. (${String(e.message).trim().slice(-200)})`); return null; } finally { rmSync(tmp, {recursive: true, force: true}); }
  return 'edit/person';
}
/** The user's own clips over the whole frame, under the same voice: a copy of the footage with them laid in. */
function withClips(clips) {
  if (!clips.length) return 'footage.mp4';
  const out = 'footage-clips.mp4', key = JSON.stringify([statSync(at('footage.mp4')).mtimeMs, clips]), mark = at('edit/clips.txt'); if (existsSync(at(out)) && existsSync(mark) && readFileSync(mark, 'utf8') === key) return out;
  if (problems.length) return 'footage.mp4';
  const fit = 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', chain = clips.map((c, i) => { const head = `[${i + 1}:v]fps=30,setpts=PTS-STARTPTS+${c.start}/TB`; return (c.tall ? `${head},${fit},setsar=1[c${i}]` : `${head},split[a${i}][b${i}];[a${i}]${fit},boxblur=40:2,eq=brightness=-.25,setsar=1[d${i}];[b${i}]scale=1080:${c.middle ? Math.round(c.high) : 1080}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[e${i}];[d${i}][e${i}]overlay=(W-w)/2:${Math.round(c.middle ?? 780)}-h/2[c${i}]`) + `;[${i ? 'v' + i : '0:v'}][c${i}]overlay=eof_action=pass:enable='between(t,${(c.start - .001).toFixed(3)},${(c.to + c.over).toFixed(3)})'[v${i + 1}]`; });
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', at('footage.mp4'), ...clips.flatMap(c => ['-ss', String(c.skip), '-t', String(+(c.to - c.start + .2).toFixed(3)), '-i', c.f]), '-filter_complex', chain.join(';'), '-map', `[v${clips.length}]`, '-map', '0:a', '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', at(out)], {encoding: 'utf8'});
  if (r.status) stop('Could not lay in the clips: ' + (r.stderr ?? '').slice(-600)); writeFileSync(mark, key); return out;
}
/** Names a transcriber gets wrong: "fix": {"post ones": "PostOnce"} changes the words, never the sound. */
function fixNames() {
  const f = json(at('edit/words.json')); let W = f.words.reduce((a, w) => { if (/^[,.]\d/.test(w.text) && a.length && /\d$/.test(a.at(-1).text)) a[a.length - 1] = {...a.at(-1), text: a.at(-1).text + w.text, end: w.end, spoken: [a.at(-1).text, w.text]}; else a.push(w); return a; }, []);
  for (const [bad, good] of Object.entries(v.fix ?? {})) { const want = bad.split(/\s+/).map(plain); let hit = 0; for (let i = 0; i + want.length <= W.length; i++) if (want.every((w, k) => plain(W[i + k].text) === w)) { hit++; const tail = /[.,!?…]+$/.exec(W[i + want.length - 1].text)?.[0] ?? '', g = good.split(/\s+/), a = W[i].start, e = W[i + want.length - 1].end, same = g.length === want.length; W = [...W.slice(0, i), ...g.map((text, k) => ({spoken: W.slice(i, i + want.length).map(w => w.text), text: text + (k === g.length - 1 ? tail : ''), start: same ? W[i + k].start : +(a + (e - a) * k / g.length).toFixed(3), end: same ? W[i + k].end : +(a + (e - a) * (k + 1) / g.length).toFixed(3)})), ...W.slice(i + want.length)]; } if (!hit && !(existsSync(at('edit/raw-words.json')) && json(at('edit/raw-words.json')).words.some((_, i, W) => want.every((w, k) => plain(W[i + k]?.text ?? '') === w)))) notes.push(`fix: "${bad}" was not heard.`); }
  save(at('words.json'), {...f, words: W});
}
/** The whole video as one picture: out/look.jpg, left to right. */
function sheet(files) {
  const cols = Math.min(6, files.length), W = 378, H = 672, n = files.length;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-filter_complex', files.map((_, i) => `[${i}]scale=${W}:${H},setsar=1[v${i}]`).join(';') + ';' + files.map((_, i) => `[v${i}]`).join('') + (n > 1 ? `xstack=inputs=${n}:fill=gray:layout=${files.map((_, i) => `${(i % cols) * W}_${Math.floor(i / cols) * H}`).join('|')}` : 'null'), '-frames:v', '1', at('out/look.jpg')], {stdio: 'inherit'});
  if (r.status !== 0) stop('Could not write the picture of the video.');
}
const report = () => { if (problems.length) stop('Fix these first:\n' + problems.map(p => '  - ' + p).join('\n')); notes.forEach(n => console.log('Look at this: ' + n)); };

if (cmd === 'cut') {
  const clip = rest[0] ? resolve(rest[0]) : v.clip && resolve(dir, v.clip); if (!clip || !existsSync(clip)) stop('Which clip? video cut <name> <clip>');
  const raw = at('edit/raw-words.json'), id = at('edit/clip.txt'), now = `${clip} ${statSync(clip).mtimeMs}`;
  mkdirSync(at('edit'), {recursive: true}); if (existsSync(raw) && (!existsSync(id) || readFileSync(id, 'utf8') !== now)) rmSync(raw);   // another clip: its words must be written down again
  writeFileSync(id, now);
  // "drop" and "keep" are the words as said in the clip. "the words#2" is the second time they are said.
  const spots = list => { const W = json(raw).words; return [].concat(list ?? []).filter(Boolean).map(x => { const [, text, nth] = /^(.*?)(?:#(\d+))?$/s.exec(x), want = text.split(/\s+/).map(plain).filter(Boolean); let k = Number(nth ?? 1);
    for (let i = 0; i + want.length <= W.length; i++) if (want.length && want.every((w, j) => plain(W[i + j].text) === w) && !--k) return `${i}-${i + want.length - 1}`; problems.push(`"${x}" is not said in the clip.`); return null; }).filter(Boolean).join(','); };
  if (!existsSync(raw) && (v.drop?.length || v.keep?.length)) run('cut.mjs', [name, clip], true);
  const drop = v.drop?.length ? spots(v.drop) : '', keep = v.keep?.length ? spots(v.keep) : ''; report();
  console.log('Listening and cutting. A few minutes the first time, longer when the computer is busy. Nothing is printed until it is done.'); run('cut.mjs', [name, clip, ...(drop ? ['--drop', drop] : []), ...(keep ? ['--keep', keep] : [])], true);
  run('footage.mjs', [name, at('edit/clean.mp4'), at('edit/words.json'), '--theme', 'proof'], true); fixNames();
  console.log('\nWhat is said now:'); const W = json(at('words.json')).words; let line = ''; for (const w of W) { line += (line ? ' ' : w.start.toFixed(1) + 's  ') + w.text; if (/[.!?]$/.test(w.text)) { console.log(line); line = ''; } } if (line) console.log(line);
  const gone = (json(at('edit/edl.json')).removed ?? []).filter(g => !/editor/.test(g.reason)), scan = json(at('edit/edl.json')).scan ?? {}; for (const x of scan.pauses ?? []) notes.push(`Quiet for ${x.seconds.toFixed(1)} s at ${x.from.toFixed(1)} s, after "${x.afterText}".`); for (const x of scan.sounds ?? []) notes.push(`A sound that is no word at ${x.from.toFixed(1)} s (a breath or a click?).`); if (gone.length) console.log('\nCut out by itself (to bring one back, put its words in "keep"):\n' + gone.map(g => `${g.from.toFixed(1)}s  "${g.text}" (${g.reason})`).join('\n')); else console.log('\nNo mistakes or repeats were cut, only pauses.');
  report();
} else if (cmd === 'voice') {
  script(false); report(); const rec = rest[0] ?? (v.voice && v.voice !== 'free' ? resolve(dir, v.voice) : null);
  if (rec) run('voice.mjs', [name, '--from', resolve(rec)]); else run('voice.mjs', [name]);
  const said = json(at('voice/voice.json')); v.scenes.forEach((x, i) => { const s = said.shots[`s${i + 1}`]; if (s) console.log(`${i + 1}. ${s.duration.toFixed(1)}s  ${s.words.map(w => `${w.text}@${w.start.toFixed(1)}`).join(' ')}`); });
} else {
  if (talking) { fixNames(); talk(); } else script(true);
  report(); run('check.mjs', [name], true);
  if (cmd === 'make') { console.log('Making the video. This takes one to five minutes.'); const r = spawnSync(process.execPath, [join(root, 'pipeline/make.mjs'), name, ...rest], {cwd: root, encoding: 'utf8', maxBuffer: 1 << 28}), said = (r.stdout ?? '') + (r.stderr ?? ''), told = said.split(/[\r\n]+/).filter(l => /^\s*(PASS|FAIL|WARN|fix:|Sheet)/.test(l)); console.log((told.length ? told : said.split(/[\r\n]+/).slice(-30)).join('\n')); if (existsSync(at('out/cut.mp4'))) console.log(`\nThe video: ${at('out/cut.mp4')}`); if (r.status) stop('It is made, but fix each FAIL above and make it again.'); }
  else {
    const sb = json(at('storyboard.json'));
    if (talking) { const t = [0.05, ...(sb.clipsAt ?? []), ...sb.overlays.flatMap(o => o.behind && o.props.mark ? [o.props.at ?? .5].flat().map(a => +Math.min(o.start + a + .7, o.end - .1).toFixed(2)) : [+(o.start + Math.min((o.end - o.start) * .75, 1.6)).toFixed(2)]), sb.footage.duration - .2]; run('frames.mjs', [name, ...t.map(String), '--scale', '0.35', '--no-check'], true); sheet(readdirSync(at('out/frames')).filter(x => /\.(png|jpg)$/.test(x) && x !== 'sheet.jpg').map(x => at('out/frames/' + x)).sort((a, b) => parseFloat(/[\d.]+/.exec(a.split('/').at(-1))[0]) - parseFloat(/[\d.]+/.exec(b.split('/').at(-1))[0]))); console.log(at('out/look.jpg')); }
    else {
      const said = run('stills.mjs', [name], true), f = readdirSync(at('out/review')).filter(x => /^\d.*\.jpg$/.test(x)).sort(); [...new Set(said.split('\n').filter(l => /FAIL|WARN/.test(l)))].forEach(l => console.log(l.trim()));
      sheet(f.map(x => at('out/review/' + x)));
      console.log(at('out/look.jpg'));
    }
  }
}
