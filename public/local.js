// Prices for the visitor's country: Steam's own price there, and the US price of the other stores converted at the day's rate.
// The country comes from the time zone or from the menu, and is never sent anywhere.
import { off } from './offers.js?v=__V__';
import { CURRENCIES, PRICE_REGIONS, ZONES } from './regions.js?v=__V__';
const find = (table, value) => Object.keys(table).find((k) => table[k].split(' ').includes(value));
const DOLLAR_REGIONS = ['us', 'mena', 'latam', 'cis', 'southasia', 'by'];
const TAX = 1.2; // US prices come without tax: a converted price must beat a confirmed local one by this much to rank first
export const COUNTRIES = Object.values(PRICE_REGIONS).join(' ').split(' ');
export const regionOf = (country) => find(PRICE_REGIONS, country) ?? 'us';
export const countryOf = (zone) => find(ZONES, zone) ?? 'US';
export const countryName = (lang, country) => new Intl.DisplayNames([lang], { type: 'region' }).of(country);
export const placeOf = (country) => {
  const region = regionOf(country);
  return { country, region, pay: DOLLAR_REGIONS.includes(region) ? 'USD' : region.toUpperCase(), own: find(CURRENCIES, country) ?? 'USD' };
};
const load = async (path) => { try { const r = await fetch(path, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; } };

// steam: { c: currency, p: { appId: [price, usual price], or 0 when Steam does not sell the game there } } in hundredths. rates: value of one US dollar. Either may be missing.
export async function loadPlace(country) {
  const place = placeOf(country);
  const [steam, rates] = await Promise.all([place.region === 'us' ? null : load(`/data/steam/${place.region}.json`), place.own === 'USD' && place.pay === 'USD' ? null : load('/data/rates.json')]);
  return { ...place, steam, rates: rates?.usd ?? {}, date: rates?.date };
}
export const worth = (d) => d.worth ?? d.price;
export const rank = (d) => d.rank ?? worth(d);

// Adds to an offer: worth (US dollars, to compare games), rank (to choose the store), local (confirmed), approx (converted), abroad (US price).
function here(offer, { region, pay, steam, rates }) {
  const o = { currency: 'USD', ...offer };
  if (region === 'us') return o;
  const p = o.store === 'Steam' && o.price > 0 && o.appId ? steam?.p[o.appId] : undefined, rate = pay === 'USD' ? 1 : rates[pay];
  if (p === 0) return null;
  if (p) return { ...o, price: p[0] / 100, oldPrice: p[1] / 100, discount: off(p[0], p[1]), currency: steam.c, worth: rate ? p[0] / 100 / rate : o.price, local: true };
  if (pay === 'USD' || !rate) return { ...o, abroad: true };
  return { ...o, price: o.price * rate, oldPrice: o.oldPrice * rate, currency: pay, worth: o.price, rank: o.price * TAX, abroad: true, approx: true };
}
// Each game takes the price of its first offer, our choice. The others follow in the order of the prices shown. Offers that have ended are left out.
const by = (value) => (a, b) => value(a) - value(b) || (b.store === 'Steam') - (a.store === 'Steam');
export const localize = (games, place, now = Date.now()) => games.flatMap((g) => {
  const [first, ...rest] = g.offers.filter((o) => !o.endsAt || Date.parse(o.endsAt) > now).map((o) => here(o, place)).filter(Boolean).sort(by(rank));
  return first ? [{ ...g, ...first, offers: [first, ...rest.sort(by(worth))] }] : [];
});
// The same game seen from one store: that store's price first, whoever is cheaper.
export const seenFrom = (store, { currency, worth: a, rank: b, local, approx, abroad, endsAt, appId, ...game }) => game.offers.filter((o) => o.store === store).map((o) => ({ ...game, ...o }));
