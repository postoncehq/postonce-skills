import {text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// Steps rise one after another into a staircase with a label on each; a gold dot climbs them and ends on the top step.
// Props: steps (strings, low to high), x, y (base-left corner), w (step width), h (step rise), gap (s per step).
export const meta = {duration: 4.6, live: true};
export const defaults = {x: 110, y: 1380, w: 200, h: 150, gap: .6, steps: ['Start', 'Practice', 'Repeat', 'Master']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), n = p.steps.length, r = Math.max((look.radius ?? 14) * .6, 12);
  const steps = p.steps.map((s, i) => {
    const c = g.append('g'), top = i === n - 1, hh = p.h * (i + 1);
    c.append('rect').attr('x', 0).attr('y', -hh).attr('width', p.w).attr('height', hh).attr('rx', r).attr('fill', top ? look.accent : look.surface).attr('filter', st.lift);
    text(c, 18, -hh + 38, String(i + 1).padStart(2, '0'), {size: 20, role: 'mono', color: top ? look.ink : look.dim, weight: 500}, look);
    const lt = text(c, p.w / 2, -hh - 24, s, {size: 44, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
    return {c, x: p.x + i * (p.w + 10), hh, at: .2 + i * p.gap};
  });
  const dot = g.append('circle').attr('r', 26).attr('fill', look.accent).attr('stroke', st.fg).attr('stroke-width', 5);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .15) * (1 - leave(t, p.life)));
      steps.forEach(({c, x, hh, at}) => { const q = easeBack(span(t, at, .4)); c.attr('transform', `translate(${x} ${p.y + (1 - Math.min(1, q)) * hh}) scale(1 ${Math.max(.001, q)})`).attr('opacity', span(t, at, .1)); });
      const start = .2 + (n - 1) * p.gap + .5, k = Math.min(n - 1, Math.max(0, (t - start) / .5));
      const i = Math.floor(k), f = k - i, cx = (j) => p.x + j * (p.w + 10) + p.w / 2, cy = (j) => p.y - p.h * (j + 1) - 26;
      const j2 = Math.min(n - 1, i + 1), x = mix(cx(i), cx(j2), glide(f)), y = mix(cy(i), cy(j2), glide(f)) - Math.sin(f * Math.PI) * 60;
      dot.attr('cx', t < start - .3 ? cx(0) : x).attr('cy', t < start - .3 ? cy(0) : y).attr('opacity', span(t, start - .4, .2));
    },
  };
}
