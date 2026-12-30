import {stage, fade, leave, glide, span} from '../../kit.js';
import {rand, stageG} from './_deck.js';

// A rough marker underline that sweeps left to right under a word, with a thinner second stroke following it.
// Props: x, y (left end), w (length), at, draw (s), width, second (true for the second stroke).
export const meta = {duration: 2, live: true};
export const defaults = {x: 200, y: 1330, w: 680, at: .1, draw: .45, width: 24, second: true, seed: 8};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), r = rand(p.seed * 7919 + 1), d3 = window.d3;
  const stroke = (dy, width, op, col) => {
    const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14; pts.push([p.x + u * p.w + (r() - .5) * 8, p.y + dy + Math.sin(u * 5 + r()) * 6 + (u - .5) * -10 + (r() - .5) * 5]); }
    const id = `${st.id}-u${Math.round(dy)}`, clip = st.defs.append('clipPath').attr('id', id).append('rect').attr('x', p.x - 30).attr('y', p.y - 90).attr('height', 180).attr('width', 0);
    st.root.append('path').attr('d', d3.line().curve(d3.curveBasis)(pts)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', width).attr('stroke-linecap', 'round').attr('opacity', op).attr('clip-path', `url(#${id})`);
    return clip;
  };
  const a = stroke(0, p.width, .92, look.accent), b = p.second ? stroke(30, p.width * .45, .7, look.surface) : null;
  const grp = st.root;
  return {
    seek(t) {
      grp.attr('opacity', fade(t, p.at, .05) * (1 - leave(t, p.life)));
      a.attr('width', (p.w + 60) * glide(span(t, p.at, p.draw)));
      if (b) b.attr('width', (p.w + 60) * glide(span(t, p.at + .14, p.draw * .9)));
    },
  };
}
