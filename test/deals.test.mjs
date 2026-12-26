// Fixtures are hand-written, not captured from the live services.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDeal, selectDeals, collect } from '../src/lib.mjs';
import * as cheapshark from '../src/sources/cheapshark.mjs';
import * as steam from '../src/sources/steam.mjs';
import * as epic from '../src/sources/epic.mjs';
import * as gamerpower from '../src/sources/gamerpower.mjs';
import { groupDeals } from '../public/group.js';
import { renderPages } from '../src/pages.mjs';
import { TOPICS } from '../public/topics.js';
import { addRegions } from '../src/regions.mjs';
import { PRICE_REGIONS } from '../public/regions.js';
import { COUNTRIES, countryOf, localize, placeOf, regionOf } from '../public/local.js';
import { fileInTar, updateRates } from '../src/rates.mjs';
import { CURRENCIES } from '../public/regions.js';
import { formatMoney } from '../public/i18n.js';
import { rateLine } from '../public/card.js';
import { validAds, withAds } from '../public/ads.js';
import { GENRES, addGenres, baseTitle, pick } from '../src/genres.mjs';
import { NAMES, TEXT, detect } from '../public/i18n.js';
import { visitUrl, withoutSource } from '../public/visits.js';
import { linkDeals, readShop, updateGames } from '../src/games.mjs';
import { gameTopic, pathOf } from '../public/topics.js';
import { world } from '../src/game-page.mjs';
import { STORES, byName, findGames, parse as parseSearch, tier, wordsOf } from '../public/search.js';

const now = Date.parse('2026-12-24T12:00:00Z');
const deal = (o) => makeDeal({ source: 's', id: 1, title: 'A', store: 'X', category: 'Tech', price: 40, oldPrice: 100, url: 'https://x.test/a', ...o });

test('discount is computed and never rounded up to 50', () => {
  assert.equal(deal().discount, 60);
  assert.equal(deal({ price: 50.4 }).discount, 49);
  assert.equal(deal({ price: 50 }).discount, 50);
});
test('bad prices and unsafe links are rejected', () => {
  assert.equal(deal({ price: 'x' }), null);
  assert.equal(deal({ oldPrice: 0 }), null);
  assert.equal(deal({ url: 'javascript:alert(1)' }), null);
});
test('selection drops weak and expired deals and keeps the cheapest duplicate', () => {
  const out = selectDeals([deal(), deal({ id: 2, price: 30 }), deal({ title: 'B', price: 80 }), deal({ title: 'C', endsAt: '2026-12-24T11:00:00Z' })], now);
  assert.deepEqual(out.map((d) => d.price), [30]);
});
test('a failed source keeps recent deals but not day-old ones', async () => {
  const bad = { name: 's', fetch: async () => { throw new Error('down'); } };
  const prev = (h) => ({ deals: [deal()], sources: [{ name: 's', updatedAt: new Date(now - h * 3600e3).toISOString() }] });
  assert.equal((await collect([bad], prev(2), now)).deals.length, 1);
  assert.equal((await collect([bad], prev(30), now)).deals.length, 0);
});
test('cheapshark', () => {
  const [d] = cheapshark.parse([{ dealID: 'a%2Bb', title: 'Game', storeID: '1', salePrice: '4.99', normalPrice: '19.99', thumb: 'https://i.test/a.jpg' }], [{ storeID: '1', storeName: 'Steam' }]);
  assert.equal(d.store, 'Steam'); assert.equal(d.discount, 75); assert.ok(d.url.endsWith('dealID=a%2Bb'));
});
test('steam prices are in cents', () => {
  const [d] = steam.parse({ specials: { items: [{ id: 10, type: 0, name: 'G', original_price: 5999, final_price: 1499, currency: 'USD' }] } });
  assert.equal(d.price, 14.99); assert.equal(d.discount, 75);
});
test('epic keeps only offers active now', () => {
  const e = (startDate, endDate) => ({ id: 'e', title: 'G', productSlug: 'g', price: { totalPrice: { discountPrice: 0, originalPrice: 1999, currencyCode: 'USD', currencyInfo: { decimals: 2 } } }, promotions: { promotionalOffers: [{ promotionalOffers: [{ startDate, endDate }] }] } });
  const out = epic.parse({ data: { Catalog: { searchStore: { elements: [e('2026-12-20', '2026-12-30'), e('2026-12-28', '2026-12-30')] } } } }, now);
  assert.equal(out[0].discount, 100); assert.equal(out[1], null);
});
test('gamerpower rejects giveaways of unknown worth', () => {
  const g = (worth) => ({ id: 1, title: 'G', worth, status: 'Active', open_giveaway_url: 'https://g.test/1', end_date: 'N/A' });
  const out = gamerpower.parse([g('$9.99'), g('N/A')]);
  assert.equal(out[0].discount, 100); assert.equal(out[1], null);
});
test('gamerpower titles give the real store, so the same game is listed once', () => {
  assert.deepEqual(gamerpower.split('Fortune Seller (Epic Games) Giveaway'), { title: 'Fortune Seller', store: 'Epic Games Store' });
  assert.deepEqual(gamerpower.split('Dwarven Realms (Steam) Key Giveaway'), { title: 'Dwarven Realms', store: 'Steam' });
  const free = (o) => deal({ title: 'G', price: 0, ...o });
  const out = selectDeals([free(), free({ id: 2, endsAt: '2026-12-25T00:00:00Z' })], now);
  assert.equal(out.length, 1); assert.ok(out[0].endsAt);
});
test('a source with entries but no deals is healthy, an empty one is not', async () => {
  const src = (r) => [{ name: 's', fetch: async () => r }];
  assert.equal((await collect(src([null]), {}, now)).sources[0].ok, true);
  assert.equal((await collect(src([]), {}, now)).sources[0].ok, false);
});
test('one card per game, cheapest store first', () => {
  const g = groupDeals([deal({ title: 'Game™: Deluxe', store: 'A', price: 9, reviews: 5 }), deal({ title: 'Game - Deluxe', store: 'B', price: 4, rating: 80, image: 'https://i.test/a.jpg' }), deal({ title: 'Game' })]);
  assert.equal(g.length, 2);
  assert.deepEqual(g[0].offers.map((o) => o.store), ['B', 'A']);
  assert.equal(g[0].price, 4); assert.equal(g[0].reviews, 5); assert.equal(g[0].rating, 80); assert.equal(g[0].image, 'https://i.test/a.jpg');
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
test('genres are cached and shared by every store', async () => {
  const cache = {}; let calls = 0; const find = async (title, id) => { calls++; return id === 7 ? ['rpg'] : []; };
  const deals = () => [deal({ store: 'A' }), deal({ store: 'B', appId: 7 })];
  const first = deals(); await addGenres(first, cache, { now, find });
  assert.deepEqual(first.map((d) => d.genres), [['rpg'], ['rpg']]);
  await addGenres(deals(), cache, { now, find }); assert.equal(calls, 1);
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
test('topic pages: escaped text, unique titles, thin pages kept out of search', () => {
  const g = (i, o) => ({ ...deal({ id: i, title: `Game ${i}`, price: 3, reviews: 900, rating: 90 + i }), genres: ['rpg'], ...o });
  const deals = [g(1, { title: '<img src=x onerror=alert(1)> "A" & B' }), g(2), g(3), g(4), g(5, { genres: ['racing'], price: 30, title: 'Fast' })];
  const files = renderPages({ generatedAt: new Date(now).toISOString(), deals }, '<meta>', now);
  assert.equal(files.size, (TOPICS.length + 1) * Object.keys(NAMES).length + 2);
  const html = [...files].filter(([p]) => p.endsWith('.html')).map(([, h]) => h);
  assert.ok(html.every((h) => !h.includes('<img src=x') && !/undefined|NaN|\[object/.test(h)));
  const titles = html.map((h) => h.match(/<title>(.*?)<\/title>/)[1]); assert.equal(new Set(titles).size, titles.length);
  assert.doesNotMatch(files.get('fr/jeux-rpg/index.html'), /noindex/); assert.match(files.get('fr/jeux-course/index.html'), /noindex/);
  const map = files.get('sitemap.xml'); assert.ok(map.includes('/fr/jeux-rpg/</loc>')); assert.ok(!map.includes('/fr/jeux-course/</loc>'));
});
test('countries: every time zone leads to one price region', () => {
  assert.equal(new Set(COUNTRIES).size, COUNTRIES.length); assert.ok(COUNTRIES.length > 200);
  assert.deepEqual(['Asia/Tokyo', 'Asia/Calcutta', 'Europe/Kiev', 'America/Buenos_Aires', 'Africa/Casablanca', 'America/New_York', 'Mars/Base'].map((z) => regionOf(countryOf(z))),
    ['jpy', 'inr', 'uah', 'latam', 'mena', 'us', 'us']);
});
const steamDeal = (o) => ({ store: 'Steam', title: 'A', price: 6.24, oldPrice: 24.99, currency: 'USD', discount: 75, reviews: 9, appId: 1, ...o });
test('regions: bundles are dropped, mismatched discounts ignored, a refused region keeps recent prices', async () => {
  const answer = (o) => Object.fromEntries(Object.entries(o).map(([id, [c, final, initial]]) => [id, { success: true, data: { price_overview: { currency: c, final, initial } } }]));
  const byCountry = { US: { 1: ['USD', 624, 2499], 2: ['USD', 500, 1000] }, MA: { 1: ['USD', 206, 829] }, FR: { 1: ['EUR', 1999, 2499] } };
  const fetch = async (ids, c) => { if (c === 'JP') throw new Error('429'); return answer(byCountry[c] ?? {}); };
  const deals = [steamDeal(), steamDeal({ title: 'Bundle', appId: 2, price: 9 }), steamDeal({ store: 'Fanatical' })];
  const previous = { jpy: { at: now - 1000, c: 'JPY', p: { 1: [70000, 280000] } }, uah: { at: now - 25 * 3600e3, c: 'UAH', p: { 1: [100, 400] } } };
  const r = await addRegions(deals, previous, { now, fetch });
  assert.deepEqual(deals.map((d) => d.appId), [1, undefined, undefined]);
  assert.deepEqual(r.regions.mena.p, { 1: [206, 829] }); assert.deepEqual(r.regions.eur.p, {});
  assert.deepEqual(r.regions.jpy.p, { 1: [70000, 280000] }); assert.equal(r.regions.uah, undefined);
  assert.ok(r.failed.includes('jpy')); assert.ok(!('us' in r.regions));
});
test('local prices: confirmed Steam price, other stores converted at the day rate', () => {
  const at = (country, p, rates = { MAD: 10, EUR: 0.9, JPY: 160 }) => ({ ...placeOf(country), rates, steam: p && { c: placeOf(country).pay, p: { 1: p } } });
  const other = (price) => steamDeal({ store: 'Fanatical', price, appId: undefined }), best = (country, p, price, rates) => groupDeals(localize([steamDeal(), other(price)], at(country, p, rates)));
  assert.equal(best('US', null, 5)[0].store, 'Fanatical');
  const ma = best('MA', [206, 829], 5); assert.equal(ma.length, 1); assert.deepEqual([ma[0].store, ma[0].price, ma[0].currency], ['Steam', 2.06, 'USD']);
  assert.equal(ma[0].offers[1].price, 5); assert.ok(ma[0].offers[1].abroad && !ma[0].offers[1].approx);
  const near = best('FR', [612, 2450], 6); assert.deepEqual([near.length, near[0].store, near[0].price], [1, 'Steam', 6.12]); // 5.40 before tax is no proof of a better price
  const far = best('FR', [612, 2450], 3)[0]; assert.deepEqual([far.store, far.currency, far.approx], ['Fanatical', 'EUR', true]); assert.ok(Math.abs(far.price - 2.7) < 1e-9);
  const none = best('FR', [612, 2450], 5, {})[0]; assert.deepEqual([none.store, none.price, none.currency], ['Fanatical', 5, 'USD']); // no rate: back to dollars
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
  const line = rateLine('es', TEXT.es, { pay: 'COP', own: 'COP', rates: { COP: 3427.1 }, date: '2026-12-24' }, 'es-ES');
  assert.match(line, /24 de diciembre/); assert.equal(rateLine('en', TEXT.en, { pay: 'USD', own: 'USD', rates: {} }, 'en-GB'), '');
});
test('shared links: every page has a picture and a title for the preview', () => {
  const pages = renderPages({ generatedAt: new Date(now).toISOString(), deals: [deal({ title: 'A', price: 3 })] }, '<meta>', now);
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
const shopGame = (o = {}) => ({ cheapestPriceEver: { price: '4.99', date: Date.parse('2020-06-08') / 1000 }, deals: [{ storeID: '1', dealID: 's', price: '10.00', retailPrice: '40.00' }, { storeID: '7', dealID: 'g', price: '9.00', retailPrice: '40.00' }, { storeID: '7', dealID: 'old', price: '5.00', retailPrice: '20.00' }], ...o });
const shopNames = new Map([['1', 'Steam'], ['7', 'GOG']]);
test('game pages: another edition or an older game of the same name never sets the price', () => {
  const r = readShop(shopGame(), shopNames, 40, '2023-03-24');
  assert.deepEqual(r.offers.map((o) => [o.store, o.price]), [['GOG', 9]]); assert.equal(r.low, null);
  assert.deepEqual(readShop(shopGame(), shopNames, 40).low, { price: 4.99, date: '2020-06-08' });
});
test('game pages: last good prices survive an outage for two days, then disappear', async () => {
  const list = [{ id: 1, cheapshark: 50, slug: 'a', title: 'A' }], steam = { us: { 1: ['USD', 900, 4000] }, uah: { 1: ['UAH', 10000, 40000] } }, hours = (n) => now + n * 3600e3;
  const fetchShops = async () => ({ names: shopNames, games: { 50: shopGame({ cheapestPriceEver: { price: '9.50', date: 1700000000 } }) } }), down = async () => { throw new Error('down'); };
  const fetchAbout = async () => ({ image: 'https://x.test/a.jpg', reviews: 5, genres: ['rpg'] });
  const one = (await updateGames(list, {}, steam, { now, fetchShops, fetchAbout })).games;
  assert.deepEqual(one[1].low, { price: 9, date: new Date(now).toISOString().slice(0, 10) }); assert.equal(one[1].history.length, 1); assert.deepEqual(one[1].genres, ['rpg']);
  const two = await updateGames(list, one, {}, { now: hours(1), fetchShops: down, fetchAbout: down });
  assert.equal(two.errors.length, 2); assert.deepEqual(two.games[1].steam.us.slice(0, 3), ['USD', 900, 4000]); assert.equal(two.games[1].offers.length, 1); assert.equal(two.games[1].history.length, 1);
  const late = (await updateGames(list, two.games, {}, { now: hours(50), fetchShops: down, fetchAbout })).games;
  assert.deepEqual([late[1].steam, late[1].offers], [{}, []]);
  const back = (await updateGames(list, two.games, steam, { now: hours(2), fetchShops, fetchAbout })).games;
  assert.equal(back[1].steam.us.length, 3); assert.equal(back[1].missing, undefined); assert.equal(back[1].low.date, one[1].low.date);
});
test('game pages: Steam prices are kept there even without a discount, never on the main page', async () => {
  const fetch = async (ids, c) => Object.fromEntries(ids.map((id) => [id, { success: true, data: { price_overview: { currency: c === 'US' ? 'USD' : 'EUR', final: 4000, initial: 4000 } } }]));
  const r = await addRegions([], {}, { now, fetch, extra: [7] });
  assert.deepEqual([r.all.us[7], r.all.eur[7]], [['USD', 4000, 4000], ['EUR', 4000, 4000]]); assert.deepEqual(r.regions, {});
});
test('game pages: addresses, countries sorted by value, valid page, link from the deals', () => {
  const list = [{ id: 1, slug: 'a-b', title: 'A & B' }, { id: 2, slug: 'c', title: 'C' }];
  const prices = { 1: { image: 'https://x.test/a.jpg', genres: ['rpg'], low: { price: 5, date: '2024-01-02' }, offers: [{ store: 'GOG', price: 8, oldPrice: 40, url: 'https://x.test/</script>' }], steam: { us: ['USD', 1000, 4000], eur: ['EUR', 1200, 4000], uah: ['UAH', 20000, 80000], jpy: ['JPY', 100, 200] } }, 2: { genres: ['rpg'], offers: [], steam: {} } };
  assert.deepEqual(world(prices[1], 'en', { EUR: 0.9, UAH: 40 }).map((r) => [r.region, r.name]), [['uah', 'Ukraine'], ['us', 'United States'], ['eur', 'Eurozone'], ['jpy', 'Japan']]); // no rate for the yen: last
  const deals = [deal({ title: 'a & b™', price: 3 }), deal({ title: 'Other', price: 3 })]; linkDeals(deals, list); assert.deepEqual(deals.map((d) => d.page), ['a-b', undefined]);
  const files = renderPages({ generatedAt: new Date(now).toISOString(), deals }, '<meta>', now, { list, prices, rates: { EUR: 0.9, UAH: 40 } });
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
test('game list: every address is unique and safe', () => {
  const list = JSON.parse(readFileSync(new URL('../data/game-list.json', import.meta.url), 'utf8'));
  for (const k of ['id', 'cheapshark', 'slug']) assert.equal(new Set(list.map((g) => g[k])).size, list.length, k);
  for (const g of list) assert.match(g.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});
test('search: words as players type them', () => {
  const w = (q) => wordsOf(q).join(' ');
  assert.deepEqual(['GTA 5', 'gta5', 'rdr2', 're4', 're 4', 'reach', 're', 'ac', 'Baldur’s Gate 3', 'Pokémon', 'S.T.A.L.K.E.R. 2', '  '].map(w), ['grand theft auto 5', 'grand theft auto 5', 'red dead redemption 2', 'resident evil 4', 'resident evil 4', 'reach', 're', 'ac', 'baldurs gate 3', 'pokemon', 'stalker 2', '']);
  const t = (title, q) => tier(title, wordsOf(q));
  assert.deepEqual([t('Hades', 'hades'), t('Hades II', 'hades'), t('Tower of Shades', 'hades'), t('Marvel’s Spider-Man', 'spiderman'), t('ELDEN RING', 'elden ri'), t('A', '')], [0, 1, -1, 2, 1, -1]);
  const games = ['The Witcher', 'Witchers', 'The Witcher 3: Wild Hunt'].map((title) => ({ title, reviews: 1, discount: 0 }));
  assert.equal(games.sort(byName(wordsOf('the witcher wild hunt')))[0].title, 'The Witcher 3: Wild Hunt');
});
const row = (o) => ({ dealID: 'x', gameID: '1', storeID: '3', title: 'A', salePrice: '10.00', normalPrice: '20.00', thumb: 'https://x.test/a.jpg', steamAppID: '7', steamRatingPercent: '90', steamRatingCount: '100', ...o });
test('search: known stores only, cheapest offer of each, games at full price kept', () => {
  assert.equal(Object.keys(STORES).length, 13); // the texts say Steam, GOG, Epic and 10 others
  const r = parseSearch([row(), row({ salePrice: '9.00' }), row({ storeID: '99', salePrice: '1.00' }), row({ storeID: '7', salePrice: '20.00', thumb: 'javascript:alert(1)' }), row({ storeID: '1', salePrice: '12.00' }), row({ storeID: '2', salePrice: '30.00' })], { 7: ['a', 1200] });
  assert.deepEqual(r.map((d) => [d.store, d.price, d.discount, d.appId, d.page]), [['GreenManGaming', 9, 55, undefined, 'a'], ['GOG', 20, 0, undefined, 'a'], ['Steam', 12, 40, 7, 'a']]);
  assert.equal(r[1].image, null); assert.equal(parseSearch([row({ storeID: '1' })], { 7: ['a', 1200] })[0].appId, undefined); // another US price: not surely the same game
});
test('search: tries Roman numbers, then fewer words, and stops at the first answer', async () => {
  const asked = [], find = (q, answers) => { asked.length = 0; return findGames(wordsOf(q), { fetch: async (w) => { asked.push(w.join(' ')); return answers[w.join(' ')] ?? []; } }); };
  assert.equal((await find('gta 5', { 'grand theft auto v': [row({ title: 'Grand Theft Auto V' })] })).length, 1); assert.deepEqual(asked, ['grand theft auto 5', 'grand theft auto v']);
  assert.equal((await find('hades', { hades: [row({ title: 'Tower of Shades' })] })).length, 0); assert.deepEqual(asked, ['hades']);
  assert.equal((await find('the witcher wild hunt', { 'the witcher': [row({ title: 'The Witcher 3: Wild Hunt' })] })).length, 1); assert.deepEqual(asked, ['the witcher wild hunt', 'the witcher wild', 'the witcher']);
});
test('search: only the main page may reach the stores', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /connect-src 'self' https:\/\/www\.cheapshark\.com;/);
});
