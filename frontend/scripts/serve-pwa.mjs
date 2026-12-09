#!/usr/bin/env node
// Serves a production build of the app (npm run build) the way Caddy does, for trying the installable app (PWA) on a
// computer or phone without Docker: the files from dist/frontend/browser, index.html for the app's own addresses,
// the same Cache-Control headers, and /api/* passed to the backend. See docs/pwa-local-testing.md.
//
//   node scripts/serve-pwa.mjs                          http://localhost:4300, backend at http://localhost:8080
//   node scripts/serve-pwa.mjs --port 4400 --api http://192.168.1.20:8080
//   node scripts/serve-pwa.mjs --host 0.0.0.0 --cert lan.pem --key lan-key.pem   HTTPS for a phone (mkcert)
//
// No dependencies: only Node's own modules.
import {createReadStream, existsSync, readFileSync, statSync} from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import {extname, join, normalize, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const args = process.argv.slice(2);
function option(name, fallback) {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
}

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(option('dir', join(here, '..', 'dist', 'frontend', 'browser')));
const port = Number(option('port', '4300'));
const host = option('host', 'localhost');
const api = new URL(option('api', 'http://localhost:8080'));
const cert = option('cert', '');
const key = option('key', '');

if (!existsSync(join(root, 'index.html'))) {
  console.error(`No build in ${root}. Run "npm run build" in frontend/ first.`);
  process.exit(1);
}
if (!existsSync(join(root, 'ngsw.json'))) {
  console.warn('This build has no ngsw.json: the service worker is only in production builds ("npm run build").');
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8'
};
// Same rule as the Caddyfile: names with a content hash never change, everything else is checked every time.
const HASHED = /-[0-9A-Z]{8}\.(js|css)$/;

function proxy(req, res) {
  const client = api.protocol === 'https:' ? https : http;
  const upstream = client.request(
    {
      protocol: api.protocol,
      hostname: api.hostname,
      port: api.port || (api.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: req.url,
      headers: {...req.headers, host: api.host, 'x-forwarded-for': req.socket.remoteAddress ?? ''}
    },
    answer => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      // Live updates (/api/live) are a long stream: pass every chunk on at once.
      res.flushHeaders();
      answer.pipe(res);
    }
  );
  upstream.on('error', error => {
    if (!res.headersSent) res.writeHead(502, {'Content-Type': 'text/plain; charset=utf-8'});
    res.end(`Backend not reachable at ${api.origin}: ${error.message}`);
  });
  req.pipe(upstream);
}

function file(req, res) {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let target = normalize(join(root, path));
  if (target !== root && !target.startsWith(root + sep)) {
    res.writeHead(403).end();
    return;
  }
  const found = existsSync(target) && statSync(target).isFile();
  if (!found) {
    // The app's own addresses (/dashboard, /widget-builder...) get index.html; a missing file stays a 404.
    if (extname(path)) {
      res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'}).end('Not found');
      return;
    }
    target = join(root, 'index.html');
  }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(target).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': HASHED.test(target) ? 'public, max-age=31536000, immutable' : 'no-cache'
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(target).pipe(res);
}

function handle(req, res) {
  if (/^\/api(\/|$)/.test(req.url ?? '')) proxy(req, res);
  else if (req.method === 'GET' || req.method === 'HEAD') file(req, res);
  else res.writeHead(405).end();
}

const server = cert && key
  ? https.createServer({cert: readFileSync(cert), key: readFileSync(key)}, handle)
  : http.createServer(handle);

server.listen(port, host, () => {
  const scheme = cert && key ? 'https' : 'http';
  console.log(`HomeLabUI build from ${root}`);
  console.log(`  ${scheme}://${host === '0.0.0.0' ? 'localhost' : host}:${port}  (API -> ${api.origin})`);
  if (scheme === 'http' && host !== 'localhost' && host !== '127.0.0.1') {
    console.log('  Other devices see this over plain HTTP: browsers install apps only over HTTPS or on localhost.');
  }
});
