import {stage, text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {deckItems, photo, preload, rand, stageG} from './_deck.js';

// Instant photos drop one by one onto a loose pile, each landing with a small bounce and a strip of tape, with an
// italic caption under the picture. Props: items (strings or {label, src}), n, x, y (centre of the pile), w (photo
// edge), spread [x, y], gap (s between drops), seed.
export const meta = {duration: 3.6, live: true};
export const defaults = {x: 540, y: 1150, n: 4, w: 330, spread: [190, 150], gap: .5, seed: 7, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), r = rand(p.seed * 7919 + 1), items = deckItems(p, p.n);
  await preload(items);
  const fw = p.w, fh = p.w * 1.2, pad = p.w * .07;
  const cards = items.map((it, i) => {
    const c = g.append('g'), s = (look.radius ?? 14) * .4;
    c.append('rect').attr('x', -fw / 2).attr('y', -fh / 2).attr('width', fw).attr('height', fh).attr('rx', s).attr('fill', look.surface).attr('filter', st.lift);
    photo(c, st, it, fw - pad * 2, fw - pad * 2, s * .6).attr('transform', `translate(0 ${-fh / 2 + pad + (fw - pad * 2) / 2})`);
    text(c, 0, fh / 2 - pad * 1.35, it.label ?? '', {size: p.w * .1, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
    c.append('rect').attr('x', -p.w * .13).attr('y', -fh / 2 - p.w * .035).attr('width', p.w * .26).attr('height', p.w * .08).attr('fill', look.accent).attr('fill-opacity', .72).attr('transform', `rotate(${(r() - .5) * 14} 0 ${-fh / 2})`);
    return {c, tx: (r() * 2 - 1) * p.spread[0], ty: (r() * 2 - 1) * p.spread[1], rot: (r() - .5) * 20, ph: r() * 6.28, at: .1 + i * p.gap};
  });
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      cards.forEach(({c, tx, ty, rot, ph, at}) => {
        const q = span(t, at, .7), e = easeBack(q), fall = glide(span(t, at, .45));
        c.attr('transform', `translate(${p.x + tx} ${p.y + ty + mix(-900, 0, fall) * (1 - e * 0) + (e - 1) * 0}) rotate(${mix(rot * 3.2 + 28, rot, e) + Math.sin(t * .7 + ph) * 1.2}) scale(${mix(1.25, 1, e)})`).attr('opacity', q > 0 ? 1 : 0);
      });
    },
  };
}
