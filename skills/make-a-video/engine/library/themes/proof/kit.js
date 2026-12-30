// Proof: the speaker stays on screen and real evidence appears above them, big enough to read. Plain white cards, no stickers. Original work.
export * from '../../_shared/base.js';
import {root, h, set, span, back, ease} from '../../_shared/base.js';
export const HEAD = 'Archivo', UI = 'Inter', INK = '#111214', DIM = '#61646d';
export const CARD = {background: '#fff', borderRadius: 34, boxShadow: '0 24px 70px rgba(0,0,0,.38)', color: INK, fontFamily: UI};
/** In at 0, out before `dur`. */
/** Arrive and leave. p.now: on screen from the first frame. p.cut: the next picture follows at once, so no fade. */
export const inOut = (n, t, p, far = 60) => { const a = p.now ? 1 : t, q = back(span(a, 0, .3), 1.1), o = p.cut ? 0 : span(t, p.dur - .16, .16); set(n, {opacity: Math.min(1, span(a, 0, .1)) * (1 - o), transform: `translateY(${((1 - q) * far - o * 30).toFixed(1)}px) scale(${(.92 + .08 * q).toFixed(4)})`}); };
