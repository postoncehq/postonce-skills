import {text, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// A battery on its side charges: cells fill left to right, a bolt pulses and the percentage counts up. Props: value
// (0-100), label, x, y (centre), w, h, at, rise.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, w: 760, h: 340, value: 100, label: 'fully charged', at: .5, rise: 2.2};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), W = p.w, H = p.h, cells = 8, pad = 26, cw = (W - pad * 2 - (cells - 1) * 14) / cells;
  g.append('rect').attr('x', p.x - W / 2).attr('y', p.y - H / 2).attr('width', W).attr('height', H).attr('rx', 56).attr('fill', look.surface).attr('filter', st.lift);
  g.append('rect').attr('x', p.x + W / 2 - 6).attr('y', p.y - 56).attr('width', 44).attr('height', 112).attr('rx', 18).attr('fill', look.surface);
  g.append('rect').attr('x', p.x - W / 2 + 14).attr('y', p.y - H / 2 + 14).attr('width', W - 28).attr('height', H - 28).attr('rx', 44).attr('fill', look.ink).attr('fill-opacity', .08);
  const cs = Array.from({length: cells}, (_, i) => g.append('rect').attr('x', p.x - W / 2 + pad + i * (cw + 14)).attr('y', p.y - H / 2 + pad).attr('width', cw).attr('height', H - pad * 2).attr('rx', 22).attr('fill', look.accent));
  const bolt = g.append('path').attr('d', 'M18 -70L-34 12L-2 12L-18 70L34 -12L2 -12Z').attr('fill', look.ink).attr('stroke', look.surface).attr('stroke-width', 5).attr('stroke-linejoin', 'round');
  const num = text(g, p.x, p.y + H / 2 + 190, '0%', {size: 200, role: 'head', color: st.fg, anchor: 'middle'}, look), lab = text(g, p.x, p.y + H / 2 + 270, p.label, {size: 54, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const q = span(t, p.at, p.rise), v = p.value * q, lit = v / 100 * cells;
      cs.forEach((c, i) => c.attr('opacity', Math.max(.12, Math.min(1, lit - i))));
      bolt.attr('transform', `translate(${p.x} ${p.y}) scale(${1 + Math.sin(t * 7) * .06})`).attr('opacity', q < 1 ? 1 : 0);
      num.text(Math.round(v) + '%'); lab.attr('opacity', glide(span(t, p.at + p.rise, .4)));
    },
  };
}
