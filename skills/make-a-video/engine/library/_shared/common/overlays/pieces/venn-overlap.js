import {text, wrap, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// Two translucent circles slide together; where they overlap a gold lens appears with the shared idea in italic serif.
// Props: a, b (circle labels), mid (overlap text), x, y (centre), r, at.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, r: 270, a: 'What you love', b: 'What pays', mid: 'Your work', at: .4};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), R = p.r, off = R * .62, cid = `${st.id}-vn`;
  const ca = g.append('circle').attr('r', R).attr('fill', look.surface).attr('fill-opacity', .85), cb = g.append('circle').attr('r', R).attr('fill', look.surface).attr('fill-opacity', .55);
  st.defs.append('clipPath').attr('id', cid).append('circle').attr('r', R);
  const lens = g.append('g'), lensC = lens.append('circle').attr('r', R).attr('fill', look.accent).attr('clip-path', `url(#${cid})`);
  const ta = text(g, 0, 0, p.a, {size: 44, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic'), tb = text(g, 0, 0, p.b, {size: 44, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
  const tm = text(g, p.x, p.y + 14, p.mid, {size: 46, role: 'head', color: look.ink, anchor: 'middle'}, look);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const q = glide(span(t, p.at, 1)), d = mix(R * 1.6, off, q), l = glide(span(t, p.at + .9, .5));
      ca.attr('cx', p.x - d).attr('cy', p.y); cb.attr('cx', p.x + d).attr('cy', p.y);
      ta.attr('x', p.x - d - R * .5).attr('y', p.y + 18).attr('opacity', 1 - l * .0); tb.attr('x', p.x + d + R * .5).attr('y', p.y + 18);
      lens.attr('opacity', l); lensC.attr('cx', p.x + d).attr('cy', p.y);
      // lens = intersection: clip circle at left centre, fill circle at right centre
      st.defs.select('#' + cid + ' circle').attr('cx', p.x - d).attr('cy', p.y);
      tm.attr('opacity', l).attr('transform', `translate(0 ${(1 - l) * 20})`);
    },
  };
}
