import {text, fade, leave, glide, span, mix, easeBack, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// A rocket sits on the pad, shakes, then lifts off along a dotted line up to a gold star target; a flame and puffs follow.
// Props: label, x, y (pad centre), h (flight height), at (s of ignition).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1400, h: 820, label: 'Lift-off', at: .8};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), top = p.y - p.h;
  g.append('line').attr('x1', p.x).attr('x2', p.x).attr('y1', p.y - 80).attr('y2', top).attr('stroke', st.fg).attr('stroke-opacity', .5).attr('stroke-width', 6).attr('stroke-dasharray', '2 22').attr('stroke-linecap', 'round');
  const star = g.append('path').attr('d', Array.from({length: 10}, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 36 : 84; return `${i ? 'L' : 'M'}${Math.cos(a) * r} ${Math.sin(a) * r}`; }).join('') + 'Z').attr('fill', look.accent).attr('stroke-linejoin', 'round');
  g.append('rect').attr('x', p.x - 150).attr('y', p.y).attr('width', 300).attr('height', 22).attr('rx', 11).attr('fill', look.surface);
  const puffs = Array.from({length: 6}, (_, i) => g.append('circle').attr('fill', look.surface).attr('fill-opacity', .5));
  const r = g.append('g'), flame = r.append('path').attr('d', 'M-26 0Q0 150 26 0Z').attr('fill', look.accent);
  r.append('path').attr('d', 'M0 -150Q64 -60 52 60L-52 60Q-64 -60 0 -150Z').attr('fill', look.surface).attr('filter', st.lift);
  r.append('path').attr('d', 'M-52 20L-96 90L-52 70Z M52 20L96 90L52 70Z').attr('fill', look.accent);
  r.append('circle').attr('cy', -50).attr('r', 26).attr('fill', look.ink).attr('fill-opacity', .75);
  const lab = text(g, p.x, p.y + 130, p.label, {size: 90, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const u = t - p.at, fly = u < 0 ? 0 : Math.pow(Math.min(1, u / 1.8), 2), shake = u > -.5 && u < 0 ? Math.sin(t * 70) * 3 : 0, y = p.y - 80 - fly * (p.h - 80);
      r.attr('transform', `translate(${p.x + shake} ${y})`); flame.attr('opacity', u > -.3 ? 1 : 0).attr('transform', `translate(0 60) scale(1 ${.7 + Math.sin(t * 40) * .15 + fly})`);
      star.attr('transform', `translate(${p.x} ${top - 30}) scale(${1 + (u > 1.6 ? easeBack(span(u, 1.6, .5)) * .4 : 0)}) rotate(${u > 1.6 ? span(u, 1.6, .5) * 36 : 0})`);
      puffs.forEach((c, i) => { const q = Math.max(0, u - i * .12); c.attr('cx', p.x + (i % 2 ? 1 : -1) * q * 90).attr('cy', p.y + 6 - q * 20).attr('r', 24 + q * 50).attr('opacity', u > 0 ? Math.max(0, .5 - q * .4) : 0); });
      lab.attr('opacity', glide(span(t, 0, .3)) * (1 - glide(span(u, .2, .4))));
    },
  };
}
