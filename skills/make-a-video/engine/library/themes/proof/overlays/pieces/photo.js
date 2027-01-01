import {root, plate, edge, HEAD, CARD, UI, INK, pictures, h, set, inOut, list, span, io, mix, esc, fit} from '../../kit.js';
// A REAL picture or screenshot in the top part of the frame. "look": [x, y, w, h] (parts of the picture, 0 to 1) moves in on a detail at "at". "label": what it is. "title": the promise, large above it. "full": true fills the frame. "stack": 2 or 3 fills it with the parts of a wide picture, such as a video call, one above the other.
export const meta = {duration: 3};
export const defaults = {dur: 3, y: 236, height: 560};
export async function mount(el, p) {
  p = {...defaults, ...p}; const sz = (await pictures(p.img))[p.img], r = root(el); if (p.full || p.stack) return whole(r, p, sz);
  // "title": the promise in a few words, above the picture.
  if (p.title) { const s = fit(p.title, 880, 64, HEAD, 500); h(r, {left: 90, right: 90, top: p.y - 6, textAlign: 'center', font: `500 ${s}px/1.15 ${HEAD}`, color: '#fff', whiteSpace: 'nowrap', textShadow: '0 0 4px rgba(0,0,0,.8), 0 3px 16px rgba(0,0,0,.6)'}, esc(p.title)); p.y += s * 1.15 + 26; p.height -= s * 1.15 + 26; }
  const lb = p.label ? 92 : 0, k = Math.min(900 / sz.w, (p.height - lb - 28) / sz.h), wide = sz.w / sz.h > .8, w = wide ? Math.max(sz.w * k, 620) : sz.w * k, hh = Math.min(p.height - lb - 28, sz.h * w / sz.w), c = h(r, {left: 540 - w / 2 - 14, top: p.y + (p.height - hh - lb - 28) / 2, width: w + 28, height: hh + lb + 28, ...CARD}), v = h(c, {left: 14, top: 14, width: w, height: hh, borderRadius: 22, overflow: 'hidden', background: '#eee'}), ih = sz.h * w / sz.w, im = h(v, {left: 0, top: (hh - ih) / 2, width: w, height: ih, transformOrigin: '0 0'}, `<img src="${p.img}" style="width:100%;height:100%;display:block">`);
  if (lb) h(c, {left: 20, right: 20, top: hh + 14, height: lb + 8, textAlign: 'center', font: `500 ${fit(p.label, w - 30, 46, UI, 500)}px/${lb + 8}px ${UI}`, color: INK, whiteSpace: 'nowrap'}, esc(p.label));
  const L = p.look, a = list(p.at)[0] ?? .7, z = L ? Math.min(3.2, .96 / L[2], .96 * hh / (L[3] * ih)) : 1.05, off = (hh - ih) / 2, X = L ? Math.max(w - w * z, Math.min(0, w / 2 - (L[0] + L[2] / 2) * w * z)) : -(w * z - w) / 2, Y = L ? Math.max(hh - ih * z - off, Math.min(-off, hh / 2 - (L[1] + L[3] / 2) * ih * z - off)) : -(ih * z - ih) / 2;
  return {seek(t) { inOut(c, t, p); const q = L ? io(span(t, a, .5)) : t / p.dur; set(im, {transform: `translate(${(X * q).toFixed(1)}px,${(Y * q).toFixed(1)}px) scale(${mix(1, z, q).toFixed(4)})`}); }};
}
const inkOf = c => { const [r, g, b] = c.match(/\d+/g).map(Number); return .3 * r + .59 * g + .11 * b > 150 ? INK : '#fff'; };
async function whole(r, p, sz) {
  // A light page is a big card on the brand's colour, so the white caption still reads; a dark one goes on in its own colour; a photo sits on itself, blurred.
  const own = p.stack > 1 ? null : await edge(p.img), page = own && inkOf(own) === INK, back = page ? p.brand?.color ?? '#2b3040' : own, b = plate(r, back ? null : p.img, back ?? undefined), n = Math.max(1, Math.min(3, Math.round(p.stack || 1))), W = 1080, tallAll = n * W * sz.h / (sz.w / n), over = n > 1 ? 1.05 : 1, H = n > 1 && tallAll < 1700 ? Math.min(1370, tallAll) : 1920, y0 = H < 1920 ? Math.max(0, 1370 - H) / 2 : 0, move = [];   // two faces from a call end above the caption; a grid of people fills the frame
  const pic = (box, w, ih, x, y) => h(box, {left: x, top: y, width: w, height: ih, transformOrigin: '0 0'}, `<img src="${p.img}" style="width:100%;height:100%;display:block">`);
  if (n > 1 || sz.h / sz.w > 1.3) for (let i = 0; i < n; i++) {
    const bh = H / n, part = sz.w / n, k = Math.max(W / part, bh / sz.h) * over, box = h(b, {left: 0, top: y0 + i * bh, width: W, height: bh - (i < n - 1 ? 6 : 0), overflow: 'hidden'}), hold = h(box, {inset: 0, transformOrigin: '50% 45%'});
    pic(hold, sz.w * k, sz.h * k, -i * part * k - (part * k - W) / 2, -(sz.h * k - bh) * .4); move.push(q => set(hold, {transform: `scale(${mix(1, 1.05, q).toFixed(4)})`}));
  } else {
    // The caption sits at y 1380 and lower: the picture stays above it, as large as fits.
    const k = Math.min((page ? 984 : own ? 950 : W) / sz.w, 1080 / sz.h), w = sz.w * k, ih = sz.h * k, lb = p.label ? 100 : 0, box = h(b, {left: (W - w) / 2, top: 780 - (ih + lb) / 2, width: w, height: ih, overflow: own && !page ? "visible" : "hidden", borderRadius: page ? 40 : 0, boxShadow: own && !page ? 'none' : '0 30px 90px rgba(0,0,0,.5)'}), im = pic(box, w, ih, 0, 0), L = p.look, a = list(p.at)[0] ?? .6, z = L ? Math.min(3.2, .96 / L[2], .96 / L[3]) : 1.05, X = L ? Math.max(w - w * z, Math.min(0, w / 2 - (L[0] + L[2] / 2) * w * z)) : -(w * z - w) / 2, Y = L ? Math.max(ih - ih * z, Math.min(0, ih / 2 - (L[1] + L[3] / 2) * ih * z)) : -(ih * z - ih) / 2;
    if (lb) h(b, {left: 60, right: 60, top: 780 + (ih - lb) / 2 + 24, textAlign: 'center', font: `650 ${fit(p.label, 900, 56, UI, 650)}px/76px ${UI}`, color: own && !page ? inkOf(own) : '#fff', whiteSpace: 'nowrap'}, esc(p.label));
    move.push((q, t) => { const u = L ? io(span(t, a, .5)) : q; set(im, {transform: `translate(${(X * u).toFixed(1)}px,${(Y * u).toFixed(1)}px) scale(${mix(1, z, u).toFixed(4)})`}); });
  }
  return {seek(t) { const q = Math.min(1, t / p.dur); move.forEach(f => f(q, t)); }};
}
