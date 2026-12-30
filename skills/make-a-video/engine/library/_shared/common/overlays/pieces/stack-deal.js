import {stage, leave, glide, span, mix} from '../../kit.js';
import {deckItems, face, back, preload, stageG} from './_deck.js';

// A deck sits at the bottom; cards are dealt out one by one into a fan, each flipping from its back to its face as it
// travels. Props: items, n, x, y (deck), w, h (card), radius (fan radius), arc (total fan angle, degrees), gap (s between
// deals), deal (s per card).
export const meta = {duration: 3.8, live: true};
export const defaults = {x: 540, y: 1560, n: 5, w: 250, h: 340, radius: 500, arc: 72, gap: .22, deal: .8, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), items = deckItems(p, p.n);
  await preload(items);
  const deck = g.append('g');
  for (let k = 0; k < 4; k++) back(deck.append('g').attr('transform', `translate(${p.x + k * 3} ${p.y - k * 4})`), st, p.w, p.h, 0);
  const cards = items.map((it, i) => {
    const c = g.append('g'), f = face(c, st, it, i, p.w, p.h), b = back(c, st, p.w, p.h, i);
    return {c, f, b, a: (p.n === 1 ? 0 : -p.arc / 2 + p.arc * i / (p.n - 1)) * Math.PI / 180};
  });
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      deck.attr('opacity', span(t, 0, .2) * (1 - span(t, p.gap * p.n + p.deal, .3)));
      cards.forEach(({c, f, b, a}, i) => {
        const raw = span(t, .2 + i * p.gap, p.deal), q = glide(raw), tx = p.x + Math.sin(a) * p.radius, ty = p.y - Math.cos(a) * p.radius + 60;
        const sx = Math.abs(Math.cos(Math.PI * q)), s = 1 + .15 * Math.sin(Math.PI * q);
        c.attr('transform', `translate(${mix(p.x, tx, q)} ${mix(p.y, ty, q)}) rotate(${a * 180 / Math.PI * q}) scale(${sx * s} ${s})`).attr('opacity', raw <= 0 ? 0 : 1);
        f.attr('display', q > .5 ? null : 'none'); b.attr('display', q > .5 ? 'none' : null);
      });
    },
  };
}
