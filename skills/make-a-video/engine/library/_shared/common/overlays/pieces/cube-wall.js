import {stage, leave, glide, span, mix} from '../../kit.js';
import {deckItems, face, back, preload, stageG} from './_deck.js';

// A wall of tiles flips over in a diagonal wave, back to face. Then every tile but `pick` drops away and that one grows
// to fill the middle. Props: items, cols, rows, size (tile edge), gap, x, y (wall centre), pick (tile index that stays),
// hold (s when the others leave), flip (s per tile).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1000, cols: 3, rows: 4, size: 290, gap: 16, pick: 5, hold: 2.2, flip: .55, items: null};

export async function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), n = p.cols * p.rows, items = deckItems(p, n);
  await preload(items);
  const x0 = p.x - ((p.cols - 1) * (p.size + p.gap)) / 2, y0 = p.y - ((p.rows - 1) * (p.size + p.gap)) / 2;
  const tiles = items.map((it, i) => {
    const c = g.append('g'), col = i % p.cols, row = Math.floor(i / p.cols);
    return {c, f: face(c, st, it, i, p.size, p.size), b: back(c, st, p.size, p.size, i), x: x0 + col * (p.size + p.gap), y: y0 + row * (p.size + p.gap), d: (col + row) * .08, i};
  });
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      tiles.forEach(({c, f, b, x, y, d, i}) => {
        const q = glide(span(t, .1 + d, p.flip)), sx = Math.abs(Math.cos(Math.PI * q)), out = glide(span(t, p.hold + d * .4, .4));
        f.attr('display', q > .5 ? null : 'none'); b.attr('display', q > .5 ? 'none' : null);
        if (i === p.pick) {
          const e = glide(span(t, p.hold + .15, .6));
          c.attr('transform', `translate(${mix(x, p.x, e)} ${mix(y, p.y, e)}) scale(${sx * mix(1, 2.5, e)} ${mix(1, 2.5, e)})`).attr('opacity', span(t, 0, .1));
        } else {
          c.attr('transform', `translate(${x} ${y + out * 60}) scale(${sx * mix(1, .7, out)} ${mix(1, .7, out)})`).attr('opacity', span(t, 0, .1) * (1 - out));
        }
      });
    },
  };
}
