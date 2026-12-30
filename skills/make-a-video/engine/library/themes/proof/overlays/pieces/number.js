import {root, h, HEAD, UI, fit, inOut, esc, CARD, span, ease} from '../../kit.js';
// One real number with what it is. It never counts up: a number on its way is a wrong number.
export const meta = {duration: 2};
export const defaults = {value: '1', label: '', dur: 2, y: 250};
export function mount(el, p) {
  p = {...defaults, ...p}; const r = root(el), v = String(p.value), sz = fit(v, 760, 230, HEAD, 850), lw = p.label ? 50 : 0, c = h(r, {left: 140, top: p.y, width: 800, height: sz * .95 + (lw ? 110 : 50), ...CARD}), n = h(c, {left: 0, right: 0, top: 22, textAlign: 'center', font: `850 ${sz}px/.95 ${HEAD}`, letterSpacing: '-.03em'}, esc(v));
  if (lw) h(c, {left: 20, right: 20, bottom: 26, textAlign: 'center', font: `650 ${fit(p.label, 740, 50, UI, 650)}px ${UI}`, whiteSpace: 'nowrap'}, esc(p.label));
  return {seek(t) { inOut(c, t, p); }};
}
