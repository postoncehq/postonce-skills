import {stage, fade, leave, glide, clamp, mix} from '../../kit.js';
import {deckItems, face, preload, stageG} from './_deck.js';

// A row of cards with the centre one large and the others angled and receding. On every step the row slides one card
// to the left or right, easing, until `land` is in the middle. Props: items, n, x, y (centre card), w, h, gap (px
// between centres), start (card in the middle at t 0), land (card in the middle at the end), step (s per card).
export const meta = {duration: 3.6, live: true};
export const defaults = {x: 540, y: 1180, n: 7, w: 360, h: 480, gap: 330, start: 0, land: 3, step: .5, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), items = deckItems(p, p.n);
  await preload(items);
  const cards = items.map((it, i) => { const c = g.append('g'); face(c, st, it, i, p.w, p.h); return c; });
  const steps = Math.abs(p.land - p.start), dir = Math.sign(p.land - p.start);
  return {
    seek(t) {
      const raw = clamp((t - .35) / Math.max(.01, steps * p.step)) * steps, whole = Math.min(Math.floor(raw), steps), frac = raw >= steps ? 0 : glide(raw - whole);
      const c0 = p.start + dir * (whole + frac), into = glide(clamp(t / .5));
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      cards.map((c, i) => ({c, d: i - c0})).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).forEach(({c, d}) => {
        const ad = Math.abs(d), sgn = Math.sign(d), k = Math.min(1, ad);
        const x = ad < 1 ? d * p.gap * .9 : sgn * (p.gap * .9 + (ad - 1) * p.gap * .6);
        c.attr('transform', `translate(${p.x + x * into} ${p.y}) skewY(${-sgn * k * 8}) scale(${mix(1, .6, k) * mix(1, .8, k)} ${mix(1, .8, k)})`).attr('opacity', Math.max(0, 1 - .1 * ad));
        g.node().appendChild(c.node());
      });
    },
  };
}
