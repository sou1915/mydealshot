import { readFile, writeFile, rename } from 'node:fs/promises';
import { collect } from './lib.mjs';
import { addGenres } from './genres.mjs';
import { addRegions } from './regions.mjs';
import { linkDeals, updateGames } from './games.mjs';
import { updateRates } from './rates.mjs';
import * as cheapshark from './sources/cheapshark.mjs';
import * as steam from './sources/steam.mjs';
import * as epic from './sources/epic.mjs';
import * as gamerpower from './sources/gamerpower.mjs';

const file = new URL('../public/data/deals.json', import.meta.url);
const previous = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({}));
const result = await collect([cheapshark, steam, epic, gamerpower], previous);
for (const s of result.sources) console.log(`${s.ok ? 'OK  ' : 'FAIL'} ${s.name}${s.error ? ': ' + s.error : ''}`);
console.log(`${result.deals.length} deals at 50% or more`);
if (result.sources.every((s) => !s.ok)) { console.error('Every source failed; deals.json left unchanged.'); process.exit(1); }
const genreFile = new URL('../data/genres.json', import.meta.url);
const cache = await readFile(genreFile, 'utf8').then(JSON.parse).catch(() => ({}));
const g = await addGenres(result.deals, cache);
console.log(`genres known for ${g.known} of ${g.games} games (${g.asked} looked up)`);
await writeFile(genreFile, JSON.stringify(Object.fromEntries(Object.entries(cache).sort(([a], [b]) => a < b ? -1 : 1)), null, 1));
const regionFile = new URL('../data/steam-prices.json', import.meta.url);
const known = await readFile(regionFile, 'utf8').then(JSON.parse).catch(() => ({}));
const list = JSON.parse(await readFile(new URL('../data/game-list.json', import.meta.url), 'utf8'));
let steamNow = {};
try {
  const r = await addRegions(result.deals, known, { extra: list.map((g) => g.id) }); steamNow = r.all;
  console.log(`Steam prices of ${r.games} games in ${Object.keys(r.regions).length} regions${r.failed.length ? `, no answer for ${r.failed.join(' ')}` : ''}`);
  await writeFile(regionFile, `{\n${Object.entries(r.regions).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
} catch (e) { console.log(`Steam prices by region unavailable: ${e.message}`); } // the site then shows US prices
const gameFile = new URL('../data/game-prices.json', import.meta.url);
const w = await updateGames(list, await readFile(gameFile, 'utf8').then(JSON.parse).catch(() => ({})), steamNow);
linkDeals(result.deals, list);
console.log(`${Object.values(w.games).filter((g) => g.steam.us || g.offers?.length).length} of ${list.length} game pages have prices`, w.errors.join('; '));
await writeFile(gameFile, `{\n${Object.entries(w.games).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
const rateFile = new URL('../data/rates.json', import.meta.url);
const { error, ...rates } = await updateRates(await readFile(rateFile, 'utf8').then(JSON.parse).catch(() => ({})));
console.log(rates.date ? `exchange rates of ${rates.date}, ${Object.keys(rates.usd).length} currencies` : 'no exchange rates', error ?? '');
await writeFile(rateFile, JSON.stringify(rates, null, 1));
const tmp = new URL(file.href + '.tmp');
await writeFile(tmp, JSON.stringify(result, null, 1));
await rename(tmp, file);
