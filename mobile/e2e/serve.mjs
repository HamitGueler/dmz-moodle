// Kleiner Webserver für den Web-Export (Playwright, lokale Sichtprüfung): liefert Dateien aus
// dem Ordner und für unbekannte Pfade index.html (Single-Page-App mit Expo Router).
// Optional leitet er /api und /health an ein lokales Backend weiter (gleicher Ursprung, kein CORS).
import { createServer, request } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = process.argv[2] ?? 'dist-web';
const port = Number(process.argv[3] ?? 4173);
const backend = process.env.BACKEND_URL;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (backend && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/health'))) {
    const target = new URL(url.pathname + url.search, backend);
    const proxied = request(target, { method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    proxied.on('error', () => {
      res.writeHead(502);
      res.end();
    });
    req.pipe(proxied);
    return;
  }
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(normalize(root))) file = join(root, 'index.html');
  try {
    if (!(await stat(file)).isFile()) throw new Error('dir');
  } catch {
    file = join(root, 'index.html');
  }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(await readFile(file));
}).listen(port, () => console.log(`http://localhost:${port}`));
