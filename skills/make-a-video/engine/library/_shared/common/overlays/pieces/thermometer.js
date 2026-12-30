import {text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A tall thermometer: the mercury climbs past tick marks to a level and the big number counts up beside it. Props:
// value (0-100), unit, label, x, y (bulb centre), h (tube height), at, rise (s).
export const meta = {duration: 4, live: true};
export const defaults = {x: 330, y: 1400, h: 760, value: 80, unit: '°', label: 'getting hot', at: .5, rise: 2};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), tw = 70, br = 78, top = p.y - p.h;
  g.append('rect').attr('x', p.x - tw / 2 - 12).attr('y', top - 12).attr('width', tw + 24).attr('height', p.h + 12).attr('rx', (tw + 24) / 2).attr('fill', look.surface).attr('filter', st.lift);
  g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', br + 14).attr('fill', look.surface);
  g.append('rect').attr('x', p.x - tw / 2).attr('y', top).attr('width', tw).attr('height', p.h).attr('rx', tw / 2).attr('fill', look.ink).attr('fill-opacity', .12);
  for (let i = 0; i <= 10; i++) g.append('line').attr('x1', p.x + tw / 2 + 30).attr('x2', p.x + tw / 2 + (i % 5 === 0 ? 80 : 56)).attr('y1', p.y - 40 - ((p.h - 80) * i) / 10).attr('y2', p.y - 40 - ((p.h - 80) * i) / 10).attr('stroke', st.fg).attr('stroke-width', 4).attr('stroke-linecap', 'round').attr('stroke-opacity', .8);
  const merc = g.append('rect').attr('x', p.x - 26).attr('width', 52).attr('rx', 26).attr('fill', look.accent);
  g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', br).attr('fill', look.accent);
  const num = text(g, p.x + 190, p.y - p.h / 2 + 20, '0', {size: 260, role: 'head', color: st.fg}, look), lab = text(g, p.x + 196, p.y - p.h / 2 + 90, p.label, {size: 54, role: 'head', color: st.fg}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const q = glide(span(t, p.at, p.rise)), hh = (p.h - 80) * (p.value / 100) * q + 40;
      merc.attr('y', p.y - hh).attr('height', hh + 20); num.text(Math.round(p.value * q) + p.unit); lab.attr('opacity', glide(span(t, p.at + p.rise * .8, .4)));
    },
  };
}
