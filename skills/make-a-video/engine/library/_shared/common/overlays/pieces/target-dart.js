import {text, fade, leave, glide, span, mix, easeBack, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// A target with ring bands; a dart flies in on an arc and sticks in the bullseye with a wobble, then a ripple and a caption
// follow. Props: label, x, y (centre), r, at.
export const meta = {duration: 3.8, live: true};
export const defaults = {x: 540, y: 1050, r: 300, label: 'Right on target', at: .5};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), R = p.r;
  const tg = g.append('g').attr('transform', `translate(${p.x} ${p.y})`);
  [[1, look.surface], [.74, look.ink], [.5, look.surface], [.28, look.accent], [.1, look.ink]].forEach(([k, c], i) => tg.append('circle').attr('r', R * k).attr('fill', c).attr('fill-opacity', i === 1 ? .55 : 1).attr('filter', i === 0 ? st.lift : null));
  const rip = tg.append('circle').attr('r', R * .1).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 8);
  const dart = g.append('g'), body = dart.append('g'); body.append('path').attr('d', 'M0 0L-150 -14L-150 14Z').attr('fill', look.surface); body.append('path').attr('d', 'M-150 0L-230 -50L-190 0L-230 50Z').attr('fill', look.accent); body.append('path').attr('d', 'M0 0L30 0').attr('stroke', look.ink);
  const lab = text(g, p.x, p.y + R + 160, p.label, {size: 90, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const q = span(t, p.at, .45), e = q * q, sx = p.x - 700, sy = p.y - 500, x = mix(sx, p.x, e), y = mix(sy, p.y, e) - Math.sin(q * Math.PI) * 120, wob = t > p.at + .45 ? Math.sin((t - p.at - .45) * 40) * Math.exp(-(t - p.at - .45) * 7) * 6 : 0;
      dart.attr('transform', `translate(${x} ${y}) rotate(${mix(-18, 27, q) + wob})`).attr('opacity', span(t, p.at - .05, .05));
      const rq = span(t, p.at + .45, .7); rip.attr('r', R * (.1 + rq * .9)).attr('opacity', rq > 0 ? 1 - rq : 0);
      tg.attr('transform', `translate(${p.x} ${p.y}) scale(${1 + (t > p.at + .45 ? Math.sin(span(t, p.at + .45, .3) * Math.PI) * .03 : 0)})`); lab.attr('opacity', glide(span(t, p.at + .6, .4)));
    },
  };
}
