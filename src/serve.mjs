import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const files = { '/': ['index.html', 'text/html; charset=utf-8'], '/data/deals.json': ['data/deals.json', 'application/json'] };
const port = process.env.PORT ?? 3000;
createServer(async (req, res) => {
  const f = files[req.url.split('?')[0]];
  try {
    if (!f) throw 0;
    const body = await readFile(new URL('../public/' + f[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': f[1] }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
