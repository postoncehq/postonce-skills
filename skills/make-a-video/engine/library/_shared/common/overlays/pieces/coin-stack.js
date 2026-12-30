import {text, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// Gold coins drop one after another into a growing stack while a serif count rises beside it. Props: n (coins), value
// (final number), unit, label, x, y (base centre), w, gap (s between coins).
export const meta = {duration: 4, live: true};
export const defaults = {x: 400, y: 1380, w: 360, n: 12, value: 12, unit: '', label: 'and it adds up', gap: .2};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), th = 34, rx = p.w / 2, ry = 46;
  g.append('ellipse').attr('cx', p.x).attr('cy', p.y + 10).attr('rx', rx * 1.15).attr('ry', ry * .6).attr('fill', '#000').attr('opacity', .25);
  const coins = Array.from({length: p.n}, (_, i) => {
    const c = g.append('g'), off = ((i * 37) % 11 - 5) * 2;
    c.append('rect').attr('x', -rx).attr('y', -th).attr('width', p.w).attr('height', th).attr('fill', shade(look.accent, -.28));
    c.append('ellipse').attr('cy', 0).attr('rx', rx).attr('ry', ry).attr('fill', shade(look.accent, -.28));
    c.append('ellipse').attr('cy', -th).attr('rx', rx).attr('ry', ry).attr('fill', look.accent);
    c.append('ellipse').attr('cy', -th).attr('rx', rx * .72).attr('ry', ry * .72).attr('fill', 'none').attr('stroke', look.ink).attr('stroke-opacity', .3).attr('stroke-width', 3);
    return {c, off, y: p.y - i * (th - 4), at: .2 + i * p.gap};
  });
  const num = text(g, p.x + rx + 60, p.y - 200, '0', {size: 220, role: 'head', color: st.fg}, look), lab = text(g, p.x + rx + 64, p.y - 130, p.label, {size: 48, role: 'head', color: st.fg}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .15) * (1 - leave(t, p.life)));
      let shown = 0;
      coins.forEach(({c, off, y, at}) => {
        const q = span(t, at, .3), land = span(t, at + .3, .2), bounce = Math.sin(land * Math.PI) * 6;
        c.attr('transform', `translate(${p.x + off} ${y - (1 - q * q) * 700 - bounce})`).attr('opacity', q > 0 ? 1 : 0); if (q >= 1) shown++;
      });
      num.text(Math.round(p.value * shown / p.n) + p.unit); lab.attr('opacity', glide(span(t, .2 + p.n * p.gap, .4)));
    },
  };
}
