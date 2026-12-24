// Steam prices of the visitor's country. The country comes from the time zone or from the menu, and is never sent anywhere.
import { PRICE_REGIONS, ZONES } from './regions.js?v=__V__';
export const COUNTRIES = Object.values(PRICE_REGIONS).join(' ').split(' ');
export const regionOf = (country) => Object.keys(PRICE_REGIONS).find((r) => PRICE_REGIONS[r].split(' ').includes(country)) ?? 'us';
export const countryOf = (zone) => Object.keys(ZONES).find((c) => ZONES[c].split(' ').includes(zone)) ?? 'US';
export const countryName = (lang, country) => new Intl.DisplayNames([lang], { type: 'region' }).of(country);

// { c: currency, p: { appId: [price, usual price] } } in hundredths, or null where the US prices apply or nothing could be loaded.
export async function localPrices(country) {
  const region = regionOf(country);
  if (region === 'us') return null;
  try { const r = await fetch(`/data/steam/${region}.json`, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; }
}
// Stores can only be ranked in one currency: `worth` is the local price when it is in dollars, else the US price.
export const localize = (deals, prices) => !prices ? deals : deals.map((d) => {
  const p = d.store === 'Steam' && d.price > 0 && prices.p[d.appId];
  return p ? { ...d, price: p[0] / 100, oldPrice: p[1] / 100, currency: prices.c, worth: prices.c === 'USD' ? p[0] / 100 : d.price, local: true } : d;
});
