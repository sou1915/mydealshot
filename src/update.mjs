import { readFile, writeFile, rename } from 'node:fs/promises';
import { collect } from './lib.mjs';
import { addNumbers, addPictures, gamesOf, numbersOf } from './compare.mjs';
import { addGenres } from './genres.mjs';
import { bestSellers } from './bestsellers.mjs';
import { addNames } from './names.mjs';
import { editionsAbroad, updateEditions } from './editions.mjs';
import { addRegions, pricesIn } from './regions.mjs';
import { linkGames, updateGames } from './games.mjs';
import { updateRates } from './rates.mjs';
import * as cheapshark from './sources/cheapshark.mjs';
import * as steam from './sources/steam.mjs';
import * as epic from './sources/epic.mjs';
import * as gamerpower from './sources/gamerpower.mjs';

const at = (path) => new URL(`../${path}.json`, import.meta.url), saved = (path) => readFile(at(path), 'utf8').then(JSON.parse).catch(() => ({}));
const lines = (list) => list.map((x) => JSON.stringify(x)).join(',\n'), table = (o, line = JSON.stringify) => `{\n${Object.entries(o).map(([k, v]) => `"${k}": ${line(v)}`).join(',\n')}\n}\n`;

const previous = await saved('public/data/deals');
const { raw, ...result } = await collect([cheapshark, steam, epic, gamerpower], previous);
for (const s of result.sources) console.log(`${s.ok ? 'OK  ' : 'FAIL'} ${s.name}${s.error ? ': ' + s.error : ''}`);
if (result.sources.every((s) => !s.ok)) { console.error('Every source failed; deals.json left unchanged.'); process.exit(1); }

// Every store's price for each game, under all its names, and Steam's own price in the US to check them. Without an answer, the site shows the deals it has.
const list = await saved('data/game-list'), popular = await saved('data/popular'), names = await saved('data/names'), errors = [], note = (e) => { errors.push(e.message); };
await addNumbers(raw).catch(note);
const asked = await addNames([...raw.filter((d) => d.price > 0 && d.game).map((d) => ({ id: d.game, title: d.title })), ...list.map((g) => ({ id: g.cheapshark, title: g.title }))], names, note);
await writeFile(at('data/names'), table(names));
const before = await saved('data/best-sellers'), best = await bestSellers(before).catch((e) => { note(e); return before; });
if (best.at) await writeFile(at('data/best-sellers'), `{\n"at": ${best.at},\n"games": ${table(best.games).trim()}\n}\n`);
const shops = await cheapshark.everyStore(numbersOf(raw, list, names, best.games), note);
const wanted = [...new Set([...raw.map((d) => d.appId), ...Object.values(shops).map((s) => Number(s.info.steamAppID)), ...list.map((g) => g.id), ...Object.keys(best.games ?? {}).map(Number), ...(Array.isArray(popular) ? popular : [])].filter(Boolean))];
const known = await saved('data/editions'), us = await pricesIn('US', [...new Set([...wanted, ...Object.keys(known.pages ?? {}).map(Number)])]).catch((e) => { note(e); return {}; });
// CheapShark leaves out most of the editions that Steam sells: their price is read there.
const { asked: pages, ...editions } = await updateEditions(wanted, raw.filter((d) => d.price > 0 && d.game && !d.appId).map((d) => d.title), known, us, note);
await writeFile(at('data/editions'), table(editions, (part) => table(part).trim()));
const games = gamesOf(raw, shops, us, names, best.games, editions.prices);
console.log(`${raw.length} deals at 50% or more, ${games.length} games, ${games.filter((g) => g.checked).length} compared in every store, other names looked up for ${asked}`, errors.join('; '));
await addPictures(games, previous.games);
const genres = await saved('data/genres'), g = await addGenres(games, genres);
console.log(`genres known for ${g.known} of ${g.games} games (${g.asked} looked up)`);
await writeFile(at('data/genres'), JSON.stringify(Object.fromEntries(Object.entries(genres).sort(([a], [b]) => a < b ? -1 : 1)), null, 1));
linkGames(games, list);

const r = await addRegions(us, await saved('data/steam-prices')); // without the US prices, the site shows converted ones
const sold = await editionsAbroad(editions.prices, r.regions, (e) => r.failed.push(e.message));
console.log(`Steam prices of ${Object.keys(us).length} games and ${sold} editions in ${Object.keys(r.regions).length} regions (${pages} pages read)${r.failed.length ? `, no answer for ${r.failed.join(' ')}` : ''}`);
await writeFile(at('data/steam-prices'), table({ us: Object.fromEntries(Object.entries(us).map(([id, p]) => [id, p.slice(1)])), ...r.regions }));
const w = await updateGames(list, await saved('data/game-prices'), Object.keys(us).length ? r.fresh : {}, { shops, names, editions: editions.prices });
console.log(`${Object.values(w.games).filter((x) => x.steam.us || x.offers?.length).length} of ${list.length} game pages have prices`, w.errors.join('; '));
await writeFile(at('data/game-prices'), table(w.games));
const { error, ...rates } = await updateRates(await saved('data/rates'));
console.log(rates.date ? `exchange rates of ${rates.date}, ${Object.keys(rates.usd).length} currencies` : 'no exchange rates', error ?? '');
await writeFile(at('data/rates'), JSON.stringify(rates, null, 1));

// raw: kept for the next update, in case a source does not answer.
const tmp = new URL(at('public/data/deals').href + '.tmp');
await writeFile(tmp, `{\n"generatedAt": ${JSON.stringify(result.generatedAt)},\n"sources": ${JSON.stringify(result.sources)},\n"games": [\n${lines(games.map(({ app, ...x }) => x))}\n],\n"raw": [\n${lines(raw)}\n]\n}\n`);
await rename(tmp, at('public/data/deals'));
