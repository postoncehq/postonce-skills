import {text, wrap, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A paper checklist: items appear one by one and a gold hand-drawn tick draws itself in each box. Props: title, items,
// x, y (centre), w, gap (s between ticks).
export const meta = {duration: 4.6, live: true};
export const defaults = {x: 540, y: 1100, w: 820, title: 'Before you post', gap: .7, items: ['Hook in 2 seconds', 'One idea only', 'Captions on', 'Clear next step']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), n = p.items.length, rowH = 120, H = 210 + n * rowH, W = p.w, r = Math.max((look.radius ?? 14), 16);
  const sheet = g.append('g');
  sheet.append('rect').attr('x', -W / 2).attr('y', -H / 2).attr('width', W).attr('height', H).attr('rx', r).attr('fill', look.surface).attr('filter', st.lift);
  text(sheet, -W / 2 + 56, -H / 2 + 62, 'CHECKLIST', {size: 22, role: 'mono', color: look.dim, weight: 500}, look);
  text(sheet, -W / 2 + 56, -H / 2 + 150, p.title, {size: 84, role: 'head', color: look.ink}, look);
  sheet.append('line').attr('x1', -W / 2 + 56).attr('x2', W / 2 - 56).attr('y1', -H / 2 + 184).attr('y2', -H / 2 + 184).attr('stroke', look.line).attr('stroke-width', 3);
  const rows = p.items.map((s, i) => {
    const y = -H / 2 + 210 + i * rowH + rowH / 2, row = sheet.append('g');
    row.append('rect').attr('x', -W / 2 + 56).attr('y', y - 34).attr('width', 68).attr('height', 68).attr('rx', 16).attr('fill', 'none').attr('stroke', look.ink).attr('stroke-width', 5);
    const tick = row.append('path').attr('d', `M${-W / 2 + 70} ${y + 2}L${-W / 2 + 90} ${y + 24}L${-W / 2 + 140} ${y - 40}`).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 14).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    const len = tick.node()?.getTotalLength?.() ?? 120; tick.attr('stroke-dasharray', len);
    const ls = wrap(s, W - 260, look, 'head', 58); text(row, -W / 2 + 160, y + 18, ls[0], {size: 58, role: 'head', color: look.ink}, look);
    return {row, tick, len, at: .5 + i * p.gap};
  });
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const into = glide(span(t, 0, .6)); g.attr('transform', `translate(${p.x} ${p.y + (1 - into) * 500}) rotate(${mix(-3, 0, into)})`);
      rows.forEach(({row, tick, len, at}) => { row.attr('opacity', glide(span(t, at - .3, .3))); tick.attr('stroke-dashoffset', len * (1 - glide(span(t, at, .35)))); });
    },
  };
}
