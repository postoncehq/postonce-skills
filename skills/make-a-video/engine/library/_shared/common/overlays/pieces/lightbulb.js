import {text, fade, leave, glide, span, mix, easeBack, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// A bulb flickers twice and switches on: warm glow swells, short rays fan out and a caption rises beneath. Props: label,
// x, y (bulb centre), size, at (s it lights).
export const meta = {duration: 3.6, live: true};
export const defaults = {x: 540, y: 1000, size: 360, label: 'The idea', at: .7};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), S = p.size, R = S / 2;
  const glow = g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', S * 1.3).attr('fill', look.accent), id = `${st.id}-bg`;
  st.defs.append('radialGradient').attr('id', id).selectAll('stop').data([[0, .7], [1, 0]]).join('stop').attr('offset', d => d[0]).attr('stop-color', look.accent).attr('stop-opacity', d => d[1]);
  glow.attr('fill', `url(#${id})`);
  const rays = Array.from({length: 12}, (_, i) => { const a = (i / 12) * Math.PI * 2; return g.append('line').attr('x1', p.x + Math.cos(a) * (R + 40)).attr('y1', p.y + Math.sin(a) * (R + 40)).attr('x2', p.x + Math.cos(a) * (R + 100)).attr('y2', p.y + Math.sin(a) * (R + 100)).attr('stroke', look.accent).attr('stroke-width', 10).attr('stroke-linecap', 'round'); });
  const b = g.append('g').attr('transform', `translate(${p.x} ${p.y})`);
  const glass = b.append('circle').attr('r', R).attr('fill', look.surface).attr('fill-opacity', .25).attr('stroke', look.surface).attr('stroke-width', 7);
  const fill = b.append('circle').attr('r', R - 8).attr('fill', look.accent);
  b.append('path').attr('d', `M${-R * .22} ${R * .25}L${-R * .12} ${-R * .1}L0 ${R * .15}L${R * .12} ${-R * .1}L${R * .22} ${R * .25}`).attr('fill', 'none').attr('stroke', look.ink).attr('stroke-opacity', .6).attr('stroke-width', 6).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
  const base = b.append('g'); [0, 1, 2].forEach(k => base.append('rect').attr('x', -R * .38).attr('y', R * .86 + k * 34).attr('width', R * .76).attr('height', 28).attr('rx', 12).attr('fill', look.surface));
  const lab = text(g, p.x, p.y + R + 260, p.label, {size: 100, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const f = t < p.at ? 0 : t < p.at + .12 ? 1 : t < p.at + .24 ? .15 : t < p.at + .34 ? 1 : t < p.at + .44 ? .3 : 1, on = t >= p.at ? f : 0, ease = glide(span(t, p.at + .44, .5));
      fill.attr('opacity', on * .95); glow.attr('opacity', on * (.5 + ease * .5)).attr('r', S * (1 + ease * .5));
      rays.forEach((r, i) => r.attr('opacity', ease * .9).attr('transform', `translate(${p.x} ${p.y}) scale(${.8 + ease * .2}) translate(${-p.x} ${-p.y})`));
      lab.attr('opacity', glide(span(t, p.at + .6, .5))).attr('transform', `translate(0 ${(1 - glide(span(t, p.at + .6, .5))) * 30})`);
    },
  };
}
