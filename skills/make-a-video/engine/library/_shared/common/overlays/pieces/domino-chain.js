import {stage, text, wrap, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A row of standing dominoes topples one into the next (cause and effect); each carries its step number and a word, and
// the last one lands a result card. Props: steps (strings), n, x, y (ground line centre), w (domino width), h, gap
// (px between dominoes), delay (s between topples), result.
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 1330, n: 6, w: 96, h: 300, gap: 150, delay: .32, steps: ['Idea', 'Draft', 'Post', 'Learn', 'Repeat', 'Grow'], result: 'It compounds'};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), n = p.n, x0 = p.x - ((n - 1) * p.gap) / 2 - p.w / 2;
  g.append('line').attr('x1', p.x - n * p.gap / 2 - 90).attr('x2', p.x + n * p.gap / 2 + 90).attr('y1', p.y + 14).attr('y2', p.y + 14).attr('stroke', st.fg).attr('stroke-opacity', .5).attr('stroke-width', 4).attr('stroke-linecap', 'round');
  const tiles = Array.from({length: n}, (_, i) => {
    const c = g.append('g'), s = p.steps[i % p.steps.length], r = Math.max(look.radius ?? 14, 14) * .8;
    c.append('rect').attr('x', -p.w).attr('y', -p.h).attr('width', p.w).attr('height', p.h).attr('rx', r).attr('fill', look.surface).attr('filter', st.lift);
    c.append('line').attr('x1', -p.w + 14).attr('x2', -14).attr('y1', -p.h / 2).attr('y2', -p.h / 2).attr('stroke', look.accent).attr('stroke-width', 5).attr('stroke-linecap', 'round');
    text(c, -p.w / 2, -p.h + 66, String(i + 1).padStart(2, '0'), {size: 40, role: 'head', color: look.ink, anchor: 'middle'}, look);
    const lbl = c.append('g').attr('transform', `translate(${-p.w / 2} ${-p.h / 2 + 56}) rotate(-90)`);
    text(lbl, 0, 14, s, {size: 42, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
    return c;
  });
  const result = g.append('g'), rw = 560, rh = 170, rx = p.x + (n - 1) * p.gap / 2 + p.w / 2 > 900 ? p.x : p.x;
  result.append('rect').attr('x', -rw / 2).attr('y', -rh / 2).attr('width', rw).attr('height', rh).attr('rx', Math.max(look.radius ?? 14, 26)).attr('fill', look.accent).attr('filter', st.lift);
  text(result, 0, 22, p.result, {size: 80, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      tiles.forEach((c, i) => {
        const up = easeBack(span(t, i * .06, .5)), fall = Math.pow(span(t, .9 + i * p.delay, .5), 1.7), ang = Math.min(78, fall * 78);
        c.attr('transform', `translate(${x0 + p.w + i * p.gap} ${p.y + (1 - up) * -400}) rotate(${ang})`).attr('opacity', up > 0 ? 1 : 0);
      });
      const q = easeBack(span(t, .9 + (n - 1) * p.delay + .45, .6));
      result.attr('transform', `translate(${p.x} ${p.y - p.h - 150}) scale(${Math.max(.001, q)})`).attr('opacity', q > 0 ? 1 : 0);
    },
  };
}
