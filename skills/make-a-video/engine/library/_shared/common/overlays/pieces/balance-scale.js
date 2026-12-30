import {stage, text, wrap, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A balance: a beam on a pillar with a pan hanging from each end. Weight blocks drop onto the pans and the beam tips
// toward the heavier side with a small overshoot. Props: left {label, weight}, right {label, weight} (weight 1-5 blocks),
// x, y (pivot), beam (half length), drop (s per block), at.
export const meta = {duration: 4.2, live: true};
export const defaults = {x: 540, y: 1000, beam: 340, left: {label: 'Effort', weight: 1}, right: {label: 'Result', weight: 3}, drop: .35, at: .4};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), lw = Math.max(1, Math.min(5, p.left.weight)), rw = Math.max(1, Math.min(5, p.right.weight)), tilt = Math.max(-16, Math.min(16, (rw - lw) * 6));
  g.append('rect').attr('x', p.x - 22).attr('y', p.y).attr('width', 44).attr('height', 470).attr('rx', 14).attr('fill', look.surface).attr('filter', st.lift);
  g.append('rect').attr('x', p.x - 150).attr('y', p.y + 450).attr('width', 300).attr('height', 40).attr('rx', 20).attr('fill', look.surface).attr('filter', st.lift);
  const beam = g.append('g'); beam.append('rect').attr('x', -p.beam).attr('y', -12).attr('width', p.beam * 2).attr('height', 24).attr('rx', 12).attr('fill', look.accent).attr('filter', st.lift);
  const pan = (side, side_) => {
    const c = g.append('g'), w = 250, blocks = c.append('g');
    c.append('path').attr('d', `M0 0L${-w / 2 + 14} 118M0 0L${w / 2 - 14} 118`).attr('stroke', look.accent).attr('stroke-width', 4).attr('fill', 'none').attr('stroke-linecap', 'round');
    c.append('path').attr('d', `M${-w / 2} 118H${w / 2}Q${w / 2 - 22} 168 0 168Q${-w / 2 + 22} 168 ${-w / 2} 118Z`).attr('fill', look.surface).attr('filter', st.lift);
    text(c, 0, 232, side.label, {size: 54, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
    const n = Math.max(1, Math.min(5, side.weight)), items = [];
    for (let i = 0; i < n; i++) items.push(blocks.append('rect').attr('x', -50).attr('y', 118 - 50 * (i + 1) - 4 * i).attr('width', 100).attr('height', 50).attr('rx', 10).attr('fill', i % 2 ? look.dim : look.ink).attr('stroke', look.accent).attr('stroke-opacity', .6).attr('stroke-width', 2.5));
    return {c, items};
  };
  const L = pan(p.left), R = pan(p.right);
  g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', 30).attr('fill', look.ink).attr('stroke', look.accent).attr('stroke-width', 8);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const tipAt = p.at + Math.max(lw, rw) * p.drop + .15, ang = tilt * easeBack(span(t, tipAt, .9)), rad = ang * Math.PI / 180, ex = Math.cos(rad) * p.beam, ey = Math.sin(rad) * p.beam;
      beam.attr('transform', `translate(${p.x} ${p.y}) rotate(${ang})`);
      L.c.attr('transform', `translate(${p.x - ex} ${p.y - ey})`); R.c.attr('transform', `translate(${p.x + ex} ${p.y + ey})`);
      [L, R].forEach(side => side.items.forEach((b, i) => { const q = easeBack(span(t, p.at + i * p.drop, .4)); b.attr('transform', `translate(0 ${(1 - Math.min(1, q)) * -420})`).attr('opacity', q > 0 ? 1 : 0); }));
    },
  };
}
