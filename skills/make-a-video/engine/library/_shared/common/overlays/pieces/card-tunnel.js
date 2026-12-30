import {stage, fade, leave, glide, span, mix} from '../../kit.js';
import {deckItems, face, preload, stageG} from './_deck.js';

// Cards rush toward the viewer out of a vanishing point, each flying off a different side; the last one lands in the
// centre and holds. Props: items, n, x, y (vanishing point), w, h (card), gap (s between cards), fly (s per card),
// spread (px they travel outward).
export const meta = {duration: 3.8, live: true};
export const defaults = {x: 540, y: 1050, n: 8, w: 560, h: 740, gap: .22, fly: 1.1, spread: 700, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), items = deckItems(p, p.n);
  await preload(items);
  const cards = items.map((it, i) => { const c = g.append('g'); face(c, st, it, i, p.w, p.h); return c; });
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      cards.forEach((c, i) => {
        const q = span(t, .1 + i * p.gap, p.fly);
        if (i < p.n - 1) {
          const ang = i * 2.4 + .5, dist = q * q * p.spread, s = .12 + Math.pow(q, 1.7) * 1.5;
          c.attr('transform', `translate(${p.x + Math.cos(ang) * dist} ${p.y + Math.sin(ang) * dist * .8}) rotate(${Math.sin(ang) * 14 * q}) scale(${s})`)
            .attr('opacity', q <= 0 ? 0 : Math.pow(Math.sin(Math.PI * Math.min(1, q)), .6));
        } else {
          const e = glide(q);
          c.attr('transform', `translate(${p.x} ${p.y}) rotate(${mix(-9, 0, e)}) scale(${mix(.12, 1, e)})`).attr('opacity', q <= 0 ? 0 : Math.min(1, q * 4));
        }
      });
    },
  };
}
