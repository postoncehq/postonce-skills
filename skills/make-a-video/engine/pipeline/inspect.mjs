// Preview pass for the quality check: steps through the draft without making the video and records what would be
// on screen (face, captions, their words, size and colours, text in graphics) 10 times a second.
// Writes projects/<project>/out/layout-preview.json; `npm run qa <project> --preview` checks it.
// `npm run stills` and `npm run frames` run it at the end, so placement and caption problems show up before the make.
// `npm run qa` runs it at the video's own frame rate into out/layout.json whenever out/cut.mp4 is newer than that log.
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {root, readStoryboard, readVoice, readProjectJson} from './check.mjs';
import {buildTimeline, buildFootageTimeline} from './timeline.js';
import {existsSync, readFileSync} from 'node:fs';
import {openDraft} from './browser.mjs';
import {mapOccupancy} from './combine.mjs';
import {cacheDir, footageFrameKeys, fileStamp, sha} from './cache.mjs';
import {browserBinary} from './tools.mjs';

const WORKERS = Math.max(1, Math.min(8, Number(process.env.CONTENTSKILLS_JOBS) || 4));      // pages measuring at once
const readKept = file => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };
/** One key per sampled frame: what the draft draws then (the make's frame key), the frame number, the track and the measuring code. */
async function recordKeys(project, storyboard, faces, rate, duration) {
  const words = readProjectJson(project, 'words.json')?.words ?? [], timeline = buildFootageTimeline(storyboard, words, faces);
  const frames = Math.ceil(duration * rate - 1e-9), edl = storyboard.overlays?.some(o => o.props?.use === 'project') ? readProjectJson(project, 'edit/edl.json') : null;
  const scaled = {...timeline, format: {...timeline.format, fps: rate}};
  const {keys} = await footageFrameKeys(project, storyboard, scaled, {scale: 1, frames, words: timeline.words, edl, browser: browserBinary()});
  const track = sha([storyboard.zooms ?? [], storyboard.layouts ?? [], storyboard.captionTrack ?? [], timeline.track, fileStamp(join(root, 'library/_shared/inspect.js')), fileStamp(join(root, 'library/_shared/placement.js'))]);
  return keys.map((key, i) => sha([key, i, rate, track]));
}

/** `rate`: samples per second; `file`: what to write in out/ (layout-preview.json, or layout.json for the finished video at its own frame rate). */
export async function inspect(project, {rate = 10, file: name = 'layout-preview.json'} = {}) {
  const storyboard = readStoryboard(project), dir = join(root, 'projects', project), outDir = join(dir, 'out');
  const faces = existsSync(join(dir, 'faces.json')) ? JSON.parse(readFileSync(join(dir, 'faces.json'), 'utf8')) : null;
  const timeline = storyboard.footage ? buildFootageTimeline(storyboard, [], faces) : buildTimeline(storyboard, 'all', readVoice(project));
  const {width, height} = timeline.format;
  mkdirSync(outDir, {recursive: true});
  // every moment of the map here, captions or not: the check also looks for graphics over the face
  if (storyboard.footage) await mapOccupancy(project, storyboard, timeline, outDir, {edl: storyboard.overlays?.some(o => o.props?.use === 'project') ? readProjectJson(project, 'edit/edl.json') : null});
  // Only the moments whose picture changed are measured again: each record is kept in the project's cache under its frame's
  // graphics key (the same key the make uses, pipeline/cache.mjs) plus the frame number, the face, zoom and layout track and
  // the measuring code. A note on one scene re-measures that scene, not the video, and with nothing changed no browser opens.
  const reuse = storyboard.footage ? await recordKeys(project, storyboard, faces, rate, timeline.duration) : null;
  const keptFile = join(cacheDir(project), name), kept = reuse ? readKept(keptFile) : {};
  const total = Math.ceil(timeline.duration * rate - 1e-9), frames = new Array(total), withTexts = i => i % Math.max(1, Math.round(rate / 2)) === 0;
  const keys = frames.fill(null).map((_, i) => reuse?.[i] ? sha([reuse[i], withTexts(i)]) : null);
  const pageKey = reuse && sha(['page', storyboard.captions ?? null, readProjectJson(project, 'words.json')]);      // the words the captions are built from, as the page says them
  const todo = keys.flatMap((key, i) => { if (key && kept[key]) { frames[i] = kept[key]; return []; } return [i]; });
  let page = pageKey ? kept[pageKey] : null;
  if (todo.length || !page) {
    const workers = Math.max(1, Math.min(WORKERS, Math.ceil(todo.length / 60))), share = Math.ceil(todo.length / workers);
    await Promise.all(Array.from({length: workers}, async (_, w) => {
      const mine = todo.slice(w * share, (w + 1) * share); if (!mine.length && w) return;
      const draft = await openDraft(project, {width, height, scale: .25, transparent: Boolean(storyboard.footage)});
      try {
        for (const i of mine) {
          await draft.evaluate(`window.draft.seek(${i / rate})`);
          frames[i] = await draft.evaluate(`window.draft.layout(${withTexts(i)})`);
        }
        if (!w) page = {captions: await draft.evaluate('window.draft.captions'), words: await draft.evaluate('window.draft.words()')};
      } finally { await draft.close(); }
    }));
  }
  if (reuse) {
    mkdirSync(cacheDir(project), {recursive: true});
    writeFileSync(keptFile, JSON.stringify(Object.fromEntries([[pageKey, page], ...keys.flatMap((key, i) => key ? [[key, frames[i]]] : [])])));
    console.log(`Quality check: measured ${todo.length} of ${total} frames (the rest had not changed).`);
  }
  const occupancy = join(outDir, 'occupancy.json'), file = join(outDir, name);
  writeFileSync(file, JSON.stringify({W: width, H: height, fps: rate, kind: storyboard.footage ? 'footage' : 'shots', preview: name !== 'layout.json', captions: page.captions,
    words: page.words, frames, ...(storyboard.footage && existsSync(occupancy) ? {occupancy: JSON.parse(readFileSync(occupancy, 'utf8'))} : {})}));
  return file;
}
