// Copies public/ to dist/ and stamps every asset address with a hash of the site's code,
// so a browser never mixes an old script or stylesheet with a new page.
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hreflang, renderPages, topicLinks } from './pages.mjs';
const from = new URL('../public/', import.meta.url), to = new URL('../dist/', import.meta.url);
const files = (await readdir(from)).filter((f) => /\.(html|js|css|svg)$/.test(f)).sort();
const text = Object.fromEntries(await Promise.all(files.map(async (f) => [f, await readFile(new URL(f, from), 'utf8')])));
const version = createHash('sha256').update(JSON.stringify(text)).digest('hex').slice(0, 12);
await rm(to, { recursive: true, force: true });
await cp(from, to, { recursive: true });
for (const f of files) await writeFile(new URL(f, to), text[f].replaceAll('__V__', version));
const csp = text['index.html'].match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)[0].replace(' https://www.cheapshark.com', ''); // only the main page searches the stores
await writeFile(new URL('index.html', to), text['index.html'].replaceAll('__V__', version)
  .replace('<!--HREFLANG-->', hreflang(null)).replace('<!--TOPICS-->', topicLinks('fr', null)));
const saved = (name) => readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8').then(JSON.parse).catch(() => ({}));
const [regions, prices, { date, usd }] = await Promise.all(['steam-prices', 'game-prices', 'rates'].map(saved)), list = await saved('game-list');
const pages = renderPages(JSON.parse(await readFile(new URL('data/deals.json', from), 'utf8')), csp, Date.now(), { list, prices, rates: usd });
for (const [path, body] of pages) {
  const file = fileURLToPath(new URL(path, to));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, body.replaceAll('__V__', version));
}
console.log(`${pages.size - 2} pages for topics and games`);
await mkdir(new URL('data/steam/', to), { recursive: true });
if (date) await writeFile(new URL('data/rates.json', to), JSON.stringify({ date, usd }));
// g: prices of the games with a page, on sale or not, for the search. The deals (p) stay apart: they match the discount shown.
const priced = list.filter((g) => prices[g.id]?.steam?.us);
for (const [region, { c, p }] of Object.entries(regions)) {
  const g = Object.fromEntries(priced.map(({ id }) => [id, prices[id].steam[region]]).filter(([, x]) => x?.[0] === c).map(([id, [, price, usual]]) => [id, [price, usual]]));
  await writeFile(new URL(`data/steam/${region}.json`, to), JSON.stringify({ c, p, g }));
}
await writeFile(new URL('data/games.json', to), JSON.stringify(Object.fromEntries(priced.map((g) => [g.id, [g.slug, prices[g.id].steam.us[1]]]))));
await writeFile(new URL('version.json', to), JSON.stringify({ version }));
console.log(`dist/ version ${version}`);
