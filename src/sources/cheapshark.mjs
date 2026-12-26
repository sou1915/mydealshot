import { makeDeal, patiently } from '../lib.mjs';
import { STORES, elsewhere } from '../../public/offers.js';
const API = 'https://www.cheapshark.com/api/1.0';
export const name = 'cheapshark';
export const parse = (deals) => deals.map((d) => elsewhere(d.title) ? null : makeDeal({
  source: name, id: d.dealID, title: d.title, store: STORES[d.storeID], // a store that is not in our list gives no deal
  price: d.salePrice, oldPrice: Number(d.normalPrice) || NaN, image: d.thumb, rating: d.steamRatingPercent, reviews: d.steamRatingCount, appId: d.steamAppID, game: d.gameID,
  url: `https://www.cheapshark.com/redirect?dealID=${d.dealID}`, // dealID comes already URL-encoded
}));
export async function fetch() {
  const out = new Map();
  // "DealRating" finds the deepest cuts, "Reviews" finds the games people know.
  for (const sort of ['DealRating', 'Reviews']) {
    for (const page of [0, 1, 2]) {
      for (const d of await patiently(`${API}/deals?onSale=1&sortBy=${sort}&pageSize=60&pageNumber=${page}`)) out.set(d.dealID, d);
    }
  }
  return parse([...out.values()]);
}

// What every store asks for these games: { number: { info, deals } }. 25 games at most per request. When it stops answering, the games already read are kept.
export async function everyStore(ids, failed = (e) => { throw e; }, ask = patiently) {
  const games = {};
  try { for (let i = 0; i < ids.length; i += 25) Object.assign(games, await ask(`${API}/games?ids=${ids.slice(i, i + 25).join(',')}`)); } catch (e) { failed(e); }
  return games;
}
// Every game with these words in its name, on sale or not: [{ gameID, external: its name }].
export const byTitle = (title, ask = patiently) => ask(`${API}/games?title=${encodeURIComponent(title)}&limit=60`);
// CheapShark's entries for games known by their Steam number: Steam's offer only, so one line per game.
export const bySteam = (appIds, ask = patiently) => ask(`${API}/deals?storeID=1&steamAppID=${appIds.join(',')}&pageSize=60`);
