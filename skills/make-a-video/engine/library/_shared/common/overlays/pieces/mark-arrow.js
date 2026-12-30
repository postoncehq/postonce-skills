import {stage, fade, leave, span, easeBack} from '../../kit.js';

// A big solid arrow that shoots in from its tail and lands pointing at something on screen (a button, an input, a
// number), then keeps nudging toward it. Shared piece: the theme's accent unless `color` is given; a dark edge and a
// shadow keep it readable on a bright picture. (x1, y1) tail, (x2, y2) tip. Never point at or cross the face.
export const meta = {duration: 2, live: true};
export const defaults = {x1: 540, y1: 260, x2: 540, y2: 700, width: 70, color: '', delay: .05, fly: .35, travel: 260, nudge: 18, beat: .7};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stage(el, look);
  const dx = p.x2 - p.x1, dy = p.y2 - p.y1, L = Math.hypot(dx, dy) || 1, deg = Math.atan2(dy, dx) * 180 / Math.PI;
  const w = p.width / 2, hw = p.width * 1.45, hl = Math.min(p.width * 2.1, L * .6), s = L - hl;
  // drawn along +x from the tail (0, 0) to the tip (L, 0)
  const d = `M0 ${-w}L${s} ${-w}L${s} ${-hw}L${L} 0L${s} ${hw}L${s} ${w}L0 ${w}Z`;
  const turn = st.root.append('g').attr('transform', `translate(${p.x1} ${p.y1}) rotate(${deg})`);
  const g = turn.append('g');
  g.append('path').attr('d', d).attr('fill', p.color || look.accent).attr('stroke', '#121213').attr('stroke-width', Math.max(6, p.width * .12))
    .attr('stroke-linejoin', 'round').attr('paint-order', 'stroke').attr('filter', st.lift);
  return {
    seek(t) {
      const land = easeBack(span(t, p.delay, p.fly)), since = Math.max(0, t - p.delay - p.fly);
      // after landing: a quick push toward the target once every `beat` seconds
      const push = p.nudge * Math.pow(Math.abs(Math.sin(Math.PI * since / p.beat)), 3);
      g.attr('transform', `translate(${-(1 - land) * p.travel + push - p.nudge} 0)`);
      g.attr('opacity', fade(t, p.delay, .1) * (1 - leave(t, p.life)));
    },
  };
}
