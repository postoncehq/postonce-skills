import {NOTE, page, person, pictures, thing, times, list, write, group, stroke, loop, ease, span, back} from '../../kit.js';
// The same job again and again: items land one by one, a counter goes up, the character gets tired. "word" is what is counted.
export const meta = {duration: 4};
export const defaults = {items: [{label: 'one'}, {label: 'two'}, {label: 'three'}], word: 'times', pose: ['stand', 'tired'], dur: 3};
export async function mount(el, p) {
  p = {...defaults, ...p}; const it = list(p.items).slice(0, 9), n = it.length, sizes = await pictures(it.map(x => x.img)), {g, color, alive} = page(el, p), at = times(p.at, n, p.dur, .15), many = n > 6, z = many ? 150 : 190, y0 = many ? 325 : 350, step = many ? 175 : 235;
  const things = it.map((x, i) => thing(g, 230 + (i % 3) * 310, y0 + Math.floor(i / 3) * step, z, x, sizes, {label: false})), low = y0 + Math.floor((n - 1) / 3) * step;
  const base = Math.min(1060, low + 440), k = n > 6 ? .72 : 1.05, me = person(g, 300, base, k, color), num = group(g, 720, base - 150), txt = write(num, 0, -20, '0', {size: many ? 190 : 260, c: color, font: NOTE}), word = write(num, 0, many ? 85 : 120, p.word, {size: 80, room: 330}), ring = stroke(g, many ? loop(720, base - 125, 440, 300) : loop(720, base - 115, 500, 400), {c: color, w: 10}), poses = list(p.pose), pa = poses.map((_, i) => i ? at[Math.min(n - 1, Math.floor(n * i / poses.length))] : 0);
  return {seek(t) { alive(t); let c = 0; things.forEach((x, i) => { x.show(t, at[i], (i % 2 ? 3 : -3)); if (t >= at[i]) c = i + 1; }); txt.firstChild.textContent = c; const hit = c ? span(t, at[c - 1], .22) : 1; num.at(1 + .22 * (1 - back(hit)), 0, 0, 0, c ? 1 : 0); ring.draw(ease(span(t, at[n - 1] + .1, .4))); me.go(t, poses.map((x, i) => [pa[i], x])); }};
}
