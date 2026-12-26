// Copies public/ to dist/ and stamps every asset address with a hash of the site's code,
// so a browser never mixes an old script or stylesheet with a new page.
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hreflang, renderPages, topicLinks } from './pages.mjs';
import { FILES, fileOf } from '../public/offers.js';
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
const [{ us = {}, ...regions }, more, prices, { date, usd }] = await Promise.all(['steam-prices', 'steam-more', 'game-prices', 'rates'].map(saved)), list = await saved('game-list');
const { generatedAt, games } = JSON.parse(await readFile(new URL('data/deals.json', from), 'utf8'));
await writeFile(new URL('data/deals.json', to), JSON.stringify({ generatedAt, games })); // without what only the next update needs
const pages = renderPages({ generatedAt, games }, csp, Date.now(), { list, prices, rates: usd, dates: await saved('page-dates') });
for (const [path, body] of pages) {
  const file = fileURLToPath(new URL(path, to));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, body.replaceAll('__V__', version));
}
console.log(`${pages.size - 3} pages for topics and games`);
await mkdir(new URL('data/steam/', to), { recursive: true });
if (date) await writeFile(new URL('data/rates.json', to), JSON.stringify({ date, usd }));
for (const [region, { c, p }] of Object.entries(regions)) await writeFile(new URL(`data/steam/${region}.json`, to), JSON.stringify({ c, p: more[region]?.c === c ? { ...more[region].p, ...p } : p }));
// Steam's US prices, for the search: they tell which results have a known price in the visitor's country. The games that CheapShark does not place at Steam come with their name.
const slugs = new Map(list.filter((g) => prices[g.id]?.steam?.us).map((g) => [String(g.id), g.slug]));
const { games: extra = {} } = await saved('best-sellers');
await writeFile(new URL('data/games.json', to), JSON.stringify(Object.fromEntries(Object.entries({ ...more.us, ...us }).map(([id, p]) => [id, extra[id] ? [...p, slugs.get(id) ?? '', ...extra[id].slice(0, 4)] : slugs.has(id) ? [...p, slugs.get(id)] : p]))));
// What Steam sells beside the games, by name, for the search too.
const named = Array.from({ length: FILES }, () => ({}));
for (const [name, rows] of Object.entries((await saved('editions')).prices ?? {})) named[fileOf(name)][name] = rows;
await mkdir(new URL('data/editions/', to), { recursive: true });
for (const [i, part] of named.entries()) await writeFile(new URL(`data/editions/${i}.json`, to), JSON.stringify(part));
await writeFile(new URL('version.json', to), JSON.stringify({ version }));
console.log(`dist/ version ${version}`);
