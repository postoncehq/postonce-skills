// Keeps a headless Chrome page off this computer's and the local network's addresses.
// A storyboard, a piece's props or a captured web page may name any address, and the page loads it: without this,
// a storyboard someone else wrote could make a render call a service on this computer or the local network (a router,
// a dev server, a cloud metadata address), and a capture could photograph one into the project's files.
// The render's own page server is the one local address a page may reach; everything else must be on the internet.
// Two layers: guardPage checks each request a page makes and says what it stopped; guardBrowser sends everything else the
// browser can open (a WebSocket, another window) through a proxy that checks the address it connects to.
import {lookup} from 'node:dns/promises';
import {createServer, request as httpRequest} from 'node:http';
import {BlockList, connect, isIP} from 'node:net';

const privateV4 = new BlockList(), publicV6 = new BlockList(), tunnelV6 = new BlockList();
for (const [base, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) privateV4.addSubnet(base, bits, 'ipv4');
publicV6.addSubnet('2000::', 3, 'ipv6');      // the only range the public internet uses
for (const [base, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]]) tunnelV6.addSubnet(base, bits, 'ipv6');      // carries an IPv4 address inside, or is for examples

/** The IPv4 address inside an IPv4-mapped IPv6 one, however it is written ("::ffff:127.0.0.1", "::ffff:7f00:1"), or null. */
function mappedV4(ip) {
  const host = new URL(`http://[${ip}]/`).hostname, m = /^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/.exec(host);
  if (!m) return null;
  const high = parseInt(m[1], 16), low = parseInt(m[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

/** True for an address that is not on the public internet: this computer, the local network, link-local, metadata, multicast. */
export function isPrivateAddress(ip) {
  if (isIP(ip) === 4) return privateV4.check(ip, 'ipv4');
  if (isIP(ip) !== 6 || ip.includes('%')) return true;      // "%" names a network card: always a local address
  const inside = mappedV4(ip);
  if (inside) return isPrivateAddress(inside);
  return !publicV6.check(ip, 'ipv6') || tunnelV6.check(ip, 'ipv6');
}

/**
 * Whether a page may load `address`. `allow` lists origins it may reach although they are local (the render's own
 * page server). Names are looked up, and refused if any address they give is private.
 * @returns {Promise<string|null>} null when allowed, or why not, in words.
 */
export async function refusal(address, allow = [], resolve = lookup) {
  let url;
  try { url = new URL(address); } catch { return 'not a web address'; }
  if (url.protocol === 'data:' || url.protocol === 'blob:' || url.protocol === 'about:') return null;
  if (allow.includes(url.origin)) return null;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return `${url.protocol} addresses are not loaded`;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return 'it is on this computer';
  const addresses = isIP(host) ? [host] : await resolve(host, {all: true}).then(found => found.map(entry => entry.address), () => []);
  if (!addresses.length) return null;      // Chrome cannot reach it either
  return addresses.some(isPrivateAddress) ? 'it is on this computer or the local network' : null;
}

/**
 * Turns the guard on for one page of a Chrome driven over the DevTools protocol. `page(method, params)` sends a
 * command to the page's session; `onEvent(listener)` registers a listener for the session's events.
 * Each request the page makes (redirects included) waits until its address has been checked.
 */
export async function guardPage(page, onEvent, {allow = [], log = message => console.warn(message)} = {}) {
  const told = new Set();
  onEvent(async message => {
    if (message.method !== 'Fetch.requestPaused') return;
    const {requestId, request} = message.params;
    const why = await refusal(request.url, allow).catch(() => 'its address could not be checked');
    if (why) {
      const origin = (() => { try { return new URL(request.url).origin; } catch { return request.url.slice(0, 80); } })();
      if (!told.has(origin)) { told.add(origin); log(`Did not load ${origin}: ${why}.`); }
      return page('Fetch.failRequest', {requestId, errorReason: 'AccessDenied'}).catch(() => {});
    }
    return page('Fetch.continueRequest', {requestId}).catch(() => {});
  });
  await page('Fetch.enable', {patterns: [{urlPattern: '*', requestStage: 'Request'}]});
}

/** A proxy that connects to public addresses only. It connects to the addresses it checked, so a name cannot change its answer in between. */
async function startProxy(resolve) {
  /** Where to connect for `host` (its own addresses, already checked), or null when any of them is private. */
  const publicHost = async host => {
    const name = host.replace(/^\[|\]$/g, '');
    const found = isIP(name) ? [{address: name, family: isIP(name)}] : await resolve(name, {all: true}).catch(() => []);
    if (!found.length || found.some(entry => isPrivateAddress(entry.address))) return null;
    return {host: name, lookup: (_, options, done) => options.all ? done(null, found) : done(null, found[0].address, found[0].family)};
  };
  const server = createServer(async (req, res) => {      // http: the browser asks for the whole address
    let url; try { url = new URL(req.url); } catch {}
    const target = url?.protocol === 'http:' ? await publicHost(url.hostname) : null;
    if (!target) return res.writeHead(403).end();
    const {'proxy-connection': _, ...headers} = req.headers;
    const upstream = httpRequest({...target, port: url.port || 80, method: req.method, path: url.pathname + url.search, headers: {...headers, host: url.host}},
      answer => { res.writeHead(answer.statusCode, answer.headers); answer.pipe(res); });
    upstream.on('error', () => res.headersSent ? res.destroy() : res.writeHead(502).end());
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  });
  const tunnels = new Set();
  server.on('connect', async (req, socket, head) => {      // https and WebSockets: the browser asks for a tunnel to host:port
    tunnels.add(socket); socket.on('close', () => tunnels.delete(socket)); socket.on('error', () => {});
    const [, host, port] = /^(.*):(\d+)$/.exec(req.url) ?? [], target = host ? await publicHost(host) : null;
    if (!target) return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    const upstream = connect({...target, port: Number(port)}, () => { socket.write('HTTP/1.1 200 Connection Established\r\n\r\n'); if (head.length) upstream.write(head); upstream.pipe(socket); socket.pipe(upstream); });
    upstream.on('error', () => socket.destroy());
    socket.on('close', () => upstream.destroy());
  });
  await new Promise((ok, bad) => { server.once('error', bad); server.listen(0, '127.0.0.1', ok); });
  server.unref();      // never the reason a finished script stays open
  return {url: `http://127.0.0.1:${server.address().port}`, close: () => { for (const socket of tunnels) socket.destroy(); server.close(); server.closeAllConnections(); }};
}

/**
 * The flags to start Chrome with so that nothing it opens reaches this computer or the local network, and `close()` for
 * when it is done. `ownPort` is the render's own page server, the one local address it reaches directly. A worker has
 * such a proxy already (CONTENTSKILLS_EGRESS_PROXY); otherwise one is started here.
 */
export async function guardBrowser({ownPort, resolve = lookup} = {}) {
  const given = process.env.CONTENTSKILLS_EGRESS_PROXY, proxy = given ? {url: given, close() {}} : await startProxy(resolve);
  return {close: proxy.close, flags: [
    `--proxy-server=${proxy.url}`,
    `--proxy-bypass-list=<-loopback>${ownPort ? `;127.0.0.1:${ownPort}` : ''}`,      // "<-loopback>": Chrome would otherwise reach this computer without the proxy
    '--block-new-web-contents',      // no other windows: guardPage watches one page
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
  ]};
}
