import { readFile, writeFile, rename } from 'node:fs/promises';
import { collect } from './lib.mjs';
import { addNumbers, addPictures, gamesOf, numbersOf } from './compare.mjs';
import { addGenres } from './genres.mjs';
import { bestSellers } from './bestsellers.mjs';
import { addNames } from './names.mjs';
import { editionsAbroad, priceList, readPages } from './editions.mjs';
import { addRegions, askMany, pricesIn } from './regions.mjs';
import { PRICE_REGIONS } from '../public/regions.js';
import { linkGames, updateGames } from './games.mjs';
import { updateRates } from './rates.mjs';
import { shownOn } from './pages.mjs';
import { datesOf } from './dates.mjs';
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
if (best.at) await writeFile(at('data/best-sellers'), `{\n"at": ${best.at},\n"top": ${JSON.stringify(best.top ?? {})},\n"games": ${table(best.games).trim()}\n}\n`);
const shops = await cheapshark.everyStore(numbersOf(raw, list, names, best.games), note);
const wanted = [...new Set([...raw.map((d) => d.appId), ...Object.values(shops).map((s) => Number(s.info.steamAppID)), ...list.map((g) => g.id), ...Object.keys(best.games ?? {}).map(Number), ...(Array.isArray(popular) ? popular : [])].filter(Boolean))];
const us = await pricesIn('US', wanted).catch((e) => { note(e); return {}; });
// CheapShark leaves out most of the editions and DLC that Steam sells: their price is read there, for the games above and, so that the search finds them, for the best sellers.
const { asked: read, pages, missing } = await readPages([...wanted, ...Object.keys(best.top ?? {})], raw.filter((d) => d.price > 0 && d.game && !d.appId).map((d) => d.title), await saved('data/editions'), note);
const others = [...new Set(Object.entries(pages).flatMap(([app, p]) => [Number(app), ...(p.dlc ?? []).map(([id]) => id)]))].filter((id) => !us[id]), more = await pricesIn('US', others, askMany).catch((e) => { note(e); return null; });
// Without the price of a game, what its page sells first may be the game or an edition: it is left out.
const editions = await priceList(more ? pages : Object.fromEntries(Object.entries(pages).map(([app, p]) => [app, us[app] ? p : { ...p, sold: p.sold.slice(1) }])), { ...us, ...more }, note);
await writeFile(at('data/editions'), table({ pages, missing, prices: editions }, (part) => table(part).trim()));
const games = gamesOf(raw, shops, us, names, best.games, editions);
console.log(`${raw.length} deals at 50% or more, ${games.length} games, ${games.filter((g) => g.checked).length} compared in every store, other names looked up for ${asked}`, errors.join('; '));
await addPictures(games, previous.games);
const genres = await saved('data/genres'), g = await addGenres(games, genres);
console.log(`genres known for ${g.known} of ${g.games} games (${g.asked} looked up)`);
await writeFile(at('data/genres'), JSON.stringify(Object.fromEntries(Object.entries(genres).sort(([a], [b]) => a < b ? -1 : 1)), null, 1));
linkGames(games, list);

// In the other countries: the games on the site, what else it shows at Steam, and the editions of these games.
const shown = new Set(games.flatMap((g) => g.offers.map((o) => o.appId))), sold = new Set(Object.values(editions).flat().map(([id]) => id)), here = Object.entries(pages).filter(([app, p]) => us[app] || p.sold.some(([id]) => shown.has(`sub/${id}`)));
for (const id of [...shown, ...here.map(([app]) => app)]) if (more?.[id]) us[id] = more[id];
const abroad = [...new Set([...shown, ...here.flatMap(([, p]) => p.sold.map(([id]) => `sub/${id}`))])].filter((id) => typeof id === 'string' && sold.has(id));
const r = await addRegions(us, await saved('data/steam-prices')); // without the US prices, the site shows converted ones
await editionsAbroad(abroad, r.regions, (e) => r.failed.push(e.message));
console.log(`Steam prices of ${Object.keys(us).length} games and ${abroad.length} editions in ${Object.keys(r.regions).length} regions, ${Object.keys(editions).length} names in the US (${read} pages read)${r.failed.length ? `, no answer for ${r.failed.join(' ')}` : ''}`);
const inUS = (list) => Object.fromEntries(Object.entries(list).map(([id, p]) => [id, p.slice(1)]));
await writeFile(at('data/steam-prices'), table({ us: inUS(us), ...r.regions }));
const w = await updateGames(list, await saved('data/game-prices'), Object.keys(us).length ? r.fresh : {}, { shops, names, editions });
console.log(`${Object.values(w.games).filter((x) => x.steam.us || x.offers?.length).length} of ${list.length} game pages have prices`, w.errors.join('; '));
await writeFile(at('data/game-prices'), table(w.games));
await writeFile(at('data/page-dates'), table(datesOf(shownOn({ games }, { list, prices: w.games }), await saved('data/page-dates'), result.generatedAt)));
const { error, ...rates } = await updateRates(await saved('data/rates'));
console.log(rates.date ? `exchange rates of ${rates.date}, ${Object.keys(rates.usd).length} currencies` : 'no exchange rates', error ?? '');
await writeFile(at('data/rates'), JSON.stringify(rates, null, 1));
// For the search, the same in each country for the other popular games, a third of the countries at a time. Asked last: when Steam refuses, nothing changes for the deals.
const last = await saved('data/steam-more'), far = Object.fromEntries(Object.entries(more ?? {}).filter(([id]) => pages[id] && !us[id])), theirs = Object.values(editions).flat().filter(([id]) => typeof id === 'string' && !abroad.includes(id));
const due = Object.keys(PRICE_REGIONS).filter((r) => r !== 'us').sort((a, b) => (last[a]?.at ?? 0) - (last[b]?.at ?? 0)).slice(0, 14);
const wide = await addRegions({ ...far, ...Object.fromEntries(theirs.map(([id, ...p]) => [id, ['USD', ...p]])) }, last, { due });
await editionsAbroad(theirs.map(([id]) => id), Object.fromEntries(due.filter((r) => wide.fresh[r]).map((r) => [r, wide.regions[r]])), (e) => wide.failed.push(e.message));
await writeFile(at('data/steam-more'), table({ us: inUS(far), ...wide.regions }));
console.log(`for the search, ${Object.keys(far).length} more games and ${theirs.length} editions in ${Object.keys(wide.regions).length} regions, ${due.length} of them read${wide.failed.length ? `, no answer for ${wide.failed.join(' ')}` : ''}`);

// raw: kept for the next update, in case a source does not answer.
const tmp = new URL(at('public/data/deals').href + '.tmp');
await writeFile(tmp, `{\n"generatedAt": ${JSON.stringify(result.generatedAt)},\n"sources": ${JSON.stringify(result.sources)},\n"games": [\n${lines(games.map(({ app, ...x }) => x))}\n],\n"raw": [\n${lines(raw)}\n]\n}\n`);
await rename(tmp, at('public/data/deals'));
