// Paper: a marker drawing on squared notebook paper, one coloured marker (the brand's colour) and a small character. Original work.
export * from '../../_shared/base.js';
import {exampleTag, root, s, h, W, H, clamp, mix, ease, back, hash, span, fit, wrap} from '../../_shared/base.js';
export const INK = '#1c1b1a', HAND = '"Gochi Hand"', NOTE = '"Patrick Hand"';
/** The page. draw(t) keeps every line slightly alive, like hand-drawn frames. */
export function page(el, p) {
  const r = root(el, '#fbfaf5'), color = p.brand?.color || '#2f6bff';
  h(r, {inset: 0, backgroundImage: 'linear-gradient(#dfe8ee 2px,transparent 2px),linear-gradient(90deg,#dfe8ee 2px,transparent 2px)', backgroundSize: '60px 60px', opacity: .75});
  const svg = s(r, 'svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, style: 'position:absolute;inset:0;overflow:visible'}), defs = s(svg, 'defs');
  const id = 'boil' + (page.n = (page.n ?? 0) + 1), f = s(defs, 'filter', {id, x: '-5%', y: '-5%', width: '110%', height: '110%'});
  const noise = s(f, 'feTurbulence', {type: 'fractalNoise', baseFrequency: .012, numOctaves: 2, seed: 1, result: 'n'}); s(f, 'feDisplacementMap', {in: 'SourceGraphic', in2: 'n', scale: 7});
  const g = s(svg, 'g', {filter: `url(#${id})`});
  if (p.example) exampleTag(r, true);
  return {r, g, color, alive: t => noise.setAttribute('seed', 1 + Math.floor(t * 6) % 3)};
}
/** A stroke that draws itself: draw(q). */
export function stroke(g, d, {w = 9, c = INK, fill = 'none'} = {}) {
  const n = s(g, 'path', {d, fill, stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': '1 1.2'});
  n.draw = q => { n.style.opacity = q > 0 ? 1 : 0; n.setAttribute('stroke-dashoffset', (1 - clamp(q)).toFixed(4)); if (fill !== 'none') n.style.fillOpacity = clamp(q * 2 - 1); }; n.draw(0); return n;
}
/** A group that pops in about its own centre: show(t, at). */
export function group(g, x, y) { const n = s(g, 'g'); n.at = (sc = 1, dx = 0, dy = 0, rot = 0, o = 1) => { n.setAttribute('transform', `translate(${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}) rotate(${rot.toFixed(2)}) scale(${sc.toFixed(3)})`); n.style.opacity = o; }; n.show = (t, at, rot = 0) => n.at(at <= -.4 ? 1 : .5 + .5 * back(span(t, at, .28)), 0, 0, rot, t >= at ? 1 : 0); n.at(); return n; }
export function write(g, x, y, str, {size = 70, c = INK, room = 900, font = HAND, anchor = 'middle', lines = 1} = {}) {
  let ls = lines > 1 ? wrap(str, room, size, font, 400, lines) : [String(str ?? '')]; const z = Math.min(...ls.map(l => fit(l, room, size, font, 400)));
  const n = s(g, 'text', {x, y, 'text-anchor': anchor, fill: c, 'font-family': font.replaceAll('"', ''), 'font-size': z, 'dominant-baseline': 'middle'});
  ls.forEach((l, i) => { const e = s(n, 'tspan', {x, y: y + (i - (ls.length - 1) / 2) * z * 1.05}); e.textContent = l; }); n.size = z; return n;
}
export const box = (x, y, w, hh, k = 14) => `M${x + k} ${y} L${x + w - k} ${y + 3} Q${x + w} ${y} ${x + w} ${y + k} L${x + w - 3} ${y + hh - k} Q${x + w} ${y + hh} ${x + w - k} ${y + hh} L${x + k} ${y + hh - 4} Q${x} ${y + hh} ${x} ${y + hh - k} L${x + 3} ${y + k} Q${x} ${y} ${x + k} ${y} Z`;
export const loop = (x, y, w, hh) => { const a = w / 2, b = hh / 2; return `M${x - a * .3} ${y - b} C${x + a * 1.1} ${y - b * 1.25} ${x + a * 1.25} ${y + b * .9} ${x} ${y + b} C${x - a * 1.3} ${y + b * 1.05} ${x - a * 1.2} ${y - b * .95} ${x + a * .25} ${y - b * 1.08}`; };
export const cross = (x, y, w, hh) => [`M${x - w / 2} ${y - hh / 2} Q${x} ${y - 10} ${x + w / 2} ${y + hh / 2}`, `M${x + w / 2} ${y - hh / 2} Q${x + 8} ${y} ${x - w / 2} ${y + hh / 2}`];
/** A curved arrow from a to b: draw(q). */
export function arrow(g, a, b, {c = INK, w = 9, bend = .16, head = 34} = {}) {
  const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * bend, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend, an = Math.atan2(b[1] - my, b[0] - mx), tip = k => `${b[0] - Math.cos(an + k) * head} ${b[1] - Math.sin(an + k) * head}`;
  const l = stroke(g, `M${a[0]} ${a[1]} Q${mx} ${my} ${b[0]} ${b[1]}`, {c, w}), t = stroke(g, `M${tip(.5)} L${b[0]} ${b[1]} L${tip(-.5)}`, {c, w});
  return {draw: q => { l.draw(q * 1.35); t.draw(q > .75 ? (q - .7) / .3 : 0); }};
}
/** Small drawings for things the user has no picture of: {"draw": "camera", "label": "film"}. */
export const DRAWN = {"camera": "M-40 -18 L-20 -18 L-12 -30 L12 -30 L20 -18 L40 -18 L40 28 L-40 28 Z M15 5 A15 15 0 1 1 -15 5 A15 15 0 1 1 15 5", "phone": "M-20 -40 L20 -40 Q25 -40 25 -34 L25 34 Q25 40 20 40 L-20 40 Q-25 40 -25 34 L-25 -34 Q-25 -40 -20 -40 Z M-6 32 L6 32", "calendar": "M-36 -28 L36 -28 L36 34 L-36 34 Z M-36 -10 L36 -10 M-18 -38 L-18 -20 M18 -38 L18 -20 M-20 4 L-14 4 M-3 4 L3 4 M14 4 L20 4 M-20 20 L-14 20 M-3 20 L3 20", "clock": "M36 0 A36 36 0 1 1 -36 0 A36 36 0 1 1 36 0 M0 -22 L0 2 L16 12", "money": "M-40 -22 L40 -22 L40 22 L-40 22 Z M11 0 A11 11 0 1 1 -11 0 A11 11 0 1 1 11 0 M-30 -12 L-26 -12 M26 12 L30 12", "heart": "M0 32 C-50 0 -34 -36 -14 -32 C-6 -30 0 -22 0 -16 C0 -22 6 -30 14 -32 C34 -36 50 0 0 32 Z", "mail": "M-40 -26 L40 -26 L40 28 L-40 28 Z M-40 -26 L0 6 L40 -26", "laptop": "M-30 -28 L30 -28 L30 16 L-30 16 Z M-42 28 L42 28 L34 16 L-34 16 Z", "idea": "M-12 20 C-12 8 -26 2 -26 -14 A26 26 0 0 1 26 -14 C26 2 12 8 12 20 Z M-10 30 L10 30 M-5 38 L5 38", "book": "M0 -24 C-12 -34 -30 -32 -40 -28 L-40 28 C-30 24 -12 24 0 32 C12 24 30 24 40 28 L40 -28 C30 -32 12 -34 0 -24 Z M0 -24 L0 32", "cup": "M-30 -18 L22 -18 L16 32 L-24 32 Z M20 -8 C42 -12 42 18 18 18 M-14 -28 C-20 -34 -8 -38 -14 -44 M4 -28 C-2 -34 10 -38 4 -44", "home": "M-38 0 L0 -36 L38 0 M-28 -8 L-28 34 L28 34 L28 -8 M-8 34 L-8 10 L8 10 L8 34", "shop": "M-34 -10 L-34 34 L34 34 L34 -10 M-40 -10 L-32 -34 L32 -34 L40 -10 C36 2 24 2 20 -10 C16 2 4 2 0 -10 C-4 2 -16 2 -20 -10 C-24 2 -36 2 -40 -10 Z M4 34 L4 12 L22 12 L22 34", "cart": "M-40 -28 L-28 -28 L-16 14 L28 14 L36 -16 L-24 -16 M-6 28 A6 6 0 1 1 -18 28 A6 6 0 1 1 -6 28 M26 28 A6 6 0 1 1 14 28 A6 6 0 1 1 26 28", "star": "M0 -36 L11 -12 L36 -9 L17 8 L23 34 L0 20 L-23 34 L-17 8 L-36 -9 L-11 -12 Z", "mic": "M-12 -36 Q0 -46 12 -36 L12 0 Q0 12 -12 0 Z M-24 -6 C-24 28 24 28 24 -6 M0 20 L0 36 M-14 36 L14 36", "bread": "M-36 -4 C-48 -30 -10 -34 0 -32 C10 -34 48 -30 36 -4 L36 28 L-36 28 Z M-16 -14 L-10 4 M2 -16 L8 2 M20 -14 L26 4", "bag": "M-30 -12 L30 -12 L36 36 L-36 36 Z M-14 -12 C-14 -42 14 -42 14 -12", "chart": "M-36 -34 L-36 32 L38 32 M-22 32 L-22 10 M-4 32 L-4 -4 M14 32 L14 -18 M30 32 L30 -32", "play": "M-40 -28 L40 -28 L40 28 L-40 28 Z M-10 -14 L16 0 L-10 14 Z", "dumbbell": "M-18 0 L18 0 M-18 -22 L-30 -22 L-30 22 L-18 22 Z M18 -22 L30 -22 L30 22 L18 22 Z M-30 -10 L-40 -10 L-40 10 L-30 10 M30 -10 L40 -10 L40 10 L30 10", "plant": "M-20 10 L20 10 L14 38 L-14 38 Z M0 10 L0 -14 M0 -4 C-32 -4 -30 -32 -26 -34 C-6 -32 0 -20 0 -4 M0 -12 C26 -14 28 -34 26 -40 C8 -38 0 -28 0 -12"};
/** A thing in a hand-drawn frame: the user's picture or logo, or its name. Drawn about 0,0. */
export function thing(g, x, y, z, item, sizes, {c = INK, fill = '#fff', label = true} = {}) {
  const n = group(g, x, y); s(n, 'path', {d: box(-z / 2, -z / 2, z, z, z * .14), fill, stroke: c, 'stroke-width': 8, 'stroke-linejoin': 'round'});
  if (item?.draw) { const d = DRAWN[item.draw]; if (!d) throw Error(`No drawing called "${item.draw}". There are: ${Object.keys(DRAWN).join(', ')}`); const k = z * .0074; s(n, 'path', {d, transform: `scale(${k})`, fill: 'none', stroke: c, 'stroke-width': 8 / k, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}); if (label && item.label) write(n, 0, z / 2 + 38, item.label, {size: 46, room: z * 1.4, font: NOTE}); }
  else if (item?.img) { const k = z * (/\.(jpe?g|webp)$/i.test(item.img) ? .86 : .62), d = sizes[item.img], q = Math.min(k / d.w, k / d.h); s(n, 'image', {href: item.img, x: -d.w * q / 2, y: -d.h * q / 2, width: d.w * q, height: d.h * q}); if (label && item.label) write(n, 0, z / 2 + 38, item.label, {size: 46, room: z * 1.4, font: NOTE}); }
  else write(n, 0, 0, item?.label ?? item, {size: z * .34, room: z * .82, lines: 2});
  return n;
}
/** The character. Poses are joints; go(t, [[at, pose], ...]) moves between them. */
const P = {
  stand: {n: [0, -150], le: [-62, -84], lh: [-66, -14], re: [62, -84], rh: [66, -14], tilt: 0, mouth: .35, eye: 1},
  think: {n: [4, -150], le: [-52, -78], lh: [26, -70], re: [66, -92], rh: [30, -176], tilt: -7, mouth: -.1, eye: 1},
  tired: {n: [26, -132], le: [-22, -66], lh: [-34, 8], re: [48, -60], rh: [44, 14], tilt: 17, mouth: -.8, eye: .25},
  cheer: {n: [0, -156], le: [-78, -196], lh: [-96, -286], re: [78, -196], rh: [96, -286], tilt: -4, mouth: 1, eye: 1},
  point: {n: [0, -150], le: [-60, -84], lh: [-50, -14], re: [86, -160], rh: [172, -206], tilt: 4, mouth: .6, eye: 1},
  hold: {n: [0, -150], le: [-46, -78], lh: [48, -104], re: [58, -80], rh: [92, -112], tilt: 5, mouth: .4, eye: 1},
  shrug: {n: [0, -146], le: [-84, -88], lh: [-134, -148], re: [84, -88], rh: [134, -148], tilt: 9, mouth: -.35, eye: 1},
};
export const POSES = Object.keys(P);
export function person(g, x, y, z, color) {
  const n = group(g, x, y), st = {fill: 'none', stroke: INK, 'stroke-width': 11, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'};
  s(n, 'path', {...st, d: 'M-22 0 Q-26 60 -30 124 L-54 126 M22 0 Q26 60 30 124 L54 126'});
  const la = s(n, 'path', st), body = s(n, 'path', {...st, fill: color}), head = s(n, 'g');
  s(head, 'circle', {cx: 0, cy: -58, r: 58, fill: '#fff', stroke: INK, 'stroke-width': 11}); s(head, 'path', {...st, 'stroke-width': 9, d: 'M-34 -106 Q-20 -142 -4 -114 Q8 -146 24 -112 Q40 -132 42 -98'});
  const eyes = [-18, 24].map(ex => s(head, 'ellipse', {cx: ex, cy: -62, rx: 6.5, ry: 9, fill: INK})), mouth = s(head, 'path', {...st, 'stroke-width': 8}), ra = s(n, 'path', st), phone = s(n, 'path', {...st, 'stroke-width': 8, fill: '#fff'});
  return {node: n, go(t, poses, prop) {
    let i = 0; while (i + 1 < poses.length && t >= poses[i + 1][0]) i++;
    const a = P[poses[Math.max(0, i - 1)][1]] ?? P.stand, b = P[poses[i][1]] ?? P.stand, q = i ? back(span(t, poses[i][0], .3), 1.2) : 1, v = k => [mix(a[k][0], b[k][0], q), mix(a[k][1], b[k][1], q)], m = k => mix(a[k], b[k], q), bob = Math.sin(t * 2.6) * 4;
    const nk = v('n'), arm = (e, hd, sx) => `M${nk[0] + sx * 30} ${nk[1] + 22 + bob} Q${v(e)[0]} ${v(e)[1] + bob} ${v(hd)[0]} ${v(hd)[1] + bob}`;
    la.setAttribute('d', arm('le', 'lh', -1)); ra.setAttribute('d', arm('re', 'rh', 1));
    body.setAttribute('d', `M${nk[0] - 32} ${nk[1] + 8 + bob} Q${nk[0]} ${nk[1] - 8 + bob} ${nk[0] + 32} ${nk[1] + 8 + bob} L40 4 Q0 16 -40 4 Z`);
    head.setAttribute('transform', `translate(${nk[0]} ${nk[1] + bob + 2}) rotate(${m('tilt').toFixed(2)})`);
    const blink = t % 2.9 > 2.78 ? .12 : 1; eyes.forEach(e => e.setAttribute('ry', (9 * m('eye') * blink + .8).toFixed(1)));
    const mo = m('mouth'); mouth.setAttribute('d', `M-14 ${-30 - mo * 4} Q3 ${-30 + mo * 22} 20 ${-30 - mo * 4}`);
    const hd = v('rh'); phone.style.opacity = prop === 'phone' ? 1 : 0; phone.setAttribute('d', box(hd[0] - 4, hd[1] - 62 + bob, 52, 92, 8));
    n.at(z, 0, 0, 0, 1);
  }};
}
