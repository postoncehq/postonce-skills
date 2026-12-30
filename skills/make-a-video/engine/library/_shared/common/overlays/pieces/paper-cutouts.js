import {stage, text, measure, leave, glide, span, mix} from '../../kit.js';
import {rand, stageG} from './_deck.js';

// Torn-paper shapes slide in from the sides and settle into a loose collage, each with a pale torn edge and a soft
// shadow; they keep drifting a few degrees. Optional `words` land as tape strips across them. Props: n, x, y (centre of
// the collage), spread [x, y], size (largest shape), words (strings), seed. The collage is a background texture for a
// cutaway: keep it off the face or use it full-screen.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, n: 6, spread: [330, 330], size: 620, words: ['new', 'real', 'yours'], seed: 11};

function torn(r, rx, ry) {
  const k = 30, pts = [];
  for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2, j = 1 + (r() - .5) * .3; pts.push([Math.cos(a) * rx * j, Math.sin(a) * ry * j]); }
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + 'Z';
}

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), r = rand(p.seed * 7919 + 1);
  const fills = [look.surface, look.accent, look.line, look.dim, look.surface];
  const bits = Array.from({length: p.n}, (_, i) => {
    const rx = p.size * (.34 + r() * .24), ry = p.size * (.3 + r() * .26), c = g.append('g'), d = torn(r, rx, ry);
    c.append('path').attr('d', d).attr('fill', '#f4f1ea').attr('transform', 'scale(1.045)').attr('filter', st.lift);
    c.append('path').attr('d', d).attr('fill', fills[i % fills.length]);
    return {c, tx: (r() * 2 - 1) * p.spread[0], ty: (r() * 2 - 1) * p.spread[1], rot: (r() - .5) * 40, side: i % 2 ? 1 : -1, at: i * .14, ph: r() * 6.28};
  });
  const tapes = (p.words ?? []).map((w, i) => {
    const size = 50, tw = measure(w, look, 'head', size) + 70, c = g.append('g');
    c.append('rect').attr('x', -tw / 2).attr('y', -40).attr('width', tw).attr('height', 80).attr('fill', '#f4f1ea').attr('fill-opacity', .96).attr('filter', st.lift);
    text(c, 0, 17, w, {size, role: 'head', color: '#1a1a1f', anchor: 'middle'}, look);
    return {c, x: (r() * 2 - 1) * p.spread[0] * .7, y: (r() * 2 - 1) * p.spread[1] * .7, rot: (r() - .5) * 18, at: .8 + i * .22};
  });
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      bits.forEach(({c, tx, ty, rot, side, at, ph}) => {
        const q = glide(span(t, at, .65));
        c.attr('transform', `translate(${p.x + mix(side * 900, tx, q)} ${p.y + ty}) rotate(${mix(side * 50, rot, q) + Math.sin(t * .6 + ph) * 2.5})`).attr('opacity', q > 0 ? 1 : 0);
      });
      tapes.forEach(({c, x, y, rot, at}) => { const q = glide(span(t, at, .4)); c.attr('transform', `translate(${p.x + x} ${p.y + y}) rotate(${rot}) scale(${mix(.6, 1, q)})`).attr('opacity', q); });
    },
  };
}
