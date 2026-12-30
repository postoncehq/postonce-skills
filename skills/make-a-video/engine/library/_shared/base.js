// The drawing base our three looks share. Timing, text and DOM helpers adapted from ContentSkills' Minimal kit (MIT, see LICENSE).
// A scene is a 1080x1920 root scaled to its host. seek(t) only sets styles from t: no timers, no randomness.
// Layout every scene keeps: the picture lives in y 240-1150, the caption in y 1190-1440. Apps cover the rest.
export const W = 1080, H = 1920, CX = 540, TOP = 240, BOTTOM = 1150;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, q) => a + (b - a) * q;
export const span = (t, at, d) => d > 0 ? clamp((t - at) / d) : t >= at ? 1 : 0;
export const ease = x => 1 - Math.pow(1 - clamp(x), 3);
export const io = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const back = (x, c = 1.6) => { x = clamp(x); const y = x - 1; return 1 + (c + 1) * y * y * y + c * y * y; };
export const hash = (n, s = 0) => { const x = Math.sin(n * 127.1 + s * 311.7 + 74.7) * 43758.5453; return x - Math.floor(x); };
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
export const list = v => v == null ? [] : Array.isArray(v) ? v : [v];
/** n times: the ones given, then evenly through what is left of the scene. */
export function times(at, n, dur, first = .15, end = .75) {
  const a = list(at).filter(x => typeof x === 'number');
  if (a.length >= n) return a.slice(0, n);
  const from = a.length ? a.at(-1) : first, left = n - a.length, room = Math.max(.12 * left, Math.min(.45 * left, dur * end - from));
  return [...a, ...Array.from({length: left}, (_, i) => +(from + room * (a.length ? i + 1 : i) / left).toFixed(3))];
}
const ctx = document.createElement('canvas').getContext('2d');
export const width = (s, size, font, weight = 700) => { ctx.font = `${weight} ${size}px ${font}`; return ctx.measureText(String(s ?? '')).width; };
export const fit = (s, room, max, font, weight) => Math.min(max, max * room / Math.max(1, width(s, max, font, weight)));
/** Break a line into at most `max` lines that fit `room` at `size`. */
export function wrap(s, room, size, font, weight, max = 3) {
  const out = ['']; for (const w of String(s ?? '').split(/\s+/)) { const next = (out.at(-1) + ' ' + w).trim(); if (width(next, size, font, weight) > room && out.at(-1) && out.length < max) out.push(w); else out[out.length - 1] = next; }
  return out;
}
const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'scale']);
const px = css => Object.fromEntries(Object.entries(css).map(([k, v]) => [k, typeof v === 'number' && !UNITLESS.has(k) ? v + 'px' : v]));
export function h(parent, css = {}, html = null, cls = '') { const n = document.createElement('div'); if (cls) n.className = cls; Object.assign(n.style, {position: 'absolute', boxSizing: 'border-box'}, px(css)); if (html != null) n.innerHTML = html; parent?.append(n); return n; }
const last = new WeakMap();
export function set(n, css) { const p = last.get(n) ?? {}; last.set(n, p); for (const [k, v] of Object.entries(px(css))) if (p[k] !== v) { n.style[k] = v; p[k] = v; } }
const NS = 'http://www.w3.org/2000/svg';
export function s(parent, tag, at = {}) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); parent?.append(n); return n; }
/** Decode the user's pictures before the first frame, so every render is the same. Returns {src: {w, h}}. */
export async function pictures(...srcs) {
  const out = {};
  await Promise.all(srcs.flat(3).filter(x => typeof x === 'string' && x).map(async src => { const i = new Image(); i.src = src; try { await i.decode(); } catch { throw Error('Could not open the picture ' + src); } out[src] = {w: i.naturalWidth || 100, h: i.naturalHeight || 100}; }));
  return out;
}
export function root(el, background = 'transparent', css = {}) {
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  el.style.overflow = 'hidden'; el.style.background = background;
  const r = h(el, {left: '50%', top: '50%', width: W, height: H, transformOrigin: '50% 50%', ...css});
  const f = () => { r.style.transform = `translate(-50%,-50%) scale(${Math.min((el.clientWidth || W) / W, (el.clientHeight || H) / H)})`; };
  f(); const o = new ResizeObserver(f); o.observe(el); el.__dispose = () => o.disconnect();
  return r;
}
/** "example": true on any scene says that what is shown is made up. */
export const exampleTag = (r, light) => h(r, {left: 440, top: 1410, width: 200, height: 54, borderRadius: 27, border: `2px solid ${light ? 'rgba(0,0,0,.4)' : 'rgba(255,255,255,.45)'}`, color: light ? '#444' : '#d9dce8', font: '650 32px/50px Inter, "Patrick Hand"', textAlign: 'center', zIndex: 20}, 'example');
/** Text that reads on `color`. */
export const inkOn = c => { const n = parseInt(String(c).replace('#', '').slice(0, 6), 16) || 0; return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) > 150 ? '#111' : '#fff'; };
export const POINTER = '<svg viewBox="0 0 30 42" width="70" height="98"><path d="M3 3 L3 33 L10.4 26.2 L15.6 38.4 L21 36 L15.8 24.2 L26 24.2 Z" fill="#fff" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/></svg>';
/** Move a pointer to (x, y) so it presses at `at`, with a ring on the press. */
export function pointer(parent, from, to, at, travel = .55) {
  const ring = h(parent, {left: to[0], top: to[1], width: 120, height: 120, borderRadius: '50%', border: '6px solid currentColor', opacity: 0}), n = h(parent, {left: 0, top: 0, filter: 'drop-shadow(0 8px 12px rgba(0,0,0,.4))', zIndex: 9}, POINTER);
  return t => {
    const q = io(span(t, at - travel, travel - .08)), press = 1 - .16 * Math.sin(Math.PI * span(t, at - .06, .2)), r = span(t, at, .4);
    set(n, {opacity: span(t, at - travel - .1, .12) * (1 - span(t, at + .55, .2)), transform: `translate(${mix(from[0], to[0], q).toFixed(1)}px,${mix(from[1], to[1], q).toFixed(1)}px) scale(${press.toFixed(3)})`});
    set(ring, {opacity: t >= at ? (1 - r) * .9 : 0, transform: `translate(-50%,-50%) scale(${(.3 + r).toFixed(3)})`});
  };
}
