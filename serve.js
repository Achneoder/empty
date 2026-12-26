// Kleiner Server zum Anschauen auf dem eigenen Rechner: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = process.env.PORT ?? 8000;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = join(root, decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    const type = types[extname(file)];
    if (!type || !file.startsWith(root) || file.includes(`${sep}.`)) throw new Error('not served');
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
  } catch {
    response.writeHead(404).end('Hier ist nichts.');
  }
}).listen(port, '127.0.0.1', () => console.log(`Die Welt läuft auf http://localhost:${port}`));
