// A wide (16:9) screenshot of a desktop app in an upright video: the screenshot keeps its full height in a browser
// window and slides slowly sideways behind it, left to right, so the whole screen is seen at a readable size instead of
// shrunk to the frame's width. A cursor drifts over it. For a dashboard, an editor, any landscape screen.
// Shared piece: theme-neutral (the screenshot, a window frame, a flat backdrop). Deterministic: the pan is a function of t.
// Props: src, imgWidth / imgHeight (the screenshot's pixel size), y / height (where the screenshot sits in the frame and
// how tall it is drawn), from / to (0 = its left edge at the window's left, 1 = its right edge at the window's right),
// hold (seconds it rests at each end), url (the address bar), backdrop (the colour behind the window; '' leaves the
// speaker showing), cursor (false hides it), life (seconds the overlay lasts; the player supplies it).
export const meta = {duration: 4, live: true};
export const defaults = {src: '', imgWidth: 2400, imgHeight: 1350, y: 420, height: 1000, from: 0, to: 1, hold: .35, url: 'localhost:4600/review', backdrop: '#17171A', cursor: true};

const NS = 'http://www.w3.org/2000/svg', W = 1080, BAR = 84, X0 = 36;
let ids = 0;
const node = (parent, tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.appendChild(n); return n; };

export async function mount(el, props = defaults) {
  const p = {...defaults, ...props};
  if (Array.isArray(p.tour) && p.tour.length) return mountTour(el, p);
  if (p.src) { const pic = new Image(); pic.src = p.src; await pic.decode().catch(() => {}); }      // decoded before the first seek
  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: '0 0 1080 1920', preserveAspectRatio: 'xMidYMid meet'}), id = `screen-pan-${++ids}`, defs = node(svg, 'defs');
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  if (p.backdrop) node(svg, 'rect', {x: -200, y: -200, width: 1480, height: 2320, fill: p.backdrop});
  const wide = W - 2 * X0, w = p.imgWidth * p.height / p.imgHeight, travel = Math.max(0, w - wide), top = p.y - BAR;
  node(node(defs, 'filter', {id, x: '-10%', y: '-10%', width: '120%', height: '125%'}), 'feDropShadow', {dx: 0, dy: 14, stdDeviation: 20, 'flood-color': '#000', 'flood-opacity': .45});
  node(node(defs, 'clipPath', {id: id + '-win'}), 'rect', {x: X0, y: top, width: wide, height: BAR + p.height, rx: 28});
  const win = node(node(svg, 'g', {filter: `url(#${id})`}), 'g', {'clip-path': `url(#${id}-win)`});
  node(win, 'rect', {x: X0, y: top, width: wide, height: BAR + p.height, fill: '#FFFFFF'});
  const img = node(win, 'image', {href: p.src, x: X0, y: p.y, width: w, height: p.height, preserveAspectRatio: 'none'});
  node(win, 'rect', {x: X0, y: top, width: wide, height: BAR, fill: '#EDEDF0'});
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) => node(win, 'circle', {cx: X0 + 44 + i * 34, cy: top + BAR / 2, r: 10, fill: c}));
  node(win, 'rect', {x: X0 + 160, y: top + 18, width: wide - 200, height: BAR - 36, rx: 24, fill: '#FFFFFF'});
  const address = node(win, 'text', {x: X0 + 188, y: top + BAR / 2 + 10, 'font-size': 28, 'font-family': 'Inter, Helvetica, Arial, sans-serif', 'font-weight': 500, fill: '#55565C'});
  address.textContent = p.url;
  const cur = node(svg, 'path', {d: 'M0 0 L0 46 L12 35 L21 56 L30 52 L21 32 L37 32 Z', fill: '#111', stroke: '#fff', 'stroke-width': 3.5, 'stroke-linejoin': 'round'});
  if (!p.cursor) cur.setAttribute('opacity', 0);
  return {
    seek(t) {
      const life = p.life ?? meta.duration, k = Math.max(0, Math.min(1, (t - p.hold) / Math.max(.3, life - 2 * p.hold)));
      const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, at = p.from + (p.to - p.from) * e;       // ease in and out: slow, never a snap
      img.setAttribute('x', (X0 - travel * at).toFixed(1));
      cur.setAttribute('transform', `translate(${(X0 + wide * (.3 + .4 * e + .03 * Math.sin(t * 1.6))).toFixed(1)} ${(p.y + p.height * (.3 + .12 * Math.sin(t * 1.1 + 1))).toFixed(1)})`);
    },
  };
}


// Optional image tour: fit the complete output, then scroll around its detail in a fixed viewport.
// tour [{at, zoom, x, y}] uses fractions of the slot and pan travel; zoom 1 shows the complete image.
// viewportHeight and width size the viewport independently from the source. Existing sideways pans are unchanged.
async function mountTour(el, p) {
  const pic = new Image(); pic.src = p.src; await pic.decode();
  const iw = pic.naturalWidth, ih = pic.naturalHeight;
  const x = p.x ?? 36, y = p.y ?? 380, width = p.width ?? 1008, height = p.viewportHeight ?? 1050;
  const fit = Math.min(width / iw, height / ih), top = y - BAR;
  el.style.background = 'transparent';
  const svg = node(el, 'svg', {viewBox: '0 0 1080 1920', preserveAspectRatio: 'xMidYMid meet'});
  Object.assign(svg.style, {width: '100%', height: '100%', display: 'block'});
  const id = `image-tour-${++ids}`, defs = node(svg, 'defs');
  if (p.backdrop) node(svg, 'rect', {width: 1080, height: 1920, fill: p.backdrop});
  node(node(defs, 'clipPath', {id}), 'rect', {x, y, width, height, rx: 4});
  node(svg, 'rect', {x, y: top, width, height: height + BAR, rx: 24, fill: '#FFFFFF', stroke: '#DDDEE2', 'stroke-width': 2});
  const viewport = node(svg, 'g', {'clip-path': `url(#${id})`});
  const img = node(viewport, 'image', {href: p.src, x, y, width: iw * fit, height: ih * fit, preserveAspectRatio: 'xMidYMid meet'});
  node(svg, 'rect', {x, y: top, width, height: BAR, rx: 20, fill: '#EDEDF0'});
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c,i) => node(svg, 'circle', {cx:x+35+i*27, cy:top+BAR/2, r:8, fill:c}));
  node(svg, 'rect', {x:x+125, y:top+17, width:width-158, height:50, rx:25, fill:'#FFFFFF'});
  const address = node(svg, 'text', {x:x+150, y:top+52, 'font-size':29, 'font-family':'Inter, Helvetica, Arial, sans-serif', 'font-weight':600, fill:'#303239'});
  address.textContent = p.url;
  if (address.getComputedTextLength() > width - 210) {address.setAttribute('textLength', width-210); address.setAttribute('lengthAdjust','spacingAndGlyphs');}
  const sb = node(svg, 'rect', {x:x+width-8,y:y+4,width:4,height:100,rx:2,fill:'#565B62',opacity:.42});
  const hb = node(svg, 'rect', {x:x+4,y:y+height-8,width:100,height:4,rx:2,fill:'#565B62',opacity:.42});
  const cursor = node(svg, 'path', {d:'M0 0 L0 36 L10 28 L17 44 L24 41 L17 25 L29 25 Z',fill:'#111',stroke:'#fff','stroke-width':3,'stroke-linejoin':'round'});
  if (p.cursor === false) cursor.setAttribute('opacity',0);
  const points = p.tour.map(q => ({at:q.at,zoom:q.zoom??1,x:q.x??.5,y:q.y??.5})).sort((a,b)=>a.at-b.at);
  const clamp = v => Math.max(0,Math.min(1,v));
  return {seek(t) {
    const progress = clamp(t / Math.max(.01,p.life??meta.duration));
    let a=points[0],b=a;
    for (let i=1;i<points.length;i++) {b=points[i]; if(progress<=b.at) break; a=b;}
    const k=clamp((progress-a.at)/Math.max(.001,b.at-a.at)), e=k*k*(3-2*k);
    const mix=key=>a[key]+(b[key]-a[key])*e;
    const z=mix('zoom'),px=clamp(mix('x')),py=clamp(mix('y'));
    const w=iw*fit*z,h=ih*fit*z;
    const dx=w<=width?(width-w)/2:-(w-width)*px,dy=h<=height?(height-h)/2:-(h-height)*py;
    img.setAttribute('x',(x+dx).toFixed(2));img.setAttribute('y',(y+dy).toFixed(2));
    img.setAttribute('width',w.toFixed(2));img.setAttribute('height',h.toFixed(2));
    const sh=Math.min(height-8,(height-8)*height/h),sw=Math.min(width-8,(width-8)*width/w);
    sb.setAttribute('height',sh);sb.setAttribute('y',y+4+(height-8-sh)*py);sb.setAttribute('opacity',h>height?.42:0);
    hb.setAttribute('width',sw);hb.setAttribute('x',x+4+(width-8-sw)*px);hb.setAttribute('opacity',w>width?.42:0);
    cursor.setAttribute('transform',`translate(${x+width*(.38+.22*px)} ${y+height*(.37+.16*py)})`);
  }};
}
