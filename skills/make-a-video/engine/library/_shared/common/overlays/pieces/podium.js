import {text, wrap, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A three-step podium rises: second, third, then first (gold, tallest) with a word on each and a small crown mark over
// the winner. Props: first, second, third (strings), x, y (base centre), w, h.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1400, w: 280, h: 200, first: 'Clarity', second: 'Speed', third: 'Polish'};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), r = Math.max((look.radius ?? 14) * .6, 12);
  const defs = [{s: p.second, pos: -1, hh: p.h * 1.5, n: 2, at: .3}, {s: p.third, pos: 1, hh: p.h, n: 3, at: .7}, {s: p.first, pos: 0, hh: p.h * 2.1, n: 1, at: 1.1}];
  const bars = defs.map(d => {
    const c = g.append('g'), win = d.n === 1;
    c.append('rect').attr('x', -p.w / 2).attr('y', -d.hh).attr('width', p.w).attr('height', d.hh).attr('rx', r).attr('fill', win ? look.accent : look.surface).attr('filter', st.lift);
    text(c, 0, -d.hh + 110, String(d.n), {size: 120, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
    text(c, 0, -d.hh - 30, d.s, {size: 54, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
    if (win) c.append('path').attr('d', 'M-42 -' + (d.hh + 100) + 'L-42 -' + (d.hh + 150) + 'L-20 -' + (d.hh + 124) + 'L0 -' + (d.hh + 160) + 'L20 -' + (d.hh + 124) + 'L42 -' + (d.hh + 150) + 'L42 -' + (d.hh + 100) + 'Z').attr('fill', look.accent);
    return {c, x: p.x + d.pos * (p.w + 14), hh: d.hh, at: d.at};
  });
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .15) * (1 - leave(t, p.life)));
      bars.forEach(({c, x, hh, at}) => { const q = easeBack(span(t, at, .5)); c.attr('transform', `translate(${x} ${p.y + (1 - Math.min(1, q)) * hh}) scale(1 ${Math.max(.001, q)})`).attr('opacity', span(t, at, .1)); });
    },
  };
}
