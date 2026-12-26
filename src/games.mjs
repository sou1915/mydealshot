// Prices of the well-known games that have their own page (data/game-list.json), on sale or not.
import { get } from './lib.mjs';
import { GENRES } from './genres.mjs';
const API = 'https://www.cheapshark.com/api/1.0', HOUR = 3600 * 1000;
export const KEEP_MS = 48 * HOUR; // older prices are no longer shown

const plain = (s) => s.toLowerCase().replace(/[™®©]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
// Deals of these games get the address of the game's page.
export function linkDeals(deals, list) {
  const byId = new Map(list.map((g) => [g.id, g.slug])), byName = new Map(list.map((g) => [plain(g.title), g.slug]));
  for (const d of deals) { const slug = d.price > 0 && (byId.get(d.appId) ?? byName.get(plain(d.title))); if (slug) d.page = slug; else delete d.page; }
}
async function shops(list) {
  const ids = list.map((g) => g.cheapshark), names = new Map((await get(`${API}/stores`)).map((s) => [s.storeID, s.storeName])), games = {};
  for (let i = 0; i < ids.length; i += 25) Object.assign(games, await get(`${API}/games?ids=${ids.slice(i, i + 25).join(',')}`)); // 25 at most per request
  return { names, games };
}
async function about(id) {
  const app = (await get(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic,genres,recommendations&cc=us&l=en`))?.[id]?.data;
  return app && { image: app.header_image, reviews: app.recommendations?.total ?? 0, genres: (app.genres ?? []).map((g) => GENRES[g.id]).filter(Boolean) };
}
// usual: the game's normal US price on Steam. Another normal price means another edition, or an old game of the same name.
export function readShop(game, names, usual, since = '') {
  const offers = (game?.deals ?? []).map((d) => ({ store: names.get(d.storeID), price: Number(d.price), oldPrice: Number(d.retailPrice), url: `https://www.cheapshark.com/redirect?dealID=${d.dealID}` }))
    .filter((o) => o.store && o.store !== 'Steam' && o.price > 0 && o.price <= o.oldPrice && (!usual || Math.abs(o.oldPrice - usual) < 0.02));
  const low = game?.cheapestPriceEver, price = Number(low?.price), date = low?.date ? new Date(low.date * 1000).toISOString().slice(0, 10) : '';
  return { offers, low: price > 0 && date >= since ? { price, date } : null };
}
// steam: { region: { appId: [currency, price, usual price] } } in hundredths, straight from Steam at this update.
export async function updateGames(list, previous = {}, steam = {}, { now = Date.now(), fetchShops = shops, fetchAbout = about } = {}) {
  const out = {}, today = new Date(now).toISOString().slice(0, 10), errors = [];
  const shop = await fetchShops(list).catch((e) => { errors.push(`CheapShark: ${e.message}`); });
  for (const { id, cheapshark, since } of list) {
    const old = previous[id] ?? {}, g = out[id] = { ...old, steam: {} };
    for (const [region, prices] of Object.entries(steam)) if (prices[id]) g.steam[region] = prices[id];
    for (const [region, p] of Object.entries(old.steam ?? {})) if (!steam[region] && now - (p[3] ?? now) < KEEP_MS) g.steam[region] = [...p.slice(0, 3), p[3] ?? now]; // no answer this time: note since when
    const us = g.steam.us, info = shop?.games[cheapshark];
    if (info) { Object.assign(g, readShop(info, shop.names, us && us[2] / 100, since)); delete g.missing; }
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
