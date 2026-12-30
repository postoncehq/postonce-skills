import {text, fade, leave, glide, span, mix, shade} from '../../kit.js';
import {stageG} from './_deck.js';

// A traffic light cycles stop, wait, go: only one lamp is lit at a time and its word appears beside it; on go the
// gold lamp glows. In the editorial theme the stop lamp is the one place red is allowed. Props: words (3), x, y, size.
export const meta = {duration: 4.2, live: true};
export const defaults = {x: 400, y: 1050, size: 150, words: ['Stop', 'Think', 'Go']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), S = p.size, H = S * 3.5, W = S * 1.35, red = look.accent2 && !/^#?(?:c8|d4|e0)/i.test('') ? look.accent2 : '#c0392b';
  g.append('rect').attr('x', p.x - W / 2).attr('y', p.y - H / 2).attr('width', W).attr('height', H).attr('rx', W / 2.6).attr('fill', shade(look.ink, -.5)).attr('filter', st.lift);
  const cols = [red, shade(look.surface, -.12), look.accent], lamps = cols.map((c, i) => {
    const cy = p.y - H / 2 + S * .65 + i * S * 1.1, grp = g.append('g');
    grp.append('circle').attr('cx', p.x).attr('cy', cy).attr('r', S * .47).attr('fill', '#000').attr('fill-opacity', .45);
    const on = grp.append('circle').attr('cx', p.x).attr('cy', cy).attr('r', S * .43).attr('fill', c), halo = grp.append('circle').attr('cx', p.x).attr('cy', cy).attr('r', S * .75).attr('fill', c).attr('filter', st.soft ?? null);
    const w = text(g, p.x + W / 2 + 50, cy + 22, p.words[i], {size: 96, role: 'head', color: st.fg, anchor: 'start'}, look).style('font-style', 'italic');
    return {on, halo, w};
  });
  const seg = (p.life ?? 4.2) > 0 ? 1.1 : 1.1;
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const k = Math.min(2, Math.max(0, Math.floor((t - .3) / seg)));
      lamps.forEach(({on, halo, w}, i) => { const act = t >= .3 && i === k ? 1 : 0; on.attr('opacity', act ? 1 : .18); halo.attr('opacity', act * .25); w.attr('opacity', act ? glide(span(t, .3 + i * seg, .25)) : (i < k ? .0 : 0)); });
    },
  };
}
