// Money going up in flames, for "wasting money": a neat stack of dollar bills bursts apart with a hot flash, the bills
// tumble outward (spinning and fluttering), each one catches fire along a ragged edge that eats across it (a charred
// rim, a glowing line, flickering flames that always rise) until it is gone, shedding embers that drift up.
// Shared piece: theme-neutral (the bills are drawn in code, no real banknote art). Transparent, so it sits over a scene.
// Pure in t: every random choice is a seeded hash of the bill's index.
// Props: count (bills), x, y (centre of the stack), burstAt (seconds the stack bursts), speed [min, max] (px/s outward),
// burnAt [min, max] (delay after the burst before a bill catches), burnFor [min, max] (seconds a bill takes to burn
// away), billW (width of a bill, px), flash (0 for no flash), embers (per bill), symbol (printed in the bill's oval).
export const meta = {duration: 2.5, live: true};
export const defaults = {count: 30, x: 540, y: 900, burstAt: .08, speed: [900, 1800], burnAt: [0, .3], burnFor: [.7, 1.2], billW: 270, flash: 1, embers: 7, symbol: '$'};

const W = 1080, H = 1920;
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const lerp = (a, b, q) => a + (b - a) * q;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

function paintBill(w, h, symbol) {
  const c = document.createElement('canvas'), s = 2;
  c.width = w * s; c.height = h * s;
  const g = c.getContext('2d'); g.scale(s, s);
  const paper = g.createLinearGradient(0, 0, w, h); paper.addColorStop(0, '#dfe9cc'); paper.addColorStop(.5, '#c6d7ab'); paper.addColorStop(1, '#b3c896');
  g.fillStyle = paper; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#3d6b45'; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14);
  g.lineWidth = 1.5; g.strokeRect(15, 15, w - 30, h - 30);
  // fine guilloche lines
  g.strokeStyle = 'rgba(61,107,69,.35)'; g.lineWidth = 1;
  for (let k = 0; k < 9; k++) { g.beginPath(); for (let x = 18; x <= w - 18; x += 6) { const y = h / 2 + Math.sin(x / 14 + k) * (h * .32) * (k / 9); x === 18 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
  // centre oval with the symbol
  g.fillStyle = '#e8efd9'; g.strokeStyle = '#3d6b45'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(w / 2, h / 2, h * .36, h * .4, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = '#2f5a38'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${h * .5}px Georgia, serif`; g.fillText(symbol, w / 2, h / 2 + h * .03);
  g.font = `900 ${h * .2}px Georgia, serif`;
  for (const [x, y] of [[34, 30], [w - 34, 30], [34, h - 28], [w - 34, h - 28]]) g.fillText('100', x, y);
  return c;
}

export function mount(el, props = defaults) {
  const p = {...defaults, ...props};
  el.style.background = 'transparent';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  Object.assign(cv.style, {width: '100%', height: '100%', display: 'block'});
  el.appendChild(cv);
  const g = cv.getContext('2d');
  const bw = p.billW, bh = bw * .43, art = paintBill(bw, bh, p.symbol);

  const bills = Array.from({length: p.count}, (_, i) => {
    const a = hash(i, 1) * Math.PI * 2, sp = lerp(p.speed[0], p.speed[1], hash(i, 2));
    return {
      i, a, sp, stackX: (hash(i, 3) - .5) * 40, stackY: (i - p.count / 2) * -1.5, rot0: (hash(i, 4) - .5) * .5,
      spin: (hash(i, 5) - .5) * 9, flipRate: 6 + hash(i, 6) * 8, flipPhase: hash(i, 7) * 6,
      burnAt: p.burstAt + lerp(p.burnAt[0], p.burnAt[1], hash(i, 8)), burnFor: lerp(p.burnFor[0], p.burnFor[1], hash(i, 9)),
      phi: hash(i, 10) * Math.PI * 2, size: .75 + hash(i, 11) * .5,
    };
  });

  // a bill's place at time t: from the stack, flung out with drag, then drifting down and fluttering
  function place(b, t) {
    const tau = Math.max(0, t - p.burstAt), k = 2.6, out = (1 - Math.exp(-k * tau)) / k;
    const x = p.x + b.stackX + Math.cos(b.a) * b.sp * out + Math.sin(tau * 3 + b.i) * 30 * clamp(tau * 2);
    const y = p.y + b.stackY + Math.sin(b.a) * b.sp * out + 220 * tau * tau;
    const rot = b.rot0 + b.spin * out * 1.6, flip = tau > 0 ? Math.cos(tau * b.flipRate + b.flipPhase) : 1;
    const sc = tau > 0 ? lerp(1, b.size, clamp(tau * 3)) : 1;
    return {x, y, rot, flip: Math.sign(flip || 1) * Math.max(.18, Math.abs(flip)), sc};
  }
  const toWorld = (pl, lx, ly) => { const c = Math.cos(pl.rot), s = Math.sin(pl.rot), x = lx * pl.sc, y = ly * pl.sc * pl.flip; return [pl.x + c * x - s * y, pl.y + s * x + c * y]; };

  function flame(x, y, h, w, t, seed) {
    const sway = Math.sin(t * 19 + seed * 5) * w * .35;
    for (const [hh, ww, c0, c1] of [[h, w, 'rgba(255,90,20,.9)', 'rgba(255,60,0,0)'], [h * .62, w * .6, 'rgba(255,214,90,.95)', 'rgba(255,150,40,0)']]) {
      const gr = g.createLinearGradient(x, y, x, y - hh); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - ww / 2, y);
      g.quadraticCurveTo(x - ww / 2, y - hh * .55, x + sway, y - hh); g.quadraticCurveTo(x + ww / 2, y - hh * .55, x + ww / 2, y);
      g.closePath(); g.fill();
    }
  }

  return {seek(t) {
    g.clearRect(0, 0, W, H);
    // the flash as the stack bursts
    const fq = (t - p.burstAt) / .4;
    if (p.flash && fq > -.05 && fq < 1) {
      const a = (1 - clamp(fq)) * .85 * p.flash, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 900);
      gr.addColorStop(0, `rgba(255,244,200,${a})`); gr.addColorStop(.35, `rgba(255,130,30,${a * .6})`); gr.addColorStop(1, 'rgba(255,90,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    const flames = [], embers = [];
    // back to front: the stack's top bill last
    for (const b of bills) {
      const burn = clamp((t - b.burnAt) / b.burnFor);
      if (burn >= 1) { /* gone: only its embers remain */ }
      const pl = place(b, t);
      const d = [Math.cos(b.phi), Math.sin(b.phi)], e = [-d[1], d[0]];
      const R = Math.abs(bw / 2 * d[0]) + Math.abs(bh / 2 * d[1]), front = -R + burn * 2 * R * 1.05;
      const jag = u => Math.sin(u * .09 + b.i) * 10 + Math.sin(u * .23 + b.i * 3) * 6;
      const line = []; for (let u = -R - 20; u <= R + 20; u += 12) { const s = front + jag(u); line.push([d[0] * s + e[0] * u, d[1] * s + e[1] * u]); }
      if (burn < 1) {
        g.save();
        g.translate(pl.x, pl.y); g.rotate(pl.rot); g.scale(pl.sc, pl.sc * pl.flip);
        g.beginPath(); g.rect(-bw / 2, -bh / 2, bw, bh); g.clip();
        if (burn > 0) {   // keep only the side the fire has not reached yet
          g.beginPath(); line.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y));
          const far = R + 60; g.lineTo(d[0] * far + e[0] * (R + 20), d[1] * far + e[1] * (R + 20)); g.lineTo(d[0] * far - e[0] * (R + 20), d[1] * far - e[1] * (R + 20)); g.closePath(); g.clip();
        }
        g.globalAlpha = .55 + .45 * Math.abs(pl.flip);
        g.drawImage(art, -bw / 2, -bh / 2, bw, bh);
        g.globalAlpha = 1;
        if (burn > 0) {   // charred rim and the glowing edge
          const path = () => { g.beginPath(); line.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); };
          path(); g.strokeStyle = 'rgba(38,20,8,.92)'; g.lineWidth = 30; g.stroke();
          path(); g.strokeStyle = 'rgba(90,40,10,.6)'; g.lineWidth = 46; g.stroke();
          path(); g.strokeStyle = 'rgba(255,170,60,.95)'; g.lineWidth = 5; g.stroke();
        }
        g.restore();
        if (burn > 0) for (let k = 0; k < line.length; k += 2) {
          const [lx, ly] = line[k];
          if (Math.abs(lx) > bw / 2 || Math.abs(ly) > bh / 2) continue;
          const [wx, wy] = toWorld(pl, lx, ly), n = .5 + .5 * Math.sin(t * 27 + k * 1.7 + b.i * 2.3);
          flames.push([wx, wy, (34 + 46 * n) * pl.sc * (1 - burn * .3), (20 + 10 * n) * pl.sc, b.i * 13 + k]);
        }
      }
      // embers shed while it burns, drifting up and fading
      for (let j = 0; j < p.embers; j++) {
        const born = b.burnAt + (j + .3) / p.embers * b.burnFor, age = t - born, life = .8 + hash(b.i, 20 + j) * .5;
        if (age < 0 || age > life) continue;
        const at = place(b, born), [ox, oy] = [(hash(b.i, 40 + j) - .5) * bw * .7 * at.sc, (hash(b.i, 60 + j) - .5) * bh * .6 * at.sc];
        embers.push([at.x + ox + Math.sin(age * 6 + j) * 18, at.y + oy - age * (180 + hash(b.i, 80 + j) * 140), 2.5 + hash(b.i, 90 + j) * 3, 1 - age / life]);
      }
    }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const f of flames) flame(f[0], f[1], f[2], f[3], t, f[4]);
    for (const [x, y, r, a] of embers) { g.fillStyle = `rgba(255,${150 + (r * 20 | 0)},60,${a})`; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }};
}
