import {stage, text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A half-circle gauge: tick marks, a filling arc and a needle that swings up with a small overshoot and settles on
// `value`. Props: value (0-100), label, unit, x, y (hub), r, at, swing (s). The default value is illustrative.
export const meta = {duration: 3.4, live: true};
export const defaults = {x: 540, y: 1260, r: 330, value: 72, unit: '%', label: 'of the way there', at: .3, swing: 1.4};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), d3 = window.d3, A0 = -Math.PI, A1 = 0;
  const pt = (a, rad) => [p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad];
  const face = g.append('g');
  face.append('path').attr('d', `M${p.x - p.r - 56} ${p.y + 70}L${p.x - p.r - 56} ${p.y}A${p.r + 56} ${p.r + 56} 0 0 1 ${p.x + p.r + 56} ${p.y}L${p.x + p.r + 56} ${p.y + 70}Q${p.x} ${p.y + 110} ${p.x - p.r - 56} ${p.y + 70}Z`).attr('fill', look.surface).attr('filter', st.lift);
  const arcGen = d3.arc().innerRadius(p.r - 30).outerRadius(p.r).startAngle(-Math.PI / 2).cornerRadius(15);
  face.append('path').attr('transform', `translate(${p.x} ${p.y})`).attr('d', arcGen.endAngle(Math.PI / 2)()).attr('fill', look.line).attr('fill-opacity', .45);
  const fill = face.append('path').attr('transform', `translate(${p.x} ${p.y})`).attr('fill', look.accent);
  for (let i = 0; i <= 20; i++) { const a = A0 + i / 20 * Math.PI, [x1, y1] = pt(a, p.r - 44), [x2, y2] = pt(a, p.r - (i % 5 ? 60 : 78)); face.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).attr('stroke', look.ink).attr('stroke-width', i % 5 ? 3 : 5).attr('stroke-linecap', 'round').attr('stroke-opacity', .7); }
  [[0, '0'], [.5, '50'], [1, '100']].forEach(([u, s]) => { const [x, y] = pt(A0 + u * Math.PI, p.r - 120); text(face, x, y + 10, s, {size: 28, role: 'mono', color: look.dim, anchor: 'middle', weight: 500}, look); });
  const needle = g.append('g'); needle.append('path').attr('d', `M-10 0L0 ${-(p.r - 60)}L10 0Z`).attr('fill', look.ink).attr('filter', st.lift);
  g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', 26).attr('fill', look.ink); g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', 9).attr('fill', look.accent);
  const num = text(g, p.x, p.y + 330, '', {size: 150, role: 'head', color: st.fg, anchor: 'middle'}, look);
  text(g, p.x, p.y + 410, p.label, {size: 50, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const q = easeBack(span(t, p.at, p.swing)), v = Math.max(0, p.value * q), ang = -90 + (v / 100) * 180;
      needle.attr('transform', `translate(${p.x} ${p.y}) rotate(${ang})`);
      fill.attr('d', arcGen.endAngle(-Math.PI / 2 + Math.min(1, Math.max(0, v / 100)) * Math.PI)());
      num.text(`${Math.round(Math.min(p.value, v))}${p.unit}`);
    },
  };
}
