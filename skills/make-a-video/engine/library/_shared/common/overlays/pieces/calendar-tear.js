import {text, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// A desk calendar: sheets are torn off one by one (each flies away) until the last date lands, ringed in gold. Props:
// from (first day number), to (last day), month (mono line), x, y (centre), w, h, gap (s per tear).
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 1100, w: 560, h: 640, from: 1, to: 5, month: 'DAY', gap: .55, tail: 'to go'};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), W = p.w, H = p.h, r = Math.max((look.radius ?? 14) * .7, 14), n = p.to - p.from + 1;
  const root = g.append('g');
  root.append('rect').attr('x', -W / 2).attr('y', -H / 2).attr('width', W).attr('height', H).attr('rx', r).attr('fill', look.accent).attr('filter', st.lift);
  const sheets = Array.from({length: n}, (_, i) => {
    const day = p.to - i, c = root.append('g'), last = i === n - 1;
    c.append('rect').attr('x', -W / 2 + 18).attr('y', -H / 2 + 70).attr('width', W - 36).attr('height', H - 90).attr('rx', r * .6).attr('fill', look.surface).attr('stroke', look.line).attr('stroke-width', 2);
    text(c, 0, -H / 2 + 150, p.month, {size: 28, role: 'mono', color: look.dim, anchor: 'middle', weight: 500}, look);
    text(c, 0, 90, String(day), {size: 330, role: 'head', color: look.ink, anchor: 'middle'}, look);
    if (last) { c.append('ellipse').attr('cy', 10).attr('rx', 190).attr('ry', 170).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 12).attr('stroke-linecap', 'round').attr('transform', 'rotate(-6)'); }
    return {c, at: .5 + i * p.gap, last};
  });
  for (let i = 0; i < 6; i++) root.append('rect').attr('x', -W / 2 + 60 + i * ((W - 120) / 5) - 8).attr('y', -H / 2 + 40).attr('width', 16).attr('height', 60).attr('rx', 8).attr('fill', look.ink);
  const tl = text(g, p.x, p.y + H / 2 + 120, p.tail, {size: 80, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const into = glide(span(t, 0, .5)); root.attr('transform', `translate(${p.x} ${p.y + (1 - into) * 500})`);
      sheets.forEach(({c, at, last}, i) => { const q = last ? 0 : span(t, at + p.gap, .4); c.attr('transform', `translate(${q * 260} ${-q * 80}) rotate(${q * 28}) translate(0 ${q * q * 900})`).attr('opacity', 1 - Math.max(0, q - .6) / .4); });
      tl.attr('opacity', glide(span(t, .5 + (n - 1) * p.gap + .4, .4)));
    },
  };
}
