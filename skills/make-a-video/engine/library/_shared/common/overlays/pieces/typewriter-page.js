import {stage, text, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// A sheet of paper slides up and the lines type themselves out in mono with a blinking gold caret; the last line gets a
// marker underline. Props: lines (strings), x, y (centre), w, size (px), cps (characters per second), at.
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 1100, w: 880, size: 38, cps: 22, at: .5, lines: ['Dear reader,', 'here is the thing', 'about habits: they are', 'built on boring days.']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), lh = p.size * 1.9, h = 190 + p.lines.length * lh + 80, top = -h / 2, left = -p.w / 2 + 110;
  const sheet = g.append('g');
  sheet.append('rect').attr('x', -p.w / 2).attr('y', top).attr('width', p.w).attr('height', h).attr('rx', Math.max(look.radius ?? 14, 18)).attr('fill', look.surface).attr('filter', st.lift);
  sheet.append('line').attr('x1', -p.w / 2 + 80).attr('x2', -p.w / 2 + 80).attr('y1', top + 24).attr('y2', top + h - 24).attr('stroke', look.line).attr('stroke-width', 2).attr('stroke-opacity', .7);
  for (let i = 0; i < 3; i++) sheet.append('circle').attr('cx', -p.w / 2 + 38).attr('cy', top + 110 + i * (h - 220) / 2).attr('r', 11).attr('fill', look.line).attr('fill-opacity', .5);
  text(sheet, left, top + 78, 'NO. 05 · DRAFT', {size: 22, role: 'mono', color: look.dim, weight: 500}, look);
  const rows = p.lines.map((s, i) => ({node: text(sheet, left, top + 190 + i * lh, '', {size: p.size, role: 'mono', color: look.ink, weight: 500}, look), s, y: top + 190 + i * lh}));
  const caret = sheet.append('rect').attr('width', p.size * .55).attr('height', p.size * 1.05).attr('rx', 3).attr('fill', look.accent);
  const last = rows[rows.length - 1], clip = st.defs.append('clipPath').attr('id', `${st.id}-tw`).append('rect').attr('x', left - 20).attr('y', last.y).attr('height', 60).attr('width', 0);
  const total = p.lines.reduce((a, s) => a + s.length + 8, 0);
  const under = sheet.append('path').attr('d', `M${left} ${last.y + 16}q${p.w * .22} -9 ${p.w * .44} 0t${p.w * .26} 3`).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 9).attr('stroke-linecap', 'round').attr('clip-path', `url(#${st.id}-tw)`);
  return {
    seek(t) {
      const q = glide(span(t, 0, .7)), n = Math.max(0, (t - p.at) * p.cps); let used = 0, caretRow = 0, caretCol = 0;
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      sheet.attr('transform', `translate(${p.x} ${p.y + (1 - q) * 700}) rotate(${mix(-4, -1, q)})`);
      rows.forEach((row, i) => { const k = Math.max(0, Math.min(row.s.length, Math.floor(n - used))); row.node.text(row.s.slice(0, k)); if (n - used >= 0) { caretRow = i; caretCol = k; } used += row.s.length + 8; });
      const cx = left + caretCol * p.size * .6, cy = rows[caretRow].y - p.size * .82;
      caret.attr('x', cx + 4).attr('y', cy).attr('opacity', n < total ? (Math.floor(t * 2.4) % 2 ? .25 : 1) : Math.max(0, 1 - span(t, p.at + total / p.cps, .3)));
      clip.attr('width', (p.w - 100) * glide(span(t, p.at + total / p.cps, .5)));
    },
  };
}
