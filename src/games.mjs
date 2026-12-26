// Prices of the well-known games that have their own page (data/game-list.json), on sale or not.
import { get } from './lib.mjs';
import { GENRES } from './genres.mjs';
import { named } from './compare.mjs';
import { merge, sameGame } from '../public/offers.js';
const HOUR = 3600 * 1000;
export const KEEP_MS = 48 * HOUR; // older prices are no longer shown

// The deals of these games get the address of the game's page. The number is Steam's, so an edition sold apart does not match.
export function linkGames(games, list) {
  const byId = new Map(list.map((g) => [g.id, g.slug])), byName = new Map(list.map((g) => [sameGame(g.title), g.slug]));
  for (const g of games) { const slug = byId.get(g.offers.find((o) => o.appId)?.appId) ?? byName.get(sameGame(g.title)); if (slug) g.page = slug; else delete g.page; }
}
async function about(id) {
  const app = (await get(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic,genres,recommendations&cc=us&l=en`))?.[id]?.data;
  return app && { image: app.header_image, reviews: app.recommendations?.total ?? 0, genres: (app.genres ?? []).map((g) => GENRES[g.id]).filter(Boolean) };
}
// The other stores' offers, and the lowest price CheapShark has ever seen. `since` sets aside a record older than the game: CheapShark takes Resident Evil 4 for the one of 2005.
// numbers: the game's own, then those of its other names.
export function readShop(shops, numbers, us = {}, since = '', editions = {}) {
  const low = shops[numbers[0]].cheapestPriceEver, price = Number(low?.price), date = low?.date ? new Date(low.date * 1000).toISOString().slice(0, 10) : '';
  const all = merge(numbers.filter((id) => shops[id]).map((id) => named(id, shops[id], us, editions)).filter((g) => g.offers.length)).find((g) => g.ids.includes(numbers[0]))?.offers ?? [];
  return { offers: all.filter((o) => o.store !== 'Steam').map(({ store, price: now, oldPrice, url }) => ({ store, price: now, oldPrice, url })), low: price > 0 && date >= since ? { price, date } : null };
}
// steam: { region: { appId: [currency, price, usual price] } } in hundredths, straight from Steam at this update.
export async function updateGames(list, previous = {}, steam = {}, { now = Date.now(), shops = {}, names = {}, editions = {}, fetchAbout = about } = {}) {
  const out = {}, today = new Date(now).toISOString().slice(0, 10), errors = [];
  for (const { id, cheapshark, since } of list) {
    const old = previous[id] ?? {}, g = out[id] = { ...old, steam: {} };
    for (const [region, prices] of Object.entries(steam)) if (prices[id]) g.steam[region] = prices[id];
    for (const [region, p] of Object.entries(old.steam ?? {})) if (!steam[region] && now - (p[3] ?? now) < KEEP_MS) g.steam[region] = [...p.slice(0, 3), p[3] ?? now]; // no answer this time: note since when
    const us = g.steam.us;
    if (shops[cheapshark]) { Object.assign(g, readShop(shops, [String(cheapshark), ...(names[cheapshark]?.also ?? [])], us && { [id]: us, [shops[cheapshark].info.steamAppID]: us }, since, editions)); delete g.missing; }
    else if (now - (g.missing ??= now) >= KEEP_MS) g.offers = [];
    const best = Math.min(...(g.offers ?? []).map((o) => o.price), us ? us[1] / 100 : Infinity);
    if (!Number.isFinite(best)) continue;
    if (g.low && best < g.low.price) g.low = old.low?.price === best ? old.low : { price: best, date: today }; // CheapShark has not recorded it yet
    if (g.history?.at(-1)?.[1] !== best) g.history = [...(g.history ?? []), [today, best]]; // one line each time the best price moves
  }
  // Picture, genres and number of reviews: every new game at once, then one game per update.
  const fresh = list.filter((g) => !out[g.id].image), due = fresh.length ? fresh : [...list].sort((a, b) => out[a.id].seen - out[b.id].seen).slice(0, 1);
  for (let i = 0; i < due.length; i += 5) await Promise.all(due.slice(i, i + 5).map(async ({ id }) => {
    const info = await fetchAbout(id).catch((e) => { errors.push(`Steam: ${e.message}`); });
    if (info?.image) Object.assign(out[id], info, { seen: now });
  }));
  return { games: out, errors };
}
