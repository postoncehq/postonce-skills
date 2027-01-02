import {root, plate, h, HEAD, UI, fit, inOut, esc, set, CARD, span, ease} from '../../kit.js';
// One real number with what it is. It never counts up: a number on its way is a wrong number. "full": true fills the frame with it.
export const meta = {duration: 2, live: true};
export const defaults = {value: '1', label: '', dur: 2, y: 250};
export function mount(el, p) {
  p = {...defaults, ...p}; const r = root(el), v = String(p.value);
  if (p.full) { const bg = p.brand?.color ?? '#111214', ink = '#fff', b = plate(r, null, bg), s = fit(v, 820, 300, HEAD, 700), all = h(b, {left: 100, right: 100, top: 780 - (s * .95 + (p.label ? 110 : 0)) / 2, textAlign: 'center', color: ink}, `<div style="font:700 ${s}px/.95 ${HEAD};letter-spacing:-.04em">${esc(v)}</div>${p.label ? `<div style="margin-top:30px;font:650 ${fit(p.label, 860, 76, UI, 650)}px/80px ${UI};white-space:nowrap">${esc(p.label)}</div>` : ''}`); return {seek(t) { set(all, {transform: `scale(${(.9 + .1 * ease(span(t, 0, .3)) + .03 * t / p.dur).toFixed(4)})`}); }}; }
  const sz = fit(v, 760, 230, HEAD, 700), lw = p.label ? 50 : 0, c = h(r, {left: 140, top: p.y, width: 800, height: sz * .95 + (lw ? 110 : 50), ...CARD}), n = h(c, {left: 0, right: 0, top: 22, textAlign: 'center', font: `700 ${sz}px/.95 ${HEAD}`, letterSpacing: '-.03em'}, esc(v));
  if (lw) h(c, {left: 20, right: 20, bottom: 26, textAlign: 'center', font: `650 ${fit(p.label, 740, 50, UI, 650)}px ${UI}`, whiteSpace: 'nowrap'}, esc(p.label));
  return {seek(t) { inOut(c, t, p); }};
}
