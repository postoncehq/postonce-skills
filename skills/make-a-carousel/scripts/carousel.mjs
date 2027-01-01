#!/usr/bin/env node
// Turns a carousel.json into finished slides, on this computer.
//   node carousel.mjs carousel.json     makes slides/slide-01.jpg ... and slides/all.jpg (every slide in one picture)
//   node carousel.mjs setup             gets a small browser, only needed when there is no Chrome, Edge or Brave
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const stop = m => { console.error(m); process.exit(1); };
if (Number(process.versions.node.split('.')[0]) < 22) stop(`This needs Node.js 22 or newer. You have ${process.versions.node}. Get it at https://nodejs.org`);
const here = dirname(fileURLToPath(import.meta.url)), win = process.platform === 'win32', store = join(homedir(), '.postonce/browser');

// ---------- the browser that draws the slides

function search(dir, names, depth = 6) {
  if (depth < 0 || !existsSync(dir)) return null;
  for (const e of readdirSync(dir, {withFileTypes: true})) {
    if (e.isFile() && names.includes(e.name)) return join(dir, e.name);
    if (e.isDirectory()) { const hit = search(join(dir, e.name), names, depth - 1); if (hit) return hit; }
  }
  return null;
}
function browser() {
  const pf = process.env.PROGRAMFILES ?? 'C:\\Program Files', pf86 = process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)';
  const fixed = [process.env.CHROME_PATH,
    ...['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].map(n => `/Applications/${n}.app/Contents/MacOS/${n}`),
    ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(n => `/usr/bin/${n}`), '/snap/bin/chromium',
    ...[pf, pf86].flatMap(p => [join(p, 'Google/Chrome/Application/chrome.exe'), join(p, 'Microsoft/Edge/Application/msedge.exe')])];
  return fixed.find(p => p && existsSync(p)) ?? search(store, ['chrome-headless-shell', 'chrome-headless-shell.exe']);
}
if (process.argv[2] === 'setup') {
  if (browser()) { console.log('Ready. Nothing to install.'); process.exit(); }
  const r = spawnSync('npx', ['--yes', '@puppeteer/browsers', 'install', 'chrome-headless-shell@stable', '--path', store], {stdio: 'inherit', shell: win});
  process.exit(r.status ?? 1);
}

// ---------- reading carousel.json

const file = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !existsSync(file)) stop('Use: node carousel.mjs <carousel.json>');
let deck; try { deck = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { stop(`carousel.json can't be read: ${e.message}`); }
const LOOKS = ['bold', 'photo', 'post'], base = dirname(file), slides = deck.slides;
if (!LOOKS.includes(deck.look)) stop(`"look" must be one of: ${LOOKS.join(', ')}.`);
if (!Array.isArray(slides) || slides.length < 2 || slides.length > 35) stop('"slides" needs 2 to 35 slides.');
const TOP = ['look', 'name', 'handle', 'avatar', 'color', 'dark', 'tall', 'slides'];
const FIELDS = {bold: ['title', 'text', 'label', 'list', 'restart', 'number', 'picture', 'compare', 'ask'], photo: ['title', 'text', 'picture', 'place', 'focus', 'whole'], post: ['title', 'text', 'picture', 'ask']}[deck.look];
for (const k of Object.keys(deck)) if (!TOP.includes(k)) stop(`"${k}" isn't something carousel.json knows. It knows: ${TOP.join(', ')}.`);
slides.forEach((s, i) => { for (const k of Object.keys(s)) if (!FIELDS.includes(k)) stop(`Slide ${i + 1}: "${k}" doesn't exist in the ${deck.look} look. Use: ${FIELDS.join(', ')}.`); if (!Object.keys(s).length) stop(`Slide ${i + 1} is empty.`); });
const color = deck.color ?? '#1f5eff';
if (!/^#[0-9a-f]{6}$/i.test(color)) stop('"color" must look like #1f5eff.');
if (deck.look === 'post' && !deck.name) stop('The post look needs "name" (and "handle" and "avatar" if you have them).');

const W = 1080, H = deck.tall ? 1920 : 1350, last = slides.length - 1, temp = mkdtempSync(join(tmpdir(), 'carousel-'));
process.on('exit', () => { try { rmSync(temp, {recursive: true, force: true, maxRetries: 5}); } catch { /* the system clears it later */ } });

const MIME = {'.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp', '.gif': 'gif', '.avif': 'avif'}, seen = new Map();
/** A picture as text inside the page, so the page never has to open a file or a site. iPhone photos (HEIC) are converted on a Mac. */
function picture(path, who) {
  if (seen.has(path)) return seen.get(path);
  let p = resolve(base, path.replace(/^~(?=\/)/, homedir()));
  if (!existsSync(p) || !statSync(p).isFile()) stop(`${who}: there is no picture at ${p}`);
  if (/\.hei[cf]$/i.test(p)) {
    const to = join(temp, `${seen.size}.jpg`);
    try { execFileSync('sips', ['-s', 'format', 'jpeg', p, '--out', to], {stdio: 'pipe'}); p = to; } catch { stop(`${who}: ${path} is a HEIC photo. Save it as JPG first.`); }
  }
  const type = MIME[extname(p).toLowerCase()];
  if (!type) stop(`${who}: use a JPG, PNG or WebP picture, not ${path}`);
  const url = `data:image/${type};base64,${readFileSync(p).toString('base64')}`; seen.set(path, url); return url;
}

// ---------- drawing

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** *words* are marked; a new line stays a new line. */
const say = s => esc(s).replace(/\*([^*\n]+)\*/g, '<mark>$1</mark>').replace(/\n/g, '<br>');
const plain = s => esc(s).replace(/\*([^*\n]+)\*/g, '$1').replace(/\n/g, '<br>');
const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
const light = rgb.map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
const on = light > .2 ? '#101114' : '#ffffff';              // text on the brand colour: whichever reads better
const mix = (to, part) => `rgb(${rgb.map((v, i) => Math.round(v * part + to[i] * (1 - part))).join(' ')})`;
const ARROW = '<svg class="arrow" viewBox="0 0 64 40"><path d="M2 20h56M42 4l17 16-17 16" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const css = {
  bold: `
    :root{--c:${color};--on:${on};--paper:${deck.dark ? mix([14, 15, 18], .08) : mix([255, 255, 255], .05)};--ink:${deck.dark ? '#f5f6f8' : '#111216'};--soft:${deck.dark ? '#b4b8c2' : '#4b4f5a'};--tint:${deck.dark ? mix([14, 15, 18], .32) : mix([255, 255, 255], .17)};--card:${deck.dark ? '#1b1d23' : '#fff'}}
    .s{background:var(--paper);color:var(--ink);font-family:Inter;padding:${deck.tall ? '250px 84px 400px' : '84px 84px 80px'};display:flex;flex-direction:column}
    .s.full{background:var(--c);color:var(--on);--soft:var(--on);--tint:${mix(light > .2 ? [255, 255, 255] : [0, 0, 0], .84)}}
    .short{--t:66} .short ol{gap:48px}
    .ball{position:absolute;width:520px;height:520px;border-radius:50%;background:var(--tint)}
    .body{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:44px}
    h1{font:800 calc(var(--h,128)*1px)/1.0 Archivo;font-stretch:88%;letter-spacing:-.025em;text-wrap:balance}
    .cover h1{font-size:calc(var(--h,196)*1px);line-height:.95}
    .alone h1{font-size:calc(var(--h,164)*1px);line-height:.97}
    mark{background:var(--c);color:var(--on);padding:0 .14em .03em;border-radius:.12em;white-space:nowrap;display:inline-block;line-height:1.02}
    .s h1:has(mark){line-height:1.09} p mark,li mark,.two mark,.label mark{all:unset;font-weight:750;color:var(--ink)} .full p mark{color:var(--on)}
    .full mark{background:var(--on);color:var(--c)}
    p{font-size:calc(var(--t,54)*1px);line-height:1.34;color:var(--soft);font-weight:500;text-wrap:pretty}
    .label{font-weight:700;font-size:38px;color:var(--soft)} .label:has(+.big){font-size:58px;color:var(--ink)} .full .label{color:var(--on)}
    .big{font:850 calc(var(--n,620)*1px)/.84 Archivo;font-stretch:80%;letter-spacing:-.025em;margin-left:-.03em;color:${light > .55 && !deck.dark ? 'var(--ink)' : deck.dark && light < .18 ? 'var(--ink)' : 'var(--c)'};white-space:nowrap}
    .full .big{color:var(--on)}
    ol{list-style:none;display:flex;flex-direction:column;gap:30px}
    li{display:grid;grid-template-columns:92px 1fr;gap:30px;align-items:start}
    li i{font:800 50px/92px Archivo;font-style:normal;width:92px;height:92px;border-radius:26px;text-align:center;background:var(--c);color:var(--on)}
    li b{display:block;font-size:calc(var(--t,54)*1.04px);line-height:1.2;font-weight:750;letter-spacing:-.015em;color:var(--ink);padding-top:10px;text-wrap:balance}
    li span{display:block;font-size:calc(var(--t,54)*.84px);line-height:1.34;color:var(--soft);margin-top:8px;text-wrap:balance}
    .full li b{color:var(--on)} .full li i{background:var(--on);color:var(--c)}
    .pic{flex:0 1 auto;min-height:260px;display:flex;justify-content:center}
    .pic img{max-width:100%;max-height:100%;min-height:0;object-fit:contain;border-radius:30px;box-shadow:0 26px 70px rgb(0 0 0/.2)}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:28px}
    .two div{background:var(--card);border-radius:34px;padding:44px 40px 48px;box-shadow:0 10px 40px rgb(0 0 0/.07)}
    .two div:last-child{background:var(--c)} .two div:last-child *{color:var(--on)}
    .two b{display:block;font:800 46px/1.1 Archivo;letter-spacing:-.02em;color:var(--ink);margin-bottom:22px} .two p{font-size:calc(var(--t,54)*.9px)}
    .full .two div{background:var(--paper)} .full .two p{color:${deck.dark ? '#b4b8c2' : '#4b4f5a'}}
    .ask{align-self:flex-start;background:var(--on);color:var(--c);font-weight:750;font-size:44px;line-height:1.2;padding:30px 46px;border-radius:30px} .s:not(.full) .ask{background:var(--c);color:var(--on)}
    .foot{position:relative;display:flex;justify-content:space-between;align-items:center;font-size:32px;font-weight:650;color:var(--soft);height:60px;flex:none;margin-top:40px}
    .foot span{display:flex;align-items:center;gap:18px} .foot img{width:60px;height:60px;border-radius:50%;object-fit:cover} .arrow{width:76px;color:var(--ink)} .full .arrow{color:var(--on)}`,
  photo: `
    .s{background:#111;color:#fff;font-family:"TikTok Sans"}
    .s>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .s>img.back{filter:blur(110px) brightness(.5);transform:scale(1.5)}
    .plainback{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 20%,var(--c1),var(--c2))}
    .words.group{top:50%;transform:translateY(-50%);left:60px;right:60px;gap:30px} .group img{border-radius:28px;box-shadow:0 24px 80px rgb(0 0 0/.45);margin-top:26px}
    .shade{position:absolute;inset:0} .shade.top{background:linear-gradient(rgb(0 0 0/.5),transparent 48%)} .shade.bottom{background:linear-gradient(transparent 50%,rgb(0 0 0/.55))} .shade.middle{background:radial-gradient(closest-side,rgb(0 0 0/.42),transparent)}
    .words{position:absolute;left:84px;right:84px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:34px}
    .words.top{top:${deck.tall ? 270 : 110}px}.words.middle{top:50%;transform:translateY(-50%)}.words.bottom{bottom:${deck.tall ? 440 : 120}px}
    h1{font-weight:600;font-size:calc(var(--h,70)*1px);line-height:1.34;text-wrap:balance} .cover h1{font-size:calc(var(--h,84)*1px)}
    h1 span{background:#fff;color:#000;padding:.1em .3em .13em;border-radius:.2em;-webkit-box-decoration-break:clone;box-decoration-break:clone}
    p{font-weight:600;font-size:calc(var(--t,54)*1px);line-height:1.3;text-wrap:balance;text-shadow:0 0 5px rgb(0 0 0/.9),0 2px 16px rgb(0 0 0/.75),0 0 44px rgb(0 0 0/.5)} mark{background:none;color:inherit}`,
  post: `
    .s{background:${deck.dark ? '#0e0f12' : '#fff'};color:${deck.dark ? '#f3f4f6' : '#0f1115'};font-family:Inter;padding:${deck.tall ? '250px 84px 400px' : '90px 84px'};display:flex;flex-direction:column;justify-content:center}
    .body{display:flex;flex-direction:column;gap:44px;min-height:0}
    .who{display:flex;align-items:center;gap:28px;flex:none} .who img,.who i{width:116px;height:116px;border-radius:50%;object-fit:cover;flex:none} .who i{background:${color};color:${on};font:750 50px/116px Inter;text-align:center}
    .who b{display:block;font-size:42px;font-weight:750;letter-spacing:-.015em} .who span{font-size:36px;color:${deck.dark ? '#9aa0ab' : '#626873'}}
    h1{font-size:calc(var(--h,76)*1px);font-weight:750;line-height:1.16;letter-spacing:-.028em;text-wrap:pretty}
    .cover h1{font-size:calc(var(--h,112)*1px);line-height:1.08}
    p{font-size:calc(var(--t,54)*1px);line-height:1.38;letter-spacing:-.012em;text-wrap:pretty} mark{background:none;color:inherit;font-weight:750}
    .pic{min-height:260px;display:flex;flex:0 1 auto} .pic img{max-width:100%;max-height:100%;min-height:0;object-fit:contain;border-radius:32px;border:2px solid ${deck.dark ? '#2a2d34' : '#e3e6eb'}}
    .arrow{position:absolute;right:84px;bottom:${deck.tall ? 340 : 66}px;width:70px;color:${deck.dark ? '#9aa0ab' : '#8a909b'}}`,
}[deck.look];

let count = 0;                                              // list numbers carry on from one slide to the next
const avatar = deck.avatar ? picture(deck.avatar, 'avatar') : null;
function draw(s, i) {
  const who = `Slide ${i + 1}`, cover = i === 0, pic = s.picture && picture(s.picture, who);
  if (deck.look === 'photo') {
    if (cover && !pic) stop('Slide 1: the photo look needs a "picture" on the first slide.');
    const place = s.place ?? 'middle'; if (!['top', 'middle', 'bottom'].includes(place)) stop(`${who}: "place" is top, middle or bottom.`);
    if (s.focus && !/^\d{1,3}% \d{1,3}%$/.test(s.focus)) stop(`${who}: "focus" looks like "50% 30%".`);
    const words = `${s.title ? `<h1><span>${plain(s.title)}</span></h1>` : ''}${s.text ? `<p>${plain(s.text)}</p>` : ''}`;
    const plainback = `<div class="plainback" style="--c1:${mix([0, 0, 0], light > .25 ? .5 : .92)};--c2:${mix([0, 0, 0], light > .25 ? .26 : .5)}"></div>`;
    if (!pic) return `<section class="s">${plainback}<div class="words middle">${words}</div></section>`;
    if (s.whole) return `<section class="s ${cover ? 'cover' : ''}">${deck.color ? plainback : `<img class="back" src="${pic}">`}<div class="words group">${words}<img src="${pic}"></div></section>`;
    return `<section class="s ${cover ? 'cover' : ''}"><img src="${pic}" style="object-position:${s.focus ?? '50% 50%'}">${s.text ? `<div class="shade ${place}"></div>` : ''}<div class="words ${place}">${words}</div></section>`;
  }
  const img = pic ? `<div class="pic"><img src="${pic}"></div>` : '';
  if (deck.look === 'post') {
    const face = avatar ? `<img src="${avatar}">` : `<i>${esc([...deck.name][0].toUpperCase())}</i>`;
    return `<section class="s ${cover ? 'cover' : ''}"><div class="body"><div class="who">${face}<div><b>${esc(deck.name)}</b>${deck.handle ? `<span>${esc(deck.handle)}</span>` : ''}</div></div>${s.title ? `<h1>${say(s.title)}</h1>` : ''}${s.text ? `<p>${say(s.text)}</p>` : ''}${img}${s.ask ? `<p><mark>${plain(s.ask)}</mark></p>` : ''}</div>${i < last ? ARROW : ''}</section>`;
  }
  if (s.restart) count = 0;
  const list = s.list && `<ol>${s.list.map(x => { const o = typeof x === 'string' ? {title: x} : x; return `<li><i>${++count}</i><div><b>${say(o.title)}</b>${o.text ? `<span>${say(o.text)}</span>` : ''}</div></li>`; }).join('')}</ol>`;
  if (s.compare && s.compare.length !== 2) stop(`${who}: "compare" needs exactly two sides.`);
  const two = s.compare && `<div class="two">${s.compare.map(x => `<div><b>${say(x.title)}</b><p>${say(x.text)}</p></div>`).join('')}</div>`;
  // A circle sits on every edge between two slides, half on each, so the picture carries on when you swipe. It stays at the top or bottom, away from the words.
  const y = k => (k % 2 ? H + 90 : -50) - 260, ball = (k, x) => `<div class="ball" style="left:${x - 260}px;top:${y(k)}px"></div>`;
  return `<section class="s ${cover ? 'cover full' : i === last ? 'full' : ''} ${s.list || s.compare || s.picture || s.number ? '' : 'alone'} ${s.list?.length < 3 ? 'short' : ''}">${i ? ball(i - 1, 0) : ''}${i < last ? ball(i, W) : ''}<div class="body">${s.label ? `<div class="label">${say(s.label)}</div>` : ''}${s.number ? `<div class="big">${esc(s.number)}</div>` : ''}${s.title ? `<h1>${say(s.title)}</h1>` : ''}${s.text ? `<p>${say(s.text)}</p>` : ''}${list ?? ''}${two ?? ''}${img}${s.ask ? `<div class="ask">${plain(s.ask)}</div>` : ''}</div><div class="foot"><span>${avatar ? `<img src="${avatar}">` : ''}${esc(deck.handle ?? deck.name ?? '')}</span>${i < last ? ARROW : ''}</div></section>`;
}
const font = (name, f, extra) => `@font-face{font-family:"${name}";src:url(data:font/ttf;base64,${readFileSync(join(here, '../fonts', f)).toString('base64')});${extra}}`;
const fonts = deck.look === 'photo' ? font('TikTok Sans', 'TikTokSans-Variable.ttf', 'font-weight:300 900') : font('Inter', 'Inter-Variable.ttf', 'font-weight:100 900') + (deck.look === 'bold' ? font('Archivo', 'Archivo-Variable.ttf', 'font-weight:100 900;font-stretch:62% 125%') : '');
const shell = (style, body) => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';img-src data:;font-src data:"><style>*{box-sizing:border-box;margin:0;padding:0}html,body{overflow:hidden;-webkit-font-smoothing:antialiased}${style}</style>${body}`;

/** Runs in the page: makes the words smaller until they fit, and reports a slide where even the smallest size doesn't. */
const fit = `(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));
  const s=document.querySelector('.s'),box=document.querySelector('.body')??document.querySelector('.words'),h=document.querySelector('h1'),n=document.querySelector('.big'),r=s.style;
  const get=(e,d)=>e?parseFloat(getComputedStyle(e).fontSize):d;let H=get(h,0),T=parseFloat(getComputedStyle(s).getPropertyValue('--t'))||54,P=900,N=get(n,0);const g=document.querySelector('.group img'),size=()=>{if(g)g.style.width=Math.min(960,g.naturalWidth*P/g.naturalHeight,g.naturalWidth*2.5)+'px'};size();const min=${{bold: 36, photo: 42, post: 40}[deck.look]},minH=${{bold: 62, photo: 50, post: 54}[deck.look]};
  if(n){n.style.width='max-content';while(n.offsetWidth>${W - 168}&&N>90){N-=6;r.setProperty('--n',N)}}
  const wide=()=>[...document.querySelectorAll('h1,p,li div,.ask,.two b')].some(e=>e.scrollWidth>e.clientWidth+1);
  const over=()=>{if(box.className.includes('words')){const b=box.getBoundingClientRect();return b.top<${deck.tall ? 200 : 60}||b.bottom>${deck.tall ? 1560 : 1290}||wide()}
    const a=getComputedStyle(s),room=${H}-parseFloat(a.paddingTop)-parseFloat(a.paddingBottom)-(document.querySelector('.foot')?100:0);const kids=[...box.children];const gap=parseFloat(getComputedStyle(box).rowGap);const need=kids.reduce((x,k)=>x+(k.className==='pic'?300:k.offsetHeight),0)+gap*(kids.length-1);return need>room||wide()};
  const br=h?h.querySelectorAll('br').length:0,broken=()=>br&&H>minH&&Math.round(h.offsetHeight/parseFloat(getComputedStyle(h).lineHeight))>br+1;while(broken()){H-=3;r.setProperty('--h',H)}
  while(over()){if(P>520&&document.querySelector('.group')){P-=20;size()}else if(N>300){N-=10;r.setProperty('--n',N)}else if(H>minH){H-=3;r.setProperty('--h',H)}else if(T>min){T-=1;r.setProperty('--t',T)}else return {bad:true}; if(T>min&&H<=(minH+45)){T-=1;r.setProperty('--t',T)}}
  return {bad:false}})()`;

const exe = browser(); if (!exe) stop('No Chrome, Edge or Brave found. Run: node carousel.mjs setup');
const pages = slides.map(draw);
const chrome = spawn(exe, ['--headless', '--remote-debugging-port=0', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions', `--user-data-dir=${join(temp, 'profile')}`, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
process.on('exit', () => chrome.kill());
try {
  const ws = await new Promise((ok, bad) => { let log = ''; const t = setTimeout(() => bad(Error('The browser did not start.')), 30000); chrome.stderr.on('data', d => { log += d; const m = /listening on (ws:\S+)/.exec(log); if (m) { clearTimeout(t); ok(m[1]); } }); chrome.on('exit', () => { clearTimeout(t); bad(Error('The browser closed too early.\n' + log)); }); });
  const sock = new WebSocket(ws), wait = new Map(); let id = 0;
  await new Promise((ok, bad) => { sock.onopen = ok; sock.onerror = () => bad(Error('Could not talk to the browser.')); });
  sock.onmessage = e => { const m = JSON.parse(e.data), w = wait.get(m.id); if (w) { wait.delete(m.id); m.error ? w.bad(Error(m.error.message)) : w.ok(m.result); } };
  const send = (method, params, sessionId) => new Promise((ok, bad) => { wait.set(++id, {ok, bad}); sock.send(JSON.stringify({id, method, params, sessionId})); });
  const {targetId} = await send('Target.createTarget', {url: 'about:blank'}), {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const page = (m, p = {}) => send(m, p, sessionId), {frameTree} = await page('Page.getFrameTree');
  const run = async expression => { const r = await page('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true}); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const show = (w, h, html) => page('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: false}).then(() => page('Page.setDocumentContent', {frameId: frameTree.frame.id, html}));
  const shot = async quality => Buffer.from((await page('Page.captureScreenshot', {format: 'jpeg', quality})).data, 'base64');

  const made = [], bad = [];
  for (const [i, html] of pages.entries()) {
    await show(W, H, shell(`${fonts}.s{position:relative;width:${W}px;height:${H}px;overflow:hidden}${css}`, html));
    if ((await run(fit)).bad) bad.push(i + 1); else made.push(await shot(93));
  }
  if (bad.length) throw Error(`Too much text on slide ${bad.join(', ')}. Cut words or split ${bad.length > 1 ? 'them' : 'it'} over two slides. Nothing was saved.`);

  const out = join(base, 'slides'); mkdirSync(out, {recursive: true});
  for (const f of readdirSync(out)) if (/^(slide-\d\d|all)\.jpg$/.test(f)) rmSync(join(out, f));
  const names = made.map((b, i) => { const p = join(out, `slide-${String(i + 1).padStart(2, '0')}.jpg`); writeFileSync(p, b); return p; });
  const cols = Math.min(made.length, 5), rows = Math.ceil(made.length / cols), w = 380, h = Math.round(w * H / W);
  await show(cols * (w + 20) + 20, rows * (h + 20) + 20, shell(`body{background:#8b8f98;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:20px;padding:20px}img{width:${w}px;height:${h}px;display:block}`, made.map(b => `<img src="data:image/jpeg;base64,${b.toString('base64')}">`).join('')));
  await run('Promise.all([...document.images].map(i=>i.decode())).then(()=>1)');
  writeFileSync(join(out, 'all.jpg'), await shot(90));
  console.log(`Made ${names.length} slides, ${W}x${H}:\n${names.join('\n')}\n\nLook at this first: ${join(out, 'all.jpg')}`);
  sock.close(); process.exit(0);
} catch (e) { stop(e.message); }
