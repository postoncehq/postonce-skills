// Label tabs above the speaker's head, like the text labels of a phone's video editor: the video's promise over the
// hook ("5 Photo Codes" / "for Your Shop") or the closing ask ("Comment CODES" / "and I'll send the list"). Each
// line gets its own tab sized to its words; the tabs touch, so two lines read as one block. Fully formed on its first
// frame and still: it is a label, not an animation.
// Shared piece: white tabs with dark words in every theme (the look of an app's own label), set in the theme's body
// font; `fill` and `color` change them.
// Props: lines (one string per tab), y (the first tab's centre; 290 keeps the block under the app's top bar), size,
// weight, pitch (distance between line centres, as a multiple of size), fill, color.
export const meta = {duration: 2, live: true};
export const defaults = {lines: ['5 Photo Codes', 'for Your Shop'], y: 290, size: 62, weight: 500, pitch: 1.5, fill: '#FFFFFF', color: '#0F0F0F'};

const NS = 'http://www.w3.org/2000/svg', MAX = 1080 - 2 * 60;
const node = (parent, tag, attrs = {}, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text !== undefined) n.textContent = text; parent.appendChild(n); return n; };

export function mount(el, props = defaults, {look} = {}) {
  const p = {...defaults, ...props}, lines = [].concat(p.lines).filter(Boolean);
  const family = `${look?.body ? `"${String(look.body).replace(/"/g, '')}", ` : ''}"Inter Tight", Inter, system-ui, sans-serif`;
  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: '0 0 1080 1920', preserveAspectRatio: 'xMidYMid meet'});
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  const type = size => ({'font-family': family, 'font-size': size, 'font-weight': p.weight, style: 'white-space:pre'});
  const width = (s, size) => { const n = node(svg, 'text', {x: -9999, y: -9999, ...type(size)}, s), w = n.getComputedTextLength(); n.remove(); return w; };
  const step = p.size * p.pitch, pad = p.size * .34;
  let size = p.size;
  for (const s of lines) size = Math.min(size, p.size * (MAX - pad * 2) / width(s, p.size));      // a long line shrinks the block rather than leaving the frame
  lines.forEach((s, i) => { const w = width(s, size) + pad * 2; node(svg, 'rect', {x: 540 - w / 2, y: p.y + i * step - step / 2 - 1, width: w, height: step + 2, rx: p.size * .3, fill: p.fill}); });
  lines.forEach((s, i) => node(svg, 'text', {x: 540, y: p.y + i * step + 1, fill: p.color, 'text-anchor': 'middle', 'dominant-baseline': 'central', ...type(size)}, s));
  return {seek() {}};
}
