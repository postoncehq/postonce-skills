import {stage, text, fade, leave, glide, span} from '../../kit.js';
import {stageG} from './_deck.js';

// A ring that fills to a value while the number in the middle counts up, with a label under it and tick marks that light
// up as it passes them. Props: x, y (centre), r, value (0-100), suffix, label, thickness, at, fill (s).
export const meta = {duration: 3, live: true};
export const defaults = {x: 540, y: 1180, r: 220, value: 72, suffix: '%', label: 'of the way there', thickness: 34, at: .2, fill: 1.4};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), C = 2 * Math.PI * p.r, share = Math.min(1, p.value / 100);
  g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', p.r + p.thickness * 1.2).attr('fill', look.surface).attr('fill-opacity', .85).attr('filter', st.lift);
  g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', p.r).attr('fill', 'none').attr('stroke', look.line).attr('stroke-width', p.thickness).attr('opacity', .6);
  const ticks = Array.from({length: 40}, (_, i) => {
    const a = i / 40 * Math.PI * 2 - Math.PI / 2, r1 = p.r + p.thickness * .75, r2 = r1 + 16;
    return g.append('line').attr('x1', p.x + Math.cos(a) * r1).attr('y1', p.y + Math.sin(a) * r1).attr('x2', p.x + Math.cos(a) * r2).attr('y2', p.y + Math.sin(a) * r2).attr('stroke', look.accent).attr('stroke-width', 4).attr('stroke-linecap', 'round');
  });
  const arc = g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', p.r).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', p.thickness).attr('stroke-linecap', 'round').attr('transform', `rotate(-90 ${p.x} ${p.y})`).attr('stroke-dasharray', `0 ${C}`);
  const num = text(g, p.x, p.y + 38, '', {size: 120, role: 'head', color: look.ink, anchor: 'middle'}, look);
  text(g, p.x, p.y + p.r + p.thickness * 1.2 + 70, p.label, {size: 44, role: 'head', color: st.fg, anchor: 'middle'}, look);
  return {
    seek(t) {
      const q = glide(span(t, p.at, p.fill)), len = C * share * q;
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      arc.attr('stroke-dasharray', `${Math.max(.01, len)} ${C}`).attr('opacity', q > 0 ? 1 : 0);
      ticks.forEach((tk, i) => tk.attr('opacity', i / 40 <= share * q ? .95 : .15));
      num.text(`${Math.round(p.value * q)}${p.suffix}`);
    },
  };
}
