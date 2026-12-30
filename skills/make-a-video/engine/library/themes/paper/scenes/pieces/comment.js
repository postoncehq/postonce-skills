import {page, person, write, group, stroke, box, list, ease, span} from '../../kit.js';
// The ending: comment one word. Only for something the user really sends.
export const meta = {duration: 3};
export const defaults = {word: 'GUIDE', dur: 3};
export function mount(el, p) {
  p = {...defaults, ...p}; const {g, color, alive} = page(el, p), at = list(p.at)[0] ?? .3, me = person(g, 280, 1040, 1.25, color), b = group(g, 590, 470); stroke(b, box(-370, -150, 740, 300, 50) + ' M-190 150 L-240 250 L-90 150', {fill: '#fff', c: color, w: 12}).draw(1); const T = write(b, 0, 0, p.word, {size: 190, room: 620}), nt = p.note ? group(g, 690, 850) : null; if (nt) write(nt, 0, 0, p.note, {size: 76, room: 540, lines: 2});
  return {seek(t) { alive(t); b.at(1, 0, 0, 0, 1); const n = Math.round(span(t, at, .4) * p.word.length); T.firstChild.textContent = p.word.slice(0, n) + (t % .6 < .3 && n < p.word.length ? '|' : ''); nt?.show(t, at + .5); me.go(t, [[0, 'stand'], [.15, 'point'], [at + .5, 'cheer']]); }};
}
