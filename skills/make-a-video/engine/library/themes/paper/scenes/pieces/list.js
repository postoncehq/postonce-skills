import {pictures, thing, page, times, list, write, group, stroke, ease, span, box} from '../../kit.js';
// A short hand-written list (2 to 5 lines) that gets ticked. "title" is optional.
export const meta = {duration: 4};
export const defaults = {items: ['first', 'second', 'third'], dur: 4};
export async function mount(el, p) {
  p = {...defaults, ...p}; const it = list(p.items).slice(0, 5), n = it.length, sizes = await pictures(it.map(x => x.img)), {g, color, alive} = page(el, p), at = times(p.at, n, p.dur, .2), step = Math.min(240, 760 / n), y0 = (p.title ? 760 : 690) - (n - 1) * step / 2, T = p.title ? group(g, 540, 330) : null; if (T) write(T, 0, 0, p.title, {size: 110, c: color});
  const rows = it.map((x, i) => { const y = y0 + i * step, r = group(g, 0, 0); stroke(r, box(120, y - 42, 84, 84, 10)).draw(1); if (x.img) r.append(thing(r, 330, y, 140, {img: x.img}, sizes)); write(r, x.img ? 440 : 250, y, x.label ?? x, {size: 116, room: x.img ? 550 : 740, anchor: 'start'}); return {r, v: stroke(g, `M136 ${y} L160 ${y + 28} L214 ${y - 56}`, {c: color, w: 16})}; });
  return {seek(t) { alive(t); T?.show(t, -1); rows.forEach(({r, v}, i) => { r.at(1, 0, 0, 0, t >= at[i] ? 1 : .16); v.draw(ease(span(t, at[i] + .25, .25))); }); }};
}
