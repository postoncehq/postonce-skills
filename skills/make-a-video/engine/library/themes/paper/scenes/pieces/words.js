import {page, write, group, stroke, list, times, ease, span, pictures, thing} from '../../kit.js';
// One or two big words, underlined by hand. "logo" puts the brand's own mark above.
export const meta = {duration: 3};
export const defaults = {text: 'word', dur: 2};
export async function mount(el, p) {
  p = {...defaults, ...p}; const logo = p.logo && p.brand?.logo, sizes = await pictures(logo || null), {g, color, alive} = page(el, p), y = logo ? 850 : 660, T = group(g, 540, y), n = write(T, 0, 0, p.text, {size: 230, room: 860, lines: 2}), two = n.childNodes.length > 1, u = stroke(g, `M170 ${y + (two ? 260 : 150)} Q540 ${y + (two ? 220 : 110)} 910 ${y + (two ? 255 : 145)}`, {c: color, w: 20}), L = logo ? thing(g, 540, 490, 300, {img: logo}, sizes, {c: color}) : null, at = list(p.at)[0] ?? .15;
  return {seek(t) { alive(t); L?.show(t, -1, Math.sin(t * 2) * 2); T.show(t, logo ? .05 : -1); u.draw(ease(span(t, at, .4))); }};
}
