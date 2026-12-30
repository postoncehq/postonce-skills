// Dropping files in: a dashed drop zone, and file cards (a thumbnail, a file name, a small tag) falling into it one after
// another from above, each at its own tilt, landing in a messy pile. The zone lights up on each landing and a line under
// it counts them. For "drop in your raw footage", "upload your photos", "add your files".
// Shared piece: theme-neutral (a dark panel, white type, one accent colour). Deterministic: every fall is a function of t.
// Props: files [{src, name}] (src a picture; without one the card is a plain tile), tag (the small label on each card,
// 'RAW'), title (inside the zone), counted (the line under it; {n} is the number landed), x / y / width / height (the
// zone), step (seconds between files), first (seconds before the first one), fall (seconds a fall takes), accent.
export const meta = {duration: 2.5, live: true};
export const defaults = {files: [], tag: 'RAW', title: 'DROP FOOTAGE HERE', counted: '{n} CLIPS ADDED', x: 110, y: 560, width: 860, height: 820, step: .28, first: .12, fall: .3, accent: '#FF5A36'};

const NS = 'http://www.w3.org/2000/svg', FONT = 'Inter, Helvetica, Arial, sans-serif';
let ids = 0;
const node = (parent, tag, attrs = {}, str) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (str != null) n.textContent = str; parent.appendChild(n); return n; };
const TILT = [-9, 7, -3, 11, -12, 4], SHIFT = [-.24, .23, 0, -.1, .14, -.02], RISE = [.04, .02, -.04, .08, -.02, .06];

export async function mount(el, props = defaults) {
  const p = {...defaults, ...props}, files = (p.files ?? []).slice(0, 6);
  await Promise.all(files.filter(f => f.src).map(f => { const pic = new Image(); pic.src = f.src; return pic.decode().catch(() => {}); }));
  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: '0 0 1080 1920', preserveAspectRatio: 'xMidYMid meet'}), id = `file-drop-${++ids}`, defs = node(svg, 'defs');
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  node(node(defs, 'filter', {id, x: '-30%', y: '-30%', width: '160%', height: '170%'}), 'feDropShadow', {dx: 0, dy: 12, stdDeviation: 14, 'flood-color': '#000', 'flood-opacity': .45});
  const {x, y, width: w, height: h} = p, cx = x + w / 2, zone = node(svg, 'g');
  node(zone, 'rect', {x, y, width: w, height: h, rx: 44, fill: '#17171A', opacity: .93});
  const edge = node(zone, 'rect', {x: x + 22, y: y + 22, width: w - 44, height: h - 44, rx: 30, fill: 'none', stroke: '#FFFFFF', 'stroke-width': 5, 'stroke-dasharray': '26 18', opacity: .55});
  const glow = node(zone, 'rect', {x: x + 22, y: y + 22, width: w - 44, height: h - 44, rx: 30, fill: p.accent, opacity: 0});
  node(zone, 'text', {x: cx, y: y + 104, 'text-anchor': 'middle', 'font-family': FONT, 'font-weight': 800, 'font-size': 46, 'letter-spacing': 4, fill: '#FFFFFF'}, p.title);
  const count = node(zone, 'text', {x: cx, y: y + h - 62, 'text-anchor': 'middle', 'font-family': FONT, 'font-weight': 800, 'font-size': 40, 'letter-spacing': 3, fill: p.accent}, '');
  const cw = Math.min(300, w * .36), ch = cw * 1.12, strip = 64;
  const cards = files.map((f, i) => {
    const g = node(svg, 'g', {filter: `url(#${id})`}), restX = cx + SHIFT[i] * w - cw / 2, restY = y + h / 2 - ch / 2 + RISE[i] * h + 10;
    node(node(defs, 'clipPath', {id: `${id}-${i}`}), 'rect', {x: 0, y: 0, width: cw, height: ch, rx: 20});
    const inner = node(g, 'g', {'clip-path': `url(#${id}-${i})`});
    node(inner, 'rect', {x: 0, y: 0, width: cw, height: ch, fill: '#2B2B30'});
    if (f.src) node(inner, 'image', {href: f.src, x: 0, y: 0, width: cw, height: ch - strip, preserveAspectRatio: 'xMidYMid slice'});
    node(inner, 'rect', {x: 0, y: ch - strip, width: cw, height: strip, fill: '#FFFFFF'});
    node(inner, 'text', {x: 18, y: ch - strip / 2 + 10, 'font-family': FONT, 'font-weight': 700, 'font-size': 26, fill: '#17171A'}, f.name ?? '');
    if (p.tag) { node(inner, 'rect', {x: 14, y: 14, width: 26 + p.tag.length * 19, height: 44, rx: 8, fill: p.accent}); node(inner, 'text', {x: 27, y: 46, 'font-family': FONT, 'font-weight': 800, 'font-size': 28, 'letter-spacing': 2, fill: '#FFFFFF'}, p.tag); }
    return {g, restX, restY, tilt: TILT[i], at: p.first + i * p.step};
  });
  return {
    seek(t) {
      zone.setAttribute('opacity', Math.min(1, Math.max(0, t / .12)));
      let landed = 0, flash = 0;
      for (const c of cards) {
        const s = (t - c.at) / p.fall;
        if (s < 0) { c.g.setAttribute('opacity', 0); continue; }
        const k = Math.min(1, s), e = k * k, after = Math.max(0, t - c.at - p.fall);          // accelerating fall, then a small settle
        const bounce = after > 0 ? -14 * Math.exp(-after * 14) * Math.sin(after * 26) : 0;
        const yNow = c.restY - (1 - e) * (c.restY + 420) + bounce, tilt = c.tilt * (.3 + .7 * e) + (1 - e) * (c.tilt > 0 ? 18 : -18);
        c.g.setAttribute('opacity', 1);
        c.g.setAttribute('transform', `translate(${c.restX.toFixed(1)} ${yNow.toFixed(1)}) rotate(${tilt.toFixed(2)} ${(cw / 2).toFixed(1)} ${(ch / 2).toFixed(1)})`);
        if (k >= 1) { landed++; flash = Math.max(flash, Math.exp(-after * 9)); }
      }
      glow.setAttribute('opacity', (.3 * flash).toFixed(3));
      edge.setAttribute('opacity', (.55 + .45 * flash).toFixed(3));
      count.textContent = landed ? p.counted.replace('{n}', landed) : '';
    },
  };
}
