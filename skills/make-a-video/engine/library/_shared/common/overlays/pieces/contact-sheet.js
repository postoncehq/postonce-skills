import {stage, text, fade, leave, glide, span, mix} from '../../kit.js';
import {deckItems, photo, preload, rand, stageG} from './_deck.js';

// A photographer's contact sheet: a grid of small frames with folio numbers and crop marks. After a beat a hand-drawn
// gold ring circles `pick` and the other frames fall back. Props: items, cols, rows, frame (edge), gap, x, y (centre),
// pick, ring (s when the ring draws), seed.
export const meta = {duration: 3.8, live: true};
export const defaults = {x: 540, y: 1050, cols: 3, rows: 4, frame: 230, gap: 30, pick: 7, ring: 1.8, seed: 5, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), r = rand(p.seed * 7919 + 1), n = p.cols * p.rows, items = deckItems(p, n), d3 = window.d3;
  await preload(items);
  const gw = p.cols * p.frame + (p.cols - 1) * p.gap + 90, gh = p.rows * (p.frame + 40) + (p.rows - 1) * p.gap + 110;
  const sheet = g.append('g'); sheet.append('rect').attr('x', -gw / 2).attr('y', -gh / 2).attr('width', gw).attr('height', gh).attr('rx', Math.max(look.radius ?? 14, 20)).attr('fill', look.surface).attr('filter', st.lift);
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = sx * (gw / 2 - 20), y = sy * (gh / 2 - 20); sheet.append('path').attr('d', `M${x - sx * 26} ${y}L${x} ${y}L${x} ${y - sy * 26}`).attr('fill', 'none').attr('stroke', look.dim).attr('stroke-width', 2.5); }
  text(sheet, -gw / 2 + 46, -gh / 2 + 56, 'CONTACT · ROLL 05', {size: 20, role: 'mono', color: look.dim, weight: 500}, look);
  const cells = items.map((it, i) => {
    const col = i % p.cols, row = Math.floor(i / p.cols), c = sheet.append('g'), x = -gw / 2 + 45 + p.frame / 2 + col * (p.frame + p.gap), y = -gh / 2 + 100 + p.frame / 2 + row * (p.frame + 40 + p.gap);
    photo(c, st, it, p.frame, p.frame, 6);
    text(c, -p.frame / 2, p.frame / 2 + 30, String(i + 1).padStart(2, '0') + (i % 2 ? 'A' : ''), {size: 20, role: 'mono', color: look.dim, weight: 500}, look);
    c.attr('transform', `translate(${x} ${y})`); return {c, x, y, i};
  });
  const pk = cells[p.pick] ?? cells[0], pts = [], a0 = -2.4 + r() * .4, rr = p.frame * .78;
  for (let i = 0; i <= 56; i++) { const a = a0 + i / 56 * 1.12 * Math.PI * 2, w = 1 + (r() - .5) * .05 + i / 56 * .07; pts.push([pk.x + Math.cos(a) * rr * w, pk.y + Math.sin(a) * rr * .84 * w]); }
  const ring = sheet.append('path').attr('d', d3.line().curve(d3.curveCatmullRom)(pts)).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 10).attr('stroke-linecap', 'round');
  const L = ring.node().getTotalLength(); ring.attr('stroke-dasharray', `${L} ${L}`);
  return {
    seek(t) {
      const into = glide(span(t, 0, .7)), dim = glide(span(t, p.ring + .3, .5));
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      sheet.attr('transform', `translate(${p.x} ${p.y + (1 - into) * 500}) rotate(${mix(3, 0, into)})`);
      cells.forEach(({c, i}) => c.attr('opacity', i === p.pick ? 1 : mix(1, .32, dim)));
      ring.attr('stroke-dashoffset', L * (1 - glide(span(t, p.ring, .7))));
    },
  };
}
