import {stage, card, text, fade, leave, glide, span, mix} from '../../kit.js';
import {stageG} from './_deck.js';

// A phone-frame card with a finger gesture over it: a touch ring with a dot that taps, swipes up/left, or drags, leaving
// a short trail while the content inside scrolls. Props: x, y (phone centre), w, h, gesture ('swipe-up' | 'swipe-left' |
// 'tap'), hint (text under the phone), at, move (s).
export const meta = {duration: 3, live: true};
export const defaults = {x: 540, y: 1180, w: 440, h: 780, gesture: 'swipe-up', hint: 'Swipe up', at: .6, move: .8};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), r = 40;
  const phone = g.append('g'); card(phone, st, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
  const id = `${st.id}-ph`; st.defs.append('clipPath').attr('id', id).append('rect').attr('x', p.x - p.w / 2 + 14).attr('y', p.y - p.h / 2 + 14).attr('width', p.w - 28).attr('height', p.h - 28).attr('rx', (look.radius ?? 24) * .7);
  const inner = phone.append('g').attr('clip-path', `url(#${id})`), feed = inner.append('g');
  for (let i = 0; i < 6; i++) {                                         // a feed of blocks, one accent in three
    const y = p.y - p.h / 2 + 34 + i * 230;
    feed.append('rect').attr('x', p.x - p.w / 2 + 34).attr('y', y).attr('width', p.w - 68).attr('height', 170).attr('rx', 22).attr('fill', i % 3 === 0 ? look.accent : look.line).attr('opacity', i % 3 === 0 ? .85 : .6);
    feed.append('rect').attr('x', p.x - p.w / 2 + 34).attr('y', y + 188).attr('width', (p.w - 68) * (.5 + (i % 3) * .15)).attr('height', 14).attr('rx', 7).attr('fill', look.dim).attr('opacity', .5);
  }
  const hint = text(g, p.x, p.y + p.h / 2 + 90, p.hint, {size: 48, role: 'head', color: st.fg, anchor: 'middle'}, look);
  const trail = g.append('line').attr('stroke', look.accent).attr('stroke-width', 18).attr('stroke-linecap', 'round').attr('opacity', 0);
  const touch = g.append('g'); touch.append('circle').attr('r', r).attr('fill', look.accent).attr('fill-opacity', .3).attr('stroke', look.accent).attr('stroke-width', 5); touch.append('circle').attr('r', 12).attr('fill', look.accent);
  const ripple = g.append('circle').attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 4);
  const sx = p.gesture === 'swipe-left' ? p.x + p.w * .28 : p.x, sy = p.gesture === 'swipe-up' ? p.y + p.h * .3 : p.y;
  const ex = p.gesture === 'swipe-left' ? p.x - p.w * .28 : p.x, ey = p.gesture === 'swipe-up' ? p.y - p.h * .3 : p.y;
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const into = glide(span(t, .15, .5)), q = glide(span(t, p.at, p.move)), x = mix(sx, ex, q), y = mix(sy, ey, q), down = glide(span(t, p.at - .2, .2)) * (1 - glide(span(t, p.at + p.move, .2)));
      touch.attr('transform', `translate(${x} ${y}) scale(${mix(1.2, .85, down)})`).attr('opacity', into * (.2 + .8 * Math.min(1, down * 2 + (p.gesture === 'tap' ? 1 : 0))));
      trail.attr('x1', sx).attr('y1', sy).attr('x2', x).attr('y2', y).attr('opacity', p.gesture === 'tap' ? 0 : down * .25);
      feed.attr('transform', `translate(${(p.gesture === 'swipe-left' ? (ex - sx) : 0) * q} ${(p.gesture === 'swipe-up' ? (ey - sy) : 0) * q})`);
      const k = p.gesture === 'tap' ? span(t, p.at + .1, .5) : 0; ripple.attr('cx', x).attr('cy', y).attr('r', r * (1 + k * 1.4)).attr('opacity', (1 - k) * (k > 0 ? .8 : 0));
      hint.attr('opacity', fade(t, .3, .3));
    },
  };
}
