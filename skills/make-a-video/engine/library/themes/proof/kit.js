// Proof: the speaker stays on screen and real evidence appears above them, big enough to read. Plain white cards, no stickers. Original work.
export * from '../../_shared/base.js';
import {root, h, set, span, back, ease} from '../../_shared/base.js';
export const HEAD = 'TikTok Sans', UI = HEAD, INK = '#111214', DIM = '#61646d';
export const CARD = {background: '#fff', borderRadius: 34, boxShadow: '0 24px 70px rgba(0,0,0,.38)', color: INK, fontFamily: UI};
/** The one colour round the edge of a picture (a page, a chat, a card), or null when the edge is not one colour. */
export async function edge(src) {
  const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(i, 0, 0, 40, 40); const d = g.getImageData(0, 0, 40, 40).data, at = (x, y) => [...d.slice((y * 40 + x) * 4, (y * 40 + x) * 4 + 4)], ring = []; for (let k = 1; k < 39; k++) ring.push(at(k, 1), at(k, 38), at(1, k), at(38, k));
  const m = [0, 1, 2].map(j => ring.map(q => q[j]).sort((a, b) => a - b)[ring.length >> 1]), same = ring.filter(q => q[3] > 250 && [0, 1, 2].every(j => Math.abs(q[j] - m[j]) < 14)).length / ring.length; return same > .7 ? `rgb(${m})` : null;
}
/** A colour, darker: k = 1 is the colour itself. */
export const shade = (c, k) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * k))})`;
/** A picture over the whole frame: itself, blurred and dark, behind. It cuts in and out, nothing fades. */
export const plate = (r, src, color = '#0d0e12') => { const b = h(r, {left: 0, top: 0, width: 1080, height: 1920, overflow: 'hidden', background: /^#[0-9a-f]{6}$/i.test(color) ? `radial-gradient(120% 75% at 50% 40%, ${shade(color, .82)}, ${shade(color, .3)})` : color}); if (src) h(b, {left: -120, top: -120, width: 1320, height: 2160, background: `url("${src}") center/cover`, filter: 'blur(110px) brightness(.42)'}); return b; };
/** Arrive and leave. p.now: on screen from the first frame. p.cut: the next picture follows at once, so no fade. */
export const inOut = (n, t, p, far = 60) => { const a = p.now ? 1 : t, q = back(span(a, 0, .3), 1.1), o = p.cut ? 0 : span(t, p.dur - .16, .16); set(n, {opacity: Math.min(1, span(a, 0, .1)) * (1 - o), transform: `translateY(${((1 - q) * far - o * 30).toFixed(1)}px) scale(${(.92 + .08 * q).toFixed(4)})`}); };
