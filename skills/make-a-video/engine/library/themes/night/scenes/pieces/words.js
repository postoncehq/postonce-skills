import {night, HEAD, h, list, set, esc, wrap, fit, arrive, pictures, logo, times} from '../../kit.js';
// Up to three big lines, one per beat. "logo" puts the brand's own mark above.
export const meta = {duration: 3};
export const defaults = {text: 'Words', dur: 2};
export async function mount(el, p) {
  p = {...defaults, ...p}; const g = p.logo && p.brand?.logo; await pictures(g || null); const {world, color, move} = night(el, p), L = list(p.text).slice(0, 3), sz = Math.min(...L.map(x => fit(x, 800, 176, HEAD, 850))), at = times(p.at, L.length, p.dur, 0), y0 = (g ? 800 : 690) - (L.length * sz * 1.08) / 2; if (g) logo(world, 540, 480, 260, g);
  const n = L.map((x, i) => h(world, {left: 120, right: 120, top: y0 + i * sz * 1.08, textAlign: 'center', font: `850 ${sz}px/1.08 ${HEAD}`, letterSpacing: '-.02em', color: i === L.length - 1 && L.length > 1 ? '#fff' : '#e9eaf0', whiteSpace: 'nowrap'}, esc(x)));
  return {seek(t) { move(t, p.dur); n.forEach((x, i) => arrive(x, t, i ? at[i] : -1)); }};
}
