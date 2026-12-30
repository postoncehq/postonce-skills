// Playing video clips as phone-shaped cards over the speaker: each card pops in on its moment and then plays its clip.
// For showing finished videos, examples, a wall of results. A clip is a sprite sheet (one picture holding the clip's
// frames in a grid, left to right, top to bottom), so the frame on screen is a pure function of t: no <video>, no timers.
// Make one with:  ffmpeg -ss 2 -t 3 -i clip.mp4 -vf "fps=12,scale=270:480:force_original_aspect_ratio=increase,crop=270:480,tile=6x6" -frames:v 1 sheet.jpg
// Shared piece: theme-neutral (the clips, a thin border and a shadow).
// Props: clips [{src, x, y, width, at, tilt}] (x / y the card's top-left, width in frame px, at seconds into the piece the
// card pops in, tilt degrees); cols, rows, frames, fps (the sheet's grid, how many frames it holds, the speed they play
// at); shape (width / height of a card, 9/16); radius; border (px, 0 for none); borderColor; pop (seconds the pop takes);
// loop (true: the clip starts again when it ends; false: it holds its last frame); backdrop (a colour filling the frame
// behind the cards, for a wall of clips; '' leaves the speaker showing).
export const meta = {duration: 3, live: true};
export const defaults = {clips: [], cols: 6, rows: 6, frames: 36, fps: 12, shape: 9 / 16, radius: 28, border: 6, borderColor: '#FFFFFF', pop: .17, loop: true, backdrop: ''};

const NS = 'http://www.w3.org/2000/svg';
let ids = 0;
const node = (parent, tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.appendChild(n); return n; };

export async function mount(el, props = defaults) {
  const p = {...defaults, ...props}, clips = (p.clips ?? []).filter(c => c?.src);
  await Promise.all(clips.map(c => { const pic = new Image(); pic.src = c.src; return pic.decode().catch(() => {}); }));      // decoded before the first seek
  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: '0 0 1080 1920', preserveAspectRatio: 'xMidYMid meet'}), id = `clip-cards-${++ids}`, defs = node(svg, 'defs');
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  node(node(defs, 'filter', {id, x: '-30%', y: '-20%', width: '160%', height: '150%'}), 'feDropShadow', {dx: 0, dy: 12, stdDeviation: 16, 'flood-color': '#000', 'flood-opacity': .38});
  if (p.backdrop) node(svg, 'rect', {x: -200, y: -200, width: 1480, height: 2320, fill: p.backdrop});
  const cards = clips.map((c, i) => {
    const w = c.width ?? 300, h = w / p.shape, x = c.x ?? 0, y = c.y ?? 0, cx = x + w / 2, cy = y + h / 2, b = p.border;
    const g = node(svg, 'g', {filter: `url(#${id})`});
    if (b > 0) node(g, 'rect', {x: x - b, y: y - b, width: w + 2 * b, height: h + 2 * b, rx: p.radius + b, fill: p.borderColor});
    node(node(defs, 'clipPath', {id: `${id}-${i}`}), 'rect', {x, y, width: w, height: h, rx: p.radius});
    const window = node(node(g, 'g', {'clip-path': `url(#${id}-${i})`}), 'svg', {x, y, width: w, height: h, viewBox: '0 0 1 1', preserveAspectRatio: 'none'});
    node(window, 'image', {href: c.src, x: 0, y: 0, width: p.cols, height: p.rows, preserveAspectRatio: 'none'});
    return {g, window, cx, cy, at: c.at ?? 0, tilt: c.tilt ?? 0};
  });
  return {
    seek(t) {
      for (const card of cards) {
        const s = t - card.at;
        if (s < 0) { card.g.setAttribute('opacity', 0); continue; }
        const k = p.pop > 0 ? 1 - Math.pow(1 - Math.min(1, s / p.pop), 3) : 1, scale = .7 + .3 * k;
        const n = Math.floor(s * p.fps), frame = p.loop ? n % p.frames : Math.min(n, p.frames - 1);
        card.window.setAttribute('viewBox', `${frame % p.cols} ${Math.floor(frame / p.cols)} 1 1`);
        card.g.setAttribute('opacity', p.pop > 0 ? Math.min(1, .5 + s / p.pop) : 1);
        card.g.setAttribute('transform', `translate(${card.cx} ${card.cy}) rotate(${card.tilt}) scale(${scale.toFixed(4)}) translate(${-card.cx} ${-card.cy})`);
      }
    },
  };
}
