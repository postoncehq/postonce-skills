import {root, h, HEAD, inOut, esc, list, fit, times, set, span, back} from '../../kit.js';
// A headline of up to three lines, for the first seconds or a list. White, heavy, no box: put it over a dark or plain part of the picture, or set "card": true.
export const meta = {duration: 2};
export const defaults = {text: 'Words', dur: 2, y: 250};
export function mount(el, p) {
  p = {...defaults, ...p}; const r = root(el), L = list(p.text).slice(0, 3), sz = Math.min(...L.map(x => fit(x, 820, 124, HEAD, 850))), at = times(p.at, L.length, p.dur, 0), all = h(r, {inset: 0}), card = p.card !== false;
  const n = L.map((x, i) => h(all, {left: 0, right: 0, top: p.y + i * (sz * 1.05 + 40), display: 'flex', justifyContent: 'center'}, `<span style="padding:16px 34px;border-radius:24px;font:850 ${sz}px/1.05 ${HEAD};letter-spacing:-.02em;white-space:nowrap;${card ? 'background:#fff;color:#111214;box-shadow:0 20px 60px rgba(0,0,0,.35)' : 'color:#fff;text-shadow:0 6px 30px rgba(0,0,0,.7)'}">${esc(x)}</span>`));
  return {seek(t) { inOut(all, t, p, 0); n.forEach((x, i) => { const q = span(t, at[i], .24); set(x, {opacity: q > 0 || at[i] <= 0 ? 1 : 0, transform: `scale(${(at[i] <= 0 ? 1 : .84 + .16 * back(q)).toFixed(3)})`}); }); }};
}
