// From the deals of the sources to the games of the site: each one with the price of every store, so that the best price really is the best.
import { bySteam } from './sources/cheapshark.mjs';
import { httpsUrl } from './lib.mjs';
import { details } from './sources/steam.mjs';
import { isDeal, merge, near, offersOf, sameGame, soldAs, steamOnly, tidy, widest } from '../public/offers.js';
const paid = (d) => d.price > 0;

// The deals read at Steam itself come without CheapShark's number and without a rating.
export async function addNumbers(raw, find = bySteam) {
  const lost = raw.filter((d) => paid(d) && !d.game && d.appId); if (!lost.length) return;
  const rows = await find([...new Set(lost.map((d) => d.appId))]);
  for (const d of lost) { const r = rows.find((x) => Number(x.steamAppID) === d.appId && sameGame(x.title) === sameGame(d.title)); if (r) { d.game = r.gameID; d.rating ??= Number(r.steamRatingPercent) || null; } }
}
// Every number to ask CheapShark about: the games that have a deal, the ones that have a page, their other names, and the best sellers it does not place at Steam.
export const numbersOf = (raw, list, names, best = {}) => [...new Set([...raw.filter((d) => paid(d) && d.game).map((d) => d.game), ...list.map((g) => String(g.cheapshark)), ...Object.values(best).flatMap((g) => g[4] ?? [])].flatMap((id) => [id, ...(names[id]?.also ?? [])]))];
// us: { appId: [currency, price, usual price] } read at Steam, in cents. editions: the prices of src/editions.mjs.
export function gamesOf(raw, shops = {}, us = {}, names = {}, best = {}, editions = {}) {
  const groups = new Map();
  for (const d of raw) { const id = paid(d) && d.game ? d.game : d.id; groups.set(id, [...(groups.get(id) ?? []), d]); }
  const games = [...groups].map(([id, list]) => {
    const shop = shops[id], app = us[shop?.info.steamAppID]?.slice(1), known = [...list].sort((a, b) => b.reviews - a.reviews)[0];
    const own = list.map(({ store, price, oldPrice, discount, url, appId, endsAt }) => ({ store, price, oldPrice, discount, url, ...(store === 'Steam' && near(us[appId]?.[1] / 100, price) && { appId }), ...(endsAt && { endsAt }) }));
    const offers = shop ? offersOf(shop, app, soldAs(editions, shop.info.title)) : own.sort((a, b) => a.price - b.price);
    for (const d of shop ? list : []) { const o = d.endsAt && offers.find((x) => x.store === d.store && near(x.price, d.price)); if (o) o.endsAt = d.endsAt; } // CheapShark does not say when a sale ends
    return { ids: paid(known) && known.game ? [known.game] : [], app: Number(shop?.info.steamAppID ?? known.appId) || undefined, title: tidy(known.title), image: widest(list.map((d) => d.image)),
      rating: known.rating ?? list.find((d) => d.rating)?.rating ?? null, reviews: known.reviews, genres: [], checked: Boolean(shop && offers.length), offers };
  });
  // The same games under their other names, which bring the stores that write them so.
  const sellers = Object.entries(best).filter(([id]) => us[id]);
  const others = [...new Set([...raw.flatMap((d) => (paid(d) && names[d.game]?.also) || []), ...sellers.flatMap(([, g]) => g[4] ?? [])])].filter((id) => shops[id] && !groups.has(id)).map((id) => named(id, shops[id], us, editions));
  return merge([...games, ...sellers.map(([id, g]) => ({ ...steamOnly(id, us[id].slice(1), g), app: Number(id) })), ...others].filter((g) => g.offers.length)).filter((g) => isDeal(g.offers[0]) && (!g.ids.length || g.ids.some((id) => groups.has(id)) || g.offers.some((o) => best[o.appId]))).sort((a, b) => b.reviews - a.reviews || b.offers[0].discount - a.offers[0].discount);
}
// A game as CheapShark alone knows it.
export const named = (id, shop, us, editions = {}) => ({ ids: [id], app: Number(shop.info.steamAppID) || undefined, title: tidy(shop.info.title), image: httpsUrl(shop.info.thumb), rating: null, reviews: 0, genres: [], checked: true, offers: offersOf(shop, us[shop.info.steamAppID]?.slice(1), soldAs(editions, shop.info.title)) });
// Newer Steam games keep each artwork size at its own address: ask Steam once for the large one, then keep it from one update to the next.
const SMALL = /\/[0-9a-f]{40}\/capsule_231x87/;
export async function addPictures(games, previous = [], { ask = details, limit = 40 } = {}) {
  const had = new Map(previous.filter((g) => g.image && !SMALL.test(g.image)).flatMap((g) => (g.ids ?? []).map((id) => [id, g.image])));
  const small = games.filter((g) => g.app && SMALL.test(g.image ?? ''));
  for (const g of small) g.image = had.get(g.ids.find((id) => had.has(id))) ?? g.image;
  await Promise.all(small.filter((g) => SMALL.test(g.image)).slice(0, limit).map(async (g) => { g.image = (await ask(g.app)).image ?? g.image; }));
}
