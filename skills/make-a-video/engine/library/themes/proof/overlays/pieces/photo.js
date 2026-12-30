import {root, CARD, UI, INK, pictures, h, set, inOut, list, span, io, mix, esc, fit} from '../../kit.js';
// A REAL picture or screenshot in the top part of the frame. "look": [x, y, w, h] (parts of the picture, 0 to 1) moves in on a detail at "at". "label": what it is.
export const meta = {duration: 3};
export const defaults = {dur: 3, y: 236, height: 560};
export async function mount(el, p) {
  p = {...defaults, ...p}; const sz = (await pictures(p.img))[p.img], r = root(el), lb = p.label ? 92 : 0, k = Math.min(900 / sz.w, (p.height - lb - 28) / sz.h), wide = sz.w / sz.h > .8, w = wide ? Math.max(sz.w * k, 620) : sz.w * k, hh = Math.min(p.height - lb - 28, sz.h * w / sz.w), c = h(r, {left: 540 - w / 2 - 14, top: p.y + (p.height - hh - lb - 28) / 2, width: w + 28, height: hh + lb + 28, ...CARD}), v = h(c, {left: 14, top: 14, width: w, height: hh, borderRadius: 22, overflow: 'hidden', background: '#eee'}), ih = sz.h * w / sz.w, im = h(v, {left: 0, top: (hh - ih) / 2, width: w, height: ih, transformOrigin: '0 0'}, `<img src="${p.img}" style="width:100%;height:100%;display:block">`);
  if (lb) h(c, {left: 20, right: 20, top: hh + 14, height: lb + 8, textAlign: 'center', font: `650 ${fit(p.label, w - 30, 46, UI, 650)}px/${lb + 8}px ${UI}`, color: INK, whiteSpace: 'nowrap'}, esc(p.label));
  const L = p.look, a = list(p.at)[0] ?? .7, z = L ? Math.min(3.2, .96 / L[2], .96 * hh / (L[3] * ih)) : 1.05, off = (hh - ih) / 2, X = L ? Math.max(w - w * z, Math.min(0, w / 2 - (L[0] + L[2] / 2) * w * z)) : -(w * z - w) / 2, Y = L ? Math.max(hh - ih * z - off, Math.min(-off, hh / 2 - (L[1] + L[3] / 2) * ih * z - off)) : -(ih * z - ih) / 2;
  return {seek(t) { inOut(c, t, p); const q = L ? io(span(t, a, .5)) : t / p.dur; set(im, {transform: `translate(${(X * q).toFixed(1)}px,${(Y * q).toFixed(1)}px) scale(${mix(1, z, q).toFixed(4)})`}); }};
}
