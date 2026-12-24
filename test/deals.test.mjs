// Fixtures are hand-written, not captured from the live services.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDeal, selectDeals, collect } from '../src/lib.mjs';
import * as cheapshark from '../src/sources/cheapshark.mjs';
import * as steam from '../src/sources/steam.mjs';
import * as epic from '../src/sources/epic.mjs';
import * as gamerpower from '../src/sources/gamerpower.mjs';
import * as ebay from '../src/sources/ebay.mjs';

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
test('ebay needs an original price in the same currency', () => {
  const i = (m) => ({ itemId: 'v1|1|0', title: 'T', price: { value: '20.00', currency: 'USD' }, itemWebUrl: 'https://www.ebay.com/itm/1', marketingPrice: m });
  const out = ebay.parse({ itemSummaries: [i({ originalPrice: { value: '50.00', currency: 'USD' } }), i(undefined), i({ originalPrice: { value: '50.00', currency: 'EUR' } })] }, 'Tech');
  assert.equal(out[0].discount, 60); assert.equal(out[1], null); assert.equal(out[2], null);
});
