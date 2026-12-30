import {stage, text, wrap, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {deckItems, rand, stageG} from './_deck.js';

// Note cards pinned to the frame at slight angles, joined one to the next by a gold thread that draws between them
// (a "how it all connects" map). Props: items (strings), n, x, y (centre), spread [x, y], w (note width), gap (s between
// notes), seed.
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, n: 5, spread: [300, 330], w: 300, gap: .55, seed: 9, items: ['Start here', 'Then this', 'Which leads to', 'And finally', 'Result']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), r = rand(p.seed * 7919 + 1), items = deckItems(p, p.n), d3 = window.d3;
  const pos = items.map((it, i) => {                     // zig-zag down the frame so the thread never doubles back over a note
    const u = p.n === 1 ? .5 : i / (p.n - 1);
    return {x: p.x + (i % 2 ? 1 : -1) * p.spread[0] * (.55 + r() * .4), y: p.y - p.spread[1] + u * p.spread[1] * 2, rot: (r() - .5) * 8};
  });
  const threads = g.append('g'), links = [];
  for (let i = 0; i < p.n - 1; i++) {
    const a = pos[i], b = pos[i + 1], sag = 40 + r() * 30, d = `M${a.x} ${a.y - 74}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - 74 + sag} ${b.x} ${b.y - 74}`;
    const path = threads.append('path').attr('d', d).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 5).attr('stroke-linecap', 'round');
    const L = path.node().getTotalLength(); path.attr('stroke-dasharray', `${L} ${L}`); links.push({path, L});
  }
  const notes = items.map((it, i) => {
    const c = g.append('g'), lines = wrap(it.label ?? '', p.w - 56, look, 'head', 44), h = 74 + lines.length * 52;
    c.append('rect').attr('x', -p.w / 2).attr('y', -h / 2).attr('width', p.w).attr('height', h).attr('rx', Math.max(look.radius ?? 14, 16)).attr('fill', look.surface).attr('filter', st.lift);
    lines.forEach((ln, k) => text(c, 0, -h / 2 + 70 + k * 52, ln, {size: 44, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic'));
    text(c, -p.w / 2 + 24, -h / 2 + 34, String(i + 1).padStart(2, '0'), {size: 18, role: 'mono', color: look.dim, weight: 500}, look);
    c.append('circle').attr('cx', 0).attr('cy', -h / 2 - 2).attr('r', 15).attr('fill', look.accent).attr('filter', st.lift);
    c.append('circle').attr('cx', -4).attr('cy', -h / 2 - 6).attr('r', 5).attr('fill', '#fff').attr('fill-opacity', .55);
    return c;
  });
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      notes.forEach((c, i) => { const q = easeBack(span(t, .1 + i * p.gap, .5)); c.attr('transform', `translate(${pos[i].x} ${pos[i].y}) rotate(${pos[i].rot}) scale(${Math.max(.001, q)})`).attr('opacity', q > 0 ? 1 : 0); });
      links.forEach(({path, L}, i) => path.attr('stroke-dashoffset', L * (1 - glide(span(t, .45 + i * p.gap, .55)))));
    },
  };
}
