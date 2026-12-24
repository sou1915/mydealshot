import { get, makeDeal } from '../lib.mjs';
const API = 'https://www.cheapshark.com/api/1.0';
export const name = 'cheapshark';
export function parse(deals, stores) {
  const names = new Map(stores.map((s) => [s.storeID, s.storeName]));
  return deals.map((d) => makeDeal({
    source: name, id: d.dealID, title: d.title, store: names.get(d.storeID) ?? 'PC store', category: 'Gaming',
    price: d.salePrice, oldPrice: d.normalPrice, image: d.thumb,
    url: `https://www.cheapshark.com/redirect?dealID=${d.dealID}`, // dealID comes already URL-encoded
  }));
}
export async function fetch() {
  const stores = await get(`${API}/stores`);
  const out = [];
  for (const page of [0, 1, 2]) out.push(...await get(`${API}/deals?onSale=1&sortBy=DealRating&pageSize=60&pageNumber=${page}`));
  return parse(out, stores);
}
