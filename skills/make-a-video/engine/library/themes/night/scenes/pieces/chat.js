import {night, arrive, CARD, UI, DIM, pictures, h, set, list, span, esc, times, wrap, logo} from '../../kit.js';
// A chat with an assistant: "ask" is typed, "reply" lines arrive. app: {img, label}. at: [typing starts, reply line 1, 2, ...].
export const meta = {duration: 5};
export const defaults = {app: {label: 'Assistant'}, ask: 'Ask something', reply: [], dur: 4};
export async function mount(el, p) {
  p = {...defaults, ...p}; const re = list(p.reply).slice(0, 4); await pictures(p.app.img, re.map(x => x.img)); const {world, color, move} = night(el, p), [ta, ...ra] = times(p.at, 1 + re.length, p.dur, .15), askLines = wrap(p.ask, 640, 50, UI, 500, 4), ah = askLines.length * 64 + 56;
  const lines = re.map(x => wrap(x.label ?? x, x.img ? 600 : 700, 48, UI, 500, 3)), hs = lines.map(l => l.length * 62 + 44), all = 130 + 50 + ah + hs.reduce((a, b) => a + b + 14, 30) + 30, top = Math.max(250, 690 - all / 2), c = h(world, {left: 90, top, width: 900, height: all, ...CARD});
  logo(c, 86, 72, 76, p.app.img, p.app.label); h(c, {left: 144, top: 42, font: `600 46px ${UI}`}, esc(p.app.label)); h(c, {left: 0, right: 0, top: 130, height: 2, background: 'rgba(255,255,255,.1)'});
  const q = h(c, {right: 40, top: 160, maxWidth: 740, padding: '26px 34px', borderRadius: 34, background: color, color: '#fff', font: `500 50px/64px ${UI}`, whiteSpace: 'pre', minHeight: ah}), n = askLines.join('\n').length, fast = Math.min(n / 38, Math.max(.4, (ra[0] ?? p.dur * .8) - ta - .25));
  let y = 160 + ah + 34; const rows = re.map((x, i) => { const r = h(c, {left: 44, top: y, width: 812, height: hs[i], font: `500 48px/62px ${UI}`, padding: x.img ? '22px 0 0 108px' : '22px 0', whiteSpace: 'pre'}, lines[i].map(esc).join('\n')); if (x.img) logo(r, 44, 54, 80, x.img); y += hs[i] + 14; return r; });
  return {seek(t) { move(t, p.dur); const k = Math.floor(span(t, ta, fast) * n), txt = askLines.join('\n'); if (q.k !== k) { q.k = k; q.innerHTML = `${esc(txt.slice(0, k))}<span style="opacity:0">${esc(txt.slice(k))}</span>`; } set(q, {opacity: k ? 1 : .25}); rows.forEach((r, i) => arrive(r, t, ra[i], '', 30)); }};
}
