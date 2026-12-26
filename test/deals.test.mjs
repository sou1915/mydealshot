// Fixtures are hand-written, not captured from the live services.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDeal, selectDeals, collect } from '../src/lib.mjs';
import * as cheapshark from '../src/sources/cheapshark.mjs';
import * as steam from '../src/sources/steam.mjs';
import * as epic from '../src/sources/epic.mjs';
import * as gamerpower from '../src/sources/gamerpower.mjs';
import { STORES, elsewhere, merge, offersOf, sameGame, soldAs, tidy } from '../public/offers.js';
import { addNumbers, addPictures, gamesOf, numbersOf } from '../src/compare.mjs';
import { addNames, questions } from '../src/names.mjs';
import { bestSellers, read as readSellers } from '../src/bestsellers.mjs';
import { editionsAbroad, onPage, priceList, pricesOf, readPages } from '../src/editions.mjs';
import { everyStore } from '../src/sources/cheapshark.mjs';
import { renderPages, shownOn, SITE } from '../src/pages.mjs';
import { datesOf, toSecond } from '../src/dates.mjs';
import { KEY, tellBing } from '../src/bing.mjs';
import { TOPICS } from '../public/topics.js';
import { askMany, addRegions, ask as askSteam } from '../src/regions.mjs';
import { PRICE_REGIONS } from '../public/regions.js';
import { COUNTRIES, countryOf, localize, placeOf, regionOf, seenFrom } from '../public/local.js';
import { fileInTar, updateRates } from '../src/rates.mjs';
import { CURRENCIES } from '../public/regions.js';
import { rateLine, reasons } from '../public/card.js';
import { validAds, withAds } from '../public/ads.js';
import { GENRES, addGenres, baseTitle, pick } from '../src/genres.mjs';
import { NAMES, TEXT, detect, formatDate, formatMoney } from '../public/i18n.js';
import { visitUrl, withoutSource } from '../public/visits.js';
import { linkGames, readShop, updateGames } from '../src/games.mjs';
import { gameTopic, pathOf } from '../public/topics.js';
import { world } from '../src/game-page.mjs';
import { findGames, sorted, tier, wordsOf } from '../public/search.js';

const now = Date.parse('2026-12-24T12:00:00Z');
const deal = (o) => makeDeal({ source: 's', id: 1, title: 'A', store: 'X', price: 40, oldPrice: 100, url: 'https://x.test/a', ...o });

test('discount is computed and never rounded up to 50', () => {
  assert.equal(deal().discount, 60);
  assert.equal(deal({ price: 50.4 }).discount, 49);
  assert.equal(deal({ price: 50 }).discount, 50);
});
test('bad prices and unsafe links are rejected', () => {
  assert.equal(deal({ price: 'x' }), null);
  assert.equal(deal({ oldPrice: 0 }), null);
  assert.equal(deal({ url: 'javascript:alert(1)' }), null);
  assert.equal(deal({ currency: 'EUR' }), null); assert.equal(deal({ store: undefined }), null);
  assert.equal(deal({ price: 0, oldPrice: 0 }).discount, 100); // a free game whose usual price is not told
});
test('selection drops weak and expired deals and keeps the cheapest duplicate', () => {
  const out = selectDeals([deal(), deal({ id: 2, price: 30 }), deal({ title: 'B', price: 80 }), deal({ title: 'C', endsAt: '2026-12-24T11:00:00Z' })], now);
  assert.deepEqual(out.map((d) => d.price), [30]);
});
test('a failed source keeps recent deals but not day-old ones', async () => {
  const bad = { name: 's', fetch: async () => { throw new Error('down'); } };
  const prev = (h) => ({ deals: [deal()], sources: [{ name: 's', updatedAt: new Date(now - h * 3600e3).toISOString() }] });
  assert.equal((await collect([bad], prev(2), now)).raw.length, 1);
  assert.equal((await collect([bad], prev(30), now)).raw.length, 0);
});
test('cheapshark: a store out of our list gives no deal', () => {
  const row = { dealID: 'a%2Bb', gameID: '9', title: 'Game', storeID: '3', salePrice: '4.99', normalPrice: '19.99', thumb: 'https://i.test/a.jpg' };
  const [d, none] = cheapshark.parse([row, { ...row, storeID: '99' }]);
  assert.deepEqual([d.store, d.discount, d.game], ['Green Man Gaming', 75, '9']); assert.ok(d.url.endsWith('dealID=a%2Bb')); assert.equal(none, null);
});
test('steam prices are in cents', () => {
  const [d] = steam.parse({ specials: { items: [{ id: 10, type: 0, name: 'G', original_price: 5999, final_price: 1499, currency: 'USD' }] } });
  assert.equal(d.price, 14.99); assert.equal(d.discount, 75);
  const link = (type) => steam.parse({ specials: { items: [{ id: 10, type, name: 'G', original_price: 5999, final_price: 1499, currency: 'USD' }] } })[0].url;
  assert.deepEqual([0, 1, 2].map((t) => link(t).split('/')[3]), ['app', 'sub', 'bundle']);
});
test('epic keeps only offers active now', () => {
  const e = (startDate, endDate) => ({ id: 'e', title: 'G', productSlug: 'g', price: { totalPrice: { discountPrice: 0, originalPrice: 1999, currencyCode: 'USD', currencyInfo: { decimals: 2 } } }, promotions: { promotionalOffers: [{ promotionalOffers: [{ startDate, endDate }] }] } });
  const out = epic.parse({ data: { Catalog: { searchStore: { elements: [e('2026-12-20', '2026-12-30'), e('2026-12-28', '2026-12-30')] } } } }, now);
  assert.equal(out[0].discount, 100); assert.equal(out[1], null);
});
test('gamerpower rejects giveaways of unknown worth', () => {
  const g = (worth, platforms = 'PC, Steam') => ({ id: 1, title: 'G', worth, platforms, status: 'Active', open_giveaway_url: 'https://g.test/1', end_date: 'N/A' });
  const out = gamerpower.parse([g('$9.99'), g('N/A'), g('$11.99', 'Epic Games Store, Android, iOS')]); // the last one is a phone game
  assert.equal(out[0].discount, 100); assert.equal(out[1], null); assert.equal(out[2], null);
});
test('gamerpower titles give the real store, so the same game is listed once', () => {
  assert.deepEqual(gamerpower.split('Fortune Seller (Epic Games) Giveaway'), { title: 'Fortune Seller', store: 'Epic Games Store' });
  assert.deepEqual(gamerpower.split('Dwarven Realms (Steam) Key Giveaway'), { title: 'Dwarven Realms', store: 'Steam' });
  const free = (o) => deal({ title: 'G', price: 0, ...o });
  const out = selectDeals([free(), free({ id: 2, endsAt: '2026-12-25T00:00:00Z' })], now);
  assert.equal(out.length, 1); assert.ok(out[0].endsAt);
  const [d] = selectDeals([free({ source: 'gamerpower', oldPrice: 59.99, endsAt: '2026-12-26T23:59:00Z' }), free({ source: 'epic', oldPrice: 0, url: 'https://epic.test/g', endsAt: '2026-12-26T16:00:00Z' })], now);
  assert.deepEqual([d.source, d.oldPrice, d.endsAt, d.url], ['epic', 59.99, '2026-12-26T16:00:00.000Z', 'https://epic.test/g']); // the store knows when it ends, the other one what it is worth
});
test('a source with entries but no deals is healthy, an empty one is not', async () => {
  const src = (r) => [{ name: 's', fetch: async () => r }];
  assert.equal((await collect(src([null]), {}, now)).sources[0].ok, true);
  assert.equal((await collect(src([]), {}, now)).sources[0].ok, false);
});
const shop = (title, offers, steamAppID = '7') => ({ info: { title, steamAppID, thumb: 'https://x.test/a.jpg' }, deals: Object.entries(offers).map(([storeID, [price, retailPrice]]) => ({ storeID, dealID: `d${storeID}`, price: String(price), retailPrice: String(retailPrice) })) });
const show = (offers) => offers.map((o) => `${o.store} ${o.price}/${o.oldPrice} ${o.discount}%`);
test('stores: 13 of them, every price kept, cheapest first', () => {
  assert.equal(Object.keys(STORES).length, 13); // the texts say Steam, GOG, Epic and 10 others
  const o = offersOf(shop('Game', { 1: [12, 40], 3: [9, 40], 7: [40, 40], 99: [1, 40], 25: [12, 40] }));
  assert.deepEqual(show(o), ['Green Man Gaming 9/40 77%', 'Steam 12/40 70%', 'Epic Games Store 12/40 70%', 'GOG 40/40 0%']);
});
test('stores: an old game of the same name is left out, a discount is never made bigger', () => {
  assert.deepEqual(show(offersOf(shop('Resident Evil 2', { 1: [7.99, 39.99], 23: [6.52, 39.99], 7: [4.99, 9.99] }))), ['GameBillet 6.52/39.99 83%', 'Steam 7.99/39.99 80%']);
  assert.deepEqual(show(offersOf(shop('Assassins Creed II', { 1: [4.99, 19.99], 3: [2.18, 9.99], 27: [17.99, 19.99] }))), ['Green Man Gaming 2.18/9.99 78%', 'Steam 4.99/19.99 75%', 'Gamesplanet 17.99/19.99 10%']);
  assert.deepEqual(show(offersOf(shop('F.I.S.H.', { 1: [7.99, 7.99], 25: [9.99, 99.99] }))), ['Steam 7.99/7.99 0%', 'Epic Games Store 9.99/7.99 0%']);
  assert.deepEqual(show(offersOf(shop('Destiny 2', { 23: [1.62, 49.99], 3: [1.66, 19.99], 15: [1.89, 19.99] }))).slice(0, 1), ['GameBillet 1.62/19.99 91%']);
});
test('stores: a Steam bundle is not taken for the game', () => {
  const cleaner = shop('Crime Scene Cleaner', { 1: [20.32, 49.98], 15: [29.99, 29.99] });
  const [steam] = offersOf(cleaner, [2099, 2999]); assert.deepEqual([steam.store, steam.price, steam.oldPrice, steam.discount, steam.appId, steam.url], ['Steam', 20.99, 29.99, 30, 7, 'https://store.steampowered.com/app/7/']);
  assert.deepEqual(show(offersOf(cleaner)), ['Steam 20.32/29.99 32%', 'Fanatical 29.99/29.99 0%']); // Steam did not answer: the other store tells the usual price
  assert.deepEqual(show(offersOf(shop('Minishoot', { 1: [7.02, 27.98] }))), ['Steam 7.02/7.02 0%']); // nothing to compare with: no discount claimed
  // The Steam number leads to another product (the small "Peak"), or Steam's page gives the price of an upgrade first: the other stores tell which price is the game's.
  const peak = offersOf(shop('PEAK', { 1: [4.95, 7.99], 3: [3.61, 7.99], 35: [4.95, 7.99] }), [99, 199]); assert.deepEqual(show(peak), ['Green Man Gaming 3.61/7.99 54%', 'Steam 4.95/7.99 38%', 'DreamGame 4.95/7.99 38%']); assert.ok(peak.every((o) => !o.appId));
  assert.deepEqual(show(offersOf(shop('Final Fantasy III', { 1: [10.79, 17.99], 3: [10.79, 17.99], 21: [11.79, 15.99] }), [639, 1599])), ['Steam 10.79/17.99 40%', 'Green Man Gaming 10.79/17.99 40%', 'WinGameStore 11.79/15.99 26%']);
  const deluxe = offersOf(shop('Game Deluxe Edition', { 1: [40, 80], 3: [38, 80] }), [3000, 6000]); assert.deepEqual(show(deluxe), ['Green Man Gaming 38/80 52%', 'Steam 40/80 50%']); assert.equal(deluxe[1].appId, undefined); // sold apart from the game
});
test('names: one game under several names is one card, another price is another product', () => {
  assert.equal(sameGame('Hogwarts Legacy: Deluxe Edition'), sameGame('Hogwarts Legacy Digital Deluxe (Steam)')); assert.notEqual(sameGame('Hogwarts Legacy'), sameGame('Hogwarts Legacy Deluxe')); assert.equal(sameGame('Cities: Skylines II - Starter Editon'), sameGame('Cities: Skylines II Starter Edition')); // as a few stores write it
  assert.deepEqual(['Baldurs Gate 3', 'Marvels Spider-Man 2', 'Ghost of Tsushima DIRECTORS CUT', 'Rims Racing :  Ultimate', 'Dark Souls III'].map(tidy), ['Baldur’s Gate 3', 'Marvel’s Spider-Man 2', 'Ghost of Tsushima DIRECTOR’S CUT', 'Rims Racing: Ultimate', 'Dark Souls III']);
  const game = (title, store, price, oldPrice, more) => ({ ids: [title], title, reviews: 1, rating: null, genres: [], checked: true, image: null, offers: [{ store, price, oldPrice, discount: 0, url: 'https://x.test' }], ...more });
  for (const [a, b] of [['Resident Evil 2', 'RESIDENT EVIL 2 / BIOHAZARD RE:2 Standard Edition'], ['Resident Evil 7', 'RESIDENT EVIL 7 biohazard / BIOHAZARD 7 resident evil'], ['Resident Evil 4 (2005)', 'Resident Evil 4 Classic'], ['Civilization V: Gods & Kings', 'Sid Meier’s Civilization V: Gods and Kings'], ['Sniper Elite III', 'Sniper Elite 3'], ['Age of Empires: Definitive Edition', 'Age of Empires Definitive Edition (Microsoft Store)'], ['Flint: The Treasure of Oblivion', 'FLINT - Treasure of Oblivion'], ['Warhammer 40K: Mechanicus II', 'Warhammer 40,000: Mechanicus 2'], ['LEGO Batman', 'LEGO Batman: The Videogame']]) assert.equal(sameGame(a), sameGame(b));
  for (const [a, b] of [['The Forest', 'Forest'], ['Final Fantasy III', 'Final Fantasy III (3D Remake)'], ['Space Marine 2 - Season Pass', 'Space Marine 2 - Season Pass 2'], ['Mega Man X', 'Mega Man 10'], ['Resident Evil 2', 'Resident Evil 2 Deluxe Edition']]) assert.notEqual(sameGame(a), sameGame(b));
  assert.deepEqual(['Civilization V (Mac)', 'SILENT HILL f (EU)', 'Doom (2016)', 'Among Us'].map(elsewhere), [true, true, false, false]);
  const [one, ...none] = merge([game('Game: Deluxe Edition', 'GOG', 30, 60), game('Game Deluxe', 'Fanatical', 20, 65, { reviews: 9, rating: 80, image: 'https://a.steamstatic.com/a.jpg' })]);
  assert.equal(none.length, 0); assert.deepEqual([show(one.offers), one.rating, one.reviews, one.image, one.ids.length], [['Fanatical 20/60 66%', 'GOG 30/60 50%'], 80, 9, 'https://a.steamstatic.com/a.jpg', 2]);
  assert.equal(merge([game('Erdtree', 'GOG', 40, 40), game('Erdtree Edition', 'GOG', 80, 80)]).length, 2);
  const [free] = merge([game('Game', 'GOG', 30, 60), game('Game', 'Epic Games Store', 0, 59.99, { ids: [], checked: false })]); assert.deepEqual(free.offers.map((o) => [o.store, o.discount]), [['Epic Games Store', 100], ['GOG', 50]]);
});
test('names: an edition is the game itself when it costs the same and no store has both', () => {
  const g = (title, usual, ...stores) => ({ ids: [title], title, reviews: stores.includes('Steam') ? 9 : 0, rating: null, genres: [], checked: true, image: null, offers: stores.map((store, i) => ({ store, price: 5 + i, oldPrice: usual, discount: 0, url: 'https://x.test' })) });
  const names = (...games) => merge(games).map((x) => `${x.title}: ${x.offers.length}`);
  assert.deepEqual(names(g('Dying Light: Essentials Edition', 24.99, 'GOG', 'Fanatical'), g('Dying Light', 24.99, 'Steam')), ['Dying Light: 3']);
  assert.deepEqual(names(g('Tomb Raider', 29.99, 'Steam'), g('Tomb Raider: 20 Year Celebration', 29.99, 'GOG')), ['Tomb Raider: 2']);
  assert.equal(names(g('Game', 20, 'Steam'), g('Game Gold Edition', 30, 'GOG')).length, 2); assert.equal(names(g('Game', 20, 'Steam', 'GOG'), g('Game Gold Edition', 20, 'GOG')).length, 2); // another price, or sold beside the game
  assert.deepEqual(names(g('Blood 4 Ultimate', 90, 'IndieGala'), g('Blood 4: Ultimate Edition', 90, 'Fanatical'), g('Blood 4: Digital Ultimate Edition', 90, 'GOG')), ['Blood 4: Ultimate Edition: 3']);
  assert.deepEqual(names(g('NieR: Automata', 39.99, 'Steam'), g('NieR:Automata Game of the YoRHa Edition', 39.99, 'GameBillet', 'Fanatical')), ['NieR: Automata: 3']);
  assert.deepEqual(names(g('Speed', 30, 'Steam'), g('Speed Payback Deluxe Edition', 30, 'Epic Games Store'), g('Speed Payback', 30, 'Steam')), ['Speed: 1', 'Speed Payback: 2']); // the closest name
  assert.deepEqual(names(g('Rustler', 25, 'IndieGala'), g('Rustler (Grand Theft Horse)', 25, 'Steam')), ['Rustler: 2']); assert.deepEqual(names(g('Cooks 2 - Too Many', 3, 'GOG'), g('Cooks 2 - Too Many Pack', 3, 'Steam')), ['Cooks 2 - Too Many: 2']);
  assert.equal(names(g('Sonic', 20, 'Steam'), g('Sonic 2', 20, 'GOG')).length, 2); assert.equal(names(g('Zero Dawn Complete Edition', 50, 'Steam'), g('Zero Dawn Remastered', 50, 'GOG')).length, 2);
});
test('best sellers: those CheapShark does not place at Steam are found there, once a week', async () => {
  const row = (id, name, price, reviews = '97% of the 152,659 user reviews') => `<a href="https://store.steampowered.com/app/${id}/" data-ds-appid="${id}"><span class="title">${name}</span><span data-tooltip-html="Good&lt;br&gt;${reviews}"></span><div data-price-final="${price}"></div></a>`;
  assert.deepEqual(readSellers(row(1, 'Peak &amp; Co', 495) + row(2, 'Free', 0) + row('3,4', 'A bundle', 999) + row(5, 'New', 5999, 'none')), [{ id: 1, title: 'Peak & Co', reviews: 152659, rating: 97 }, { id: 5, title: 'New', reviews: 0, rating: null }]);
  const calls = [], tools = { now, most: 100, pause: 0, ask: async () => Array.from({ length: 30 }, (_, i) => ({ id: i + 1, title: i ? `Game ${i}` : 'Battlefield™ 6', reviews: i, rating: 60 })), find: async (ids) => { calls.push(ids.length); return ids.filter((id) => id > 2).map((id) => ({ steamAppID: String(id) })); }, search: async (q) => q === 'battlefield 6' ? [{ gameID: '30', external: 'Battlefield 6' }, { gameID: '31', external: 'Battlefield 6 Game of the Year Edition' }, { gameID: '32', external: 'Battlefield' }] : [], about: async (id) => ({ image: 'https://x.test/a.jpg', free: id === 2 }) };
  const { top, ...best } = await bestSellers({}, tools); assert.deepEqual([Object.keys(top).length, top[1], top[30]], [30, 0, 29]); assert.deepEqual([calls, best], [[30], { at: now, games: { 1: ['Battlefield™ 6', 0, 60, 'https://x.test/a.jpg', ['30', '31']] } }]);
  const kept = { ...best, top: { 98: 20000, 99: 19999 } }; assert.equal(await bestSellers(kept, { ...tools, now: now + 6 * 86400e3, ask: null }), kept);
  assert.deepEqual(Object.keys((await bestSellers(kept, { ...tools, now: now + 8 * 86400e3 })).top).slice(29), ['30', '98']); // a well-known game stays when others sell more
  await assert.rejects(bestSellers({}, { ...tools, ask: async () => [] }), /best sellers/);
  const epic = deal({ source: 'cheapshark', store: 'Epic Games Store', game: '30', title: 'Battlefield 6', price: 17.49, oldPrice: 69.99, reviews: 9 }), us = { 1: ['USD', 1749, 6999] };
  assert.deepEqual(numbersOf([epic], [], {}, best.games), ['30', '31']);
  const shops = { 30: shop('Battlefield 6', { 25: [17.49, 69.99] }, null), 31: shop('Battlefield 6 Game of the Year Edition', { 25: [49.99, 99.99] }, null) };
  const [g, ...none] = gamesOf([epic], shops, us, {}, best.games); assert.equal(none.length, 0);
  assert.deepEqual([g.title, g.offers.map((o) => [o.store, o.price, o.appId])], ['Battlefield 6', [['Steam', 17.49, 1], ['Epic Games Store', 17.49, undefined]]]);
  assert.deepEqual(gamesOf([], {}, { 1: ['USD', 199, 1999] }, {}, best.games).map((x) => [x.title, x.offers[0].discount]), [['Battlefield 6', 90]]); // a deal CheapShark missed
  const known = { 1: [1749, 6999, '', 'Battlefield™ 6', 160687, 65, 'https://x.test/a.jpg'] }, answer = async (p) => p.startsWith('games?ids=') ? { 30: shops[30] } : p.startsWith('games?') ? [{ gameID: '30', external: 'Battlefield 6', thumb: '' }] : [];
  const seen = await findGames(wordsOf('battlefield 6'), { known, fetch: answer }); assert.deepEqual(seen.map((x) => [x.title, x.reviews, x.page, x.offers.map((o) => o.store)]), [['Battlefield 6', 160687, undefined, ['Steam', 'Epic Games Store']]]);
  assert.deepEqual((await findGames(wordsOf('battlefield'), { known, fetch: async () => [] })).map((x) => x.offers[0].store), ['Steam']); assert.deepEqual(await findGames(wordsOf('hades'), { known, fetch: async () => [] }), []);
});
test('editions: Steam sells some that CheapShark leaves out', () => {
  const sold = { 'game deluxe': [['sub/6', 900, 3000], ['sub/5', 1500, 6000]], game: [[8, 1000, 4000]] }, at = (title, offers, app) => offersOf(shop(title, offers), app, soldAs(sold, title));
  const [best, steam, ...rest] = at('Game: Digital Deluxe Edition (PC)', { 3: [12, 60], 15: [20, 60] }, [1000, 4000]); assert.equal(rest.length, 1); // the usual price tells which one it is
  assert.deepEqual([best.store, steam], ['Green Man Gaming', { store: 'Steam', price: 15, oldPrice: 60, discount: 75, url: 'https://store.steampowered.com/sub/5/', appId: 'sub/5' }]);
  assert.deepEqual(at('Game', { 1: [2, 4], 3: [9, 40] }).map((o) => o.appId), [undefined, 8]); // CheapShark took another product for the game
  assert.deepEqual([['Game', 1000], ['Game', 900], ['Game Gold', 1000]].map(([title, price]) => offersOf(shop(title, { 1: [10, 40], 3: [12, 40] }, 77), [1000, 4000], [['sub/9', price, 4000]])[0].appId), [77, 'sub/9', 'sub/9']); // at the same price, the page of the game
  assert.deepEqual(show(at('Game (2005)', { 23: [4.06, 19.99], 1: [4.99, 19.99], 15: [19.19, 19.99], 3: [39.99, 40] })), ['GameBillet 4.06/19.99 79%', 'Steam 4.99/19.99 75%', 'Fanatical 19.19/19.99 4%']); // an older game of the same name, and one store that mistakes it for the new one
  assert.equal(at('Game Deluxe', { 3: [30, 100] }).length, 1); assert.deepEqual(soldAs({}, 'Constructor'), []);
  const g = (title, ...offers) => ({ ids: [title], title, reviews: 0, rating: null, genres: [], checked: true, image: null, offers: offers.map(([store, appId]) => ({ store, price: 5, oldPrice: 40, discount: 87, url: 'https://x.test', appId })) });
  const cards = (id) => merge([g('NieR: Automata', ['Steam', 1]), g('NieR:Automata Game of the YoRHa Edition', ['Steam', id], ['GOG'])]).length;
  assert.deepEqual([cards(1), cards('sub/5')], [1, 2]); // the game under another name is one card, an edition that Steam sells beside it is not
});
test('editions: a page is read once a week, and found by name when CheapShark has no number', async () => {
  const pages = { 1: { sold: [[11, 'Game'], [12, 'Game: Deluxe Edition']], dlc: [[13, 'Game - Season Pass']] }, 4: { sold: [[41, 'Ghosts'], [42, 'Ghosts: Ultimate Edition']], dlc: [] } }, errors = [], day = 86400e3; let asked = [];
  const read = (apps, titles, saved, more) => { asked = []; return readPages(apps, titles, saved, (e) => errors.push(e.message), { now, page: async (app) => { asked.push(Number(app)); if (!pages[app]) throw new Error('down'); return pages[app]; },
    search: async (words) => { asked.push(words); return words === 'ghosts' ? [{ id: 3, name: 'Ghosts 2' }, { id: 4, name: 'Ghosts™' }] : []; }, ...more }); };
  const titles = ['Ghosts - Ultimate Edition', 'Nowhere Deluxe', 'Game Deluxe', 'Game: Season Pass (DLC)'], first = await read([9, 1], titles);
  assert.deepEqual([asked, errors, first.missing, first.asked], [[9, 1, 'ghosts', 4, 'nowhere'], ['down'], { 'nowhere deluxe': now }, 4]); // "Game Deluxe" is on a page already read
  assert.deepEqual(first.pages, { 1: { at: now, ...pages[1] }, 4: { at: now, ...pages[4] } });
  await read([1], titles, first, { now: now + 6 * day }); assert.deepEqual(asked, []);
  await read([1], titles, first, { now: now + 8 * day }); assert.deepEqual(asked, [1, 4, 'nowhere']);
  await read([1], titles, { ...first, pages: { ...first.pages, 1: { at: now, sold: [] } } }); assert.deepEqual(asked, [1]); // read before the DLC were kept
  const later = await read([1], [], first, { now: now + 8 * day }); assert.deepEqual([Object.keys(later.pages), later.missing], [['1'], {}]);
  await read(Array.from({ length: 30 }, (_, i) => i + 10), [], {}, { limit: 24 }); assert.equal(asked.length, 6); // Steam does not answer: no need to insist
});
test('editions: the price of what a page sells, by name', async () => {
  const pages = { 1: { sold: [[11, 'Game of the YoRHa'], [12, 'Game: Deluxe Edition'], [14, 'Game: Free Trial']], dlc: [[2, 'Game - Season Pass'], [3, 'Game - Free Hat']] }, 5: { sold: [[12, 'Game: Deluxe Edition'], [15, 'Other']] } };
  const us = { 1: ['USD', 1000, 4000], 2: ['USD', 500, 1000] }, prices = { 11: [1000, 4000], 12: [1500, 6000], 15: [700, 700] }, errors = [];
  assert.deepEqual(await priceList(pages, us, null, async (ids, country) => { assert.deepEqual([ids, country], [[11, 12, 14, 15], 'US']); return prices; }),
    { 'game of yorha': [[1, 1000, 4000]], 'game deluxe': [['sub/12', 1500, 6000]], 'game season pass': [[2, 500, 1000]], other: [['sub/15', 700, 700]] }); // the game keeps its own number
  assert.deepEqual([await priceList(pages, us, (e) => errors.push(e.message), async () => { throw new Error('429'); }), errors], [{ 'game season pass': [[2, 500, 1000]] }, ['429']]);
});
test('editions: what Steam answers, in the US and in each region', async () => {
  const option = (packageid, option_text) => ({ packageid, option_text }), page = { 7: { success: true, data: { package_groups: [{ name: 'default', subs: [option(1, 'A &amp; B - Don&#39;t - <span class="discount_original_price">$59.99</span> $5.99'), option(2, 'A - Free'), option(4, 'A - Commercial License - $9.99')] }, { name: 'subscriptions', subs: [option(3, 'EA Play - $5.99')] }] } } };
  const dlc = { name: 'A Plague Tale', dlc: [{ id: 21, name: 'Plague Tale Coats ', price_overview: { final: 99 } }, { id: 22, name: 'Season Pass', price_overview: { final: 999 } }, { id: 23, name: 'Plague Tale: Free Hat' }, { id: 24, name: 'A Plague Tale Standard Edition', price_overview: { final: 4999 } }] }, steam = (page, more) => async (url) => url.includes('dlcforapp') ? more : page;
  assert.deepEqual(await onPage(7, steam(page, dlc)), { sold: [[1, "A & B - Don't"], [2, 'A']], dlc: [[21, 'Plague Tale Coats'], [22, 'A Plague Tale - Season Pass']] }); // "Season Pass" alone could be anyone's
  assert.deepEqual(await onPage(8, steam({ 8: { success: false } }, { status: 2 })), { sold: [], dlc: [] }); await assert.rejects(onPage(9, steam(null, dlc))); await assert.rejects(onPage(7, steam(page, null)));
  const sizes = [], sold = await pricesOf(Array.from({ length: 250 }, (_, i) => i), 'FR', async (url) => { sizes.push(url.match(/packageids=([^&]*)/)[1].split(',').length); if (sizes.length === 1) throw new Error('HTTP 500 from steam'); return sizes.length > 2 ? [] : [{ packageid: 1, final_price_cents: 599, orig_price_cents: 5999 }, { packageid: 2, final_price_cents: 700, orig_price_cents: null }, { packageid: 3, final_price_cents: 0 }]; });
  assert.deepEqual([sizes, sold], [[150, 75, 75, 75, 25], { 1: [599, 5999], 2: [700, 700] }]); // too heavy: cut in two
  const regions = { eur: { p: { 7: [1, 2] } }, jpy: { p: {} } }, errors = [];
  await editionsAbroad(['sub/12', 'sub/42'], regions, (e) => errors.push(e.message), async (ids, country) => { assert.deepEqual(ids, ['12', '42']); return country === 'JP' ? {} : { 12: [500, 1000] }; });
  assert.deepEqual([regions.eur.p, regions.jpy.p, errors.length], [{ 7: [1, 2], 'sub/12': [500, 1000], 'sub/42': 0 }, {}, 1]); // 0: not sold there
});
test('update: every deal gets the price of every store, false deals go', async () => {
  const row = (o) => deal({ source: 'cheapshark', store: 'Steam', game: '1', appId: 7, title: 'Good', price: 15, oldPrice: 60, ...o });
  const raw = [row(), row({ id: 2, game: '2', appId: 8, title: 'Fish', store: 'Epic Games Store', price: 9.99, oldPrice: 99.99 }), row({ id: 3, source: 'steam', game: undefined, appId: 9, title: 'Portal™ 2', price: 1, oldPrice: 10, endsAt: '2026-12-30T00:00:00Z' }), deal({ id: 4, title: 'Gift', price: 0 })];
  const all = { 1: shop('Good', { 1: [15, 60], 23: [13, 60] }), 2: shop('Fish', { 1: [7.99, 7.99], 25: [9.99, 99.99] }, '8'), 3: shop('Portal 2', { 1: [1, 10], 7: [2, 10] }, '9') };
  await addNumbers(raw, async () => [{ gameID: '3', steamAppID: '9', title: 'Portal 2', steamRatingPercent: '98' }, { gameID: '5', steamAppID: '9', title: 'Portal 2 Soundtrack' }]);
  assert.deepEqual(numbersOf(raw, [{ cheapshark: 1 }, { cheapshark: 6 }], { 1: { also: ['7'] } }), ['1', '7', '2', '3', '6']);
  const games = gamesOf(raw, all, { 7: ['USD', 1500, 6000], 9: ['USD', 100, 1000] });
  assert.deepEqual(games.map((g) => [g.title, g.offers.map((o) => o.store), g.checked]).sort(), [['Gift', ['X'], false], ['Good', ['GameBillet', 'Steam'], true], ['Portal™ 2', ['Steam', 'GOG'], true]]);
  const portal = games.find((g) => g.title.startsWith('Portal')); assert.equal(portal.offers[0].endsAt, '2026-12-30T00:00:00.000Z'); assert.equal(portal.rating, 98);
  const alone = gamesOf([row()], {}, {}); assert.deepEqual([alone[0].checked, alone[0].offers.length, alone[0].offers[0].appId], [false, 1, undefined]); // no answer: the site keeps the deals, without saying that other stores do not have them
  const errors = [], some = await everyStore(Array.from({ length: 60 }, (_, i) => String(i)), (e) => errors.push(e.message), async (url) => { if (url.includes('=25,')) throw new Error('429'); return { 0: 'read' }; }); assert.deepEqual([some, errors], [{ 0: 'read' }, ['429']]);
});
test('update: a game that stores write in two ways gets all of them', async () => {
  const shops = { 1: shop('Dying Light', { 1: [2.49, 24.99] }), 2: shop('Dying Light: Essentials Edition', { 23: [2.1, 24.99], 7: [2.49, 24.99] }, null), 3: shop('Dying Light: Anniversary Edition', { 1: [9.99, 49.99] }, null) }, cache = { 9: { also: [], at: now - 1 }, 8: { also: [], at: 0 } }, asked = [];
  const find = async (q) => { asked.push(q); if (q === 'hades') throw new Error('429'); return [['1', 'Dying Light'], ['2', 'Dying Light: Essentials Edition'], ['3', 'Dying Light: Anniversary Edition'], ['4', 'Dying Light 2']].map(([gameID, external]) => ({ gameID, external })); }, errors = [];
  assert.equal(await addNames([{ id: 1, title: 'Dying Light' }, { id: '9', title: 'Known' }, { id: '5', title: 'Hades' }], cache, (e) => errors.push(e.message), { now, find, pause: 0, stores: async (ids) => { asked.push(ids.join()); return shops; } }), 1);
  assert.deepEqual([asked, errors, cache], [['dying light', 'hades', '1,2,3'], ['429'], { 1: { also: ['2'], at: now }, 9: { also: [], at: now - 1 } }]);
  const [g, ...none] = gamesOf([deal({ source: 'cheapshark', store: 'Steam', game: '1', appId: 7, title: 'Dying Light', price: 2.49, oldPrice: 24.99, reviews: 9 })], shops, {}, cache);
  assert.equal(none.length, 0); assert.deepEqual([g.title, g.offers.map((o) => o.store)], ['Dying Light', ['GameBillet', 'Steam', 'GOG']]);
  assert.deepEqual(['Sniper Elite III', 'Dying Light: Essentials Edition', 'RESIDENT EVIL 2 / BIOHAZARD RE:2 Deluxe Edition', 'The Final Station', 'Rise of the Tomb Raider: 20 Year Celebration', 'Five Nights at Freddys'].map((x) => questions(x).join('|')), ['sniper elite iii|sniper elite 3', 'dying light', 'resident evil 2|resident evil ii', 'the final station', 'rise of the tomb raider', 'five nights at freddys']);
  assert.deepEqual(sorted([{ title: 'Constructor Plus', reviews: 5 }, { title: 'Constructor', reviews: 1 }], ['constructor']).map((g) => g.title), ['Constructor', 'Constructor Plus']);
});
test('update: a large picture is asked for once', async () => {
  const small = `https://a.test/${'a'.repeat(40)}/capsule_231x87.jpg`, game = (id) => ({ ids: [id], app: Number(id), image: small }), games = [game('1'), game('2')], asked = [];
  await addPictures(games, [{ ids: ['1'], image: 'https://a.test/big.jpg' }], { ask: async (id) => { asked.push(id); return { image: 'https://a.test/new.jpg' }; } });
  assert.deepEqual([asked, games.map((g) => g.image)], [[2], ['https://a.test/big.jpg', 'https://a.test/new.jpg']]);
});
test('language follows the region, then the device', () => {
  assert.equal(detect('Africa/Casablanca', ['en-US']), 'ar');
  assert.equal(detect('Africa/Casablanca', ['en-US', 'fr-FR']), 'fr');
  assert.equal(detect('Europe/Paris', ['en-GB']), 'fr');
  assert.equal(detect('America/Argentina/Cordoba', []), 'es');
  assert.equal(detect('Europe/Berlin', ['en-US']), 'de');
  assert.equal(detect('Europe/Zurich', ['fr-CH']), 'fr'); assert.equal(detect('Europe/Istanbul', ['tr-TR']), 'tr'); assert.equal(detect('Asia/Jakarta', []), 'id');
  assert.deepEqual(['America/Manaus', 'Europe/Lisbon', 'America/New_York'].map((z) => detect(z, ['pt-BR'])), ['pt', 'pt', 'pt']);
  assert.equal(detect('Europe/Warsaw', ['pl', 'constructor']), 'en');
  assert.equal(detect('Asia/Tokyo', ['ja']), 'en');
});
test('every language has every text', () => {
  const shape = (o) => Object.entries(o).map(([k, v]) => `${k}:${typeof v}`).sort();
  for (const code of Object.keys(NAMES)) assert.deepEqual(shape(TEXT[code]), shape(TEXT.fr), code);
  for (const code of Object.keys(NAMES)) assert.deepEqual(Object.keys(TEXT[code].genres).sort(), Object.values(GENRES).sort(), code);
});
test('edition names are removed before looking a game up', () => {
  assert.equal(baseTitle('Hogwarts Legacy: Digital Deluxe Edition'), 'Hogwarts Legacy');
  assert.equal(baseTitle('Marvels Midnight Suns Legendary Edition'), 'Marvels Midnight Suns');
  assert.equal(baseTitle("Ni no Kuni II: Revenant Kingdom - The Prince's Edition"), 'Ni no Kuni II: Revenant Kingdom');
  assert.equal(baseTitle('Portal 2'), 'Portal 2');
});
test('a search result must really be the same game', () => {
  const app = (id, name) => ({ type: 'app', id, name });
  assert.equal(pick('Portal', [app(620, 'Portal 2'), app(400, 'Portal')]), 400);
  assert.equal(pick('Back 4 Blood Ultimate', [app(1, 'Back 4 Blood')]), 1);
  assert.equal(pick('Dying Light', [app(2, 'Dying Embers')]), null);
  assert.equal(pick('Need for Speed Heat Deluxe Edition', [app(3, 'Need for Speed™ Heat')]), 3);
  assert.equal(pick('Assassins Creed Valhalla Complete Edition', [app(4, 'Assassin\'s Creed® Valhalla')]), 4);
});
test('genres are asked once per game', async () => {
  const cache = {}; let calls = 0; const find = async (title, id) => { calls++; return id === 7 ? ['rpg'] : []; }, games = () => [{ title: 'A', app: 7, offers: [{ price: 5 }] }, { title: 'Free', offers: [{ price: 0 }] }];
  const first = games(); await addGenres(first, cache, { now, find });
  assert.deepEqual(first.map((d) => d.genres), [['rpg'], []]);
  await addGenres(games(), cache, { now, find }); assert.equal(calls, 1);
  const odd = [game(9, { title: 'Constructor' })]; await addGenres(odd, cache, { now, find: async () => ['strategy'] }); assert.deepEqual(odd[0].genres, ['strategy']); // a word JavaScript knows
});
test('the page works under its content security policy', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; script-src 'self';/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|<style|\sstyle=|\son[a-z]+=/i); // inline code would be blocked
});
test('ads: three at most, safe links only, never at the end of a short list', () => {
  const ad = (o) => ({ image: 'ads/a.webp', url: 'https://x.test', text: 'A', ...o });
  assert.equal(validAds([ad(), ad(), ad(), ad()]).length, 3);
  assert.equal(validAds([ad({ url: 'javascript:alert(1)' }), ad({ image: '../secret' }), ad({ text: '' }), null]).length, 0);
  assert.equal(validAds('nope').length, 0);
  const cards = (n) => Array.from({ length: n }, (_, i) => i), ads = ['a', 'b', 'c'];
  assert.deepEqual(withAds(cards(6), ads), cards(6));
  assert.deepEqual(withAds(cards(7), ads), [0, 1, 2, 3, 4, 5, 'a', 6]);
  assert.equal(withAds(cards(72), ads).filter((x) => typeof x === 'string').length, 3);
});
const game = (i, o, ...prices) => ({ ids: [String(i)], title: `Game ${i}`, image: null, rating: 90 + i, reviews: 900, genres: ['rpg'], checked: false, offers: (prices.length ? prices : [3]).map((price, n) => ({ store: Object.values(STORES)[n], price, oldPrice: 100, discount: 100 - price, url: 'https://x.test/a' })), ...o });
test('topic pages: escaped text, unique titles, thin pages kept out of search', () => {
  const games = [game(1, { title: '<img src=x onerror=alert(1)> "A" & B' }), game(2), game(3), game(4, { checked: true }), game(5, { genres: ['racing'], title: 'Fast' }, 30)];
  const files = renderPages({ generatedAt: new Date(now).toISOString(), games }, '<meta>', now);
  assert.equal(files.size, (TOPICS.length + 1) * Object.keys(NAMES).length + 3); assert.match(files.get('404.html'), /noindex[\s\S]*<a class="reset" href="\/">/);
  const html = [...files].filter(([p]) => p.endsWith('.html')).map(([, h]) => h);
  assert.ok(html.every((h) => !h.includes('<img src=x') && !/undefined|NaN|\[object/.test(h)));
  assert.match(files.get('en/index.html'), /Game 4<\/h2>.*?<span class="note only">No price found in the 12 other stores/); assert.equal(files.get('en/index.html').match(/note only/g).length, 1); // said only when every store was asked
  const titles = html.map((h) => h.match(/<title>(.*?)<\/title>/)[1]); assert.equal(new Set(titles).size, titles.length);
  assert.doesNotMatch(files.get('fr/jeux-rpg/index.html'), /noindex/); assert.match(files.get('fr/jeux-course/index.html'), /noindex/);
  const map = files.get('sitemap.xml'); assert.ok(map.includes('/fr/jeux-rpg/</loc>')); assert.ok(!map.includes('/fr/jeux-course/</loc>'));
});
test('countries: every time zone leads to one price region', () => {
  assert.equal(new Set(COUNTRIES).size, COUNTRIES.length); assert.ok(COUNTRIES.length > 200);
  assert.deepEqual(['Asia/Tokyo', 'Asia/Calcutta', 'Europe/Kiev', 'America/Buenos_Aires', 'Africa/Casablanca', 'America/New_York', 'Mars/Base'].map((z) => regionOf(countryOf(z))),
    ['jpy', 'inr', 'uah', 'latam', 'mena', 'us', 'us']);
});
test('regions: a refused one keeps recent prices, a game not sold there is known', async () => {
  const answer = (o) => Object.fromEntries(Object.entries(o).map(([id, p]) => [id, p ? { success: true, data: { price_overview: { currency: p[0], final: p[1], initial: p[2] } } } : { success: false }]));
  const byCountry = { MA: { 1: ['USD', 206, 829], 2: ['USD', 300, 300] }, FR: { 1: ['EUR', 1999, 2499], 2: null } }, us = { 1: ['USD', 624, 2499], 2: ['USD', 500, 1000] };
  const fetch = async (ids, c) => { if (c === 'JP') throw new Error('429'); return answer(byCountry[c] ?? {}); };
  const previous = { jpy: { at: now - 1000, c: 'JPY', p: { 1: [70000, 280000], 2: [90000, 90000] } }, uah: { at: now - 25 * 3600e3, c: 'UAH', p: { 1: [100, 400] } } };
  const r = await addRegions(us, previous, { now, fetch });
  assert.deepEqual(r.regions.mena.p, { 1: [206, 829], 2: [300, 300] }); assert.deepEqual(r.regions.eur.p, { 1: [1999, 2499], 2: 0 });
  assert.deepEqual(r.regions.jpy.p, { 1: [70000, 280000] }); assert.equal(r.regions.uah, undefined); // an old price is only kept while the discount is the same
  const last = { eur: { at: now - 1000, c: 'EUR', p: { 1: [1999, 2499], 2: 0, 'sub/5': [400, 800] } } }, asked = [], turn = await addRegions({ ...us, 'sub/5': ['USD', 500, 1000] }, last, { now, due: ['mena'], fetch: async (ids, c) => { asked.push([c, ...ids]); return fetch(ids, c); } });
  assert.deepEqual([asked, turn.failed, Object.keys(turn.fresh), turn.regions.eur], [[['MA', '1', '2']], [], ['us', 'mena'], { ...last.eur, p: { 2: 0, 'sub/5': [400, 800] } }]); // a third of the countries at a time
  assert.ok(r.failed.includes('jpy')); assert.ok(!('us' in r.regions)); assert.deepEqual(Object.keys(r.fresh).sort(), ['eur', 'mena', 'us']);
});
test('regions: a list too heavy for Steam is cut, a refusal is not repeated', async () => {
  const sizes = [], one = async (ids) => { sizes.push(ids.length); if (ids.length > 100) throw new Error('HTTP 500 from steam'); return Object.fromEntries(ids.map((id) => [id, 1])); };
  assert.equal(Object.keys(await askSteam(Array.from({ length: 190 }, (_, i) => i), 'US', one)).length, 190); assert.deepEqual(sizes, [180, 90, 90, 10]);
  await assert.rejects(askSteam([1, 2], 'US', async () => { throw new Error('HTTP 429 from steam'); }));
  let open = 0, most = 0; const asked = [], many = async (ids) => { most = Math.max(most, ++open); await null; open--; asked.push(...ids); if (ids.includes(1000)) throw new Error('HTTP 429 from steam'); return Object.fromEntries(ids.map((id) => [id, 1])); }, numbers = Array.from({ length: 1000 }, (_, i) => i);
  assert.equal(Object.keys(await askMany(numbers, 'US', many)).length, 1000); assert.equal(most, 4); assert.deepEqual(asked.sort((a, b) => a - b), numbers);
  asked.length = 0; await assert.rejects(askMany([1000, ...Array(3000).keys()], 'US', many), /429/); await new Promise((r) => setTimeout(r)); assert.ok(asked.length < 1000); // nobody goes on
});
test('local prices: confirmed Steam price, other stores converted at the day rate', () => {
  const at = (country, p, rates = { MAD: 10, EUR: 0.9, JPY: 160 }) => ({ ...placeOf(country), rates, steam: p === null ? null : { c: placeOf(country).pay, p: { 1: p } } });
  const offer = (store, price, o) => ({ store, price, oldPrice: 24.99, discount: 75, url: 'https://x.test', ...o });
  const best = (country, p, price, rates) => localize([{ title: 'A', checked: true, offers: [offer('Steam', 6.24, { appId: 1 }), offer('Fanatical', price)] }], at(country, p, rates), now)[0];
  assert.equal(best('US', null, 5).store, 'Fanatical');
  const ma = best('MA', [206, 829], 5); assert.deepEqual([ma.store, ma.price, ma.currency, ma.discount], ['Steam', 2.06, 'USD', 75]);
  assert.equal(ma.offers[1].price, 5); assert.ok(ma.offers[1].abroad && !ma.offers[1].approx); assert.equal(reasons(TEXT.en, ma).badge, TEXT.en.cheapest);
  const near = best('FR', [612, 2450], 6); assert.deepEqual([near.offers.length, near.store, near.price], [2, 'Steam', 6.12]); // 5.40 before tax is no proof of a better price
  assert.deepEqual([reasons(TEXT.en, near).badge, reasons(TEXT.en, near).note], [TEXT.en.sure, TEXT.en.why]); // and the page says so, as 5.40 looks lower
  const far = best('FR', [612, 2450], 3); assert.deepEqual([far.store, far.currency, far.approx], ['Fanatical', 'EUR', true]); assert.ok(Math.abs(far.price - 2.7) < 1e-9); assert.equal(reasons(TEXT.en, far).badge, TEXT.en.cheapest);
  const none = best('FR', [612, 2450], 5, {}); assert.deepEqual([none.store, none.price, none.currency], ['Fanatical', 5, 'USD']); // no rate: back to dollars
  const edition = localize([{ title: 'A', offers: [offer('Steam', 6.24, { appId: 'sub/5' })] }], { ...at('MA', [1, 2]), steam: { c: 'USD', p: { 'sub/5': [206, 829] } } }, now)[0]; assert.deepEqual([edition.price, edition.local], [2.06, true]);
  const absent = best('RU', 0, 5); assert.deepEqual(absent.offers.map((o) => o.store), ['Fanatical']); assert.match(reasons(TEXT.en, absent).only, /12/); // Steam does not sell it there
  assert.deepEqual(localize([{ title: 'A', offers: [offer('Steam', 1, { endsAt: '2026-12-24T11:00:00Z' })] }], placeOf('US'), now), []); // the sale is over
  const [gog] = seenFrom('Fanatical', near); assert.deepEqual([gog.store, gog.local, gog.offers.length], ['Fanatical', undefined, 2]);
  assert.match(formatMoney('en', 700, 'JPY'), /^¥700$/); assert.match(formatMoney('en', 13.99, 'CAD'), /^CA\$13\.99$/); assert.equal(formatMoney('en', 5, 'USD', 0), '$5');
});
test('exchange rates: once a day, wild moves left out, last good rates kept for a week', async () => {
  const usd = Object.fromEntries(Object.keys(CURRENCIES).map((c) => [c.toLowerCase(), c === 'USD' ? 1 : 2])), latest = async () => ({ version: 'b', dist: {} });
  const load = async () => ({ date: '2026-12-24', usd: { ...usd, mad: 10.3061234, eur: 'x' } }), at = Date.parse('2026-12-24T12:00Z');
  const first = await updateRates({}, { now: at, latest, load }); assert.equal(first.usd.MAD, 10.3061); assert.ok(!('EUR' in first.usd)); assert.equal(first.date, '2026-12-24');
  assert.equal(await updateRates(first, { now: at, latest, load: () => assert.fail('downloaded twice') }), first);
  assert.ok(!('MAD' in (await updateRates({ version: 'a', usd: { MAD: 1 } }, { now: at, latest, load })).usd));
  const down = { latest: async () => { throw new Error('down'); } };
  assert.equal((await updateRates(first, { now: at + 6 * 864e5, ...down })).usd.MAD, 10.3061); assert.equal((await updateRates(first, { now: at + 8 * 864e5, ...down })).usd, undefined);
  const tar = Buffer.alloc(2048); tar.write('a.txt', 0); tar.write('00000000003', 124); tar.write('abc', 512); tar.write('b.txt', 1024); tar.write('00000000002', 1148); tar.write('hi', 1536);
  assert.equal(fileInTar(tar, 'b.txt'), 'hi'); assert.throws(() => fileInTar(tar, 'c.txt'));
});
test('languages: every text exists in each one, topic addresses are unique', () => {
  const shape = (o) => Object.entries(o).map(([k, v]) => `${k}:${typeof v === 'object' ? shape(v) : typeof v}`).sort().join();
  for (const l of Object.keys(NAMES)) {
    assert.equal(shape(TEXT[l]), shape(TEXT.fr), l);
    const slugs = TOPICS.map((x) => x.slug[l]); assert.equal(new Set(slugs).size, TOPICS.length, l);
    assert.ok(slugs.every((s) => /^[a-z0-9-]+$/.test(s)), l); assert.ok(TOPICS.every((x) => x.name[l]), l);
  }
});
test('the rate line gives the day of the rate, not the day in the visitor time zone', () => {
  const line = rateLine('es', TEXT.es, { pay: 'COP', own: 'COP', rates: { COP: 3427.1 }, date: '2026-12-24' });
  assert.match(line, /24 de diciembre/); assert.equal(rateLine('en', TEXT.en, { pay: 'USD', own: 'USD', rates: {} }), '');
});
test('dates: the first day of a month has its own form', () => {
  const day = (lang, d = '2027-01-01T00:00:00Z') => formatDate(lang, d, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  assert.deepEqual(['fr', 'pt', 'es', 'de'].map((l) => day(l)), ['1er janvier', '1º de janeiro', '1 de enero', '1. Januar']); assert.equal(day('fr', '2027-01-11T00:00:00Z'), '11 janvier');
});
test('shared links: every page has a picture and a title for the preview', () => {
  const pages = renderPages({ generatedAt: new Date(now).toISOString(), games: [game(1)] }, '<meta>', now);
  const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const [path, html] of [['home', home], ...pages].filter(([p]) => !/\.(xml|txt)$/.test(p))) {
    assert.match(html, /og:image" content="https:\/\//, path); assert.match(html, /og:title" content="[^"]+"/, path); assert.match(html, /summary_large_image/, path);
  }
});
test('visits: only the page, the source and the screen width are sent', () => {
  const at = (url, more) => { const u = new URL(visitUrl('me', { url, ...more })); return [u.origin + u.pathname, Object.fromEntries(u.searchParams)]; };
  assert.deepEqual(at('https://mydealshot.net/?ref=discord&lang=en&q=secret#x', { title: 'T & T', width: 390 }), ['https://me.goatcounter.com/count', { p: '/', t: 'T & T', q: '?ref=discord', s: '390' }]);
  assert.deepEqual(at('https://mydealshot.net/en/rpg-games/', { referrer: 'https://www.google.com/search?q=private' })[1], { p: '/en/rpg-games/', r: 'https://www.google.com/search' });
  for (const referrer of ['', 'https://mydealshot.net/en/', 'not an address']) assert.deepEqual(at('https://mydealshot.net/', { referrer })[1], { p: '/' });
  assert.equal(withoutSource('https://mydealshot.net/?ref=discord&lang=en&utm_source=a'), 'https://mydealshot.net/?lang=en');
});
const shopGame = (o = {}) => ({ ...shop('A', { 1: [10, 40], 7: [9, 40], 15: [5, 10] }), cheapestPriceEver: { price: '4.99', date: Date.parse('2020-06-08') / 1000 }, ...o });
test('game pages: another edition or an older game of the same name never sets the price', () => {
  const us = { 7: ['USD', 1000, 4000] }, r = readShop({ 5: shopGame() }, ['5'], us, '2023-03-24');
  assert.deepEqual(r.offers.map((o) => [o.store, o.price]), [['GOG', 9]]); assert.equal(r.low, null);
  assert.deepEqual(readShop({ 5: shopGame() }, ['5'], us).low, { price: 4.99, date: '2020-06-08' });
});
test('game pages: last good prices survive an outage for two days, then disappear', async () => {
  const list = [{ id: 1, cheapshark: 50, slug: 'a', title: 'A' }], steam = { us: { 1: ['USD', 900, 4000] }, uah: { 1: ['UAH', 10000, 40000] } }, hours = (n) => now + n * 3600e3;
  const shops = { 50: shopGame({ cheapestPriceEver: { price: '9.50', date: 1700000000 } }) }, down = async () => { throw new Error('down'); };
  const fetchAbout = async () => ({ image: 'https://x.test/a.jpg', reviews: 5, genres: ['rpg'] });
  const one = (await updateGames(list, {}, steam, { now, shops, fetchAbout })).games;
  assert.deepEqual(one[1].low, { price: 9, date: new Date(now).toISOString().slice(0, 10) }); assert.equal(one[1].history.length, 1); assert.deepEqual(one[1].genres, ['rpg']);
  const two = await updateGames(list, one, {}, { now: hours(1), fetchAbout: down });
  assert.equal(two.errors.length, 1); assert.deepEqual(two.games[1].steam.us.slice(0, 3), ['USD', 900, 4000]); assert.equal(two.games[1].offers.length, 1); assert.equal(two.games[1].history.length, 1);
  const late = (await updateGames(list, two.games, {}, { now: hours(50), fetchAbout })).games;
  assert.deepEqual([late[1].steam, late[1].offers], [{}, []]);
  const back = (await updateGames(list, two.games, steam, { now: hours(2), shops, fetchAbout })).games;
  assert.equal(back[1].steam.us.length, 3); assert.equal(back[1].missing, undefined); assert.equal(back[1].low.date, one[1].low.date);
});
test('game pages: addresses, countries sorted by value, valid page, link from the deals', () => {
  const list = [{ id: 1, slug: 'a-b', title: 'A & B' }, { id: 2, slug: 'c', title: 'C' }];
  const prices = { 1: { image: 'https://x.test/a.jpg', genres: ['rpg'], low: { price: 5, date: '2024-01-02' }, offers: [{ store: 'GOG', price: 8, oldPrice: 40, url: 'https://x.test/</script>' }], steam: { us: ['USD', 1000, 4000], eur: ['EUR', 1200, 4000], uah: ['UAH', 20000, 80000], jpy: ['JPY', 100, 200] } }, 2: { genres: ['rpg'], offers: [], steam: {} } };
  assert.deepEqual(world(prices[1], 'en', { EUR: 0.9, UAH: 40 }).map((r) => [r.region, r.name]), [['uah', 'Ukraine'], ['us', 'United States'], ['eur', 'Eurozone'], ['jpy', 'Japan']]); // no rate for the yen: last
  const games = [game(1, { title: 'a & b™' }), game(2, { title: 'Other' }), game(3, { title: 'A&B GOTY', offers: [{ store: 'Steam', price: 3, oldPrice: 9, discount: 66, url: 'https://x.test', appId: 1 }] })]; linkGames(games, list); assert.deepEqual(games.map((d) => d.page), ['a-b', undefined, 'a-b']);
  const files = renderPages({ generatedAt: new Date(now).toISOString(), games }, '<meta>', now, { list, prices, rates: { EUR: 0.9, UAH: 40 } });
  for (const lang of Object.keys(NAMES)) {
    const path = pathOf(gameTopic('a-b'), lang), html = files.get(`${path.slice(1)}index.html`);
    assert.match(path, /^\/[a-z]{2}\/[a-z]+\/a-b\/$/); assert.match(html, /<link rel="canonical" href="https:\/\/mydealshot\.net\//); assert.doesNotMatch(html, /undefined|NaN|noindex/);
    assert.equal(html.match(/<script(?![^>]*\bsrc=)/g).length, 1); // the description for search engines, which is not code
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]); assert.deepEqual([data.name, data.offers.lowPrice, data.offers.highPrice], ['A & B', 8, 10]);
    assert.match(files.get(`${pathOf(gameTopic('c'), lang).slice(1)}index.html`), /noindex/);
    assert.ok(files.get(`${pathOf(null, lang).slice(1)}index.html`).includes(`href="${path}"`));
  }
  assert.ok(files.get('sitemap.xml').includes('/en/game/a-b/')); assert.ok(!files.get('sitemap.xml').includes('/en/game/c/'));
});
test('page dates: a new one when games or prices change, at most once a day', () => {
  const at = (h) => toSecond(new Date(now + h * 3600e3).toISOString()), dates = (o) => Object.values(o).map((x) => x[1]);
  const one = datesOf({ a: [5], b: [5] }, {}, at(0)), two = datesOf({ a: [5], b: [6], c: [7] }, one, at(5)), three = datesOf({ a: [5], b: [6] }, two, at(25));
  assert.deepEqual([dates(one), dates(two), dates(three)], [[at(0), at(0)], [at(0), at(0), at(5)], [at(0), at(25)]]); // b waits for the next day, c is gone
  const list = [{ id: 1, slug: 'a-b', title: 'A' }], prices = (steam, price = 8) => ({ list, prices: { 1: { genres: [], offers: [{ store: 'GOG', price, oldPrice: 40, url: 'https://x.test' }], steam } } }), us = ['USD', 900, 900], eur = ['EUR', 800, 900];
  const seen = (games, known) => shownOn({ generatedAt: at(0), games }, known, now), first = seen([game(1), game(2)], prices({ us, eur }));
  assert.deepEqual(first, seen([game(2, { reviews: 9 }), game(1)], prices({ eur: [...eur, now], us }))); assert.ok(first['/en/'].length === 2 && first['/en/game/a-b/']); // another order, the same content
  assert.notDeepEqual(first['/en/game/a-b/'], seen([], prices({ us, eur }, 7))['/en/game/a-b/']); assert.notDeepEqual(first['/en/game/a-b/'], seen([], prices({ us, eur: ['EUR', 700, 900] }))['/en/game/a-b/']);
  const files = renderPages({ generatedAt: new Date(now).toISOString(), games: [1, 2, 3, 4].map((n) => game(n)) }, '<meta>', now, { ...prices({ us }), dates: { '/en/game/a-b/': ['x', at(-50)] } }), map = files.get('sitemap.xml');
  assert.ok(map.includes(`/fr/jeu/a-b/</loc><lastmod>${at(-50)}<`)); assert.ok(map.includes(`${SITE}/</loc><lastmod>${at(0)}<`));
});
test('Bing: hears of the changed pages, and again of what it did not take', async () => {
  assert.equal(readFileSync(new URL(`../public/${KEY}.txt`, import.meta.url), 'utf8'), KEY); assert.match(KEY, /^[0-9a-f]{32}$/);
  const row = (path, at) => `<url><loc>${SITE}${path}</loc><lastmod>${at}</lastmod></url>`, old = '2026-01-01T00:00:00Z', late = '2026-01-02T09:00:00Z', later = '2026-01-02T10:00:00Z', sent = [];
  const bing = (status) => async (url, o) => { if (url === `${SITE}/sitemap.xml`) return new Response(row('/', late) + row('/fr/', later) + row('/en/', old)); sent.push([url, o.method, JSON.parse(o.body)]); return new Response('wait', { status }); };
  await assert.rejects(tellBing(old, bing(403)), /2 changed pages: HTTP 403 wait/);
  assert.deepEqual(await tellBing(old, bing(200)), { told: later, said: '2 changed pages sent, HTTP 200' });
  assert.deepEqual(sent[1], ['https://www.bing.com/indexnow', 'POST', { host: 'mydealshot.net', key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: [`${SITE}/`, `${SITE}/fr/`] }]);
  assert.deepEqual(await tellBing(later, bing(200)), { told: later, said: 'no page has changed' }); assert.equal(sent.length, 2);
  await tellBing(undefined, bing(202)); assert.equal(sent[2][2].urlList.length, 3); // the first time, every page
  await assert.rejects(tellBing(old, async () => new Response('', { status: 503 })), /sitemap answers HTTP 503/);
});
test('game list: every address is unique and safe', () => {
  const list = JSON.parse(readFileSync(new URL('../data/game-list.json', import.meta.url), 'utf8'));
  for (const k of ['id', 'cheapshark', 'slug']) assert.equal(new Set(list.map((g) => g[k])).size, list.length, k);
  for (const g of list) assert.match(g.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});
test('search: words as players type them', () => {
  const w = (q) => wordsOf(q).join(' ');
  assert.deepEqual(['GTA 5', 'gta5', 'rdr2', 're4', 're 4', 'reach', 're', 'ac', 'Baldur’s Gate 3', 'Pokémon', 'S.T.A.L.K.E.R. 2', '  '].map(w), ['grand theft auto 5', 'grand theft auto 5', 'red dead redemption 2', 'resident evil 4', 'resident evil 4', 'reach', 're', 'ac', 'baldurs gate 3', 'pokemon', 'stalker 2', '']);
  const t = (title, q) => tier(title, wordsOf(q));
  assert.deepEqual([t('Hades', 'hades'), t('Hades II', 'hades'), t('Tower of Shades', 'hades'), t('Marvel’s Spider-Man', 'spiderman'), t('ELDEN RING', 'elden ri'), t('A', ''), t('The Witcher', 'witcher'), t('The Witcher 3', 'the witcher')], [0, 1, -1, 2, 1, -1, 0, 1]);
  assert.deepEqual(['gtav', 'gta vi', 'ffxvi', 'ff x', 'ff tactics', 'rev', 'bf6', 'bf 2042', 'fs25', 'gmod', 'l4d2', 'r6 siege', 'fc5', 'fc 26', 'mgsv', 'civ', 'civil', 'cs2', 'constructor', '__proto__', 'x'].map(w), ['grand theft auto v', 'grand theft auto vi', 'final fantasy xvi', 'final fantasy x', 'ff tactics', 'rev', 'battlefield 6', 'battlefield 2042', 'farming simulator 25', 'garrys mod',
    'left 4 dead 2', 'rainbow six siege', 'far cry 5', 'fc 26', 'metal gear solid v', 'civilization', 'civil', 'counter strike 2', 'constructor', 'proto', 'x']);
  assert.equal(w('ark'), 'ark survival'); assert.equal(w('ark survival ascended'), 'ark survival ascended');
  const order = (q, ...list) => sorted(list.map(([title, reviews]) => ({ title, reviews })), wordsOf(q)).map((g) => g.title);
  assert.equal(order('sims', ['Simson Tuningwerkstatt', 1], ['The Sims 3', 1])[0], 'The Sims 3');
  assert.deepEqual(order('resident evil 7', ['Resident Evil 7 Gold Edition and Village Gold Edition', 210844], ['Resident Evil 7 - Season Pass', 0], ['Resident Evil 7 Gold Edition', 0], ['Resident Evil 7 Biohazard', 34644]), ['Resident Evil 7 Biohazard', 'Resident Evil 7 Gold Edition', 'Resident Evil 7 Gold Edition and Village Gold Edition', 'Resident Evil 7 - Season Pass']);
  assert.deepEqual(order('dark souls', ['Dark Souls II', 40], ['Dark Souls III Deluxe Edition', 90], ['Dark Souls III', 50], ['Dark Souls', 1]), ['Dark Souls', 'Dark Souls III', 'Dark Souls III Deluxe Edition', 'Dark Souls II']); // the very name, then each game with its editions
  assert.deepEqual(order('gta 5', ['Grand Theft Auto IV', 90], ['Grand Theft Auto V Enhanced', 5]), ['Grand Theft Auto V Enhanced', 'Grand Theft Auto IV']); assert.equal(tier('FINAL FANTASY VII', wordsOf('final fantasy 7')), 0);
  const games = ['The Witcher', 'Witchers', 'The Witcher 3: Wild Hunt'].map((title) => ({ title, reviews: 1, discount: 0 }));
  assert.equal(sorted(games, wordsOf('the witcher wild hunt'))[0].title, 'The Witcher 3: Wild Hunt');
});
// A small CheapShark: { name: [title, offers, reviews] }.
const market = (all, asked = []) => async (path) => {
  asked.push(path); const q = decodeURIComponent(path.match(/title=([^&]*)/)?.[1] ?? ''), hit = Object.entries(all).filter(([, [title]]) => title.toLowerCase().replace(/[^a-z0-9 ]/g, '').includes(q));
  if (path.startsWith('games?ids=')) return Object.fromEntries(path.slice(10).split(',').map((id) => [id, shop(all[id][0], all[id][1], all[id][3])]));
  if (path.startsWith('games?')) return hit.map(([gameID, [external, , , steamAppID]]) => ({ gameID, external, steamAppID, thumb: 'https://x.test/a.jpg' }));
  return hit.filter(([, x]) => x[2]).map(([gameID, [title, offers, steamRatingCount, steamAppID]]) => { const [storeID, [salePrice, normalPrice]] = Object.entries(offers)[0]; return { gameID, title, storeID, dealID: 'x', salePrice, normalPrice, steamRatingCount, steamRatingPercent: '90', steamAppID, thumb: 'javascript:alert(1)' }; });
};
test('search: every store of every game, even the games only the list of names has', async () => {
  const asked = [], games = await findGames(wordsOf('nier'), { known: { 7: [1600, 4000, 'nier'] }, fetch: market({ 1: ['NieR Automata', { 1: [16, 40], 23: [15, 40], 7: [40, 40] }, '900', '7'], 2: ['NieR Replicant', { 1: [24, 60] }, 0, '8'], 3: ['Pioneer', { 1: [1, 2] }, '5'] }, asked) });
  assert.deepEqual(games.map((g) => [g.title, g.offers.map((o) => o.store), g.checked, g.page]), [['NieR Automata', ['GameBillet', 'Steam', 'GOG'], true, 'nier'], ['NieR Replicant', ['Steam'], true, undefined]]);
  assert.equal(games[0].offers[1].appId, 7); assert.equal(games[1].offers[0].appId, undefined); assert.equal(games[0].image, 'https://x.test/a.jpg'); // Steam's price here is known for the first one only
  assert.equal(asked.length, 3);
});
test('search: Steam price that moved since the update, stores that stop answering half way', async () => {
  const all = { 1: ['A', { 1: [16, 40], 7: [40, 40] }, '900', '7'] }, [moved] = await findGames(['a', 'b'].slice(0, 1).concat(''), { fetch: async () => [] }) ?? [];
  assert.equal(moved, undefined);
  const [late] = await findGames(['aa'], { known: { 7: [1200, 4000] }, fetch: market({ 1: ['AA', ...all[1].slice(1)] }) }); assert.deepEqual([late.offers[0].price, late.offers[0].appId], [16, undefined]);
  const half = market({ 1: ['AA', ...all[1].slice(1)] }), [some] = await findGames(['aa'], { fetch: async (p) => { if (p.startsWith('games?ids')) throw new Error('429'); return half(p); } });
  assert.deepEqual([some.offers.length, some.checked], [1, false]);
  await assert.rejects(findGames(['aa'], { fetch: async () => { throw new Error('429'); } }));
});
test('search: the editions have their Steam price too, unless it moved since the update', async () => {
  const sold = async (titles) => { assert.deepEqual(titles, ['NieR Deluxe Edition']); return { 'nier deluxe': [['sub/5', 2000, 8000]] }; }, find = async (offers) => (await findGames(['nier'], { sold, known: { 7: [1600, 4000, 'nier'] }, fetch: market({ 1: ['NieR Deluxe Edition', offers, '900', '7'] }) })).map((g) => [g.page, ...g.offers.map((o) => [o.store, o.price, o.appId])]);
  assert.deepEqual(await find({ 3: [30, 80] }), [[undefined, ['Steam', 20, 'sub/5'], ['Green Man Gaming', 30, undefined]]]); assert.deepEqual(await find({ 1: [16, 80], 3: [30, 80] }), [[undefined, ['Steam', 16, undefined], ['Green Man Gaming', 30, undefined]]]);
});
test('search: tries Roman numbers, then fewer words, and stops at the first answer', async () => {
  const find = async (q, title) => { const asked = [], games = await findGames(wordsOf(q), { fetch: market({ 1: [title, { 1: [1, 2] }, '1'] }, asked) }); return [games.length, asked.filter((p) => p.startsWith('deals')).map((p) => decodeURIComponent(p.match(/title=([^&]*)/)[1]))]; };
  assert.deepEqual(await find('gta 5', 'Grand Theft Auto V'), [1, ['grand theft auto 5', 'grand theft auto v']]);
  assert.deepEqual(await find('hades', 'Tower of Shades'), [0, ['hades']]);
  assert.deepEqual(await find('ac unity', 'Assassins Creed Unity'), [1, ['ac unity', 'assassins creed unity']]);
  assert.deepEqual(await find('the witcher wild hunt', 'The Witcher 3: Wild Hunt'), [1, ['the witcher wild hunt', 'the witcher wild', 'the witcher']]);
});
test('search: only the main page may reach the stores', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /connect-src 'self' https:\/\/www\.cheapshark\.com;/);
});
