import {stage, text, wrap, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// An envelope slides in, its flap opens and a letter rises out and settles in front with a title and a short line.
// Props: title, sub, x, y (envelope centre), w, h, open (s when the flap opens).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1250, w: 760, h: 480, title: 'You have mail', sub: 'a note, just for you', open: .8};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), W = p.w, H = p.h, r = Math.max(look.radius ?? 14, 20), body = shade(look.surface, -.1), flap = shade(look.surface, -.18);
  const env = g.append('g');
  env.append('rect').attr('x', -W / 2).attr('y', -H / 2).attr('width', W).attr('height', H).attr('rx', r).attr('fill', body).attr('filter', st.lift);
  const flapG = env.append('g').attr('transform', `translate(0 ${-H / 2})`); flapG.append('path').attr('d', `M${-W / 2} 0L0 ${H * .58}L${W / 2} 0Z`).attr('fill', flap).attr('stroke', look.line).attr('stroke-width', 2).attr('stroke-linejoin', 'round');
  const letter = g.append('g'), lw = W - 120, lh = H + 260;
  letter.append('rect').attr('x', -lw / 2).attr('y', -lh / 2).attr('width', lw).attr('height', lh).attr('rx', r * .8).attr('fill', look.surface).attr('filter', st.lift);
  text(letter, -lw / 2 + 46, -lh / 2 + 56, 'NO. 05 · LETTER', {size: 20, role: 'mono', color: look.dim, weight: 500}, look);
  const lines = wrap(p.title, lw - 92, look, 'head', 86); lines.forEach((ln, i) => text(letter, -lw / 2 + 46, -lh / 2 + 150 + i * 88, ln, {size: 86, role: 'head', color: look.ink}, look));
  text(letter, -lw / 2 + 46, -lh / 2 + 150 + lines.length * 88 + 20, p.sub, {size: 48, role: 'head', color: look.accent}, look).style('font-style', 'italic');
  const front = g.append('g'); front.append('path').attr('d', `M${-W / 2} ${-H / 2 + r}L${-W / 2} ${H / 2 - r}Q${-W / 2} ${H / 2} ${-W / 2 + r} ${H / 2}L${W / 2 - r} ${H / 2}Q${W / 2} ${H / 2} ${W / 2} ${H / 2 - r}L${W / 2} ${-H / 2 + r}L0 ${H * .08}Z`).attr('fill', body).attr('stroke', look.line).attr('stroke-width', 2).attr('stroke-linejoin', 'round');
  front.append('circle').attr('cx', 0).attr('cy', H * .1).attr('r', 26).attr('fill', look.accent);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const into = glide(span(t, 0, .6)), open = glide(span(t, p.open, .5)), rise = glide(span(t, p.open + .4, .9));
      g.attr('transform', `translate(${p.x} ${p.y + (1 - into) * 500})`);
      flapG.attr('transform', `translate(0 ${-H / 2}) scale(1 ${mix(1, -1, open)})`);
      letter.attr('transform', `translate(0 ${mix(0, -H * .85, rise)}) scale(${mix(1, 1.04, rise)})`);
      front.select('circle').attr('opacity', 1 - open);
      env.attr('opacity', 1);
    },
  };
}
