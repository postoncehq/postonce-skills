import {stage, card, text, measure, shade} from '../../kit.js';

// Shared by the carousel-family pieces: a list of cards (props.items: strings, or {label, src}) and one way to draw a
// card face in the theme's look. Faces are centred on (0, 0) so a piece can rotate and scale them about their middle.
const DEFAULT = ['Hook', 'Proof', 'Story', 'Offer', 'Tip', 'Result', 'Next', 'Save', 'Share'];

export function deckItems(p, n) {
  const list = Array.isArray(p.items) && p.items.length ? p.items : Array.from({length: n}, (_, i) => DEFAULT[i % DEFAULT.length]);
  return Array.from({length: n}, (_, i) => { const it = list[i % list.length]; return typeof it === 'string' ? {label: it} : {...it}; });
}

/** Decode every picture before the first seek, so a frame is never drawn without its image. */
export async function preload(items) {
  await Promise.all(items.filter(it => it.src).map(async it => { const img = new Image(); img.src = it.src; await img.decode().catch(() => {}); }));
}

let uid = 0;
/** A card face, centred on 0,0. A picture fills it (rounded) with a label pill; otherwise a big number and the label. */
export function face(parent, st, it, i, w, h) {
  const paper = st.look.card === 'paper', look = paper ? {...st.look, radius: Math.max(st.look.radius ?? 24, w * .08)} : st.look, g = parent.append('g'), r = Math.min(look.radius ?? 24, w * .14), tint = tintOf(look, i);
  const c = card(g, {...st, look}, -w / 2, -h / 2, w, h);
  if (it.src) {
    const id = `${st.id}-f${++uid}`;
    st.defs.append('clipPath').attr('id', id).append('rect').attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h).attr('rx', r);
    c.append('image').attr('href', it.src).attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h).attr('preserveAspectRatio', 'xMidYMid slice').attr('clip-path', `url(#${id})`);
    if (it.label) {
      const size = Math.max(18, h * .075), pw = measure(it.label, look, 'body', size, 700) + size * 1.6;
      c.append('rect').attr('x', -pw / 2).attr('y', h / 2 - size * 2.6).attr('width', pw).attr('height', size * 1.8).attr('rx', size * .9).attr('fill', look.surface).attr('fill-opacity', .88);
      text(c, 0, h / 2 - size * 1.35, it.label, {size, color: look.ink, anchor: 'middle', weight: 700}, look);
    }
  } else {
    c.append('rect').attr('x', -w / 2 + w * .12).attr('y', -h / 2 + h * .1).attr('width', w * .22).attr('height', Math.max(6, h * .014)).attr('rx', 4).attr('fill', paper ? look.accent : tint);
    if (paper) {                                                                   // editorial: mono folio, giant serif numeral, italic label, hairline rule
      text(c, w / 2 - w * .12, -h / 2 + h * .105, `NO. ${String(i + 1).padStart(2, '0')}`, {size: Math.max(14, h * .045), role: 'mono', color: look.dim, anchor: 'end', weight: 500}, look);
      text(c, 0, h * .08, String(i + 1).padStart(2, '0'), {size: h * .34, role: 'head', color: tint, anchor: 'middle'}, look);
      c.append('line').attr('x1', -w / 2 + w * .12).attr('x2', w / 2 - w * .12).attr('y1', h * .2).attr('y2', h * .2).attr('stroke', look.line).attr('stroke-width', 1.5);
      const size = Math.min(h * .09, h * .09 * (w * .76) / Math.max(1, measure(it.label ?? '', look, 'head', h * .09)));
      text(c, 0, h * .33, it.label ?? '', {size, role: 'head', color: look.ink, anchor: 'middle'}, look).style('font-style', 'italic');
    } else {
      text(c, 0, h * .06, String(i + 1).padStart(2, '0'), {size: h * .3, role: 'head', color: tint, anchor: 'middle'}, look);
      const size = Math.min(h * .085, h * .085 * (w * .8) / Math.max(1, measure(it.label ?? '', look, 'body', h * .085, 700)));
      text(c, 0, h * .3, it.label ?? '', {size, color: look.ink, anchor: 'middle', weight: 700}, look);
    }
  }
  return g;
}

/** The back of a card (shown before a flip): the accent, with an inner outline and a ring. */
export function back(parent, st, w, h, i = 0) {
  const paper = st.look.card === 'paper', look = st.look, g = parent.append('g'), r = Math.min(paper ? Math.max(look.radius ?? 24, w * .08) : (look.radius ?? 24), w * .14), tint = paper ? look.ink : (i % 2 ? look.accent2 : look.accent);
  g.append('rect').attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h).attr('rx', r).attr('fill', tint).attr('filter', st.lift);
  g.append('rect').attr('x', -w / 2 + w * .06).attr('y', -h / 2 + w * .06).attr('width', w * .88).attr('height', h - w * .12).attr('rx', r * .7).attr('fill', 'none').attr('stroke', paper ? look.accent : '#fff').attr('stroke-opacity', paper ? .8 : .5).attr('stroke-width', 3);
  g.append('circle').attr('r', w * .14).attr('fill', 'none').attr('stroke', paper ? look.accent : '#fff').attr('stroke-opacity', .7).attr('stroke-width', 4);
  return g;
}

/** A photo area centred on 0,0 (w x h, rounded): the picture when `it.src` is set, otherwise a quiet placeholder scene
 *  (sky, sun, two hills) drawn from the look. Returns the group. */
export function photo(parent, st, it, w, h, rx = 8) {
  const {look} = st, g = parent.append('g'), id = `${st.id}-p${++uid}`;
  st.defs.append('clipPath').attr('id', id).append('rect').attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h).attr('rx', rx);
  const c = g.append('g').attr('clip-path', `url(#${id})`);
  if (it.src) c.append('image').attr('href', it.src).attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h).attr('preserveAspectRatio', 'xMidYMid slice');
  else {
    c.append('rect').attr('x', -w / 2).attr('y', -h / 2).attr('width', w).attr('height', h).attr('fill', look.line).attr('fill-opacity', .55);
    c.append('circle').attr('cx', w * .22).attr('cy', -h * .22).attr('r', w * .11).attr('fill', look.accent).attr('fill-opacity', .95);
    c.append('path').attr('d', `M${-w / 2} ${h * .5}L${-w / 2} ${h * .12}Q${-w * .2} ${-h * .12} ${w * .05} ${h * .16}T${w / 2} ${h * .05}L${w / 2} ${h * .5}Z`).attr('fill', look.dim).attr('fill-opacity', .85);
    c.append('path').attr('d', `M${-w / 2} ${h * .5}L${-w / 2} ${h * .3}Q${-w * .1} ${h * .12} ${w * .22} ${h * .32}T${w / 2} ${h * .26}L${w / 2} ${h * .5}Z`).attr('fill', look.ink).attr('fill-opacity', .9);
  }
  return g;
}

/** Seeded random in 0..1 (no Math.random: a piece must draw the same frame every time). */
export const rand = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A stage with an optional ground (props.ground): a deep-to-wine gradient with soft light pools, drawn from the theme's
 *  own ink/dim/line/accent, for elements that take over the frame. `st.fg` is the colour for text set straight on it. */
export function stageG(el, look, p = {}) {
  const st = stage(el, look); st.fg = p.ground ? look.surface : look.ink;
  if (!p.ground) return st;
  const id = `${st.id}-gd`, grad = st.defs.append('linearGradient').attr('id', id).attr('gradientUnits', 'userSpaceOnUse').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 1920);
  [[0, shade(look.ink, -.5)], [.58, look.dim], [1, look.ink]].forEach(([o, c]) => grad.append('stop').attr('offset', o).attr('stop-color', c));
  const pool = (name, color, op) => { const r = st.defs.append('radialGradient').attr('id', `${id}-${name}`); r.append('stop').attr('offset', 0).attr('stop-color', color).attr('stop-opacity', op); r.append('stop').attr('offset', 1).attr('stop-color', color).attr('stop-opacity', 0); };
  pool('a', look.dim, .7); pool('b', look.line, .3); pool('c', look.accent, .16);
  const ground = st.svg.insert('g', ':first-child');
  ground.append('rect').attr('width', 1080).attr('height', 1920).attr('fill', `url(#${id})`);
  [['a', 520, 1000, 900], ['b', 900, 1500, 640], ['c', 300, 520, 520]].forEach(([n, x, y, r]) => ground.append('circle').attr('cx', x).attr('cy', y).attr('r', r).attr('fill', `url(#${id}-${n})`));
  for (const y of [260, 1470]) ground.append('line').attr('x1', 72).attr('x2', 1008).attr('y1', y).attr('y2', y).attr('stroke', look.surface).attr('stroke-opacity', .16).attr('stroke-width', 1.5);
  return st;
}
/** Colour of card i's numeral: paper (editorial) looks keep every number in ink and use gold only as a hairline. */
export const tintOf = (look, i) => look.card === 'paper' ? look.ink : (i % 2 ? look.accent2 : look.accent);
