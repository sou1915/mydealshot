// Steam's own price for every game on the site, in each price region of the world.
import { get } from './lib.mjs';
import { off } from '../public/offers.js';
import { PRICE_REGIONS } from '../public/regions.js';
const KEEP_STALE_MS = 24 * 3600 * 1000;
let most = 150; // games per request

// { appId: [currency, price, usual price] } for every game sold in that country, on sale or not.
export const read = (data) => Object.fromEntries(Object.entries(data ?? {}).flatMap(([id, app]) => {
  const p = app?.success && app.data?.price_overview;
  return p && p.final > 0 ? [[id, [p.currency, p.final, p.initial]]] : [];
}));
const request = (ids, country) => get(`https://store.steampowered.com/api/appdetails?appids=${ids.join(',')}&filters=price_overview&cc=${country.toLowerCase()}`);
// Steam answers with an error when a request weighs too much, which depends on the games: cut it in two, for the next countries as well.
export async function ask(ids, country, one = request) {
  const all = {};
  for (let i = 0; i < ids.length;) {
    const part = ids.slice(i, i + most);
    try { Object.assign(all, await one(part, country)); i += part.length; }
    catch (e) { if (part.length < 30 || !e.message.startsWith('HTTP 5')) throw e; most = Math.ceil(part.length / 2); }
  }
  return all;
}
export const pricesIn = async (country, ids, fetch = ask) => ids.length ? read(await fetch(ids, country)) : {};

// us: the US prices just read. Returns, for each region, { at, c: currency, p: { appId: [price, usual price], or 0 when Steam does not sell the game there } },
// and in `fresh` the full answers of the regions that answered.
export async function addRegions(us, previous = {}, { now = Date.now(), fetch = ask } = {}) {
  const ids = Object.keys(us), regions = {}, failed = [], fresh = { us };
  const rows = Object.entries(PRICE_REGIONS).filter(([r]) => r !== 'us');
  for (let i = 0; ids.length && i < rows.length; i += 4) {
    await Promise.all(rows.slice(i, i + 4).map(async ([region, countries]) => {
      try {
        const data = await fetch(ids, countries.split(' ')[0]), prices = read(data), seen = Object.values(prices).map((x) => x[0]);
        const c = [...new Set(seen)].sort((a, b) => seen.filter((x) => x === b).length - seen.filter((x) => x === a).length)[0];
        if (!c) throw new Error('no price');
        fresh[region] = prices;
        regions[region] = { at: now, c, p: Object.fromEntries(ids.filter((id) => data[id]).flatMap((id) => !prices[id] ? [[id, 0]] : prices[id][0] === c ? [[id, prices[id].slice(1)]] : [])) };
      } catch {
        failed.push(region); const old = previous[region];
        // An older price is only right while the discount is still the same as in the US.
        if (old && now - old.at <= KEEP_STALE_MS) regions[region] = { ...old, p: Object.fromEntries(ids.filter((id) => old.p[id] && Math.abs(off(...old.p[id]) - off(...us[id].slice(1))) <= 1).map((id) => [id, old.p[id]])) };
      }
    }));
  }
  return { regions: Object.fromEntries(rows.flatMap(([r]) => regions[r] ? [[r, regions[r]]] : [])), failed, fresh };
}
