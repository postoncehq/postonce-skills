import {night, arrive, CARD, UI, DIM, TICK, pictures, pointer, button, h, set, list, span, esc, times, logo, ease} from '../../kit.js';
// A settings screen with one press. rows: [{label, img, note}], "pick" is the row pressed (or "button" is pressed), "done" is what it then says.
// "shown" as a recreation of the real screen: use the exact words the real product shows, or use screen.js with a real screenshot.
export const meta = {duration: 3};
export const defaults = {title: 'Settings', rows: [{label: 'One'}, {label: 'Two'}], pick: 0, dur: 2};
export async function mount(el, p) {
  p = {...defaults, ...p}; const rows = list(p.rows).slice(0, 5); await pictures(rows.map(x => x.img)); const {world, color, move} = night(el, p), at = list(p.at)[0] ?? Math.min(.9, p.dur * .55), rh = 150, all = 170 + rows.length * rh + (p.button ? 170 : 20), top = 690 - all / 2, c = h(world, {left: 90, top, width: 900, height: all, ...CARD});
  h(c, {left: 48, top: 48, font: `700 60px ${UI}`}, esc(p.title));
  const R = rows.map((x, i) => { const r = h(c, {left: 26, top: 160 + i * rh, width: 844, height: rh - 14, borderRadius: 28}); if (x.img) logo(r, 74, 68, 92, x.img); h(r, {left: x.img ? 146 : 26, top: x.note ? 24 : 42, font: `600 50px/1.1 ${UI}`, whiteSpace: 'nowrap'}, esc(x.label)); if (x.note) h(r, {left: x.img ? 146 : 26, top: 82, font: `500 36px ${UI}`, color: DIM}, esc(x.note)); return r; });
  const row = R[p.pick], bt = p.button ? button(c, 48, 170 + rows.length * rh, 804, p.button, color) : null, target = bt ? [540, top + 170 + rows.length * rh + 60] : [560, top + 160 + p.pick * rh + 70], go = pointer(world, [target[0] + 260, target[1] + 330], target, at), ok = h(bt ? c : row, bt ? {left: 48, top: 170 + rows.length * rh, width: 804, height: 104, borderRadius: 30, background: '#1fa35c', color: '#fff', font: `700 44px/104px ${UI}`, textAlign: 'center'} : {right: 26, top: 40, display: 'flex', gap: 16, alignItems: 'center', font: `600 42px ${UI}`}, bt ? esc(p.done ?? 'Done') : p.done ? TICK('#1fa35c') + esc(p.done) : '');
  return {seek(t) { move(t, p.dur); if (!bt) set(row, {background: `rgba(255,255,255,${(.12 * span(t, at - .12, .15)).toFixed(3)})`, boxShadow: t >= at ? `inset 0 0 0 4px ${color}` : 'none'}); set(ok, {opacity: p.done ? span(t, at + .08, .12) : 0}); go(t); }};
}
