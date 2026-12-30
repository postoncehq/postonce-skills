import {night, logo, pictures, h, set, list, span, back, ease, mix, esc, HEAD, CX} from '../../kit.js';
// Two real logos snap together at "at". a and b: {img, label}.
export const meta = {duration: 3};
export const defaults = {a: {label: 'A'}, b: {label: 'B'}, dur: 2.5};
export async function mount(el, p) {
  p = {...defaults, ...p}; await pictures(p.a.img, p.b.img); const {world, color, move} = night(el, p), at = list(p.at)[0] ?? .7, A = logo(world, CX - 190, 640, 340, p.a.img, p.a.label), B = logo(world, CX + 190, 640, 340, p.b.img, p.b.label), flash = h(world, {left: CX, top: 640, width: 1000, height: 1000, borderRadius: '50%', background: `radial-gradient(circle,#fff 0%,${color} 22%,transparent 62%)`});
  const names = [p.a, p.b].map((x, i) => h(world, {left: CX + (i ? 0 : -380), top: 850, width: 380, textAlign: 'center', font: `700 52px ${HEAD}`, color: '#fff'}, esc(x.label)));
  return {seek(t) { move(t, p.dur); const q = back(span(t, at - .22, .3), 2.2), gap = (1 - q) * 90, k = span(t, at, .5); set(A, {transform: `translateX(${-gap.toFixed(1)}px) rotate(${((1 - q) * -9).toFixed(2)}deg)`}); set(B, {transform: `translateX(${gap.toFixed(1)}px) rotate(${((1 - q) * 9).toFixed(2)}deg)`}); set(flash, {opacity: t >= at ? (1 - ease(k)) * .9 : 0, transform: `translate(-50%,-50%) scale(${(.4 + .8 * ease(k)).toFixed(3)})`}); names.forEach((n, i) => set(n, {transform: `translateX(${((i ? 1 : -1) * gap).toFixed(1)}px)`})); }};
}
