import {stage, text, measure, fade, leave, glide, span, mix} from '../../kit.js';
import {rand, stageG} from './_deck.js';

// A paper clipping rises into frame: a mono masthead line, a big serif headline, rule-and-bar columns of body text.
// A gold marker bar sweeps behind one phrase of the headline. Props: headline, mark (words from the headline to
// highlight), masthead, x, y (centre), w, size (headline px), at, seed. Body bars are decoration, never copy.
export const meta = {duration: 3.4, live: true};
export const defaults = {x: 540, y: 1120, w: 760, size: 92, headline: 'The part nobody tells you', mark: 'nobody', masthead: 'THE WEEKLY · NO. 05', at: .1, seed: 3};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), r = rand(p.seed * 7919 + 1), inner = p.w - 100;
  const words = p.headline.split(/\s+/), marks = String(p.mark).split(/\s+/).filter(Boolean), lines = [];
  let line = [], wd = 0;
  words.forEach(w => { const ww = measure(w + ' ', look, 'head', p.size); if (line.length && wd + ww > inner) { lines.push(line); line = []; wd = 0; } line.push({w, x: wd, ww}); wd += ww; });
  if (line.length) lines.push(line);
  const lh = p.size * 1.02, headH = lines.length * lh, h = 150 + headH + 330, top = -h / 2;
  const sheet = g.append('g');
  const k = 26, pts = []; for (let i = 0; i <= k; i++) pts.push([-p.w / 2 + i / k * p.w, top + (r() - .5) * 9]); for (let i = 0; i <= 8; i++) pts.push([p.w / 2 + (r() - .5) * 8, top + i / 8 * h]); for (let i = k; i >= 0; i--) pts.push([-p.w / 2 + i / k * p.w, top + h + (r() - .5) * 11]); for (let i = 8; i >= 0; i--) pts.push([-p.w / 2 + (r() - .5) * 8, top + i / 8 * h]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + 'Z';
  sheet.append('path').attr('d', d).attr('fill', look.surface).attr('filter', st.lift);
  text(sheet, -inner / 2, top + 60, p.masthead, {size: 24, role: 'mono', color: look.dim, weight: 500}, look);
  sheet.append('line').attr('x1', -inner / 2).attr('x2', inner / 2).attr('y1', top + 84).attr('y2', top + 84).attr('stroke', look.ink).attr('stroke-width', 3);
  const bars = [];
  lines.forEach((ln, li) => ln.forEach(({w, x, ww}) => {
    const hit = marks.includes(w.replace(/[^\w']/g, '').toLowerCase()) || marks.includes(w);
    const y = top + 100 + (li + 1) * lh - p.size * .22;
    if (hit) bars.push({rect: sheet.append('rect').attr('x', -inner / 2 + x - 8).attr('y', y - p.size * .72).attr('height', p.size * .86).attr('rx', 10).attr('fill', look.accent).attr('fill-opacity', .85).attr('width', 0), full: ww - p.size * .1 + 16});
    text(sheet, -inner / 2 + x, y, w, {size: p.size, role: 'head', color: look.ink}, look);
  }));
  const by = top + 130 + headH;
  sheet.append('line').attr('x1', -inner / 2).attr('x2', inner / 2).attr('y1', by).attr('y2', by).attr('stroke', look.line).attr('stroke-width', 2);
  for (let c = 0; c < 2; c++) for (let b = 0; b < 8; b++) sheet.append('rect').attr('x', -inner / 2 + c * (inner / 2 + 14)).attr('y', by + 28 + b * 34).attr('width', (inner / 2 - 14) * (b === 7 ? .55 : .9 + r() * .1)).attr('height', 12).attr('rx', 6).attr('fill', look.line).attr('fill-opacity', .55);
  return {
    seek(t) {
      const q = glide(span(t, p.at, .8));
      g.attr('opacity', fade(t, p.at, .2) * (1 - leave(t, p.life)));
      sheet.attr('transform', `translate(${p.x} ${p.y + (1 - q) * 520}) rotate(${mix(5, -1.6, q)})`);
      bars.forEach(({rect, full}) => rect.attr('width', full * glide(span(t, p.at + 1, .6))));
    },
  };
}
