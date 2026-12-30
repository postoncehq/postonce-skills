import {stage, text, wrap, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// A ticket slides in, then its stub tears off along the perforation and flies away while the main part stays. Props:
// title, sub, admit (small mono line), x, y (centre), w, h, tear (s when the stub goes).
export const meta = {duration: 3.8, live: true};
export const defaults = {x: 540, y: 1130, w: 900, h: 340, title: 'Your seat', sub: 'is saved', admit: 'ADMIT ONE · NO. 05', tear: 1.6};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), W = p.w, H = p.h, R = 26, nr = 26, perf = W * .26;
  const x0 = -W / 2, x1 = W / 2, y0 = -H / 2, y1 = H / 2, px = x1 - perf;
  const d = `M${x0 + R} ${y0}H${px - nr}A${nr} ${nr} 0 0 0 ${px + nr} ${y0}H${x1 - R}Q${x1} ${y0} ${x1} ${y0 + R}V${y1 - R}Q${x1} ${y1} ${x1 - R} ${y1}H${px + nr}A${nr} ${nr} 0 0 0 ${px - nr} ${y1}H${x0 + R}Q${x0} ${y1} ${x0} ${y1 - R}V${y0 + R}Q${x0} ${y0} ${x0 + R} ${y0}Z`;
  const part = (id, keepLeft) => {
    const grp = g.append('g'), cid = `${st.id}-${id}`;
    st.defs.append('clipPath').attr('id', cid).append('rect').attr('x', keepLeft ? x0 - 20 : px).attr('y', y0 - 20).attr('width', keepLeft ? px - x0 + 20 : x1 - px + 20).attr('height', H + 40);
    const c = grp.append('g').attr('clip-path', `url(#${cid})`);
    c.append('path').attr('d', d).attr('fill', look.surface).attr('filter', st.lift);
    return {grp, c};
  };
  const main = part('m', true), stub = part('s', false);
  main.c.append('rect').attr('x', x0 + 22).attr('y', y0 + 22).attr('width', px - x0 - 22 - nr - 14).attr('height', H - 44).attr('rx', 14).attr('fill', 'none').attr('stroke', look.line).attr('stroke-width', 2);
  text(main.c, x0 + 56, y0 + 74, p.admit, {size: 22, role: 'mono', color: look.dim, weight: 500}, look);
  text(main.c, x0 + 56, y0 + 190, p.title, {size: 112, role: 'head', color: look.ink}, look);
  text(main.c, x0 + 56, y0 + 262, p.sub, {size: 64, role: 'head', color: look.accent}, look).style('font-style', 'italic');
  stub.c.append('rect').attr('x', px + 24).attr('y', y0 + 24).attr('width', perf - 48).attr('height', H - 48).attr('rx', 14).attr('fill', look.accent).attr('fill-opacity', .22);
  const label = stub.c.append('g').attr('transform', `translate(${px + perf / 2 + 8} 0) rotate(-90)`); text(label, 0, 14, 'NO. 05', {size: 56, role: 'head', color: look.ink, anchor: 'middle'}, look);
  g.append('line').attr('x1', px).attr('x2', px).attr('y1', y0 + nr + 8).attr('y2', y1 - nr - 8).attr('stroke', look.line).attr('stroke-width', 3).attr('stroke-dasharray', '3 14').attr('stroke-linecap', 'round');
  const perfLine = g.select('line:last-child');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const into = glide(span(t, 0, .7)), q = glide(span(t, p.tear, .7));
      g.attr('transform', `translate(${p.x} ${p.y + (1 - into) * 600}) rotate(${mix(-5, -2, into)})`);
      stub.grp.attr('transform', `translate(${px + mix(0, 420, q)} ${mix(0, -260, q * q)}) rotate(${mix(0, 24, q)}) translate(${-px} 0)`).attr('opacity', 1 - span(t, p.tear + .45, .35));
      perfLine.attr('opacity', 1 - q);
    },
  };
}
