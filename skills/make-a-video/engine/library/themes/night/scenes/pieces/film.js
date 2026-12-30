import {night, pictures, h, set, UI, HEAD, esc, mix, CARD, span} from '../../kit.js';
// "You film it": a phone recording. img (optional) is a real picture of the user or their thing; without one the phone shows the line to say.
export const meta = {duration: 3};
export const defaults = {line: 'Say your first line', dur: 2};
export async function mount(el, p) {
  p = {...defaults, ...p}; await pictures(p.img); const {world, color, move} = night(el, p), c = h(world, {left: 310, top: 250, width: 460, height: 890, borderRadius: 74, background: '#000', border: '14px solid #2a2d38', boxShadow: '0 60px 140px rgba(0,0,0,.7)', overflow: 'hidden'});
  h(c, {inset: 0, background: p.img ? `url("${p.img}") center/cover` : `linear-gradient(200deg,${color},#0c0e15 75%)`}); if (!p.img) h(c, {left: 34, right: 34, top: 210, font: `750 60px/1.15 ${HEAD}`, color: '#fff'}, esc(p.line));
  const rec = h(c, {left: 130, top: 40, width: 172, height: 58, borderRadius: 30, background: 'rgba(0,0,0,.5)', color: '#fff', font: `650 34px/58px ${UI}`, textAlign: 'center'}, '0:00'), dot = h(c, {left: 180, bottom: 44, width: 74, height: 74, borderRadius: 16, background: '#ff3b30'}); h(c, {left: 157, bottom: 21, width: 120, height: 120, borderRadius: '50%', border: '8px solid #fff'});
  return {seek(t) { move(t, p.dur); rec.textContent = '0:0' + Math.min(9, Math.floor(t * 2)); set(dot, {opacity: .7 + .3 * Math.cos(t * 6), transform: `scale(${(.92 + .06 * Math.cos(t * 6)).toFixed(3)})`}); }};
}
