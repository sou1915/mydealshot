// Steam's own price for every game on the site, in each price region of the world.
import { get } from './lib.mjs';
import { PRICE_REGIONS } from '../public/regions.js';
const KEEP_STALE_MS = 24 * 3600 * 1000, MAX_GAMES = 75;
const off = ([price, usual]) => Math.floor((1 - price / usual) * 100 + 1e-9);

export function parse(data) {
  const out = { c: null, p: {} };
  for (const [id, app] of Object.entries(data ?? {})) {
    const p = app?.success && app.data?.price_overview;
    if (p && p.final > 0 && p.final < p.initial) { out.c ??= p.currency; if (p.currency === out.c) out.p[id] = [p.final, p.initial]; }
  }
  return out;
}
const ask = (ids, country) => get(`https://store.steampowered.com/api/appdetails?appids=${ids.join(',')}&filters=price_overview&cc=${country.toLowerCase()}`);

// Keeps `appId` only on deals whose US price is the one Steam gives for that id: some ids are bundles, sold at another price.
export async function addRegions(deals, previous = {}, { now = Date.now(), fetch = ask } = {}) {
  const steam = deals.filter((d) => d.store === 'Steam' && d.price > 0 && d.appId).sort((a, b) => b.reviews - a.reviews).slice(0, MAX_GAMES);
  const us = steam.length ? parse(await fetch([...new Set(steam.map((d) => d.appId))], 'US')) : { p: {} };
  const same = new Set(steam.filter((d) => us.p[d.appId]?.[0] === Math.round(d.price * 100)));
  for (const d of deals) if (!same.has(d)) delete d.appId;
  const ids = [...new Set([...same].map((d) => d.appId))], regions = {}, failed = [];
  const rows = Object.entries(PRICE_REGIONS).filter(([r]) => r !== 'us');
  for (let i = 0; ids.length && i < rows.length; i += 4) {
    await Promise.all(rows.slice(i, i + 4).map(async ([region, countries]) => {
      let r = null;
      try { r = { at: now, ...parse(await fetch(ids, countries.split(' ')[0])) }; } catch { /* handled below */ }
      if (!r?.c) { failed.push(region); r = previous[region]; if (!r || now - r.at > KEEP_STALE_MS) return; }
      // A price from another moment, or a game not on offer there, would not match the discount shown on the card.
      const p = Object.fromEntries(ids.filter((id) => r.p[id] && Math.abs(off(r.p[id]) - off(us.p[id])) <= 1).map((id) => [id, r.p[id]]));
      regions[region] = { at: r.at, c: r.c, p };
    }));
  }
  return { regions: Object.fromEntries(rows.flatMap(([r]) => regions[r] ? [[r, regions[r]]] : [])), games: ids.length, failed };
}
