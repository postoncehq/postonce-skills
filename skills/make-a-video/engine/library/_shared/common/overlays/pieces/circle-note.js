import {stage, text, fade, leave, glide, span, mix} from '../../kit.js';
import {rand, stageG} from './_deck.js';

// A scribbled double ring drawn around something, then a handwritten-style note slides out beside it on a short leader
// line. Props: x, y (centre of the thing), w, h (its size), note, nx, ny (note anchor), at, draw (s). Never circle the face.
export const meta = {duration: 3, live: true};
export const defaults = {x: 540, y: 1280, w: 460, h: 150, note: 'look here', nx: 760, ny: 1520, at: .1, draw: .45, seed: 6};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), r = rand(p.seed * 7919 + 1), d3 = window.d3, g = st.root.append('g');
  const ring = (k, width, op) => {
    const pts = [], a0 = -2.3 + r() * .5, rx = p.w / 2 + 26 + k * 14, ry = p.h / 2 + 20 + k * 10;
    for (let i = 0; i <= 64; i++) { const a = a0 + i / 64 * 1.14 * Math.PI * 2, w = 1 + (r() - .5) * .05 + i / 64 * .07; pts.push([p.x + Math.cos(a) * rx * w, p.y + Math.sin(a) * ry * w]); }
    const path = g.append('path').attr('d', d3.line().curve(d3.curveCatmullRom)(pts)).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', width).attr('stroke-linecap', 'round').attr('opacity', op);
    const L = path.node().getTotalLength(); path.attr('stroke-dasharray', `${L} ${L}`); return {path, L};
  };
  const rings = [ring(0, 9, 1), ring(1, 5, .6)];
  const lead = g.append('path').attr('d', `M${p.x + p.w / 2 * .6} ${p.y + p.h / 2 + 30}Q${p.nx - 60} ${p.y + p.h / 2 + 70} ${p.nx - 20} ${p.ny - 40}`).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 5).attr('stroke-linecap', 'round');
  const LL = lead.node().getTotalLength(); lead.attr('stroke-dasharray', `${LL} ${LL}`);
  const note = text(g, 0, 0, p.note, {size: 58, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, p.at, .05) * (1 - leave(t, p.life)));
      rings.forEach(({path, L}, i) => path.attr('stroke-dashoffset', L * (1 - glide(span(t, p.at + i * .12, p.draw)))));
      const q = glide(span(t, p.at + p.draw + .1, .35)); lead.attr('stroke-dashoffset', LL * (1 - q));
      note.attr('transform', `translate(${p.nx + (1 - q) * 30} ${p.ny}) rotate(-4)`).attr('opacity', glide(span(t, p.at + p.draw + .3, .3)));
    },
  };
}
