import {stage, text, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {deckItems, photo, preload, stageG} from './_deck.js';

// A strip of film (frames between sprocket holes) slides across the frame, slows, and `pick` stops in the middle where
// it grows inside gold corner brackets while the other frames dim. Props: items, n, x, y (strip centre), frame (frame
// edge), gap, pick, travel (px of slide), slide (s), hold (s when the pick grows).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1180, n: 7, frame: 250, gap: 34, pick: 3, travel: 1100, slide: 1.8, hold: 2.2, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), items = deckItems(p, p.n);
  await preload(items);
  const step = p.frame + p.gap, bh = p.frame + 96, total = p.n * step, base = shade(look.ink, -.55);
  const strip = g.append('g').attr('transform', `rotate(-3 ${p.x} ${p.y})`), reel = strip.append('g');
  reel.append('rect').attr('x', -total / 2 - 600).attr('y', -bh / 2).attr('width', total + 1200).attr('height', bh).attr('rx', 10).attr('fill', base).attr('filter', st.lift);
  for (let k = -12; k < p.n + 12; k++) for (const sy of [-1, 1]) reel.append('rect').attr('x', -total / 2 + k * step * .5 + 8).attr('y', sy * (bh / 2 - 28) - 10).attr('width', 22).attr('height', 20).attr('rx', 5).attr('fill', look.surface).attr('fill-opacity', .85);
  const frames = items.map((it, i) => {
    const c = reel.append('g'); photo(c, st, it, p.frame, p.frame, 6);
    text(c, -p.frame / 2 + 8, p.frame / 2 + 36, String(i + 1).padStart(2, '0') + 'A', {size: 20, role: 'mono', color: look.accent, weight: 500}, look);
    return c;
  });
  const brackets = strip.append('g'), L = 34, hs = p.frame * .62;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) brackets.append('path').attr('d', `M${sx * hs} ${sy * (hs - L)}L${sx * hs} ${sy * hs}L${sx * (hs - L)} ${sy * hs}`).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 6).attr('stroke-linecap', 'round');
  brackets.attr('transform', `translate(${p.x} ${p.y})`);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const q = glide(span(t, .1, p.slide)), grow = glide(span(t, p.hold, .55));
      reel.attr('transform', `translate(${p.x + mix(p.travel, 0, q) - (p.pick - (p.n - 1) / 2) * step} ${p.y})`);
      frames.forEach((c, i) => {
        const d = i - p.pick, on = i === p.pick;
        c.attr('transform', `translate(${-total / 2 + step / 2 + i * step} 0) scale(${on ? mix(1, 1.45, grow) : 1})`).attr('opacity', on ? 1 : mix(1, .35, grow));
      });
      brackets.attr('opacity', grow).attr('transform', `translate(${p.x} ${p.y}) scale(${mix(.8, 1.45, grow)})`);
    },
  };
}
