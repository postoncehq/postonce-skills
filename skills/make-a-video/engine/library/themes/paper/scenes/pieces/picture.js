import {page, pictures, h, s, set, back, span, ease, group, write, stroke, loop, list} from '../../kit.js';
// The user's own picture or screenshot taped to the page. "ring": [x, y, w, h] in parts of the picture (0 to 1) circles a detail at "at".
export const meta = {duration: 4};
export const defaults = {dur: 3};
export async function mount(el, p) {
  p = {...defaults, ...p}; const sz = (await pictures(p.img))[p.img], {r, g, color, alive} = page(el, p), k = Math.min(860 / sz.w, (p.label ? 740 : 860) / sz.h), w = sz.w * k, hh = sz.h * k, y = 690 - (p.label ? 60 : 0), c = h(r, {left: 540 - w / 2 - 18, top: y - hh / 2 - 18, width: w + 36, height: hh + 36, padding: 18, background: '#fff', boxShadow: '0 16px 40px rgba(40,40,60,.22)'}, `<img src="${p.img}" style="width:100%;height:100%;display:block">`);
  h(c, {left: '50%', top: -26, width: 190, height: 52, marginLeft: -95, background: color, opacity: .55, transform: 'rotate(-3deg)'}); r.append(g.ownerSVGElement);
  const L = p.label ? group(g, 540, y + hh / 2 + 85) : null; if (L) write(L, 0, 0, p.label, {size: 84}); const q = p.ring, o = q ? stroke(g, loop(540 - w / 2 + (q[0] + q[2] / 2) * w, y - hh / 2 + (q[1] + q[3] / 2) * hh, q[2] * w * 1.15, q[3] * hh * 1.3), {c: '#e2412e', w: 13}) : null, at = list(p.at)[0] ?? .6;
  return {seek(t) { alive(t); const v = p.dur > 0 ? back(span(t, -.1, .35)) : 1; set(c, {transform: `rotate(${(-1.6 + (1 - v) * 9).toFixed(2)}deg) scale(${(.8 + .2 * v).toFixed(3)})`}); L?.show(t, .15); o?.draw(ease(span(t, at, .45))); }};
}
