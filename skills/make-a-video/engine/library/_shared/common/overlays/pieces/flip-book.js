import {text, wrap, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// A closed book lands, its cover swings open and the first page shows a title and a line. Props: title, sub, cover (cover
// text), x, y (book centre), w, h, open (s).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, w: 520, h: 700, cover: 'The Guide', title: 'Chapter one', sub: 'where it starts', open: 1};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), W = p.w, H = p.h, r = Math.max((look.radius ?? 14) * .6, 10);
  const root = g.append('g');
  const page = root.append('g'); page.append('rect').attr('x', 0).attr('y', -H / 2).attr('width', W).attr('height', H).attr('rx', r).attr('fill', look.surface).attr('filter', st.lift);
  text(page, 44, -H / 2 + 60, 'NO. 01', {size: 22, role: 'mono', color: look.dim, weight: 500}, look);
  const lines = wrap(p.title, W - 88, look, 'head', 84); lines.forEach((ln, i) => text(page, 44, -H / 2 + 200 + i * 88, ln, {size: 84, role: 'head', color: look.ink}, look));
  text(page, 44, -H / 2 + 220 + lines.length * 88, p.sub, {size: 50, role: 'head', color: look.accent}, look).style('font-style', 'italic');
  for (let i = 0; i < 5; i++) page.append('line').attr('x1', 44).attr('x2', W - 44 - (i % 2) * 90).attr('y1', H / 2 - 220 + i * 34).attr('y2', H / 2 - 220 + i * 34).attr('stroke', look.line).attr('stroke-width', 3).attr('stroke-linecap', 'round');
  const back = root.append('rect').attr('x', -W).attr('y', -H / 2).attr('width', W).attr('height', H).attr('rx', r).attr('fill', shade(look.surface, -.08)).attr('opacity', 0);
  const cover = root.append('g'); const cv = cover.append('g');
  cv.append('rect').attr('x', 0).attr('y', -H / 2).attr('width', W).attr('height', H).attr('rx', r).attr('fill', look.accent).attr('filter', st.lift);
  cv.append('rect').attr('x', 26).attr('y', -H / 2 + 26).attr('width', W - 52).attr('height', H - 52).attr('rx', r * .7).attr('fill', 'none').attr('stroke', look.ink).attr('stroke-opacity', .35).attr('stroke-width', 3);
  const cl = wrap(p.cover, W - 120, look, 'head', 88); cl.forEach((ln, i) => text(cv, W / 2, -20 + (i - (cl.length - 1) / 2) * 92, ln, {size: 88, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic'));
  root.append('rect').attr('x', -10).attr('y', -H / 2).attr('width', 20).attr('height', H).attr('fill', shade(look.accent, -.3));
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const into = glide(span(t, 0, .6)), o = glide(span(t, p.open, .9)), ang = o * 178, c = Math.cos(ang * Math.PI / 180);
      root.attr('transform', `translate(${p.x - W / 2 + mix(0, -W / 2, o) * .5 + 0} ${p.y + (1 - into) * 500})`);
      cover.attr('transform', `scale(${c} 1)`); cv.attr('opacity', ang < 90 ? 1 : 0); back.attr('opacity', ang >= 90 ? 1 : 0);
      back.attr('x', -W * (-c)).attr('width', W * 0 + 0.01);
      if (ang >= 90) back.attr('opacity', 0);
    },
  };
}
