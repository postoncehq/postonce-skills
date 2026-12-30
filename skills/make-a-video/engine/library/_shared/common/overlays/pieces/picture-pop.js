// A picture popping up over the speaker: it grows from a little under full size to full size in a few frames and then
// holds still, so the eye lands on it at once. The picture keeps its own shape (portrait, square or landscape) and is
// fitted inside the box, centred. For showing a result, a product shot, a screenshot.
// Shared piece: theme-neutral (a picture and its shadow). Deterministic: the pop is a function of t.
// Props: src (an address from the server root), x / y / width / height (the box it is fitted in), radius, pop (seconds
// the pop takes; 0 cuts it in whole), from (the size it starts at, 0.72).
export const meta = {duration: 2.5, live: true};
export const defaults = {src: '', x: 100, y: 240, width: 880, height: 1380, radius: 0, pop: .17, from: .72};

const NS = 'http://www.w3.org/2000/svg';
let ids = 0;
const node = (parent, tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.appendChild(n); return n; };

export async function mount(el, props = defaults) {
  const p = {...defaults, ...props}, pic = new Image();
  if (p.src) { pic.src = p.src; await pic.decode().catch(() => {}); }                 // decoded before the first seek
  const shape = pic.naturalWidth ? {w: pic.naturalWidth, h: pic.naturalHeight} : {w: 2, h: 3}, s = Math.min(p.width / shape.w, p.height / shape.h);
  const w = shape.w * s, h = shape.h * s, x = p.x + (p.width - w) / 2, y = p.y + (p.height - h) / 2, cx = x + w / 2, cy = y + h / 2;
  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: '0 0 1080 1920', preserveAspectRatio: 'xMidYMid meet'}), id = `picture-pop-${++ids}`, defs = node(svg, 'defs');
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  node(node(defs, 'filter', {id, x: '-20%', y: '-20%', width: '140%', height: '150%'}), 'feDropShadow', {dx: 0, dy: 10, stdDeviation: 18, 'flood-color': '#000', 'flood-opacity': .3});
  node(node(defs, 'clipPath', {id: id + '-clip'}), 'rect', {x, y, width: w, height: h, rx: p.radius});
  const g = node(svg, 'g', {filter: `url(#${id})`});
  if (pic.naturalWidth) node(g, 'image', {href: p.src, x, y, width: w, height: h, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${id}-clip)`});
  else node(g, 'rect', {x, y, width: w, height: h, rx: p.radius, fill: '#E1E4EA'});
  return {
    seek(t) {
      const k = p.pop > 0 ? 1 - Math.pow(1 - Math.max(0, Math.min(1, t / p.pop)), 3) : 1, scale = p.from + (1 - p.from) * k;
      g.setAttribute('opacity', p.pop > 0 ? Math.min(1, .6 + Math.max(0, t) / p.pop) : 1);
      g.setAttribute('transform', `translate(${cx} ${cy}) scale(${scale.toFixed(4)}) translate(${-cx} ${-cy})`);
    },
  };
}
