import {text, wrap, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG, rand} from './_deck.js';

// A horseshoe magnet pulls scattered word chips toward it one after another until they cling in a row beneath it.
// Props: words (strings), x, y (magnet centre), label, seed, gap (s between pulls).
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 760, words: ['Trust', 'Reach', 'Sales', 'Fans'], label: 'Attract', seed: 7, gap: .6};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), R = rand(p.seed), n = p.words.length;
  const m = g.append('g').attr('transform', `translate(${p.x} ${p.y})`);
  m.append('path').attr('d', 'M-130 40L-130 -40A130 130 0 0 1 130 -40L130 40L60 40L60 -40A60 60 0 0 0 -60 -40L-60 40Z').attr('fill', look.accent).attr('filter', st.lift);
  m.append('rect').attr('x', -130).attr('y', 40).attr('width', 70).attr('height', 56).attr('fill', look.surface); m.append('rect').attr('x', 60).attr('y', 40).attr('width', 70).attr('height', 56).attr('fill', look.surface);
  const chips = p.words.map((s, i) => {
    const w = s.length * 38 + 60, x1 = p.x + (i - (n - 1) / 2) * 0, y1 = p.y + 190 + i * 100, sx = p.x + (R() > .5 ? 1 : -1) * (300 + R() * 120), sy = p.y + 500 + R() * 600;
    const c = g.append('g'); c.append('rect').attr('x', -w / 2).attr('y', -42).attr('width', w).attr('height', 84).attr('rx', 42).attr('fill', look.surface).attr('filter', st.lift);
    text(c, 0, 18, s, {size: 52, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
    return {c, x1, y1, sx, sy, at: .7 + i * p.gap, rot: (R() - .5) * 40};
  });
  const lab = text(g, p.x, p.y - 190, p.label, {size: 76, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      chips.forEach(({c, x1, y1, sx, sy, at, rot}) => { const q = glide(span(t, at, .8)), x = mix(sx, x1, q), y = mix(sy, y1, q * q * .5 + q * .5), wob = Math.sin(t * 30) * (1 - q) * 3; c.attr('transform', `translate(${x + wob} ${y}) rotate(${mix(rot, 0, q)})`).attr('opacity', span(t, .1, .3)); });
      m.attr('transform', `translate(${p.x} ${p.y}) rotate(${Math.sin(t * 5) * 1.5})`);
    },
  };
}
