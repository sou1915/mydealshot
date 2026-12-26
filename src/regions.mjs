// Steam's own price for every game on the site, in each price region of the world.
import { get, inParts } from './lib.mjs';
import { off } from '../public/offers.js';
import { PRICE_REGIONS } from '../public/regions.js';
const KEEP_STALE_MS = 24 * 3600 * 1000;

// { appId: [currency, price, usual price] } for every game sold in that country, on sale or not.
export const read = (data) => Object.fromEntries(Object.entries(data ?? {}).flatMap(([id, app]) => {
  const p = app?.success && app.data?.price_overview;
  return p && p.final > 0 ? [[id, [p.currency, p.final, p.initial]]] : [];
}));
const request = (ids, country) => get(`https://store.steampowered.com/api/appdetails?appids=${ids.join(',')}&filters=price_overview&cc=${country.toLowerCase()}`);
const parts = inParts(180), several = inParts(180, 4);
export const ask = (ids, country, one = request) => parts(ids, (part) => one(part, country));
export const askMany = (ids, country, one = request) => several(ids, (part) => one(part, country));
export const pricesIn = async (country, ids, fetch = ask) => ids.length ? read(await fetch(ids, country)) : {};

// us: the US prices just read. Returns, for each region, { at, c: currency, p: { appId: [price, usual price], or 0 when Steam does not sell the game there } },
// and in `fresh` the full answers of the regions that answered. due: the regions to ask, all of them by default. The others keep the prices of the last time, for a day.
// us may hold editions too ("sub/822364"): they are not asked here, see editionsAbroad().
export async function addRegions(us, previous = {}, { now = Date.now(), fetch = ask, due } = {}) {
  const ids = Object.keys(us).filter(Number), regions = {}, failed = [], fresh = { us };
  const rows = Object.entries(PRICE_REGIONS).filter(([r]) => r !== 'us');
  for (let i = 0; ids.length && i < rows.length; i += 4) {
    await Promise.all(rows.slice(i, i + 4).map(async ([region, countries]) => {
      try {
        if (due && !due.includes(region)) throw null;
        const data = await fetch(ids, countries.split(' ')[0]), prices = read(data), seen = Object.values(prices).map((x) => x[0]);
        const c = [...new Set(seen)].sort((a, b) => seen.filter((x) => x === b).length - seen.filter((x) => x === a).length)[0];
        if (!c) throw new Error('no price');
        fresh[region] = prices;
        regions[region] = { at: now, c, p: Object.fromEntries(ids.filter((id) => data[id]).flatMap((id) => !prices[id] ? [[id, 0]] : prices[id][0] === c ? [[id, prices[id].slice(1)]] : [])) };
      } catch (e) {
        if (e) failed.push(region); const old = previous[region];
        // An older price is only right while the discount is still the same as in the US.
        if (old && now - old.at <= KEEP_STALE_MS) regions[region] = { ...old, p: Object.fromEntries(Object.keys(us).filter((id) => old.p[id] === 0 || (old.p[id] && Math.abs(off(...old.p[id]) - off(...us[id].slice(1))) <= 1)).map((id) => [id, old.p[id]])) };
      }
    }));
  }
  return { regions: Object.fromEntries(rows.flatMap(([r]) => regions[r] ? [[r, regions[r]]] : [])), failed, fresh: Object.fromEntries(['us', ...rows.map(([r]) => r)].filter((r) => fresh[r]).map((r) => [r, fresh[r]])) };
}
