import {stage, card, text, measure, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// A target-style callout: a dot with a pulse ring at (x, y), a thin line that bends out to the side, and a label card
// that slides along it. Props: x, y (the point), side ('right' | 'left'), rise (px the line climbs), run (px it runs
// out), title, sub, at.
export const meta = {duration: 3, live: true};
export const defaults = {x: 330, y: 1320, side: 'right', rise: 120, run: 260, title: 'This part', sub: 'is what matters', at: .1};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), dir = p.side === 'left' ? -1 : 1;
  const ex = p.x + dir * 70, ey = p.y - p.rise, fx = ex + dir * p.run;
  const tw = Math.max(measure(p.title, look, 'head', 44), measure(p.sub, look, 'body', 32)), cw = tw + 88, ch = 150, cx = dir > 0 ? fx : fx - cw;
  const line = g.append('path').attr('d', `M${p.x} ${p.y}L${ex} ${ey}L${fx} ${ey}`).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 5).attr('stroke-linejoin', 'round');
  const L = line.node().getTotalLength(); line.attr('stroke-dasharray', `${L} ${L}`);
  const pulse = g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 4);
  g.append('circle').attr('cx', p.x).attr('cy', p.y).attr('r', 14).attr('fill', look.accent);
  const box = g.append('g'); card(box, st, 0, 0, cw, ch);
  text(box, 44, 64, p.title, {size: 44, role: 'head', color: look.ink}, look); text(box, 44, 112, p.sub, {size: 32, color: look.dim}, look);
  return {
    seek(t) {
      const q = glide(span(t, p.at + .1, .5)), c = glide(span(t, p.at + .45, .4));
      g.attr('opacity', fade(t, p.at, .1) * (1 - leave(t, p.life)));
      line.attr('stroke-dashoffset', L * (1 - q));
      const k = (t * .9) % 1; pulse.attr('r', 14 + k * 40).attr('opacity', (1 - k) * .8);
      box.attr('transform', `translate(${cx + dir * (1 - c) * -40} ${ey - ch / 2}) scale(${mix(.9, 1, c)})`).attr('opacity', c);
    },
  };
}
