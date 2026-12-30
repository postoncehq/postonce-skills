import {stage, card, text, measure, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// Notification cards drop in from the top one after another; each new one pushes the older ones down, and they shrink
// and fade with age. Props: items ([{title, body}]), x, y (top of the newest slot), w, gap (s between arrivals), max
// (visible at once). Generic text by default: put real, true copy in `items`.
export const meta = {duration: 3.6, live: true};
export const defaults = {x: 110, y: 270, w: 860, gap: .6, max: 4, items: [
  {title: 'New follower', body: 'Someone started following you'}, {title: 'Saved', body: 'Your post was saved'},
  {title: 'New message', body: 'You have a new message'}, {title: 'Link opened', body: 'Someone opened your link'}]};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), h = 124, slot = 144;
  const cards = p.items.map((it, i) => {
    const c = g.append('g'); card(c, st, 0, 0, p.w, h);
    c.append('circle').attr('cx', 66).attr('cy', h / 2).attr('r', 34).attr('fill', look.card === 'paper' ? (i % 2 ? look.dim : look.accent) : (i % 2 ? look.accent2 : look.accent));
    text(c, 66, h / 2 + 16, String(it.title ?? '').slice(0, 1).toUpperCase(), {size: 44, role: 'head', color: look.card === 'paper' ? look.ink : '#fff', anchor: 'middle'}, look);
    const room = p.w - 140 - 40, tsize = 38, bsize = Math.min(32, 32 * room / Math.max(1, measure(it.body ?? '', look, 'body', 32)));
    text(c, 124, 52, it.title ?? '', {size: tsize, role: 'head', color: look.ink}, look); text(c, 124, 96, it.body ?? '', {size: bsize, color: look.dim}, look);
    return c;
  });
  return {
    seek(t) {
      g.attr('opacity', 1 - leave(t, p.life));
      cards.forEach((c, i) => {
        const born = .1 + i * p.gap, q = easeBack(span(t, born, .5)), newest = Math.min(cards.length - 1, Math.max(0, Math.floor((t - .1) / p.gap + .001)));
        const age = Math.max(0, newest - i) + (i === newest ? 0 : 0), push = glide(span(t, .1 + (i + 1) * p.gap, .35)), slotAge = age - (1 - push) * (age > 0 ? 1 : 0);
        const a = i < newest ? Math.max(0, newest - i - (1 - push)) : 0;
        c.attr('transform', `translate(${p.x + p.w * (1 - Math.max(.9, 1 - a * .04)) / 2} ${p.y + a * slot + (1 - q) * -150}) scale(${mix(.94, 1, q) * Math.max(.88, 1 - a * .04)})`)
          .attr('opacity', span(t, born, .12) * Math.max(0, 1 - Math.max(0, a - (p.max - 1)) * 1.2) * (1 - Math.min(.45, a * .12)));
      });
    },
  };
}
