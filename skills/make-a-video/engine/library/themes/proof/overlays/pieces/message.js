import {root, h, UI, INK, DIM, CARD, inOut, esc, list, wrap, pictures, times, span, back, set} from '../../kit.js';
// Real messages, word for word: [{from, text}]. Never write one the user did not give.
export const meta = {duration: 3, live: true};
export const defaults = {messages: [{from: '', text: 'Hello'}], dur: 3, y: 250};
export async function mount(el, p) {
  p = {...defaults, ...p}; const M = list(p.messages).slice(0, 3), r = root(el), at = times(p.at, M.length, p.dur, 0), all = h(r, {inset: 0}); let y = p.y; await pictures(M.map(m => m.img));
  const B = M.map((m, i) => { const L = wrap(m.text, 700, 52, UI, 500, 3), hh = L.length * 64 + (m.from ? 62 : 0) + 56, b = h(all, {left: 130, top: y, width: 820, height: hh, ...CARD}); if (m.from) h(b, {left: 48, top: 28, font: `600 38px ${UI}`, color: DIM}, esc(m.from)); h(b, {left: 48, top: m.from ? 84 : 28, font: `500 52px/64px ${UI}`, whiteSpace: 'pre'}, L.map(esc).join('\n')); y += hh + 22; return b; });
  return {seek(t) { inOut(all, t, p, 0); B.forEach((b, i) => { const q = span(t, at[i], .26); set(b, {opacity: q > 0 || at[i] <= 0 ? 1 : 0, transform: `scale(${(at[i] <= 0 ? 1 : .8 + .2 * back(q)).toFixed(3)})`}); }); }};
}
