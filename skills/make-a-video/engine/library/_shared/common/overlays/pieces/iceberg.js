import {text, wrap, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// An iceberg: the small tip above a waterline holds the visible thing and the huge hidden mass below it holds what is
// really going on; the camera slides down to reveal it. Props: tip, hidden (strings), x, y (waterline), w, at.
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 880, w: 640, tip: 'What people see', hidden: 'What it really takes', at: 1};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), W = p.w;
  const sea = g.append('g'), ice = g.append('g');
  sea.append('rect').attr('x', 0).attr('y', p.y).attr('width', 1080).attr('height', 1000).attr('fill', look.ink).attr('fill-opacity', .28);
  sea.append('path').attr('d', `M0 ${p.y}Q135 ${p.y - 18} 270 ${p.y}T540 ${p.y}T810 ${p.y}T1080 ${p.y}`).attr('fill', 'none').attr('stroke', look.surface).attr('stroke-opacity', .7).attr('stroke-width', 6).attr('stroke-linecap', 'round');
  ice.append('path').attr('d', `M${p.x - 120} ${p.y}L${p.x - 30} ${p.y - 230}L${p.x + 40} ${p.y - 150}L${p.x + 100} ${p.y - 260}L${p.x + 170} ${p.y}Z`).attr('fill', look.surface).attr('filter', st.lift).attr('stroke-linejoin', 'round');
  ice.append('path').attr('d', `M${p.x - 120} ${p.y}L${p.x + 170} ${p.y}L${p.x + W / 2} ${p.y + 260}L${p.x + W * .38} ${p.y + 600}L${p.x - W * .05} ${p.y + 760}L${p.x - W * .4} ${p.y + 560}L${p.x - W / 2} ${p.y + 240}Z`).attr('fill', look.accent).attr('fill-opacity', .88).attr('stroke-linejoin', 'round');
  const tl = text(g, p.x + 220, p.y - 110, p.tip, {size: 54, role: 'head', color: st.fg}, look).style('font-style', 'italic');
  const hl = wrap(p.hidden, W * .7, look, 'head', 80), ht = hl.map((ln, i) => text(ice, p.x - W * .02, p.y + 330 + i * 86 - (hl.length - 1) * 43, ln, {size: 80, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic'));
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const d = glide(span(t, p.at, 1.2)), rise = glide(span(t, 0, .6));
      g.attr('transform', `translate(0 ${-d * 280 + (1 - rise) * 200})`); tl.attr('opacity', 1 - d * .5); ht.forEach(h => h.attr('opacity', glide(span(t, p.at + .8, .5))));
    },
  };
}
