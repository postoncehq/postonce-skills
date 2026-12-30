// Scenes filled in one at a time: the video editor opens on the plain cut and Claude puts the graphics on scene by scene,
// while the user watches, plays it and changes things. So a scene is saved on its own: what it gets replaces only what was
// in that scene, and everything else in the storyboard stays exactly as it is now, whoever changed it last.
// Plain ES module with no dependencies, so the template, the API, the worker and the live player (browser) agree on it.
// Footage storyboards only: a scene is a section with a "start" and an "end".

const EPS = .004, FULL = {at: 0, to: 'full', ramp: 0};
const r3 = x => Math.round(x * 1000) / 1000;
const near = (a, b) => Math.abs(a - b) < EPS;
/** Where each kind of entry says when it begins. */
const BEGINS = {overlays: o => o.start, zooms: z => z.start, effects: e => e.at, transitions: t => t.at, sounds: s => s.at};

/** Captions step aside while the picture changes between full and half; a little longer as a card leaves, when the
 *  speaker's framing changes under them and there is no clear spot left. One entry of "captionTrack" for one layout change. */
export const captionStep = (layout, duration) => ({start: r3(Math.max(0, layout.at - (layout.to === 'full' ? .3 : .12))), end: r3(Math.min(duration, layout.at + .3)), hide: true});

/** The stretches these section ids cover, in order, or null when the storyboard has no such section. */
export function windowsOf(storyboard, ids) {
  const found = ids.map(id => (Array.isArray(storyboard?.sections) ? storyboard.sections : []).find(s => s.id === id));
  return found.every(s => typeof s?.start === 'number' && s.end > s.start) ? found.map(({id, start, end}) => ({id, start, end})).sort((a, b) => a.start - b.start) : null;
}

/** What a layout looks like, without when or how it arrives. */
const shape = ({at: _at, ramp: _ramp, sound: _sound, ...look}) => canonical(look);
const inOrder = list => [...(list ?? [])].sort((a, b) => a.at - b.at);
const stateAt = (layouts, t) => inOrder(layouts).filter(l => l.at <= t + EPS).at(-1) ?? FULL;

/** The layouts with one stretch taken from `built`. A layout lasts until the next one, so the stretch is closed at both ends:
 *  it begins the way `built` has it there, and what follows it looks as it did before. */
function fillLayouts(current, built, {start, end}, duration) {
  const before = current.filter(l => l.at < start - EPS), after = current.filter(l => l.at >= end - EPS), inner = inOrder(built).filter(l => l.at >= start - EPS && l.at < end - EPS);
  const was = before.at(-1) ?? FULL, enters = stateAt(built, start);
  if (!inner.some(l => near(l.at, start)) && shape(enters) !== shape(was)) inner.unshift({...enters, at: start, ramp: 0});
  const last = inner.at(-1) ?? was, follows = stateAt(current, end);
  if (after[0] && near(after[0].at, end)) { if (shape(after[0]) === shape(last)) after.shift(); }
  else if (end < duration - .05 && shape(follows) !== shape(last)) after.unshift({...follows, at: end, ramp: 0});
  return [...before, ...inner, ...after];
}

/** A list with the entries that begin in a stretch replaced. The others keep their order: it decides what lies on top. */
function fillList(current, built, begins, {start, end}) {
  const mine = x => begins(x) >= start - EPS && begins(x) < end - EPS;
  const kept = current.filter(x => !mine(x)), at = kept.findIndex(x => begins(x) >= end - EPS), fresh = built.filter(mine);
  return at < 0 ? [...kept, ...fresh] : [...kept.slice(0, at), ...fresh, ...kept.slice(at)];
}

/**
 * `current` with the named scenes (section ids) as `built` has them: their graphics, zooms, effects, transitions, sounds,
 * layouts and the captions that step aside for them. Null when a scene is not in both, or not at the same time in both.
 * @param look  take the theme, the caption style and the colours from `built` too
 */
export function fillScenes(current, built, ids, {look = false} = {}) {
  const windows = windowsOf(current, ids), theirs = windowsOf(built, ids), duration = current.footage?.duration ?? 0;
  if (!windows || !theirs || windows.some((w, i) => Math.abs(w.start - theirs[i].start) > .02 || Math.abs(w.end - theirs[i].end) > .02)) return null;
  const next = structuredClone(current), fresh = structuredClone(built);
  for (const w of windows) {
    for (const [list, begins] of Object.entries(BEGINS)) if (next[list] || fresh[list]?.some(x => begins(x) >= w.start - EPS && begins(x) < w.end - EPS)) next[list] = fillList(next[list] ?? [], fresh[list] ?? [], begins, w);
    next.layouts = fillLayouts(inOrder(next.layouts), fresh.layouts ?? [], w, duration);
  }
  // The captions step aside for a layout change: for the changes that went, no more; for the new ones, now. A change that
  // was there before keeps whatever its captions do, also when the user brought them back.
  const inside = l => windows.some(w => l.at >= w.start - EPS && l.at < w.end - EPS);
  const moved = (list, other) => (list ?? []).filter(l => l.at > EPS && (inside(l) || !(other ?? []).some(o => near(o.at, l.at) && shape(o) === shape(l)))).map(l => captionStep(l, duration));
  const gone = moved(current.layouts, next.layouts), same = (a, b) => a.hide && near(a.start, b.start) && near(a.end, b.end);
  next.captionTrack = (next.captionTrack ?? []).filter(c => !gone.some(g => same(c, g)));
  for (const step of moved(next.layouts, current.layouts)) { const at = next.captionTrack.findIndex(c => c.start > step.start); next.captionTrack.splice(at < 0 ? next.captionTrack.length : at, 0, step); }
  if (look) for (const key of ['theme', 'captions', 'style']) if (fresh[key] === undefined) delete next[key]; else next[key] = fresh[key];
  if (fresh.template) next.template = fresh.template;
  return next;
}

// ---------- the live picture and the drawn one ----------
// The live player draws graphics, captions, zooms and layouts in the browser. Effects, transitions, a colour grade and
// graphics behind the person are only in a drawn video: a scene that has any is drawn on its own after it is filled in
// (out/sections/<id>.mp4), and the player shows that clip in its place, as long as the scene still is what was drawn.

const crosses = (a, b, start, end) => a < end - .02 && b > start + .02;
const effectEnd = e => e.at + (e.seconds ?? .3);
/** Half the transition that brings a scene in: it belongs to that scene, so the scene is shown from where it begins. */
const leadOf = (storyboard, at) => Math.max(0, ...(storyboard.transitions ?? []).filter(t => near(t.at, at)).map(t => (t.seconds ?? .4) / 2));

/** From when to when a scene's own clip is shown: from the start of the transition into it to the start of the one into the next. */
export const shownFor = (storyboard, {start, end}) => ({from: Math.max(0, start - leadOf(storyboard, start)), to: end - leadOf(storyboard, end)});

/** Whether the live picture of a stretch leaves out something the made video shows. */
export function liveMisses(storyboard, {start, end}) {
  const style = storyboard.style && typeof storyboard.style === 'object' ? storyboard.style : {};
  return Boolean(storyboard.footage?.look || style.grade
    || (storyboard.effects ?? []).some(e => crosses(e.at, effectEnd(e), start, end))
    || (storyboard.transitions ?? []).some(t => t.at >= start - EPS && t.at < end - EPS)
    || (storyboard.overlays ?? []).some(o => o.behind === 'person' && crosses(o.start, o.end, start, end)));
}

/** JSON with its keys in order: the database gives an object back with its keys in another order than it was written in. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(v => canonical(v ?? null)).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).filter(k => value[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

/** A short name for what is on screen in a stretch: the same for as long as nothing in that stretch changed. */
export function sceneKey(storyboard, {start, end}) {
  const over = (list, a, b) => (storyboard[list] ?? []).filter(x => crosses(a(x), b(x), start, end));
  const text = canonical([
    ['theme', 'captions', 'style', 'footage', 'format', 'captionPlacement', 'captionBreaks'].map(k => storyboard[k] ?? null), r3(start), r3(end),
    over('overlays', o => o.start, o => o.end), over('zooms', z => z.start, z => z.end), over('effects', e => e.at, effectEnd),
    (storyboard.transitions ?? []).filter(t => t.at >= start - EPS && t.at < end - EPS),
    [stateAt(storyboard.layouts, start), ...inOrder(storyboard.layouts).filter(l => l.at > start + EPS && l.at < end - EPS)].map(({sound: _sound, ...l}) => l),
    // What the captions do in the last moment before the next scene is decided by that scene, not by this one.
    (storyboard.captionTrack ?? []).filter(c => crosses(c.start, c.end, start, end) && c.start < end - .35),
  ]);
  let a = 0xdeadbeef, b = 0x41c6ce57;      // cyrb53: not for secrets, only to tell two pictures apart
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * The scenes whose drawn clip is not there or is of an earlier version (`keyOf(id)`: what the kept clip was drawn from), those
 * in `first` first. Every scene counts: one with no graphics of its own still has a transition into it, and a scene filled in
 * beside it changes what that looks like.
 */
export function toDraw(storyboard, first, keyOf) {
  const ids = [...new Set([...first, ...(storyboard.sections ?? []).map(s => s.id)])];
  return ids.filter(id => { const w = windowsOf(storyboard, [id])?.[0]; return Boolean(w) && liveMisses(storyboard, w) && keyOf(id) !== sceneKey(storyboard, w); });
}
