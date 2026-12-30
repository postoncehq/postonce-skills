import {night, CARD, UI, DIM, pictures, h, set, list, span, back, esc, logo, clamp, times} from '../../kit.js';
// The user's posts being read, then the best ones stand out. posts: up to 9 of {img, views}, "best": [numbers of the winners, first is 0]. at: [reading starts, winners show]. account: {img, label}.
// Views are the user's real ones, or set "example": true.
export const meta = {duration: 4};
export const defaults = {posts: [], best: [0], account: {label: 'your posts'}, dur: 3};
export async function mount(el, p) {
  p = {...defaults, ...p}; const Q = list(p.posts).slice(0, 9); await pictures(Q.map(x => x.img), p.account.img); const {world, color, move} = night(el, p), [a, b] = times(p.at, 2, p.dur, .1, .7), rows = Math.ceil(Q.length / 3), z = 288, H = Math.min(286, 740 / rows), top = 265;
  if (p.account.img) logo(world, 132, top + 42, 84, p.account.img); h(world, {left: p.account.img ? 196 : 92, top: top + 14, font: `700 46px ${UI}`, color: '#fff'}, esc(p.account.label));
  const n = h(world, {right: 90, top: top + 16, font: `650 42px ${UI}`, color: DIM});
  const T = Q.map((x, i) => { const c = h(world, {left: 90 + (i % 3) * (z + 18), top: top + 110 + Math.floor(i / 3) * (H + 16), width: z, height: H, borderRadius: 26, overflow: 'hidden', background: `url("${x.img}") center/cover #222`}); h(c, {left: 0, right: 0, bottom: 0, height: 110, background: 'linear-gradient(transparent,rgba(0,0,0,.8))'}); h(c, {left: 18, bottom: 12, font: `800 46px ${UI}`, color: '#fff'}, esc(x.views ?? '')); const o = h(c, {inset: 0, borderRadius: 26, boxShadow: `inset 0 0 0 9px ${color}`, opacity: 0}); return {c, o}; });
  const best = new Set(list(p.best));
  return {seek(t) { move(t, p.dur); const step = Math.max(.05, (b - a - .15) / Q.length); let read = 0; T.forEach(({c, o}, i) => { const q = span(t, a + i * step, .16), w = span(t, b, .25), win = best.has(i); if (t >= a + i * step) read++; set(c, {opacity: (.28 + .72 * q) * (win ? 1 : 1 - .72 * w), transform: `scale(${(win ? 1 + .07 * back(w) : 1 - .03 * w).toFixed(3)})`, zIndex: win ? 3 : 1}); set(o, {opacity: win ? w : 0}); }); n.textContent = `${read} of ${Q.length} read`; }};
}
