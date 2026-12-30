import {text, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG, rand} from './_deck.js';

// Many small dots rain into a funnel and only a few come out the bottom as gold; counts above and below. Props:
// x, y (funnel centre), w, h, inLabel, outLabel, n (dots in), keep (dots out), seed.
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 1000, w: 640, h: 520, n: 28, keep: 3, inLabel: 'Ideas', outLabel: 'Worth doing', seed: 4};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), W = p.w, H = p.h, R = rand(p.seed), nk = 56;
  const y0 = p.y - H / 2, y1 = p.y + H / 2;
  g.append('path').attr('d', `M${p.x - W / 2} ${y0}L${p.x + W / 2} ${y0}L${p.x + nk / 2} ${y1 - 120}L${p.x + nk / 2} ${y1}L${p.x - nk / 2} ${y1}L${p.x - nk / 2} ${y1 - 120}Z`).attr('fill', look.surface).attr('fill-opacity', .22).attr('stroke', look.surface).attr('stroke-width', 6).attr('stroke-linejoin', 'round');
  const dots = Array.from({length: p.n}, (_, i) => { const keep = i % Math.floor(p.n / p.keep) === 0 && i / Math.floor(p.n / p.keep) < p.keep; return {x: (R() - .5) * (W - 80), at: .3 + (i / p.n) * 2.2, keep, d: g.append('circle').attr('r', 16).attr('fill', keep ? look.accent : look.surface)}; });
  const nIn = text(g, p.x, y0 - 40, p.inLabel, {size: 56, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  const nOut = text(g, p.x, y1 + 230, p.outLabel, {size: 70, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      let out = 0;
      dots.forEach(({x, at, keep, d}, i) => {
        const q = span(t, at, .9), top = y0 - 60, k = glide(span(t, at + .55, .45));
        let X, Y; const ex = p.x + (x * (1 - span(t, at + .2, .5)) * 1), mid = y1 - 120;
        if (q < .6) { X = p.x + x * (1 - q / .6 * (1 - 0) * .0) * (1 - q / .6 * .9); Y = mix(top, mid, q / .6); } else { X = p.x; Y = mix(mid, y1 + 40 + (keep ? 80 : 0), (q - .6) / .4); }
        d.attr('cx', X).attr('cy', Y).attr('opacity', q <= 0 ? 0 : keep ? 1 : Math.min(1, 1 - Math.max(0, (q - .6) / .25))); if (keep && q >= 1) out++;
      });
      nOut.attr('opacity', glide(span(t, 2.8, .4)));
    },
  };
}
