import {stage, text, fade, leave, glide, span} from '../../kit.js';
import {rand, stageG} from './_deck.js';

// A hand-drawn curved arrow that draws itself from (x1, y1) to (x2, y2), then its head flicks in. Optional `label` at
// the start. Props: x1, y1, x2, y2, bend (px the curve bows; negative bows the other way), label, at, draw (s), width.
export const meta = {duration: 2.4, live: true};
export const defaults = {x1: 250, y1: 1500, x2: 700, y2: 1230, bend: 140, label: '', at: .1, draw: .7, width: 10, seed: 4};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), r = rand(p.seed * 7919 + 1), d3 = window.d3;
  const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2, dx = p.x2 - p.x1, dy = p.y2 - p.y1, len = Math.hypot(dx, dy) || 1;
  const cx = mx - dy / len * p.bend, cy = my + dx / len * p.bend, pts = [];
  for (let i = 0; i <= 36; i++) {
    const u = i / 36, a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u, j = Math.sin(u * Math.PI) * 5;
    pts.push([a * p.x1 + b * cx + c * p.x2 + (r() - .5) * j, a * p.y1 + b * cy + c * p.y2 + (r() - .5) * j]);
  }
  const g = st.root.append('g').attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', p.width).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
  const shaft = g.append('path').attr('d', d3.line().curve(d3.curveCatmullRom)(pts)), L = shaft.node().getTotalLength();
  shaft.attr('stroke-dasharray', `${L} ${L}`);
  const [px, py] = pts[pts.length - 6], [qx, qy] = pts[pts.length - 1], ang = Math.atan2(qy - py, qx - px), hl = 62;
  const head = [-.5, .5].map(s => g.append('path').attr('d', `M${qx} ${qy}L${qx - Math.cos(ang + s) * hl} ${qy - Math.sin(ang + s) * hl}`));
  const hl2 = head.map(h => { const n = h.node().getTotalLength(); h.attr('stroke-dasharray', `${n} ${n}`); return n; });
  const note = p.label ? text(st.root.append('g'), p.x1, p.y1 + 70, p.label, {size: 54, role: 'head', color: st.fg, anchor: 'middle'}, look) : null;
  return {
    seek(t) {
      const q = glide(span(t, p.at, p.draw)), k = glide(span(t, p.at + p.draw * .85, .22)), o = fade(t, p.at, .05) * (1 - leave(t, p.life));
      shaft.attr('stroke-dashoffset', L * (1 - q)); head.forEach((h, i) => h.attr('stroke-dashoffset', hl2[i] * (1 - k)));
      g.attr('opacity', o);
      if (note) note.attr('opacity', fade(t, p.at + .1, .3) * (1 - leave(t, p.life)));
    },
  };
}
