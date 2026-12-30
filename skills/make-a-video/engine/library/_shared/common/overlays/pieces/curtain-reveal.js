import {stage, text, wrap, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// Two pleated curtains part to reveal a lit card on a stage: a warm spotlight cone, a title in big serif and a mono
// folio. Props: title, sub, x, y (stage centre), w, h (opening), open (s when they part), dur (s they take).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 960, w: 940, h: 1180, title: 'And now,', sub: 'the big reveal', open: .7, dur: 1.5};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), x0 = p.x - p.w / 2, y0 = p.y - p.h / 2;
  const cid = `${st.id}-cur`, clip = st.defs.append('clipPath').attr('id', cid); clip.append('rect').attr('x', x0).attr('y', y0).attr('width', p.w).attr('height', p.h).attr('rx', Math.max(look.radius ?? 14, 26));
  const stageG_ = g.append('g').attr('clip-path', `url(#${cid})`);
  stageG_.append('rect').attr('x', x0).attr('y', y0).attr('width', p.w).attr('height', p.h).attr('fill', shade(look.ink, -.6));
  const spot = st.defs.append('radialGradient').attr('id', `${cid}-sp`).attr('cx', .5).attr('cy', .42).attr('r', .6);
  spot.append('stop').attr('offset', 0).attr('stop-color', look.accent).attr('stop-opacity', .55); spot.append('stop').attr('offset', 1).attr('stop-color', look.accent).attr('stop-opacity', 0);
  const lit = stageG_.append('rect').attr('x', x0).attr('y', y0).attr('width', p.w).attr('height', p.h).attr('fill', `url(#${cid}-sp)`);
  const card = stageG_.append('g').attr('transform', `translate(${p.x} ${p.y})`);
  card.append('rect').attr('x', -330).attr('y', -240).attr('width', 660).attr('height', 480).attr('rx', Math.max(look.radius ?? 14, 24)).attr('fill', look.surface).attr('filter', st.lift);
  text(card, -270, -170, 'NO. 05 · PREMIERE', {size: 22, role: 'mono', color: look.dim, weight: 500}, look);
  const lines = wrap(p.title, 560, look, 'head', 120); lines.forEach((ln, i) => text(card, -270, -50 + i * 118, ln, {size: 120, role: 'head', color: look.ink}, look));
  text(card, -270, -50 + lines.length * 118 + 30, p.sub, {size: 64, role: 'head', color: look.accent}, look).style('font-style', 'italic');
  const mkCurtain = side => {
    const c = stageG_.append('g'), w = p.w / 2 + 20, pleats = 9, base = shade(look.ink, -.15), hi = look.dim;
    for (let k = 0; k < pleats; k++) c.append('rect').attr('x', k * w / pleats).attr('y', y0 - 4).attr('width', w / pleats + 1).attr('height', p.h + 8).attr('fill', k % 2 ? base : hi).attr('fill-opacity', k % 2 ? 1 : .88);
    c.append('rect').attr('x', 0).attr('y', y0 - 4).attr('width', w).attr('height', 60).attr('fill', shade(look.ink, -.5)).attr('fill-opacity', .45);
    c.append('rect').attr('x', side < 0 ? w - 10 : 0).attr('y', y0 - 4).attr('width', 10).attr('height', p.h + 8).attr('fill', look.accent).attr('fill-opacity', .8);
    return {c, w};
  };
  const L = mkCurtain(-1), R = mkCurtain(1);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const q = glide(span(t, p.open, p.dur)), w = L.w;
      L.c.attr('transform', `translate(${x0 - mix(0, w * .96, q) - 20} 0)`); R.c.attr('transform', `translate(${x0 + p.w / 2 - 0 + mix(0, w * .96, q)} 0)`);
      L.c.attr('transform', `translate(${x0 + mix(-20, -w, q)} 0)`); R.c.attr('transform', `translate(${x0 + p.w / 2 + mix(0, w - 20, q) + 20 - 20} 0)`);
      card.attr('opacity', glide(span(t, p.open + .4, .6))).attr('transform', `translate(${p.x} ${p.y + (1 - glide(span(t, p.open + .3, .9))) * 60}) scale(${mix(.92, 1, glide(span(t, p.open + .3, .9)))})`);
      lit.attr('opacity', glide(span(t, p.open + .2, .9)));
    },
  };
}
