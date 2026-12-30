import {page, pictures, thing, arrow, times, list, write, ease, span, group, CX} from '../../kit.js';
// One thing goes to many ("way": "out"), or many come into one ("in"). 1 to 9 targets. "what": {img} is the thing being sent (the user's own video or picture): it goes into the middle first.
export const meta = {duration: 4};
export const defaults = {from: {label: 'video'}, to: [{label: 'one'}, {label: 'two'}, {label: 'three'}], way: 'out', dur: 3};
export async function mount(el, p) {
  p = {...defaults, ...p}; const to = list(p.to).slice(0, 9), n = to.length, sizes = await pictures(p.what?.img, p.from.img, to.map(x => x.img)), {g, color, alive} = page(el, p), at = times(p.at, n, p.dur, .35);
  const rows = n > 6 ? 3 : n > 3 ? 2 : 1, z = rows === 3 ? 150 : rows === 2 ? 185 : 230, y0 = rows === 3 ? 640 : rows === 2 ? 740 : 880, gap = rows === 3 ? 205 : 270, per = Math.ceil(n / rows), src = [CX, 390];
  const spots = to.map((_, i) => { const r = Math.floor(i / per), c = i % per, k = Math.min(per, n - r * per); return [CX + (c - (k - 1) / 2) * (z + (k > 2 ? 110 : 190)), y0 + r * gap]; });
  const lines = spots.map(([x, y], i) => { const a = [src[0] + (x - src[0]) * .3, src[1] + 150], b = [x + (x < CX - 5 ? 18 : x > CX + 5 ? -18 : 0), y - z / 2 - 22]; if (Math.floor(i / per)) return null; return p.way === 'in' ? arrow(g, b, a, {c: color, w: 11, bend: (x - CX) / 3200}) : arrow(g, a, b, {c: color, w: 11, bend: (CX - x) / 3200}); });
  const one = thing(g, ...src, 270, p.from, sizes, {c: color, label: false}), name = (p.from.img || p.from.draw) && p.from.label ? group(g, src[0] + 165, src[1] - 20) : null, them = to.map((x, i) => thing(g, ...spots[i], z, x, sizes, {label: rows < 3}));
  const it = p.what ? thing(g, 215, src[1], 230, p.what, sizes, {label: false}) : null;
  if (name) write(name, 0, 0, p.from.label, {size: 84, room: 285, anchor: 'start', c: color});
  return {seek(t) { alive(t); const first = p.way === 'in' ? (list(p.fromAt)[0] ?? at.at(-1) + .3) : list(p.fromAt)[0] ?? -1; if (it) { const q = ease(span(t, Math.max(0, at[0] - .32), .3)); it.at(1 - .75 * q, q * (src[0] - 215), 0, -6 + q * 6, q < 1 ? 1 : 0); } name?.show(t, first + .05); one.show(t, first, Math.sin(t * 2) * 1.5); them.forEach((x, i) => x.show(t, at[i], Math.sin(t * 1.8 + i) * 2)); lines.forEach((l, i) => l?.draw(ease(span(t, at[i] - .22, .36)))); }};
}
