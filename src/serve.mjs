import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const port = process.env.PORT ?? 3000;
createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '/index.html'); // URL() already resolves ".."
    if (!types[extname(path)] || path.includes('%')) throw 0;
    const body = await readFile(new URL('../public' + path, import.meta.url));
    res.writeHead(200, { 'Content-Type': types[extname(path)] }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
