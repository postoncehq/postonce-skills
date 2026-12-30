// A storm of graphics flying at the viewer: phone-shaped cards (stills of real graphics) shoot out of the middle of the
// frame, growing as they come closer, tumbling slightly, and fly past every edge, one after another and faster and
// faster. For "so much content", "endless videos". Leaves a clear lane in the middle at first, so a card under it reads.
// Shared piece: theme-neutral (the pictures, a white border and a shadow). Pure in t (seeded paths, no timers).
// Props: images [src] (cycled), count, at, for (seconds over which the cards launch), life (seconds a card takes to fly
// past), x, y (the vanishing point), cardW (width at full size), border, accel (>1: launches bunch up toward the end).
export const meta = {duration: 2.5, live: true};
export const defaults = {images: [], count: 60, at: 0, for: 1.6, life: .8, x: 540, y: 900, cardW: 300, border: 6, accel: 1.6};

const W = 1080, H = 1920;
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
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
  const cw = p.cardW, ch = cw * 16 / 9;
  const cards = Array.from({length: p.count}, (_, i) => ({
    i, born: p.at + p.for * (i / Math.max(1, p.count - 1)) ** p.accel, a: hash(i, 1) * Math.PI * 2,
    reach: 700 + hash(i, 2) * 700, spin: (hash(i, 3) - .5) * 1.2, life: p.life * (.8 + hash(i, 4) * .4),
  }));

  return {seek(t) {
    g.clearRect(0, 0, W, H);
    if (!imgs.length) return;
    const live = [];
    for (const c of cards) {
      const q = (t - c.born) / c.life;
      if (q <= 0 || q >= 1) continue;
      const z = q * q, s = .08 + 1.9 * z;            // perspective: slow far away, rushing past near the end
      live.push({c, q, s, x: p.x + Math.cos(c.a) * c.reach * z * 1.3, y: p.y + Math.sin(c.a) * c.reach * z * 1.3});
    }
    live.sort((a, b) => a.s - b.s);
    for (const {c, q, s, x, y} of live) {
      g.save(); g.translate(x, y); g.rotate(c.spin * q); g.scale(s, s);
      g.globalAlpha = clamp(q * 6) * clamp((1 - q) * 5);
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 30; g.shadowOffsetY = 14;
      const b = p.border; rr(g, -cw / 2 - b, -ch / 2 - b, cw + 2 * b, ch + 2 * b, 24 + b); g.fillStyle = '#ffffff'; g.fill(); g.shadowColor = 'transparent';
      rr(g, -cw / 2, -ch / 2, cw, ch, 22); g.clip(); g.drawImage(imgs[c.i % imgs.length], -cw / 2, -ch / 2, cw, ch);
      g.restore();
    }
  }};
}
