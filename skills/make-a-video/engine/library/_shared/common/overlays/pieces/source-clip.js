import {quoteMarks} from '/library/_shared/quote-marks.js';

// A clip of a source: a real screenshot of an article, a post or a page on a sheet, with the key passage marked while it
// is said. The sheet arrives on the beat, the view can push in on the passage, and each mark draws itself: a highlighter
// wipe, an underline, a pen box, a loop round a number, a tick. A tab names the source. Screenshots only: the words on
// the sheet are the source's own, never retyped.
// Shared piece: the sheet, the pen and the tab wear the theme's look (theme.json `look`): `card` decides the sheet
// (flat: soft shadow · glass: light rim · outline: ruled edge · paper: block shadow), `clip: "tape"` tapes it up,
// `hand: true` makes pen marks wobble like a hand drew them, `marker` and `pen` set the two inks.
// Props: src (from `npm run clip`, which also writes <src>.json with where every word is), imgWidth / imgHeight (the
// screenshot's pixels, when it cannot be read), x / y / width / height (the sheet in the frame; the height follows the
// crop when left out), crop {x, y, width, height} (the part of the screenshot shown, in its pixels), focus (a second crop
// the view pushes in to) with pushAt / push (seconds), marks [{x, y, width, height, at, style, color}] (boxes in
// screenshot pixels, one per line of text; style marker | underline | box | circle | tick), quotes [{text, at, style,
// color, every}] (the passage itself: its boxes come from <src>.json, one mark per line, `every` seconds apart), sweep
// (seconds a mark takes), color (the marker), tilt (degrees), enter (rise | drop | left | right | pop | cut), label (the
// source tab), labelAt (top | bottom), backdrop (a colour behind the sheet, for a full-screen cutaway).
export const meta = {duration: 3.5, live: true};
export const defaults = {src: '', imgWidth: 1170, imgHeight: 900, x: 60, y: 300, width: 960, height: null, crop: null, focus: null, pushAt: .5, push: 1.6,
  marks: [], quotes: [], sweep: .32, color: null, tilt: null, enter: 'pop', label: '', labelAt: 'top', backdrop: ''};

const NS = 'http://www.w3.org/2000/svg';
let ids = 0;
const node = (parent, tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); parent.appendChild(n); return n; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), span = (t, start, len) => clamp((t - start) / Math.max(1e-6, len));
const glide = x => 1 - Math.pow(1 - clamp(x), 4), io = x => x * x * (3 - 2 * x), back = x => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const hash = (i, seed) => { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
const lum = hex => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16); return ((n >> 16 & 255) * .2126 + (n >> 8 & 255) * .7152 + (n & 255) * .0722) / 255; };
const LOOK = {surface: '#FFFFFF', ink: '#111111', line: '#D9DCE2', accent: '#E5322D', head: 'Inter', headWeight: 800, card: 'flat', radius: 16};

export async function mount(el, props = defaults, {look: given} = {}) {
  const p = {...defaults, ...props}, look = {...LOOK, ...given}, pic = new Image();
  if (p.src) await new Promise(done => { pic.onload = pic.onerror = done; pic.src = p.src; });
  let found = null;                                           // where every word is, written by npm run clip
  if (p.src && [].concat(p.quotes ?? []).length) found = await fetch(p.src.replace(/\.[a-z0-9]+$/i, '.json')).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const iw = pic.naturalWidth || found?.width || p.imgWidth, ih = pic.naturalHeight || found?.height || p.imgHeight;
  const crop = {x: 0, y: 0, width: iw, height: ih, ...p.crop}, w = p.width, h = p.height ?? Math.round(w * crop.height / crop.width);
  // The view keeps the sheet's shape: a crop of another shape is widened or heightened around its centre.
  const shaped = c => { const r = w / h, cx = c.x + c.width / 2, cy = c.y + c.height / 2, width = Math.max(c.width, c.height * r), height = width / r;
    return {x: clamp(cx - width / 2, 0, Math.max(0, iw - width)), y: clamp(cy - height / 2, 0, Math.max(0, ih - height)), width, height}; };
  const from = shaped(crop), to = p.focus ? shaped({...crop, ...p.focus}) : from, k = from.width / w;      // k: one frame pixel in picture pixels
  const kind = look.card ?? 'flat', hand = look.hand ?? ['paper', 'outline'].includes(kind), taped = look.clip === 'tape';
  const marker = p.color ?? look.marker ?? '#FFE04A', pen = look.pen ?? look.accent, tilt0 = p.tilt ?? (taped ? -1.5 : 0);
  const r = kind === 'glass' ? Math.min(28, (look.radius ?? 24) * .6) : kind === 'flat' ? Math.min(12, look.radius ?? 12) : kind === 'paper' ? 6 : 3;

  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: '0 0 1080 1920', preserveAspectRatio: 'xMidYMid meet'}), id = `source-clip-${++ids}`, defs = node(svg, 'defs');
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  const backdrop = p.backdrop ? node(svg, 'rect', {x: -200, y: -200, width: 1480, height: 2320, fill: p.backdrop}) : null;
  node(node(defs, 'filter', {id, x: '-15%', y: '-15%', width: '130%', height: '140%'}), 'feDropShadow', {dx: 0, dy: kind === 'glass' ? 22 : 14, stdDeviation: kind === 'glass' ? 30 : 20, 'flood-color': '#000', 'flood-opacity': kind === 'glass' ? .28 : .45});
  node(node(defs, 'clipPath', {id: id + '-clip'}), 'rect', {x: p.x, y: p.y, width: w, height: h, rx: r});
  const cx = p.x + w / 2, cy = p.y + h / 2, sheet = node(svg, 'g');
  if (kind === 'paper') node(sheet, 'rect', {x: p.x + 12, y: p.y + 14, width: w, height: h, rx: r, fill: look.ink, 'fill-opacity': .28});
  const card = node(sheet, 'g', kind === 'paper' ? {} : {filter: `url(#${id})`});
  node(card, 'rect', {x: p.x, y: p.y, width: w, height: h, rx: r, fill: '#FFFFFF'});
  const clipped = node(card, 'g', {'clip-path': `url(#${id}-clip)`}), view = node(clipped, 'svg', {x: p.x, y: p.y, width: w, height: h, preserveAspectRatio: 'none'});
  view.style.isolation = 'isolate';
  if (p.src) node(view, 'image', {href: p.src, x: 0, y: 0, width: iw, height: ih, preserveAspectRatio: 'none'});

  // every quote becomes one mark per line of text it runs over
  const asked = [].concat(p.marks ?? []).map(m => ({...m}));
  for (const q of [].concat(p.quotes ?? [])) quoteMarks(found?.words, q.text).forEach((b, i) => asked.push({...b, style: q.style, color: q.color, at: (q.at ?? .6) + i * (q.every ?? p.sweep * .8), sweep: q.sweep}));
  const line = (x0, y0, x1, y1, seed, amp) => {              // a pen line: straight, or with a hand's wobble
    if (!hand) return `M${x0} ${y0}L${x1} ${y1}`;
    const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / (70 * k))); let d = '';
    for (let i = 0; i <= n; i++) d += `${i ? 'L' : 'M'}${(x0 + (x1 - x0) * i / n).toFixed(1)} ${(y0 + (y1 - y0) * i / n + (hash(i, seed) - .5) * 2 * amp).toFixed(1)}`;
    return d;
  };
  // A highlighter is see-through ink: on a dark part of the picture (a dark page header) it would not show, so there the
  // passage is underlined in the marker's colour instead.
  let probe = null;
  if (pic.naturalWidth) try { const c = document.createElement('canvas'); c.width = 64; c.height = Math.max(1, Math.round(64 * ih / iw)); const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(pic, 0, 0, c.width, c.height); probe = {g, kx: c.width / iw, ky: c.height / ih}; } catch {}
  const dark = m => { if (!probe) return false; try { const d = probe.g.getImageData(Math.floor(m.x * probe.kx), Math.floor(m.y * probe.ky), Math.max(1, Math.round(m.width * probe.kx)), Math.max(1, Math.round(m.height * probe.ky))).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722; return sum / (d.length / 4) < 110; } catch { return false; } };
  const marks = asked.map((m, i) => {
    const onDark = (m.style ?? 'marker') === 'marker' && dark(m), style = onDark ? 'underline' : m.style ?? 'marker', padX = m.height * .12, padY = m.height * .06, box = {x: m.x - padX, y: m.y - padY, width: m.width + 2 * padX, height: m.height + 2 * padY};
    if (style === 'marker') {
      const n = node(view, 'rect', {...box, width: 0, rx: hand ? box.height * .12 : 0, fill: m.color ?? marker});
      n.style.mixBlendMode = 'multiply';                      // the type stays dark under the ink
      return {m, draw: q => n.setAttribute('width', (box.width * q).toFixed(1))};
    }
    const sw = Math.max(5 * k, m.height * .11), mx = m.x + m.width / 2, my = m.y + m.height / 2;
    let d;
    if (style === 'underline') d = line(box.x, m.y + m.height * 1.04, box.x + box.width, m.y + m.height * 1.04, i + 3, m.height * .05);
    else if (style === 'box') d = hand ? `M${box.x - sw} ${box.y}L${box.x + box.width + sw} ${box.y - sw * .6}L${box.x + box.width + sw * .4} ${box.y + box.height + sw * .7}L${box.x - sw * 1.3} ${box.y + box.height}Z` : `M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}Z`;
    else if (style === 'circle') {                             // one and a bit turns, ends not meeting
      const rx = m.width / 2 + m.height * .45, ry = m.height * .95, a0 = -2.4, turns = hand ? 1.12 : 1, n = 44; d = '';
      for (let j = 0; j <= n; j++) { const a = a0 + Math.PI * 2 * turns * j / n, g = hand ? 1 + (j / n - .5) * .08 : 1; d += `${j ? 'L' : 'M'}${(mx + Math.cos(a) * rx * g).toFixed(1)} ${(my + Math.sin(a) * ry * g).toFixed(1)}`; }
    } else { const s = Math.max(m.width, m.height); d = `M${mx - s * .5} ${my - s * .05}L${mx - s * .15} ${my + s * .35}L${mx + s * .55} ${my - s * .5}`; }      // tick
    const n = node(view, 'path', {d, fill: 'none', stroke: m.color ?? (style === 'tick' ? (look.tick ?? '#1E9E55') : onDark ? marker : pen), 'stroke-width': style === 'tick' ? Math.max(sw, m.height * .16) : sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'});
    const length = n.getTotalLength?.() || 1000; n.setAttribute('stroke-dasharray', `${length} ${length}`);
    return {m, draw: q => { n.setAttribute('stroke-dashoffset', (length * (1 - q)).toFixed(1)); n.style.display = q > 0 ? '' : 'none'; }};
  });

  // the sheet's edge, in the look
  if (kind === 'glass') node(sheet, 'rect', {x: p.x + 1.5, y: p.y + 1.5, width: w - 3, height: h - 3, rx: r, fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': .75, 'stroke-width': 3});
  else if (kind === 'outline' || kind === 'paper') node(sheet, 'rect', {x: p.x, y: p.y, width: w, height: h, rx: r, fill: 'none', stroke: kind === 'paper' ? look.ink : look.line, 'stroke-width': kind === 'paper' ? 3 : 5});
  else node(sheet, 'rect', {x: p.x, y: p.y, width: w, height: h, rx: r, fill: 'none', stroke: '#000', 'stroke-opacity': .12, 'stroke-width': 2});
  if (taped) for (const [tx, rot] of [[p.x + w * .16, -7], [p.x + w * .84, 6]])
    node(sheet, 'rect', {x: tx - 70, y: p.y - 26, width: 140, height: 46, fill: look.tape ?? '#E9DFB4', opacity: .85, transform: `rotate(${rot} ${tx} ${p.y - 3})`});
  let tab = null;
  if (p.label) {
    const str = String(p.label).toUpperCase(), th = 60, fill = look.ink, ty = p.labelAt === 'bottom' ? p.y + h + (taped ? 18 : 0) : p.y - th - (taped ? 34 : 0);
    tab = node(sheet, 'g');
    const bg = node(tab, 'rect', {x: p.x, y: ty, height: th, rx: Math.min(r, 10), fill}), tx = node(tab, 'text', {x: p.x + 24, y: ty + 41, fill: lum(fill) > .6 ? '#111111' : '#FFFFFF', 'font-size': 28, 'font-weight': 800, 'font-family': `"${look.body ?? look.head}", "Inter", Helvetica, Arial, sans-serif`, 'letter-spacing': '.14em'});
    tx.textContent = str; bg.setAttribute('width', Math.min(w, (tx.getComputedTextLength?.() || str.length * 21) + 52));
  }
  const life = p.life ?? meta.duration, arrive = p.enter === 'cut' ? 0 : .22, out = .12;
  const off = {rise: [0, 260], drop: [0, -320], left: [-560, 0], right: [560, 0], pop: [0, 0], cut: [0, 0]}[p.enter] ?? [0, 0];
  return {
    seek(t) {
      const a = arrive ? glide(span(t, 0, arrive)) : 1, e = arrive ? back(span(t, 0, arrive)) : 1, b = span(t, life - out, out);
      const scale = p.enter === 'pop' ? .8 + .2 * e : 1, tilt = tilt0 + (1 - a) * (tilt0 >= 0 ? 4 : -4);
      sheet.setAttribute('opacity', clamp(a * 1.6 * (1 - b * b)).toFixed(3));
      sheet.setAttribute('transform', `translate(${(off[0] * (1 - a)).toFixed(1)} ${(off[1] * (1 - a) + 40 * b * b).toFixed(1)}) translate(${cx} ${cy}) rotate(${tilt.toFixed(2)}) scale(${scale.toFixed(4)}) translate(${-cx} ${-cy})`);
      if (backdrop) backdrop.setAttribute('opacity', clamp(a * (1 - b)).toFixed(3));
      const z = io(span(t, p.pushAt, p.push)), v = {x: from.x + (to.x - from.x) * z, y: from.y + (to.y - from.y) * z, width: from.width + (to.width - from.width) * z, height: from.height + (to.height - from.height) * z};
      view.setAttribute('viewBox', `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.width.toFixed(1)} ${v.height.toFixed(1)}`);
      for (const mk of marks) mk.draw(glide(span(t, mk.m.at ?? .6, mk.m.sweep ?? p.sweep)));
      if (tab) tab.setAttribute('opacity', arrive ? clamp(span(t, .1, .15)).toFixed(3) : '1');      // cut in, the sheet is whole on its first frame
    },
  };
}
