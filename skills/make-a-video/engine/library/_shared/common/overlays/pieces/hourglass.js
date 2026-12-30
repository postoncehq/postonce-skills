import {stage, text, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// An hourglass: sand runs from the top bulb through the neck into the bottom one, then the glass flips. Props: label,
// x, y (centre), h (glass height), w, fall (s the sand takes), flip (true: it turns over at the end).
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 1100, h: 640, w: 360, label: 'Time is running', fall: 2.6, flip: true};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), H = p.h, W = p.w, h2 = H / 2, neck = 14;
  const glass = g.append('g'), flipG = glass.append('g');
  const half = (s) => `M${-W / 2} ${s * -h2}L${W / 2} ${s * -h2}C${W / 2} ${s * -h2 * .18} ${neck} ${s * -h2 * .28} ${neck} 0L${-neck} 0C${-neck} ${s * -h2 * .28} ${-W / 2} ${s * -h2 * .18} ${-W / 2} ${s * -h2}Z`;
  const outline = `${half(1)} ${half(-1)}`;
  flipG.append('path').attr('d', outline).attr('fill', look.surface).attr('fill-opacity', .18).attr('stroke', look.surface).attr('stroke-opacity', .8).attr('stroke-width', 5).attr('stroke-linejoin', 'round');
  const cid = `${st.id}-hg`; st.defs.append('clipPath').attr('id', cid).append('path').attr('d', outline);
  const sand = flipG.append('g').attr('clip-path', `url(#${cid})`);
  const topS = sand.append('rect').attr('x', -W / 2).attr('fill', look.accent), botS = sand.append('rect').attr('x', -W / 2).attr('width', W).attr('fill', look.accent), stream = sand.append('rect').attr('x', -3).attr('width', 6).attr('fill', look.accent);
  for (const s of [-1, 1]) flipG.append('rect').attr('x', -W / 2 - 30).attr('y', s * h2 - (s > 0 ? 0 : 34)).attr('width', W + 60).attr('height', 34).attr('rx', 17).attr('fill', look.surface).attr('filter', st.lift);
  const lab = text(g, p.x, p.y + h2 + 110, p.label, {size: 66, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const f = 1 - span(t, .5, p.fall), turn = p.flip ? glide(span(t, .5 + p.fall + .3, .8)) : 0, topH = h2 * .9 * f, botH = h2 * .9 * (1 - f);
      glass.attr('transform', `translate(${p.x} ${p.y}) rotate(${turn * 180})`);
      topS.attr('y', -topH).attr('width', W).attr('height', topH); botS.attr('y', h2 - botH).attr('height', botH);
      stream.attr('y', 0).attr('height', f > 0 && f < 1 ? h2 - botH : 0);
    },
  };
}
