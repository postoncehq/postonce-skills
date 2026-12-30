// Night: a product shown in the dark like a film: one light in the brand's colour, one big card at a time, a slow camera. Original work.
export * from '../../_shared/base.js';
import {exampleTag, root, h, set, W, H, CX, ease, back, span, mix, inkOn, esc} from '../../_shared/base.js';
export const HEAD = 'Archivo', UI = 'Inter', TEXT = '#f4f4f6', DIM = '#a4a7b4';
export const CARD = {background: 'linear-gradient(180deg,#1d2029,#14161d)', border: '2px solid rgba(255,255,255,.13)', borderRadius: 44, boxShadow: '0 60px 140px rgba(0,0,0,.65), inset 0 2px 0 rgba(255,255,255,.08)', color: TEXT, fontFamily: UI};
export function night(el, p) {
  const r = root(el, '#07080c'), color = p.brand?.color || '#4b7dff', a = h(r, {left: CX, top: 640, width: 1500, height: 1500, borderRadius: '50%', background: `radial-gradient(circle, ${color}88 0%, ${color}30 32%, transparent 66%)`}), b = h(r, {left: 0, top: 1240, width: W, height: 680, background: 'linear-gradient(180deg,transparent,#07080c 45%)'});
  const cam = h(r, {inset: 0, perspective: '2200px'}), world = h(cam, {inset: 0, transformStyle: 'preserve-3d', transformOrigin: '540px 690px'});
  if (p.example) exampleTag(r);
  return {r, world, color, move(t, dur = 4) { const q = t / Math.max(1, dur); set(a, {transform: `translate(-50%,-50%) translate(${(Math.sin(t * .5) * 120).toFixed(1)}px,${(Math.cos(t * .4) * 70).toFixed(1)}px)`}); set(world, {transform: `rotateY(${mix(-5, 4, q).toFixed(3)}deg) rotateX(${mix(3.5, 1, q).toFixed(3)}deg) scale(${mix(1, 1.045, q).toFixed(4)})`}); }};
}
/** Arrive: up from below with a little depth. at < 0 is already there. */
export const arrive = (n, t, at, base = '', far = 70) => { const q = at < 0 ? 1 : span(t, at, .42), e = back(q, 1.1); set(n, {opacity: Math.min(1, q * 4), transform: `${base} translateY(${((1 - e) * far).toFixed(1)}px) scale(${(.9 + .1 * e).toFixed(4)})`}); };
export const logo = (parent, x, y, z, src, name) => h(parent, {left: x - z / 2, top: y - z / 2, width: z, height: z, borderRadius: z * .24, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 20px 50px rgba(0,0,0,.45)', overflow: 'hidden', font: `800 ${Math.round(z * .3)}px ${HEAD}`, color: '#111'}, src ? `<img src="${src}" style="${/\.(jpe?g|webp)$/i.test(src) ? 'width:100%;height:100%;object-fit:cover' : 'width:66%;height:66%;object-fit:contain'}">` : esc(String(name ?? '').slice(0, 2)));
export const button = (parent, x, y, w, text, color) => h(parent, {left: x, top: y, width: w, height: 104, borderRadius: 30, background: color, color: inkOn(color), font: `700 44px/104px ${UI}`, textAlign: 'center'}, esc(text));
export const TICK = c => `<svg viewBox="0 0 40 40" width="56" height="56"><circle cx="20" cy="20" r="19" fill="${c}"/><path d="M11 21l6 6 12-13" fill="none" stroke="#fff" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
