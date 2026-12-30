import {stage, text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A padlock sits shut; a key slides in, turns, and the shackle pops open with a small ring of sparkle lines and a caption
// under it. Props: label, x, y (lock centre), size, at (s the key arrives).
export const meta = {duration: 3.8, live: true};
export const defaults = {x: 540, y: 1130, size: 360, label: 'Unlocked', at: .5};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), S = p.size, bw = S, bh = S * .78, r = Math.max(look.radius ?? 14, 24);
  const lock = g.append('g').attr('transform', `translate(${p.x} ${p.y})`);
  const shackle = lock.append('g').attr('transform', `translate(0 ${-bh / 2})`);
  shackle.append('path').attr('d', `M${-bw * .28} 0V${-bw * .3}A${bw * .28} ${bw * .3} 0 0 1 ${bw * .28} ${-bw * .3}V0`).attr('fill', 'none').attr('stroke', look.surface).attr('stroke-width', bw * .12).attr('stroke-linecap', 'round');
  lock.append('rect').attr('x', -bw / 2).attr('y', -bh / 2).attr('width', bw).attr('height', bh).attr('rx', r).attr('fill', look.accent).attr('filter', st.lift);
  lock.append('rect').attr('x', -bw / 2 + 14).attr('y', -bh / 2 + 14).attr('width', bw - 28).attr('height', bh - 28).attr('rx', r * .7).attr('fill', 'none').attr('stroke', look.ink).attr('stroke-opacity', .25).attr('stroke-width', 3);
  lock.append('circle').attr('cy', -bh * .08).attr('r', bw * .075).attr('fill', look.ink); lock.append('path').attr('d', `M${-bw * .035} ${-bh * .08}L${bw * .035} ${-bh * .08}L${bw * .05} ${bh * .2}L${-bw * .05} ${bh * .2}Z`).attr('fill', look.ink);
  const key = g.append('g'); key.append('circle').attr('r', S * .14).attr('fill', 'none').attr('stroke', look.surface).attr('stroke-width', S * .055); key.append('rect').attr('x', S * .14).attr('y', -S * .027).attr('width', S * .52).attr('height', S * .054).attr('rx', 8).attr('fill', look.surface);
  [S * .46, S * .56].forEach(x => key.append('rect').attr('x', x).attr('y', S * .02).attr('width', S * .05).attr('height', S * .09).attr('rx', 5).attr('fill', look.surface));
  const rays = Array.from({length: 10}, (_, i) => { const a = (i / 10) * Math.PI * 2 + .3; return g.append('line').attr('x1', p.x + Math.cos(a) * S * .6).attr('y1', p.y - bh * .5 + Math.sin(a) * S * .6).attr('x2', p.x + Math.cos(a) * S * .85).attr('y2', p.y - bh * .5 + Math.sin(a) * S * .85).attr('stroke', look.accent).attr('stroke-width', 8).attr('stroke-linecap', 'round'); });
  const lab = text(g, p.x, p.y + bh / 2 + 150, p.label, {size: 96, role: 'head', color: st.fg, anchor: 'middle'}, look).style('font-style', 'italic');
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .2) * (1 - leave(t, p.life)));
      const into = glide(span(t, 0, .5)), kin = glide(span(t, p.at, .6)), turn = glide(span(t, p.at + .7, .45)), open = easeBack(span(t, p.at + 1.0, .5)), kout = glide(span(t, p.at + 1.3, .4));
      lock.attr('transform', `translate(${p.x} ${p.y + (1 - into) * 400})`);
      key.attr('transform', `translate(${p.x + mix(S * 1.3, 0, kin) + kout * S * .8 - S * .26 + 0} ${p.y + bh * .1 + (1 - into) * 400}) rotate(${turn * 90}) translate(${S * .26} 0)`).attr('opacity', (1 - kout) * span(t, p.at, .15));
      shackle.attr('transform', `translate(${open * bw * .02} ${-bh / 2 - open * bw * .22}) rotate(${open * -24} ${-bw * .28} 0)`);
      rays.forEach((r, i) => r.attr('opacity', Math.sin(Math.PI * span(t, p.at + 1.05 + (i % 3) * .05, .55)) * .9));
      lab.attr('opacity', glide(span(t, p.at + 1.2, .4)));
    },
  };
}
