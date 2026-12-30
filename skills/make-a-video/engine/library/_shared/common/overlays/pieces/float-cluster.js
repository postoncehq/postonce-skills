import {stage, leave, glide, span, mix, easeBack} from '../../kit.js';
import {deckItems, face, preload, rand, stageG} from './_deck.js';

// Small cards float in 3D around a point with parallax (near ones bigger and faster), then collapse into the middle and
// one big card with `title` takes their place. Props: items, n, x, y (centre), spread [x, y] (px), size, title, collapse
// (s when they gather), seed. Keep the centre off the face.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1150, n: 8, spread: [400, 300], size: 170, title: 'All in one place', collapse: 2.4, seed: 5, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), items = deckItems(p, p.n), r = rand(p.seed * 7919 + 3);
  await preload(items);
  const bits = items.map((it, i) => {
    const z = .55 + r() * 1.05, c = g.append('g');
    face(c, st, it, i, p.size, p.size);
    return {c, z, bx: (r() * 2 - 1) * p.spread[0], by: (r() * 2 - 1) * p.spread[1], ph: r() * 6.28, rot: (r() - .5) * 24, at: i * .09};
  });
  const big = g.append('g'); face(big, st, {label: p.title}, 0, 520, 600);
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      const q = glide(span(t, p.collapse, .6));
      bits.forEach(({c, z, bx, by, ph, rot, at}) => {
        const pop = easeBack(span(t, at, .5)), dx = Math.sin(t * .8 + ph) * 26 * z + (z - 1) * t * 22, dy = Math.cos(t * .7 + ph) * 22 * z;
        c.attr('transform', `translate(${p.x + mix(bx * z + dx, 0, q)} ${p.y + mix(by * z + dy, 0, q)}) rotate(${rot * (1 - q)}) scale(${z * pop * mix(1, .3, q)})`).attr('opacity', (1 - q) * (pop > 0 ? 1 : 0));
      });
      const e = easeBack(span(t, p.collapse + .35, .6));
      big.attr('transform', `translate(${p.x} ${p.y}) scale(${Math.max(.001, e)})`).attr('opacity', e > 0 ? 1 : 0);
    },
  };
}
