import {stage, text, fade, leave, glide, span, mix, easeBack} from '../../kit.js';
import {stageG} from './_deck.js';

// A dotted route wanders between pins; each pin drops in with a bounce when the route reaches it and its label rises
// beside it. A small traveller dot rides the line. Props: stops ([{label}] or strings), x, y (centre), spread [x, y],
// at, draw (s for the whole route).
export const meta = {duration: 4, live: true};
export const defaults = {x: 540, y: 1100, spread: [300, 380], at: .3, draw: 2.2, stops: ['Start', 'Middle', 'Turning point', 'Arrive']};

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, st = stageG(el, look, p), g = st.root.append('g'), d3 = window.d3, stops = p.stops.map(s => typeof s === 'string' ? {label: s} : s), n = stops.length;
  const pts = stops.map((s, i) => [p.x + (i % 2 ? 1 : -1) * p.spread[0] * (i === 0 || i === n - 1 ? .35 : .8), p.y - p.spread[1] + (n === 1 ? .5 : i / (n - 1)) * p.spread[1] * 2]);
  const route = g.append('path').attr('d', d3.line().curve(d3.curveCatmullRom.alpha(.7))(pts)).attr('fill', 'none').attr('stroke', st.fg).attr('stroke-width', 8).attr('stroke-linecap', 'round').attr('stroke-opacity', .9);
  const L = route.node().getTotalLength(); route.attr('stroke-dasharray', `1 22`);
  const cover = g.append('path').attr('d', d3.line().curve(d3.curveCatmullRom.alpha(.7))(pts)).attr('fill', 'none').attr('stroke', look.accent).attr('stroke-width', 10).attr('stroke-linecap', 'round').attr('stroke-dasharray', `0 ${L}`);
  const marks = stops.map((s, i) => {
    let best = 0, bd = 1e9; for (let k = 0; k <= 400; k++) { const q = route.node().getPointAtLength(k / 400 * L), dd = Math.hypot(q.x - pts[i][0], q.y - pts[i][1]); if (dd < bd) { bd = dd; best = k / 400; } }
    const c = g.append('g').attr('transform', `translate(${pts[i][0]} ${pts[i][1]})`), side = pts[i][0] < p.x ? 1 : -1;
    c.append('path').attr('d', 'M0 0C-36 -40 -38 -78 -38 -92A38 38 0 1 1 38 -92C38 -78 36 -40 0 0Z').attr('fill', i === n - 1 ? look.accent : look.surface).attr('filter', st.lift);
    c.append('circle').attr('cy', -92).attr('r', 14).attr('fill', i === n - 1 ? look.ink : look.accent);
    text(c, side * 90, -78, s.label ?? '', {size: 54, role: 'head', color: st.fg, anchor: side > 0 ? 'start' : 'end'}, look).style('font-style', 'italic');
    text(c, side * 90, -122, String(i + 1).padStart(2, '0'), {size: 20, role: 'mono', color: st.fg, anchor: side > 0 ? 'start' : 'end', weight: 500}, look).attr('opacity', .65);
    return {c, at: best};
  });
  const rider = g.append('circle').attr('r', 15).attr('fill', '#fff').attr('stroke', look.accent).attr('stroke-width', 6);
  return {
    seek(t) {
      g.attr('opacity', fade(t, 0, .25) * (1 - leave(t, p.life)));
      const q = glide(span(t, p.at, p.draw)), cur = route.node().getPointAtLength(L * q);
      cover.attr('stroke-dasharray', `${L * q} ${L}`); rider.attr('cx', cur.x).attr('cy', cur.y).attr('opacity', q > 0 && q < 1 ? 1 : 0);
      route.attr('stroke-opacity', .35);
      marks.forEach(({c, at}, i) => { const e = easeBack(span(q, at - .02, .14)); c.attr('opacity', q >= at - .02 ? 1 : 0).attr('transform', `translate(${pts[i][0]} ${pts[i][1] + (1 - Math.min(1, e)) * -110}) scale(${Math.max(.001, e)})`); });
    },
  };
}
