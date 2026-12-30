#!/usr/bin/env node
// Zero-dependency local server for the rough-draft player and the library's pages (the piece stage, the galleries).
//   node dashboard/serve.mjs [port]      (default 4600)
// The pipeline starts one on a free port for every render (pipeline/browser.mjs); theme authors run it by hand to look
// at pieces (library/themes/BUILDING-A-THEME.md).
// It only reads. It serves dashboard/, gallery/, library/, pipeline/, projects/ and style/ (never dotfiles or anything
// else) and three small JSON answers:
//   GET    /api/settings      the user's settings (settings/defaults.json + settings/user.json, merged)
//   GET    /api/projects      every project, for the draft player's list
//   GET    /api/whoami        tells this server from another program on the same port
// Nothing here writes a file or starts a program: a page it serves draws a storyboard someone else may have written,
// so no request may change the user's projects or run anything. Notes, approval, making and trimming are the product's
// (the web app and the API), never this server's.
//
// Every page gets a Content-Security-Policy: scripts only from this server (and the page's own inline script, by
// hash), so text in a storyboard that reaches a page's HTML cannot run as script. HTML and SVG from the user's own
// folders (projects/, style/, gallery/) are served sandboxed, with no script at all.
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {createReadStream, statSync, readdirSync, existsSync, readFileSync, writeFileSync, mkdirSync, realpathSync} from 'node:fs';
import {dirname, extname, join, normalize, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readSettingsSafe} from '../pipeline/settings.mjs';
import {themeFile} from '../pipeline/tools.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const allowed = ['dashboard', 'gallery', 'library', 'pipeline', 'projects', 'style'];
/** Folders whose pages are code of this repository (they may run script); the rest hold the user's and others' files. */
const code = ['dashboard', 'library', 'pipeline'];
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};
const sendJson = (res, code, body) => res.writeHead(code, {'content-type': types['.json'], 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}).end(JSON.stringify(body));

// ---------- Content-Security-Policy ----------
// Pieces and kits build HTML from storyboard props; an event handler or a javascript: address slipped into one must
// not run. Libraries the pieces use need eval (Lottie, d3) and WebAssembly, which is allowed: eval runs only what a
// script of this server hands it. Scripts come only from this server; pictures, clips, fonts, styles and data a piece
// asks for may come from anywhere on the web, as before.
const policy = hashes => [
  "default-src 'self'",
  `script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'${hashes.map(h => ` 'sha256-${h}'`).join('')}`,
  "style-src 'self' 'unsafe-inline' https:", "img-src 'self' data: blob: https: http:", "media-src 'self' data: blob: https: http:",
  "font-src 'self' data: https:", "connect-src 'self' data: blob: https:", "frame-src 'self' https:", "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'self'", "form-action 'none'",
].join('; ');
/** Served as a document from a folder of the user's files: no script, no plugins, a unique origin. */
const SANDBOX = "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; font-src 'self' data:";
/** The inline <script> blocks of a page, as CSP hashes, so the page's own script runs and nothing added to it does. */
const inlineHashes = html => [...html.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => createHash('sha256').update(m[1], 'utf8').digest('base64'));

/** The plain folder names of projects/ that hold a storyboard. */
const projectNames = dir => existsSync(dir) ? readdirSync(dir).filter(n => /^[a-z0-9-]+$/.test(n) && existsSync(join(dir, n, 'storyboard.json'))) : [];

function api(req, res, path) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, {error: 'This server only reads.'});
  if (path === '/api/whoami') return sendJson(res, 200, {app: 'contentskills', root});
  if (path === '/api/settings') return sendJson(res, 200, readSettingsSafe());   // settings/defaults.json + settings/user.json
  if (path === '/api/projects') {
    const dir = join(root, 'projects');
    return sendJson(res, 200, projectNames(dir).map(name => {
      try {
        const s = JSON.parse(readFileSync(join(dir, name, 'storyboard.json'), 'utf8')), modified = statSync(join(dir, name, 'storyboard.json')).mtimeMs;
        const archived = existsSync(join(dir, name, 'archived.json'));      // tests and theme trials
        if (s.footage) return {name, title: s.title, modified, archived, footage: true, duration: s.footage.duration, graphics: (s.overlays ?? []).length, shots: 0, usable: 0};
        return {name, title: s.title, modified, archived, shots: s.shots.length, usable: s.shots.filter(x => x.candidates?.some(c => c.status === 'usable')).length};
      }
      catch (error) { return {name, error: error.message}; }
    }));
  }
  return sendJson(res, 404, {error: 'Not found'});
}

function handle(req, res) {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path.startsWith('/api/')) return api(req, res, path);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, {allow: 'GET, HEAD'}).end('This server only reads.'); return; }
  if (path === '/') { res.writeHead(302, {location: '/pipeline/draft/'}).end(); return; }
  if (path === '/favicon.ico') { res.writeHead(204).end(); return; }      // no icon; answered so browsers do not log an error on every page
  if (path.endsWith('/')) path += 'index.html';
  const asked = normalize(join(root, path));
  const top = asked.slice(root.length + 1).split(sep)[0];
  const hidden = asked.slice(root.length).split(sep).some(part => part.startsWith('.'));
  if (!asked.startsWith(root + sep) || !allowed.includes(top) || hidden) { res.writeHead(403).end('Forbidden'); return; }
  const file = themeFile(asked);      // a theme that extends another serves the parent's piece at its own address (pipeline/tools.mjs)
  let stat, real;
  try { stat = statSync(file); real = realpathSync(file); } catch { res.writeHead(404).end('Not found'); return; }
  // A link inside a served folder must not lead out of it (a project's files may hold one someone else made).
  if (!real.startsWith(realpathSync(join(root, top)) + sep)) { res.writeHead(403).end('Forbidden'); return; }
  if (stat.isDirectory()) { res.writeHead(302, {location: path + '/'}).end(); return; }
  const ext = extname(file).toLowerCase();
  const headers = {'content-type': types[ext] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff'};
  if (ext === '.html' && code.includes(top)) {
    const html = readFileSync(file, 'utf8');
    res.writeHead(200, {...headers, 'content-security-policy': policy(inlineHashes(html)), 'content-length': Buffer.byteLength(html)});
    res.end(req.method === 'HEAD' ? undefined : html);
    return;
  }
  // Anything else opened as a page (an SVG, a project's own HTML, a text file) runs no script.
  headers['content-security-policy'] = ext === '.html' || ext === '.svg' || !code.includes(top) ? SANDBOX : policy([]);
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : stat.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : stat.size - 1;
    start = Math.max(0, start); end = Math.min(end, stat.size - 1);
    if (start > end) { res.writeHead(416, {'content-range': `bytes */${stat.size}`}).end(); return; }
    res.writeHead(206, {...headers, 'content-range': `bytes ${start}-${end}/${stat.size}`, 'content-length': end - start + 1});
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(file, {start, end}).pipe(res);
    return;
  }
  res.writeHead(200, {...headers, 'content-length': stat.size});
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).pipe(res);
}

/** Start the server. Port 0 picks a free port. Resolves with {server, port}. */
export function start(port = 4600) {
  return new Promise((ok, bad) => {
    // one bad request (a broken settings file, an unreadable project) answers 500; it never stops the server
    const safe = (req, res) => { const fail = error => { console.error(`${req.method} ${req.url}: ${error.stack ?? error}`); if (!res.headersSent) sendJson(res, 500, {error: String(error.message ?? error)}); else res.end(); };
      // Only this machine's own pages may talk to the server. A request whose Host is not local (DNS rebinding) or that
      // comes from a page on another site (Origin) is refused.
      const local = value => { try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname); } catch { return false; } };
      if (!local('http://' + (req.headers.host ?? '')) || (req.headers.origin && !local(req.headers.origin))) return sendJson(res, 403, {error: 'This server only answers pages opened on this computer.'});
      try { Promise.resolve(handle(req, res)).catch(fail); } catch (error) { fail(error); } };
    const server = createServer(safe).on('error', bad);
    server.listen(port, '127.0.0.1', () => ok({server, port: server.address().port}));
  });
}

/** Which server answers on a port: 'ours' (this folder's server), 'other' (something else), or 'free'. */
export async function whoIsOn(port) {
  try {
    const answer = await fetch(`http://127.0.0.1:${port}/api/whoami`, {signal: AbortSignal.timeout(1500)});
    const body = answer.ok ? await answer.json().catch(() => null) : null;
    return body?.root === root ? 'ours' : 'other';
  } catch (error) { return error.cause?.code === 'ECONNREFUSED' ? 'free' : 'other'; }
}
/** Where this folder's server last started ({port, pid}). */
export const serverNote = join(root, '.cache', 'dashboard.json');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // The usual port is 4600. When another program (or another copy of this project) already has it, take the next free
  // one instead of failing, and say so.
  const wanted = Number(process.env.PORT || process.argv[2] || 4600);
  let port = wanted, running = false;
  for (; port < wanted + 20; port++) {
    const who = await whoIsOn(port);
    if (who === 'ours') { running = true; break; }
    if (who === 'free') break;
  }
  if (running) console.log(`Already running:   http://localhost:${port}/pipeline/draft/`);
  else {
    ({port} = await start(port));
    mkdirSync(dirname(serverNote), {recursive: true}); writeFileSync(serverNote, JSON.stringify({port, pid: process.pid}) + '\n');
    if (port !== wanted) console.log(`Port ${wanted} is used by another program, so this server is on ${port}.`);
    console.log(`Rough drafts:      http://localhost:${port}/pipeline/draft/\nPiece stage:       http://localhost:${port}/library/_shared/stage.html?theme=<theme>&piece=<category>/<name>`);
  }
}
