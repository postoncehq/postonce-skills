import {night, arrive, CARD, UI, HEAD, DIM, pictures, h, list, esc, times, logo, fit, wrap} from '../../kit.js';
// 1 to 4 findings or steps. items: [{title, text, img, value}]. Values must be real ones the user gave.
export const meta = {duration: 4};
export const defaults = {items: [{title: 'One'}, {title: 'Two'}], dur: 3};
export async function mount(el, p) {
  p = {...defaults, ...p}; const it = list(p.items).slice(0, 4), n = it.length; await pictures(it.map(x => x.img)); const {world, color, move} = night(el, p), at = times(p.at, n, p.dur, .05), t0 = p.title ? 400 : 260, hh = Math.min(n === 1 ? 420 : 300, (1130 - t0 - (n - 1) * 26) / n), top = t0 + ((1130 - t0) - (n * hh + (n - 1) * 26)) / 2;
  if (p.title) h(world, {left: 120, right: 120, top: 272, textAlign: 'center', font: `800 ${fit(p.title, 820, 84, HEAD, 800)}px ${HEAD}`, color: '#fff', whiteSpace: 'nowrap'}, esc(p.title));
  const C = it.map((x, i) => { const c = h(world, {left: 80, top: top + i * (hh + 26), width: 920, height: hh, ...CARD}), z = Math.min(140, hh * .55), lx = x.img ? 60 + z + 36 : 56, rm = 880 - lx - (x.value ? 250 : 0), sz = Math.min(66, fit(x.title, rm, 66, HEAD, 750)), tl = x.text ? wrap(x.text, rm, 42, UI, 500, 2) : []; if (x.img) logo(c, 50 + z / 2, hh / 2, z, x.img); const hgt = sz * 1.15 + tl.length * 54 + (tl.length ? 12 : 0); h(c, {left: lx, top: (hh - hgt) / 2, font: `750 ${sz}px/1.15 ${HEAD}`, whiteSpace: 'nowrap'}, esc(x.title)); if (tl.length) h(c, {left: lx, top: (hh - hgt) / 2 + sz * 1.15 + 12, font: `500 42px/54px ${UI}`, color: DIM, whiteSpace: 'pre'}, tl.map(esc).join('\n')); if (x.value) h(c, {right: 50, top: 0, height: hh, display: 'flex', alignItems: 'center', font: `800 ${fit(x.value, 240, 100, HEAD, 800)}px ${HEAD}`, color: '#fff'}, esc(x.value)); return c; });
  return {seek(t) { move(t, p.dur); C.forEach((c, i) => arrive(c, t, i === 0 && at[0] <= .06 ? -1 : at[i])); }};
}
