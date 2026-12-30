// A wall of graphics filling the frame: phone-shaped tiles (stills of real graphics) pop in fast in a scattered order
// and the whole wall drifts up like a feed; a white plate in the middle counts up to `value` with a tracked label, and
// `named` pills land on their spoken words. For "hundreds of templates / graphics / designs".
// Shared piece: theme-neutral (the pictures, a white plate, dark numerals). Pure in t (seeded order, no timers).
// Props: images [src] (cycled), cols, tileW, gap, at, step (seconds between tile pops), scroll (px/s up), dim (0-1 over
// the wall so the plate reads), value, prefix, suffix, label, countAt, countFor, plateY, named [{text, at}].
export const meta = {duration: 3, live: true};
export const defaults = {images: [], cols: 4, tileW: 240, gap: 18, at: 0, step: .025, scroll: 70, dim: .35, value: 791, prefix: '', suffix: '', label: 'GRAPHICS INCLUDED',
  countAt: .1, countFor: 1, plateY: 900, named: []};

const W = 1080, H = 1920;
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const back = q => { const c = 1.9; q = clamp(q); return 1 + (c + 1) * (q - 1) ** 3 + c * (q - 1) ** 2; };
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

export async function mount(el, props = defaults) {
  const p = {...defaults, ...props};
  const pics = await Promise.all((p.images ?? []).map(src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; })));
  const imgs = pics.filter(Boolean);
  el.style.background = 'transparent';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  Object.assign(cv.style, {width: '100%', height: '100%', display: 'block'});
  el.appendChild(cv);
  const g = cv.getContext('2d');
  const tw = p.tileW, th = tw * 16 / 9, step = th + p.gap, x0 = (W - (p.cols * tw + (p.cols - 1) * p.gap)) / 2;
  const rows = Math.ceil(H / step) + 3, tiles = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < p.cols; c++) tiles.push({r, c, k: tiles.length});
  const order = tiles.map(t => t.k).sort((a, b) => hash(a, 3) - hash(b, 3));
  const pillAt = [[250, 560], [830, 640], [300, 1270], [800, 1330], [540, 1450]];

  return {seek(t) {
    g.clearRect(0, 0, W, H);
    const off = -p.scroll * Math.max(0, t - p.at) - step * .4;
    for (const tile of tiles) {
      const born = p.at + order.indexOf(tile.k) * p.step, q = clamp((t - born) / .22);
      if (q <= 0 || !imgs.length) continue;
      const x = x0 + tile.c * (tw + p.gap), y = tile.r * step + off + (tile.c % 2) * step * .35, s = .55 + .45 * back(q);
      if (y > H || y + th < 0) continue;
      g.save(); g.globalAlpha = clamp(q * 3);
      g.translate(x + tw / 2, y + th / 2); g.rotate((1 - q) * (hash(tile.k, 5) - .5) * .5); g.scale(s, s);
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
      rr(g, -tw / 2, -th / 2, tw, th, 22); g.fillStyle = '#111'; g.fill(); g.shadowColor = 'transparent';
      g.clip(); g.drawImage(imgs[tile.k % imgs.length], -tw / 2, -th / 2, tw, th);
      g.restore();
    }
    if (p.dim > 0) { const gr = g.createRadialGradient(W / 2, p.plateY, 100, W / 2, p.plateY, 900); gr.addColorStop(0, `rgba(0,0,0,${p.dim * 1.6})`); gr.addColorStop(1, `rgba(0,0,0,${p.dim * .5})`); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    // a darker band at the top, where captions usually sit
    const top = g.createLinearGradient(0, 0, 0, 420); top.addColorStop(0, 'rgba(0,0,0,.75)'); top.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = top; g.fillRect(0, 0, W, 420);
    // the counter plate
    const pq = clamp((t - p.countAt) / .25);
    if (pq > 0) {
      const v = Math.round(p.value * (1 - (1 - clamp((t - p.countAt) / p.countFor)) ** 3)), text = p.prefix + v.toLocaleString('en-US') + p.suffix;
      const pw = 640, ph = 270, s = .7 + .3 * back(pq);
      g.save(); g.translate(W / 2, p.plateY); g.scale(s, s); g.globalAlpha = clamp(pq * 3);
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 40; g.shadowOffsetY = 16;
      rr(g, -pw / 2, -ph / 2, pw, ph, 34); g.fillStyle = '#ffffff'; g.fill(); g.shadowColor = 'transparent';
      g.fillStyle = '#141413'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = '800 168px Inter, "Helvetica Neue", Arial, sans-serif'; g.fillText(text, 0, 50);
      g.font = '700 28px Inter, "Helvetica Neue", Arial, sans-serif'; g.fillStyle = '#6b6a64';
      if ('letterSpacing' in g) g.letterSpacing = '6px';
      g.fillText(p.label, 0, 102);
      g.restore();
    }
    p.named.forEach((n, i) => {
      const q = clamp((t - n.at) / .22); if (q <= 0) return;
      const [px, py] = n.x != null ? [n.x, n.y] : pillAt[i % pillAt.length], s = .5 + .5 * back(q);
      g.save(); g.font = '700 46px Inter, "Helvetica Neue", Arial, sans-serif';
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      const w = g.measureText(n.text).width + 64, h = 92;
      g.translate(px, py); g.rotate((i % 2 ? 1 : -1) * .06); g.scale(s, s); g.globalAlpha = clamp(q * 3);
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
      rr(g, -w / 2, -h / 2, w, h, h / 2); g.fillStyle = '#ffffff'; g.fill(); g.shadowColor = 'transparent';
      g.fillStyle = '#141413'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n.text, 0, 3);
      g.restore();
    });
  }};
}
