// Prices for the visitor's country: Steam's own price there, and the US price of the other stores converted at the day's rate.
// The country comes from the time zone or from the menu, and is never sent anywhere.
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

// steam: { c: currency, p: { appId: [price, usual price] } } in hundredths. rates: value of one US dollar. Either may be missing.
export async function loadPlace(country) {
  const place = placeOf(country);
  const [steam, rates] = await Promise.all([place.region === 'us' ? null : load(`/data/steam/${place.region}.json`), place.own === 'USD' && place.pay === 'USD' ? null : load('/data/rates.json')]);
  return { ...place, steam, rates: rates?.usd ?? {}, date: rates?.date };
}
// Adds to each deal: worth (US dollars, to compare games), rank (to order stores), local (confirmed), approx (converted), abroad (US price).
export const localize = (deals, { region, pay, steam, rates }) => region === 'us' ? deals : deals.map((d) => {
  const p = d.store === 'Steam' && d.price > 0 && steam?.p[d.appId], rate = pay === 'USD' ? 1 : rates[pay];
  if (p) return { ...d, base: 'USD', price: p[0] / 100, oldPrice: p[1] / 100, currency: steam.c, worth: rate ? p[0] / 100 / rate : d.price, local: true };
  if (pay === 'USD' || !rate || d.currency !== 'USD') return { ...d, abroad: true };
  return { ...d, base: 'USD', price: d.price * rate, oldPrice: d.oldPrice * rate, currency: pay, worth: d.price, rank: d.price * TAX, abroad: true, approx: true };
});
export const worth = (d) => d.worth ?? d.price;
export const rank = (d) => d.rank ?? worth(d);
