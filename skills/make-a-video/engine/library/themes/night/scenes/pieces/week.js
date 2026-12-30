import {night, arrive, CARD, UI, HEAD, DIM, pictures, h, set, list, esc, times, span, back} from '../../kit.js';
// A week filling up. days: ["Mon", ...] (up to 7), posts: [{day: 0, time: "9:00", img}, ...] (up to 14) land in order from "at".
export const meta = {duration: 4};
export const defaults = {days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], posts: [], title: '', dur: 3};
export async function mount(el, p) {
  p = {...defaults, ...p}; const D = list(p.days).slice(0, 7), Q = list(p.posts).slice(0, 14); await pictures(Q.map(x => x.img)); const {world, color, move} = night(el, p), t0 = p.title ? 390 : 260, rh = (1140 - t0) / D.length, at = times(p.at, Q.length, p.dur, .1, .7), c = h(world, {left: 80, top: t0, width: 920, height: rh * D.length, ...CARD, overflow: 'hidden'}), used = {};
  if (p.title) h(world, {left: 120, right: 120, top: 268, textAlign: 'center', font: `800 80px ${HEAD}`, color: '#fff'}, esc(p.title));
  D.forEach((d, i) => { h(c, {left: 40, top: i * rh, height: rh, lineHeight: rh + 'px', font: `650 44px/${rh}px ${UI}`, color: '#e8e9ef'}, esc(d)); if (i) h(c, {left: 0, right: 0, top: i * rh, height: 2, background: 'rgba(255,255,255,.09)'}); });
  const P = Q.map(x => { const i = used[x.day] = (used[x.day] ?? -1) + 1, z = Math.min(86, rh - 24); return h(c, {left: 200 + i * 350, top: x.day * rh + (rh - z) / 2, width: 330, height: z, borderRadius: 24, background: color, color: '#fff', display: 'flex', alignItems: 'center', gap: 18, padding: '0 14px', font: `650 42px ${UI}`}, (x.img ? `<span style="width:${z - 24}px;height:${z - 24}px;border-radius:14px;background:#fff;display:flex;align-items:center;justify-content:center"><img src="${x.img}" style="width:72%;height:72%;object-fit:contain"></span>` : '') + esc(x.time)); });
  return {seek(t) { move(t, p.dur); P.forEach((n, i) => { const q = span(t, at[i], .3); set(n, {opacity: q > 0 ? 1 : 0, transform: `scale(${(.6 + .4 * back(q)).toFixed(3)})`}); }); }};
}
