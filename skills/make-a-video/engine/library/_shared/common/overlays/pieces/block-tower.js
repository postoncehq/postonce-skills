import {stage, text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// Blocks drop one by one and stack into a tower, each with a small squash on landing and a word in italic serif; the
// top block is gold. Props: layers (strings, bottom first), x, y (base centre), w (bottom block width), h (block
// height), gap (s between drops).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1400, w: 640, h: 150, gap: .55, layers: ['Basics', 'Habits', 'Systems', 'Results']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), n = p.layers.length, r = Math.max(look.radius ?? 14, 22);
  g.append('line').attr('x1', p.x - p.w * .8).attr('x2', p.x + p.w * .8).attr('y1', p.y + 8).attr('y2', p.y + 8).attr('stroke', st.fg).attr('stroke-opacity', .5).attr('stroke-width', 4).attr('stroke-linecap', 'round');
  const blocks = p.layers.map((s, i) => {
    const w = p.w * (1 - i * .09), c = g.append('g'), top = i === n - 1;
    c.append('rect').attr('x', -w / 2).attr('y', -p.h).attr('width', w).attr('height', p.h - 6).attr('rx', r).attr('fill', top ? look.accent : look.surface).attr('filter', st.lift);
    text(c, -w / 2 + 34, -p.h + 40, String(i + 1).padStart(2, '0'), {size: 20, role: 'mono', color: top ? look.ink : look.dim, weight: 500}, look);
    text(c, 0, -p.h / 2 + 22, s, {size: 74, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
    return {c, y: p.y - i * p.h};
  });
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      blocks.forEach(({c, y}, i) => {
        const at = .2 + i * p.gap, q = span(t, at, .45), fall = q * q, land = span(t, at + .45, .35), sq = Math.sin(land * Math.PI) * (1 - land) * .16;
        c.attr('transform', `translate(${p.x} ${y + (fall - 1) * 900}) scale(${1 + sq} ${1 - sq})`).attr('opacity', q > 0 ? 1 : 0);
      });
    },
  };
}
