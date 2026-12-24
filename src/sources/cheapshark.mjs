import { get, makeDeal } from '../lib.mjs';
import { details } from './steam.mjs';
const API = 'https://www.cheapshark.com/api/1.0';
export const name = 'cheapshark';
export function parse(deals, stores) {
  const names = new Map(stores.map((s) => [s.storeID, s.storeName]));
  return deals.map((d) => makeDeal({
    source: name, id: d.dealID, title: d.title, store: names.get(d.storeID) ?? 'PC store', category: 'Gaming',
    price: d.salePrice, oldPrice: d.normalPrice, image: d.thumb, rating: d.steamRatingPercent, reviews: d.steamRatingCount, appId: d.steamAppID,
    url: `https://www.cheapshark.com/redirect?dealID=${d.dealID}`, // dealID comes already URL-encoded
  }));
}
export async function fetch() {
  const stores = await get(`${API}/stores`);
  const out = new Map();
  // "DealRating" finds the deepest cuts, "Reviews" finds the games people know.
  for (const sort of ['DealRating', 'Reviews']) {
    for (const page of [0, 1, 2]) {
      for (const d of await get(`${API}/deals?onSale=1&sortBy=${sort}&pageSize=60&pageNumber=${page}`)) out.set(d.dealID, d);
    }
  }
  // Newer Steam games keep each artwork size at its own hashed address, so ask Steam for the large one.
  const deals = [...out.values()];
  const small = (d) => d.steamAppID && Number(d.savings) >= 50 && /\/[0-9a-f]{40}\/capsule_231x87/.test(d.thumb);
  const large = new Map(await Promise.all([...new Set(deals.filter(small).map((d) => d.steamAppID))]
    .slice(0, 40).map(async (id) => [id, (await details(id)).image])));
  for (const d of deals) if (small(d)) d.thumb = large.get(d.steamAppID) ?? d.thumb;
  return parse(deals, stores);
}
