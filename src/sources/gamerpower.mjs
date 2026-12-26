import { makeDeal, patiently } from '../lib.mjs';
export const name = 'gamerpower';
// Titles look like "Fortune Seller (Epic Games) Giveaway".
const STORES = { 'epic games': 'Epic Games Store', itchio: 'itch.io', 'itch.io': 'itch.io', steam: 'Steam', indiegala: 'IndieGala', gog: 'GOG', stove: 'Stove' };
export function split(title) {
  const m = title.match(/^(.*?)\s*\(([^)]+)\)\s*(?:Key\s+)?Giveaway$/i);
  const store = m && STORES[m[2].toLowerCase()];
  return store ? { title: m[1], store } : { title: title.replace(/\s+Giveaway$/i, ''), store: 'GamerPower' };
}
// The list also has games for phones, consoles and headsets.
export const parse = (list) => (Array.isArray(list) ? list : []).filter((g) => g.status === 'Active').map((g) => /\bPC\b/.test(g.platforms) ? makeDeal({
  source: name, id: g.id, ...split(g.title),
  price: 0, oldPrice: String(g.worth).replace(/[^\d.]/g, '') || NaN, // "N/A": not a game that is usually sold
  url: g.open_giveaway_url, image: g.thumbnail,
  endsAt: /^\d{4}/.test(g.end_date) ? g.end_date.replace(' ', 'T') + 'Z' : null,
}) : null);
export const fetch = async () => parse(await patiently('https://www.gamerpower.com/api/giveaways?type=game'));
