import {text, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// Three meshed gears turn together (neighbours counter-rotate), each carrying a word; the small one spins fastest.
// Props: labels (3 strings), x, y (centre of the middle gear), r (middle radius), speed.
export const meta = {duration: 4.4, live: true};
export const defaults = {x: 540, y: 1100, r: 190, speed: 28, labels: ['Idea', 'Make', 'Share']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), R = p.r, teethOf = r => Math.round(r / 11);
  const defs = [{r: R * .8, dx: -(R * .8 + R + 10) * .72, dy: -(R * .8 + R + 10) * .7, c: look.surface}, {r: R, dx: 0, dy: 0, c: look.accent}, {r: R * .66, dx: (R * .66 + R + 10) * .8, dy: (R * .66 + R + 10) * .6, c: look.surface}];
  const gears = defs.map((d, i) => {
    const grp = g.append('g'), n = teethOf(d.r), a = Math.PI * 2 / n, spin = grp.append('g'), pts = [];
    for (let k = 0; k < n; k++) { const b = k * a; [[-.28, 0], [-.16, 1], [.16, 1], [.28, 0]].forEach(([o, t]) => pts.push([Math.cos(b + o * a * 1.6) * (d.r + t * 22), Math.sin(b + o * a * 1.6) * (d.r + t * 22)])); }
    spin.append('path').attr('d', 'M' + pts.map(q => q.join(' ')).join('L') + 'Z').attr('fill', d.c).attr('filter', st.lift).attr('stroke-linejoin', 'round');
    spin.append('circle').attr('r', d.r * .72).attr('fill', 'none').attr('stroke', look.ink).attr('stroke-opacity', .2).attr('stroke-width', 4);
    spin.append('circle').attr('r', d.r * .2).attr('fill', look.ink).attr('fill-opacity', .25);
    const lab = text(grp, 0, 14, p.labels[i], {size: Math.round(d.r * .34), role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
    return {grp, spin, d, n};
  });
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      gears.forEach(({grp, spin, d, n}, i) => {
        const q = glide(span(t, .15 + i * .25, .6)), dir = i === 1 ? 1 : -1, rot = dir * (t * p.speed * (R / d.r)) + (i === 1 ? 0 : 180 / n);
        grp.attr('transform', `translate(${p.x + d.dx} ${p.y + d.dy - (1 - q) * 400}) scale(${.6 + q * .4})`).attr('opacity', q);
        spin.attr('transform', `rotate(${rot})`);
      });
    },
  };
}
