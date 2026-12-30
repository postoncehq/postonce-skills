import {text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A stopwatch: the hand sweeps once round while a mono digital time counts up, then the watch clicks off on `time` and
// a gold arc marks the elapsed part. Props: time (seconds shown), label, x, y (centre), r, at, run (s).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, r: 280, time: 30, label: 'is all it takes', at: .4, run: 2.2};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), R = p.r, w = g.append('g').attr('transform', `translate(${p.x} ${p.y})`);
  w.append('rect').attr('x', -34).attr('y', -R - 70).attr('width', 68).attr('height', 56).attr('rx', 14).attr('fill', look.surface);
  w.append('rect').attr('x', -16).attr('y', -R - 24).attr('width', 32).attr('height', 40).attr('fill', look.surface);
  w.append('circle').attr('r', R).attr('fill', look.surface).attr('filter', st.lift); w.append('circle').attr('r', R - 22).attr('fill', 'none').attr('stroke', look.line).attr('stroke-width', 3);
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2 - Math.PI / 2, big = i % 5 === 0; w.append('line').attr('x1', Math.cos(a) * (R - 34)).attr('y1', Math.sin(a) * (R - 34)).attr('x2', Math.cos(a) * (R - (big ? 68 : 52))).attr('y2', Math.sin(a) * (R - (big ? 68 : 52))).attr('stroke', look.ink).attr('stroke-width', big ? 6 : 3).attr('stroke-linecap', 'round'); }
  const arc = w.append('path').attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 16).attr('stroke-linecap', 'round').attr('transform', 'rotate(-90)');
  const hand = w.append('g'); hand.append('line').attr('y1', 30).attr('y2', -R + 70).attr('stroke', look.ink).attr('stroke-width', 8).attr('stroke-linecap', 'round'); hand.append('circle').attr('r', 16).attr('fill', look.accent);
  const num = text(g, p.x, p.y + R + 170, '0.0', {size: 170, role: 'mono', color: st.fg, anchor: 'middle', weight: 500}, look), lab = text(g, p.x, p.y + R + 250, p.label, {size: 54, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const q = glide(span(t, p.at, p.run)), a = q * Math.PI * 2 * (p.time / 60) * 2 * .5 * (60 / p.time) * (p.time / 60) , ang = q * (p.time / 60) * 360;
      hand.attr('transform', `rotate(${ang})`);
      const rad = ang * Math.PI / 180, x = Math.cos(rad) * (R - 22), y = Math.sin(rad) * (R - 22);
      arc.attr('d', ang < .5 ? '' : `M${R - 22} 0A${R - 22} ${R - 22} 0 ${ang > 180 ? 1 : 0} 1 ${x} ${y}`);
      num.text((p.time * q).toFixed(1)); w.attr('transform', `translate(${p.x} ${p.y}) scale(${1 + (q >= 1 ? Math.sin(span(t, p.at + p.run, .3) * Math.PI) * .05 : 0)})`);
      lab.attr('opacity', glide(span(t, p.at + p.run, .4)));
    },
  };
}
