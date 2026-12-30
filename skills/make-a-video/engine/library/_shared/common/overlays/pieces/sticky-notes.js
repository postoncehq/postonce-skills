import {text, wrap, fade, leave, glide, span, mix, easeBack, shade} from '../../kit.js';
import {stageG, rand} from './_deck.js';

// Sticky notes are slapped onto the frame one by one, each slightly rotated with a curled corner and a short word in
// italic serif; the last one is gold. Props: items (strings), cols, x, y (centre), size, gap, seed.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, cols: 2, size: 380, gap: 40, seed: 5, items: ['Plan', 'Ship', 'Learn', 'Repeat']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), n = p.items.length, rows = Math.ceil(n / p.cols), R = rand(p.seed);
  const notes = p.items.map((s, i) => {
    const c = i % p.cols, rw = Math.floor(i / p.cols), last = i === n - 1;
    const x = p.x + (c - (p.cols - 1) / 2) * (p.size + p.gap), y = p.y + (rw - (rows - 1) / 2) * (p.size + p.gap), rot = (R() - .5) * 10;
    const h = g.append('g'), body = last ? look.accent : look.surface;
    h.append('rect').attr('x', -p.size / 2).attr('y', -p.size / 2).attr('width', p.size).attr('height', p.size).attr('rx', 8).attr('fill', body).attr('filter', st.lift);
    h.append('path').attr('d', `M${p.size / 2} ${p.size / 2 - 70}L${p.size / 2} ${p.size / 2}L${p.size / 2 - 70} ${p.size / 2}Z`).attr('fill', shade(body, -.14));
    text(h, -p.size / 2 + 28, -p.size / 2 + 46, String(i + 1).padStart(2, '0'), {size: 20, role: 'mono', color: last ? look.ink : look.dim, weight: 500}, look);
    const ls = wrap(s, p.size - 56, look, 'head', 84); ls.forEach((ln, k) => text(h, 0, 20 + (k - (ls.length - 1) / 2) * 86, ln, {size: 84, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic'));
    return {h, x, y, rot, at: .2 + i * .5};
  });
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .15) * (1 - leave(t, p.life)));
      notes.forEach(({h, x, y, rot, at}) => {
        const q = span(t, at, .35), s = mix(1.5, 1, easeBack(q));
        h.attr('transform', `translate(${x} ${y}) rotate(${rot}) scale(${s})`).attr('opacity', Math.min(1, q * 3));
      });
    },
  };
}
