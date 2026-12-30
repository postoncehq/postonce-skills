import {stage, text, wrap, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// A record slides out of its sleeve and spins while a tonearm swings down onto it; the label carries a title and an
// artist line. Props: title, artist, x, y (record centre), r, rpm (turns per minute), at.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1130, r: 300, title: 'Side A', artist: 'THE EPISODE', rpm: 45, at: .5};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), base = shade(look.ink, -.6);
  const sleeve = g.append('g'); sleeve.append('rect').attr('x', p.x - p.r - 40).attr('y', p.y - p.r - 40).attr('width', p.r * 2 + 80).attr('height', p.r * 2 + 80).attr('rx', Math.max(look.radius ?? 14, 20)).attr('fill', look.surface).attr('filter', st.lift);
  text(sleeve, p.x - p.r - 6, p.y + p.r + 8, p.title.toUpperCase(), {size: 24, role: 'mono', color: look.dim, weight: 500}, look);
  const disc = g.append('g').attr('transform', `translate(${p.x} ${p.y})`), spin = disc.append('g');
  spin.append('circle').attr('r', p.r).attr('fill', base).attr('filter', st.lift);
  for (let k = 1; k <= 9; k++) spin.append('circle').attr('r', p.r * (.4 + k * .063)).attr('fill', 'none').attr('stroke', look.surface).attr('stroke-opacity', .07 + (k % 3) * .02).attr('stroke-width', 2);
  spin.append('circle').attr('r', p.r * .34).attr('fill', look.accent);
  const lines = wrap(p.title, p.r * .5, look, 'head', 44); lines.forEach((ln, i) => text(spin, 0, -6 + (i - (lines.length - 1) / 2) * 46, ln, {size: 44, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic'));
  text(spin, 0, p.r * .34 - 30, p.artist, {size: 16, role: 'mono', color: look.ink, anchor: 'middle', weight: 500}, look);
  spin.append('circle').attr('r', 9).attr('fill', base);
  disc.append('path').attr('d', `M${-p.r * .7} ${-p.r * .5}A${p.r * .85} ${p.r * .85} 0 0 1 ${p.r * .3} ${-p.r * .8}`).attr('fill', 'none').attr('stroke', '#fff').attr('stroke-opacity', .12).attr('stroke-width', 14).attr('stroke-linecap', 'round');
  const arm = g.append('g').attr('transform', `translate(${p.x + p.r * 1.05} ${p.y - p.r * 1.0})`), len = p.r * 1.25;
  arm.append('circle').attr('r', 36).attr('fill', look.surface).attr('filter', st.lift); arm.append('circle').attr('r', 14).attr('fill', look.accent);
  const bar = arm.append('g'); bar.append('line').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', len).attr('stroke', look.surface).attr('stroke-width', 12).attr('stroke-linecap', 'round'); bar.append('rect').attr('x', -18).attr('y', len - 6).attr('width', 36).attr('height', 64).attr('rx', 10).attr('fill', look.accent);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const out = glide(span(t, .15, .8)), drop = glide(span(t, p.at + .5, .9));
      disc.attr('transform', `translate(${p.x + mix(0, p.r * .55, 1 - out) * -1 + mix(p.r * .62, 0, out)} ${p.y})`);
      spin.attr('transform', `rotate(${Math.max(0, t - .6) * p.rpm * 6})`);
      arm.attr('transform', `translate(${p.x + p.r * 1.05} ${p.y - p.r * 1.0})`); bar.attr('transform', `rotate(${mix(38, 12, drop)})`);
    },
  };
}
