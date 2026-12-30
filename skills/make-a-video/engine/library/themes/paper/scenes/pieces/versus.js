import {person, page, pictures, thing, times, list, write, group, stroke, loop, cross, ease, span, box} from '../../kit.js';
// Two ways, one above the other. "bad" is crossed out, "good" is circled. "person": true brings the character back, happy, beside it. Each: {title, items: [{img|label}, ...]}.
export const meta = {duration: 4};
export const defaults = {bad: {title: 'before', items: [{label: 'a'}, {label: 'b'}]}, good: {title: 'after', items: [{label: 'c'}]}, dur: 4};
export async function mount(el, p) {
  p = {...defaults, ...p}; const sizes = await pictures(p.bad.items?.map(x => x.img), p.good.items?.map(x => x.img)), {g, color, alive} = page(el, p), [b, x, a, o] = times(p.at, 4, p.dur, 0, .8);
  const half = (side, y, c, cx = 540) => { const its = list(side.items).slice(0, 6), n = its.length, z = n > 4 ? 124 : n > 2 ? 170 : 230, h = group(g, cx, y - 150); write(h, 0, 0, side.title, {size: 96, room: 860, c}); return {h, its: its.map((v, i) => thing(g, cx + (i - (n - 1) / 2) * (z + 26), y + 40, z, v, sizes, {label: false})), w: n * (z + 26), z}; };
  const A = half(p.bad, 470, '#1c1b1a'), B = half(p.good, 940, color, p.person ? 400 : 540), xs = cross(540, 500, Math.min(880, A.w + 60), 230).map(d => stroke(g, d, {c: '#e2412e', w: 17})), ring = stroke(g, loop(p.person ? 400 : 540, 905, Math.min(p.person ? 600 : 880, Math.max(p.person ? 540 : 620, B.w + 200)), 470), {c: color, w: 14});
  const me = p.person ? person(g, 885, 1035, .92, color) : null;
  return {seek(t) { alive(t); me?.go(t, [[0, 'tired'], [a, 'cheer']]); A.h.show(t, b - .01); A.its.forEach((v, i) => v.show(t, b + .06 * i)); xs.forEach((v, i) => v.draw(ease(span(t, x + i * .14, .2)))); B.h.show(t, a); B.its.forEach((v, i) => v.show(t, a + .12 + .06 * i)); ring.draw(ease(span(t, o, .45))); }};
}
