// A row of emoji dancing just above the speaker's head: they pop in one after another, then hop and sway on a beat,
// squashing a little as they land, and follow the head as it moves (props.locate, set by the player). They never
// touch the face and never go under the app's top bar. For a playful beat: mushrooms, notes, stars, confetti.
// Shared piece: theme-neutral (emoji glyphs and a soft shadow). Deterministic: every move is a function of t.
// Props: emoji (one character, or a list to alternate), count, size (px), gap (px between centres), clear (headroom
// above the face box as a share of its height, so the row sits on the hair, not the forehead), hop (px), sway (deg),
// beat (hops a second), stagger (seconds between pop-ins), box ({x, y, w, h} 0..1, the face when there is no track).
export const meta = {duration: 2, live: true};
export const defaults = {emoji: '🍄', count: 3, size: 120, gap: 150, clear: .22, hop: 34, sway: 14, beat: 2.4, stagger: .09, box: {x: .34, y: .3, w: .5, h: .36}};

const NS = 'http://www.w3.org/2000/svg', W = 1080, H = 1920, TOP = 228, SIDE = 40;
const FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const node = (parent, tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.appendChild(n); return n; };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const back = x => { const c = 1.9, k = clamp(x) - 1; return 1 + (c + 1) * k * k * k + c * k * k; };       // overshoot, then settle

export function mount(el, props = defaults) {
  const p = {...defaults, ...props}, life = p.life ?? meta.duration, n = Math.max(1, Math.round(p.count)), s = p.size;
  const glyphs = [].concat(p.emoji);
  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet'});
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  const dancers = Array.from({length: n}, (_, i) => {
    const g = node(svg, 'g'), glyph = glyphs[i % glyphs.length];
    const shadow = node(g, 'text', {'text-anchor': 'middle', y: s * .1, fill: 'rgba(0,0,0,.3)'}); shadow.textContent = glyph;
    const face = node(g, 'text', {'text-anchor': 'middle'}); face.textContent = glyph;
    shadow.style.font = face.style.font = `${s}px ${FONT}`; shadow.style.filter = 'blur(8px)';
    return g;
  });
  return {seek(t) {
    const f = (p.locate ? p.locate(t + (p.origin ?? 0)) : null) ?? p.box;
    const row = Math.min(p.gap, (W - 2 * SIDE - s) / Math.max(1, n - 1)), span = row * (n - 1);
    const cx = clamp((f.x + f.w / 2) * W, SIDE + s / 2 + span / 2, W - SIDE - s / 2 - span / 2);
    const floor = Math.max(TOP + s + p.hop, (f.y - p.clear * f.h) * H);                // where their feet stand: on the hair, below the top bar
    const out = 1 - clamp((t - (life - .16)) / .16);
    dancers.forEach((g, i) => {
      const a = t - i * p.stagger, grow = a < 0 ? 0 : back(a / .26) * out;
      const step = Math.abs(Math.sin(Math.PI * (a * p.beat + i * .5)));                // 0 on the ground, 1 at the top of the hop
      const squash = 1 - .14 * Math.pow(1 - step, 4), lean = p.sway * Math.sin(Math.PI * a * p.beat + i * 2.1);
      const x = cx - span / 2 + i * row, y = floor - step * p.hop;
      g.setAttribute('opacity', a < 0 ? 0 : 1);
      g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${lean.toFixed(2)}) scale(${(grow * (2 - squash)).toFixed(3)} ${(grow * squash).toFixed(3)}) translate(0 ${(-s * .14).toFixed(1)})`);
    });
  }};
}
