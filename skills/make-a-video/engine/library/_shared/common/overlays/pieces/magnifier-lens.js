import {stage, text, measure, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// A page of text (a few lines and one target phrase) with a magnifying lens that drifts over it and settles on the
// phrase, enlarging it inside a gold rim. Props: word (the phrase to find), lines (placeholder bar count), x, y (page
// centre), w, size, at, find (s the lens takes).
export const meta = {duration: 3.6, live: true};
export const defaults = {x: 540, y: 1120, w: 800, size: 80, word: 'the detail', bars: 5, at: .3, find: 1.5};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), h = 640, R = 220, zoom = 1.3;
  const tw = measure(p.word, look, 'head', p.size), wy = 20;
  const page = g.append('g').attr('transform', `translate(${p.x} ${p.y})`);
  const draw = c => {
    for (let i = 0; i < p.bars; i++) c.append('rect').attr('x', -p.w / 2 + 60).attr('y', -h / 2 + 60 + i * 38 - (i > 1 ? 0 : 0) + (i >= 2 ? 190 : 0)).attr('width', (p.w - 120) * (i % 3 === 2 ? .62 : .96)).attr('height', 14).attr('rx', 7).attr('fill', look.line).attr('fill-opacity', .75);
    text(c, 0, wy, p.word, {size: p.size, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
  };
  const sheet = page.append('g'); sheet.append('rect').attr('x', -p.w / 2).attr('y', -h / 2).attr('width', p.w).attr('height', h).attr('rx', Math.max(look.radius ?? 14, 20)).attr('fill', look.surface).attr('filter', st.lift);
  draw(sheet);
  const lens = page.append('g'), cid = `${st.id}-lens`, clip = st.defs.append('clipPath').attr('id', cid).append('circle').attr('r', R);
  const zoomG = lens.append('g').attr('clip-path', `url(#${cid})`), inner = zoomG.append('g');
  zoomG.insert('circle', ':first-child').attr('r', R).attr('fill', look.surface);
  draw(inner);
  const rim = lens.append('circle').attr('r', R).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 14);
  lens.append('circle').attr('r', R - 12).attr('fill', 'none').attr('stroke', '#fff').attr('stroke-opacity', .35).attr('stroke-width', 3);
  const handle = lens.append('line').attr('x1', R * .72).attr('y1', R * .72).attr('x2', R * 1.55).attr('y2', R * 1.55).attr('stroke', look.accent).attr('stroke-width', 26).attr('stroke-linecap', 'round');
  return {
    seek(t) {
      const q = glide(span(t, p.at, p.find)), lx = mix(-p.w * .42, 0, q) + Math.sin(q * 6) * 24 * (1 - q), ly = mix(-h * .28, wy - p.size * .28, q) + Math.cos(q * 5) * 18 * (1 - q);
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      page.attr('transform', `translate(${p.x} ${p.y + (1 - glide(span(t, 0, .6))) * 400})`);
      lens.attr('transform', `translate(${lx} ${ly})`).attr('opacity', span(t, p.at - .1, .25));
      inner.attr('transform', `scale(${zoom}) translate(${-lx} ${-ly})`);
    },
  };
}
